REPORT zist_oop_fi_solution.

* FSD 2 Solution: Accounting Document Report + Adobe Form
* Expected default: 14 docs, Debit 3,200.00, Credit 3,200.00, GR/IR Open 1,200.00

TABLES: bkpf.

TYPES:
  BEGIN OF ty_output,
    belnr      TYPE bkpf-belnr,
    blart      TYPE bkpf-blart,
    budat      TYPE bkpf-budat,
    lifnr      TYPE bseg-lifnr,
    name1      TYPE lfa1-name1,
    gr_ir_stat TYPE c LENGTH 1,
    debit      TYPE bseg-dmbtr,
    credit     TYPE bseg-dmbtr,
    balance    TYPE bseg-dmbtr,
    price_diff TYPE bseg-dmbtr,
    payable    TYPE bseg-dmbtr,
    gr_ir_open TYPE bseg-dmbtr,
    hwaer      TYPE bkpf-hwaer,
  END OF ty_output,
  tt_output TYPE STANDARD TABLE OF ty_output WITH EMPTY KEY,
  tr_budat  TYPE RANGE OF bkpf-budat,
  tr_belnr  TYPE RANGE OF bkpf-belnr,
  tr_blart  TYPE RANGE OF bkpf-blart.

SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.
  PARAMETERS:     p_bukrs TYPE bkpf-bukrs OBLIGATORY DEFAULT '3310',
                  p_gjahr TYPE bkpf-gjahr OBLIGATORY DEFAULT '2022'.
  SELECT-OPTIONS: s_budat FOR bkpf-budat DEFAULT '20220101' TO '20221231',
                  s_belnr FOR bkpf-belnr,
                  s_blart FOR bkpf-blart.
  PARAMETERS:     p_open  AS CHECKBOX DEFAULT 'X',
                  p_alv   AS CHECKBOX DEFAULT 'X',
                  p_form  AS CHECKBOX DEFAULT ''.
SELECTION-SCREEN END OF BLOCK b1.

INTERFACE lif_line.
  METHODS get_signed_amount
    RETURNING
      VALUE(rv_amount) TYPE bseg-dmbtr.
ENDINTERFACE.

CLASS lcl_debit_line DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_line.
    METHODS constructor
      IMPORTING
        iv_dmbtr TYPE bseg-dmbtr.
  PRIVATE SECTION.
    DATA mv_dmbtr TYPE bseg-dmbtr.
ENDCLASS.

CLASS lcl_debit_line IMPLEMENTATION.
  METHOD constructor.
    mv_dmbtr = iv_dmbtr.
  ENDMETHOD.
  METHOD lif_line~get_signed_amount.
    rv_amount = mv_dmbtr.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_credit_line DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_line.
    METHODS constructor
      IMPORTING
        iv_dmbtr TYPE bseg-dmbtr.
  PRIVATE SECTION.
    DATA mv_dmbtr TYPE bseg-dmbtr.
ENDCLASS.

