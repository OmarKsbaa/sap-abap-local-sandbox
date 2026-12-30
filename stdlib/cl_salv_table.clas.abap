CLASS cl_salv_table DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    DATA mo_columns TYPE REF TO cl_salv_columns_table.
    DATA mo_functions TYPE REF TO cl_salv_functions_list.
    DATA mo_display TYPE REF TO cl_salv_display_settings.
    DATA mo_sorts TYPE REF TO cl_salv_sorts.
    DATA mo_filters TYPE REF TO cl_salv_filters.
    DATA mo_aggregations TYPE REF TO cl_salv_aggregations.
    DATA mo_events TYPE REF TO cl_salv_events_table.
    DATA mo_selections TYPE REF TO cl_salv_selections.
    DATA mo_container TYPE REF TO cl_gui_container.
    DATA mv_container_name TYPE string.
    DATA mv_list_display TYPE abap_bool.
    DATA mv_popup TYPE abap_bool.
    DATA mv_start_column TYPE i.
    DATA mv_end_column TYPE i.
    DATA mv_start_line TYPE i.
    DATA mv_end_line TYPE i.
    DATA mv_pfstatus TYPE string.
    DATA mv_pfstatus_report TYPE string.

    CLASS-METHODS factory
      IMPORTING list_display   TYPE abap_bool DEFAULT if_salv_c_bool_sap=>false
                r_container    TYPE REF TO cl_gui_container OPTIONAL
                container_name TYPE csequence OPTIONAL
      EXPORTING r_salv_table   TYPE REF TO cl_salv_table
      CHANGING  t_table        TYPE STANDARD TABLE
      RAISING cx_salv_msg.

    METHODS constructor.
    METHODS get_columns
      RETURNING VALUE(value) TYPE REF TO cl_salv_columns_table.
    METHODS get_functions
      RETURNING VALUE(value) TYPE REF TO cl_salv_functions_list.
    METHODS get_display_settings
      RETURNING VALUE(value) TYPE REF TO cl_salv_display_settings.
    METHODS get_sorts
      RETURNING VALUE(value) TYPE REF TO cl_salv_sorts.
    METHODS get_filters
      RETURNING VALUE(value) TYPE REF TO cl_salv_filters.
    METHODS get_aggregations
      RETURNING VALUE(value) TYPE REF TO cl_salv_aggregations.
    METHODS get_events
      RETURNING VALUE(value) TYPE REF TO cl_salv_events_table.
    METHODS get_selections
      RETURNING VALUE(value) TYPE REF TO cl_salv_selections.
    METHODS set_screen_popup
      IMPORTING start_column TYPE i DEFAULT 1
                end_column   TYPE i DEFAULT 120
                start_line   TYPE i DEFAULT 1
                end_line     TYPE i DEFAULT 20.
    METHODS set_screen_status
      IMPORTING pfstatus      TYPE csequence
                report        TYPE csequence OPTIONAL
                set_functions TYPE i OPTIONAL.
    METHODS refresh
      IMPORTING s_stable     TYPE any OPTIONAL
                refresh_mode TYPE i OPTIONAL.
    METHODS display.
    METHODS close_screen.
ENDCLASS.

CLASS cl_salv_table IMPLEMENTATION.
  METHOD factory.
    CREATE OBJECT r_salv_table.
    r_salv_table->mv_list_display = list_display.
    r_salv_table->mo_container = r_container.
    r_salv_table->mv_container_name = container_name.
  ENDMETHOD.

  METHOD constructor.
    CREATE OBJECT mo_columns.
    CREATE OBJECT mo_functions.
    CREATE OBJECT mo_display.
    CREATE OBJECT mo_sorts.
    CREATE OBJECT mo_filters.
    CREATE OBJECT mo_aggregations.
    CREATE OBJECT mo_events.
    CREATE OBJECT mo_selections.
  ENDMETHOD.

  METHOD get_columns.
    value = mo_columns.
  ENDMETHOD.

  METHOD get_functions.
    value = mo_functions.
  ENDMETHOD.

  METHOD get_display_settings.
    value = mo_display.
  ENDMETHOD.

  METHOD get_sorts.
    value = mo_sorts.
  ENDMETHOD.

  METHOD get_filters.
    value = mo_filters.
  ENDMETHOD.

  METHOD get_aggregations.
    value = mo_aggregations.
  ENDMETHOD.

  METHOD get_events.
    value = mo_events.
  ENDMETHOD.

  METHOD get_selections.
    value = mo_selections.
  ENDMETHOD.

  METHOD set_screen_popup.
    mv_popup = abap_true.
    mv_start_column = start_column.
    mv_end_column = end_column.
    mv_start_line = start_line.
    mv_end_line = end_line.
  ENDMETHOD.

  METHOD set_screen_status.
    mv_pfstatus = pfstatus.
    mv_pfstatus_report = report.
  ENDMETHOD.

  METHOD refresh.
    RETURN.
  ENDMETHOD.

  METHOD display.
    RETURN.
  ENDMETHOD.

  METHOD close_screen.
    RETURN.
  ENDMETHOD.
ENDCLASS.

