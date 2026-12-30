import { performance } from 'perf_hooks';
import * as abaplint from '@abaplint/core';
import { Transpiler } from '@abaplint/transpiler';
import { ABAP, MemoryConsole } from '@abaplint/runtime';
import { buildRegistry, normalizeAbapFilename } from './registry.mjs';
import {
  parseSelectionScreen,
  validateSelection,
  buildSelectionInjectionAbap,
} from './selscreen_parser.mjs';
import { getDbClient, createTracedDbClient, saveZTablesToDisk } from './db.mjs';
import { SandboxBridge, unwrapAbapValue } from './runtime_bridge.mjs';
import {
  installRuntimeOverrides,
  findAbapForm,
  SapErrorMessageAbort,
  UnitTestAssertionError,
} from './runtime_overrides.mjs';

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// Live interactive session LRU map (max 10 sessions, TTL 30 minutes)
const MAX_SESSIONS = 10;
const SESSION_TTL_MS = 30 * 60 * 1000;
const sessions = new Map();

function pruneSessions() {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.lastTouchedAt > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
  while (sessions.size > MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    sessions.delete(oldestKey);
  }
}

export function storeSession(bridge) {
  pruneSessions();
  bridge.touch();
  sessions.delete(bridge.sessionId);
  sessions.set(bridge.sessionId, bridge);
}

function getSession(sessionId) {
  pruneSessions();
  const s = sessions.get(sessionId);
  if (s) {
    s.touch();
    // Refresh LRU position
    sessions.delete(sessionId);
    sessions.set(sessionId, s);
  }
  return s || null;
}

/**
 * Preprocesses ABAP source ONLY for @abaplint/transpiler execution (never for Ctrl+F2 syntax check):
 * - Comments out INITIALIZATION / AT SELECTION-SCREEN / END-OF-SELECTION event markers so their code runs!
 * - Injects user Selection Screen values right after INITIALIZATION and before AT SELECTION-SCREEN / START-OF-SELECTION.
 * - Converts MODULE ... OUTPUT/INPUT blocks into callable PBO/PAI FORMs.
 * - Converts CALL SCREEN / SET PF-STATUS / SET TITLEBAR / LEAVE TO SCREEN 0 into runtime bridge calls.
 */
function preserveNewlines(match, replacement) {
  const origLines = (match.match(/\n/g) || []).length;
  const replLines = (replacement.match(/\n/g) || []).length;
  if (origLines > replLines) {
    return replacement + '\n'.repeat(origLines - replLines);
  }
  return replacement;
}

