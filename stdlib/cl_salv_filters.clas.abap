CLASS cl_salv_filters DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_filter,
             columnname TYPE string,
             sign       TYPE c LENGTH 1,
             option     TYPE c LENGTH 2,
             low        TYPE string,
             high       TYPE string,
           END OF ty_filter,
           tt_filters TYPE STANDARD TABLE OF ty_filter WITH EMPTY KEY.

    DATA mt_filters TYPE tt_filters.

    METHODS add_filter
      IMPORTING columnname TYPE csequence
                sign       TYPE csequence DEFAULT 'I'
                option     TYPE csequence DEFAULT 'EQ'
                low        TYPE any
                high       TYPE any OPTIONAL
      RAISING cx_salv_not_found cx_salv_data_error cx_salv_existing.

    METHODS clear.
ENDCLASS.

CLASS cl_salv_filters IMPLEMENTATION.
  METHOD add_filter.
    DATA ls_filter TYPE ty_filter.
    ls_filter-columnname = columnname.
    TRANSLATE ls_filter-columnname TO UPPER CASE.
    ls_filter-sign   = sign.
    ls_filter-option = option.
    ls_filter-low    = low.
    IF high IS SUPPLIED.
      ls_filter-high = high.
    ENDIF.
    APPEND ls_filter TO mt_filters.
  ENDMETHOD.

  METHOD clear.
    CLEAR mt_filters.
  ENDMETHOD.
ENDCLASS.
