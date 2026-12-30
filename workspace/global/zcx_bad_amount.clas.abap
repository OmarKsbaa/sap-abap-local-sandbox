CLASS zcx_bad_amount DEFINITION
  PUBLIC
  INHERITING FROM cx_static_check
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    DATA mv_reason TYPE string.

    METHODS constructor
      IMPORTING
        iv_reason TYPE string OPTIONAL.

    METHODS get_reason
      RETURNING
        VALUE(rv_text) TYPE string.
ENDCLASS.

CLASS zcx_bad_amount IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
    IF iv_reason IS NOT INITIAL.
      mv_reason = iv_reason.
    ELSE.
      mv_reason = 'Invalid amount specified.'.
    ENDIF.
  ENDMETHOD.

  METHOD get_reason.
    rv_text = mv_reason.
  ENDMETHOD.
ENDCLASS.
