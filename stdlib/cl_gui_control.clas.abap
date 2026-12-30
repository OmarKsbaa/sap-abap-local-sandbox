CLASS cl_gui_control DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    DATA mv_visible TYPE abap_bool VALUE abap_true.
    DATA mv_alive TYPE i VALUE 1.

    METHODS free.
    METHODS is_alive
      RETURNING VALUE(state) TYPE i.
    METHODS set_visible
      IMPORTING visible TYPE csequence OPTIONAL.
ENDCLASS.

CLASS cl_gui_control IMPLEMENTATION.
  METHOD free.
    mv_alive = 0.
  ENDMETHOD.
  METHOD is_alive.
    state = mv_alive.
  ENDMETHOD.
  METHOD set_visible.
    IF visible = '0' OR visible = space.
      mv_visible = abap_false.
    ELSE.
      mv_visible = abap_true.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

