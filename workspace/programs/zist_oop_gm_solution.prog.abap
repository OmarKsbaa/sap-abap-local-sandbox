REPORT zist_oop_gm_solution.

* FSD 3 Solution: Goods Movement Report
* Expected default (P_DET): 14 rows; 220 EA & 10 PC; Value 1,000.00 AED

TABLES: mkpf, mseg.

TYPES:
  BEGIN OF ty_detail,
    matnr    TYPE mseg-matnr,
    maktx    TYPE makt-maktx,
    mtart    TYPE mara-mtart,
    matkl    TYPE mara-matkl,
    budat    TYPE mkpf-budat,
    mblnr    TYPE mkpf-mblnr,
    mjahr    TYPE mkpf-mjahr,
    zeile    TYPE mseg-zeile,
    lgort    TYPE mseg-lgort,
    bwart    TYPE mseg-bwart,
    category TYPE string,
    lifnr    TYPE mseg-lifnr,
    ebeln    TYPE mseg-ebeln,
    remark   TYPE string,
    menge    TYPE mseg-menge,
    stock    TYPE mseg-menge,
    meins    TYPE mseg-meins,
    dmbtr    TYPE mseg-dmbtr,
    waers    TYPE mseg-waers,
  END OF ty_detail,
  BEGIN OF ty_summary,
    matnr     TYPE mseg-matnr,
    maktx     TYPE makt-maktx,
    mtart     TYPE mara-mtart,
    matkl     TYPE mara-matkl,
    movements TYPE i,
    opening   TYPE mseg-menge,
    received  TYPE mseg-menge,
    reversed  TYPE mseg-menge,
    stock     TYPE mseg-menge,
    meins     TYPE mseg-meins,
    value     TYPE mseg-dmbtr,
    waers     TYPE mseg-waers,
    last_date TYPE mkpf-budat,
  END OF ty_summary,
  tt_detail  TYPE STANDARD TABLE OF ty_detail WITH EMPTY KEY,
  tt_summary TYPE STANDARD TABLE OF ty_summary WITH EMPTY KEY,
  tr_budat   TYPE RANGE OF mkpf-budat,
  tr_matnr   TYPE RANGE OF mseg-matnr,
  tr_bwart   TYPE RANGE OF mseg-bwart.

SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.
  PARAMETERS:     p_werks TYPE mseg-werks OBLIGATORY DEFAULT '3310'.
  SELECT-OPTIONS: s_budat FOR mkpf-budat DEFAULT '20220101' TO '20221231',
                  s_matnr FOR mseg-matnr,
                  s_bwart FOR mseg-bwart.
  PARAMETERS:     p_det   RADIOBUTTON GROUP r1 DEFAULT 'X',
                  p_sum   RADIOBUTTON GROUP r1.
SELECTION-SCREEN END OF BLOCK b1.

INTERFACE lif_movement.
  METHODS get_category
    RETURNING
      VALUE(rv_cat) TYPE string.
  METHODS get_sign
    RETURNING
      VALUE(rv_sign) TYPE i.
  METHODS get_remark
    IMPORTING
      iv_bldat         TYPE mkpf-bldat
      iv_budat         TYPE mkpf-budat
      iv_dmbtr         TYPE mseg-dmbtr
    RETURNING
      VALUE(rv_remark) TYPE string.
ENDINTERFACE.

CLASS lcl_receipt DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_movement.
ENDCLASS.

CLASS lcl_receipt IMPLEMENTATION.
  METHOD lif_movement~get_category.
    rv_cat = 'Goods receipt'.
  ENDMETHOD.
  METHOD lif_movement~get_sign.
    rv_sign = 1.
  ENDMETHOD.
  METHOD lif_movement~get_remark.
    IF iv_bldat > iv_budat.
      rv_remark = 'CHECK DATE'.
    ELSEIF iv_dmbtr = 0.
      rv_remark = 'NO VALUE'.
    ELSE.
      rv_remark = 'OK'.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_reversal DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_movement.
ENDCLASS.

CLASS lcl_reversal IMPLEMENTATION.
  METHOD lif_movement~get_category.
    rv_cat = 'Receipt reversal'.
  ENDMETHOD.
  METHOD lif_movement~get_sign.
    rv_sign = -1.
  ENDMETHOD.
  METHOD lif_movement~get_remark.
    rv_remark = 'REVERSAL'.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_opening DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_movement.
ENDCLASS.

