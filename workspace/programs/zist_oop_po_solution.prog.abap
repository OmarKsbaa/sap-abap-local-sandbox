REPORT zist_oop_po_solution.

* FSD 1 Solution: Purchase Order Values Report
* Expected default total: 19 orders, Total to Pay = 35,891.76 AED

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
  tt_output TYPE STANDARD TABLE OF ty_output WITH EMPTY KEY,
  tr_date   TYPE RANGE OF ekko-bedat,
  tr_ebeln  TYPE RANGE OF ekko-ebeln.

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
    IF mv_netwr < gc_min_charge.
      rv_value = gc_min_charge.
    ELSE.
      rv_value = mv_netwr.
    ENDIF.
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
    CONSTANTS gc_handling_factor TYPE p DECIMALS 2 VALUE '1.10'.
ENDCLASS.

CLASS lcl_large_item IMPLEMENTATION.
  METHOD constructor.
    mv_netwr = iv_netwr.
  ENDMETHOD.

  METHOD lif_item~get_value.
    rv_value = mv_netwr * gc_handling_factor.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_data DEFINITION.
  PUBLIC SECTION.
    TYPES:
      BEGIN OF ty_ekko,
        ebeln TYPE ekko-ebeln,
        bedat TYPE ekko-bedat,
        lifnr TYPE ekko-lifnr,
        bsart TYPE ekko-bsart,
        waers TYPE ekko-waers,
      END OF ty_ekko,
      BEGIN OF ty_ekpo,
        ebeln TYPE ekpo-ebeln,
        ebelp TYPE ekpo-ebelp,
        menge TYPE ekpo-menge,
        netwr TYPE ekpo-netwr,
      END OF ty_ekpo,
      BEGIN OF ty_mseg,
        ebeln TYPE mseg-ebeln,
        ebelp TYPE mseg-ebelp,
        bwart TYPE mseg-bwart,
        bstmg TYPE mseg-bstmg,
      END OF ty_mseg,
      tt_ekko TYPE STANDARD TABLE OF ty_ekko WITH EMPTY KEY,
      tt_ekpo TYPE STANDARD TABLE OF ty_ekpo WITH EMPTY KEY,
      tt_mseg TYPE STANDARD TABLE OF ty_mseg WITH EMPTY KEY.

    METHODS constructor
      IMPORTING
        it_date  TYPE tr_date
        it_ebeln TYPE tr_ebeln.
    METHODS get_orders
      RETURNING
        VALUE(rt_orders) TYPE tt_ekko.
    METHODS get_items
      RETURNING
        VALUE(rt_items) TYPE tt_ekpo.
    METHODS get_receipts
      RETURNING
        VALUE(rt_receipts) TYPE tt_mseg.

  PRIVATE SECTION.
    DATA mt_orders   TYPE tt_ekko.
    DATA mt_items    TYPE tt_ekpo.
    DATA mt_receipts TYPE tt_mseg.
ENDCLASS.

CLASS lcl_data IMPLEMENTATION.
  METHOD constructor.
    SELECT ebeln, bedat, lifnr, bsart, waers
      FROM ekko
      WHERE bstyp = 'F'
        AND bedat IN @it_date
        AND ebeln IN @it_ebeln
      INTO TABLE @mt_orders.

    IF mt_orders IS NOT INITIAL.
      SELECT ebeln, ebelp, menge, netwr
        FROM ekpo
        FOR ALL ENTRIES IN @mt_orders
        WHERE ebeln = @mt_orders-ebeln
          AND loekz = ' '
          AND retpo = ' '
        INTO TABLE @mt_items.

      SELECT ebeln, ebelp, bwart, bstmg
        FROM mseg
        FOR ALL ENTRIES IN @mt_orders
        WHERE ebeln = @mt_orders-ebeln
          AND bwart IN ( '101', '102' )
        INTO TABLE @mt_receipts.
    ENDIF.
  ENDMETHOD.

  METHOD get_orders.
    rt_orders = mt_orders.
  ENDMETHOD.

  METHOD get_items.
    rt_items = mt_items.
  ENDMETHOD.

  METHOD get_receipts.
    rt_receipts = mt_receipts.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_report DEFINITION.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING
        io_data TYPE REF TO lcl_data
        iv_open TYPE abap_bool.
    METHODS build
      RETURNING
        VALUE(rt_output) TYPE tt_output.

  PRIVATE SECTION.
    DATA mo_data TYPE REF TO lcl_data.
    DATA mv_open TYPE abap_bool.
    CONSTANTS gc_small_limit   TYPE ekpo-netwr VALUE '500.00'.
    CONSTANTS gc_pref_vendor   TYPE ekko-lifnr VALUE '33300001'.
    CONSTANTS gc_discount_rate TYPE p DECIMALS 2 VALUE '0.10'.
    CONSTANTS gc_vat_rate      TYPE p DECIMALS 2 VALUE '0.14'.
ENDCLASS.

