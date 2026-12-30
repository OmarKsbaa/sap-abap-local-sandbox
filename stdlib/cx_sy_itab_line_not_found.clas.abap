CLASS cx_sy_itab_line_not_found DEFINITION PUBLIC INHERITING FROM cx_sy_itab_error CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING textid   TYPE any OPTIONAL
                previous TYPE REF TO cx_root OPTIONAL.
ENDCLASS.

CLASS cx_sy_itab_line_not_found IMPLEMENTATION.
  METHOD constructor.
    super->constructor( textid = textid previous = previous ).
    IF me->mv_text IS INITIAL.
      me->mv_text = 'System Exception for Missing Table Line'.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

