CLASS cl_salv_sorts DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_sort,
             columnname TYPE string,
             position   TYPE i,
             sequence   TYPE i,
             subtotal   TYPE abap_bool,
             group      TYPE i,
             r_sort     TYPE REF TO cl_salv_sort,
           END OF ty_sort,
           tt_sorts TYPE STANDARD TABLE OF ty_sort WITH EMPTY KEY.

    DATA mt_sorts TYPE tt_sorts.

    METHODS add_sort
      IMPORTING columnname TYPE csequence
                position   TYPE i OPTIONAL
                sequence   TYPE i DEFAULT if_salv_c_sort=>sort_up
                subtotal   TYPE abap_bool DEFAULT if_salv_c_bool_sap=>false
                group      TYPE i DEFAULT 0
                obligatory TYPE abap_bool DEFAULT if_salv_c_bool_sap=>false
      RETURNING VALUE(value) TYPE REF TO cl_salv_sort
      RAISING cx_salv_not_found cx_salv_existing cx_salv_data_error.
    METHODS clear.
ENDCLASS.

CLASS cl_salv_sorts IMPLEMENTATION.
  METHOD add_sort.
    DATA ls_sort TYPE ty_sort.
    CREATE OBJECT value
      EXPORTING
        iv_columnname = columnname
        iv_sequence   = sequence
        iv_subtotal   = subtotal
        iv_group      = group.
    ls_sort-columnname = columnname.
    TRANSLATE ls_sort-columnname TO UPPER CASE.
    ls_sort-position = position.
    ls_sort-sequence = sequence.
    ls_sort-subtotal = subtotal.
    ls_sort-group = group.
    ls_sort-r_sort = value.
    APPEND ls_sort TO mt_sorts.
  ENDMETHOD.

  METHOD clear.
    CLEAR mt_sorts.
  ENDMETHOD.
ENDCLASS.

