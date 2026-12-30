REPORT z_playground.

* Welcome to Omar's Offline SAP ABAP Local Sandbox IDE!
* Press Ctrl+F2 to check syntax/types, F8 to execute, Shift+F1 to format.

TYPES:
  BEGIN OF ty_po,
    ebeln TYPE ekko-ebeln,
    bstyp TYPE ekko-bstyp,
    bsart TYPE ekko-bsart,
    bedat TYPE ekko-bedat,
    lifnr TYPE ekko-lifnr,
    waers TYPE ekko-waers,
  END OF ty_po.

START-OF-SELECTION.
  SELECT ebeln, bstyp, bsart, bedat, lifnr, waers
    FROM ekko
    WHERE bstyp = 'F'
    INTO TABLE @DATA(lt_ekko).

  DATA(lv_count) = lines( lt_ekko ).
  WRITE: / |Welcome to ABAP Sandbox! Found { lv_count } Purchase Orders.|.

  TRY.
      DATA lo_alv TYPE REF TO cl_salv_table.
      cl_salv_table=>factory(
        IMPORTING
          r_salv_table = lo_alv
        CHANGING
          t_table      = lt_ekko ).
      lo_alv->get_functions( )->set_all( abap_true ).
      lo_alv->get_columns( )->set_optimize( abap_true ).
      lo_alv->get_display_settings( )->set_list_header( 'EKKO Purchase Orders (Playground)' ).
      lo_alv->display( ).
    CATCH cx_salv_msg INTO DATA(lx_msg).
      MESSAGE lx_msg->get_text( ) TYPE 'I'.
  ENDTRY.
