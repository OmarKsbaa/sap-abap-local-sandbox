CLASS cl_demo_output DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS new
      RETURNING VALUE(output) TYPE REF TO cl_demo_output.
    CLASS-METHODS write
      IMPORTING data TYPE any OPTIONAL
                name TYPE csequence OPTIONAL.
    CLASS-METHODS write_data
      IMPORTING value TYPE any
                name  TYPE csequence OPTIONAL.
    CLASS-METHODS write_text
      IMPORTING text TYPE csequence.
    CLASS-METHODS display
      IMPORTING data TYPE any OPTIONAL
                name TYPE csequence OPTIONAL.
    CLASS-METHODS display_data
      IMPORTING value TYPE any
                name  TYPE csequence OPTIONAL.
    CLASS-METHODS display_text
      IMPORTING text TYPE csequence.
    CLASS-METHODS begin_section
      IMPORTING title TYPE csequence OPTIONAL.
    CLASS-METHODS end_section.
    CLASS-METHODS line.

    METHODS write_inst
      IMPORTING data TYPE any OPTIONAL
                name TYPE csequence OPTIONAL
      RETURNING VALUE(output) TYPE REF TO cl_demo_output.
ENDCLASS.

CLASS cl_demo_output IMPLEMENTATION.
  METHOD new.
    CREATE OBJECT output.
  ENDMETHOD.

  METHOD write.
    IF name IS NOT INITIAL.
      WRITE: / name, data.
    ELSEIF data IS SUPPLIED.
      WRITE / data.
    ENDIF.
  ENDMETHOD.

  METHOD write_data.
    IF name IS NOT INITIAL.
      WRITE: / name, value.
    ELSE.
      WRITE / value.
    ENDIF.
  ENDMETHOD.

  METHOD write_text.
    WRITE / text.
  ENDMETHOD.

  METHOD display.
    IF data IS SUPPLIED.
      write( data = data name = name ).
    ENDIF.
  ENDMETHOD.

  METHOD display_data.
    write_data( value = value name = name ).
  ENDMETHOD.

  METHOD display_text.
    write_text( text = text ).
  ENDMETHOD.

  METHOD begin_section.
    IF title IS NOT INITIAL.
      WRITE / title.
    ENDIF.
  ENDMETHOD.

  METHOD end_section.
    RETURN.
  ENDMETHOD.

  METHOD line.
    WRITE / '----------------------------------------'.
  ENDMETHOD.

  METHOD write_inst.
    write( data = data name = name ).
    output = me.
  ENDMETHOD.
ENDCLASS.

