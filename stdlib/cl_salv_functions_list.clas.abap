CLASS cl_salv_functions_list DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_func,
             name     TYPE string,
             icon     TYPE string,
             text     TYPE string,
             tooltip  TYPE string,
             position TYPE i,
           END OF ty_func,
           tt_funcs TYPE STANDARD TABLE OF ty_func WITH EMPTY KEY.

    DATA mv_all TYPE abap_bool.
    DATA mv_default TYPE abap_bool.
    DATA mt_functions TYPE tt_funcs.

    METHODS set_all
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS set_default
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS add_function
      IMPORTING name     TYPE csequence
                icon     TYPE csequence OPTIONAL
                text     TYPE csequence OPTIONAL
                tooltip  TYPE csequence OPTIONAL
                position TYPE i DEFAULT if_salv_c_function_position=>right_of_salv_functions
      RAISING cx_salv_existing cx_salv_wrong_call.
    METHODS remove_function
      IMPORTING name TYPE csequence
      RAISING cx_salv_not_found.
ENDCLASS.

CLASS cl_salv_functions_list IMPLEMENTATION.
  METHOD set_all.
    mv_all = value.
  ENDMETHOD.

  METHOD set_default.
    mv_default = value.
  ENDMETHOD.

  METHOD add_function.
    DATA ls_func TYPE ty_func.
    ls_func-name = name.
    TRANSLATE ls_func-name TO UPPER CASE.
    ls_func-icon = icon.
    ls_func-text = text.
    ls_func-tooltip = tooltip.
    ls_func-position = position.
    APPEND ls_func TO mt_functions.
  ENDMETHOD.

  METHOD remove_function.
    DATA lv_name TYPE string.
    lv_name = name.
    TRANSLATE lv_name TO UPPER CASE.
    DELETE mt_functions WHERE name = lv_name.
  ENDMETHOD.
ENDCLASS.

