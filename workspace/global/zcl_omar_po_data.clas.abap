CLASS zcl_omar_po_data DEFINITION
  PUBLIC
  FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES:
      BEGIN OF ty_item,
        ebeln TYPE ekko-ebeln,
        ebelp TYPE ekpo-ebelp,
        lifnr TYPE ekko-lifnr,
        name1 TYPE lfa1-name1,
        matnr TYPE ekpo-matnr,
        menge TYPE ekpo-menge,
        netpr TYPE ekpo-netpr,
        waers TYPE ekko-waers,
      END OF ty_item,
      tt_items TYPE STANDARD TABLE OF ty_item WITH EMPTY KEY,
      tr_ebeln TYPE RANGE OF ekko-ebeln.

    METHODS constructor
      IMPORTING
        iv_werks TYPE ekpo-werks
        it_ebeln TYPE tr_ebeln OPTIONAL.

    METHODS get_items
      RETURNING
        VALUE(rt_items) TYPE tt_items.

    METHODS get_count
      RETURNING
        VALUE(rv_count) TYPE i.

  PRIVATE SECTION.
    DATA mv_werks TYPE ekpo-werks.
    DATA mt_ebeln TYPE tr_ebeln.
    DATA mt_items TYPE tt_items.
ENDCLASS.

CLASS zcl_omar_po_data IMPLEMENTATION.
  METHOD constructor.
    mv_werks = iv_werks.
    mt_ebeln = it_ebeln.

    SELECT a~ebeln,
           b~ebelp,
           a~lifnr,
           c~name1,
           b~matnr,
           b~menge,
           b~netpr,
           a~waers
      FROM ekko AS a
      INNER JOIN ekpo AS b
        ON b~ebeln = a~ebeln
      LEFT OUTER JOIN lfa1 AS c
        ON c~lifnr = a~lifnr
      WHERE b~werks = @mv_werks
        AND a~ebeln IN @mt_ebeln
        AND a~loekz = ' '
        AND b~loekz = ' '
      INTO TABLE @mt_items.
  ENDMETHOD.

  METHOD get_items.
    rt_items = mt_items.
  ENDMETHOD.

  METHOD get_count.
    rv_count = lines( mt_items ).
  ENDMETHOD.
ENDCLASS.
