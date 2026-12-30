CLASS cx_root DEFINITION PUBLIC ABSTRACT CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_message.
    ALIASES get_text FOR if_message~get_text.
    ALIASES get_longtext FOR if_message~get_longtext.

    DATA textid TYPE string READ-ONLY.
    DATA previous TYPE REF TO cx_root READ-ONLY.
    DATA is_resumable TYPE abap_bool READ-ONLY.
    DATA mv_text TYPE string.

    METHODS constructor
      IMPORTING textid   TYPE any OPTIONAL
                previous TYPE REF TO cx_root OPTIONAL.

    METHODS get_source_position
      EXPORTING program_name TYPE string
                include_name TYPE string
                source_line  TYPE i.
ENDCLASS.

CLASS cx_root IMPLEMENTATION.
  METHOD constructor.
    IF textid IS SUPPLIED.
      me->textid = textid.
      me->mv_text = textid.
    ENDIF.
    me->previous = previous.
  ENDMETHOD.

  METHOD if_message~get_text.
    IF me->mv_text IS NOT INITIAL.
      result = me->mv_text.
    ELSEIF me->textid IS NOT INITIAL.
      result = me->textid.
    ELSE.
      result = 'Exception occurred'.
    ENDIF.
  ENDMETHOD.

  METHOD if_message~get_longtext.
    result = me->get_text( ).
  ENDMETHOD.

  METHOD get_source_position.
    program_name = sy-repid.
    include_name = sy-repid.
    source_line = 0.
  ENDMETHOD.
ENDCLASS.

