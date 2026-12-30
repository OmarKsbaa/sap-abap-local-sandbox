import crypto from 'crypto';
import path from 'path';
import { performance } from 'perf_hooks';
import { Transpiler } from '@abaplint/transpiler';
import { ABAP, MemoryConsole } from '@abaplint/runtime';
import { buildRegistry, normalizeAbapFilename } from './registry.mjs';
import { parseSelectionScreen, validateSelection } from './selscreen_parser.mjs';
import { getDbClient, createTracedDbClient, saveZTablesToDisk } from './db.mjs';
import { SandboxBridge, unwrapAbapValue, setAbapFieldValue } from './runtime_bridge.mjs';
import { installRuntimeOverrides, SapErrorMessageAbort } from './runtime_overrides.mjs';
import {
  preprocessProgramForExecution,
  topoSortTranspiledObjects,
  formatSt22Dump,
  flushMemoryConsole,
  buildGlobalScopeBindings,
  storeSession,
} from './runner.mjs';
import { instrumentTranspiledJs, shouldInstrumentObject } from './debugger_instrumenter.mjs';

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

const MAX_DEBUG_SESSIONS = 5;
const DEBUG_SESSION_TTL_MS = 15 * 60 * 1000;
const MAX_CHECKPOINTS_PER_RESUME = 50000;
const MAX_ITAB_PREVIEW_ROWS = 200;

const debugSessions = new Map();

class DebugStopAbort extends Error {
  constructor() {
    super('Debug session stopped by user.');
    this.name = 'DebugStopAbort';
  }
}

class DebugInfiniteLoopAbort extends Error {
  constructor(limit) {
    super(`Debugger safety guard triggered: exceeded ${limit} statements without pause (possible infinite loop).`);
    this.name = 'DebugInfiniteLoopAbort';
  }
}

function pruneDebugSessions() {
  const now = Date.now();
  for (const [id, sess] of debugSessions.entries()) {
    if (now - sess.lastTouchedAt > DEBUG_SESSION_TTL_MS) {
      sess.abortSilently();
      debugSessions.delete(id);
    }
  }
  while (debugSessions.size >= MAX_DEBUG_SESSIONS) {
    const oldestKey = debugSessions.keys().next().value;
    const oldest = debugSessions.get(oldestKey);
    if (oldest) oldest.abortSilently();
    debugSessions.delete(oldestKey);
  }
}

function normalizeBreakpoints(breakpoints) {
  if (!Array.isArray(breakpoints)) return [];
  const out = [];
  for (const bp of breakpoints) {
    if (!bp) continue;
    const line = Number(bp.line);
    if (!Number.isInteger(line) || line < 1) continue;
    const file = bp.file ? path.basename(String(bp.file)).toLowerCase() : '';
    out.push({ file, line });
  }
  return out;
}

function normalizeWatchpoints(watchpoints, previousList = []) {
  if (!Array.isArray(watchpoints)) return [];
  const prevByKey = new Map();
  for (const p of previousList) {
    prevByKey.set(p.key, p);
  }
  const out = [];
  for (const wp of watchpoints) {
    if (!wp || !wp.variable) continue;
    if (wp.enabled === false) continue;
    const variable = String(wp.variable).trim().toUpperCase();
    if (!variable) continue;
    const operator = String(wp.operator || 'CHANGED').trim().toUpperCase();
    const rawValue = wp.value !== undefined && wp.value !== null ? String(wp.value) : '';
    const key = `${variable}|${operator}|${rawValue}`;
    const prev = prevByKey.get(key);
    out.push({
      key,
      variable,
      operator,
      value: rawValue,
      initialized: prev ? prev.initialized : false,
      lastValue: prev ? prev.lastValue : undefined,
      wasMatched: prev ? prev.wasMatched : false,
      lastMatchedValue: prev ? prev.lastMatchedValue : undefined,
    });
  }
  return out;
}

function getAbapTypeName(val) {
  if (!val || typeof val !== 'object') return typeof val;
  if (typeof val.getQualifiedName === 'function') {
    const qn = val.getQualifiedName();
    if (qn) return String(qn).toUpperCase();
  }
  const ctorName = val.constructor?.name || '';
  if (ctorName === 'Integer') return 'I';
  if (ctorName === 'String') return 'STRING';
  if (ctorName === 'Character') {
    const len = typeof val.getLength === 'function' ? val.getLength() : '';
    return len ? `C(${len})` : 'C';
  }
  if (ctorName === 'Numc') {
    const len = typeof val.getLength === 'function' ? val.getLength() : '';
    return len ? `N(${len})` : 'N';
  }
  if (ctorName === 'Packed') return 'P';
  if (ctorName === 'Date') return 'D';
  if (ctorName === 'Time') return 'T';
  if (ctorName === 'Float') return 'F';
  if (ctorName === 'Table' || ctorName === 'HashedTable') return 'TABLE';
  if (ctorName === 'Structure') return 'STRUCTURE';
  if (ctorName === 'ABAPObject') return 'OREF';
  if (ctorName === 'FieldSymbol') return 'FIELD-SYMBOL';
  return ctorName.toUpperCase() || 'ANY';
}

