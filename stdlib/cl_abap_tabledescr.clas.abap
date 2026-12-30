CLASS cl_abap_tabledescr DEFINITION PUBLIC INHERITING FROM cl_abap_datadescr CREATE PUBLIC.
  PUBLIC SECTION.
    DATA mo_line_type TYPE REF TO cl_abap_datadescr.
    DATA table_kind TYPE c LENGTH 1 READ-ONLY.

    METHODS get_table_line_type
      RETURNING VALUE(p_descr_ref) TYPE REF TO cl_abap_datadescr.
ENDCLASS.

CLASS cl_abap_tabledescr IMPLEMENTATION.
  METHOD get_table_line_type.
    IF mo_line_type IS NOT BOUND.
      CREATE OBJECT mo_line_type.
    ENDIF.
    p_descr_ref = mo_line_type.
  ENDMETHOD.
ENDCLASS.

