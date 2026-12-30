/* ============================================================================
 * public/ddic_browser.js
 * SE11 Table Schema Viewer + SE16N Live SQLite Data Browser + Create Z-Table
 * ============================================================================ */
(function () {
  "use strict";

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  window.DdicBrowser = {
    async openTable(containerEl, tableMeta, mode = "data", onClose) {
      let activeMode = mode;

      async function render() {
        containerEl.classList.remove("hidden");
        containerEl.innerHTML = `
          <div class="ddic-header-bar">
            <span class="obj-badge ${tableMeta.isCustomZ ? "ztbl" : "tabl"}">${tableMeta.isCustomZ ? "Z-TBL" : "SE11"}</span>
            <span class="ddic-title">${esc(tableMeta.name)}</span>
            <span style="color:var(--fg-muted);font-size:12px">${esc(tableMeta.description || "")} (${tableMeta.rowCount ?? 0} rows)</span>
            <div class="ddic-tabs">
              <button class="ddic-tab-btn ${activeMode === "data" ? "active" : ""}" id="ddic-tab-data">SE16N Data</button>
              <button class="ddic-tab-btn ${activeMode === "schema" ? "active" : ""}" id="ddic-tab-schema">SE11 Schema</button>
              <button class="ddic-tab-btn" id="ddic-tab-close">✕ Close</button>
            </div>
          </div>
          <div id="ddic-content-area"><div class="panel-empty">Loading ${esc(tableMeta.name)}…</div></div>
        `;

        containerEl.querySelector("#ddic-tab-data").addEventListener("click", () => { activeMode = "data"; render(); });
        containerEl.querySelector("#ddic-tab-schema").addEventListener("click", () => { activeMode = "schema"; render(); });
        containerEl.querySelector("#ddic-tab-close").addEventListener("click", () => {
          containerEl.classList.add("hidden");
          if (onClose) onClose();
        });

        const area = containerEl.querySelector("#ddic-content-area");

        if (activeMode === "schema") {
          const cols = Array.isArray(tableMeta.columns) ? tableMeta.columns : [];
          area.innerHTML = `
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:40px">#</th>
                  <th>Field Name</th>
                  <th style="width:55px;text-align:center">Key</th>
                  <th>Data Element</th>
                  <th>Data Type</th>
                  <th style="width:80px">Length</th>
                </tr>
              </thead>
              <tbody>
                ${cols.map((c, i) => `
                  <tr>
                    <td>${i + 1}</td>
                    <td><code>${esc(c.name)}</code></td>
                    <td style="text-align:center">${c.isKey ? "🔑" : ""}</td>
                    <td>${esc(c.dataElement || c.dtel || "—")}</td>
                    <td>${esc(c.type || "CHAR")}</td>
                    <td>${esc(c.length ?? "—")}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          `;
          return;
        }

        // SE16N live data
        try {
          const res = await fetch(`/api/db/table/${encodeURIComponent(tableMeta.name)}?limit=200`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          const cols = (data.columns || tableMeta.columns || []).map((c) => (typeof c === "string" ? c : c.name));
          const rows = Array.isArray(data.rows) ? data.rows : [];
          if (rows.length === 0) {
            area.innerHTML = `<div class="panel-empty">Table <code>${esc(tableMeta.name)}</code> is currently empty (0 rows).</div>`;
            return;
          }
          area.innerHTML = `
            <div style="margin-bottom:8px;font-size:12px;color:var(--fg-muted)">Showing <strong>${rows.length}</strong> row(s) from SQLite table <code>${esc(tableMeta.name)}</code></div>
            <div style="overflow:auto;border:1px solid var(--border);border-radius:3px">
              <table class="data-table" style="font-family:var(--font-mono);font-size:11.5px">
                <thead>
                  <tr><th style="width:36px">#</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>
                </thead>
                <tbody>
                  ${rows.map((r, i) => `
                    <tr>
                      <td style="color:var(--fg-muted)">${i + 1}</td>
                      ${cols.map((c) => `<td>${esc(r[c] ?? r[c.toUpperCase()] ?? r[c.toLowerCase()] ?? "")}</td>`).join("")}
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          `;
        } catch (err) {
          area.innerHTML = `<div class="sel-error-banner">Failed to load table data: ${esc(err.message)}</div>`;
        }
      }

      await render();
    },

    openCreateZTableModal(openModalFn, onCreated) {
      const body = document.createElement("div");
      body.style.display = "flex";
      body.style.flexDirection = "column";
      body.style.gap = "10px";

      body.innerHTML = `
        <div class="form-field">
          <label for="ztbl-name">Table Name (must start with Z or Y)</label>
          <input id="ztbl-name" type="text" placeholder="Z_MY_EXAM_TBL" maxlength="16" style="font-family:var(--font-mono);text-transform:uppercase" />
        </div>
        <div class="form-field">
          <label for="ztbl-desc">Short Description</label>
          <input id="ztbl-desc" type="text" placeholder="Custom exam practice table" maxlength="60" />
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <label style="font-size:11.5px;font-weight:600;color:var(--fg-secondary)">Columns (MANDT is added automatically)</label>
            <button type="button" class="sap-small-btn" id="ztbl-add-col">+ Add Field</button>
          </div>
          <div style="display:grid;grid-template-columns:1.4fr 0.9fr 0.6fr 44px 30px;gap:6px;font-size:10.5px;font-weight:700;color:var(--fg-muted);margin-bottom:4px">
            <span>FIELD</span><span>TYPE</span><span>LEN</span><span>KEY</span><span></span>
          </div>
          <div id="ztbl-cols-list" style="display:flex;flex-direction:column;gap:5px"></div>
        </div>
        <div id="ztbl-err" class="sel-error-banner hidden" style="margin:0"></div>
      `;

      const colsList = body.querySelector("#ztbl-cols-list");
      function addColRow(name = "", type = "CHAR", len = "20", isKey = false) {
        const row = document.createElement("div");
        row.className = "zcol-row";
        row.innerHTML = `
          <input type="text" class="zc-name" value="${esc(name)}" placeholder="FIELD_NAME" style="font-family:var(--font-mono);text-transform:uppercase;height:27px;padding:0 6px;border:1px solid var(--border-strong);border-radius:3px;background:var(--bg-input)" />
          <select class="zc-type" style="height:27px;padding:0 4px;border:1px solid var(--border-strong);border-radius:3px;background:var(--bg-input)">
            <option value="CHAR" ${type === "CHAR" ? "selected" : ""}>CHAR</option>
            <option value="NUMC" ${type === "NUMC" ? "selected" : ""}>NUMC</option>
            <option value="DATS" ${type === "DATS" ? "selected" : ""}>DATS</option>
            <option value="CURR" ${type === "CURR" ? "selected" : ""}>CURR</option>
            <option value="QUAN" ${type === "QUAN" ? "selected" : ""}>QUAN</option>
            <option value="INT4" ${type === "INT4" ? "selected" : ""}>INT4</option>
          </select>
          <input type="number" class="zc-len" value="${esc(len)}" min="1" max="255" style="height:27px;padding:0 6px;border:1px solid var(--border-strong);border-radius:3px;background:var(--bg-input)" />
          <input type="checkbox" class="zc-key" ${isKey ? "checked" : ""} style="justify-self:center" />
          <button type="button" class="sap-small-btn zc-del" style="padding:0;text-align:center" title="Remove">✕</button>
        `;
        row.querySelector(".zc-del").addEventListener("click", () => row.remove());
        colsList.appendChild(row);
      }

      addColRow("DOC_ID", "CHAR", "10", true);
      addColRow("NOTES", "CHAR", "100", false);
      addColRow("AMOUNT", "CURR", "13", false);

      body.querySelector("#ztbl-add-col").addEventListener("click", () => addColRow("", "CHAR", "20", false));

      openModalFn({
        title: "SE11 — Create Custom Transparent Table (Z*)",
        bodyEl: body,
        confirmText: "Create Table",
        async onConfirm() {
          const errEl = body.querySelector("#ztbl-err");
          errEl.classList.add("hidden");
          const name = body.querySelector("#ztbl-name").value.trim().toUpperCase();
          const description = body.querySelector("#ztbl-desc").value.trim() || "Custom Z-Table";
          if (!/^[ZY][A-Z0-9_]{1,15}$/.test(name)) {
            errEl.textContent = "Table name must start with Z or Y (2–16 chars, A-Z, 0-9, _).";
            errEl.classList.remove("hidden");
            return false;
          }
          const columns = [];
          for (const row of colsList.querySelectorAll(".zcol-row")) {
            const cname = row.querySelector(".zc-name").value.trim().toUpperCase();
            if (!cname) continue;
            columns.push({
              name: cname,
              type: row.querySelector(".zc-type").value,
              length: Number(row.querySelector(".zc-len").value) || 20,
              isKey: row.querySelector(".zc-key").checked,
            });
          }
          if (columns.length === 0) {
            errEl.textContent = "Add at least one table field.";
            errEl.classList.remove("hidden");
            return false;
          }
          const res = await fetch("/api/db/create-ztable", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, description, columns }),
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            errEl.textContent = data.error || `Failed to create ${name}`;
            errEl.classList.remove("hidden");
            return false;
          }
          if (onCreated) onCreated(name);
          return true;
        },
      });
    },
  };
})();