function collectObjectAttributes(inst) {
  const attrs = [];
  if (!inst || typeof inst !== 'object') return attrs;
  const seen = new Set();

  // Instance object
  if (typeof inst === 'object' && inst.constructor && inst.constructor.ATTRIBUTES) {
    let ctor = inst.constructor;
    while (ctor && ctor.ATTRIBUTES) {
      for (const attrName of Object.keys(ctor.ATTRIBUTES)) {
        const upper = attrName.toUpperCase();
        if (seen.has(upper)) continue;
        seen.add(upper);
        const low = attrName.toLowerCase();
        const ref = inst[low] ?? inst.FRIENDS_ACCESS_INSTANCE?.[low] ?? ctor[low];
        if (ref !== undefined) {
          attrs.push({ name: upper, ref });
        }
      }
      ctor = Object.getPrototypeOf(ctor);
    }
    return attrs;
  }

  // Static class constructor (`this` inside `static async` method)
  if (typeof inst === 'function' && inst.ATTRIBUTES) {
    let ctor = inst;
    while (ctor && ctor.ATTRIBUTES) {
      for (const [attrName, meta] of Object.entries(ctor.ATTRIBUTES)) {
        const upper = attrName.toUpperCase();
        if (seen.has(upper)) continue;
        const low = attrName.toLowerCase();
        if (meta?.is_class === 'X' || ctor[low] !== undefined) {
          seen.add(upper);
          if (ctor[low] !== undefined) {
            attrs.push({ name: upper, ref: ctor[low] });
          }
        }
      }
      ctor = Object.getPrototypeOf(ctor);
    }
  }

  return attrs;
}

