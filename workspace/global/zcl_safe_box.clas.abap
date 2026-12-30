CLASS zcl_safe_box DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC
  GLOBAL FRIENDS zcl_auditor_fr.

  PUBLIC SECTION.
    METHODS constructor
      IMPORTING
        iv_secret TYPE string OPTIONAL.

  PRIVATE SECTION.
    DATA mv_secret TYPE string VALUE 'TOP-SECRET-3310'.
ENDCLASS.

CLASS zcl_safe_box IMPLEMENTATION.
  METHOD constructor.
    IF iv_secret IS NOT INITIAL.
      mv_secret = iv_secret.
    ENDIF.
  ENDMETHOD.
ENDCLASS.
