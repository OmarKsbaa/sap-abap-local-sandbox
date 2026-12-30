CLASS cl_gui_alv_grid DEFINITION PUBLIC INHERITING FROM cl_gui_control CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_s_roid,
             row_id     TYPE i,
             sub_row_id TYPE i,
           END OF ty_s_roid,
           ty_t_roid TYPE STANDARD TABLE OF ty_s_roid WITH EMPTY KEY,
           ty_t_rows TYPE STANDARD TABLE OF lvc_s_row WITH EMPTY KEY.

    CONSTANTS mc_evt_enter TYPE i VALUE 19.
    CONSTANTS mc_evt_modified TYPE i VALUE 18.
    CONSTANTS mc_fc_print TYPE c LENGTH 70 VALUE '&PRINT_BACK'.
    CONSTANTS mc_fc_info TYPE c LENGTH 70 VALUE '&INFO'.
    CONSTANTS mc_fc_excl_all TYPE c LENGTH 70 VALUE '&ALL'.
    CONSTANTS mc_fc_refresh TYPE c LENGTH 70 VALUE '&REFRESH'.
    CONSTANTS mc_fc_check TYPE c LENGTH 70 VALUE '&CHECK'.
    CONSTANTS mc_fc_loc_insert_row TYPE c LENGTH 70 VALUE '&LOCAL&INSERT_ROW'.
    CONSTANTS mc_fc_loc_delete_row TYPE c LENGTH 70 VALUE '&LOCAL&DELETE_ROW'.
    CONSTANTS mc_fc_loc_append_row TYPE c LENGTH 70 VALUE '&LOCAL&APPEND_ROW'.
    CONSTANTS mc_fc_loc_copy_row TYPE c LENGTH 70 VALUE '&LOCAL&COPY_ROW'.
    CONSTANTS mc_fc_loc_cut TYPE c LENGTH 70 VALUE '&LOCAL&CUT'.
    CONSTANTS mc_fc_loc_copy TYPE c LENGTH 70 VALUE '&LOCAL&COPY'.
    CONSTANTS mc_fc_loc_paste TYPE c LENGTH 70 VALUE '&LOCAL&PASTE'.

    DATA mo_parent TYPE REF TO cl_gui_container.
    DATA mv_ready_for_input TYPE i VALUE 1.
    DATA mv_edit_event TYPE i.
    DATA mv_structure_name TYPE string.
    DATA mt_selected_rows TYPE ty_t_rows.

    EVENTS double_click
      EXPORTING
        VALUE(e_row)     TYPE lvc_s_row
        VALUE(e_column)  TYPE lvc_s_col
        VALUE(es_row_no) TYPE ty_s_roid.

    EVENTS hotspot_click
      EXPORTING
        VALUE(e_row_id)    TYPE lvc_s_row
        VALUE(e_column_id) TYPE lvc_s_col
        VALUE(es_row_no)   TYPE ty_s_roid.

    EVENTS user_command
      EXPORTING
        VALUE(e_ucomm) TYPE sy-ucomm.

    EVENTS toolbar
      EXPORTING
        VALUE(e_object)      TYPE REF TO cl_alv_event_toolbar_set
        VALUE(e_interactive) TYPE c.

    EVENTS data_changed
      EXPORTING
        VALUE(er_data_changed) TYPE REF TO cl_alv_changed_data_protocol
        VALUE(e_onf4)          TYPE c
        VALUE(e_onf4_before)   TYPE c
        VALUE(e_onf4_after)    TYPE c
        VALUE(e_ucomm)         TYPE sy-ucomm.

    METHODS constructor
      IMPORTING i_parent      TYPE REF TO cl_gui_container OPTIONAL
                i_appl_events TYPE c OPTIONAL.

    METHODS set_table_for_first_display
      IMPORTING i_structure_name     TYPE any OPTIONAL
                is_variant           TYPE any OPTIONAL
                i_save               TYPE c OPTIONAL
                i_default            TYPE c DEFAULT 'X'
                is_layout            TYPE any OPTIONAL
                is_print             TYPE any OPTIONAL
                it_toolbar_excluding TYPE any OPTIONAL
      CHANGING  it_outtab            TYPE STANDARD TABLE
                it_fieldcatalog      TYPE any OPTIONAL
                it_sort              TYPE any OPTIONAL
                it_filter            TYPE any OPTIONAL.

    METHODS refresh_table_display
      IMPORTING is_stable      TYPE any OPTIONAL
                i_soft_refresh TYPE c OPTIONAL.

    METHODS check_changed_data
      EXPORTING e_valid   TYPE abap_bool
      CHANGING  c_refresh TYPE c OPTIONAL.

    METHODS set_ready_for_input
      IMPORTING i_ready_for_input TYPE i DEFAULT 1.

    METHODS is_ready_for_input
      RETURNING VALUE(rv_ready) TYPE i.

    METHODS register_edit_event
      IMPORTING i_event_id TYPE i.

    METHODS get_selected_rows
      EXPORTING et_index_rows TYPE any
                et_row_no     TYPE any.

    METHODS set_frontend_fieldcatalog
      IMPORTING it_fieldcatalog TYPE any.

    METHODS get_frontend_fieldcatalog
      EXPORTING et_fieldcatalog TYPE any.

    METHODS set_frontend_layout
      IMPORTING is_layout TYPE any.

    METHODS set_toolbar_interactive.

    METHODS raise_double_click
      IMPORTING iv_row TYPE i
                iv_col TYPE csequence.

    METHODS raise_hotspot_click
      IMPORTING iv_row TYPE i
                iv_col TYPE csequence.

    METHODS raise_user_command
      IMPORTING iv_ucomm TYPE csequence.

    METHODS raise_toolbar
      IMPORTING io_toolbar     TYPE REF TO cl_alv_event_toolbar_set
                iv_interactive TYPE c DEFAULT space.

    METHODS raise_data_changed
      IMPORTING io_protocol TYPE REF TO cl_alv_changed_data_protocol
                iv_ucomm    TYPE csequence OPTIONAL.
