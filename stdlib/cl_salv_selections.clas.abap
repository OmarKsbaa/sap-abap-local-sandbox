CLASS cl_salv_selections DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES tt_rows TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    DATA mv_mode TYPE i.
    DATA mt_rows TYPE tt_rows.

    METHODS set_selection_mode
      IMPORTING value TYPE i DEFAULT if_salv_c_selection_mode=>single.
    METHODS get_selected_rows
      RETURNING VALUE(value) TYPE tt_rows.
ENDCLASS.

CLASS cl_salv_selections IMPLEMENTATION.
  METHOD set_selection_mode.
    mv_mode = value.
  ENDMETHOD.
  METHOD get_selected_rows.
    value = mt_rows.
  ENDMETHOD.
ENDCLASS.

