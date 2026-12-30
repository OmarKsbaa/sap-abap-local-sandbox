CLASS cl_alv_changed_data_protocol DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_protocol_entry,
             msgid     TYPE c LENGTH 20,
             msgty     TYPE c LENGTH 1,
             msgno     TYPE n LENGTH 3,
             msgv1     TYPE c LENGTH 50,
             msgv2     TYPE c LENGTH 50,
             msgv3     TYPE c LENGTH 50,
             msgv4     TYPE c LENGTH 50,
             fieldname TYPE lvc_fname,
             row_id    TYPE i,
           END OF ty_protocol_entry,
           tt_protocol TYPE STANDARD TABLE OF ty_protocol_entry WITH EMPTY KEY.

    DATA mt_good_cells TYPE lvc_t_modi.
    DATA mt_mod_cells TYPE lvc_t_modi.
    DATA mt_protocol TYPE tt_protocol.

    METHODS modify_cell
      IMPORTING i_row_id    TYPE i
                i_tabix     TYPE i OPTIONAL
                i_fieldname TYPE csequence
                i_value     TYPE any.

    METHODS add_protocol_entry
      IMPORTING i_msgid     TYPE csequence OPTIONAL
                i_msgty     TYPE csequence DEFAULT 'E'
                i_msgno     TYPE any OPTIONAL
                i_msgv1     TYPE any OPTIONAL
                i_msgv2     TYPE any OPTIONAL
                i_msgv3     TYPE any OPTIONAL
                i_msgv4     TYPE any OPTIONAL
                i_fieldname TYPE csequence OPTIONAL
                i_row_id    TYPE i OPTIONAL
                i_tabix     TYPE i OPTIONAL.

    METHODS get_cell_value
      IMPORTING i_row_id    TYPE i
                i_tabix     TYPE i OPTIONAL
                i_fieldname TYPE csequence
      EXPORTING e_value     TYPE any.
ENDCLASS.

CLASS cl_alv_changed_data_protocol IMPLEMENTATION.
  METHOD modify_cell.
    DATA ls_modi TYPE lvc_s_modi.
    ls_modi-row_id = i_row_id.
    ls_modi-fieldname = i_fieldname.
    TRANSLATE ls_modi-fieldname TO UPPER CASE.
    ls_modi-value = i_value.
    APPEND ls_modi TO mt_good_cells.
    APPEND ls_modi TO mt_mod_cells.
  ENDMETHOD.

  METHOD add_protocol_entry.
    DATA ls_entry TYPE ty_protocol_entry.
    ls_entry-msgid = i_msgid.
    ls_entry-msgty = i_msgty.
    ls_entry-msgno = i_msgno.
    ls_entry-msgv1 = i_msgv1.
    ls_entry-msgv2 = i_msgv2.
    ls_entry-msgv3 = i_msgv3.
    ls_entry-msgv4 = i_msgv4.
    ls_entry-fieldname = i_fieldname.
    ls_entry-row_id = i_row_id.
    APPEND ls_entry TO mt_protocol.
  ENDMETHOD.

  METHOD get_cell_value.
    DATA lv_fname TYPE lvc_fname.
    lv_fname = i_fieldname.
    TRANSLATE lv_fname TO UPPER CASE.
    READ TABLE mt_good_cells INTO DATA(ls_cell)
      WITH KEY row_id = i_row_id fieldname = lv_fname.
    IF sy-subrc = 0.
      e_value = ls_cell-value.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