ENDCLASS.

CLASS cl_gui_alv_grid IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
    mo_parent = i_parent.
  ENDMETHOD.

  METHOD set_table_for_first_display.
    IF i_structure_name IS SUPPLIED.
      mv_structure_name = i_structure_name.
    ENDIF.
  ENDMETHOD.

  METHOD refresh_table_display.
    RETURN.
  ENDMETHOD.

  METHOD check_changed_data.
    e_valid = abap_true.
  ENDMETHOD.

  METHOD set_ready_for_input.
    mv_ready_for_input = i_ready_for_input.
  ENDMETHOD.

  METHOD is_ready_for_input.
    rv_ready = mv_ready_for_input.
  ENDMETHOD.

  METHOD register_edit_event.
    mv_edit_event = i_event_id.
  ENDMETHOD.

  METHOD get_selected_rows.
    RETURN.
  ENDMETHOD.

  METHOD set_frontend_fieldcatalog.
    RETURN.
  ENDMETHOD.

  METHOD get_frontend_fieldcatalog.
    RETURN.
  ENDMETHOD.

  METHOD set_frontend_layout.
    RETURN.
  ENDMETHOD.

  METHOD set_toolbar_interactive.
    RETURN.
  ENDMETHOD.

  METHOD raise_double_click.
    DATA ls_row TYPE lvc_s_row.
    DATA ls_col TYPE lvc_s_col.
    DATA ls_roid TYPE ty_s_roid.
    ls_row-index = iv_row.
    ls_col-fieldname = iv_col.
    ls_roid-row_id = iv_row.
    RAISE EVENT double_click
      EXPORTING
        e_row     = ls_row
        e_column  = ls_col
        es_row_no = ls_roid.
  ENDMETHOD.

  METHOD raise_hotspot_click.
    DATA ls_row TYPE lvc_s_row.
    DATA ls_col TYPE lvc_s_col.
    DATA ls_roid TYPE ty_s_roid.
    ls_row-index = iv_row.
    ls_col-fieldname = iv_col.
    ls_roid-row_id = iv_row.
    RAISE EVENT hotspot_click
      EXPORTING
        e_row_id    = ls_row
        e_column_id = ls_col
        es_row_no   = ls_roid.
  ENDMETHOD.

  METHOD raise_user_command.
    DATA lv_ucomm TYPE sy-ucomm.
    lv_ucomm = iv_ucomm.
    RAISE EVENT user_command
      EXPORTING
        e_ucomm = lv_ucomm.
  ENDMETHOD.

  METHOD raise_toolbar.
    RAISE EVENT toolbar
      EXPORTING
        e_object      = io_toolbar
        e_interactive = iv_interactive.
  ENDMETHOD.

  METHOD raise_data_changed.
    DATA lv_ucomm TYPE sy-ucomm.
    lv_ucomm = iv_ucomm.
    RAISE EVENT data_changed
      EXPORTING
        er_data_changed = io_protocol
        e_onf4          = space
        e_onf4_before   = space
        e_onf4_after    = space
        e_ucomm         = lv_ucomm.
  ENDMETHOD.
ENDCLASS.

