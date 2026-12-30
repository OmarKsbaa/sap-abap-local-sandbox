# SAP ABAP Offline Local Sandbox IDE

> **Interactive Visual Guide (with Annotated Screenshots & Arrows — English + العربية):**
> **https://omarksbaa.github.io/sap-abap-local-sandbox/**

An **offline local SAP ABAP training sandbox & mini-IDE** built for hands-on ABAP coding practice (OOP, Selection Screens, ALV Grids, Live Debugger, SE24 Global Classes, Mini-SFP Adobe Forms, ABAP Unit, ST22/ST05, and Exam FSD Drills) whenever the real SAP training server is slow or down.

> **Important Note:** This is **not** a live SAP S/4HANA server hosted online — it is a **local offline training sandbox** that runs on your own PC via Node.js (`@abaplint/core`, `@abaplint/transpiler`, `@abaplint/runtime`, SQLite WASM, and local Monaco Editor). It is designed to let you practice writing real ABAP code by hand, build muscle memory, catch syntax/type errors early, and test outputs locally.

---

## Quick Start (Windows — 2 Steps)

1. Make sure **Node.js (v18+ LTS)** is installed → [https://nodejs.org](https://nodejs.org)
2. **Download ZIP** from GitHub (`Code` → `Download ZIP`), extract the folder, and double-click:
   ```text
   START_ABAP_SANDBOX.bat
   ```
   - On the **first launch**, it automatically runs `npm install` (needs internet once, ~30 seconds).
   - After that, it works **100% offline** and opens automatically at **`http://localhost:3456`**.
   - **Pro Tip:** In Chrome/Edge, click the **"Install App"** icon in the address bar to pin it to your taskbar as a standalone Desktop App!

### Quick Start (macOS / Linux)
```bash
git clone https://github.com/OmarKsbaa/sap-abap-local-sandbox.git
cd sap-abap-local-sandbox
chmod +x START_ABAP_SANDBOX.sh
./START_ABAP_SANDBOX.sh
```

---

## What's Inside

- **SE38 / SE80 ABAP Editor (Monaco)** with SAP-style strict context-aware Autocomplete, Block Templates (`IF`, `LOOP AT`, `CASE`, `TRY`, `CLASS`, `FOR`), Pretty Printer (`Shift+F1`), Pattern Insert (`Ctrl+F6`), and SAP SE38 shortcuts (`Ctrl+D`, `Ctrl+F2`, `Ctrl+F3`, `Ctrl+Y`, `Alt+Drag`, `/n`, `/o`).
- **Real Syntax & Type Checker (`Ctrl+F2`) + Activate (`Ctrl+F3`)** powered by `@abaplint/core` with beginner-friendly **Why + Fix** explanations.
- **Console (`WRITE:`)**, **Selection Screen (`PARAMETERS` / `SELECT-OPTIONS`)**, and **Interactive ALV Grid** (`CL_SALV_TABLE`, `CL_GUI_ALV_GRID`, `REUSE_ALV_GRID_DISPLAY`) supporting Zebra striping, Row/Column/Cell colors, Multi-Row Selection, Column Filters, Sorting, Totals, Editable Z-Tables, Double-Click drilldown, Docking & Popup ALVs, and `F3` Back navigation.
- **Live Stepping ABAP Debugger (`/h` or `Ctrl+F8`)**: gutter breakpoints, `F5` Step Into / `F6` Step Over / `F7` Step Out / `F8` Continue, Watchpoints (`Shift+F4`), Variables & Internal Tables Inspector, inline variable edit, and Call Stack.
- **SE24 7-Tab Global Class & Interface Builder**: Properties, Interfaces, Friends, Attributes, Methods (with Parameters/Exceptions & Method Code Editor), Events, Types, 2-Way ABAP Code Sync, and `F8` Direct Method Tester.
- **SE11 / SE16N Dictionary & Data Browser**: Pre-seeded training tables (`EKKO`, `EKPO`, `LFA1`, `MARA`, `BKPF`, `BSEG`, `MKPF`, `MSEG`, `SCARR`, `SPFLI`, and custom `Z*` tables) stored in local SQLite.
- **Mini-SFP Adobe Form Designer + Live Preview**: Design forms visually and invoke them from ABAP via `FP_JOB_OPEN` / `FP_JOB_CLOSE`.
- **ABAP Unit (`Ctrl+Shift+U`)** + **ST22 Short Dump & ST05 Open SQL Tracer** (with N+1 SELECT-in-LOOP warnings).
- **4 Built-in Themes** (`SAP Quartz Light`, `SAP Horizon Dark`, `VS Code Dark+`, `SAP Blue Crystal`) + **4-Hour Exam Countdown Timer** + **SY-UNAME Switcher**.

---

## Visual Handbook & Screenshots

Open the full interactive bilingual guide (English + العربية) with numbered arrows pointing to every screen and tool:
👉 **[https://omarksbaa.github.io/sap-abap-local-sandbox/](https://omarksbaa.github.io/sap-abap-local-sandbox/)**

---

## Verify Engine Locally

```bash
npm run verify
```

Built with `@abaplint` + `Express` + `Monaco Editor` + `SQLite (sql.js)`.