CLASS lcl_opening IMPLEMENTATION.
  METHOD lif_movement~get_category.
    rv_cat = 'Opening stock'.
  ENDMETHOD.
  METHOD lif_movement~get_sign.
    rv_sign = 1.
  ENDMETHOD.
  METHOD lif_movement~get_remark.
    IF iv_bldat > iv_budat.
      rv_remark = 'CHECK DATE'.
    ELSE.
      rv_remark = 'OK'.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_data DEFINITION.
  PUBLIC SECTION.
    TYPES:
      BEGIN OF ty_mkpf,
        mblnr TYPE mkpf-mblnr,
        mjahr TYPE mkpf-mjahr,
        bldat TYPE mkpf-bldat,
        budat TYPE mkpf-budat,
      END OF ty_mkpf,
      BEGIN OF ty_mseg,
        mblnr TYPE mseg-mblnr,
        mjahr TYPE mseg-mjahr,
        zeile TYPE mseg-zeile,
        bwart TYPE mseg-bwart,
        matnr TYPE mseg-matnr,
        werks TYPE mseg-werks,
        lgort TYPE mseg-lgort,
        lifnr TYPE mseg-lifnr,
        ebeln TYPE mseg-ebeln,
        menge TYPE mseg-menge,
        meins TYPE mseg-meins,
        dmbtr TYPE mseg-dmbtr,
        waers TYPE mseg-waers,
      END OF ty_mseg,
      BEGIN OF ty_mara,
        matnr TYPE mara-matnr,
        mtart TYPE mara-mtart,
        matkl TYPE mara-matkl,
        meins TYPE mara-meins,
      END OF ty_mara,
      BEGIN OF ty_makt,
        matnr TYPE makt-matnr,
        spras TYPE makt-spras,
        maktx TYPE makt-maktx,
      END OF ty_makt,
      tt_mkpf TYPE HASHED TABLE OF ty_mkpf WITH UNIQUE KEY mblnr mjahr,
      tt_mseg TYPE STANDARD TABLE OF ty_mseg WITH EMPTY KEY,
      tt_mara TYPE HASHED TABLE OF ty_mara WITH UNIQUE KEY matnr,
      tt_makt TYPE HASHED TABLE OF ty_makt WITH UNIQUE KEY matnr.

    METHODS constructor
      IMPORTING
        iv_werks TYPE mseg-werks
        it_budat TYPE tr_budat
        it_matnr TYPE tr_matnr
        it_bwart TYPE tr_bwart.
    METHODS get_heads
      RETURNING
        VALUE(rt_heads) TYPE tt_mkpf.
    METHODS get_items
      RETURNING
        VALUE(rt_items) TYPE tt_mseg.
    METHODS get_materials
      RETURNING
        VALUE(rt_mats) TYPE tt_mara.
    METHODS get_texts
      RETURNING
        VALUE(rt_texts) TYPE tt_makt.

  PRIVATE SECTION.
    DATA mt_heads TYPE tt_mkpf.
    DATA mt_items TYPE tt_mseg.
    DATA mt_mats  TYPE tt_mara.
    DATA mt_texts TYPE tt_makt.
ENDCLASS.

CLASS lcl_data IMPLEMENTATION.
  METHOD constructor.
    SELECT mblnr, mjahr, bldat, budat
      FROM mkpf
      WHERE budat IN @it_budat
      INTO TABLE @mt_heads.

    IF mt_heads IS NOT INITIAL.
      SELECT mblnr, mjahr, zeile, bwart, matnr, werks, lgort, lifnr, ebeln, menge, meins, dmbtr, waers
        FROM mseg
        FOR ALL ENTRIES IN @mt_heads
        WHERE mblnr = @mt_heads-mblnr
          AND mjahr = @mt_heads-mjahr
          AND werks = @iv_werks
          AND matnr IN @it_matnr
          AND bwart IN @it_bwart
          AND bwart IN ( '101', '102', '561' )
        INTO TABLE @mt_items.

      IF mt_items IS NOT INITIAL.
        SELECT matnr, mtart, matkl, meins
          FROM mara
          FOR ALL ENTRIES IN @mt_items
          WHERE matnr = @mt_items-matnr
          INTO TABLE @mt_mats.

        SELECT matnr, spras, maktx
          FROM makt
          FOR ALL ENTRIES IN @mt_items
          WHERE matnr = @mt_items-matnr
            AND spras = @sy-langu
          INTO TABLE @mt_texts.
      ENDIF.
    ENDIF.
  ENDMETHOD.

  METHOD get_heads.
    rt_heads = mt_heads.
  ENDMETHOD.
  METHOD get_items.
    rt_items = mt_items.
  ENDMETHOD.
  METHOD get_materials.
    rt_mats = mt_mats.
  ENDMETHOD.
  METHOD get_texts.
    rt_texts = mt_texts.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_report DEFINITION.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING
        io_data TYPE REF TO lcl_data.
    METHODS build_detail
      RETURNING
        VALUE(rt_detail) TYPE tt_detail.
    METHODS build_summary
      IMPORTING
        it_detail         TYPE tt_detail
      RETURNING
        VALUE(rt_summary) TYPE tt_summary.
  PRIVATE SECTION.
    DATA mo_data TYPE REF TO lcl_data.