function serializeAbapVariable(name, rawVal, depth = 0) {
  if (rawVal === null || rawVal === undefined) {
    return {
      name,
      kind: 'scalar',
      typeName: 'ANY',
      value: '',
      editable: false,
    };
  }

  // FieldSymbol handling
  if (typeof rawVal.isAssigned === 'function' && typeof rawVal.getPointer === 'function') {
    if (!rawVal.isAssigned()) {
      return {
        name,
        kind: 'scalar',
        typeName: 'FIELD-SYMBOL',
        value: '<UNASSIGNED>',
        editable: false,
      };
    }
    return serializeAbapVariable(name, rawVal.getPointer(), depth);
  }

  // Internal Table
  if (typeof rawVal.array === 'function') {
    const arr = rawVal.array();
    const rowCount = arr.length;
    const previewSlice = arr.slice(0, MAX_ITAB_PREVIEW_ROWS);
    const rows = previewSlice.map((r) => {
      const unwrapped = unwrapAbapValue(r);
      if (unwrapped && typeof unwrapped === 'object' && !Array.isArray(unwrapped)) {
        return unwrapped;
      }
      return { VALUE: unwrapped };
    });

    let columns = [];
    if (rows.length > 0) {
      columns = Object.keys(rows[0]);
    } else if (typeof rawVal.getRowType === 'function') {
      const rt = rawVal.getRowType();
      if (rt && typeof rt.get === 'function') {
        const inner = rt.get();
        if (inner && typeof inner === 'object') {
          columns = Object.keys(inner).map((k) => k.toUpperCase());
        }
      }
    }

    return {
      name,
      kind: 'itab',
      typeName: getAbapTypeName(rawVal),
      value: `[${rowCount} ${rowCount === 1 ? 'row' : 'rows'}]`,
      editable: false,
      rowCount,
      columns,
      rows,
    };
  }

  // Object Reference (`ABAPObject`)
  if (rawVal.constructor?.name === 'ABAPObject') {
    const inst = typeof rawVal.get === 'function' ? rawVal.get() : null;
    if (!inst) {
      return {
        name,
        kind: 'oref',
        typeName: getAbapTypeName(rawVal),
        value: 'INITIAL',
        editable: false,
        fields: [],
      };
    }
    const clsInternal = inst.constructor?.INTERNAL_NAME || getAbapTypeName(rawVal);
    const shortCls = String(clsInternal).split('-').pop();
    const fields =
      depth < 1
        ? collectObjectAttributes(inst).map((a) => serializeAbapVariable(a.name, a.ref, depth + 1))
        : [];
    return {
      name,
      kind: 'oref',
      typeName: shortCls,
      value: `{${shortCls} #${inst.INTERNAL_ID ?? 0}}`,
      editable: false,
      fields,
    };
  }

  // DataReference
  if (rawVal.constructor?.name === 'DataReference') {
    const target = typeof rawVal.getPointer === 'function' ? rawVal.getPointer() : null;
    if (!target) {
      return {
        name,
        kind: 'oref',
        typeName: 'DATA_REF',
        value: 'INITIAL',
        editable: false,
      };
    }
    return serializeAbapVariable(name, target, depth + 1);
  }

  // Structure vs Scalar
  if (typeof rawVal.get === 'function') {
    const inner = rawVal.get();
    if (inner && typeof inner === 'object' && !(inner instanceof Date)) {
      if (inner.INTERNAL_ID !== undefined || inner.me !== undefined) {
        const clsName = inner.constructor?.INTERNAL_NAME || 'OBJECT';
        return {
          name,
          kind: 'oref',
          typeName: String(clsName).split('-').pop(),
          value: `{${String(clsName).split('-').pop()} #${inner.INTERNAL_ID ?? 0}}`,
          editable: false,
        };
      }
      const fields = [];
      const previewParts = [];
      for (const [k, v] of Object.entries(inner)) {
        const fieldUpper = k.toUpperCase();
        const fSer = depth < 2 ? serializeAbapVariable(fieldUpper, v, depth + 1) : {
          name: fieldUpper,
          kind: 'scalar',
          typeName: getAbapTypeName(v),
          value: unwrapAbapValue(v),
          editable: typeof v?.set === 'function',
        };
        fields.push(fSer);
        if (previewParts.length < 4) {
          previewParts.push(`${fieldUpper}=${fSer.value}`);
        }
      }
      return {
        name,
        kind: 'structure',
        typeName: getAbapTypeName(rawVal),
        value: `{ ${previewParts.join(', ')}${fields.length > 4 ? ', ...' : ''} }`,
        editable: false,
        fields,
      };
    }

    const val = typeof inner === 'string' ? inner.trimEnd() : inner;
    return {
      name,
      kind: 'scalar',
      typeName: getAbapTypeName(rawVal),
      value: val ?? '',
      editable: typeof rawVal.set === 'function',
    };
  }

  return {
    name,
    kind: 'scalar',
    typeName: typeof rawVal,
    value: String(rawVal),
    editable: false,
  };
}

