INTERFACE zif_pay_demo
  PUBLIC.

  METHODS pay
    IMPORTING
      iv_amount TYPE dmbtr
    RETURNING
      VALUE(rv_message) TYPE string.

  METHODS get_method
    RETURNING
      VALUE(rv_method) TYPE string.

ENDINTERFACE.
