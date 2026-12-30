import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import { createApp } from '../server/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SANDBOX_ROOT = path.resolve(__dirname, '..');

let BASE_URL = '';
const results = [];
let passedCount = 0;
let failedCount = 0;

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

async function apiReq(method, endpoint, body = undefined) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${BASE_URL}${endpoint}`, opts);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json response
  }
  return { status: res.status, text, json };
}

const apiGet = (ep) => apiReq('GET', ep);
const apiPost = (ep, body) => apiReq('POST', ep, body);
const apiDelete = (ep) => apiReq('DELETE', ep);

function readProgram(filename) {
  return fs.readFileSync(path.join(SANDBOX_ROOT, 'workspace', 'programs', filename), 'utf8');
}

function findLineNumber(source, regex) {
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (regex.test(lines[i])) return i + 1;
  }
  throw new Error(`Could not locate line matching ${regex}`);
}

function walkFiles(dir, extFilter = null) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, extFilter));
    else if (!extFilter || extFilter.test(entry.name)) out.push(full);
  }
  return out;
}

async function main() {
  console.log(`\n====================================================================`);
  console.log(`  SAP ABAP Offline Sandbox — Phase 2 E2E & Regression QA Suite`);
  console.log(`====================================================================\n`);

  // =========================================================================
  // 1. PHASE 1 NON-REGRESSION (MUST STAY 38/38 PASS)
  // =========================================================================
  console.log('1. Phase 1 Non-Regression');

  await test('1. Phase 1 Regression', 'node tests/verify_engine.mjs passes 38/38 (0 failed)', async () => {
    const output = execFileSync(process.execPath, [path.join(SANDBOX_ROOT, 'tests', 'verify_engine.mjs')], {
      cwd: SANDBOX_ROOT,
      encoding: 'utf8',
      timeout: 120000,
    });
    const m = output.match(/(\d+)\s+PASSED\s*\/\s*(\d+)\s+FAILED/i);
    assert(m, `Could not parse Phase 1 summary from verify_engine.mjs output`);
    const p = Number(m[1]);
    const f = Number(m[2]);
    assert(p === 38 && f === 0, `Expected 38 PASSED / 0 FAILED, got ${p} PASSED / ${f} FAILED`);
    return `${p}/${p} PASS (0 failed)`;
  });

  // Start ephemeral Express server on port 0
  const app = await createApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const port = server.address().port;
  BASE_URL = `http://127.0.0.1:${port}`;
  console.log(`\n  Ephemeral Express server listening on ${BASE_URL}\n`);

  // Track temporary artifacts for guaranteed cleanup in finally
  const tmpGlobalFiles = [
    path.join(SANDBOX_ROOT, 'workspace', 'global', 'zcl_qa_tmp.clas.abap'),
    path.join(SANDBOX_ROOT, 'workspace', 'global', 'zcl_qa_tmp.clas.xml'),
  ];
  const tmpFormName = 'ZIST_AF_QA_CUSTOM';

  try {
    // =========================================================================
    // 2. REAL LIVE STEPPING ABAP DEBUGGER (/api/debug/*)
    // =========================================================================
    console.log('2. Real Live Stepping ABAP Debugger (/api/debug/*)');

    const debugCode = readProgram('zstd_debug_fs.prog.abap');
    const performLine = findLineNumber(debugCode, /^\s*PERFORM\s+calc_step\b/i);
    const assignTotalLine = findLineNumber(debugCode, /^\s*lv_total\s*=\s*lv_step\./i);
    const writeTotalLine = findLineNumber(debugCode, /^\s*WRITE:\s*\/\s*'Total:',\s*lv_total\./i);
    const loopSelectLine = findLineNumber(debugCode, /^\s*SELECT\s+SINGLE\s+carrname\b/i);
    const formBodyLine = findLineNumber(debugCode, /^\s*cv_amount\s*=\s*iv_index\s*\*\s*10\./i);

    await test('2. Debugger', 'stopOnEntry pauses on valid 1-based line with SY strip & live vars', async () => {
      const start = await apiPost('/api/debug/start', {
        filename: 'zstd_debug_fs.prog.abap',
        code: debugCode,
        syUname: 'OMAR',
        stopOnEntry: true,
        breakpoints: [],
        watchpoints: [],
      });
      assert(start.status === 200 && start.json?.ok === true, `Start failed: ${start.text}`);
      const { debugSessionId, status, state } = start.json;
      assert(status === 'PAUSED', `Expected PAUSED, got ${status}`);
      assert(state && Number.isInteger(state.line) && state.line >= 1, `Invalid line: ${JSON.stringify(state?.line)}`);
      assert(state.stopReason === 'ENTRY', `Expected stopReason ENTRY, got ${state.stopReason}`);
      assert(state.sy && state.sy.uname === 'OMAR' && state.sy.subrc === 0, `Invalid SY strip: ${JSON.stringify(state.sy)}`);
      assert(Array.isArray(state.variables), 'Expected variables array');
      const lvTotal = state.variables.find((v) => v.name === 'LV_TOTAL');
      assert(lvTotal && lvTotal.kind === 'scalar', `Expected LV_TOTAL scalar variable, got ${JSON.stringify(lvTotal)}`);

      // Clean stop
      const stopRes = await apiPost('/api/debug/stop', { debugSessionId });
      assert(stopRes.status === 200 && stopRes.json?.ok === true, `Stop failed: ${stopRes.text}`);
      return `line=${state.line}, frame=${state.frame}, SY-UNAME=${state.sy.uname}, stopped cleanly`;
    });

    await test('2. Debugger', 'Line Breakpoint inside LOOP AT lt_spfli inspects LT_SPFLI (itab >= 5 rows) & LS_SPFLI (structure)', async () => {
      const start = await apiPost('/api/debug/start', {
        filename: 'zstd_debug_fs.prog.abap',
        code: debugCode,
        stopOnEntry: false,
        breakpoints: [{ file: 'zstd_debug_fs.prog.abap', line: loopSelectLine }],
        watchpoints: [],
      });
      assert(start.status === 200 && start.json?.ok === true, `Start failed: ${start.text}`);
      const { debugSessionId, status, state } = start.json;
      try {
        assert(status === 'PAUSED', `Expected PAUSED at breakpoint line ${loopSelectLine}, got ${status}`);
        assert(state.stopReason === 'BREAKPOINT', `Expected stopReason BREAKPOINT, got ${state.stopReason}`);
        assert(state.line === loopSelectLine, `Expected line ${loopSelectLine}, got ${state.line}`);

        const ltSpfli = state.variables.find((v) => v.name === 'LT_SPFLI');
        const lsSpfli = state.variables.find((v) => v.name === 'LS_SPFLI');
        assert(ltSpfli && ltSpfli.kind === 'itab' && ltSpfli.rowCount >= 5, `Expected LT_SPFLI itab with >=5 rows, got ${JSON.stringify(ltSpfli)}`);
        assert(lsSpfli && lsSpfli.kind === 'structure', `Expected LS_SPFLI structure, got ${JSON.stringify(lsSpfli)}`);
        return `hit line ${state.line}, LT_SPFLI rows=${ltSpfli.rowCount}, LS_SPFLI fields=${Object.keys(lsSpfli.fields || lsSpfli.value || {}).length}`;
      } finally {
        await apiPost('/api/debug/stop', { debugSessionId });
      }
    });

    await test('2. Debugger', 'F5 (step_into) enters FORM calc_step (stack depth 2) and F7 (step_out) returns to caller (depth 1)', async () => {
      const start = await apiPost('/api/debug/start', {
        filename: 'zstd_debug_fs.prog.abap',
        code: debugCode,
        stopOnEntry: false,
        breakpoints: [{ file: 'zstd_debug_fs.prog.abap', line: performLine }],
        watchpoints: [],
      });
      assert(start.json?.ok && start.json.status === 'PAUSED', `Failed to pause at PERFORM line ${performLine}: ${start.text}`);
      const { debugSessionId } = start.json;
      try {
        assert(start.json.state.line === performLine, `Expected line ${performLine}, got ${start.json.state.line}`);
        assert(start.json.state.stack.length === 1, `Expected initial stack depth 1, got ${start.json.state.stack.length}`);

        // F5 Step Into -> inside FORM calc_step
        const sInto = await apiPost('/api/debug/step', {
          debugSessionId,
          action: 'step_into',
          breakpoints: [],
          watchpoints: [],
        });
        assert(sInto.json?.ok && sInto.json.status === 'PAUSED', `F5 failed: ${sInto.text}`);
        assert(sInto.json.state.stack.length === 2, `Expected stack depth 2 inside FORM calc_step, got ${sInto.json.state.stack.length} (${JSON.stringify(sInto.json.state.stack)})`);
        assert(sInto.json.state.line === formBodyLine, `Expected form body line ${formBodyLine}, got ${sInto.json.state.line}`);

        // F7 Step Out -> back in caller at depth 1
        const sOut = await apiPost('/api/debug/step', {
          debugSessionId,
          action: 'step_out',
          breakpoints: [],
          watchpoints: [],
        });
        assert(sOut.json?.ok && sOut.json.status === 'PAUSED', `F7 failed: ${sOut.text}`);
        assert(sOut.json.state.stack.length === 1, `Expected stack depth 1 after F7, got ${sOut.json.state.stack.length}`);
        assert(sOut.json.state.line === assignTotalLine, `Expected caller line ${assignTotalLine}, got ${sOut.json.state.line}`);
        return `PERFORM(L${performLine}, d=1) -> F5 -> FORM(L${sInto.json.state.line}, d=2) -> F7 -> caller(L${sOut.json.state.line}, d=1)`;
      } finally {
        await apiPost('/api/debug/stop', { debugSessionId });
      }
    });

    await test('2. Debugger', 'F6 (step_over) steps OVER FORM calc_step without entering it (depth stays 1)', async () => {
      const start = await apiPost('/api/debug/start', {
        filename: 'zstd_debug_fs.prog.abap',
        code: debugCode,
        stopOnEntry: false,
        breakpoints: [{ file: 'zstd_debug_fs.prog.abap', line: performLine }],
        watchpoints: [],
      });
      assert(start.json?.ok && start.json.status === 'PAUSED', `Failed to pause at PERFORM: ${start.text}`);
      const { debugSessionId } = start.json;
      try {
        const sOver = await apiPost('/api/debug/step', {
          debugSessionId,
          action: 'step_over',
          breakpoints: [],
          watchpoints: [],
        });
        assert(sOver.json?.ok && sOver.json.status === 'PAUSED', `F6 failed: ${sOver.text}`);
        assert(sOver.json.state.stack.length === 1, `Expected stack depth 1 after F6, got ${sOver.json.state.stack.length}`);
        assert(sOver.json.state.line === assignTotalLine, `Expected line ${assignTotalLine} after F6 over PERFORM, got ${sOver.json.state.line}`);
        const lvStep = sOver.json.state.variables.find((v) => v.name === 'LV_STEP');
        assert(lvStep && Number(lvStep.value) === 10, `Expected LV_STEP=10 after stepping over first PERFORM, got ${JSON.stringify(lvStep)}`);
        return `stepped over PERFORM to L${sOver.json.state.line}, LV_STEP=${lvStep.value}`;
      } finally {
        await apiPost('/api/debug/stop', { debugSessionId });
      }
    });

    await test('2. Debugger', 'Watchpoint (Shift+F4) LV_TOTAL > 20 triggers WATCHPOINT pause', async () => {
      const start = await apiPost('/api/debug/start', {
        filename: 'zstd_debug_fs.prog.abap',
        code: debugCode,
        stopOnEntry: false,
        breakpoints: [],
        watchpoints: [{ variable: 'LV_TOTAL', operator: '>', value: '20' }],
      });
      assert(start.json?.ok && start.json.status === 'PAUSED', `Watchpoint did not pause: ${start.text}`);
      const { debugSessionId, state } = start.json;
      try {
        assert(state.stopReason === 'WATCHPOINT', `Expected stopReason WATCHPOINT, got ${state.stopReason}`);
        assert(state.watchpointHit && String(state.watchpointHit).trim().length > 0, `Expected non-empty watchpointHit, got ${JSON.stringify(state.watchpointHit)}`);
        const lvTotal = state.variables.find((v) => v.name === 'LV_TOTAL');
        assert(lvTotal && Number(lvTotal.value) > 20, `Expected LV_TOTAL > 20 at watchpoint pause, got ${JSON.stringify(lvTotal)}`);
        return `stopReason=WATCHPOINT, hit="${state.watchpointHit}", LV_TOTAL=${lvTotal.value}`;
      } finally {
        await apiPost('/api/debug/stop', { debugSessionId });
      }
    });

    await test('2. Debugger', 'Live Variable Edit (set-var LV_TOTAL=999) + F8 continue reflects 999 in final console & ST05 N+1 sqlLog', async () => {
      const start = await apiPost('/api/debug/start', {
        filename: 'zstd_debug_fs.prog.abap',
        code: debugCode,
        stopOnEntry: false,
        breakpoints: [{ file: 'zstd_debug_fs.prog.abap', line: writeTotalLine }],
        watchpoints: [],
      });
      assert(start.json?.ok && start.json.status === 'PAUSED', `Failed to pause at WRITE line ${writeTotalLine}: ${start.text}`);
      const { debugSessionId } = start.json;

      const editRes = await apiPost('/api/debug/set-var', {
        debugSessionId,
        name: 'LV_TOTAL',
        value: '999',
      });
      assert(editRes.status === 200 && editRes.json?.ok === true, `set-var failed: ${editRes.text}`);
      const updatedVar = editRes.json.state.variables.find((v) => v.name === 'LV_TOTAL');
      assert(updatedVar && Number(updatedVar.value) === 999, `Expected updated LV_TOTAL=999, got ${JSON.stringify(updatedVar)}`);

      const cont = await apiPost('/api/debug/step', {
        debugSessionId,
        action: 'continue',
        breakpoints: [],
        watchpoints: [],
      });
      assert(cont.status === 200 && cont.json?.ok === true, `Continue failed: ${cont.text}`);
      assert(cont.json.status === 'FINISHED', `Expected FINISHED, got ${cont.json.status}`);
      const consoleOut = (cont.json.result?.console || []).join('\n');
      assert(/Total:\s*999/.test(consoleOut), `Expected 'Total: 999' in final console, got:\n${consoleOut}`);
      const sqlLog = cont.json.result?.sqlLog || [];
      const nPlus1 = sqlLog.filter((q) => Boolean(q.warning) && /scarr/i.test(q.sql || q.table || ''));
      assert(nPlus1.length >= 1, `Expected ST05 N+1 warning for SCARR inside LOOP, got sqlLog=${JSON.stringify(sqlLog)}`);
      return `console has 'Total: 999', ST05 N+1 warnings=${nPlus1.length}`;
    });

    await test('2. Debugger', 'Explicit BREAK-POINT. statement pauses with stopReason === BREAK_POINT_STMT', async () => {
      const bpProg = [
        'REPORT z_qa_bp_stmt.',
        'START-OF-SELECTION.',
        '  DATA(lv_x) = 1.',
        '  BREAK-POINT.',
        '  lv_x = 2.',
        '  WRITE / lv_x.',
      ].join('\n');
      const start = await apiPost('/api/debug/start', {
        filename: 'z_qa_bp_stmt.prog.abap',
        code: bpProg,
        stopOnEntry: false,
        breakpoints: [],
        watchpoints: [],
      });
      assert(start.json?.ok && start.json.status === 'PAUSED', `Expected PAUSED on BREAK-POINT., got ${start.text}`);
      const { debugSessionId, state } = start.json;
      try {
        assert(state.stopReason === 'BREAK_POINT_STMT', `Expected BREAK_POINT_STMT, got ${state.stopReason}`);
        assert(state.line === 4, `Expected line 4, got ${state.line}`);
        return `paused at L${state.line} with stopReason=BREAK_POINT_STMT`;
      } finally {
        await apiPost('/api/debug/stop', { debugSessionId });
      }
    });

    await test('2. Debugger', 'OOP Global Class stepping (ZCL_INV_DOC) increases stack depth & exposes ME->* attributes', async () => {
      const oopProg = [
        'REPORT z_qa_dbg_oop.',
        'START-OF-SELECTION.',
        '  DATA(lo_inv) = NEW zcl_inv_doc( iv_doc_no = \'INV-77\' iv_amount = \'123.45\' ).',
        '  DATA(lv_sum) = lo_inv->get_summary( ).',
        '  WRITE / lv_sum.',
      ].join('\n');
      const start = await apiPost('/api/debug/start', {
        filename: 'z_qa_dbg_oop.prog.abap',
        code: oopProg,
        stopOnEntry: false,
        breakpoints: [{ file: 'z_qa_dbg_oop.prog.abap', line: 4 }],
        watchpoints: [],
      });
      assert(start.json?.ok && start.json.status === 'PAUSED', `Failed to pause at OOP call: ${start.text}`);
      const { debugSessionId } = start.json;
      try {
        const sInto = await apiPost('/api/debug/step', {
          debugSessionId,
          action: 'step_into',
          breakpoints: [],
          watchpoints: [],
        });
        assert(sInto.json?.ok && sInto.json.status === 'PAUSED', `F5 into ZCL_INV_DOC->GET_SUMMARY failed: ${sInto.text}`);
        assert(sInto.json.state.stack.length >= 2, `Expected stack depth >= 2, got ${sInto.json.state.stack.length}`);
        const hasMe = sInto.json.state.variables.some((v) => v.name.startsWith('ME->'));
        assert(hasMe, `Expected ME->* attributes inside global class method, got ${JSON.stringify(sInto.json.state.variables.map((v) => v.name))}`);
        return `frame=${sInto.json.state.frame}, depth=${sInto.json.state.stack.length}, ME->* visible`;
      } finally {
        await apiPost('/api/debug/stop', { debugSessionId });
      }
    });

    // =========================================================================
    // 3. INTERACTIVE SE24 CLASS BUILDER + F8 DIRECT METHOD TESTER (/api/se24/*)
    // =========================================================================
    console.log('\n3. Interactive SE24 Class Builder + F8 Direct Method Tester (/api/se24/*)');

    const se24Expectations = [
      {
        name: 'ZCL_OMAR_PO_DATA',
        check: (m) => {
          assert(m.objectType === 'CLAS', 'Expected CLAS');
          assert(m.methods.some((x) => x.name === 'GET_PO_DATA' || x.name === 'GET_COUNT'), 'Expected PO methods');
          assert(m.attributes.length >= 1, 'Expected attributes');
        },
      },
      {
        name: 'ZIF_PAY_DEMO',
        check: (m) => {
          assert(m.objectType === 'INTF', 'Expected INTF');
          assert(m.methods.some((x) => x.name === 'PAY'), 'Expected PAY method');
          assert(m.methods.some((x) => x.name === 'GET_METHOD'), 'Expected GET_METHOD method');
        },
      },
      {
        name: 'ZCL_CARD_DEMO',
        check: (m) => {
          assert(m.interfaces.includes('ZIF_PAY_DEMO'), `Expected interface ZIF_PAY_DEMO, got ${JSON.stringify(m.interfaces)}`);
        },
      },
      {
        name: 'ZCL_DOCUMENT_ABS',
        check: (m) => {
          assert(m.isAbstract === true, `Expected isAbstract=true, got ${m.isAbstract}`);
          assert(m.methods.some((x) => x.name === 'GET_SUMMARY' && x.isAbstract), 'Expected abstract GET_SUMMARY');
        },
      },
      {
        name: 'ZCL_INV_DOC',
        check: (m) => {
          assert(m.superclass === 'ZCL_DOCUMENT_ABS', `Expected superclass ZCL_DOCUMENT_ABS, got ${m.superclass}`);
          assert(m.isFinal === true, `Expected isFinal=true, got ${m.isFinal}`);
          assert(m.methods.some((x) => x.name === 'GET_SUMMARY' && x.isRedefinition), 'Expected GET_SUMMARY redefinition');
        },
      },
      {
        name: 'ZCL_STOCK_PUB',
        check: (m) => {
          assert(m.events.some((e) => e.name === 'LOW_STOCK'), `Expected LOW_STOCK event, got ${JSON.stringify(m.events)}`);
        },
      },
      {
        name: 'ZCL_BUYER_SUB',
        check: (m) => {
          const handler = m.methods.find((x) => x.name === 'ON_LOW_STOCK');
          assert(handler && handler.forEvent === 'LOW_STOCK' && handler.forEventOf === 'ZCL_STOCK_PUB', `Expected event handler ON_LOW_STOCK, got ${JSON.stringify(handler)}`);
        },
      },
      {
        name: 'ZCL_SAFE_BOX',
        check: (m) => {
          assert(m.friends.includes('ZCL_AUDITOR_FR'), `Expected friend ZCL_AUDITOR_FR, got ${JSON.stringify(m.friends)}`);
        },
      },
      {
        name: 'ZCL_AUDITOR_FR',
        check: (m) => {
          const readSecret = m.methods.find((x) => x.name === 'READ_SECRET');
          assert(readSecret && readSecret.level === 'STATIC', `Expected static READ_SECRET, got ${JSON.stringify(readSecret)}`);
          assert(readSecret.parameters.length >= 2, `Expected parameters on READ_SECRET, got ${JSON.stringify(readSecret.parameters)}`);
        },
      },
      {
        name: 'ZCX_BAD_AMOUNT',
        check: (m) => {
          assert(m.superclass === 'CX_STATIC_CHECK', `Expected superclass CX_STATIC_CHECK, got ${m.superclass}`);
          assert(m.isExceptionClass === true, `Expected isExceptionClass=true, got ${m.isExceptionClass}`);
        },
      },
    ];

    await test('3. SE24 Builder', 'GET /api/se24/object accurately parses all 10 Week 7 global classes & interfaces', async () => {
      for (const spec of se24Expectations) {
        const res = await apiGet(`/api/se24/object?name=${encodeURIComponent(spec.name)}`);
        assert(res.status === 200 && res.json?.ok === true, `GET /api/se24/object?name=${spec.name} failed: ${res.text}`);
        spec.check(res.json.model);
      }
      return `all ${se24Expectations.length} global objects parsed accurately`;
    });

    await test('3. SE24 Builder', 'Round-trip POST /api/se24/save -> GET /api/se24/object -> POST /api/se24/parse on ZCL_QA_TMP (0 errors, preserves body)', async () => {
      const qaModel = {
        name: 'ZCL_QA_TMP',
        objectType: 'CLAS',
        description: 'QA Temporary Round-Trip Test Class',
        superclass: '',
        isFinal: true,
        isAbstract: false,
        instantiation: 'PUBLIC',
        isExceptionClass: false,
        interfaces: ['ZIF_PAY_DEMO'],
        friends: [],
        types: [
          { name: 'TY_PAIR', visibility: 'PUBLIC', definition: 'BEGIN OF ty_pair, key TYPE string, val TYPE i, END OF ty_pair' },
        ],
        attributes: [
          { name: 'MV_LABEL', level: 'INSTANCE', visibility: 'PRIVATE', readOnly: false, typing: 'TYPE', associatedType: 'STRING', initialValue: `'QA-DEFAULT'` },
        ],
        events: [
          { name: 'QA_PING', level: 'INSTANCE', visibility: 'PUBLIC', parameters: [{ name: 'EV_MSG', typing: 'TYPE', associatedType: 'STRING' }] },
        ],
        methods: [
          {
            name: 'ECHO_TAG',
            level: 'INSTANCE',
            visibility: 'PUBLIC',
            isAbstract: false,
            isFinal: false,
            isRedefinition: false,
            forEvent: '',
            forEventOf: '',
            parameters: [
              { name: 'IV_TEXT', direction: 'IMPORTING', passByValue: true, typing: 'TYPE', associatedType: 'STRING', optional: false, defaultValue: '' },
              { name: 'RV_OUT', direction: 'RETURNING', passByValue: true, typing: 'TYPE', associatedType: 'STRING', optional: false, defaultValue: '' },
            ],
            exceptions: ['ZCX_BAD_AMOUNT'],
            body: 'rv_out = |{ mv_label }:{ iv_text }|.',
          },
          {
            name: 'ZIF_PAY_DEMO~PAY',
            level: 'INSTANCE',
            visibility: 'PUBLIC',
            isAbstract: false,
            isFinal: false,
            isRedefinition: false,
            parameters: [],
            exceptions: [],
            body: 'rv_message = |QA Paid { iv_amount }|.',
          },
          {
            name: 'ZIF_PAY_DEMO~GET_METHOD',
            level: 'INSTANCE',
            visibility: 'PUBLIC',
            isAbstract: false,
            isFinal: false,
            isRedefinition: false,
            parameters: [],
            exceptions: [],
            body: `rv_method = 'QA_PAY'.`,
          },
        ],
      };

      const saveRes = await apiPost('/api/se24/save', { model: qaModel });
      assert(saveRes.status === 200 && saveRes.json?.ok === true, `Save failed: ${saveRes.text}`);
      assert(saveRes.json.check?.errors === 0, `Expected 0 abaplint errors on ZCL_QA_TMP, got ${saveRes.json.check?.errors}: ${JSON.stringify(saveRes.json.check?.issues)}`);

      const getRes = await apiGet('/api/se24/object?name=ZCL_QA_TMP');
      assert(getRes.status === 200 && getRes.json?.ok === true, `Reload failed: ${getRes.text}`);
      const m = getRes.json.model;
      assert(m.interfaces.includes('ZIF_PAY_DEMO'), 'Lost interface ZIF_PAY_DEMO on reload');
      assert(m.events.some((e) => e.name === 'QA_PING'), 'Lost event QA_PING on reload');
      assert(m.types.some((t) => t.name === 'TY_PAIR'), 'Lost type TY_PAIR on reload');
      const echoM = m.methods.find((x) => x.name === 'ECHO_TAG');
      assert(echoM && echoM.body.includes('{ mv_label }:{ iv_text }'), `Method body not preserved: ${JSON.stringify(echoM)}`);
      assert(echoM.exceptions.includes('ZCX_BAD_AMOUNT'), `Exception ZCX_BAD_AMOUNT not preserved: ${JSON.stringify(echoM.exceptions)}`);

      const parseRes = await apiPost('/api/se24/parse', {
        name: 'ZCL_QA_TMP',
        objectType: 'CLAS',
        source: getRes.json.source,
      });
      assert(parseRes.status === 200 && parseRes.json?.ok === true, `Parse failed: ${parseRes.text}`);
      assert(parseRes.json.model.methods.some((x) => x.name === 'ECHO_TAG'), 'Parsed model missing ECHO_TAG');

      return `0 abaplint errors, interfaces/events/types/exceptions/method body preserved`;
    });

    await test('3. SE24 Builder', 'F8 Direct Method Tester: ZCL_INV_DOC->GET_SUMMARY with constructor params returns summary', async () => {
      const res = await apiPost('/api/se24/test', {
        name: 'ZCL_INV_DOC',
        constructorParams: { IV_DOC_NO: 'INV-555', IV_AMOUNT: '420.50' },
        methodName: 'GET_SUMMARY',
        methodParams: {},
      });
      assert(res.status === 200 && res.json?.ok === true && !res.json.dump, `F8 test failed: ${res.text}`);
      const ret = String(res.json.returning ?? '');
      assert(ret.includes('INV-555') && ret.includes('420.50'), `Unexpected returning value: "${ret}"`);
      return `returning="${ret}"`;
    });

    await test('3. SE24 Builder', 'F8 Direct Method Tester: ZCL_CARD_DEMO->ZIF_PAY_DEMO~PAY returns payment output', async () => {
      const res = await apiPost('/api/se24/test', {
        name: 'ZCL_CARD_DEMO',
        constructorParams: {},
        methodName: 'ZIF_PAY_DEMO~PAY',
        methodParams: { IV_AMOUNT: '199.99' },
      });
      assert(res.status === 200 && res.json?.ok === true && !res.json.dump, `F8 test failed: ${res.text}`);
      const ret = String(res.json.returning ?? '');
      assert(/card/i.test(ret) && ret.includes('199.99'), `Unexpected returning value: "${ret}"`);
      return `returning="${ret}"`;
    });

    await test('3. SE24 Builder', 'Full Z_SE24_OOP_RUNNER execution via /api/run proves all 5 global OOP patterns (0 errors)', async () => {
      const runnerCode = readProgram('z_se24_oop_runner.prog.abap');
      const chk = await apiPost('/api/check', { filename: 'z_se24_oop_runner.prog.abap', code: runnerCode });
      assert(chk.json?.errors === 0, `Check failed: ${JSON.stringify(chk.json?.issues)}`);

      const run = await apiPost('/api/run', { filename: 'z_se24_oop_runner.prog.abap', code: runnerCode });
      assert(run.json?.ok === true && !run.json.dump, `Run failed: ${JSON.stringify(run.json?.dump || run.json?.messages)}`);
      const out = (run.json.console || []).join('\n');
      assert(/125\.50/.test(out) && /250\.00/.test(out), `Missing Interface/Polymorphism output:\n${out}`);
      assert(/INV-90001/.test(out) && /1499\.95/.test(out), `Missing Abstract/Inheritance output:\n${out}`);
      assert(/MAT-200/.test(out), `Missing Global Events SET HANDLER output:\n${out}`);
      assert(/Auditor read secret:/i.test(out), `Missing Friends output:\n${out}`);
      assert(/Caught ZCX_BAD_AMOUNT:/i.test(out), `Missing Global Exception output:\n${out}`);
      return `all 5 OOP patterns executed cleanly (${run.json.console.length} console lines)`;
    });

    // =========================================================================
    // 4. MINI-SFP ADOBE FORM DESIGNER & LIVE ABAP RUNTIME BINDING (/api/sfp/*)
    // =========================================================================
    console.log('\n4. Mini-SFP Adobe Form Designer & Live ABAP Runtime Binding (/api/sfp/*)');

    await test('4. Mini-SFP', 'GET /api/sfp/forms lists ZIST_AF_FI_OMAR and ZIST_AF_PO_VOUCHER', async () => {
      const res = await apiGet('/api/sfp/forms');
      assert(res.status === 200 && res.json?.ok === true, `List failed: ${res.text}`);
      const names = (res.json.forms || []).map((f) => f.name);
      assert(names.includes('ZIST_AF_FI_OMAR'), `Missing ZIST_AF_FI_OMAR in ${JSON.stringify(names)}`);
      assert(names.includes('ZIST_AF_PO_VOUCHER'), `Missing ZIST_AF_PO_VOUCHER in ${JSON.stringify(names)}`);
      return `forms=${names.join(', ')}`;
    });

    await test('4. Mini-SFP', 'GET /api/sfp/form?name=ZIST_AF_FI_OMAR returns valid form + compilable driverSnippet', async () => {
      const res = await apiGet('/api/sfp/form?name=ZIST_AF_FI_OMAR');
      assert(res.status === 200 && res.json?.ok === true, `Get form failed: ${res.text}`);
      assert(res.json.form?.name === 'ZIST_AF_FI_OMAR', 'Form name mismatch');
      assert(typeof res.json.driverSnippet === 'string' && res.json.driverSnippet.includes('FP_JOB_OPEN'), 'Missing driverSnippet');

      // Verify driverSnippet compiles with 0 abaplint errors!
      const chk = await apiPost('/api/check', {
        filename: 'z_qa_sfp_driver_chk.prog.abap',
        code: res.json.driverSnippet,
      });
      assert(chk.json?.errors === 0, `driverSnippet has ${chk.json?.errors} abaplint errors: ${JSON.stringify(chk.json?.issues)}`);
      return `driverSnippet compiled with 0 errors (${res.json.driverSnippet.length} chars)`;
    });

    await test('4. Mini-SFP', 'POST /api/sfp/preview toggles Internal Copy notice for OMAR (visible) vs ISLAM (hidden)', async () => {
      const formRes = await apiGet('/api/sfp/form?name=ZIST_AF_FI_OMAR');
      const form = formRes.json.form;

      const prevOmar = await apiPost('/api/sfp/preview', {
        form,
        sampleData: { iv_uname: 'OMAR' },
      });
      assert(prevOmar.status === 200 && prevOmar.json?.ok === true, `Preview OMAR failed: ${prevOmar.text}`);
      const vOmar = prevOmar.json.renderedVouchers?.[0];
      assert(vOmar && vOmar.isCustomSfp === true, 'Expected isCustomSfp=true for OMAR');
      assert(vOmar.hideInternalCopy === false, `Expected hideInternalCopy=false for OMAR, got ${vOmar.hideInternalCopy}`);
      const noticeOmar = (vOmar.conditionalNotices || []).find((n) => /Internal copy - for accounting use only/i.test(n.text));
      assert(noticeOmar && noticeOmar.visible === true, `Expected visible internal copy notice for OMAR, got ${JSON.stringify(vOmar.conditionalNotices)}`);

      const prevIslam = await apiPost('/api/sfp/preview', {
        form,
        sampleData: { iv_uname: 'ISLAM' },
      });
      assert(prevIslam.status === 200 && prevIslam.json?.ok === true, `Preview ISLAM failed: ${prevIslam.text}`);
      const vIslam = prevIslam.json.renderedVouchers?.[0];
      assert(vIslam && vIslam.hideInternalCopy === true, `Expected hideInternalCopy=true for ISLAM, got ${vIslam?.hideInternalCopy}`);
      const noticeIslam = (vIslam.conditionalNotices || []).find((n) => /Internal copy - for accounting use only/i.test(n.text));
      assert(noticeIslam && noticeIslam.visible === false && noticeIslam.hidden === true, `Expected hidden internal copy notice for ISLAM, got ${JSON.stringify(vIslam.conditionalNotices)}`);
      return `OMAR visible=true, ISLAM visible=false`;
    });

    await test('4. Mini-SFP', 'Save custom form ZIST_AF_QA_CUSTOM -> Live ABAP 4-FM run binds {IS_HEAD-...} & ISLAM rule', async () => {
      const customForm = {
        name: tmpFormName,
        interfaceName: 'ZIST_IF_QA_CUSTOM',
        title: 'QA Custom Live Binding Voucher',
        subtitle: 'Phase 2 E2E Verification',
        showLogo: true,
        logoText: 'QA SAP',
        importParams: [
          { name: 'IS_HEAD', type: 'ZIST_S_FI_HEAD' },
          { name: 'IT_LINES', type: 'ZIST_TT_FI_LINE' },
          { name: 'IV_UNAME', type: 'SYUNAME' },
        ],
        headerFields: [
          { label: 'Doc Ref', template: 'DOC-{IS_HEAD-BELNR} ({IS_HEAD-BUKRS})' },
          { label: 'Vendor', template: '{IS_HEAD-NAME1}' },
        ],
        tableBinding: 'IT_LINES',
        repeatHeaderOnNewPage: true,
        tableColumns: [
          { field: 'BUZEI', label: 'Item', align: 'right' },
          { field: 'DMBTR', label: 'Amount', align: 'right', isAmount: true },
        ],
        totalsFields: [{ label: 'Debit', field: 'IS_HEAD-DEBIT' }],
        conditionalBlocks: [
          {
            text: 'Internal copy - QA confidential',
            hideWhen: { param: 'IV_UNAME', operator: '=', value: 'ISLAM' },
          },
        ],
        footerLeft: 'QA Left',
        footerRight: 'QA Right',
        showPageNumbers: true,
      };

      const saveRes = await apiPost('/api/sfp/form', { form: customForm });
      assert(saveRes.status === 200 && saveRes.json?.ok === true, `Save custom form failed: ${saveRes.text}`);

      const abapDriver = [
        'REPORT z_qa_sfp_live_run.',
        'TYPES:',
        '  BEGIN OF ty_head,',
        '    bukrs TYPE c LENGTH 4,',
        '    belnr TYPE c LENGTH 10,',
        '    name1 TYPE c LENGTH 35,',
        '    debit TYPE p DECIMALS 2,',
        '  END OF ty_head,',
        '  BEGIN OF ty_line,',
        '    buzei TYPE c LENGTH 3,',
        '    dmbtr TYPE p DECIMALS 2,',
        '  END OF ty_line,',
        '  tt_line TYPE STANDARD TABLE OF ty_line WITH EMPTY KEY.',
        'START-OF-SELECTION.',
        '  DATA: lv_fm TYPE funcname,',
        '        ls_op TYPE sfpoutputparams,',
        '        ls_hd TYPE ty_head,',
        '        lt_ln TYPE tt_line.',
        `  ls_hd-bukrs = '3310'.`,
        `  ls_hd-belnr = '9000000123'.`,
        `  ls_hd-name1 = 'QA Vendor Co'.`,
        `  ls_hd-debit = '777.50'.`,
        `  APPEND VALUE ty_line( buzei = '001' dmbtr = '777.50' ) TO lt_ln.`,
        `  CALL FUNCTION 'FP_FUNCTION_MODULE_NAME'`,
        `    EXPORTING i_name = '${tmpFormName}'`,
        '    IMPORTING e_funcname = lv_fm.',
        `  CALL FUNCTION 'FP_JOB_OPEN'`,
        '    CHANGING ie_outputparams = ls_op.',
        '  CALL FUNCTION lv_fm',
        '    EXPORTING',
        '      is_head  = ls_hd',
        '      it_lines = lt_ln',
        '      iv_uname = sy-uname.',
        `  CALL FUNCTION 'FP_JOB_CLOSE'.`,
      ].join('\n');

      // Run as OMAR
      const runOmar = await apiPost('/api/run', {
        filename: 'z_qa_sfp_live_run.prog.abap',
        code: abapDriver,
        syUname: 'OMAR',
      });
      assert(runOmar.json?.ok === true && !runOmar.json.dump, `ABAP SFP run (OMAR) failed: ${JSON.stringify(runOmar.json?.dump || runOmar.json?.messages)}`);
      assert(runOmar.json.forms?.length === 1, `Expected 1 form voucher, got ${runOmar.json.forms?.length}`);
      const fOmar = runOmar.json.forms[0];
      assert(fOmar.isCustomSfp === true, `Expected isCustomSfp=true, got ${fOmar.isCustomSfp}`);
      assert(fOmar.title === 'QA Custom Live Binding Voucher', `Title mismatch: ${fOmar.title}`);
      const docField = (fOmar.headerFields || []).find((h) => h.label === 'Doc Ref');
      assert(docField && docField.value === 'DOC-9000000123 (3310)', `Header substitution mismatch: ${JSON.stringify(docField)}`);
      assert(fOmar.hideInternalCopy === false, 'Expected OMAR conditional block visible');

      // Run as ISLAM
      const runIslam = await apiPost('/api/run', {
        filename: 'z_qa_sfp_live_run.prog.abap',
        code: abapDriver,
        syUname: 'ISLAM',
      });
      assert(runIslam.json?.ok === true && runIslam.json.forms?.length === 1, 'ABAP SFP run (ISLAM) failed');
      const fIslam = runIslam.json.forms[0];
      assert(fIslam.isCustomSfp === true && fIslam.hideInternalCopy === true, `Expected ISLAM rule to hide conditional block, got hideInternalCopy=${fIslam.hideInternalCopy}`);
      assert(fIslam.conditionalNotices?.[0]?.visible === false, `Expected conditionalNotices[0].visible=false for ISLAM`);

      return `isCustomSfp=true, substituted "${docField.value}", OMAR visible / ISLAM hidden`;
    });

    // =========================================================================
    // 5. 100% OFFLINE & SYNTAX INTEGRITY
    // =========================================================================
    console.log('\n5. 100% Offline & Syntax Integrity');

    await test('5. Offline & Syntax', 'Zero external http:// or https:// CDN links in public/index.html, public/*.css, public/*.js', async () => {
      const pubDir = path.join(SANDBOX_ROOT, 'public');
      const files = walkFiles(pubDir, /\.(html|css|js)$/i);
      assert(files.length > 0, 'No files found in public/');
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
      assert(externalHits.length === 0, `Found external URLs: ${externalHits.join('; ')}`);
      return `scanned ${files.length} files, 0 external CDN URLs`;
    });

    await test('5. Offline & Syntax', 'node --check passes on all engine/*.mjs, server/*.mjs, public/*.js', async () => {
      const targets = [
        ...walkFiles(path.join(SANDBOX_ROOT, 'engine'), /\.mjs$/i),
        ...walkFiles(path.join(SANDBOX_ROOT, 'server'), /\.mjs$/i),
        ...walkFiles(path.join(SANDBOX_ROOT, 'public'), /\.js$/i),
      ];
      assert(targets.length > 0, 'No JS/MJS files found to check');
      for (const file of targets) {
        execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
      }
      return `${targets.length} JS/MJS files passed node --check`;
    });
  } finally {
    // Clean up temporary test artifacts so workspace/ stays spotless!
    for (const f of tmpGlobalFiles) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
    try {
      await apiDelete(`/api/sfp/form?name=${encodeURIComponent(tmpFormName)}`);
    } catch {
      // ignore
    }
    await new Promise((resolve) => server.close(() => resolve()));
  }

  console.log(`\n====================================================================`);
  console.log(`  PHASE 2 QA RESULT: ${passedCount} PASSED / ${failedCount} FAILED (${passedCount + failedCount} total)`);
  console.log(`====================================================================\n`);

  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal Phase 2 QA error:', err);
  process.exit(1);
});
