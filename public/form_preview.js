/* ============================================================================
 * public/form_preview.js
 * Printable Multi-Page SAP Adobe Form Voucher Preview (SFP Driver Simulation)
 * Supports BOTH:
 *   1. Phase 1 FSD 2 Accounting Document Vouchers (100% preserved!)
 *   2. Phase 2 Custom Mini-SFP Designer Vouchers (voucher.isCustomSfp === true)
 * Features: Inline SVG / Badge Logo, Header Floating Fields, Line Items Table,
 * Totals, Conditional Visibility Notices (e.g. hidden when IV_UNAME = 'ISLAM'),
 * Master Footer signatures, Page X of Y, Print / Save PDF!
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

  function fmtDate(val) {
    const s = String(val ?? "").trim();
    if (/^\d{8}$/.test(s) && s !== "00000000") {
      return `${s.slice(6, 8)}.${s.slice(4, 6)}.${s.slice(0, 4)}`;
    }
    return s || "—";
  }

  function fmtAmt(val) {
    const n = Number(val);
    if (Number.isNaN(n)) return String(val ?? "0.00");
    return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function pick(obj, keys, fallback = "") {
    if (!obj) return fallback;
    for (const k of keys) {
      if (obj[k] !== undefined && obj[k] !== null && obj[k] !== "") return obj[k];
      const up = k.toUpperCase();
      if (obj[up] !== undefined && obj[up] !== null && obj[up] !== "") return obj[up];
      const lo = k.toLowerCase();
      if (obj[lo] !== undefined && obj[lo] !== null && obj[lo] !== "") return obj[lo];
    }
    return fallback;
  }

  function logoSvg() {
    return `
      <svg width="46" height="36" viewBox="0 0 46 36" fill="none" aria-hidden="true">
        <rect x="0" y="0" width="46" height="36" rx="5" fill="#0a6ed1"/>
        <polygon points="8,8 38,8 28,28 8,28" fill="#ffffff" opacity="0.95"/>
        <text x="11" y="21" font-family="Segoe UI, Arial, sans-serif" font-size="9.5" font-weight="800" fill="#0a6ed1">iS</text>
      </svg>`;
  }

  function renderCustomSfpPage(f, idx, totalPages, currentUser) {
    const page = document.createElement("article");
    page.className = "voucher-page";

    const showLogo = f.showLogo !== false;
    const logoText = String(f.logoText || "SAP").trim() || "SAP";
    const title = f.title || f.formName || "SAP ADOBE FORM";
    const subtitle = f.subtitle || "";
    const formName = f.formName || "";
    const headerFields = Array.isArray(f.headerFields) ? f.headerFields : [];
    const tableColumns = Array.isArray(f.tableColumns) ? f.tableColumns : [];
    const rows = Array.isArray(f.rows) ? f.rows : Array.isArray(f.lines) ? f.lines : [];
    const totals = Array.isArray(f.totals) ? f.totals : [];
    const notices = Array.isArray(f.conditionalNotices) ? f.conditionalNotices : [];
    const footerLeft = f.footerLeft ?? "Prepared by: ______________________";
    const footerRight = f.footerRight ?? "Reviewed by: ______________________";
    const showPageNumbers = f.showPageNumbers !== false;
    const repeatHeaderOnNewPage = Boolean(f.repeatHeaderOnNewPage);

    // Header fields grid
    const metaHtml = headerFields.length
      ? `<div class="voucher-meta-grid">
          ${headerFields.map((hf) => `
            <div class="voucher-meta-field">
              <div class="lbl">${esc(hf.label || "")}</div>
              <div class="val">${esc(hf.value ?? hf.template ?? "—")}</div>
            </div>`).join("")}
         </div>`
      : "";

    // Dynamic line table
    let tableHtml = "";
    if (tableColumns.length > 0) {
      const thHtml = tableColumns.map((col) => {
        const align = String(col.align || (col.isAmount ? "right" : "left")).toLowerCase();
        const cls = align === "right" ? "num" : align === "center" ? "center" : "";
        return `<th class="${cls}">${esc(col.label || col.field || "")}</th>`;
      }).join("");

      const bodyHtml = rows.length > 0
        ? rows.map((row) => {
            const cells = tableColumns.map((col) => {
              const field = String(col.field || "");
              const rawVal = row[field] !== undefined
                ? row[field]
                : row[field.toUpperCase()] !== undefined
                  ? row[field.toUpperCase()]
                  : row[field.toLowerCase()];
              const align = String(col.align || (col.isAmount ? "right" : "left")).toLowerCase();
              const cls = align === "right" ? "num" : align === "center" ? "center" : "";
              const display = col.isAmount
                ? fmtAmt(rawVal ?? 0)
                : (rawVal === undefined || rawVal === null || rawVal === "" ? "—" : String(rawVal));
              return `<td class="${cls}">${esc(display)}</td>`;
            }).join("");
            return `<tr>${cells}</tr>`;
          }).join("")
        : `<tr><td colspan="${tableColumns.length}" style="text-align:center;color:#64748b;padding:12px">No line items</td></tr>`;

      tableHtml = `
        <table class="voucher-table">
          <thead><tr>${thHtml}</tr></thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      `;
    }

    // Dynamic totals bar
    const totalsHtml = totals.length > 0
      ? `<div class="voucher-totals">
          ${totals.map((t) => {
            const val = t.value !== undefined && t.value !== null ? t.value : "0.00";
            const formatted = (!Number.isNaN(Number(val)) && String(val).trim() !== "") ? fmtAmt(val) : String(val);
            return `<span>${esc(t.label || t.field || "Total")}: ${esc(formatted)}</span>`;
          }).join("")}
         </div>`
      : "";

    // Evaluated conditional visibility notices
    const visibleNotices = notices.filter((n) => {
      if (typeof n === "string") return n.trim().length > 0;
      return n && n.visible !== false && String(n.text || "").trim().length > 0;
    });
    const noticesHtml = visibleNotices.map((n) => {
      const txt = typeof n === "string" ? n : n.text;
      return `<div class="voucher-internal-notice">${esc(txt)}</div>`;
    }).join("");

    page.innerHTML = `
      <div class="voucher-header">
        <div class="voucher-brand">
          ${showLogo ? `<div class="voucher-logo-badge">${esc(logoText)}</div>` : ""}
          <div>
            <div class="voucher-company">${esc(title)}</div>
            ${subtitle ? `<div class="voucher-subtitle">${esc(subtitle)}</div>` : ""}
          </div>
        </div>
        <div class="voucher-doc-badge">
          ${formName ? `<div class="doc-type">${esc(formName)}</div>` : ""}
          <div class="doc-num" style="font-size:11px;color:#475569">SY-UNAME: ${esc(f.ivUname || f.uname || currentUser || "OMAR")}</div>
          ${repeatHeaderOnNewPage ? `<div class="voucher-repeat-tag">Header Repeats on New Page</div>` : ""}
        </div>
      </div>

      ${metaHtml}
      ${tableHtml}
      ${totalsHtml}
      ${noticesHtml}

      <div class="voucher-footer">
        <div style="font-size:11px;color:#334155">${esc(footerLeft)}</div>
        <div style="font-size:11px;color:#334155">${esc(footerRight)}</div>
        <div style="text-align:right">
          <div>Printed: ${esc(new Date().toLocaleDateString("en-GB"))}</div>
          ${showPageNumbers ? `<div style="font-weight:700;margin-top:2px">Page ${idx + 1} of ${totalPages}</div>` : ""}
        </div>
      </div>
    `;
    return page;
  }

  const renderer = {
    render(rootEl, forms, currentUser) {
      const list = Array.isArray(forms) ? forms : [];
      if (list.length === 0) {
        rootEl.innerHTML = `<div class="panel-empty">No Adobe Form vouchers generated. Run <code>ZIST_OOP_FI_SOLUTION</code> with <code>P_FORM = 'X'</code> or preview a form in <strong>SFP</strong>.</div>`;
        return;
      }

      const wrap = document.createElement("div");
      wrap.className = "form-preview-workspace";

      // Toolbar
      const bar = document.createElement("div");
      bar.className = "form-toolbar";
      const customCount = list.filter((f) => f && f.isCustomSfp).length;
      bar.innerHTML = `
        <strong>Adobe Form Preview (SFP)</strong>
        <span class="badge badge-info">${list.length} page${list.length > 1 ? "s" : ""}</span>
        ${customCount ? `<span class="badge badge-ok">Custom SFP Layout</span>` : ""}
        <span style="font-size:11.5px;color:var(--fg-muted)">SY-UNAME: <code>${esc(currentUser || "OMAR")}</code></span>
        <button type="button" class="sap-small-btn primary" style="margin-left:auto" data-action="print-forms">🖨 Print / Save PDF</button>
      `;
      wrap.appendChild(bar);

      const scroll = document.createElement("div");
      scroll.className = "form-pages-scroll";

      const totalPages = list.length;

      list.forEach((f, idx) => {
        // Phase 2: Custom Mini-SFP Voucher
        if (f && f.isCustomSfp === true) {
          scroll.appendChild(renderCustomSfpPage(f, idx, totalPages, currentUser));
          return;
        }

        // Phase 1: Standard FSD 2 Accounting Document Voucher (100% preserved)
        const head = f.head || f.header || f;
        const lines = Array.isArray(f.lines) ? f.lines : Array.isArray(f.items) ? f.items : [];

        const belnr = pick(head, ["belnr", "docNumber", "doc_no"], `DOC-${idx + 1}`);
        const bukrs = pick(head, ["bukrs", "companyCode"], "3310");
        const gjahr = pick(head, ["gjahr", "fiscalYear"], "2022");
        const blart = pick(head, ["blart", "docType"], "WE");
        const budat = fmtDate(pick(head, ["budat", "postingDate"], ""));
        const xblnr = pick(head, ["xblnr", "reference"], "—");
        const usnam = pick(head, ["usnam", "createdBy"], currentUser || "OMAR");
        const waers = pick(head, ["hwaer", "waers", "currency"], "AED");
        const status = pick(head, ["status", "grirStatus"], "");
        const companyName = pick(head, ["companyName", "butxt"], "iStart Training Company");
        const formTitle = f.title || "ACCOUNTING DOCUMENT VOUCHER";

        const ivUname = String(f.ivUname || f.uname || head.IV_UNAME || head.iv_uname || currentUser || "").trim().toUpperCase();
        const hideInternal = f.hideInternalCopy === true || f.showInternalCopy === false || ivUname === "ISLAM";
        const internalNotice = f.internalNotice || "Internal copy - for accounting use only";

        // Compute totals if not pre-supplied
        let totalDebit = Number(pick(head, ["totalDebit", "debitTotal", "tot_debit"], NaN));
        let totalCredit = Number(pick(head, ["totalCredit", "creditTotal", "tot_credit"], NaN));
        if (Number.isNaN(totalDebit) || Number.isNaN(totalCredit)) {
          totalDebit = 0;
          totalCredit = 0;
          for (const ln of lines) {
            const amt = Number(pick(ln, ["dmbtr", "wrbtr", "amount"], 0)) || 0;
            const dAmt = Number(pick(ln, ["debit", "dmbtr_s"], NaN));
            const cAmt = Number(pick(ln, ["credit", "dmbtr_h"], NaN));
            if (!Number.isNaN(dAmt) || !Number.isNaN(cAmt)) {
              totalDebit += dAmt || 0;
              totalCredit += cAmt || 0;
            } else {
              const shkzg = String(pick(ln, ["shkzg", "dc"], "")).toUpperCase();
              if (shkzg === "S" || shkzg === "D") totalDebit += amt;
              else if (shkzg === "H" || shkzg === "C") totalCredit += amt;
            }
          }
        }

        const lineRowsHtml = lines.map((ln, li) => {
          const buzei = pick(ln, ["buzei", "item", "lineNo"], String(li + 1).padStart(3, "0"));
          const hkont = pick(ln, ["hkont", "glAccount", "saknr"], "");
          const glText = pick(ln, ["txt50", "glText", "description"], "");
          const shkzg = String(pick(ln, ["shkzg", "dc"], "")).toUpperCase();
          const koart = pick(ln, ["koart"], "");
          const ktosl = pick(ln, ["ktosl"], "");
          const ebeln = pick(ln, ["ebeln"], "");
          const amt = Number(pick(ln, ["dmbtr", "wrbtr", "amount"], 0)) || 0;
          const debit = !Number.isNaN(Number(ln.debit)) ? Number(ln.debit) : (shkzg === "S" || shkzg === "D" ? amt : 0);
          const credit = !Number.isNaN(Number(ln.credit)) ? Number(ln.credit) : (shkzg === "H" || shkzg === "C" ? amt : 0);
          return `
            <tr>
              <td>${esc(buzei)}</td>
              <td>${esc(hkont)}${glText ? `<div style="font-size:10px;color:#64748b;font-family:Segoe UI,Arial,sans-serif">${esc(glText)}</div>` : ""}</td>
              <td>${esc(koart || "—")}</td>
              <td>${esc(shkzg || "—")}</td>
              <td>${esc(ktosl || "—")}</td>
              <td>${esc(ebeln || "—")}</td>
              <td class="num">${debit ? fmtAmt(debit) : "—"}</td>
              <td class="num">${credit ? fmtAmt(credit) : "—"}</td>
            </tr>`;
        }).join("");

        const page = document.createElement("article");
        page.className = "voucher-page";
        page.innerHTML = `
          <div class="voucher-header">
            <div class="voucher-brand">
              ${logoSvg()}
              <div>
                <div class="voucher-company">${esc(companyName)}</div>
                <div class="voucher-subtitle">Company Code ${esc(bukrs)} · SAP S/4HANA Training Server</div>
              </div>
            </div>
            <div class="voucher-doc-badge">
              <div class="doc-type">${esc(formTitle)}</div>
              <div class="doc-num">Doc #${esc(belnr)} / ${esc(gjahr)}</div>
              ${status ? `<div style="font-size:10.5px;color:#475569;margin-top:2px">Status: <strong>${esc(status)}</strong></div>` : ""}
            </div>
          </div>

          <div class="voucher-meta-grid">
            <div class="voucher-meta-field"><div class="lbl">Document Number</div><div class="val">${esc(belnr)}</div></div>
            <div class="voucher-meta-field"><div class="lbl">Company Code / Year</div><div class="val">${esc(bukrs)} / ${esc(gjahr)}</div></div>
            <div class="voucher-meta-field"><div class="lbl">Document Type</div><div class="val">${esc(blart)}</div></div>
            <div class="voucher-meta-field"><div class="lbl">Posting Date</div><div class="val">${esc(budat)}</div></div>
            <div class="voucher-meta-field"><div class="lbl">Reference (XBLNR)</div><div class="val">${esc(xblnr)}</div></div>
            <div class="voucher-meta-field"><div class="lbl">Currency / Entered By</div><div class="val">${esc(waers)} · ${esc(usnam)}</div></div>
          </div>

          <table class="voucher-table">
            <thead>
              <tr>
                <th style="width:48px">Item</th>
                <th>G/L Account</th>
                <th style="width:48px">Acct</th>
                <th style="width:44px">D/C</th>
                <th style="width:58px">KTOSL</th>
                <th style="width:105px">PO Ref</th>
                <th class="num" style="width:100px">Debit (${esc(waers)})</th>
                <th class="num" style="width:100px">Credit (${esc(waers)})</th>
              </tr>
            </thead>
            <tbody>
              ${lineRowsHtml || `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:12px">No line items</td></tr>`}
            </tbody>
          </table>

          <div class="voucher-totals">
            <span>Total Debit: ${fmtAmt(totalDebit)} ${esc(waers)}</span>
            <span>Total Credit: ${fmtAmt(totalCredit)} ${esc(waers)}</span>
            <span>Balance: ${fmtAmt(totalDebit - totalCredit)} ${esc(waers)}</span>
          </div>

          ${!hideInternal ? `<div class="voucher-internal-notice">${esc(internalNotice)}</div>` : ""}

          <div class="voucher-footer">
            <div class="voucher-sig-line">Prepared By (${esc(usnam)})</div>
            <div class="voucher-sig-line">Reviewed By (Accounting)</div>
            <div style="text-align:right">
              <div>Printed: ${esc(new Date().toLocaleDateString("en-GB"))}</div>
              <div style="font-weight:700;margin-top:2px">Page ${idx + 1} of ${totalPages}</div>
            </div>
          </div>
        `;
        scroll.appendChild(page);
      });

      wrap.appendChild(scroll);
      rootEl.innerHTML = "";
      rootEl.appendChild(wrap);

      bar.querySelector('[data-action="print-forms"]').addEventListener("click", () => {
        window.print();
      });
    },
  };

  window.FormPreviewRenderer = renderer;
  window.FormPreview = renderer;
})();
