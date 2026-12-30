/* ============================================================================
 * public/alv_grid.js
 * Authentic Interactive SAP ALV Grid Renderer
 * Supports: Single fullscreen, Dual Docking/Split ALVs (bottom/right),
 * Modal Popup ALV overlay, Navigation Stack F3 Back button, Sorting,
 * Quick Filter, Currency/Unit-grouped Totals, Row Colors (C110..C710),
 * Selection Checkboxes, Inline Editable Cells (editedCells), Custom PF-STATUS
 * / Toolbar buttons, Double-Click & Hotspot Link-Click events.
 * ============================================================================ */
(function () {
  "use strict";

  const gridStates = new Map(); // gridId -> { sortCol, sortDir, filter, selectedRows, editedMap }

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getGridState(gridId) {
    if (!gridStates.has(gridId)) {
      gridStates.set(gridId, {
        sortCol: null,
        sortDir: "asc",
        filter: "",
        colFilterOpen: false,
        colFilterCol: "",
        colFilterOp: "CONTAINS",
        colFilterVal: "",
        selectedRows: new Set(),
        selectedInitDone: false,
        editedMap: new Map(), // `${origRowIndex}|${colName}` -> { rowIndex, columnName, value }
      });
    }
    return gridStates.get(gridId);
  }

  const SAP_ICON_MAP = {
    "@08@": "🟢", "@5B@": "🟢",
    "@09@": "🟡", "@5D@": "🟡",
    "@0A@": "🔴", "@5C@": "🔴",
    "@01@": "✅", "@02@": "❌",
    "@0V@": "✅", "@0W@": "❌",
    "@10@": "ℹ️", "@1A@": "⚠️",
    "@1B@": "🛑", "@0S@": "ℹ️",
  };

  function resolveSapColorClass(rawColor) {
    if (!rawColor) return "";
    // Support LVC_S_COLO object { COL, INT, INV }
    if (typeof rawColor === "object") {
      const col = Number(rawColor.COL ?? rawColor.col ?? 0);
      if (col < 1 || col > 7) return "";
      const intens = Number(rawColor.INT ?? rawColor.int ?? 1) ? 1 : 0;
      const inv = Number(rawColor.INV ?? rawColor.inv ?? 0) ? 1 : 0;
      if (inv) return `sap-c${col}11`;
      return `sap-c${col}${intens}0`;
    }
    const raw = String(rawColor).trim().toUpperCase();
    if (!raw) return "";
    if (raw === "X") return "sap-emph-x";
    const m = raw.match(/^C([1-7])([01])?([01])?/);
    if (!m) return "";
    const col = m[1];
    const intens = m[2] !== undefined ? m[2] : "1";
    const inv = m[3] !== undefined ? m[3] : "0";
    if (inv === "1") return `sap-c${col}11`;
    return `sap-c${col}${intens}0`;
  }

  function resolveCellColorClass(row, cellColorField, colName) {
    if (!cellColorField) return "";
    const list = row?.[cellColorField];
    if (!Array.isArray(list) || list.length === 0) return "";
    const upperCol = String(colName || "").toUpperCase();
    for (const entry of list) {
      if (!entry || typeof entry !== "object") continue;
      const fname = String(entry.FNAME ?? entry.fname ?? "").trim().toUpperCase();
      if (fname === upperCol || fname === "") {
        const cls = resolveSapColorClass(entry.COLOR || entry.color || entry);
        if (cls) return cls;
      }
    }
    return "";
  }

  function matchColFilter(rawVal, op, target) {
    if (target === "") return true;
    const sVal = String(rawVal ?? "").trim().toLowerCase();
    const sTgt = String(target).trim().toLowerCase();
    const nVal = Number(rawVal);
    const nTgt = Number(target);
    const bothNum = rawVal !== "" && target !== "" && !Number.isNaN(nVal) && !Number.isNaN(nTgt);
    switch (op) {
      case "EQ": return bothNum ? nVal === nTgt : sVal === sTgt;
      case "NE": return bothNum ? nVal !== nTgt : sVal !== sTgt;
      case "GT": return bothNum ? nVal > nTgt : sVal > sTgt;
      case "GE": return bothNum ? nVal >= nTgt : sVal >= sTgt;
      case "LT": return bothNum ? nVal < nTgt : sVal < sTgt;
      case "LE": return bothNum ? nVal <= nTgt : sVal <= sTgt;
      case "CONTAINS":
      default:
        return sVal.includes(sTgt);
    }
  }

  function isNumericCol(col, rows) {
    const t = String(col.type || "").toUpperCase();
    if (["I", "P", "F", "DEC", "CURR", "QUAN", "NUM", "INT4", "INT2", "INT1"].includes(t)) return true;
    if (col.doSum || col.cfieldname || col.qfieldname) return true;
    for (let i = 0; i < Math.min(rows.length, 5); i++) {
      const v = rows[i]?.[col.name];
      if (typeof v === "number") return true;
    }
    return false;
  }

  function formatCellValue(val, col, row) {
    if (val === null || val === undefined) return "";
    if (col.icon) {
      const code = String(val).trim().toUpperCase();
      if (SAP_ICON_MAP[code]) return SAP_ICON_MAP[code];
    }
    if (col.noZero) {
      if (val === 0 || val === "0" || /^0+(\.0+)?$/.test(String(val).trim())) return "";
    }
    if (typeof val === "number") {
      const numVal = col.noSign ? Math.abs(val) : val;
      const t = String(col.type || "").toUpperCase();
      if (col.cfieldname || t === "CURR" || t === "P" || t === "DEC" || col.doSum) {
        return numVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }
      if (col.qfieldname || t === "QUAN") {
        return Number.isInteger(numVal)
          ? numVal.toLocaleString("en-US")
          : numVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
      }
      return String(numVal);
    }
    // Format YYYYMMDD dates nicely if DATS
    if (String(col.type || "").toUpperCase() === "D" || String(col.type || "").toUpperCase() === "DATS") {
      const s = String(val);
      if (/^\d{8}$/.test(s) && s !== "00000000") {
        return `${s.slice(6, 8)}.${s.slice(4, 6)}.${s.slice(0, 4)}`;
      }
    }
    let str = String(val);
    if (col.noSign && str.startsWith("-")) str = str.slice(1);
    return str;
  }

  function resolveRowColorClass(row, colorField) {
    const raw = row?.[colorField || "ROW_COLOR"] ?? row?.LINE_COLOR ?? "";
    return resolveSapColorClass(raw);
  }

  function exportCsv(alv) {
    const cols = (alv.columns || []).filter((c) => !c.technical && c.visible !== false);
    const header = cols.map((c) => `"${String(c.label || c.name).replace(/"/g, '""')}"`).join(",");
    const lines = (alv.rows || []).map((r) =>
      cols.map((c) => `"${String(r[c.name] ?? "").replace(/"/g, '""')}"`).join(",")
    );
    const blob = new Blob([[header, ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(alv.title || alv.gridId || "alv_export").replace(/[^a-zA-Z0-9_-]/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function computeTotalsRow(alv, visibleCols, displayRows) {
    const hasServerTotals = alv.totals && Object.keys(alv.totals).length > 0;
    const anyDoSum = visibleCols.some((c) => c.doSum);
    if (!hasServerTotals && !anyDoSum) return null;

    const cells = visibleCols.map((col, idx) => {
      const serverVal = alv.totals?.[col.name] ?? alv.totals?.[col.name?.toUpperCase()];
      if (serverVal !== undefined && serverVal !== null) {
        if (typeof serverVal === "object" && !Array.isArray(serverVal)) {
          const parts = Object.entries(serverVal).map(
            ([unit, num]) => `${Number(num).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${unit}`
          );
          return `<td class="num">${esc(parts.join(" | "))}</td>`;
        }
        return `<td class="num">${esc(Number(serverVal).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}</td>`;
      }
      if (col.doSum) {
        // Group by currency or quantity unit if present
        const unitField = col.cfieldname || col.qfieldname;
        if (unitField) {
          const groups = new Map();
          for (const entry of displayRows) {
            const unit = String(entry.row[unitField] || "").trim();
            const n = Number(entry.row[col.name] || 0);
            if (!Number.isNaN(n)) groups.set(unit, (groups.get(unit) || 0) + n);
          }
          const parts = Array.from(groups.entries()).map(([u, sum]) => {
            const fmt = col.cfieldname
              ? sum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
              : Number.isInteger(sum) ? sum.toLocaleString("en-US") : sum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
            return u ? `${fmt} ${u}` : fmt;
          });
          return `<td class="num">${esc(parts.join(" | "))}</td>`;
        }
        const sum = displayRows.reduce((acc, e) => acc + (Number(e.row[col.name]) || 0), 0);
        return `<td class="num">${esc(sum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}</td>`;
      }
      return idx === 0 ? `<td><strong>Σ Total</strong></td>` : `<td></td>`;
    });

    return cells.join("");
  }

  function renderSingleGrid(containerEl, alv, opts) {
    const { onEvent, screenDepth = 1, isPopup = false, onClosePopup, onBack } = opts;
    const gridId = alv.gridId || "alv_1";
    const st = getGridState(gridId);
    const rawRows = Array.isArray(alv.rows) ? alv.rows : [];
    const rowIndices = Array.isArray(alv.rowIndices) && alv.rowIndices.length === rawRows.length ? alv.rowIndices : null;
    const layo = alv.layout || {};
    const selMode = String(layo.selMode || "").toUpperCase();
    const isSingleSelect = selMode === "B";
    const colorField = alv.rowColorField || "ROW_COLOR";
    const cellColorField = alv.cellColorField || "";
    const boxField = alv.boxFieldname || "SEL";
    const visibleCols = (alv.columns || []).filter((c) => {
      if (c.technical || c.visible === false) return false;
      if (c.name === colorField || c.name === "LINE_COLOR") return false;
      if (cellColorField && c.name === cellColorField) return false;
      if (alv.hasSelectionBox && alv.boxFieldname && c.name === boxField) return false;
      return true;
    });

    // If columns array wasn't provided, infer from first row keys
    if (visibleCols.length === 0 && rawRows.length > 0) {
      for (const k of Object.keys(rawRows[0])) {
        if (k === colorField || (cellColorField && k === cellColorField) || (alv.boxFieldname && k === boxField)) continue;
        visibleCols.push({ name: k, label: k, type: typeof rawRows[0][k] === "number" ? "P" : "C" });
      }
    }

    // Pre-populate selectedRows from BOX_FNAME = 'X' on first render
    if (!st.selectedInitDone && alv.boxFieldname) {
      st.selectedInitDone = true;
      rawRows.forEach((row, idx) => {
        const origIdx = rowIndices ? rowIndices[idx] : idx + 1;
        if (row[boxField] === "X" || row[boxField] === true) st.selectedRows.add(origIdx);
      });
    }

    const getSelectedSorted = () => Array.from(st.selectedRows).sort((a, b) => a - b);

    const card = document.createElement("div");
    card.className = "alv-grid-card";

    // Toolbar (respects NO_TOOLBAR unless back button is needed)
    const tb = document.createElement("div");
    tb.className = "alv-toolbar";
    if (layo.noToolbar && !(screenDepth > 1 && !isPopup)) {
      tb.classList.add("hidden");
    }

    if (!isPopup && screenDepth > 1 && onBack) {
      const backBtn = document.createElement("button");
      backBtn.className = "alv-btn back-btn";
      backBtn.innerHTML = "← Back (F3)";
      backBtn.title = "Return to previous ALV screen (LEAVE TO SCREEN 0)";
      backBtn.addEventListener("click", () => onBack(gridId));
      tb.appendChild(backBtn);
    }

    const titleEl = document.createElement("span");
    titleEl.className = `alv-title ${layo.smallTitle ? "small" : ""}`;
    titleEl.textContent = alv.title || gridId;
    tb.appendChild(titleEl);

    if (alv.source) {
      const srcEl = document.createElement("span");
      srcEl.className = "alv-source-tag";
      srcEl.textContent = alv.source;
      tb.appendChild(srcEl);
    }

    if (alv.activeFilterCount > 0) {
      const afChip = document.createElement("span");
      afChip.className = "alv-sel-chip";
      afChip.title = `Filtered by ABAP (${rawRows.length}/${alv.totalUnfilteredCount || rawRows.length} rows)`;
      afChip.textContent = `ABAP Filter (${alv.activeFilterCount})`;
      tb.appendChild(afChip);
    }

    // Custom PF-STATUS / Toolbar Buttons
    const customBtns = Array.isArray(alv.toolbarButtons) ? alv.toolbarButtons : [];
    if (customBtns.length > 0) {
      const sep = document.createElement("span");
      sep.className = "alv-tb-sep";
      tb.appendChild(sep);
      for (const b of customBtns) {
        const btn = document.createElement("button");
        const isSave = String(b.ucomm || "").toUpperCase() === "SAVE";
        btn.className = `alv-btn ${isSave ? "primary" : ""}`;
        btn.textContent = b.label || b.text || b.ucomm;
        btn.title = `Function Code: ${b.ucomm}`;
        btn.addEventListener("click", () => {
          const editedCells = Array.from(st.editedMap.values());
          onEvent({
            gridId,
            event: alv.source === "CL_SALV_TABLE" ? "ADDED_FUNCTION" : "USER_COMMAND",
            ucomm: b.ucomm,
            editedCells,
            selectedRows: getSelectedSorted(),
          });
          if (isSave) st.editedMap.clear();
        });
        tb.appendChild(btn);
      }
    } else if (alv.editable) {
      // Convenience Save button if editable grid didn't specify one explicitly
      const saveBtn = document.createElement("button");
      saveBtn.className = "alv-btn primary";
      saveBtn.textContent = "Save Changes";
      saveBtn.addEventListener("click", () => {
        const editedCells = Array.from(st.editedMap.values());
        onEvent({
          gridId,
          event: "DATA_CHANGED",
          ucomm: "SAVE",
          editedCells,
          selectedRows: getSelectedSorted(),
        });
        st.editedMap.clear();
      });
      tb.appendChild(saveBtn);
    }

    const tbRight = document.createElement("div");
    tbRight.className = "alv-toolbar-right";

    const selChip = document.createElement("span");
    selChip.className = `alv-sel-chip ${st.selectedRows.size > 0 ? "" : "hidden"}`;
    selChip.textContent = `${st.selectedRows.size} selected`;
    tbRight.appendChild(selChip);

    function updateSelChip() {
      selChip.textContent = `${st.selectedRows.size} selected`;
      selChip.classList.toggle("hidden", st.selectedRows.size === 0);
    }

    if (st.editedMap.size > 0) {
      const dirty = document.createElement("span");
      dirty.className = "alv-dirty-chip";
      dirty.textContent = `${st.editedMap.size} edited`;
      tbRight.appendChild(dirty);
    }

    const filterInput = document.createElement("input");
    filterInput.type = "text";
    filterInput.className = "alv-filter-input";
    filterInput.placeholder = "Quick filter…";
    filterInput.value = st.filter;
    filterInput.addEventListener("input", () => {
      st.filter = filterInput.value;
      renderSingleGridBody();
    });
    tbRight.appendChild(filterInput);

    // Interactive Column Filter toggle button (SAP ALV Filter)
    const colFilterBtn = document.createElement("button");
    colFilterBtn.className = `alv-btn ${st.colFilterOpen || st.colFilterVal ? "primary" : ""}`;
    colFilterBtn.textContent = "⛛ Filter";
    colFilterBtn.title = "Toggle Column Filter (=, ≠, >, <, contains)";
    colFilterBtn.addEventListener("click", () => {
      st.colFilterOpen = !st.colFilterOpen;
      colFilterBar.classList.toggle("hidden", !st.colFilterOpen);
      colFilterBtn.classList.toggle("primary", st.colFilterOpen || Boolean(st.colFilterVal));
    });
    tbRight.appendChild(colFilterBtn);

    const csvBtn = document.createElement("button");
    csvBtn.className = "alv-btn";
    csvBtn.textContent = "CSV";
    csvBtn.title = "Export ALV table to CSV";
    csvBtn.addEventListener("click", () => exportCsv(alv));
    tbRight.appendChild(csvBtn);

    const rowCountEl = document.createElement("span");
    rowCountEl.className = "alv-rowcount";
    tbRight.appendChild(rowCountEl);

    tb.appendChild(tbRight);
    card.appendChild(tb);

    // Collapsible SAP Column Filter Bar
    const colFilterBar = document.createElement("div");
    colFilterBar.className = `alv-col-filter-bar ${st.colFilterOpen ? "" : "hidden"}`;
    const cfColSel = document.createElement("select");
    cfColSel.className = "alv-filter-select";
    for (const c of visibleCols) {
      const opt = document.createElement("option");
      opt.value = c.name;
      opt.textContent = `${c.label || c.name} (${c.name})`;
      if (st.colFilterCol === c.name) opt.selected = true;
      cfColSel.appendChild(opt);
    }
    if (!st.colFilterCol && visibleCols[0]) st.colFilterCol = visibleCols[0].name;

    const cfOpSel = document.createElement("select");
    cfOpSel.className = "alv-filter-select";
    for (const [opVal, opLbl] of [
      ["CONTAINS", "contains"],
      ["EQ", "= (EQ)"],
      ["NE", "≠ (NE)"],
      ["GT", "> (GT)"],
      ["GE", "≥ (GE)"],
      ["LT", "< (LT)"],
      ["LE", "≤ (LE)"],
    ]) {
      const opt = document.createElement("option");
      opt.value = opVal;
      opt.textContent = opLbl;
      if (st.colFilterOp === opVal) opt.selected = true;
      cfOpSel.appendChild(opt);
    }

    const cfValInp = document.createElement("input");
    cfValInp.type = "text";
    cfValInp.className = "alv-filter-input";
    cfValInp.placeholder = "Filter value…";
    cfValInp.value = st.colFilterVal;

    const cfClearBtn = document.createElement("button");
    cfClearBtn.className = "alv-btn";
    cfClearBtn.textContent = "Clear";

    const onColFilterChange = () => {
      st.colFilterCol = cfColSel.value;
      st.colFilterOp = cfOpSel.value;
      st.colFilterVal = cfValInp.value;
      colFilterBtn.classList.toggle("primary", st.colFilterOpen || Boolean(st.colFilterVal));
      renderSingleGridBody();
    };
    cfColSel.addEventListener("change", onColFilterChange);
    cfOpSel.addEventListener("change", onColFilterChange);
    cfValInp.addEventListener("input", onColFilterChange);
    cfClearBtn.addEventListener("click", () => {
      cfValInp.value = "";
      st.colFilterVal = "";
      colFilterBtn.classList.toggle("primary", st.colFilterOpen);
      renderSingleGridBody();
    });

    colFilterBar.appendChild(document.createTextNode("Column: "));
    colFilterBar.appendChild(cfColSel);
    colFilterBar.appendChild(cfOpSel);
    colFilterBar.appendChild(cfValInp);
    colFilterBar.appendChild(cfClearBtn);
    card.appendChild(colFilterBar);

    // Table scroll area
    const scrollWrap = document.createElement("div");
    scrollWrap.className = "alv-scroll-wrap";
    card.appendChild(scrollWrap);

    function renderSingleGridBody() {
      // Recompute filtered + sorted rows while ALWAYS keeping real 1-based ABAP itab index!
      let curRows = rawRows.map((row, idx) => ({
        row,
        origIndex: rowIndices ? rowIndices[idx] : idx + 1,
      }));
      if (st.filter.trim()) {
        const q = st.filter.trim().toLowerCase();
        curRows = curRows.filter((e) =>
          visibleCols.some((c) => String(e.row[c.name] ?? "").toLowerCase().includes(q))
        );
      }
      if (st.colFilterCol && st.colFilterVal.trim() !== "") {
        curRows = curRows.filter((e) => matchColFilter(e.row[st.colFilterCol], st.colFilterOp, st.colFilterVal));
      }
      if (st.sortCol) {
        const col = visibleCols.find((c) => c.name === st.sortCol);
        const dir = st.sortDir === "desc" ? -1 : 1;
        curRows.sort((a, b) => {
          const va = a.row[st.sortCol];
          const vb = b.row[st.sortCol];
          if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
          if (col && isNumericCol(col, rawRows)) {
            const na = Number(va), nb = Number(vb);
            if (!Number.isNaN(na) && !Number.isNaN(nb)) return (na - nb) * dir;
          }
          return String(va ?? "").localeCompare(String(vb ?? "")) * dir;
        });
      }

      const totalRef = alv.totalUnfilteredCount || rawRows.length;
      rowCountEl.textContent = `${curRows.length}${curRows.length !== totalRef ? "/" + totalRef : ""} rows`;

      const table = document.createElement("table");
      table.className = "alv-table";
      if (layo.zebra) table.classList.add("alv-zebra");
      if (layo.noHGridln) table.classList.add("alv-no-hgrid");
      if (layo.noVGridln) table.classList.add("alv-no-vgrid");

      // THEAD (respects NO_HEADERS)
      if (!layo.noHeaders) {
        const thead = document.createElement("thead");
        const htr = document.createElement("tr");
        const numTh = document.createElement("th");
        numTh.className = "alv-row-num";
        numTh.textContent = "#";
        numTh.title = "Row selector (click row # to select)";
        htr.appendChild(numTh);

        if (alv.hasSelectionBox) {
          const chkTh = document.createElement("th");
          chkTh.style.width = "30px";
          chkTh.style.textAlign = "center";
          if (!isSingleSelect) {
            const allChk = document.createElement("input");
            allChk.type = "checkbox";
            allChk.title = "Select / Deselect All";
            allChk.checked = curRows.length > 0 && curRows.every((e) => st.selectedRows.has(e.origIndex));
            allChk.addEventListener("change", () => {
              for (const e of curRows) {
                if (allChk.checked) st.selectedRows.add(e.origIndex);
                else st.selectedRows.delete(e.origIndex);
              }
              updateSelChip();
              renderSingleGridBody();
            });
            chkTh.appendChild(allChk);
          } else {
            chkTh.textContent = "Sel";
          }
          htr.appendChild(chkTh);
        }

        for (const col of visibleCols) {
          const th = document.createElement("th");
          const numeric = isNumericCol(col, rawRows);
          if (col.just === "R" || (!col.just && numeric)) th.classList.add("num");
          else if (col.just === "C") th.classList.add("center");
          if (col.key) th.classList.add("alv-key-col");
          if (col.outputlen > 0) th.style.minWidth = `${Math.min(col.outputlen, 45)}ch`;
          const ind = st.sortCol === col.name ? (st.sortDir === "asc" ? " ▲" : " ▼") : "";
          th.innerHTML = `${esc(col.label || col.name)}<span class="sort-ind">${ind}</span>`;
          th.title = `Field: ${col.name} (${col.type || "C"})${col.key ? " [KEY]" : ""} — Click to sort`;
          th.addEventListener("click", () => {
            if (st.sortCol === col.name) {
              st.sortDir = st.sortDir === "asc" ? "desc" : "asc";
            } else {
              st.sortCol = col.name;
              st.sortDir = "asc";
            }
            renderSingleGridBody();
          });
          htr.appendChild(th);
        }
        thead.appendChild(htr);
        table.appendChild(thead);
      }

      const totalsCells = computeTotalsRow(alv, visibleCols, curRows);

      // TBODY
      const tbody = document.createElement("tbody");

      // TOTALS_BEF = 'X' -> render totals row at TOP of table!
      if (totalsCells && layo.totalsBef) {
        const topTotTr = document.createElement("tr");
        topTotTr.className = "alv-total-row";
        topTotTr.innerHTML = `<td class="alv-row-num">Σ</td>${alv.hasSelectionBox ? "<td></td>" : ""}${totalsCells}`;
        tbody.appendChild(topTotTr);
      }

      curRows.forEach(({ row, origIndex }) => {
        const tr = document.createElement("tr");
        const colorCls = resolveRowColorClass(row, colorField);
        if (colorCls) tr.classList.add(colorCls);
        if (st.selectedRows.has(origIndex)) tr.classList.add("selected");

        // Double-click drill-down on row
        tr.addEventListener("dblclick", (ev) => {
          if (ev.target && ev.target.tagName === "INPUT") return;
          const clickedTd = ev.target?.closest("td[data-col]");
          const columnName = clickedTd?.dataset.col || visibleCols[0]?.name || "";
          onEvent({
            gridId,
            event: "DOUBLE_CLICK",
            rowIndex: origIndex,
            columnName,
            ucomm: "&IC1",
            editedCells: Array.from(st.editedMap.values()),
            selectedRows: getSelectedSorted(),
          });
        });

        const toggleRowSelection = (multiAllow) => {
          if (isSingleSelect || !multiAllow) {
            const wasSelected = st.selectedRows.has(origIndex);
            st.selectedRows.clear();
            if (!wasSelected) st.selectedRows.add(origIndex);
            updateSelChip();
            renderSingleGridBody();
            return;
          }
          if (st.selectedRows.has(origIndex)) st.selectedRows.delete(origIndex);
          else st.selectedRows.add(origIndex);
          updateSelChip();
          renderSingleGridBody();
        };

        const idxTd = document.createElement("td");
        idxTd.className = "alv-row-num";
        idxTd.textContent = String(origIndex);
        if (!layo.noRowmark) {
          idxTd.style.cursor = "pointer";
          idxTd.title = "Click to select row (multi-select supported)";
          idxTd.addEventListener("click", (ev) => {
            ev.stopPropagation();
            toggleRowSelection(!isSingleSelect);
          });
        }
        tr.appendChild(idxTd);

        if (alv.hasSelectionBox) {
          const chkTd = document.createElement("td");
          chkTd.style.textAlign = "center";
          const chk = document.createElement("input");
          chk.type = isSingleSelect ? "radio" : "checkbox";
          if (isSingleSelect) chk.name = `alv_sel_${gridId}`;
          chk.checked = st.selectedRows.has(origIndex);
          chk.addEventListener("change", () => {
            if (isSingleSelect) {
              st.selectedRows.clear();
              if (chk.checked) st.selectedRows.add(origIndex);
              updateSelChip();
              renderSingleGridBody();
            } else {
              if (chk.checked) st.selectedRows.add(origIndex);
              else st.selectedRows.delete(origIndex);
              tr.classList.toggle("selected", chk.checked);
              updateSelChip();
            }
          });
          chkTd.appendChild(chk);
          tr.appendChild(chkTd);
        }

        for (const col of visibleCols) {
          const td = document.createElement("td");
          td.dataset.col = col.name;
          const numeric = isNumericCol(col, rawRows);
          if (col.just === "R" || (!col.just && numeric)) td.classList.add("num");
          else if (col.just === "C" || col.checkbox || col.icon) td.classList.add("center");
          if (col.key) td.classList.add("alv-key-col");
          if (col.outputlen > 0) td.style.minWidth = `${Math.min(col.outputlen, 45)}ch`;

          // Apply column color (EMPHASIZE / SALV set_color), overridden by per-cell color (CTAB_FNAME / LVC_T_SCOL)
          const cellColorCls = resolveCellColorClass(row, cellColorField, col.name);
          const colColorCls = col.emphasize ? resolveSapColorClass(col.emphasize) : "";
          if (cellColorCls) td.classList.add(cellColorCls);
          else if (colColorCls && !colorCls) td.classList.add(colColorCls);

          const editKey = `${origIndex}|${col.name}`;
          const isColEditable = Boolean(alv.editable && col.editable);
          const curVal = st.editedMap.has(editKey) ? st.editedMap.get(editKey).value : row[col.name];

          if (col.checkbox) {
            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.checked = curVal === "X" || curVal === true;
            cb.disabled = !isColEditable;
            if (isColEditable) {
              cb.addEventListener("change", () => {
                st.editedMap.set(editKey, {
                  rowIndex: origIndex,
                  columnName: col.name,
                  value: cb.checked ? "X" : "",
                });
                let badge = tbRight.querySelector(".alv-dirty-chip");
                if (!badge) {
                  badge = document.createElement("span");
                  badge.className = "alv-dirty-chip";
                  tbRight.prepend(badge);
                }
                badge.textContent = `${st.editedMap.size} edited`;
              });
            }
            td.appendChild(cb);
          } else if (isColEditable) {
            td.classList.add("alv-editable-cell");
            const input = document.createElement("input");
            input.type = "text";
            input.className = `alv-cell-input ${st.editedMap.has(editKey) ? "dirty" : ""}`;
            input.value = curVal ?? "";
            input.addEventListener("input", () => {
              st.editedMap.set(editKey, {
                rowIndex: origIndex,
                columnName: col.name,
                value: input.value,
              });
              input.classList.add("dirty");
              // Refresh dirty badge without tearing down focus
              let badge = tbRight.querySelector(".alv-dirty-chip");
              if (!badge) {
                badge = document.createElement("span");
                badge.className = "alv-dirty-chip";
                tbRight.prepend(badge);
              }
              badge.textContent = `${st.editedMap.size} edited`;
            });
            td.appendChild(input);
          } else if (col.hotspot) {
            const link = document.createElement("span");
            link.className = "alv-hotspot";
            link.textContent = formatCellValue(curVal, col, row);
            link.title = `Hotspot click: ${col.name}`;
            link.addEventListener("click", (ev) => {
              ev.stopPropagation();
              onEvent({
                gridId,
                event: "LINK_CLICK",
                rowIndex: origIndex,
                columnName: col.name,
                ucomm: "&IC1",
                editedCells: Array.from(st.editedMap.values()),
                selectedRows: getSelectedSorted(),
              });
            });
            td.appendChild(link);
          } else {
            td.textContent = formatCellValue(curVal, col, row);
            td.title = String(curVal ?? "");
          }

          tr.appendChild(td);
        }

        tbody.appendChild(tr);
      });

      if (curRows.length === 0) {
        const emptyTr = document.createElement("tr");
        const span = visibleCols.length + 1 + (alv.hasSelectionBox ? 1 : 0);
        emptyTr.innerHTML = `<td colspan="${span}" style="text-align:center;padding:18px;color:var(--fg-muted)">No rows to display.</td>`;
        tbody.appendChild(emptyTr);
      }

      table.appendChild(tbody);

      // TFOOT totals row (when TOTALS_BEF is NOT set)
      if (totalsCells && !layo.totalsBef) {
        const tfoot = document.createElement("tfoot");
        const ftr = document.createElement("tr");
        ftr.innerHTML = `<td class="alv-row-num">Σ</td>${alv.hasSelectionBox ? "<td></td>" : ""}${totalsCells}`;
        tfoot.appendChild(ftr);
        table.appendChild(tfoot);
      }

      scrollWrap.innerHTML = "";
      scrollWrap.appendChild(table);
    }

    renderSingleGridBody();

    // Subtle hint bar
    const hints = [];
    if (alv.events?.doubleClick !== false) hints.push("Double-click row to drill down");
    if (alv.editable) hints.push("Edit highlighted cells, then click Save");
    if (screenDepth > 1) hints.push(`Screen depth: ${screenDepth} (F3 Back)`);
    if (hints.length > 0) {
      const hintBar = document.createElement("div");
      hintBar.className = "alv-hint-bar";
      hintBar.textContent = hints.join("  ·  ");
      card.appendChild(hintBar);
    }

    containerEl.appendChild(card);
  }

  window.AlvGridRenderer = {
    resetState() {
      gridStates.clear();
    },

    getEditedCells(gridId) {
      const st = gridStates.get(gridId);
      return st ? Array.from(st.editedMap.values()) : [];
    },

    render(rootEl, payload, handlers) {
      const { alvs = [], activePopupAlv = null, screenDepth = 1 } = payload || {};
      const { onEvent, onBack, onClosePopup } = handlers || {};

      // Separate popup ALV vs docked/fullscreen ALVs
      const inlineAlvs = alvs.filter((a) => a.displayMode !== "popup");
      const popupAlv = activePopupAlv || alvs.find((a) => a.displayMode === "popup") || null;

      rootEl.innerHTML = "";
      if (inlineAlvs.length === 0) {
        rootEl.innerHTML = `<div class="panel-empty">No ALV output yet. Execute a report using <code>CL_SALV_TABLE</code>, <code>CL_GUI_ALV_GRID</code>, or <code>REUSE_ALV_GRID_DISPLAY</code>.</div>`;
      } else {
        const hasRight = inlineAlvs.some((a) => a.container === "docking_right");
        const layout = document.createElement("div");
        layout.className = `alv-layout-container ${hasRight ? "split-right" : "split-bottom"}`;
        for (const alv of inlineAlvs) {
          renderSingleGrid(layout, alv, {
            onEvent,
            onBack,
            screenDepth,
            isPopup: false,
          });
        }
        rootEl.appendChild(layout);
      }

      // Render Modal Popup ALV Overlay if present
      const backdrop = document.getElementById("alv-popup-backdrop");
      const popupTitle = document.getElementById("alv-popup-title");
      const popupBody = document.getElementById("alv-popup-body");
      if (backdrop && popupTitle && popupBody) {
        if (popupAlv) {
          popupTitle.textContent = popupAlv.title || "Popup ALV";
          popupBody.innerHTML = "";
          renderSingleGrid(popupBody, popupAlv, {
            onEvent,
            screenDepth,
            isPopup: true,
            onClosePopup,
          });
          backdrop.classList.remove("hidden");
        } else {
          backdrop.classList.add("hidden");
          popupBody.innerHTML = "";
        }
      }
    },
  };
})();
