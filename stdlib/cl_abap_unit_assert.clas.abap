CLASS cl_abap_unit_assert DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    CONSTANTS quit_no TYPE i VALUE 0.
    CONSTANTS quit_method TYPE i VALUE 1.
    CONSTANTS quit_class TYPE i VALUE 2.
    CONSTANTS level_tolerable TYPE i VALUE 0.
    CONSTANTS level_critical TYPE i VALUE 1.
    CONSTANTS level_fatal TYPE i VALUE 2.

    CLASS-METHODS assert_equals
      IMPORTING act   TYPE any
                exp   TYPE any
                msg   TYPE csequence OPTIONAL
                level TYPE i DEFAULT level_critical
                quit  TYPE i DEFAULT quit_method
                tol   TYPE f OPTIONAL.

    CLASS-METHODS assert_differs
      IMPORTING act   TYPE any
                exp   TYPE any
                msg   TYPE csequence OPTIONAL
                level TYPE i DEFAULT level_critical
                quit  TYPE i DEFAULT quit_method.

    CLASS-METHODS assert_true
      IMPORTING act   TYPE abap_bool
                msg   TYPE csequence OPTIONAL
                level TYPE i DEFAULT level_critical
                quit  TYPE i DEFAULT quit_method.

    CLASS-METHODS assert_false
      IMPORTING act   TYPE abap_bool
                msg   TYPE csequence OPTIONAL
                level TYPE i DEFAULT level_critical
                quit  TYPE i DEFAULT quit_method.

    CLASS-METHODS assert_initial
      IMPORTING act   TYPE any
                msg   TYPE csequence OPTIONAL
                level TYPE i DEFAULT level_critical
                quit  TYPE i DEFAULT quit_method.

    CLASS-METHODS assert_not_initial
      IMPORTING act   TYPE any
                msg   TYPE csequence OPTIONAL
                level TYPE i DEFAULT level_critical
                quit  TYPE i DEFAULT quit_method.

    CLASS-METHODS assert_bound
      IMPORTING act   TYPE any
                msg   TYPE csequence OPTIONAL
                level TYPE i DEFAULT level_critical
                quit  TYPE i DEFAULT quit_method.

    CLASS-METHODS assert_not_bound
      IMPORTING act   TYPE any
                msg   TYPE csequence OPTIONAL
                level TYPE i DEFAULT level_critical
                quit  TYPE i DEFAULT quit_method.

    CLASS-METHODS assert_subrc
      IMPORTING exp   TYPE i DEFAULT 0
                act   TYPE i DEFAULT sy-subrc
                msg   TYPE csequence OPTIONAL
                level TYPE i DEFAULT level_critical
                quit  TYPE i DEFAULT quit_method.

    CLASS-METHODS fail
      IMPORTING msg    TYPE csequence OPTIONAL
                level  TYPE i DEFAULT level_critical
                quit   TYPE i DEFAULT quit_method
                detail TYPE csequence OPTIONAL.
ENDCLASS.

CLASS cl_abap_unit_assert IMPLEMENTATION.
  METHOD assert_equals.
    IF act <> exp.
      WRITE: / 'ASSERT_EQUALS FAILED:', msg.
    ENDIF.
  ENDMETHOD.

  METHOD assert_differs.
    IF act = exp.
      WRITE: / 'ASSERT_DIFFERS FAILED:', msg.
    ENDIF.
  ENDMETHOD.

  METHOD assert_true.
    IF act <> abap_true.
      WRITE: / 'ASSERT_TRUE FAILED:', msg.
    ENDIF.
  ENDMETHOD.

  METHOD assert_false.
    IF act <> abap_false.
      WRITE: / 'ASSERT_FALSE FAILED:', msg.
    ENDIF.
  ENDMETHOD.

  METHOD assert_initial.
    IF act IS NOT INITIAL.
      WRITE: / 'ASSERT_INITIAL FAILED:', msg.
    ENDIF.
  ENDMETHOD.

  METHOD assert_not_initial.
    IF act IS INITIAL.
      WRITE: / 'ASSERT_NOT_INITIAL FAILED:', msg.
    ENDIF.
  ENDMETHOD.

  METHOD assert_bound.
    IF act IS NOT BOUND.
      WRITE: / 'ASSERT_BOUND FAILED:', msg.
    ENDIF.
  ENDMETHOD.

  METHOD assert_not_bound.
    IF act IS BOUND.
      WRITE: / 'ASSERT_NOT_BOUND FAILED:', msg.
    ENDIF.
  ENDMETHOD.

  METHOD assert_subrc.
    IF act <> exp.
      WRITE: / 'ASSERT_SUBRC FAILED:', msg.
    ENDIF.
  ENDMETHOD.

  METHOD fail.
    WRITE: / 'ASSERT FAIL:', msg.
  ENDMETHOD.
ENDCLASS.

