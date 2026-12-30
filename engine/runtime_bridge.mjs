import crypto from 'crypto';

/**
 * Unwraps any @abaplint/runtime value (Character, Integer, Packed, Date, Structure, Table, FieldSymbol)
 * into a clean JS primitive / plain object / array.
 */
export function unwrapAbapValue(val) {
  if (val === null || val === undefined) return '';
  if (typeof val !== 'object') return val;

  // FieldSymbol dereference
  if (typeof val.isAssigned === 'function' && typeof val.getPointer === 'function') {
    if (!val.isAssigned()) return '';
    return unwrapAbapValue(val.getPointer());
  }

  // Table / HashedTable
  if (typeof val.array === 'function') {
    return val.array().map((row) => unwrapAbapValue(row));
  }

  // Structure or Scalar
  if (typeof val.get === 'function') {
    const inner = val.get();
    if (inner === null || inner === undefined) return '';
    if (typeof inner === 'object' && !(inner instanceof Date)) {
      // ABAPObject reference
      if (inner.INTERNAL_ID !== undefined || inner.me !== undefined) {
        return `[Object ${inner.constructor?.INTERNAL_NAME || 'ABAPObject'}]`;
      }
      const obj = {};
      for (const [k, v] of Object.entries(inner)) {
        obj[k.toUpperCase()] = unwrapAbapValue(v);
      }
      return obj;
    }
    // Trim trailing spaces for ABAP fixed-length CHAR fields while preserving numbers
    if (typeof inner === 'string') {
      return inner.trimEnd();
    }
    return inner;
  }

  return String(val);
}

/**
 * Sets a plain JS value back onto an @abaplint/runtime scalar or structure field.
 */
export function setAbapFieldValue(abapField, jsValue) {
  if (!abapField || typeof abapField.set !== 'function') return;
  if (typeof abapField.isAssigned === 'function' && typeof abapField.getPointer === 'function') {
    if (abapField.isAssigned()) setAbapFieldValue(abapField.getPointer(), jsValue);
    return;
  }
  const val = jsValue === null || jsValue === undefined ? '' : jsValue;
  abapField.set(val);
}

/**
 * Extracts table rows as plain JS objects (with uppercase field keys) from an ABAP internal table.
 */
export function extractTableRows(itab) {
  if (!itab) return [];
  let target = itab;
  if (typeof target.isAssigned === 'function' && typeof target.getPointer === 'function') {
    if (!target.isAssigned()) return [];
    target = target.getPointer();
  }
  if (typeof target.array !== 'function') return [];
  return target.array().map((row) => {
    const plain = unwrapAbapValue(row);
    if (plain && typeof plain === 'object' && !Array.isArray(plain)) {
      return plain;
    }
    return { VALUE: plain };
  });
}

