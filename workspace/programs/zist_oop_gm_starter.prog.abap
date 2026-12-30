REPORT zist_oop_gm_starter.

* FSD 3 Starter: Goods Movement Report
* TODO: Implement LIF_MOVEMENT, LCL_RECEIPT, LCL_REVERSAL, LCL_OPENING, LCL_DATA, LCL_REPORT, LCL_ALV.

TABLES: mkpf, mseg.

SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-001.
  PARAMETERS:     p_werks TYPE mseg-werks OBLIGATORY DEFAULT '3310'.
  SELECT-OPTIONS: s_budat FOR mkpf-budat DEFAULT '20220101' TO '20221231',
                  s_matnr FOR mseg-matnr,
                  s_bwart FOR mseg-bwart.
  PARAMETERS:     p_det   RADIOBUTTON GROUP r1 DEFAULT 'X',
                  p_sum   RADIOBUTTON GROUP r1.
SELECTION-SCREEN END OF BLOCK b1.

INTERFACE lif_movement.
  METHODS get_category
    RETURNING
      VALUE(rv_cat) TYPE string.
  METHODS get_sign
    RETURNING
      VALUE(rv_sign) TYPE i.
  METHODS get_remark
    IMPORTING
      iv_bldat         TYPE mkpf-bldat
      iv_budat         TYPE mkpf-budat
      iv_dmbtr         TYPE mseg-dmbtr
    RETURNING
      VALUE(rv_remark) TYPE string.
ENDINTERFACE.

START-OF-SELECTION.
  MESSAGE 'Complete the TODO sections in zist_oop_gm_starter.' TYPE 'I'.
