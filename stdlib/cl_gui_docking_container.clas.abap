CLASS cl_gui_docking_container DEFINITION PUBLIC INHERITING FROM cl_gui_container CREATE PUBLIC.
  PUBLIC SECTION.
    CONSTANTS dock_at_left TYPE i VALUE 1.
    CONSTANTS dock_at_right TYPE i VALUE 2.
    CONSTANTS dock_at_top TYPE i VALUE 4.
    CONSTANTS dock_at_bottom TYPE i VALUE 8.

    DATA mv_side TYPE i VALUE 8.
    DATA mv_extension TYPE i VALUE 200.
    DATA mv_ratio TYPE i VALUE 50.

    METHODS constructor
      IMPORTING parent    TYPE REF TO cl_gui_container OPTIONAL
                repid     TYPE any OPTIONAL
                dynnr     TYPE any OPTIONAL
                side      TYPE i DEFAULT dock_at_left
                extension TYPE i DEFAULT 200
                ratio     TYPE i OPTIONAL
                caption   TYPE csequence OPTIONAL.
ENDCLASS.

CLASS cl_gui_docking_container IMPLEMENTATION.
  METHOD constructor.
    DATA lv_type TYPE string.
    CASE side.
      WHEN dock_at_bottom.
        lv_type = 'docking_bottom'.
      WHEN dock_at_right.
        lv_type = 'docking_right'.
      WHEN dock_at_top.
        lv_type = 'docking_top'.
      WHEN OTHERS.
        lv_type = 'docking_left'.
    ENDCASE.
    super->constructor( iv_type = lv_type iv_name = caption ).
    mv_side = side.
    mv_extension = extension.
    IF ratio IS SUPPLIED.
      mv_ratio = ratio.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

