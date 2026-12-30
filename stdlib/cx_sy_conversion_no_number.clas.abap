CLASS cx_sy_conversion_no_number DEFINITION PUBLIC INHERITING FROM cx_sy_conversion_error CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING textid   TYPE any OPTIONAL
                previous TYPE REF TO cx_root OPTIONAL.
ENDCLASS.

CLASS cx_sy_conversion_no_number IMPLEMENTATION.
  METHOD constructor.
    super->constructor( textid = textid previous = previous ).
    IF me->mv_text IS INITIAL.
      me->mv_text = 'System Exception for Invalid Number Conversion'.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

