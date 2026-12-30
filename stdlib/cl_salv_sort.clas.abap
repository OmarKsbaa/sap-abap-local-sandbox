CLASS cl_salv_sort DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    DATA mv_columnname TYPE string.
    DATA mv_sequence TYPE i VALUE 1.
    DATA mv_subtotal TYPE abap_bool.
    DATA mv_group TYPE i.
    METHODS constructor
      IMPORTING iv_columnname TYPE csequence OPTIONAL
                iv_sequence   TYPE i DEFAULT if_salv_c_sort=>sort_up
                iv_subtotal   TYPE abap_bool DEFAULT abap_false
                iv_group      TYPE i DEFAULT 0.
    METHODS set_subtotal
      IMPORTING value TYPE abap_bool DEFAULT if_salv_c_bool_sap=>true.
ENDCLASS.

CLASS cl_salv_sort IMPLEMENTATION.
  METHOD constructor.
    mv_columnname = iv_columnname.
    TRANSLATE mv_columnname TO UPPER CASE.
    mv_sequence = iv_sequence.
    mv_subtotal = iv_subtotal.
    mv_group = iv_group.
  ENDMETHOD.
  METHOD set_subtotal.
    mv_subtotal = value.
  ENDMETHOD.
ENDCLASS.

