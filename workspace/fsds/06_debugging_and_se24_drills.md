# Phase 2 Exam Drills: Debugging (`/h`), SE24 Global OOP & Mini-SFP Forms

## A. Debugging `ZSTD_DEBUG_FS` (`/h`, Breakpoints, F5/F6/F7/F8, Watchpoints, Live Edit, ST05)

Open `workspace/programs/zstd_debug_fs.prog.abap` in the IDE.

1. **Start Debugging:**
   - Type `/h` in the top SAP T-code box and press **Enter** (you should see `"Debugging switched on (/h)"`).
   - Or click the Monaco left gutter to set a **red Breakpoint dot** on `PERFORM calc_step` or `lv_total = lv_step.`.
   - Press **F8** (Execute) or **Ctrl+F8** (Debug).
2. **Practice Stepping Keys:**
   - **F5 (Step Into):** Enters `FORM calc_step` line by line.
   - **F6 (Step Over):** Runs `PERFORM calc_step` as one step without entering it.
   - **F7 (Return / Step Out):** Finishes `calc_step` and jumps back to the `DO 5 TIMES.` loop.
   - **F8 (Continue):** Runs to the next breakpoint, watchpoint match, or program end.
3. **Find Bug 1 (Logic Bug) with Watchpoints (`Shift+F4`):**
   - Add a Watchpoint: `LV_TOTAL` `>` `20`.
   - Press **F8** — the debugger pauses automatically when `LV_TOTAL` becomes `30`.
   - Observe why the final total is `50` instead of `150`: `lv_total = lv_step.` overwrites instead of accumulating (`lv_total = lv_total + lv_step.`).
4. **Live Value Edit (Pencil Icon):**
   - While paused at `WRITE: / 'Total:', lv_total.`, click the pencil icon next to `LV_TOTAL`, change it to `150`, press **Enter**, and press **F8**. Confirm output prints `Total: 150`.
5. **Find Bug 2 (Performance Bug) with `ST05` SQL Trace:**
   - Run the program to completion and open the **SQL Trace (`ST05`)** tab.
   - Notice `SELECT SINGLE carrname FROM scarr` executes once per row in `LT_SPFLI` (classic **N+1 query inside LOOP** anti-pattern).
   - Fix idea: Fetch `scarr` once with `FOR ALL ENTRIES` (after checking `lt_spfli IS NOT INITIAL`) or use a `JOIN` / hashed lookup table.

---

## B. Practicing Global OOP in `SE24` (7 Tabs + `F8` Direct Tester)

Open `SE24` (or click any class in `SE80` under `workspace/global/`).

| Pattern | Global Object(s) | What to Inspect in SE24 |
| :--- | :--- | :--- |
| Interfaces & Polymorphism | `ZIF_PAY_DEMO`, `ZCL_CASH_DEMO`, `ZCL_CARD_DEMO` | **Interfaces** tab, method stubs `ZIF_PAY_DEMO~PAY` |
| Abstract Class & Inheritance | `ZCL_DOCUMENT_ABS` → `ZCL_INV_DOC` | **Properties** (`Abstract`, `Superclass`), **Methods** (`REDEFINITION`) |
| Global Events & Handler | `ZCL_STOCK_PUB`, `ZCL_BUYER_SUB` | **Events** tab (`LOW_STOCK`), **Methods** (`FOR EVENT ... OF ...`) |
| Friends | `ZCL_SAFE_BOX`, `ZCL_AUDITOR_FR` | **Friends** tab (`ZCL_AUDITOR_FR` reading private `MV_SECRET`) |
| Global Exception Class | `ZCX_BAD_AMOUNT` | **Properties** (`CX_STATIC_CHECK`), `CONSTRUCTOR` & `GET_REASON` |

**Quick Exercises:**
1. Switch between **Form-Based** and **Source Code-Based** views in `SE24`.
2. Double-click any method in the **Methods** tab to open its ABAP implementation body directly in Monaco.
3. Click **Test (`F8`)** on `ZCL_AUDITOR_FR` → run `READ_SECRET` or run `ZCL_INV_DOC` → `GET_SUMMARY` directly.
4. Run `workspace/programs/z_se24_oop_runner.prog.abap` (**F8**) to see all 5 OOP patterns executed together.

---

## C. Building & Binding a Custom Adobe Form in `SFP`

1. Type `SFP` in the top T-code box (or click the **SFP** sidebar tab).
2. Open one of the pre-shipped forms:
   - `ZIST_AF_FI_OMAR` (Accounting Document Voucher with conditional `"Internal copy"` notice hidden when `IV_UNAME = ISLAM`).
   - `ZIST_AF_PO_VOUCHER` (Purchase Order Voucher template).
3. In **Interface & Context**, copy the generated 4-FM ABAP driver snippet (`FP_FUNCTION_MODULE_NAME` → `FP_JOB_OPEN` → `CALL FUNCTION lv_fm` → `FP_JOB_CLOSE`).
4. In **Visual Layout Builder**, customize header fields, repeating line columns, totals bar, conditional visibility rules, and footer signatures.
5. In **Live Preview**, toggle `SY-UNAME` between `OMAR` and `ISLAM` to verify the conditional notice disappears for `ISLAM`.
