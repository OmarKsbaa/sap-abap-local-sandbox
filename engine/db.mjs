import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import { SQLiteDatabaseClient } from '@abaplint/database-sqlite';
import { DDIC_DIR, DB_DIR, DATA_DIR, invalidateStaticCache } from './registry.mjs';

const SEED_SQL_PATH = path.join(DB_DIR, 'seed.sql');
const ZDATA_JSON_PATH = path.join(DATA_DIR, 'sandbox_zdata.json');

let dbClient = null;
let initPromise = null;
let customZTableDefs = {}; // { zname: { name, description, columns } }

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function sqlTypeForAbap(abapType = 'CHAR', length = 40) {
  const t = String(abapType).toUpperCase();
  if (t === 'INT4' || t === 'INT2' || t === 'INT1' || t === 'I') return 'INTEGER';
  if (t === 'CURR' || t === 'QUAN' || t === 'DEC' || t === 'FLTP' || t === 'P' || t === 'F') return 'REAL';
  const len = Number(length) > 0 ? Number(length) : 40;
  return `NCHAR(${len})`;
}

function parseDdicTablMetadata() {
  const metaMap = new Map();
  if (!fs.existsSync(DDIC_DIR)) return metaMap;

  // Also parse dtel descriptions/types as fallback
  const dtelMap = new Map();
  for (const file of fs.readdirSync(DDIC_DIR)) {
    if (file.endsWith('.dtel.xml')) {
      const xml = fs.readFileSync(path.join(DDIC_DIR, file), 'utf8');
      const roll = xml.match(/<ROLLNAME>([^<]+)<\/ROLLNAME>/i)?.[1]?.toUpperCase();
      const dtype = xml.match(/<DATATYPE>([^<]+)<\/DATATYPE>/i)?.[1]?.toUpperCase() || 'CHAR';
      const leng = parseInt(xml.match(/<LENG>([^<]+)<\/LENG>/i)?.[1] || '0', 10);
      const dec = parseInt(xml.match(/<DECIMALS>([^<]+)<\/DECIMALS>/i)?.[1] || '0', 10);
      const text = xml.match(/<DDTEXT>([^<]+)<\/DDTEXT>/i)?.[1] || '';
      if (roll) dtelMap.set(roll, { type: dtype, length: leng, decimals: dec, text });
    }
  }

  for (const file of fs.readdirSync(DDIC_DIR)) {
    if (!file.endsWith('.tabl.xml')) continue;
    const xml = fs.readFileSync(path.join(DDIC_DIR, file), 'utf8');
    const tabClass = xml.match(/<TABCLASS>([^<]+)<\/TABCLASS>/i)?.[1]?.toUpperCase();
    if (tabClass && tabClass !== 'TRANSP') continue;
    const tabName = xml.match(/<TABNAME>([^<]+)<\/TABNAME>/i)?.[1]?.toUpperCase();
    const desc = xml.match(/<DDTEXT>([^<]+)<\/DDTEXT>/i)?.[1] || '';
    if (!tabName) continue;

    const columns = [];
    const fieldBlocks = xml.match(/<DD03P>[\s\S]*?<\/DD03P>/gi) || [];
    for (const blk of fieldBlocks) {
      const fname = blk.match(/<FIELDNAME>([^<]+)<\/FIELDNAME>/i)?.[1]?.toUpperCase();
      if (!fname || fname.startsWith('.')) continue;
      const isKey = /<KEYFLAG>X<\/KEYFLAG>/i.test(blk);
      const roll = blk.match(/<ROLLNAME>([^<]+)<\/ROLLNAME>/i)?.[1]?.toUpperCase() || '';
      let dtype = blk.match(/<DATATYPE>([^<]+)<\/DATATYPE>/i)?.[1]?.toUpperCase() || '';
      let leng = parseInt(blk.match(/<LENG>([^<]+)<\/LENG>/i)?.[1] || '0', 10);
      const dtel = roll ? dtelMap.get(roll) : null;
      if (!dtype && dtel) dtype = dtel.type;
      if (!leng && dtel) leng = dtel.length;
      columns.push({
        name: fname,
        dataElement: roll || fname,
        type: dtype || 'CHAR',
        length: leng || 0,
        isKey,
      });
    }
    metaMap.set(tabName, { name: tabName, description: desc, columns });
  }
  return metaMap;
}

