CLASS zcl_card_demo DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES zif_pay_demo.

  PRIVATE SECTION.
    CONSTANTS gc_method TYPE string VALUE 'Card'.
ENDCLASS.

CLASS zcl_card_demo IMPLEMENTATION.
  METHOD zif_pay_demo~pay.
    rv_message = |Paid { iv_amount } using { gc_method }.|.
  ENDMETHOD.

  METHOD zif_pay_demo~get_method.
    rv_method = gc_method.
  ENDMETHOD.
ENDCLASS.