function unquoteWatchpointValue(str) {
  const trimmed = String(str ?? '').trim();
  if (/^'(.*)'$/.test(trimmed)) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (/^"(.*)"$/.test(trimmed)) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function compareWatchpointValues(actual, operator, expectedRaw) {
  const op = operator.toUpperCase();
  const expectedStr = unquoteWatchpointValue(expectedRaw);
  const actualStr = actual === null || actual === undefined ? '' : String(actual).trim();

  const actualNum = Number(actualStr);
  const expectedNum = Number(expectedStr);
  const bothNumeric =
    actualStr !== '' &&
    expectedStr !== '' &&
    !Number.isNaN(actualNum) &&
    !Number.isNaN(expectedNum);

  const lhs = bothNumeric ? actualNum : actualStr;
  const rhs = bothNumeric ? expectedNum : expectedStr;

  switch (op) {
    case '=':
    case '==':
    case 'EQ':
      return lhs === rhs;
    case '<>':
    case '!=':
    case 'NE':
      return lhs !== rhs;
    case '>':
    case 'GT':
      return lhs > rhs;
    case '<':
    case 'LT':
      return lhs < rhs;
    case '>=':
    case 'GE':
      return lhs >= rhs;
    case '<=':
    case 'LE':
      return lhs <= rhs;
    default:
      return false;
  }
}

class DebugSession {
  constructor({ filename, code, selection, syUname, breakpoints, watchpoints, stopOnEntry }) {
    this.id = 'dbg_' + crypto.randomBytes(6).toString('hex');
    this.filename = normalizeAbapFilename(filename || 'z_playground.prog.abap');
    this.code = String(code || '');
    this.selection = selection || {};
    this.syUname = String(syUname || 'OMAR').toUpperCase();

    this.breakpoints = normalizeBreakpoints(breakpoints);
    this.watchpoints = normalizeWatchpoints(watchpoints);
    this.mode = stopOnEntry ? 'ENTRY' : 'CONTINUE';
    this.targetDepth = 0;

    this.frames = [
      {
        frame: 'START-OF-SELECTION',
        file: this.filename,
        line: 1,
        depth: 0,
      },
    ];

    this.abap = null;
    this.bridge = null;
    this.t0 = performance.now();

    this.status = 'RUNNING'; // RUNNING | PAUSED | FINISHED | DUMP | ERROR
    this.aborted = false;
    this.checkpointsSinceResume = 0;

    this.pausedContext = null;
    this.lastStopReason = 'ENTRY';
    this.lastWatchpointHit = null;

    this._pendingStopResolve = null;
    this._resumeResolve = null;
    this._resumeReject = null;
    this.lastTouchedAt = Date.now();
  }

  touch() {
    this.lastTouchedAt = Date.now();
  }

  currentDepth() {
    return Math.max(0, this.frames.length - 1);
  }

  waitForNextStop() {
    return new Promise((resolve) => {
      this._pendingStopResolve = resolve;
    });
  }

  notifyStop(payload) {
    if (this._pendingStopResolve) {
      const fn = this._pendingStopResolve;
      this._pendingStopResolve = null;
      fn(payload);
    }
  }

  abortSilently() {
    this.aborted = true;
    if (this._resumeResolve) {
      const r = this._resumeResolve;
      this._resumeResolve = null;
      this._resumeReject = null;
      r();
    }
  }

  pushFrame(frameName, file, line) {
    const token = {
      frame: String(frameName || 'METHOD'),
      file: path.basename(String(file || this.filename)).toLowerCase(),
      line: Number(line) || 1,
      depth: this.frames.length,
    };
    this.frames.push(token);
    return token;
  }

  popFrame(token) {
    if (this.frames.length <= 1) return;
    if (token) {
      const idx = this.frames.lastIndexOf(token);
      if (idx > 0) {
        this.frames.splice(idx);
        return;
      }
    }
    this.frames.pop();
  }

  readSyFields() {
    const sy = this.abap?.builtin?.sy?.get?.();
    if (!sy) {
      return {
        subrc: 0,
        tabix: 0,
        index: 0,
        dbcnt: 0,
        datum: '',
        uname: this.syUname,
        ucomm: '',
        langu: 'E',
      };
    }
    return {
      subrc: Number(unwrapAbapValue(sy.subrc) || 0),
      tabix: Number(unwrapAbapValue(sy.tabix) || 0),
      index: Number(unwrapAbapValue(sy.index) || 0),
      dbcnt: Number(unwrapAbapValue(sy.dbcnt) || 0),
      datum: String(unwrapAbapValue(sy.datum) || ''),
      uname: String(unwrapAbapValue(sy.uname) || this.syUname),
      ucomm: sy.ucomm ? String(unwrapAbapValue(sy.ucomm) || '') : '',
      langu: String(unwrapAbapValue(sy.langu) || 'E'),
    };
  }

  /**
   * Resolves a variable reference (supports SY-*, local vars, ME->attr, struct-field, <fs>-field).
   */
  resolveVariableRef(exprName, ctx) {
    const expr = String(exprName || '').trim().toUpperCase();
    if (!expr) return null;

    // 1. SY-* system fields
    if (expr.startsWith('SY-')) {
      const fieldLow = expr.slice(3).toLowerCase();
      const sy = this.abap?.builtin?.sy?.get?.();
      if (sy && sy[fieldLow]) {
        return sy[fieldLow];
      }
      return null;
    }

    // 2. Gather locals + object attributes
    const locals = typeof ctx?.getLocals === 'function' ? ctx.getLocals() : {};
    const attrMap = new Map();
    if (ctx?.self) {
      for (const a of collectObjectAttributes(ctx.self)) {
        attrMap.set(a.name, a.ref);
        attrMap.set(`ME->${a.name}`, a.ref);
      }
    }

    // Direct match first (e.g., `LV_TOTAL`, `<FS_R>`, `ME->MV_FACTOR`, `MV_FACTOR`)
    if (Object.prototype.hasOwnProperty.call(locals, expr)) {
      return locals[expr];
    }
    if (attrMap.has(expr)) {
      return attrMap.get(expr);
    }

    // 3. Path resolution for `ME->MS_HEAD-BELNR` or `LS_SPFLI-CARRID` or `<FS_R>-ID`
    let target = null;
    let remainingPath = '';

    if (expr.startsWith('ME->')) {
      const afterMe = expr.slice(4);
      const dashIdx = afterMe.indexOf('-');
      if (dashIdx > 0) {
        const attrKey = afterMe.slice(0, dashIdx);
        target = attrMap.get(attrKey) || null;
        remainingPath = afterMe.slice(dashIdx + 1);
      }
    } else if (expr.includes('-')) {
      const dashIdx = expr.indexOf('-');
      const rootName = expr.slice(0, dashIdx);
      remainingPath = expr.slice(dashIdx + 1);
      if (Object.prototype.hasOwnProperty.call(locals, rootName)) {
        target = locals[rootName];
      } else if (attrMap.has(rootName)) {
        target = attrMap.get(rootName);
      }
    }

    if (!target || !remainingPath) return null;

    // Dereference FieldSymbol if needed
    if (typeof target.isAssigned === 'function' && typeof target.getPointer === 'function') {
      if (!target.isAssigned()) return null;
      target = target.getPointer();
    }

    const segments = remainingPath.split('-').filter(Boolean);
    for (const seg of segments) {
      if (!target) return null;
      if (typeof target.isAssigned === 'function' && typeof target.getPointer === 'function') {
        if (!target.isAssigned()) return null;
        target = target.getPointer();
      }
      if (typeof target.get !== 'function') return null;
      const inner = target.get();
      if (!inner || typeof inner !== 'object') return null;
      const segLow = seg.toLowerCase();
      const matchedKey = Object.keys(inner).find((k) => k.toLowerCase() === segLow);
      if (!matchedKey) return null;
      target = inner[matchedKey];
    }

    return target;
  }

  evaluateWatchpoints(ctx) {
    let hitLabel = null;

    for (const wp of this.watchpoints) {
      const ref = this.resolveVariableRef(wp.variable, ctx);
      if (!ref) continue;

      const unwrapped = unwrapAbapValue(ref);
      const serialized =
        unwrapped && typeof unwrapped === 'object' ? JSON.stringify(unwrapped) : String(unwrapped ?? '');

      if (wp.operator === 'CHANGED') {
        if (!wp.initialized) {
          wp.initialized = true;
          wp.lastValue = serialized;
        } else if (serialized !== wp.lastValue) {
          const prevVal = wp.lastValue;
          wp.lastValue = serialized;
          if (!hitLabel) {
            hitLabel = `${wp.variable} CHANGED (${prevVal} -> ${serialized})`;
          }
        }
      } else {
        const matched = compareWatchpointValues(unwrapped, wp.operator, wp.value);
        if (matched) {
          if (!wp.wasMatched || serialized !== wp.lastMatchedValue) {
            wp.wasMatched = true;
            wp.lastMatchedValue = serialized;
            if (!hitLabel) {
              hitLabel = `${wp.variable} ${wp.operator} ${wp.value}`;
            }
          }
        } else {
          wp.wasMatched = false;
          wp.lastMatchedValue = undefined;
        }
        wp.initialized = true;
        wp.lastValue = serialized;
      }
    }

    return hitLabel;
  }

  matchesBreakpoint(file, line) {
    if (this.breakpoints.length === 0) return false;
    const fLow = path.basename(String(file || '')).toLowerCase();
    for (const bp of this.breakpoints) {
      if (bp.line !== line) continue;
      if (!bp.file || bp.file === fLow) {
        return true;
      }
    }
    return false;
  }

  buildSnapshot(stopReason, watchpointHit = null) {
    const ctx = this.pausedContext;
    if (this.bridge) {
      flushMemoryConsole(this.bridge);
    }

    const topFrame = this.frames[this.frames.length - 1] || {
      frame: 'START-OF-SELECTION',
      file: this.filename,
      line: 1,
    };

    const variables = [];
    const seen = new Set();

    // 1. Local & visible scope variables
    const locals = typeof ctx?.getLocals === 'function' ? ctx.getLocals() : {};
    for (const [varName, rawVal] of Object.entries(locals)) {
      if (seen.has(varName)) continue;
      seen.add(varName);
      variables.push(serializeAbapVariable(varName, rawVal));
    }

    // 2. Object instance/static attributes when inside a class method
    if (ctx?.self) {
      const isStaticCtor = typeof ctx.self === 'function';
      for (const attr of collectObjectAttributes(ctx.self)) {
        const displayName = isStaticCtor ? attr.name : `ME->${attr.name}`;
        if (seen.has(displayName)) continue;
        seen.add(displayName);
        variables.push(serializeAbapVariable(displayName, attr.ref));
      }
    }

    // Stack ordered active frame first (index 0 = current frame, last = root START-OF-SELECTION)
    const stack = [...this.frames]
      .reverse()
      .map((f) => ({ frame: f.frame, file: f.file, line: f.line }));

    return {
      file: topFrame.file,
      line: topFrame.line,
      frame: topFrame.frame,
      stopReason: stopReason || this.lastStopReason,
      watchpointHit: watchpointHit || null,
      stack,
      sy: this.readSyFields(),
      variables,
      console: this.bridge ? [...this.bridge.console] : [],
      sqlLog: this.bridge ? [...this.bridge.sqlLog] : [],
    };
  }

  async checkpoint(ctx) {
    if (this.aborted) {
      throw new DebugStopAbort();
    }

    // Keep global pointers bound to this active session
    globalThis.__SAP_DBG__ = this;
    if (this.abap) globalThis.abap = this.abap;
    if (this.bridge) globalThis.__SAP_SANDBOX__ = this.bridge;

    this.checkpointsSinceResume += 1;
    if (this.checkpointsSinceResume > MAX_CHECKPOINTS_PER_RESUME) {
      throw new DebugInfiniteLoopAbort(MAX_CHECKPOINTS_PER_RESUME);
    }

    // Update top stack frame location
    const topFrame = this.frames[this.frames.length - 1];
    if (topFrame) {
      topFrame.file = path.basename(String(ctx.file || this.filename)).toLowerCase();
      topFrame.line = Number(ctx.line) || topFrame.line;
      if (this.frames.length === 1 && ctx.frame) {
        topFrame.frame = ctx.frame;
      }
    }

    const depth = this.currentDepth();
    const watchpointHit = this.evaluateWatchpoints(ctx);

    let shouldStop = false;
    let stopReason = 'STEP';

    if (ctx.forceBreak) {
      shouldStop = true;
      stopReason = 'BREAK_POINT_STMT';
    } else if (this.mode === 'ENTRY') {
      shouldStop = true;
      stopReason = 'ENTRY';
    } else if (watchpointHit) {
      shouldStop = true;
      stopReason = 'WATCHPOINT';
    } else if (this.matchesBreakpoint(ctx.file, ctx.line)) {
      shouldStop = true;
      stopReason = 'BREAKPOINT';
    } else if (this.mode === 'STEP_INTO') {
      shouldStop = true;
      stopReason = 'STEP';
    } else if (this.mode === 'STEP_OVER' && depth <= this.targetDepth) {
      shouldStop = true;
      stopReason = 'STEP';
    } else if (this.mode === 'STEP_OUT' && depth < this.targetDepth) {
      shouldStop = true;
      stopReason = 'STEP';
    }

    if (!shouldStop) {
      return;
    }

    this.touch();
    this.status = 'PAUSED';
    this.pausedContext = ctx;
    this.lastStopReason = stopReason;
    this.lastWatchpointHit = watchpointHit;
    this.checkpointsSinceResume = 0;

    const snapshot = this.buildSnapshot(stopReason, watchpointHit);
    this.notifyStop({
      ok: true,
      debugSessionId: this.id,
      status: 'PAUSED',
      state: snapshot,
    });

    await new Promise((resolve, reject) => {
      this._resumeResolve = resolve;
      this._resumeReject = reject;
    });

    this.pausedContext = null;
    this.status = 'RUNNING';
    if (this.aborted) {
      throw new DebugStopAbort();
    }
  }

  async runExecution() {
    const safeFilename = this.filename;
    const bridge = new SandboxBridge({
      filename: safeFilename,
      syUname: this.syUname,
      code: this.code,
    });
    this.bridge = bridge;

    // 1. Validate OBLIGATORY selection screen fields
    const parsedSel = parseSelectionScreen(this.code);
    const obligatoryErrors = validateSelection(parsedSel, this.selection);
    if (obligatoryErrors.length > 0) {
      for (const e of obligatoryErrors) bridge.addMessage(e.type, e.text);
      bridge.haltedByError = true;
      this.status = 'FINISHED';
      debugSessions.delete(this.id);
      this.notifyStop({
        ok: false,
        debugSessionId: this.id,
        status: 'FINISHED',
        result: bridge.toResponsePayload(performance.now() - this.t0),
      });
      return;
    }

    // 2. Preprocess ABAP with exact line mapping back to user's original editor lines
    const { transformedCode, pboModules, paiModules, mapLineToOriginal } =
      preprocessProgramForExecution(this.code, parsedSel, this.selection);
    bridge.screenModules.pbo = pboModules;
    bridge.screenModules.pai = paiModules;

    try {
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

      this.abap = abap;
      bridge.abap = abap;
      bridge._memConsole = memConsole;

      globalThis.abap = abap;
      globalThis.__SAP_SANDBOX__ = bridge;
      globalThis.__SAP_DBG__ = this;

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

      // Build deps bundle, instrumenting user global classes (`ZCL_*` / `ZCX_*`)
      const depsParts = [];
      for (const o of sortedDeps) {
        let jsCode = o.chunk.getCode();
        if (shouldInstrumentObject(o, targetProgName)) {
          const abapFile = `${o.object.name.toLowerCase()}.clas.abap`;
          const mapStr = typeof o.chunk.getMap === 'function' ? o.chunk.getMap(o.filename) : null;
          jsCode = instrumentTranspiledJs({
            jsCode,
            sourceMapJson: mapStr,
            abapFilename: abapFile,
          });
        }
        depsParts.push(`// === ${o.filename} ===\n${jsCode}`);
      }

      const loadDepsFn = new AsyncFunction('abap', depsParts.join('\n\n'));
      await loadDepsFn(abap);

      // Install runtime overrides BEFORE user program executes
      installRuntimeOverrides(abap, bridge);

      if (targetProgObj) {
        const rawProgJs = targetProgObj.chunk.getCode();
        const mapStr =
          typeof targetProgObj.chunk.getMap === 'function'
            ? targetProgObj.chunk.getMap(targetProgObj.filename)
            : null;
        const instrumentedProgJs = instrumentTranspiledJs({
          jsCode: rawProgJs,
          sourceMapJson: mapStr,
          abapFilename: safeFilename,
          originalAbapCode: this.code,
          lineMapper: mapLineToOriginal,
        });

        const bindings = buildGlobalScopeBindings(abap);
        const runProgFn = new AsyncFunction('abap', `${bindings}\n${instrumentedProgJs}`);
        await runProgFn(abap);
      } else if (safeFilename.endsWith('.clas.abap') || safeFilename.endsWith('.intf.abap')) {
        bridge.addMessage(
          'S',
          `Global object ${safeFilename} compiled successfully. Debug it by running an SE38 program that calls it.`
        );
      }

      flushMemoryConsole(bridge);
      saveZTablesToDisk();
      storeSession(bridge);

      this.status = 'FINISHED';
      debugSessions.delete(this.id);
      if (globalThis.__SAP_DBG__ === this) globalThis.__SAP_DBG__ = null;

      const result = bridge.toResponsePayload(performance.now() - this.t0);
      this.notifyStop({
        ok: result.ok,
        debugSessionId: this.id,
        status: 'FINISHED',
        result,
      });
    } catch (err) {
      flushMemoryConsole(bridge);
      if (globalThis.__SAP_DBG__ === this) globalThis.__SAP_DBG__ = null;
      debugSessions.delete(this.id);

      if (err instanceof DebugStopAbort) {
        this.status = 'FINISHED';
        this.notifyStop({
          ok: true,
          debugSessionId: this.id,
          status: 'FINISHED',
          result: bridge.toResponsePayload(performance.now() - this.t0),
        });
        return;
      }

      if (err instanceof DebugInfiniteLoopAbort) {
        this.status = 'ERROR';
        bridge.addMessage('E', err.message);
        bridge.haltedByError = true;
        this.notifyStop({
          ok: false,
          debugSessionId: this.id,
          status: 'ERROR',
          error: err.message,
          result: bridge.toResponsePayload(performance.now() - this.t0),
        });
        return;
      }

      if (err instanceof SapErrorMessageAbort) {
        storeSession(bridge);
        this.status = 'FINISHED';
        const result = bridge.toResponsePayload(performance.now() - this.t0);
        this.notifyStop({
          ok: result.ok,
          debugSessionId: this.id,
          status: 'FINISHED',
          result,
        });
        return;
      }

      // Real ST22 runtime short dump
      bridge.dump = formatSt22Dump(err, safeFilename, this.code);
      // Enrich dump line from active debugger stack frame if transpiler didn't attach INTERNAL_LINE
      const activeFrame = this.frames[this.frames.length - 1];
      if (activeFrame && activeFrame.line > 0 && (!err?.EXTRA_CX?.INTERNAL_LINE)) {
        bridge.dump.line = activeFrame.line;
      }
      bridge.addMessage('E', `ST22 Short Dump: ${bridge.dump.exceptionClass} - ${bridge.dump.shortText}`);
      this.status = 'DUMP';

      const result = bridge.toResponsePayload(performance.now() - this.t0);
      this.notifyStop({
        ok: false,
        debugSessionId: this.id,
        status: 'DUMP',
        result,
      });
    }
  }
}

export async function startDebugSession({
  filename,
  code,
  selection = {},
  syUname = 'OMAR',
  breakpoints = [],
  watchpoints = [],
  stopOnEntry = true,
} = {}) {
  pruneDebugSessions();

  const session = new DebugSession({
    filename,
    code,
    selection,
    syUname,
    breakpoints,
    watchpoints,
    stopOnEntry: Boolean(stopOnEntry),
  });

  debugSessions.set(session.id, session);
  const stopPromise = session.waitForNextStop();

  // Launch execution in background; resolves stopPromise on first pause, finish, or dump
  session.runExecution();

  return await stopPromise;
}

export async function stepDebugSession({
  debugSessionId,
  action = 'step_into',
  breakpoints,
  watchpoints,
} = {}) {
  const session = debugSessions.get(debugSessionId);
  if (!session) {
    return {
      ok: false,
      debugSessionId: debugSessionId || '',
      status: 'ERROR',
      error: 'Debug session not found or already terminated.',
    };
  }

  if (session.status !== 'PAUSED' || !session._resumeResolve) {
    return {
      ok: false,
      debugSessionId: session.id,
      status: 'ERROR',
      error: `Debug session is not paused (current status: ${session.status}).`,
    };
  }

  session.touch();

  if (Array.isArray(breakpoints)) {
    session.breakpoints = normalizeBreakpoints(breakpoints);
  }
  if (Array.isArray(watchpoints)) {
    session.watchpoints = normalizeWatchpoints(watchpoints, session.watchpoints);
  }

  const act = String(action || 'step_into').toLowerCase();
  if (act === 'step_into' || act === 'f5') {
    session.mode = 'STEP_INTO';
  } else if (act === 'step_over' || act === 'f6') {
    session.mode = 'STEP_OVER';
    session.targetDepth = session.currentDepth();
  } else if (act === 'step_out' || act === 'f7') {
    session.mode = 'STEP_OUT';
    session.targetDepth = session.currentDepth();
  } else if (act === 'continue' || act === 'f8') {
    session.mode = 'CONTINUE';
  } else {
    return {
      ok: false,
      debugSessionId: session.id,
      status: 'ERROR',
      error: `Unknown debug action: ${action}`,
    };
  }

  const stopPromise = session.waitForNextStop();
  const resume = session._resumeResolve;
  session._resumeResolve = null;
  session._resumeReject = null;
  resume();

  return await stopPromise;
}

export function setDebugVariable({ debugSessionId, name, value } = {}) {
  const session = debugSessions.get(debugSessionId);
  if (!session) {
    return {
      ok: false,
      error: 'Debug session not found or already terminated.',
    };
  }
  if (session.status !== 'PAUSED' || !session.pausedContext) {
    return {
      ok: false,
      error: 'Variables can only be edited while the debugger is paused.',
    };
  }

  session.touch();
  const targetRef = session.resolveVariableRef(name, session.pausedContext);
  if (!targetRef) {
    return {
      ok: false,
      error: `Variable "${name}" not found in current scope.`,
    };
  }

  // Dereference FieldSymbol if assigned
  let writable = targetRef;
  if (typeof writable.isAssigned === 'function' && typeof writable.getPointer === 'function') {
    if (!writable.isAssigned()) {
      return { ok: false, error: `Field symbol "${name}" is not assigned.` };
    }
    writable = writable.getPointer();
  }

  if (typeof writable.set !== 'function' || typeof writable.array === 'function') {
    return {
      ok: false,
      error: `Variable "${name}" is not directly editable. Edit individual scalar fields instead.`,
    };
  }

  try {
    setAbapFieldValue(writable, value);
  } catch (err) {
    return {
      ok: false,
      error: `Failed to set "${name}": ${err.message}`,
    };
  }

  const state = session.buildSnapshot(session.lastStopReason, session.lastWatchpointHit);
  return {
    ok: true,
    state,
  };
}

export function stopDebugSession({ debugSessionId } = {}) {
  const session = debugSessions.get(debugSessionId);
  if (session) {
    session.abortSilently();
    debugSessions.delete(debugSessionId);
    if (globalThis.__SAP_DBG__ === session) {
      globalThis.__SAP_DBG__ = null;
    }
  }
  return { ok: true };
}
