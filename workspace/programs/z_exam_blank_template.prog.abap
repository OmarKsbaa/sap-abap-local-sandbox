REPORT z_exam_blank_template.

* Clean 4-Class OOP Exam Skeleton
* Press F8 after implementing LCL_DATA, LCL_REPORT, and LCL_ALV.

TABLES: ekko.

TYPES:
  BEGIN OF ty_output,
    ebeln TYPE ekko-ebeln,
    bedat TYPE ekko-bedat,
    lifnr TYPE ekko-lifnr,
    waers TYPE ekko-waers,
    total TYPE ekpo-netwr,
  END OF ty_output,
  tt_output TYPE STANDARD TABLE OF ty_output WITH EMPTY KEY.

SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.
  SELECT-OPTIONS: s_ebeln FOR ekko-ebeln.
SELECTION-SCREEN END OF BLOCK b1.

INTERFACE lif_rule.
  METHODS calculate
    IMPORTING
      iv_amount        TYPE ekpo-netwr
    RETURNING
      VALUE(rv_result) TYPE ekpo-netwr.
ENDINTERFACE.

CLASS lcl_data DEFINITION.
  PUBLIC SECTION.
    METHODS constructor.
    METHODS get_output
      RETURNING
        VALUE(rt_data) TYPE tt_output.
  PRIVATE SECTION.
    DATA mt_data TYPE tt_output.
ENDCLASS.

CLASS lcl_data IMPLEMENTATION.
  METHOD constructor.
    " TODO: Select data using modern Open SQL and @ host variables.
  ENDMETHOD.

  METHOD get_output.
    rt_data = mt_data.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_report DEFINITION.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING
        io_data TYPE REF TO lcl_data.
    METHODS build
      RETURNING
        VALUE(rt_output) TYPE tt_output.
  PRIVATE SECTION.
    DATA mo_data TYPE REF TO lcl_data.
ENDCLASS.

CLASS lcl_report IMPLEMENTATION.
  METHOD constructor.
    mo_data = io_data.
  ENDMETHOD.

  METHOD build.
    " TODO: Apply business rules using LIF_RULE polymorphism.
    rt_output = mo_data->get_output( ).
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
        lo_alv->get_display_settings( )->set_list_header( 'Exam Report' ).
        lo_alv->display( ).
      CATCH cx_salv_msg INTO DATA(lx_msg).
        MESSAGE lx_msg->get_text( ) TYPE 'I'.
    ENDTRY.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA(lo_data)   = NEW lcl_data( ).
  DATA(lo_report) = NEW lcl_report( lo_data ).
  DATA(lt_result) = lo_report->build( ).

  IF lt_result IS INITIAL.
    MESSAGE 'No data found for your selection.' TYPE 'I'.
    RETURN.
  ENDIF.

  DATA(lo_alv) = NEW lcl_alv( ).
  lo_alv->show( lt_result ).