CLASS lcl_credit_line IMPLEMENTATION.
  METHOD constructor.
    mv_dmbtr = iv_dmbtr.
  ENDMETHOD.
  METHOD lif_line~get_signed_amount.
    rv_amount = mv_dmbtr * -1.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_data DEFINITION.
  PUBLIC SECTION.
    TYPES:
      BEGIN OF ty_bkpf,
        bukrs TYPE bkpf-bukrs,
        belnr TYPE bkpf-belnr,
        gjahr TYPE bkpf-gjahr,
        blart TYPE bkpf-blart,
        budat TYPE bkpf-budat,
        usnam TYPE bkpf-usnam,
        xblnr TYPE bkpf-xblnr,
        hwaer TYPE bkpf-hwaer,
      END OF ty_bkpf,
      BEGIN OF ty_bseg,
        bukrs TYPE bseg-bukrs,
        belnr TYPE bseg-belnr,
        gjahr TYPE bseg-gjahr,
        buzei TYPE bseg-buzei,
        shkzg TYPE bseg-shkzg,
        koart TYPE bseg-koart,
        hkont TYPE bseg-hkont,
        lifnr TYPE bseg-lifnr,
        ebeln TYPE bseg-ebeln,
        ebelp TYPE bseg-ebelp,
        matnr TYPE bseg-matnr,
        menge TYPE bseg-menge,
        meins TYPE bseg-meins,
        dmbtr TYPE bseg-dmbtr,
        ktosl TYPE bseg-ktosl,
      END OF ty_bseg,
      BEGIN OF ty_lfa1,
        lifnr TYPE lfa1-lifnr,
        name1 TYPE lfa1-name1,
      END OF ty_lfa1,
      tt_bkpf TYPE STANDARD TABLE OF ty_bkpf WITH EMPTY KEY,
      tt_bseg TYPE STANDARD TABLE OF ty_bseg WITH EMPTY KEY,
      tt_lfa1 TYPE HASHED TABLE OF ty_lfa1 WITH UNIQUE KEY lifnr.

    METHODS constructor
      IMPORTING
        iv_bukrs TYPE bkpf-bukrs
        iv_gjahr TYPE bkpf-gjahr
        it_budat TYPE tr_budat
        it_belnr TYPE tr_belnr
        it_blart TYPE tr_blart.
    METHODS get_headers
      RETURNING
        VALUE(rt_headers) TYPE tt_bkpf.
    METHODS get_lines
      RETURNING
        VALUE(rt_lines) TYPE tt_bseg.
    METHODS get_all_wrx
      RETURNING
        VALUE(rt_wrx) TYPE tt_bseg.
    METHODS get_vendors
      RETURNING
        VALUE(rt_vendors) TYPE tt_lfa1.

  PRIVATE SECTION.
    DATA mt_headers TYPE tt_bkpf.
    DATA mt_lines   TYPE tt_bseg.
    DATA mt_wrx     TYPE tt_bseg.
    DATA mt_vendors TYPE tt_lfa1.
ENDCLASS.

CLASS lcl_data IMPLEMENTATION.
  METHOD constructor.
    SELECT bukrs, belnr, gjahr, blart, budat, usnam, xblnr, hwaer
      FROM bkpf
      WHERE bukrs = @iv_bukrs
        AND gjahr = @iv_gjahr
        AND budat IN @it_budat
        AND belnr IN @it_belnr
        AND blart IN @it_blart
      INTO TABLE @mt_headers.

    IF mt_headers IS NOT INITIAL.
      SELECT bukrs, belnr, gjahr, buzei, shkzg, koart, hkont, lifnr, ebeln, ebelp, matnr, menge, meins, dmbtr, ktosl
        FROM bseg
        FOR ALL ENTRIES IN @mt_headers
        WHERE bukrs = @mt_headers-bukrs
          AND belnr = @mt_headers-belnr
          AND gjahr = @mt_headers-gjahr
        INTO TABLE @mt_lines.

      SELECT bukrs, belnr, gjahr, buzei, shkzg, koart, hkont, lifnr, ebeln, ebelp, matnr, menge, meins, dmbtr, ktosl
        FROM bseg
        WHERE bukrs = @iv_bukrs
          AND ktosl = 'WRX'
        INTO TABLE @mt_wrx.

      SELECT lifnr, name1
        FROM lfa1
        INTO TABLE @mt_vendors.
    ENDIF.
  ENDMETHOD.

  METHOD get_headers.
    rt_headers = mt_headers.
  ENDMETHOD.

  METHOD get_lines.
    rt_lines = mt_lines.
  ENDMETHOD.

  METHOD get_all_wrx.
    rt_wrx = mt_wrx.
  ENDMETHOD.

  METHOD get_vendors.
    rt_vendors = mt_vendors.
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
ENDCLASS.

