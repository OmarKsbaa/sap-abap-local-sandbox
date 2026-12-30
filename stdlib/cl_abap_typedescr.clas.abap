CLASS cl_abap_typedescr DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    CONSTANTS kind_elem TYPE c LENGTH 1 VALUE 'E'.
    CONSTANTS kind_struct TYPE c LENGTH 1 VALUE 'S'.
    CONSTANTS kind_table TYPE c LENGTH 1 VALUE 'T'.
    CONSTANTS kind_class TYPE c LENGTH 1 VALUE 'C'.
    CONSTANTS kind_intf TYPE c LENGTH 1 VALUE 'I'.
    CONSTANTS kind_ref TYPE c LENGTH 1 VALUE 'R'.

    DATA absolute_name TYPE string READ-ONLY.
    DATA type_kind TYPE c LENGTH 1 READ-ONLY.
    DATA length TYPE i READ-ONLY.
    DATA decimals TYPE i READ-ONLY.
    DATA kind TYPE c LENGTH 1 READ-ONLY.

    CLASS-METHODS describe_by_data
      IMPORTING p_data TYPE any
      RETURNING VALUE(p_descr_ref) TYPE REF TO cl_abap_typedescr.

    CLASS-METHODS describe_by_name
      IMPORTING p_name TYPE csequence
      RETURNING VALUE(p_descr_ref) TYPE REF TO cl_abap_typedescr.

    CLASS-METHODS describe_by_data_ref
      IMPORTING p_data_ref TYPE REF TO data
      RETURNING VALUE(p_descr_ref) TYPE REF TO cl_abap_typedescr.

    CLASS-METHODS describe_by_object_ref
      IMPORTING p_object_ref TYPE REF TO object
      RETURNING VALUE(p_descr_ref) TYPE REF TO cl_abap_typedescr.

    METHODS get_relative_name
      RETURNING VALUE(p_name) TYPE string.

    METHODS is_ddic_type
      RETURNING VALUE(p_abap_bool) TYPE abap_bool.
ENDCLASS.

CLASS cl_abap_typedescr IMPLEMENTATION.
  METHOD describe_by_data.
    CREATE OBJECT p_descr_ref.
  ENDMETHOD.

  METHOD describe_by_name.
    CREATE OBJECT p_descr_ref.
    p_descr_ref->absolute_name = p_name.
  ENDMETHOD.

  METHOD describe_by_data_ref.
    CREATE OBJECT p_descr_ref.
  ENDMETHOD.

  METHOD describe_by_object_ref.
    CREATE OBJECT p_descr_ref.
  ENDMETHOD.

  METHOD get_relative_name.
    p_name = absolute_name.
  ENDMETHOD.

  METHOD is_ddic_type.
    p_abap_bool = abap_false.
  ENDMETHOD.
ENDCLASS.