function humanizeColLabel(name) {
  const known = {
    EBELN: 'PO Number',
    EBELP: 'Item',
    BSART: 'Doc Type',
    BSTYP: 'Category',
    BEDAT: 'PO Date',
    LIFNR: 'Vendor',
    NAME1: 'Vendor Name',
    WAERS: 'Currency',
    HWAER: 'Currency',
    BUKRS: 'Company Code',
    BELNR: 'Doc Number',
    GJAHR: 'Fiscal Year',
    BLART: 'Doc Type',
    BLDAT: 'Doc Date',
    BUDAT: 'Posting Date',
    USNAM: 'User',
    XBLNR: 'Reference',
    BUZEI: 'Line Item',
    SHKZG: 'D/C',
    HKONT: 'G/L Account',
    DMBTR: 'Amount',
    WRBTR: 'Amount',
    KTOSL: 'Trans Key',
    MBLNR: 'Mat. Document',
    MJAHR: 'Mat. Year',
    ZEILE: 'Item',
    BWART: 'Mvmt Type',
    MATNR: 'Material',
    MAKTX: 'Material Desc',
    WERKS: 'Plant',
    LGORT: 'Storage Loc',
    MENGE: 'Quantity',
    BSTMG: 'Order Qty',
    MEINS: 'Unit',
    NETPR: 'Net Price',
    NETWR: 'Net Value',
    SMALL_VAL: 'Small Items',
    LARGE_VAL: 'Large Items',
    DISCOUNT: 'Discount',
    VAT: 'VAT (14%)',
    VAT_AMT: 'VAT (14%)',
    TOTAL_TO_PAY: 'Total to Pay',
    TOTAL_PAY: 'Total to Pay',
    STATUS: 'Status',
    REMARK: 'Remark',
    COMMENTS: 'Comments',
    RUNNING_STOCK: 'Running Stock',
    STOCK: 'Stock',
    DEBIT: 'Debit',
    CREDIT: 'Credit',
    BALANCE: 'Balance',
    PRICE_DIFF: 'Price Diff',
    PAYABLE: 'Payable',
    GRIR_OPEN: 'GR/IR Open',
  };
  const upper = String(name || '').toUpperCase();
  if (known[upper]) return known[upper];
  return upper
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Builds normalized ALV column metadata from rows + optional fieldcat / SALV column overrides.
 */
export function buildAlvColumns({
  rows = [],
  itab = null,
  fieldcat = [],
  salvColumns = {},
  aggregations = {},
  boxFieldname = '',
  rowColorField = '',
  cellColorField = '',
}) {
  const columns = [];
  const seen = new Set();
  const skipFields = new Set(
    [rowColorField, cellColorField, boxFieldname]
      .filter(Boolean)
      .map((s) => String(s).trim().toUpperCase())
  );

  // 1. If fieldcat is provided (CL_GUI_ALV_GRID / REUSE_ALV_GRID_DISPLAY), honor COL_POS order and ALL LVC/SLIS attributes
  if (Array.isArray(fieldcat) && fieldcat.length > 0) {
    const ordered = fieldcat
      .map((fc, idx) => ({ fc, idx, pos: Number(fc.COL_POS ?? fc.col_pos ?? 0) || 0 }))
      .sort((a, b) => {
        if (a.pos > 0 && b.pos > 0) return a.pos - b.pos || a.idx - b.idx;
        if (a.pos > 0) return -1;
        if (b.pos > 0) return 1;
        return a.idx - b.idx;
      });

    for (const { fc } of ordered) {
      const name = String(fc.FIELDNAME || fc.fieldname || '').trim().toUpperCase();
      if (!name || seen.has(name)) continue;
      if (fc.TECH === 'X' || fc.NO_OUT === 'X') continue;
      if (skipFields.has(name)) continue;
      seen.add(name);
      columns.push({
        name,
        label:
          String(
            fc.COLTEXT ||
              fc.SELTEXT_L ||
              fc.SELTEXT_M ||
              fc.SELTEXT_S ||
              fc.SCRTEXT_L ||
              fc.SCRTEXT_M ||
              fc.SCRTEXT_S ||
              fc.REPTEXT ||
              ''
          ).trim() || humanizeColLabel(name),
        type: inferColumnType(name, rows, fc.DATATYPE || fc.INTTYPE),
        editable: fc.EDIT === 'X' || fc.INPUT === 'X',
        hotspot: fc.HOTSPOT === 'X',
        doSum: fc.DO_SUM === 'X',
        key: fc.KEY === 'X',
        emphasize: String(fc.EMPHASIZE || '').trim().toUpperCase(),
        checkbox: fc.CHECKBOX === 'X',
        noZero: fc.NO_ZERO === 'X',
        noSign: fc.NO_SIGN === 'X',
        icon: fc.ICON === 'X',
        just: String(fc.JUST || '').trim().toUpperCase(),
        outputlen: Number(fc.OUTPUTLEN || 0) || 0,
        cfieldname: String(fc.CFIELDNAME || '').trim().toUpperCase(),
        qfieldname: String(fc.QFIELDNAME || '').trim().toUpperCase(),
      });
    }
  }

  // 2. Discover columns from row keys or ABAP itab line type if fieldcat was empty
  if (columns.length === 0) {
    let fieldNames = [];
    if (rows.length > 0) {
      fieldNames = Object.keys(rows[0]);
    } else if (itab && typeof itab.getRowType === 'function') {
      const rowType = itab.getRowType();
      if (rowType && typeof rowType.get === 'function') {
        const inner = rowType.get();
        if (inner && typeof inner === 'object') {
          fieldNames = Object.keys(inner).map((k) => k.toUpperCase());
        }
      }
    }

    for (const rawName of fieldNames) {
      const name = rawName.toUpperCase();
      if (seen.has(name)) continue;
      if (skipFields.has(name)) continue;
      const meta = salvColumns[name] || {};
      if (meta.technical === true || meta.visible === false) continue;
      seen.add(name);
      const agg = aggregations[name];
      let salvEmph = '';
      if (meta.color && Number(meta.color.COL) > 0) {
        const c = Number(meta.color.COL);
        const i = Number(meta.color.INT) ? 1 : 0;
        const v = Number(meta.color.INV) ? 1 : 0;
        salvEmph = `C${c}${i}${v}`;
      }
      const justMap = { 1: 'L', 2: 'R', 3: 'C' };
      columns.push({
        name,
        label: meta.longText || meta.mediumText || meta.shortText || humanizeColLabel(name),
        type: inferColumnType(name, rows),
        editable: Boolean(meta.editable),
        hotspot: Boolean(meta.hotspot),
        doSum: Boolean(agg),
        key: Boolean(meta.key),
        emphasize: salvEmph,
        checkbox: Boolean(meta.checkbox),
        noZero: meta.zero === false,
        noSign: meta.sign === false,
        icon: Boolean(meta.icon),
        just: justMap[Number(meta.alignment)] || '',
        outputlen: Number(meta.outputLength || 0) || 0,
        cfieldname: String(meta.currencyColumn || '').toUpperCase(),
        qfieldname: String(meta.quantityColumn || '').toUpperCase(),
      });
    }
  }

  return columns;
}

function matchSapFilterRule(rawVal, rule) {
  const opt = String(rule.option || 'EQ').trim().toUpperCase();
  const lowRaw = rule.low ?? '';
  const highRaw = rule.high ?? '';
  const isNum =
    typeof rawVal === 'number' ||
    (rawVal !== '' && !Number.isNaN(Number(rawVal)) && lowRaw !== '' && !Number.isNaN(Number(lowRaw)));
  const v = isNum ? Number(rawVal) : String(rawVal ?? '').trim().toUpperCase();
  const lo = isNum ? Number(lowRaw) : String(lowRaw).trim().toUpperCase();
  const hi = isNum ? Number(highRaw) : String(highRaw).trim().toUpperCase();

  switch (opt) {
    case 'EQ': return v === lo;
    case 'NE': return v !== lo;
    case 'GT': return v > lo;
    case 'GE': return v >= lo;
    case 'LT': return v < lo;
    case 'LE': return v <= lo;
    case 'BT': return v >= lo && v <= hi;
    case 'NB': return v < lo || v > hi;
    case 'CP':
    case 'NP': {
      const pattern = String(lowRaw)
        .trim()
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\+/g, '.');
      const re = new RegExp(`^${pattern}$`, 'i');
      const matched = re.test(String(rawVal ?? '').trim());
      return opt === 'CP' ? matched : !matched;
    }
    default:
      return String(rawVal ?? '').trim().toUpperCase() === String(lowRaw).trim().toUpperCase();
  }
}

