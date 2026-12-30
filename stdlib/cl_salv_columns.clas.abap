CLASS cl_salv_columns DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_col_entry,
             columnname TYPE string,
             r_column   TYPE REF TO cl_salv_column_table,
           END OF ty_col_entry,
           tt_col_entries TYPE STANDARD TABLE OF ty_col_entry WITH EMPTY KEY.

    DATA mv_optimize TYPE abap_bool.
    DATA mv_key_fixation TYPE abap_bool.
    DATA mv_color_column TYPE string.
    DATA mt_columns TYPE tt_col_entries.

    METHODS set_optimize
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS get_column
      IMPORTING columnname TYPE csequence
      RETURNING VALUE(value) TYPE REF TO cl_salv_column
      RAISING cx_salv_not_found.
    METHODS set_key_fixation
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS set_column_position
      IMPORTING columnname TYPE csequence
                position   TYPE i OPTIONAL.
    METHODS set_color_column
      IMPORTING value TYPE csequence
      RAISING cx_salv_data_error.
ENDCLASS.

CLASS cl_salv_columns IMPLEMENTATION.
  METHOD set_optimize.
    mv_optimize = value.
  ENDMETHOD.

  METHOD get_column.
    DATA lv_name TYPE string.
    lv_name = columnname.
    TRANSLATE lv_name TO UPPER CASE.
    READ TABLE mt_columns INTO DATA(ls_entry) WITH KEY columnname = lv_name.
    IF sy-subrc = 0.
      value = ls_entry-r_column.
    ELSE.
      DATA lo_col TYPE REF TO cl_salv_column_table.
      CREATE OBJECT lo_col EXPORTING iv_columnname = lv_name.
      CLEAR ls_entry.
      ls_entry-columnname = lv_name.
      ls_entry-r_column = lo_col.
      APPEND ls_entry TO mt_columns.
      value = lo_col.
    ENDIF.
  ENDMETHOD.

  METHOD set_key_fixation.
    mv_key_fixation = value.
  ENDMETHOD.

  METHOD set_column_position.
    RETURN.
  ENDMETHOD.

  METHOD set_color_column.
    mv_color_column = value.
    TRANSLATE mv_color_column TO UPPER CASE.
  ENDMETHOD.
ENDCLASS.

