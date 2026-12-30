CLASS cl_gui_custom_container DEFINITION PUBLIC INHERITING FROM cl_gui_container CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING parent         TYPE REF TO cl_gui_container OPTIONAL
                container_name TYPE csequence OPTIONAL
                repid          TYPE any OPTIONAL
                dynnr          TYPE any OPTIONAL.
ENDCLASS.

CLASS cl_gui_custom_container IMPLEMENTATION.
  METHOD constructor.
    super->constructor( iv_type = 'custom' iv_name = container_name ).
  ENDMETHOD.
ENDCLASS.

