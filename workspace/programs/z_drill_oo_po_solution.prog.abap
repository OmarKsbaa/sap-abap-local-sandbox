REPORT z_drill_oo_po_solution.

* Mini-FSD Solution: PO Vendor Summary (Global ZCL_OMAR_PO_DATA + Local OO)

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
    DATA(lt_items) = mo_data->get_items( ).
    LOOP AT lt_items INTO DATA(ls_item).
      rv_total = rv_total + ( ls_item-menge * ls_item-netpr ).
    ENDLOOP.
  ENDMETHOD.

  METHOD get_vendor_breakdown.
    DATA(lt_items) = mo_data->get_items( ).
    SORT lt_items BY lifnr waers.

    LOOP AT lt_items INTO DATA(ls_item).
      READ TABLE rt_summary ASSIGNING FIELD-SYMBOL(<ls_sum>)
        WITH KEY lifnr = ls_item-lifnr waers = ls_item-waers.
      IF sy-subrc <> 0.
        APPEND INITIAL LINE TO rt_summary ASSIGNING <ls_sum>.
        <ls_sum>-lifnr = ls_item-lifnr.
        <ls_sum>-name1 = ls_item-name1.
        <ls_sum>-waers = ls_item-waers.
      ENDIF.
      <ls_sum>-item_count = <ls_sum>-item_count + 1.
      <ls_sum>-total_val  = <ls_sum>-total_val + ( ls_item-menge * ls_item-netpr ).
    ENDLOOP.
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
    DATA(lt_out) = it_summary.
    WRITE: / |Total PO Items: { iv_count } | && |Grand Total: { iv_total }|.

    TRY.
        DATA lo_alv TYPE REF TO cl_salv_table.
        cl_salv_table=>factory(
          IMPORTING
            r_salv_table = lo_alv
          CHANGING
            t_table      = lt_out ).
        lo_alv->get_functions( )->set_all( abap_true ).
        lo_alv->get_columns( )->set_optimize( abap_true ).
        lo_alv->get_display_settings( )->set_list_header( 'PO Vendor Summary (Mini-FSD)' ).
        lo_alv->get_columns( )->get_column( 'TOTAL_VAL' )->set_currency_column( 'WAERS' ).
        lo_alv->get_aggregations( )->add_aggregation( 'TOTAL_VAL' ).
        lo_alv->display( ).
      CATCH cx_salv_error INTO DATA(lx_msg).
        MESSAGE lx_msg->get_text( ) TYPE 'I'.
    ENDTRY.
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
