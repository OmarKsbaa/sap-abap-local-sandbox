CLASS cl_abap_elemdescr DEFINITION PUBLIC INHERITING FROM cl_abap_datadescr CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS get_c
      IMPORTING p_length TYPE i
      RETURNING VALUE(p_result) TYPE REF TO cl_abap_elemdescr.
    CLASS-METHODS get_n
      IMPORTING p_length TYPE i
      RETURNING VALUE(p_result) TYPE REF TO cl_abap_elemdescr.
    CLASS-METHODS get_i
      RETURNING VALUE(p_result) TYPE REF TO cl_abap_elemdescr.
    CLASS-METHODS get_p
      IMPORTING p_length   TYPE i
                p_decimals TYPE i
      RETURNING VALUE(p_result) TYPE REF TO cl_abap_elemdescr.
    CLASS-METHODS get_string
      RETURNING VALUE(p_result) TYPE REF TO cl_abap_elemdescr.
    CLASS-METHODS get_d
      RETURNING VALUE(p_result) TYPE REF TO cl_abap_elemdescr.
    CLASS-METHODS get_t
      RETURNING VALUE(p_result) TYPE REF TO cl_abap_elemdescr.
ENDCLASS.

CLASS cl_abap_elemdescr IMPLEMENTATION.
  METHOD get_c.
    CREATE OBJECT p_result.
    p_result->type_kind = 'C'.
    p_result->kind = kind_elem.
    p_result->length = p_length.
  ENDMETHOD.
  METHOD get_n.
    CREATE OBJECT p_result.
    p_result->type_kind = 'N'.
    p_result->kind = kind_elem.
    p_result->length = p_length.
  ENDMETHOD.
  METHOD get_i.
    CREATE OBJECT p_result.
    p_result->type_kind = 'I'.
    p_result->kind = kind_elem.
    p_result->length = 4.
  ENDMETHOD.
  METHOD get_p.
    CREATE OBJECT p_result.
    p_result->type_kind = 'P'.
    p_result->kind = kind_elem.
    p_result->length = p_length.
    p_result->decimals = p_decimals.
  ENDMETHOD.
  METHOD get_string.
    CREATE OBJECT p_result.
    p_result->type_kind = 'g'.
    p_result->kind = kind_elem.
  ENDMETHOD.
  METHOD get_d.
    CREATE OBJECT p_result.
    p_result->type_kind = 'D'.
    p_result->kind = kind_elem.
    p_result->length = 8.
  ENDMETHOD.
  METHOD get_t.
    CREATE OBJECT p_result.
    p_result->type_kind = 'T'.
    p_result->kind = kind_elem.
    p_result->length = 6.
  ENDMETHOD.
ENDCLASS.