CLASS lcl_report IMPLEMENTATION.
  METHOD constructor.
    mo_data = io_data.
    mv_open = iv_open.
  ENDMETHOD.

  METHOD build.
    DATA(lt_headers) = mo_data->get_headers( ).
    DATA(lt_lines)   = mo_data->get_lines( ).
    DATA(lt_wrx)     = mo_data->get_all_wrx( ).
    DATA(lt_vendors) = mo_data->get_vendors( ).

    LOOP AT lt_headers INTO DATA(ls_head).
      DATA lv_line_cnt   TYPE i.
      DATA lv_debit      TYPE bseg-dmbtr.
      DATA lv_credit     TYPE bseg-dmbtr.
      DATA lv_price_diff TYPE bseg-dmbtr.
      DATA lv_payable    TYPE bseg-dmbtr.
      DATA lv_lifnr      TYPE bseg-lifnr.
      DATA lv_ebeln      TYPE bseg-ebeln.
      lv_line_cnt   = 0.
      lv_debit      = 0.
      lv_credit     = 0.
      lv_price_diff = 0.
      lv_payable    = 0.
      CLEAR: lv_lifnr, lv_ebeln.

      LOOP AT lt_lines INTO DATA(ls_line)
        WHERE bukrs = ls_head-bukrs
          AND belnr = ls_head-belnr
          AND gjahr = ls_head-gjahr.
        lv_line_cnt = lv_line_cnt + 1.

        IF lv_lifnr IS INITIAL AND ls_line-lifnr IS NOT INITIAL.
          lv_lifnr = ls_line-lifnr.
        ENDIF.
        IF lv_ebeln IS INITIAL AND ls_line-ebeln IS NOT INITIAL.
          lv_ebeln = ls_line-ebeln.
        ENDIF.

        DATA lo_line TYPE REF TO lif_line.
        IF ls_line-shkzg = 'S'.
          lo_line = NEW lcl_debit_line( ls_line-dmbtr ).
          lv_debit = lv_debit + lo_line->get_signed_amount( ).
        ELSE.
          lo_line = NEW lcl_credit_line( ls_line-dmbtr ).
          lv_credit = lv_credit + ( lo_line->get_signed_amount( ) * -1 ).
        ENDIF.

        IF ls_line-ktosl = 'PRD'.
          lv_price_diff = lv_price_diff + lo_line->get_signed_amount( ).
        ENDIF.

        IF ls_line-koart = 'K'.
          lv_payable = lv_payable + ( lo_line->get_signed_amount( ) * -1 ).
        ENDIF.
      ENDLOOP.

      IF lv_line_cnt = 0.
        CONTINUE.
      ENDIF.

      DATA lv_wrx_net TYPE bseg-dmbtr.
      lv_wrx_net = 0.
      IF lv_ebeln IS NOT INITIAL.
        LOOP AT lt_wrx INTO DATA(ls_wrx) WHERE ebeln = lv_ebeln.
          IF ls_wrx-shkzg = 'H'.
            lv_wrx_net = lv_wrx_net + ls_wrx-dmbtr.
          ELSE.
            lv_wrx_net = lv_wrx_net - ls_wrx-dmbtr.
          ENDIF.
        ENDLOOP.
      ENDIF.

      DATA lv_stat TYPE c LENGTH 1.
      DATA lv_open_amt TYPE bseg-dmbtr.
      lv_open_amt = 0.
      IF lv_wrx_net = 0.
        lv_stat = 'C'.
      ELSE.
        lv_stat = 'O'.
        lv_open_amt = lv_wrx_net.
      ENDIF.

      IF mv_open = abap_false AND lv_stat = 'O'.
        CONTINUE.
      ENDIF.

      DATA lv_name1 TYPE lfa1-name1.
      CLEAR lv_name1.
      READ TABLE lt_vendors INTO DATA(ls_vnd) WITH TABLE KEY lifnr = lv_lifnr.
      IF sy-subrc = 0.
        lv_name1 = ls_vnd-name1.
      ENDIF.

      APPEND VALUE ty_output(
        belnr      = ls_head-belnr
        blart      = ls_head-blart
        budat      = ls_head-budat
        lifnr      = lv_lifnr
        name1      = lv_name1
        gr_ir_stat = lv_stat
        debit      = lv_debit
        credit     = lv_credit
        balance    = lv_debit - lv_credit
        price_diff = lv_price_diff
        payable    = lv_payable
        gr_ir_open = lv_open_amt
        hwaer      = ls_head-hwaer ) TO rt_output.
    ENDLOOP.

    SORT rt_output BY belnr.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_form DEFINITION.
  PUBLIC SECTION.
    METHODS print
      IMPORTING
        it_headers TYPE lcl_data=>tt_bkpf
        it_lines   TYPE lcl_data=>tt_bseg
        it_output  TYPE tt_output.