ENDCLASS.

CLASS lcl_report IMPLEMENTATION.
  METHOD constructor.
    mo_data = io_data.
  ENDMETHOD.

  METHOD build_detail.
    DATA(lt_heads) = mo_data->get_heads( ).
    DATA(lt_items) = mo_data->get_items( ).
    DATA(lt_mats)  = mo_data->get_materials( ).
    DATA(lt_texts) = mo_data->get_texts( ).

    LOOP AT lt_items INTO DATA(ls_item).
      READ TABLE lt_heads INTO DATA(ls_head)
        WITH TABLE KEY mblnr = ls_item-mblnr mjahr = ls_item-mjahr.
      IF sy-subrc <> 0.
        CONTINUE.
      ENDIF.

      DATA lv_mtart TYPE mara-mtart.
      DATA lv_matkl TYPE mara-matkl.
      CLEAR: lv_mtart, lv_matkl.
      READ TABLE lt_mats INTO DATA(ls_mat) WITH TABLE KEY matnr = ls_item-matnr.
      IF sy-subrc = 0.
        lv_mtart = ls_mat-mtart.
        lv_matkl = ls_mat-matkl.
      ENDIF.

      DATA lv_maktx TYPE makt-maktx.
      lv_maktx = 'No description'.
      READ TABLE lt_texts INTO DATA(ls_txt) WITH TABLE KEY matnr = ls_item-matnr.
      IF sy-subrc = 0.
        lv_maktx = ls_txt-maktx.
      ENDIF.

      DATA lo_mvt TYPE REF TO lif_movement.
      CASE ls_item-bwart.
        WHEN '101'.
          lo_mvt = NEW lcl_receipt( ).
        WHEN '102'.
          lo_mvt = NEW lcl_reversal( ).
        WHEN '561'.
          lo_mvt = NEW lcl_opening( ).
        WHEN OTHERS.
          CONTINUE.
      ENDCASE.

      DATA(lv_sign) = lo_mvt->get_sign( ).
      APPEND VALUE ty_detail(
        matnr    = ls_item-matnr
        maktx    = lv_maktx
        mtart    = lv_mtart
        matkl    = lv_matkl
        budat    = ls_head-budat
        mblnr    = ls_item-mblnr
        mjahr    = ls_item-mjahr
        zeile    = ls_item-zeile
        lgort    = ls_item-lgort
        bwart    = ls_item-bwart
        category = lo_mvt->get_category( )
        lifnr    = ls_item-lifnr
        ebeln    = ls_item-ebeln
        remark   = lo_mvt->get_remark( iv_bldat = ls_head-bldat iv_budat = ls_head-budat iv_dmbtr = ls_item-dmbtr )
        menge    = ls_item-menge * lv_sign
        meins    = ls_item-meins
        dmbtr    = ls_item-dmbtr * lv_sign
        waers    = ls_item-waers ) TO rt_detail.
    ENDLOOP.

    SORT rt_detail BY matnr budat mblnr zeile.

    DATA lv_prev_mat TYPE mseg-matnr VALUE ''.
    DATA lv_running  TYPE mseg-menge VALUE 0.
    LOOP AT rt_detail ASSIGNING FIELD-SYMBOL(<ls_det>).
      IF <ls_det>-matnr <> lv_prev_mat.
        lv_prev_mat = <ls_det>-matnr.
        lv_running  = 0.
      ENDIF.
      lv_running = lv_running + <ls_det>-menge.
      <ls_det>-stock = lv_running.
    ENDLOOP.
  ENDMETHOD.

  METHOD build_summary.
    LOOP AT it_detail INTO DATA(ls_det).
      READ TABLE rt_summary ASSIGNING FIELD-SYMBOL(<ls_sum>)
        WITH KEY matnr = ls_det-matnr.
      IF sy-subrc <> 0.
        APPEND INITIAL LINE TO rt_summary ASSIGNING <ls_sum>.
        <ls_sum>-matnr = ls_det-matnr.
        <ls_sum>-maktx = ls_det-maktx.
        <ls_sum>-mtart = ls_det-mtart.
        <ls_sum>-matkl = ls_det-matkl.
        <ls_sum>-meins = ls_det-meins.
        <ls_sum>-waers = ls_det-waers.
      ENDIF.

      <ls_sum>-movements = <ls_sum>-movements + 1.
      CASE ls_det-bwart.
        WHEN '561'.
          <ls_sum>-opening = <ls_sum>-opening + ls_det-menge.
        WHEN '101'.
          <ls_sum>-received = <ls_sum>-received + ls_det-menge.
        WHEN '102'.
          <ls_sum>-reversed = <ls_sum>-reversed + ls_det-menge.
      ENDCASE.
      <ls_sum>-stock = ls_det-stock.
      <ls_sum>-value = <ls_sum>-value + ls_det-dmbtr.
      IF ls_det-budat > <ls_sum>-last_date.
        <ls_sum>-last_date = ls_det-budat.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_alv DEFINITION.
  PUBLIC SECTION.
    METHODS show_detail
      IMPORTING
        it_detail TYPE tt_detail.
    METHODS show_summary
      IMPORTING
        it_summary TYPE tt_summary.
