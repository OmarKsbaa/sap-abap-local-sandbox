CLASS cl_salv_column DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    DATA mv_columnname TYPE string.
    DATA mv_short_text TYPE string.
    DATA mv_medium_text TYPE string.
    DATA mv_long_text TYPE string.
    DATA mv_currency_column TYPE string.
    DATA mv_quantity_column TYPE string.
    DATA mv_visible TYPE abap_bool VALUE abap_true.
    DATA mv_technical TYPE abap_bool VALUE abap_false.
    DATA mv_alignment TYPE i.
    DATA mv_output_length TYPE i.
    DATA mv_optimized TYPE abap_bool.
    DATA mv_tooltip TYPE string.
    DATA mv_zero TYPE abap_bool VALUE abap_true.
    DATA mv_edit_mask TYPE string.
    DATA mv_sign TYPE abap_bool VALUE abap_true.

    METHODS constructor
      IMPORTING iv_columnname TYPE csequence OPTIONAL.
    METHODS get_columnname
      RETURNING VALUE(value) TYPE lvc_fname.
    METHODS set_short_text
      IMPORTING value TYPE csequence.
    METHODS set_medium_text
      IMPORTING value TYPE csequence.
    METHODS set_long_text
      IMPORTING value TYPE csequence.
    METHODS set_currency_column
      IMPORTING value TYPE csequence.
    METHODS set_quantity_column
      IMPORTING value TYPE csequence.
    METHODS set_visible
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS set_technical
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS set_alignment
      IMPORTING value TYPE i.
    METHODS set_output_length
      IMPORTING value TYPE i.
    METHODS set_optimized
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS set_tooltip
      IMPORTING value TYPE csequence.
    METHODS set_zero
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS set_edit_mask
      IMPORTING value TYPE csequence.
    METHODS set_sign
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
    METHODS is_visible
      RETURNING VALUE(value) TYPE abap_bool.
    METHODS is_technical
      RETURNING VALUE(value) TYPE abap_bool.
ENDCLASS.

CLASS cl_salv_column IMPLEMENTATION.
  METHOD constructor.
    mv_columnname = iv_columnname.
    TRANSLATE mv_columnname TO UPPER CASE.
  ENDMETHOD.
  METHOD get_columnname.
    value = mv_columnname.
  ENDMETHOD.
  METHOD set_short_text.
    mv_short_text = value.
  ENDMETHOD.
  METHOD set_medium_text.
    mv_medium_text = value.
  ENDMETHOD.
  METHOD set_long_text.
    mv_long_text = value.
  ENDMETHOD.
  METHOD set_currency_column.
    mv_currency_column = value.
    TRANSLATE mv_currency_column TO UPPER CASE.
  ENDMETHOD.
  METHOD set_quantity_column.
    mv_quantity_column = value.
    TRANSLATE mv_quantity_column TO UPPER CASE.
  ENDMETHOD.
  METHOD set_visible.
    mv_visible = value.
  ENDMETHOD.
  METHOD set_technical.
    mv_technical = value.
  ENDMETHOD.
  METHOD set_alignment.
    mv_alignment = value.
  ENDMETHOD.
  METHOD set_output_length.
    mv_output_length = value.
  ENDMETHOD.
  METHOD set_optimized.
    mv_optimized = value.
  ENDMETHOD.
  METHOD set_tooltip.
    mv_tooltip = value.
  ENDMETHOD.
  METHOD set_zero.
    mv_zero = value.
  ENDMETHOD.
  METHOD set_edit_mask.
    mv_edit_mask = value.
  ENDMETHOD.
  METHOD set_sign.
    mv_sign = value.
  ENDMETHOD.
  METHOD is_visible.
    value = mv_visible.
  ENDMETHOD.
  METHOD is_technical.
    value = mv_technical.
  ENDMETHOD.
ENDCLASS.

