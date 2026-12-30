# SAP ABAP Offline Local Sandbox IDE

> **Interactive Bilingual Web Guide (English + العربية):** https://omarksbaa.github.io/sap-abap-local-sandbox/
> **Direct Download (ZIP):** https://github.com/OmarKsbaa/sap-abap-local-sandbox/archive/refs/heads/main.zip

An **offline local SAP ABAP training sandbox & mini-IDE** built for hands-on ABAP coding practice (**OOP, Selection Screens, ALV Grids, Live Debugger, SE24 Global Classes, Mini-SFP Adobe Forms, ABAP Unit, ST22/ST05, and Exam FSD Drills**) whenever the real SAP training server is slow or down.

> **⚠ Important Note — Not a Live SAP Server:**
> This is **not** a hosted live SAP S/4HANA system — it is a **temporary local offline training sandbox** that runs on your own PC via Node.js (`@abaplint/core`, `@abaplint/transpiler`, `@abaplint/runtime`, SQLite WASM, and local Monaco Editor). It is designed so you can practice writing real ABAP code by hand, catch syntax/type errors early, inspect outputs (`WRITE`, `ALV`, `Forms`, `ABAP Unit`), and step through the debugger locally.

---

## Quick Start (2 Steps)

### Windows
1. Install **Node.js LTS (v18+)** once → https://nodejs.org
2. **[Download ZIP](https://github.com/OmarKsbaa/sap-abap-local-sandbox/archive/refs/heads/main.zip)**, extract it anywhere, and double-click:
   ```text
   START_ABAP_SANDBOX.bat
   ```
   - First run automatically runs `npm install` (~30 sec, needs internet once).
   - After that, it works **100% offline** at **`http://localhost:3456`**.
   - **Tip:** In Chrome/Edge, click the **Install App** icon in the address bar to pin it as a standalone Desktop App!

### macOS / Linux
```bash
git clone https://github.com/OmarKsbaa/sap-abap-local-sandbox.git
cd sap-abap-local-sandbox
chmod +x START_ABAP_SANDBOX.sh
./START_ABAP_SANDBOX.sh
```

---

## Complete Visual Guide (Annotated Screenshots with Arrows)

### 1. Full IDE Overview (SE38 / SE80 Workspace)
Command bar (`/h`, `/nSE24`, `/oSE16N`, `SFP`), `F8` Execute, `Ctrl+F8` Debug, `Ctrl+F2` Check, `Ctrl+F3` Activate, `SY-UNAME`, 4-Hour Exam Timer, 4 Themes, Left Navigator (`SE80`, `SE16N`, `FSDs`, `SFP`), Monaco Editor, and Bottom Output Tabs.

![Full IDE Overview](docs/assets/guide/01_overview.png)

---

### 2. Syntax Check (`Ctrl+F2`), Activate (`Ctrl+F3`) & "WHY / FIX" Diagnostics
**Activate (`Ctrl+F3`)** saves your file + runs real `@abaplint/core` syntax & type checking, pinpointing exact red squiggles with clear **WHY** and **FIX** explanations.

![Syntax Check and Activate](docs/assets/guide/02_problems_activate.png)

---

### 3. Selection Screen (`PARAMETERS` & `SELECT-OPTIONS`)
Press `F8` once to render interactive SAP ranges, obligatory fields, and checkboxes — edit values, then press `F8` again to execute!

![Selection Screen](docs/assets/guide/03_selection_screen.png)

---

### 4. Console Tab — Where All `WRITE:` Outputs Appear
Every ABAP `WRITE: / ...` statement prints directly into the **Console** tab with live line counts and execution timing.

![Console Output](docs/assets/guide/04_console_writes.png)

---

### 5. Interactive ALV Grid (`CL_SALV_TABLE`, `CL_GUI_ALV_GRID`, `REUSE_ALV_GRID_DISPLAY`)
Supports Zebra striping, Row/Column/Cell SAP colors (`C100`–`C711`), Field Catalogs, Multi-Row Selection, Interactive Column Filter Bar, Automatic Totals, Export CSV, Editable Z-Tables, Double-Click drilldown, Docking/Popup ALVs, and `F3` Back.

![Interactive ALV Grid](docs/assets/guide/05_alv_grid.png)

---

### 6. ABAP Unit Testing (`Ctrl+Shift+U`)
Executes all local `CLASS ... FOR TESTING` methods and displays `CL_ABAP_UNIT_ASSERT` PASS/FAIL status & timings.

![ABAP Unit Testing](docs/assets/guide/06_abap_unit.png)

---

### 7. ST22 Short Dump & ST05 Open SQL Tracer (with N+1 Warning!)
Shows runtime short dumps + Call Stack in **ST22**, and logs every executed Open SQL query in **ST05** — automatically flagging `SELECT` inside `LOOP` (N+1) performance bugs!

![ST22 and ST05 Trace](docs/assets/guide/07_st22_st05.png)

---

### 8. Live Stepping ABAP Debugger (`/h` & `Ctrl+F8`)
Click the gutter to toggle red breakpoints, pause on the yellow active line, and step with `F5` (Step Into), `F6` (Step Over), `F7` (Return), `F8` (Continue), `Shift+F4` (Watchpoints), Live Variables & ITAB Inspector (with inline value edit), and Call Stack.

![Live Stepping ABAP Debugger](docs/assets/guide/08_debugger.png)

---

### 9. SE24 — 7-Tab Global Class & Interface Builder
Authentic 7 SAP tabs (**Properties, Interfaces, Friends, Attributes, Methods, Events, Types**) with 2-way ABAP source sync and `F8` Direct Class & Method Tester.

![SE24 Global Class Builder](docs/assets/guide/09_se24_builder.png)

---

### 10. SE11 / SE16N — Dictionary & Pre-Seeded SQLite Data Browser
Browse pre-seeded `EKKO`, `EKPO`, `LFA1`, `MARA`, `BKPF`, `BSEG`, `MKPF`, `MSEG`, `SCARR`, `SPFLI` rows + SE11 Data Elements/Keys, create custom `Z*` tables, and reset DB anytime.

![SE16N Data Browser](docs/assets/guide/10_se16n_browser.png)

---

### 11. Live Adobe Form Voucher Output (`FP_JOB_OPEN` / `FP_JOB_CLOSE`)
Renders real SAP Adobe Form vouchers with repeating tables, Debit/Credit totals, `SY-UNAME` conditional blocks, and Print/Save PDF.

![Live Adobe Form Output](docs/assets/guide/11_adobe_form.png)

---

### 12. Mini-SFP Visual Adobe Form Designer
Design custom `Z*` forms visually, bind interface parameters & columns, preview live, and copy the auto-generated 4-FM ABAP driver code.

![Mini-SFP Designer](docs/assets/guide/12_sfp_designer.png)

---

### 13. SAP Pattern Generator (`Ctrl+F6`) & 4 Instant Themes
1-click boilerplate insertion for `REUSE_ALV_GRID_DISPLAY`, `CL_SALV_TABLE`, `CL_GUI_ALV_GRID`, `FP_JOB_OPEN`, and custom `ZCL_*` methods — with 4 themes (`SAP Quartz Light`, `SAP Horizon Dark`, `VS Code Dark+`, `SAP Blue Crystal`).

![Pattern Dialog and Dark Theme](docs/assets/guide/13_pattern_dark.png)

---

## Essential SAP Shortcuts

| Shortcut / Command | Action |
|---|---|
| `F8` | Execute / Selection Screen / Continue Debugger / Test SE24 Class |
| `Ctrl+F2` | Syntax & Type Check |
| `Ctrl+F3` | **Activate** (Save + Syntax/Type Check) |
| `Shift+F1` | Pretty Printer (with Undo support) |
| `Ctrl+F6` | Open SAP Pattern Dialog |
| `Ctrl+F8` or `/h` | Start Live Stepping Debugger |
| `F5` / `F6` / `F7` / `Shift+F4` | Step Into · Step Over · Step Out · Watchpoint |
| `Ctrl+Shift+U` | Run ABAP Unit Tests |
| `Ctrl+D` / `Ctrl+Shift+L` | Duplicate Line/Block · Delete Line(s) |
| `Ctrl+,` / `Ctrl+.` / `Ctrl+/` | Comment (`*`) · Uncomment · Inline Comment (`"`) |
| `Ctrl+Y` / `Alt+Drag` / `Alt+V` | SAP Block Copy (Tables/UI) · Column Select · Vertical Paste |
| `Ctrl+B` / `Ctrl+J` | Toggle Left Sidebar · Toggle Bottom Output Pane |
| `/nSE24` · `/oSE16N` · `/oSFP` | Open Transaction in Current Window (`/n`) or Synced 2nd Window (`/o`) |

---

## Verify Engine Locally

```bash
npm run verify
```
