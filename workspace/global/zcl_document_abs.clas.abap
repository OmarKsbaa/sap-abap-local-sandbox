CLASS zcl_document_abs DEFINITION
  PUBLIC
  ABSTRACT
  CREATE PUBLIC.

  PUBLIC SECTION.
    METHODS constructor
      IMPORTING
        iv_doc_no TYPE string.

    METHODS get_doc_no
      RETURNING
        VALUE(rv_no) TYPE string.

    METHODS get_summary ABSTRACT
      RETURNING
        VALUE(rv_text) TYPE string.

  PROTECTED SECTION.
    DATA mv_doc_no TYPE string.
ENDCLASS.

CLASS zcl_document_abs IMPLEMENTATION.
  METHOD constructor.
    mv_doc_no = iv_doc_no.
  ENDMETHOD.

  METHOD get_doc_no.
    rv_no = mv_doc_no.
  ENDMETHOD.
ENDCLASS.
