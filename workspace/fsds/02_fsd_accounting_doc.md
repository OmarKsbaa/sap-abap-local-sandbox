# FSD 2: Accounting Document Report + Adobe Form

- **Starter:** `zist_oop_fi_starter.prog.abap`
- **Solution:** `zist_oop_fi_solution.prog.abap`
- **Tables:** `BKPF`, `BSEG`, `LFA1`

## Selection Screen
| Field | Type | Default | Description |
|---|---|---|---|
| `P_BUKRS` | `PARAMETERS` (Obligatory) | `'3310'` | Company Code |
| `P_GJAHR` | `PARAMETERS` (Obligatory) | `'2022'` | Fiscal Year |
| `S_BUDAT` | `SELECT-OPTIONS` | `20220101` – `20221231` | Posting Date |
| `S_BELNR` | `SELECT-OPTIONS` | Empty | Document Number |
| `S_BLART` | `SELECT-OPTIONS` | Empty | Document Type |
| `P_OPEN` | `PARAMETERS` (Checkbox) | `'X'` | Include GR/IR status `O` |
| `P_ALV` | `PARAMETERS` (Checkbox) | `'X'` | Show ALV grid |
| `P_FORM` | `PARAMETERS` (Checkbox) | `''` | Print Adobe Form |

## Business Rules
- Exclude documents with no `BSEG` lines (`4900000000`).
- `SHKZG = 'S'` → debit (`+DMBTR`), `SHKZG = 'H'` → credit (`-DMBTR`).
- `Credit` shown positive; `Balance = Debit - Credit`.
- `Price Diff`: sum of `KTOSL = 'PRD'`. `Payable`: vendor lines `KOART = 'K'`, credit shown positive.
- **GR/IR**: check **ALL** `WRX` lines of each PO in the company code (`BUKRS`), across ALL documents (not only selected). If net = 0 → `C`, else `O` with positive open amount.
- If neither `P_ALV` nor `P_FORM` is checked → error `Select ALV, form or both.`
- Empty result → `No accounting documents found.`
- Adobe Form rule: `"Internal copy - for accounting use only"` is hidden when `IV_UNAME = 'ISLAM'`.

## Class Design
- `LIF_LINE` (`GET_SIGNED_AMOUNT`)
- `LCL_DEBIT_LINE` & `LCL_CREDIT_LINE`
- `LCL_DATA`, `LCL_REPORT`, `LCL_ALV`, `LCL_FORM` (`FP_FUNCTION_MODULE_NAME` → `FP_JOB_OPEN` → FM → `FP_JOB_CLOSE`)

## Expected Checkpoints
| Test Case | Expected Result |
|---|---|
| Default (`P_OPEN = 'X'`, `P_ALV = 'X'`) | **14 docs**, Debit `3,200.00`, Credit `3,200.00`, Balance `0.00`, Price Diff `1,200.00`, Payable `1,000.00`, GR/IR Open **`1,200.00`** |
| `P_OPEN` unchecked | **2 docs** (`5000000000`, `5100000000`), both `C`, Debit **`2,000.00`** |
| `S_BELNR = 5000000000` only | Status **`C`** (full-company GR/IR check includes `5100000000`) |
| Both `P_ALV` & `P_FORM` unchecked | Error: `Select ALV, form or both.` |
