CLASS cx_sy_range_out_of_bounds DEFINITION PUBLIC INHERITING FROM cx_dynamic_check CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING textid   TYPE any OPTIONAL
                previous TYPE REF TO cx_root OPTIONAL.
ENDCLASS.

CLASS cx_sy_range_out_of_bounds IMPLEMENTATION.
  METHOD constructor.
    super->constructor( textid = textid previous = previous ).
    IF me->mv_text IS INITIAL.
      me->mv_text = 'System Exception for Invalid Offset or Length'.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

