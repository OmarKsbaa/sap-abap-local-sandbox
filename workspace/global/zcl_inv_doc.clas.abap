CLASS zcl_inv_doc DEFINITION
  PUBLIC
  INHERITING FROM zcl_document_abs
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    DATA mv_amount TYPE p LENGTH 13 DECIMALS 2.

    METHODS constructor
      IMPORTING
        iv_doc_no TYPE string
        iv_amount TYPE p.

    METHODS get_summary REDEFINITION.
ENDCLASS.

CLASS zcl_inv_doc IMPLEMENTATION.
  METHOD constructor.
    super->constructor( iv_doc_no ).
    mv_amount = iv_amount.
  ENDMETHOD.

  METHOD get_summary.
    rv_text = |Invoice { mv_doc_no }: Amount = { mv_amount }|.
  ENDMETHOD.
ENDCLASS.
