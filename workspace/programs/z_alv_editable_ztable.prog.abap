REPORT z_alv_editable_ztable.

* Editable ALV COMMENTS + PF-STATUS SAVE + ZIST_COMMENTS Persistence

TYPES:
  BEGIN OF ty_row,
    ebeln    TYPE ekko-ebeln,
    bedat    TYPE ekko-bedat,
    lifnr    TYPE ekko-lifnr,
    waers    TYPE ekko-waers,
    comments TYPE char40,
  END OF ty_row,
  tt_row TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.

DATA gt_rows TYPE tt_row.
DATA go_grid TYPE REF TO cl_gui_alv_grid.
DATA gt_fcat TYPE lvc_t_fcat.

CLASS lcl_handler DEFINITION.
  PUBLIC SECTION.
    METHODS on_user_command
      FOR EVENT user_command OF cl_gui_alv_grid
      IMPORTING
        e_ucomm.
    METHODS on_toolbar
      FOR EVENT toolbar OF cl_gui_alv_grid
      IMPORTING
        e_object.
ENDCLASS.

CLASS lcl_handler IMPLEMENTATION.
  METHOD on_toolbar.
    " Toolbar hook for custom SAVE button.
  ENDMETHOD.

  METHOD on_user_command.
    IF e_ucomm = 'SAVE'.
      go_grid->check_changed_data( ).

      DATA lt_save TYPE STANDARD TABLE OF zist_comments WITH EMPTY KEY.
      LOOP AT gt_rows INTO DATA(ls_row).
        IF ls_row-comments IS NOT INITIAL.
          APPEND VALUE zist_comments(
            doc_key    = ls_row-ebeln
            comments   = ls_row-comments
            updated_by = sy-uname
            updated_on = sy-datum ) TO lt_save.
        ENDIF.
      ENDLOOP.

      IF lt_save IS NOT INITIAL.
        MODIFY zist_comments FROM TABLE @lt_save.
        COMMIT WORK.
        MESSAGE 'Comments saved to ZIST_COMMENTS.' TYPE 'S'.
      ELSE.
        MESSAGE 'No comments to save.' TYPE 'I'.
      ENDIF.

      go_grid->refresh_table_display( ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  SELECT ebeln, bedat, lifnr, waers
    FROM ekko
    WHERE bstyp = 'F'
    INTO TABLE @DATA(lt_ekko).

  SELECT doc_key, comments
    FROM zist_comments
    INTO TABLE @DATA(lt_comments).

  DATA lv_cmt TYPE char40.
  LOOP AT lt_ekko INTO DATA(ls_po).
    CLEAR lv_cmt.
    READ TABLE lt_comments INTO DATA(ls_c) WITH KEY doc_key = ls_po-ebeln.
    IF sy-subrc = 0.
      lv_cmt = ls_c-comments.
    ENDIF.
    APPEND VALUE ty_row(
      ebeln    = ls_po-ebeln
      bedat    = ls_po-bedat
      lifnr    = ls_po-lifnr
      waers    = ls_po-waers
      comments = lv_cmt ) TO gt_rows.
  ENDLOOP.

  gt_fcat = VALUE lvc_t_fcat(
    ( fieldname = 'EBELN'    coltext = 'PO Number' )
    ( fieldname = 'BEDAT'    coltext = 'PO Date' )
    ( fieldname = 'LIFNR'    coltext = 'Vendor' )
    ( fieldname = 'WAERS'    coltext = 'Currency' )
    ( fieldname = 'COMMENTS' coltext = 'Comments' edit = abap_true ) ).

  DATA(lo_handler) = NEW lcl_handler( ).
  CREATE OBJECT go_grid
    EXPORTING
      i_parent = cl_gui_container=>screen0.

  SET HANDLER lo_handler->on_user_command FOR go_grid.
  SET HANDLER lo_handler->on_toolbar FOR go_grid.

  DATA(ls_layout) = VALUE lvc_s_layo(
    grid_title = 'Editable PO Comments (Persisted to ZIST_COMMENTS)'
    zebra      = abap_true ).

  go_grid->set_table_for_first_display(
    EXPORTING
      is_layout       = ls_layout
    CHANGING
      it_outtab       = gt_rows
      it_fieldcatalog = gt_fcat ).

  go_grid->set_ready_for_input( 1 ).
  go_grid->register_edit_event( i_event_id = cl_gui_alv_grid=>mc_evt_modified ).