ENDCLASS.

CLASS lcl_form IMPLEMENTATION.
  METHOD print.
    DATA lv_fm_name TYPE string.
    DATA ls_outputparams TYPE sfpoutputparams.
    DATA ls_docparams TYPE sfpdocparams.
    DATA ls_head TYPE zist_s_fi_head.
    DATA lt_form_lines TYPE zist_tt_fi_line.

    CALL FUNCTION 'FP_FUNCTION_MODULE_NAME'
      EXPORTING
        i_name     = 'ZIST_AF_FI_OMAR'
      IMPORTING
        e_funcname = lv_fm_name.

    CALL FUNCTION 'FP_JOB_OPEN'
      CHANGING
        ie_outputparams = ls_outputparams.

    LOOP AT it_output INTO DATA(ls_out).
      CLEAR: ls_head, lt_form_lines.
      ls_head-bukrs   = p_bukrs.
      ls_head-belnr   = ls_out-belnr.
      ls_head-gjahr   = p_gjahr.
      ls_head-blart   = ls_out-blart.
      ls_head-budat   = ls_out-budat.
      ls_head-lifnr   = ls_out-lifnr.
      ls_head-name1   = ls_out-name1.
      ls_head-waers   = ls_out-hwaer.
      ls_head-debit   = ls_out-debit.
      ls_head-credit  = ls_out-credit.
      ls_head-balance = ls_out-balance.

      LOOP AT it_lines INTO DATA(ls_l) WHERE belnr = ls_out-belnr.
        APPEND VALUE zist_s_fi_line(
          buzei = ls_l-buzei
          shkzg = ls_l-shkzg
          hkont = ls_l-hkont
          dmbtr = ls_l-dmbtr
          ktosl = ls_l-ktosl ) TO lt_form_lines.
      ENDLOOP.

      CALL FUNCTION lv_fm_name
        EXPORTING
          /1bcdwb/docparams = ls_docparams
          is_head           = ls_head
          it_lines          = lt_form_lines
          iv_uname          = sy-uname.
    ENDLOOP.

    CALL FUNCTION 'FP_JOB_CLOSE'.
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
        lo_alv->get_display_settings( )->set_list_header( 'Accounting Documents' ).
        lo_alv->get_sorts( )->add_sort( 'BELNR' ).

        DATA(lo_aggs) = lo_alv->get_aggregations( ).
        lo_aggs->add_aggregation( 'DEBIT' ).
        lo_aggs->add_aggregation( 'CREDIT' ).
        lo_aggs->add_aggregation( 'BALANCE' ).
        lo_aggs->add_aggregation( 'PRICE_DIFF' ).
        lo_aggs->add_aggregation( 'PAYABLE' ).
        lo_aggs->add_aggregation( 'GR_IR_OPEN' ).

        lo_alv->display( ).
      CATCH cx_salv_error INTO DATA(lx_msg).
        MESSAGE lx_msg->get_text( ) TYPE 'I'.
    ENDTRY.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  IF p_alv = abap_false AND p_form = abap_false.
    MESSAGE 'Select ALV, form or both.' TYPE 'E'.
    RETURN.
  ENDIF.

  DATA(lo_data) = NEW lcl_data(
    iv_bukrs = p_bukrs
    iv_gjahr = p_gjahr
    it_budat = s_budat[]
    it_belnr = s_belnr[]
    it_blart = s_blart[] ).

  DATA(lo_report) = NEW lcl_report(
    io_data = lo_data
    iv_open = p_open ).

  DATA(lt_result) = lo_report->build( ).

  IF lt_result IS INITIAL.
    MESSAGE 'No accounting documents found.' TYPE 'I'.
    RETURN.
  ENDIF.

  IF p_form = abap_true.
    DATA(lo_form) = NEW lcl_form( ).
    lo_form->print(
      it_headers = lo_data->get_headers( )
      it_lines   = lo_data->get_lines( )
      it_output  = lt_result ).
  ENDIF.

  IF p_alv = abap_true.
    DATA(lo_alv) = NEW lcl_alv( ).
    lo_alv->show( lt_result ).
  ENDIF.
