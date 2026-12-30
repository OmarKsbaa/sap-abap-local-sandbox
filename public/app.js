/* ============================================================================
 * public/app.js
 * Main Controller for Offline SAP ABAP Local Sandbox Mini-IDE
 * Wires: Monaco, 4 Themes, SY-UNAME, 4-Hour Exam Timer, SE80 CRUD,
 * Syntax Check (Ctrl+F2), Pretty Printer (Shift+F1), Execution (F8),
 * Selection Screen, Interactive ALV Grid + Popups + F3 Back Stack,
 * Console, Adobe Form, ABAP Unit (Ctrl+Shift+U), ST22 Dump & ST05 SQL Trace,
 * SE11/SE16N Browser, FSD Markdown Briefs, and Resizable Splitters.
 * ============================================================================ */
(function () {
  "use strict";

  const LS_THEME = "abap_sandbox_theme";
  const LS_USER = "abap_sandbox_sy_uname";
  const LS_TIMER = "abap_sandbox_exam_timer_sec";
  const EXAM_DURATION_SEC = 4 * 60 * 60; // 4:00:00

  const state = {
    files: { programs: [], globals: [], fsds: [] },
    ddicTables: [],
    openTabs: [],         // [{ path, name, type, content, savedContent }]
    activePath: null,
    activeTheme: localStorage.getItem(LS_THEME) || "quartz-light",
    syUname: localStorage.getItem(LS_USER) || "OMAR",
    sessionId: null,
    lastRunPayload: null,
    selScreenSpec: null,
    selScreenPath: null,
    timerSec: Number(localStorage.getItem(LS_TIMER)) || EXAM_DURATION_SEC,
    timerRunning: false,
    timerHandle: null,
    ignoreEditorChange: false,
  };

  // ==================== DOM SHORTCUTS ====================
  const $ = (id) => document.getElementById(id);

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ==================== STATUS BAR & TOAST ====================
  function setStatus(type, text) {
    const icon = $("status-icon");
    const msg = $("status-text");
    const t = String(type || "I").toUpperCase();
    icon.className = `status-icon ${t.toLowerCase()}`;
    icon.textContent = t === "S" ? "✓" : t === "E" ? "!" : t === "W" ? "▲" : "i";
    msg.textContent = text;
  }

  function showToast(type, text, ms = 3600) {
    setStatus(type, text);
    const wrap = $("toast-container");
    const el = document.createElement("div");
    el.className = `toast ${String(type || "I").toLowerCase()}`;
    el.textContent = text;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  function showMessages(messages) {
    if (!Array.isArray(messages) || messages.length === 0) return;
    const last = messages[messages.length - 1];
    showToast(last.type || "I", last.text || String(last));
  }

  // ==================== MODAL HELPER ====================
  function openModal({ title, bodyEl, confirmText = "OK", onConfirm }) {
    const backdrop = $("modal-backdrop");
    const dialog = $("generic-modal");
    if (dialog) dialog.classList.remove("generic-modal-wide");
    $("modal-title").textContent = title;
    const body = $("modal-body");
    body.innerHTML = "";
    body.appendChild(bodyEl);

    const footer = $("modal-footer");
    footer.innerHTML = `
      <button type="button" class="sap-small-btn" id="mdl-cancel">Cancel</button>
      <button type="button" class="sap-small-btn primary" id="mdl-ok">${esc(confirmText)}</button>
    `;

    backdrop.classList.remove("hidden");

    const close = () => {
      backdrop.classList.add("hidden");
      if (dialog) dialog.classList.remove("generic-modal-wide");
    };
    footer.querySelector("#mdl-cancel").addEventListener("click", close);
    $("modal-close").onclick = close;
    footer.querySelector("#mdl-ok").addEventListener("click", async () => {
      if (onConfirm) {
        const res = await onConfirm();
        if (res === false) return;
      }
      close();
    });
  }

  // ==================== CROSS-WINDOW SYNC (/o MULTI-WINDOW) ====================
  const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("sap_abap_sandbox_sync") : null;
  function broadcastSync(kind) {
    try {
      syncChannel?.postMessage({ kind, ts: Date.now() });
    } catch {
      // ignore
    }
  }
  if (syncChannel) {
    syncChannel.onmessage = (ev) => {
      const kind = ev?.data?.kind;
      if (kind === "files") { loadFiles(); loadCompletionCatalog(true); }
      else if (kind === "ddic") { loadDdicTables(); loadCompletionCatalog(true); }
      else if (kind === "sfp") window.SAPSfpDesigner?.loadForms?.();
    };
  }

  // ==================== THEME SWITCHER ====================
  function applyTheme(theme) {
    state.activeTheme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(LS_THEME, theme);
    const sel = $("theme-select");
    if (sel) sel.value = theme;
    window.AbapMonaco.setTheme(theme);
  }

  // ==================== SY-UNAME SWITCHER ====================
  function applySyUname(user) {
    const clean = String(user || "OMAR").trim().toUpperCase().slice(0, 12) || "OMAR";
    state.syUname = clean;
    localStorage.setItem(LS_USER, clean);
    $("status-user").textContent = `USER: ${clean}`;
    const sel = $("sy-uname-select");
    const customIn = $("sy-uname-custom");
    if (["OMAR", "ISLAM", "DEVELOPER"].includes(clean)) {
      sel.value = clean;
      customIn.classList.add("hidden");
    } else {
      sel.value = "CUSTOM";
      customIn.value = clean;
      customIn.classList.remove("hidden");
    }
  }

  // ==================== 4-HOUR EXAM COUNTDOWN TIMER ====================
  function formatTimer(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = String(Math.floor(s / 3600)).padStart(2, "0");
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const r = String(s % 60).padStart(2, "0");
    return `${h}:${m}:${r}`;
  }

  function renderTimer() {
    $("timer-display").textContent = formatTimer(state.timerSec);
    const box = $("exam-timer");
    box.classList.toggle("running", state.timerRunning);
    box.classList.toggle("warning", state.timerSec <= 30 * 60 && state.timerSec > 10 * 60);
    box.classList.toggle("urgent", state.timerSec <= 10 * 60);
    $("timer-toggle").textContent = state.timerRunning ? "❚❚" : "▶";
  }

  function toggleTimer() {
    state.timerRunning = !state.timerRunning;
    if (state.timerRunning) {
      state.timerHandle = setInterval(() => {
        if (state.timerSec > 0) {
          state.timerSec -= 1;
          localStorage.setItem(LS_TIMER, String(state.timerSec));
          renderTimer();
          if (state.timerSec === 0) {
            toggleTimer();
            showToast("W", "4-Hour Exam Timer Finished!", 6000);
          }
        }
      }, 1000);
    } else if (state.timerHandle) {
      clearInterval(state.timerHandle);
      state.timerHandle = null;
    }
    renderTimer();
  }

  function resetTimer() {
    if (state.timerRunning) toggleTimer();
    state.timerSec = EXAM_DURATION_SEC;
    localStorage.setItem(LS_TIMER, String(state.timerSec));
    renderTimer();
  }

  // ==================== OUTPUT & SIDEBAR TAB SWITCHING ====================
  function toggleSidebar(forceState) {
    const sidebar = $("se80-sidebar");
    const splitter = $("sidebar-splitter");
    const btn = $("btn-toggle-sidebar");
    if (!sidebar) return;
    const willCollapse = typeof forceState === "boolean" ? forceState : !sidebar.classList.contains("collapsed");
    sidebar.classList.toggle("collapsed", willCollapse);
    if (splitter) splitter.classList.toggle("hidden", willCollapse);
    if (btn) {
      btn.classList.toggle("sidebar-hidden", willCollapse);
      btn.title = willCollapse ? "Show Left Sidebar (Ctrl+B)" : "Hide Left Sidebar (Ctrl+B)";
    }
    setTimeout(() => window.AbapMonaco.layout(), 160);
  }

  function switchSidebarTab(name) {
    const sidebar = $("se80-sidebar");
    if (sidebar && sidebar.classList.contains("collapsed")) toggleSidebar(false);
    document.querySelectorAll(".snav-tab").forEach((b) => b.classList.toggle("active", b.dataset.side === name));
    document.querySelectorAll(".sidebar-panel").forEach((p) => p.classList.toggle("active", p.id === `side-panel-${name}`));
  }

  function syncOutputCtrlButtons() {
    const pane = $("output-pane");
    const toggleBtn = $("btn-toggle-output");
    const maxBtn = $("btn-maximize-output");
    if (!pane) return;
    const isCollapsed = pane.classList.contains("collapsed");
    const isMax = pane.classList.contains("maximized");
    if (toggleBtn) {
      toggleBtn.textContent = isCollapsed ? "▴" : "▾";
      toggleBtn.classList.toggle("active-toggle", isCollapsed);
      toggleBtn.title = isCollapsed ? "Expand Output Pane (Ctrl+J)" : "Collapse Output Pane (Ctrl+J)";
    }
    if (maxBtn) {
      maxBtn.textContent = isMax ? "⤡" : "⤢";
      maxBtn.classList.toggle("active-toggle", isMax);
      maxBtn.title = isMax ? "Restore Output Pane Size" : "Maximize Output Pane";
    }
  }

  function toggleOutputPane(forceCollapsed) {
    const pane = $("output-pane");
    if (!pane) return;
    const willCollapse = typeof forceCollapsed === "boolean" ? forceCollapsed : !pane.classList.contains("collapsed");
    pane.classList.toggle("collapsed", willCollapse);
    if (willCollapse) pane.classList.remove("maximized");
    syncOutputCtrlButtons();
    setTimeout(() => window.AbapMonaco.layout(), 30);
  }

  function switchOutputTab(name) {
    document.querySelectorAll(".out-tab").forEach((b) => b.classList.toggle("active", b.dataset.out === name));
    document.querySelectorAll(".out-panel").forEach((p) => p.classList.toggle("active", p.id === `out-panel-${name}`));
    $("output-pane").classList.remove("collapsed");
    syncOutputCtrlButtons();
    setTimeout(() => window.AbapMonaco.layout(), 30);
  }

  // ==================== OFFLINE MARKDOWN RENDERER (FOR FSD BRIEFS) ====================
  function renderMarkdown(md) {
    const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    let html = "";
    let inCode = false;
    let inList = false;
    let inTable = false;

    const inlineFmt = (s) =>
      esc(s)
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>");

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.trim().startsWith("```")) {
        if (inList) { html += "</ul>"; inList = false; }
        if (inTable) { html += "</tbody></table>"; inTable = false; }
        html += inCode ? "</code></pre>" : "<pre><code>";
        inCode = !inCode;
        continue;
      }
      if (inCode) {
        html += esc(line) + "\n";
        continue;
      }
      if (/^\|.*\|$/.test(line.trim())) {
        if (inList) { html += "</ul>"; inList = false; }
        if (/^\|[\s\-:|]+\|$/.test(line.trim())) continue;
        const cells = line.trim().slice(1, -1).split("|").map((c) => c.trim());
        if (!inTable) {
          html += "<table><thead><tr>" + cells.map((c) => `<th>${inlineFmt(c)}</th>`).join("") + "</tr></thead><tbody>";
          inTable = true;
        } else {
          html += "<tr>" + cells.map((c) => `<td>${inlineFmt(c)}</td>`).join("") + "</tr>";
        }
        continue;
      } else if (inTable) {
        html += "</tbody></table>";
        inTable = false;
      }

      if (/^###\s+/.test(line)) {
        if (inList) { html += "</ul>"; inList = false; }
        html += `<h3>${inlineFmt(line.replace(/^###\s+/, ""))}</h3>`;
      } else if (/^##\s+/.test(line)) {
        if (inList) { html += "</ul>"; inList = false; }
        html += `<h2>${inlineFmt(line.replace(/^##\s+/, ""))}</h2>`;
      } else if (/^#\s+/.test(line)) {
        if (inList) { html += "</ul>"; inList = false; }
        html += `<h1>${inlineFmt(line.replace(/^#\s+/, ""))}</h1>`;
      } else if (/^\s*[-*]\s+/.test(line)) {
        if (!inList) { html += "<ul>"; inList = true; }
        html += `<li>${inlineFmt(line.replace(/^\s*[-*]\s+/, ""))}</li>`;
      } else if (line.trim() === "") {
        if (inList) { html += "</ul>"; inList = false; }
      } else {
        if (inList) { html += "</ul>"; inList = false; }
        html += `<p>${inlineFmt(line)}</p>`;
      }
    }
    if (inCode) html += "</code></pre>";
    if (inList) html += "</ul>";
    if (inTable) html += "</tbody></table>";
    return html;
  }

  // ==================== API LOADERS ====================
  async function loadFiles() {
    try {
      const res = await fetch("/api/files");
      const data = await res.json();
      state.files = {
        programs: Array.isArray(data.programs) ? data.programs : [],
        globals: Array.isArray(data.globals) ? data.globals : [],
        fsds: Array.isArray(data.fsds) ? data.fsds : [],
      };
      window.AbapMonaco.updateGlobalClasses(state.files.globals);
      renderSidebarTrees();
    } catch (err) {
      showToast("E", `Failed to load workspace files: ${err.message}`);
    }
  }

  async function loadDdicTables() {
    try {
      const res = await fetch("/api/db/tables");
      const data = await res.json();
      state.ddicTables = Array.isArray(data.tables) ? data.tables : [];
      window.AbapMonaco.updateDdicTables(state.ddicTables);
      renderDdicTree();
    } catch (err) {
      showToast("E", `Failed to load DDIC tables: ${err.message}`);
    }
  }

  async function loadCompletionCatalog(refresh = false) {
    try {
      const res = await fetch(`/api/completion/catalog${refresh ? "?refresh=1" : ""}`);
      const data = await res.json();
      if (data.ok) {
        window.AbapMonaco.updateCompletionCatalog(data);
      }
    } catch {
      // Non-fatal
    }
  }

  // ==================== SIDEBAR RENDERERS ====================
  function renderSidebarTrees() {
    const q = ($("tree-filter").value || "").trim().toLowerCase();

    const progList = $("list-programs");
    const progs = state.files.programs.filter((p) => !q || (p.name || p.path).toLowerCase().includes(q));
    $("count-programs").textContent = String(state.files.programs.length);
    progList.innerHTML = progs.map((p) => `
      <li class="tree-item ${state.activePath === p.path ? "active" : ""}" data-path="${esc(p.path)}" title="${esc(p.path)}">
        <span class="obj-badge prog">PRG</span>
        <span class="obj-name">${esc(p.name || p.path)}</span>
        <button class="obj-del" data-del="${esc(p.path)}" title="Delete">✕</button>
      </li>
    `).join("");

    progList.querySelectorAll(".tree-item").forEach((li) => {
      li.addEventListener("click", (e) => {
        if (e.target.closest(".obj-del")) return;
        openFile(li.dataset.path);
      });
    });
    progList.querySelectorAll(".obj-del").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteFile(btn.dataset.del);
      });
    });

    const globList = $("list-globals");
    const globs = state.files.globals.filter((g) => !q || (g.name || g.path).toLowerCase().includes(q));
    $("count-globals").textContent = String(state.files.globals.length);
    globList.innerHTML = globs.map((g) => {
      const isIntf = String(g.type || "").toUpperCase() === "INTF" || String(g.path || "").includes(".intf.");
      return `
        <li class="tree-item ${state.activePath === g.path ? "active" : ""}" data-path="${esc(g.path)}" title="${esc(g.path)}">
          <span class="obj-badge ${isIntf ? "intf" : "clas"}">${isIntf ? "INTF" : "CLS"}</span>
          <span class="obj-name">${esc(g.name || g.path)}</span>
          <button class="obj-del" data-del="${esc(g.path)}" title="Delete">✕</button>
        </li>
      `;
    }).join("");

    globList.querySelectorAll(".tree-item").forEach((li) => {
      li.addEventListener("click", (e) => {
        if (e.target.closest(".obj-del")) return;
        const gPath = li.dataset.path;
        const gName = extractGlobalObjectName(gPath);
        if (window.SAPSe24UI && gName) {
          hideEditorOverlays();
          $("active-tcode").textContent = "SE24";
          window.SAPSe24UI.open(gName);
        } else {
          openFile(gPath);
        }
      });
    });
    globList.querySelectorAll(".obj-del").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteFile(btn.dataset.del);
      });
    });

    // FSD Briefs list
    const fsdList = $("list-fsds");
    fsdList.innerHTML = state.files.fsds.map((f) => `
      <li class="tree-item fsd-item" data-fsd-path="${esc(f.path || ("workspace/fsds/" + f.filename))}" data-fsd-title="${esc(f.title || f.filename)}">
        <span class="obj-badge fsd">FSD</span>
        <span class="obj-name">${esc(f.title || f.filename)}</span>
      </li>
    `).join("");

    fsdList.querySelectorAll(".tree-item").forEach((li) => {
      li.addEventListener("click", () => openFsdDoc(li.dataset.fsdPath, li.dataset.fsdTitle));
    });
  }

  function renderDdicTree() {
    const q = ($("ddic-filter").value || "").trim().toLowerCase();
    const list = $("list-ddic-tables");
    const items = state.ddicTables.filter((t) => !q || t.name.toLowerCase().includes(q) || (t.description || "").toLowerCase().includes(q));
    list.innerHTML = items.map((t) => `
      <li class="tree-item" data-table="${esc(t.name)}" title="${esc(t.description || t.name)}">
        <span class="obj-badge ${t.isCustomZ ? "ztbl" : "tabl"}">${t.isCustomZ ? "Z" : "TB"}</span>
        <span class="obj-name">${esc(t.name)}</span>
        <span class="obj-meta">${t.rowCount ?? 0}</span>
      </li>
    `).join("");

    list.querySelectorAll(".tree-item").forEach((li) => {
      li.addEventListener("click", () => {
        const meta = state.ddicTables.find((t) => t.name === li.dataset.table);
        if (!meta) return;
        hideEditorOverlays();
        $("active-tcode").textContent = "SE16N";
        window.DdicBrowser.openTable($("ddic-main-view"), meta, "data", () => {
          $("active-tcode").textContent = "SE38";
          window.AbapMonaco.layout();
        });
      });
    });
  }

  // ==================== FILE TABS & CRUD ====================
  function getActiveTab() {
    return state.openTabs.find((t) => t.path === state.activePath) || null;
  }

  function renderTabs() {
    const bar = $("editor-tabs");
    bar.innerHTML = state.openTabs.map((tab) => {
      const dirty = tab.content !== tab.savedContent;
      return `
        <button class="editor-tab ${tab.path === state.activePath ? "active" : ""}" data-path="${esc(tab.path)}" title="${esc(tab.path)}">
          <span>${esc(tab.name)}</span>
          ${dirty ? '<span class="dirty-dot" title="Unsaved changes">●</span>' : ""}
          <span class="tab-close" data-close="${esc(tab.path)}" title="Close Tab">✕</span>
        </button>
      `;
    }).join("");

    bar.querySelectorAll(".editor-tab").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const closePath = e.target.closest(".tab-close")?.dataset.close;
        if (closePath) {
          closeTab(closePath);
          return;
        }
        activateTab(btn.dataset.path);
      });
    });
  }

  function extractGlobalObjectName(path) {
    const base = String(path || "").split("/").pop() || "";
    const m = base.match(/^([a-z0-9_]+)\.(clas|intf)\.abap$/i);
    return m ? m[1].toUpperCase() : "";
  }

  function hideEditorOverlays() {
    $("ddic-main-view").classList.add("hidden");
    $("fsd-main-view").classList.add("hidden");
    if (window.SAPSe24UI?.isOpen()) window.SAPSe24UI.close();
    else $("se24-main-view")?.classList.add("hidden");
    if (window.SAPSfpDesigner?.isOpen()) window.SAPSfpDesigner.close();
    else $("sfp-main-view")?.classList.add("hidden");
  }

  function activateTab(path) {
    const tab = state.openTabs.find((t) => t.path === path);
    if (!tab) return;
    hideEditorOverlays();
    state.activePath = tab.path;
    state.ignoreEditorChange = true;
    window.AbapMonaco.setValue(tab.content);
    state.ignoreEditorChange = false;
    window.AbapMonaco.setMarkers([]);
    window.AbapMonaco.setCurrentFile?.(tab.name);
    $("crumb-object").textContent = tab.path;
    const crumbStatus = $("crumb-status");
    if (crumbStatus) {
      crumbStatus.textContent = "Ready";
      crumbStatus.className = "crumb-pill";
    }
    $("active-tcode").textContent = tab.path.includes("global/") ? "SE24" : "SE38";
    renderTabs();
    renderSidebarTrees();
    window.AbapMonaco.layout();
  }

  function closeTab(path) {
    const idx = state.openTabs.findIndex((t) => t.path === path);
    if (idx === -1) return;
    state.openTabs.splice(idx, 1);
    if (state.activePath === path) {
      const next = state.openTabs[Math.max(0, idx - 1)];
      if (next) activateTab(next.path);
      else {
        state.activePath = null;
        window.AbapMonaco.setValue("");
        $("crumb-object").textContent = "No object open";
        renderTabs();
        renderSidebarTrees();
      }
    } else {
      renderTabs();
    }
  }

  async function openFile(path) {
    const existing = state.openTabs.find((t) => t.path === path);
    if (existing) {
      activateTab(path);
      return;
    }
    try {
      const res = await fetch(`/api/file?path=${encodeURIComponent(path)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const name = path.split("/").pop();
      state.openTabs.push({
        path: data.path || path,
        name,
        type: data.type || "prog",
        content: data.content || "",
        savedContent: data.content || "",
      });
      activateTab(data.path || path);
      setStatus("I", `Opened ${path}`);
    } catch (err) {
      showToast("E", `Failed to open ${path}: ${err.message}`);
    }
  }

  async function saveActiveFile() {
    const tab = getActiveTab();
    if (!tab) return;
    tab.content = window.AbapMonaco.getValue();
    try {
      const res = await fetch("/api/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: tab.path, content: tab.content }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      tab.savedContent = tab.content;
      renderTabs();
      broadcastSync("files");
      showToast("S", `Saved ${tab.path}`);
    } catch (err) {
      showToast("E", `Save failed: ${err.message}`);
    }
  }

  async function deleteFile(path) {
    if (!confirm(`Delete ${path}?`)) return;
    try {
      const res = await fetch(`/api/file?path=${encodeURIComponent(path)}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      closeTab(path);
      await loadFiles();
      showToast("S", `Deleted ${path}`);
    } catch (err) {
      showToast("E", `Delete failed: ${err.message}`);
    }
  }

  function openNewProgramModal() {
    const body = document.createElement("div");
    body.innerHTML = `
      <div class="form-field">
        <label for="np-name">Program Name (SE38, e.g. Z_MY_REPORT)</label>
        <input id="np-name" type="text" placeholder="Z_PRACTICE_01" style="font-family:var(--font-mono);text-transform:uppercase" />
      </div>
    `;
    openModal({
      title: "SE38 — Create New ABAP Program",
      bodyEl: body,
      confirmText: "Create",
      async onConfirm() {
        const raw = body.querySelector("#np-name").value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
        if (!raw) return false;
        const path = `programs/${raw}.prog.abap`;
        const template = `REPORT ${raw}.\n\nSTART-OF-SELECTION.\n  WRITE: / 'Hello from ${raw.toUpperCase()}!'.\n`;
        const res = await fetch("/api/file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path, content: template }),
        });
        if (!res.ok) { showToast("E", "Failed to create program."); return false; }
        await loadFiles();
        const found = state.files.programs.find((p) => p.path.endsWith(`${raw}.prog.abap`));
        await openFile(found ? found.path : path);
        showToast("S", `Created ${raw.toUpperCase()}`);
        return true;
      },
    });
  }

  function openNewGlobalModal() {
    const body = document.createElement("div");
    body.style.display = "flex";
    body.style.flexDirection = "column";
    body.style.gap = "10px";
    body.innerHTML = `
      <div class="form-field">
        <label for="ng-type">Object Type (SE24)</label>
        <select id="ng-type">
          <option value="CLAS">Global Class (ZCL_*)</option>
          <option value="INTF">Global Interface (ZIF_*)</option>
        </select>
      </div>
      <div class="form-field">
        <label for="ng-name">Object Name</label>
        <input id="ng-name" type="text" placeholder="ZCL_MY_SERVICE" style="font-family:var(--font-mono);text-transform:uppercase" />
      </div>
    `;
    openModal({
      title: "SE24 — Create Global Class / Interface",
      bodyEl: body,
      confirmText: "Create",
      async onConfirm() {
        const type = body.querySelector("#ng-type").value;
        const raw = body.querySelector("#ng-name").value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
        if (!raw) return false;
        const isIntf = type === "INTF";
        const path = `global/${raw}.${isIntf ? "intf" : "clas"}.abap`;
        const content = isIntf
          ? `INTERFACE ${raw} PUBLIC.\n  METHODS execute RETURNING VALUE(rv_ok) TYPE abap_bool.\nENDINTERFACE.\n`
          : `CLASS ${raw} DEFINITION PUBLIC FINAL CREATE PUBLIC.\n  PUBLIC SECTION.\n    METHODS get_greeting RETURNING VALUE(rv_text) TYPE string.\nENDCLASS.\n\nCLASS ${raw} IMPLEMENTATION.\n  METHOD get_greeting.\n    rv_text = 'Hello from ${raw.toUpperCase()}'.\n  ENDMETHOD.\nENDCLASS.\n`;
        const res = await fetch("/api/file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path, content }),
        });
        if (!res.ok) { showToast("E", "Failed to create global object."); return false; }
        await loadFiles();
        const found = state.files.globals.find((g) => g.path.endsWith(`${raw}.${isIntf ? "intf" : "clas"}.abap`));
        await openFile(found ? found.path : path);
        showToast("S", `Created ${raw.toUpperCase()}`);
        return true;
      },
    });
  }

  async function openFsdDoc(path, title) {
    try {
      const res = await fetch(`/api/file?path=${encodeURIComponent(path)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      hideEditorOverlays();
      const view = $("fsd-main-view");
      view.innerHTML = `
        <div class="ddic-header-bar">
          <span class="obj-badge fsd">FSD</span>
          <span class="ddic-title" style="font-family:var(--font-ui)">${esc(title || path)}</span>
          <div class="ddic-tabs">
            <button class="ddic-tab-btn" id="fsd-close-btn">✕ Close Brief</button>
          </div>
        </div>
        <div class="fsd-doc">${renderMarkdown(data.content || "")}</div>
      `;
      view.classList.remove("hidden");
      view.querySelector("#fsd-close-btn").addEventListener("click", () => {
        view.classList.add("hidden");
        window.AbapMonaco.layout();
      });
    } catch (err) {
      showToast("E", `Failed to load FSD brief: ${err.message}`);
    }
  }

  // ==================== CHECK, FORMAT, RUN, UNIT TEST ====================
  function renderProblems(issues) {
    const list = Array.isArray(issues) ? issues : [];
    const errors = list.filter((i) => String(i.severity).toLowerCase().includes("error")).length;
    const warns = list.filter((i) => String(i.severity).toLowerCase().includes("warn")).length;

    const badge = $("badge-problems");
    badge.textContent = String(list.length);
    badge.className = `badge ${errors > 0 ? "badge-danger" : warns > 0 ? "badge-warn" : "badge-ok"}`;

    const crumb = $("crumb-status");
    if (errors > 0) {
      crumb.textContent = `${errors} error${errors > 1 ? "s" : ""}`;
      crumb.className = "crumb-pill err";
    } else if (warns > 0) {
      crumb.textContent = `${warns} warning${warns > 1 ? "s" : ""}`;
      crumb.className = "crumb-pill warn";
    } else {
      crumb.textContent = "Syntax OK";
      crumb.className = "crumb-pill ok";
    }

    window.AbapMonaco.setMarkers(list);

    const empty = $("problems-empty");
    const table = $("problems-table");
    const tbody = $("problems-tbody");
    if (list.length === 0) {
      empty.classList.remove("hidden");
      table.classList.add("hidden");
      return;
    }
    empty.classList.add("hidden");
    table.classList.remove("hidden");
    tbody.innerHTML = list.map((iss, idx) => {
      const sev = String(iss.severity || "Error").toLowerCase();
      const sevCls = sev.includes("warn") ? "warning" : sev.includes("info") ? "info" : "error";
      const catLabel = iss.category || iss.key || "";
      const detailHtml = (iss.explanation || iss.fix)
        ? `<div class="prob-detail">
             ${iss.explanation ? `<div class="prob-why"><span class="prob-tag why">Why</span> ${esc(iss.explanation)}</div>` : ""}
             ${iss.fix ? `<div class="prob-fix"><span class="prob-tag fix">Fix</span> <code>${esc(iss.fix)}</code></div>` : ""}
           </div>`
        : "";
      return `
        <tr data-idx="${idx}">
          <td><span class="sev-pill ${sevCls}">${esc(iss.severity || "Error")}</span></td>
          <td style="font-family:var(--font-mono);white-space:nowrap">${iss.start?.row || 1}:${iss.start?.col || 1}</td>
          <td style="font-family:var(--font-mono);color:var(--fg-muted);white-space:nowrap" title="${esc(iss.key || "")}">${esc(catLabel)}</td>
          <td>
            <div class="prob-msg">${esc(iss.message || "")}</div>
            ${detailHtml}
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll("tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        const iss = list[Number(tr.dataset.idx)];
        if (iss) window.AbapMonaco.jumpTo(iss.start?.row || 1, iss.start?.col || 1);
      });
    });
  }

  // Debounced live background syntax check (updates red squiggles & Problems tab automatically as you type/fix!)
  let liveCheckTimer = null;
  let liveCheckSeq = 0;
  function scheduleLiveSyntaxCheck() {
    if (liveCheckTimer) clearTimeout(liveCheckTimer);
    liveCheckTimer = setTimeout(async () => {
      const tab = getActiveTab();
      if (!tab || !/\.abap$/i.test(tab.name || tab.path || "")) return;
      const mySeq = ++liveCheckSeq;
      const code = window.AbapMonaco.getValue();
      try {
        const res = await fetch("/api/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: tab.name, code }),
        });
        if (mySeq !== liveCheckSeq) return; // stale response
        const curTab = getActiveTab();
        if (!curTab || curTab.path !== tab.path) return;
        const data = await res.json();
        renderProblems(data.issues || []);
      } catch {
        // silent background check
      }
    }, 650);
  }

  async function runCheck() {
    const tab = getActiveTab();
    if (!tab) return;
    const code = window.AbapMonaco.getValue();
    $("btn-check").disabled = true;
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: tab.name, code }),
      });
      const data = await res.json();
      renderProblems(data.issues || []);
      if (data.ok) showToast("S", `Check OK — 0 errors (${data.warnings || 0} warning(s))`);
      else {
        showToast("E", `Syntax/Type Check: ${data.errors || 0} error(s), ${data.warnings || 0} warning(s)`);
        switchOutputTab("problems");
      }
    } catch (err) {
      showToast("E", `Check request failed: ${err.message}`);
    } finally {
      $("btn-check").disabled = false;
    }
  }

  // SAP SE38/SE24 Activate (Ctrl+F3): Save + Syntax/Type Check + Refresh Catalog
  let activatingInFlight = false;
  async function activateActiveObject() {
    if (activatingInFlight) return;
    activatingInFlight = true;
    try {
      if (window.SAPSe24UI?.isOpen?.()) {
        await window.SAPSe24UI.save();
        return;
      }
      if (window.SAPSfpDesigner?.isOpen?.()) {
        await window.SAPSfpDesigner.saveForm();
        return;
      }
      const tab = getActiveTab();
      if (!tab) return;
      const btn = $("btn-activate");
      if (btn) btn.disabled = true;
      tab.content = window.AbapMonaco.getValue();
      try {
        // 1. Save file
        const saveRes = await fetch("/api/file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: tab.path, content: tab.content }),
        });
        const saveData = await saveRes.json();
        if (!saveRes.ok || !saveData.ok) throw new Error(saveData.error || `Save HTTP ${saveRes.status}`);
        tab.savedContent = tab.content;
        renderTabs();
        broadcastSync("files");
        if (tab.path.includes("global/")) loadCompletionCatalog(true);

        // 2. Syntax & Type Check
        const chkRes = await fetch("/api/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: tab.name, code: tab.content }),
        });
        const chkData = await chkRes.json();
        renderProblems(chkData.issues || []);

        if (chkData.ok) {
          const crumb = $("crumb-status");
          if (crumb) {
            crumb.textContent = "Active";
            crumb.className = "crumb-pill ok";
          }
          const warnNote = chkData.warnings > 0 ? `, ${chkData.warnings} warning(s)` : "";
          showToast("S", `Activated ${tab.name.toUpperCase()} — Saved + 0 errors${warnNote}`);
        } else {
          showToast("E", `Saved ${tab.name}, but activation found ${chkData.errors || 0} error(s)`);
          switchOutputTab("problems");
        }
      } catch (err) {
        showToast("E", `Activate failed: ${err.message}`);
      } finally {
        if (btn) btn.disabled = false;
      }
    } finally {
      activatingInFlight = false;
    }
  }

  async function runFormat() {
    const tab = getActiveTab();
    if (!tab) return;
    const code = window.AbapMonaco.getValue();
    $("btn-format").disabled = true;
    try {
      const res = await fetch("/api/format", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: tab.name, code }),
      });
      const data = await res.json();
      if (data.ok && typeof data.formattedCode === "string") {
        if (window.AbapMonaco.replaceValuePreservingUndo) {
          window.AbapMonaco.replaceValuePreservingUndo(data.formattedCode);
        } else {
          window.AbapMonaco.setValue(data.formattedCode);
        }
        showToast("S", "Pretty Printer applied (Ctrl+Z to undo)");
      } else {
        showToast("E", data.error || "Pretty Printer failed");
      }
    } catch (err) {
      showToast("E", `Format failed: ${err.message}`);
    } finally {
      $("btn-format").disabled = false;
    }
  }

  function renderDiagnostics(dump, sqlLog) {
    // ST22 Dump
    const dumpBadge = $("badge-dump");
    const st22Body = $("st22-body");
    if (dump) {
      dumpBadge.classList.remove("hidden");
      st22Body.className = "";
      st22Body.innerHTML = `
        <div class="st22-dump-card">
          <div class="st22-exc-title">⚡ ${esc(dump.exceptionClass || "RUNTIME_ERROR")} — ${esc(dump.shortText || "Short dump")}</div>
          <div style="font-size:12px">Program: <code>${esc(dump.program || "")}</code> · Line: <code>${esc(dump.line ?? "?")}</code></div>
          ${dump.sourceSnippet ? `<pre class="st22-snippet">${esc(dump.sourceSnippet)}</pre>` : ""}
          ${Array.isArray(dump.stack) && dump.stack.length > 0
            ? `<div style="font-weight:700;font-size:11.5px;margin-top:6px">Call Stack:</div><ol class="st22-stack">${dump.stack.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`
            : ""}
        </div>
      `;
      if (dump.line) {
        st22Body.querySelector(".st22-dump-card").style.cursor = "pointer";
        st22Body.querySelector(".st22-dump-card").addEventListener("click", () => window.AbapMonaco.jumpTo(dump.line, 1));
      }
    } else {
      dumpBadge.classList.add("hidden");
      st22Body.className = "panel-empty-sm";
      st22Body.textContent = "No runtime dumps.";
    }

    // ST05 SQL Trace
    const logs = Array.isArray(sqlLog) ? sqlLog : [];
    const warnCount = logs.filter((l) => l.warning).length;
    const sqlBadge = $("badge-sql");
    sqlBadge.textContent = String(logs.length);
    sqlBadge.classList.toggle("hidden", logs.length === 0);
    sqlBadge.className = `badge ${warnCount > 0 ? "badge-warn" : "badge-info"}${logs.length === 0 ? " hidden" : ""}`;
    $("st05-summary").textContent = `${logs.length} quer${logs.length === 1 ? "y" : "ies"}${warnCount ? ` · ${warnCount} N+1 warning(s)!` : ""}`;

    const st05Body = $("st05-body");
    if (logs.length === 0) {
      st05Body.className = "panel-empty-sm";
      st05Body.textContent = "No SQL queries traced in last run.";
    } else {
      st05Body.className = "";
      st05Body.innerHTML = `
        <table class="data-table" style="font-family:var(--font-mono);font-size:11.5px">
          <thead>
            <tr>
              <th style="width:36px">#</th>
              <th>SQL Statement</th>
              <th style="width:65px">Rows</th>
              <th style="width:65px">ms</th>
            </tr>
          </thead>
          <tbody>
            ${logs.map((l, i) => `
              <tr class="${l.warning ? "sql-warn-row" : ""}">
                <td>${i + 1}</td>
                <td>${esc(l.sql)}${l.warning ? `<span class="sql-warn-badge">⚠ ${esc(l.warning)}</span>` : ""}</td>
                <td style="text-align:right">${esc(l.rows ?? 0)}</td>
                <td style="text-align:right">${esc(Number(l.ms ?? 0).toFixed(2))}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      `;
    }
  }

  function applyRunResult(data) {
    state.lastRunPayload = data;
    if (data.sessionId) state.sessionId = data.sessionId;
    if (typeof data.timingMs === "number") {
      $("exec-timing").textContent = `${Math.round(data.timingMs)} ms`;
    }

    if (Array.isArray(data.issues)) renderProblems(data.issues);

    // Console
    const consoleLines = Array.isArray(data.console) ? data.console : [];
    $("badge-console").textContent = String(consoleLines.length);
    const consoleRoot = $("console-root");
    if (consoleLines.length === 0) {
      consoleRoot.innerHTML = `<div class="panel-empty">No console output.</div>`;
    } else {
      consoleRoot.innerHTML = consoleLines.map((ln) => `<div class="console-line">${esc(ln)}</div>`).join("");
    }

    // ALV Grids + Modal Popup + Navigation Stack
    const alvs = Array.isArray(data.alvs) ? data.alvs : [];
    $("badge-alv").textContent = String(alvs.length);
    window.AlvGridRenderer.render($("alv-root"), data, {
      onEvent: sendAlvEvent,
      onBack: (gridId) => sendAlvEvent({ gridId, event: "USER_COMMAND", ucomm: "BACK" }),
      onClosePopup: () => sendAlvEvent({ gridId: data.activePopupAlv?.gridId || "popup", event: "USER_COMMAND", ucomm: "CANCEL" }),
    });

    // Adobe Form Vouchers
    const forms = Array.isArray(data.forms) ? data.forms : [];
    $("badge-form").textContent = String(forms.length);
    window.FormPreviewRenderer.render($("form-root"), forms, state.syUname);

    // Diagnostics (ST22 & ST05)
    renderDiagnostics(data.dump || null, data.sqlLog || []);

    // Messages toast
    showMessages(data.messages);
    if (data.ok && !data.dump && (!Array.isArray(data.messages) || data.messages.length === 0)) {
      const parts = [];
      if (alvs.length > 0) parts.push(`${alvs.length} ALV grid${alvs.length > 1 ? "s" : ""}`);
      if (forms.length > 0) parts.push(`${forms.length} form page${forms.length > 1 ? "s" : ""}`);
      if (consoleLines.length > 0) parts.push(`${consoleLines.length} console line${consoleLines.length > 1 ? "s" : ""}`);
      const timing = typeof data.timingMs === "number" ? ` in ${Math.round(data.timingMs)} ms` : "";
      setStatus("S", `Executed OK${parts.length ? " — " + parts.join(", ") : ""}${timing}`);
    }

    // Auto-select best output tab
    if (data.dump) {
      switchOutputTab("diag");
      showToast("E", `ST22 Short Dump: ${data.dump.exceptionClass || "RUNTIME_ERROR"}`);
    } else if (alvs.length > 0) {
      switchOutputTab("alv");
    } else if (forms.length > 0) {
      switchOutputTab("form");
    } else if (consoleLines.length > 0) {
      switchOutputTab("console");
    } else if (Array.isArray(data.issues) && data.issues.some((i) => String(i.severity).toLowerCase().includes("error"))) {
      switchOutputTab("problems");
    }
  }

  function syncDebugButtonState() {
    const btn = $("btn-debug");
    const badge = $("badge-debug");
    const armed = Boolean(window.SAPDebuggerUI?.isArmed?.());
    const active = Boolean(window.SAPDebuggerUI?.isActive?.());
    if (btn) {
      btn.classList.toggle("armed", armed && !active);
      btn.classList.toggle("active", active);
    }
    if (badge) {
      badge.classList.toggle("hidden", !active && !armed);
      badge.textContent = active ? "PAUSED" : "/h ARMED";
      badge.className = `badge ${active ? "badge-warn" : "badge-info"}${!active && !armed ? " hidden" : ""}`;
    }
  }

  async function startDebuggerSession(selection, stopOnEntry = true) {
    const tab = getActiveTab();
    if (!tab) { showToast("W", "Open an ABAP program first."); return; }
    if (!window.SAPDebuggerUI?.startDebug) {
      showToast("E", "Debugger module not loaded.");
      return;
    }
    const code = window.AbapMonaco.getValue();
    hideEditorOverlays();
    window.AlvGridRenderer.resetState();
    await window.SAPDebuggerUI.startDebug({
      filename: tab.name,
      code,
      selection: selection || {},
      syUname: state.syUname,
      stopOnEntry,
    });
    syncDebugButtonState();
  }

  async function executeWithSelection(selection) {
    const tab = getActiveTab();
    if (!tab) return;
    // Phase 2: /h armed automatically enters Debugger on Execute!
    if (window.SAPDebuggerUI?.isArmed?.()) {
      window.SAPDebuggerUI.disarmSlashH?.();
      syncDebugButtonState();
      await startDebuggerSession(selection, true);
      return;
    }
    const code = window.AbapMonaco.getValue();
    $("btn-run").disabled = true;
    window.AlvGridRenderer.resetState();
    setStatus("I", `Executing ${tab.name} as ${state.syUname}…`);
    try {
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: tab.name,
          code,
          selection: selection || {},
          syUname: state.syUname,
        }),
      });
      const data = await res.json();
      applyRunResult(data);
      // Refresh table row counts in case Z-table changed
      loadDdicTables();
    } catch (err) {
      showToast("E", `Execution failed: ${err.message}`);
    } finally {
      $("btn-run").disabled = false;
    }
  }

  async function handleF8() {
    const tab = getActiveTab();
    if (!tab) { showToast("W", "Open an ABAP program first."); return; }
    const code = window.AbapMonaco.getValue();

    // Ask backend for selection screen definition
    try {
      const res = await fetch("/api/selscreen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const spec = await res.json();
      state.selScreenSpec = spec;
      state.selScreenPath = tab.path;
      const selDot = $("badge-selscreen");
      selDot.classList.toggle("hidden", !spec.hasSelectionScreen);

      if (spec.hasSelectionScreen) {
        const isAlreadyOnSel = document.querySelector(".out-tab[data-out='selscreen']")?.classList.contains("active");
        window.SelScreenRenderer.render($("selscreen-root"), spec, tab.name, executeWithSelection);
        if (!isAlreadyOnSel) {
          switchOutputTab("selscreen");
          setStatus("I", "Selection screen ready — review parameters and press F8 (or Execute) again.");
          return;
        }
        // If already viewing selection screen, click its execute button to validate & run
        const execBtn = $("sel-btn-exec");
        if (execBtn) { execBtn.click(); return; }
      }
      await executeWithSelection(window.SelScreenRenderer.collectDefaults(spec));
    } catch (err) {
      // Fallback: execute directly
      await executeWithSelection({});
    }
  }

  async function sendAlvEvent(evt) {
    if (!state.sessionId) {
      showToast("W", "No active runtime session. Re-run the program first.");
      return;
    }
    try {
      const res = await fetch("/api/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: state.sessionId,
          gridId: evt.gridId,
          event: evt.event,
          rowIndex: evt.rowIndex,
          columnName: evt.columnName,
          ucomm: evt.ucomm,
          editedCells: evt.editedCells,
          selectedRows: evt.selectedRows || [],
        }),
      });
      const data = await res.json();
      applyRunResult(data);
      if (String(evt.ucomm || "").toUpperCase() === "SAVE") loadDdicTables();
    } catch (err) {
      showToast("E", `ALV event failed: ${err.message}`);
    }
  }

  async function runUnitTests() {
    const tab = getActiveTab();
    if (!tab) return;
    const code = window.AbapMonaco.getValue();
    $("btn-unit").disabled = true;
    setStatus("I", `Running ABAP Unit tests for ${tab.name}…`);
    try {
      const res = await fetch("/api/unit-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: tab.name, code }),
      });
      const data = await res.json();
      const tests = Array.isArray(data.tests) ? data.tests : [];
      const passed = data.passed ?? tests.filter((t) => t.status === "PASS").length;
      const failed = data.failed ?? tests.filter((t) => t.status !== "PASS").length;

      const badge = $("badge-unit");
      badge.textContent = `${passed}/${tests.length}`;
      badge.className = `badge ${failed > 0 ? "badge-danger" : tests.length > 0 ? "badge-ok" : "badge-neutral"}`;

      const root = $("unit-root");
      if (tests.length === 0) {
        root.innerHTML = `<div class="panel-empty">No <code>FOR TESTING</code> methods found in this program.</div>`;
      } else {
        root.innerHTML = `
          <div class="unit-summary-bar">
            <span>ABAP Unit Result:</span>
            <span class="badge badge-ok">${passed} PASSED</span>
            <span class="badge ${failed > 0 ? "badge-danger" : "badge-neutral"}">${failed} FAILED</span>
          </div>
          ${tests.map((t) => {
            const ok = t.status === "PASS";
            return `
              <div class="unit-card ${ok ? "" : "fail"}">
                <div class="unit-card-head">
                  <span>${ok ? "✅" : "❌"}</span>
                  <span>${esc(t.className)}=&gt;${esc(t.methodName)}</span>
                  <span class="unit-card-meta">${esc(t.durationMs ?? 0)} ms</span>
                </div>
                ${!ok ? `<div class="unit-card-diff">${esc(t.message || "Assertion failed")}${t.expected !== undefined ? `\nExpected: ${esc(t.expected)}\nActual:   ${esc(t.actual)}` : ""}</div>` : ""}
              </div>
            `;
          }).join("")}
        `;
      }
      switchOutputTab("unit");
      showToast(failed > 0 ? "E" : "S", `ABAP Unit: ${passed} passed, ${failed} failed`);
    } catch (err) {
      showToast("E", `Unit test failed: ${err.message}`);
    } finally {
      $("btn-unit").disabled = false;
    }
  }

  async function resetDatabase(target) {
    const label = target === "all" ? "ALL SAP tables to initial FSD seed data" : "custom Z-tables";
    if (!confirm(`Reset ${label}?`)) return;
    try {
      const res = await fetch("/api/db/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await loadDdicTables();
      broadcastSync("ddic");
      showToast("S", `Database reset complete (${target})`);
    } catch (err) {
      showToast("E", `Reset failed: ${err.message}`);
    }
  }

  // ==================== RESIZABLE SPLITTERS ====================
  function setupSplitters() {
    // Sidebar vertical splitter
    const vSplit = $("sidebar-splitter");
    const sidebar = $("se80-sidebar");
    vSplit.addEventListener("mousedown", (e) => {
      e.preventDefault();
      vSplit.classList.add("dragging");
      const startX = e.clientX;
      const startW = sidebar.getBoundingClientRect().width;
      const onMove = (ev) => {
        const nextW = Math.min(480, Math.max(170, startW + (ev.clientX - startX)));
        sidebar.style.width = `${nextW}px`;
        window.AbapMonaco.layout();
      };
      const onUp = () => {
        vSplit.classList.remove("dragging");
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });

    // Output horizontal splitter
    const hSplit = $("output-splitter");
    const outPane = $("output-pane");
    const main = $("main-workspace");
    hSplit.addEventListener("mousedown", (e) => {
      e.preventDefault();
      hSplit.classList.add("dragging");
      outPane.classList.remove("collapsed", "maximized");
      const startY = e.clientY;
      const startH = outPane.getBoundingClientRect().height;
      const totalH = main.getBoundingClientRect().height;
      const onMove = (ev) => {
        const nextH = Math.min(totalH * 0.85, Math.max(90, startH - (ev.clientY - startY)));
        outPane.style.height = `${nextH}px`;
        window.AbapMonaco.layout();
      };
      const onUp = () => {
        hSplit.classList.remove("dragging");
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  }

  // ==================== TRANSACTION CODE QUICK JUMP (/n, /o, /h) ====================
  function openNewSandboxWindow(targetTcode) {
    const cleanTarget = String(targetTcode || "SE38").trim().toUpperCase() || "SE38";
    const url = new URL(window.location.origin + "/");
    url.searchParams.set("tcode", cleanTarget);
    url.searchParams.set("theme", state.activeTheme);
    const features = "popup=yes,width=1280,height=840,resizable=yes,scrollbars=yes";
    const win = window.open(url.toString(), "_blank", features);
    if (win) {
      showToast("S", `Opened new window for ${cleanTarget} (/o) — snap side-by-side with Win+← / Win+→`);
    } else {
      showToast("W", `Popup blocked by browser — allow popups for localhost:3456 to use /o${cleanTarget}`, 6000);
    }
  }

  function handleTcode(val) {
    let t = String(val || "").trim().toUpperCase();
    if (!t) return;

    // /h -> Arm SAP Debugger
    if (t === "/H") {
      if (window.SAPDebuggerUI?.armSlashH) {
        window.SAPDebuggerUI.armSlashH();
        syncDebugButtonState();
      } else {
        showToast("W", "Debugger module not ready.");
      }
      return;
    }

    // /o or /o<TCODE> -> Open brand-new independent window (SAP multi-session!)
    if (t === "/O" || t.startsWith("/O")) {
      const target = t.slice(2).trim() || "SE38";
      openNewSandboxWindow(target);
      return;
    }

    // /n or /n<TCODE> -> Switch cleanly inside current window (SAP replace session!)
    if (t === "/N") {
      switchSidebarTab("explorer");
      hideEditorOverlays();
      $("active-tcode").textContent = "SE38";
      window.AbapMonaco.layout();
      showToast("I", "Returned to SE38 (/n)");
      return;
    }
    if (t.startsWith("/N")) {
      t = t.slice(2).trim();
      hideEditorOverlays();
      if (!t) {
        switchSidebarTab("explorer");
        $("active-tcode").textContent = "SE38";
        window.AbapMonaco.layout();
        return;
      }
    }

    if (t === "SE38" || t === "SE80") {
      switchSidebarTab("explorer");
      hideEditorOverlays();
      $("active-tcode").textContent = t;
      window.AbapMonaco.layout();
    } else if (t === "SE24") {
      switchSidebarTab("explorer");
      const activeGlobal = extractGlobalObjectName(state.activePath);
      const firstGlobal = state.files.globals[0] ? extractGlobalObjectName(state.files.globals[0].path) : "";
      const target = activeGlobal || firstGlobal;
      if (target && window.SAPSe24UI) {
        hideEditorOverlays();
        $("active-tcode").textContent = "SE24";
        window.SAPSe24UI.open(target);
      } else {
        hideEditorOverlays();
        $("active-tcode").textContent = "SE24";
        showToast("W", "No global classes found in workspace/global/.");
      }
    } else if (t === "SE11" || t === "SE16" || t === "SE16N") {
      switchSidebarTab("ddic");
      $("active-tcode").textContent = t;
      if (state.ddicTables.length > 0 && $("ddic-main-view").classList.contains("hidden")) {
        hideEditorOverlays();
        window.DdicBrowser.openTable($("ddic-main-view"), state.ddicTables[0], t === "SE11" ? "fields" : "data");
      }
    } else if (t === "FSD" || t === "FSDS") {
      switchSidebarTab("fsds");
      $("active-tcode").textContent = "FSD";
      if (state.files.fsds.length > 0) {
        openFsdDoc(state.files.fsds[0].path, state.files.fsds[0].title);
      }
    } else if (t === "ST22" || t === "ST05") {
      switchOutputTab("diag");
    } else if (t === "SFP") {
      switchSidebarTab("sfp");
      hideEditorOverlays();
      $("active-tcode").textContent = "SFP";
      window.SAPSfpDesigner?.openFirstForm?.();
    } else {
      // Try matching program or table name
      const tbl = state.ddicTables.find((x) => x.name.toUpperCase() === t);
      if (tbl) {
        switchSidebarTab("ddic");
        hideEditorOverlays();
        window.DdicBrowser.openTable($("ddic-main-view"), tbl, "data");
        return;
      }
      const glob = state.files.globals.find((g) => extractGlobalObjectName(g.path) === t);
      if (glob && window.SAPSe24UI) {
        switchSidebarTab("explorer");
        hideEditorOverlays();
        $("active-tcode").textContent = "SE24";
        window.SAPSe24UI.open(t);
        return;
      }
      const prog = state.files.programs.find((p) => (p.name || "").toUpperCase().includes(t));
      if (prog) openFile(prog.path);
      else showToast("W", `Unknown transaction/object: ${t}`);
    }
  }

  // ==================== KEYBOARD SHORTCUTS ====================
  function setupKeyboard() {
    window.addEventListener("keydown", (e) => {
      // Phase 2: Debugger stepping shortcuts while active
      if (window.SAPDebuggerUI?.isActive?.()) {
        if (e.key === "F5") { e.preventDefault(); window.SAPDebuggerUI.step("step_into"); return; }
        if (e.key === "F6") { e.preventDefault(); window.SAPDebuggerUI.step("step_over"); return; }
        if (e.key === "F7") { e.preventDefault(); window.SAPDebuggerUI.step("step_out"); return; }
        if (e.key === "F8" && !e.ctrlKey) { e.preventDefault(); window.SAPDebuggerUI.step("continue"); return; }
        if (e.key === "F4" && e.shiftKey) { e.preventDefault(); window.SAPDebuggerUI.openWatchpointModal?.(); return; }
      }

      // Phase 2: SE24 / SFP overlay shortcuts
      if (e.key.toLowerCase() === "s" && e.ctrlKey) {
        if (window.SAPSe24UI?.isOpen?.()) { e.preventDefault(); window.SAPSe24UI.save(); return; }
        if (window.SAPSfpDesigner?.isOpen?.()) { e.preventDefault(); window.SAPSfpDesigner.saveForm(); return; }
        e.preventDefault();
        saveActiveFile();
        return;
      }
      if (e.key === "F8" && !e.ctrlKey && window.SAPSe24UI?.isOpen?.()) {
        e.preventDefault();
        window.SAPSe24UI.openTester();
        return;
      }

      if (e.key === "F8" && e.ctrlKey) { e.preventDefault(); startDebuggerSession({}, true); }
      else if (e.key.toLowerCase() === "b" && e.ctrlKey && !e.altKey && !e.shiftKey) { e.preventDefault(); toggleSidebar(); }
      else if (e.key.toLowerCase() === "j" && e.ctrlKey && !e.altKey && !e.shiftKey) { e.preventDefault(); toggleOutputPane(); }
      else if (e.key === "F6" && e.ctrlKey) { e.preventDefault(); window.SAPPatternDialog?.open?.(); }
      else if (e.key === "F8") { e.preventDefault(); handleF8(); }
      else if (e.key === "F2" && e.ctrlKey) { e.preventDefault(); runCheck(); }
      else if (e.key === "F3" && e.ctrlKey && !e.altKey) { e.preventDefault(); activateActiveObject(); }
      else if (e.key === "F1" && e.shiftKey) { e.preventDefault(); runFormat(); }
      else if (e.key.toLowerCase() === "u" && e.ctrlKey && e.shiftKey) { e.preventDefault(); runUnitTests(); }
      else if (e.key === "F3" && !e.ctrlKey) {
        const popup = $("alv-popup-backdrop");
        if (!popup.classList.contains("hidden")) {
          e.preventDefault();
          sendAlvEvent({ gridId: state.lastRunPayload?.activePopupAlv?.gridId || "popup", event: "USER_COMMAND", ucomm: "CANCEL" });
        } else if ((state.lastRunPayload?.screenDepth || 1) > 1) {
          e.preventDefault();
          sendAlvEvent({ gridId: state.lastRunPayload?.alvs?.[0]?.gridId || "alv_1", event: "USER_COMMAND", ucomm: "BACK" });
        } else if (
          !$("ddic-main-view").classList.contains("hidden") ||
          !$("fsd-main-view").classList.contains("hidden") ||
          window.SAPSe24UI?.isOpen?.() ||
          window.SAPSfpDesigner?.isOpen?.()
        ) {
          e.preventDefault();
          hideEditorOverlays();
          $("active-tcode").textContent = "SE38";
          window.AbapMonaco.layout();
          setStatus("I", "Back to SE38 editor (F3)");
        }
      } else if (e.key === "Escape") {
        $("modal-backdrop").classList.add("hidden");
        const popup = $("alv-popup-backdrop");
        if (!popup.classList.contains("hidden")) {
          popup.classList.add("hidden");
        }
      }
    });
  }

  // ==================== BOOTSTRAP ====================
  async function boot() {
    applyTheme(state.activeTheme);
    applySyUname(state.syUname);
    renderTimer();
    setupSplitters();
    setupKeyboard();

    // Wire toolbar buttons
    $("btn-run").addEventListener("click", handleF8);
    $("btn-debug")?.addEventListener("click", () => startDebuggerSession({}, true));
    $("btn-check").addEventListener("click", runCheck);
    $("btn-activate")?.addEventListener("click", activateActiveObject);
    $("btn-format").addEventListener("click", runFormat);
    $("btn-unit").addEventListener("click", runUnitTests);
    $("btn-save").addEventListener("click", () => {
      if (window.SAPSe24UI?.isOpen?.()) window.SAPSe24UI.save();
      else if (window.SAPSfpDesigner?.isOpen?.()) window.SAPSfpDesigner.saveForm();
      else saveActiveFile();
    });

    $("theme-select").addEventListener("change", (e) => applyTheme(e.target.value));
    $("sy-uname-select").addEventListener("change", (e) => {
      if (e.target.value === "CUSTOM") {
        $("sy-uname-custom").classList.remove("hidden");
        $("sy-uname-custom").focus();
      } else {
        applySyUname(e.target.value);
      }
    });
    $("sy-uname-custom").addEventListener("change", (e) => applySyUname(e.target.value));

    $("timer-toggle").addEventListener("click", toggleTimer);
    $("timer-reset").addEventListener("click", resetTimer);

    $("tcode-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        handleTcode(e.target.value);
        e.target.value = "";
      }
    });

    // Sidebar nav & collapsible sections
    document.querySelectorAll(".snav-tab").forEach((b) =>
      b.addEventListener("click", () => switchSidebarTab(b.dataset.side))
    );
    document.querySelectorAll(".tree-section-header").forEach((hdr) => {
      hdr.addEventListener("click", (e) => {
        if (e.target.closest(".tree-action-btn")) return;
        const body = hdr.nextElementSibling;
        const chev = hdr.querySelector(".tree-chevron");
        const collapsed = body.classList.toggle("hidden");
        hdr.classList.toggle("collapsed", collapsed);
        if (chev) chev.textContent = collapsed ? "▸" : "▾";
      });
    });

    $("tree-filter").addEventListener("input", renderSidebarTrees);
    $("ddic-filter").addEventListener("input", renderDdicTree);
    $("btn-new-program").addEventListener("click", openNewProgramModal);
    $("btn-new-global").addEventListener("click", openNewGlobalModal);
    $("btn-refresh-tables").addEventListener("click", loadDdicTables);
    $("btn-create-ztable").addEventListener("click", () =>
      window.DdicBrowser.openCreateZTableModal(openModal, async (name) => {
        await loadDdicTables();
        showToast("S", `Custom table ${name} created!`);
      })
    );
    $("btn-reset-ztables").addEventListener("click", () => resetDatabase("z_tables"));
    $("btn-reset-all-db").addEventListener("click", () => resetDatabase("all"));
    $("btn-new-sfp-form")?.addEventListener("click", () => {
      hideEditorOverlays();
      $("active-tcode").textContent = "SFP";
      window.SAPSfpDesigner?.createNewForm?.();
    });
    $("btn-refresh-sfp-forms")?.addEventListener("click", () => window.SAPSfpDesigner?.loadForms?.());

    // Output tabs & controls
    document.querySelectorAll(".out-tab").forEach((b) =>
      b.addEventListener("click", () => switchOutputTab(b.dataset.out))
    );
    $("btn-toggle-output").addEventListener("click", () => toggleOutputPane());
    $("btn-pattern")?.addEventListener("click", () => window.SAPPatternDialog?.open?.());
    $("btn-new-window")?.addEventListener("click", () => openNewSandboxWindow("SE38"));
    $("btn-toggle-sidebar")?.addEventListener("click", () => toggleSidebar());
    $("btn-maximize-output").addEventListener("click", () => {
      $("output-pane").classList.remove("collapsed");
      $("output-pane").classList.toggle("maximized");
      syncOutputCtrlButtons();
      setTimeout(() => window.AbapMonaco.layout(), 30);
    });
    $("btn-clear-output").addEventListener("click", () => {
      renderProblems([]);
      $("console-root").innerHTML = `<div class="panel-empty">Cleared.</div>`;
      $("alv-root").innerHTML = `<div class="panel-empty">Cleared.</div>`;
      $("form-root").innerHTML = `<div class="panel-empty">Cleared.</div>`;
      $("badge-console").textContent = "0";
      $("badge-alv").textContent = "0";
      $("badge-form").textContent = "0";
      renderDiagnostics(null, []);
    });

    $("alv-popup-close").addEventListener("click", () => {
      if (state.sessionId && state.lastRunPayload?.activePopupAlv) {
        sendAlvEvent({ gridId: state.lastRunPayload.activePopupAlv.gridId || "popup", event: "USER_COMMAND", ucomm: "CANCEL" });
      } else {
        $("alv-popup-backdrop").classList.add("hidden");
      }
    });

    // Init local offline Monaco Editor
    try {
      await window.AbapMonaco.init($("monaco-editor"), state.activeTheme, {
        onCursor(ln, col) {
          $("status-cursor").textContent = `Ln ${ln}, Col ${col}`;
        },
        onChange(val) {
          if (state.ignoreEditorChange) return;
          const tab = getActiveTab();
          if (tab) {
            tab.content = val;
            renderTabs();
            scheduleLiveSyntaxCheck();
          }
        },
        onActivate() {
          activateActiveObject();
        },
        onNavigateSymbol(sym) {
          if (!sym || !sym.name) return;
          if (sym.kind === "TABLE") {
            const tbl = state.ddicTables.find((t) => t.name.toUpperCase() === sym.name.toUpperCase());
            if (tbl) {
              switchSidebarTab("ddic");
              hideEditorOverlays();
              $("active-tcode").textContent = "SE16N";
              window.DdicBrowser.openTable($("ddic-main-view"), tbl, "data");
              showToast("I", `SE16N: ${tbl.name} opened (press F3 or click code tab to return)`);
            }
          } else if (sym.kind === "GLOBAL" && window.SAPSe24UI) {
            hideEditorOverlays();
            $("active-tcode").textContent = "SE24";
            window.SAPSe24UI.open(sym.name);
            showToast("I", `SE24: ${sym.name} opened (press F3 to return)`);
          }
        },
      });
    } catch (err) {
      showToast("E", `Monaco failed to initialize: ${err.message}`);
    }

    // Init Phase 2 Modules (Debugger, SE24 Class Builder, Mini-SFP Designer, SAP Pattern Dialog)
    window.SAPPatternDialog?.init?.({
      openModal,
      getGlobals: () => state.files.globals,
      getCode: () => window.AbapMonaco.getValue(),
      onInsert(code) {
        if (window.AbapMonaco.insertSnippetAtCursor) {
          window.AbapMonaco.insertSnippetAtCursor(code);
        }
        showToast("S", "Pattern inserted at cursor");
      },
    });

    window.SapShortcuts?.init?.({
      setStatus,
      showToast,
    });

    window.SAPDebuggerUI?.init?.({
      container: $("debugger-root"),
      getActiveFile: () => getActiveTab()?.name || "",
      getActiveCode: () => window.AbapMonaco.getValue(),
      getSelection: () => {
        if (state.selScreenSpec && state.selScreenPath === state.activePath) {
          return window.SelScreenRenderer.collectDefaults(state.selScreenSpec);
        }
        return {};
      },
      getSyUname: () => state.syUname,
      onFinishedRun(result) {
        if (result) applyRunResult(result);
        loadDdicTables();
        syncDebugButtonState();
      },
      async onOpenFile(file) {
        const match =
          state.files.programs.find((p) => p.name === file || p.path.endsWith(file)) ||
          state.files.globals.find((g) => g.name === file || g.path.endsWith(file));
        if (match) await openFile(match.path);
      },
      setStatus,
      showToast,
      switchOutputTab,
      onStateChange: syncDebugButtonState,
    });

    window.SAPSe24UI?.init?.({
      container: $("se24-main-view"),
      getSyUname: () => state.syUname,
      onBeforeOpen() {
        $("ddic-main-view").classList.add("hidden");
        $("fsd-main-view").classList.add("hidden");
        if (window.SAPSfpDesigner?.isOpen()) window.SAPSfpDesigner.close();
        else $("sfp-main-view")?.classList.add("hidden");
        $("active-tcode").textContent = "SE24";
      },
      async onSaved({ path, source, check }) {
        await loadFiles();
        await loadCompletionCatalog(true);
        broadcastSync("files");
        // Reload open Monaco tab if matching
        const openTab = state.openTabs.find((t) => t.path === path);
        if (openTab && typeof source === "string") {
          openTab.content = source;
          openTab.savedContent = source;
          if (state.activePath === path) {
            state.ignoreEditorChange = true;
            window.AbapMonaco.setValue(source);
            state.ignoreEditorChange = false;
          }
          renderTabs();
        }
        if (check?.issues) renderProblems(check.issues);
      },
      onClose() {
        $("active-tcode").textContent = "SE38";
        window.AbapMonaco.layout();
      },
      onOpenInMonaco: (path) => openFile(path),
      renderProblems,
      setStatus,
      showToast,
    });

    window.SAPSfpDesigner?.init?.({
      container: $("sfp-main-view"),
      listEl: $("list-sfp-forms"),
      getSyUname: () => state.syUname,
      onBeforeOpen() {
        $("ddic-main-view").classList.add("hidden");
        $("fsd-main-view").classList.add("hidden");
        if (window.SAPSe24UI?.isOpen()) window.SAPSe24UI.close();
        else $("se24-main-view")?.classList.add("hidden");
        $("active-tcode").textContent = "SFP";
      },
      onClose() {
        $("active-tcode").textContent = "SE38";
        window.AbapMonaco.layout();
      },
      setStatus,
      showToast,
    });

    // Load initial data in parallel
    await Promise.all([loadFiles(), loadDdicTables(), loadCompletionCatalog(), window.SAPSfpDesigner?.loadForms?.()]);

    // Open first starter/playground program automatically
    const preferred =
      state.files.programs.find((p) => (p.name || p.path).toLowerCase().includes("z_playground")) ||
      state.files.programs[0];
    if (preferred) {
      await openFile(preferred.path);
    }

    // Support /o multi-window URL parameters (?tcode=SE16N&theme=...)
    const params = new URLSearchParams(window.location.search);
    const paramTheme = params.get("theme");
    if (paramTheme) applyTheme(paramTheme);
    const paramTcode = params.get("tcode");
    if (paramTcode && paramTcode.toUpperCase() !== "SE38") {
      handleTcode(paramTcode);
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
