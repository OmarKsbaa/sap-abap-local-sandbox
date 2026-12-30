/* ============================================================================
 * public/se24_ui.js
 * Interactive SAP SE24 7-Tab Global Class & Interface Builder
 * Features:
 *   - 2-Way Sync: Form-Based (7 Tabs) <-> Source Code-Based (GET/SAVE/PARSE)
 *   - All 7 Authentic SAP Tabs: Properties, Interfaces, Friends, Attributes,
 *     Methods (+ Parameters / Exceptions / Double-Click Method Code Editor),
 *     Events (+ Event Parameters), Types
 *   - Live @abaplint/core Check Status + Problems Panel Sync
 *   - SE24 F8 Direct Class & Method Tester (POST /api/se24/test)
 * ============================================================================ */
(function () {
  "use strict";

  let hooks = {};
  const state = {
    open: false,
    name: "",
    path: "",
    model: null,
    source: "",
    viewMode: "form",          // "form" | "source" | "method" | "tester"
    activeTab: "properties",   // properties|interfaces|friends|attributes|methods|events|types
    selectedMethodIdx: 0,
    methodSubTab: "params",    // "params" | "exceptions"
    selectedEventIdx: 0,
    editingMethodIdx: -1,
    lastCheck: null,           // { ok, errors, warnings, issues }
    testResult: null,
    testCtorInputs: {},
    testMethodInputs: {},      // { [methodName]: { [paramName]: val } }
    testSelectedMethod: "",
    testing: false,
    saving: false,
    dirty: false,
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

  function normalizeModel(raw, fallbackName = "") {
    const m = raw && typeof raw === "object" ? JSON.parse(JSON.stringify(raw)) : {};
    const name = up(m.name || fallbackName || "ZCL_NEW_CLASS");
    const isIntf = up(m.objectType) === "INTF" || name.startsWith("ZIF_");
    return {
      name,
      objectType: isIntf ? "INTF" : "CLAS",
      description: m.description || "",
      superclass: m.superclass ? up(m.superclass) : "",
      isFinal: Boolean(m.isFinal),
      isAbstract: Boolean(m.isAbstract),
      instantiation: up(m.instantiation || "PUBLIC") || "PUBLIC",
      isExceptionClass: Boolean(m.isExceptionClass),
      interfaces: Array.isArray(m.interfaces) ? m.interfaces.map((i) => up(i)).filter(Boolean) : [],
      friends: Array.isArray(m.friends) ? m.friends.map((f) => up(f)).filter(Boolean) : [],
      types: Array.isArray(m.types)
        ? m.types.map((t) => ({
            name: up(t.name || ""),
            visibility: up(t.visibility || "PUBLIC"),
            definition: t.definition || "",
          }))
        : [],
      attributes: Array.isArray(m.attributes)
        ? m.attributes.map((a) => ({
            name: up(a.name || ""),
            level: up(a.level || "INSTANCE"),
            visibility: up(a.visibility || "PUBLIC"),
            readOnly: Boolean(a.readOnly),
            typing: up(a.typing || "TYPE") || "TYPE",
            associatedType: String(a.associatedType || "").toUpperCase(),
            initialValue: a.initialValue ?? "",
          }))
        : [],
      methods: Array.isArray(m.methods)
        ? m.methods.map((mt) => ({
            name: up(mt.name || ""),
            level: up(mt.level || "INSTANCE"),
            visibility: up(mt.visibility || "PUBLIC"),
            isAbstract: Boolean(mt.isAbstract),
            isFinal: Boolean(mt.isFinal),
            isRedefinition: Boolean(mt.isRedefinition),
            forEvent: up(mt.forEvent || ""),
            forEventOf: up(mt.forEventOf || ""),
            parameters: Array.isArray(mt.parameters)
              ? mt.parameters.map((p) => ({
                  name: up(p.name || ""),
                  direction: up(p.direction || "IMPORTING"),
                  passByValue: Boolean(p.passByValue),
                  typing: up(p.typing || "TYPE") || "TYPE",
                  associatedType: String(p.associatedType || "").toUpperCase(),
                  optional: Boolean(p.optional),
                  defaultValue: p.defaultValue ?? "",
                }))
              : [],
            exceptions: Array.isArray(mt.exceptions) ? mt.exceptions.map((e) => up(e)).filter(Boolean) : [],
            body: typeof mt.body === "string" ? mt.body : "",
          }))
        : [],
      events: Array.isArray(m.events)
        ? m.events.map((ev) => ({
            name: up(ev.name || ""),
            level: up(ev.level || "INSTANCE"),
            visibility: up(ev.visibility || "PUBLIC"),
            parameters: Array.isArray(ev.parameters)
              ? ev.parameters.map((p) => ({
                  name: up(p.name || ""),
                  typing: up(p.typing || "TYPE") || "TYPE",
                  associatedType: String(p.associatedType || "").toUpperCase(),
                }))
              : [],
          }))
        : [],
    };
  }

  function container() {
    return hooks.container || document.getElementById("se24-main-view");
  }

  function markDirty() {
    state.dirty = true;
    const badge = container()?.querySelector(".se24-dirty-badge");
    if (badge) badge.classList.remove("hidden");
  }

  function toast(type, msg) {
    if (hooks.showToast) hooks.showToast(type, msg);
  }

  function status(type, msg) {
    if (hooks.setStatus) hooks.setStatus(type, msg);
  }

  // ==================== API CALLS ====================
  async function loadObject(name) {
    const clean = up(name);
    if (!clean) return;
    try {
      if (hooks.onBeforeOpen) hooks.onBeforeOpen(clean);
      status("I", `Opening ${clean} in SE24 Class Builder…`);
      const res = await fetch(`/api/se24/object?name=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      state.name = clean;
      state.path = data.path || "";
      state.model = normalizeModel(data.model, clean);
      state.source = data.source || "";
      state.viewMode = "form";
      state.activeTab = "properties";
      state.selectedMethodIdx = 0;
      state.selectedEventIdx = 0;
      state.editingMethodIdx = -1;
      state.lastCheck = null;
      state.testResult = null;
      state.testCtorInputs = {};
      state.testMethodInputs = {};
      state.testSelectedMethod = "";
      state.dirty = false;
      state.open = true;

      const el = container();
      if (el) el.classList.remove("hidden");
      render();
      status("S", `SE24 opened ${clean} (${state.model.objectType})`);
    } catch (err) {
      toast("E", `SE24 failed to open ${clean}: ${err.message}`);
    }
  }

  async function parseSourceIntoModel(showFeedback = true) {
    if (!state.model) return false;
    try {
      const res = await fetch("/api/se24/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: state.model.name,
          objectType: state.model.objectType,
          source: state.source,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      state.model = normalizeModel(data.model, state.model.name);
      if (showFeedback) status("S", `Parsed ${state.model.name} source into 7-tab SE24 model.`);
      return true;
    } catch (err) {
      toast("E", `Source parse failed: ${err.message}`);
      return false;
    }
  }

  async function saveObject() {
    if (!state.model || state.saving) return;
    state.saving = true;
    renderHeaderOnly();
    try {
      // If currently in source mode, sync back into model first
      if (state.viewMode === "source") {
        const ok = await parseSourceIntoModel(false);
        if (!ok) {
          state.saving = false;
          renderHeaderOnly();
          return;
        }
      }

      const res = await fetch("/api/se24/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: state.model }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);

      state.path = data.path || state.path;
      state.source = data.source || state.source;
      state.lastCheck = data.check || null;
      state.dirty = false;

      if (hooks.renderProblems && data.check?.issues) {
        hooks.renderProblems(data.check.issues);
      }
      if (hooks.onSaved) {
        await hooks.onSaved({ name: state.model.name, path: state.path, source: state.source, check: data.check });
      }

      const errCount = data.check?.errors ?? 0;
      const warnCount = data.check?.warnings ?? 0;
      if (errCount > 0) {
        toast("E", `SE24 saved ${state.model.name} with ${errCount} check error(s), ${warnCount} warning(s)`);
      } else {
        toast("S", `SE24 saved & checked ${state.model.name} — 0 errors (${warnCount} warning(s))`);
      }
      render();
    } catch (err) {
      toast("E", `SE24 save failed: ${err.message}`);
    } finally {
      state.saving = false;
      renderHeaderOnly();
    }
  }

  async function toggleViewMode() {
    if (!state.model) return;
    if (state.viewMode === "form" || state.viewMode === "method" || state.viewMode === "tester") {
      // Save or refresh source? If dirty, persist cleanly? Better: fetch latest source if clean, or save via parse/preview
      if (state.dirty) {
        await saveObject();
      } else {
        try {
          const res = await fetch(`/api/se24/object?name=${encodeURIComponent(state.model.name)}`);
          const data = await res.json();
          if (res.ok && data.ok && typeof data.source === "string") {
            state.source = data.source;
          }
        } catch {
          // keep current cached source
        }
      }
      state.viewMode = "source";
      render();
    } else {
      const ok = await parseSourceIntoModel(true);
      if (ok) {
        state.viewMode = "form";
        render();
      }
    }
  }

  async function runDirectTest(methodName) {
    if (!state.model || state.testing) return;
    const mt = state.model.methods.find((x) => x.name === methodName);
    if (!mt) return;
    state.testing = true;
    state.testSelectedMethod = methodName;
    render();
    try {
      const ctorParams = mt.level === "STATIC" ? undefined : { ...state.testCtorInputs };
      const methodParams = { ...(state.testMethodInputs[methodName] || {}) };
      const res = await fetch("/api/se24/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: state.model.name,
          constructorParams: ctorParams,
          methodName,
          methodParams,
          syUname: hooks.getSyUname ? hooks.getSyUname() : "OMAR",
        }),
      });
      const data = await res.json();
      state.testResult = { methodName, ...data };
      if (data.dump) {
        toast("E", `Exception / Dump in ${state.model.name}=>${methodName}`);
      } else if (data.ok) {
        toast("S", `SE24 F8 executed ${state.model.name}=>${methodName} (${Math.round(data.timingMs || 0)} ms)`);
      } else {
        toast("E", data.error || `SE24 F8 execution failed`);
      }
    } catch (err) {
      state.testResult = { methodName, ok: false, error: err.message, console: [], messages: [] };
      toast("E", `SE24 F8 test failed: ${err.message}`);
    } finally {
      state.testing = false;
      render();
    }
  }

  // ==================== HELPERS ====================
  function methodSignatureText(mt) {
    if (!mt) return "";
    const parts = [];
    const params = Array.isArray(mt.parameters) ? mt.parameters : [];
    for (const dir of ["IMPORTING", "EXPORTING", "CHANGING", "RETURNING"]) {
      const group = params.filter((p) => p.direction === dir && p.name);
      if (group.length === 0) continue;
      const items = group.map((p) => {
        const nm = p.passByValue ? `VALUE(${p.name})` : p.name;
        const opt = p.optional ? " OPTIONAL" : "";
        const def = p.defaultValue ? ` DEFAULT ${p.defaultValue}` : "";
        return `${nm} ${p.typing} ${p.associatedType}${opt}${def}`;
      });
      parts.push(`  ${dir} ${items.join("  ")}`);
    }
    if (mt.exceptions?.length) {
      parts.push(`  RAISING ${mt.exceptions.join(" ")}`);
    }
    return `${mt.level === "STATIC" ? "CLASS-METHOD" : "METHOD"} ${mt.name}.\n${parts.join("\n")}`;
  }

  function buildLineNumbers(text) {
    const count = Math.max(1, String(text || "").split("\n").length);
    return Array.from({ length: count }, (_, i) => i + 1).join("\n");
  }

  function autoAddInterfaceStubs(intfName) {
    const cleanIntf = up(intfName);
    if (!cleanIntf || !state.model) return;
    if (!state.model.interfaces.includes(cleanIntf)) {
      state.model.interfaces.push(cleanIntf);
    }
    // Fetch interface methods to auto-add stubs if available
    fetch(`/api/se24/object?name=${encodeURIComponent(cleanIntf)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!data?.ok || !data.model?.methods) return;
        let added = 0;
        for (const im of data.model.methods) {
          const stubName = `${cleanIntf}~${up(im.name)}`;
          if (!state.model.methods.some((m) => m.name === stubName)) {
            state.model.methods.push({
              name: stubName,
              level: up(im.level || "INSTANCE"),
              visibility: "PUBLIC",
              isAbstract: false,
              isFinal: false,
              isRedefinition: false,
              forEvent: "",
              forEventOf: "",
              parameters: Array.isArray(im.parameters) ? JSON.parse(JSON.stringify(im.parameters)) : [],
              exceptions: Array.isArray(im.exceptions) ? [...im.exceptions] : [],
              body: `  " TODO: Implement ${stubName}`,
            });
            added += 1;
          }
        }
        markDirty();
        if (added > 0) toast("I", `Added ${added} stub method(s) from ${cleanIntf}`);
        render();
      })
      .catch(() => {
        markDirty();
        render();
      });
  }

  // ==================== RENDERERS ====================
  function renderHeaderOnly() {
    const root = container();
    if (!root || !state.model) return;
    const hdr = root.querySelector(".p2-header-bar");
    if (!hdr) return;
    const isIntf = state.model.objectType === "INTF";
    hdr.innerHTML = `
      <div class="p2-header-title-wrap">
        <span class="obj-badge ${isIntf ? "intf" : "clas"}">${isIntf ? "INTF" : "CLS"}</span>
        <span class="p2-object-name">${esc(state.model.name)}</span>
        <span class="badge badge-warn se24-dirty-badge ${state.dirty ? "" : "hidden"}">MODIFIED</span>
        ${state.model.description ? `<span class="p2-object-sub" title="${esc(state.model.description)}">${esc(state.model.description)}</span>` : ""}
      </div>
      <div class="p2-header-actions">
        <button type="button" class="p2-btn ${state.viewMode === "source" ? "active-toggle" : ""}" data-act="toggle-mode" title="Toggle Form-Based ⇄ Source Code-Based">
          ${state.viewMode === "source" ? "⇄ Form View" : "⇄ Source Code"}
        </button>
        <button type="button" class="p2-btn primary" data-act="save" ${state.saving ? "disabled" : ""} title="Save &amp; Check with @abaplint (Ctrl+S)">
          ${state.saving ? "Saving…" : "💾 Save & Check"}
        </button>
        ${!isIntf ? `<button type="button" class="p2-btn test-f8 ${state.viewMode === "tester" ? "active-toggle" : ""}" data-act="tester" title="SE24 Direct Class &amp; Method Tester (F8)">▶ Test (F8)</button>` : ""}
        <button type="button" class="p2-btn" data-act="close" title="Close SE24 and return to Monaco Editor">Close to Editor</button>
      </div>
    `;
    hdr.querySelector('[data-act="toggle-mode"]').addEventListener("click", toggleViewMode);
    hdr.querySelector('[data-act="save"]').addEventListener("click", saveObject);
    hdr.querySelector('[data-act="tester"]')?.addEventListener("click", () => {
      if (state.viewMode === "tester") state.viewMode = "form";
      else {
        state.viewMode = "tester";
        if (!state.testSelectedMethod) {
          const pub = state.model.methods.find((m) => m.visibility === "PUBLIC" && !m.isAbstract && m.level !== "CONSTRUCTOR");
          if (pub) state.testSelectedMethod = pub.name;
        }
      }
      render();
    });
    hdr.querySelector('[data-act="close"]').addEventListener("click", () => {
      const targetPath = state.path;
      close();
      if (hooks.onOpenInMonaco && targetPath) hooks.onOpenInMonaco(targetPath);
    });
  }

  function renderCheckBar() {
    if (!state.lastCheck) return "";
    const errs = state.lastCheck.errors ?? 0;
    const warns = state.lastCheck.warnings ?? 0;
    const cls = errs > 0 ? "err" : warns > 0 ? "warn" : "ok";
    const icon = errs > 0 ? "✖" : warns > 0 ? "▲" : "✓";
    const issues = Array.isArray(state.lastCheck.issues) ? state.lastCheck.issues : [];
    const issueHtml = errs > 0 || warns > 0
      ? `<div class="se24-check-issues">
          ${issues.slice(0, 8).map((iss) =>
            `<div>[${esc(iss.severity)}] Line ${iss.start?.row || 1}: ${esc(iss.message)}</div>`
          ).join("")}
         </div>`
      : "";
    return `
      <div class="se24-check-bar ${cls}">
        <strong>${icon} @abaplint Check:</strong>
        <span>${errs} error(s), ${warns} warning(s)</span>
        <span style="margin-left:auto;font-family:var(--font-mono);font-size:10.5px">${esc(state.path)}</span>
      </div>
      ${issueHtml}
    `;
  }

  function renderTabsBar() {
    const m = state.model;
    const tabs = [
      { id: "properties", label: "Properties", count: "" },
      { id: "interfaces", label: "Interfaces", count: m.interfaces.length },
      { id: "friends", label: "Friends", count: m.friends.length },
      { id: "attributes", label: "Attributes", count: m.attributes.length },
      { id: "methods", label: "Methods", count: m.methods.length },
      { id: "events", label: "Events", count: m.events.length },
      { id: "types", label: "Types", count: m.types.length },
    ];
    return `
      <div class="p2-tabs-bar" role="tablist">
        ${tabs.map((t) => `
          <button type="button" class="p2-tab ${state.activeTab === t.id ? "active" : ""}" data-se24-tab="${t.id}">
            <span>${esc(t.label)}</span>
            ${t.count !== "" ? `<span class="badge badge-neutral">${t.count}</span>` : ""}
          </button>`).join("")}
      </div>
    `;
  }

  // ---- TAB 1: Properties ----
  function renderTabProperties(body) {
    const m = state.model;
    const isIntf = m.objectType === "INTF";
    body.innerHTML = `
      <div class="se24-card">
        <div class="se24-card-head">Class / Interface Properties</div>
        <div class="se24-card-body">
          <div class="se24-prop-grid">
            <div class="se24-field">
              <label>Object Name</label>
              <input class="se24-input mono" value="${esc(m.name)}" readonly />
            </div>
            <div class="se24-field">
              <label>Object Type</label>
              <input class="se24-input mono" value="${isIntf ? "INTF (Global Interface)" : "CLAS (Global Class)"}" readonly />
            </div>
            <div class="se24-field" style="grid-column: span 2">
              <label>Description</label>
              <input class="se24-input" id="se24-prop-desc" value="${esc(m.description)}" placeholder="Short description of this class or interface" />
            </div>
            ${!isIntf ? `
            <div class="se24-field">
              <label>Superclass (INHERITING FROM)</label>
              <input class="se24-input mono" id="se24-prop-super" value="${esc(m.superclass)}" placeholder="e.g. ZCL_DOCUMENT_ABS or CX_STATIC_CHECK" />
            </div>
            <div class="se24-field">
              <label>Instantiation (CREATE ...)</label>
              <select class="se24-select mono" id="se24-prop-inst">
                <option value="PUBLIC" ${m.instantiation === "PUBLIC" ? "selected" : ""}>CREATE PUBLIC</option>
                <option value="PROTECTED" ${m.instantiation === "PROTECTED" ? "selected" : ""}>CREATE PROTECTED</option>
                <option value="PRIVATE" ${m.instantiation === "PRIVATE" ? "selected" : ""}>CREATE PRIVATE</option>
              </select>
            </div>` : ""}
          </div>
          ${!isIntf ? `
          <div class="se24-checks-row">
            <label class="se24-check-label"><input type="checkbox" id="se24-prop-final" ${m.isFinal ? "checked" : ""} /> Final</label>
            <label class="se24-check-label"><input type="checkbox" id="se24-prop-abstract" ${m.isAbstract ? "checked" : ""} /> Abstract</label>
            <label class="se24-check-label"><input type="checkbox" id="se24-prop-exc" ${m.isExceptionClass ? "checked" : ""} /> Exception Class (ZCX_*)</label>
          </div>` : ""}
        </div>
      </div>
    `;
    body.querySelector("#se24-prop-desc").addEventListener("input", (e) => { m.description = e.target.value; markDirty(); });
    if (!isIntf) {
      body.querySelector("#se24-prop-super").addEventListener("input", (e) => { m.superclass = up(e.target.value); markDirty(); });
      body.querySelector("#se24-prop-inst").addEventListener("change", (e) => { m.instantiation = e.target.value; markDirty(); });
      body.querySelector("#se24-prop-final").addEventListener("change", (e) => { m.isFinal = e.target.checked; markDirty(); });
      body.querySelector("#se24-prop-abstract").addEventListener("change", (e) => { m.isAbstract = e.target.checked; markDirty(); });
      body.querySelector("#se24-prop-exc").addEventListener("change", (e) => {
        m.isExceptionClass = e.target.checked;
        if (m.isExceptionClass && !m.superclass) {
          m.superclass = "CX_STATIC_CHECK";
          body.querySelector("#se24-prop-super").value = m.superclass;
        }
        markDirty();
      });
    }
  }

  // ---- TAB 2: Interfaces ----
  function renderTabInterfaces(body) {
    const m = state.model;
    body.innerHTML = `
      <div class="se24-card">
        <div class="se24-card-head">
          <span>Implemented Interfaces (INTERFACES)</span>
          <div class="se24-card-head-right">
            <input class="se24-input mono" id="se24-add-intf-in" placeholder="ZIF_PAY_DEMO" style="height:24px;width:170px" />
            <button type="button" class="p2-btn primary" id="se24-add-intf-btn" style="height:24px">+ Add Interface</button>
          </div>
        </div>
        <div class="se24-grid-wrap">
          <table class="se24-grid">
            <thead><tr><th>Interface Name</th><th style="width:90px">Action</th></tr></thead>
            <tbody>
              ${m.interfaces.length === 0
                ? `<tr><td colspan="2" style="text-align:center;color:var(--fg-muted);padding:14px">No interfaces implemented.</td></tr>`
                : m.interfaces.map((itf, i) => `
                  <tr>
                    <td style="font-family:var(--font-mono);font-weight:600;padding:6px 8px">${esc(itf)}</td>
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-intf="${i}">Remove</button></td>
                  </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    const addFn = () => {
      const val = up(body.querySelector("#se24-add-intf-in").value);
      if (!val) return;
      autoAddInterfaceStubs(val);
    };
    body.querySelector("#se24-add-intf-btn").addEventListener("click", addFn);
    body.querySelector("#se24-add-intf-in").addEventListener("keydown", (e) => { if (e.key === "Enter") addFn(); });
    body.querySelectorAll("[data-del-intf]").forEach((btn) =>
      btn.addEventListener("click", () => {
        m.interfaces.splice(Number(btn.dataset.delIntf), 1);
        markDirty();
        render();
      })
    );
  }

  // ---- TAB 3: Friends ----
  function renderTabFriends(body) {
    const m = state.model;
    body.innerHTML = `
      <div class="se24-card">
        <div class="se24-card-head">
          <span>Friend Classes (FRIENDS)</span>
          <div class="se24-card-head-right">
            <input class="se24-input mono" id="se24-add-fr-in" placeholder="ZCL_AUDITOR_FR" style="height:24px;width:170px" />
            <button type="button" class="p2-btn primary" id="se24-add-fr-btn" style="height:24px">+ Add Friend</button>
          </div>
        </div>
        <div class="se24-grid-wrap">
          <table class="se24-grid">
            <thead><tr><th>Friend Class Name</th><th style="width:90px">Action</th></tr></thead>
            <tbody>
              ${m.friends.length === 0
                ? `<tr><td colspan="2" style="text-align:center;color:var(--fg-muted);padding:14px">No friends defined.</td></tr>`
                : m.friends.map((fr, i) => `
                  <tr>
                    <td style="font-family:var(--font-mono);font-weight:600;padding:6px 8px">${esc(fr)}</td>
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-fr="${i}">Remove</button></td>
                  </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    const addFn = () => {
      const val = up(body.querySelector("#se24-add-fr-in").value);
      if (!val) return;
      if (!m.friends.includes(val)) m.friends.push(val);
      markDirty();
      render();
    };
    body.querySelector("#se24-add-fr-btn").addEventListener("click", addFn);
    body.querySelector("#se24-add-fr-in").addEventListener("keydown", (e) => { if (e.key === "Enter") addFn(); });
    body.querySelectorAll("[data-del-fr]").forEach((btn) =>
      btn.addEventListener("click", () => {
        m.friends.splice(Number(btn.dataset.delFr), 1);
        markDirty();
        render();
      })
    );
  }

  // ---- TAB 4: Attributes ----
  function renderTabAttributes(body) {
    const m = state.model;
    body.innerHTML = `
      <div class="se24-card">
        <div class="se24-card-head">
          <span>Attributes</span>
          <div class="se24-card-head-right">
            <button type="button" class="p2-btn primary" id="se24-add-attr" style="height:24px">+ Add Attribute</button>
          </div>
        </div>
        <div class="se24-grid-wrap">
          <table class="se24-grid">
            <thead>
              <tr>
                <th>Attribute</th>
                <th style="width:108px">Level</th>
                <th style="width:108px">Visibility</th>
                <th style="width:70px;text-align:center">Read-Only</th>
                <th style="width:106px">Typing</th>
                <th>Associated Type</th>
                <th>Initial Value</th>
                <th style="width:36px"></th>
              </tr>
            </thead>
            <tbody>
              ${m.attributes.length === 0
                ? `<tr><td colspan="8" style="text-align:center;color:var(--fg-muted);padding:14px">No attributes defined. Click + Add Attribute.</td></tr>`
                : m.attributes.map((a, i) => `
                  <tr data-ai="${i}">
                    <td><input class="se24-cell-in" data-f="name" value="${esc(a.name)}" placeholder="MV_FIELD" /></td>
                    <td><select class="se24-cell-sel" data-f="level">
                      <option value="INSTANCE" ${a.level === "INSTANCE" ? "selected" : ""}>INSTANCE</option>
                      <option value="STATIC" ${a.level === "STATIC" ? "selected" : ""}>STATIC</option>
                      <option value="CONSTANT" ${a.level === "CONSTANT" ? "selected" : ""}>CONSTANT</option>
                    </select></td>
                    <td><select class="se24-cell-sel" data-f="visibility">
                      <option value="PUBLIC" ${a.visibility === "PUBLIC" ? "selected" : ""}>PUBLIC</option>
                      <option value="PROTECTED" ${a.visibility === "PROTECTED" ? "selected" : ""}>PROTECTED</option>
                      <option value="PRIVATE" ${a.visibility === "PRIVATE" ? "selected" : ""}>PRIVATE</option>
                    </select></td>
                    <td><div class="se24-cell-chk"><input type="checkbox" data-f="readOnly" ${a.readOnly ? "checked" : ""} /></div></td>
                    <td><select class="se24-cell-sel" data-f="typing">
                      <option value="TYPE" ${a.typing === "TYPE" ? "selected" : ""}>TYPE</option>
                      <option value="TYPE REF TO" ${a.typing === "TYPE REF TO" ? "selected" : ""}>TYPE REF TO</option>
                    </select></td>
                    <td><input class="se24-cell-in" data-f="associatedType" value="${esc(a.associatedType)}" placeholder="STRING" /></td>
                    <td><input class="se24-cell-in" data-f="initialValue" value="${esc(a.initialValue)}" placeholder="optional" /></td>
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-attr="${i}" title="Delete">✕</button></td>
                  </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelector("#se24-add-attr").addEventListener("click", () => {
      m.attributes.push({
        name: "MV_NEW_ATTR",
        level: "INSTANCE",
        visibility: "PRIVATE",
        readOnly: false,
        typing: "TYPE",
        associatedType: "STRING",
        initialValue: "",
      });
      markDirty();
      render();
    });
    body.querySelectorAll("tbody tr[data-ai]").forEach((tr) => {
      const idx = Number(tr.dataset.ai);
      tr.querySelectorAll("[data-f]").forEach((inp) => {
        const evt = inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input";
        inp.addEventListener(evt, () => {
          const f = inp.dataset.f;
          if (inp.type === "checkbox") m.attributes[idx][f] = inp.checked;
          else if (f === "name" || f === "associatedType") m.attributes[idx][f] = up(inp.value);
          else m.attributes[idx][f] = inp.value;
          markDirty();
        });
      });
    });
    body.querySelectorAll("[data-del-attr]").forEach((btn) =>
      btn.addEventListener("click", () => {
        m.attributes.splice(Number(btn.dataset.delAttr), 1);
        markDirty();
        render();
      })
    );
  }

  // ---- TAB 5: Methods (+ Parameters / Exceptions + Double-Click Code Editor) ----
  function renderTabMethods(body) {
    const m = state.model;
    if (state.selectedMethodIdx >= m.methods.length) state.selectedMethodIdx = Math.max(0, m.methods.length - 1);
    const sel = m.methods[state.selectedMethodIdx] || null;
    const isIntf = m.objectType === "INTF";

    body.innerHTML = `
      <div class="se24-card">
        <div class="se24-card-head">
          <span>Methods</span>
          <span class="se24-hint">${isIntf ? "(Interface signatures)" : "· Double-click a row (or click Code) to edit ABAP method body"}</span>
          <div class="se24-card-head-right">
            <button type="button" class="p2-btn primary" id="se24-add-method" style="height:24px">+ Add Method</button>
          </div>
        </div>
        <div class="se24-grid-wrap" style="max-height:240px">
          <table class="se24-grid">
            <thead>
              <tr>
                <th>Method</th>
                <th style="width:128px">Level</th>
                <th style="width:102px">Visibility</th>
                <th style="width:46px;text-align:center" title="Abstract">Abs</th>
                <th style="width:46px;text-align:center" title="Final">Fin</th>
                <th style="width:52px;text-align:center" title="Redefinition">Redef</th>
                <th style="width:110px">FOR EVENT</th>
                <th style="width:115px">OF Class</th>
                ${!isIntf ? `<th style="width:56px;text-align:center">Code</th>` : ""}
                <th style="width:32px"></th>
              </tr>
            </thead>
            <tbody>
              ${m.methods.length === 0
                ? `<tr><td colspan="${isIntf ? 9 : 10}" style="text-align:center;color:var(--fg-muted);padding:14px">No methods defined.</td></tr>`
                : m.methods.map((mt, i) => `
                  <tr data-mi="${i}" class="${i === state.selectedMethodIdx ? "selected" : ""}">
                    <td><input class="se24-cell-in" data-f="name" value="${esc(mt.name)}" /></td>
                    <td><select class="se24-cell-sel" data-f="level">
                      <option value="INSTANCE" ${mt.level === "INSTANCE" ? "selected" : ""}>INSTANCE</option>
                      <option value="STATIC" ${mt.level === "STATIC" ? "selected" : ""}>STATIC</option>
                      <option value="CONSTRUCTOR" ${mt.level === "CONSTRUCTOR" ? "selected" : ""}>CONSTRUCTOR</option>
                      <option value="CLASS_CONSTRUCTOR" ${mt.level === "CLASS_CONSTRUCTOR" ? "selected" : ""}>CLASS_CONSTR</option>
                    </select></td>
                    <td><select class="se24-cell-sel" data-f="visibility">
                      <option value="PUBLIC" ${mt.visibility === "PUBLIC" ? "selected" : ""}>PUBLIC</option>
                      <option value="PROTECTED" ${mt.visibility === "PROTECTED" ? "selected" : ""}>PROTECTED</option>
                      <option value="PRIVATE" ${mt.visibility === "PRIVATE" ? "selected" : ""}>PRIVATE</option>
                    </select></td>
                    <td><div class="se24-cell-chk"><input type="checkbox" data-f="isAbstract" ${mt.isAbstract ? "checked" : ""} /></div></td>
                    <td><div class="se24-cell-chk"><input type="checkbox" data-f="isFinal" ${mt.isFinal ? "checked" : ""} /></div></td>
                    <td><div class="se24-cell-chk"><input type="checkbox" data-f="isRedefinition" ${mt.isRedefinition ? "checked" : ""} /></div></td>
                    <td><input class="se24-cell-in" data-f="forEvent" value="${esc(mt.forEvent)}" placeholder="optional" /></td>
                    <td><input class="se24-cell-in" data-f="forEventOf" value="${esc(mt.forEventOf)}" placeholder="optional" /></td>
                    ${!isIntf ? `<td style="text-align:center"><button type="button" class="se24-row-open" data-open-code="${i}" title="Edit method body">Code</button></td>` : ""}
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-m="${i}" title="Delete">✕</button></td>
                  </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>

      ${sel ? `
      <div class="se24-card">
        <div class="se24-subpanel-tabs">
          <strong style="font-family:var(--font-mono);font-size:12px;margin-right:6px">${esc(sel.name || "(method)")}:</strong>
          <button type="button" class="se24-subtab-btn ${state.methodSubTab === "params" ? "active" : ""}" data-msub="params">
            Parameters (${sel.parameters.length})
          </button>
          <button type="button" class="se24-subtab-btn ${state.methodSubTab === "exceptions" ? "active" : ""}" data-msub="exceptions">
            Exceptions (${sel.exceptions.length})
          </button>
          <div style="margin-left:auto">
            ${state.methodSubTab === "params"
              ? `<button type="button" class="p2-btn primary" id="se24-add-param" style="height:24px">+ Add Parameter</button>`
              : `<button type="button" class="p2-btn primary" id="se24-add-exc" style="height:24px">+ Add Exception</button>`}
          </div>
        </div>
        ${state.methodSubTab === "params" ? `
        <div class="se24-grid-wrap" style="max-height:200px">
          <table class="se24-grid">
            <thead>
              <tr>
                <th>Parameter</th>
                <th style="width:110px">Type</th>
                <th style="width:52px;text-align:center" title="Pass by VALUE()">VALUE</th>
                <th style="width:108px">Typing</th>
                <th>Associated Type</th>
                <th style="width:62px;text-align:center">Optional</th>
                <th>Default</th>
                <th style="width:32px"></th>
              </tr>
            </thead>
            <tbody>
              ${sel.parameters.length === 0
                ? `<tr><td colspan="8" style="text-align:center;color:var(--fg-muted);padding:12px">No parameters. Click + Add Parameter.</td></tr>`
                : sel.parameters.map((p, pi) => `
                  <tr data-pi="${pi}">
                    <td><input class="se24-cell-in" data-pf="name" value="${esc(p.name)}" placeholder="IV_PARAM" /></td>
                    <td><select class="se24-cell-sel" data-pf="direction">
                      <option value="IMPORTING" ${p.direction === "IMPORTING" ? "selected" : ""}>IMPORTING</option>
                      <option value="EXPORTING" ${p.direction === "EXPORTING" ? "selected" : ""}>EXPORTING</option>
                      <option value="CHANGING" ${p.direction === "CHANGING" ? "selected" : ""}>CHANGING</option>
                      <option value="RETURNING" ${p.direction === "RETURNING" ? "selected" : ""}>RETURNING</option>
                    </select></td>
                    <td><div class="se24-cell-chk"><input type="checkbox" data-pf="passByValue" ${p.passByValue ? "checked" : ""} /></div></td>
                    <td><select class="se24-cell-sel" data-pf="typing">
                      <option value="TYPE" ${p.typing === "TYPE" ? "selected" : ""}>TYPE</option>
                      <option value="TYPE REF TO" ${p.typing === "TYPE REF TO" ? "selected" : ""}>TYPE REF TO</option>
                    </select></td>
                    <td><input class="se24-cell-in" data-pf="associatedType" value="${esc(p.associatedType)}" placeholder="STRING" /></td>
                    <td><div class="se24-cell-chk"><input type="checkbox" data-pf="optional" ${p.optional ? "checked" : ""} /></div></td>
                    <td><input class="se24-cell-in" data-pf="defaultValue" value="${esc(p.defaultValue)}" placeholder="optional" /></td>
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-p="${pi}">✕</button></td>
                  </tr>`).join("")}
            </tbody>
          </table>
        </div>` : `
        <div class="se24-card-body">
          <div style="display:flex;gap:8px;margin-bottom:8px">
            <input class="se24-input mono" id="se24-exc-in" placeholder="ZCX_BAD_AMOUNT" style="width:220px;height:26px" />
          </div>
          <div class="se24-grid-wrap" style="max-height:160px">
            <table class="se24-grid">
              <thead><tr><th>Exception Class (RAISING)</th><th style="width:80px">Action</th></tr></thead>
              <tbody>
                ${sel.exceptions.length === 0
                  ? `<tr><td colspan="2" style="text-align:center;color:var(--fg-muted);padding:10px">No exceptions declared.</td></tr>`
                  : sel.exceptions.map((ex, ei) => `
                    <tr>
                      <td style="font-family:var(--font-mono);padding:5px 8px">${esc(ex)}</td>
                      <td style="text-align:center"><button type="button" class="se24-row-del" data-del-ex="${ei}">Remove</button></td>
                    </tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>`}
      </div>` : ""}
    `;

    body.querySelector("#se24-add-method").addEventListener("click", () => {
      m.methods.push({
        name: "NEW_METHOD",
        level: "INSTANCE",
        visibility: "PUBLIC",
        isAbstract: false,
        isFinal: false,
        isRedefinition: false,
        forEvent: "",
        forEventOf: "",
        parameters: [],
        exceptions: [],
        body: '  " Method implementation',
      });
      state.selectedMethodIdx = m.methods.length - 1;
      markDirty();
      render();
    });

    body.querySelectorAll("tbody tr[data-mi]").forEach((tr) => {
      const idx = Number(tr.dataset.mi);
      tr.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        if (state.selectedMethodIdx !== idx) {
          state.selectedMethodIdx = idx;
          render();
        }
      });
      if (!isIntf) {
        tr.addEventListener("dblclick", (e) => {
          if (e.target.closest("button") || e.target.closest("select") || e.target.type === "checkbox") return;
          state.editingMethodIdx = idx;
          state.viewMode = "method";
          render();
        });
      }
      tr.querySelectorAll("[data-f]").forEach((inp) => {
        const evt = inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input";
        inp.addEventListener(evt, () => {
          const f = inp.dataset.f;
          if (inp.type === "checkbox") m.methods[idx][f] = inp.checked;
          else if (["name", "forEvent", "forEventOf"].includes(f)) m.methods[idx][f] = up(inp.value);
          else m.methods[idx][f] = inp.value;
          markDirty();
        });
      });
    });

    body.querySelectorAll("[data-open-code]").forEach((btn) =>
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.editingMethodIdx = Number(btn.dataset.openCode);
        state.viewMode = "method";
        render();
      })
    );
    body.querySelectorAll("[data-del-m]").forEach((btn) =>
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        m.methods.splice(Number(btn.dataset.delM), 1);
        state.selectedMethodIdx = Math.max(0, state.selectedMethodIdx - 1);
        markDirty();
        render();
      })
    );

    if (sel) {
      body.querySelectorAll("[data-msub]").forEach((btn) =>
        btn.addEventListener("click", () => {
          state.methodSubTab = btn.dataset.msub;
          render();
        })
      );
      body.querySelector("#se24-add-param")?.addEventListener("click", () => {
        sel.parameters.push({
          name: "IV_PARAM",
          direction: "IMPORTING",
          passByValue: false,
          typing: "TYPE",
          associatedType: "STRING",
          optional: false,
          defaultValue: "",
        });
        markDirty();
        render();
      });
      body.querySelectorAll("tbody tr[data-pi]").forEach((tr) => {
        const pi = Number(tr.dataset.pi);
        tr.querySelectorAll("[data-pf]").forEach((inp) => {
          const evt = inp.type === "checkbox" || inp.tagName === "SELECT" ? "change" : "input";
          inp.addEventListener(evt, () => {
            const pf = inp.dataset.pf;
            if (inp.type === "checkbox") sel.parameters[pi][pf] = inp.checked;
            else if (pf === "name" || pf === "associatedType") sel.parameters[pi][pf] = up(inp.value);
            else sel.parameters[pi][pf] = inp.value;
            markDirty();
          });
        });
      });
      body.querySelectorAll("[data-del-p]").forEach((btn) =>
        btn.addEventListener("click", () => {
          sel.parameters.splice(Number(btn.dataset.delP), 1);
          markDirty();
          render();
        })
      );
      body.querySelector("#se24-add-exc")?.addEventListener("click", () => {
        const v = up(body.querySelector("#se24-exc-in")?.value || "CX_STATIC_CHECK");
        if (v && !sel.exceptions.includes(v)) sel.exceptions.push(v);
        markDirty();
        render();
      });
      body.querySelectorAll("[data-del-ex]").forEach((btn) =>
        btn.addEventListener("click", () => {
          sel.exceptions.splice(Number(btn.dataset.delEx), 1);
          markDirty();
          render();
        })
      );
    }
  }

  // ---- TAB 6: Events ----
  function renderTabEvents(body) {
    const m = state.model;
    if (state.selectedEventIdx >= m.events.length) state.selectedEventIdx = Math.max(0, m.events.length - 1);
    const sel = m.events[state.selectedEventIdx] || null;

    body.innerHTML = `
      <div class="se24-card">
        <div class="se24-card-head">
          <span>Events</span>
          <div class="se24-card-head-right">
            <button type="button" class="p2-btn primary" id="se24-add-ev" style="height:24px">+ Add Event</button>
          </div>
        </div>
        <div class="se24-grid-wrap" style="max-height:220px">
          <table class="se24-grid">
            <thead>
              <tr><th>Event</th><th style="width:120px">Level</th><th style="width:120px">Visibility</th><th style="width:36px"></th></tr>
            </thead>
            <tbody>
              ${m.events.length === 0
                ? `<tr><td colspan="4" style="text-align:center;color:var(--fg-muted);padding:12px">No events defined.</td></tr>`
                : m.events.map((ev, i) => `
                  <tr data-evi="${i}" class="${i === state.selectedEventIdx ? "selected" : ""}">
                    <td><input class="se24-cell-in" data-f="name" value="${esc(ev.name)}" placeholder="LOW_STOCK" /></td>
                    <td><select class="se24-cell-sel" data-f="level">
                      <option value="INSTANCE" ${ev.level === "INSTANCE" ? "selected" : ""}>INSTANCE</option>
                      <option value="STATIC" ${ev.level === "STATIC" ? "selected" : ""}>STATIC</option>
                    </select></td>
                    <td><select class="se24-cell-sel" data-f="visibility">
                      <option value="PUBLIC" ${ev.visibility === "PUBLIC" ? "selected" : ""}>PUBLIC</option>
                      <option value="PROTECTED" ${ev.visibility === "PROTECTED" ? "selected" : ""}>PROTECTED</option>
                      <option value="PRIVATE" ${ev.visibility === "PRIVATE" ? "selected" : ""}>PRIVATE</option>
                    </select></td>
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-ev="${i}">✕</button></td>
                  </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>

      ${sel ? `
      <div class="se24-card">
        <div class="se24-card-head">
          <span>Event Parameters (EXPORTING) — ${esc(sel.name)}</span>
          <div class="se24-card-head-right">
            <button type="button" class="p2-btn primary" id="se24-add-evp" style="height:24px">+ Add Parameter</button>
          </div>
        </div>
        <div class="se24-grid-wrap" style="max-height:180px">
          <table class="se24-grid">
            <thead><tr><th>Parameter</th><th style="width:120px">Typing</th><th>Associated Type</th><th style="width:36px"></th></tr></thead>
            <tbody>
              ${sel.parameters.length === 0
                ? `<tr><td colspan="4" style="text-align:center;color:var(--fg-muted);padding:10px">No event parameters.</td></tr>`
                : sel.parameters.map((p, pi) => `
                  <tr data-evpi="${pi}">
                    <td><input class="se24-cell-in" data-pf="name" value="${esc(p.name)}" placeholder="EV_QTY" /></td>
                    <td><select class="se24-cell-sel" data-pf="typing">
                      <option value="TYPE" ${p.typing === "TYPE" ? "selected" : ""}>TYPE</option>
                      <option value="TYPE REF TO" ${p.typing === "TYPE REF TO" ? "selected" : ""}>TYPE REF TO</option>
                    </select></td>
                    <td><input class="se24-cell-in" data-pf="associatedType" value="${esc(p.associatedType)}" placeholder="I" /></td>
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-evp="${pi}">✕</button></td>
                  </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>` : ""}
    `;

    body.querySelector("#se24-add-ev").addEventListener("click", () => {
      m.events.push({ name: "NEW_EVENT", level: "INSTANCE", visibility: "PUBLIC", parameters: [] });
      state.selectedEventIdx = m.events.length - 1;
      markDirty();
      render();
    });
    body.querySelectorAll("tbody tr[data-evi]").forEach((tr) => {
      const idx = Number(tr.dataset.evi);
      tr.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        if (state.selectedEventIdx !== idx) {
          state.selectedEventIdx = idx;
          render();
        }
      });
      tr.querySelectorAll("[data-f]").forEach((inp) => {
        inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
          const f = inp.dataset.f;
          m.events[idx][f] = f === "name" ? up(inp.value) : inp.value;
          markDirty();
        });
      });
    });
    body.querySelectorAll("[data-del-ev]").forEach((btn) =>
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        m.events.splice(Number(btn.dataset.delEv), 1);
        state.selectedEventIdx = Math.max(0, state.selectedEventIdx - 1);
        markDirty();
        render();
      })
    );
    if (sel) {
      body.querySelector("#se24-add-evp")?.addEventListener("click", () => {
        sel.parameters.push({ name: "EV_VALUE", typing: "TYPE", associatedType: "STRING" });
        markDirty();
        render();
      });
      body.querySelectorAll("tbody tr[data-evpi]").forEach((tr) => {
        const pi = Number(tr.dataset.evpi);
        tr.querySelectorAll("[data-pf]").forEach((inp) => {
          inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
            const pf = inp.dataset.pf;
            sel.parameters[pi][pf] = pf === "name" || pf === "associatedType" ? up(inp.value) : inp.value;
            markDirty();
          });
        });
      });
      body.querySelectorAll("[data-del-evp]").forEach((btn) =>
        btn.addEventListener("click", () => {
          sel.parameters.splice(Number(btn.dataset.delEvp), 1);
          markDirty();
          render();
        })
      );
    }
  }

  // ---- TAB 7: Types ----
  function renderTabTypes(body) {
    const m = state.model;
    body.innerHTML = `
      <div class="se24-card">
        <div class="se24-card-head">
          <span>Local / Public TYPES Declarations</span>
          <div class="se24-card-head-right">
            <button type="button" class="p2-btn primary" id="se24-add-type" style="height:24px">+ Add Type</button>
          </div>
        </div>
        <div class="se24-grid-wrap">
          <table class="se24-grid">
            <thead><tr><th style="width:160px">Type Name</th><th style="width:115px">Visibility</th><th>ABAP TYPES Definition</th><th style="width:36px"></th></tr></thead>
            <tbody>
              ${m.types.length === 0
                ? `<tr><td colspan="4" style="text-align:center;color:var(--fg-muted);padding:14px">No custom types declared.</td></tr>`
                : m.types.map((t, i) => `
                  <tr data-ti="${i}">
                    <td><input class="se24-cell-in" data-f="name" value="${esc(t.name)}" placeholder="TY_ITEM" /></td>
                    <td><select class="se24-cell-sel" data-f="visibility">
                      <option value="PUBLIC" ${t.visibility === "PUBLIC" ? "selected" : ""}>PUBLIC</option>
                      <option value="PROTECTED" ${t.visibility === "PROTECTED" ? "selected" : ""}>PROTECTED</option>
                      <option value="PRIVATE" ${t.visibility === "PRIVATE" ? "selected" : ""}>PRIVATE</option>
                    </select></td>
                    <td><input class="se24-cell-in" data-f="definition" value="${esc(t.definition)}" placeholder="BEGIN OF ty_item, id TYPE i, END OF ty_item" /></td>
                    <td style="text-align:center"><button type="button" class="se24-row-del" data-del-t="${i}">✕</button></td>
                  </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelector("#se24-add-type").addEventListener("click", () => {
      m.types.push({ name: "TY_CUSTOM", visibility: "PUBLIC", definition: "string" });
      markDirty();
      render();
    });
    body.querySelectorAll("tbody tr[data-ti]").forEach((tr) => {
      const idx = Number(tr.dataset.ti);
      tr.querySelectorAll("[data-f]").forEach((inp) => {
        inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
          const f = inp.dataset.f;
          m.types[idx][f] = f === "name" ? up(inp.value) : inp.value;
          markDirty();
        });
      });
    });
    body.querySelectorAll("[data-del-t]").forEach((btn) =>
      btn.addEventListener("click", () => {
        m.types.splice(Number(btn.dataset.delT), 1);
        markDirty();
        render();
      })
    );
  }

  // ---- DEDICATED METHOD CODE EDITOR ----
  function renderMethodEditor(wrap) {
    const mt = state.model.methods[state.editingMethodIdx];
    if (!mt) {
      state.viewMode = "form";
      render();
      return;
    }
    wrap.innerHTML = `
      <div class="se24-code-view">
        <div class="se24-code-toolbar">
          <button type="button" class="p2-btn" id="se24-back-methods">← Back to Methods</button>
          <span style="font-family:var(--font-mono);font-weight:800">${esc(state.model.name)}=&gt;${esc(mt.name)}</span>
          <span class="badge badge-info">${esc(mt.level)} · ${esc(mt.visibility)}</span>
          <span class="se24-hint" style="margin-left:auto">Press Ctrl+S to Save &amp; Check</span>
        </div>
        <div class="se24-code-sig">${esc(methodSignatureText(mt))}</div>
        <div class="se24-code-editor-wrap">
          <div class="se24-line-nums" id="se24-m-lines">${buildLineNumbers(mt.body)}</div>
          <textarea class="se24-code-textarea" id="se24-m-code" spellcheck="false">${esc(mt.body)}</textarea>
        </div>
      </div>
    `;
    const ta = wrap.querySelector("#se24-m-code");
    const ln = wrap.querySelector("#se24-m-lines");
    ta.addEventListener("input", () => {
      mt.body = ta.value;
      ln.textContent = buildLineNumbers(ta.value);
      markDirty();
    });
    ta.addEventListener("scroll", () => { ln.scrollTop = ta.scrollTop; });
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const s = ta.selectionStart;
        const end = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + "  " + ta.value.slice(end);
        ta.selectionStart = ta.selectionEnd = s + 2;
        mt.body = ta.value;
        ln.textContent = buildLineNumbers(ta.value);
        markDirty();
      }
    });
    wrap.querySelector("#se24-back-methods").addEventListener("click", () => {
      state.viewMode = "form";
      state.activeTab = "methods";
      render();
    });
    setTimeout(() => ta.focus(), 10);
  }

  // ---- SOURCE CODE VIEW ----
  function renderSourceView(wrap) {
    wrap.innerHTML = `
      <div class="se24-code-view">
        <div class="se24-code-toolbar">
          <button type="button" class="p2-btn primary" id="se24-parse-to-form">⇄ Parse Back to 7-Tab Form View</button>
          <span class="se24-hint">${esc(state.path || state.model.name)} — Edit full ABAP class/interface source directly</span>
        </div>
        <div class="se24-code-editor-wrap">
          <div class="se24-line-nums" id="se24-src-lines">${buildLineNumbers(state.source)}</div>
          <textarea class="se24-code-textarea" id="se24-src-code" spellcheck="false">${esc(state.source)}</textarea>
        </div>
      </div>
    `;
    const ta = wrap.querySelector("#se24-src-code");
    const ln = wrap.querySelector("#se24-src-lines");
    ta.addEventListener("input", () => {
      state.source = ta.value;
      ln.textContent = buildLineNumbers(ta.value);
      markDirty();
    });
    ta.addEventListener("scroll", () => { ln.scrollTop = ta.scrollTop; });
    wrap.querySelector("#se24-parse-to-form").addEventListener("click", toggleViewMode);
  }

  // ---- SE24 F8 DIRECT CLASS & METHOD TESTER ----
  function renderTesterView(wrap) {
    const m = state.model;
    const ctor = m.methods.find((mt) => mt.level === "CONSTRUCTOR");
    const ctorParams = ctor ? ctor.parameters.filter((p) => p.direction === "IMPORTING") : [];
    const testableMethods = m.methods.filter(
      (mt) => mt.visibility === "PUBLIC" && !mt.isAbstract && mt.level !== "CONSTRUCTOR" && mt.level !== "CLASS_CONSTRUCTOR"
    );

    const res = state.testResult;
    let resultHtml = `<div class="panel-empty">Select a method on the left and click <strong>Execute Method (F8)</strong>.</div>`;
    if (res) {
      const kvRows = [];
      if (res.returning !== undefined && res.returning !== null && res.returning !== "") {
        kvRows.push(["RETURNING", typeof res.returning === "object" ? JSON.stringify(res.returning, null, 2) : String(res.returning)]);
      }
      if (res.exporting && typeof res.exporting === "object") {
        for (const [k, v] of Object.entries(res.exporting)) {
          kvRows.push([`EXP: ${k}`, typeof v === "object" ? JSON.stringify(v, null, 2) : String(v)]);
        }
      }
      if (res.changing && typeof res.changing === "object") {
        for (const [k, v] of Object.entries(res.changing)) {
          kvRows.push([`CHG: ${k}`, typeof v === "object" ? JSON.stringify(v, null, 2) : String(v)]);
        }
      }
      const consoleOut = Array.isArray(res.console) ? res.console.join("\n") : "";
      const msgs = Array.isArray(res.messages) ? res.messages : [];
      resultHtml = `
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <span class="badge ${res.dump || !res.ok ? "badge-danger" : "badge-ok"}">${res.dump ? "EXCEPTION / DUMP" : res.ok ? "OK" : "ERROR"}</span>
          <strong style="font-family:var(--font-mono)">${esc(m.name)}=&gt;${esc(res.methodName)}</strong>
          ${res.timingMs !== undefined ? `<span class="se24-hint" style="margin-left:auto">${Math.round(res.timingMs)} ms</span>` : ""}
        </div>
        ${res.error ? `<div class="se24-check-issues" style="margin-bottom:8px">${esc(res.error)}</div>` : ""}
        ${res.dump ? `<div class="st22-dump-card" style="margin-bottom:8px;border-radius:4px">
          <div class="st22-exc-title">⚡ ${esc(res.dump.exceptionClass || "EXCEPTION")}</div>
          <div style="font-size:12px">${esc(res.dump.shortText || res.dump.message || "")}</div>
        </div>` : ""}
        ${kvRows.length ? `<div class="se24-test-kv">${kvRows.map(([k, v]) => `<div class="k">${esc(k)}</div><div>${esc(v)}</div>`).join("")}</div>` : ""}
        ${msgs.length ? `<div style="margin-bottom:8px">${msgs.map((msg) => `<div style="font-size:11.5px;padding:3px 6px;border-left:3px solid var(--info);background:var(--bg-panel);margin-bottom:3px">[${esc(msg.type || "I")}] ${esc(msg.text || msg)}</div>`).join("")}</div>` : ""}
        <div style="font-size:11px;font-weight:700;color:var(--fg-secondary);margin-bottom:4px">Console / WRITE / CL_DEMO_OUTPUT</div>
        <div class="se24-test-output">${esc(consoleOut || "(no console output)")}</div>
      `;
    }

    wrap.innerHTML = `
      <div class="p2-body-scroll">
        <div style="display:flex;align-items:center;gap:8px">
          <button type="button" class="p2-btn" id="se24-tester-back">← Back to Class Builder</button>
          <span style="font-weight:700">SE24 Direct Class &amp; Method Tester (F8)</span>
          <span class="se24-hint">${m.isAbstract ? "Abstract class — only Static methods can be invoked directly." : "Creates live instance (if needed) and runs real compiled ABAP!"}</span>
        </div>
        <div class="se24-tester-layout">
          <div class="se24-card">
            <div class="se24-card-head">Parameters &amp; Methods</div>
            <div class="se24-card-body" style="overflow-y:auto;max-height:520px">
              ${!m.isAbstract && ctorParams.length > 0 ? `
              <div class="se24-method-card" style="border-color:var(--accent)">
                <div class="se24-method-card-head">
                  <span class="badge badge-info">CONSTRUCTOR</span>
                  <span class="se24-method-card-name">CREATE OBJECT</span>
                </div>
                ${ctorParams.map((p) => `
                  <div class="se24-param-row">
                    <span class="se24-param-label">${esc(p.name)} <span style="opacity:.7">(${esc(p.associatedType)})</span></span>
                    <input class="se24-input mono" data-ctor-p="${esc(p.name)}" value="${esc(state.testCtorInputs[p.name] ?? p.defaultValue ?? "")}" placeholder="${p.optional ? "optional" : "value"}" />
                  </div>`).join("")}
              </div>` : ""}
              ${testableMethods.length === 0
                ? `<div class="panel-empty">No public testable methods found.</div>`
                : testableMethods.map((mt) => {
                    const inputs = mt.parameters.filter((p) => p.direction === "IMPORTING" || p.direction === "CHANGING");
                    const mVals = state.testMethodInputs[mt.name] || {};
                    return `
                    <div class="se24-method-card">
                      <div class="se24-method-card-head">
                        <span class="badge ${mt.level === "STATIC" ? "badge-warn" : "badge-ok"}">${mt.level === "STATIC" ? "STATIC" : "INSTANCE"}</span>
                        <span class="se24-method-card-name">${esc(mt.name)}</span>
                        <button type="button" class="p2-btn test-f8" style="margin-left:auto;height:24px" data-run-m="${esc(mt.name)}" ${state.testing ? "disabled" : ""}>
                          ${state.testing && state.testSelectedMethod === mt.name ? "Running…" : "▶ Execute Method (F8)"}
                        </button>
                      </div>
                      ${inputs.length === 0
                        ? `<div class="se24-hint">No importing/changing parameters.</div>`
                        : inputs.map((p) => `
                          <div class="se24-param-row">
                            <span class="se24-param-label">${esc(p.name)} <span style="opacity:.7">(${esc(p.associatedType)})</span></span>
                            <input class="se24-input mono" data-mp-m="${esc(mt.name)}" data-mp-p="${esc(p.name)}" value="${esc(mVals[p.name] ?? p.defaultValue ?? "")}" placeholder="${p.optional ? "optional" : "value"}" />
                          </div>`).join("")}
                    </div>`;
                  }).join("")}
            </div>
          </div>

          <div class="se24-card">
            <div class="se24-card-head">Execution Result</div>
            <div class="se24-card-body" style="overflow-y:auto;max-height:520px">${resultHtml}</div>
          </div>
        </div>
      </div>
    `;

    wrap.querySelector("#se24-tester-back").addEventListener("click", () => {
      state.viewMode = "form";
      render();
    });
    wrap.querySelectorAll("[data-ctor-p]").forEach((inp) => {
      inp.addEventListener("input", () => { state.testCtorInputs[inp.dataset.ctorP] = inp.value; });
    });
    wrap.querySelectorAll("[data-mp-m]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const mn = inp.dataset.mpM;
        const pn = inp.dataset.mpP;
        if (!state.testMethodInputs[mn]) state.testMethodInputs[mn] = {};
        state.testMethodInputs[mn][pn] = inp.value;
      });
    });
    wrap.querySelectorAll("[data-run-m]").forEach((btn) => {
      btn.addEventListener("click", () => runDirectTest(btn.dataset.runM));
    });
  }

  // ==================== MAIN RENDER ====================
  function render() {
    const root = container();
    if (!root || !state.model) return;

    root.innerHTML = `<div class="p2-header-bar"></div>${renderCheckBar()}<div id="se24-content" style="flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden"></div>`;
    renderHeaderOnly();

    const content = root.querySelector("#se24-content");
    if (state.viewMode === "source") {
      renderSourceView(content);
      return;
    }
    if (state.viewMode === "method") {
      renderMethodEditor(content);
      return;
    }
    if (state.viewMode === "tester") {
      renderTesterView(content);
      return;
    }

    // Standard 7-Tab Form View
    content.innerHTML = `${renderTabsBar()}<div class="p2-body-scroll" id="se24-tab-body"></div>`;
    content.querySelectorAll("[data-se24-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeTab = btn.dataset.se24Tab;
        render();
      });
    });

    const body = content.querySelector("#se24-tab-body");
    switch (state.activeTab) {
      case "properties": renderTabProperties(body); break;
      case "interfaces": renderTabInterfaces(body); break;
      case "friends": renderTabFriends(body); break;
      case "attributes": renderTabAttributes(body); break;
      case "methods": renderTabMethods(body); break;
      case "events": renderTabEvents(body); break;
      case "types": renderTabTypes(body); break;
      default: renderTabProperties(body);
    }
  }

  function close() {
    state.open = false;
    const root = container();
    if (root) root.classList.add("hidden");
    if (hooks.onClose) hooks.onClose();
  }

  window.SAPSe24UI = {
    init(cfg) {
      hooks = cfg || {};
    },
    open: loadObject,
    close,
    isOpen: () => state.open,
    getActiveName: () => state.name,
    save: saveObject,
    openTester() {
      if (!state.open || !state.model) return;
      state.viewMode = "tester";
      render();
    },
  };
})();
