/* ============================================================================
 * public/sap_shortcuts.js
 * Authentic SAP GUI Ctrl+Y Crosshair Block Selection Mode (outside ABAP editor)
 * Drag a rectangular rubber-band across ALV cells, SE16N tables, Debugger ITABs,
 * SE24 grids, Console lines, Selection Screen fields, or any UI text -> Ctrl+C!
 * ============================================================================ */
(function () {
  "use strict";

  const state = {
    active: false,
    dragging: false,
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0,
    selectedEls: [],
    selectedText: "",
    selectedSummary: "",
    marqueeEl: null,
    pillEl: null,
    hooks: {
      setStatus: null,
      showToast: null,
    },
  };

  function ensureDom() {
    if (!state.marqueeEl) {
      const m = document.createElement("div");
      m.id = "sap-ctrly-marquee";
      m.className = "sap-ctrly-marquee hidden";
      document.body.appendChild(m);
      state.marqueeEl = m;
    }
    if (!state.pillEl) {
      const p = document.createElement("div");
      p.id = "sap-ctrly-pill";
      p.className = "sap-ctrly-pill hidden";
      document.body.appendChild(p);
      state.pillEl = p;
    }
  }

  function updateStatusChip() {
    const chip = document.getElementById("status-ctrly");
    if (!chip) return;
    chip.classList.toggle("hidden", !state.active);
    chip.textContent = state.selectedEls.length
      ? `CTRL+Y (${state.selectedEls.length})`
      : "CTRL+Y BLOCK";
  }

  function clearHighlights() {
    for (const el of state.selectedEls) {
      if (el && el.classList) el.classList.remove("sap-ctrly-selected");
    }
    state.selectedEls = [];
    state.selectedText = "";
    state.selectedSummary = "";
    if (state.pillEl) state.pillEl.classList.add("hidden");
    updateStatusChip();
  }

  function rectsIntersect(a, b) {
    return !(
      a.right < b.left ||
      a.left > b.right ||
      a.bottom < b.top ||
      a.top > b.bottom
    );
  }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none" && style.opacity !== "0";
  }

  function extractElementText(el) {
    if (!el) return "";
    // Check if cell contains a form control (editable ALV / SE24 / SE16N inputs)
    const input = el.matches("input, textarea, select")
      ? el
      : el.querySelector("input:not([type='checkbox']):not([type='radio']), textarea, select");
    if (input) {
      if (input.tagName === "SELECT") {
        const opt = input.options[input.selectedIndex];
        return (opt ? opt.text : input.value || "").trim();
      }
      return String(input.value || "").trim();
    }
    const cb = el.matches("input[type='checkbox']") ? el : el.querySelector("input[type='checkbox']");
    if (cb && !el.innerText.trim()) {
      return cb.checked ? "X" : "";
    }
    return String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function isInsideMonaco(el) {
    return Boolean(el && el.closest && el.closest("#monaco-editor"));
  }

  function isInsideOverlayControls(el) {
    return Boolean(el && el.closest && el.closest("#sap-ctrly-marquee, #sap-ctrly-pill"));
  }

  function collectSelectionInRect(boxRect) {
    const candidates = [];

    // 1. Prioritize table cells (ALV Grid, SE16N, Debugger Vars/ITAB, SE24 grids, Problems, etc.)
    const cells = document.querySelectorAll("td, th");
    const hitCells = [];
    for (const cell of cells) {
      if (isInsideMonaco(cell) || isInsideOverlayControls(cell)) continue;
      if (!isVisible(cell)) continue;
      const r = cell.getBoundingClientRect();
      if (rectsIntersect(boxRect, r)) {
        hitCells.push({ el: cell, rect: r });
      }
    }

    if (hitCells.length > 0) {
      // Group cells by parent <tr> (or fallback visual row band) and sort top-to-bottom, left-to-right
      const rowMap = new Map();
      for (const item of hitCells) {
        const tr = item.el.closest("tr");
        const key = tr || `y_${Math.round(item.rect.top / 10)}`;
        if (!rowMap.has(key)) {
          rowMap.set(key, { top: item.rect.top, items: [] });
        }
        rowMap.get(key).items.push(item);
      }
      const rows = Array.from(rowMap.values()).sort((a, b) => a.top - b.top);
      const lines = [];
      const selectedEls = [];
      for (const row of rows) {
        row.items.sort((a, b) => a.rect.left - b.rect.left);
        const cols = [];
        for (const it of row.items) {
          selectedEls.push(it.el);
          cols.push(extractElementText(it.el));
        }
        lines.push(cols.join("\t"));
      }
      return {
        els: selectedEls,
        text: lines.join("\n"),
        summary: `${selectedEls.length} cell${selectedEls.length === 1 ? "" : "s"} (${lines.length} row${lines.length === 1 ? "" : "s"})`,
      };
    }

    // 2. Fallback: non-table fields, inputs, labels, console lines, tree items, chips, FSD paragraphs, Adobe voucher lines
    const selector = [
      ".console-line",
      ".sel-row input",
      ".sel-row select",
      ".sel-label",
      ".dbg-sy-chip",
      ".dbg-stack-item",
      ".tree-item",
      ".status-chip",
      "#status-text",
      "#crumb-object",
      ".voucher-field-val",
      ".voucher-field-lbl",
      ".voucher-title",
      ".voucher-subtitle",
      ".fsd-markdown p",
      ".fsd-markdown li",
      ".fsd-markdown code",
      ".unit-card-head",
      ".st22-kv-val",
      ".se24-field input",
      ".se24-field select",
      "input[type='text']",
      "textarea",
    ].join(", ");

    const nodes = document.querySelectorAll(selector);
    for (const node of nodes) {
      if (isInsideMonaco(node) || isInsideOverlayControls(node)) continue;
      if (!isVisible(node)) continue;
      const r = node.getBoundingClientRect();
      if (rectsIntersect(boxRect, r)) {
        const txt = extractElementText(node);
        if (txt) candidates.push({ el: node, rect: r, txt });
      }
    }

    // Deduplicate nested elements (keep innermost)
    const filtered = candidates.filter(
      (c) => !candidates.some((other) => other.el !== c.el && c.el.contains(other.el))
    );

    if (filtered.length > 0) {
      filtered.sort((a, b) =>
        Math.abs(a.rect.top - b.rect.top) > 8 ? a.rect.top - b.rect.top : a.rect.left - b.rect.left
      );
      const selectedEls = filtered.map((f) => f.el);
      const lines = filtered.map((f) => f.txt);
      return {
        els: selectedEls,
        text: lines.join("\n"),
        summary: `${selectedEls.length} field${selectedEls.length === 1 ? "" : "s"}`,
      };
    }

    // 3. Single point click fallback: pick element directly under center of rect
    const cx = (boxRect.left + boxRect.right) / 2;
    const cy = (boxRect.top + boxRect.bottom) / 2;
    const target = document.elementFromPoint(cx, cy);
    if (target && !isInsideMonaco(target) && !isInsideOverlayControls(target)) {
      const cell = target.closest("td, th");
      const pick = cell || target;
      const txt = extractElementText(pick);
      if (txt) {
        return {
          els: [pick],
          text: txt,
          summary: `1 item`,
        };
      }
    }

    return { els: [], text: "", summary: "" };
  }

  function applySelection(result, anchorX, anchorY) {
    for (const el of state.selectedEls) {
      if (el && el.classList) el.classList.remove("sap-ctrly-selected");
    }
    state.selectedEls = result.els;
    state.selectedText = result.text;
    state.selectedSummary = result.summary;

    for (const el of state.selectedEls) {
      if (el && el.classList) el.classList.add("sap-ctrly-selected");
    }
    updateStatusChip();

    if (state.selectedEls.length > 0 && state.pillEl && anchorX !== undefined) {
      state.pillEl.innerHTML = `
        <span><strong>${state.selectedSummary}</strong> selected</span>
        <button type="button" class="sap-ctrly-pill-btn" id="sap-ctrly-copy-btn">Copy (Ctrl+C)</button>
        <button type="button" class="sap-ctrly-pill-close" id="sap-ctrly-cancel-btn" title="Cancel (Esc)">✕</button>
      `;
      state.pillEl.classList.remove("hidden");
      const px = Math.min(Math.max(12, anchorX + 10), window.innerWidth - 280);
      const py = Math.min(Math.max(48, anchorY + 12), window.innerHeight - 56);
      state.pillEl.style.left = `${px}px`;
      state.pillEl.style.top = `${py}px`;

      const copyBtn = document.getElementById("sap-ctrly-copy-btn");
      const cancelBtn = document.getElementById("sap-ctrly-cancel-btn");
      if (copyBtn) copyBtn.addEventListener("click", (ev) => { ev.stopPropagation(); copyCurrentSelection(); });
      if (cancelBtn) cancelBtn.addEventListener("click", (ev) => { ev.stopPropagation(); deactivate(true); });
    } else if (state.pillEl) {
      state.pillEl.classList.add("hidden");
    }
  }

  async function writeClipboardOfflineSafe(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // fallback below
      }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  async function copyCurrentSelection() {
    if (!state.selectedText) {
      state.hooks.showToast?.("W", "Ctrl+Y: Drag across cells or text first, then press Ctrl+C.");
      return false;
    }
    const text = state.selectedText;
    const summary = state.selectedSummary;
    const ok = await writeClipboardOfflineSafe(text);
    // Cache last Ctrl+Y block so Alt+V in Monaco works seamlessly even if clipboard API is restricted
    window.__SAP_LAST_BLOCK_COPY__ = text;
    deactivate(false);
    if (ok) {
      state.hooks.setStatus?.("S", `Copied ${summary} to clipboard (Ctrl+Y). Ready to paste with Ctrl+V or Alt+Drag.`);
      state.hooks.showToast?.("S", `Copied ${summary} (Ctrl+Y)`);
    } else {
      state.hooks.showToast?.("W", `Selected ${summary} buffered — press Ctrl+V or Alt+V in editor.`);
    }
    return ok;
  }

  function activate() {
    ensureDom();
    if (state.active) {
      deactivate(true);
      return;
    }
    state.active = true;
    state.dragging = false;
    clearHighlights();
    document.body.classList.add("sap-ctrly-mode");
    updateStatusChip();
    state.hooks.setStatus?.(
      "I",
      "SAP Block Selection (Ctrl+Y) ON — drag across any table cells or fields, press Ctrl+C to copy, Esc to exit."
    );
    state.hooks.showToast?.("I", "Ctrl+Y Block Select ON — drag to select, Ctrl+C to copy");
  }

  function deactivate(silentToast = false) {
    state.active = false;
    state.dragging = false;
    document.body.classList.remove("sap-ctrly-mode");
    if (state.marqueeEl) state.marqueeEl.classList.add("hidden");
    clearHighlights();
    updateStatusChip();
    if (silentToast) {
      state.hooks.setStatus?.("I", "Block Selection (Ctrl+Y) cancelled.");
    }
  }

  function updateMarqueeBox() {
    if (!state.marqueeEl) return;
    const left = Math.min(state.startX, state.curX);
    const top = Math.min(state.startY, state.curY);
    const width = Math.max(2, Math.abs(state.curX - state.startX));
    const height = Math.max(2, Math.abs(state.curY - state.startY));
    state.marqueeEl.style.left = `${left}px`;
    state.marqueeEl.style.top = `${top}px`;
    state.marqueeEl.style.width = `${width}px`;
    state.marqueeEl.style.height = `${height}px`;
    return { left, top, right: left + width, bottom: top + height, width, height };
  }

  function onMouseDown(e) {
    if (!state.active || e.button !== 0) return;
    if (isInsideOverlayControls(e.target)) return;

    // If user clicks inside Monaco while Ctrl+Y is active, exit Ctrl+Y smoothly so they can type/paste
    if (isInsideMonaco(e.target)) {
      deactivate(false);
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    ensureDom();
    clearHighlights();
    state.dragging = true;
    state.startX = e.clientX;
    state.startY = e.clientY;
    state.curX = e.clientX;
    state.curY = e.clientY;
    state.marqueeEl.classList.remove("hidden");
    updateMarqueeBox();
  }

  function onMouseMove(e) {
    if (!state.active || !state.dragging) return;
    e.preventDefault();
    state.curX = e.clientX;
    state.curY = e.clientY;
    const box = updateMarqueeBox();
    const res = collectSelectionInRect(box);
    applySelection(res);
  }

  function onMouseUp(e) {
    if (!state.active || !state.dragging) return;
    e.preventDefault();
    e.stopPropagation();
    state.dragging = false;
    state.curX = e.clientX;
    state.curY = e.clientY;
    const box = updateMarqueeBox();
    if (state.marqueeEl) state.marqueeEl.classList.add("hidden");
    const res = collectSelectionInRect(box);
    applySelection(res, e.clientX, e.clientY);
    if (res.els.length > 0) {
      state.hooks.setStatus?.("I", `Ctrl+Y: ${res.summary} selected — press Ctrl+C to copy or Esc to cancel.`);
    } else {
      state.hooks.setStatus?.("W", "Ctrl+Y: No text/cells in drag box — drag again or press Esc.");
    }
  }

  function onKeyDownCapture(e) {
    const key = String(e.key || "").toLowerCase();

    // Ctrl+Y -> Toggle SAP GUI Crosshair Block Selection Mode
    if (e.ctrlKey && !e.altKey && !e.shiftKey && key === "y") {
      e.preventDefault();
      e.stopPropagation();
      activate();
      return;
    }

    if (!state.active) return;

    // Ctrl+C while Ctrl+Y selection is active -> copy block & exit
    if (e.ctrlKey && !e.altKey && key === "c" && state.selectedEls.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      copyCurrentSelection();
      return;
    }

    // Esc -> cancel Ctrl+Y cleanly without closing underlying modals
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      deactivate(true);
    }
  }

  window.SapShortcuts = {
    init(hooks = {}) {
      state.hooks = { ...state.hooks, ...hooks };
      ensureDom();
      window.addEventListener("keydown", onKeyDownCapture, true);
      window.addEventListener("mousedown", onMouseDown, true);
      window.addEventListener("mousemove", onMouseMove, true);
      window.addEventListener("mouseup", onMouseUp, true);
    },
    isCtrlYActive() {
      return state.active;
    },
    toggleCtrlY() {
      activate();
    },
    deactivateCtrlY() {
      deactivate(false);
    },
    getSelectedText() {
      return state.selectedText;
    },
  };
})();
