CLASS cl_salv_events_table DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    EVENTS double_click
      EXPORTING
        VALUE(row)    TYPE i
        VALUE(column) TYPE lvc_fname.
    EVENTS link_click
      EXPORTING
        VALUE(row)    TYPE i
        VALUE(column) TYPE lvc_fname.
    EVENTS added_function
      EXPORTING
        VALUE(e_salv_function) TYPE sy-ucomm.

    METHODS raise_double_click
      IMPORTING iv_row    TYPE i
                iv_column TYPE csequence.
    METHODS raise_link_click
      IMPORTING iv_row    TYPE i
                iv_column TYPE csequence.
    METHODS raise_added_function
      IMPORTING iv_ucomm TYPE csequence.
ENDCLASS.

CLASS cl_salv_events_table IMPLEMENTATION.
  METHOD raise_double_click.
    DATA lv_col TYPE lvc_fname.
    lv_col = iv_column.
    RAISE EVENT double_click
      EXPORTING
        row    = iv_row
        column = lv_col.
  ENDMETHOD.

  METHOD raise_link_click.
    DATA lv_col TYPE lvc_fname.
    lv_col = iv_column.
    RAISE EVENT link_click
      EXPORTING
        row    = iv_row
        column = lv_col.
  ENDMETHOD.

  METHOD raise_added_function.
    DATA lv_ucomm TYPE sy-ucomm.
    lv_ucomm = iv_ucomm.
    RAISE EVENT added_function
      EXPORTING
        e_salv_function = lv_ucomm.
  ENDMETHOD.
ENDCLASS.

