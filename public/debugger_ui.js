/* ============================================================================
 * public/debugger_ui.js
 * Phase 2 — SAP New Debugger Desktop 3 UI
 * Exposes window.SAPDebuggerUI for app.js integration.
 * Connects to /api/debug/start, /api/debug/step, /api/debug/set-var, /api/debug/stop.
 * 100% offline — zero external URLs or CDNs.
 * ============================================================================ */
(function () {
  "use strict";

  const WP_OPERATORS = ["CHANGED", "=", "<>", ">", "<", ">=", "<="];
  const SY_DISPLAY_FIELDS = [
    ["subrc", "SY-SUBRC", true],
    ["tabix", "SY-TABIX", true],
    ["index", "SY-INDEX", true],
    ["dbcnt", "SY-DBCNT", false],
    ["datum", "SY-DATUM", false],
    ["uname", "SY-UNAME", false],
    ["ucomm", "SY-UCOMM", true],
  ];

  const state = {
    hooks: {},
    container: null,
    armed: false,
    debugSessionId: null,
    status: "IDLE", // IDLE | RUNNING | PAUSED | FINISHED | DUMP | ERROR
    stopReason: "",
    snapshot: null,
    lastError: "",
    busy: false,
    watchpoints: [], // { id, variable, operator, value, enabled }
    wpSeq: 1,
    wpHighlight: false,
    varFilter: "",
    editingVar: null, // variable name or 'SY-SUBRC'
    editingValue: "",
    inspectedVar: null, // name of itab/structure/oref currently inspected
    itabFilter: "",
    bpUnsubscribe: null,
  };

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatScalar(val) {
    if (val === null || val === undefined) return "";
    if (typeof val === "object") {
      try {
        return JSON.stringify(val);
      } catch (_e) {
        return String(val);
      }
    }
    return String(val);
  }

  function emitStateChange() {
    const active = isActive();
    if (typeof state.hooks.onStateChange === "function") {
      state.hooks.onStateChange({
        active,
        armed: state.armed,
        status: state.status,
        debugSessionId: state.debugSessionId,
        file: state.snapshot ? state.snapshot.file : "",
        line: state.snapshot ? state.snapshot.line : 0,
        stopReason: state.snapshot ? state.snapshot.stopReason : "",
      });
    }
  }

  function notifyToast(msg, type = "i") {
    if (typeof state.hooks.showToast === "function") {
      state.hooks.showToast(type, msg);
    }
  }

  function notifyStatus(msg, type = "i") {
    if (typeof state.hooks.setStatus === "function") {
      state.hooks.setStatus(type, msg);
    }
  }

  function getActiveBreakpoints() {
    if (window.AbapMonaco && typeof window.AbapMonaco.getBreakpoints === "function") {
      return window.AbapMonaco.getBreakpoints();
    }
    return [];
  }

  function getWatchpointsPayload() {
    return state.watchpoints
      .filter((w) => w.enabled && w.variable)
      .map((w) => ({
        variable: w.variable.toUpperCase(),
        operator: w.operator,
        value: w.operator === "CHANGED" ? "" : w.value,
      }));
  }

  function isActive() {
    return Boolean(
      state.debugSessionId &&
      (state.status === "PAUSED" || state.status === "RUNNING")
    );
  }

  function wpMatchesHit(wp, hitText) {
    if (!hitText) return false;
    const hitUpper = String(hitText).toUpperCase().trim();
    const varUpper = String(wp.variable || "").toUpperCase().trim();
    if (!varUpper) return false;
    const expected = wp.operator === "CHANGED"
      ? `${varUpper} CHANGED`
      : `${varUpper} ${wp.operator} ${String(wp.value ?? "").toUpperCase().trim()}`;
    return hitUpper === expected || hitUpper.startsWith(`${varUpper} ${wp.operator}`);
  }

  function formatWpExpression(wp) {
    if (wp.operator === "CHANGED") return `${wp.variable} CHANGED`;
    return `${wp.variable} ${wp.operator} ${wp.value}`;
  }

  async function postJson(url, body) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_e) {
      throw new Error(`HTTP ${res.status} — invalid JSON response from ${url}`);
    }
    if (!res.ok && (!data || data.ok === undefined)) {
      throw new Error((data && data.error) || `HTTP ${res.status}`);
    }
    return data;
  }

  function clearEditorDebugVisuals() {
    if (window.AbapMonaco) {
      if (typeof window.AbapMonaco.clearDebugLine === "function") {
        window.AbapMonaco.clearDebugLine();
      }
      if (typeof window.AbapMonaco.setReadOnly === "function") {
        window.AbapMonaco.setReadOnly(false);
      }
    }
  }

  async function syncEditorToSnapshot(snap) {
    if (!snap || !snap.line) return;
    if (snap.file && typeof state.hooks.getActiveFile === "function") {
      const current = String(state.hooks.getActiveFile() || "");
      const curBase = current.split(/[\\/]/).pop().toLowerCase();
      const targetBase = String(snap.file).split(/[\\/]/).pop().toLowerCase();
      if (targetBase && curBase !== targetBase && typeof state.hooks.onOpenFile === "function") {
        await state.hooks.onOpenFile(snap.file);
      }
    }
    if (window.AbapMonaco) {
      if (typeof window.AbapMonaco.setReadOnly === "function") {
        window.AbapMonaco.setReadOnly(true);
      }
      if (typeof window.AbapMonaco.setActiveDebugLine === "function") {
        window.AbapMonaco.setActiveDebugLine(snap.line);
      }
    }
  }

  async function handleDebugResponse(data) {
    if (!data) return;
    state.lastError = "";

    if (data.status === "PAUSED" && data.state) {
      state.debugSessionId = data.debugSessionId || state.debugSessionId;
      state.status = "PAUSED";
      state.snapshot = data.state;
      state.stopReason = data.state.stopReason || "STEP";
      state.editingVar = null;

      await syncEditorToSnapshot(data.state);

      if (data.state.stopReason === "WATCHPOINT" && data.state.watchpointHit) {
        notifyToast(`Watchpoint triggered: ${data.state.watchpointHit}`, "w");
        notifyStatus(`Debugger PAUSED at ${data.state.file}:${data.state.line} — WATCHPOINT ${data.state.watchpointHit}`, "w");
      } else {
        notifyStatus(`Debugger PAUSED at ${data.state.file}:${data.state.line} (${state.stopReason})`, "i");
      }
      emitStateChange();
      render();
      return;
    }

    if (data.status === "FINISHED" || data.status === "DUMP") {
      const finishedStatus = data.status;
      state.debugSessionId = null;
      state.status = finishedStatus;
      state.snapshot = null;
      state.stopReason = "";
      state.editingVar = null;
      state.inspectedVar = null;
      clearEditorDebugVisuals();
      emitStateChange();
      render();

      if (finishedStatus === "DUMP") {
        notifyToast("Debug session ended with ST22 Short Dump", "e");
        notifyStatus("Debugger finished — Runtime short dump (ST22)", "e");
      } else {
        notifyToast("Debug session finished", "s");
        notifyStatus("Debugger finished — Program completed cleanly", "s");
      }

      if (data.result && typeof state.hooks.onFinishedRun === "function") {
        state.hooks.onFinishedRun(data.result);
      }
      return;
    }

    // ERROR or unexpected failure
    state.debugSessionId = null;
    state.status = "ERROR";
    state.lastError = data.error || "Debugger error occurred";
    clearEditorDebugVisuals();
    emitStateChange();
    render();
    notifyToast(state.lastError, "e");
    notifyStatus(state.lastError, "e");
  }

  function armSlashH() {
    state.armed = true;
    const msg = "Debugging switched on (/h) — next Execute (F8) will enter Debugger";
    notifyToast(msg, "w");
    notifyStatus(msg, "w");
    emitStateChange();
    render();
  }

  function disarmSlashH() {
    if (!state.armed) return;
    state.armed = false;
    emitStateChange();
    render();
  }

  async function startDebug(opts = {}) {
    if (state.busy) return;
    state.armed = false;
    state.busy = true;
    state.lastError = "";
    state.editingVar = null;
    state.inspectedVar = null;
    state.status = "RUNNING";
    emitStateChange();

    const filename = opts.filename || (state.hooks.getActiveFile ? state.hooks.getActiveFile() : "");
    const code = opts.code !== undefined ? opts.code : (state.hooks.getActiveCode ? state.hooks.getActiveCode() : "");
    const selection = opts.selection !== undefined ? opts.selection : (state.hooks.getSelection ? state.hooks.getSelection() : undefined);
    const syUname = opts.syUname || (state.hooks.getSyUname ? state.hooks.getSyUname() : "OMAR");
    const stopOnEntry = opts.stopOnEntry !== undefined ? Boolean(opts.stopOnEntry) : true;

    if (typeof state.hooks.switchOutputTab === "function") {
      state.hooks.switchOutputTab("debugger");
    }
    render();

    try {
      const data = await postJson("/api/debug/start", {
        filename,
        code,
        selection,
        syUname,
        breakpoints: getActiveBreakpoints(),
        watchpoints: getWatchpointsPayload(),
        stopOnEntry,
      });
      await handleDebugResponse(data);
    } catch (err) {
      state.debugSessionId = null;
      state.status = "ERROR";
      state.lastError = err.message || String(err);
      clearEditorDebugVisuals();
      emitStateChange();
      render();
      notifyToast(`Debugger failed to start: ${state.lastError}`, "e");
      notifyStatus(`Debugger error: ${state.lastError}`, "e");
    } finally {
      state.busy = false;
    }
  }

  async function step(action) {
    if (!state.debugSessionId || state.busy) return;
    const valid = ["step_into", "step_over", "step_out", "continue"];
    if (!valid.includes(action)) return;

    state.busy = true;
    state.editingVar = null;
    state.status = "RUNNING";
    emitStateChange();
    render();

    try {
      const data = await postJson("/api/debug/step", {
        debugSessionId: state.debugSessionId,
        action,
        breakpoints: getActiveBreakpoints(),
        watchpoints: getWatchpointsPayload(),
      });
      await handleDebugResponse(data);
    } catch (err) {
      state.debugSessionId = null;
      state.status = "ERROR";
      state.lastError = err.message || String(err);
      clearEditorDebugVisuals();
      emitStateChange();
      render();
      notifyToast(`Debugger step error: ${state.lastError}`, "e");
    } finally {
      state.busy = false;
    }
  }

  async function stopDebug() {
    const sid = state.debugSessionId;
    state.debugSessionId = null;
    state.status = "IDLE";
    state.snapshot = null;
    state.stopReason = "";
    state.lastError = "";
    state.editingVar = null;
    state.inspectedVar = null;
    clearEditorDebugVisuals();
    emitStateChange();
    render();

    if (sid) {
      try {
        await postJson("/api/debug/stop", { debugSessionId: sid });
      } catch (_e) {
        // Best-effort cleanup
      }
    }
    notifyStatus("Debug session stopped — Editor unlocked", "i");
    notifyToast("Debug session stopped", "i");
  }

  async function commitVarEdit(varName, rawValue) {
    if (!state.debugSessionId || !varName) return;
    state.editingVar = null;

    try {
      const data = await postJson("/api/debug/set-var", {
        debugSessionId: state.debugSessionId,
        name: varName,
        value: rawValue,
      });
      if (data && data.ok && data.state) {
        state.snapshot = data.state;
        notifyToast(`Updated ${varName} = ${rawValue}`, "s");
        notifyStatus(`Updated live value: ${varName} = ${rawValue}`, "s");
      } else {
        notifyToast((data && data.error) || `Could not update ${varName}`, "e");
      }
    } catch (err) {
      notifyToast(`Failed to update ${varName}: ${err.message}`, "e");
    }
    render();
  }

  function openWatchpointModal() {
    if (typeof state.hooks.switchOutputTab === "function") {
      state.hooks.switchOutputTab("debugger");
    }
    state.wpHighlight = true;
    render();
    setTimeout(() => {
      const input = state.container && state.container.querySelector("#dbg-wp-var");
      if (input) {
        input.focus();
        input.select();
      }
    }, 30);
    setTimeout(() => {
      state.wpHighlight = false;
      const form = state.container && state.container.querySelector(".dbg-wp-form");
      if (form) form.classList.remove("wp-highlight");
    }, 1800);
  }

  function addWatchpoint(variable, operator, value) {
    const cleanVar = String(variable || "").trim().toUpperCase();
    if (!cleanVar) {
      notifyToast("Enter a variable name (e.g. LV_TOTAL or SY-SUBRC)", "w");
      return;
    }
    const cleanOp = WP_OPERATORS.includes(operator) ? operator : "CHANGED";
    const cleanVal = cleanOp === "CHANGED" ? "" : String(value ?? "").trim();
    state.watchpoints.push({
      id: `wp_${state.wpSeq++}`,
      variable: cleanVar,
      operator: cleanOp,
      value: cleanVal,
      enabled: true,
    });
    notifyToast(`Watchpoint added: ${cleanVar} ${cleanOp}${cleanVal ? " " + cleanVal : ""}`, "i");
    render();
  }

  function findInspectedVariable() {
    if (!state.inspectedVar || !state.snapshot || !Array.isArray(state.snapshot.variables)) {
      return null;
    }
    const target = state.inspectedVar.toUpperCase();
    return state.snapshot.variables.find((v) => String(v.name || "").toUpperCase() === target) || null;
  }

  function normalizeTableRows(v) {
    const rawRows = Array.isArray(v.rows) ? v.rows : [];
    let cols = Array.isArray(v.columns) ? v.columns.map(String) : [];
    if (cols.length === 0 && rawRows.length > 0 && rawRows[0] && typeof rawRows[0] === "object" && !Array.isArray(rawRows[0])) {
      cols = Object.keys(rawRows[0]);
    }
    return { cols, rawRows };
  }

  function normalizeStructFields(v) {
    if (Array.isArray(v.fields)) {
      return v.fields.map((f) => ({
        name: String(f.name || ""),
        typeName: String(f.typeName || ""),
        value: f.value,
      }));
    }
    if (v.fields && typeof v.fields === "object") {
      return Object.entries(v.fields).map(([k, val]) => ({
        name: k,
        typeName: typeof val === "number" ? "N" : "C",
        value: val,
      }));
    }
    if (v.value && typeof v.value === "object" && !Array.isArray(v.value)) {
      return Object.entries(v.value).map(([k, val]) => ({
        name: k,
        typeName: typeof val === "number" ? "N" : "C",
        value: val,
      }));
    }
    return [];
  }

  // ==================== RENDERING ====================
  function renderStatusBadge() {
    if (state.status === "PAUSED" && state.snapshot) {
      const reason = state.snapshot.stopReason || "STEP";
      return `<span class="dbg-status-badge paused"><span class="dbg-status-dot"></span>PAUSED at line ${escapeHtml(state.snapshot.line)} — ${escapeHtml(reason)}</span>`;
    }
    if (state.status === "RUNNING") {
      return `<span class="dbg-status-badge running"><span class="dbg-status-dot"></span>RUNNING…</span>`;
    }
    if (state.status === "FINISHED") {
      return `<span class="dbg-status-badge finished"><span class="dbg-status-dot"></span>FINISHED</span>`;
    }
    if (state.status === "DUMP") {
      return `<span class="dbg-status-badge dump"><span class="dbg-status-dot"></span>DUMP (ST22)</span>`;
    }
    if (state.status === "ERROR") {
      return `<span class="dbg-status-badge error"><span class="dbg-status-dot"></span>ERROR</span>`;
    }
    if (state.armed) {
      return `<span class="dbg-status-badge armed"><span class="dbg-status-dot"></span>/h ARMED — Next F8 enters Debugger</span>`;
    }
    return `<span class="dbg-status-badge"><span class="dbg-status-dot"></span>IDLE</span>`;
  }

  function renderToolbar() {
    const paused = state.status === "PAUSED" && Boolean(state.debugSessionId);
    const active = isActive();
    return `
      <div class="dbg-toolbar" role="toolbar" aria-label="ABAP Debugger Toolbar">
        <div class="dbg-btn-group">
          <button class="dbg-btn dbg-btn-primary" data-dbg-action="step_into" title="Single Step / Step Into (F5)" ${paused ? "" : "disabled"}>
            <svg viewBox="0 0 16 16" class="dbg-ico"><path d="M8 2v7.2l3-3 1 1L7.5 12 3 7.2l1-1 3 3V2h1zM3 13h9v1.5H3V13z" fill="currentColor"/></svg>
            <span>Step Into</span><kbd>F5</kbd>
          </button>
          <button class="dbg-btn" data-dbg-action="step_over" title="Execute / Step Over (F6)" ${paused ? "" : "disabled"}>
            <svg viewBox="0 0 16 16" class="dbg-ico"><path d="M2.5 10.5C2.5 6.9 5 4 8.2 4c2 0 3.7 1.1 4.6 2.7l1.7-1.2L14 10H9.5l1.6-1.1C10.5 7.2 9.4 6 8 6 5.9 6 4.3 7.9 4.3 10.5H2.5zM2 12.5h12V14H2z" fill="currentColor"/></svg>
            <span>Step Over</span><kbd>F6</kbd>
          </button>
          <button class="dbg-btn" data-dbg-action="step_out" title="Return / Step Out (F7)" ${paused ? "" : "disabled"}>
            <svg viewBox="0 0 16 16" class="dbg-ico"><path d="M7.5 13V5.8l-3 3-1-1L8 3l4.5 4.8-1 1-3-3V13h-1zM3 1.5h9V3H3V1.5z" fill="currentColor"/></svg>
            <span>Return</span><kbd>F7</kbd>
          </button>
          <button class="dbg-btn dbg-btn-continue" data-dbg-action="continue" title="Continue to next breakpoint/watchpoint (F8)" ${paused ? "" : "disabled"}>
            <svg viewBox="0 0 16 16" class="dbg-ico"><path d="M3 2.5v11l8.5-5.5L3 2.5zm9.5 0H14v11h-1.5v-11z" fill="currentColor"/></svg>
            <span>Continue</span><kbd>F8</kbd>
          </button>
        </div>
        <span class="dbg-toolbar-sep"></span>
        <button class="dbg-btn dbg-btn-wp" data-dbg-action="watchpoint" title="Create Watchpoint (Shift+F4)">
          <svg viewBox="0 0 16 16" class="dbg-ico"><path d="M8 3C4.2 3 1.3 5.5 0.5 8c.8 2.5 3.7 5 7.5 5s6.7-2.5 7.5-5c-.8-2.5-3.7-5-7.5-5zm0 8.2A3.2 3.2 0 118 4.8a3.2 3.2 0 010 6.4zm0-5A1.8 1.8 0 109.8 8 1.8 1.8 0 008 6.2z" fill="currentColor"/></svg>
          <span>Watchpoint</span><kbd>⇧F4</kbd>
        </button>
        ${active
          ? `<button class="dbg-btn dbg-btn-stop" data-dbg-action="stop" title="Stop Debug Session">
              <svg viewBox="0 0 16 16" class="dbg-ico"><rect x="3" y="3" width="10" height="10" rx="1.2" fill="currentColor"/></svg>
              <span>Stop</span>
            </button>`
          : `<button class="dbg-btn" data-dbg-action="start" title="Start Debugging Active Program (Ctrl+F8)">
              <svg viewBox="0 0 16 16" class="dbg-ico"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>
              <span>Start Debug</span><kbd>⌃F8</kbd>
            </button>`}
        <div class="dbg-toolbar-right">
          ${renderStatusBadge()}
        </div>
      </div>
    `;
  }

  function renderBanners() {
    let html = "";
    if (state.snapshot && state.snapshot.watchpointHit) {
      html += `<div class="dbg-wp-banner" role="alert">
        <span>⚠ Watchpoint Triggered:</span>
        <code>${escapeHtml(state.snapshot.watchpointHit)}</code>
        <span>at ${escapeHtml(state.snapshot.file)}:${escapeHtml(state.snapshot.line)}</span>
      </div>`;
    }
    if (state.status === "ERROR" && state.lastError) {
      html += `<div class="dbg-error-banner" role="alert">
        <span>✕ Debugger Error:</span>
        <span>${escapeHtml(state.lastError)}</span>
      </div>`;
    }
    return html;
  }

  function renderSyStrip() {
    const sy = (state.snapshot && state.snapshot.sy) || {};
    const paused = state.status === "PAUSED" && Boolean(state.debugSessionId);
    const chips = SY_DISPLAY_FIELDS.map(([key, label, canEdit]) => {
      const val = sy[key] !== undefined ? sy[key] : (state.snapshot ? "" : "—");
      const syName = label;
      const isNonZeroSubrc = key === "subrc" && state.snapshot && Number(val) !== 0;
      const isEditing = paused && state.editingVar === syName;
      if (isEditing) {
        return `<span class="dbg-sy-chip editable">
          <span class="dbg-sy-key">${label}</span>
          <input class="dbg-sy-input" data-edit-input="${escapeHtml(syName)}" value="${escapeHtml(state.editingValue)}" />
        </span>`;
      }
      return `<span class="dbg-sy-chip ${isNonZeroSubrc ? "nonzero" : ""} ${paused && canEdit ? "editable" : ""}"
        ${paused && canEdit ? `data-edit-var="${escapeHtml(syName)}" data-edit-initial="${escapeHtml(formatScalar(val))}" title="Click to edit ${label} live"` : ""}>
        <span class="dbg-sy-key">${label}</span>
        <span class="dbg-sy-val">${escapeHtml(val === "" ? '""' : formatScalar(val))}</span>
        ${paused && key === "subrc" ? `<span class="dbg-sy-edit-hint">✎</span>` : ""}
      </span>`;
    }).join("");

    return `<div class="dbg-sy-strip" aria-label="ABAP System Fields">
      <span class="dbg-sy-label">SY</span>
      ${chips}
    </div>`;
  }

  function renderInspectedViewer(v) {
    const kind = String(v.kind || "scalar").toLowerCase();
    if (kind === "itab") {
      const { cols, rawRows } = normalizeTableRows(v);
      const needle = state.itabFilter.trim().toLowerCase();
      const filteredRows = needle
        ? rawRows
            .map((r, i) => ({ r, idx: i + 1 }))
            .filter(({ r }) => JSON.stringify(r).toLowerCase().includes(needle))
        : rawRows.map((r, i) => ({ r, idx: i + 1 }));

      const thead = cols.map((c) => `<th>${escapeHtml(c)}</th>`).join("");
      const tbody = filteredRows.length
        ? filteredRows
            .map(({ r, idx }) => {
              const cells = cols
                .map((c, ci) => {
                  const cellVal = Array.isArray(r) ? r[ci] : r[c] !== undefined ? r[c] : r[c.toLowerCase()];
                  return `<td>${escapeHtml(formatScalar(cellVal))}</td>`;
                })
                .join("");
              return `<tr><td class="dbg-itab-idx">${idx}</td>${cells}</tr>`;
            })
            .join("")
        : `<tr><td colspan="${Math.max(2, cols.length + 1)}" class="dbg-empty">No rows${needle ? " matching filter" : ""}.</td></tr>`;

      return `
        <div class="dbg-viewer-bar">
          <button class="dbg-mini-btn" data-dbg-back-vars="1">← Back</button>
          <span class="dbg-viewer-title">${escapeHtml(v.name)}</span>
          <span class="dbg-viewer-meta">Internal Table · ${escapeHtml(v.rowCount ?? rawRows.length)} rows</span>
          <span class="dbg-col-header-right">
            <input class="dbg-mini-input" id="dbg-itab-filter" placeholder="Filter rows…" value="${escapeHtml(state.itabFilter)}" />
          </span>
        </div>
        <div class="dbg-col-body">
          <table class="dbg-itab-table">
            <thead><tr><th class="dbg-itab-idx">TABIX</th>${thead}</tr></thead>
            <tbody>${tbody}</tbody>
          </table>
        </div>
      `;
    }

    // Structure or Object Reference viewer
    const fields = normalizeStructFields(v);
    const paused = state.status === "PAUSED" && Boolean(state.debugSessionId);
    const rowsHtml = fields.length
      ? fields
          .map((f) => {
            const fullName = `${v.name}-${f.name}`;
            const isObj = f.value && typeof f.value === "object";
            const isEditing = paused && state.editingVar === fullName;
            const valStr = formatScalar(f.value);
            return `<tr>
              <td class="dbg-var-name">${escapeHtml(f.name)}</td>
              <td class="dbg-var-type">${escapeHtml(f.typeName || "")}</td>
              <td class="dbg-var-val ${paused && !isObj ? "editable" : ""}" ${paused && !isObj ? `data-dblclick-edit="${escapeHtml(fullName)}" data-edit-initial="${escapeHtml(valStr)}"` : ""}>
                ${isEditing
                  ? `<div class="dbg-inline-edit-wrap">
                      <input class="dbg-inline-input" data-edit-input="${escapeHtml(fullName)}" value="${escapeHtml(state.editingValue)}" />
                      <button class="dbg-mini-btn" data-edit-save="${escapeHtml(fullName)}">✓</button>
                      <button class="dbg-mini-btn" data-edit-cancel="1">✕</button>
                    </div>`
                  : escapeHtml(valStr)}
              </td>
              <td style="width:32px;text-align:center;">
                ${paused && !isObj && !isEditing
                  ? `<button class="dbg-edit-btn" data-edit-var="${escapeHtml(fullName)}" data-edit-initial="${escapeHtml(valStr)}" title="Edit ${escapeHtml(fullName)}">✎</button>`
                  : ""}
              </td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="4" class="dbg-empty">No inspectable fields.</td></tr>`;

    return `
      <div class="dbg-viewer-bar">
        <button class="dbg-mini-btn" data-dbg-back-vars="1">← Back</button>
        <span class="dbg-viewer-title">${escapeHtml(v.name)}</span>
        <span class="dbg-viewer-meta">${kind === "oref" ? "Object Ref" : "Structure"} · ${fields.length} fields</span>
      </div>
      <div class="dbg-col-body">
        <table class="dbg-var-table">
          <thead><tr><th>Field</th><th>Type</th><th>Value</th><th style="width:32px">Edit</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  function renderVariablesCol() {
    const inspected = findInspectedVariable();
    if (inspected) {
      return `<div class="dbg-col">${renderInspectedViewer(inspected)}</div>`;
    }

    const allVars = (state.snapshot && Array.isArray(state.snapshot.variables)) ? state.snapshot.variables : [];
    const needle = state.varFilter.trim().toLowerCase();
    const vars = needle
      ? allVars.filter((v) => String(v.name || "").toLowerCase().includes(needle) || String(v.typeName || "").toLowerCase().includes(needle))
      : allVars;
    const paused = state.status === "PAUSED" && Boolean(state.debugSessionId);

    let bodyHtml = "";
    if (!state.snapshot) {
      bodyHtml = `<div class="dbg-idle-guide">
        <strong>SAP New Debugger (Desktop 3)</strong>
        <ul>
          <li>Click the left editor gutter to toggle red <strong>Breakpoints</strong>.</li>
          <li>Type <code>/h</code> in the top command box, or press <kbd>Ctrl+F8</kbd> / click <strong>Start Debug</strong>.</li>
          <li>Use <kbd>F5</kbd> Step Into, <kbd>F6</kbd> Step Over, <kbd>F7</kbd> Return, <kbd>F8</kbd> Continue.</li>
          <li>Press <kbd>Shift+F4</kbd> to set <strong>Watchpoints</strong> (e.g. <code>LV_TOTAL &gt; 20</code> or <code>SY-SUBRC &lt;&gt; 0</code>).</li>
          <li>While paused, click <code>✎</code> to live-edit values or click any <strong>ITAB / Structure</strong> to inspect rows.</li>
        </ul>
      </div>`;
    } else if (vars.length === 0) {
      bodyHtml = `<div class="dbg-empty">No variables${needle ? " matching filter" : " in current frame"}.</div>`;
    } else {
      const rows = vars
        .map((v) => {
          const name = String(v.name || "");
          const kind = String(v.kind || "scalar").toLowerCase();
          const typeName = String(v.typeName || kind.toUpperCase());
          const canEdit = paused && v.editable !== false && kind === "scalar";
          const isEditing = paused && state.editingVar === name;
          const isComplex = kind === "itab" || kind === "structure" || kind === "oref";

          let valHtml = "";
          if (kind === "itab") {
            const rc = v.rowCount ?? (Array.isArray(v.rows) ? v.rows.length : 0);
            valHtml = `<button class="dbg-complex-pill itab" data-inspect-var="${escapeHtml(name)}" title="Open Internal Table Viewer">⊞ ${rc} row${rc === 1 ? "" : "s"}</button>`;
          } else if (kind === "structure") {
            const fc = Array.isArray(v.fields) ? v.fields.length : v.fields ? Object.keys(v.fields).length : 0;
            valHtml = `<button class="dbg-complex-pill struct" data-inspect-var="${escapeHtml(name)}" title="Open Structure Viewer">{ } ${fc} field${fc === 1 ? "" : "s"}</button>`;
          } else if (kind === "oref") {
            valHtml = `<button class="dbg-complex-pill oref" data-inspect-var="${escapeHtml(name)}" title="Inspect Object Reference">→ ${escapeHtml(formatScalar(v.value) || typeName)}</button>`;
          } else if (isEditing) {
            valHtml = `<div class="dbg-inline-edit-wrap">
              <input class="dbg-inline-input" data-edit-input="${escapeHtml(name)}" value="${escapeHtml(state.editingValue)}" />
              <button class="dbg-mini-btn" data-edit-save="${escapeHtml(name)}" title="Apply (Enter)">✓</button>
              <button class="dbg-mini-btn" data-edit-cancel="1" title="Cancel (Esc)">✕</button>
            </div>`;
          } else {
            valHtml = escapeHtml(formatScalar(v.value));
          }

          return `<tr class="${isComplex ? "dbg-row-complex" : ""}" ${isComplex ? `data-inspect-row="${escapeHtml(name)}"` : ""}>
            <td class="dbg-var-name">${escapeHtml(name)}</td>
            <td class="dbg-var-type">${escapeHtml(typeName)}</td>
            <td class="dbg-var-val ${canEdit ? "editable" : ""}" ${canEdit && !isEditing ? `data-dblclick-edit="${escapeHtml(name)}" data-edit-initial="${escapeHtml(formatScalar(v.value))}" title="Double-click to edit"` : ""}>${valHtml}</td>
            <td style="width:32px;text-align:center;">
              ${canEdit && !isEditing
                ? `<button class="dbg-edit-btn" data-edit-var="${escapeHtml(name)}" data-edit-initial="${escapeHtml(formatScalar(v.value))}" title="Edit ${escapeHtml(name)} live">✎</button>`
                : ""}
            </td>
          </tr>`;
        })
        .join("");

      bodyHtml = `<table class="dbg-var-table">
        <thead><tr><th>Variable</th><th>Type</th><th>Value</th><th style="width:32px">Edit</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
    }

    return `
      <div class="dbg-col">
        <div class="dbg-col-header">
          <span>Variables &amp; Locals</span>
          <span class="dbg-col-count">${allVars.length}</span>
          <span class="dbg-col-header-right">
            <input class="dbg-mini-input" id="dbg-var-filter" placeholder="Filter…" value="${escapeHtml(state.varFilter)}" />
          </span>
        </div>
        <div class="dbg-col-body">${bodyHtml}</div>
      </div>
    `;
  }

  function renderStackAndBreakpointsCol() {
    const stack = (state.snapshot && Array.isArray(state.snapshot.stack)) ? state.snapshot.stack : [];
    const bps = getActiveBreakpoints();

    const stackHtml = stack.length
      ? `<ul class="dbg-list">${stack
          .map((frame, i) => `
            <li class="dbg-stack-item ${i === 0 ? "active" : ""}" data-jump-file="${escapeHtml(frame.file || "")}" data-jump-line="${escapeHtml(frame.line || 1)}" title="Jump to ${escapeHtml(frame.file)}:${escapeHtml(frame.line)}">
              <span class="dbg-stack-idx">${stack.length - i}</span>
              <span class="dbg-stack-frame">${escapeHtml(frame.frame || "PROGRAM")}</span>
              <span class="dbg-loc-chip">${escapeHtml(String(frame.file || "").split(/[\\/]/).pop())}:${escapeHtml(frame.line || 1)}</span>
            </li>`)
          .join("")}</ul>`
      : `<div class="dbg-empty">Call stack appears while paused.</div>`;

    const bpHtml = bps.length
      ? `<ul class="dbg-list">${bps
          .map((bp) => `
            <li class="dbg-bp-item" data-jump-file="${escapeHtml(bp.file)}" data-jump-line="${bp.line}" title="Click to jump to breakpoint">
              <span class="dbg-bp-dot"></span>
              <span class="dbg-bp-label">${escapeHtml(bp.file)}</span>
              <span class="dbg-loc-chip">:${bp.line}</span>
              <button class="dbg-icon-del" data-del-bp-file="${escapeHtml(bp.file)}" data-del-bp-line="${bp.line}" title="Remove Breakpoint">✕</button>
            </li>`)
          .join("")}</ul>`
      : `<div class="dbg-empty">Click Monaco left gutter to add red breakpoints.</div>`;

    return `
      <div class="dbg-col">
        <div class="dbg-subpane">
          <div class="dbg-col-header">
            <span>Call Stack</span>
            <span class="dbg-col-count">${stack.length}</span>
          </div>
          <div class="dbg-col-body">${stackHtml}</div>
        </div>
        <div class="dbg-subpane">
          <div class="dbg-col-header">
            <span>Breakpoints</span>
            <span class="dbg-col-count">${bps.length}</span>
            ${bps.length ? `<span class="dbg-col-header-right"><button class="dbg-mini-btn danger" data-clear-bps="1">Clear</button></span>` : ""}
          </div>
          <div class="dbg-col-body">${bpHtml}</div>
        </div>
      </div>
    `;
  }

  function renderWatchpointsCol() {
    const hitText = state.snapshot ? state.snapshot.watchpointHit : "";
    const opOptions = WP_OPERATORS.map((op) => `<option value="${op}">${escapeHtml(op)}</option>`).join("");

    const listHtml = state.watchpoints.length
      ? `<ul class="dbg-list">${state.watchpoints
          .map((wp) => {
            const isHit = wp.enabled && wpMatchesHit(wp, hitText);
            return `<li class="dbg-wp-item ${isHit ? "hit" : ""}">
              <input type="checkbox" data-toggle-wp="${escapeHtml(wp.id)}" ${wp.enabled ? "checked" : ""} title="Enable/Disable watchpoint" />
              <span class="dbg-wp-expr" title="${escapeHtml(formatWpExpression(wp))}">${escapeHtml(formatWpExpression(wp))}</span>
              ${isHit ? `<span class="dbg-wp-hit-pill">HIT</span>` : ""}
              <button class="dbg-icon-del" data-del-wp="${escapeHtml(wp.id)}" title="Delete watchpoint">✕</button>
            </li>`;
          })
          .join("")}</ul>`
      : `<div class="dbg-empty">No watchpoints set.<br/>Example: <code>LV_TOTAL</code> <code>&gt;</code> <code>20</code> or <code>SY-SUBRC</code> <code>&lt;&gt;</code> <code>0</code>.</div>`;

    return `
      <div class="dbg-col">
        <div class="dbg-col-header">
          <span>Watchpoints (⇧F4)</span>
          <span class="dbg-col-count">${state.watchpoints.length}</span>
        </div>
        <form class="dbg-wp-form ${state.wpHighlight ? "wp-highlight" : ""}" id="dbg-wp-form" autocomplete="off">
          <input type="text" id="dbg-wp-var" placeholder="LV_TOTAL / SY-SUBRC" aria-label="Watchpoint variable" />
          <select id="dbg-wp-op" aria-label="Watchpoint operator">${opOptions}</select>
          <input type="text" id="dbg-wp-val" placeholder="Value" aria-label="Watchpoint value" disabled />
          <button type="submit" class="dbg-mini-btn">Add</button>
        </form>
        <div class="dbg-col-body">${listHtml}</div>
      </div>
    `;
  }

  function render() {
    if (!state.container) return;
    state.container.innerHTML = `
      ${renderToolbar()}
      ${renderBanners()}
      ${renderSyStrip()}
      <div class="dbg-desktop3">
        ${renderVariablesCol()}
        ${renderStackAndBreakpointsCol()}
        ${renderWatchpointsCol()}
      </div>
    `;
    bindDomEvents();

    // Auto-focus active inline editor input if present
    if (state.editingVar) {
      const input = state.container.querySelector(`[data-edit-input="${CSS.escape(state.editingVar)}"]`);
      if (input) {
        input.focus();
        input.select();
      }
    }
  }

  function bindDomEvents() {
    const root = state.container;
    if (!root) return;

    // Toolbar actions
    root.querySelectorAll("[data-dbg-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-dbg-action");
        if (act === "stop") stopDebug();
        else if (act === "watchpoint") openWatchpointModal();
        else if (act === "start") startDebug({ stopOnEntry: true });
        else step(act);
      });
    });

    // Variable filter
    const varFilter = root.querySelector("#dbg-var-filter");
    if (varFilter) {
      varFilter.addEventListener("input", (e) => {
        state.varFilter = e.target.value;
        const caret = e.target.selectionStart;
        render();
        const nf = root.querySelector("#dbg-var-filter");
        if (nf) {
          nf.focus();
          nf.setSelectionRange(caret, caret);
        }
      });
    }

    // ITAB filter
    const itabFilter = root.querySelector("#dbg-itab-filter");
    if (itabFilter) {
      itabFilter.addEventListener("input", (e) => {
        state.itabFilter = e.target.value;
        const caret = e.target.selectionStart;
        render();
        const nf = root.querySelector("#dbg-itab-filter");
        if (nf) {
          nf.focus();
          nf.setSelectionRange(caret, caret);
        }
      });
    }

    // Back from ITAB/Structure viewer
    root.querySelectorAll("[data-dbg-back-vars]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.inspectedVar = null;
        state.itabFilter = "";
        render();
      });
    });

    // Inspect ITAB / Structure / OREF
    root.querySelectorAll("[data-inspect-var]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.inspectedVar = btn.getAttribute("data-inspect-var");
        state.itabFilter = "";
        render();
      });
    });
    root.querySelectorAll("[data-inspect-row]").forEach((row) => {
      row.addEventListener("click", () => {
        state.inspectedVar = row.getAttribute("data-inspect-row");
        state.itabFilter = "";
        render();
      });
    });

    // Trigger inline edit via pencil button or SY chip click
    root.querySelectorAll("[data-edit-var]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        if (state.status !== "PAUSED") return;
        state.editingVar = el.getAttribute("data-edit-var");
        state.editingValue = el.getAttribute("data-edit-initial") ?? "";
        render();
      });
    });

    // Double-click scalar value cell to edit
    root.querySelectorAll("[data-dblclick-edit]").forEach((el) => {
      el.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        if (state.status !== "PAUSED") return;
        state.editingVar = el.getAttribute("data-dblclick-edit");
        state.editingValue = el.getAttribute("data-edit-initial") ?? "";
        render();
      });
    });

    // Inline edit input keyboard handling
    root.querySelectorAll("[data-edit-input]").forEach((inp) => {
      const targetVar = inp.getAttribute("data-edit-input");
      inp.addEventListener("input", (e) => {
        state.editingValue = e.target.value;
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitVarEdit(targetVar, inp.value);
        } else if (e.key === "Escape") {
          e.preventDefault();
          state.editingVar = null;
          render();
        }
      });
    });
    root.querySelectorAll("[data-edit-save]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetVar = btn.getAttribute("data-edit-save");
        const inp = root.querySelector(`[data-edit-input="${CSS.escape(targetVar)}"]`);
        commitVarEdit(targetVar, inp ? inp.value : state.editingValue);
      });
    });
    root.querySelectorAll("[data-edit-cancel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.editingVar = null;
        render();
      });
    });

    // Stack & Breakpoint jump
    root.querySelectorAll("[data-jump-line]").forEach((item) => {
      item.addEventListener("click", async () => {
        const file = item.getAttribute("data-jump-file") || "";
        const line = Number(item.getAttribute("data-jump-line")) || 1;
        if (file && typeof state.hooks.onOpenFile === "function") {
          const cur = String(state.hooks.getActiveFile ? state.hooks.getActiveFile() : "");
          if (cur.split(/[\\/]/).pop().toLowerCase() !== file.split(/[\\/]/).pop().toLowerCase()) {
            await state.hooks.onOpenFile(file);
          }
        }
        if (window.AbapMonaco && typeof window.AbapMonaco.jumpTo === "function") {
          window.AbapMonaco.jumpTo(line, 1);
        }
      });
    });

    // Remove single breakpoint
    root.querySelectorAll("[data-del-bp-line]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const file = btn.getAttribute("data-del-bp-file");
        const line = Number(btn.getAttribute("data-del-bp-line"));
        if (window.AbapMonaco && typeof window.AbapMonaco.toggleBreakpoint === "function") {
          window.AbapMonaco.toggleBreakpoint(line, file);
        }
      });
    });

    // Clear all breakpoints
    const clearBps = root.querySelector("[data-clear-bps]");
    if (clearBps) {
      clearBps.addEventListener("click", () => {
        if (window.AbapMonaco && typeof window.AbapMonaco.clearBreakpoints === "function") {
          window.AbapMonaco.clearBreakpoints();
        }
      });
    }

    // Watchpoint operator toggles Value input
    const wpOp = root.querySelector("#dbg-wp-op");
    const wpVal = root.querySelector("#dbg-wp-val");
    if (wpOp && wpVal) {
      wpOp.addEventListener("change", () => {
        const isChanged = wpOp.value === "CHANGED";
        wpVal.disabled = isChanged;
        if (isChanged) wpVal.value = "";
      });
    }

    // Add watchpoint form
    const wpForm = root.querySelector("#dbg-wp-form");
    if (wpForm) {
      wpForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const vEl = root.querySelector("#dbg-wp-var");
        const oEl = root.querySelector("#dbg-wp-op");
        const valEl = root.querySelector("#dbg-wp-val");
        addWatchpoint(vEl ? vEl.value : "", oEl ? oEl.value : "CHANGED", valEl ? valEl.value : "");
      });
    }

    // Toggle / Delete watchpoint
    root.querySelectorAll("[data-toggle-wp]").forEach((chk) => {
      chk.addEventListener("change", () => {
        const id = chk.getAttribute("data-toggle-wp");
        const wp = state.watchpoints.find((w) => w.id === id);
        if (wp) wp.enabled = chk.checked;
      });
    });
    root.querySelectorAll("[data-del-wp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-wp");
        state.watchpoints = state.watchpoints.filter((w) => w.id !== id);
        render();
      });
    });
  }

  function init(hooks = {}) {
    state.hooks = hooks || {};
    state.container = hooks.container || document.getElementById("debugger-root");

    if (state.bpUnsubscribe) {
      state.bpUnsubscribe();
      state.bpUnsubscribe = null;
    }
    if (window.AbapMonaco && typeof window.AbapMonaco.onBreakpointsChange === "function") {
      state.bpUnsubscribe = window.AbapMonaco.onBreakpointsChange(() => {
        render();
      });
    }
    render();
  }

  window.SAPDebuggerUI = {
    init,
    armSlashH,
    isArmed: () => state.armed,
    disarmSlashH,
    isActive,
    startDebug,
    step,
    stopDebug,
    openWatchpointModal,
  };
})();