CLASS lcl_report IMPLEMENTATION.
  METHOD constructor.
    mo_data = io_data.
    mv_open = iv_open.
  ENDMETHOD.

  METHOD build.
    DATA(lt_orders)   = mo_data->get_orders( ).
    DATA(lt_items)    = mo_data->get_items( ).
    DATA(lt_receipts) = mo_data->get_receipts( ).

    LOOP AT lt_orders INTO DATA(ls_order).
      DATA lv_item_cnt TYPE i.
      DATA lv_all_full TYPE abap_bool.
      DATA lv_small    TYPE ekpo-netwr.
      DATA lv_large    TYPE ekpo-netwr.
      lv_item_cnt = 0.
      lv_all_full = abap_true.
      lv_small    = 0.
      lv_large    = 0.

      LOOP AT lt_items INTO DATA(ls_item) WHERE ebeln = ls_order-ebeln.
        lv_item_cnt = lv_item_cnt + 1.

        DATA lo_item TYPE REF TO lif_item.
        IF ls_item-netwr < gc_small_limit.
          lo_item = NEW lcl_small_item( ls_item-netwr ).
          lv_small = lv_small + lo_item->get_value( ).
        ELSE.
          lo_item = NEW lcl_large_item( ls_item-netwr ).
          lv_large = lv_large + lo_item->get_value( ).
        ENDIF.

        DATA lv_recv TYPE mseg-bstmg.
        lv_recv = 0.
        LOOP AT lt_receipts INTO DATA(ls_rcpt)
          WHERE ebeln = ls_item-ebeln
            AND ebelp = ls_item-ebelp.
          IF ls_rcpt-bwart = '101'.
            lv_recv = lv_recv + ls_rcpt-bstmg.
          ELSEIF ls_rcpt-bwart = '102'.
            lv_recv = lv_recv - ls_rcpt-bstmg.
          ENDIF.
        ENDLOOP.

        IF lv_recv < ls_item-menge.
          lv_all_full = abap_false.
        ENDIF.
      ENDLOOP.

      IF lv_item_cnt = 0.
        CONTINUE.
      ENDIF.

      DATA lv_status TYPE c LENGTH 1.
      IF lv_all_full = abap_true.
        lv_status = 'F'.
      ELSE.
        lv_status = 'O'.
      ENDIF.

      IF mv_open = abap_false AND lv_status = 'O'.
        CONTINUE.
      ENDIF.

      DATA lv_sub      TYPE ekpo-netwr.
      DATA lv_discount TYPE ekpo-netwr.
      lv_discount = 0.
      lv_sub = lv_small + lv_large.
      IF ls_order-lifnr = gc_pref_vendor.
        lv_discount = lv_sub * gc_discount_rate.
      ENDIF.

      DATA lv_vat TYPE ekpo-netwr.
      lv_vat = ( lv_sub - lv_discount ) * gc_vat_rate.

      APPEND VALUE ty_output(
        ebeln     = ls_order-ebeln
        bedat     = ls_order-bedat
        gr_status = lv_status
        lifnr     = ls_order-lifnr
        bsart     = ls_order-bsart
        waers     = ls_order-waers
        small_tot = lv_small
        large_tot = lv_large
        discount  = lv_discount
        vat       = lv_vat
        total_pay = lv_sub - lv_discount + lv_vat ) TO rt_output.
    ENDLOOP.

    SORT rt_output BY ebeln.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_alv DEFINITION.
  PUBLIC SECTION.
    METHODS show
      IMPORTING
        it_output TYPE tt_output.
ENDCLASS.

CLASS lcl_alv IMPLEMENTATION.
  METHOD show.
    DATA(lt_out) = it_output.
    TRY.
        DATA lo_alv TYPE REF TO cl_salv_table.
        cl_salv_table=>factory(
          IMPORTING
            r_salv_table = lo_alv
          CHANGING
            t_table      = lt_out ).

        lo_alv->get_functions( )->set_all( abap_true ).
        lo_alv->get_columns( )->set_optimize( abap_true ).
        lo_alv->get_display_settings( )->set_list_header( 'Purchase Order Values' ).
        lo_alv->get_sorts( )->add_sort( 'EBELN' ).

        DATA(lo_cols) = lo_alv->get_columns( ).
        lo_cols->get_column( 'SMALL_TOT' )->set_currency_column( 'WAERS' ).
        lo_cols->get_column( 'LARGE_TOT' )->set_currency_column( 'WAERS' ).
        lo_cols->get_column( 'DISCOUNT' )->set_currency_column( 'WAERS' ).
        lo_cols->get_column( 'VAT' )->set_currency_column( 'WAERS' ).
        lo_cols->get_column( 'TOTAL_PAY' )->set_currency_column( 'WAERS' ).

        DATA(lo_aggs) = lo_alv->get_aggregations( ).
        lo_aggs->add_aggregation( 'SMALL_TOT' ).
        lo_aggs->add_aggregation( 'LARGE_TOT' ).
        lo_aggs->add_aggregation( 'DISCOUNT' ).
        lo_aggs->add_aggregation( 'VAT' ).
        lo_aggs->add_aggregation( 'TOTAL_PAY' ).

        lo_alv->display( ).
      CATCH cx_salv_error INTO DATA(lx_msg).
        MESSAGE lx_msg->get_text( ) TYPE 'I'.
    ENDTRY.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA(lo_data) = NEW lcl_data(
    it_date  = s_date[]
    it_ebeln = s_ebeln[] ).

  DATA(lo_report) = NEW lcl_report(
    io_data = lo_data
    iv_open = p_open ).

  DATA(lt_result) = lo_report->build( ).

  IF lt_result IS INITIAL.
    MESSAGE 'No purchase orders found for your selection.' TYPE 'I'.
    RETURN.
  ENDIF.

  DATA(lo_alv) = NEW lcl_alv( ).
  lo_alv->show( lt_result ).