function execRawSql(sql, params = []) {
  if (!dbClient || !dbClient.sqlite) return [];
  const stmt = dbClient.sqlite.prepare(sql);
  try {
    if (params.length > 0) stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    return rows;
  } finally {
    stmt.free();
  }
}

function runSeedSql() {
  if (!fs.existsSync(SEED_SQL_PATH)) return;
  const seedSql = fs.readFileSync(SEED_SQL_PATH, 'utf8');
  dbClient.sqlite.exec(seedSql);
}

function buildCreateTableSql(name, columns) {
  const tbl = name.toLowerCase();
  const keys = [];
  const defs = columns.map((c) => {
    const col = c.name.toLowerCase();
    const sqlType = sqlTypeForAbap(c.type, c.length);
    if (c.isKey) keys.push(`'${col}'`);
    return `  '${col}' ${sqlType}${c.isKey ? ' NOT NULL' : ''}`;
  });
  if (keys.length > 0) {
    defs.push(`  PRIMARY KEY (${keys.join(', ')})`);
  }
  return `CREATE TABLE IF NOT EXISTS '${tbl}' (\n${defs.join(',\n')}\n);`;
}

function restoreZDataFromDisk() {
  if (!fs.existsSync(ZDATA_JSON_PATH)) return;
  try {
    const saved = JSON.parse(fs.readFileSync(ZDATA_JSON_PATH, 'utf8'));
    if (saved.customDefs && typeof saved.customDefs === 'object') {
      customZTableDefs = { ...saved.customDefs };
      for (const def of Object.values(customZTableDefs)) {
        const sql = buildCreateTableSql(def.name, def.columns);
        dbClient.sqlite.exec(sql);
      }
    }
    if (saved.tables && typeof saved.tables === 'object') {
      for (const [tblName, rows] of Object.entries(saved.tables)) {
        if (!Array.isArray(rows) || rows.length === 0) continue;
        const safeTbl = tblName.toLowerCase();
        // Verify table exists
        const exists = execRawSql(`SELECT name FROM sqlite_master WHERE type='table' AND lower(name)=?`, [safeTbl]);
        if (exists.length === 0) continue;
        dbClient.sqlite.run(`DELETE FROM "${safeTbl}"`);
        for (const row of rows) {
          const cols = Object.keys(row);
          if (cols.length === 0) continue;
          const colList = cols.map((c) => `"${c}"`).join(', ');
          const placeholders = cols.map(() => '?').join(', ');
          const vals = cols.map((c) => (row[c] === undefined ? null : row[c]));
          dbClient.sqlite.run(`INSERT OR REPLACE INTO "${safeTbl}" (${colList}) VALUES (${placeholders})`, vals);
        }
      }
    }
  } catch (err) {
    console.error('[db] Failed to restore sandbox_zdata.json:', err.message);
  }
}

