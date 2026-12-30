/**
 * Parses SAP ABAP Selection Screen statements:
 *   SELECTION-SCREEN BEGIN OF BLOCK ... / END OF BLOCK ...
 *   PARAMETERS / PARAMETER (TYPE, LIKE, DEFAULT, OBLIGATORY, AS CHECKBOX, RADIOBUTTON GROUP)
 *   SELECT-OPTIONS (FOR, DEFAULT ... TO ..., OBLIGATORY, NO INTERVALS, NO-EXTENSION)
 */

function stripStringsAndGetInlineComment(line) {
  let inSingle = false;
  let inTemplate = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inTemplate) {
      inSingle = !inSingle;
    } else if (ch === '|' && !inSingle) {
      inTemplate = !inTemplate;
    } else if (ch === '"' && !inSingle && !inTemplate) {
      return {
        code: line.slice(0, i),
        comment: line.slice(i + 1).trim(),
      };
    }
  }
  return { code: line, comment: '' };
}

function makeFriendlyLabel(name, inlineComment) {
  if (inlineComment) {
    return inlineComment.replace(/^[-:=]+\s*/, '').trim();
  }
  const clean = name.replace(/^(p_|s_|pa_|so_|cb_|rb_)/i, '');
  return clean
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ') || name.toUpperCase();
}

