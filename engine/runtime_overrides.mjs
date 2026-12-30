import {
  unwrapAbapValue,
  extractTableRows,
  buildAlvColumns,
  computeAlvTotals,
  applyAbapFiltersAndSorts,
} from './runtime_bridge.mjs';
import { loadFormByName, renderCustomForm } from './sfp_manager.mjs';

export class SapErrorMessageAbort extends Error {
  constructor(text) {
    super(text);
    this.name = 'SapErrorMessageAbort';
  }
}

export class UnitTestAssertionError extends Error {
  constructor({ message, expected, actual }) {
    super(message || 'Assertion failed');
    this.name = 'UnitTestAssertionError';
    this.expected = expected;
    this.actual = actual;
  }
}

export function findAbapForm(abap, formName) {
  if (!abap?.Forms || !formName) return null;
  const upper = String(formName).trim().toUpperCase();
  if (typeof abap.Forms[upper] === 'function') return abap.Forms[upper];
  if (typeof abap.Forms[formName] === 'function') return abap.Forms[formName];
  const suffix = `-${upper}`;
  for (const [key, fn] of Object.entries(abap.Forms)) {
    if (key.toUpperCase().endsWith(suffix) && typeof fn === 'function') {
      return fn;
    }
  }
  return null;
}

function getTodayYyyymmdd() {
  const d = new Date();
  return (
    String(d.getFullYear()) +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0')
  );
}

function getNowHhmmss() {
  const d = new Date();
  return (
    String(d.getHours()).padStart(2, '0') +
    String(d.getMinutes()).padStart(2, '0') +
    String(d.getSeconds()).padStart(2, '0')
  );
}

function patchSyFields(abap, bridge) {
  const syStruct = abap.builtin.sy.get();
  if (!syStruct.repid) syStruct.repid = new abap.types.Character(40);
  if (!syStruct.ucomm) syStruct.ucomm = new abap.types.Character(70);
  if (!syStruct.dynnr) syStruct.dynnr = new abap.types.Character(4);
  if (!syStruct.pfkey) syStruct.pfkey = new abap.types.Character(20);
  if (!syStruct.title) syStruct.title = new abap.types.Character(70);
  if (!syStruct.lsind) syStruct.lsind = new abap.types.Integer();
  if (!syStruct.vline) syStruct.vline = new abap.types.Character(1).set('|');
  if (!syStruct.uline) syStruct.uline = new abap.types.Character(80).set('-'.repeat(80));

  const progName = String(bridge.filename || 'Z_PLAYGROUND')
    .replace(/\.(prog|clas|intf)\.abap$/i, '')
    .toUpperCase();

  syStruct.mandt.set('100');
  syStruct.langu.set('E');
  syStruct.uname.set(bridge.syUname || 'OMAR');
  syStruct.datum.set(getTodayYyyymmdd());
  syStruct.datlo.set(getTodayYyyymmdd());
  syStruct.uzeit.set(getNowHhmmss());
  syStruct.timlo.set(getNowHhmmss());
  syStruct.repid.set(progName);
  syStruct.cprog.set(progName);
  syStruct.ucomm.set('');
  syStruct.dynnr.set('0100');
  syStruct.sysid.set('SBX');
  syStruct.subrc.set(0);
}

function detectSourceUcomms(code = '') {
  const found = [];
  const seen = new Set();
  const re = /\b(?:e_ucomm|sy-ucomm|r_ucomm|ucomm)\s*=\s*'([A-Z0-9_&]{2,20})'/gi;
  let m;
  while ((m = re.exec(code)) !== null) {
    const cmd = m[1].toUpperCase();
    if (cmd.startsWith('&') || ['BACK', 'EXIT', 'CANCEL', 'CANC'].includes(cmd)) continue;
    if (!seen.has(cmd)) {
      seen.add(cmd);
      found.push(cmd);
    }
  }
  return found;
}

function ucommToButton(ucomm, labelOverride, iconOverride) {
  const cmd = String(ucomm || '').trim().toUpperCase();
  const presets = {
    SAVE: { label: 'Save', icon: 'save' },
    POPUP: { label: 'Popup Details', icon: 'popup' },
    ZCHANGE: { label: 'Change', icon: 'edit' },
    ZDELETE: { label: 'Delete', icon: 'delete' },
    ZPDF: { label: 'Print PDF', icon: 'print' },
    REFRESH: { label: 'Refresh', icon: 'refresh' },
  };
  const p = presets[cmd] || {
    label: cmd.replace(/^Z/, '').replace(/_/g, ' ') || cmd,
    icon: 'action',
  };
  return {
    ucomm: cmd,
    label: labelOverride || p.label,
    icon: iconOverride || p.icon,
  };
}

function hasEventHandlerFor(abap, eventName, targetInstance) {
  if (!abap.eventing || !targetInstance) return false;
  try {
    const handlers = abap.eventing.handlers || abap.eventing._handlers;
    if (!handlers) return true;
    const upper = eventName.toUpperCase();
    if (handlers instanceof Map) {
      for (const [key, list] of handlers.entries()) {
        if (String(key).toUpperCase().includes(upper) && list && list.length > 0) return true;
      }
    } else if (typeof handlers === 'object') {
      for (const [key, list] of Object.entries(handlers)) {
        if (String(key).toUpperCase().includes(upper) && Array.isArray(list) && list.length > 0) return true;
      }
    }
  } catch {
    // fallback true
  }
  return false;
}

function formatDemoValue(val) {
  const unwrapped = unwrapAbapValue(val);
  if (Array.isArray(unwrapped)) {
    if (unwrapped.length === 0) return '[Empty Table]';
    const keys = typeof unwrapped[0] === 'object' && unwrapped[0] !== null ? Object.keys(unwrapped[0]) : null;
    if (!keys) return unwrapped.join(', ');
    const lines = [keys.join(' | '), keys.map(() => '---').join('-+-')];
    for (const row of unwrapped) {
      lines.push(keys.map((k) => String(row[k] ?? '')).join(' | '));
    }
    return lines.join('\n');
  }
  if (typeof unwrapped === 'object' && unwrapped !== null) {
    return Object.entries(unwrapped)
      .map(([k, v]) => `${k}: ${v}`)
      .join(' | ');
  }
  return String(unwrapped ?? '');
}

