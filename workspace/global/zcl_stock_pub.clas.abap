CLASS zcl_stock_pub DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    EVENTS low_stock
      EXPORTING
        VALUE(ev_matnr) TYPE string
        VALUE(ev_qty)   TYPE i.

    METHODS check_stock
      IMPORTING
        iv_matnr TYPE string
        iv_qty   TYPE i.
ENDCLASS.

CLASS zcl_stock_pub IMPLEMENTATION.
  METHOD check_stock.
    IF iv_qty < 10.
      RAISE EVENT low_stock
        EXPORTING
          ev_matnr = iv_matnr
          ev_qty   = iv_qty.
    ENDIF.
  ENDMETHOD.
ENDCLASS.