/**
 * Applies ABAP programmatic ALV filters (LVC_T_FILT / CL_SALV_FILTERS) & sorts (LVC_T_SORT / CL_SALV_SORTS)
 * while preserving each row's exact 1-based index in the ABAP internal table!
 */
export function applyAbapFiltersAndSorts(rawRows = [], filters = [], sorts = []) {
  let entries = rawRows.map((row, idx) => ({ row, origIndex: idx + 1 }));

  const normFilters = (Array.isArray(filters) ? filters : [])
    .map((f) => ({
      field: String(f.FIELDNAME || f.COLUMNNAME || f.fieldname || f.columnname || '').trim().toUpperCase(),
      sign: String(f.SIGN || f.sign || 'I').trim().toUpperCase() || 'I',
      option: String(f.OPTION || f.option || 'EQ').trim().toUpperCase() || 'EQ',
      low: f.LOW ?? f.low ?? '',
      high: f.HIGH ?? f.high ?? '',
    }))
    .filter((f) => f.field);

  if (normFilters.length > 0) {
    const byField = new Map();
    for (const f of normFilters) {
      if (!byField.has(f.field)) byField.set(f.field, { inc: [], exc: [] });
      if (f.sign === 'E') byField.get(f.field).exc.push(f);
      else byField.get(f.field).inc.push(f);
    }

    entries = entries.filter(({ row }) => {
      for (const [field, bucket] of byField.entries()) {
        const val = row[field];
        if (bucket.inc.length > 0 && !bucket.inc.some((r) => matchSapFilterRule(val, r))) {
          return false;
        }
        if (bucket.exc.length > 0 && bucket.exc.some((r) => matchSapFilterRule(val, r))) {
          return false;
        }
      }
      return true;
    });
  }

  const normSorts = (Array.isArray(sorts) ? sorts : [])
    .map((s, idx) => ({
      field: String(s.FIELDNAME || s.COLUMNNAME || s.fieldname || s.columnname || '').trim().toUpperCase(),
      pos: Number(s.SPOS ?? s.POSITION ?? s.spos ?? s.position ?? idx + 1) || idx + 1,
      desc: s.DOWN === 'X' || s.down === 'X' || Number(s.SEQUENCE ?? s.sequence) === 2,
      idx,
    }))
    .filter((s) => s.field)
    .sort((a, b) => a.pos - b.pos || a.idx - b.idx);

  if (normSorts.length > 0) {
    entries.sort((a, b) => {
      for (const s of normSorts) {
        const va = a.row[s.field];
        const vb = b.row[s.field];
        let cmp = 0;
        if (typeof va === 'number' && typeof vb === 'number') {
          cmp = va - vb;
        } else {
          cmp = String(va ?? '').localeCompare(String(vb ?? ''));
        }
        if (cmp !== 0) return s.desc ? -cmp : cmp;
      }
      return a.origIndex - b.origIndex;
    });
  }

  return {
    rows: entries.map((e) => e.row),
    rowIndices: entries.map((e) => e.origIndex),
    activeFilterCount: normFilters.length,
    totalUnfilteredCount: rawRows.length,
  };
}