function abapValuesEqual(a, b, tol = null) {
  const ua = unwrapAbapValue(a);
  const ub = unwrapAbapValue(b);
  if (typeof ua === 'number' && typeof ub === 'number') {
    if (tol !== null && !Number.isNaN(tol)) {
      return Math.abs(ua - ub) <= Math.abs(tol);
    }
    return Math.abs(ua - ub) < 1e-9;
  }
  const na = Number(ua);
  const nb = Number(ub);
  if (ua !== '' && ub !== '' && !Number.isNaN(na) && !Number.isNaN(nb)) {
    if (tol !== null && !Number.isNaN(tol)) {
      return Math.abs(na - nb) <= Math.abs(tol);
    }
    return Math.abs(na - nb) < 1e-9;
  }
  if (typeof ua === 'object' && typeof ub === 'object') {
    return JSON.stringify(ua) === JSON.stringify(ub);
  }
  return String(ua ?? '').trimEnd() === String(ub ?? '').trimEnd();
}

export function installRuntimeOverrides(abap, bridge) {
  patchSyFields(abap, bridge);

  // -------------------------------------------------------------------------
  // 1. Intercept ABAP MESSAGE statements
  // -------------------------------------------------------------------------
  const origMessage = abap.statements.message.bind(abap.statements);
  abap.statements.message = async (options) => {
    const type = String(unwrapAbapValue(options?.type) || 'S').toUpperCase().slice(0, 1);
    let text = '';
    if (options?.exceptionOrText) {
      const val = options.exceptionOrText;
      if (typeof val?.get === 'function' && typeof val.get()?.get_text === 'function') {
        const res = await val.get().get_text();
        text = String(unwrapAbapValue(res));
      } else {
        text = String(unwrapAbapValue(val));
      }
    } else if (options?.text) {
      text = String(unwrapAbapValue(options.text));
    } else if (options?.id && options?.number) {
      const id = String(unwrapAbapValue(options.id));
      const num = String(unwrapAbapValue(options.number));
      const w = (options.with || []).map((x) => String(unwrapAbapValue(x))).filter(Boolean);
      text = w.length > 0 ? w.join(' ') : `Message ${id} ${num}`;
    } else {
      text = 'SAP Message';
    }

    if (options?.into) {
      options.into.set(text);
      return;
    }

    bridge.addMessage(type, text);
    abap.builtin.sy.get().msgty.set(type);
    abap.builtin.sy.get().msgv1.set(text.slice(0, 50));

    if (type === 'E' || type === 'A' || type === 'X') {
      bridge.haltedByError = true;
      throw new SapErrorMessageAbort(text);
    }

    // Do not call origMessage for S/I/W to avoid runtime throwing on missing T100 table
    return undefined;
  };

  // -------------------------------------------------------------------------
  // 2. Hook CL_SALV_TABLE
  // -------------------------------------------------------------------------
  const SalvClass = abap.Classes['CL_SALV_TABLE'];
  if (SalvClass) {
    const origFactory = SalvClass.factory;
    SalvClass.factory = async function (INPUT) {
      const ret = await origFactory.call(this, INPUT);
      const inst = INPUT?.r_salv_table?.get?.();
      if (inst) {
        inst.__sandboxTableRef = INPUT?.t_table;
      }
      return ret;
    };

    SalvClass.prototype.display = async function () {
      const tableRef = this.__sandboxTableRef;
      const rawRows = extractTableRows(tableRef);

      // Extract column metadata from mo_columns->mt_columns
      const salvColumns = {};
      const colsObj = this.mo_columns?.get?.();
      const rowColorField = String(unwrapAbapValue(colsObj?.mv_color_column) || '').toUpperCase();
      if (colsObj?.mt_columns && typeof colsObj.mt_columns.array === 'function') {
        for (const entry of colsObj.mt_columns.array()) {
          const e = entry.get();
          const cname = String(unwrapAbapValue(e.columnname) || '').toUpperCase();
          const colInst = e.r_column?.get?.();
          if (cname && colInst) {
            salvColumns[cname] = {
              shortText: String(unwrapAbapValue(colInst.mv_short_text) || ''),
              mediumText: String(unwrapAbapValue(colInst.mv_medium_text) || ''),
              longText: String(unwrapAbapValue(colInst.mv_long_text) || ''),
              currencyColumn: String(unwrapAbapValue(colInst.mv_currency_column) || ''),
              quantityColumn: String(unwrapAbapValue(colInst.mv_quantity_column) || ''),
              visible: String(unwrapAbapValue(colInst.mv_visible) || 'X') === 'X',
              technical: String(unwrapAbapValue(colInst.mv_technical) || '') === 'X',
              hotspot: Number(unwrapAbapValue(colInst.mv_cell_type) || 0) === 5,
              checkbox: Number(unwrapAbapValue(colInst.mv_cell_type) || 0) === 1,
              key: String(unwrapAbapValue(colInst.mv_key) || '') === 'X',
              color: colInst.ms_color ? unwrapAbapValue(colInst.ms_color) : null,
              alignment: Number(unwrapAbapValue(colInst.mv_alignment) || 0),
              outputLength: Number(unwrapAbapValue(colInst.mv_output_length) || 0),
              zero: String(unwrapAbapValue(colInst.mv_zero) || 'X') === 'X',
              sign: String(unwrapAbapValue(colInst.mv_sign) || 'X') === 'X',
            };
          }
        }
      }

      // Extract aggregations from mo_aggregations->mt_aggregations
      const aggregations = {};
      const aggrObj = this.mo_aggregations?.get?.();
      if (aggrObj?.mt_aggregations && typeof aggrObj.mt_aggregations.array === 'function') {
        for (const entry of aggrObj.mt_aggregations.array()) {
          const e = entry.get();
          const cname = String(unwrapAbapValue(e.columnname) || '').toUpperCase();
          if (cname) aggregations[cname] = true;
        }
      }

      // Extract SALV filters & sorts
      const salvFilters = [];
      const filtObj = this.mo_filters?.get?.();
      if (filtObj?.mt_filters && typeof filtObj.mt_filters.array === 'function') {
        for (const entry of filtObj.mt_filters.array()) {
          salvFilters.push(unwrapAbapValue(entry));
        }
      }
      const salvSorts = [];
      const sortObj = this.mo_sorts?.get?.();
      if (sortObj?.mt_sorts && typeof sortObj.mt_sorts.array === 'function') {
        for (const entry of sortObj.mt_sorts.array()) {
          salvSorts.push(unwrapAbapValue(entry));
        }
      }

      // Extract custom toolbar buttons from mo_functions->mt_functions
      const toolbarButtons = [];
      const funcsObj = this.mo_functions?.get?.();
      if (funcsObj?.mt_functions && typeof funcsObj.mt_functions.array === 'function') {
        for (const entry of funcsObj.mt_functions.array()) {
          const e = entry.get();
          const fname = String(unwrapAbapValue(e.name) || '').toUpperCase();
          if (fname) {
            toolbarButtons.push(
              ucommToButton(
                fname,
                String(unwrapAbapValue(e.text) || unwrapAbapValue(e.tooltip) || fname),
                String(unwrapAbapValue(e.icon) || '')
              )
            );
          }
        }
      }

      const dispObj = this.mo_display?.get?.();
      const title = String(unwrapAbapValue(dispObj?.mv_list_header) || 'SAP ALV List Display');
      const zebra = String(unwrapAbapValue(dispObj?.mv_striped_pattern) || '') === 'X';
      const noHGridln = String(unwrapAbapValue(dispObj?.mv_horizontal_lines) || 'X') !== 'X';
      const noVGridln = String(unwrapAbapValue(dispObj?.mv_vertical_lines) || 'X') !== 'X';
      const selObj = this.mo_selections?.get?.();
      const salvSelMode = Number(unwrapAbapValue(selObj?.mv_mode) || 0);
      const selModeMap = { 0: '', 1: 'B', 2: 'A', 3: 'C', 4: 'D' };
      const selMode = selModeMap[salvSelMode] || '';

      const isPopup = String(unwrapAbapValue(this.mv_popup) || '') === 'X';
      const pfStatus = String(unwrapAbapValue(this.mv_pfstatus) || bridge.screenModules.pfStatus || '');

      let container = 'fullscreen';
      const contInst = this.mo_container?.get?.();
      if (isPopup) {
        container = 'popup';
      } else if (contInst && contInst.mv_container_type) {
        container = String(unwrapAbapValue(contInst.mv_container_type) || 'fullscreen');
      }

      const { rows, rowIndices, activeFilterCount, totalUnfilteredCount } = applyAbapFiltersAndSorts(
        rawRows,
        salvFilters,
        salvSorts
      );
      const columns = buildAlvColumns({
        rows: rawRows,
        itab: tableRef,
        salvColumns,
        aggregations,
        rowColorField,
      });
      const totals = computeAlvTotals(rows, columns);

      const eventsInst = this.mo_events?.get?.();
      const gridId = bridge.instanceToGridId.get(this) || bridge.nextGridId();

      const payload = {
        gridId,
        title,
        source: 'CL_SALV_TABLE',
        container,
        displayMode: isPopup ? 'popup' : 'normal',
        editable: false,
        hasSelectionBox: salvSelMode > 0,
        boxFieldname: '',
        rowColorField,
        cellColorField: '',
        layout: {
          zebra,
          selMode,
          noHGridln,
          noVGridln,
          noHeaders: false,
          noToolbar: false,
          noRowmark: false,
          totalsBef: false,
        },
        pfStatus,
        toolbarButtons,
        columns,
        rows,
        rowIndices,
        activeFilterCount,
        totalUnfilteredCount,
        totals,
        events: {
          doubleClick: hasEventHandlerFor(abap, 'DOUBLE_CLICK', eventsInst),
          linkClick: hasEventHandlerFor(abap, 'LINK_CLICK', eventsInst),
          userCommand: toolbarButtons.length > 0 || hasEventHandlerFor(abap, 'ADDED_FUNCTION', eventsInst),
          dataChanged: false,
        },
      };

      bridge.pushOrUpdateAlv(payload, {
        kind: 'SALV',
        instance: this,
        eventsInstance: eventsInst,
        tableRef,
        salvColumns,
        aggregations,
        filters: salvFilters,
        sorts: salvSorts,
        rowColorField,
        cellColorField: '',
        boxFieldname: '',
        fieldcat: [],
        selectedRows: [],
        gridPayload: payload,
      });
    };

    SalvClass.prototype.refresh = async function () {
      const gridId = bridge.instanceToGridId.get(this);
      if (gridId) bridge.refreshBinding(gridId);
    };

    SalvClass.prototype.close_screen = async function () {
      bridge.leaveScreen();
    };
  }

  // -------------------------------------------------------------------------
  // 3. Hook CL_GUI_ALV_GRID
  // -------------------------------------------------------------------------
  const GridClass = abap.Classes['CL_GUI_ALV_GRID'];
  if (GridClass) {
    const origSetTable = GridClass.prototype.set_table_for_first_display;
    GridClass.prototype.set_table_for_first_display = async function (INPUT) {
      if (origSetTable) await origSetTable.call(this, INPUT);

      const tableRef = INPUT?.it_outtab;
      this.__sandboxTableRef = tableRef;
      const rawRows = extractTableRows(tableRef);

      const fieldcatRaw = INPUT?.it_fieldcatalog ? extractTableRows(INPUT.it_fieldcatalog) : [];
      const layoutRaw = INPUT?.is_layout ? unwrapAbapValue(INPUT.is_layout) : {};
      const filterRaw = INPUT?.it_filter ? extractTableRows(INPUT.it_filter) : [];
      const sortRaw = INPUT?.it_sort ? extractTableRows(INPUT.it_sort) : [];

      const boxFieldname = String(layoutRaw?.BOX_FNAME || '').trim().toUpperCase();
      const rowColorField = String(layoutRaw?.INFO_FNAME || 'ROW_COLOR').trim().toUpperCase();
      const cellColorField = String(layoutRaw?.CTAB_FNAME || '').trim().toUpperCase();
      const selMode = String(layoutRaw?.SEL_MODE || '').trim().toUpperCase();
      const noRowmark = layoutRaw?.NO_ROWMARK === 'X';
      const title = String(layoutRaw?.GRID_TITLE || 'SAP ALV Grid');

      // Fire TOOLBAR event so custom ABAP on_toolbar handlers populate mt_toolbar!
      const toolbarButtons = [];
      const ToolbarSetClass = abap.Classes['CL_ALV_EVENT_TOOLBAR_SET'];
      if (ToolbarSetClass && typeof this.raise_toolbar === 'function') {
        try {
          const tbObj = await new ToolbarSetClass().constructor_();
          const tbRef = new abap.types.ABAPObject().set(tbObj);
          await this.raise_toolbar({ io_toolbar: tbRef });
          const tbRows = extractTableRows(tbObj.mt_toolbar);
          for (const btn of tbRows) {
            const fcode = String(btn.FUNCTION || '').trim().toUpperCase();
            if (fcode) {
              toolbarButtons.push(
                ucommToButton(fcode, String(btn.TEXT || btn.QUICKINFO || fcode), String(btn.ICON || ''))
              );
            }
          }
        } catch {
          // ignore toolbar event errors
        }
      }

      const { rows, rowIndices, activeFilterCount, totalUnfilteredCount } = applyAbapFiltersAndSorts(
        rawRows,
        filterRaw,
        sortRaw
      );

      const columns = buildAlvColumns({
        rows: rawRows,
        itab: tableRef,
        fieldcat: fieldcatRaw,
        boxFieldname,
        rowColorField,
        cellColorField,
      });

      const hasEditableCol = columns.some((c) => c.editable) || layoutRaw?.EDIT === 'X';
      if (layoutRaw?.EDIT === 'X') {
        for (const c of columns) c.editable = true;
      }

      // If editable or source handles custom USER_COMMAND buttons not explicitly added in on_toolbar
      const seenUcomms = new Set(toolbarButtons.map((b) => b.ucomm));
      if (hasEditableCol && !seenUcomms.has('SAVE')) {
        toolbarButtons.push(ucommToButton('SAVE', 'Save', 'save'));
        seenUcomms.add('SAVE');
      }

      const hasUserCmdHandler = hasEventHandlerFor(abap, 'USER_COMMAND', this);
      if (hasUserCmdHandler) {
        for (const cmd of detectSourceUcomms(bridge.code)) {
          if (!seenUcomms.has(cmd)) {
            toolbarButtons.push(ucommToButton(cmd));
            seenUcomms.add(cmd);
          }
        }
      }

      const totals = computeAlvTotals(rows, columns);

      // Determine container placement from mo_parent
      let container = 'screen0';
      const parentInst = this.mo_parent?.get?.();
      if (parentInst && parentInst.mv_container_type) {
        container = String(unwrapAbapValue(parentInst.mv_container_type) || 'screen0');
      }

      const hasSelectionBox = !noRowmark && (Boolean(boxFieldname) || ['A', 'B', 'C', 'D'].includes(selMode));
      const gridId = bridge.instanceToGridId.get(this) || bridge.nextGridId();
      const payload = {
        gridId,
        title,
        source: 'CL_GUI_ALV_GRID',
        container,
        displayMode: container === 'popup' ? 'popup' : 'normal',
        editable: hasEditableCol,
        hasSelectionBox,
        boxFieldname,
        rowColorField,
        cellColorField,
        layout: {
          zebra: layoutRaw?.ZEBRA === 'X',
          selMode,
          noToolbar: layoutRaw?.NO_TOOLBAR === 'X',
          noHeaders: layoutRaw?.NO_HEADERS === 'X',
          noHGridln: layoutRaw?.NO_HGRIDLN === 'X',
          noVGridln: layoutRaw?.NO_VGRIDLN === 'X',
          noRowmark,
          totalsBef: layoutRaw?.TOTALS_BEF === 'X',
          cwidthOpt: layoutRaw?.CWIDTH_OPT === 'X' || layoutRaw?.COL_OPT === 'X',
          smallTitle: layoutRaw?.SMALLTITLE === 'X',
        },
        pfStatus: bridge.screenModules.pfStatus || '',
        toolbarButtons,
        columns,
        rows,
        rowIndices,
        activeFilterCount,
        totalUnfilteredCount,
        totals,
        events: {
          doubleClick: hasEventHandlerFor(abap, 'DOUBLE_CLICK', this),
          linkClick: hasEventHandlerFor(abap, 'HOTSPOT_CLICK', this),
          userCommand: toolbarButtons.length > 0 || hasUserCmdHandler,
          dataChanged: hasEditableCol || hasEventHandlerFor(abap, 'DATA_CHANGED', this),
        },
      };

      bridge.pushOrUpdateAlv(payload, {
        kind: 'GUI_GRID',
        instance: this,
        tableRef,
        fieldcat: fieldcatRaw,
        layout: layoutRaw,
        filters: filterRaw,
        sorts: sortRaw,
        boxFieldname,
        rowColorField,
        cellColorField,
        salvColumns: {},
        aggregations: {},
        pendingGoodCells: [],
        selectedRows: [],
        gridPayload: payload,
      });
    };

    GridClass.prototype.refresh_table_display = async function () {
      const gridId = bridge.instanceToGridId.get(this);
      if (gridId) bridge.refreshBinding(gridId);
    };

    const origSetReady = GridClass.prototype.set_ready_for_input;
    GridClass.prototype.set_ready_for_input = async function (INPUT) {
      if (origSetReady) await origSetReady.call(this, INPUT);
      const gridId = bridge.instanceToGridId.get(this);
      const binding = gridId ? bridge.gridBindings.get(gridId) : null;
      if (binding) {
        const ready = Number(unwrapAbapValue(INPUT?.i_ready_for_input ?? 1)) === 1;
        binding.gridPayload.editable = ready && (binding.gridPayload.columns.some((c) => c.editable) || ready);
      }
    };

    GridClass.prototype.check_changed_data = async function (INPUT) {
      const gridId = bridge.instanceToGridId.get(this);
      const binding = gridId ? bridge.gridBindings.get(gridId) : null;
      if (binding && Array.isArray(binding.pendingGoodCells) && binding.pendingGoodCells.length > 0) {
        const ProtoClass = abap.Classes['CL_ALV_CHANGED_DATA_PROTOCOL'];
        if (ProtoClass && typeof this.raise_data_changed === 'function') {
          try {
            const protoObj = await new ProtoClass().constructor_();
            if (protoObj.mt_good_cells && typeof protoObj.mt_good_cells.append === 'function') {
              for (const cell of binding.pendingGoodCells) {
                const rowType = protoObj.mt_good_cells.getRowType().clone();
                const f = rowType.get();
                if (f.row_id) f.row_id.set(cell.row_id);
                if (f.fieldname) f.fieldname.set(cell.fieldname);
                if (f.value) f.value.set(cell.value);
                protoObj.mt_good_cells.append(rowType);
              }
            }
            const protoRef = new abap.types.ABAPObject().set(protoObj);
            await this.raise_data_changed({
              io_protocol: protoRef,
              iv_ucomm: abap.builtin.sy.get().ucomm,
            });
          } catch {
            // ignore if no handler
          }
        }
        binding.pendingGoodCells = [];
        bridge.refreshBinding(gridId);
      }
      if (INPUT?.e_valid && typeof INPUT.e_valid.set === 'function') {
        INPUT.e_valid.set('X');
      }
    };

    GridClass.prototype.get_selected_rows = async function (INPUT) {
      const gridId = bridge.instanceToGridId.get(this);
      const binding = gridId ? bridge.gridBindings.get(gridId) : null;
      const sel = binding?.selectedRows || [];
      if (INPUT?.et_index_rows && typeof INPUT.et_index_rows.clear === 'function') {
        INPUT.et_index_rows.clear();
        for (const rIdx of sel) {
          const row = INPUT.et_index_rows.getRowType().clone();
          if (row.get()?.index) row.get().index.set(rIdx);
          INPUT.et_index_rows.append(row);
        }
      }
      if (INPUT?.et_row_no && typeof INPUT.et_row_no.clear === 'function') {
        INPUT.et_row_no.clear();
        for (const rIdx of sel) {
          const row = INPUT.et_row_no.getRowType().clone();
          if (row.get()?.row_id) row.get().row_id.set(rIdx);
          INPUT.et_row_no.append(row);
        }
      }
    };

    GridClass.prototype.set_frontend_layout = async function (INPUT) {
      const gridId = bridge.instanceToGridId.get(this);
      const binding = gridId ? bridge.gridBindings.get(gridId) : null;
      if (binding && INPUT?.is_layout) {
        const layo = unwrapAbapValue(INPUT.is_layout) || {};
        binding.layout = layo;
        const gp = binding.gridPayload;
        if (layo.GRID_TITLE) gp.title = String(layo.GRID_TITLE);
        gp.layout = {
          ...(gp.layout || {}),
          zebra: layo.ZEBRA === 'X',
          selMode: String(layo.SEL_MODE || gp.layout?.selMode || '').trim().toUpperCase(),
          noToolbar: layo.NO_TOOLBAR === 'X',
          noHeaders: layo.NO_HEADERS === 'X',
          noHGridln: layo.NO_HGRIDLN === 'X',
          noVGridln: layo.NO_VGRIDLN === 'X',
          noRowmark: layo.NO_ROWMARK === 'X',
          totalsBef: layo.TOTALS_BEF === 'X',
        };
      }
    };

    GridClass.prototype.set_frontend_fieldcatalog = async function (INPUT) {
      const gridId = bridge.instanceToGridId.get(this);
      const binding = gridId ? bridge.gridBindings.get(gridId) : null;
      if (binding && INPUT?.it_fieldcatalog) {
        binding.fieldcat = extractTableRows(INPUT.it_fieldcatalog);
      }
    };
  }

  // -------------------------------------------------------------------------
  // 4. Hook CL_DEMO_OUTPUT (rich formatted console output for tables/structs)
  // -------------------------------------------------------------------------
  const DemoClass = abap.Classes['CL_DEMO_OUTPUT'];
  if (DemoClass) {
    const emitDemo = (val, name) => {
      const n = name ? String(unwrapAbapValue(name)).trim() : '';
      const formatted = val !== undefined ? formatDemoValue(val) : '';
      if (n && formatted) bridge.addConsoleLine(`${n}: ${formatted}`);
      else if (formatted) bridge.addConsoleLine(formatted);
      else if (n) bridge.addConsoleLine(n);
    };
    DemoClass.write = async (INPUT) => emitDemo(INPUT?.data, INPUT?.name);
    DemoClass.write_data = async (INPUT) => emitDemo(INPUT?.value, INPUT?.name);
    DemoClass.write_text = async (INPUT) => emitDemo(INPUT?.text);
    DemoClass.display = async (INPUT) => emitDemo(INPUT?.data, INPUT?.name);
    DemoClass.display_data = async (INPUT) => emitDemo(INPUT?.value, INPUT?.name);
    DemoClass.display_text = async (INPUT) => emitDemo(INPUT?.text);
    DemoClass.begin_section = async (INPUT) => {
      const t = String(unwrapAbapValue(INPUT?.title) || '').trim();
      if (t) bridge.addConsoleLine(`=== ${t} ===`);
    };
    DemoClass.line = async () => bridge.addConsoleLine('----------------------------------------');
  }

  // -------------------------------------------------------------------------
  // 5. Hook CL_ABAP_UNIT_ASSERT for ABAP Unit Test Runner
  // -------------------------------------------------------------------------
  const UnitClass = abap.Classes['CL_ABAP_UNIT_ASSERT'];
  if (UnitClass) {
    const failAssert = (msg, expected, actual) => {
      const err = new UnitTestAssertionError({
        message: msg || `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
        expected: expected !== undefined ? String(expected) : undefined,
        actual: actual !== undefined ? String(actual) : undefined,
      });
      if (bridge.inUnitTest) {
        throw err;
      }
      bridge.addConsoleLine(`ASSERTION FAILED: ${err.message}`);
    };

    UnitClass.assert_equals = async (INPUT) => {
      const tol = INPUT?.tol !== undefined ? Number(unwrapAbapValue(INPUT.tol)) : null;
      if (!abapValuesEqual(INPUT?.act, INPUT?.exp, tol)) {
        const exp = unwrapAbapValue(INPUT?.exp);
        const act = unwrapAbapValue(INPUT?.act);
        const msg = String(unwrapAbapValue(INPUT?.msg) || `Expected <${exp}>, but actual was <${act}>`);
        failAssert(msg, exp, act);
      }
    };

    UnitClass.assert_differs = async (INPUT) => {
      if (abapValuesEqual(INPUT?.act, INPUT?.exp)) {
        const exp = unwrapAbapValue(INPUT?.exp);
        const act = unwrapAbapValue(INPUT?.act);
        const msg = String(unwrapAbapValue(INPUT?.msg) || `Expected value to differ from <${exp}>`);
        failAssert(msg, `!= ${exp}`, act);
      }
    };

    UnitClass.assert_true = async (INPUT) => {
      const act = String(unwrapAbapValue(INPUT?.act) || '');
      if (act !== 'X') {
        const msg = String(unwrapAbapValue(INPUT?.msg) || `Expected ABAP_TRUE ('X'), got '${act}'`);
        failAssert(msg, 'X', act);
      }
    };

    UnitClass.assert_false = async (INPUT) => {
      const act = String(unwrapAbapValue(INPUT?.act) || '');
      if (act !== '') {
        const msg = String(unwrapAbapValue(INPUT?.msg) || `Expected ABAP_FALSE (''), got '${act}'`);
        failAssert(msg, '', act);
      }
    };

    UnitClass.assert_initial = async (INPUT) => {
      const act = unwrapAbapValue(INPUT?.act);
      const isInit = act === '' || act === 0 || (Array.isArray(act) && act.length === 0);
      if (!isInit) {
        const msg = String(unwrapAbapValue(INPUT?.msg) || `Expected initial value, got '${act}'`);
        failAssert(msg, '<initial>', act);
      }
    };

    UnitClass.assert_not_initial = async (INPUT) => {
      const act = unwrapAbapValue(INPUT?.act);
      const isInit = act === '' || act === 0 || (Array.isArray(act) && act.length === 0);
      if (isInit) {
        const msg = String(unwrapAbapValue(INPUT?.msg) || `Expected non-initial value`);
        failAssert(msg, '<not initial>', act);
      }
    };

    UnitClass.assert_bound = async (INPUT) => {
      const bound = Boolean(INPUT?.act?.get?.());
      if (!bound) {
        const msg = String(unwrapAbapValue(INPUT?.msg) || 'Expected object reference to be bound');
        failAssert(msg, 'BOUND', 'INITIAL');
      }
    };

    UnitClass.assert_not_bound = async (INPUT) => {
      const bound = Boolean(INPUT?.act?.get?.());
      if (bound) {
        const msg = String(unwrapAbapValue(INPUT?.msg) || 'Expected object reference to be unbound');
        failAssert(msg, 'INITIAL', 'BOUND');
      }
    };

    UnitClass.assert_subrc = async (INPUT) => {
      const exp = INPUT?.exp !== undefined ? Number(unwrapAbapValue(INPUT.exp)) : 0;
      const act = INPUT?.act !== undefined ? Number(unwrapAbapValue(INPUT.act)) : Number(abap.builtin.sy.get().subrc.get());
      if (act !== exp) {
        const msg = String(unwrapAbapValue(INPUT?.msg) || `Expected SY-SUBRC = ${exp}, got ${act}`);
        failAssert(msg, exp, act);
      }
    };

    UnitClass.fail = async (INPUT) => {
      const msg = String(unwrapAbapValue(INPUT?.msg) || 'Explicit test failure');
      failAssert(msg, 'PASS', 'FAIL');
    };
  }

  // -------------------------------------------------------------------------
  // 6. Hook SAP Function Modules (REUSE_ALV_*, FP_*, Screen helpers)
  // -------------------------------------------------------------------------
  abap.FunctionModules['REUSE_ALV_GRID_DISPLAY'] = async (INPUT) => {
    const exp = INPUT?.exporting || {};
    const tbl = INPUT?.tables || {};
    const tableRef = tbl.t_outtab;
    const rawRows = extractTableRows(tableRef);
    const fieldcatRaw = exp.it_fieldcat ? extractTableRows(exp.it_fieldcat) : [];
    const layoutRaw = exp.is_layout ? unwrapAbapValue(exp.is_layout) : {};
    const filterRaw = exp.it_filter ? extractTableRows(exp.it_filter) : [];
    const sortRaw = exp.it_sort ? extractTableRows(exp.it_sort) : [];

    const title = String(unwrapAbapValue(exp.i_grid_title) || layoutRaw?.WINDOW_TITLEBAR || 'SAP REUSE ALV Display');
    const userCommandForm = String(unwrapAbapValue(exp.i_callback_user_command) || '').trim().toLowerCase();
    const pfStatusForm = String(unwrapAbapValue(exp.i_callback_pf_status_set) || '').trim().toLowerCase();
    const startCol = Number(unwrapAbapValue(exp.i_screen_start_column) || 0);
    const isPopup = startCol > 0;

    // Invoke optional PF-STATUS callback form
    const pfFn = findAbapForm(abap, pfStatusForm);
    if (pfFn) {
      try {
        await pfFn({ rt_extab: new abap.types.Table(new abap.types.Character(70)) });
      } catch {
        // ignore
      }
    }

    const boxFieldname = String(layoutRaw?.BOX_FIELDNAME || layoutRaw?.BOX_FNAME || '').trim().toUpperCase();
    const rowColorField = String(layoutRaw?.INFO_FIELDNAME || layoutRaw?.INFO_FNAME || 'ROW_COLOR').trim().toUpperCase();
    const cellColorField = String(layoutRaw?.COLTAB_FIELDNAME || layoutRaw?.CTAB_FNAME || '').trim().toUpperCase();
    const { rows, rowIndices, activeFilterCount, totalUnfilteredCount } = applyAbapFiltersAndSorts(
      rawRows,
      filterRaw,
      sortRaw
    );
    const columns = buildAlvColumns({
      rows: rawRows,
      itab: tableRef,
      fieldcat: fieldcatRaw,
      boxFieldname,
      rowColorField,
      cellColorField,
    });
    const hasEditableCol = columns.some((c) => c.editable) || layoutRaw?.EDIT === 'X';
    if (layoutRaw?.EDIT === 'X') {
      for (const c of columns) c.editable = true;
    }
    const totals = computeAlvTotals(rows, columns);

    const toolbarButtons = [];
    if (hasEditableCol) toolbarButtons.push(ucommToButton('SAVE', 'Save', 'save'));
    if (userCommandForm) {
      for (const cmd of detectSourceUcomms(bridge.code)) {
        if (!toolbarButtons.some((b) => b.ucomm === cmd)) {
          toolbarButtons.push(ucommToButton(cmd));
        }
      }
    }

    const gridId = bridge.nextGridId();
    const payload = {
      gridId,
      title,
      source: 'REUSE_ALV_GRID_DISPLAY',
      container: isPopup ? 'popup' : 'fullscreen',
      displayMode: isPopup ? 'popup' : 'normal',
      editable: hasEditableCol,
      hasSelectionBox: Boolean(boxFieldname),
      boxFieldname,
      rowColorField,
      cellColorField,
      layout: {
        zebra: layoutRaw?.ZEBRA === 'X',
        selMode: boxFieldname ? 'A' : '',
        noToolbar: false,
        noHeaders: layoutRaw?.NO_COLHEAD === 'X',
        noHGridln: layoutRaw?.NO_HLINE === 'X',
        noVGridln: layoutRaw?.NO_VLINE === 'X',
        noRowmark: false,
        totalsBef: layoutRaw?.TOTALS_BEFORE_ITEMS === 'X',
      },
      pfStatus: bridge.screenModules.pfStatus || '',
      toolbarButtons,
      columns,
      rows,
      rowIndices,
      activeFilterCount,
      totalUnfilteredCount,
      totals,
      events: {
        doubleClick: Boolean(userCommandForm),
        linkClick: Boolean(userCommandForm),
        userCommand: Boolean(userCommandForm) || toolbarButtons.length > 0,
        dataChanged: hasEditableCol,
      },
    };

    bridge.pushOrUpdateAlv(payload, {
      kind: 'REUSE',
      instance: null,
      tableRef,
      fieldcat: fieldcatRaw,
      layout: layoutRaw,
      filters: filterRaw,
      sorts: sortRaw,
      boxFieldname,
      rowColorField,
      cellColorField,
      userCommandForm,
      pfStatusForm,
      salvColumns: {},
      aggregations: {},
      selectedRows: [],
      gridPayload: payload,
    });
  };

  abap.FunctionModules['REUSE_ALV_COMMENTARY_WRITE'] = async (INPUT) => {
    const itList = INPUT?.exporting?.it_list_commentary;
    const rows = extractTableRows(itList);
    for (const r of rows) {
      const line = [r.KEY, r.INFO].filter(Boolean).join(': ');
      if (line) bridge.addConsoleLine(line);
    }
  };

  abap.FunctionModules['GET_GLOBALS_FROM_SLVC_FULLSCR'] = async (INPUT) => {
    if (INPUT?.importing?.e_grid && bridge.lastAlvGrid) {
      INPUT.importing.e_grid.set(bridge.lastAlvGrid);
    }
  };

  abap.FunctionModules['LVC_FIELDCATALOG_MERGE'] = async (INPUT) => {
    const structName = String(unwrapAbapValue(INPUT?.exporting?.i_structure_name) || '').toUpperCase();
    const ctFcat = INPUT?.changing?.ct_fieldcat;
    if (!structName || !ctFcat || typeof ctFcat.append !== 'function') return;
    const ddic = abap.DDIC?.[structName];
    if (ddic?.type && typeof ddic.type.get === 'function') {
      const fields = ddic.type.get();
      let pos = 1;
      for (const fname of Object.keys(fields)) {
        const row = ctFcat.getRowType().clone();
        const f = row.get();
        if (f.fieldname) f.fieldname.set(fname.toUpperCase());
        if (f.col_pos) f.col_pos.set(pos++);
        if (f.coltext) f.coltext.set(fname.toUpperCase());
        ctFcat.append(row);
      }
    }
  };

  // Adobe Forms & SmartForms Driver Simulation (with Mini-SFP Custom Form Binding)
  const registerDynamicFormFm = (fmName, formName) => {
    abap.FunctionModules[fmName] = async (INPUT) => {
      const exp = INPUT?.exporting || {};
      const tbl = INPUT?.tables || {};

      // Find header structure, lines table, and iv_uname
      const headRaw = exp.is_head || exp.is_header || exp.gs_head || exp.header || {};
      const linesRaw = exp.it_lines || exp.it_items || exp.gt_lines || tbl.it_lines || tbl.t_lines || null;
      const head = unwrapAbapValue(headRaw);
      const lines = extractTableRows(linesRaw);

      const unameVal = exp.iv_uname !== undefined ? String(unwrapAbapValue(exp.iv_uname)).trim().toUpperCase() : bridge.syUname;
      const activeFormName = String(bridge.lastFormName || formName || 'ZIST_AF_FI').trim().toUpperCase();

      // Check if a custom Mini-SFP form definition exists in workspace/forms/<name>.form.json
      const customForm = loadFormByName(activeFormName);
      if (customForm) {
        const liveData = {
          IS_HEAD: typeof head === 'object' && head !== null ? head : {},
          IT_LINES: lines,
          IV_UNAME: unameVal,
        };
        for (const [k, v] of Object.entries(exp)) {
          const uk = k.toUpperCase();
          if (uk.startsWith('/1BCDWB/')) continue;
          liveData[uk] = unwrapAbapValue(v);
        }
        for (const [k, v] of Object.entries(tbl)) {
          const uk = k.toUpperCase();
          liveData[uk] = extractTableRows(v);
        }
        liveData.IV_UNAME = unameVal;
        bridge.forms.push(renderCustomForm(customForm, liveData));
        return;
      }

      // Phase 1 default FSD 2 Accounting Document Voucher fallback
      const hideInternalCopy = unameVal === 'ISLAM';

      bridge.forms.push({
        formName: activeFormName,
        title: 'ACCOUNTING DOCUMENT VOUCHER',
        head: typeof head === 'object' && head !== null ? head : {},
        header: typeof head === 'object' && head !== null ? head : {},
        lines,
        ivUname: unameVal,
        isIslam: hideInternalCopy,
        hideInternalCopy,
        showInternalCopy: !hideInternalCopy,
        internalNotice: 'Internal copy - for accounting use only',
      });
    };
  };

  abap.FunctionModules['FP_FUNCTION_MODULE_NAME'] = async (INPUT) => {
    const formName = String(unwrapAbapValue(INPUT?.exporting?.i_name) || 'ZIST_AF_FI').trim().toUpperCase();
    const fmName = '/1BCDWB/SF00000001';
    bridge.fpFormName = formName;
    bridge.lastFormName = formName;
    bridge.fpGeneratedFmName = fmName;
    if (INPUT?.importing?.e_funcname) {
      INPUT.importing.e_funcname.set(fmName);
    }
    registerDynamicFormFm(fmName, formName);
  };

  abap.FunctionModules['SSF_FUNCTION_MODULE_NAME'] = async (INPUT) => {
    const formName = String(unwrapAbapValue(INPUT?.exporting?.formname) || 'Z_SMARTFORM').trim().toUpperCase();
    const fmName = '/1BCDWB/SF00000001';
    bridge.fpFormName = formName;
    bridge.lastFormName = formName;
    bridge.fpGeneratedFmName = fmName;
    if (INPUT?.importing?.fm_name) {
      INPUT.importing.fm_name.set(fmName);
    }
    registerDynamicFormFm(fmName, formName);
  };

  abap.FunctionModules['FP_JOB_OPEN'] = async (INPUT) => {
    bridge.fpJobOpen = true;
    if (INPUT?.changing?.ie_outputparams) {
      bridge.fpOutputParams = unwrapAbapValue(INPUT.changing.ie_outputparams);
    }
  };

  abap.FunctionModules['FP_JOB_CLOSE'] = async () => {
    bridge.fpJobOpen = false;
  };

  // Pre-register default generated form FM in case program calls it directly
  registerDynamicFormFm('/1BCDWB/SF00000001', 'ZIST_AF_FI');

  // Internal Screen / Dynpro PBO-PAI Bridge FMs
  abap.FunctionModules['__SANDBOX_SET_PF_STATUS'] = async (INPUT) => {
    const st = String(unwrapAbapValue(INPUT?.exporting?.iv_status) || '').trim().toUpperCase();
    bridge.screenModules.pfStatus = st;
    abap.builtin.sy.get().pfkey.set(st);
  };

  abap.FunctionModules['__SANDBOX_SET_TITLEBAR'] = async (INPUT) => {
    const tb = String(unwrapAbapValue(INPUT?.exporting?.iv_title) || '').trim();
    bridge.screenModules.titlebar = tb;
    abap.builtin.sy.get().title.set(tb);
  };

  abap.FunctionModules['__SANDBOX_LEAVE_SCREEN'] = async () => {
    bridge.leaveScreen();
  };

  abap.FunctionModules['__SANDBOX_CALL_SCREEN'] = async (INPUT) => {
    const dynnr = String(unwrapAbapValue(INPUT?.exporting?.iv_dynnr) || '0100').trim().padStart(4, '0');
    const isPopup = String(unwrapAbapValue(INPUT?.exporting?.iv_popup) || '') === 'X';
    bridge.screenModules.currentDynnr = dynnr;
    abap.builtin.sy.get().dynnr.set(dynnr);

    const prevAlvCount = bridge.alvs.length;
    // Execute any PBO forms matching this dynnr (or all PBO forms if single-screen)
    for (const [modName, formName] of bridge.screenModules.pbo.entries()) {
      const matchesDynnr = modName.includes(dynnr) || modName.includes(String(parseInt(dynnr, 10)));
      const pboFn = findAbapForm(abap, formName);
      if ((matchesDynnr || bridge.screenModules.pbo.size <= 2) && pboFn) {
        await pboFn({});
      }
    }

    // If CALL SCREEN ... STARTING AT opened a new ALV, mark it as popup!
    if (isPopup && bridge.alvs.length > prevAlvCount) {
      const popupAlv = bridge.alvs.pop();
      popupAlv.container = 'popup';
      popupAlv.displayMode = 'popup';
      bridge.activePopupAlv = popupAlv;
    }
  };
}
