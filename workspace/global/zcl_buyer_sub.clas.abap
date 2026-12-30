CLASS zcl_buyer_sub DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    DATA mv_last_alert TYPE string.

    METHODS on_low_stock
      FOR EVENT low_stock OF zcl_stock_pub
      IMPORTING
        ev_matnr
        ev_qty.
ENDCLASS.

CLASS zcl_buyer_sub IMPLEMENTATION.
  METHOD on_low_stock.
    mv_last_alert = |ALERT: Low stock for { ev_matnr } (Qty: { ev_qty })|.
    WRITE: / mv_last_alert.
  ENDMETHOD.
ENDCLASS.
