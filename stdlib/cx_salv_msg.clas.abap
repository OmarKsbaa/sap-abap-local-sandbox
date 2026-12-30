CLASS cx_salv_msg DEFINITION PUBLIC INHERITING FROM cx_salv_error CREATE PUBLIC.
  PUBLIC SECTION.
    DATA msgid TYPE c LENGTH 20.
    DATA msgno TYPE n LENGTH 3.
    DATA msgty TYPE c LENGTH 1.
    DATA msgv1 TYPE c LENGTH 50.
    DATA msgv2 TYPE c LENGTH 50.
    DATA msgv3 TYPE c LENGTH 50.
    DATA msgv4 TYPE c LENGTH 50.

    METHODS constructor
      IMPORTING textid   TYPE any OPTIONAL
                previous TYPE REF TO cx_root OPTIONAL
                msgid    TYPE csequence OPTIONAL
                msgno    TYPE any OPTIONAL
                msgty    TYPE csequence OPTIONAL
                msgv1    TYPE csequence OPTIONAL
                msgv2    TYPE csequence OPTIONAL
                msgv3    TYPE csequence OPTIONAL
                msgv4    TYPE csequence OPTIONAL.
ENDCLASS.

CLASS cx_salv_msg IMPLEMENTATION.
  METHOD constructor.
    super->constructor( textid = textid previous = previous ).
    me->msgid = msgid.
    me->msgno = msgno.
    me->msgty = msgty.
    me->msgv1 = msgv1.
    me->msgv2 = msgv2.
    me->msgv3 = msgv3.
    me->msgv4 = msgv4.
  ENDMETHOD.
ENDCLASS.

