*&---------------------------------------------------------------------*
*& Report ZSTD_DEBUG_FS
*& Debugging & Performance Exercise (Course FS + F5/F6/F7/Watchpoints)
*& Intentional training bugs:
*&   BUG 1 (Logic):       lv_total = sy-index * 10 overwrites instead
*&                        of accumulating (lv_total = lv_total + ...).
*&   BUG 2 (Performance): SELECT SINGLE inside LOOP AT lt_spfli
*&                        (N+1 query problem - check ST05 SQL Trace!).
*&---------------------------------------------------------------------*
REPORT zstd_debug_fs.

DATA: lv_total TYPE i,
      lv_step  TYPE i,
      lv_name  TYPE scarr-carrname.

START-OF-SELECTION.
  " Practice: Set a Breakpoint here OR a Watchpoint on LV_TOTAL > 20
  DO 5 TIMES.
    " Practice F5 (Step Into) vs F6 (Step Over) on PERFORM calc_step
    PERFORM calc_step USING sy-index CHANGING lv_step.
    " BUG 1 (Logic): Overwrites lv_total instead of accumulating!
    lv_total = lv_step.
  ENDDO.
  WRITE: / 'Total:', lv_total.

  " Select flight connections from SPFLI
  SELECT carrid, connid
    FROM spfli
    INTO TABLE @DATA(lt_spfli).

  " BUG 2 (Performance): SELECT SINGLE inside LOOP (N+1 queries!)
  LOOP AT lt_spfli INTO DATA(ls_spfli).
    SELECT SINGLE carrname
      FROM scarr
      WHERE carrid = @ls_spfli-carrid
      INTO @lv_name.
    WRITE: / ls_spfli-carrid, ls_spfli-connid, lv_name.
  ENDLOOP.

*&---------------------------------------------------------------------*
*& Form CALC_STEP
*&---------------------------------------------------------------------*
FORM calc_step USING    iv_index  TYPE i
               CHANGING cv_amount TYPE i.
  " Practice F7 (Return / Step Out) from inside this FORM
  cv_amount = iv_index * 10.
ENDFORM.