export function saveZTablesToDisk() {
  if (!dbClient || !dbClient.sqlite) return;
  try {
    ensureDataDir();
    // Commit any active transaction first so changes are visible
    if (dbClient.inTransaction) {
      try {
        dbClient.sqlite.run('COMMIT');
      } catch {
        // ignore
      }
      dbClient.inTransaction = false;
    }

    const allTables = execRawSql(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`);
    const zTablesData = {};
    for (const row of allTables) {
      const tbl = String(row.name || '').toLowerCase();
      if (tbl.startsWith('z') || tbl.startsWith('y')) {
        zTablesData[tbl] = execRawSql(`SELECT * FROM "${tbl}"`);
      }
    }

    const payload = {
      savedAt: new Date().toISOString(),
      customDefs: customZTableDefs,
      tables: zTablesData,
    };
    fs.writeFileSync(ZDATA_JSON_PATH, JSON.stringify(payload, null, 2), 'utf8');
  } catch (err) {
    console.error('[db] Failed to save sandbox_zdata.json:', err.message);
  }
}

export async function initDb() {
  if (dbClient) return dbClient;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (typeof globalThis.abap === 'undefined') {
      globalThis.abap = {};
    }
    const client = new SQLiteDatabaseClient();
    await client.connect();
    dbClient = client;
    runSeedSql();
    restoreZDataFromDisk();
    return dbClient;
  })();

  return initPromise;
}

export async function getDbClient() {
  return initDb();
}

function normalizeSqlForTrace(sql) {
  return String(sql || '')
    .replace(/\s+/g, ' ')
    .replace(/'[^']*'/g, '?')
    .replace(/\b\d+(?:\.\d+)?\b/g, '?')
    .trim();
}

function isCustomZTableName(name) {
  return /^[zy]/i.test(String(name || '').replace(/["'`]/g, '').trim());
}

/**
 * SAP Open SQL treats trailing spaces as insignificant in CHAR/NCHAR comparisons
 * (e.g., `loekz = ' '` and `loekz = ''` and `loekz = space` are equivalent).
 * SQLite treats '' and ' ' as distinct strings, so rewrite blank equality/inequality
 * comparisons to TRIM(col) = '' / TRIM(col) <> ''.
 */
function rewriteAbapBlankComparisons(sql) {
  if (!sql || typeof sql !== 'string') return sql;
  const colExpr = `((?:"[a-zA-Z0-9_]+"|[a-zA-Z_][a-zA-Z0-9_]*)(?:\\.(?:"[a-zA-Z0-9_]+"|[a-zA-Z_][a-zA-Z0-9_]*))?)`;
  let out = sql.replace(
    new RegExp(`${colExpr}\\s*(=|<>|!=)\\s*'([^']*?\\s+)'`, 'g'),
    (_, col, op, val) => `RTRIM(${col}) ${op} '${val.trimEnd()}'`
  );
  out = out.replace(
    new RegExp(`${colExpr}\\s*(=|<>|!=)\\s*''`, 'g'),
    (_, col, op) => `RTRIM(${col}) ${op} ''`
  );
  return out;
}

/**
 * Wraps the shared SQLiteDatabaseClient with an ST05 SQL Tracer and Z-Table persistence hook.
 */
