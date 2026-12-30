CLASS cl_gui_splitter_container DEFINITION PUBLIC INHERITING FROM cl_gui_container CREATE PUBLIC.
  PUBLIC SECTION.
    DATA mv_rows TYPE i VALUE 1.
    DATA mv_columns TYPE i VALUE 1.

    METHODS constructor
      IMPORTING parent  TYPE REF TO cl_gui_container OPTIONAL
                rows    TYPE i DEFAULT 1
                columns TYPE i DEFAULT 1.
    METHODS get_container
      IMPORTING row    TYPE i
                column TYPE i
      RETURNING VALUE(container) TYPE REF TO cl_gui_container.
    METHODS set_row_height
      IMPORTING id     TYPE i
                height TYPE i.
    METHODS set_column_width
      IMPORTING id    TYPE i
                width TYPE i.
ENDCLASS.

CLASS cl_gui_splitter_container IMPLEMENTATION.
  METHOD constructor.
    super->constructor( iv_type = 'splitter' ).
    mv_rows = rows.
    mv_columns = columns.
  ENDMETHOD.

  METHOD get_container.
    DATA lv_type TYPE string.
    IF mv_rows > 1 AND row > 1.
      lv_type = 'docking_bottom'.
    ELSEIF mv_columns > 1 AND column > 1.
      lv_type = 'docking_right'.
    ELSE.
      lv_type = 'fullscreen'.
    ENDIF.
    CREATE OBJECT container EXPORTING iv_type = lv_type.
    container->mv_row = row.
    container->mv_column = column.
  ENDMETHOD.

  METHOD set_row_height.
    RETURN.
  ENDMETHOD.

  METHOD set_column_width.
    RETURN.
  ENDMETHOD.
ENDCLASS.

