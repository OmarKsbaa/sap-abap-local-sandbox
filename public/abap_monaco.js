/* ============================================================================
 * public/abap_monaco.js
 * 100% Offline Monaco ABAP Language, 4 Custom Themes, Context Auto-Complete
 * & abaplint Diagnostics Squiggles (Zero external CDN calls)
 * ============================================================================ */
(function () {
  "use strict";

  const THEME_MAP = {
    "quartz-light": "sap-quartz-light",
    "horizon-dark": "sap-horizon-dark",
    "vscode-dark": "sap-vscode-dark",
    "blue-crystal": "sap-blue-crystal",
  };

  const SY_FIELDS = [
    ["mandt", "CLNT 3", "Current client (100)"],
    ["subrc", "INT4", "Return code (0 = success)"],
    ["dbcnt", "INT4", "Number of DB rows processed"],
    ["uname", "CHAR 12", "Logged-on user name (OMAR/ISLAM)"],
    ["datum", "DATS 8", "Current date (YYYYMMDD)"],
    ["uzeit", "TIMS 6", "Current time (HHMMSS)"],
    ["langu", "LANG 1", "Logon language (E)"],
    ["repid", "CHAR 40", "Current ABAP program name"],
    ["ucomm", "CHAR 70", "Function code triggering PAI/event"],
    ["tabix", "INT4", "Current internal table row index"],
    ["index", "INT4", "Current DO/WHILE loop counter"],
    ["tcode", "CHAR 20", "Current transaction code"],
    ["msgty", "CHAR 1", "Message type (S/I/W/E/A/X)"],
    ["msgid", "CHAR 20", "Message class ID"],
    ["msgno", "NUMC 3", "Message number"],
    ["msgv1", "CHAR 50", "Message variable 1"],
    ["msgv2", "CHAR 50", "Message variable 2"],
    ["msgv3", "CHAR 50", "Message variable 3"],
    ["msgv4", "CHAR 50", "Message variable 4"],
    ["vline", "CHAR 1", "Vertical line character"],
    ["uline", "CHAR 255", "Horizontal underline"],
    ["pagno", "INT4", "Current list page number"],
    ["linno", "INT4", "Current list line number"],
  ];

  // SAP Standard Library Methods, Constants & Events for -> / => autocomplete
  const SAP_STDLIB = {
    cl_salv_table: [
      { label: "factory", kind: "Method", detail: "STATIC FACTORY( IMPORTING r_salv_table CHANGING t_table )", insert: "factory(\n  IMPORTING\n    r_salv_table = ${1:lo_alv}\n  CHANGING\n    t_table      = ${2:lt_data} )" },
      { label: "get_columns", kind: "Method", detail: "RETURNING VALUE(value) TYPE REF TO cl_salv_columns_table", insert: "get_columns( )" },
      { label: "get_functions", kind: "Method", detail: "RETURNING VALUE(value) TYPE REF TO cl_salv_functions_list", insert: "get_functions( )" },
      { label: "get_display_settings", kind: "Method", detail: "RETURNING VALUE(value) TYPE REF TO cl_salv_display_settings", insert: "get_display_settings( )" },
      { label: "get_sorts", kind: "Method", detail: "RETURNING VALUE(value) TYPE REF TO cl_salv_sorts", insert: "get_sorts( )" },
      { label: "get_aggregations", kind: "Method", detail: "RETURNING VALUE(value) TYPE REF TO cl_salv_aggregations", insert: "get_aggregations( )" },
      { label: "get_events", kind: "Method", detail: "RETURNING VALUE(value) TYPE REF TO cl_salv_events_table", insert: "get_events( )" },
      { label: "set_screen_popup", kind: "Method", detail: "Display ALV as modal popup overlay", insert: "set_screen_popup(\n  start_column = ${1:10}\n  end_column   = ${2:110}\n  start_line   = ${3:2}\n  end_line     = ${4:20} )" },
      { label: "display", kind: "Method", detail: "Render ALV table on screen", insert: "display( )" },
    ],
    cl_salv_columns_table: [
      { label: "set_optimize", kind: "Method", detail: "( value = abap_true )", insert: "set_optimize( abap_true )" },
      { label: "get_column", kind: "Method", detail: "( columnname ) RETURNING cl_salv_column_table", insert: "get_column( '${1:FIELDNAME}' )" },
    ],
    cl_salv_column_table: [
      { label: "set_short_text", kind: "Method", detail: "( value TYPE scrtext_s )", insert: "set_short_text( '${1:Short}' )" },
      { label: "set_medium_text", kind: "Method", detail: "( value TYPE scrtext_m )", insert: "set_medium_text( '${1:Medium Text}' )" },
      { label: "set_long_text", kind: "Method", detail: "( value TYPE scrtext_l )", insert: "set_long_text( '${1:Long Column Text}' )" },
      { label: "set_currency_column", kind: "Method", detail: "( value TYPE lvc_fname )", insert: "set_currency_column( '${1:WAERS}' )" },
      { label: "set_quantity_column", kind: "Method", detail: "( value TYPE lvc_fname )", insert: "set_quantity_column( '${1:MEINS}' )" },
      { label: "set_cell_type", kind: "Method", detail: "( value TYPE salv_de_celltype )", insert: "set_cell_type( ${1:if_salv_c_cell_type=>hotspot} )" },
      { label: "set_visible", kind: "Method", detail: "( value = abap_true )", insert: "set_visible( ${1:abap_false} )" },
      { label: "set_technical", kind: "Method", detail: "( value = abap_true )", insert: "set_technical( abap_true )" },
    ],
    cl_salv_functions_list: [
      { label: "set_all", kind: "Method", detail: "( value = abap_true )", insert: "set_all( abap_true )" },
      { label: "add_function", kind: "Method", detail: "Add custom toolbar button", insert: "add_function(\n  name     = '${1:ZBTN}'\n  icon     = '${2:@0P@}'\n  text     = '${3:Action}'\n  tooltip  = '${4:Tooltip}'\n  position = if_salv_c_function_position=>right_of_salv_functions )" },
    ],
    cl_salv_display_settings: [
      { label: "set_list_header", kind: "Method", detail: "( value TYPE lvc_title )", insert: "set_list_header( '${1:Report Title}' )" },
      { label: "set_striped_pattern", kind: "Method", detail: "( value = abap_true )", insert: "set_striped_pattern( abap_true )" },
    ],
    cl_salv_sorts: [
      { label: "add_sort", kind: "Method", detail: "( columnname subtotal sequence )", insert: "add_sort( columnname = '${1:EBELN}' sequence = if_salv_c_sort=>sort_up )" },
    ],
    cl_salv_aggregations: [
      { label: "add_aggregation", kind: "Method", detail: "( columnname aggregation )", insert: "add_aggregation( columnname = '${1:NETWR}' aggregation = if_salv_c_aggregation=>total )" },
    ],
    cl_salv_events_table: [
      { label: "double_click", kind: "Event", detail: "EVENT ( row column )" },
      { label: "link_click", kind: "Event", detail: "EVENT ( row column )" },
      { label: "added_function", kind: "Event", detail: "EVENT ( e_salv_function )" },
    ],
    cl_gui_alv_grid: [
      { label: "set_table_for_first_display", kind: "Method", detail: "Bind itab & fieldcat to ALV Grid", insert: "set_table_for_first_display(\n  EXPORTING\n    is_layout       = ${1:ls_layo}\n  CHANGING\n    it_outtab       = ${2:lt_out}\n    it_fieldcatalog = ${3:lt_fcat} )" },
      { label: "refresh_table_display", kind: "Method", detail: "Refresh displayed ALV rows", insert: "refresh_table_display( )" },
      { label: "check_changed_data", kind: "Method", detail: "Validate edited cells & fire DATA_CHANGED", insert: "check_changed_data( )" },
      { label: "set_ready_for_input", kind: "Method", detail: "( i_ready_for_input = 1 )", insert: "set_ready_for_input( ${1:1} )" },
      { label: "register_edit_event", kind: "Method", detail: "( i_event_id = mc_evt_modified )", insert: "register_edit_event( cl_gui_alv_grid=>mc_evt_modified )" },
      { label: "get_selected_rows", kind: "Method", detail: "IMPORTING et_index_rows", insert: "get_selected_rows( IMPORTING et_index_rows = ${1:lt_rows} )" },
      { label: "mc_evt_enter", kind: "Constant", detail: "TYPE i (Enter key edit event)" },
      { label: "mc_evt_modified", kind: "Constant", detail: "TYPE i (Cell modified event)" },
      { label: "mc_fc_print", kind: "Constant", detail: "Standard Print function code" },
      { label: "mc_fc_info", kind: "Constant", detail: "Standard Info function code" },
      { label: "double_click", kind: "Event", detail: "EVENT ( e_row e_column )" },
      { label: "hotspot_click", kind: "Event", detail: "EVENT ( e_row_id e_column_id )" },
      { label: "user_command", kind: "Event", detail: "EVENT ( e_ucomm )" },
      { label: "toolbar", kind: "Event", detail: "EVENT ( e_object e_interactive )" },
      { label: "data_changed", kind: "Event", detail: "EVENT ( er_data_changed )" },
    ],
    cl_gui_docking_container: [
      { label: "dock_at_bottom", kind: "Constant", detail: "Dock ALV at bottom" },
      { label: "dock_at_right", kind: "Constant", detail: "Dock ALV at right" },
      { label: "dock_at_left", kind: "Constant", detail: "Dock ALV at left" },
      { label: "dock_at_top", kind: "Constant", detail: "Dock ALV at top" },
    ],
    cl_gui_splitter_container: [
      { label: "get_container", kind: "Method", detail: "( row column )", insert: "get_container( row = ${1:1} column = ${2:1} )" },
    ],
    cl_gui_container: [
      { label: "screen0", kind: "Constant", detail: "Default fullscreen container" },
    ],
    cl_alv_changed_data_protocol: [
      { label: "mt_good_cells", kind: "Property", detail: "TYPE lvc_t_modi (validated cell edits)" },
      { label: "modify_cell", kind: "Method", detail: "( i_row_id i_fieldname i_value )", insert: "modify_cell( i_row_id = ${1:ls_mod-row_id} i_fieldname = '${2:FIELD}' i_value = ${3:lv_val} )" },
      { label: "add_protocol_entry", kind: "Method", detail: "Log validation message on cell" },
    ],
    cl_alv_event_toolbar_set: [
      { label: "mt_toolbar", kind: "Property", detail: "TYPE ttb_button (custom toolbar buttons)" },
    ],
    cl_demo_output: [
      { label: "write", kind: "Method", detail: "STATIC WRITE( data )", insert: "write( ${1:lv_text} )" },
      { label: "write_data", kind: "Method", detail: "STATIC WRITE_DATA( value )", insert: "write_data( ${1:lt_data} )" },
      { label: "write_text", kind: "Method", detail: "STATIC WRITE_TEXT( text )", insert: "write_text( '${1:Message}' )" },
      { label: "display", kind: "Method", detail: "STATIC DISPLAY( data )", insert: "display( ${1:lt_data} )" },
      { label: "display_data", kind: "Method", detail: "STATIC DISPLAY_DATA( value )", insert: "display_data( ${1:lt_data} )" },
    ],
    cl_abap_unit_assert: [
      { label: "assert_equals", kind: "Method", detail: "( act exp msg )", insert: "assert_equals(\n  act = ${1:lv_actual}\n  exp = ${2:lv_expected}\n  msg = '${3:Values should match}' )" },
      { label: "assert_differs", kind: "Method", detail: "( act exp msg )", insert: "assert_differs( act = ${1:lv_act} exp = ${2:lv_exp} msg = '${3:Should differ}' )" },
      { label: "assert_true", kind: "Method", detail: "( act msg )", insert: "assert_true( act = ${1:lv_flag} msg = '${2:Expected true}' )" },
      { label: "assert_false", kind: "Method", detail: "( act msg )", insert: "assert_false( act = ${1:lv_flag} msg = '${2:Expected false}' )" },
      { label: "assert_initial", kind: "Method", detail: "( act msg )", insert: "assert_initial( act = ${1:lv_val} msg = '${2:Expected initial}' )" },
      { label: "assert_not_initial", kind: "Method", detail: "( act msg )", insert: "assert_not_initial( act = ${1:lv_val} msg = '${2:Expected non-initial}' )" },
      { label: "assert_bound", kind: "Method", detail: "( act msg )", insert: "assert_bound( act = ${1:lo_ref} msg = '${2:Expected bound reference}' )" },
      { label: "assert_not_bound", kind: "Method", detail: "( act msg )", insert: "assert_not_bound( act = ${1:lo_ref} msg = '${2:Expected unbound}' )" },
      { label: "assert_subrc", kind: "Method", detail: "( exp act msg )", insert: "assert_subrc( exp = ${1:0} msg = '${2:Unexpected sy-subrc}' )" },
      { label: "fail", kind: "Method", detail: "( msg )", insert: "fail( msg = '${1:Test failed}' )" },
    ],
    if_salv_c_aggregation: [
      { label: "total", kind: "Constant", detail: "Sum aggregation" },
      { label: "minimum", kind: "Constant", detail: "Min aggregation" },
      { label: "maximum", kind: "Constant", detail: "Max aggregation" },
      { label: "average", kind: "Constant", detail: "Average aggregation" },
    ],
    if_salv_c_sort: [
      { label: "sort_up", kind: "Constant", detail: "Ascending sort" },
      { label: "sort_down", kind: "Constant", detail: "Descending sort" },
    ],
    if_salv_c_bool_sap: [
      { label: "true", kind: "Constant", detail: "Boolean true ('X')" },
      { label: "false", kind: "Constant", detail: "Boolean false (' ')" },
    ],
    if_salv_c_function_position: [
      { label: "right_of_salv_functions", kind: "Constant", detail: "Button right of SALV toolbar" },
      { label: "left_of_salv_functions", kind: "Constant", detail: "Button left of SALV toolbar" },
    ],
    cl_abap_typedescr: [
      { label: "describe_by_data", kind: "Method", detail: "STATIC ( p_data )" },
      { label: "describe_by_name", kind: "Method", detail: "STATIC ( p_name )" },
    ],
    cl_abap_structdescr: [
      { label: "get_components", kind: "Method", detail: "Return struct component list" },
    ],
  };

  const STANDARD_DATA_ELEMENTS = [
    ["ebeln", "CHAR 10", "Purchasing Document Number"],
    ["ebelp", "NUMC 5", "Item Number of Purchasing Document"],
    ["ebstyp", "CHAR 1", "Purchasing Document Category"],
    ["esart", "CHAR 4", "Purchasing Document Type"],
    ["ebdat", "DATS 8", "Purchasing Document Date"],
    ["elifn", "CHAR 10", "Vendor Account Number (EKKO)"],
    ["lifnr", "CHAR 10", "Account Number of Vendor"],
    ["ewerk", "CHAR 4", "Plant (EKPO)"],
    ["werks_d", "CHAR 4", "Plant"],
    ["lgort_d", "CHAR 4", "Storage Location"],
    ["matnr", "CHAR 40", "Material Number"],
    ["maktx", "CHAR 40", "Material Description"],
    ["bstmg", "QUAN 13,3", "Purchase Order Quantity"],
    ["menge_d", "QUAN 13,3", "Quantity"],
    ["meins", "UNIT 3", "Base Unit of Measure"],
    ["bprei", "CURR 11,2", "Net Price in Purchasing Document"],
    ["bwert", "CURR 13,2", "Net Order Value in PO Currency"],
    ["netwr", "CURR 13,2", "Net Value"],
    ["bukrs", "CHAR 4", "Company Code"],
    ["belnr_d", "CHAR 10", "Accounting Document Number"],
    ["gjahr", "NUMC 4", "Fiscal Year"],
    ["blart", "CHAR 2", "Document Type"],
    ["bldat", "DATS 8", "Document Date"],
    ["budat", "DATS 8", "Posting Date"],
    ["usnam", "CHAR 12", "User Name"],
    ["xblnr1", "CHAR 16", "Reference Document Number"],
    ["hwaer", "CUKY 5", "Local Currency"],
    ["waers", "CUKY 5", "Currency Key"],
    ["buzei", "NUMC 3", "Line Item Number"],
    ["shkzg", "CHAR 1", "Debit/Credit Indicator (S/H)"],
    ["koart", "CHAR 1", "Account Type"],
    ["hkont", "CHAR 10", "General Ledger Account"],
    ["dmbtr", "CURR 13,2", "Amount in Local Currency"],
    ["wrbtr", "CURR 13,2", "Amount in Document Currency"],
    ["ktosl", "CHAR 3", "Transaction Key (e.g. WRX)"],
    ["mblnr", "CHAR 10", "Material Document Number"],
    ["mjahr", "NUMC 4", "Material Document Year"],
    ["mblpo", "NUMC 4", "Material Document Item"],
    ["bwart", "CHAR 3", "Movement Type (101, 561...)"],
    ["mtart", "CHAR 4", "Material Type"],
    ["matkl", "CHAR 9", "Material Group"],
    ["spras", "LANG 1", "Language Key"],
    ["name1_gp", "CHAR 35", "Vendor Name 1"],
    ["abap_bool", "CHAR 1", "Boolean (abap_true / abap_false)"],
    ["syuname", "CHAR 12", "SY-UNAME type"],
    ["sydatum", "DATS 8", "SY-DATUM type"],
    ["syucomm", "CHAR 70", "SY-UCOMM type"],
    ["lvc_title", "CHAR 70", "ALV Grid Title"],
    ["lvc_fname", "CHAR 30", "ALV Field Name"],
    ["flag", "CHAR 1", "General Flag"],
    ["xfeld", "CHAR 1", "Checkbox Flag"],
    ["char1", "CHAR 1", "1-Char Text"],
    ["char4", "CHAR 4", "4-Char Text"],
    ["char10", "CHAR 10", "10-Char Text"],
    ["char20", "CHAR 20", "20-Char Text"],
    ["char40", "CHAR 40", "40-Char Text"],
    ["char100", "CHAR 100", "100-Char Text"],
    ["string", "STRG", "Dynamic Character String"],
    ["i", "INT4", "4-Byte Signed Integer"],
    ["p", "DEC", "Packed Number"],
    ["d", "DATS 8", "Date (YYYYMMDD)"],
    ["t", "TIMS 6", "Time (HHMMSS)"],
  ];

  const ABAP_KEYWORDS = [
    "REPORT", "PROGRAM", "TABLES", "TYPE-POOLS", "TYPES", "DATA", "CONSTANTS", "STATICS",
    "FIELD-SYMBOLS", "PARAMETERS", "SELECT-OPTIONS", "SELECTION-SCREEN", "BEGIN OF", "END OF",
    "BLOCK", "WITH FRAME", "TITLE", "DEFAULT", "OBLIGATORY", "AS CHECKBOX", "RADIOBUTTON GROUP",
    "INITIALIZATION", "AT SELECTION-SCREEN", "START-OF-SELECTION", "END-OF-SELECTION",
    "CLASS", "ENDCLASS", "DEFINITION", "IMPLEMENTATION", "PUBLIC SECTION", "PROTECTED SECTION",
    "PRIVATE SECTION", "METHODS", "CLASS-METHODS", "METHOD", "ENDMETHOD", "INTERFACES",
    "INTERFACE", "ENDINTERFACE", "ALIASES", "EVENTS", "CLASS-EVENTS", "FOR EVENT", "OF",
    "SET HANDLER", "ACTIVATION", "INHERITING FROM", "ABSTRACT", "FINAL", "REDEFINITION",
    "CREATE OBJECT", "NEW", "VALUE", "REDUCE", "FILTER", "CORRESPONDING", "COND", "SWITCH",
    "CONV", "CAST", "EXACT", "REF", "LET", "IN", "FOR", "WHERE", "UNTIL", "WHILE", "NEXT",
    "SELECT", "SINGLE", "DISTINCT", "FROM", "INNER JOIN", "LEFT OUTER JOIN", "ON", "AS",
    "INTO TABLE", "INTO CORRESPONDING FIELDS OF TABLE", "INTO", "APPENDING TABLE",
    "FOR ALL ENTRIES IN", "GROUP BY", "HAVING", "ORDER BY", "ASCENDING", "DESCENDING",
    "UP TO", "ROWS", "INSERT", "UPDATE", "MODIFY", "DELETE", "COMMIT WORK", "ROLLBACK WORK",
    "LOOP AT", "ENDLOOP", "READ TABLE", "APPEND", "SORT", "COLLECT", "CLEAR", "REFRESH",
    "FREE", "DESCRIBE TABLE", "LINES", "LINE_EXISTS", "LINE_INDEX", "ASSIGNING", "REFERENCE INTO",
    "IF", "ELSEIF", "ELSE", "ENDIF", "CASE", "WHEN", "OTHERS", "ENDCASE", "DO", "TIMES", "ENDDO",
    "ENDWHILE", "CHECK", "EXIT", "CONTINUE", "RETURN", "STOP",
    "TRY", "CATCH", "CLEANUP", "ENDTRY", "RAISE EXCEPTION", "RAISING", "RESUME",
    "FORM", "ENDFORM", "PERFORM", "CALL FUNCTION", "CALL METHOD", "CALL SCREEN", "LEAVE TO SCREEN",
    "SET PF-STATUS", "SET TITLEBAR", "EXPORTING", "IMPORTING", "CHANGING", "TABLES", "RECEIVING",
    "EXCEPTIONS", "USING", "MESSAGE", "TYPE", "DISPLAY LIKE", "WRITE", "SKIP", "ULINE",
    "CONCATENATE", "SPLIT", "REPLACE", "FIND", "SHIFT", "CONDENSE", "TRANSLATE", "STRLEN",
    "TO UPPER CASE", "TO LOWER CASE", "NO-GAPS", "SEPARATED BY",
    "ABAP_TRUE", "ABAP_FALSE", "ABAP_UNDEFINED", "SPACE", "IS INITIAL", "IS NOT INITIAL",
    "IS BOUND", "IS NOT BOUND", "EQ", "NE", "LT", "LE", "GT", "GE", "AND", "OR", "NOT",
    "BETWEEN", "CO", "CN", "CA", "NA", "CS", "NS", "CP", "NP", "FOR TESTING", "RISK LEVEL HARMLESS",
    "DURATION SHORT", "TESTING", "CREATE PUBLIC", "CREATE PROTECTED", "CREATE PRIVATE",
    "OPTIONAL", "PREFERRED PARAMETER", "STANDARD TABLE OF", "SORTED TABLE OF", "HASHED TABLE OF",
    "WITH UNIQUE KEY", "WITH NON-UNIQUE KEY", "WITH EMPTY KEY", "TYPE REF TO", "TYPE TABLE OF",
  ];

  const SNIPPETS = [
    {
      label: "SELECT Modern 7.40+ JOIN",
      detail: "Modern Open SQL with host variables @",
      insert: "SELECT a~${1:ebeln},\n       a~${2:lifnr},\n       b~${3:ebelp},\n       b~${4:netwr}\n  FROM ${5:ekko} AS a\n  INNER JOIN ${6:ekpo} AS b ON a~ebeln = b~ebeln\n  WHERE a~bedat IN @${7:s_date}\n  INTO TABLE @DATA(${8:lt_data}).",
    },
    {
      label: "CLASS OOP Pair (DEF + IMPL)",
      detail: "Local class definition & implementation",
      insert: "CLASS ${1:lcl_report} DEFINITION FINAL.\n  PUBLIC SECTION.\n    METHODS run.\n  PRIVATE SECTION.\n    DATA mt_data TYPE TABLE OF ${2:ekko}.\nENDCLASS.\n\nCLASS ${1:lcl_report} IMPLEMENTATION.\n  METHOD run.\n    ${3}\n  ENDMETHOD.\nENDCLASS.",
    },
    {
      label: "INTERFACE Local Definition",
      detail: "ABAP Interface template",
      insert: "INTERFACE ${1:lif_service}.\n  METHODS ${2:execute}\n    RETURNING VALUE(rv_ok) TYPE abap_bool.\nENDINTERFACE.",
    },
    {
      label: "VALUE # Internal Table",
      detail: "Modern constructor expression VALUE #",
      insert: "DATA(${1:lt_items}) = VALUE ${2:ty_t_items}(\n  ( ${3:field1} = '${4:val1}' ${5:field2} = ${6:100} )\n).",
    },
    {
      label: "REDUCE # Sum Aggregation",
      detail: "Modern REDUCE loop expression",
      insert: "DATA(${1:lv_total}) = REDUCE ${2:dmbtr}(\n  INIT sum TYPE ${2:dmbtr}\n  FOR ls_row IN ${3:lt_data}\n  NEXT sum = sum + ls_row-${4:netwr} ).",
    },
    {
      label: "FOR IN Internal Table Copy",
      detail: "Transform rows using VALUE #( FOR ... )",
      insert: "DATA(${1:lt_out}) = VALUE ${2:ty_t_out}(\n  FOR ls_in IN ${3:lt_in} WHERE ( ${4:loekz} IS INITIAL )\n  ( ${5:ebeln} = ls_in-${5:ebeln} ) ).",
    },
    {
      label: "FILTER # Table Expression",
      detail: "Modern FILTER expression",
      insert: "DATA(${1:lt_filtered}) = FILTER #( ${2:lt_sorted} WHERE ${3:werks} = '${4:3310}' ).",
    },
    {
      label: "CORRESPONDING # Mapping",
      detail: "Move-corresponding expression",
      insert: "DATA(${1:ls_target}) = CORRESPONDING ${2:ty_target}( ${3:ls_source} ).",
    },
    {
      label: "COND # Inline Conditional",
      detail: "Conditional value expression",
      insert: "DATA(${1:lv_status}) = COND string(\n  WHEN ${2:lv_val} = 0 THEN 'C'\n  ELSE 'O' ).",
    },
    {
      label: "SWITCH # Inline Switch",
      detail: "Switch case value expression",
      insert: "DATA(${1:lv_text}) = SWITCH string( ${2:lv_code}\n  WHEN '${3:A}' THEN '${4:Active}'\n  WHEN '${5:C}' THEN '${6:Closed}'\n  ELSE 'Other' ).",
    },
    {
      label: "TRY / CATCH Exception Block",
      detail: "Structured exception handling",
      insert: "TRY.\n    ${1}\n  CATCH ${2:cx_salv_msg} INTO DATA(lx_err).\n    MESSAGE lx_err->get_text( ) TYPE 'E'.\nENDTRY.",
    },
    {
      label: "SET HANDLER Registration",
      detail: "Bind event handler method to object",
      insert: "SET HANDLER ${1:lo_handler}->${2:on_double_click} FOR ${3:lo_events}.",
    },
    {
      label: "ABAP Unit FOR TESTING Class",
      detail: "Unit test class skeleton",
      insert: "CLASS ${1:ltcl_test} DEFINITION FOR TESTING\n  DURATION SHORT RISK LEVEL HARMLESS.\n  PRIVATE SECTION.\n    METHODS ${2:test_calculation} FOR TESTING.\nENDCLASS.\n\nCLASS ${1:ltcl_test} IMPLEMENTATION.\n  METHOD ${2:test_calculation}.\n    cl_abap_unit_assert=>assert_equals(\n      act = ${3:1}\n      exp = ${4:1}\n      msg = '${5:Should match}' ).\n  ENDMETHOD.\nENDCLASS.",
    },
    {
      label: "CL_SALV_TABLE Display Full",
      detail: "Complete SALV Table factory + display",
      insert: "TRY.\n    cl_salv_table=>factory(\n      IMPORTING\n        r_salv_table = DATA(lo_alv)\n      CHANGING\n        t_table      = ${1:lt_output} ).\n    lo_alv->get_functions( )->set_all( abap_true ).\n    lo_alv->get_columns( )->set_optimize( abap_true ).\n    lo_alv->get_display_settings( )->set_striped_pattern( abap_true ).\n    lo_alv->get_display_settings( )->set_list_header( '${2:Report Title}' ).\n    lo_alv->display( ).\n  CATCH cx_salv_msg INTO DATA(lx_msg).\n    MESSAGE lx_msg->get_text( ) TYPE 'E'.\nENDTRY.",
    },
    {
      label: "CL_GUI_ALV_GRID Docking Setup",
      detail: "Create docking container + ALV grid",
      insert: "DATA(lo_dock) = NEW cl_gui_docking_container(\n  side      = cl_gui_docking_container=>dock_at_bottom\n  extension = 240 ).\nDATA(lo_grid) = NEW cl_gui_alv_grid( i_parent = lo_dock ).\nlo_grid->set_table_for_first_display(\n  CHANGING\n    it_outtab       = ${1:lt_items}\n    it_fieldcatalog = ${2:lt_fcat} ).",
    },
    {
      label: "LOOP AT GROUP BY",
      detail: "Modern ABAP 7.40+ grouping loop",
      insert: "LOOP AT ${1:lt_data} INTO DATA(ls_row)\n  GROUP BY ( ${2:ebeln} = ls_row-${2:ebeln} ) INTO DATA(ls_grp).\n  DATA(lv_sum) = REDUCE dmbtr( INIT s = 0 FOR m IN GROUP ls_grp NEXT s = s + m-${3:netwr} ).\nENDLOOP.",
    },
    {
      label: "SELECTION-SCREEN Block",
      detail: "Classic framed selection block",
      insert: "SELECTION-SCREEN BEGIN OF BLOCK ${1:b1} WITH FRAME TITLE TEXT-001.\n  SELECT-OPTIONS: ${2:s_date} FOR ${3:ekko-bedat} DEFAULT '20261101' TO '20261231'.\n  PARAMETERS:     ${4:p_open} AS CHECKBOX DEFAULT 'X'.\nSELECTION-SCREEN END OF BLOCK ${1:b1}.",
    },
  ];

  // State shared with app.js
  const state = {
    monaco: null,
    editor: null,
    ddicTables: [],
    ddicMap: new Map(),
    globalClasses: [],
    completionCatalog: { classes: {}, functionModules: [], dataElements: [], structures: {} },
    providerDisposable: null,
    currentFile: "",
    breakpointsByFile: new Map(), // normKey -> { file: originalName, lines: Set<number> }
    bpDecorationIds: [],
    activeDebugLine: null,
    dbgDecorationIds: [],
    bpListeners: [],
  };

  function normFileKey(filename) {
    const raw = String(filename || state.currentFile || "default").trim();
    const parts = raw.split(/[\\/]/);
    return (parts[parts.length - 1] || raw).toLowerCase();
  }

  function displayFileName(filename) {
    const raw = String(filename || state.currentFile || "default").trim();
    const parts = raw.split(/[\\/]/);
    return parts[parts.length - 1] || raw;
  }

  function getBreakpointEntries(filename) {
    if (filename !== undefined && filename !== null && filename !== "") {
      const entry = state.breakpointsByFile.get(normFileKey(filename));
      if (!entry) return [];
      return Array.from(entry.lines)
        .sort((a, b) => a - b)
        .map((line) => ({ file: entry.file, line }));
    }
    const all = [];
    for (const entry of state.breakpointsByFile.values()) {
      const sorted = Array.from(entry.lines).sort((a, b) => a - b);
      for (const line of sorted) {
        all.push({ file: entry.file, line });
      }
    }
    return all;
  }

  function applyBreakpointDecorations() {
    if (!state.monaco || !state.editor) return;
    const key = normFileKey(state.currentFile);
    const entry = state.breakpointsByFile.get(key);
    const lines = entry ? Array.from(entry.lines).sort((a, b) => a - b) : [];
    const model = state.editor.getModel();
    const maxLine = model ? model.getLineCount() : 100000;

    const decorations = lines
      .filter((ln) => ln >= 1 && ln <= maxLine)
      .map((ln) => ({
        range: new state.monaco.Range(ln, 1, ln, 1),
        options: {
          isWholeLine: false,
          glyphMarginClassName: "dbg-bp-glyph",
          glyphMarginHoverMessage: { value: `Breakpoint at ${displayFileName(entry.file)}:${ln} (click to remove)` },
          stickiness: state.monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        },
      }));

    state.bpDecorationIds = state.editor.deltaDecorations(state.bpDecorationIds, decorations);
  }

  function applyDebugLineDecorations() {
    if (!state.monaco || !state.editor) return;
    if (!state.activeDebugLine || state.activeDebugLine < 1) {
      state.dbgDecorationIds = state.editor.deltaDecorations(state.dbgDecorationIds, []);
      return;
    }
    const model = state.editor.getModel();
    const maxLine = model ? model.getLineCount() : 1;
    const ln = Math.min(Math.max(1, Number(state.activeDebugLine) || 1), maxLine);
    const hasBp = (() => {
      const entry = state.breakpointsByFile.get(normFileKey(state.currentFile));
      return Boolean(entry && entry.lines.has(ln));
    })();

    const decorations = [
      {
        range: new state.monaco.Range(ln, 1, ln, 1),
        options: {
          isWholeLine: true,
          className: "dbg-active-line",
          glyphMarginClassName: hasBp ? "dbg-active-glyph dbg-active-on-bp" : "dbg-active-glyph",
          glyphMarginHoverMessage: { value: `Debugger paused at line ${ln}` },
          overviewRuler: {
            color: "#f59e0b",
            position: state.monaco.editor.OverviewRulerLane.Full,
          },
          stickiness: state.monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        },
      },
    ];

    state.dbgDecorationIds = state.editor.deltaDecorations(state.dbgDecorationIds, decorations);
  }

  function notifyBreakpointsChange() {
    const snapshot = getBreakpointEntries();
    for (const cb of state.bpListeners) {
      try {
        cb(snapshot);
      } catch (_err) {
        // Ignore listener errors to keep gutter responsive
      }
    }
  }

  function defineAbapLanguage(monaco) {
    monaco.languages.register({
      id: "abap",
      extensions: [".abap"],
      aliases: ["ABAP", "abap"],
    });

    monaco.languages.setLanguageConfiguration("abap", {
      comments: { lineComment: '"' },
      brackets: [
        ["(", ")"],
        ["[", "]"],
      ],
      autoClosingPairs: [
        { open: "(", close: ")" },
        { open: "[", close: "]" },
        { open: "'", close: "'", notIn: ["string"] },
        { open: "`", close: "`", notIn: ["string"] },
        { open: "|", close: "|", notIn: ["string"] },
      ],
      surroundingPairs: [
        { open: "(", close: ")" },
        { open: "'", close: "'" },
        { open: "`", close: "`" },
        { open: "|", close: "|" },
      ],
    });

    monaco.languages.setMonarchTokensProvider("abap", {
      ignoreCase: true,
      defaultToken: "",
      tokenPostfix: ".abap",
      keywords: [
        "report", "program", "tables", "type-pools", "types", "data", "constants", "statics",
        "field-symbols", "parameters", "select-options", "selection-screen", "begin", "end",
        "of", "block", "with", "frame", "title", "default", "obligatory", "as", "checkbox",
        "radiobutton", "group", "initialization", "at", "start-of-selection", "end-of-selection",
        "class", "endclass", "definition", "implementation", "public", "protected", "private",
        "section", "methods", "class-methods", "method", "endmethod", "interfaces", "interface",
        "endinterface", "aliases", "events", "class-events", "for", "event", "set", "handler",
        "activation", "inheriting", "from", "abstract", "final", "redefinition", "create",
        "object", "new", "value", "reduce", "filter", "corresponding", "cond", "switch", "conv",
        "cast", "exact", "ref", "let", "in", "where", "until", "while", "next", "select",
        "single", "distinct", "inner", "left", "outer", "join", "on", "into", "table",
        "appending", "all", "entries", "by", "having", "order", "ascending", "descending",
        "up", "to", "rows", "insert", "update", "modify", "delete", "commit", "rollback",
        "work", "loop", "endloop", "read", "append", "sort", "collect", "clear", "refresh",
        "free", "describe", "lines", "assigning", "reference", "if", "elseif", "else", "endif",
        "case", "when", "others", "endcase", "do", "times", "enddo", "endwhile", "check",
        "exit", "continue", "return", "stop", "try", "catch", "cleanup", "endtry", "raise",
        "exception", "raising", "resume", "form", "endform", "perform", "call", "function",
        "screen", "leave", "pf-status", "titlebar", "exporting", "importing", "changing",
        "receiving", "exceptions", "using", "message", "type", "like", "display", "write",
        "skip", "uline", "concatenate", "split", "replace", "find", "shift", "condense",
        "translate", "strlen", "upper", "lower", "no-gaps", "separated", "is", "initial",
        "bound", "not", "and", "or", "eq", "ne", "lt", "le", "gt", "ge", "between", "co",
        "cn", "ca", "na", "cs", "ns", "cp", "np", "testing", "risk", "level", "harmless",
        "duration", "short", "optional", "preferred", "parameter", "standard", "sorted",
        "hashed", "unique", "non-unique", "empty", "key", "init", "then", "abap_true",
        "abap_false", "space", "module", "endmodule", "output", "input", "include", "line",
        "lines", "adding", "non-initial", "fields", "user-command", "no-display", "visible",
        "length", "decimals", "text", "symbol",
      ],
      typeKeywords: [
        "c", "n", "d", "t", "i", "f", "p", "x", "string", "xstring", "decfloat16", "decfloat34",
        "int8", "abap_bool", "any", "data", "object", "simple", "cliike", "clike", "numeric",
      ],
      tokenizer: {
        root: [
          [/^\*.*$/, "comment"],
          [/".*$/, "comment"],
          [/'(?:''|[^'])*'/, "string"],
          [/`(?:``|[^`])*`/, "string"],
          [/\|(?:\\.|[^|])*\|/, "string.template"],
          [/\b(sy)-[a-zA-Z_][a-zA-Z0-9_]*/, "variable.predefined"],
          [/@[a-zA-Z_][a-zA-Z0-9_]*\b/, "variable.host"],
          [/\b[a-zA-Z_][a-zA-Z0-9_\/-]*/, {
            cases: {
              "@keywords": "keyword",
              "@typeKeywords": "type",
              "@default": "identifier",
            },
          }],
          [/\d+\.\d+/, "number.float"],
          [/\b\d+\b/, "number"],
          [/=>|->|~|<>|<=|>=|=|<|>|\+|-|\*|\//, "operator"],
          [/[(),.:[\]]/, "delimiter"],
        ],
      },
    });
  }

  function defineThemes(monaco) {
    // 1. SAP GUI Quartz Light (Authentic classic SAP SE38 colors!)
    monaco.editor.defineTheme("sap-quartz-light", {
      base: "vs",
      inherit: true,
      rules: [
        { token: "keyword", foreground: "0000CC", fontStyle: "bold" },
        { token: "type", foreground: "006699", fontStyle: "bold" },
        { token: "comment", foreground: "7F8C8D", fontStyle: "italic" },
        { token: "string", foreground: "1E7E34" },
        { token: "string.template", foreground: "0F766E" },
        { token: "number", foreground: "9A3412" },
        { token: "variable.predefined", foreground: "6D28D9", fontStyle: "bold" },
        { token: "variable.host", foreground: "B45309" },
        { token: "operator", foreground: "334155" },
      ],
      colors: {
        "editor.background": "#ffffff",
        "editor.foreground": "#1d2d3e",
        "editor.lineHighlightBackground": "#f0f6fc",
        "editorLineNumber.foreground": "#8fa0b2",
        "editor.selectionBackground": "#cce4fa",
        "editorCursor.foreground": "#0a6ed1",
      },
    });

    // 2. SAP Fiori Horizon Dark
    monaco.editor.defineTheme("sap-horizon-dark", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "keyword", foreground: "4DB1FF", fontStyle: "bold" },
        { token: "type", foreground: "6EE7B7" },
        { token: "comment", foreground: "6B7A8C", fontStyle: "italic" },
        { token: "string", foreground: "A3E635" },
        { token: "string.template", foreground: "5EEAD4" },
        { token: "number", foreground: "FDBA74" },
        { token: "variable.predefined", foreground: "C4B5FD", fontStyle: "bold" },
        { token: "variable.host", foreground: "FCD34D" },
      ],
      colors: {
        "editor.background": "#1d232a",
        "editor.foreground": "#eaecee",
        "editor.lineHighlightBackground": "#252e38",
        "editorLineNumber.foreground": "#5c6b7a",
        "editor.selectionBackground": "#1f3d58",
        "editorCursor.foreground": "#4db1ff",
      },
    });

    // 3. VS Code Dark+
    monaco.editor.defineTheme("sap-vscode-dark", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "keyword", foreground: "569CD6", fontStyle: "bold" },
        { token: "type", foreground: "4EC9B0" },
        { token: "comment", foreground: "6A9955", fontStyle: "italic" },
        { token: "string", foreground: "CE9178" },
        { token: "string.template", foreground: "D7BA7D" },
        { token: "number", foreground: "B5CEA8" },
        { token: "variable.predefined", foreground: "C586C0" },
        { token: "variable.host", foreground: "9CDCFE" },
      ],
      colors: {
        "editor.background": "#1e1e1e",
        "editor.foreground": "#d4d4d4",
        "editor.lineHighlightBackground": "#282828",
        "editor.selectionBackground": "#264f78",
      },
    });

    // 4. SAP Classic Blue Crystal
    monaco.editor.defineTheme("sap-blue-crystal", {
      base: "vs",
      inherit: true,
      rules: [
        { token: "keyword", foreground: "0000FF", fontStyle: "bold" },
        { token: "type", foreground: "005A8D" },
        { token: "comment", foreground: "666666", fontStyle: "italic" },
        { token: "string", foreground: "008000" },
        { token: "string.template", foreground: "006666" },
        { token: "number", foreground: "800080" },
        { token: "variable.predefined", foreground: "4B0082", fontStyle: "bold" },
        { token: "variable.host", foreground: "A0522D" },
      ],
      colors: {
        "editor.background": "#f4f8fc",
        "editor.foreground": "#102a43",
        "editor.lineHighlightBackground": "#e2edf7",
        "editorLineNumber.foreground": "#5c7a99",
        "editor.selectionBackground": "#b8d3ee",
        "editorCursor.foreground": "#0066b3",
      },
    });
  }

  function registerCompletion(monaco) {
    if (state.providerDisposable) state.providerDisposable.dispose();

    const K = monaco.languages.CompletionItemKind;
    const S = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
    const KIND_MAP = {
      Method: K.Method,
      Function: K.Function,
      Event: K.Event,
      Constant: K.Constant,
      Property: K.Property,
      Field: K.Field,
      Variable: K.Variable,
      Class: K.Class,
      Interface: K.Interface,
      Struct: K.Struct,
      Type: K.TypeParameter,
      Keyword: K.Keyword,
      Snippet: K.Snippet,
    };

    // Authentic SAP GUI / ADT trigger characters ONLY: NO space (" ") popup spam!
    state.providerDisposable = monaco.languages.registerCompletionItemProvider("abap", {
      triggerCharacters: ["-", "~", ">"],
      provideCompletionItems(model, position) {
        if (!window.SapAbapCompletion) return { suggestions: [] };

        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };

        const rawItems = window.SapAbapCompletion.computeCompletions({
          code: model.getValue(),
          lineNumber: position.lineNumber,
          column: position.column,
          catalog: state.completionCatalog,
          ddicTables: state.ddicTables,
          globalClasses: state.globalClasses,
        });

        const suggestions = (rawItems || []).map((item) => {
          const ins = item.insertText || item.label;
          const isSnippet = item.kind === "Snippet" || /\$\{?\d/.test(ins);
          return {
            label: item.label,
            kind: KIND_MAP[item.kind] || K.Text,
            detail: item.detail || "",
            documentation: item.documentation ? { value: item.documentation } : undefined,
            filterText: item.filterText || undefined,
            insertText: ins,
            insertTextRules: isSnippet ? S : undefined,
            range,
            sortText: item.sortText || `5_${item.label}`,
          };
        });

        return { suggestions };
      },
    });
  }

  window.AbapMonaco = {
    init(containerEl, initialTheme, callbacks = {}) {
      return new Promise((resolve, reject) => {
        if (typeof window.require !== "function") {
          containerEl.innerHTML = `<div class="panel-empty">Monaco loader not found at <code>/monaco/vs/loader.js</code>. Ensure <code>npm install</code> completed cleanly.</div>`;
          return reject(new Error("Monaco loader missing"));
        }

        window.require.config({ paths: { vs: "/monaco/vs" } });
        window.require(["vs/editor/editor.main"], function () {
          const monaco = window.monaco;
          state.monaco = monaco;

          defineAbapLanguage(monaco);
          defineThemes(monaco);
          registerCompletion(monaco);

          const editor = monaco.editor.create(containerEl, {
            value: "",
            language: "abap",
            theme: THEME_MAP[initialTheme] || "sap-quartz-light",
            automaticLayout: true,
            fontFamily: "'Cascadia Code', 'Consolas', 'Courier New', monospace",
            fontSize: 13.5,
            lineHeight: 20,
            minimap: { enabled: true },
            scrollBeyondLastLine: false,
            renderWhitespace: "selection",
            quickSuggestions: { other: true, comments: false, strings: false },
            suggestOnTriggerCharacters: true,
            tabCompletion: "on",
            snippetSuggestions: "top",
            suggest: {
              snippetsPreventQuickSuggestions: false,
              showWords: false,
            },
            tabSize: 2,
            insertSpaces: true,
            smoothScrolling: true,
            glyphMargin: true,
            multiCursorModifier: "ctrlCmd",
            columnSelection: false,
            padding: { top: 6 },
          });

          state.editor = editor;

          // ==================== SAP ALT+DRAG RECTANGULAR COLUMN MODE ====================
          const colState = {
            altHeld: false,
            draggingCol: false,
            active: false,
          };

          function updateColModeIndicator() {
            const sels = editor.getSelections() || [];
            const isMulti = sels.length > 1;
            const chip = document.getElementById("status-colmode");
            if (chip) {
              chip.classList.toggle("hidden", !colState.active && !isMulti);
              chip.textContent = isMulti
                ? `COL (${sels.length}L)`
                : "ALT COL";
            }
            const dom = editor.getDomNode();
            if (dom) dom.classList.toggle("sap-alt-col-mode", colState.active);
          }

          function setColumnSelectionMode(on) {
            if (colState.active === on) return;
            colState.active = on;
            editor.updateOptions({ columnSelection: on });
            updateColModeIndicator();
          }

          const domNode = editor.getDomNode();
          if (domNode) {
            // Capture Alt+LeftClick drag inside Monaco -> authentic SAP rectangular column selection
            domNode.addEventListener(
              "mousedown",
              (ev) => {
                if (ev.altKey && ev.button === 0) {
                  colState.draggingCol = true;
                  setColumnSelectionMode(true);
                }
              },
              true
            );

            // Smart SAP Columnar Paste when pasting a multi-line block onto a column selection
            domNode.addEventListener(
              "paste",
              (ev) => {
                const raw = ev.clipboardData && ev.clipboardData.getData("text/plain");
                if (!raw) return;
                const lines = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
                // Remove trailing empty line from Ctrl+Y / Excel copies if multi-line
                if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
                const sels = editor.getSelections() || [];
                // Only intervene when pasting multi-line text onto a rectangular selection whose height != line count
                if (lines.length > 1 && sels.length > 1 && lines.length !== sels.length) {
                  ev.preventDefault();
                  ev.stopPropagation();
                  applyColumnarBlockPaste(lines);
                }
              },
              true
            );
          }

          function applyColumnarBlockPaste(lines) {
            const model = editor.getModel();
            if (!model || !lines || lines.length === 0) return;
            const sels = (editor.getSelections() || []).slice().sort((a, b) => a.startLineNumber - b.startLineNumber);
            const anchor = sels[0] || editor.getSelection();
            if (!anchor) return;

            const startLine = anchor.startLineNumber;
            const startCol = anchor.startColumn;
            const endCol = anchor.endColumn;
            const rowCount = Math.max(lines.length, sels.length);
            const edits = [];

            // Ensure document has enough lines for the columnar block
            const neededLine = startLine + rowCount - 1;
            const currentCount = model.getLineCount();
            if (neededLine > currentCount) {
              const lastLen = model.getLineMaxColumn(currentCount);
              edits.push({
                range: new monaco.Range(currentCount, lastLen, currentCount, lastLen),
                text: "\n".repeat(neededLine - currentCount),
                forceMoveMarkers: true,
              });
            }

            // Execute newline extension first if needed
            if (edits.length > 0) {
              editor.executeEdits("sap-column-paste-pad", edits);
            }

            const pasteEdits = [];
            const newSelections = [];
            for (let i = 0; i < rowCount; i++) {
              const ln = startLine + i;
              const lineText = model.getLineContent(ln);
              const lineMaxCol = lineText.length + 1;
              const insertText = i < lines.length ? lines[i] : "";
              const selForLine = sels[i];
              const sCol = selForLine ? selForLine.startColumn : startCol;
              const eCol = selForLine ? selForLine.endColumn : Math.max(startCol, endCol);

              if (sCol > lineMaxCol) {
                const pad = " ".repeat(sCol - lineMaxCol);
                pasteEdits.push({
                  range: new monaco.Range(ln, lineMaxCol, ln, lineMaxCol),
                  text: pad + insertText,
                  forceMoveMarkers: true,
                });
              } else {
                const clampedEnd = Math.min(Math.max(sCol, eCol), lineMaxCol);
                pasteEdits.push({
                  range: new monaco.Range(ln, sCol, ln, clampedEnd),
                  text: insertText,
                  forceMoveMarkers: true,
                });
              }
              const caretCol = sCol + insertText.length;
              newSelections.push(new monaco.Selection(ln, caretCol, ln, caretCol));
            }

            editor.executeEdits("sap-column-paste", pasteEdits, newSelections);
            editor.pushUndoStop();
          }

          window.addEventListener("keydown", (ev) => {
            if (ev.key === "Alt" && editor.hasTextFocus()) {
              colState.altHeld = true;
              setColumnSelectionMode(true);
            }
          });
          window.addEventListener("keyup", (ev) => {
            if (ev.key === "Alt") {
              colState.altHeld = false;
              if (!colState.draggingCol) setColumnSelectionMode(false);
            }
          });
          window.addEventListener("mouseup", () => {
            if (colState.draggingCol) {
              colState.draggingCol = false;
              if (!colState.altHeld) setColumnSelectionMode(false);
            }
          });
          window.addEventListener("blur", () => {
            colState.altHeld = false;
            colState.draggingCol = false;
            setColumnSelectionMode(false);
          });

          // Alt+V -> Direct SAP Columnar Block Paste at current cursor column!
          editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.KeyV, async () => {
            let text = "";
            if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
              try {
                text = await navigator.clipboard.readText();
              } catch {
                text = window.__SAP_LAST_BLOCK_COPY__ || "";
              }
            } else {
              text = window.__SAP_LAST_BLOCK_COPY__ || "";
            }
            if (!text) return;
            const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
            if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
            applyColumnarBlockPaste(lines);
          });

          // Classic SAP SE38 Comment (Ctrl+,) & Uncomment (Ctrl+.) shortcuts
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Comma, () => {
            const model = editor.getModel();
            const sel = editor.getSelection();
            if (!model || !sel) return;
            const edits = [];
            for (let ln = sel.startLineNumber; ln <= sel.endLineNumber; ln++) {
              edits.push({
                range: new monaco.Range(ln, 1, ln, 1),
                text: "* ",
                forceMoveMarkers: true,
              });
            }
            editor.executeEdits("sap-comment", edits);
          });

          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Period, () => {
            const model = editor.getModel();
            const sel = editor.getSelection();
            if (!model || !sel) return;
            const edits = [];
            for (let ln = sel.startLineNumber; ln <= sel.endLineNumber; ln++) {
              const content = model.getLineContent(ln);
              const m = content.match(/^(\*\s?|\s*"\s?)/);
              if (m) {
                const startCol = content.indexOf(m[0].trimStart()) + 1;
                const trimToken = m[0].trimStart();
                edits.push({
                  range: new monaco.Range(ln, startCol, ln, startCol + trimToken.length),
                  text: "",
                  forceMoveMarkers: true,
                });
              }
            }
            if (edits.length > 0) editor.executeEdits("sap-uncomment", edits);
          });

          // ==================== AUTHENTIC SAP GUI SE38 EDITOR SHORTCUTS ====================
          // 1. Ctrl+D -> Duplicate Current Line or Selected Lines (Classic SAP SE38!)
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyD, () => {
            const model = editor.getModel();
            const sel = editor.getSelection();
            if (!model || !sel) return;
            const startLn = sel.startLineNumber;
            const endLn = (sel.endLineNumber > startLn && sel.endColumn === 1)
              ? sel.endLineNumber - 1
              : sel.endLineNumber;
            const linesToCopy = [];
            for (let ln = startLn; ln <= endLn; ln++) {
              linesToCopy.push(model.getLineContent(ln));
            }
            const lineCount = endLn - startLn + 1;
            const endLineMaxCol = model.getLineMaxColumn(endLn);
            const insertText = "\n" + linesToCopy.join("\n");
            editor.pushUndoStop();
            editor.executeEdits(
              "sap-duplicate-line",
              [{ range: new monaco.Range(endLn, endLineMaxCol, endLn, endLineMaxCol), text: insertText, forceMoveMarkers: true }],
              [new monaco.Selection(
                sel.startLineNumber + lineCount,
                sel.startColumn,
                sel.endLineNumber + lineCount,
                sel.endColumn
              )]
            );
            editor.pushUndoStop();
          });

          // 2. Ctrl+Shift+D -> Multi-Cursor Select Next Occurrence (VS Code power preserved!)
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyD, () => {
            editor.trigger("sap-kbd", "editor.action.addSelectionToNextFindMatch", null);
          });

          // 3. Ctrl+Shift+L & Ctrl+Shift+K -> Delete Current Line(s) (Classic SAP SE38!)
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyL, () => {
            editor.trigger("sap-kbd", "editor.action.deleteLines", null);
          });
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyK, () => {
            editor.trigger("sap-kbd", "editor.action.deleteLines", null);
          });

          // 4. Ctrl+U (UPPERCASE) & Ctrl+L (lowercase) on selection or current word (Classic SAP SE38!)
          function transformSelectionCase(toUpper) {
            const model = editor.getModel();
            const sel = editor.getSelection();
            if (!model || !sel) return;
            let targetRange = sel;
            if (sel.isEmpty()) {
              const word = model.getWordAtPosition(sel.getPosition());
              if (!word) return;
              targetRange = new monaco.Range(sel.startLineNumber, word.startColumn, sel.startLineNumber, word.endColumn);
            }
            const orig = model.getValueInRange(targetRange);
            const next = toUpper ? orig.toUpperCase() : orig.toLowerCase();
            if (orig === next) return;
            editor.pushUndoStop();
            editor.executeEdits(
              toUpper ? "sap-upper" : "sap-lower",
              [{ range: targetRange, text: next, forceMoveMarkers: true }],
              [sel]
            );
            editor.pushUndoStop();
          }
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyU, () => transformSelectionCase(true));
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyL, () => transformSelectionCase(false));

          // 5. Ctrl+G -> Go to Line (Classic SAP SE38!)
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyG, () => {
            editor.trigger("sap-kbd", "editor.action.gotoLine", null);
          });

          // 6. Ctrl+/ -> Toggle Inline ABAP `"` Comment
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Slash, () => {
            const model = editor.getModel();
            const sel = editor.getSelection();
            if (!model || !sel) return;
            let allCommented = true;
            for (let ln = sel.startLineNumber; ln <= sel.endLineNumber; ln++) {
              const c = model.getLineContent(ln);
              if (c.trim() && !/^\s*"/.test(c) && !c.startsWith("*")) {
                allCommented = false;
                break;
              }
            }
            const edits = [];
            for (let ln = sel.startLineNumber; ln <= sel.endLineNumber; ln++) {
              const c = model.getLineContent(ln);
              if (!c.trim()) continue;
              if (allCommented) {
                const m = c.match(/^(\*\s?|\s*"\s?)/);
                if (m) {
                  const sc = c.indexOf(m[0].trimStart()) + 1;
                  edits.push({ range: new monaco.Range(ln, sc, ln, sc + m[0].trimStart().length), text: "", forceMoveMarkers: true });
                }
              } else {
                const indent = (c.match(/^(\s*)/) || ["", ""])[1].length;
                edits.push({ range: new monaco.Range(ln, indent + 1, ln, indent + 1), text: '" ', forceMoveMarkers: true });
              }
            }
            if (edits.length > 0) {
              editor.pushUndoStop();
              editor.executeEdits("sap-toggle-comment", edits);
              editor.pushUndoStop();
            }
          });

          // 7. Ctrl+M -> Jump to Matching ABAP Block (IF<->ENDIF, LOOP<->ENDLOOP, CASE<->ENDCASE, TRY<->ENDTRY, CLASS<->ENDCLASS, METHOD<->ENDMETHOD, FORM<->ENDFORM) or Bracket
          const ABAP_BLOCK_PAIRS = [
            [/^\s*IF\b/i, /^\s*ENDIF\b/i],
            [/^\s*LOOP\b/i, /^\s*ENDLOOP\b/i],
            [/^\s*CASE\b/i, /^\s*ENDCASE\b/i],
            [/^\s*TRY\b/i, /^\s*ENDTRY\b/i],
            [/^\s*DO\b/i, /^\s*ENDDO\b/i],
            [/^\s*WHILE\b/i, /^\s*ENDWHILE\b/i],
            [/^\s*CLASS\b/i, /^\s*ENDCLASS\b/i],
            [/^\s*INTERFACE\b/i, /^\s*ENDINTERFACE\b/i],
            [/^\s*METHOD\b/i, /^\s*ENDMETHOD\b/i],
            [/^\s*FORM\b/i, /^\s*ENDFORM\b/i],
            [/^\s*AT\s+(?:FIRST|LAST|NEW|END\s+OF)\b/i, /^\s*ENDAT\b/i],
            [/^\s*DEFINE\b/i, /^\s*END-OF-DEFINITION\b/i],
          ];
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyM, () => {
            const model = editor.getModel();
            const pos = editor.getPosition();
            if (!model || !pos) return;
            const curLine = model.getLineContent(pos.lineNumber);
            const maxLine = model.getLineCount();

            for (const [openRe, closeRe] of ABAP_BLOCK_PAIRS) {
              if (openRe.test(curLine)) {
                let depth = 0;
                for (let ln = pos.lineNumber; ln <= maxLine; ln++) {
                  const t = model.getLineContent(ln);
                  if (t.trimStart().startsWith("*") || t.trimStart().startsWith('"')) continue;
                  if (openRe.test(t)) depth++;
                  if (closeRe.test(t)) {
                    depth--;
                    if (depth === 0) {
                      editor.revealLineInCenter(ln);
                      editor.setPosition({ lineNumber: ln, column: (t.match(/^\s*/)?.[0].length || 0) + 1 });
                      return;
                    }
                  }
                }
              } else if (closeRe.test(curLine)) {
                let depth = 0;
                for (let ln = pos.lineNumber; ln >= 1; ln--) {
                  const t = model.getLineContent(ln);
                  if (t.trimStart().startsWith("*") || t.trimStart().startsWith('"')) continue;
                  if (closeRe.test(t)) depth++;
                  if (openRe.test(t)) {
                    depth--;
                    if (depth === 0) {
                      editor.revealLineInCenter(ln);
                      editor.setPosition({ lineNumber: ln, column: (t.match(/^\s*/)?.[0].length || 0) + 1 });
                      return;
                    }
                  }
                }
              }
            }
            // Fallback to bracket jump (`( <-> )`, `[ <-> ]`)
            editor.trigger("sap-kbd", "editor.action.jumpToBracket", null);
          });

          // 8. Alt+Up / Alt+Down -> Move Line(s) Up / Down; Shift+Alt+Up/Down -> Copy Line Up / Down
          editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.UpArrow, () => {
            setColumnSelectionMode(false);
            editor.trigger("sap-kbd", "editor.action.moveLinesUpAction", null);
          });
          editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.DownArrow, () => {
            setColumnSelectionMode(false);
            editor.trigger("sap-kbd", "editor.action.moveLinesDownAction", null);
          });
          editor.addCommand(monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.UpArrow, () => {
            setColumnSelectionMode(false);
            editor.trigger("sap-kbd", "editor.action.copyLinesUpAction", null);
          });
          editor.addCommand(monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.DownArrow, () => {
            setColumnSelectionMode(false);
            editor.trigger("sap-kbd", "editor.action.copyLinesDownAction", null);
          });

          // 9. Ctrl+F3 -> SAP Activate (Save + Check), overriding Monaco's default Find Next Selection
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.F3, () => {
            if (typeof callbacks.onActivate === "function") callbacks.onActivate();
          });

          // Prevent Chrome/Edge PWA from hijacking Ctrl+D (Bookmark), Ctrl+L (Address Bar), Ctrl+U (View Source), Ctrl+G (Find), Ctrl+F3 (Activate)
          editor.onKeyDown((e) => {
            const be = e.browserEvent;
            if (be && be.ctrlKey && !be.altKey) {
              const k = String(be.key || "").toLowerCase();
              if (k === "d" || k === "l" || k === "u" || k === "g" || k === "m" || k === "f3") {
                be.preventDefault();
              }
            }
          });

          editor.onDidChangeCursorSelection(() => {
            updateColModeIndicator();
          });

          editor.onDidChangeCursorPosition((e) => {
            if (callbacks.onCursor) callbacks.onCursor(e.position.lineNumber, e.position.column);
          });
          editor.onDidChangeModelContent(() => {
            if (callbacks.onChange) callbacks.onChange(editor.getValue());
          });

          // Toggle red breakpoint dots on left gutter / line number click
          // + Double-Click / Ctrl+Click Forward Navigation to SE16N (DDIC Tables) & SE24 (Global Classes)
          editor.onMouseDown((e) => {
            const mt = monaco.editor.MouseTargetType;
            const targetType = e.target && e.target.type;
            if (
              targetType === mt.GUTTER_GLYPH_MARGIN ||
              targetType === mt.GUTTER_LINE_NUMBERS
            ) {
              const ln = e.target.position && e.target.position.lineNumber;
              if (ln && ln >= 1) {
                window.AbapMonaco.toggleBreakpoint(ln);
              }
              return;
            }

            // Double-click (or Ctrl+Click) on a known DDIC Table -> open in SE16N; Global Class -> open in SE24
            const detail = e.event && e.event.detail;
            const isNavGesture = detail === 2 || (e.event && e.event.ctrlKey && !e.event.altKey);
            if (isNavGesture && targetType === mt.CONTENT_TEXT && e.target.position && typeof callbacks.onNavigateSymbol === "function") {
              const model = editor.getModel();
              if (!model) return;
              const pos = e.target.position;
              const lineText = model.getLineContent(pos.lineNumber);
              // Skip comment lines and text after inline "
              const trimmedLine = lineText.trimStart();
              if (trimmedLine.startsWith("*")) return;
              const quoteIdx = lineText.indexOf('"');
              if (quoteIdx >= 0 && pos.column - 1 >= quoteIdx) return;

              const wordInfo = model.getWordAtPosition(pos);
              if (!wordInfo || !wordInfo.word) return;
              const upper = wordInfo.word.toUpperCase();

              if (state.ddicMap.has(upper)) {
                callbacks.onNavigateSymbol({ kind: "TABLE", name: upper });
              } else if (state.globalClasses.some((g) => g && g.name && g.name.toUpperCase() === upper)) {
                callbacks.onNavigateSymbol({ kind: "GLOBAL", name: upper });
              }
            }
          });

          resolve(editor);
        });
      });
    },

    getEditor() {
      return state.editor;
    },

    getValue() {
      return state.editor ? state.editor.getValue() : "";
    },

    setValue(code) {
      if (!state.editor) return;
      const model = state.editor.getModel();
      if (model) model.setValue(code || "");
    },

    // Replace full content while preserving Ctrl+Z undo stack, cursor line & scroll position (Pretty Printer!)
    replaceValuePreservingUndo(code) {
      if (!state.editor) return;
      const model = state.editor.getModel();
      if (!model) return;
      const pos = state.editor.getPosition();
      const scrollTop = state.editor.getScrollTop();
      const fullRange = model.getFullModelRange();
      state.editor.pushUndoStop();
      state.editor.executeEdits("abap-pretty-printer", [
        { range: fullRange, text: code ?? "", forceMoveMarkers: true },
      ]);
      state.editor.pushUndoStop();
      if (pos) {
        const safeLine = Math.min(pos.lineNumber, model.getLineCount());
        const safeCol = Math.min(pos.column, model.getLineMaxColumn(safeLine));
        state.editor.setPosition({ lineNumber: safeLine, column: safeCol });
      }
      state.editor.setScrollTop(scrollTop);
    },

    // Insert SAP Pattern snippet at cursor preserving current line indentation & Ctrl+Z undo
    insertSnippetAtCursor(snippetText) {
      if (!state.editor) return;
      const model = state.editor.getModel();
      if (!model) return;
      const sel = state.editor.getSelection() || new state.monaco.Selection(1, 1, 1, 1);
      const lineContent = model.getLineContent(sel.startLineNumber);
      const baseIndent = (lineContent.match(/^(\s*)/) || ["", ""])[1];
      const beforeCursor = lineContent.slice(0, sel.startColumn - 1);
      const rawLines = String(snippetText || "").replace(/\r\n/g, "\n").split("\n");
      const indented = rawLines
        .map((ln, idx) => (idx === 0 && beforeCursor.trim().length > 0 ? ln : baseIndent + ln))
        .join("\n");
      state.editor.pushUndoStop();
      state.editor.executeEdits("sap-pattern-insert", [
        { range: sel, text: indented, forceMoveMarkers: true },
      ]);
      state.editor.pushUndoStop();
      state.editor.focus();
    },

    setTheme(uiTheme) {
      if (!state.monaco) return;
      state.monaco.editor.setTheme(THEME_MAP[uiTheme] || "sap-quartz-light");
    },

    updateDdicTables(tables) {
      state.ddicTables = Array.isArray(tables) ? tables : [];
      state.ddicMap.clear();
      for (const t of state.ddicTables) {
        if (t && t.name) state.ddicMap.set(t.name.toUpperCase(), t);
      }
    },

    updateGlobalClasses(globals) {
      state.globalClasses = Array.isArray(globals) ? globals : [];
    },

    updateCompletionCatalog(catalog) {
      if (catalog && typeof catalog === "object") {
        state.completionCatalog = catalog;
      }
    },

    setMarkers(issues) {
      if (!state.monaco || !state.editor) return;
      const model = state.editor.getModel();
      if (!model) return;
      const Sev = state.monaco.MarkerSeverity;
      const maxLine = model.getLineCount();

      const markers = (issues || []).map((iss) => {
        const sr = Math.min(Math.max(1, iss.start?.row || 1), maxLine);
        const er = Math.min(Math.max(sr, iss.end?.row || sr), maxLine);
        const sc = Math.max(1, iss.start?.col || 1);
        const ec = Math.max(sc + 1, iss.end?.col || model.getLineMaxColumn(er));
        const sevStr = String(iss.severity || "Error").toLowerCase();
        const severity = sevStr.includes("warn") ? Sev.Warning : sevStr.includes("info") ? Sev.Info : Sev.Error;
        const parts = [`[${iss.category || iss.key || "SAP Check"}] ${iss.message || "Error"}`];
        if (iss.explanation) parts.push(`Why: ${iss.explanation}`);
        if (iss.fix) parts.push(`Fix: ${iss.fix}`);
        return {
          severity,
          message: parts.join("\n"),
          startLineNumber: sr,
          startColumn: sc,
          endLineNumber: er,
          endColumn: ec,
        };
      });

      state.monaco.editor.setModelMarkers(model, "abaplint", markers);
    },

    jumpTo(row, col = 1) {
      if (!state.editor) return;
      const line = Math.max(1, Number(row) || 1);
      const column = Math.max(1, Number(col) || 1);
      state.editor.revealLineInCenter(line);
      state.editor.setPosition({ lineNumber: line, column });
      state.editor.focus();
    },

    layout() {
      if (state.editor) state.editor.layout();
    },

    // ==================== PHASE 2 DEBUGGER EDITOR APIS ====================
    setCurrentFile(filename) {
      state.currentFile = String(filename || "").trim();
      applyBreakpointDecorations();
      applyDebugLineDecorations();
    },

    toggleBreakpoint(line, filename) {
      const ln = Math.floor(Number(line));
      if (!ln || ln < 1) return false;
      const targetName = filename !== undefined && filename !== null && filename !== ""
        ? String(filename)
        : (state.currentFile || "program.prog.abap");
      const key = normFileKey(targetName);
      let entry = state.breakpointsByFile.get(key);
      if (!entry) {
        entry = { file: displayFileName(targetName), lines: new Set() };
        state.breakpointsByFile.set(key, entry);
      }
      let added = false;
      if (entry.lines.has(ln)) {
        entry.lines.delete(ln);
        if (entry.lines.size === 0) state.breakpointsByFile.delete(key);
      } else {
        entry.lines.add(ln);
        added = true;
      }
      applyBreakpointDecorations();
      applyDebugLineDecorations();
      notifyBreakpointsChange();
      return added;
    },

    getBreakpoints(filename) {
      return getBreakpointEntries(filename);
    },

    clearBreakpoints(filename) {
      if (filename !== undefined && filename !== null && filename !== "") {
        state.breakpointsByFile.delete(normFileKey(filename));
      } else {
        state.breakpointsByFile.clear();
      }
      applyBreakpointDecorations();
      applyDebugLineDecorations();
      notifyBreakpointsChange();
    },

    setActiveDebugLine(line) {
      const ln = Math.floor(Number(line));
      if (!ln || ln < 1) {
        state.activeDebugLine = null;
        applyDebugLineDecorations();
        return;
      }
      state.activeDebugLine = ln;
      applyDebugLineDecorations();
      if (state.editor) {
        const model = state.editor.getModel();
        const maxLine = model ? model.getLineCount() : ln;
        const safeLine = Math.min(Math.max(1, ln), maxLine);
        state.editor.revealLineInCenter(safeLine);
      }
    },

    clearDebugLine() {
      state.activeDebugLine = null;
      applyDebugLineDecorations();
    },

    setReadOnly(flag) {
      if (!state.editor) return;
      state.editor.updateOptions({ readOnly: Boolean(flag) });
    },

    onBreakpointsChange(cb) {
      if (typeof cb !== "function") return () => {};
      state.bpListeners.push(cb);
      return () => {
        const idx = state.bpListeners.indexOf(cb);
        if (idx >= 0) state.bpListeners.splice(idx, 1);
      };
    },
  };
})();
