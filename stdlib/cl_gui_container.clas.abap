CLASS cl_gui_container DEFINITION PUBLIC INHERITING FROM cl_gui_control CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-DATA screen0 TYPE REF TO cl_gui_container.
    CLASS-DATA default_screen TYPE REF TO cl_gui_container.

    DATA mv_container_type TYPE string VALUE 'screen0'.
    DATA mv_container_name TYPE string.
    DATA mv_row TYPE i.
    DATA mv_column TYPE i.

    CLASS-METHODS class_constructor.
    METHODS constructor
      IMPORTING iv_type TYPE csequence OPTIONAL
                iv_name TYPE csequence OPTIONAL.
ENDCLASS.

CLASS cl_gui_container IMPLEMENTATION.
  METHOD class_constructor.
    CREATE OBJECT screen0 EXPORTING iv_type = 'screen0' iv_name = 'SCREEN0'.
    default_screen = screen0.
  ENDMETHOD.

  METHOD constructor.
    super->constructor( ).
    IF iv_type IS NOT INITIAL.
      mv_container_type = iv_type.
    ENDIF.
    mv_container_name = iv_name.
  ENDMETHOD.
ENDCLASS.

