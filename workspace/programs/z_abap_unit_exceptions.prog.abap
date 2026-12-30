REPORT z_abap_unit_exceptions.

* Custom Exception (CX_STATIC_CHECK) + TRY/CATCH + ABAP Unit (FOR TESTING)

CLASS lcx_bad_qty DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    DATA mv_qty TYPE i READ-ONLY.
    METHODS constructor
      IMPORTING
        iv_qty TYPE i.
ENDCLASS.

CLASS lcx_bad_qty IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
    mv_qty = iv_qty.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_calc DEFINITION.
  PUBLIC SECTION.
    METHODS calc_total
      IMPORTING
        iv_qty          TYPE i
        iv_price        TYPE dmbtr
      RETURNING
        VALUE(rv_total) TYPE dmbtr
      RAISING
        lcx_bad_qty.
ENDCLASS.

CLASS lcl_calc IMPLEMENTATION.
  METHOD calc_total.
    IF iv_qty <= 0.
      RAISE EXCEPTION NEW lcx_bad_qty( iv_qty = iv_qty ).
    ENDIF.
    rv_total = iv_qty * iv_price.
  ENDMETHOD.
ENDCLASS.

CLASS ltcl_calc DEFINITION FOR TESTING
  DURATION SHORT
  RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    DATA mo_cut TYPE REF TO lcl_calc.
    METHODS setup.
    METHODS test_valid_total FOR TESTING.
    METHODS test_zero_qty_raises FOR TESTING.
ENDCLASS.

CLASS ltcl_calc IMPLEMENTATION.
  METHOD setup.
    mo_cut = NEW lcl_calc( ).
  ENDMETHOD.

  METHOD test_valid_total.
    TRY.
        DATA(lv_res) = mo_cut->calc_total( iv_qty = 4 iv_price = '25.50' ).
        cl_abap_unit_assert=>assert_equals(
          act = lv_res
          exp = CONV dmbtr( '102.00' )
          msg = 'Expected 4 * 25.50 = 102.00' ).
      CATCH lcx_bad_qty.
        cl_abap_unit_assert=>fail( msg = 'Unexpected lcx_bad_qty exception' ).
    ENDTRY.
  ENDMETHOD.

  METHOD test_zero_qty_raises.
    DATA lv_raised TYPE abap_bool VALUE abap_false.
    TRY.
        mo_cut->calc_total( iv_qty = 0 iv_price = '10.00' ).
      CATCH lcx_bad_qty.
        lv_raised = abap_true.
    ENDTRY.
    cl_abap_unit_assert=>assert_equals(
      act = lv_raised
      exp = abap_true
      msg = 'Expected lcx_bad_qty when qty <= 0' ).
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA(lo_calc) = NEW lcl_calc( ).
  TRY.
      DATA(lv_ok) = lo_calc->calc_total( iv_qty = 5 iv_price = '100.00' ).
      WRITE: / |Valid calculation: 5 * 100.00 = { lv_ok }|.

      lo_calc->calc_total( iv_qty = -2 iv_price = '100.00' ).
    CATCH lcx_bad_qty INTO DATA(lx_bad).
      WRITE: / |Caught custom exception lcx_bad_qty for quantity { lx_bad->mv_qty }.|.
  ENDTRY.