function inferColumnType(colName, rows, hint = '') {
  const h = String(hint || '').toUpperCase();
  if (['P', 'I', 'F', 'CURR', 'QUAN', 'DEC', 'INT4', 'INT2'].includes(h)) return 'N';
  if (['D', 'DATS'].includes(h)) return 'D';
  for (const r of rows) {
    const v = r[colName];
    if (typeof v === 'number') return 'N';
    if (v !== '' && v !== null && v !== undefined) break;
  }
  return 'C';
}

/**
 * Computes ALV column totals grouped by currency/unit column (or default 'ALL' bucket) for doSum columns.
 */
export function computeAlvTotals(rows, columns) {
  const totals = {};
  for (const col of columns) {
    if (!col.doSum) continue;
    const refCol = col.cfieldname || col.qfieldname || '';
    const buckets = {};
    for (const row of rows) {
      const raw = row[col.name];
      const num = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '0'));
      if (Number.isNaN(num)) continue;
      const key = (refCol && String(row[refCol] || '').trim()) || 'TOTAL';
      buckets[key] = (buckets[key] || 0) + num;
    }
    for (const k of Object.keys(buckets)) {
      buckets[k] = Math.round(buckets[k] * 1000) / 1000;
    }
    totals[col.name] = buckets;
  }
  return totals;
}

export class SandboxBridge {
  constructor({ sessionId, filename, syUname = 'OMAR', code = '' } = {}) {
    this.sessionId = sessionId || 'run_' + crypto.randomBytes(6).toString('hex');
    this.filename = filename || 'z_playground.prog.abap';
    this.syUname = String(syUname || 'OMAR').toUpperCase();
    this.code = code;

    this.console = [];
    this.messages = [];
    this.alvs = [];
    this.screenStack = [];
    this.activePopupAlv = null;
    this.forms = [];
    this.unitTests = [];
    this.sqlLog = [];
    this.dump = null;

    this.gridCounter = 0;
    this.gridBindings = new Map(); // gridId -> binding
    this.instanceToGridId = new WeakMap();
    this.lastAlvGrid = null; // for GET_GLOBALS_FROM_SLVC_FULLSCR

    // Adobe Form session state
    this.fpJobOpen = false;
    this.fpOutputParams = {};
    this.fpGeneratedFmName = null;
    this.fpFormName = null;

    // Screen / Dynpro PBO-PAI state
    this.screenModules = {
      pbo: new Map(),
      pai: new Map(),
      currentDynnr: '0100',
      pfStatus: '',
      titlebar: '',
    };

    // Live runtime handle (populated by runner.mjs)
    this.abap = null;
    this.haltedByError = false;
    this.inInteractiveEvent = false;
    this.lastTouchedAt = Date.now();
  }

  touch() {
    this.lastTouchedAt = Date.now();
  }

  addMessage(type, text) {
    const t = String(type || 'S').toUpperCase().slice(0, 1);
    const validType = ['S', 'I', 'W', 'E', 'A', 'X'].includes(t) ? t : 'S';
    this.messages.push({ type: validType === 'A' || validType === 'X' ? 'E' : validType, text: String(text || '') });
  }

