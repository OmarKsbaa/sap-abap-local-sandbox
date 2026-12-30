# Interactive & Editable ALV Exam Drills

## 1. Double-Click Header → Items ALV (`z_alv_double_click_drill.prog.abap`)
- Displays `EKKO` PO headers in `CL_GUI_ALV_GRID`.
- Double-clicking any PO row triggers `on_double_click` and displays its `EKPO` items in a bottom `CL_GUI_DOCKING_CONTAINER` ALV.
- Includes a toolbar action (`POPUP`) that opens the selected PO's items in a modal `CL_SALV_TABLE->SET_SCREEN_POPUP`.

## 2. Editable ALV + Z-Table Persistence (`z_alv_editable_ztable.prog.abap`)
- Displays PO headers with an editable `COMMENTS` column backed by `ZIST_COMMENTS`.
- Uses `edit = abap_true`, `set_ready_for_input( 1 )`, `register_edit_event`, `check_changed_data( )`, `MODIFY zist_comments FROM TABLE ...`, `COMMIT WORK`, and `refresh_table_display`.
- Re-running the program reloads all saved comments from SQLite.

## 3. Exceptions & ABAP Unit (`z_abap_unit_exceptions.prog.abap`)
- Custom `lcx_bad_qty` inheriting from `cx_static_check` with `TRY/CATCH`.
- Local test class `ltcl_calc FOR TESTING` using `cl_abap_unit_assert=>assert_equals`.

## 4. Exam Blank Template (`z_exam_blank_template.prog.abap`)
- Clean 4-class OOP skeleton (`LIF_*`, `LCL_DATA`, `LCL_REPORT`, `LCL_ALV`, `START-OF-SELECTION`) for timed 4-hour exam drills.
