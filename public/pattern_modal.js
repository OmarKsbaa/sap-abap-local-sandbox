/* ============================================================================
 * public/pattern_modal.js
 * Authentic SAP SE38 Pattern Dialog (Ctrl+F6):
 *  1) CALL FUNCTION (All Standard FMs + Live SFP Adobe Form 4-FM Drivers)
 *  2) ABAP Objects Patterns (Call Method / Create Object / Raise Exception / Raise Event)
 *     - Full SAP Standard Library Catalog (CL_SALV_*, CL_GUI_ALV_GRID, Containers, RTTS, Unit, CX_*)
 *     - Live SE24 Global Classes & Interfaces fetched dynamically from /api/se24/object
 *     - Local Classes parsed live from active ABAP buffer
 *  3) Exam Statement Boilerplates (SALV, GUI ALV, Docking, Adobe Form, SELECT/LOOP/TRY/Unit)
 * ============================================================================ */
(function () {
  "use strict";

  // ==================== STANDARD FUNCTION MODULES CATALOG ====================
  const FM_CATALOG = [
    {
      name: "REUSE_ALV_GRID_DISPLAY",
      desc: "Classic ALV Grid Display (Full Screen or Popup)",
      exporting: [
        { name: "i_callback_program", comment: "sy-repid", required: true },
        { name: "i_callback_pf_status_set", comment: "'SET_PF_STATUS'", optional: true },
        { name: "i_callback_user_command", comment: "'USER_COMMAND'", optional: true },
        { name: "i_structure_name", comment: "'EKKO'", optional: true },
        { name: "is_layout", comment: "ls_layout", optional: true },
        { name: "it_fieldcat", comment: "lt_fcat", required: true },
        { name: "i_screen_start_column", comment: "10", optional: true },
        { name: "i_screen_start_line", comment: "2", optional: true },
        { name: "i_screen_end_column", comment: "110", optional: true },
        { name: "i_screen_end_line", comment: "20", optional: true },
      ],
      tables: [{ name: "t_outtab", comment: "lt_output", required: true }],
      exceptions: ["program_error = 1", "OTHERS = 2"],
    },
    {
      name: "REUSE_ALV_FIELDCATALOG_MERGE",
      desc: "Auto-build SLIS Field Catalog from DDIC Structure",
      exporting: [
        { name: "i_program_name", comment: "sy-repid", optional: true },
        { name: "i_structure_name", comment: "'EKKO'", required: true },
      ],
      changing: [{ name: "ct_fieldcat", comment: "lt_fcat", required: true }],
      exceptions: ["inconsistent_interface = 1", "program_error = 2", "OTHERS = 3"],
    },
    {
      name: "GET_GLOBALS_FROM_SLVC_FULLSCR",
      desc: "Get CL_GUI_ALV_GRID reference inside REUSE_ALV_GRID_DISPLAY",
      importing: [{ name: "e_grid", comment: "lo_grid", required: true }],
    },
    {
      name: "FP_FUNCTION_MODULE_NAME",
      desc: "Adobe Form Step 1: Resolve Generated FM Name from Form Name",
      exporting: [{ name: "i_name", comment: "'ZIST_AF_FI_OMAR'", required: true }],
      importing: [{ name: "e_funcname", comment: "lv_fm_name", required: true }],
    },
    {
      name: "FP_JOB_OPEN",
      desc: "Adobe Form Step 2: Open Print / PDF Output Job",
      changing: [{ name: "ie_outputparams", comment: "ls_outparams", required: true }],
      exceptions: ["cancel = 1", "usage_error = 2", "system_error = 3", "internal_error = 4", "OTHERS = 5"],
    },
    {
      name: "FP_JOB_CLOSE",
      desc: "Adobe Form Step 4: Close Output Job & Render Form",
      importing: [{ name: "e_result", comment: "ls_joboutput", optional: true }],
      exceptions: ["usage_error = 1", "system_error = 2", "internal_error = 3", "OTHERS = 4"],
    },
    {
      name: "SSF_FUNCTION_MODULE_NAME",
      desc: "SmartForm: Resolve Generated FM Name",
      exporting: [{ name: "formname", comment: "'ZSMART_FORM'", required: true }],
      importing: [{ name: "fm_name", comment: "lv_fm_name", required: true }],
      exceptions: ["no_form = 1", "no_function_module = 2", "OTHERS = 3"],
    },
    {
      name: "CONVERSION_EXIT_ALPHA_INPUT",
      desc: "Add Leading Zeros (e.g. Document / Material / Vendor)",
      exporting: [{ name: "input", comment: "lv_in", required: true }],
      importing: [{ name: "output", comment: "lv_out", required: true }],
    },
    {
      name: "CONVERSION_EXIT_ALPHA_OUTPUT",
      desc: "Strip Leading Zeros for Display",
      exporting: [{ name: "input", comment: "lv_in", required: true }],
      importing: [{ name: "output", comment: "lv_out", required: true }],
    },
  ];

  // ==================== SAP STANDARD CLASSES & METHODS CATALOG ====================
  const STD_OOP_CATALOG = {
    CL_SALV_TABLE: {
      desc: "SAP Object-Oriented ALV Table (SALV)",
      defaultInstance: "lo_alv",
      methods: [
        {
          name: "FACTORY",
          isStatic: true,
          params: [
            { dir: "IMPORTING", name: "r_salv_table", hint: "lo_alv" },
            { dir: "CHANGING", name: "t_table", hint: "lt_output" },
          ],
          exceptions: ["cx_salv_msg"],
        },
        { name: "DISPLAY", isStatic: false, params: [] },
        {
          name: "SET_SCREEN_POPUP",
          isStatic: false,
          params: [
            { dir: "EXPORTING", name: "start_column", hint: "10" },
            { dir: "EXPORTING", name: "end_column", hint: "110" },
            { dir: "EXPORTING", name: "start_line", hint: "2" },
            { dir: "EXPORTING", name: "end_line", hint: "20" },
          ],
        },
        { name: "GET_COLUMNS", isStatic: false, returning: "lo_cols", params: [] },
        { name: "GET_FUNCTIONS", isStatic: false, returning: "lo_funcs", params: [] },
        { name: "GET_DISPLAY_SETTINGS", isStatic: false, returning: "lo_disp", params: [] },
        { name: "GET_SORTS", isStatic: false, returning: "lo_sorts", params: [] },
        { name: "GET_AGGREGATIONS", isStatic: false, returning: "lo_aggr", params: [] },
        { name: "GET_EVENTS", isStatic: false, returning: "lo_events", params: [] },
        { name: "REFRESH", isStatic: false, params: [] },
      ],
    },
    CL_SALV_COLUMNS_TABLE: {
      desc: "SALV Column Collection",
      defaultInstance: "lo_cols",
      methods: [
        { name: "SET_OPTIMIZE", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "abap_true" }] },
        {
          name: "GET_COLUMN",
          isStatic: false,
          returning: "lo_col",
          params: [{ dir: "EXPORTING", name: "columnname", hint: "'EBELN'" }],
          exceptions: ["cx_salv_not_found"],
        },
      ],
    },
    CL_SALV_COLUMN_TABLE: {
      desc: "SALV Single Column Configuration",
      defaultInstance: "lo_col",
      methods: [
        { name: "SET_SHORT_TEXT", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "'PO No.'" }] },
        { name: "SET_MEDIUM_TEXT", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "'Purchase Order'" }] },
        { name: "SET_LONG_TEXT", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "'Purchase Order Number'" }] },
        { name: "SET_CURRENCY_COLUMN", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "'WAERS'" }] },
        { name: "SET_QUANTITY_COLUMN", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "'MEINS'" }] },
        { name: "SET_CELL_TYPE", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "if_salv_c_cell_type=>hotspot" }] },
        { name: "SET_VISIBLE", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "abap_false" }] },
      ],
    },
    CL_SALV_FUNCTIONS_LIST: {
      desc: "SALV Toolbar & Custom Functions",
      defaultInstance: "lo_funcs",
      methods: [
        { name: "SET_ALL", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "abap_true" }] },
        {
          name: "ADD_FUNCTION",
          isStatic: false,
          params: [
            { dir: "EXPORTING", name: "name", hint: "'ZBTN'" },
            { dir: "EXPORTING", name: "icon", hint: "'@0P@'" },
            { dir: "EXPORTING", name: "text", hint: "'Approve'" },
            { dir: "EXPORTING", name: "tooltip", hint: "'Approve Selected'" },
            { dir: "EXPORTING", name: "position", hint: "if_salv_c_function_position=>right_of_salv_functions" },
          ],
          exceptions: ["cx_salv_existing", "cx_salv_wrong_call"],
        },
      ],
    },
    CL_SALV_DISPLAY_SETTINGS: {
      desc: "SALV Header & Zebra Stripes",
      defaultInstance: "lo_disp",
      methods: [
        { name: "SET_LIST_HEADER", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "'Report Title'" }] },
        { name: "SET_STRIPED_PATTERN", isStatic: false, params: [{ dir: "EXPORTING", name: "value", hint: "abap_true" }] },
      ],
    },
    CL_SALV_SORTS: {
      desc: "SALV Sorting & Subtotals",
      defaultInstance: "lo_sorts",
      methods: [
        {
          name: "ADD_SORT",
          isStatic: false,
          params: [
            { dir: "EXPORTING", name: "columnname", hint: "'EBELN'" },
            { dir: "EXPORTING", name: "sequence", hint: "if_salv_c_sort=>sort_up" },
            { dir: "EXPORTING", name: "subtotal", hint: "abap_true", optional: true },
          ],
          exceptions: ["cx_salv_not_found", "cx_salv_existing", "cx_salv_data_error"],
        },
      ],
    },
    CL_SALV_AGGREGATIONS: {
      desc: "SALV Totals / Aggregations",
      defaultInstance: "lo_aggr",
      methods: [
        {
          name: "ADD_AGGREGATION",
          isStatic: false,
          params: [
            { dir: "EXPORTING", name: "columnname", hint: "'NETWR'" },
            { dir: "EXPORTING", name: "aggregation", hint: "if_salv_c_aggregation=>total" },
          ],
          exceptions: ["cx_salv_data_error", "cx_salv_not_found", "cx_salv_existing"],
        },
      ],
    },
    CL_GUI_ALV_GRID: {
      desc: "Interactive / Editable OO ALV Grid Control",
      defaultInstance: "lo_grid",
      constructorParams: [{ dir: "EXPORTING", name: "i_parent", hint: "lo_container" }],
      methods: [
        {
          name: "SET_TABLE_FOR_FIRST_DISPLAY",
          isStatic: false,
          params: [
            { dir: "EXPORTING", name: "i_structure_name", hint: "'EKKO'", optional: true },
            { dir: "EXPORTING", name: "is_layout", hint: "ls_layout", optional: true },
            { dir: "CHANGING", name: "it_outtab", hint: "lt_output" },
            { dir: "CHANGING", name: "it_fieldcatalog", hint: "lt_fcat", optional: true },
          ],
        },
        { name: "REFRESH_TABLE_DISPLAY", isStatic: false, params: [] },
        {
          name: "CHECK_CHANGED_DATA",
          isStatic: false,
          params: [{ dir: "IMPORTING", name: "e_valid", hint: "lv_valid", optional: true }],
        },
        {
          name: "REGISTER_EDIT_EVENT",
          isStatic: false,
          params: [{ dir: "EXPORTING", name: "i_event_id", hint: "cl_gui_alv_grid=>mc_evt_modified" }],
        },
        {
          name: "GET_SELECTED_ROWS",
          isStatic: false,
          params: [{ dir: "IMPORTING", name: "et_index_rows", hint: "lt_rows" }],
        },
        {
          name: "SET_READY_FOR_INPUT",
          isStatic: false,
          params: [{ dir: "EXPORTING", name: "i_ready_for_input", hint: "1" }],
        },
      ],
      events: ["DOUBLE_CLICK", "HOTSPOT_CLICK", "USER_COMMAND", "TOOLBAR", "DATA_CHANGED"],
    },
    CL_GUI_DOCKING_CONTAINER: {
      desc: "Docking Container for Split / Dual ALV",
      defaultInstance: "lo_dock",
      constructorParams: [
        { dir: "EXPORTING", name: "side", hint: "cl_gui_docking_container=>dock_at_bottom" },
        { dir: "EXPORTING", name: "extension", hint: "260" },
      ],
      methods: [{ name: "FREE", isStatic: false, params: [] }],
    },
    CL_GUI_CUSTOM_CONTAINER: {
      desc: "Custom Screen Control Container",
      defaultInstance: "lo_cont",
      constructorParams: [{ dir: "EXPORTING", name: "container_name", hint: "'CC_ALV'" }],
      methods: [{ name: "FREE", isStatic: false, params: [] }],
    },
    CL_GUI_SPLITTER_CONTAINER: {
      desc: "Splitter Container (Top/Bottom or Left/Right ALV)",
      defaultInstance: "lo_split",
      constructorParams: [
        { dir: "EXPORTING", name: "parent", hint: "cl_gui_container=>default_screen" },
        { dir: "EXPORTING", name: "rows", hint: "2" },
        { dir: "EXPORTING", name: "columns", hint: "1" },
      ],
      methods: [
        {
          name: "GET_CONTAINER",
          isStatic: false,
          returning: "lo_pane",
          params: [
            { dir: "EXPORTING", name: "row", hint: "1" },
            { dir: "EXPORTING", name: "column", hint: "1" },
          ],
        },
      ],
    },
    CL_DEMO_OUTPUT: {
      desc: "Modern ABAP Demo Console Output",
      defaultInstance: "cl_demo_output",
      methods: [
        { name: "DISPLAY", isStatic: true, params: [{ dir: "EXPORTING", name: "data", hint: "lt_output" }] },
        { name: "WRITE", isStatic: true, params: [{ dir: "EXPORTING", name: "data", hint: "lt_output" }] },
        { name: "BEGIN_SECTION", isStatic: true, params: [{ dir: "EXPORTING", name: "title", hint: "'Results'" }] },
      ],
    },
    CL_ABAP_UNIT_ASSERT: {
      desc: "ABAP Unit Test Assertions",
      defaultInstance: "cl_abap_unit_assert",
      methods: [
        {
          name: "ASSERT_EQUALS",
          isStatic: true,
          params: [
            { dir: "EXPORTING", name: "act", hint: "lv_actual" },
            { dir: "EXPORTING", name: "exp", hint: "lv_expected" },
            { dir: "EXPORTING", name: "msg", hint: "'Values must match'", optional: true },
          ],
        },
        {
          name: "ASSERT_NOT_INITIAL",
          isStatic: true,
          params: [
            { dir: "EXPORTING", name: "act", hint: "lt_result" },
            { dir: "EXPORTING", name: "msg", hint: "'Table must not be empty'", optional: true },
          ],
        },
        {
          name: "ASSERT_TRUE",
          isStatic: true,
          params: [
            { dir: "EXPORTING", name: "act", hint: "lv_flag" },
            { dir: "EXPORTING", name: "msg", hint: "'Expected true'", optional: true },
          ],
        },
        {
          name: "FAIL",
          isStatic: true,
          params: [{ dir: "EXPORTING", name: "msg", hint: "'Unexpected path'", optional: true }],
        },
      ],
    },
    CL_ABAP_TYPEDESCR: {
      desc: "RTTS Runtime Type Services",
      defaultInstance: "lo_descr",
      methods: [
        {
          name: "DESCRIBE_BY_DATA",
          isStatic: true,
          returning: "lo_descr",
          params: [{ dir: "EXPORTING", name: "p_data", hint: "ls_data" }],
        },
        {
          name: "DESCRIBE_BY_NAME",
          isStatic: true,
          returning: "lo_descr",
          params: [{ dir: "EXPORTING", name: "p_name", hint: "'EKKO'" }],
        },
      ],
    },
  };

  // ==================== EXAM STATEMENT BOILERPLATES ====================
  const STATEMENT_PATTERNS = [
    {
      id: "salv_full",
      title: "CL_SALV_TABLE — Complete Display + Optimize + Header",
      category: "ALV",
      code: `DATA lo_alv TYPE REF TO cl_salv_table.
TRY.
    cl_salv_table=>factory(
      IMPORTING
        r_salv_table = lo_alv
      CHANGING
        t_table      = lt_output ).

    lo_alv->get_functions( )->set_all( abap_true ).
    lo_alv->get_columns( )->set_optimize( abap_true ).
    lo_alv->get_display_settings( )->set_striped_pattern( abap_true ).
    lo_alv->get_display_settings( )->set_list_header( 'Report Output' ).
    lo_alv->display( ).
  CATCH cx_salv_error INTO DATA(lx_salv).
    MESSAGE lx_salv->get_text( ) TYPE 'E'.
ENDTRY.`,
    },
    {
      id: "salv_popup",
      title: "CL_SALV_TABLE — Modal Popup ALV (SET_SCREEN_POPUP)",
      category: "ALV",
      code: `DATA lo_popup TYPE REF TO cl_salv_table.
TRY.
    cl_salv_table=>factory(
      IMPORTING
        r_salv_table = lo_popup
      CHANGING
        t_table      = lt_detail ).

    lo_popup->get_columns( )->set_optimize( abap_true ).
    lo_popup->set_screen_popup(
      start_column = 10
      end_column   = 110
      start_line   = 2
      end_line     = 20 ).
    lo_popup->display( ).
  CATCH cx_salv_error INTO DATA(lx_pop).
    MESSAGE lx_pop->get_text( ) TYPE 'E'.
ENDTRY.`,
    },
    {
      id: "gui_alv_full",
      title: "CL_GUI_ALV_GRID — Interactive Grid + Double-Click Handler",
      category: "ALV",
      code: `DATA(lo_dock) = NEW cl_gui_docking_container(
  side      = cl_gui_docking_container=>dock_at_bottom
  extension = 260 ).
DATA(lo_grid) = NEW cl_gui_alv_grid( i_parent = lo_dock ).

SET HANDLER lo_handler->on_double_click FOR lo_grid.
SET HANDLER lo_handler->on_user_command FOR lo_grid.

lo_grid->set_table_for_first_display(
  EXPORTING
    is_layout       = ls_layout
  CHANGING
    it_outtab       = lt_output
    it_fieldcatalog = lt_fcat ).`,
    },
    {
      id: "adobe_4fm",
      title: "Adobe Form — Complete 4-FM Driver (FP_JOB_OPEN .. FP_JOB_CLOSE)",
      category: "Forms",
      code: `DATA: lv_fm_name   TYPE rs38l_fnam,
      ls_outparams TYPE sfpoutputparams,
      ls_docparams TYPE sfpdocparams.

CALL FUNCTION 'FP_FUNCTION_MODULE_NAME'
  EXPORTING
    i_name     = 'ZIST_AF_FI_OMAR'
  IMPORTING
    e_funcname = lv_fm_name.

ls_outparams-nodialog = abap_true.
ls_outparams-preview  = abap_true.

CALL FUNCTION 'FP_JOB_OPEN'
  CHANGING
    ie_outputparams = ls_outparams
  EXCEPTIONS
    cancel          = 1
    usage_error     = 2
    system_error    = 3
    internal_error  = 4
    OTHERS          = 5.

IF sy-subrc = 0.
  CALL FUNCTION lv_fm_name
    EXPORTING
      /1bcdwb/docparams = ls_docparams
      is_head           = ls_head
      it_lines          = lt_lines
      iv_uname          = sy-uname
    EXCEPTIONS
      usage_error       = 1
      system_error      = 2
      internal_error    = 3
      OTHERS            = 4.

  CALL FUNCTION 'FP_JOB_CLOSE'
    EXCEPTIONS
      usage_error    = 1
      system_error   = 2
      internal_error = 3
      OTHERS         = 4.
ENDIF.`,
    },
    {
      id: "select_join",
      title: "Open SQL — SELECT ... INNER JOIN ... INTO TABLE @DATA(...)",
      category: "SQL",
      code: `SELECT a~ebeln,
       a~lifnr,
       a~bedat,
       b~ebelp,
       b~matnr,
       b~menge,
       b~netwr
  FROM ekko AS a
  INNER JOIN ekpo AS b
    ON b~ebeln = a~ebeln
  WHERE a~ebeln IN @s_ebeln
  INTO TABLE @DATA(lt_po).`,
    },
    {
      id: "loop_fs",
      title: "LOOP AT ... ASSIGNING FIELD-SYMBOL(<fs>)",
      category: "ABAP",
      code: `LOOP AT lt_data ASSIGNING FIELD-SYMBOL(<ls_row>).
  " Process <ls_row>
ENDLOOP.`,
    },
    {
      id: "try_catch",
      title: "TRY ... CATCH cx_root INTO DATA(lx_err)",
      category: "Exceptions",
      code: `TRY.
    " Risky call
  CATCH cx_root INTO DATA(lx_err).
    MESSAGE lx_err->get_text( ) TYPE 'E'.
ENDTRY.`,
    },
    {
      id: "local_class",
      title: "Local Class (DEFINITION + IMPLEMENTATION)",
      category: "OOP",
      code: `CLASS lcl_processor DEFINITION FINAL.
  PUBLIC SECTION.
    METHODS process
      IMPORTING iv_input  TYPE string
      RETURNING VALUE(rv_out) TYPE string.
ENDCLASS.

CLASS lcl_processor IMPLEMENTATION.
  METHOD process.
    rv_out = iv_input.
  ENDMETHOD.
ENDCLASS.`,
    },
    {
      id: "abap_unit",
      title: "ABAP Unit Test Class (FOR TESTING)",
      category: "Testing",
      code: `CLASS ltcl_unit_test DEFINITION FINAL FOR TESTING
  DURATION SHORT
  RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS test_calculation FOR TESTING.
ENDCLASS.

CLASS ltcl_unit_test IMPLEMENTATION.
  METHOD test_calculation.
    cl_abap_unit_assert=>assert_equals(
      act = 1 + 1
      exp = 2
      msg = 'Expected 2' ).
  ENDMETHOD.
ENDCLASS.`,
    },
  ];

  const state = {
    hooks: {},
    mode: "fm", // "fm" | "oop" | "stmt"
    oopAction: "call", // "call" | "create" | "exception" | "event"
    modernSyntax: true,
    includeOptional: false,
    se24Cache: new Map(),
    sfpForms: [],
    globalObjects: [],
    selectedFm: "REUSE_ALV_GRID_DISPLAY",
    selectedClass: "CL_SALV_TABLE",
    selectedMethod: "FACTORY",
    instanceName: "lo_alv",
    selectedStmt: "salv_full",
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parseLocalClasses(code) {
    const map = {};
    const lines = String(code || "").split(/\r?\n/);
    let cur = null;
    for (const raw of lines) {
      const clean = raw.replace(/".*$/, "").trim();
      if (!clean || clean.startsWith("*")) continue;
      let m;
      if ((m = clean.match(/^CLASS\s+(\w+)\s+DEFINITION\b/i))) {
        cur = m[1].toUpperCase();
        if (!map[cur]) {
          map[cur] = { desc: "Local Class (Active Program)", defaultInstance: "lo_" + cur.replace(/^LCL_/i, "").toLowerCase(), methods: [], events: [] };
        }
      } else if (/^ENDCLASS\b/i.test(clean)) {
        cur = null;
      } else if (cur && (m = clean.match(/^(CLASS-)?METHODS\s*:?\s*(\w+)/i))) {
        map[cur].methods.push({
          name: m[2].toUpperCase(),
          isStatic: Boolean(m[1]),
          params: [],
        });
      } else if (cur && (m = clean.match(/^(CLASS-)?EVENTS\s*:?\s*(\w+)/i))) {
        map[cur].events.push(m[2].toUpperCase());
      }
    }
    return map;
  }

  async function ensureSe24Model(className) {
    const upper = String(className || "").toUpperCase();
    if (!upper) return null;
    if (STD_OOP_CATALOG[upper]) return STD_OOP_CATALOG[upper];
    if (state.se24Cache.has(upper)) return state.se24Cache.get(upper);
    const isGlobal = state.globalObjects.some((g) => g.name.toUpperCase() === upper);
    if (!isGlobal) return null;
    try {
      const res = await fetch(`/api/se24/object?name=${encodeURIComponent(upper)}`);
      const data = await res.json();
      if (data.ok && data.model) {
        const m = data.model;
        const entry = {
          desc: `SE24 Global ${m.objectType || "CLAS"}${m.description ? " — " + m.description : ""}`,
          defaultInstance: "lo_" + upper.replace(/^Z(?:CL|IF|CX)_/i, "").toLowerCase(),
          isException: Boolean(m.isExceptionClass || /^Z?CX_/i.test(upper)),
          constructorParams: [],
          methods: [],
          events: (m.events || []).map((ev) => ev.name.toUpperCase()),
        };
        for (const meth of m.methods || []) {
          const mName = String(meth.name || "").toUpperCase();
          const params = (meth.parameters || []).map((p) => ({
            dir: String(p.direction || "IMPORTING").toUpperCase(),
            name: String(p.name || "").toLowerCase(),
            hint: `lv_${String(p.name || "val").toLowerCase()}`,
            optional: Boolean(p.optional),
          }));
          if (mName === "CONSTRUCTOR") {
            entry.constructorParams = params.map((p) => ({ ...p, dir: "EXPORTING" }));
            continue;
          }
          const ret = params.find((p) => p.dir === "RETURNING");
          const callParams = params
            .filter((p) => p.dir !== "RETURNING")
            .map((p) => ({
              ...p,
              // Flip caller perspective: method IMPORTING -> caller EXPORTING, method EXPORTING -> caller IMPORTING
              dir: p.dir === "IMPORTING" ? "EXPORTING" : p.dir === "EXPORTING" ? "IMPORTING" : p.dir,
            }));
          entry.methods.push({
            name: mName,
            isStatic: String(meth.level || "").toUpperCase() === "STATIC",
            returning: ret ? `DATA(${ret.name})` : "",
            params: callParams,
            exceptions: (meth.exceptions || []).map((x) => x.toLowerCase()),
          });
        }
        state.se24Cache.set(upper, entry);
        return entry;
      }
    } catch {
      // ignore
    }
    return null;
  }

  function buildFmCode(fmName) {
    const upper = String(fmName || "").trim().toUpperCase();
    // Check if it is a custom SFP Adobe Form driver entry
    if (upper.startsWith("SFP:")) {
      const formName = upper.slice(4);
      const found = state.sfpForms.find((f) => f.name.toUpperCase() === formName);
      if (found && found.driverSnippet) return found.driverSnippet;
      return `DATA: lv_fm_name   TYPE rs38l_fnam,\n      ls_outparams TYPE sfpoutputparams.\n\nCALL FUNCTION 'FP_FUNCTION_MODULE_NAME'\n  EXPORTING\n    i_name     = '${formName}'\n  IMPORTING\n    e_funcname = lv_fm_name.\n\nCALL FUNCTION 'FP_JOB_OPEN'\n  CHANGING\n    ie_outputparams = ls_outparams.\n\nCALL FUNCTION lv_fm_name\n  EXPORTING\n    is_head  = ls_head\n    it_lines = lt_lines\n    iv_uname = sy-uname.\n\nCALL FUNCTION 'FP_JOB_CLOSE'.`;
    }

    const fm = FM_CATALOG.find((x) => x.name === upper);
    if (!fm) {
      return `CALL FUNCTION '${upper || "Z_MY_FM"}'\n* EXPORTING\n*   iv_param = lv_val\n* IMPORTING\n*   ev_out   = lv_out\n  EXCEPTIONS\n    OTHERS   = 1.\nIF sy-subrc <> 0.\n  " Handle error\nENDIF.`;
    }

    const lines = [`CALL FUNCTION '${fm.name}'`];
    const renderSection = (label, items) => {
      if (!items || items.length === 0) return;
      const reqItems = items.filter((p) => !p.optional || state.includeOptional);
      const optItems = items.filter((p) => p.optional && !state.includeOptional);
      if (reqItems.length > 0) {
        lines.push(`  ${label}`);
        for (const p of reqItems) {
          lines.push(`    ${p.name.padEnd(26, " ")} = ${p.comment}`);
        }
      }
      if (optItems.length > 0) {
        if (reqItems.length === 0) lines.push(`* ${label}`);
        for (const p of optItems) {
          lines.push(`*   ${p.name.padEnd(24, " ")} = ${p.comment}`);
        }
      }
    };

    renderSection("EXPORTING", fm.exporting);
    renderSection("IMPORTING", fm.importing);
    renderSection("TABLES", fm.tables);
    renderSection("CHANGING", fm.changing);
    if (fm.exceptions && fm.exceptions.length > 0) {
      lines.push("  EXCEPTIONS");
      for (const ex of fm.exceptions) {
        lines.push(`    ${ex}`);
      }
    }
    lines[lines.length - 1] += ".";
    if (fm.exceptions && fm.exceptions.length > 0) {
      lines.push("IF sy-subrc <> 0.");
      lines.push('  " Handle function module error');
      lines.push("ENDIF.");
    }
    return lines.join("\n");
  }

  function buildOopCode(classEntry, className) {
    const cls = String(className || "CL_SALV_TABLE").toLowerCase();
    const inst = String(state.instanceName || classEntry?.defaultInstance || "lo_obj").trim() || "lo_obj";
    const action = state.oopAction;

    if (action === "create") {
      const cParams = (classEntry?.constructorParams || []).filter((p) => !p.optional || state.includeOptional);
      if (state.modernSyntax) {
        if (cParams.length === 0) return `DATA(${inst}) = NEW ${cls}( ).`;
        const pLines = cParams.map((p) => `  ${p.name.padEnd(16, " ")} = ${p.hint}`).join("\n");
        return `DATA(${inst}) = NEW ${cls}(\n${pLines} ).`;
      }
      if (cParams.length === 0) return `CREATE OBJECT ${inst} TYPE ${cls}.`;
      const pLines = cParams.map((p) => `    ${p.name.padEnd(16, " ")} = ${p.hint}`).join("\n");
      return `CREATE OBJECT ${inst} TYPE ${cls}\n  EXPORTING\n${pLines}.`;
    }

    if (action === "exception") {
      const excClass = /^z?cx_/i.test(cls) ? cls : "zcx_bad_amount";
      return `RAISE EXCEPTION TYPE ${excClass}\n  EXPORTING\n    iv_reason = 'Invalid input value'.`;
    }

    if (action === "event") {
      const evName = String(state.selectedMethod || (classEntry?.events?.[0]) || "LOW_STOCK").toLowerCase();
      return `RAISE EVENT ${evName}\n* EXPORTING\n*   ev_param = lv_val\n  .`;
    }

    // Call Method
    const mName = String(state.selectedMethod || classEntry?.methods?.[0]?.name || "DISPLAY").toLowerCase();
    const meth = (classEntry?.methods || []).find((m) => m.name.toLowerCase() === mName) || {
      name: mName,
      isStatic: false,
      params: [],
    };
    const target = meth.isStatic ? `${cls}=>${mName}` : `${inst}->${mName}`;
    const activeParams = (meth.params || []).filter((p) => !p.optional || state.includeOptional);

    let callBlock = "";
    if (state.modernSyntax) {
      const lhs = meth.returning ? `${meth.returning} = ` : "";
      if (activeParams.length === 0) {
        callBlock = `${lhs}${target}( ).`;
      } else {
        const groups = ["EXPORTING", "IMPORTING", "CHANGING"];
        const body = [];
        const onlyExporting = activeParams.every((p) => p.dir === "EXPORTING");
        if (onlyExporting) {
          for (const p of activeParams) {
            body.push(`  ${p.name.padEnd(18, " ")} = ${p.hint}`);
          }
        } else {
          for (const g of groups) {
            const items = activeParams.filter((p) => p.dir === g);
            if (!items.length) continue;
            body.push(`  ${g}`);
            for (const p of items) body.push(`    ${p.name.padEnd(16, " ")} = ${p.hint}`);
          }
        }
        callBlock = `${lhs}${target}(\n${body.join("\n")} ).`;
      }
    } else {
      const lines = [`CALL METHOD ${target}`];
      for (const g of ["EXPORTING", "IMPORTING", "CHANGING"]) {
        const items = activeParams.filter((p) => p.dir === g);
        if (!items.length) continue;
        lines.push(`  ${g}`);
        for (const p of items) lines.push(`    ${p.name.padEnd(16, " ")} = ${p.hint}`);
      }
      if (meth.returning) {
        lines.push(`  RECEIVING`);
        lines.push(`    result           = ${meth.returning.replace(/^DATA\((.*)\)$/i, "$1")}`);
      }
      lines[lines.length - 1] += ".";
      callBlock = lines.join("\n");
    }

    if (meth.exceptions && meth.exceptions.length > 0) {
      const indented = callBlock
        .split("\n")
        .map((l) => "    " + l)
        .join("\n");
      const catchList = meth.exceptions.join(" ");
      return `TRY.\n${indented}\n  CATCH ${catchList} INTO DATA(lx_err).\n    MESSAGE lx_err->get_text( ) TYPE 'E'.\nENDTRY.`;
    }
    return callBlock;
  }

  async function open() {
    const openModal = state.hooks.openModal;
    if (!openModal) return;

    // Refresh live SFP forms and global objects list
    state.globalObjects = state.hooks.getGlobals ? state.hooks.getGlobals() : [];
    state.se24Cache.clear();
    try {
      const res = await fetch("/api/sfp/forms");
      const data = await res.json();
      state.sfpForms = Array.isArray(data.forms) ? data.forms : [];
    } catch {
      state.sfpForms = [];
    }

    const localClasses = parseLocalClasses(state.hooks.getCode ? state.hooks.getCode() : "");
    const allClassNames = [
      ...Object.keys(STD_OOP_CATALOG),
      ...state.globalObjects.map((g) => g.name.toUpperCase()),
      ...Object.keys(localClasses),
    ].filter((v, idx, arr) => arr.indexOf(v) === idx);

    let currentPreview = "";

    const bodyHtml = `
      <div class="pat-dialog">
        <div class="pat-mode-tabs" role="tablist">
          <button type="button" class="pat-tab ${state.mode === "fm" ? "active" : ""}" data-pat-mode="fm">CALL FUNCTION (FM / Forms)</button>
          <button type="button" class="pat-tab ${state.mode === "oop" ? "active" : ""}" data-pat-mode="oop">ABAP Objects Patterns (OOP / SALV / GUI ALV)</button>
          <button type="button" class="pat-tab ${state.mode === "stmt" ? "active" : ""}" data-pat-mode="stmt">Exam Boilerplates</button>
        </div>

        <div id="pat-panel-fm" class="pat-panel ${state.mode === "fm" ? "" : "hidden"}">
          <div class="pat-row">
            <label>Function Module / Form Driver</label>
            <input type="text" id="pat-fm-input" list="pat-fm-datalist" value="${esc(state.selectedFm)}" placeholder="e.g. REUSE_ALV_GRID_DISPLAY, FP_JOB_OPEN..." />
            <datalist id="pat-fm-datalist">
              ${FM_CATALOG.map((f) => `<option value="${esc(f.name)}">${esc(f.desc)}</option>`).join("")}
              ${state.sfpForms.map((f) => `<option value="SFP:${esc(f.name)}">SFP 4-FM Driver: ${esc(f.title || f.name)}</option>`).join("")}
            </datalist>
          </div>
          <div class="pat-quick-chips" id="pat-fm-chips">
            ${FM_CATALOG.map((f) => `<button type="button" class="pat-chip ${f.name === state.selectedFm ? "active" : ""}" data-fm="${esc(f.name)}" title="${esc(f.desc)}">${esc(f.name)}</button>`).join("")}
            ${state.sfpForms.map((f) => `<button type="button" class="pat-chip pat-chip-sfp" data-fm="SFP:${esc(f.name)}" title="4-FM Driver for ${esc(f.name)}">SFP: ${esc(f.name)}</button>`).join("")}
          </div>
          <label class="pat-check"><input type="checkbox" id="pat-fm-opt" ${state.includeOptional ? "checked" : ""} /> Uncomment optional parameters</label>
        </div>

        <div id="pat-panel-oop" class="pat-panel ${state.mode === "oop" ? "" : "hidden"}">
          <div class="pat-oop-radios">
            <label><input type="radio" name="pat-oop-act" value="call" ${state.oopAction === "call" ? "checked" : ""} /> Call Method</label>
            <label><input type="radio" name="pat-oop-act" value="create" ${state.oopAction === "create" ? "checked" : ""} /> Create Object</label>
            <label><input type="radio" name="pat-oop-act" value="exception" ${state.oopAction === "exception" ? "checked" : ""} /> Raise Exception</label>
            <label><input type="radio" name="pat-oop-act" value="event" ${state.oopAction === "event" ? "checked" : ""} /> Raise Event</label>
            <label class="pat-check pat-check-inline"><input type="checkbox" id="pat-oop-modern" ${state.modernSyntax ? "checked" : ""} /> Modern 7.40+ Syntax</label>
          </div>
          <div class="pat-grid-3">
            <div class="pat-row">
              <label>Instance</label>
              <input type="text" id="pat-oop-inst" value="${esc(state.instanceName)}" placeholder="lo_alv" />
            </div>
            <div class="pat-row">
              <label>Class / Interface</label>
              <select id="pat-oop-cls">
                ${allClassNames.map((c) => `<option value="${esc(c)}" ${c === state.selectedClass ? "selected" : ""}>${esc(c)}</option>`).join("")}
              </select>
            </div>
            <div class="pat-row">
              <label id="pat-oop-meth-label">Method</label>
              <select id="pat-oop-meth"></select>
            </div>
          </div>
          <div class="pat-desc-line" id="pat-oop-desc"></div>
        </div>

        <div id="pat-panel-stmt" class="pat-panel ${state.mode === "stmt" ? "" : "hidden"}">
          <div class="pat-stmt-list" id="pat-stmt-list">
            ${STATEMENT_PATTERNS.map((s) => `
              <button type="button" class="pat-stmt-item ${s.id === state.selectedStmt ? "active" : ""}" data-stmt="${esc(s.id)}">
                <span class="pat-stmt-cat">${esc(s.category)}</span>
                <span>${esc(s.title)}</span>
              </button>
            `).join("")}
          </div>
        </div>

        <div class="pat-preview-wrap">
          <div class="pat-preview-head">
            <span>Generated ABAP Pattern (editable before insert)</span>
            <span class="pat-hint">Press Insert to place at Monaco cursor</span>
          </div>
          <textarea id="pat-preview" class="pat-preview" spellcheck="false"></textarea>
        </div>
      </div>
    `;

    const bodyWrap = document.createElement("div");
    bodyWrap.innerHTML = bodyHtml;

    const modalEl = document.getElementById("generic-modal");
    if (modalEl) modalEl.classList.add("generic-modal-wide");

    openModal({
      title: "Insert Statement — SAP Pattern (Ctrl+F6)",
      bodyEl: bodyWrap,
      confirmText: "Insert at Cursor",
      onConfirm() {
        const ta = document.getElementById("pat-preview");
        const codeToInsert = ta ? ta.value : currentPreview;
        if (codeToInsert && state.hooks.onInsert) {
          state.hooks.onInsert(codeToInsert);
        }
        return true;
      },
    });

    async function refreshOopMethods(autoPickFirst = false) {
      const clsName = document.getElementById("pat-oop-cls")?.value || state.selectedClass;
      state.selectedClass = clsName;
      const entry = STD_OOP_CATALOG[clsName] || localClasses[clsName] || (await ensureSe24Model(clsName)) || { desc: clsName, methods: [], events: [] };

      const descEl = document.getElementById("pat-oop-desc");
      if (descEl) descEl.textContent = entry.desc || clsName;

      const instEl = document.getElementById("pat-oop-inst");
      if (instEl && autoPickFirst && entry.defaultInstance) {
        instEl.value = entry.defaultInstance;
        state.instanceName = entry.defaultInstance;
      }

      const methSel = document.getElementById("pat-oop-meth");
      const methLbl = document.getElementById("pat-oop-meth-label");
      if (methSel) {
        if (state.oopAction === "event") {
          if (methLbl) methLbl.textContent = "Event";
          const evs = entry.events && entry.events.length ? entry.events : ["LOW_STOCK", "DOUBLE_CLICK", "USER_COMMAND"];
          methSel.innerHTML = evs.map((ev) => `<option value="${esc(ev)}">${esc(ev)}</option>`).join("");
          state.selectedMethod = evs[0];
        } else {
          if (methLbl) methLbl.textContent = "Method";
          const ms = entry.methods || [];
          methSel.innerHTML = ms.length
            ? ms.map((m) => `<option value="${esc(m.name)}">${esc(m.name)}${m.isStatic ? " (static)" : ""}</option>`).join("")
            : `<option value="EXECUTE">EXECUTE</option>`;
          if (autoPickFirst || !ms.some((m) => m.name === state.selectedMethod)) {
            state.selectedMethod = ms[0]?.name || "EXECUTE";
          }
          methSel.value = state.selectedMethod;
        }
        methSel.disabled = state.oopAction === "create" || state.oopAction === "exception";
      }

      if (state.mode === "oop") {
        currentPreview = buildOopCode(entry, clsName);
        const ta = document.getElementById("pat-preview");
        if (ta) ta.value = currentPreview;
      }
    }

    async function refreshPreview() {
      const ta = document.getElementById("pat-preview");
      if (!ta) return;
      if (state.mode === "fm") {
        const fmVal = document.getElementById("pat-fm-input")?.value || state.selectedFm;
        state.selectedFm = fmVal;
        if (fmVal.toUpperCase().startsWith("SFP:")) {
          const fname = fmVal.slice(4);
          try {
            const r = await fetch(`/api/sfp/form?name=${encodeURIComponent(fname)}`);
            const d = await r.json();
            if (d.ok && d.driverSnippet) {
              currentPreview = d.driverSnippet;
              ta.value = currentPreview;
              return;
            }
          } catch {
            // fallback
          }
        }
        currentPreview = buildFmCode(fmVal);
        ta.value = currentPreview;
      } else if (state.mode === "oop") {
        await refreshOopMethods(false);
      } else {
        const st = STATEMENT_PATTERNS.find((s) => s.id === state.selectedStmt) || STATEMENT_PATTERNS[0];
        currentPreview = st.code;
        ta.value = currentPreview;
      }
    }

    // Wire mode tabs
    document.querySelectorAll(".pat-tab").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.mode = btn.dataset.patMode;
        document.querySelectorAll(".pat-tab").forEach((b) => b.classList.toggle("active", b === btn));
        document.getElementById("pat-panel-fm")?.classList.toggle("hidden", state.mode !== "fm");
        document.getElementById("pat-panel-oop")?.classList.toggle("hidden", state.mode !== "oop");
        document.getElementById("pat-panel-stmt")?.classList.toggle("hidden", state.mode !== "stmt");
        await refreshPreview();
      });
    });

    // Wire FM controls
    document.getElementById("pat-fm-input")?.addEventListener("input", refreshPreview);
    document.getElementById("pat-fm-opt")?.addEventListener("change", (e) => {
      state.includeOptional = e.target.checked;
      refreshPreview();
    });
    document.querySelectorAll("#pat-fm-chips .pat-chip").forEach((ch) => {
      ch.addEventListener("click", () => {
        state.selectedFm = ch.dataset.fm;
        const inp = document.getElementById("pat-fm-input");
        if (inp) inp.value = state.selectedFm;
        document.querySelectorAll("#pat-fm-chips .pat-chip").forEach((x) => x.classList.toggle("active", x === ch));
        refreshPreview();
      });
    });

    // Wire OOP controls
    document.querySelectorAll("input[name='pat-oop-act']").forEach((r) => {
      r.addEventListener("change", () => {
        state.oopAction = r.value;
        refreshOopMethods(false);
      });
    });
    document.getElementById("pat-oop-modern")?.addEventListener("change", (e) => {
      state.modernSyntax = e.target.checked;
      refreshPreview();
    });
    document.getElementById("pat-oop-inst")?.addEventListener("input", (e) => {
      state.instanceName = e.target.value;
      refreshPreview();
    });
    document.getElementById("pat-oop-cls")?.addEventListener("change", () => refreshOopMethods(true));
    document.getElementById("pat-oop-meth")?.addEventListener("change", (e) => {
      state.selectedMethod = e.target.value;
      refreshPreview();
    });

    // Wire Statement boilerplates
    document.querySelectorAll("#pat-stmt-list .pat-stmt-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedStmt = btn.dataset.stmt;
        document.querySelectorAll("#pat-stmt-list .pat-stmt-item").forEach((x) => x.classList.toggle("active", x === btn));
        refreshPreview();
      });
    });

    await refreshOopMethods(false);
    await refreshPreview();
  }

  window.SAPPatternDialog = {
    init(hooks = {}) {
      state.hooks = { ...state.hooks, ...hooks };
    },
    open,
  };
})();
