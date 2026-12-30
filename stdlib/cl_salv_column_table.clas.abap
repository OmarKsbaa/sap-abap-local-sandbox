CLASS cl_salv_column_table DEFINITION PUBLIC INHERITING FROM cl_salv_column CREATE PUBLIC.
  PUBLIC SECTION.
    DATA mv_cell_type TYPE i VALUE 0.
    DATA mv_key TYPE abap_bool VALUE abap_false.
    DATA ms_color TYPE lvc_s_colo.

    METHODS set_cell_type
      IMPORTING value TYPE i DEFAULT if_salv_c_cell_type=>text.
    METHODS get_cell_type
      RETURNING VALUE(value) TYPE i.
    METHODS set_key
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS is_key
      RETURNING VALUE(value) TYPE abap_bool.
    METHODS set_color
      IMPORTING value TYPE lvc_s_colo.
    METHODS get_color
      RETURNING VALUE(value) TYPE lvc_s_colo.
ENDCLASS.

CLASS cl_salv_column_table IMPLEMENTATION.
  METHOD set_cell_type.
    mv_cell_type = value.
  ENDMETHOD.
  METHOD get_cell_type.
    value = mv_cell_type.
  ENDMETHOD.
  METHOD set_key.
    mv_key = value.
  ENDMETHOD.
  METHOD is_key.
    value = mv_key.
  ENDMETHOD.
  METHOD set_color.
    ms_color = value.
  ENDMETHOD.
  METHOD get_color.
    value = ms_color.
  ENDMETHOD.
ENDCLASS.

