CLASS cx_sy_ref_is_initial DEFINITION PUBLIC INHERITING FROM cx_dynamic_check CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING textid   TYPE any OPTIONAL
                previous TYPE REF TO cx_root OPTIONAL.
ENDCLASS.

CLASS cx_sy_ref_is_initial IMPLEMENTATION.
  METHOD constructor.
    super->constructor( textid = textid previous = previous ).
    IF me->mv_text IS INITIAL.
      me->mv_text = 'System Exception for Dereferencing Initial Reference'.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

