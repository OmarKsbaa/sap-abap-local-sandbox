import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SANDBOX_ROOT = path.resolve(__dirname, '..');
const TEST_PORT = 3457;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

const results = [];
let passedCount = 0;
let failedCount = 0;

function approxEq(actual, expected, eps = 0.01) {
  return Math.abs(Number(actual) - Number(expected)) <= eps;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function test(section, name, fn) {
  const start = Date.now();
  try {
    const detail = await fn();
    passedCount++;
    const ms = Date.now() - start;
    results.push({ section, name, status: 'PASS', ms, detail: detail || '' });
    console.log(`  [PASS] (${ms}ms) ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    failedCount++;
    const ms = Date.now() - start;
    results.push({ section, name, status: 'FAIL', ms, detail: err.message });
    console.error(`  [FAIL] (${ms}ms) ${name} — ${err.message}`);
  }
}

async function apiGet(endpoint) {
  const res = await fetch(`${BASE_URL}${endpoint}`);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json response
  }
  return { status: res.status, text, json };
}

async function apiPost(endpoint, body) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json response
  }
  return { status: res.status, text, json };
}

function readProgram(filename) {
  return fs.readFileSync(path.join(SANDBOX_ROOT, 'workspace', 'programs', filename), 'utf8');
}

function sumField(rows, field) {
  return rows.reduce((acc, r) => acc + Number(r[field] || 0), 0);
}

async function waitForServer(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Test server on port ${TEST_PORT} failed to become healthy within ${timeoutMs}ms`);
}

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

async function main() {
  console.log(`\n====================================================================`);
  console.log(`  SAP ABAP Offline Sandbox — Independent E2E QA Verification Suite`);
  console.log(`  Spawning Express server on ${BASE_URL} ...`);
  console.log(`====================================================================\n`);

  const serverProc = spawn(process.execPath, [path.join(SANDBOX_ROOT, 'server', 'index.mjs')], {
    cwd: SANDBOX_ROOT,
    env: { ...process.env, PORT: String(TEST_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let serverLogs = '';
  serverProc.stdout.on('data', (d) => { serverLogs += d.toString(); });
  serverProc.stderr.on('data', (d) => { serverLogs += d.toString(); });

  try {
    await waitForServer();

    // =========================================================================
    // 1. STATIC & OFFLINE ASSETS
    // =========================================================================
    console.log('1. Static & Offline Assets');

    await test('1. Static & Offline', 'GET /api/health returns 200 ok', async () => {
      const { status, json } = await apiGet('/api/health');
      assert(status === 200 && json?.ok === true, `Expected 200 {ok:true}, got ${status} ${JSON.stringify(json)}`);
      return `port=${json.port}`;
    });

    await test('1. Static & Offline', 'GET /monaco/vs/loader.js returns 200 (100% offline)', async () => {
      const { status, text } = await apiGet('/monaco/vs/loader.js');
      assert(status === 200 && text.length > 1000, `Expected 200 with loader.js content, got ${status} len=${text.length}`);
      return `${text.length} bytes`;
    });

    await test('1. Static & Offline', 'public/* has 0 external CDN URLs', async () => {
      const pubDir = path.join(SANDBOX_ROOT, 'public');
      const files = walkFiles(pubDir);
      assert(files.length > 0, 'public/ directory is empty');
      const externalHits = [];
      const urlRegex = /https?:\/\/[^\s"'`)<>]+/gi;
      for (const f of files) {
        const content = fs.readFileSync(f, 'utf8');
        const matches = content.match(urlRegex) || [];
        for (const u of matches) {
          if (/^https?:\/\/(localhost|127\.0\.0\.1|www\.w3\.org)/i.test(u)) continue;
          externalHits.push(`${path.relative(SANDBOX_ROOT, f)}: ${u}`);
        }
      }
      assert(externalHits.length === 0, `Found external URLs in public/: ${externalHits.join('; ')}`);
      return `scanned ${files.length} files, 0 external URLs`;
    });

    await test('1. Static & Offline', 'GET /api/files lists all expected programs, globals, and FSD briefs', async () => {
      const { status, json } = await apiGet('/api/files');
      assert(status === 200, `Status ${status}`);
      const progNames = (json.programs || []).map((p) => p.name);
      const expectedProgs = [
        'ZIST_OOP_PO_STARTER',
        'ZIST_OOP_PO_SOLUTION',
        'ZIST_OOP_FI_STARTER',
        'ZIST_OOP_FI_SOLUTION',
        'ZIST_OOP_GM_STARTER',
        'ZIST_OOP_GM_SOLUTION',
        'Z_DRILL_OO_PO_STARTER',
        'Z_DRILL_OO_PO_SOLUTION',
        'Z_ALV_DOUBLE_CLICK_DRILL',
        'Z_ALV_EDITABLE_ZTABLE',
        'Z_ABAP_UNIT_EXCEPTIONS',
        'Z_EXAM_BLANK_TEMPLATE',
        'Z_PLAYGROUND',
      ];
      for (const p of expectedProgs) {
        assert(progNames.includes(p), `Missing program ${p} in /api/files`);
      }
      const globalNames = (json.globals || []).map((g) => g.name);
      for (const g of ['ZCL_OMAR_PO_DATA', 'ZIF_PAY_DEMO', 'ZCL_CASH_DEMO']) {
        assert(globalNames.includes(g), `Missing global ${g} in /api/files`);
      }
      assert((json.fsds || []).length >= 5, `Expected >= 5 FSD briefs, got ${(json.fsds || []).length}`);
      return `${progNames.length} programs, ${globalNames.length} globals, ${json.fsds.length} FSD briefs`;
    });

    // =========================================================================
    // 2. REAL SYNTAX & TYPE ERROR DETECTION (POST /api/check)
    // =========================================================================
    console.log('\n2. Real Syntax & Type Error Detection (POST /api/check)');

    const cleanSolutions = [
      'zist_oop_po_solution.prog.abap',
      'zist_oop_fi_solution.prog.abap',
      'zist_oop_gm_solution.prog.abap',
      'z_drill_oo_po_solution.prog.abap',
      'z_alv_double_click_drill.prog.abap',
      'z_alv_editable_ztable.prog.abap',
      'z_abap_unit_exceptions.prog.abap',
    ];

    for (const file of cleanSolutions) {
      await test('2. Syntax & Type Check', `Clean check (0 errors): ${file}`, async () => {
        const code = readProgram(file);
        const { status, json } = await apiPost('/api/check', { filename: file, code });
        assert(status === 200, `HTTP ${status}`);
        assert(
          json.errors === 0,
          `Expected 0 errors for ${file}, got ${json.errors}: ${JSON.stringify(json.issues?.filter((i) => i.severity === 'Error'))}`
        );
        return `errors=0, warnings=${json.warnings}`;
      });
    }

    await test('2. Syntax & Type Check', 'Intentional undeclared variable -> errors >= 1 with line number', async () => {
      const code = `REPORT z_test_undecl.\nSTART-OF-SELECTION.\n  lv_does_not_exist = 42.\n`;
      const { json } = await apiPost('/api/check', { filename: 'z_test_undecl.prog.abap', code });
      assert(json.errors >= 1, `Expected errors >= 1, got ${json.errors}`);
      const errIssue = json.issues.find((i) => i.severity === 'Error');
      assert(errIssue && errIssue.start?.row === 3, `Expected error on row 3, got ${JSON.stringify(errIssue)}`);
      return `line=${errIssue.start.row}, key=${errIssue.key}, msg="${errIssue.message}"`;
    });

    await test('2. Syntax & Type Check', 'Intentional unknown DB column (SELECT nonexistent_col FROM ekko) -> errors >= 1', async () => {
      const code = `REPORT z_test_bad_col.\nSTART-OF-SELECTION.\n  SELECT nonexistent_col FROM ekko INTO TABLE @DATA(lt_bad).\n`;
      const { json } = await apiPost('/api/check', { filename: 'z_test_bad_col.prog.abap', code });
      assert(json.errors >= 1, `Expected errors >= 1 for unknown DB column, got ${json.errors} (${JSON.stringify(json.issues)})`);
      const errIssue = json.issues.find((i) => i.severity === 'Error');
      return `line=${errIssue.start?.row}, key=${errIssue.key}, msg="${errIssue.message}"`;
    });

    await test('2. Syntax & Type Check', 'Intentional unimplemented interface method -> errors >= 1', async () => {
      const code = [
        'REPORT z_test_unimpl.',
        'INTERFACE lif_foo.',
        '  METHODS bar.',
        'ENDINTERFACE.',
        'CLASS lcl_foo DEFINITION.',
        '  PUBLIC SECTION.',
        '    INTERFACES lif_foo.',
        'ENDCLASS.',
        'CLASS lcl_foo IMPLEMENTATION.',
        'ENDCLASS.',
      ].join('\n');
      const { json } = await apiPost('/api/check', { filename: 'z_test_unimpl.prog.abap', code });
      assert(json.errors >= 1, `Expected errors >= 1 for unimplemented interface method, got ${json.errors}`);
      const errIssue = json.issues.find((i) => i.severity === 'Error');
      return `key=${errIssue.key}, msg="${errIssue.message}"`;
    });

    await test('2. Syntax & Type Check', 'Intentional uncaught CX_STATIC_CHECK subclass -> errors >= 1', async () => {
      const code = [
        'REPORT z_test_uncaught.',
        'CLASS lcx_my_err DEFINITION INHERITING FROM cx_static_check.',
        'ENDCLASS.',
        'CLASS lcx_my_err IMPLEMENTATION.',
        'ENDCLASS.',
        'CLASS lcl_worker DEFINITION.',
        '  PUBLIC SECTION.',
        '    METHODS do_risky RAISING lcx_my_err.',
        '    METHODS caller_without_catch.',
        'ENDCLASS.',
        'CLASS lcl_worker IMPLEMENTATION.',
        '  METHOD do_risky.',
        '    RAISE EXCEPTION NEW lcx_my_err( ).',
        '  ENDMETHOD.',
        '  METHOD caller_without_catch.',
        '    do_risky( ).',
        '  ENDMETHOD.',
        'ENDCLASS.',
      ].join('\n');
      const { json } = await apiPost('/api/check', { filename: 'z_test_uncaught.prog.abap', code });
      assert(json.errors >= 1, `Expected errors >= 1 for uncaught CX_STATIC_CHECK, got ${json.errors} (${JSON.stringify(json.issues)})`);
      const errIssue = json.issues.find((i) => i.severity === 'Error');
      return `key=${errIssue.key}, msg="${errIssue.message}"`;
    });

    await test('2. Syntax & Type Check', 'Official SAP Data Elements direct declarations -> 0 errors', async () => {
      const code = [
        'REPORT z_test_dtel.',
        'DATA lv_a TYPE ebeln.',
        'DATA lv_b TYPE belnr_d.',
        'DATA lv_c TYPE elifn.',
        'DATA lv_d TYPE werks_d.',
        'DATA lv_e TYPE mblpo.',
        'DATA lv_f TYPE dmbtr.',
        'START-OF-SELECTION.',
        '  WRITE: / lv_a, lv_b, lv_c, lv_d, lv_e, lv_f.',
      ].join('\n');
      const { json } = await apiPost('/api/check', { filename: 'z_test_dtel.prog.abap', code });
      assert(json.errors === 0, `Expected 0 errors for official SAP Data Elements, got ${json.errors}: ${JSON.stringify(json.issues)}`);
      return 'all 6 data elements compiled with 0 errors';
    });

    // =========================================================================
    // 3. PRETTYPRINTER (POST /api/format)
    // =========================================================================
    console.log('\n3. PrettyPrinter (POST /api/format)');

    await test('3. PrettyPrinter', 'Formats ugly lowercase ABAP cleanly', async () => {
      const ugly = `report z_ugly.\ndata lv_x type i.\nstart-of-selection.\nif lv_x = 0.\nwrite / 'hi'.\nendif.\n`;
      const { status, json } = await apiPost('/api/format', { filename: 'z_ugly.prog.abap', code: ugly });
      assert(status === 200 && json?.ok === true, `HTTP ${status} ${JSON.stringify(json)}`);
      const fmt = json.formattedCode || '';
      assert(fmt.includes('REPORT z_ugly.') && fmt.includes('START-OF-SELECTION.') && fmt.includes('ENDIF.'), `Not uppercased cleanly: ${fmt}`);
      assert(fmt !== ugly, 'Formatted code did not change');
      return `formatted ${ugly.length} -> ${fmt.length} chars`;
    });

    // =========================================================================
    // 4. FSD 1 PO VALUES EXACT MATH
    // =========================================================================
    console.log('\n4. FSD 1 PO Values Exact Math (zist_oop_po_solution.prog.abap)');
    const poCode = readProgram('zist_oop_po_solution.prog.abap');

    await test('4. FSD 1 PO Values', 'Default selection: 19 rows, Small=2750, Large=31460, Disc=2726, VAT=4407.76, Total=35891.76', async () => {
      const { json } = await apiPost('/api/run', { filename: 'zist_oop_po_solution.prog.abap', code: poCode });
      assert(json.ok && !json.dump, `Run failed: ${JSON.stringify(json.dump || json.messages)}`);
      assert(json.alvs?.length >= 1, 'Expected ALV output');
      const rows = json.alvs[0].rows;
      assert(rows.length === 19, `Expected 19 rows, got ${rows.length}`);
      const ebelns = rows.map((r) => String(r.EBELN).trim());
      assert(!ebelns.includes('4500000000'), 'PO 4500000000 (0 items) must be excluded');
      assert(!ebelns.includes('4600000000'), 'PO 4600000000 (BSTYP=K) must be excluded');
      const small = sumField(rows, 'SMALL_TOT');
      const large = sumField(rows, 'LARGE_TOT');
      const disc = sumField(rows, 'DISCOUNT');
      const vat = sumField(rows, 'VAT');
      const total = sumField(rows, 'TOTAL_PAY');
      assert(approxEq(small, 2750), `Small expected 2750, got ${small}`);
      assert(approxEq(large, 31460), `Large expected 31460, got ${large}`);
      assert(approxEq(disc, 2726), `Discount expected 2726, got ${disc}`);
      assert(approxEq(vat, 4407.76), `VAT expected 4407.76, got ${vat}`);
      assert(approxEq(total, 35891.76), `Total expected 35891.76, got ${total}`);
      return `rows=19, total=${total.toFixed(2)}`;
    });

    await test('4. FSD 1 PO Values', 'P_OPEN = false: 11 rows, Total = 2964', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'zist_oop_po_solution.prog.abap',
        code: poCode,
        selection: { P_OPEN: false },
      });
      assert(json.ok && json.alvs?.length >= 1, `Run failed: ${JSON.stringify(json.messages)}`);
      const rows = json.alvs[0].rows;
      assert(rows.length === 11, `Expected 11 rows, got ${rows.length}`);
      const total = sumField(rows, 'TOTAL_PAY');
      assert(approxEq(total, 2964), `Expected Total 2964, got ${total}`);
      return `rows=11, total=${total.toFixed(2)}`;
    });

    await test('4. FSD 1 PO Values', 'S_EBELN = 4500000006: Status O, Small 550, Large 3300, Disc 0, VAT 539, Total 4389', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'zist_oop_po_solution.prog.abap',
        code: poCode,
        selection: { S_EBELN: [{ sign: 'I', option: 'EQ', low: '4500000006', high: '' }] },
      });
      const rows = json.alvs?.[0]?.rows || [];
      assert(rows.length === 1, `Expected 1 row, got ${rows.length}`);
      const r = rows[0];
      assert(r.GR_STATUS === 'O', `Status expected O, got ${r.GR_STATUS}`);
      assert(approxEq(r.SMALL_TOT, 550), `Small expected 550, got ${r.SMALL_TOT}`);
      assert(approxEq(r.LARGE_TOT, 3300), `Large expected 3300, got ${r.LARGE_TOT}`);
      assert(approxEq(r.DISCOUNT, 0), `Discount expected 0, got ${r.DISCOUNT}`);
      assert(approxEq(r.VAT, 539), `VAT expected 539, got ${r.VAT}`);
      assert(approxEq(r.TOTAL_PAY, 4389), `Total expected 4389, got ${r.TOTAL_PAY}`);
      return `PO 4500000006 total=${r.TOTAL_PAY}`;
    });

    await test('4. FSD 1 PO Values', 'S_EBELN = 4500000001: Status O, Small 200, Large 8140, Disc 834, VAT 1050.84, Total 8556.84', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'zist_oop_po_solution.prog.abap',
        code: poCode,
        selection: { S_EBELN: [{ sign: 'I', option: 'EQ', low: '4500000001', high: '' }] },
      });
      const rows = json.alvs?.[0]?.rows || [];
      assert(rows.length === 1, `Expected 1 row, got ${rows.length}`);
      const r = rows[0];
      assert(r.GR_STATUS === 'O', `Status expected O, got ${r.GR_STATUS}`);
      assert(approxEq(r.SMALL_TOT, 200), `Small expected 200, got ${r.SMALL_TOT}`);
      assert(approxEq(r.LARGE_TOT, 8140), `Large expected 8140, got ${r.LARGE_TOT}`);
      assert(approxEq(r.DISCOUNT, 834), `Discount expected 834, got ${r.DISCOUNT}`);
      assert(approxEq(r.VAT, 1050.84), `VAT expected 1050.84, got ${r.VAT}`);
      assert(approxEq(r.TOTAL_PAY, 8556.84), `Total expected 8556.84, got ${r.TOTAL_PAY}`);
      return `PO 4500000001 total=${r.TOTAL_PAY}`;
    });

    await test('4. FSD 1 PO Values', 'S_DATE = 20200101: Message contains "No purchase orders found"', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'zist_oop_po_solution.prog.abap',
        code: poCode,
        selection: { S_DATE: [{ sign: 'I', option: 'EQ', low: '20200101', high: '' }] },
      });
      const msg = (json.messages || []).find((m) => /No purchase orders found/i.test(m.text));
      assert(Boolean(msg), `Expected 'No purchase orders found' message, got ${JSON.stringify(json.messages)}`);
      return `msg="${msg.text}"`;
    });

    // =========================================================================
    // 5. FSD 2 ACCOUNTING DOC + ADOBE FORM
    // =========================================================================
    console.log('\n5. FSD 2 Accounting Doc + Adobe Form (zist_oop_fi_solution.prog.abap)');
    const fiCode = readProgram('zist_oop_fi_solution.prog.abap');

    await test('5. FSD 2 FI + Form', 'Default selection: 14 rows (4900000000 excl), Debit 3200, Credit 3200, Bal 0, PRD 1200, Pay 1000, GR/IR 1200', async () => {
      const { json } = await apiPost('/api/run', { filename: 'zist_oop_fi_solution.prog.abap', code: fiCode });
      assert(json.ok && json.alvs?.length >= 1, `Run failed: ${JSON.stringify(json.dump || json.messages)}`);
      const rows = json.alvs[0].rows;
      assert(rows.length === 14, `Expected 14 rows, got ${rows.length}`);
      assert(!rows.some((r) => String(r.BELNR).trim() === '4900000000'), 'Doc 4900000000 must be excluded');
      const debit = sumField(rows, 'DEBIT');
      const credit = sumField(rows, 'CREDIT');
      const balance = sumField(rows, 'BALANCE');
      const prd = sumField(rows, 'PRICE_DIFF');
      const pay = sumField(rows, 'PAYABLE');
      const grir = sumField(rows, 'GR_IR_OPEN');
      assert(approxEq(debit, 3200), `Debit expected 3200, got ${debit}`);
      assert(approxEq(credit, 3200), `Credit expected 3200, got ${credit}`);
      assert(approxEq(balance, 0), `Balance expected 0, got ${balance}`);
      assert(approxEq(prd, 1200), `Price Diff expected 1200, got ${prd}`);
      assert(approxEq(pay, 1000), `Payable expected 1000, got ${pay}`);
      assert(approxEq(grir, 1200), `GR/IR Open expected 1200, got ${grir}`);
      return `rows=14, debit=${debit}, grir_open=${grir}`;
    });

    await test('5. FSD 2 FI + Form', 'P_OPEN = false: 2 rows (5000000000, 5100000000), Debit 2000, both Status C', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'zist_oop_fi_solution.prog.abap',
        code: fiCode,
        selection: { P_OPEN: false },
      });
      const rows = json.alvs?.[0]?.rows || [];
      assert(rows.length === 2, `Expected 2 rows, got ${rows.length}`);
      const belnrs = rows.map((r) => String(r.BELNR).trim()).sort();
      assert(belnrs[0] === '5000000000' && belnrs[1] === '5100000000', `Unexpected docs: ${belnrs.join(',')}`);
      assert(rows.every((r) => r.GR_IR_STAT === 'C'), `Expected both Status C, got ${rows.map((r) => r.GR_IR_STAT)}`);
      const debit = sumField(rows, 'DEBIT');
      assert(approxEq(debit, 2000), `Expected Debit 2000, got ${debit}`);
      return `docs=${belnrs.join(',')}, debit=${debit}`;
    });

    await test('5. FSD 2 FI + Form', 'S_BELNR = 5000000000 only: Status MUST be C (cross-document WRX check)', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'zist_oop_fi_solution.prog.abap',
        code: fiCode,
        selection: { S_BELNR: [{ sign: 'I', option: 'EQ', low: '5000000000', high: '' }] },
      });
      const rows = json.alvs?.[0]?.rows || [];
      assert(rows.length === 1, `Expected 1 row, got ${rows.length}`);
      assert(rows[0].GR_IR_STAT === 'C', `Expected Status C for 5000000000, got ${rows[0].GR_IR_STAT}`);
      return `BELNR=5000000000, GR_IR_STAT=C`;
    });

    await test('5. FSD 2 FI + Form', 'P_ALV = false & P_FORM = false: Error message "Select ALV, form or both"', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'zist_oop_fi_solution.prog.abap',
        code: fiCode,
        selection: { P_ALV: false, P_FORM: false },
      });
      const msg = (json.messages || []).find((m) => m.type === 'E' && /Select ALV, form or both/i.test(m.text));
      assert(Boolean(msg), `Expected E message 'Select ALV, form or both', got ${JSON.stringify(json.messages)}`);
      return `type=${msg.type}, msg="${msg.text}"`;
    });

    await test('5. FSD 2 FI + Form', 'P_FORM = true, syUname OMAR vs ISLAM: 14 vouchers, internal copy visible vs hidden', async () => {
      const rOmar = await apiPost('/api/run', {
        filename: 'zist_oop_fi_solution.prog.abap',
        code: fiCode,
        selection: { P_FORM: true, P_ALV: false },
        syUname: 'OMAR',
      });
      assert(rOmar.json.forms?.length === 14, `OMAR: expected 14 vouchers, got ${rOmar.json.forms?.length}`);
      assert(
        rOmar.json.forms.every((f) => f.hideInternalCopy === false),
        `OMAR: expected hideInternalCopy=false on all vouchers, got ${JSON.stringify(rOmar.json.forms[0])}`
      );

      const rIslam = await apiPost('/api/run', {
        filename: 'zist_oop_fi_solution.prog.abap',
        code: fiCode,
        selection: { P_FORM: true, P_ALV: false },
        syUname: 'ISLAM',
      });
      assert(rIslam.json.forms?.length === 14, `ISLAM: expected 14 vouchers, got ${rIslam.json.forms?.length}`);
      assert(
        rIslam.json.forms.every((f) => f.hideInternalCopy === true),
        `ISLAM: expected hideInternalCopy=true on all vouchers, got ${JSON.stringify(rIslam.json.forms[0])}`
      );
      return `OMAR(14 pages, hideInternalCopy=false), ISLAM(14 pages, hideInternalCopy=true)`;
    });

    // =========================================================================
    // 6. FSD 3 GOODS MOVEMENT
    // =========================================================================
    console.log('\n6. FSD 3 Goods Movement (zist_oop_gm_solution.prog.abap)');
    const gmCode = readProgram('zist_oop_gm_solution.prog.abap');

    await test('6. FSD 3 Goods Movement', 'Detail (P_DET=true): 14 rows, 220 EA & 10 PC, value 1000, remarks & final stock 220', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'zist_oop_gm_solution.prog.abap',
        code: gmCode,
        selection: { P_DET: true, P_SUM: false },
      });
      assert(json.ok && json.alvs?.length >= 1, `Run failed: ${JSON.stringify(json.dump || json.messages)}`);
      const rows = json.alvs[0].rows;
      assert(rows.length === 14, `Expected 14 rows, got ${rows.length}`);

      const qtyEA = rows.filter((r) => r.MEINS === 'EA').reduce((a, r) => a + Number(r.MENGE), 0);
      const qtyPC = rows.filter((r) => r.MEINS === 'PC').reduce((a, r) => a + Number(r.MENGE), 0);
      const valSum = sumField(rows, 'DMBTR');
      assert(approxEq(qtyEA, 220), `Expected 220 EA, got ${qtyEA}`);
      assert(approxEq(qtyPC, 10), `Expected 10 PC, got ${qtyPC}`);
      assert(approxEq(valSum, 1000), `Expected value 1000, got ${valSum}`);

      const doc5000 = rows.find((r) => String(r.MBLNR).trim() === '5000000000');
      const doc4900 = rows.find((r) => String(r.MBLNR).trim() === '4900000000');
      const adapterRows = rows.filter((r) => String(r.MATNR).trim() === 'SG-CFP-ADAPTER');
      const lastAdapter = adapterRows[adapterRows.length - 1];

      assert(doc5000 && doc5000.REMARK === 'CHECK DATE', `Doc 5000000000 remark expected CHECK DATE, got ${doc5000?.REMARK}`);
      assert(doc4900 && doc4900.REMARK === 'OK', `Doc 4900000000 remark expected OK, got ${doc4900?.REMARK}`);
      assert(lastAdapter && approxEq(lastAdapter.STOCK, 220), `Final SG-CFP-ADAPTER stock expected 220, got ${lastAdapter?.STOCK}`);
      return `rows=14, 220 EA, 10 PC, val=1000, finalStock=220`;
    });

    await test('6. FSD 3 Goods Movement', 'Summary (P_SUM=true): 2 rows (1 & SG-CFP-ADAPTER) with exact counts, texts & stock', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'zist_oop_gm_solution.prog.abap',
        code: gmCode,
        selection: { P_DET: false, P_SUM: true },
      });
      assert(json.ok && json.alvs?.length >= 1, `Run failed: ${JSON.stringify(json.dump || json.messages)}`);
      const rows = json.alvs[0].rows;
      assert(rows.length === 2, `Expected 2 summary rows, got ${rows.length}`);

      const mat1 = rows.find((r) => String(r.MATNR).trim() === '1');
      const matAdp = rows.find((r) => String(r.MATNR).trim() === 'SG-CFP-ADAPTER');
      assert(mat1, 'Missing summary row for material 1');
      assert(matAdp, 'Missing summary row for material SG-CFP-ADAPTER');

      assert(String(mat1.MAKTX).trim() === 'test ptp', `Mat 1 MAKTX expected 'test ptp', got '${mat1.MAKTX}'`);
      assert(approxEq(mat1.STOCK, 10) && approxEq(mat1.VALUE, 1000), `Mat 1 expected stock=10 val=1000, got stock=${mat1.STOCK} val=${mat1.VALUE}`);

      assert(String(matAdp.MAKTX).trim() === 'Adapter', `Adapter MAKTX expected 'Adapter', got '${matAdp.MAKTX}'`);
      assert(Number(matAdp.MOVEMENTS) === 13, `Adapter movements expected 13, got ${matAdp.MOVEMENTS}`);
      assert(approxEq(matAdp.OPENING, 100), `Adapter opening expected 100, got ${matAdp.OPENING}`);
      assert(approxEq(matAdp.RECEIVED, 120), `Adapter received expected 120, got ${matAdp.RECEIVED}`);
      assert(approxEq(matAdp.STOCK, 220), `Adapter stock expected 220, got ${matAdp.STOCK}`);
      return `2 rows: 1(stock=10,val=1000) & SG-CFP-ADAPTER(mvts=13,open=100,recv=120,stock=220)`;
    });

    // =========================================================================
    // 7. MINI-FSD + SE24 GLOBAL CLASS
    // =========================================================================
    console.log('\n7. Mini-FSD + SE24 Global Class (z_drill_oo_po_solution + ZCL_OMAR_PO_DATA)');
    const miniCode = readProgram('z_drill_oo_po_solution.prog.abap');

    await test('7. Mini-FSD + SE24', 'P_WERKS=3310, S_EBELN=4500000001 -> total = 7600 (1*200 + 2*1200 + 1*5000)', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'z_drill_oo_po_solution.prog.abap',
        code: miniCode,
        selection: {
          P_WERKS: '3310',
          S_EBELN: [{ sign: 'I', option: 'EQ', low: '4500000001', high: '' }],
        },
      });
      assert(json.ok && json.alvs?.length >= 1, `Run failed: ${JSON.stringify(json.dump || json.messages)}`);
      const rows = json.alvs[0].rows;
      const total = sumField(rows, 'TOTAL_VAL');
      assert(approxEq(total, 7600), `Expected total 7600, got ${total} (rows=${JSON.stringify(rows)})`);
      return `rows=${rows.length}, TOTAL_VAL=${total}`;
    });

    await test('7. Mini-FSD + SE24', 'P_WERKS=9999 -> "No data found for selection" message cleanly', async () => {
      const { json } = await apiPost('/api/run', {
        filename: 'z_drill_oo_po_solution.prog.abap',
        code: miniCode,
        selection: { P_WERKS: '9999' },
      });
      const msg = (json.messages || []).find((m) => /No data found for selection/i.test(m.text));
      assert(Boolean(msg), `Expected 'No data found for selection', got ${JSON.stringify(json.messages)}`);
      return `msg="${msg.text}"`;
    });

    // =========================================================================
    // 8. INTERACTIVE ALV DRILLS
    // =========================================================================
    console.log('\n8. Interactive ALV Drills (Double-Click Docking/Popup + Editable Z-Table)');

    await test('8. Interactive ALV', 'Double-Click PO 4500000001 -> Docking ALV (3 items) -> POPUP modal (3 items) -> BACK dismisses', async () => {
      const code = readProgram('z_alv_double_click_drill.prog.abap');
      const run1 = await apiPost('/api/run', { filename: 'z_alv_double_click_drill.prog.abap', code });
      assert(run1.json.ok && run1.json.alvs?.length === 1, `Initial run failed: ${JSON.stringify(run1.json.dump || run1.json.messages)}`);
      const sessionId = run1.json.sessionId;
      const headerGrid = run1.json.alvs[0];
      const poIdx = headerGrid.rows.findIndex((r) => String(r.EBELN).trim() === '4500000001');
      assert(poIdx >= 0, 'PO 4500000001 not found in header ALV');

      // 1-based SAP rowIndex
      const dc = await apiPost('/api/event', {
        sessionId,
        gridId: headerGrid.gridId,
        event: 'DOUBLE_CLICK',
        rowIndex: poIdx + 1,
        columnName: 'EBELN',
      });
      assert(dc.json.ok && !dc.json.dump, `DOUBLE_CLICK failed: ${JSON.stringify(dc.json.dump || dc.json.messages)}`);
      const dockAlv = dc.json.alvs.find((a) => a.container === 'docking_bottom');
      assert(dockAlv && dockAlv.rows.length === 3, `Expected docking_bottom ALV with 3 EKPO items, got ${JSON.stringify(dc.json.alvs.map((a) => ({ id: a.gridId, c: a.container, n: a.rows?.length })))}`);

      // POPUP user command
      const pop = await apiPost('/api/event', {
        sessionId,
        gridId: headerGrid.gridId,
        event: 'USER_COMMAND',
        ucomm: 'POPUP',
      });
      assert(pop.json.ok && pop.json.activePopupAlv, `Expected activePopupAlv after POPUP, got ${JSON.stringify(pop.json.activePopupAlv)}`);
      assert(pop.json.activePopupAlv.rows.length === 3, `Expected 3 items in activePopupAlv, got ${pop.json.activePopupAlv.rows.length}`);

      // BACK / F3 dismisses popup
      const back = await apiPost('/api/event', {
        sessionId,
        gridId: pop.json.activePopupAlv.gridId,
        event: 'USER_COMMAND',
        ucomm: 'BACK',
      });
      assert(back.json.ok && back.json.activePopupAlv === null, `Expected activePopupAlv=null after BACK, got ${JSON.stringify(back.json.activePopupAlv)}`);
      return `docking_bottom=3 items, popup=3 items, BACK dismissed cleanly`;
    });

    await test('8. Interactive ALV', 'Editable ALV -> Edit COMMENTS -> SAVE -> Reloads from SQLite ZIST_COMMENTS in new session', async () => {
      const code = readProgram('z_alv_editable_ztable.prog.abap');

      // Reset Z-tables first
      const rst1 = await apiPost('/api/db/reset', { target: 'z_tables' });
      assert(rst1.json?.ok === true, 'Initial Z-table reset failed');

      // Run session 1
      const run1 = await apiPost('/api/run', { filename: 'z_alv_editable_ztable.prog.abap', code, syUname: 'OMAR' });
      assert(run1.json.ok && run1.json.alvs?.length >= 1, `Editable ALV run1 failed: ${JSON.stringify(run1.json.dump || run1.json.messages)}`);
      const grid1 = run1.json.alvs[0];
      const targetIdx = grid1.rows.findIndex((r) => String(r.EBELN).trim() === '4500000001');
      assert(targetIdx >= 0, 'PO 4500000001 not found in editable ALV');

      // Fire SAVE with edited cell
      const saveRes = await apiPost('/api/event', {
        sessionId: run1.json.sessionId,
        gridId: grid1.gridId,
        event: 'USER_COMMAND',
        ucomm: 'SAVE',
        editedCells: [{ rowIndex: targetIdx + 1, columnName: 'COMMENTS', value: 'QA Verified Comment' }],
      });
      assert(saveRes.json.ok && !saveRes.json.dump, `SAVE event failed: ${JSON.stringify(saveRes.json.dump || saveRes.json.messages)}`);
      const savedMsg = (saveRes.json.messages || []).find((m) => /saved/i.test(m.text));
      assert(Boolean(savedMsg), `Expected save confirmation message, got ${JSON.stringify(saveRes.json.messages)}`);

      // Run brand-new session 2 and verify persistence
      const run2 = await apiPost('/api/run', { filename: 'z_alv_editable_ztable.prog.abap', code, syUname: 'OMAR' });
      assert(run2.json.ok && run2.json.alvs?.length >= 1, 'Editable ALV run2 failed');
      const reloadedRow = run2.json.alvs[0].rows.find((r) => String(r.EBELN).trim() === '4500000001');
      assert(
        reloadedRow && String(reloadedRow.COMMENTS).trim() === 'QA Verified Comment',
        `Expected 'QA Verified Comment' after reload, got '${reloadedRow?.COMMENTS}'`
      );
      const commentedRows = run2.json.alvs[0].rows.filter((r) => String(r.COMMENTS || '').trim() !== '');
      assert(
        commentedRows.length === 1,
        `Expected ONLY 1 row with saved comment (no loop-hoisting leak), got ${commentedRows.length}`
      );

      // Clean up Z-tables afterward so clean state remains
      const rst2 = await apiPost('/api/db/reset', { target: 'z_tables' });
      assert(rst2.json?.ok === true, 'Post-test Z-table reset failed');
      return `persisted & reloaded 'QA Verified Comment' on PO 4500000001, Z-tables reset clean`;
    });

    // =========================================================================
    // 9. BRAND-NEW CUSTOM FSD AD-HOC PROGRAM TEST
    // =========================================================================
    console.log('\n9. Brand-New Custom FSD Ad-Hoc Program Test (JOIN + GROUP BY + REDUCE + Local Class)');

    await test('9. Ad-Hoc Custom FSD', 'Unsaved ad-hoc program (EKKO+EKPO+LFA1 JOIN, GROUP BY, REDUCE, local class) checks & runs accurately', async () => {
      const adhocCode = [
        'REPORT z_qa_adhoc_custom_fsd.',
        'CLASS lcl_vendor_agg DEFINITION.',
        '  PUBLIC SECTION.',
        '    TYPES:',
        '      BEGIN OF ty_join,',
        '        ebeln TYPE ekko-ebeln,',
        '        lifnr TYPE ekko-lifnr,',
        '        name1 TYPE lfa1-name1,',
        '        netwr TYPE ekpo-netwr,',
        '      END OF ty_join,',
        '      BEGIN OF ty_out,',
        '        lifnr     TYPE ekko-lifnr,',
        '        name1     TYPE lfa1-name1,',
        '        item_cnt  TYPE i,',
        '        total_net TYPE ekpo-netwr,',
        '      END OF ty_out,',
        '      tt_out TYPE STANDARD TABLE OF ty_out WITH EMPTY KEY.',
        '    METHODS execute RETURNING VALUE(rt_out) TYPE tt_out.',
        'ENDCLASS.',
        'CLASS lcl_vendor_agg IMPLEMENTATION.',
        '  METHOD execute.',
        '    SELECT a~ebeln, a~lifnr, c~name1, b~netwr',
        '      FROM ekko AS a',
        '      INNER JOIN ekpo AS b ON b~ebeln = a~ebeln',
        '      INNER JOIN lfa1 AS c ON c~lifnr = a~lifnr',
        '      WHERE a~bstyp = \'F\'',
        '        AND a~ebeln IN ( \'4500000001\', \'4500000006\' )',
        '        AND b~loekz = \' \'',
        '      INTO TABLE @DATA(lt_join).',
        '    DATA lv_cnt TYPE i.',
        '    DATA lv_sum TYPE ekpo-netwr.',
        '    LOOP AT lt_join INTO DATA(ls_j) GROUP BY ( lifnr = ls_j-lifnr name1 = ls_j-name1 ) INTO DATA(ls_grp).',
        '      lv_cnt = 0.',
        '      lv_sum = 0.',
        '      LOOP AT GROUP ls_grp INTO DATA(ls_m).',
        '        lv_cnt = lv_cnt + 1.',
        '        lv_sum = lv_sum + ls_m-netwr.',
        '      ENDLOOP.',
        '      APPEND VALUE ty_out(',
        '        lifnr     = ls_grp-lifnr',
        '        name1     = ls_grp-name1',
        '        item_cnt  = lv_cnt',
        '        total_net = lv_sum ) TO rt_out.',
        '    ENDLOOP.',
        '    SORT rt_out BY lifnr.',
        '  ENDMETHOD.',
        'ENDCLASS.',
        'START-OF-SELECTION.',
        '  DATA(lt_res) = NEW lcl_vendor_agg( )->execute( ).',
        '  DATA(lv_grand) = REDUCE ekpo-netwr( INIT s = CONV ekpo-netwr( 0 ) FOR r IN lt_res NEXT s = s + r-total_net ).',
        '  WRITE / |GRAND_TOTAL={ lv_grand }|.',
        '  TRY.',
        '      DATA lo_alv TYPE REF TO cl_salv_table.',
        '      cl_salv_table=>factory( IMPORTING r_salv_table = lo_alv CHANGING t_table = lt_res ).',
        '      lo_alv->display( ).',
        '    CATCH cx_salv_error.',
        '  ENDTRY.',
      ].join('\n');

      const chk = await apiPost('/api/check', { filename: 'z_qa_adhoc_custom_fsd.prog.abap', code: adhocCode });
      assert(chk.json.errors === 0, `Ad-hoc check failed with ${chk.json.errors} errors: ${JSON.stringify(chk.json.issues)}`);

      const run = await apiPost('/api/run', { filename: 'z_qa_adhoc_custom_fsd.prog.abap', code: adhocCode });
      assert(run.json.ok && !run.json.dump, `Ad-hoc run failed: ${JSON.stringify(run.json.dump || run.json.messages)}`);
      const rows = run.json.alvs?.[0]?.rows || [];
      assert(rows.length === 2, `Expected 2 vendor groups (33300001 & EWM33-SU01), got ${rows.length}: ${JSON.stringify(rows)}`);
      const v1 = rows.find((r) => String(r.LIFNR).trim() === '33300001');
      const v2 = rows.find((r) => String(r.LIFNR).trim() === 'EWM33-SU01');
      // PO 4500000001 (33300001): items 200 + 2400 + 5000 = 7600 (3 items)
      // PO 4500000006 (EWM33-SU01): items 100 + 400 + 3000 = 3500 (3 items)
      assert(v1 && Number(v1.ITEM_CNT) === 3 && approxEq(v1.TOTAL_NET, 7600), `Vendor 33300001 expected cnt=3 sum=7600, got ${JSON.stringify(v1)}`);
      assert(v2 && Number(v2.ITEM_CNT) === 3 && approxEq(v2.TOTAL_NET, 3500), `Vendor EWM33-SU01 expected cnt=3 sum=3500, got ${JSON.stringify(v2)}`);
      const grandLine = (run.json.console || []).join(' ');
      assert(/GRAND_TOTAL=11100/.test(grandLine), `Expected REDUCE grand total 11100 in console, got "${grandLine}"`);
      return `33300001(3 items, 7600) & EWM33-SU01(3 items, 3500), REDUCE total=11100`;
    });

    // =========================================================================
    // 10. RUNTIME DIAGNOSTICS (ST22 DUMP, ST05 N+1, ABAP UNIT)
    // =========================================================================
    console.log('\n10. Runtime Diagnostics (ST22 Dump, ST05 N+1 SQL Warning, ABAP Unit)');

    await test('10. Diagnostics', 'Uncaught 10 / 0 returns ST22 dump with CX_SY_ZERODIVIDE', async () => {
      const code = `REPORT z_qa_dump.\nSTART-OF-SELECTION.\n  DATA(lv_a) = 10.\n  DATA(lv_b) = 0.\n  DATA(lv_c) = lv_a / lv_b.\n  WRITE / lv_c.\n`;
      const { json } = await apiPost('/api/run', { filename: 'z_qa_dump.prog.abap', code });
      assert(json.ok === false && json.dump !== null, `Expected dump, got ok=${json.ok} dump=${JSON.stringify(json.dump)}`);
      assert(json.dump.exceptionClass === 'CX_SY_ZERODIVIDE', `Expected CX_SY_ZERODIVIDE, got ${json.dump.exceptionClass}`);
      return `exceptionClass=${json.dump.exceptionClass}, shortText="${json.dump.shortText}"`;
    });

    await test('10. Diagnostics', 'SELECT inside LOOP flags N+1 performance warning in sqlLog', async () => {
      const code = [
        'REPORT z_qa_nplus1.',
        'START-OF-SELECTION.',
        '  SELECT ebeln FROM ekko WHERE bstyp = \'F\' INTO TABLE @DATA(lt_hdr).',
        '  LOOP AT lt_hdr INTO DATA(ls_h).',
        '    SELECT ebelp, netwr FROM ekpo WHERE ebeln = @ls_h-ebeln INTO TABLE @DATA(lt_itm).',
        '  ENDLOOP.',
        '  WRITE / lines( lt_hdr ).',
      ].join('\n');
      const { json } = await apiPost('/api/run', { filename: 'z_qa_nplus1.prog.abap', code });
      assert(json.ok && Array.isArray(json.sqlLog), `Run failed: ${JSON.stringify(json.dump || json.messages)}`);
      const warnings = json.sqlLog.filter((s) => Boolean(s.warning));
      assert(warnings.length >= 1, `Expected N+1 SQL warning in sqlLog, got ${json.sqlLog.length} queries with 0 warnings`);
      return `queries=${json.sqlLog.length}, nPlus1Warnings=${warnings.length}`;
    });

    await test('10. Diagnostics', 'POST /api/unit-test on z_abap_unit_exceptions -> passed >= 2, failed = 0', async () => {
      const code = readProgram('z_abap_unit_exceptions.prog.abap');
      const { status, json } = await apiPost('/api/unit-test', { filename: 'z_abap_unit_exceptions.prog.abap', code });
      assert(status === 200 && json.ok === true, `Unit test failed: ${JSON.stringify(json)}`);
      assert(json.passed >= 2 && json.failed === 0, `Expected passed >= 2, failed = 0; got passed=${json.passed}, failed=${json.failed}`);
      return `passed=${json.passed}, failed=${json.failed}`;
    });

    await test('10. Diagnostics', 'POST /api/unit-test with intentionally failing assertion -> failed = 1 with expected vs actual', async () => {
      const code = [
        'REPORT z_qa_unit_fail.',
        'CLASS ltcl_fail DEFINITION FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.',
        '  PRIVATE SECTION.',
        '    METHODS test_mismatch FOR TESTING.',
        'ENDCLASS.',
        'CLASS ltcl_fail IMPLEMENTATION.',
        '  METHOD test_mismatch.',
        '    cl_abap_unit_assert=>assert_equals(',
        '      act = 42',
        '      exp = 99',
        '      msg = \'Intentional mismatch\' ).',
        '  ENDMETHOD.',
        'ENDCLASS.',
      ].join('\n');
      const { status, json } = await apiPost('/api/unit-test', { filename: 'z_qa_unit_fail.prog.abap', code });
      assert(status === 200, `HTTP ${status}`);
      assert(json.failed === 1, `Expected failed = 1, got ${JSON.stringify(json)}`);
      const failTest = (json.tests || []).find((t) => t.status === 'FAIL');
      assert(failTest, 'No FAIL entry in tests array');
      assert(
        String(failTest.expected) === '99' && String(failTest.actual) === '42',
        `Expected expected='99' & actual='42', got expected='${failTest.expected}' actual='${failTest.actual}'`
      );
      return `failed=1, expected=${failTest.expected}, actual=${failTest.actual}`;
    });
  } finally {
    serverProc.kill();
  }

  console.log(`\n====================================================================`);
  console.log(`  SUMMARY: ${passedCount} PASSED / ${failedCount} FAILED (${passedCount + failedCount} total)`);
  console.log(`====================================================================\n`);

  if (failedCount > 0) {
    console.error('Failed tests:');
    for (const r of results.filter((x) => x.status === 'FAIL')) {
      console.error(`  - [${r.section}] ${r.name}: ${r.detail}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error in verify_engine.mjs:', err);
  process.exit(1);
});
