# FSD 3: Goods Movement Report

- **Starter:** `zist_oop_gm_starter.prog.abap`
- **Solution:** `zist_oop_gm_solution.prog.abap`
- **Tables:** `MKPF`, `MSEG`, `MARA`, `MAKT`

## Selection Screen
| Field | Type | Default | Description |
|---|---|---|---|
| `P_WERKS` | `PARAMETERS` (Obligatory) | `'3310'` | Plant |
| `S_BUDAT` | `SELECT-OPTIONS` | `20220101` – `20221231` | Posting Date |
| `S_MATNR` | `SELECT-OPTIONS` | Empty | Material |
| `S_BWART` | `SELECT-OPTIONS` | Empty | Movement Type |
| `P_DET` | `PARAMETERS` (Radio) | `'X'` | Movement List (Detail) |
| `P_SUM` | `PARAMETERS` (Radio) | `''` | Material Summary |

## Business Rules
- Only movement types `101`, `102`, `561` for the selected plant.
- Categories: `101 = Goods receipt`, `102 = Receipt reversal`, `561 = Opening stock`.
- Sign: `101` & `561` positive (`+1`), `102` negative (`-1`).
- Running stock per material sorted by posting date, document, item (starts from 0).
- Remarks:
  - `101`: `CHECK DATE` if `BLDAT > BUDAT`, else `NO VALUE` if `DMBTR = 0`, else `OK`.
  - `561`: `CHECK DATE` if `BLDAT > BUDAT`, else `OK`.
  - `102`: `REVERSAL`.
- Description from `MAKT` in `SY-LANGU`; fallback: `No description`.
- No nested loops: use `SORTED` / `HASHED` tables for lookups.

## Class Design
- `LIF_MOVEMENT` (`GET_CATEGORY`, `GET_SIGN`, `GET_REMARK`)
- `LCL_RECEIPT`, `LCL_REVERSAL`, `LCL_OPENING`
- `LCL_DATA`, `LCL_REPORT`, `LCL_ALV`

## Expected Checkpoints
| Test Case | Expected Result |
|---|---|
| Default (`P_DET = 'X'`) | **14 rows**; `220 EA` & `10 PC`; Value **`1,000.00 AED`** |
| Doc `5000000000` (Mat `1`) | Remark `CHECK DATE`, Stock `10` |
| Doc `4900000000` (`SG-CFP-ADAPTER`) | Opening `561`, Remark `OK`, Stock `100` |
| Doc `5000000012` (`SG-CFP-ADAPTER`) | Running Stock ends at **`220`** |
| `P_SUM = 'X'` | **2 rows**: `1` (1 mov, 10 PC, 1,000.00) & `SG-CFP-ADAPTER` (13 mov, Opening 100, Recv 120, Stock 220, 0.00) |
