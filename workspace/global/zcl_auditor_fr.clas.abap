CLASS zcl_auditor_fr DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    CLASS-METHODS read_secret
      IMPORTING
        io_box           TYPE REF TO zcl_safe_box
      RETURNING
        VALUE(rv_secret) TYPE string.
ENDCLASS.

CLASS zcl_auditor_fr IMPLEMENTATION.
  METHOD read_secret.
    rv_secret = io_box->mv_secret.
  ENDMETHOD.
ENDCLASS.