function unquoteAbapLiteral(raw) {
  if (raw == null) return '';
  const trimmed = raw.trim();
  if (/^'.*'$/.test(trimmed)) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (/^abap_true$/i.test(trimmed)) return 'X';
  if (/^abap_false$/i.test(trimmed)) return '';
  if (/^sy-datum$/i.test(trimmed)) {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}${mm}${dd}`;
  }
  if (/^sy-uname$/i.test(trimmed)) return 'OMAR';
  if (/^sy-langu$/i.test(trimmed)) return 'E';
  return trimmed;
}

/**
 * Splits ABAP source into logical statements while keeping inline comments.
 * Handles chained statements (PARAMETERS: p1 ..., p2 ... .)
 */
function extractStatements(code) {
  const lines = String(code || '').split(/\r?\n/);
  const stmts = [];
  let buf = '';
  let lastComment = '';

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || rawLine.startsWith('*')) continue;
    const { code: codePart, comment } = stripStringsAndGetInlineComment(rawLine);
    if (comment) lastComment = comment;
    if (!codePart.trim()) continue;

    // Split on '.' outside quotes
    let inSingle = false;
    let start = 0;
    for (let i = 0; i < codePart.length; i++) {
      const ch = codePart[i];
      if (ch === "'") inSingle = !inSingle;
      else if (ch === '.' && !inSingle) {
        buf += ' ' + codePart.slice(start, i);
        stmts.push({ text: buf.trim(), comment: lastComment });
        buf = '';
        lastComment = '';
        start = i + 1;
      }
    }
    const rem = codePart.slice(start).trim();
    if (rem) {
      buf += ' ' + rem;
    }
  }
  return stmts;
}

function splitChainItems(rest) {
  // Split comma-separated items outside single quotes
  const items = [];
  let inSingle = false;
  let cur = '';
  for (let i = 0; i < rest.length; i++) {
    const ch = rest[i];
    if (ch === "'") {
      inSingle = !inSingle;
      cur += ch;
    } else if (ch === ',' && !inSingle) {
      if (cur.trim()) items.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) items.push(cur.trim());
  return items;
}

function parseParameterClause(clause, inlineComment) {
  // Match name and optional (len)
  const m = clause.match(/^([a-zA-Z_][a-zA-Z0-9_]*)(?:\(\d+\))?\s*(.*)$/i);
  if (!m) return null;
  const name = m[1].toUpperCase();
  const rest = m[2] || '';

  const isCheckbox = /\bAS\s+CHECKBOX\b/i.test(rest);
  const rbMatch = rest.match(/\bRADIOBUTTON\s+GROUP\s+([a-zA-Z0-9_]+)/i);
  const obligatory = /\bOBLIGATORY\b/i.test(rest);

  const typeMatch = rest.match(/\b(?:TYPE|LIKE)\s+([a-zA-Z0-9_\-~]+)/i);
  const typeRef = typeMatch ? typeMatch[1].toUpperCase() : (isCheckbox || rbMatch ? 'C' : 'CHAR');

  const defMatch = rest.match(/\bDEFAULT\s+('(?:''|[^'])*'|[a-zA-Z0-9_\-]+)/i);
  const defaultLow = defMatch ? unquoteAbapLiteral(defMatch[1]) : '';

  let kind = 'parameter';
  if (isCheckbox) kind = 'checkbox';
  else if (rbMatch) kind = 'radiobutton';

  return {
    name,
    kind,
    group: rbMatch ? rbMatch[1].toUpperCase() : undefined,
    typeRef,
    defaultLow: kind === 'checkbox' || kind === 'radiobutton' ? (defaultLow === 'X' ? 'X' : '') : defaultLow,
    defaultHigh: undefined,
    obligatory,
    label: makeFriendlyLabel(name, inlineComment),
  };
}

function parseSelectOptionClause(clause, inlineComment) {
  const m = clause.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s+FOR\s+([a-zA-Z0-9_\-~]+)(.*)$/i);
  if (!m) return null;
  const name = m[1].toUpperCase();
  const typeRef = m[2].toUpperCase();
  const rest = m[3] || '';

  const obligatory = /\bOBLIGATORY\b/i.test(rest);
  const noIntervals = /\bNO\s+INTERVALS\b/i.test(rest);
  const defMatch = rest.match(/\bDEFAULT\s+('(?:''|[^'])*'|[a-zA-Z0-9_\-]+)(?:\s+TO\s+('(?:''|[^'])*'|[a-zA-Z0-9_\-]+))?/i);

  return {
    name,
    kind: 'select-option',
    typeRef,
    defaultLow: defMatch ? unquoteAbapLiteral(defMatch[1]) : '',
    defaultHigh: defMatch && defMatch[2] ? unquoteAbapLiteral(defMatch[2]) : '',
    obligatory,
    noIntervals,
    label: makeFriendlyLabel(name, inlineComment),
  };
}

/**
 * Also scan INITIALIZATION block for simple assignments to select-options/parameters
 * like `s_date-low = '20261101'`, `s_date-high = '20261231'`, or `s_date = VALUE #( ( sign = 'I' option = 'BT' low = '20261101' high = '20261231' ) )`
 * so the Selection Screen UI shows helpful pre-filled defaults!
 */
function enrichDefaultsFromInitialization(code, fieldMap) {
  const initMatch = code.match(/\bINITIALIZATION\b\.([\s\S]*?)(?=\b(?:AT\s+SELECTION-SCREEN|START-OF-SELECTION|END-OF-SELECTION|FORM|CLASS|MODULE)\b|$)/i);
  if (!initMatch) return;
  const initBody = initMatch[1];

  for (const [name, field] of fieldMap.entries()) {
    const lowRe = new RegExp(`\\b${name}-low\\s*=\\s*('(?:''|[^'])*'|[a-zA-Z0-9_\\-]+)`, 'i');
    const highRe = new RegExp(`\\b${name}-high\\s*=\\s*('(?:''|[^'])*'|[a-zA-Z0-9_\\-]+)`, 'i');
    const lm = initBody.match(lowRe);
    const hm = initBody.match(highRe);
    if (lm && !field.defaultLow) field.defaultLow = unquoteAbapLiteral(lm[1]);
    if (hm && !field.defaultHigh) field.defaultHigh = unquoteAbapLiteral(hm[1]);

    // VALUE #( ( ... low = '...' high = '...' ) )
    const valRe = new RegExp(`\\b${name}(?:\\[\\])?\\s*=\\s*VALUE\\s*#\\s*\\(([\\s\\S]*?)\\)\\s*\\.`, 'i');
    const vm = initBody.match(valRe);
    if (vm) {
      const inner = vm[1];
      const vLow = inner.match(/\blow\s*=\s*('(?:''|[^'])*'|[a-zA-Z0-9_\-]+)/i);
      const vHigh = inner.match(/\bhigh\s*=\s*('(?:''|[^'])*'|[a-zA-Z0-9_\-]+)/i);
      if (vLow && !field.defaultLow) field.defaultLow = unquoteAbapLiteral(vLow[1]);
      if (vHigh && !field.defaultHigh) field.defaultHigh = unquoteAbapLiteral(vHigh[1]);
    }

    // Direct parameter assignment: p_bukrs = '3310'.
    if (field.kind !== 'select-option') {
      const pRe = new RegExp(`\\b${name}\\s*=\\s*('(?:''|[^'])*'|[a-zA-Z0-9_\\-]+)`, 'i');
      const pm = initBody.match(pRe);
      if (pm && !field.defaultLow) field.defaultLow = unquoteAbapLiteral(pm[1]);
    }
  }
}

export function parseSelectionScreen(code) {
  const stmts = extractStatements(code);
  const blocks = [];
  let currentBlock = null;
  const fieldMap = new Map();

  const ensureBlock = (title = 'Selection Criteria') => {
    if (!currentBlock) {
      currentBlock = { title, fields: [] };
      blocks.push(currentBlock);
    }
    return currentBlock;
  };

  for (const { text, comment } of stmts) {
    // SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE text-001.
    const beginBlock = text.match(/^SELECTION-SCREEN\s+BEGIN\s+OF\s+BLOCK\s+([a-zA-Z0-9_]+)(.*)$/i);
    if (beginBlock) {
      const blockId = beginBlock[1].toUpperCase();
      const titleFromComment = comment ? comment.replace(/^[-:=]+\s*/, '').trim() : '';
      const title = titleFromComment || `Selection Block ${blockId}`;
      currentBlock = { id: blockId, title, fields: [] };
      blocks.push(currentBlock);
      continue;
    }

    if (/^SELECTION-SCREEN\s+END\s+OF\s+BLOCK\b/i.test(text)) {
      currentBlock = null;
      continue;
    }

    // PARAMETERS: ... or PARAMETER ...
    const paramChain = text.match(/^PARAMETERS?\s*:\s*([\s\S]+)$/i);
    if (paramChain) {
      const blk = ensureBlock();
      for (const item of splitChainItems(paramChain[1])) {
        const parsed = parseParameterClause(item, '');
        if (parsed) {
          blk.fields.push(parsed);
          fieldMap.set(parsed.name, parsed);
        }
      }
      continue;
    }

    const paramSingle = text.match(/^PARAMETERS?\s+([\s\S]+)$/i);
    if (paramSingle) {
      const blk = ensureBlock();
      const parsed = parseParameterClause(paramSingle[1], comment);
      if (parsed) {
        blk.fields.push(parsed);
        fieldMap.set(parsed.name, parsed);
      }
      continue;
    }

    // SELECT-OPTIONS: ... or SELECT-OPTIONS ...
    const soChain = text.match(/^SELECT-OPTIONS\s*:\s*([\s\S]+)$/i);
    if (soChain) {
      const blk = ensureBlock();
      for (const item of splitChainItems(soChain[1])) {
        const parsed = parseSelectOptionClause(item, '');
        if (parsed) {
          blk.fields.push(parsed);
          fieldMap.set(parsed.name, parsed);
        }
      }
      continue;
    }

    const soSingle = text.match(/^SELECT-OPTIONS\s+([\s\S]+)$/i);
    if (soSingle) {
      const blk = ensureBlock();
      const parsed = parseSelectOptionClause(soSingle[1], comment);
      if (parsed) {
        blk.fields.push(parsed);
        fieldMap.set(parsed.name, parsed);
      }
      continue;
    }
  }

  enrichDefaultsFromInitialization(code, fieldMap);

  // Filter out empty blocks
  const nonEmptyBlocks = blocks.filter((b) => b.fields.length > 0);
  return {
    hasSelectionScreen: nonEmptyBlocks.length > 0,
    blocks: nonEmptyBlocks,
  };
}

/**
 * Validates OBLIGATORY selection fields against provided selection input + defaults.
 */
export function validateSelection(parsed, selection = {}) {
  const errors = [];
  if (!parsed || !parsed.hasSelectionScreen) return errors;

  // Build case-insensitive lookup of provided selection
  const provided = new Map();
  for (const [k, v] of Object.entries(selection || {})) {
    provided.set(k.toUpperCase(), v);
  }

  for (const block of parsed.blocks) {
    for (const field of block.fields) {
      if (!field.obligatory) continue;
      const hasExplicit = provided.has(field.name);
      const val = hasExplicit ? provided.get(field.name) : field.defaultLow;

      if (field.kind === 'select-option') {
        if (Array.isArray(val)) {
          const anyNonEmpty = val.some((r) => r && (String(r.low ?? '').trim() !== '' || String(r.high ?? '').trim() !== ''));
          if (!anyNonEmpty) {
            errors.push({ type: 'E', text: `Fill out all required entry fields (${field.name})` });
          }
        } else if (val && typeof val === 'object') {
          if (!String(val.low ?? '').trim() && !String(val.high ?? '').trim()) {
            errors.push({ type: 'E', text: `Fill out all required entry fields (${field.name})` });
          }
        } else if (!String(val ?? '').trim()) {
          errors.push({ type: 'E', text: `Fill out all required entry fields (${field.name})` });
        }
      } else {
        if (val === false || String(val ?? '').trim() === '') {
          errors.push({ type: 'E', text: `Fill out all required entry fields (${field.name})` });
        }
      }
    }
  }
  return errors;
}

function escapeAbapString(str) {
  return String(str ?? '').replace(/'/g, "''");
}

/**
 * Generates ABAP assignment statements to inject user selection screen values
 * into the program right after INITIALIZATION and before AT SELECTION-SCREEN / START-OF-SELECTION.
 */
export function buildSelectionInjectionAbap(parsed, selection) {
  if (!parsed || !parsed.hasSelectionScreen || !selection || Object.keys(selection).length === 0) {
    return '';
  }

  const provided = new Map();
  for (const [k, v] of Object.entries(selection)) {
    provided.set(k.toUpperCase(), v);
  }

  const lines = [];
  // Track radiobutton groups where the user selected one button
  const activeRadioGroups = new Map();
  for (const block of parsed.blocks) {
    for (const field of block.fields) {
      if (field.kind === 'radiobutton' && field.group && provided.has(field.name)) {
        const rawVal = provided.get(field.name);
        if (rawVal === true || rawVal === 'X' || rawVal === 'x') {
          activeRadioGroups.set(field.group, field.name);
        }
      }
    }
  }

  for (const block of parsed.blocks) {
    for (const field of block.fields) {
      const varName = field.name.toLowerCase();

      if (field.kind === 'radiobutton' && field.group && activeRadioGroups.has(field.group)) {
        const isSelected = activeRadioGroups.get(field.group) === field.name;
        lines.push(`${varName} = '${isSelected ? 'X' : ''}'.`);
        continue;
      }

      if (!provided.has(field.name)) continue;
      const val = provided.get(field.name);

      if (field.kind === 'checkbox' || field.kind === 'radiobutton') {
        const checked = val === true || val === 'X' || val === 'x' || val === 1;
        lines.push(`${varName} = '${checked ? 'X' : ''}'.`);
      } else if (field.kind === 'parameter') {
        const strVal = val == null ? '' : String(val);
        lines.push(`${varName} = '${escapeAbapString(strVal)}'.`);
      } else if (field.kind === 'select-option') {
        lines.push(`CLEAR ${varName}[].`);
        lines.push(`CLEAR ${varName}.`);
        let rows = [];
        if (Array.isArray(val)) {
          rows = val;
        } else if (val && typeof val === 'object') {
          rows = [val];
        } else if (typeof val === 'string' && val.trim() !== '') {
          rows = [{ sign: 'I', option: 'EQ', low: val.trim(), high: '' }];
        }

        for (const r of rows) {
          if (!r) continue;
          const low = String(r.low ?? '').trim();
          const high = String(r.high ?? '').trim();
          if (low === '' && high === '') continue;
          const sign = (String(r.sign || 'I').toUpperCase() === 'E') ? 'E' : 'I';
          let option = String(r.option || '').toUpperCase();
          if (!option) {
            if (high !== '') option = 'BT';
            else if (low.includes('*') || low.includes('+')) option = 'CP';
            else option = 'EQ';
          }
          lines.push(`${varName}-sign = '${sign}'.`);
          lines.push(`${varName}-option = '${option}'.`);
          lines.push(`${varName}-low = '${escapeAbapString(low)}'.`);
          lines.push(`${varName}-high = '${escapeAbapString(high)}'.`);
          lines.push(`APPEND ${varName}.`);
        }
      }
    }
  }

  return lines.join('\n');
}
