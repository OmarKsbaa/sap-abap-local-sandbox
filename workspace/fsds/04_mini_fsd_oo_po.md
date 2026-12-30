# Mini-FSD: PO Vendor Summary (Global + Local OO Drill)

- **Global Class (SE24):** `ZCL_OMAR_PO_DATA` (`workspace/global/zcl_omar_po_data.clas.abap`)
- **Starter:** `z_drill_oo_po_starter.prog.abap`
- **Solution:** `z_drill_oo_po_solution.prog.abap`
- **Tables:** `EKKO`, `EKPO`, `LFA1`

## Architecture
- `ZCL_OMAR_PO_DATA` (data layer only, no `WRITE`/`ALV`):
  - Public types: `TY_ITEM`, `TT_ITEMS`, `TR_EBELN`
  - Private attributes: `mv_werks`, `mt_ebeln`, `mt_items`
  - Public methods: `CONSTRUCTOR( iv_werks, it_ebeln )`, `GET_ITEMS()`, `GET_COUNT()`
- `lcl_po_summary` (local calculation class, no `SELECT`):
  - `get_total_value()` and `get_vendor_breakdown()`
- `lcl_display` (local display class using `CL_SALV_TABLE`)

## Expected Checkpoints
| TC | Input | Expected |
|---|---|---|
| TC1 | `P_WERKS = '3310'`, `S_EBELN` empty | Grouped vendor summary rows |
| TC2 | `P_WERKS = '3310'`, `S_EBELN = '4500000001'` | Item value `1*200 + 2*1200 + 1*5000 = 7600` |
| TC3 | `P_WERKS = '9999'` | Message: `No data found for selection` |
