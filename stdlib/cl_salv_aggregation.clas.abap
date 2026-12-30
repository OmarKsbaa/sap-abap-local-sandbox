CLASS cl_salv_aggregation DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    DATA mv_columnname TYPE string.
    DATA mv_aggregation TYPE i VALUE 1.
    METHODS constructor
      IMPORTING iv_columnname  TYPE csequence OPTIONAL
                iv_aggregation TYPE i DEFAULT if_salv_c_aggregation=>total.
ENDCLASS.

CLASS cl_salv_aggregation IMPLEMENTATION.
  METHOD constructor.
    mv_columnname = iv_columnname.
    TRANSLATE mv_columnname TO UPPER CASE.
    mv_aggregation = iv_aggregation.
  ENDMETHOD.
ENDCLASS.

