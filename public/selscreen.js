/* ============================================================================
 * public/selscreen.js
 * Dynamic SAP Selection Screen Renderer
 * Supports: Blocks, PARAMETERS, SELECT-OPTIONS (Low/High), Checkboxes,
 * Radio Button Groups, Obligatory validation, Defaults, and F8 Execute!
 * ============================================================================ */
(function () {
  "use strict";

  const savedValues = new Map(); // filename -> { fieldName: value }

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isCheckedDefault(v) {
    return v === true || v === "X" || v === "x" || v === "'X'";
  }

  window.SelScreenRenderer = {
    render(rootEl, spec, filename, onExecute) {
      if (!spec || !spec.hasSelectionScreen || !Array.isArray(spec.blocks) || spec.blocks.length === 0) {
        rootEl.innerHTML = `<div class="panel-empty">This program has no Selection Screen parameters. Click <strong>Execute (F8)</strong> to run directly.</div>`;
        return;
      }

      const prev = savedValues.get(filename) || {};
      const wrapper = document.createElement("div");

      // Toolbar
      const toolbar = document.createElement("div");
      toolbar.className = "sel-toolbar";
      toolbar.innerHTML = `
        <span class="sel-toolbar-title">Selection Screen — ${esc(filename || "Report")}</span>
        <button type="button" class="sap-small-btn" id="sel-btn-defaults">Reset Defaults</button>
        <button type="button" class="sap-small-btn primary" id="sel-btn-exec">▶ Execute (F8)</button>
      `;
      wrapper.appendChild(toolbar);

      const errBanner = document.createElement("div");
      errBanner.className = "sel-error-banner hidden";
      wrapper.appendChild(errBanner);

      const form = document.createElement("form");
      form.id = "sap-selscreen-form";
      form.autocomplete = "off";

      const fieldRegistry = [];

      spec.blocks.forEach((blk, bIdx) => {
        const box = document.createElement("div");
        box.className = "sel-block";
        const legend = document.createElement("div");
        legend.className = "sel-block-legend";
        legend.textContent = blk.title || `Selection Block ${bIdx + 1}`;
        box.appendChild(legend);

        const grid = document.createElement("div");
        grid.className = "sel-fields-grid";

        for (const f of blk.fields || []) {
          const row = document.createElement("div");
          row.className = "sel-row";
          const label = document.createElement("div");
          label.className = "sel-label";
          label.innerHTML = `
            ${f.obligatory ? '<span class="sel-obligatory" title="Obligatory field">*</span>' : ""}
            <span>${esc(f.label || f.name)}</span>
            <span class="tech-name">(${esc(f.name)})</span>
          `;
          row.appendChild(label);

          const kind = String(f.kind || "parameter").toLowerCase();

          if (kind === "checkbox") {
            const cw = document.createElement("label");
            cw.className = "sel-check-wrap";
            const input = document.createElement("input");
            input.type = "checkbox";
            input.name = f.name;
            const initial = prev[f.name] !== undefined ? Boolean(prev[f.name]) : isCheckedDefault(f.defaultLow);
            input.checked = initial;
            cw.appendChild(input);
            const span = document.createElement("span");
            span.className = "sel-type-hint";
            span.textContent = f.defaultLow ? `Default: '${f.defaultLow}'` : "Unchecked by default";
            cw.appendChild(span);
            row.appendChild(cw);
            fieldRegistry.push({ f, kind, input });
          } else if (kind === "radiobutton") {
            const rw = document.createElement("label");
            rw.className = "sel-check-wrap";
            const input = document.createElement("input");
            input.type = "radio";
            input.name = `rg_${f.group || "g1"}`;
            input.value = f.name;
            const initial = prev[f.name] !== undefined ? Boolean(prev[f.name]) : isCheckedDefault(f.defaultLow);
            input.checked = initial;
            rw.appendChild(input);
            const span = document.createElement("span");
            span.className = "sel-type-hint";
            span.textContent = `Group: ${f.group || "G1"}`;
            rw.appendChild(span);
            row.appendChild(rw);
            fieldRegistry.push({ f, kind, input });
          } else if (kind === "select-option") {
            const lowIn = document.createElement("input");
            lowIn.type = "text";
            lowIn.className = "sel-input";
            lowIn.placeholder = "Low";
            const highIn = document.createElement("input");
            highIn.type = "text";
            highIn.className = "sel-input";
            highIn.placeholder = "High";

            const prevRange = Array.isArray(prev[f.name]) && prev[f.name][0] ? prev[f.name][0] : null;
            lowIn.value = prevRange ? prevRange.low || "" : f.defaultLow || "";
            highIn.value = prevRange ? prevRange.high || "" : f.defaultHigh || "";

            const toSpan = document.createElement("span");
            toSpan.className = "sel-to";
            toSpan.textContent = "to";
            const hint = document.createElement("span");
            hint.className = "sel-type-hint";
            hint.textContent = f.typeRef || "SELECT-OPTION";

            row.appendChild(lowIn);
            row.appendChild(toSpan);
            row.appendChild(highIn);
            row.appendChild(hint);
            fieldRegistry.push({ f, kind, lowIn, highIn });
          } else {
            const input = document.createElement("input");
            input.type = "text";
            input.className = "sel-input";
            input.name = f.name;
            input.value = prev[f.name] !== undefined ? String(prev[f.name]) : f.defaultLow || "";

            const spacer1 = document.createElement("span");
            const spacer2 = document.createElement("span");
            const hint = document.createElement("span");
            hint.className = "sel-type-hint";
            hint.textContent = f.typeRef || "PARAMETER";

            row.appendChild(input);
            row.appendChild(spacer1);
            row.appendChild(spacer2);
            row.appendChild(hint);
            fieldRegistry.push({ f, kind, input });
          }

          grid.appendChild(row);
        }

        box.appendChild(grid);
        form.appendChild(box);
      });

      wrapper.appendChild(form);
      rootEl.innerHTML = "";
      rootEl.appendChild(wrapper);

      function collectAndExecute() {
        errBanner.classList.add("hidden");
        const selection = {};
        const missing = [];

        for (const item of fieldRegistry) {
          const { f, kind } = item;
          if (kind === "checkbox" || kind === "radiobutton") {
            selection[f.name] = item.input.checked ? "X" : "";
          } else if (kind === "select-option") {
            const low = item.lowIn.value.trim();
            const high = item.highIn.value.trim();
            item.lowIn.classList.remove("invalid");
            if (f.obligatory && !low) {
              item.lowIn.classList.add("invalid");
              missing.push(f.label || f.name);
            }
            if (low || high) {
              selection[f.name] = [{
                sign: "I",
                option: high ? "BT" : low.includes("*") ? "CP" : "EQ",
                low,
                high,
              }];
            } else {
              selection[f.name] = [];
            }
          } else {
            const val = item.input.value.trim();
            item.input.classList.remove("invalid");
            if (f.obligatory && !val) {
              item.input.classList.add("invalid");
              missing.push(f.label || f.name);
            }
            selection[f.name] = val;
          }
        }

        if (missing.length > 0) {
          errBanner.textContent = `Fill in all required entry fields: ${missing.join(", ")}`;
          errBanner.classList.remove("hidden");
          return;
        }

        savedValues.set(filename, selection);
        onExecute(selection);
      }

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        collectAndExecute();
      });
      form.addEventListener("keydown", (e) => {
        if (e.key === "F8" || (e.key === "Enter" && e.target.tagName === "INPUT")) {
          e.preventDefault();
          collectAndExecute();
        }
      });

      wrapper.querySelector("#sel-btn-exec").addEventListener("click", collectAndExecute);
      wrapper.querySelector("#sel-btn-defaults").addEventListener("click", () => {
        savedValues.delete(filename);
        window.SelScreenRenderer.render(rootEl, spec, filename, onExecute);
      });
    },

    collectDefaults(spec) {
      const sel = {};
      if (!spec || !Array.isArray(spec.blocks)) return sel;
      for (const blk of spec.blocks) {
        for (const f of blk.fields || []) {
          const kind = String(f.kind || "parameter").toLowerCase();
          if (kind === "checkbox" || kind === "radiobutton") {
            sel[f.name] = isCheckedDefault(f.defaultLow) ? "X" : "";
          } else if (kind === "select-option") {
            const low = f.defaultLow || "";
            const high = f.defaultHigh || "";
            sel[f.name] = low || high ? [{ sign: "I", option: high ? "BT" : "EQ", low, high }] : [];
          } else {
            sel[f.name] = f.defaultLow || "";
          }
        }
      }
      return sel;
    },
  };
})();
