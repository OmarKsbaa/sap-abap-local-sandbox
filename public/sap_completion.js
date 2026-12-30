/* ============================================================================
 * public/sap_completion.js
 * Strict SAP ABAP Context-Sensitive Code Completion Engine (SE38 / SE80 / ADT)
 * Powered by live @abaplint/core metadata catalog (/api/completion/catalog)
 * + real local buffer scope, chained return-type resolution & ABAP clause grammar.
 *
 * ZERO false completions:
 *  - Undeclared object (`lo_bad->`) -> []
 *  - Invalid method in chain (`lo_alv->get_column( )->`) -> []
 *  - Valid chain (`lo_alv->get_columns( )->get_column( 'EBELN' )->`) -> exact CL_SALV_COLUMN methods!
 *  - Static `=>` shows ONLY static methods/constants/types (never instance methods)
 *  - Instance `->` shows ONLY instance methods/attributes/interface methods
 *  - `PARAMETERS ` -> [] until parameter name is typed; then ONLY TYPE/LIKE/AS CHECKBOX/RADIOBUTTON GROUP (never DEFAULT before type!)
 *  - `SELECT` clauses -> strict FROM tables / WHERE columns / INTO targets / @host vars
 *  - `CATCH ` / `RAISE EXCEPTION TYPE ` -> ONLY CX_* / ZCX_* / LCX_* exception classes
 *  - Inside method call `lo_obj->meth( ... )` -> ONLY that method's parameters!
 * ============================================================================ */
