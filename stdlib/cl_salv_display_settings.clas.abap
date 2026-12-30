CLASS cl_salv_display_settings DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    DATA mv_list_header TYPE string.
    DATA mv_striped_pattern TYPE abap_bool.
    DATA mv_horizontal_lines TYPE abap_bool VALUE abap_true.
    DATA mv_vertical_lines TYPE abap_bool VALUE abap_true.
    DATA mv_fit_column TYPE abap_bool.

    METHODS set_list_header
      IMPORTING value TYPE csequence.
    METHODS get_list_header
      RETURNING VALUE(value) TYPE string.
    METHODS set_striped_pattern
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS get_striped_pattern
      RETURNING VALUE(value) TYPE abap_bool.
    METHODS set_horizontal_lines
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS set_vertical_lines
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS set_fit_column_to_table_size
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
ENDCLASS.

CLASS cl_salv_display_settings IMPLEMENTATION.
  METHOD set_list_header.
    mv_list_header = value.
  ENDMETHOD.
  METHOD get_list_header.
    value = mv_list_header.
  ENDMETHOD.
  METHOD set_striped_pattern.
    mv_striped_pattern = value.
  ENDMETHOD.
  METHOD get_striped_pattern.
    value = mv_striped_pattern.
  ENDMETHOD.
  METHOD set_horizontal_lines.
    mv_horizontal_lines = value.
  ENDMETHOD.
  METHOD set_vertical_lines.
    mv_vertical_lines = value.
  ENDMETHOD.
  METHOD set_fit_column_to_table_size.
    mv_fit_column = value.
  ENDMETHOD.
ENDCLASS.

