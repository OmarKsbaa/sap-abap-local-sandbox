CLASS cx_salv_wrong_call DEFINITION PUBLIC INHERITING FROM cx_salv_error CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS constructor
      IMPORTING textid   TYPE any OPTIONAL
                previous TYPE REF TO cx_root OPTIONAL.
ENDCLASS.

CLASS cx_salv_wrong_call IMPLEMENTATION.
  METHOD constructor.
    super->constructor( textid = textid previous = previous ).
  ENDMETHOD.
ENDCLASS.