  addConsoleLine(text) {
    const s = String(text ?? '');
    if (s.includes('\n')) {
      for (const line of s.split(/\r?\n/)) {
        this.console.push(line);
      }
    } else {
      this.console.push(s);
    }
  }

  nextGridId() {
    this.gridCounter += 1;
    return `alv_${this.gridCounter}`;
  }

  /**
   * Registers or updates an ALV payload on the bridge (handles fullscreen, docking, popup, and drill-down stack).
   */
  pushOrUpdateAlv(payload, binding = null) {
    const displayMode = payload.displayMode || (payload.container === 'popup' ? 'popup' : 'normal');

    if (binding) {
      this.gridBindings.set(payload.gridId, binding);
      if (binding.instance && typeof binding.instance === 'object') {
        this.instanceToGridId.set(binding.instance, payload.gridId);
      }
      if (binding.kind === 'GUI_GRID') {
        this.lastAlvGrid = binding.instance;
      }
    }

    if (displayMode === 'popup') {
      this.activePopupAlv = payload;
      return;
    }

    // If an ALV with the same gridId already exists, update it in place (e.g. refresh_table_display or docking detail refresh)
    const existingIdx = this.alvs.findIndex((g) => g.gridId === payload.gridId);
    if (existingIdx >= 0) {
      this.alvs[existingIdx] = payload;
      return;
    }

    // If a docking container already exists with the same container side, replace that docking grid
    if (payload.container === 'docking_bottom' || payload.container === 'docking_right') {
      const dockIdx = this.alvs.findIndex((g) => g.container === payload.container);
      if (dockIdx >= 0) {
        this.alvs[dockIdx] = payload;
        return;
      }
      this.alvs.push(payload);
      return;
    }

    // Fullscreen drill-down inside an interactive event pushes the previous screen onto screenStack!
    if (this.inInteractiveEvent && this.alvs.length > 0 && (payload.container === 'fullscreen' || payload.container === 'screen0')) {
      this.screenStack.push(this.alvs.map((a) => ({ ...a })));
      this.alvs = [payload];
      return;
    }

    this.alvs.push(payload);
  }

  /**
   * Pops the screen stack (F3 Back / LEAVE TO SCREEN 0) or closes active popup.
   */
  leaveScreen() {
    if (this.activePopupAlv) {
      this.activePopupAlv = null;
      return true;
    }
    if (this.screenStack.length > 0) {
      this.alvs = this.screenStack.pop();
      return true;
    }
    return false;
  }

  /**
   * Refreshes an existing grid binding from its live bound ABAP internal table.
   */
  refreshBinding(gridId) {
    const binding = this.gridBindings.get(gridId);
    if (!binding || !binding.tableRef) return null;

    const rawRows = extractTableRows(binding.tableRef);
    const { rows, rowIndices, activeFilterCount, totalUnfilteredCount } = applyAbapFiltersAndSorts(
      rawRows,
      binding.filters || [],
      binding.sorts || []
    );
    const columns = buildAlvColumns({
      rows: rawRows,
      itab: binding.tableRef,
      fieldcat: binding.fieldcat,
      salvColumns: binding.salvColumns,
      aggregations: binding.aggregations,
      boxFieldname: binding.boxFieldname,
      rowColorField: binding.rowColorField,
      cellColorField: binding.cellColorField,
    });
    if (binding.layout?.EDIT === 'X') {
      for (const c of columns) c.editable = true;
    }
    const totals = computeAlvTotals(rows, columns);

    const updated = {
      ...binding.gridPayload,
      columns,
      rows,
      rowIndices,
      activeFilterCount,
      totalUnfilteredCount,
      totals,
    };
    binding.gridPayload = updated;

    if (this.activePopupAlv && this.activePopupAlv.gridId === gridId) {
      this.activePopupAlv = updated;
    } else {
      const idx = this.alvs.findIndex((g) => g.gridId === gridId);
      if (idx >= 0) this.alvs[idx] = updated;
    }
    return updated;
  }