(function (root) {
  "use strict";

  const SY_FIELDS = [
    ["mandt", "CLNT 3", "Current client (100)"],
    ["subrc", "INT4", "Return code (0 = success)"],
    ["dbcnt", "INT4", "Number of DB rows processed"],
    ["uname", "CHAR 12", "Logged-on user name"],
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
  ];

  const BUILTIN_TYPES = [
    ["i", "Integer (4-byte)"],
    ["string", "Variable-length character string"],
    ["c", "Fixed-length character"],
    ["p", "Packed decimal number"],
    ["n", "Numeric text"],
    ["d", "Date (YYYYMMDD)"],
    ["t", "Time (HHMMSS)"],
    ["f", "Floating point"],
    ["xstring", "Byte string"],
    ["abap_bool", "Boolean flag (abap_true / abap_false)"],
    ["decfloat34", "Decimal floating point"],
    ["int8", "8-byte integer"],
  ];

  const RANGE_FIELDS = [
    ["sign", "CHAR 1", "Include ('I') or Exclude ('E')"],
    ["option", "CHAR 2", "EQ, NE, BT, CP, GT, GE, LT, LE"],
    ["low", "ANY", "Lower / single comparison value"],
    ["high", "ANY", "Upper interval value (for BT)"],
  ];

  // Valid ABAP non-block statement starters (block statements live in SAP_BLOCK_TEMPLATES below!)
  const STATEMENT_STARTERS = [
    "REPORT", "TABLES", "TYPES", "DATA", "CONSTANTS", "STATICS", "FIELD-SYMBOLS",
    "PARAMETERS", "SELECT-OPTIONS", "SELECTION-SCREEN",
    "INITIALIZATION.", "AT SELECTION-SCREEN.", "START-OF-SELECTION.", "END-OF-SELECTION.",
    "ENDCLASS.", "ENDINTERFACE.",
    "SELECT", "INSERT", "UPDATE", "MODIFY", "DELETE", "COMMIT WORK.", "ROLLBACK WORK.",
    "ENDLOOP.", "READ TABLE", "APPEND", "SORT", "COLLECT", "CLEAR", "REFRESH", "FREE",
    "ENDIF.", "ENDCASE.", "ENDDO.", "ENDWHILE.",
    "CHECK", "EXIT.", "CONTINUE.", "RETURN.",
    "CATCH", "CLEANUP.", "ENDTRY.",
    "RAISE EXCEPTION TYPE", "RAISE EVENT",
    "CALL FUNCTION", "CALL METHOD", "CALL SCREEN", "LEAVE TO SCREEN",
    "CREATE OBJECT", "SET HANDLER", "SET PF-STATUS", "SET TITLEBAR",
    "ENDFORM.", "PERFORM",
    "WRITE", "SKIP.", "ULINE.", "MESSAGE",
    "CONCATENATE", "SPLIT", "REPLACE", "FIND", "CONDENSE", "TRANSLATE",
    "BREAK-POINT.", "ASSERT",
  ];

  // Authentic SAP GUI SE38 / ADT ABAP Code Templates (auto-close blocks with cursor tab-stops)
  function tplDoc(preview) {
    return "```abap\n" + preview + "\n```";
  }

  const SAP_BLOCK_TEMPLATES = [
    // --- Conditionals ---
    {
      label: "IF",
      filterText: "IF",
      detail: "SAP Template: IF <cond>. ... ENDIF.",
      insertText: "IF ${1}.\n  ${0}\nENDIF.",
      sortText: "00_IF",
      documentation: tplDoc("IF <condition>.\n  ...\nENDIF."),
    },
    {
      label: "IF ... ELSE",
      filterText: "IFELSE IF ELSE",
      detail: "SAP Template: IF <cond>. ... ELSE. ... ENDIF.",
      insertText: "IF ${1}.\n  ${2}\nELSE.\n  ${0}\nENDIF.",
      sortText: "01_IF_ELSE",
      documentation: tplDoc("IF <condition>.\n  ...\nELSE.\n  ...\nENDIF."),
    },
    {
      label: "ELSEIF",
      filterText: "ELSEIF",
      detail: "SAP Template: ELSEIF <cond>.",
      insertText: "ELSEIF ${1}.\n  ${0}",
      sortText: "00_ELSEIF",
      documentation: tplDoc("ELSEIF <condition>.\n  ..."),
    },
    {
      label: "ELSE",
      filterText: "ELSE",
      detail: "SAP Template: ELSE.",
      insertText: "ELSE.\n  ${0}",
      sortText: "00_ELSE",
      documentation: tplDoc("ELSE.\n  ..."),
    },
    {
      label: "CASE",
      filterText: "CASE",
      detail: "SAP Template: CASE <expr>. WHEN ... WHEN OTHERS. ENDCASE.",
      insertText: "CASE ${1}.\n  WHEN ${2}.\n    ${3}\n  WHEN OTHERS.\n    ${0}\nENDCASE.",
      sortText: "00_CASE",
      documentation: tplDoc("CASE <var>.\n  WHEN <val>.\n    ...\n  WHEN OTHERS.\n    ...\nENDCASE."),
    },
    {
      label: "WHEN",
      filterText: "WHEN",
      detail: "SAP Template: WHEN <value>.",
      insertText: "WHEN ${1}.\n  ${0}",
      sortText: "00_WHEN",
      documentation: tplDoc("WHEN <value>.\n  ..."),
    },
    {
      label: "WHEN OTHERS",
      filterText: "WHEN OTHERS",
      detail: "SAP Template: WHEN OTHERS.",
      insertText: "WHEN OTHERS.\n  ${0}",
      sortText: "01_WHEN_OTHERS",
      documentation: tplDoc("WHEN OTHERS.\n  ..."),
    },

    // --- Loops ---
    {
      label: "LOOP",
      filterText: "LOOP AT",
      detail: "SAP Template: LOOP AT <itab>. ... ENDLOOP.",
      insertText: "LOOP AT ${1}.\n  ${0}\nENDLOOP.",
      sortText: "00_LOOP",
      documentation: tplDoc("LOOP AT <itab> INTO DATA(ls_row).\n  ...\nENDLOOP."),
    },
    {
      label: "LOOP AT ... INTO DATA",
      filterText: "LOOP AT INTO DATA",
      detail: "SAP Template: LOOP AT <itab> INTO DATA(<wa>). ... ENDLOOP.",
      insertText: "LOOP AT ${1:lt_table} INTO DATA(${2:ls_row}).\n  ${0}\nENDLOOP.",
      sortText: "01_LOOP_INTO",
      documentation: tplDoc("LOOP AT lt_table INTO DATA(ls_row).\n  ...\nENDLOOP."),
    },
    {
      label: "LOOP AT ... ASSIGNING",
      filterText: "LOOP AT ASSIGNING FIELD-SYMBOL",
      detail: "SAP Template: LOOP AT <itab> ASSIGNING FIELD-SYMBOL(<fs>). ... ENDLOOP.",
      insertText: "LOOP AT ${1:lt_table} ASSIGNING FIELD-SYMBOL(<${2:ls_row}>).\n  ${0}\nENDLOOP.",
      sortText: "02_LOOP_ASSIGN",
      documentation: tplDoc("LOOP AT lt_table ASSIGNING FIELD-SYMBOL(<ls_row>).\n  ...\nENDLOOP."),
    },
    {
      label: "LOOP AT ... GROUP BY",
      filterText: "LOOP AT GROUP BY",
      detail: "SAP Template: LOOP AT <itab> GROUP BY ... ENDLOOP.",
      insertText: "LOOP AT ${1:lt_table} INTO DATA(${2:ls_row})\n  GROUP BY ( ${3:key = ls_row-field} )\n  INTO DATA(${4:ls_group}).\n  ${0}\nENDLOOP.",
      sortText: "03_LOOP_GROUP",
      documentation: tplDoc("LOOP AT lt_table INTO DATA(ls_row)\n  GROUP BY ( key = ls_row-field )\n  INTO DATA(ls_group).\n  ...\nENDLOOP."),
    },
    {
      label: "DO",
      filterText: "DO TIMES",
      detail: "SAP Template: DO <n> TIMES. ... ENDDO.",
      insertText: "DO ${1} TIMES.\n  ${0}\nENDDO.",
      sortText: "00_DO",
      documentation: tplDoc("DO <n> TIMES.\n  ...\nENDDO."),
    },
    {
      label: "DO ... ENDDO",
      filterText: "DO ENDDO",
      detail: "SAP Template: Unconditional DO. ... ENDDO.",
      insertText: "DO.\n  ${0}\nENDDO.",
      sortText: "01_DO_PLAIN",
      documentation: tplDoc("DO.\n  ...\n  IF <exit_cond>. EXIT. ENDIF.\nENDDO."),
    },
    {
      label: "WHILE",
      filterText: "WHILE",
      detail: "SAP Template: WHILE <cond>. ... ENDWHILE.",
      insertText: "WHILE ${1}.\n  ${0}\nENDWHILE.",
      sortText: "00_WHILE",
      documentation: tplDoc("WHILE <condition>.\n  ...\nENDWHILE."),
    },
    {
      label: "PROVIDE",
      filterText: "PROVIDE",
      detail: "SAP Template: PROVIDE ... ENDPROVIDE.",
      insertText: "PROVIDE ${1:*} FROM ${2:lt_itab} BETWEEN ${3:lv_begda} AND ${4:lv_endda}.\n  ${0}\nENDPROVIDE.",
      sortText: "00_PROVIDE",
      documentation: tplDoc("PROVIDE * FROM lt_itab BETWEEN lv_begda AND lv_endda.\n  ...\nENDPROVIDE."),
    },

    // --- Modern ABAP FOR Iteration (statement-level helpers) ---
    {
      label: "FOR (VALUE #( FOR ... IN ... ))",
      filterText: "FOR VALUE IN",
      detail: "Modern ABAP 7.40+: Table comprehension with FOR ... IN",
      insertText: "DATA(${1:lt_result}) = VALUE ${2:#}( FOR ${3:ls_row} IN ${4:lt_itab} (\n  ${0}\n) ).",
      sortText: "00_FOR_VALUE",
      documentation: tplDoc("DATA(lt_result) = VALUE #( FOR ls_row IN lt_itab (\n  ...\n) )."),
    },
    {
      label: "FOR (REDUCE #( INIT ... FOR ... ))",
      filterText: "FOR REDUCE INIT NEXT",
      detail: "Modern ABAP 7.40+: Aggregate/sum with REDUCE #( ... FOR ... )",
      insertText: "DATA(${1:lv_total}) = REDUCE ${2:i}( INIT ${3:lv_acc} = 0\n  FOR ${4:ls_row} IN ${5:lt_itab}\n  NEXT ${3:lv_acc} += ${0} ).",
      sortText: "01_FOR_REDUCE",
      documentation: tplDoc("DATA(lv_total) = REDUCE i( INIT lv_acc = 0\n  FOR ls_row IN lt_itab\n  NEXT lv_acc += ls_row-amount )."),
    },
    {
      label: "FOR (Conditional UNTIL)",
      filterText: "FOR UNTIL THEN",
      detail: "Modern ABAP 7.40+: Counter loop VALUE #( FOR i = 1 THEN i + 1 UNTIL ... )",
      insertText: "DATA(${1:lt_result}) = VALUE ${2:#}( FOR ${3:lv_i} = ${4:1} THEN ${3:lv_i} + 1 UNTIL ${3:lv_i} > ${5:10} (\n  ${0}\n) ).",
      sortText: "02_FOR_UNTIL",
      documentation: tplDoc("DATA(lt_result) = VALUE #( FOR lv_i = 1 THEN lv_i + 1 UNTIL lv_i > 10 (\n  ...\n) )."),
    },

    // --- Exception Handling ---
    {
      label: "TRY",
      filterText: "TRY CATCH ENDTRY",
      detail: "SAP Template: TRY. ... CATCH ... ENDTRY.",
      insertText: "TRY.\n    ${1}\n  CATCH ${2:cx_root} INTO DATA(${3:lx_err}).\n    ${0}\nENDTRY.",
      sortText: "00_TRY",
      documentation: tplDoc("TRY.\n    ...\n  CATCH cx_root INTO DATA(lx_err).\n    ...\nENDTRY."),
    },
    {
      label: "TRY ... CLEANUP",
      filterText: "TRY CATCH CLEANUP ENDTRY",
      detail: "SAP Template: TRY. ... CATCH ... CLEANUP. ... ENDTRY.",
      insertText: "TRY.\n    ${1}\n  CATCH ${2:cx_root} INTO DATA(${3:lx_err}).\n    ${4}\n  CLEANUP.\n    ${0}\nENDTRY.",
      sortText: "01_TRY_CLEANUP",
      documentation: tplDoc("TRY.\n    ...\n  CATCH cx_root INTO DATA(lx_err).\n    ...\n  CLEANUP.\n    ...\nENDTRY."),
    },

    // --- Control Breaks (inside LOOP AT) ---
    {
      label: "AT FIRST",
      filterText: "AT FIRST ENDAT",
      detail: "SAP Template: AT FIRST. ... ENDAT.",
      insertText: "AT FIRST.\n  ${0}\nENDAT.",
      sortText: "00_AT_FIRST",
      documentation: tplDoc("AT FIRST.\n  ...\nENDAT."),
    },
    {
      label: "AT LAST",
      filterText: "AT LAST ENDAT",
      detail: "SAP Template: AT LAST. ... ENDAT.",
      insertText: "AT LAST.\n  ${0}\nENDAT.",
      sortText: "01_AT_LAST",
      documentation: tplDoc("AT LAST.\n  ...\nENDAT."),
    },
    {
      label: "AT NEW",
      filterText: "AT NEW ENDAT",
      detail: "SAP Template: AT NEW <field>. ... ENDAT.",
      insertText: "AT NEW ${1:field}.\n  ${0}\nENDAT.",
      sortText: "02_AT_NEW",
      documentation: tplDoc("AT NEW <field>.\n  ...\nENDAT."),
    },
    {
      label: "AT END OF",
      filterText: "AT END OF ENDAT",
      detail: "SAP Template: AT END OF <field>. ... ENDAT.",
      insertText: "AT END OF ${1:field}.\n  ${0}\nENDAT.",
      sortText: "03_AT_END",
      documentation: tplDoc("AT END OF <field>.\n  ...\nENDAT."),
    },
    {
      label: "ON CHANGE OF",
      filterText: "ON CHANGE OF ENDON",
      detail: "SAP Template: ON CHANGE OF <field>. ... ENDON.",
      insertText: "ON CHANGE OF ${1:field}.\n  ${0}\nENDON.",
      sortText: "00_ON_CHANGE",
      documentation: tplDoc("ON CHANGE OF <field>.\n  ...\nENDON."),
    },

    // --- Object-Oriented & Modularization ---
    {
      label: "CLASS",
      filterText: "CLASS DEFINITION IMPLEMENTATION",
      detail: "SAP Template: Local CLASS DEFINITION + IMPLEMENTATION",
      insertText: "CLASS ${1:lcl_name} DEFINITION FINAL.\n  PUBLIC SECTION.\n    ${2}\n  PRIVATE SECTION.\n    ${3}\nENDCLASS.\n\nCLASS ${1:lcl_name} IMPLEMENTATION.\n  ${0}\nENDCLASS.",
      sortText: "00_CLASS",
      documentation: tplDoc("CLASS lcl_name DEFINITION FINAL.\n  PUBLIC SECTION.\n    ...\n  PRIVATE SECTION.\n    ...\nENDCLASS.\n\nCLASS lcl_name IMPLEMENTATION.\n  ...\nENDCLASS."),
    },
    {
      label: "CLASS ... DEFINITION",
      filterText: "CLASS DEFINITION",
      detail: "SAP Template: CLASS <name> DEFINITION. ... ENDCLASS.",
      insertText: "CLASS ${1:lcl_name} DEFINITION.\n  PUBLIC SECTION.\n    ${0}\nENDCLASS.",
      sortText: "01_CLASS_DEF",
      documentation: tplDoc("CLASS lcl_name DEFINITION.\n  PUBLIC SECTION.\n    ...\nENDCLASS."),
    },
    {
      label: "CLASS ... IMPLEMENTATION",
      filterText: "CLASS IMPLEMENTATION",
      detail: "SAP Template: CLASS <name> IMPLEMENTATION. ... ENDCLASS.",
      insertText: "CLASS ${1:lcl_name} IMPLEMENTATION.\n  ${0}\nENDCLASS.",
      sortText: "02_CLASS_IMPL",
      documentation: tplDoc("CLASS lcl_name IMPLEMENTATION.\n  ...\nENDCLASS."),
    },
    {
      label: "CLASS ... FOR TESTING",
      filterText: "CLASS FOR TESTING ABAP UNIT",
      detail: "SAP Template: ABAP Unit Local Test Class",
      insertText: "CLASS ${1:ltcl_test} DEFINITION FINAL FOR TESTING\n  DURATION SHORT RISK LEVEL HARMLESS.\n  PRIVATE SECTION.\n    METHODS ${2:test_case} FOR TESTING.\nENDCLASS.\n\nCLASS ${1:ltcl_test} IMPLEMENTATION.\n  METHOD ${2:test_case}.\n    ${0}\n  ENDMETHOD.\nENDCLASS.",
      sortText: "03_CLASS_TEST",
      documentation: tplDoc("CLASS ltcl_test DEFINITION FINAL FOR TESTING\n  DURATION SHORT RISK LEVEL HARMLESS.\n  PRIVATE SECTION.\n    METHODS test_case FOR TESTING.\nENDCLASS."),
    },
    {
      label: "INTERFACE",
      filterText: "INTERFACE ENDINTERFACE",
      detail: "SAP Template: INTERFACE <name>. ... ENDINTERFACE.",
      insertText: "INTERFACE ${1:lif_name}.\n  ${0}\nENDINTERFACE.",
      sortText: "00_INTERFACE",
      documentation: tplDoc("INTERFACE lif_name.\n  ...\nENDINTERFACE."),
    },
    {
      label: "METHOD",
      filterText: "METHOD ENDMETHOD",
      detail: "SAP Template: METHOD <name>. ... ENDMETHOD.",
      insertText: "METHOD ${1:method_name}.\n  ${0}\nENDMETHOD.",
      sortText: "00_METHOD",
      documentation: tplDoc("METHOD method_name.\n  ...\nENDMETHOD."),
    },
    {
      label: "FORM",
      filterText: "FORM ENDFORM",
      detail: "SAP Template: FORM <name>. ... ENDFORM.",
      insertText: "FORM ${1:subroutine_name}.\n  ${0}\nENDFORM.",
      sortText: "00_FORM",
      documentation: tplDoc("FORM subroutine_name.\n  ...\nENDFORM."),
    },
    {
      label: "FUNCTION",
      filterText: "FUNCTION ENDFUNCTION",
      detail: "SAP Template: FUNCTION <name>. ... ENDFUNCTION.",
      insertText: "FUNCTION ${1:z_fm_name}.\n  ${0}\nENDFUNCTION.",
      sortText: "00_FUNCTION",
      documentation: tplDoc("FUNCTION z_fm_name.\n  ...\nENDFUNCTION."),
    },
    {
      label: "MODULE",
      filterText: "MODULE ENDMODULE",
      detail: "SAP Template: MODULE <name> OUTPUT/INPUT. ... ENDMODULE.",
      insertText: "MODULE ${1:status_0100} ${2|OUTPUT,INPUT|}.\n  ${0}\nENDMODULE.",
      sortText: "00_MODULE",
      documentation: tplDoc("MODULE status_0100 OUTPUT.\n  ...\nENDMODULE."),
    },
    {
      label: "DEFINE",
      filterText: "DEFINE END-OF-DEFINITION",
      detail: "SAP Template: Macro DEFINE <name>. ... END-OF-DEFINITION.",
      insertText: "DEFINE ${1:macro_name}.\n  ${0}\nEND-OF-DEFINITION.",
      sortText: "00_DEFINE",
      documentation: tplDoc("DEFINE macro_name.\n  ...\nEND-OF-DEFINITION."),
    },

    // --- Structures, Selection Screen & Open SQL Templates ---
    {
      label: "TYPES: BEGIN OF ... END OF",
      filterText: "TYPES BEGIN OF",
      detail: "SAP Template: Structured TYPE definition",
      insertText: "TYPES: BEGIN OF ${1:ty_struct},\n         ${2:field} TYPE ${3:string},\n       END OF ${1:ty_struct}.",
      sortText: "01_TYPES_STRUCT",
      documentation: tplDoc("TYPES: BEGIN OF ty_struct,\n         field TYPE string,\n       END OF ty_struct."),
    },
    {
      label: "DATA: BEGIN OF ... END OF",
      filterText: "DATA BEGIN OF",
      detail: "SAP Template: Structured DATA work area",
      insertText: "DATA: BEGIN OF ${1:ls_struct},\n        ${2:field} TYPE ${3:string},\n      END OF ${1:ls_struct}.",
      sortText: "01_DATA_STRUCT",
      documentation: tplDoc("DATA: BEGIN OF ls_struct,\n        field TYPE string,\n      END OF ls_struct."),
    },
    {
      label: "SELECTION-SCREEN BEGIN OF BLOCK",
      filterText: "SELECTION-SCREEN BEGIN OF BLOCK",
      detail: "SAP Template: Selection-Screen Frame Block",
      insertText: "SELECTION-SCREEN BEGIN OF BLOCK ${1:b1} WITH FRAME TITLE TEXT-${2:001}.\n  ${0}\nSELECTION-SCREEN END OF BLOCK ${1:b1}.",
      sortText: "01_SELSCR_BLOCK",
      documentation: tplDoc("SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.\n  ...\nSELECTION-SCREEN END OF BLOCK b1."),
    },
    {
      label: "SELECTION-SCREEN BEGIN OF LINE",
      filterText: "SELECTION-SCREEN BEGIN OF LINE",
      detail: "SAP Template: Selection-Screen Single Line",
      insertText: "SELECTION-SCREEN BEGIN OF LINE.\n  ${0}\nSELECTION-SCREEN END OF LINE.",
      sortText: "02_SELSCR_LINE",
      documentation: tplDoc("SELECTION-SCREEN BEGIN OF LINE.\n  ...\nSELECTION-SCREEN END OF LINE."),
    },
    {
      label: "SELECT ... INTO TABLE",
      filterText: "SELECT FROM WHERE INTO TABLE",
      detail: "SAP Template: Modern Open SQL SELECT into inline table",
      insertText: "SELECT ${1:*}\n  FROM ${2:ekko}\n  WHERE ${3:ebeln IN @s_ebeln}\n  INTO TABLE @DATA(${4:lt_result}).",
      sortText: "01_SELECT_TAB",
      documentation: tplDoc("SELECT *\n  FROM ekko\n  WHERE ebeln IN @s_ebeln\n  INTO TABLE @DATA(lt_result)."),
    },
    {
      label: "SELECT SINGLE",
      filterText: "SELECT SINGLE FROM WHERE INTO",
      detail: "SAP Template: SELECT SINGLE row into inline work area",
      insertText: "SELECT SINGLE ${1:*}\n  FROM ${2:ekko}\n  WHERE ${3:ebeln = @lv_ebeln}\n  INTO @DATA(${4:ls_result}).",
      sortText: "02_SELECT_SINGLE",
      documentation: tplDoc("SELECT SINGLE *\n  FROM ekko\n  WHERE ebeln = @lv_ebeln\n  INTO @DATA(ls_result)."),
    },
    {
      label: "SELECT ... ENDSELECT",
      filterText: "SELECT ENDSELECT",
      detail: "SAP Template: SELECT ... ENDSELECT loop block",
      insertText: "SELECT ${1:*} FROM ${2:ekko} INTO ${3:ls_row} WHERE ${4}.\n  ${0}\nENDSELECT.",
      sortText: "03_SELECT_END",
      documentation: tplDoc("SELECT * FROM ekko INTO ls_row WHERE <cond>.\n  ...\nENDSELECT."),
    },
  ];

  const CLASS_DEF_STARTERS = [
    "PUBLIC SECTION.", "PROTECTED SECTION.", "PRIVATE SECTION.",
    "INTERFACES", "ALIASES", "TYPES", "DATA", "CLASS-DATA", "CONSTANTS",
    "METHODS", "CLASS-METHODS", "EVENTS", "CLASS-EVENTS", "ENDCLASS.",
  ];

  const PRIMITIVE_SET = new Set([
    "I", "C", "N", "D", "T", "F", "P", "X", "STRING", "XSTRING",
    "ABAP_BOOL", "DECFLOAT16", "DECFLOAT34", "INT8", "CHAR1", "FLAG",
  ]);

  function stripComment(line) {
    const trimmed = line.trimStart();
    if (trimmed.startsWith("*")) return "";
    let inS = false, inB = false, inP = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === "'" && !inB && !inP) inS = !inS;
      else if (ch === "`" && !inS && !inP) inB = !inB;
      else if (ch === "|" && !inS && !inB) inP = !inP;
      else if (ch === '"' && !inS && !inB && !inP) return line.slice(0, i);
    }
    return line;
  }

  function isCursorInCommentOrString(lineBefore) {
    if (lineBefore.trimStart().startsWith("*")) return true;
    let inS = false, inB = false, inP = false;
    for (let i = 0; i < lineBefore.length; i++) {
      const ch = lineBefore[i];
      if (ch === "'" && !inB && !inP) inS = !inS;
      else if (ch === "`" && !inS && !inP) inB = !inB;
      else if (ch === "|" && !inS && !inB) inP = !inP;
      else if (ch === '"' && !inS && !inB && !inP) return true;
    }
    // Allow string-context completion ONLY for CALL FUNCTION '...'
    if (inS && /\bCALL\s+FUNCTION\s+'[^']*$/i.test(lineBefore)) return false;
    return inS || inB;
  }

  // Extract current ABAP statement text from the last period '.' up to cursor
  function extractCurrentStatement(lines, lineNum, col) {
    const upToCursor = lines.slice(0, lineNum - 1).map(stripComment);
    const curLineBefore = stripComment(lines[lineNum - 1].slice(0, col - 1));
    upToCursor.push(curLineBefore);

    // Walk backward to the most recent unquoted '.'
    const joined = upToCursor.join("\n");
    let lastDot = -1;
    let inS = false, inB = false, inP = false;
    for (let i = 0; i < joined.length; i++) {
      const ch = joined[i];
      if (ch === "'" && !inB && !inP) inS = !inS;
      else if (ch === "`" && !inS && !inP) inB = !inB;
      else if (ch === "|" && !inS && !inB) inP = !inP;
      else if (ch === "." && !inS && !inB && !inP) {
        lastDot = i;
      }
    }
    return joined.slice(lastDot + 1);
  }

  // Get the active comma-separated sub-clause if statement uses ':' chaining
  function getActiveChainClause(stmtText) {
    const trimmed = stmtText.trimStart();
    const colonIdx = findTopLevelChar(trimmed, ":");
    if (colonIdx < 0) return trimmed;
    const prefix = trimmed.slice(0, colonIdx).trim();
    const rest = trimmed.slice(colonIdx + 1);
    // Find last top-level comma in rest
    let lastComma = -1;
    let depth = 0, inS = false;
    for (let i = 0; i < rest.length; i++) {
      const ch = rest[i];
      if (ch === "'") inS = !inS;
      else if (!inS) {
        if (ch === "(") depth++;
        else if (ch === ")") depth = Math.max(0, depth - 1);
        else if (ch === "," && depth === 0) lastComma = i;
      }
    }
    const seg = rest.slice(lastComma + 1);
    return prefix + " " + seg;
  }

  function findTopLevelChar(str, target) {
    let depth = 0, inS = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "'") inS = !inS;
      else if (!inS) {
        if (ch === "(") depth++;
        else if (ch === ")") depth = Math.max(0, depth - 1);
        else if (ch === target && depth === 0) return i;
      }
    }
    return -1;
  }

  // ==================== REAL LOCAL SCOPE & SYMBOL PARSER ====================
  function parseBufferSymbols(code, cursorLine, catalog) {
    const vars = new Map();        // lowerName -> { name, kind: 'oref'|'itab'|'struct'|'range'|'scalar', type: UPPER, rowType: UPPER }
    const localStructs = new Map(); // UPPER_TYPE_NAME -> [{ name, type }]
    const localTableTypes = new Map(); // UPPER_TTYPE -> UPPER_ROW_TYPE
    const localTypes = new Set();  // UPPER_TYPE_NAME
    const localClasses = {};       // UPPER_CLS -> same shape as catalog.classes[X]
    const sqlAliases = new Map();  // lowerAlias -> UPPER_TABLE

    let enclosingClass = null;
    let enclosingZone = "TOP"; // "TOP" | "CLASS_DEF" | "CLASS_IMPL" | "METHOD"
    let curDefClass = null;
    let curVisibility = "PUBLIC";
    let curImplClass = null;
    let inMethod = false;

    const lines = String(code || "").split(/\r?\n/);

    // First pass: line-by-line tracking of enclosing class/zone + local BEGIN OF structs + statements
    let curStructName = null;
    let stmtBuf = "";
    let stmtStartLine = 1;

    function processStatement(rawStmt, sLine) {
      const stmt = rawStmt.replace(/\s+/g, " ").trim();
      if (!stmt) return;
      const upper = stmt.toUpperCase();

      // CLASS ... DEFINITION
      let m = stmt.match(/^CLASS\s+(\w+)\s+DEFINITION\b(.*)$/i);
      if (m) {
        const clsName = m[1].toUpperCase();
        const rest = m[2] || "";
        const supMatch = rest.match(/\bINHERITING\s+FROM\s+(\w+)/i);
        const isAbs = /\bABSTRACT\b/i.test(rest);
        const isFin = /\bFINAL\b/i.test(rest);
        curDefClass = clsName;
        curVisibility = "PUBLIC";
        if (!localClasses[clsName]) {
          localClasses[clsName] = {
            name: clsName,
            kind: "CLAS",
            superclass: supMatch ? supMatch[1].toUpperCase() : "",
            interfaces: [],
            isAbstract: isAbs,
            isFinal: isFin,
            isException: /^LCX_/i.test(clsName) || (supMatch && /^Z?CX_/i.test(supMatch[1])),
            methods: [],
            attributes: [],
            events: [],
            types: [],
          };
        }
        return;
      }

      // INTERFACE ...
      m = stmt.match(/^INTERFACE\s+(\w+)\b/i);
      if (m) {
        const intfName = m[1].toUpperCase();
        curDefClass = intfName;
        curVisibility = "PUBLIC";
        if (!localClasses[intfName]) {
          localClasses[intfName] = {
            name: intfName,
            kind: "INTF",
            superclass: "",
            interfaces: [],
            isAbstract: false,
            isFinal: false,
            isException: false,
            methods: [],
            attributes: [],
            events: [],
            types: [],
          };
        }
        return;
      }

      if (/^ENDCLASS\b|^ENDINTERFACE\b/i.test(stmt)) {
        curDefClass = null;
        curImplClass = null;
        inMethod = false;
        return;
      }

      m = stmt.match(/^CLASS\s+(\w+)\s+IMPLEMENTATION\b/i);
      if (m) {
        curImplClass = m[1].toUpperCase();
        inMethod = false;
        return;
      }
      if (/^METHOD\s+/i.test(stmt)) { inMethod = true; return; }
      if (/^ENDMETHOD\b/i.test(stmt)) { inMethod = false; return; }
      if (/^PUBLIC\s+SECTION\b/i.test(stmt)) { curVisibility = "PUBLIC"; return; }
      if (/^PROTECTED\s+SECTION\b/i.test(stmt)) { curVisibility = "PROTECTED"; return; }
      if (/^PRIVATE\s+SECTION\b/i.test(stmt)) { curVisibility = "PRIVATE"; return; }

      if (curDefClass && /^INTERFACES\b/i.test(stmt)) {
        const rest = stmt.replace(/^INTERFACES\s*:?\s*/i, "");
        for (const part of rest.split(",")) {
          const im = part.trim().match(/^(\w+)/);
          if (im) localClasses[curDefClass].interfaces.push(im[1].toUpperCase());
        }
        return;
      }

      // METHODS / CLASS-METHODS inside local class/interface
      if (curDefClass && /^(CLASS-)?METHODS\b/i.test(stmt)) {
        const isStatic = /^CLASS-METHODS\b/i.test(stmt);
        const body = stmt.replace(/^(?:CLASS-)?METHODS\s*:?\s*/i, "");
        for (const part of splitTopLevelComma(body)) {
          const mm = part.trim().match(/^([\w~]+)\b(.*)$/);
          if (!mm) continue;
          const mName = mm[1].toUpperCase();
          const sig = mm[2] || "";
          const retM = sig.match(/\bRETURNING\s+VALUE\(\s*(\w+)\s*\)\s+TYPE\s+(REF\s+TO\s+)?(\w+)/i);
          const importing = [];
          const exporting = [];
          const changing = [];
          const raising = [];
          extractMethodSigParams(sig, importing, exporting, changing, raising);
          localClasses[curDefClass].methods.push({
            name: mName,
            isStatic,
            visibility: curVisibility,
            returningName: retM ? retM[1].toLowerCase() : "",
            returningType: retM ? retM[3].toUpperCase() : "",
            returningIsRef: Boolean(retM && retM[2]),
            importing,
            exporting,
            changing,
            raising,
          });
        }
        return;
      }

      // EVENTS / CLASS-EVENTS inside local class/interface
      if (curDefClass && /^(CLASS-)?EVENTS\b/i.test(stmt)) {
        const isStatic = /^CLASS-EVENTS\b/i.test(stmt);
        const body = stmt.replace(/^(?:CLASS-)?EVENTS\s*:?\s*/i, "");
        for (const part of splitTopLevelComma(body)) {
          const em = part.trim().match(/^(\w+)/);
          if (em) {
            localClasses[curDefClass].events.push({
              name: em[1].toUpperCase(),
              isStatic,
              visibility: curVisibility,
              params: [],
            });
          }
        }
        return;
      }

      // TYPES: BEGIN OF ... END OF ... OR TYPES tt_x TYPE TABLE OF ty_x
      if (/^TYPES\b/i.test(stmt)) {
        const body = stmt.replace(/^TYPES\s*:?\s*/i, "");
        const parts = splitTopLevelComma(body);
        for (const p of parts) {
          const pt = p.trim();
          let tm;
          if ((tm = pt.match(/^BEGIN\s+OF\s+(\w+)/i))) {
            curStructName = tm[1].toUpperCase();
            localTypes.add(curStructName);
            if (!localStructs.has(curStructName)) localStructs.set(curStructName, []);
            if (curDefClass) localClasses[curDefClass].types.push({ name: curStructName, visibility: curVisibility });
          } else if (/^END\s+OF\s+(\w+)/i.test(pt)) {
            curStructName = null;
          } else if (curStructName && (tm = pt.match(/^(\w+)\s+TYPE\s+([\w-]+)/i))) {
            localStructs.get(curStructName).push({ name: tm[1].toUpperCase(), type: tm[2].toUpperCase() });
          } else if ((tm = pt.match(/^(\w+)\s+TYPE\s+(?:STANDARD|SORTED|HASHED)?\s*TABLE\s+OF\s+(\w+)/i))) {
            const tt = tm[1].toUpperCase();
            const rt = tm[2].toUpperCase();
            localTypes.add(tt);
            localTableTypes.set(tt, rt);
            if (curDefClass) localClasses[curDefClass].types.push({ name: tt, visibility: curVisibility });
          } else if ((tm = pt.match(/^(\w+)\s+TYPE\s+/i))) {
            const tn = tm[1].toUpperCase();
            localTypes.add(tn);
            if (curDefClass) localClasses[curDefClass].types.push({ name: tn, visibility: curVisibility });
          }
        }
        return;
      }

      // DATA / CLASS-DATA / CONSTANTS / STATICS / PARAMETERS / FIELD-SYMBOLS (exclude inline DATA(...))
      if (/^(?:DATA|CLASS-DATA|CONSTANTS|STATICS|PARAMETERS|FIELD-SYMBOLS)(?=\s|:)/i.test(stmt)) {
        const kwMatch = stmt.match(/^(DATA|CLASS-DATA|CONSTANTS|STATICS|PARAMETERS|FIELD-SYMBOLS)\b/i);
        const kw = kwMatch[1].toUpperCase();
        const body = stmt.replace(/^(?:DATA|CLASS-DATA|CONSTANTS|STATICS|PARAMETERS|FIELD-SYMBOLS)\s*:?\s*/i, "");
        for (const part of splitTopLevelComma(body)) {
          const pt = part.trim();
          const dm = pt.match(/^(<?\w+>?)\s+TYPE\s+(REF\s+TO\s+)?((?:STANDARD|SORTED|HASHED)?\s*TABLE\s+OF\s+)?([\w-]+)/i);
          if (dm) {
            const vName = dm[1].toLowerCase();
            const isRef = Boolean(dm[2]);
            const isTab = Boolean(dm[3]);
            const rawType = dm[4].toUpperCase();
            let entry;
            if (isRef) {
              entry = { name: vName, kind: "oref", type: rawType, rowType: "" };
            } else if (isTab) {
              entry = { name: vName, kind: "itab", type: rawType, rowType: rawType };
            } else if (localTableTypes.has(rawType)) {
              entry = { name: vName, kind: "itab", type: rawType, rowType: localTableTypes.get(rawType) };
            } else if (rawType.includes("-") || PRIMITIVE_SET.has(rawType)) {
              entry = { name: vName, kind: "scalar", type: rawType, rowType: "" };
            } else if (localStructs.has(rawType) || (catalog?.structures && catalog.structures[rawType])) {
              entry = { name: vName, kind: "struct", type: rawType, rowType: "" };
            } else {
              entry = { name: vName, kind: "scalar", type: rawType, rowType: "" };
            }
            if (curDefClass) {
              localClasses[curDefClass].attributes.push({
                name: vName.toUpperCase(),
                isStatic: kw === "CLASS-DATA" || kw === "CONSTANTS",
                isConstant: kw === "CONSTANTS",
                visibility: curVisibility,
                type: rawType,
                isRef,
              });
            } else {
              vars.set(vName, entry);
            }
          } else {
            // Checkbox / radiobutton parameter
            const pm = pt.match(/^(\w+)\s+(?:AS\s+CHECKBOX|RADIOBUTTON\s+GROUP)\b/i);
            if (pm && !curDefClass) {
              vars.set(pm[1].toLowerCase(), { name: pm[1].toLowerCase(), kind: "scalar", type: "ABAP_BOOL", rowType: "" });
            }
          }
        }
        return;
      }

      // SELECT-OPTIONS
      if (/^SELECT-OPTIONS\b/i.test(stmt)) {
        const body = stmt.replace(/^SELECT-OPTIONS\s*:?\s*/i, "");
        for (const part of splitTopLevelComma(body)) {
          const sm = part.trim().match(/^(\w+)\s+FOR\s+([\w-]+)/i);
          if (sm) {
            vars.set(sm[1].toLowerCase(), { name: sm[1].toLowerCase(), kind: "range", type: sm[2].toUpperCase(), rowType: "RANGE" });
          }
        }
        return;
      }

      // TABLES
      if (/^TABLES\b/i.test(stmt)) {
        const body = stmt.replace(/^TABLES\s*:?\s*/i, "");
        for (const part of splitTopLevelComma(body)) {
          const tm = part.trim().match(/^(\w+)/);
          if (tm) {
            const tn = tm[1].toUpperCase();
            vars.set(tm[1].toLowerCase(), { name: tm[1].toLowerCase(), kind: "struct", type: tn, rowType: "" });
          }
        }
        return;
      }

      // SQL aliases: FROM ekko AS a / JOIN ekpo AS b
      for (const am of stmt.matchAll(/\b(?:FROM|JOIN)\s+(\w+)\s+AS\s+(\w+)/gi)) {
        sqlAliases.set(am[2].toLowerCase(), am[1].toUpperCase());
      }

      // Inline DATA(lo_x) = NEW cls( ... )
      let im = stmt.match(/\bDATA\(\s*(\w+)\s*\)\s*=\s*NEW\s+(\w+)\s*\(/i);
      if (im) {
        vars.set(im[1].toLowerCase(), { name: im[1].toLowerCase(), kind: "oref", type: im[2].toUpperCase(), rowType: "" });
      }

      // Inline DATA(lo_x) = expr->method( ... )
      im = stmt.match(/\bDATA\(\s*(\w+)\s*\)\s*=\s*([a-zA-Z_][\w>-]*\s*(?:->|=>)[^.]+)$/i);
      if (im && !/\bNEW\s+\w+/i.test(im[2])) {
        const resolved = resolveExpressionType(im[2].trim(), { vars, localClasses, enclosingClass: curImplClass }, catalog);
        if (resolved) {
          vars.set(im[1].toLowerCase(), {
            name: im[1].toLowerCase(),
            kind: resolved.isRef ? "oref" : "scalar",
            type: resolved.type,
            rowType: "",
          });
        }
      }

      // Assignment lo_x = expr->method( ... ) (if lo_x not yet typed)
      im = stmt.match(/^(\w+)\s*=\s*([a-zA-Z_][\w>-]*\s*(?:->|=>).+)$/i);
      if (im && !vars.has(im[1].toLowerCase())) {
        const resolved = resolveExpressionType(im[2].trim(), { vars, localClasses, enclosingClass: curImplClass }, catalog);
        if (resolved && resolved.isRef) {
          vars.set(im[1].toLowerCase(), { name: im[1].toLowerCase(), kind: "oref", type: resolved.type, rowType: "" });
        }
      }

      // cl_salv_table=>factory( IMPORTING r_salv_table = DATA(lo_alv) )
      im = stmt.match(/r_salv_table\s*=\s*(?:DATA\(\s*(\w+)\s*\)|(\w+))/i);
      if (im) {
        const vn = (im[1] || im[2]).toLowerCase();
        vars.set(vn, { name: vn, kind: "oref", type: "CL_SALV_TABLE", rowType: "" });
      }

      // CATCH cx_... INTO DATA(lx_...)
      im = stmt.match(/^CATCH\s+(\w+)\s+INTO\s+(?:DATA\(\s*(\w+)\s*\)|(\w+))/i);
      if (im) {
        const vn = (im[2] || im[3]).toLowerCase();
        vars.set(vn, { name: vn, kind: "oref", type: im[1].toUpperCase(), rowType: "" });
      }

      // SELECT ... INTO TABLE @DATA(lt_x) FROM tbl
      im = stmt.match(/\bINTO\s+(?:CORRESPONDING\s+FIELDS\s+OF\s+)?TABLE\s+@?DATA\(\s*(\w+)\s*\)/i);
      if (im) {
        const fromM = stmt.match(/\bFROM\s+(\w+)/i);
        const rt = fromM ? fromM[1].toUpperCase() : "";
        vars.set(im[1].toLowerCase(), { name: im[1].toLowerCase(), kind: "itab", type: rt, rowType: rt });
      }

      // LOOP AT lt_x INTO DATA(ls_x) / ASSIGNING FIELD-SYMBOL(<fs>)
      im = stmt.match(/^LOOP\s+AT\s+(\w+)\s+(?:INTO\s+DATA\(\s*(\w+)\s*\)|ASSIGNING\s+FIELD-SYMBOL\(\s*(<\w+>)\s*\))/i);
      if (im) {
        const tabVar = vars.get(im[1].toLowerCase());
        const targetVar = (im[2] || im[3]).toLowerCase();
        const rt = tabVar?.rowType || "";
        vars.set(targetVar, { name: targetVar, kind: rt ? "struct" : "scalar", type: rt, rowType: "" });
      }

      // General fallback inline DATA(lv_x)
      for (const mAll of stmt.matchAll(/\bDATA\(\s*(\w+)\s*\)/gi)) {
        const vn = mAll[1].toLowerCase();
        if (!vars.has(vn)) vars.set(vn, { name: vn, kind: "scalar", type: "INLINE", rowType: "" });
      }
      for (const fsAll of stmt.matchAll(/\bFIELD-SYMBOL\(\s*(<\w+>)\s*\)/gi)) {
        const fn = fsAll[1].toLowerCase();
        if (!vars.has(fn)) vars.set(fn, { name: fn, kind: "scalar", type: "INLINE", rowType: "" });
      }
    }

    for (let i = 0; i < lines.length; i++) {
      const lineNo = i + 1;
      const clean = stripComment(lines[i]);
      if (lineNo === cursorLine) {
        enclosingClass = curDefClass || curImplClass;
        enclosingZone = curDefClass ? "CLASS_DEF" : curImplClass ? (inMethod ? "METHOD" : "CLASS_IMPL") : "TOP";
      }
      if (!clean.trim()) continue;

      let part = clean;
      while (part.length > 0) {
        const dotIdx = findTopLevelChar(part, ".");
        if (dotIdx >= 0) {
          stmtBuf += " " + part.slice(0, dotIdx);
          processStatement(stmtBuf, stmtStartLine);
          stmtBuf = "";
          stmtStartLine = lineNo;
          part = part.slice(dotIdx + 1);
        } else {
          stmtBuf += " " + part;
          break;
        }
      }
    }

    return { vars, localStructs, localTableTypes, localTypes, localClasses, sqlAliases, enclosingClass, enclosingZone };
  }

  function splitTopLevelComma(str) {
    const out = [];
    let cur = "", depth = 0, inS = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "'") inS = !inS;
      else if (!inS) {
        if (ch === "(") depth++;
        else if (ch === ")") depth = Math.max(0, depth - 1);
        else if (ch === "," && depth === 0) {
          out.push(cur);
          cur = "";
          continue;
        }
      }
      cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out;
  }

  function extractMethodSigParams(sig, importing, exporting, changing, raising) {
    const sections = ["IMPORTING", "EXPORTING", "CHANGING", "RETURNING", "RAISING", "EXCEPTIONS"];
    const tokens = sig.split(/\s+/).filter(Boolean);
    let curSec = "";
    for (let i = 0; i < tokens.length; i++) {
      const up = tokens[i].toUpperCase();
      if (sections.includes(up)) { curSec = up; continue; }
      if (curSec === "RAISING") {
        if (/^[A-Z_][\w]*$/i.test(tokens[i])) raising.push(up);
      } else if (curSec === "IMPORTING" || curSec === "EXPORTING" || curSec === "CHANGING") {
        if (up === "TYPE" || up === "REF" || up === "TO" || up === "OPTIONAL" || up === "DEFAULT" || up === "PREFERRED" || up === "PARAMETER") continue;
        // Parameter name (may be VALUE(iv_x))
        const vm = tokens[i].match(/^(?:VALUE|REFERENCE)\(\s*(\w+)\s*\)$/i);
        const pName = vm ? vm[1].toLowerCase() : (/^[a-z_][\w]*$/i.test(tokens[i]) ? tokens[i].toLowerCase() : "");
        if (pName && tokens[i + 1] && tokens[i + 1].toUpperCase() === "TYPE") {
          const pType = (tokens[i + 2]?.toUpperCase() === "REF" && tokens[i + 3]?.toUpperCase() === "TO")
            ? (tokens[i + 4] || "").toUpperCase()
            : (tokens[i + 2] || "").toUpperCase();
          const bucket = curSec === "IMPORTING" ? importing : curSec === "EXPORTING" ? exporting : changing;
          bucket.push({ name: pName, type: pType });
        }
      }
    }
  }

  // ==================== CLASS METADATA & INHERITANCE LOOKUP ====================
  function lookupClass(name, syms, catalog) {
    if (!name) return null;
    const upper = String(name).toUpperCase();
    return (syms?.localClasses && syms.localClasses[upper]) || (catalog?.classes && catalog.classes[upper]) || null;
  }

  // Collect all inherited + interface members of a class/interface
  function collectEffectiveMembers(className, syms, catalog, allowPrivate) {
    const visited = new Set();
    const methodsMap = new Map();
    const attrsMap = new Map();
    const eventsMap = new Map();
    const typesMap = new Map();

    function walk(clsName, isSelf) {
      const upper = String(clsName || "").toUpperCase();
      if (!upper || visited.has(upper)) return;
      visited.add(upper);

      const def = lookupClass(upper, syms, catalog);
      if (!def) return;

      const visOk = (vis) => {
        if (vis === "PUBLIC") return true;
        if (vis === "PROTECTED") return isSelf || allowPrivate;
        if (vis === "PRIVATE") return isSelf && allowPrivate;
        return true;
      };

      for (const m of def.methods || []) {
        if (!visOk(m.visibility)) continue;
        if (!methodsMap.has(m.name)) methodsMap.set(m.name, { ...m, owner: upper });
      }
      for (const a of def.attributes || []) {
        if (!visOk(a.visibility)) continue;
        if (!attrsMap.has(a.name)) attrsMap.set(a.name, { ...a, owner: upper });
      }
      for (const ev of def.events || []) {
        if (!visOk(ev.visibility)) continue;
        if (!eventsMap.has(ev.name)) eventsMap.set(ev.name, { ...ev, owner: upper });
      }
      for (const t of def.types || []) {
        if (!visOk(t.visibility)) continue;
        if (!typesMap.has(t.name)) typesMap.set(t.name, { ...t, owner: upper });
      }

      // Implemented interfaces expose intf~member on implementing class
      for (const intfName of def.interfaces || []) {
        const idef = lookupClass(intfName, syms, catalog);
        if (!idef) continue;
        for (const m of idef.methods || []) {
          const fullName = `${intfName}~${m.name}`;
          if (!methodsMap.has(fullName)) methodsMap.set(fullName, { ...m, name: fullName, owner: intfName });
        }
        for (const a of idef.attributes || []) {
          const fullName = `${intfName}~${a.name}`;
          if (!attrsMap.has(fullName)) attrsMap.set(fullName, { ...a, name: fullName, owner: intfName });
        }
      }

      if (def.superclass) {
        walk(def.superclass, false);
      }
    }

    walk(className, true);
    return {
      methods: Array.from(methodsMap.values()),
      attributes: Array.from(attrsMap.values()),
      events: Array.from(eventsMap.values()),
      types: Array.from(typesMap.values()),
    };
  }

  // ==================== STRICT CHAINED RECEIVER EXPRESSION RESOLVER ====================
  // Parses chains like `lo_alv->get_columns( )->get_column( 'EBELN' )` into segments:
  // [{ op: null, expr: 'lo_alv' }, { op: '->', expr: 'get_columns', isCall: true }, { op: '->', expr: 'get_column', isCall: true }]
  function splitArrowChain(rawExpr) {
    const segs = [];
    let i = 0;
    const s = rawExpr.trim();
    let cur = "";
    let lastOp = null;
    let depth = 0, inS = false;

    while (i < s.length) {
      const ch = s[i];
      if (ch === "'") {
        inS = !inS;
        cur += ch;
        i++;
        continue;
      }
      if (!inS) {
        if (ch === "(") depth++;
        else if (ch === ")") depth = Math.max(0, depth - 1);
        else if (depth === 0 && (s.slice(i, i + 2) === "->" || s.slice(i, i + 2) === "=>")) {
          segs.push({ op: lastOp, raw: cur.trim() });
          lastOp = s.slice(i, i + 2);
          cur = "";
          i += 2;
          continue;
        }
      }
      cur += ch;
      i++;
    }
    if (cur.trim()) segs.push({ op: lastOp, raw: cur.trim() });
    return segs;
  }

  // Extract receiver chain immediately preceding the final `->` or `=>` on current line
  function extractReceiverBeforeArrow(lineBefore) {
    const m = lineBefore.match(/(->|=>)\s*([\w~]*)$/);
    if (!m) return null;
    const finalOp = m[1];
    const partial = m[2] || "";
    const arrowPos = lineBefore.length - m[0].length;

    // Walk backward from arrowPos to collect the complete receiver expression (matching balanced parens!)
    let idx = arrowPos - 1;
    while (idx >= 0 && /\s/.test(lineBefore[idx])) idx--;
    if (idx < 0) return null;

    let depth = 0;
    let inS = false;
    let end = idx + 1;
    while (idx >= 0) {
      const ch = lineBefore[idx];
      if (ch === "'") { inS = !inS; idx--; continue; }
      if (!inS) {
        if (ch === ")") { depth++; idx--; continue; }
        if (ch === "(") {
          if (depth === 0) break;
          depth--;
          idx--;
          continue;
        }
        if (depth === 0) {
          // Allow identifier chars, ~, >, -, = (only as part of -> or =>), and whitespace right before '(' or ->
          if (/[\w~]/.test(ch)) { idx--; continue; }
          if ((ch === ">" && idx > 0 && (lineBefore[idx - 1] === "-" || lineBefore[idx - 1] === "="))) {
            idx -= 2;
            continue;
          }
          if (/\s/.test(ch)) {
            // Check if whitespace separates `NEW cls` or `method (`
            const beforeWs = lineBefore.slice(0, idx).trimEnd();
            if (/\bNEW$/i.test(beforeWs)) {
              idx = beforeWs.length - 3;
              break;
            }
            if (lineBefore[idx + 1] === "(") { idx--; continue; }
            break;
          }
          break;
        }
      }
      idx--;
    }
    const expr = lineBefore.slice(idx + 1, end).trim();
    if (!expr) return null;
    return { expr, finalOp, partial };
  }

  // Resolve full expression like `lo_alv->get_columns( )` -> { type: 'CL_SALV_COLUMNS_TABLE', isRef: true, isPrivateSelf: bool } or null
  function resolveExpressionType(expr, syms, catalog, finalOpHint = "->") {
    if (!expr) return null;

    // Handle `NEW cl_xyz( ... )`
    const newM = expr.match(/^NEW\s+(\w+)\s*\(.*\)$/i);
    if (newM) {
      const clsName = newM[1].toUpperCase();
      if (!lookupClass(clsName, syms, catalog)) return null;
      return { type: clsName, isRef: true, isPrivateSelf: false };
    }

    const segs = splitArrowChain(expr);
    if (segs.length === 0) return null;

    // Step 1: Resolve root segment
    const rootRaw = segs[0].raw;
    const rootIdentM = rootRaw.match(/^([a-zA-Z_][\w]*)$/);
    if (!rootIdentM) return null;
    const rootLower = rootIdentM[1].toLowerCase();
    const rootUpper = rootLower.toUpperCase();

    let curType = null;
    let isRef = false;
    let isPrivateSelf = false;
    const firstNextOp = segs.length > 1 ? segs[1].op : finalOpHint;

    if (firstNextOp === "=>") {
      // Static access MUST start from a real Class or Interface name (or declared ref in ABAP, though standard is class/intf)
      if (lookupClass(rootUpper, syms, catalog)) {
        curType = rootUpper;
        isRef = true;
        isPrivateSelf = syms.enclosingClass === rootUpper;
      } else {
        return null;
      }
    } else {
      // Instance access (`->`): MUST be `me`, `super`, or a declared `oref` variable!
      if (rootLower === "me") {
        if (!syms.enclosingClass) return null;
        curType = syms.enclosingClass;
        isRef = true;
        isPrivateSelf = true;
      } else if (rootLower === "super") {
        if (!syms.enclosingClass) return null;
        const enc = lookupClass(syms.enclosingClass, syms, catalog);
        if (!enc || !enc.superclass) return null;
        curType = enc.superclass;
        isRef = true;
        isPrivateSelf = true;
      } else {
        const v = syms.vars.get(rootLower);
        if (!v || v.kind !== "oref" || !lookupClass(v.type, syms, catalog)) {
          return null; // STRICT: undeclared or non-object variable -> ZERO completions!
        }
        curType = v.type;
        isRef = true;
        isPrivateSelf = syms.enclosingClass === curType;
      }
    }

    // Step 2: Walk EVERY intermediate segment (`->get_columns( )`, `->get_column( 'EBELN' )`, `->attr`)
    for (let k = 1; k < segs.length; k++) {
      const seg = segs[k];
      const op = seg.op;
      const callM = seg.raw.match(/^([\w~]+)\s*\(.*\)$/i);
      const attrM = seg.raw.match(/^([\w~]+)$/i);
      const members = collectEffectiveMembers(curType, syms, catalog, isPrivateSelf);

      if (callM) {
        const methName = callM[1].toUpperCase();
        const found = members.methods.find((m) => m.name === methName);
        // STRICT: If method does NOT exist on curType (e.g. lo_alv->get_column( )!), fail immediately!
        if (!found) return null;
        // Static operator check
        if (op === "=>" && !found.isStatic) return null;
        // Method must actually return an object reference to chain further!
        if (!found.returningType || !found.returningIsRef || !lookupClass(found.returningType, syms, catalog)) {
          return null;
        }
        curType = found.returningType;
        isRef = true;
        isPrivateSelf = syms.enclosingClass === curType;
      } else if (attrM) {
        const attrName = attrM[1].toUpperCase();
        const found = members.attributes.find((a) => a.name === attrName);
        if (!found) return null;
        if (op === "=>" && !found.isStatic) return null;
        if (!found.type || !found.isRef || !lookupClass(found.type, syms, catalog)) {
          return null;
        }
        curType = found.type;
        isRef = true;
        isPrivateSelf = syms.enclosingClass === curType;
      } else {
        return null;
      }
    }

    return { type: curType, isRef, isPrivateSelf };
  }

  // ==================== INSIDE METHOD CALL PARENTHESIS DETECTOR ====================
  function detectInsideMethodCall(stmtText) {
    // Walk backward from end to find the innermost unclosed '('
    let depth = 0, inS = false, openIdx = -1;
    for (let i = stmtText.length - 1; i >= 0; i--) {
      const ch = stmtText[i];
      if (ch === "'") inS = !inS;
      else if (!inS) {
        if (ch === ")") depth++;
        else if (ch === "(") {
          if (depth === 0) { openIdx = i; break; }
          depth--;
        }
      }
    }
    if (openIdx < 0) return null;

    const beforeParen = stmtText.slice(0, openIdx).trimEnd();
    const insideArgs = stmtText.slice(openIdx + 1);

    // Check `NEW cls(`
    const newM = beforeParen.match(/\bNEW\s+(\w+)$/i);
    if (newM) {
      return { kind: "NEW", className: newM[1].toUpperCase(), methodName: "CONSTRUCTOR", insideArgs };
    }

    // Check `receiver->method(` or `class=>method(`
    const callM = beforeParen.match(/(->|=>)\s*([\w~]+)$/);
    if (callM) {
      const op = callM[1];
      const methodName = callM[2].toUpperCase();
      const recv = extractReceiverBeforeArrow(beforeParen.slice(0, beforeParen.length - callM[2].length));
      if (recv) {
        return { kind: "CALL", receiverExpr: recv.expr, op, methodName, insideArgs };
      }
    }

    return null;
  }

  // ==================== INSIDE CONSTRUCTOR EXPRESSION DETECTOR (`VALUE #(`, `REDUCE #(`, `COND #(`, `SWITCH #(`, `FILTER #(`) ====================
  function detectInsideConstructorExpr(stmtText) {
    let depth = 0, inS = false;
    for (let i = stmtText.length - 1; i >= 0; i--) {
      const ch = stmtText[i];
      if (ch === "'") inS = !inS;
      else if (!inS) {
        if (ch === ")") depth++;
        else if (ch === "(") {
          if (depth === 0) {
            const before = stmtText.slice(0, i).trimEnd();
            const inside = stmtText.slice(i + 1);
            const ctorM = before.match(/\b(VALUE|REDUCE|COND|SWITCH|FILTER|CORRESPONDING|NEW)\s+(?:#|\w+)$/i);
            if (ctorM) {
              return { op: ctorM[1].toUpperCase(), inside };
            }
            // Keep walking outward in case cursor is inside nested `FOR ... ( ... )` or `WHERE ( ... )`
          } else {
            depth--;
          }
        }
      }
    }
    return null;
  }

  // ==================== MAIN STRICT CONTEXT COMPLETION ENGINE ====================
  function computeCompletions({ code, lineNumber, column, catalog, ddicTables = [], globalClasses = [] }) {
    const lines = String(code || "").split(/\r?\n/);
    const safeLine = Math.min(Math.max(1, lineNumber || 1), lines.length);
    const lineText = lines[safeLine - 1] || "";
    const colIdx = Math.max(0, (column || 1) - 1);
    const lineBefore = lineText.slice(0, colIdx);
    const lineAfter = lineText.slice(colIdx);
    const hasTrailingDot = lineAfter.trimStart().startsWith(".");

    if (isCursorInCommentOrString(lineBefore)) return [];

    const syms = parseBufferSymbols(code, safeLine, catalog);
    const ddicMap = new Map();
    for (const t of ddicTables) {
      if (t && t.name) ddicMap.set(t.name.toUpperCase(), t);
    }

    // Helper builders (normalized items; abap_monaco.js maps `kind` to Monaco CompletionItemKind)
    const mk = (label, kind, detail, insertText, sortText, extra) => ({
      label,
      kind,
      detail: detail || "",
      insertText: insertText || label,
      sortText: sortText || `5_${label}`,
      ...(extra || {}),
    });

    const mkSnippet = (tpl) => ({
      label: tpl.label,
      kind: "Snippet",
      detail: tpl.detail || "",
      insertText: tpl.insertText,
      sortText: tpl.sortText || `0_${tpl.label}`,
      filterText: tpl.filterText || tpl.label,
      documentation: tpl.documentation || "",
    });

    const getAllTypeProposals = () => {
      const out = [];
      for (const [bt, desc] of BUILTIN_TYPES) {
        out.push(mk(bt, "Type", `ABAP Built-in — ${desc}`, bt, `0_${bt}`));
      }
      for (const ty of syms.localTypes) {
        out.push(mk(ty.toLowerCase(), "Type", "Local TYPE", ty.toLowerCase(), `1_${ty}`));
      }
      for (const dt of catalog?.dataElements || []) {
        out.push(mk(dt.name.toLowerCase(), "Type", `DTEL ${dt.type}${dt.desc ? " — " + dt.desc : ""}`, dt.name.toLowerCase(), `2_${dt.name}`));
      }
      for (const tbl of ddicTables) {
        out.push(mk(tbl.name.toLowerCase(), "Struct", `DDIC Table — ${tbl.description || ""}`, tbl.name.toLowerCase(), `3_${tbl.name}`));
      }
      for (const stName of Object.keys(catalog?.structures || {})) {
        if (!ddicMap.has(stName)) {
          out.push(mk(stName.toLowerCase(), "Struct", "DDIC Structure", stName.toLowerCase(), `3_${stName}`));
        }
      }
      return out;
    };

    const getAllClassProposals = ({ exceptionsOnly = false, interfacesOnly = false, classesOnly = false, concreteOnly = false } = {}) => {
      const out = [];
      const seen = new Set();
      const pushCls = (def, sourceLabel) => {
        if (!def || seen.has(def.name)) return;
        if (exceptionsOnly && !def.isException && def.name !== "CX_ROOT") return;
        if (interfacesOnly && def.kind !== "INTF") return;
        if (classesOnly && def.kind !== "CLAS") return;
        if (concreteOnly && (def.kind !== "CLAS" || def.isAbstract)) return;
        seen.add(def.name);
        out.push(mk(
          def.name.toLowerCase(),
          def.kind === "INTF" ? "Interface" : "Class",
          `${sourceLabel}${def.isAbstract ? " (ABSTRACT)" : ""}${def.isException ? " (Exception)" : ""}`,
          def.name.toLowerCase(),
          `1_${def.name}`
        ));
      };
      for (const lc of Object.values(syms.localClasses)) pushCls(lc, "Local");
      for (const gc of Object.values(catalog?.classes || {})) {
        pushCls(gc, /^Z|^Y/i.test(gc.name) ? "SE24 Global" : "SAP Standard");
      }
      return out;
    };

    const getInScopeValueProposals = () => {
      const out = [];
      for (const v of syms.vars.values()) {
        out.push(mk(v.name, "Variable", `${v.kind.toUpperCase()} ${v.type}`, v.name, `1_${v.name}`));
      }
      out.push(mk("abap_true", "Constant", "Boolean True ('X')", "abap_true", "2_abap_true"));
      out.push(mk("abap_false", "Constant", "Boolean False (' ')", "abap_false", "2_abap_false"));
      out.push(mk("space", "Constant", "Blank space", "space", "2_space"));
      out.push(mk("sy-uname", "Field", "Current SAP User", "sy-uname", "2_sy-uname"));
      out.push(mk("sy-datum", "Field", "Current Date", "sy-datum", "2_sy-datum"));
      out.push(mk("sy-subrc", "Field", "Return Code", "sy-subrc", "2_sy-subrc"));
      return out;
    };

    // =========================================================================
    // RULE 1: STRICT OBJECT / CLASS MEMBER ACCESS (`->` or `=>`)
    // NEVER falls through! Invalid object or invalid chained method -> []
    // =========================================================================
    const arrowCtx = extractReceiverBeforeArrow(lineBefore);
    if (arrowCtx) {
      const resolved = resolveExpressionType(arrowCtx.expr, syms, catalog, arrowCtx.finalOp);
      if (!resolved) {
        return []; // STRICT SAP BEHAVIOR: undeclared object or invalid method in chain -> NO suggestions!
      }
      const members = collectEffectiveMembers(resolved.type, syms, catalog, resolved.isPrivateSelf);
      const isStaticOp = arrowCtx.finalOp === "=>";
      const out = [];

      for (const m of members.methods) {
        if (m.name === "CONSTRUCTOR" || m.name === "CLASS_CONSTRUCTOR") continue;
        if (isStaticOp && !m.isStatic) continue;
        if (!isStaticOp && m.isStatic) continue;
        const hasArgs = (m.importing?.length || 0) + (m.exporting?.length || 0) + (m.changing?.length || 0) > 0;
        const retTag = m.returningType ? ` → ${m.returningType}` : "";
        const visTag = m.owner !== resolved.type ? ` [${m.owner}]` : "";
        out.push(mk(
          m.name.toLowerCase(),
          "Method",
          `${m.isStatic ? "STATIC " : ""}METHOD${retTag}${visTag}`,
          hasArgs ? `${m.name.toLowerCase()}( \${1} )` : `${m.name.toLowerCase()}( )`,
          `0_${m.name}`
        ));
      }
      for (const a of members.attributes) {
        if (isStaticOp && !a.isStatic) continue;
        if (!isStaticOp && a.isStatic) continue;
        out.push(mk(
          a.name.toLowerCase(),
          a.isConstant ? "Constant" : "Property",
          `${a.isConstant ? "CONSTANT" : a.isStatic ? "CLASS-DATA" : "DATA"} ${a.type}`,
          a.name.toLowerCase(),
          `1_${a.name}`
        ));
      }
      if (isStaticOp) {
        for (const t of members.types) {
          out.push(mk(t.name.toLowerCase(), "Type", `TYPE of ${resolved.type}`, t.name.toLowerCase(), `2_${t.name}`));
        }
      }
      return out;
    }

    // =========================================================================
    // RULE 2: STRICT STRUCTURE / TABLE COMPONENT ACCESS (`-` or `~`)
    // NEVER falls through! Unknown struct/alias or primitive -> []
    // =========================================================================
    const compM = lineBefore.match(/(<?[a-zA-Z_][\w]*>?)\s*([~-])\s*([\w]*)$/);
    if (compM && !lineBefore.endsWith("->") && !lineBefore.endsWith("=>")) {
      const lhsLower = compM[1].toLowerCase();
      const op = compM[2];
      const lhsUpper = lhsLower.toUpperCase();

      // 2a. SY-*
      if (op === "-" && lhsLower === "sy") {
        return SY_FIELDS.map(([f, typ, desc]) => mk(f, "Field", `${typ} — ${desc}`, f, `0_${f}`));
      }

      // 2b. Interface component `zif_pay~`
      if (op === "~") {
        const idef = lookupClass(lhsUpper, syms, catalog);
        if (idef && idef.kind === "INTF") {
          const out = [];
          for (const m of idef.methods || []) out.push(mk(m.name.toLowerCase(), "Method", `Interface method of ${lhsUpper}`, m.name.toLowerCase(), `0_${m.name}`));
          for (const a of idef.attributes || []) out.push(mk(a.name.toLowerCase(), a.isConstant ? "Constant" : "Property", `${a.type}`, a.name.toLowerCase(), `1_${a.name}`));
          return out;
        }
      }

      // 2c. Resolve struct/table type of LHS (SQL alias, declared var, DDIC table/structure, or local struct)
      let targetStruct = null;
      if (op === "~") {
        // Also inspect aliases in current unfinished SELECT statement!
        const curStmt = extractCurrentStatement(lines, safeLine, column);
        const curAliases = new Map(syms.sqlAliases);
        for (const am of curStmt.matchAll(/\b(?:FROM|JOIN)\s+(\w+)\s+AS\s+(\w+)/gi)) {
          curAliases.set(am[2].toLowerCase(), am[1].toUpperCase());
        }
        targetStruct = curAliases.get(lhsLower) || (ddicMap.has(lhsUpper) ? lhsUpper : null);
      } else {
        const v = syms.vars.get(lhsLower);
        if (v) {
          if (v.kind === "range") {
            return RANGE_FIELDS.map(([f, typ, desc]) => mk(f, "Field", `Range ${typ} — ${desc}`, f, `0_${f}`));
          }
          if (v.kind === "struct") targetStruct = v.type;
          else if (v.kind === "scalar" || v.kind === "oref" || v.kind === "itab") return []; // STRICT: scalar/oref has NO `-` fields!
        } else if (ddicMap.has(lhsUpper) || (catalog?.structures && catalog.structures[lhsUpper])) {
          // Direct DDIC table-field reference (e.g. `ekko-ebeln` in TYPE or FOR)
          targetStruct = lhsUpper;
        } else {
          return []; // STRICT: undeclared variable before `-` -> []!
        }
      }

      if (!targetStruct) return [];

      // Local BEGIN OF structure fields
      if (syms.localStructs.has(targetStruct)) {
        return syms.localStructs.get(targetStruct).map((f) =>
          mk(f.name.toLowerCase(), "Field", `${targetStruct}-${f.name} · ${f.type}`, f.name.toLowerCase(), `0_${f.name}`)
        );
      }
      // DDIC Table columns
      const ddicTbl = ddicMap.get(targetStruct);
      if (ddicTbl && Array.isArray(ddicTbl.columns)) {
        return ddicTbl.columns.map((c) =>
          mk(c.name.toLowerCase(), "Field", `${ddicTbl.name}-${c.name}${c.isKey ? " [KEY]" : ""} · ${c.dataElement || c.type}(${c.length})`, c.name.toLowerCase(), `0_${c.name}`)
        );
      }
      // DDIC Structure columns from @abaplint catalog (e.g. LVC_S_LAYO, LVC_S_FCAT, SFPOUTPUTPARAMS, ZIST_S_FI_HEAD)
      const catStruct = catalog?.structures && catalog.structures[targetStruct];
      if (catStruct && Array.isArray(catStruct.columns)) {
        return catStruct.columns.map((c) =>
          mk(c.name.toLowerCase(), "Field", `${catStruct.name}-${c.name} · ${c.type}`, c.name.toLowerCase(), `0_${c.name}`)
        );
      }
      return [];
    }

    // Extract current ABAP statement up to cursor
    const stmtRaw = extractCurrentStatement(lines, safeLine, column);
    const stmtTrim = stmtRaw.trimStart();
    const chainClause = getActiveChainClause(stmtRaw).trimStart();
    const trailingSpace = /\s$/.test(lineBefore);

    // =========================================================================
    // RULE 3: CALL FUNCTION '...'
    // =========================================================================
    if (/\bCALL\s+FUNCTION\s+'[^']*$/i.test(lineBefore)) {
      return (catalog?.functionModules || []).map((fm) =>
        mk(fm.name, "Function", `SAP Function Module (${fm.params?.length || 0} params)`, fm.name, `0_${fm.name}`)
      );
    }

    // =========================================================================
    // RULE 4: INSIDE METHOD / CONSTRUCTOR CALL PARENTHESES
    // `lo_alv->set_screen_popup( ... )` or `cl_salv_table=>factory( ... )` or `NEW cls( ... )`
    // =========================================================================
    const callCtx = detectInsideMethodCall(stmtRaw);
    if (callCtx) {
      // Right after `param = ` -> suggest ONLY in-scope variables / constants!
      if (/=\s*[\w-]*$/.test(callCtx.insideArgs)) {
        return getInScopeValueProposals();
      }

      let targetClass = null;
      let isPriv = false;
      if (callCtx.kind === "NEW") {
        targetClass = lookupClass(callCtx.className, syms, catalog) ? callCtx.className : null;
      } else {
        const res = resolveExpressionType(callCtx.receiverExpr, syms, catalog, callCtx.op);
        if (res) {
          targetClass = res.type;
          isPriv = res.isPrivateSelf;
        }
      }
      if (!targetClass) return []; // STRICT: unknown receiver/class -> []

      const members = collectEffectiveMembers(targetClass, syms, catalog, isPriv);
      const meth = members.methods.find((m) => m.name === callCtx.methodName);
      if (!meth) return []; // STRICT: unknown method -> []

      const out = [];
      const addParamList = (list, callerDir) => {
        for (const p of list || []) {
          out.push(mk(`${p.name}`, "Property", `${callerDir} ${p.name} TYPE ${p.type}`, `${p.name} = `, `0_${p.name}`));
        }
      };
      addParamList(meth.importing, "EXPORTING");
      addParamList(meth.exporting, "IMPORTING");
      addParamList(meth.changing, "CHANGING");
      if ((meth.importing?.length || 0) > 0) out.push(mk("EXPORTING", "Keyword", "Pass importing parameters", "EXPORTING\n  ", "2_EXPORTING"));
      if ((meth.exporting?.length || 0) > 0) out.push(mk("IMPORTING", "Keyword", "Receive exporting parameters", "IMPORTING\n  ", "2_IMPORTING"));
      if ((meth.changing?.length || 0) > 0) out.push(mk("CHANGING", "Keyword", "Pass changing parameters", "CHANGING\n  ", "2_CHANGING"));
      if (meth.returningName) out.push(mk("RECEIVING", "Keyword", `Receive ${meth.returningName}`, `RECEIVING\n  ${meth.returningName} = `, "2_RECEIVING"));
      return out;
    }

    // =========================================================================
    // RULE 5: STRICT `PARAMETERS` SELECTION-SCREEN GRAMMAR
    // Cannot suggest DEFAULT or OBLIGATORY before parameter name & type exist!
    // =========================================================================
    if (/^PARAMETERS\b/i.test(chainClause)) {
      const rest = chainClause.replace(/^PARAMETERS\b\s*/i, "");
      const tokens = rest.trim() ? rest.trim().split(/\s+/) : [];
      const effectiveTokens = trailingSpace ? tokens : tokens.slice(0, -1);

      // Stage 0: No parameter name typed yet -> [] (user must name p_* first!)
      if (effectiveTokens.length === 0) return [];

      const lastTok = effectiveTokens[effectiveTokens.length - 1].toUpperCase();
      const upperRest = effectiveTokens.map((t) => t.toUpperCase());

      // Stage: right after TYPE or LIKE -> ONLY Types / DDIC Tables / Data Elements!
      if (lastTok === "TYPE" || lastTok === "LIKE") {
        return getAllTypeProposals();
      }
      // Stage: right after RADIOBUTTON -> ONLY GROUP!
      if (lastTok === "RADIOBUTTON") {
        return [mk("GROUP", "Keyword", "Radiobutton group ID (max 4 chars)", "GROUP ", "0_GROUP")];
      }
      // Stage: right after AS -> ONLY CHECKBOX!
      if (lastTok === "AS") {
        return [mk("CHECKBOX", "Keyword", "Selection screen checkbox", "CHECKBOX", "0_CHECKBOX")];
      }
      // Stage: right after GROUP or MODIF ID or USER-COMMAND -> user must type an ID -> []
      if (lastTok === "GROUP" || lastTok === "ID" || lastTok === "USER-COMMAND") {
        return [];
      }
      // Stage: right after DEFAULT -> ONLY literals / sy-datum / sy-uname / abap_true
      if (lastTok === "DEFAULT") {
        return [
          mk("'X'", "Constant", "Checked / True default", "'X'", "0_x"),
          mk("sy-datum", "Field", "Today's date", "sy-datum", "1_sy-datum"),
          mk("sy-uname", "Field", "Current SAP user", "sy-uname", "1_sy-uname"),
          mk("abap_true", "Constant", "Boolean True", "abap_true", "2_abap_true"),
          mk("abap_false", "Constant", "Boolean False", "abap_false", "2_abap_false"),
        ];
      }

      // Check if Type / Checkbox / Radiobutton Group has been defined yet!
      const hasType = upperRest.some((t, idx) => (t === "TYPE" || t === "LIKE") && idx < upperRest.length - 1);
      const hasCheckbox = upperRest.includes("CHECKBOX");
      const hasRadioGrp = upperRest.some((t, idx) => t === "GROUP" && idx < upperRest.length - 1);

      if (!hasType && !hasCheckbox && !hasRadioGrp) {
        // Stage 1: Name typed, NO type yet -> ONLY TYPE / LIKE / AS CHECKBOX / RADIOBUTTON GROUP!
        return [
          mk("TYPE", "Keyword", "Declare parameter data type (required before DEFAULT/OBLIGATORY)", "TYPE ", "0_TYPE"),
          mk("LIKE", "Keyword", "Declare parameter like existing field", "LIKE ", "1_LIKE"),
          mk("AS CHECKBOX", "Keyword", "Declare parameter as checkbox", "AS CHECKBOX", "2_AS"),
          mk("RADIOBUTTON GROUP", "Keyword", "Declare parameter as radiobutton in group", "RADIOBUTTON GROUP ", "3_RADIO"),
        ];
      }

      // Stage 3: Type/Checkbox/Radiobutton complete -> ONLY valid remaining additions!
      const adds = [];
      if (!upperRest.includes("DEFAULT")) adds.push(mk("DEFAULT", "Keyword", "Default value", "DEFAULT ", "0_DEFAULT"));
      if (!upperRest.includes("OBLIGATORY") && !hasCheckbox && !hasRadioGrp) {
        adds.push(mk("OBLIGATORY", "Keyword", "Mandatory input field", "OBLIGATORY", "1_OBLIGATORY"));
      }
      if (!upperRest.includes("LOWER") && hasType) adds.push(mk("LOWER CASE", "Keyword", "Preserve lowercase input", "LOWER CASE", "2_LOWER"));
      if (!upperRest.includes("USER-COMMAND") && (hasCheckbox || hasRadioGrp)) {
        adds.push(mk("USER-COMMAND", "Keyword", "Trigger AT SELECTION-SCREEN on click", "USER-COMMAND ", "2_UC"));
      }
      if (!upperRest.includes("MODIF")) adds.push(mk("MODIF ID", "Keyword", "Screen modification group", "MODIF ID ", "3_MODIF"));
      return adds;
    }

    // =========================================================================
    // RULE 6: STRICT `SELECT-OPTIONS` SELECTION-SCREEN GRAMMAR
    // =========================================================================
    if (/^SELECT-OPTIONS\b/i.test(chainClause)) {
      const rest = chainClause.replace(/^SELECT-OPTIONS\b\s*/i, "");
      const tokens = rest.trim() ? rest.trim().split(/\s+/) : [];
      const effectiveTokens = trailingSpace ? tokens : tokens.slice(0, -1);

      if (effectiveTokens.length === 0) return []; // User must type s_* name first!
      const lastTok = effectiveTokens[effectiveTokens.length - 1].toUpperCase();
      const upperRest = effectiveTokens.map((t) => t.toUpperCase());

      if (lastTok === "FOR") {
        // Suggest DDIC tables (for ekko-ebeln) and declared variables
        const out = [];
        for (const tbl of ddicTables) {
          out.push(mk(`${tbl.name.toLowerCase()}-`, "Struct", `Table field (${tbl.description || tbl.name})`, `${tbl.name.toLowerCase()}-`, `0_${tbl.name}`));
        }
        for (const v of syms.vars.values()) {
          if (v.kind === "scalar" || v.kind === "struct") {
            out.push(mk(v.name, "Variable", `Local ${v.type}`, v.name, `1_${v.name}`));
          }
        }
        return out;
      }
      if (lastTok === "DEFAULT") {
        return [
          mk("sy-datum", "Field", "Current date", "sy-datum", "0_sy-datum"),
          mk("'20261101' TO '20261231'", "Constant", "Date range default", "'20261101' TO '20261231'", "1_range"),
        ];
      }

      const hasForField = upperRest.some((t, idx) => t === "FOR" && idx < upperRest.length - 1);
      if (!hasForField) {
        return [mk("FOR", "Keyword", "Mandatory reference field for SELECT-OPTIONS", "FOR ", "0_FOR")];
      }

      const adds = [];
      if (!upperRest.includes("DEFAULT")) adds.push(mk("DEFAULT", "Keyword", "Default value or range", "DEFAULT ", "0_DEFAULT"));
      if (!upperRest.includes("OBLIGATORY")) adds.push(mk("OBLIGATORY", "Keyword", "Mandatory selection range", "OBLIGATORY", "1_OBLIGATORY"));
      if (!upperRest.includes("INTERVALS")) adds.push(mk("NO INTERVALS", "Keyword", "Hide high-value interval field", "NO INTERVALS", "2_NOINT"));
      if (!upperRest.includes("NO-EXTENSION")) adds.push(mk("NO-EXTENSION", "Keyword", "Hide multiple selection button", "NO-EXTENSION", "3_NOEXT"));
      if (!upperRest.includes("MODIF")) adds.push(mk("MODIF ID", "Keyword", "Screen modification group", "MODIF ID ", "4_MODIF"));
      return adds;
    }

    // =========================================================================
    // RULE 7: STRICT OPEN SQL `SELECT` / DML GRAMMAR
    // =========================================================================
    if (/^(?:SELECT|UPDATE|DELETE\s+FROM|INSERT\s+INTO|MODIFY)\b/i.test(stmtTrim)) {
      // Collect all tables & aliases mentioned in THIS SELECT statement so far
      const stmtTables = [];
      const stmtAliases = new Map();
      for (const fm of stmtTrim.matchAll(/\b(?:FROM|JOIN)\s+(\w+)(?:\s+AS\s+(\w+))?/gi)) {
        const tn = fm[1].toUpperCase();
        if (ddicMap.has(tn)) {
          stmtTables.push({ table: tn, alias: fm[2] ? fm[2].toLowerCase() : null });
          if (fm[2]) stmtAliases.set(fm[2].toLowerCase(), tn);
        }
      }

      // 7a. Right after FROM / JOIN / UPDATE / DELETE FROM / INSERT INTO / MODIFY -> ONLY DDIC DB Tables!
      if (/\b(?:FROM|JOIN|UPDATE|INSERT\s+INTO|DELETE\s+FROM|MODIFY)\s+\w*$/i.test(lineBefore) && !/\bINTO\s+TABLE\s*$/i.test(lineBefore)) {
        return ddicTables.map((tbl) =>
          mk(tbl.name.toLowerCase(), "Struct", `DB Table (${tbl.rowCount ?? 0} rows) — ${tbl.description || ""}`, tbl.name.toLowerCase(), `0_${tbl.name}`)
        );
      }

      // 7b. Host variable `@...` inside SQL -> ONLY in-scope variables/parameters/select-options!
      if (/@[\w-]*$/.test(lineBefore)) {
        const out = [mk("DATA(lt_data)", "Keyword", "Inline target internal table", "DATA(${1:lt_data})", "0_data")];
        for (const v of syms.vars.values()) {
          out.push(mk(v.name, "Variable", `Host var (${v.kind} ${v.type})`, v.name, `1_${v.name}`));
        }
        return out;
      }

      // 7c. Right after INTO -> ONLY SQL INTO target clauses & declared itabs/structs!
      if (/\bINTO\s+\w*$/i.test(lineBefore)) {
        const out = [
          mk("TABLE @DATA(lt_data)", "Keyword", "Inline internal table target", "TABLE @DATA(${1:lt_data})", "0_tab"),
          mk("TABLE", "Keyword", "Into internal table", "TABLE ", "0_tab2"),
          mk("CORRESPONDING FIELDS OF TABLE", "Keyword", "Map matching columns into table", "CORRESPONDING FIELDS OF TABLE ", "1_corr"),
          mk("@DATA(ls_row)", "Keyword", "Inline single structure target", "@DATA(${1:ls_row})", "1_row"),
        ];
        for (const v of syms.vars.values()) {
          if (v.kind === "struct") out.push(mk(v.name, "Variable", `Target structure (${v.type})`, v.name, `2_${v.name}`));
        }
        return out;
      }
      if (/\bINTO\s+(?:CORRESPONDING\s+FIELDS\s+OF\s+)?TABLE\s+@?\w*$/i.test(lineBefore)) {
        const out = [mk("@DATA(lt_data)", "Keyword", "Inline internal table", "@DATA(${1:lt_data})", "0_inline")];
        for (const v of syms.vars.values()) {
          if (v.kind === "itab") out.push(mk(v.name, "Variable", `Internal table (${v.rowType})`, v.name, `1_${v.name}`));
        }
        return out;
      }

      // 7d. After WHERE / ON / AND / OR / GROUP BY / ORDER BY
      if (/\b(?:WHERE|ON|GROUP\s+BY|ORDER\s+BY)\b/i.test(stmtTrim)) {
        // After comparison operator (=, <>, IN, >, <) -> host variables!
        if (/(?:=|<>|>=|<=|>|<|\bIN|\bEQ|\bNE|\bGT|\bLT|\bGE|\bLE)\s+@?[\w-]*$/i.test(lineBefore)) {
          const out = [];
          for (const v of syms.vars.values()) {
            out.push(mk(`@${v.name}`, "Variable", `Host var (${v.kind} ${v.type})`, `@${v.name}`, `0_${v.name}`));
          }
          out.push(mk("@sy-datum", "Field", "Current date", "@sy-datum", "1_datum"));
          out.push(mk("@sy-uname", "Field", "Current user", "@sy-uname", "1_uname"));
          return out;
        }
        // Otherwise -> ONLY columns of tables in THIS SELECT's FROM/JOIN!
        const out = [];
        for (const entry of stmtTables) {
          const tbl = ddicMap.get(entry.table);
          if (!tbl || !Array.isArray(tbl.columns)) continue;
          const prefix = entry.alias ? `${entry.alias}~` : "";
          for (const c of tbl.columns) {
            const label = `${prefix}${c.name.toLowerCase()}`;
            out.push(mk(label, "Field", `${tbl.name}-${c.name}${c.isKey ? " [KEY]" : ""} · ${c.dataElement || c.type}`, label, `0_${label}`));
          }
        }
        if (/\bWHERE\b/i.test(stmtTrim)) {
          out.push(mk("AND", "Keyword", "Logical AND", "AND ", "3_AND"));
          out.push(mk("OR", "Keyword", "Logical OR", "OR ", "3_OR"));
          out.push(mk("INTO TABLE @DATA(lt_data)", "Keyword", "Target internal table", "INTO TABLE @DATA(${1:lt_data})", "4_INTO"));
          out.push(mk("ORDER BY", "Keyword", "Sort result rows", "ORDER BY ", "4_ORDER"));
          out.push(mk("GROUP BY", "Keyword", "Aggregate grouping", "GROUP BY ", "4_GROUP"));
        }
        return out;
      }

      // 7e. After FROM <table> -> SQL clause additions
      if (/\bFROM\s+\w+(?:\s+AS\s+\w+)?\s+\w*$/i.test(stmtTrim)) {
        return [
          mk("AS", "Keyword", "Table alias", "AS ", "0_AS"),
          mk("INNER JOIN", "Keyword", "Inner join another DDIC table", "INNER JOIN ", "1_IJ"),
          mk("LEFT OUTER JOIN", "Keyword", "Left outer join DDIC table", "LEFT OUTER JOIN ", "1_LOJ"),
          mk("FIELDS", "Keyword", "Modern Open SQL field list", "FIELDS ", "1_FIELDS"),
          mk("WHERE", "Keyword", "Filter rows", "WHERE ", "2_WHERE"),
          mk("INTO TABLE @DATA(lt_data)", "Keyword", "Store into inline internal table", "INTO TABLE @DATA(${1:lt_data})", "2_INTO"),
          mk("INTO CORRESPONDING FIELDS OF TABLE", "Keyword", "Map columns into existing table", "INTO CORRESPONDING FIELDS OF TABLE ", "3_CORR"),
          mk("UP TO 10 ROWS", "Keyword", "Limit row count", "UP TO ${1:10} ROWS", "3_UPTO"),
          mk("ORDER BY", "Keyword", "Sort result", "ORDER BY ", "4_ORDER"),
        ];
      }

      // 7f. Right after SELECT (projection list)
      const out = [
        mk("SINGLE", "Keyword", "Select single matching row", "SINGLE ", "0_SINGLE"),
        mk("DISTINCT", "Keyword", "Distinct rows only", "DISTINCT ", "0_DISTINCT"),
        mk("FROM", "Keyword", "Specify DDIC source table", "FROM ", "1_FROM"),
        mk("*", "Keyword", "All columns", "* ", "1_STAR"),
        mk("COUNT( * )", "Function", "Row count aggregate", "COUNT( * )", "2_COUNT"),
        mk("SUM( )", "Function", "Sum aggregate", "SUM( ${1:col} )", "2_SUM"),
      ];
      for (const entry of stmtTables) {
        const tbl = ddicMap.get(entry.table);
        if (!tbl) continue;
        const prefix = entry.alias ? `${entry.alias}~` : "";
        for (const c of tbl.columns || []) {
          const lbl = `${prefix}${c.name.toLowerCase()}`;
          out.push(mk(lbl, "Field", `${tbl.name}-${c.name}`, lbl, `0_${lbl}`));
        }
      }
      return out;
    }

    // =========================================================================
    // RULE 8: STRICT `CATCH` / `RAISE EXCEPTION TYPE` / `RAISING`
    // ONLY Exception Classes (CX_*, ZCX_*, LCX_*)!
    // =========================================================================
    if (/\b(?:CATCH|RAISE\s+EXCEPTION\s+TYPE|RAISING)\s+\w*$/i.test(lineBefore)) {
      return getAllClassProposals({ exceptionsOnly: true });
    }
    if (/^CATCH\s+\w+\s+\w*$/i.test(stmtTrim)) {
      const dot = hasTrailingDot ? "" : ".";
      return [
        mk("INTO DATA(lx_err)", "Keyword", "Capture exception object inline", `INTO DATA(\${1:lx_err})${dot}`, "0_INTO"),
        mk("INTO", "Keyword", "Capture exception into variable", "INTO ", "1_INTO"),
        ...getAllClassProposals({ exceptionsOnly: true }),
      ];
    }

    // =========================================================================
    // RULE 9: STRICT `TYPE REF TO` / `NEW` / `INHERITING FROM` / `INTERFACES` / `FRIENDS`
    // =========================================================================
    if (/\bTYPE\s+REF\s+TO\s+\w*$/i.test(lineBefore)) {
      return getAllClassProposals();
    }
    if (/\bNEW\s+\w*$/i.test(lineBefore)) {
      return getAllClassProposals({ concreteOnly: true });
    }
    if (/\bINHERITING\s+FROM\s+\w*$/i.test(lineBefore)) {
      return getAllClassProposals({ classesOnly: true });
    }
    if (/\bINTERFACES\s*:?\s*\w*$/i.test(chainClause)) {
      return getAllClassProposals({ interfacesOnly: true });
    }
    if (/\b(?:GLOBAL\s+)?FRIENDS\s+\w*$/i.test(lineBefore)) {
      return getAllClassProposals({ classesOnly: true });
    }

    // =========================================================================
    // RULE 10: STRICT `FOR EVENT` / `SET HANDLER`
    // =========================================================================
    if (/\bFOR\s+EVENT\s+\w*$/i.test(lineBefore)) {
      const out = [];
      const seen = new Set();
      const allCls = [...Object.values(syms.localClasses), ...Object.values(catalog?.classes || {})];
      for (const c of allCls) {
        for (const ev of c.events || []) {
          const key = `${ev.name}_${c.name}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push(mk(ev.name.toLowerCase(), "Event", `Event of ${c.name}`, `${ev.name.toLowerCase()} OF ${c.name.toLowerCase()}`, `0_${ev.name}`));
        }
      }
      return out;
    }
    if (/\bFOR\s+EVENT\s+\w+\s+OF\s+\w*$/i.test(lineBefore)) {
      const evM = lineBefore.match(/\bFOR\s+EVENT\s+(\w+)\s+OF\s+\w*$/i);
      const evUpper = evM ? evM[1].toUpperCase() : "";
      const allCls = [...Object.values(syms.localClasses), ...Object.values(catalog?.classes || {})];
      const matching = allCls.filter((c) => (c.events || []).some((e) => e.name === evUpper));
      const list = matching.length > 0 ? matching : allCls;
      return list.map((c) => mk(c.name.toLowerCase(), c.kind === "INTF" ? "Interface" : "Class", `Declares event ${evUpper}`, c.name.toLowerCase(), `0_${c.name}`));
    }
    if (/^SET\s+HANDLER\s+\w*$/i.test(stmtTrim)) {
      const out = [];
      for (const v of syms.vars.values()) {
        if (v.kind === "oref") out.push(mk(`${v.name}->`, "Variable", `Handler object (${v.type})`, `${v.name}->`, `0_${v.name}`));
      }
      if (syms.enclosingClass) out.push(mk("me->", "Variable", `Current class (${syms.enclosingClass})`, "me->", "0_me"));
      return out;
    }

    // =========================================================================
    // RULE 11: STRICT `LOOP AT` / `READ TABLE` / `SORT` INTERNAL TABLE GRAMMAR
    // =========================================================================
    if (/^(?:LOOP\s+AT|READ\s+TABLE|SORT)\s+\w*$/i.test(stmtTrim)) {
      const out = [];
      for (const v of syms.vars.values()) {
        if (v.kind === "itab" || v.kind === "range") {
          out.push(mk(v.name, "Variable", `Internal Table (${v.rowType || v.type})`, v.name, `0_${v.name}`));
        }
      }
      return out;
    }
    if (/^LOOP\s+AT\s+\w+\s+\w*$/i.test(stmtTrim)) {
      const dot = hasTrailingDot ? "" : ".";
      return [
        mk("INTO DATA(ls_row)", "Keyword", "Loop into inline work area", `INTO DATA(\${1:ls_row})${dot}`, "0_into"),
        mk("ASSIGNING FIELD-SYMBOL(<ls_row>)", "Keyword", "Loop by field-symbol (zero copy)", `ASSIGNING FIELD-SYMBOL(<\${1:ls_row}>)${dot}`, "0_assign"),
        mk("INTO", "Keyword", "Loop into existing structure", "INTO ", "1_into"),
        mk("WHERE", "Keyword", "Filter loop rows", "WHERE ", "2_where"),
        mk("GROUP BY", "Keyword", "Group loop rows", "GROUP BY ", "2_group"),
      ];
    }
    if (/^READ\s+TABLE\s+\w+\s+\w*$/i.test(stmtTrim)) {
      return [
        mk("INTO DATA(ls_row)", "Keyword", "Read into inline structure", "INTO DATA(${1:ls_row}) ", "0_into"),
        mk("ASSIGNING FIELD-SYMBOL(<ls_row>)", "Keyword", "Read into field-symbol", "ASSIGNING FIELD-SYMBOL(<${1:ls_row}>) ", "0_assign"),
        mk("WITH KEY", "Keyword", "Lookup by key fields", "WITH KEY ", "1_key"),
        mk("INDEX 1", "Keyword", "Lookup by row index", "INDEX ${1:1}", "1_idx"),
        mk("TRANSPORTING NO FIELDS", "Keyword", "Existence check only", "TRANSPORTING NO FIELDS ", "2_tnf"),
      ];
    }

    // =========================================================================
    // RULE 11B: MODERN ABAP CONSTRUCTOR EXPRESSIONS & `FOR` ITERATION TEMPLATES
    // `VALUE #( FOR ... )`, `REDUCE #( INIT ... FOR ... NEXT ... )`, `COND #( WHEN ... )`, `SWITCH #( ... )`
    // =========================================================================
    const ctorCtx = detectInsideConstructorExpr(stmtRaw);
    if (ctorCtx) {
      // Right after `FOR <var> IN ` -> ONLY declared internal tables!
      if (/\bFOR\s+(?:GROUPS\s+\w+\s+OF\s+)?(?:<\w+>|\w+)\s+IN\s+\w*$/i.test(ctorCtx.inside)) {
        const out = [];
        for (const v of syms.vars.values()) {
          if (v.kind === "itab" || v.kind === "range") {
            out.push(mk(v.name, "Variable", `Internal Table (${v.rowType || v.type})`, v.name, `0_${v.name}`));
          }
        }
        return out;
      }

      if (ctorCtx.op === "VALUE" || ctorCtx.op === "REDUCE" || ctorCtx.op === "NEW") {
        const isReduce = ctorCtx.op === "REDUCE";
        const out = [
          mk(
            "FOR ... IN ...",
            "Snippet",
            isReduce ? "SAP Template: FOR <wa> IN <itab> NEXT ..." : "SAP Template: FOR <wa> IN <itab> ( ... )",
            isReduce
              ? "FOR ${1:ls_row} IN ${2:lt_itab}\n  NEXT ${3:lv_acc} = ${0}"
              : "FOR ${1:ls_row} IN ${2:lt_itab} ( ${0} )",
            "00_FOR_IN",
            {
              filterText: "FOR IN",
              documentation: tplDoc(isReduce ? "FOR ls_row IN lt_itab\n  NEXT lv_acc = ..." : "FOR ls_row IN lt_itab ( ... )"),
            }
          ),
          mk(
            "FOR ... IN ... WHERE (...)",
            "Snippet",
            "SAP Template: Filtered FOR iteration with WHERE",
            isReduce
              ? "FOR ${1:ls_row} IN ${2:lt_itab} WHERE ( ${3:field = value} )\n  NEXT ${4:lv_acc} = ${0}"
              : "FOR ${1:ls_row} IN ${2:lt_itab} WHERE ( ${3:field = value} ) ( ${0} )",
            "01_FOR_WHERE",
            {
              filterText: "FOR IN WHERE",
              documentation: tplDoc("FOR ls_row IN lt_itab WHERE ( field = value ) ( ... )"),
            }
          ),
          mk(
            "FOR ... = 1 THEN ... UNTIL",
            "Snippet",
            "SAP Template: Conditional FOR counter loop (UNTIL)",
            isReduce
              ? "FOR ${1:lv_i} = ${2:1} THEN ${1:lv_i} + 1 UNTIL ${1:lv_i} > ${3:10}\n  NEXT ${4:lv_acc} = ${0}"
              : "FOR ${1:lv_i} = ${2:1} THEN ${1:lv_i} + 1 UNTIL ${1:lv_i} > ${3:10} ( ${0} )",
            "02_FOR_UNTIL",
            {
              filterText: "FOR THEN UNTIL",
              documentation: tplDoc("FOR lv_i = 1 THEN lv_i + 1 UNTIL lv_i > 10 ( ... )"),
            }
          ),
          mk(
            "FOR ... = 1 WHILE",
            "Snippet",
            "SAP Template: Conditional FOR counter loop (WHILE)",
            isReduce
              ? "FOR ${1:lv_i} = ${2:1} WHILE ${1:lv_i} <= ${3:10}\n  NEXT ${4:lv_acc} = ${0}"
              : "FOR ${1:lv_i} = ${2:1} WHILE ${1:lv_i} <= ${3:10} ( ${0} )",
            "03_FOR_WHILE",
            {
              filterText: "FOR WHILE",
              documentation: tplDoc("FOR lv_i = 1 WHILE lv_i <= 10 ( ... )"),
            }
          ),
          mk(
            "FOR GROUPS ... OF ...",
            "Snippet",
            "SAP Template: Grouped FOR iteration",
            "FOR GROUPS ${1:lv_grp} OF ${2:ls_row} IN ${3:lt_itab} GROUP BY ${2:ls_row}-${4:field} ( ${0} )",
            "04_FOR_GROUPS",
            {
              filterText: "FOR GROUPS OF",
              documentation: tplDoc("FOR GROUPS lv_grp OF ls_row IN lt_itab GROUP BY ls_row-field ( ... )"),
            }
          ),
        ];
        if (isReduce) {
          out.push(mk("INIT", "Snippet", "Initialize REDUCE accumulator", "INIT ${1:lv_acc} = ${2:0}", "05_INIT"));
          out.push(mk("NEXT", "Snippet", "Update REDUCE accumulator per iteration", "NEXT ${1:lv_acc} = ${0}", "06_NEXT"));
        } else {
          out.push(mk("BASE", "Keyword", "Start from existing table/structure", "BASE ", "05_BASE"));
          out.push(mk("LINES OF", "Keyword", "Append lines of internal table", "LINES OF ", "06_LINES"));
        }
        out.push(mk("LET ... IN", "Snippet", "Local helper variable in expression", "LET ${1:lv_tmp} = ${2:val} IN ${0}", "07_LET"));
        out.push(mk("WHERE", "Keyword", "Filter condition", "WHERE ( ${1} )", "08_WHERE"));
        for (const v of getInScopeValueProposals()) out.push(v);
        return out;
      }

      if (ctorCtx.op === "COND" || ctorCtx.op === "SWITCH") {
        return [
          mk("WHEN ... THEN ...", "Snippet", "Conditional branch", "WHEN ${1:cond} THEN ${0}", "00_WHEN"),
          mk("ELSE ...", "Snippet", "Fallback branch", "ELSE ${0}", "01_ELSE"),
          ...getInScopeValueProposals(),
        ];
      }

      if (ctorCtx.op === "FILTER") {
        return [
          mk("WHERE", "Keyword", "Filter condition", "WHERE ${1:field = value}", "00_WHERE"),
          mk("EXCEPT", "Keyword", "Exclude matching rows", "EXCEPT ", "01_EXCEPT"),
          ...getInScopeValueProposals(),
        ];
      }
    }

    // =========================================================================
    // RULE 12: STRICT `DATA` / `CONSTANTS` / `STATICS` / `TYPES` DECLARATION GRAMMAR
    // =========================================================================
    if (/^(?:DATA|CONSTANTS|STATICS|TYPES)\b/i.test(chainClause)) {
      const kw = chainClause.match(/^(DATA|CONSTANTS|STATICS|TYPES)/i)[1].toUpperCase();
      const rest = chainClause.replace(/^(?:DATA|CONSTANTS|STATICS|TYPES)\b\s*/i, "");
      const tokens = rest.trim() ? rest.trim().split(/\s+/) : [];
      const effectiveTokens = trailingSpace ? tokens : tokens.slice(0, -1);

      if (effectiveTokens.length === 0) {
        if (kw === "TYPES" || kw === "DATA") {
          const defName = kw === "TYPES" ? "ty_struct" : "ls_struct";
          const dot = hasTrailingDot ? "" : ".";
          return [
            mk(
              "BEGIN OF ... END OF",
              "Snippet",
              `SAP Template: Structured ${kw} block`,
              `BEGIN OF \${1:${defName}},\n  \${2:field} TYPE \${3:string},\nEND OF \${1:${defName}}${dot}`,
              "00_BEGIN_BLOCK",
              { filterText: "BEGIN OF", documentation: tplDoc(`BEGIN OF ${defName},\n  field TYPE string,\nEND OF ${defName}.`) }
            ),
            mk("BEGIN OF", "Keyword", "Begin structured type/data", "BEGIN OF ", "01_BEGIN"),
          ];
        }
        return [];
      }

      const lastTok = effectiveTokens[effectiveTokens.length - 1].toUpperCase();
      const prevTok = effectiveTokens.length >= 2 ? effectiveTokens[effectiveTokens.length - 2].toUpperCase() : "";

      if (lastTok === "TYPE" || lastTok === "LIKE") {
        return [
          mk("REF TO", "Keyword", "Object / data reference", "REF TO ", "00_REF"),
          mk("STANDARD TABLE OF", "Keyword", "Standard internal table", "STANDARD TABLE OF ", "00_STAB"),
          mk("SORTED TABLE OF", "Keyword", "Sorted internal table", "SORTED TABLE OF ", "00_SORT"),
          mk("HASHED TABLE OF", "Keyword", "Hashed internal table", "HASHED TABLE OF ", "00_HASH"),
          ...getAllTypeProposals(),
        ];
      }
      if (lastTok === "OF" && prevTok === "TABLE") {
        return getAllTypeProposals();
      }
      if (effectiveTokens.length === 1 && lastTok !== "BEGIN" && lastTok !== "END") {
        return [
          mk("TYPE", "Keyword", "Specify data type", "TYPE ", "0_TYPE"),
          mk("LIKE", "Keyword", "Copy type from existing variable", "LIKE ", "1_LIKE"),
          mk("VALUE", "Keyword", "Initial value", "VALUE ", "2_VALUE"),
        ];
      }
      // After type is complete
      const upperRest = effectiveTokens.map((t) => t.toUpperCase());
      const out = [];
      if (upperRest.includes("TABLE") && !upperRest.includes("KEY")) {
        out.push(mk("WITH EMPTY KEY", "Keyword", "Standard table empty key", "WITH EMPTY KEY", "0_KEY"));
        out.push(mk("WITH DEFAULT KEY", "Keyword", "Default table key", "WITH DEFAULT KEY", "1_KEY"));
        out.push(mk("WITH UNIQUE KEY", "Keyword", "Unique key fields", "WITH UNIQUE KEY ", "1_UKEY"));
        out.push(mk("WITH NON-UNIQUE KEY", "Keyword", "Non-unique key fields", "WITH NON-UNIQUE KEY ", "1_NUKEY"));
      }
      if (!upperRest.includes("VALUE") && kw !== "TYPES") {
        out.push(mk("VALUE", "Keyword", "Initial value", "VALUE ", "2_VAL"));
      }
      if (!upperRest.includes("LENGTH") && upperRest.includes("C")) {
        out.push(mk("LENGTH", "Keyword", "Character length", "LENGTH ", "2_LEN"));
      }
      if (!upperRest.includes("DECIMALS") && upperRest.includes("P")) {
        out.push(mk("DECIMALS", "Keyword", "Decimal places", "DECIMALS ", "2_DEC"));
      }
      return out;
    }

    // =========================================================================
    // RULE 13: CLASS DEFINITION / IMPLEMENTATION STRUCTURAL CONTEXT
    // =========================================================================
    if (syms.enclosingZone === "CLASS_DEF" && stmtTrim.split(/\s+/).length <= 1) {
      const out = CLASS_DEF_STARTERS.map((kw, idx) => mk(kw, "Keyword", "Class Definition keyword", kw, `0_${String(idx).padStart(2, "0")}`));
      out.push(mkSnippet({
        label: "TYPES: BEGIN OF ... END OF",
        filterText: "TYPES BEGIN OF",
        detail: "SAP Template: Structured class TYPE",
        insertText: "TYPES: BEGIN OF ${1:ty_struct},\n         ${2:field} TYPE ${3:string},\n       END OF ${1:ty_struct}.",
        sortText: "0_05b",
        documentation: tplDoc("TYPES: BEGIN OF ty_struct,\n         field TYPE string,\n       END OF ty_struct."),
      }));
      return out;
    }
    if (syms.enclosingZone === "CLASS_IMPL") {
      if (/^METHOD\s+\w*$/i.test(stmtTrim) && syms.enclosingClass) {
        const cdef = lookupClass(syms.enclosingClass, syms, catalog);
        return (cdef?.methods || []).map((m) =>
          mk(
            m.name.toLowerCase(),
            "Method",
            `Implement ${syms.enclosingClass}=>${m.name} (+ ENDMETHOD.)`,
            hasTrailingDot ? m.name.toLowerCase() : `${m.name.toLowerCase()}.\n  \${0}\nENDMETHOD.`,
            `0_${m.name}`,
            { documentation: tplDoc(`METHOD ${m.name.toLowerCase()}.\n  ...\nENDMETHOD.`) }
          )
        );
      }
      if (stmtTrim.split(/\s+/).length <= 1) {
        return [
          mkSnippet({
            label: "METHOD",
            filterText: "METHOD ENDMETHOD",
            detail: "SAP Template: METHOD <name>. ... ENDMETHOD.",
            insertText: "METHOD ${1:method_name}.\n  ${0}\nENDMETHOD.",
            sortText: "00_METHOD",
            documentation: tplDoc("METHOD method_name.\n  ...\nENDMETHOD."),
          }),
          mk("ENDCLASS.", "Keyword", "End class implementation", "ENDCLASS.", "1_ENDCLASS"),
        ];
      }
    }

    // =========================================================================
    // RULE 14: STATEMENT START (SAP CODE TEMPLATES + IN-SCOPE SYMBOLS) vs EXPRESSION CONTEXT
    // =========================================================================
    const wordsInStmt = stmtTrim ? stmtTrim.split(/\s+/) : [];
    const atStatementStart = wordsInStmt.length <= 1 && !trailingSpace;

    if (atStatementStart) {
      const out = [];
      // 1. Authentic SAP GUI Code Templates (IF/ENDIF, LOOP/ENDLOOP, CASE/ENDCASE, TRY/ENDTRY, FOR, DO, WHILE, CLASS, METHOD, etc.)
      for (const tpl of SAP_BLOCK_TEMPLATES) {
        out.push(mkSnippet(tpl));
      }
      // 2. Declared variables in scope
      for (const v of syms.vars.values()) {
        out.push(mk(v.name, "Variable", `${v.kind.toUpperCase()} ${v.type}`, v.name, `1_${v.name}`));
      }
      // 3. Classes & interfaces in scope
      for (const cls of getAllClassProposals()) {
        out.push({ ...cls, sortText: `2_${cls.label}` });
      }
      // 4. Non-block ABAP statement starters
      for (const kw of STATEMENT_STARTERS) {
        out.push(mk(kw, "Keyword", "ABAP Statement", kw, `3_${kw}`));
      }
      return out;
    }

    // Mid-expression (e.g., after `=`, `+`, `IF`, `WRITE`, etc.): suggest ONLY in-scope variables, constants, classes & modern ABAP expressions!
    if (/(?:=|<>|>|<|\+|-|\*|\/|\bIF|\bELSEIF|\bAND|\bOR|\bNOT|\bWRITE|\bCLEAR|\bCHECK)\s+[\w-]*$/i.test(lineBefore)) {
      const out = getInScopeValueProposals();
      for (const cls of getAllClassProposals()) out.push({ ...cls, sortText: `3_${cls.label}` });
      out.push(mk("NEW", "Snippet", "Instantiate object inline", "NEW ${1:cl_class}( ${0} )", "2_NEW"));
      out.push(mk("VALUE #( FOR ... IN ... )", "Snippet", "Modern ABAP table comprehension with FOR", "VALUE ${1:#}( FOR ${2:ls_row} IN ${3:lt_itab} ( ${0} ) )", "2_FOR_VALUE", {
        filterText: "FOR VALUE IN",
        documentation: tplDoc("VALUE #( FOR ls_row IN lt_itab ( ... ) )"),
      }));
      out.push(mk("REDUCE #( INIT ... FOR ... )", "Snippet", "Modern ABAP aggregation with REDUCE + FOR", "REDUCE ${1:i}( INIT ${2:lv_acc} = 0 FOR ${3:ls_row} IN ${4:lt_itab} NEXT ${2:lv_acc} += ${0} )", "2_FOR_REDUCE", {
        filterText: "FOR REDUCE INIT NEXT",
        documentation: tplDoc("REDUCE i( INIT lv_acc = 0 FOR ls_row IN lt_itab NEXT lv_acc += ... )"),
      }));
      out.push(mk("VALUE #( ... )", "Snippet", "Construct structure/table inline", "VALUE ${1:#}( ${0} )", "2_VALUE"));
      out.push(mk("COND #( WHEN ... THEN ... )", "Snippet", "Conditional expression", "COND ${1:#}( WHEN ${2:cond} THEN ${3:val1} ELSE ${0:val2} )", "2_COND", {
        documentation: tplDoc("COND #( WHEN cond THEN val1 ELSE val2 )"),
      }));
      out.push(mk("SWITCH #( ... WHEN ... )", "Snippet", "Switch expression", "SWITCH ${1:#}( ${2:var} WHEN ${3:val} THEN ${4:res} ELSE ${0:default} )", "2_SWITCH", {
        documentation: tplDoc("SWITCH #( var WHEN val THEN res ELSE default )"),
      }));
      out.push(mk("FILTER #( ... WHERE ... )", "Snippet", "Filter internal table expression", "FILTER ${1:#}( ${2:lt_itab} WHERE ${3:field = value} )", "2_FILTER"));
      out.push(mk("CORRESPONDING #( ... )", "Snippet", "Map matching fields", "CORRESPONDING ${1:#}( ${0} )", "2_CORR"));
      return out;
    }

    // Default mid-statement: stay quiet unless a valid context matched (NO random keyword dump!)
    return [];
  }

  root.SapAbapCompletion = {
    computeCompletions,
    parseBufferSymbols,
    resolveExpressionType,
  };
})(typeof window !== "undefined" ? window : globalThis);
