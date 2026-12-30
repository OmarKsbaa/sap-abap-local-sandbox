REPORT z_alv_double_click_drill.

* Interactive Header (EKKO) -> Double-Click -> Items (EKPO) in Docking ALV
* Also supports modal popup ALV via CL_SALV_TABLE->SET_SCREEN_POPUP.

TYPES:
  BEGIN OF ty_header,
    ebeln TYPE ekko-ebeln,
    bstyp TYPE ekko-bstyp,
    bsart TYPE ekko-bsart,
    bedat TYPE ekko-bedat,
    lifnr TYPE ekko-lifnr,
    waers TYPE ekko-waers,
  END OF ty_header,
  BEGIN OF ty_item,
    ebeln TYPE ekpo-ebeln,
    ebelp TYPE ekpo-ebelp,
    matnr TYPE ekpo-matnr,
    werks TYPE ekpo-werks,
    menge TYPE ekpo-menge,
    meins TYPE ekpo-meins,
    netpr TYPE ekpo-netpr,
    netwr TYPE ekpo-netwr,
  END OF ty_item,
  tt_header TYPE STANDARD TABLE OF ty_header WITH EMPTY KEY,
  tt_item   TYPE STANDARD TABLE OF ty_item WITH EMPTY KEY.

DATA gt_headers TYPE tt_header.
DATA gt_items   TYPE tt_item.
DATA go_grid    TYPE REF TO cl_gui_alv_grid.
DATA go_dock    TYPE REF TO cl_gui_docking_container.
DATA go_item_g  TYPE REF TO cl_gui_alv_grid.

CLASS lcl_events DEFINITION.
  PUBLIC SECTION.
    METHODS on_double_click
      FOR EVENT double_click OF cl_gui_alv_grid
      IMPORTING
        e_row
        e_column.
    METHODS on_user_command
      FOR EVENT user_command OF cl_gui_alv_grid
      IMPORTING
        e_ucomm.
  PRIVATE SECTION.
    DATA mv_selected_ebeln TYPE ekko-ebeln.
    METHODS load_items
      IMPORTING
        iv_ebeln TYPE ekko-ebeln.
ENDCLASS.

CLASS lcl_events IMPLEMENTATION.
  METHOD load_items.
    SELECT ebeln, ebelp, matnr, werks, menge, meins, netpr, netwr
      FROM ekpo
      WHERE ebeln = @iv_ebeln
        AND loekz = ' '
      INTO TABLE @gt_items.
  ENDMETHOD.

  METHOD on_double_click.
    READ TABLE gt_headers INTO DATA(ls_hdr) INDEX e_row-index.
    IF sy-subrc <> 0.
      RETURN.
    ENDIF.

    mv_selected_ebeln = ls_hdr-ebeln.
    load_items( ls_hdr-ebeln ).

    IF go_dock IS INITIAL.
      CREATE OBJECT go_dock
        EXPORTING
          side = 8. " docking bottom
      CREATE OBJECT go_item_g
        EXPORTING
          i_parent = go_dock.
      DATA(ls_layout) = VALUE lvc_s_layo( grid_title = |PO Items for { ls_hdr-ebeln }| ).
      go_item_g->set_table_for_first_display(
        EXPORTING
          is_layout       = ls_layout
        CHANGING
          it_outtab       = gt_items ).
    ELSE.
      go_item_g->refresh_table_display( ).
    ENDIF.
  ENDMETHOD.

  METHOD on_user_command.
    IF e_ucomm = 'POPUP'.
      DATA lv_pop_ebeln TYPE ekko-ebeln.
      IF mv_selected_ebeln IS NOT INITIAL.
        lv_pop_ebeln = mv_selected_ebeln.
      ELSE.
        READ TABLE gt_headers INTO DATA(ls_hdr) INDEX 2.
        IF sy-subrc <> 0.
          RETURN.
        ENDIF.
        lv_pop_ebeln = ls_hdr-ebeln.
      ENDIF.
      load_items( lv_pop_ebeln ).
      DATA(lt_pop) = gt_items.
      TRY.
          DATA lo_popup TYPE REF TO cl_salv_table.
          cl_salv_table=>factory(
            IMPORTING
              r_salv_table = lo_popup
            CHANGING
              t_table      = lt_pop ).
          lo_popup->get_display_settings( )->set_list_header( |Popup Items: { lv_pop_ebeln }| ).
          lo_popup->set_screen_popup(
            start_column = 10
            end_column   = 90
            start_line   = 5
            end_line     = 20 ).
          lo_popup->display( ).
        CATCH cx_salv_msg INTO DATA(lx_msg).
          MESSAGE lx_msg->get_text( ) TYPE 'I'.
      ENDTRY.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  SELECT ebeln, bstyp, bsart, bedat, lifnr, waers
    FROM ekko
    WHERE bstyp = 'F'
    INTO TABLE @gt_headers.

  DATA(lo_events) = NEW lcl_events( ).
  CREATE OBJECT go_grid
    EXPORTING
      i_parent = cl_gui_container=>screen0.

  SET HANDLER lo_events->on_double_click FOR go_grid.
  SET HANDLER lo_events->on_user_command FOR go_grid.

  DATA(ls_hdr_layo) = VALUE lvc_s_layo(
    grid_title = 'Purchase Order Headers (Double-Click Row for Items)'
    zebra      = abap_true ).

  go_grid->set_table_for_first_display(
    EXPORTING
      is_layout = ls_hdr_layo
    CHANGING
      it_outtab = gt_headers ).