ENDCLASS.

CLASS lcl_alv IMPLEMENTATION.
  METHOD show_detail.
    DATA(lt_out) = it_detail.
    TRY.
        DATA lo_alv TYPE REF TO cl_salv_table.
        cl_salv_table=>factory(
          IMPORTING
            r_salv_table = lo_alv
          CHANGING
            t_table      = lt_out ).
        lo_alv->get_functions( )->set_all( abap_true ).
        lo_alv->get_columns( )->set_optimize( abap_true ).
        lo_alv->get_display_settings( )->set_list_header( 'Goods Movements' ).
        lo_alv->get_sorts( )->add_sort( 'MATNR' ).
        lo_alv->get_columns( )->get_column( 'MENGE' )->set_quantity_column( 'MEINS' ).
        lo_alv->get_columns( )->get_column( 'STOCK' )->set_quantity_column( 'MEINS' ).
        lo_alv->get_columns( )->get_column( 'DMBTR' )->set_currency_column( 'WAERS' ).
        lo_alv->get_aggregations( )->add_aggregation( 'MENGE' ).
        lo_alv->get_aggregations( )->add_aggregation( 'DMBTR' ).
        lo_alv->display( ).
      CATCH cx_salv_error INTO DATA(lx_msg).
        MESSAGE lx_msg->get_text( ) TYPE 'I'.
    ENDTRY.
  ENDMETHOD.

  METHOD show_summary.
    DATA(lt_out) = it_summary.
    TRY.
        DATA lo_alv TYPE REF TO cl_salv_table.
        cl_salv_table=>factory(
          IMPORTING
            r_salv_table = lo_alv
          CHANGING
            t_table      = lt_out ).
        lo_alv->get_functions( )->set_all( abap_true ).
        lo_alv->get_columns( )->set_optimize( abap_true ).
        lo_alv->get_display_settings( )->set_list_header( 'Material Summary' ).
        lo_alv->get_columns( )->get_column( 'STOCK' )->set_quantity_column( 'MEINS' ).
        lo_alv->get_columns( )->get_column( 'VALUE' )->set_currency_column( 'WAERS' ).
        lo_alv->display( ).
      CATCH cx_salv_error INTO DATA(lx_msg).
        MESSAGE lx_msg->get_text( ) TYPE 'I'.
    ENDTRY.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA(lo_data) = NEW lcl_data(
    iv_werks = p_werks
    it_budat = s_budat[]
    it_matnr = s_matnr[]
    it_bwart = s_bwart[] ).

  DATA(lo_report) = NEW lcl_report( lo_data ).
  DATA(lt_detail) = lo_report->build_detail( ).

  IF lt_detail IS INITIAL.
    MESSAGE 'No goods movements found for your selection.' TYPE 'I'.
    RETURN.
  ENDIF.

  DATA(lo_alv) = NEW lcl_alv( ).
  IF p_det = abap_true.
    lo_alv->show_detail( lt_detail ).
  ELSE.
    lo_alv->show_summary( lo_report->build_summary( lt_detail ) ).
  ENDIF.
