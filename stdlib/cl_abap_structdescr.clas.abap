CLASS cl_abap_structdescr DEFINITION PUBLIC INHERITING FROM cl_abap_datadescr CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_comp,
             name     TYPE string,
             type     TYPE REF TO cl_abap_datadescr,
             length   TYPE i,
             decimals TYPE i,
             type_kind TYPE c LENGTH 1,
           END OF ty_comp,
           tt_comps TYPE STANDARD TABLE OF ty_comp WITH EMPTY KEY.

    DATA components TYPE tt_comps READ-ONLY.

    METHODS get_components
      RETURNING VALUE(p_result) TYPE tt_comps.
ENDCLASS.

CLASS cl_abap_structdescr IMPLEMENTATION.
  METHOD get_components.
    p_result = components.
  ENDMETHOD.
ENDCLASS.