export function createTracedDbClient(baseClient, bridge) {
  const selectPatternCounts = new Map();
  let zTableTouched = false;

  const recordTrace = (sql, rows, ms, isSelect = false) => {
    let warning = undefined;
    if (isSelect) {
      const pattern = normalizeSqlForTrace(sql);
      const count = (selectPatternCounts.get(pattern) || 0) + 1;
      selectPatternCounts.set(pattern, count);
      if (count >= 3) {
        warning = `ST05 Warning: SELECT pattern executed ${count} times (possible SELECT inside LOOP / N+1 query)`;
      }
    }
    bridge.sqlLog.push({
      sql: String(sql || '').replace(/\s+/g, ' ').trim(),
      rows: Number(rows || 0),
      ms: Number(ms.toFixed(2)),
      ...(warning ? { warning } : {}),
    });
  };

  return {
    name: baseClient.name || 'sqlite',
    get sqlite() {
      return baseClient.sqlite;
    },
    async connect(data) {
      return baseClient.connect(data);
    },
    async disconnect() {
      return baseClient.disconnect();
    },
    async execute(sql) {
      const t0 = performance.now();
      const res = await baseClient.execute(sql);
      recordTrace(Array.isArray(sql) ? sql.join('; ') : sql, 0, performance.now() - t0, false);
      return res;
    },
    export() {
      return baseClient.export();
    },
    async beginTransaction() {
      return baseClient.beginTransaction();
    },
    async commit() {
      const t0 = performance.now();
      const res = await baseClient.commit();
      recordTrace('COMMIT WORK', 0, performance.now() - t0, false);
      if (zTableTouched) {
        saveZTablesToDisk();
        zTableTouched = false;
      }
      return res;
    },
    async rollback() {
      const t0 = performance.now();
      const res = await baseClient.rollback();
      recordTrace('ROLLBACK WORK', 0, performance.now() - t0, false);
      zTableTouched = false;
      return res;
    },
    async select(options) {
      const t0 = performance.now();
      const rewrittenOptions = options?.select
        ? { ...options, select: rewriteAbapBlankComparisons(options.select) }
        : options;
      const res = await baseClient.select(rewrittenOptions);
      const rowCount = Array.isArray(res?.rows) ? res.rows.length : 0;
      recordTrace(options?.select || 'SELECT', rowCount, performance.now() - t0, true);
      return res;
    },
    async insert(options) {
      const t0 = performance.now();
      const res = await baseClient.insert(options);
      recordTrace(`INSERT INTO ${options?.table} (${(options?.columns || []).join(', ')})`, res?.dbcnt || 0, performance.now() - t0, false);
      if (isCustomZTableName(options?.table)) {
        zTableTouched = true;
        saveZTablesToDisk();
      }
      return res;
    },
    async update(options) {
      const t0 = performance.now();
      const res = await baseClient.update(options);
      recordTrace(`UPDATE ${options?.table} SET ${(options?.set || []).join(', ')} WHERE ${options?.where || ''}`, res?.dbcnt || 0, performance.now() - t0, false);
      if (isCustomZTableName(options?.table)) {
        zTableTouched = true;
        saveZTablesToDisk();
      }
      return res;
    },
    async delete(options) {
      const t0 = performance.now();
      const res = await baseClient.delete(options);
      recordTrace(`DELETE FROM ${options?.table}${options?.where ? ' WHERE ' + options.where : ''}`, res?.dbcnt || 0, performance.now() - t0, false);
      if (isCustomZTableName(options?.table)) {
        zTableTouched = true;
        saveZTablesToDisk();
      }
      return res;
    },
    convert(input) {
      return baseClient.convert(input);
    },
    async openCursor(options) {
      return baseClient.openCursor(options);
    },
    async fetchNextCursor(options) {
      return baseClient.fetchNextCursor(options);
    },
    async closeCursor(options) {
      return baseClient.closeCursor(options);
    },
  };
}