export function preprocessProgramForExecution(code, parsedSel, selection) {
  const pboModules = new Map(); // modName -> formName
  const paiModules = new Map(); // modName -> formName

  let src = String(code || '');

  // 1. Convert MODULE <name> OUTPUT / INPUT ... ENDMODULE into FORMs
  src = src.replace(
    /^[ \t]*MODULE\s+([a-zA-Z0-9_]+)\s+(OUTPUT|INPUT)\s*\./gim,
    (full, modName, kind) => {
      const lower = modName.toLowerCase();
      const k = kind.toUpperCase();
      const formName = k === 'OUTPUT' ? `__pbo_${lower}` : `__pai_${lower}`;
      if (k === 'OUTPUT') pboModules.set(lower, formName);
      else paiModules.set(lower, formName);
      return preserveNewlines(full, `FORM ${formName}.`);
    }
  );
  src = src.replace(/^[ \t]*ENDMODULE\s*\./gim, (full) => preserveNewlines(full, 'ENDFORM.'));

  // 2. Convert SET PF-STATUS / SET TITLEBAR / LEAVE TO SCREEN 0 / CALL SCREEN
  src = src.replace(
    /^[ \t]*SET\s+PF-STATUS\s+('[^']+'|[a-zA-Z0-9_\-]+)[^.]*\./gim,
    (full, st) => preserveNewlines(full, `CALL FUNCTION '__SANDBOX_SET_PF_STATUS' EXPORTING iv_status = ${st}.`)
  );
  src = src.replace(
    /^[ \t]*SET\s+TITLEBAR\s+('[^']+'|[a-zA-Z0-9_\-]+)[^.]*\./gim,
    (full, tb) => preserveNewlines(full, `CALL FUNCTION '__SANDBOX_SET_TITLEBAR' EXPORTING iv_title = ${tb}.`)
  );
  src = src.replace(
    /^[ \t]*LEAVE\s+TO\s+SCREEN\s+0\s*\./gim,
    (full) => preserveNewlines(full, `CALL FUNCTION '__SANDBOX_LEAVE_SCREEN'.`)
  );
  src = src.replace(
    /^[ \t]*CALL\s+SCREEN\s+['"]?(\d+)['"]?(\s+STARTING\s+AT[^.]*)?\./gim,
    (full, dynnr, starting) => {
      const isPopup = starting ? 'X' : '';
      return preserveNewlines(
        full,
        `CALL FUNCTION '__SANDBOX_CALL_SCREEN' EXPORTING iv_dynnr = '${dynnr}' iv_popup = '${isPopup}'.`
      );
    }
  );

  // 3. Handle INITIALIZATION, AT SELECTION-SCREEN, END-OF-SELECTION + inject selection screen values
  const injectionAbap = buildSelectionInjectionAbap(parsedSel, selection);
  let injectStartLine = -1; // 1-based start line of synthetic injected lines in transformedCode
  let injectLineCount = 0;

  // Comment out INITIALIZATION. so its body executes in top-level flow
  src = src.replace(/^[ \t]*INITIALIZATION\s*\./gim, (full) => preserveNewlines(full, '* INITIALIZATION.'));

  // Inject selection values right before AT SELECTION-SCREEN if present, else right after START-OF-SELECTION
  if (injectionAbap) {
    const injLines = injectionAbap.split('\n').length;
    const atSelMatch = src.match(/^[ \t]*AT\s+SELECTION-SCREEN[^\n.]*\./im);
    if (atSelMatch && atSelMatch.index !== undefined) {
      injectStartLine = (src.slice(0, atSelMatch.index).match(/\n/g) || []).length + 1;
      injectLineCount = injLines;
      src = src.replace(
        /^[ \t]*AT\s+SELECTION-SCREEN[^\n.]*\./im,
        `${injectionAbap}\n* AT SELECTION-SCREEN.`
      );
      // Comment out any additional AT SELECTION-SCREEN statements
      src = src.replace(/^[ \t]*AT\s+SELECTION-SCREEN[^\n.]*\./gim, '* AT SELECTION-SCREEN.');
    } else {
      const startSelMatch = src.match(/^[ \t]*START-OF-SELECTION\s*\./im);
      if (startSelMatch && startSelMatch.index !== undefined) {
        injectStartLine = (src.slice(0, startSelMatch.index).match(/\n/g) || []).length + 2;
        injectLineCount = injLines;
        src = src.replace(
          /^[ \t]*START-OF-SELECTION\s*\./im,
          `START-OF-SELECTION.\n${injectionAbap}`
        );
      } else {
        injectStartLine = (src.match(/\n/g) || []).length + 2;
        injectLineCount = injLines;
        src = `${src}\n${injectionAbap}\n`;
      }
    }
  } else {
    src = src.replace(/^[ \t]*AT\s+SELECTION-SCREEN[^\n.]*\./gim, '* AT SELECTION-SCREEN.');
  }

  src = src.replace(/^[ \t]*END-OF-SELECTION\s*\./gim, (full) => preserveNewlines(full, '* END-OF-SELECTION.'));

  const mapLineToOriginal = (tLine) => {
    const n = Number(tLine);
    if (!n || n < 1) return null;
    if (injectLineCount > 0 && injectStartLine > 0) {
      if (n >= injectStartLine && n < injectStartLine + injectLineCount) {
        return null; // Synthetic selection-screen injection line
      }
      if (n >= injectStartLine + injectLineCount) {
        return n - injectLineCount;
      }
    }
    return n;
  };

  return { transformedCode: src, pboModules, paiModules, mapLineToOriginal };
}

/**
 * Topologically sorts transpiled non-PROG objects so superclasses and interfaces
 * are defined before subclasses (`class sub extends super`).
 */
export function topoSortTranspiledObjects(objects) {
  const byKey = new Map();
  for (const o of objects) {
    const k = `${o.object.type}:${o.object.name}`.toUpperCase();
    byKey.set(k, o);
    if (o.object.name) byKey.set(o.object.name.toUpperCase(), o);
  }

  const visited = new Set();
  const visiting = new Set();
  const sorted = [];

  // Prefer DDIC/INTF/CLAS/FUGR order as baseline
  const typeOrder = { DTEL: 1, TABL: 2, TTYP: 3, TYPE: 4, INTF: 5, CLAS: 6, FUGR: 7 };
  const baseList = [...objects].sort((a, b) => (typeOrder[a.object.type] || 9) - (typeOrder[b.object.type] || 9));

  function visit(obj) {
    const id = obj.filename;
    if (visited.has(id) || visiting.has(id)) return;
    visiting.add(id);

    for (const req of obj.requires || []) {
      const reqName = String(req.name || '').toUpperCase();
      const dep = byKey.get(reqName) || byKey.get(`CLAS:${reqName}`) || byKey.get(`INTF:${reqName}`);
      if (dep && dep.filename !== id) {
        visit(dep);
      }
    }

    visiting.delete(id);
    visited.add(id);
    sorted.push(obj);
  }

  for (const o of baseList) visit(o);
  return sorted;
}

/**
 * Builds an ST22-style DumpPayload from any runtime exception or JS error.
 */
export function formatSt22Dump(err, filename, originalCode) {
  const progName = String(filename || 'Z_PLAYGROUND')
    .replace(/\.(prog|clas|intf)\.abap$/i, '')
    .toUpperCase();

  let exceptionClass = 'CX_SY_RUNTIME_ERROR';
  let shortText = '';
  let line = 1;
  const stack = [];

  if (err && typeof err === 'object') {
    const clsName = err.constructor?.INTERNAL_NAME || err.name;
    if (clsName && /^CX_|^LCX_|^ZCX_/i.test(clsName)) {
      exceptionClass = clsName.toUpperCase();
    } else if (/ZERODIVIDE|division by zero/i.test(String(err.message || err))) {
      exceptionClass = 'CX_SY_ZERODIVIDE';
    } else if (/ITAB_LINE_NOT_FOUND|line not found/i.test(String(err.message || err))) {
      exceptionClass = 'CX_SY_ITAB_LINE_NOT_FOUND';
    } else if (/REF_IS_INITIAL|Cannot read properties of undefined/i.test(String(err.message || err))) {
      exceptionClass = 'CX_SY_REF_IS_INITIAL';
    } else if (/CONVERSION/i.test(String(err.message || err))) {
      exceptionClass = 'CX_SY_CONVERSION_NO_NUMBER';
    }

    if (err.EXTRA_CX?.INTERNAL_LINE) {
      line = Number(err.EXTRA_CX.INTERNAL_LINE) || 1;
    }

    if (typeof err.get_text === 'function') {
      try {
        // Synchronous best-effort or fallback to message
        shortText = String(unwrapAbapValue(err.mv_text || err.textid) || '');
      } catch {
        // ignore
      }
    }
    if (!shortText) {
      shortText = String(err.message || err.EXTRA_CX?.MESSAGE || exceptionClass);
    }

    if (err.stack) {
      const jsLines = String(err.stack).split('\n').slice(1, 5).map((s) => s.trim());
      stack.push(`START-OF-SELECTION (${progName}:${line})`, ...jsLines);
    } else {
      stack.push(`START-OF-SELECTION (${progName}:${line})`);
    }
  } else {
    shortText = String(err || 'Unknown ABAP runtime error');
    if (/CX_[A-Z0-9_]+/i.test(shortText)) {
      exceptionClass = shortText.match(/CX_[A-Z0-9_]+/i)[0].toUpperCase();
    }
    stack.push(`START-OF-SELECTION (${progName}:${line})`);
  }

  // Friendly SAP ST22 short texts for common kernel exceptions
  if (exceptionClass === 'CX_SY_ZERODIVIDE' && (!shortText || shortText === exceptionClass)) {
    shortText = 'Division by 0 (type I or P)';
  } else if (exceptionClass === 'CX_SY_ITAB_LINE_NOT_FOUND' && (!shortText || shortText === exceptionClass)) {
    shortText = 'No line found for specified table expression key/index';
  } else if (exceptionClass === 'CX_SY_REF_IS_INITIAL' && (!shortText || shortText === exceptionClass)) {
    shortText = 'Access using a NULL object reference is not possible';
  }

  const codeLines = String(originalCode || '').split(/\r?\n/);
  const idx = Math.max(0, Math.min(codeLines.length - 1, line - 1));
  const snippetStart = Math.max(0, idx - 1);
  const snippetEnd = Math.min(codeLines.length - 1, idx + 1);
  const sourceSnippet = codeLines
    .slice(snippetStart, snippetEnd + 1)
    .map((l, i) => `${snippetStart + i + 1}: ${l}`)
    .join('\n');

  return {
    exceptionClass,
    shortText,
    program: progName,
    line,
    sourceSnippet,
    stack,
  };
}

/**
 * Compiles and initializes a fresh @abaplint/runtime ABAP instance with all DDIC, stdlib,
 * global classes, and runtime overrides loaded.
 */
async function compileAndBootRuntime({ filename, transformedCode, bridge }) {
  const safeFilename = normalizeAbapFilename(filename);
  const { reg } = buildRegistry({
    activeFilename: safeFilename,
    activeCode: transformedCode,
  });

  const transpiler = new Transpiler({
    ignoreSyntaxCheck: true,
    addCommonJS: false,
    unknownTypes: 'runtimeError',
  });
  const transpiled = await transpiler.run(reg);

  const memConsole = new MemoryConsole();
  const abap = new ABAP({ console: memConsole });
  const baseDb = await getDbClient();
  const tracedDb = createTracedDbClient(baseDb, bridge);
  abap.context.databaseConnections['DEFAULT'] = tracedDb;

  // Provide global `abap` for @abaplint/runtime internal helpers that reference globalThis.abap
  globalThis.abap = abap;
  globalThis.__SAP_SANDBOX__ = bridge;

  const targetProgName = safeFilename.replace(/\.(prog|clas|intf)\.abap$/i, '').toUpperCase();
  const nonProgObjects = [];
  let targetProgObj = null;

  for (const obj of transpiled.objects) {
    if (obj.object.type === 'PROG' && obj.object.name.toUpperCase() === targetProgName) {
      targetProgObj = obj;
    } else if (obj.object.type !== 'PROG') {
      nonProgObjects.push(obj);
    }
  }

  const sortedDeps = topoSortTranspiledObjects(nonProgObjects);

  // Execute all DDIC, INTF, CLAS, FUGR definitions in one shared lexical scope so `extends` resolves cleanly
  const depsBundle = sortedDeps.map((o) => `// === ${o.filename} ===\n${o.chunk.getCode()}`).join('\n\n');
  const loadDepsFn = new AsyncFunction('abap', depsBundle);
  await loadDepsFn(abap);

  // Install runtime hooks AFTER stdlib classes/FMs are registered and BEFORE user program runs!
  installRuntimeOverrides(abap, bridge);

  bridge.abap = abap;
  bridge._memConsole = memConsole;

  return { abap, memConsole, targetProgObj, reg };
}

export function flushMemoryConsole(bridge) {
  if (!bridge._memConsole) return;
  const raw = bridge._memConsole.get();
  if (raw && raw.length > 0) {
    const trimmed = raw.replace(/\r?\n$/, '');
    if (trimmed.length > 0) {
      bridge.addConsoleLine(trimmed);
    }
    bridge._memConsole.clear();
  }
}

/**
 * Generates lexical `const <lowerName> = abap.Classes['<UPPER>']` bindings so
 * local classes inside a PROG can `extends cx_static_check` or other global classes.
 */
export function buildGlobalScopeBindings(abap) {
  const lines = [];
  const seen = new Set();
  for (const key of Object.keys(abap.Classes || {})) {
    const lower = key.toLowerCase();
    if (/^[a-z_][a-z0-9_]*$/.test(lower) && !seen.has(lower)) {
      seen.add(lower);
      lines.push(`const ${lower} = abap.Classes[${JSON.stringify(key)}];`);
    }
  }
  for (const key of Object.keys(abap.Interfaces || {})) {
    const lower = key.toLowerCase();
    if (/^[a-z_][a-z0-9_]*$/.test(lower) && !seen.has(lower)) {
      seen.add(lower);
      lines.push(`const ${lower} = abap.Interfaces[${JSON.stringify(key)}];`);
    }
  }
  return lines.join('\n');
}

export async function runAbapProgram({ filename, code, selection = {}, syUname = 'OMAR' }) {
  const t0 = performance.now();
  const safeFilename = normalizeAbapFilename(filename || 'z_playground.prog.abap');
  const bridge = new SandboxBridge({ filename: safeFilename, syUname, code });

  // 1. Parse selection screen & enforce OBLIGATORY fields
  const parsedSel = parseSelectionScreen(code);
  const obligatoryErrors = validateSelection(parsedSel, selection);
  if (obligatoryErrors.length > 0) {
    for (const e of obligatoryErrors) bridge.addMessage(e.type, e.text);
    bridge.haltedByError = true;
    return bridge.toResponsePayload(performance.now() - t0);
  }

  // 2. Preprocess ABAP for transpiler execution
  const { transformedCode, pboModules, paiModules } = preprocessProgramForExecution(
    code,
    parsedSel,
    selection
  );
  bridge.screenModules.pbo = pboModules;
  bridge.screenModules.pai = paiModules;

  try {
    const { abap, targetProgObj } = await compileAndBootRuntime({
      filename: safeFilename,
      transformedCode,
      bridge,
    });

    if (targetProgObj) {
      const bindings = buildGlobalScopeBindings(abap);
      const progCode = `${bindings}\n${targetProgObj.chunk.getCode()}`;
      const runProgFn = new AsyncFunction('abap', progCode);
      await runProgFn(abap);
    } else if (safeFilename.endsWith('.clas.abap') || safeFilename.endsWith('.intf.abap')) {
      bridge.addMessage('S', `Global object ${safeFilename} compiled successfully. Use a SE38 program to execute it.`);
    }

    flushMemoryConsole(bridge);
    storeSession(bridge);
  } catch (err) {
    flushMemoryConsole(bridge);
    if (err instanceof SapErrorMessageAbort) {
      // Expected SAP TYPE 'E' halt — message already recorded on bridge.messages
      storeSession(bridge);
    } else {
      bridge.dump = formatSt22Dump(err, safeFilename, code);
      bridge.addMessage('E', `ST22 Short Dump: ${bridge.dump.exceptionClass} - ${bridge.dump.shortText}`);
    }
  }

  return bridge.toResponsePayload(performance.now() - t0);
}

export async function handleInteractiveEvent({
  sessionId,
  gridId,
  event,
  rowIndex,
  columnName,
  ucomm,
  editedCells = [],
  selectedRows = [],
}) {
  const t0 = performance.now();
  const bridge = getSession(sessionId);
  if (!bridge || !bridge.abap) {
    return {
      ok: false,
      sessionId,
      console: [],
      messages: [{ type: 'E', text: 'Execution session expired. Please re-run the program (F8).' }],
      alvs: [],
      activePopupAlv: null,
      screenDepth: 0,
      forms: [],
      dump: null,
      sqlLog: [],
      timingMs: 0,
    };
  }

  const abap = bridge.abap;
  globalThis.abap = abap;
  globalThis.__SAP_SANDBOX__ = bridge;

  // Reset per-event transient messages/dump while keeping live ALVs & console
  bridge.messages = [];
  bridge.dump = null;
  bridge.haltedByError = false;
  bridge.inInteractiveEvent = true;

  const evtUpper = String(event || '').toUpperCase();
  const cmdUpper = String(ucomm || '').toUpperCase();
  const rowNum = Number(rowIndex) >= 1 ? Number(rowIndex) : 1;
  const colUpper = String(columnName || '').toUpperCase();

  try {
    // 1. Apply any UI-edited cells directly to the bound ABAP internal table first
    if (Array.isArray(editedCells) && editedCells.length > 0 && gridId) {
      bridge.applyEditedCells(gridId, editedCells);
    }

    // 1b. Sync UI-selected rows (SEL_MODE / BOX_FNAME / CL_SALV_SELECTIONS) BEFORE firing ABAP handler
    if (Array.isArray(selectedRows) && gridId) {
      bridge.applySelectedRows(gridId, selectedRows);
    }

    // 2. Set SY-UCOMM
    abap.builtin.sy.get().ucomm.set(cmdUpper || (evtUpper === 'DOUBLE_CLICK' ? '&IC1' : ''));

    // 3. Handle Back / F3 / Close Popup
    if (evtUpper === 'BACK' || ['BACK', 'F3', 'EXIT', 'CANCEL', 'CANC'].includes(cmdUpper)) {
      bridge.leaveScreen();
      bridge.inInteractiveEvent = false;
      return bridge.toResponsePayload(performance.now() - t0);
    }

    const binding = bridge.gridBindings.get(gridId) || [...bridge.gridBindings.values()][0];

    if (binding) {
      if (evtUpper === 'DOUBLE_CLICK') {
        if (binding.kind === 'GUI_GRID' && typeof binding.instance?.raise_double_click === 'function') {
          await binding.instance.raise_double_click({
            iv_row: abap.IntegerFactory.get(rowNum),
            iv_col: new abap.types.String().set(colUpper),
          });
        } else if (binding.kind === 'SALV' && typeof binding.eventsInstance?.raise_double_click === 'function') {
          await binding.eventsInstance.raise_double_click({
            iv_row: abap.IntegerFactory.get(rowNum),
            iv_column: new abap.types.String().set(colUpper),
          });
        } else if (binding.kind === 'REUSE' && binding.userCommandForm) {
          const ucFn = findAbapForm(abap, binding.userCommandForm);
          if (ucFn) {
            const rUcomm = new abap.types.Character(70).set('&IC1');
            const selfield = new abap.types.Structure({
              tabindex: new abap.types.Integer().set(rowNum),
              fieldname: new abap.types.Character(30).set(colUpper),
              value: new abap.types.Character(80).set(String(binding.gridPayload.rows?.[rowNum - 1]?.[colUpper] ?? '')),
              refresh: new abap.types.Character(1),
            });
            await ucFn({ r_ucomm: rUcomm, rs_selfield: selfield });
            if (String(unwrapAbapValue(selfield.get().refresh)) === 'X') {
              bridge.refreshBinding(gridId);
            }
          }
        }
      } else if (evtUpper === 'LINK_CLICK' || evtUpper === 'HOTSPOT_CLICK') {
        if (binding.kind === 'GUI_GRID' && typeof binding.instance?.raise_hotspot_click === 'function') {
          await binding.instance.raise_hotspot_click({
            iv_row: abap.IntegerFactory.get(rowNum),
            iv_col: new abap.types.String().set(colUpper),
          });
        } else if (binding.kind === 'SALV' && typeof binding.eventsInstance?.raise_link_click === 'function') {
          await binding.eventsInstance.raise_link_click({
            iv_row: abap.IntegerFactory.get(rowNum),
            iv_column: new abap.types.String().set(colUpper),
          });
        }
      } else if (evtUpper === 'DATA_CHANGED') {
        if (binding.kind === 'GUI_GRID' && typeof binding.instance?.check_changed_data === 'function') {
          await binding.instance.check_changed_data({});
        }
      } else if (evtUpper === 'USER_COMMAND' || evtUpper === 'ADDED_FUNCTION') {
        if (binding.kind === 'GUI_GRID' && typeof binding.instance?.raise_user_command === 'function') {
          await binding.instance.raise_user_command({
            iv_ucomm: new abap.types.String().set(cmdUpper),
          });
        } else if (binding.kind === 'SALV' && typeof binding.eventsInstance?.raise_added_function === 'function') {
          await binding.eventsInstance.raise_added_function({
            iv_ucomm: new abap.types.String().set(cmdUpper),
          });
        } else if (binding.kind === 'REUSE' && binding.userCommandForm) {
          const ucFn = findAbapForm(abap, binding.userCommandForm);
          if (ucFn) {
            const rUcomm = new abap.types.Character(70).set(cmdUpper);
            const selfield = new abap.types.Structure({
              tabindex: new abap.types.Integer().set(rowNum),
              fieldname: new abap.types.Character(30).set(colUpper),
              value: new abap.types.Character(80),
              refresh: new abap.types.Character(1),
            });
            await ucFn({ r_ucomm: rUcomm, rs_selfield: selfield });
            if (String(unwrapAbapValue(selfield.get().refresh)) === 'X') {
              bridge.refreshBinding(gridId);
            }
          }
        }

        // Also invoke any PAI module forms registered via MODULE ... INPUT
        for (const formName of bridge.screenModules.pai.values()) {
          const paiFn = findAbapForm(abap, formName);
          if (paiFn) {
            await paiFn({});
          }
        }
      }
    }

    // Refresh all bound grids in case ABAP handler mutated bound internal tables
    for (const gid of bridge.gridBindings.keys()) {
      bridge.refreshBinding(gid);
    }

    // Persist any Z-table mutations to disk
    saveZTablesToDisk();
    flushMemoryConsole(bridge);
  } catch (err) {
    flushMemoryConsole(bridge);
    if (!(err instanceof SapErrorMessageAbort)) {
      bridge.dump = formatSt22Dump(err, bridge.filename, bridge.code);
      bridge.addMessage('E', `ST22 Short Dump: ${bridge.dump.exceptionClass} - ${bridge.dump.shortText}`);
    }
  } finally {
    bridge.inInteractiveEvent = false;
  }

  return bridge.toResponsePayload(performance.now() - t0);
}

/**
 * Discovers all FOR TESTING classes and methods in the active ABAP file via @abaplint/core AST + regex fallback.
 */
function discoverUnitTestClasses(code) {
  const classes = [];
  const classRe = /CLASS\s+([a-zA-Z0-9_]+)\s+DEFINITION\b([\s\S]*?)ENDCLASS\s*\./gi;
  let cm;
  while ((cm = classRe.exec(code)) !== null) {
    const clsName = cm[1].toUpperCase();
    const body = cm[2];
    if (!/\bFOR\s+TESTING\b/i.test(body)) continue;

    const methods = [];
    const methRe = /\bMETHODS?\s*:?\s*([a-zA-Z0-9_]+)\b([^.]*)\./gi;
    // Also handle chained METHODS: m1 FOR TESTING, m2 FOR TESTING.
    const statements = body.split('.');
    for (const rawStmt of statements) {
      const stmt = rawStmt.replace(/".*$/gm, '').trim();
      if (!/^(?:CLASS-)?METHODS\b/i.test(stmt)) continue;
      const isChain = /^(?:CLASS-)?METHODS\s*:/i.test(stmt);
      const rest = stmt.replace(/^(?:CLASS-)?METHODS\s*:?\s*/i, '');
      const parts = isChain ? rest.split(',') : [rest];
      for (const p of parts) {
        const mm = p.trim().match(/^([a-zA-Z0-9_]+)\b([\s\S]*)$/i);
        if (!mm) continue;
        const mName = mm[1].toUpperCase();
        const mRest = mm[2] || '';
        if (/\bFOR\s+TESTING\b/i.test(mRest)) {
          methods.push(mName);
        }
      }
    }
    const hasSetup = /\bMETHODS\s*:?\s*[^.]*\bSETUP\b/i.test(body);
    const hasTeardown = /\bMETHODS\s*:?\s*[^.]*\bTEARDOWN\b/i.test(body);
    const hasClassSetup = /\bCLASS-METHODS\s*:?\s*[^.]*\bCLASS_SETUP\b/i.test(body);
    const hasClassTeardown = /\bCLASS-METHODS\s*:?\s*[^.]*\bCLASS_TEARDOWN\b/i.test(body);

    classes.push({
      className: clsName,
      methods,
      hasSetup,
      hasTeardown,
      hasClassSetup,
      hasClassTeardown,
    });
  }
  return classes;
}

export async function runUnitTests({ filename, code }) {
  const safeFilename = normalizeAbapFilename(filename || 'z_abap_unit.prog.abap');
  const testClasses = discoverUnitTestClasses(code);

  if (testClasses.length === 0) {
    return {
      ok: true,
      passed: 0,
      failed: 0,
      tests: [],
    };
  }

  const bridge = new SandboxBridge({ filename: safeFilename, syUname: 'OMAR', code });
  bridge.inUnitTest = true;

  // Strip START-OF-SELECTION body so unit test run only loads definitions + runs FOR TESTING methods
  const strippedForUnit = String(code || '').replace(
    /^\s*START-OF-SELECTION\s*\.[\s\S]*$/im,
    'START-OF-SELECTION.\n'
  );
  const { transformedCode } = preprocessProgramForExecution(strippedForUnit, null, {});

  const results = [];
  let passed = 0;
  let failed = 0;

  try {
    const { abap, targetProgObj } = await compileAndBootRuntime({
      filename: safeFilename,
      transformedCode,
      bridge,
    });

    // Execute program declarations/class definitions (START-OF-SELECTION is empty)
    if (targetProgObj) {
      const bindings = buildGlobalScopeBindings(abap);
      const runDefsFn = new AsyncFunction('abap', `${bindings}\n${targetProgObj.chunk.getCode()}`);
      await runDefsFn(abap);
    }

    const progKey = safeFilename.replace(/\.(prog|clas|intf)\.abap$/i, '').toUpperCase();

    for (const tc of testClasses) {
      const Cls =
        abap.Classes[`PROG-${progKey}-${tc.className}`] ||
        abap.Classes[tc.className];

      if (!Cls) {
        for (const m of tc.methods) {
          failed++;
          results.push({
            className: tc.className,
            methodName: m,
            status: 'FAIL',
            message: `Test class ${tc.className} was not registered in runtime`,
            durationMs: 0,
          });
        }
        continue;
      }

      if (tc.hasClassSetup && typeof Cls.class_setup === 'function') {
        await Cls.class_setup();
      }

      for (const m of tc.methods) {
        const mt0 = performance.now();
        try {
          const inst = await new Cls().constructor_();
          const invoke = (name) => {
            const lower = name.toLowerCase();
            if (inst.FRIENDS_ACCESS_INSTANCE && typeof inst.FRIENDS_ACCESS_INSTANCE[lower] === 'function') {
              return inst.FRIENDS_ACCESS_INSTANCE[lower]();
            }
            if (typeof inst[lower] === 'function') {
              return inst[lower]();
            }
            throw new Error(`Test method ${name} not found on ${tc.className}`);
          };

          if (tc.hasSetup) await invoke('setup');
          await invoke(m);
          if (tc.hasTeardown) await invoke('teardown');

          passed++;
          results.push({
            className: tc.className,
            methodName: m,
            status: 'PASS',
            durationMs: Number((performance.now() - mt0).toFixed(2)),
          });
        } catch (err) {
          failed++;
          if (err instanceof UnitTestAssertionError) {
            results.push({
              className: tc.className,
              methodName: m,
              status: 'FAIL',
              message: err.message,
              expected: err.expected,
              actual: err.actual,
              durationMs: Number((performance.now() - mt0).toFixed(2)),
            });
          } else {
            results.push({
              className: tc.className,
              methodName: m,
              status: 'FAIL',
              message: String(err?.message || err?.constructor?.INTERNAL_NAME || err),
              durationMs: Number((performance.now() - mt0).toFixed(2)),
            });
          }
        }
      }

      if (tc.hasClassTeardown && typeof Cls.class_teardown === 'function') {
        await Cls.class_teardown();
      }
    }
  } catch (err) {
    failed++;
    results.push({
      className: 'COMPILE',
      methodName: 'UNIT_RUNNER',
      status: 'FAIL',
      message: String(err?.message || err),
      durationMs: 0,
    });
  }

  return {
    ok: failed === 0,
    passed,
    failed,
    tests: results,
  };
}
