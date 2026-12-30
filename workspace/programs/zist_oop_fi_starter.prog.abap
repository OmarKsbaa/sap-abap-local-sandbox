REPORT zist_oop_fi_starter.

* FSD 2 Starter: Accounting Document Report + Adobe Form
* TODO: Implement LIF_LINE, LCL_DEBIT_LINE, LCL_CREDIT_LINE, LCL_DATA, LCL_REPORT, LCL_ALV, LCL_FORM.

TABLES: bkpf.

SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.
  PARAMETERS:     p_bukrs TYPE bkpf-bukrs OBLIGATORY DEFAULT '3310',
                  p_gjahr TYPE bkpf-gjahr OBLIGATORY DEFAULT '2022'.
  SELECT-OPTIONS: s_budat FOR bkpf-budat DEFAULT '20220101' TO '20221231',
                  s_belnr FOR bkpf-belnr,
                  s_blart FOR bkpf-blart.
  PARAMETERS:     p_open  AS CHECKBOX DEFAULT 'X',
                  p_alv   AS CHECKBOX DEFAULT 'X',
                  p_form  AS CHECKBOX DEFAULT ''.
SELECTION-SCREEN END OF BLOCK b1.

INTERFACE lif_line.
  METHODS get_signed_amount
    RETURNING
      VALUE(rv_amount) TYPE bseg-dmbtr.
ENDINTERFACE.

START-OF-SELECTION.
  IF p_alv = abap_false AND p_form = abap_false.
    MESSAGE 'Select ALV, form or both.' TYPE 'E'.
    RETURN.
  ENDIF.

  MESSAGE 'Complete the TODO sections in zist_oop_fi_starter.' TYPE 'I'.