  /**
   * Syncs UI-selected 1-based row indices into binding.selectedRows, BOX_FNAME itab field, and SALV selections.
   */
  applySelectedRows(gridId, selectedRows = []) {
    const binding = this.gridBindings.get(gridId) || [...this.gridBindings.values()][0];
    if (!binding) return;

    const clean = Array.from(
      new Set(
        (Array.isArray(selectedRows) ? selectedRows : [])
          .map((n) => Number(n))
          .filter((n) => Number.isInteger(n) && n >= 1)
      )
    ).sort((a, b) => a - b);

    binding.selectedRows = clean;
    const selSet = new Set(clean);

    // 1. Sync BOX_FNAME / BOX_FIELDNAME ('X' / '') directly into bound ABAP internal table!
    if (binding.boxFieldname && binding.tableRef) {
      let itab = binding.tableRef;
      if (typeof itab.isAssigned === 'function' && typeof itab.getPointer === 'function') {
        itab = itab.isAssigned() ? itab.getPointer() : null;
      }
      if (itab && typeof itab.array === 'function') {
        const abapRows = itab.array();
        const boxLower = binding.boxFieldname.toLowerCase();
        for (let i = 0; i < abapRows.length; i++) {
          const fields = typeof abapRows[i]?.get === 'function' ? abapRows[i].get() : null;
          if (!fields || typeof fields !== 'object') continue;
          const targetKey = Object.keys(fields).find((k) => k.toLowerCase() === boxLower);
          if (targetKey) {
            setAbapFieldValue(fields[targetKey], selSet.has(i + 1) ? 'X' : '');
          }
        }
      }
    }

    // 2. Sync CL_SALV_SELECTIONS->mt_rows so lo_alv->get_selections( )->get_selected_rows( ) returns them!
    if (binding.kind === 'SALV' && binding.instance?.mo_selections?.get) {
      const selObj = binding.instance.mo_selections.get();
      if (selObj?.mt_rows && typeof selObj.mt_rows.clear === 'function' && typeof selObj.mt_rows.append === 'function') {
        selObj.mt_rows.clear();
        for (const rIdx of clean) {
          const elem = selObj.mt_rows.getRowType().clone();
          elem.set(rIdx);
          selObj.mt_rows.append(elem);
        }
      }
    }
  }

  /**
   * Applies UI-edited cells directly into the bound ABAP internal table and records good cells for DATA_CHANGED.
   */
  applyEditedCells(gridId, editedCells = []) {
    const binding = this.gridBindings.get(gridId);
    if (!binding || !binding.tableRef || !Array.isArray(editedCells) || editedCells.length === 0) {
      return [];
    }

    let itab = binding.tableRef;
    if (typeof itab.isAssigned === 'function' && typeof itab.getPointer === 'function') {
      itab = itab.getPointer();
    }
    if (typeof itab.array !== 'function') return [];

    const abapRows = itab.array();
    const goodCells = [];

    for (const edit of editedCells) {
      // Support both 1-based SAP rowIndex and 0-based (frontend sends 1-based per skill contract)
      const idx = Number(edit.rowIndex) >= 1 ? Number(edit.rowIndex) - 1 : Number(edit.rowIndex);
      if (idx < 0 || idx >= abapRows.length) continue;
      const rowStruct = abapRows[idx];
      const fields = typeof rowStruct.get === 'function' ? rowStruct.get() : null;
      if (!fields || typeof fields !== 'object') continue;

      const colLower = String(edit.columnName || '').toLowerCase();
      const targetKey = Object.keys(fields).find((k) => k.toLowerCase() === colLower);
      if (targetKey) {
        setAbapFieldValue(fields[targetKey], edit.value);
        goodCells.push({
          row_id: idx + 1,
          fieldname: targetKey.toUpperCase(),
          value: String(edit.value ?? ''),
        });
      }
    }

    binding.pendingGoodCells = goodCells;
    this.refreshBinding(gridId);
    return goodCells;
  }

  toResponsePayload(timingMs = 0) {
    return {
      ok: !this.dump && !this.haltedByError,
      sessionId: this.sessionId,
      issues: [],
      console: [...this.console],
      messages: this.messages.map((m) => ({ ...m })),
      alvs: this.alvs.map((a) => ({ ...a, rows: [...(a.rows || [])] })),
      activePopupAlv: this.activePopupAlv
        ? { ...this.activePopupAlv, rows: [...(this.activePopupAlv.rows || [])] }
        : null,
      screenDepth: this.screenStack.length,
      forms: [...this.forms],
      dump: this.dump ? { ...this.dump } : null,
      sqlLog: [...this.sqlLog],
      timingMs: Number(timingMs.toFixed(1)),
    };
  }
}
