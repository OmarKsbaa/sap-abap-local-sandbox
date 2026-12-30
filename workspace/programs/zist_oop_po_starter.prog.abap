REPORT zist_oop_po_starter.

* FSD 1 Starter: Purchase Order Values Report
* TODO: Complete LIF_ITEM, LCL_SMALL_ITEM, LCL_LARGE_ITEM, LCL_DATA, LCL_REPORT, LCL_ALV.

TABLES: ekko.

TYPES:
  BEGIN OF ty_output,
    ebeln     TYPE ekko-ebeln,
    bedat     TYPE ekko-bedat,
    gr_status TYPE c LENGTH 1,
    lifnr     TYPE ekko-lifnr,
    bsart     TYPE ekko-bsart,
    waers     TYPE ekko-waers,
    small_tot TYPE ekpo-netwr,
    large_tot TYPE ekpo-netwr,
    discount  TYPE ekpo-netwr,
    vat       TYPE ekpo-netwr,
    total_pay TYPE ekpo-netwr,
  END OF ty_output,
  tt_output TYPE STANDARD TABLE OF ty_output WITH EMPTY KEY.

SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.
  SELECT-OPTIONS: s_date  FOR ekko-bedat DEFAULT '20261101' TO '20261231',
                  s_ebeln FOR ekko-ebeln.
  PARAMETERS:     p_open  AS CHECKBOX DEFAULT 'X'.
SELECTION-SCREEN END OF BLOCK b1.

INTERFACE lif_item.
  METHODS get_value
    RETURNING
      VALUE(rv_value) TYPE ekpo-netwr.
ENDINTERFACE.

CLASS lcl_small_item DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_item.
    METHODS constructor
      IMPORTING
        iv_netwr TYPE ekpo-netwr.
  PRIVATE SECTION.
    DATA mv_netwr TYPE ekpo-netwr.
    CONSTANTS gc_min_charge TYPE ekpo-netwr VALUE '150.00'.
ENDCLASS.

CLASS lcl_small_item IMPLEMENTATION.
  METHOD constructor.
    mv_netwr = iv_netwr.
  ENDMETHOD.
  METHOD lif_item~get_value.
    " TODO: Return max(mv_netwr, 150.00).
    rv_value = mv_netwr.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_large_item DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_item.
    METHODS constructor
      IMPORTING
        iv_netwr TYPE ekpo-netwr.
  PRIVATE SECTION.
    DATA mv_netwr TYPE ekpo-netwr.
    CONSTANTS gc_handling_rate TYPE p DECIMALS 2 VALUE '0.10'.
ENDCLASS.

CLASS lcl_large_item IMPLEMENTATION.
  METHOD constructor.
    mv_netwr = iv_netwr.
  ENDMETHOD.
  METHOD lif_item~get_value.
    " TODO: Return mv_netwr * 1.10.
    rv_value = mv_netwr.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  MESSAGE 'Complete the TODO sections in zist_oop_po_starter.' TYPE 'I'.
