CLASS cx_salv_not_found DEFINITION PUBLIC INHERITING FROM cx_salv_error CREATE PUBLIC.
  PUBLIC SECTION.
    DATA object TYPE string.
    DATA key TYPE string.

    METHODS constructor
      IMPORTING textid   TYPE any OPTIONAL
                previous TYPE REF TO cx_root OPTIONAL
                object   TYPE csequence OPTIONAL
                key      TYPE csequence OPTIONAL.
ENDCLASS.

CLASS cx_salv_not_found IMPLEMENTATION.
  METHOD constructor.
    super->constructor( textid = textid previous = previous ).
    me->object = object.
    me->key = key.
  ENDMETHOD.
ENDCLASS.