export async function listTables() {
  await initDb();
  const ddicMeta = parseDdicTablMetadata();
  const sqliteTables = execRawSql(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`);

  const tables = [];
  for (const row of sqliteTables) {
    const rawName = String(row.name || '');
    const upperName = rawName.toUpperCase();
    const isCustomZ = isCustomZTableName(upperName);
    const countRows = execRawSql(`SELECT COUNT(*) AS cnt FROM "${rawName}"`);
    const rowCount = Number(countRows[0]?.cnt || 0);

    const ddic = ddicMeta.get(upperName);
    let columns = [];
    if (ddic && ddic.columns.length > 0) {
      columns = ddic.columns;
    } else {
      const pragmaRows = execRawSql(`PRAGMA table_info("${rawName}")`);
      columns = pragmaRows.map((p) => {
        const typeStr = String(p.type || 'CHAR');
        const lenMatch = typeStr.match(/\((\d+)\)/);
        return {
          name: String(p.name || '').toUpperCase(),
          dataElement: String(p.name || '').toUpperCase(),
          type: typeStr.replace(/\(.+\)/, '').toUpperCase(),
          length: lenMatch ? parseInt(lenMatch[1], 10) : 0,
          isKey: Number(p.pk) > 0,
        };
      });
    }

    tables.push({
      name: upperName,
      description: ddic?.description || customZTableDefs[rawName.toLowerCase()]?.description || (isCustomZ ? 'Custom Z-Table' : 'SAP Standard Table'),
      isCustomZ,
      rowCount,
      columns,
    });
  }

  // Sort standard SAP tables first, then Z tables alphabetically
  tables.sort((a, b) => {
    if (a.isCustomZ !== b.isCustomZ) return a.isCustomZ ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

  return { tables };
}

export async function getTableData(tableName, limit = 100) {
  await initDb();
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 1000);
  const all = execRawSql(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`);
  const found = all.find((r) => String(r.name).toLowerCase() === String(tableName || '').toLowerCase());
  if (!found) {
    throw new Error(`Table '${tableName}' not found in database.`);
  }
  const actualName = found.name;
  const ddicMeta = parseDdicTablMetadata();
  const ddic = ddicMeta.get(actualName.toUpperCase());

  const pragmaRows = execRawSql(`PRAGMA table_info("${actualName}")`);
  const columns = ddic?.columns?.length
    ? ddic.columns
    : pragmaRows.map((p) => ({
        name: String(p.name || '').toUpperCase(),
        dataElement: String(p.name || '').toUpperCase(),
        type: String(p.type || 'CHAR').replace(/\(.+\)/, '').toUpperCase(),
        length: parseInt(String(p.type || '').match(/\((\d+)\)/)?.[1] || '0', 10),
        isKey: Number(p.pk) > 0,
      }));

  const rawRows = execRawSql(`SELECT * FROM "${actualName}" LIMIT ${safeLimit}`);
  const rows = rawRows.map((r) => {
    const out = {};
    for (const [k, v] of Object.entries(r)) {
      out[k.toUpperCase()] = v;
    }
    return out;
  });

  return {
    name: actualName.toUpperCase(),
    columns,
    rows,
  };
}

