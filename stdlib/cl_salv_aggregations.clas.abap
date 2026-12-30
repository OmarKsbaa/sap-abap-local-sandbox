CLASS cl_salv_aggregations DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_aggr,
             columnname  TYPE string,
             aggregation TYPE i,
             r_aggr      TYPE REF TO cl_salv_aggregation,
           END OF ty_aggr,
           tt_aggrs TYPE STANDARD TABLE OF ty_aggr WITH EMPTY KEY.

    DATA mt_aggregations TYPE tt_aggrs.

    METHODS add_aggregation
      IMPORTING columnname  TYPE csequence
                aggregation TYPE i DEFAULT if_salv_c_aggregation=>total
      RETURNING VALUE(value) TYPE REF TO cl_salv_aggregation
      RAISING cx_salv_data_error cx_salv_not_found cx_salv_existing.
    METHODS clear.
ENDCLASS.

CLASS cl_salv_aggregations IMPLEMENTATION.
  METHOD add_aggregation.
    DATA ls_aggr TYPE ty_aggr.
    CREATE OBJECT value
      EXPORTING
        iv_columnname  = columnname
        iv_aggregation = aggregation.
    ls_aggr-columnname = columnname.
    TRANSLATE ls_aggr-columnname TO UPPER CASE.
    ls_aggr-aggregation = aggregation.
    ls_aggr-r_aggr = value.
    APPEND ls_aggr TO mt_aggregations.
  ENDMETHOD.

  METHOD clear.
    CLEAR mt_aggregations.
  ENDMETHOD.
ENDCLASS.

