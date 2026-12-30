*&---------------------------------------------------------------------*
*& Report Z_SE24_OOP_RUNNER
*& Demonstrates all 5 Week 7 Day 1 Global OOP patterns in SE24:
*&   1. Interfaces & Polymorphism (ZIF_PAY_DEMO -> Cash & Card)
*&   2. Abstract Class & Inheritance + Redefinition (ZCL_DOCUMENT_ABS -> ZCL_INV_DOC)
*&   3. Global Events & SET HANDLER (ZCL_STOCK_PUB -> ZCL_BUYER_SUB)
*&   4. Friends (ZCL_SAFE_BOX -> ZCL_AUDITOR_FR)
*&   5. Global Exception Class (ZCX_BAD_AMOUNT)
*&---------------------------------------------------------------------*
REPORT z_se24_oop_runner.

START-OF-SELECTION.
  WRITE: / '=== 1. Interfaces & Polymorphism ==='.
  DATA: lo_pay  TYPE REF TO zif_pay_demo,
        lo_cash TYPE REF TO zcl_cash_demo,
        lo_card TYPE REF TO zcl_card_demo.

  CREATE OBJECT lo_cash.
  CREATE OBJECT lo_card.

  lo_pay = lo_cash.
  WRITE: / lo_pay->get_method( ), '->', lo_pay->pay( '125.50' ).

  lo_pay = lo_card.
  WRITE: / lo_pay->get_method( ), '->', lo_pay->pay( '250.00' ).

  WRITE: / ''.
  WRITE: / '=== 2. Abstract Class & Inheritance ==='.
  DATA: lo_doc TYPE REF TO zcl_document_abs,
        lo_inv TYPE REF TO zcl_inv_doc.

  CREATE OBJECT lo_inv
    EXPORTING
      iv_doc_no = 'INV-90001'
      iv_amount = '1499.95'.

  lo_doc = lo_inv.
  WRITE: / 'Doc No:', lo_doc->get_doc_no( ).
  WRITE: / lo_doc->get_summary( ).

  WRITE: / ''.
  WRITE: / '=== 3. Global Events & SET HANDLER ==='.
  DATA: lo_pub TYPE REF TO zcl_stock_pub,
        lo_sub TYPE REF TO zcl_buyer_sub.

  CREATE OBJECT lo_pub.
  CREATE OBJECT lo_sub.
  SET HANDLER lo_sub->on_low_stock FOR lo_pub.

  lo_pub->check_stock( iv_matnr = 'MAT-100' iv_qty = 25 ).
  lo_pub->check_stock( iv_matnr = 'MAT-200' iv_qty = 4 ).
  WRITE: / 'Last Alert:', lo_sub->mv_last_alert.

  WRITE: / ''.
  WRITE: / '=== 4. Friends ==='.
  DATA: lo_box TYPE REF TO zcl_safe_box.
  CREATE OBJECT lo_box.
  WRITE: / 'Auditor read secret:', zcl_auditor_fr=>read_secret( lo_box ).

  WRITE: / ''.
  WRITE: / '=== 5. Global Exception Class ==='.
  DATA: lo_cx TYPE REF TO zcx_bad_amount.
  TRY.
      RAISE EXCEPTION TYPE zcx_bad_amount
        EXPORTING
          iv_reason = 'Amount must be greater than zero.'.
    CATCH zcx_bad_amount INTO lo_cx.
      WRITE: / 'Caught ZCX_BAD_AMOUNT:', lo_cx->get_reason( ).
  ENDTRY.