export async function resetDb(target = 'all') {
  await initDb();
  if (dbClient.inTransaction) {
    try {
      dbClient.sqlite.run('COMMIT');
    } catch {
      // ignore
    }
    dbClient.inTransaction = false;
  }

  if (target === 'z_tables') {
    const allTables = execRawSql(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`);
    for (const row of allTables) {
      const tbl = String(row.name || '').toLowerCase();
      if (isCustomZTableName(tbl)) {
        dbClient.sqlite.run(`DELETE FROM "${tbl}"`);
      }
    }
    saveZTablesToDisk();
    return { ok: true, target: 'z_tables' };
  }

  // Full reset: drop all tables, re-seed standard tables + base Z tables, clear persisted Z data
  const allTables = execRawSql(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`);
  for (const row of allTables) {
    dbClient.sqlite.run(`DROP TABLE IF EXISTS "${row.name}"`);
  }
  customZTableDefs = {};
  if (fs.existsSync(ZDATA_JSON_PATH)) {
    fs.unlinkSync(ZDATA_JSON_PATH);
  }
  runSeedSql();
  return { ok: true, target: 'all' };
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function generateTablXml(tableName, description, columns) {
  const upperName = tableName.toUpperCase();
  const dd03pEntries = columns
    .map((col, idx) => {
      const fname = col.name.toUpperCase();
      const dtype = String(col.type || 'CHAR').toUpperCase();
      const isMandt = fname === 'MANDT';
      const leng = String(Number(col.length) || (dtype === 'DATS' ? 8 : dtype === 'INT4' ? 10 : dtype === 'CURR' || dtype === 'QUAN' ? 13 : 20)).padStart(6, '0');
      const decimals = dtype === 'CURR' ? '000002' : dtype === 'QUAN' ? '000003' : '000000';
      const intType = dtype === 'INT4' ? 'X' : dtype === 'CURR' || dtype === 'QUAN' || dtype === 'DEC' ? 'P' : dtype === 'DATS' ? 'D' : dtype === 'NUMC' ? 'N' : 'C';
      const rollBlock = isMandt ? '     <ROLLNAME>MANDT</ROLLNAME>\n' : '';
      const keyBlock = col.isKey ? '     <KEYFLAG>X</KEYFLAG>\n     <NOTNULL>X</NOTNULL>\n' : '';
      const comType = isMandt ? 'E' : '';
      const comTypeBlock = comType ? `     <COMPTYPE>${comType}</COMPTYPE>\n` : '';
      const refBlock =
        dtype === 'CURR'
          ? '     <REFTABLE>EKKO</REFTABLE>\n     <REFFIELD>WAERS</REFFIELD>\n'
          : dtype === 'QUAN'
          ? '     <REFTABLE>EKPO</REFTABLE>\n     <REFFIELD>MEINS</REFFIELD>\n'
          : '';
      return `    <DD03P>
     <FIELDNAME>${escapeXml(fname)}</FIELDNAME>
${keyBlock}${rollBlock}     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>${intType}</INTTYPE>
     <INTLEN>${leng}</INTLEN>
     <DATATYPE>${escapeXml(dtype)}</DATATYPE>
     <LENG>${leng}</LENG>
     <DECIMALS>${decimals}</DECIMALS>
     <MASK>  ${escapeXml(dtype)}</MASK>
${refBlock}${comTypeBlock}     <DDTEXT>${escapeXml(col.label || fname)}</DDTEXT>
    </DD03P>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>${escapeXml(upperName)}</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <CLIDEP>X</CLIDEP>
    <DDTEXT>${escapeXml(description || upperName)}</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD09L>
    <TABNAME>${escapeXml(upperName)}</TABNAME>
    <AS4LOCAL>A</AS4LOCAL>
    <TABKAT>0</TABKAT>
    <TABART>APPL0</TABART>
    <BUFALLOW>N</BUFALLOW>
   </DD09L>
   <DD03P_TABLE>
${dd03pEntries}
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>
`;
}

export async function createZTable({ name, description = '', columns = [] }) {
  await initDb();
  const cleanName = String(name || '').trim().toUpperCase();
  if (!/^[ZY][A-Z0-9_]{1,29}$/.test(cleanName)) {
    throw new Error('Custom table name must start with Z or Y and contain only letters, digits, or underscores (max 30 chars).');
  }
  if (!Array.isArray(columns) || columns.length === 0) {
    throw new Error('At least one column is required.');
  }

  const normalizedCols = [];
  const hasMandt = columns.some((c) => String(c.name || '').trim().toUpperCase() === 'MANDT');
  if (!hasMandt) {
    normalizedCols.push({ name: 'MANDT', type: 'CLNT', length: 3, isKey: true });
  }
  for (const col of columns) {
    const colName = String(col.name || '').trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9_]{0,29}$/.test(colName)) {
      throw new Error(`Invalid column name '${col.name}'.`);
    }
    normalizedCols.push({
      name: colName,
      type: String(col.type || 'CHAR').toUpperCase(),
      length: Number(col.length) || 20,
      isKey: Boolean(col.isKey),
      label: col.label || colName,
    });
  }
  if (!normalizedCols.some((c) => c.isKey && c.name !== 'MANDT') && normalizedCols.length > 1) {
    normalizedCols[1].isKey = true;
  }

  // 1. Write valid abapGit .tabl.xml in ddic/
  const xml = generateTablXml(cleanName, description || `Custom table ${cleanName}`, normalizedCols);
  const xmlPath = path.join(DDIC_DIR, `${cleanName.toLowerCase()}.tabl.xml`);
  fs.writeFileSync(xmlPath, xml, 'utf8');
  invalidateStaticCache();

  // 2. Create SQLite table
  const createSql = buildCreateTableSql(cleanName, normalizedCols);
  dbClient.sqlite.exec(createSql);

  // 3. Persist custom Z-table definition
  customZTableDefs[cleanName.toLowerCase()] = {
    name: cleanName,
    description: description || `Custom table ${cleanName}`,
    columns: normalizedCols,
  };
  saveZTablesToDisk();

  return { ok: true, name: cleanName };
}
