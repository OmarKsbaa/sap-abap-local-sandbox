# FSD 1: Purchase Order Values Report

- **Starter:** `zist_oop_po_starter.prog.abap`
- **Solution:** `zist_oop_po_solution.prog.abap`
- **Tables:** `EKKO`, `EKPO`, `MSEG`

## Selection Screen
| Field | Type | Default | Description |
|---|---|---|---|
| `S_DATE` | `SELECT-OPTIONS` | `20261101` – `20261231` | PO Date (`EKKO-BEDAT`) |
| `S_EBELN` | `SELECT-OPTIONS` | Empty | PO Number (`EKKO-EBELN`) |
| `P_OPEN` | `PARAMETERS` (Checkbox) | `'X'` | Include open orders (`O`). Unchecked = only `F` |

## Business Rules
- Only `BSTYP = 'F'`. Ignore deleted (`LOEKZ <> ' '`) and returns (`RETPO = 'X'`) items. Exclude POs with 0 remaining items.
- **Small item** (`NETWR < 500.00`): billed at `max(NETWR, 150.00)`.
- **Large item** (`NETWR >= 500.00`): billed at `NETWR * 1.10` (10% handling charge).
- **GR Status**: received = `SUM(101) - SUM(102)` (`BSTMG`). Status `F` if every counted item has `received >= MENGE`, else `O`.
- **Discount**: `10%` of `(small + large)` for preferred vendor `33300001`, else `0.00`.
- **VAT**: `14%` of `(small + large - discount)`.
- **Total to Pay**: `small + large - discount + VAT`.
- Empty result message: `No purchase orders found for your selection.`

## Class Design
- `LIF_ITEM` (`GET_VALUE`)
- `LCL_SMALL_ITEM` & `LCL_LARGE_ITEM` (implement `LIF_ITEM`)
- `LCL_DATA` (all `SELECT`s; `IS NOT INITIAL` guard before `FOR ALL ENTRIES`)
- `LCL_REPORT` (polymorphic `LIF_ITEM` calls, constants for rates/thresholds)
- `LCL_ALV` (`CL_SALV_TABLE`, title `Purchase Order Values`, sort by `EBELN`, totals linked to `WAERS`)

## Expected Checkpoints
| Test Case | Expected Result |
|---|---|
| Default (`P_OPEN = 'X'`) | **19 orders**, Small `2,750.00`, Large `31,460.00`, Discount `2,726.00`, VAT `4,407.76`, Total **`35,891.76`** |
| `P_OPEN` unchecked | **11 orders**, Total **`2,964.00`** |
| `S_EBELN = 4500000006` | Status `O`, Small `550.00`, Large `3,300.00`, Discount `0.00`, VAT `539.00`, Total **`4,389.00`** |
| `S_EBELN = 4500000001` | Status `O`, Small `200.00`, Large `8,140.00`, Discount `834.00`, VAT `1,050.84`, Total **`8,556.84`** |
| `S_DATE = 20200101` | Message: `No purchase orders found for your selection.` |
