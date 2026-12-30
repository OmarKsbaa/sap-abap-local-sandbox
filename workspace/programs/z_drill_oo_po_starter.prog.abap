REPORT z_drill_oo_po_starter.

* Mini-FSD Starter: PO Vendor Summary (Global ZCL_OMAR_PO_DATA + Local OO)
* TODO: Implement lcl_po_summary and lcl_display using ZCL_OMAR_PO_DATA.

TABLES: ekko, ekpo.

TYPES:
  BEGIN OF ty_vendor_sum,
    lifnr      TYPE ekko-lifnr,
    name1      TYPE lfa1-name1,
    item_count TYPE i,
    total_val  TYPE ekpo-netwr,
    waers      TYPE ekko-waers,
  END OF ty_vendor_sum,
  tt_vendor_sum TYPE STANDARD TABLE OF ty_vendor_sum WITH EMPTY KEY.

SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.
  PARAMETERS:     p_werks TYPE ekpo-werks OBLIGATORY DEFAULT '3310'.
  SELECT-OPTIONS: s_ebeln FOR ekko-ebeln.
SELECTION-SCREEN END OF BLOCK b1.

CLASS lcl_po_summary DEFINITION.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING
        io_data TYPE REF TO zcl_omar_po_data.
    METHODS get_total_value
      RETURNING
        VALUE(rv_total) TYPE ekpo-netwr.
    METHODS get_vendor_breakdown
      RETURNING
        VALUE(rt_summary) TYPE tt_vendor_sum.
  PRIVATE SECTION.
    DATA mo_data TYPE REF TO zcl_omar_po_data.
ENDCLASS.

CLASS lcl_po_summary IMPLEMENTATION.
  METHOD constructor.
    mo_data = io_data.
  ENDMETHOD.

  METHOD get_total_value.
    " TODO: Loop mo_data->get_items( ) and sum menge * netpr.
    rv_total = 0.
  ENDMETHOD.

  METHOD get_vendor_breakdown.
    " TODO: Aggregate per LIFNR + NAME1 into rt_summary.
    CLEAR rt_summary.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_display DEFINITION.
  PUBLIC SECTION.
    METHODS show
      IMPORTING
        it_summary TYPE tt_vendor_sum
        iv_total   TYPE ekpo-netwr
        iv_count   TYPE i.
ENDCLASS.

CLASS lcl_display IMPLEMENTATION.
  METHOD show.
    " TODO: Display summary with CL_SALV_TABLE.
    WRITE: / |Items: { iv_count }, Grand Total: { iv_total }|.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA(lo_data) = NEW zcl_omar_po_data(
    iv_werks = p_werks
    it_ebeln = s_ebeln[] ).

  IF lo_data->get_count( ) = 0.
    MESSAGE 'No data found for selection' TYPE 'I'.
    RETURN.
  ENDIF.

  DATA(lo_summary) = NEW lcl_po_summary( lo_data ).
  DATA(lo_display) = NEW lcl_display( ).
  lo_display->show(
    it_summary = lo_summary->get_vendor_breakdown( )
    iv_total   = lo_summary->get_total_value( )
    iv_count   = lo_data->get_count( ) ).
