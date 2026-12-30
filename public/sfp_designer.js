/* ============================================================================
 * public/sfp_designer.js
 * Mini-SFP Adobe Form Designer & Live Preview Studio
 * Features:
 *   - Sidebar Form List (+ New Form, Duplicate, Save, Delete)
 *   - Sub-Tab 1: Interface & Context (Params grid + 1-Click 4-FM Driver Snippet)
 *   - Sub-Tab 2: Visual Layout Builder (Master Header, Floating Fields,
 *     Repeating Line Table, Totals Bar, Conditional Visibility Rules, Footer)
 *   - Sub-Tab 3: Live Preview (POST /api/sfp/preview, Sample Data JSON,
 *     SY-UNAME OMAR vs ISLAM toggle, Print / PDF via window.FormPreview)
 * ============================================================================ */
(function () {
  "use strict";

  let hooks = {};
  const state = {
    open: false,
    formsList: [],
    form: null,
    driverSnippet: "",
    activeTab: "interface",    // "interface" | "layout" | "preview"
    previewUname: "OMAR",
    sampleDataText: "",
    showSamplePane: true,
    renderedVouchers: [],
    dirty: false,
    saving: false,
  };

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function up(val) {
    return String(val ?? "").trim().toUpperCase();
  }

  function container() {
    return hooks.container || document.getElementById("sfp-main-view");
  }

  function listEl() {
    return hooks.listEl || document.getElementById("list-sfp-forms");
  }

  function toast(type, msg) {
    if (hooks.showToast) hooks.showToast(type, msg);
  }

  function status(type, msg) {
    if (hooks.setStatus) hooks.setStatus(type, msg);
  }

  function defaultBlankForm(name = "ZIST_AF_NEW_FORM") {
    const clean = up(name).replace(/[^A-Z0-9_]/g, "") || "ZIST_AF_NEW_FORM";
    return {
      name: clean,
      interfaceName: clean.replace("_AF_", "_IF_"),
      title: "Custom SAP Adobe Form",
      subtitle: "Company Code 3310 — SAP S/4HANA Training Server",
      showLogo: true,
      logoText: "SAP",
      importParams: [
        { name: "IS_HEAD", type: "ZIST_S_FI_HEAD" },
        { name: "IT_LINES", type: "ZIST_TT_FI_LINE" },
        { name: "IV_UNAME", type: "SYUNAME" },
      ],
      headerFields: [
        { label: "Document Number", template: "{IS_HEAD-BELNR}" },
        { label: "Company / Year", template: "{IS_HEAD-BUKRS} / {IS_HEAD-GJAHR}" },
        { label: "Posting Date", template: "{IS_HEAD-BUDAT}" },
      ],
      tableBinding: "IT_LINES",
      repeatHeaderOnNewPage: true,
      tableColumns: [
        { field: "BUZEI", label: "Line", align: "right", isAmount: false },
        { field: "HKONT", label: "G/L Account", align: "left", isAmount: false },
        { field: "SHKZG", label: "D/C", align: "center", isAmount: false },
        { field: "DMBTR", label: "Amount", align: "right", isAmount: true },
      ],
      totalsFields: [
        { label: "Debit", field: "IS_HEAD-DEBIT" },
        { label: "Credit", field: "IS_HEAD-CREDIT" },
      ],
      conditionalBlocks: [
        {
          text: "Internal copy - for accounting use only",
          hideWhen: { param: "IV_UNAME", operator: "=", value: "ISLAM" },
        },
      ],
      footerLeft: "Prepared by: ______________________",
      footerRight: "Reviewed by: ______________________",
      showPageNumbers: true,
    };
  }

  function defaultSampleDataFor(form) {
    const isPo = String(form?.name || "").includes("PO") || String(form?.title || "").toUpperCase().includes("PURCHASE");
    if (isPo) {
      return {
        is_head: {
          EBELN: "4500000001",
          LIFNR: "33300001",
          NAME1: "Alpha Industrial Supplies",
          BEDAT: "2026-11-12",
          WAERS: "AED",
          TOTAL: 8556.84,
        },
        it_lines: [
          { EBELP: "00010", MATNR: "SG-CFP-ADAPTER", TXZ01: "CFP Adapter Unit", MENGE: 20, NETPR: 250.0, NETWR: 5000.0 },
          { EBELP: "00020", MATNR: "SG-CABLE-01", TXZ01: "Fiber Patch Cable", MENGE: 10, NETPR: 260.0, NETWR: 2600.0 },
        ],
        iv_uname: state.previewUname,
      };
    }
    return {
      is_head: {
        BELNR: "5000000000",
        BLART: "WE",
        BUKRS: "3310",
        GJAHR: "2022",
        BUDAT: "2022-05-14",
        LIFNR: "33300001",
        NAME1: "Alpha Industrial Supplies",
        WAERS: "AED",
        DEBIT: 1000.0,
        CREDIT: 1000.0,
      },
      it_lines: [
        { BUZEI: "001", HKONT: "0013600000", SGTXT: "Inventory GR", SHKZG: "S", DMBTR: 1000.0 },
        { BUZEI: "002", HKONT: "0021120000", SGTXT: "GR/IR Clearing", SHKZG: "H", DMBTR: 1000.0 },
      ],
      iv_uname: state.previewUname,
    };
  }

  function generateDriverSnippet(form) {
    if (!form) return "";
    const params = Array.isArray(form.importParams) ? form.importParams : [];
    const exportsLines = params.length
      ? params.map((p) => {
          const pn = String(p.name || "PARAM").toLowerCase();
          return `    ${pn} = ${pn === "iv_uname" ? "sy-uname" : pn}`;
        }).join("\n")
      : `    iv_uname = sy-uname`;
    return [
      `DATA: lv_fm_name    TYPE rs38l_fnam,`,
      `      ls_outparams  TYPE sfpoutputparams,`,
      `      ls_docparams  TYPE sfpdocparams,`,
      `      ls_formoutput TYPE fpformoutput.`,
      ``,
      `" 1) Resolve generated function module for ${form.name}`,
      `CALL FUNCTION 'FP_FUNCTION_MODULE_NAME'`,
      `  EXPORTING`,
      `    i_name     = '${form.name}'`,
      `  IMPORTING`,
      `    e_funcname = lv_fm_name.`,
      ``,
      `" 2) Open spool / PDF job`,
      `ls_outparams-nodialog = abap_true.`,
      `CALL FUNCTION 'FP_JOB_OPEN'`,
      `  CHANGING`,
      `    ie_outputparams = ls_outparams.`,
      ``,
      `" 3) Invoke form FM with live ABAP context`,
      `CALL FUNCTION lv_fm_name`,
      `  EXPORTING`,
      `    /1bcdwb/docparams  = ls_docparams`,
      exportsLines,
      `  IMPORTING`,
      `    /1bcdwb/formoutput = ls_formoutput.`,
      ``,
      `" 4) Close spool / PDF job`,
      `CALL FUNCTION 'FP_JOB_CLOSE'.`,
    ].join("\n");
  }

  function normalizeForm(raw) {
    const f = raw && typeof raw === "object" ? JSON.parse(JSON.stringify(raw)) : defaultBlankForm();
    return {
      name: up(f.name || "ZIST_AF_NEW_FORM"),
      interfaceName: up(f.interfaceName || "ZIST_IF_NEW_FORM"),
      title: f.title || "SAP Adobe Form",
      subtitle: f.subtitle || "",
      showLogo: f.showLogo !== false,
      logoText: f.logoText || "SAP",
      importParams: Array.isArray(f.importParams) ? f.importParams : [],
      headerFields: Array.isArray(f.headerFields) ? f.headerFields : [],
      tableBinding: up(f.tableBinding || "IT_LINES"),
      repeatHeaderOnNewPage: f.repeatHeaderOnNewPage !== false,
      tableColumns: Array.isArray(f.tableColumns) ? f.tableColumns : [],
      totalsFields: Array.isArray(f.totalsFields) ? f.totalsFields : [],
      conditionalBlocks: Array.isArray(f.conditionalBlocks) ? f.conditionalBlocks : [],
      footerLeft: f.footerLeft ?? "",
      footerRight: f.footerRight ?? "",
      showPageNumbers: f.showPageNumbers !== false,
    };
  }

  function markDirty() {
    state.dirty = true;
    const badge = container()?.querySelector(".sfp-dirty-badge");
    if (badge) badge.classList.remove("hidden");
  }

  // ==================== API CALLS ====================
  async function loadForms() {
    try {
      const res = await fetch("/api/sfp/forms");
      const data = await res.json();
      state.formsList = Array.isArray(data.forms) ? data.forms : [];
      renderSidebarList();
      return state.formsList;
    } catch (err) {
      toast("E", `Failed to load SFP forms: ${err.message}`);
      return [];
    }
  }

  function renderSidebarList() {
    const ul = listEl();
    if (!ul) return;
    if (state.formsList.length === 0) {
      ul.innerHTML = `<li class="sidebar-section-note" style="border:none">No forms yet. Click <strong>+ New Form</strong>.</li>`;
      return;
    }
    ul.innerHTML = state.formsList.map((f) => {
      const active = state.open && state.form && up(state.form.name) === up(f.name);
      return `
        <li class="tree-item ${active ? "active" : ""}" data-sfp-name="${esc(f.name)}" title="${esc(f.title || f.name)}">
          <span class="obj-badge sfp">SFP</span>
          <span class="obj-name">${esc(f.name)}</span>
        </li>
      `;
    }).join("");
    ul.querySelectorAll(".tree-item").forEach((li) => {
      li.addEventListener("click", () => openForm(li.dataset.sfpName));
    });
  }

  async function openForm(name) {
    try {
      if (hooks.onBeforeOpen) hooks.onBeforeOpen(name);
      const res = await fetch(`/api/sfp/form?name=${encodeURIComponent(name)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      state.form = normalizeForm(data.form);
      state.driverSnippet = data.driverSnippet || generateDriverSnippet(state.form);
      state.previewUname = hooks.getSyUname ? hooks.getSyUname() : "OMAR";
      state.sampleDataText = JSON.stringify(defaultSampleDataFor(state.form), null, 2);
      state.dirty = false;
      state.open = true;
      const el = container();
      if (el) el.classList.remove("hidden");
      renderSidebarList();
      render();
      if (state.activeTab === "preview") refreshPreview();
      status("S", `Opened Adobe Form ${state.form.name} in SFP Designer`);
    } catch (err) {
      toast("E", `Failed to open form ${name}: ${err.message}`);
    }
  }

  async function openFirstForm() {
    if (state.formsList.length === 0) await loadForms();
    if (state.formsList.length > 0) await openForm(state.formsList[0].name);
    else createNewForm();
  }

  function createNewForm() {
    const nm = prompt("New Adobe Form Name (e.g. ZIST_AF_MY_FORM):", "ZIST_AF_MY_FORM");
    if (!nm) return;
    if (hooks.onBeforeOpen) hooks.onBeforeOpen(nm);
    state.form = defaultBlankForm(nm);
    state.driverSnippet = generateDriverSnippet(state.form);
    state.previewUname = hooks.getSyUname ? hooks.getSyUname() : "OMAR";
    state.sampleDataText = JSON.stringify(defaultSampleDataFor(state.form), null, 2);
    state.activeTab = "interface";
    state.dirty = true;
    state.open = true;
    const el = container();
    if (el) el.classList.remove("hidden");
    renderSidebarList();
    render();
    toast("I", `Drafting new form ${state.form.name} — click Save to persist.`);
  }

  async function saveForm() {
    if (!state.form || state.saving) return;
    state.saving = true;
    try {
      const res = await fetch("/api/sfp/form", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ form: state.form }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      state.form = normalizeForm(data.form || state.form);
      state.driverSnippet = data.driverSnippet || generateDriverSnippet(state.form);
      state.dirty = false;
      await loadForms();
      toast("S", `Saved Adobe Form ${state.form.name} (workspace/forms/)`);
      render();
    } catch (err) {
      toast("E", `Save form failed: ${err.message}`);
    } finally {
      state.saving = false;
    }
  }

  async function duplicateForm() {
    if (!state.form) return;
    const nextName = prompt("Duplicate Form Name:", `${state.form.name}_COPY`);
    if (!nextName) return;
    state.form = normalizeForm({ ...state.form, name: up(nextName).replace(/[^A-Z0-9_]/g, "") });
    state.driverSnippet = generateDriverSnippet(state.form);
    await saveForm();
  }

  async function deleteForm() {
    if (!state.form) return;
    if (!confirm(`Delete Adobe Form ${state.form.name}?`)) return;
    try {
      const res = await fetch(`/api/sfp/form?name=${encodeURIComponent(state.form.name)}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const deleted = state.form.name;
      state.form = null;
      await loadForms();
      toast("S", `Deleted form ${deleted}`);
      if (state.formsList.length > 0) await openForm(state.formsList[0].name);
      else close();
    } catch (err) {
      toast("E", `Delete form failed: ${err.message}`);
    }
  }

  async function refreshPreview() {
    if (!state.form) return;
    let sampleData = null;
    try {
      sampleData = JSON.parse(state.sampleDataText || "{}");
    } catch (err) {
      toast("E", `Invalid Sample Data JSON: ${err.message}`);
      return;
    }
    sampleData.iv_uname = state.previewUname;
    if (sampleData.is_head) sampleData.is_head.IV_UNAME = state.previewUname;

    try {
      const res = await fetch("/api/sfp/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ form: state.form, sampleData }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      state.renderedVouchers = Array.isArray(data.renderedVouchers) ? data.renderedVouchers : [];
      const target = container()?.querySelector("#sfp-preview-target");
      if (target && window.FormPreview) {
        window.FormPreview.render(target, state.renderedVouchers, state.previewUname);
      }
    } catch (err) {
      toast("E", `SFP preview failed: ${err.message}`);
    }
  }

  // ==================== TAB RENDERERS ====================
  function renderInterfaceTab(body) {
    const f = state.form;
    const snippet = generateDriverSnippet(f);
    state.driverSnippet = snippet;
    body.innerHTML = `
      <div class="se24-card">
        <div class="se24-card-head">Form Interface &amp; Context</div>
        <div class="se24-card-body">
          <div class="se24-prop-grid">
            <div class="se24-field">
              <label>Form Name (ZIST_AF_*)</label>
              <input class="se24-input mono" id="sfp-f-name" value="${esc(f.name)}" />
            </div>
            <div class="se24-field">
              <label>Interface Name (ZIST_IF_*)</label>
              <input class="se24-input mono" id="sfp-f-intf" value="${esc(f.interfaceName)}" />
            </div>
          </div>
        </div>
      </div>

      <div class="se24-card">
        <div class="se24-card-head">
          <span>Import Parameters</span>
          <div class="se24-card-head-right">
            <button type="button" class="p2-btn primary" id="sfp-add-param" style="height:24px">+ Add Parameter</button>
          </div>
        </div>
        <div class="se24-grid-wrap">
          <table class="se24-grid">
            <thead><tr><th>Parameter Name</th><th>DDIC Type / Table Type</th><th style="width:36px"></th></tr></thead>
            <tbody>
              ${f.importParams.length === 0
                ? `<tr><td colspan="3" style="text-align:center;color:var(--fg-muted);padding:12px">No import parameters.</td></tr>`
                : f.importParams.map((p, i) => `
                  <tr data-ip="${i}">
                    <td><input class="se24-cell-in" data-f="name" value="${esc(p.name)}" placeholder="IS_HEAD" /></td>
                    <td><input class="se24-cell-in" data-f="type" value="${esc(p.type)}" placeholder="ZIST_S_FI_HEAD" /></td>
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-ip="${i}">✕</button></td>
                  </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="se24-card">
        <div class="se24-card-head">
          <span>ABAP 4-FM Driver Snippet</span>
          <div class="se24-card-head-right">
            <button type="button" class="p2-btn primary" id="sfp-copy-snippet" style="height:24px">📋 Copy ABAP 4-FM Driver Snippet</button>
          </div>
        </div>
        <div class="se24-card-body">
          <div class="sfp-snippet-box" id="sfp-snippet-pre">${esc(snippet)}</div>
        </div>
      </div>
    `;

    const updateSnippet = () => {
      state.driverSnippet = generateDriverSnippet(f);
      const pre = body.querySelector("#sfp-snippet-pre");
      if (pre) pre.textContent = state.driverSnippet;
    };
    body.querySelector("#sfp-f-name").addEventListener("input", (e) => { f.name = up(e.target.value); markDirty(); updateSnippet(); });
    body.querySelector("#sfp-f-intf").addEventListener("input", (e) => { f.interfaceName = up(e.target.value); markDirty(); });
    body.querySelector("#sfp-add-param").addEventListener("click", () => {
      f.importParams.push({ name: "IV_EXTRA", type: "STRING" });
      markDirty();
      render();
    });
    body.querySelectorAll("tbody tr[data-ip]").forEach((tr) => {
      const idx = Number(tr.dataset.ip);
      tr.querySelectorAll("[data-f]").forEach((inp) => {
        inp.addEventListener("input", () => {
          f.importParams[idx][inp.dataset.f] = up(inp.value);
          markDirty();
          updateSnippet();
        });
      });
    });
    body.querySelectorAll("[data-del-ip]").forEach((btn) =>
      btn.addEventListener("click", () => {
        f.importParams.splice(Number(btn.dataset.delIp), 1);
        markDirty();
        render();
      })
    );
    body.querySelector("#sfp-copy-snippet").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(state.driverSnippet);
        toast("S", `Copied 4-FM ABAP Driver Snippet for ${f.name}`);
      } catch {
        // fallback textarea copy
        const ta = document.createElement("textarea");
        ta.value = state.driverSnippet;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        toast("S", `Copied 4-FM ABAP Driver Snippet for ${f.name}`);
      }
    });
  }

  function renderLayoutTab(body) {
    const f = state.form;
    body.innerHTML = `
      <div class="sfp-builder-grid">
        <!-- Master Header -->
        <div class="se24-card">
          <div class="se24-card-head">Master Page Header</div>
          <div class="se24-card-body">
            <div class="se24-prop-grid" style="grid-template-columns:1fr 1fr">
              <div class="se24-field" style="grid-column:span 2">
                <label>Form Title</label>
                <input class="se24-input" id="sfp-title" value="${esc(f.title)}" />
              </div>
              <div class="se24-field" style="grid-column:span 2">
                <label>Subtitle</label>
                <input class="se24-input" id="sfp-subtitle" value="${esc(f.subtitle)}" />
              </div>
              <div class="se24-field">
                <label>Logo Badge Text</label>
                <input class="se24-input mono" id="sfp-logo-text" value="${esc(f.logoText)}" />
              </div>
              <div class="se24-field" style="justify-content:flex-end">
                <label class="se24-check-label" style="margin-bottom:4px">
                  <input type="checkbox" id="sfp-show-logo" ${f.showLogo ? "checked" : ""} /> Show Company Logo
                </label>
              </div>
            </div>
          </div>
        </div>

        <!-- Master Footer -->
        <div class="se24-card">
          <div class="se24-card-head">Master Page Footer</div>
          <div class="se24-card-body">
            <div class="se24-prop-grid" style="grid-template-columns:1fr">
              <div class="se24-field">
                <label>Footer Left Signature</label>
                <input class="se24-input" id="sfp-foot-l" value="${esc(f.footerLeft)}" />
              </div>
              <div class="se24-field">
                <label>Footer Right Signature</label>
                <input class="se24-input" id="sfp-foot-r" value="${esc(f.footerRight)}" />
              </div>
              <label class="se24-check-label">
                <input type="checkbox" id="sfp-page-num" ${f.showPageNumbers ? "checked" : ""} /> Show Page X of Y
              </label>
            </div>
          </div>
        </div>
      </div>

      <!-- Floating Header Fields -->
      <div class="se24-card">
        <div class="se24-card-head">
          <span>Floating Header Fields</span>
          <span class="se24-hint">Use {IS_HEAD-FIELD} templates</span>
          <div class="se24-card-head-right">
            <button type="button" class="p2-btn primary" id="sfp-add-hf" style="height:24px">+ Add Field</button>
          </div>
        </div>
        <div class="se24-grid-wrap">
          <table class="se24-grid">
            <thead><tr><th style="width:200px">Label</th><th>Template Expression</th><th style="width:36px"></th></tr></thead>
            <tbody>
              ${f.headerFields.map((hf, i) => `
                <tr data-hf="${i}">
                  <td><input class="se24-cell-in" style="font-family:var(--font-ui)" data-f="label" value="${esc(hf.label)}" /></td>
                  <td><input class="se24-cell-in" data-f="template" value="${esc(hf.template)}" placeholder="{IS_HEAD-BELNR}" /></td>
                  <td style="text-align:center"><button type="button" class="se24-row-del" data-del-hf="${i}">✕</button></td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Repeating Line Table -->
      <div class="se24-card">
        <div class="se24-card-head">
          <span>Repeating Line Table</span>
          <span class="se24-hint" style="margin-left:6px">Bound to:</span>
          <input class="se24-input mono" id="sfp-tbl-bind" value="${esc(f.tableBinding)}" style="height:22px;width:110px" />
          <label class="se24-check-label" style="margin-left:8px;font-size:11px">
            <input type="checkbox" id="sfp-rep-hdr" ${f.repeatHeaderOnNewPage ? "checked" : ""} /> Repeat Header on New Page
          </label>
          <div class="se24-card-head-right">
            <button type="button" class="p2-btn primary" id="sfp-add-col" style="height:24px">+ Add Column</button>
          </div>
        </div>
        <div class="se24-grid-wrap">
          <table class="se24-grid">
            <thead><tr><th style="width:140px">Field</th><th>Column Label</th><th style="width:105px">Align</th><th style="width:72px;text-align:center">Amount</th><th style="width:36px"></th></tr></thead>
            <tbody>
              ${f.tableColumns.map((col, i) => `
                <tr data-col="${i}">
                  <td><input class="se24-cell-in" data-f="field" value="${esc(col.field)}" placeholder="DMBTR" /></td>
                  <td><input class="se24-cell-in" style="font-family:var(--font-ui)" data-f="label" value="${esc(col.label)}" placeholder="Amount" /></td>
                  <td><select class="se24-cell-sel" data-f="align">
                    <option value="left" ${col.align === "left" ? "selected" : ""}>left</option>
                    <option value="center" ${col.align === "center" ? "selected" : ""}>center</option>
                    <option value="right" ${col.align === "right" ? "selected" : ""}>right</option>
                  </select></td>
                  <td><div class="se24-cell-chk"><input type="checkbox" data-f="isAmount" ${col.isAmount ? "checked" : ""} /></div></td>
                  <td style="text-align:center"><button type="button" class="se24-row-del" data-del-col="${i}">✕</button></td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="sfp-builder-grid">
        <!-- Totals Bar -->
        <div class="se24-card">
          <div class="se24-card-head">
            <span>Totals Bar</span>
            <div class="se24-card-head-right">
              <button type="button" class="p2-btn primary" id="sfp-add-tot" style="height:24px">+ Add Total</button>
            </div>
          </div>
          <div class="se24-grid-wrap">
            <table class="se24-grid">
              <thead><tr><th>Label</th><th>Source Field</th><th style="width:36px"></th></tr></thead>
              <tbody>
                ${f.totalsFields.map((t, i) => `
                  <tr data-tot="${i}">
                    <td><input class="se24-cell-in" style="font-family:var(--font-ui)" data-f="label" value="${esc(t.label)}" /></td>
                    <td><input class="se24-cell-in" data-f="field" value="${esc(t.field)}" placeholder="IS_HEAD-DEBIT" /></td>
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-tot="${i}">✕</button></td>
                  </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Conditional Visibility Rules -->
        <div class="se24-card">
          <div class="se24-card-head">
            <span>Conditional Visibility Rules</span>
            <div class="se24-card-head-right">
              <button type="button" class="p2-btn primary" id="sfp-add-rule" style="height:24px">+ Add Rule</button>
            </div>
          </div>
          <div class="se24-grid-wrap">
            <table class="se24-grid">
              <thead><tr><th>Notice Text</th><th style="width:92px">Hide Param</th><th style="width:52px">Op</th><th style="width:82px">Value</th><th style="width:32px"></th></tr></thead>
              <tbody>
                ${f.conditionalBlocks.map((cb, i) => `
                  <tr data-cb="${i}">
                    <td><input class="se24-cell-in" style="font-family:var(--font-ui)" data-f="text" value="${esc(cb.text)}" /></td>
                    <td><input class="se24-cell-in" data-f="param" value="${esc(cb.hideWhen?.param || "IV_UNAME")}" /></td>
                    <td><select class="se24-cell-sel" data-f="operator">
                      <option value="=" ${(cb.hideWhen?.operator || "=") === "=" ? "selected" : ""}>=</option>
                      <option value="<>" ${cb.hideWhen?.operator === "<>" ? "selected" : ""}>&lt;&gt;</option>
                    </select></td>
                    <td><input class="se24-cell-in" data-f="value" value="${esc(cb.hideWhen?.value || "")}" placeholder="ISLAM" /></td>
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-cb="${i}">✕</button></td>
                  </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    // Wire header / footer inputs
    body.querySelector("#sfp-title").addEventListener("input", (e) => { f.title = e.target.value; markDirty(); });
    body.querySelector("#sfp-subtitle").addEventListener("input", (e) => { f.subtitle = e.target.value; markDirty(); });
    body.querySelector("#sfp-logo-text").addEventListener("input", (e) => { f.logoText = e.target.value; markDirty(); });
    body.querySelector("#sfp-show-logo").addEventListener("change", (e) => { f.showLogo = e.target.checked; markDirty(); });
    body.querySelector("#sfp-foot-l").addEventListener("input", (e) => { f.footerLeft = e.target.value; markDirty(); });
    body.querySelector("#sfp-foot-r").addEventListener("input", (e) => { f.footerRight = e.target.value; markDirty(); });
    body.querySelector("#sfp-page-num").addEventListener("change", (e) => { f.showPageNumbers = e.target.checked; markDirty(); });
    body.querySelector("#sfp-tbl-bind").addEventListener("input", (e) => { f.tableBinding = up(e.target.value); markDirty(); });
    body.querySelector("#sfp-rep-hdr").addEventListener("change", (e) => { f.repeatHeaderOnNewPage = e.target.checked; markDirty(); });

    // Header Fields
    body.querySelector("#sfp-add-hf").addEventListener("click", () => {
      f.headerFields.push({ label: "New Field", template: "{IS_HEAD-FIELD}" });
      markDirty(); render();
    });
    body.querySelectorAll("tr[data-hf]").forEach((tr) => {
      const idx = Number(tr.dataset.hf);
      tr.querySelectorAll("[data-f]").forEach((inp) => inp.addEventListener("input", () => {
        f.headerFields[idx][inp.dataset.f] = inp.value; markDirty();
      }));
    });
    body.querySelectorAll("[data-del-hf]").forEach((b) => b.addEventListener("click", () => {
      f.headerFields.splice(Number(b.dataset.delHf), 1); markDirty(); render();
    }));

    // Columns
    body.querySelector("#sfp-add-col").addEventListener("click", () => {
      f.tableColumns.push({ field: "FIELD", label: "Label", align: "left", isAmount: false });
      markDirty(); render();
    });
    body.querySelectorAll("tr[data-col]").forEach((tr) => {
      const idx = Number(tr.dataset.col);
      tr.querySelectorAll("[data-f]").forEach((inp) => {
        const evt = inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input";
        inp.addEventListener(evt, () => {
          const fld = inp.dataset.f;
          if (inp.type === "checkbox") f.tableColumns[idx][fld] = inp.checked;
          else if (fld === "field") f.tableColumns[idx][fld] = up(inp.value);
          else f.tableColumns[idx][fld] = inp.value;
          markDirty();
        });
      });
    });
    body.querySelectorAll("[data-del-col]").forEach((b) => b.addEventListener("click", () => {
      f.tableColumns.splice(Number(b.dataset.delCol), 1); markDirty(); render();
    }));

    // Totals
    body.querySelector("#sfp-add-tot").addEventListener("click", () => {
      f.totalsFields.push({ label: "Total", field: "IS_HEAD-TOTAL" });
      markDirty(); render();
    });
    body.querySelectorAll("tr[data-tot]").forEach((tr) => {
      const idx = Number(tr.dataset.tot);
      tr.querySelectorAll("[data-f]").forEach((inp) => inp.addEventListener("input", () => {
        f.totalsFields[idx][inp.dataset.f] = inp.dataset.f === "field" ? up(inp.value) : inp.value;
        markDirty();
      }));
    });
    body.querySelectorAll("[data-del-tot]").forEach((b) => b.addEventListener("click", () => {
      f.totalsFields.splice(Number(b.dataset.delTot), 1); markDirty(); render();
    }));

    // Conditional Rules
    body.querySelector("#sfp-add-rule").addEventListener("click", () => {
      f.conditionalBlocks.push({
        text: "Internal copy - for accounting use only",
        hideWhen: { param: "IV_UNAME", operator: "=", value: "ISLAM" },
      });
      markDirty(); render();
    });
    body.querySelectorAll("tr[data-cb]").forEach((tr) => {
      const idx = Number(tr.dataset.cb);
      tr.querySelectorAll("[data-f]").forEach((inp) => {
        const evt = inp.tagName === "SELECT" ? "change" : "input";
        inp.addEventListener(evt, () => {
          const fld = inp.dataset.f;
          if (!f.conditionalBlocks[idx].hideWhen) f.conditionalBlocks[idx].hideWhen = { param: "IV_UNAME", operator: "=", value: "" };
          if (fld === "text") f.conditionalBlocks[idx].text = inp.value;
          else if (fld === "param") f.conditionalBlocks[idx].hideWhen.param = up(inp.value);
          else if (fld === "value") f.conditionalBlocks[idx].hideWhen.value = up(inp.value);
          else f.conditionalBlocks[idx].hideWhen[fld] = inp.value;
          markDirty();
        });
      });
    });
    body.querySelectorAll("[data-del-cb]").forEach((b) => b.addEventListener("click", () => {
      f.conditionalBlocks.splice(Number(b.dataset.delCb), 1); markDirty(); render();
    }));
  }

  function renderPreviewTab(wrap) {
    wrap.innerHTML = `
      <div class="sfp-preview-toolbar">
        <strong>SY-UNAME Preview:</strong>
        <div class="sfp-toggle-group">
          <button type="button" class="sfp-toggle-btn ${state.previewUname === "OMAR" ? "active" : ""}" data-u="OMAR">OMAR</button>
          <button type="button" class="sfp-toggle-btn ${state.previewUname === "ISLAM" ? "active" : ""}" data-u="ISLAM">ISLAM</button>
        </div>
        <button type="button" class="p2-btn" id="sfp-toggle-sample">${state.showSamplePane ? "Hide Sample Data" : "Edit Sample Data"}</button>
        <button type="button" class="p2-btn primary" id="sfp-refresh-prev">↻ Refresh Preview</button>
        <button type="button" class="p2-btn" id="sfp-print-prev" style="margin-left:auto">🖨 Print / PDF</button>
      </div>
      <div class="sfp-preview-split ${state.showSamplePane ? "" : "no-data"}">
        ${state.showSamplePane ? `
        <div class="sfp-sample-pane">
          <div style="padding:6px 10px;background:var(--bg-header);border-bottom:1px solid var(--border);font-size:11px;font-weight:700">Sample Context JSON (IS_HEAD / IT_LINES)</div>
          <textarea id="sfp-sample-json" spellcheck="false">${esc(state.sampleDataText)}</textarea>
        </div>` : ""}
        <div class="sfp-preview-canvas" id="sfp-preview-target">
          <div class="panel-empty">Loading preview…</div>
        </div>
      </div>
    `;
    wrap.querySelectorAll("[data-u]").forEach((b) =>
      b.addEventListener("click", () => {
        state.previewUname = b.dataset.u;
        renderPreviewTab(wrap);
        refreshPreview();
      })
    );
    wrap.querySelector("#sfp-toggle-sample").addEventListener("click", () => {
      state.showSamplePane = !state.showSamplePane;
      renderPreviewTab(wrap);
      if (state.renderedVouchers.length && window.FormPreview) {
        window.FormPreview.render(wrap.querySelector("#sfp-preview-target"), state.renderedVouchers, state.previewUname);
      }
    });
    const ta = wrap.querySelector("#sfp-sample-json");
    if (ta) ta.addEventListener("input", () => { state.sampleDataText = ta.value; });
    wrap.querySelector("#sfp-refresh-prev").addEventListener("click", refreshPreview);
    wrap.querySelector("#sfp-print-prev").addEventListener("click", () => window.print());
    refreshPreview();
  }

  // ==================== MAIN RENDER ====================
  function render() {
    const root = container();
    if (!root || !state.form) return;
    const f = state.form;

    root.innerHTML = `
      <div class="p2-header-bar">
        <div class="p2-header-title-wrap">
          <span class="obj-badge sfp">SFP</span>
          <span class="p2-object-name">${esc(f.name)}</span>
          <span class="badge badge-info">${esc(f.interfaceName)}</span>
          <span class="badge badge-warn sfp-dirty-badge ${state.dirty ? "" : "hidden"}">MODIFIED</span>
        </div>
        <div class="p2-header-actions">
          <button type="button" class="p2-btn primary" data-act="save">💾 Save Form</button>
          <button type="button" class="p2-btn" data-act="dup">⧉ Duplicate</button>
          <button type="button" class="p2-btn danger-outline" data-act="del">Delete</button>
          <button type="button" class="p2-btn" data-act="close">Close</button>
        </div>
      </div>
      <div class="p2-tabs-bar" role="tablist">
        <button type="button" class="p2-tab ${state.activeTab === "interface" ? "active" : ""}" data-sfp-tab="interface">Interface &amp; Context</button>
        <button type="button" class="p2-tab ${state.activeTab === "layout" ? "active" : ""}" data-sfp-tab="layout">Visual Layout Builder</button>
        <button type="button" class="p2-tab ${state.activeTab === "preview" ? "active" : ""}" data-sfp-tab="preview">Live Preview</button>
      </div>
      <div id="sfp-tab-content" style="flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden"></div>
    `;

    root.querySelector('[data-act="save"]').addEventListener("click", saveForm);
    root.querySelector('[data-act="dup"]').addEventListener("click", duplicateForm);
    root.querySelector('[data-act="del"]').addEventListener("click", deleteForm);
    root.querySelector('[data-act="close"]').addEventListener("click", close);

    root.querySelectorAll("[data-sfp-tab]").forEach((btn) =>
      btn.addEventListener("click", () => {
        state.activeTab = btn.dataset.sfpTab;
        render();
      })
    );

    const content = root.querySelector("#sfp-tab-content");
    if (state.activeTab === "preview") {
      renderPreviewTab(content);
      return;
    }
    const scroll = document.createElement("div");
    scroll.className = "p2-body-scroll";
    content.appendChild(scroll);
    if (state.activeTab === "interface") renderInterfaceTab(scroll);
    else renderLayoutTab(scroll);
  }

  function close() {
    state.open = false;
    const el = container();
    if (el) el.classList.add("hidden");
    renderSidebarList();
    if (hooks.onClose) hooks.onClose();
  }

  window.SAPSfpDesigner = {
    init(cfg) {
      hooks = cfg || {};
    },
    loadForms,
    openForm,
    openFirstForm,
    createNewForm,
    close,
    isOpen: () => state.open,
    saveForm,
  };
})();
