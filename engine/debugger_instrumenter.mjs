import path from 'path';

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_MAP = new Map();
for (let i = 0; i < B64_CHARS.length; i++) {
  B64_MAP.set(B64_CHARS[i], i);
}

function decodeVLQ(segment) {
  const values = [];
  let shift = 0;
  let result = 0;
  for (let i = 0; i < segment.length; i++) {
    const digit = B64_MAP.get(segment[i]);
    if (digit === undefined) continue;
    const continuation = digit & 32;
    result += (digit & 31) << shift;
    if (continuation) {
      shift += 5;
    } else {
      const isNeg = (result & 1) === 1;
      const val = result >> 1;
      values.push(isNeg ? -val : val);
      result = 0;
      shift = 0;
    }
  }
  return values;
}

/**
 * Decodes a Source Map v3 JSON string into a 1-based array mapping
 * generated JS line number -> first mapped 1-based ABAP line number (or null).
 */
export function decodeSourceMapLines(mapJsonStr) {
  const lineMap = [null]; // 1-based
  if (!mapJsonStr) return lineMap;
  let parsed;
  try {
    parsed = typeof mapJsonStr === 'string' ? JSON.parse(mapJsonStr) : mapJsonStr;
  } catch {
    return lineMap;
  }
  if (!parsed || typeof parsed.mappings !== 'string') return lineMap;

  const groups = parsed.mappings.split(';');
  let srcLine = 0;
  let srcCol = 0;
  let srcFile = 0;

  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    let firstMapped = null;
    if (group) {
      const segs = group.split(',');
      for (const seg of segs) {
        if (!seg) continue;
        const decoded = decodeVLQ(seg);
        if (decoded.length >= 4) {
          srcFile += decoded[1];
          srcLine += decoded[2];
          srcCol += decoded[3];
          if (firstMapped === null) {
            firstMapped = srcLine + 1;
          }
        }
      }
    }
    lineMap.push(firstMapped);
  }
  return lineMap;
}

/**
 * Builds a 1-based array mapping original ABAP line -> enclosing top-level event block name
 * (INITIALIZATION, AT SELECTION-SCREEN, START-OF-SELECTION, END-OF-SELECTION).
 */
export function buildEventBlockMap(originalAbapCode) {
  const lines = String(originalAbapCode || '').split(/\r?\n/);
  const map = [null];
  let current = 'START-OF-SELECTION';
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^INITIALIZATION\b/i.test(trimmed)) {
      current = 'INITIALIZATION';
    } else if (/^AT\s+SELECTION-SCREEN\b/i.test(trimmed)) {
      current = 'AT SELECTION-SCREEN';
    } else if (/^START-OF-SELECTION\b/i.test(trimmed)) {
      current = 'START-OF-SELECTION';
    } else if (/^END-OF-SELECTION\b/i.test(trimmed)) {
      current = 'END-OF-SELECTION';
    }
    map.push(current);
  }
  return map;
}

/**
 * Scans a single JS line while properly skipping string literals, template literals,
 * regex-free comments, and returns structural deltas + whether block comment remains open.
 */
function scanJsLine(line, state) {
  let { inBlockComment } = state;
  let openBraces = 0;
  let closeBraces = 0;
  let braceDelta = 0;
  let parenDelta = 0;
  let bracketDelta = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let templateExprDepth = 0;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const next = line[i + 1];

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }

    if (inSingle) {
      if (ch === '\\') {
        i++;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }

    if (inDouble) {
      if (ch === '\\') {
        i++;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }

    if (inTemplate && templateExprDepth === 0) {
      if (ch === '\\') {
        i++;
      } else if (ch === '`') {
        inTemplate = false;
      } else if (ch === '$' && next === '{') {
        templateExprDepth = 1;
        i++;
      }
      continue;
    }

    // Outside strings/comments (or inside `${ ... }` of a template literal)
    if (ch === '/' && next === '/') {
      break; // single-line comment
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      continue;
    }

    if (inTemplate && templateExprDepth > 0) {
      if (ch === '{') {
        templateExprDepth++;
      } else if (ch === '}') {
        templateExprDepth--;
      }
      continue;
    }

    if (ch === '{') {
      openBraces++;
      braceDelta++;
    } else if (ch === '}') {
      closeBraces++;
      braceDelta--;
    } else if (ch === '(') {
      parenDelta++;
    } else if (ch === ')') {
      parenDelta--;
    } else if (ch === '[') {
      bracketDelta++;
    } else if (ch === ']') {
      bracketDelta--;
    }
  }

  return {
    openBraces,
    closeBraces,
    braceDelta,
    parenDelta,
    bracketDelta,
    inBlockComment,
  };
}

/**
 * Checks whether a JS identifier is an ABAP user variable (not a transpiler temp).
 */
function isTrackableAbapVar(name) {
  if (!name) return false;
  if (/^(?:unique\d+|indexBackup\d+|__dbg|\$t_|INPUT$)/i.test(name)) return false;
  return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name);
}

/**
 * Formats a JS variable name into its ABAP Debugger display name
 * (e.g. `fs_row_` -> `<ROW>`, `lv_total` -> `LV_TOTAL`).
 */
export function jsVarToAbapDisplayName(jsName) {
  const fsMatch = jsName.match(/^fs_(.+)_$/);
  if (fsMatch) {
    return `<${fsMatch[1].toUpperCase()}>`;
  }
  return jsName.toUpperCase();
}

/**
 * Extracts `let <varName>` declarations from a JS line.
 */
function extractDeclaredVars(trimmedLine) {
  const found = [];
  // Handle single or chained `let x = ...;` (including `let fs_x_ = ...;for await (...)`)
  const re = /(?:^|;)\s*let\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\b/g;
  let m;
  while ((m = re.exec(trimmedLine)) !== null) {
    if (isTrackableAbapVar(m[1])) {
      found.push(m[1]);
    }
  }
  return found;
}

/**
 * Returns true if the JS line is a non-executable declaration, parameter prologue,
 * or transpiler synthetic boilerplate line that should NOT receive a debug checkpoint.
 */
function isSkippableLine(trimmed) {
  if (!trimmed) return true;
  if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return true;
  if (trimmed.startsWith('}') || trimmed.startsWith('else') || trimmed.startsWith('catch') || trimmed.startsWith('finally')) return true;
  if (/^(?:class|function|async\s+function)\b/.test(trimmed)) return true;
  if (/^abap\.(?:Classes|Forms|Interfaces)\[/.test(trimmed)) return true;
  if (/^static\s+/.test(trimmed) || /^#[a-zA-Z0-9_]+\s*;/.test(trimmed)) return true;
  if (/^return\s+this\s*;?$/.test(trimmed)) return true;
  if (/^const\s+(?:indexBackup|unique)\d+\s*=/.test(trimmed)) return true;
  if (/^abap\.builtin\.sy\.get\(\)\.index\.set\((?:indexBackup|unique)\d+/.test(trimmed)) return true;

  // Transpiler method parameter prologue boilerplate
  if (/^if\s*\(\s*\([a-zA-Z0-9_$]+\?\.getQualifiedName\s*===/.test(trimmed)) return true;
  if (/^if\s*\(\s*[a-zA-Z0-9_$]+\s*===\s*undefined\s*\)\s*\{\s*[a-zA-Z0-9_$]+\s*=/.test(trimmed)) return true;
  if (/^if\s*\(\s*INPUT\s*&&\s*INPUT\.[a-zA-Z0-9_$]+\s*\)\s*\{/.test(trimmed)) return true;

  // Pure variable/parameter declaration without an inline loop on the same line
  if (
    /^let\s+[a-zA-Z0-9_$]+\s*=\s*(?:new\s+abap\.types\.|abap\.types\.|\$t_|INPUT\b|\(\(\)\s*=>)/.test(trimmed) &&
    !/;\s*for\b/.test(trimmed)
  ) {
    return true;
  }

  return false;
}

/**
 * Checks whether an async method/function body starting at `openLineIdx` contains
 * at least one real mapped executable ABAP line before its closing brace.
 */
function findFunctionBodyInfo(lines, openLineIdx, jsLineToRawAbap, mapLine) {
  let depth = 0;
  let state = { inBlockComment: false };
  let firstMappedLine = null;
  let executableCount = 0;

  for (let i = openLineIdx; i < lines.length; i++) {
    const line = lines[i];
    const scan = scanJsLine(line, state);
    state.inBlockComment = scan.inBlockComment;

    if (i > openLineIdx && depth >= 1) {
      const trimmed = line.trim();
      const rawAbap = jsLineToRawAbap[i + 1] || null;
      const abapLine = rawAbap ? mapLine(rawAbap) : null;
      if (abapLine && !isSkippableLine(trimmed)) {
        if (firstMappedLine === null) firstMappedLine = abapLine;
        executableCount++;
      } else if (trimmed === 'debugger;') {
        if (firstMappedLine === null) firstMappedLine = abapLine || 1;
        executableCount++;
      }
    }

    depth += scan.braceDelta;
    if (i > openLineIdx && depth <= 0) {
      return { closeLineIdx: i, firstMappedLine, executableCount };
    }
  }
  return { closeLineIdx: -1, firstMappedLine, executableCount };
}

/**
 * Formats an ABAP method name from transpiler JS method name
 * (e.g., `zif_pay_demo$pay` -> `ZIF_PAY_DEMO~PAY`, `constructor_` -> `CONSTRUCTOR`).
 */
function formatMethodFrameName(className, jsMethodName) {
  const clsUpper = String(className || '').toUpperCase();
  if (jsMethodName === 'constructor_') {
    return `${clsUpper}=>CONSTRUCTOR`;
  }
  const methUpper = String(jsMethodName || '').replace(/\$/g, '~').toUpperCase();
  return `${clsUpper}=>${methUpper}`;
}

/**
 * Formats an ABAP FORM name (including preprocessed PBO/PAI module forms).
 */
function formatFormFrameName(jsFormName) {
  if (jsFormName.startsWith('__pbo_')) {
    return `PBO ${jsFormName.slice(6).toUpperCase()}`;
  }
  if (jsFormName.startsWith('__pai_')) {
    return `PAI ${jsFormName.slice(6).toUpperCase()}`;
  }
  return `FORM ${jsFormName.toUpperCase()}`;
}

/**
 * Builds the `getLocals` arrow function expression for a checkpoint using
 * currently visible ABAP variables in scope.
 */
function buildGetLocalsExpr(visibleVars) {
  if (visibleVars.length === 0) {
    return '() => ({})';
  }
  const parts = visibleVars.map((jsName) => {
    const abapName = jsVarToAbapDisplayName(jsName);
    return `try{_v[${JSON.stringify(abapName)}]=${jsName};}catch{}`;
  });
  return `() => {const _v={};${parts.join('')};return _v;}`;
}

/**
 * Builds a single `await globalThis.__SAP_DBG__?.checkpoint(...)` statement.
 */
function buildCheckpointStmt({ file, line, frame, forceBreak = false, hasSelf = false, visibleVars = [] }) {
  const localsExpr = buildGetLocalsExpr(visibleVars);
  const selfPart = hasSelf ? ',self:this' : '';
  const breakPart = forceBreak ? ',forceBreak:true' : '';
  return `await globalThis.__SAP_DBG__?.checkpoint({file:${JSON.stringify(file)},line:${line},frame:${JSON.stringify(frame)}${breakPart}${selfPart},getLocals:${localsExpr}});`;
}

/**
 * Determines whether a transpiled object should be instrumented for live debugging.
 * Instruments the active program and user global classes (`Z*`/`Y*` in workspace/global),
 * skipping internal `stdlib/*`, `ddic/*`, interfaces, and function groups.
 */
export function shouldInstrumentObject(obj, targetProgName) {
  if (!obj || !obj.object) return false;
  const type = String(obj.object.type || '').toUpperCase();
  const name = String(obj.object.name || '').toUpperCase();
  const fname = String(obj.filename || '').toLowerCase();

  if (fname.includes('/stdlib/') || fname.includes('/ddic/')) return false;
  if (type === 'PROG' && targetProgName && name === targetProgName.toUpperCase()) return true;
  if (type === 'CLAS') {
    if (fname.includes('/workspace/global/') || /^[ZY]/.test(name)) {
      return true;
    }
  }
  return false;
}

/**
 * Instruments `@abaplint/transpiler` JS output with live debug checkpoints and
 * call-stack `pushFrame`/`popFrame` guards while preserving exact 1-based ABAP line numbers.
 */
export function instrumentTranspiledJs({
  jsCode,
  sourceMapJson,
  abapFilename,
  originalAbapCode = '',
  lineMapper = null,
}) {
  const fileBase = path.basename(String(abapFilename || 'z_program.prog.abap')).toLowerCase();
  const lines = String(jsCode || '').split('\n');
  const jsLineToRawAbap = decodeSourceMapLines(sourceMapJson);
  const eventBlockMap = buildEventBlockMap(originalAbapCode);
  const mapLine = (rawLine) => {
    if (!rawLine || rawLine < 1) return null;
    if (typeof lineMapper === 'function') return lineMapper(rawLine);
    return rawLine;
  };

  // Scope stack tracks braces and lexical variable visibility
  const scopeStack = [
    {
      kind: 'top',
      frameName: 'START-OF-SELECTION',
      isAsync: true,
      hasSelf: false,
      className: null,
      vars: new Set(),
      braceDepth: 0,
      wrappedCloseIdx: -1,
      lastCheckpointedLine: -1,
    },
  ];

  // Track pending loop iteration re-entry checkpoint injection
  // { loopId, abapLine, file, frame, hasSelf, visibleVars, waitingHeaderSetup }
  const pendingLoopStack = [];
  let loopSeq = 0;

  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let scanState = { inBlockComment: false };

  const outLines = [];

  function currentScope() {
    return scopeStack[scopeStack.length - 1];
  }

  function currentFunctionScope() {
    for (let s = scopeStack.length - 1; s >= 0; s--) {
      const k = scopeStack[s].kind;
      if (k === 'async_fn' || k === 'sync_fn' || k === 'top') return scopeStack[s];
    }
    return scopeStack[0];
  }

  function currentClassScope() {
    for (let s = scopeStack.length - 1; s >= 0; s--) {
      if (scopeStack[s].kind === 'class') return scopeStack[s];
    }
    return null;
  }

  function canAwaitHere() {
    const cur = currentScope();
    if (cur.kind === 'class') return false;
    const fn = currentFunctionScope();
    return Boolean(fn && fn.isAsync);
  }

  function collectVisibleVars() {
    const fn = currentFunctionScope();
    const vars = [];
    const seen = new Set();

    // Include enclosing scopes from current function down to current block
    const startIdx = scopeStack.indexOf(fn);
    for (let s = Math.max(0, startIdx); s < scopeStack.length; s++) {
      for (const v of scopeStack[s].vars) {
        if (!seen.has(v)) {
          seen.add(v);
          vars.push(v);
        }
      }
    }

    // For FORMs in a program, top-level program variables declared so far are also accessible
    if (fn.kind === 'async_fn' && fn.isForm) {
      for (const v of scopeStack[0].vars) {
        if (!seen.has(v)) {
          seen.add(v);
          vars.push(v);
        }
      }
    }

    return vars;
  }

  function getActiveFrameName(abapLine) {
    const fn = currentFunctionScope();
    if (fn.kind === 'top') {
      return eventBlockMap[abapLine] || 'START-OF-SELECTION';
    }
    return fn.frameName;
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const jsLineNo = i + 1;
    const rawAbap = jsLineToRawAbap[jsLineNo] || null;
    const abapLine = rawAbap ? mapLine(rawAbap) : null;

    const atStatementBoundary = parenDepth === 0 && bracketDepth === 0 && !scanState.inBlockComment;
    const curScope = currentScope();
    const fnScope = currentFunctionScope();

    // 1. Check if this line closes a try/finally wrapped async method/FORM
    if (atStatementBoundary && curScope.kind === 'async_fn' && curScope.wrappedCloseIdx === i && trimmed === '}') {
      outLines.push('  } finally { globalThis.__SAP_DBG__?.popFrame(__dbgFrame); }');
      outLines.push(line);
      const scan = scanJsLine(line, scanState);
      scanState.inBlockComment = scan.inBlockComment;
      braceDepth += scan.braceDelta;
      scopeStack.pop();
      continue;
    }

    // 2. Check for pending loop header setup inside a loop body
    //    After `ls_row.set(unique1);` / `fs_...assign(unique1);` / `sy.index.set(unique2 + 1);`
    //    emit `if (__dbgLoop_N++ > 0) { await checkpoint(...); }` so iterations 2+ pause on the LOOP/DO line!
    let emitLoopIterCheckpointAfter = null;
    if (pendingLoopStack.length > 0 && atStatementBoundary) {
      const topLoop = pendingLoopStack[pendingLoopStack.length - 1];
      if (topLoop.targetDepth === braceDepth && topLoop.waitingHeaderSetup) {
        const isLoopHeaderAssign =
          /^(?:[a-zA-Z0-9_$]+\.set\(unique\d+\)|fs_[a-zA-Z0-9_]+_\.assign\(unique\d+\)|abap\.builtin\.sy\.get\(\)\.index\.set\(unique\d+)/.test(
            trimmed
          );
        if (isLoopHeaderAssign) {
          topLoop.waitingHeaderSetup = false;
          emitLoopIterCheckpointAfter = topLoop;
          // Do not inject a duplicate checkpoint BEFORE this synthetic loop-header assignment line
          const scan = scanJsLine(line, scanState);
          scanState.inBlockComment = scan.inBlockComment;
          braceDepth += scan.braceDelta;
          parenDepth += scan.parenDelta;
          bracketDepth += scan.bracketDelta;
          outLines.push(line);
          const iterCkpt = buildCheckpointStmt({
            file: topLoop.file,
            line: topLoop.abapLine,
            frame: topLoop.frame,
            hasSelf: topLoop.hasSelf,
            visibleVars: collectVisibleVars(),
          });
          outLines.push(`if (__dbgLoop_${topLoop.loopId}++ > 0) { ${iterCkpt} }`);
          pendingLoopStack.pop();
          continue;
        } else {
          // Loop had no header assignment (e.g., WHILE or plain LOOP): emit iter checkpoint right here before first body stmt
          topLoop.waitingHeaderSetup = false;
          const iterCkpt = buildCheckpointStmt({
            file: topLoop.file,
            line: topLoop.abapLine,
            frame: topLoop.frame,
            hasSelf: topLoop.hasSelf,
            visibleVars: collectVisibleVars(),
          });
          outLines.push(`if (__dbgLoop_${topLoop.loopId}++ > 0) { ${iterCkpt} }`);
          pendingLoopStack.pop();
        }
      }
    }

    // 3. Detect explicit BREAK-POINT. (`debugger;`)
    if (atStatementBoundary && canAwaitHere() && trimmed === 'debugger;') {
      const bpLine = abapLine || Math.max(1, curScope.lastCheckpointedLine > 0 ? curScope.lastCheckpointedLine : 1);
      const ckpt = buildCheckpointStmt({
        file: fileBase,
        line: bpLine,
        frame: getActiveFrameName(bpLine),
        forceBreak: true,
        hasSelf: fnScope.hasSelf,
        visibleVars: collectVisibleVars(),
      });
      outLines.push(ckpt);
      curScope.lastCheckpointedLine = bpLine;
      continue;
    }

    // 4. Detect loop lines (`for await (...) {` or `for (let uniqueN = ...; ...) {` or `while (...) {`)
    let loopMatchInfo = null;
    if (atStatementBoundary && canAwaitHere() && abapLine) {
      // Handle `let fs_x_ = ...;for await (...) {` where transpiler puts both on one line
      const inlineFsLoop = trimmed.match(/^(let\s+fs_[a-zA-Z0-9_]+_\s*=\s*[^;]+;)\s*(for\s+await\s*\([\s\S]*\{\s*)$/);
      if (inlineFsLoop) {
        for (const v of extractDeclaredVars(inlineFsLoop[1])) {
          curScope.vars.add(v);
        }
        outLines.push(inlineFsLoop[1]);
        loopSeq += 1;
        const loopId = loopSeq;
        const frame = getActiveFrameName(abapLine);
        outLines.push(`let __dbgLoop_${loopId} = 0;`);
        outLines.push(
          buildCheckpointStmt({
            file: fileBase,
            line: abapLine,
            frame,
            hasSelf: fnScope.hasSelf,
            visibleVars: collectVisibleVars(),
          })
        );
        curScope.lastCheckpointedLine = abapLine;
        outLines.push(inlineFsLoop[2]);
        const scan = scanJsLine(inlineFsLoop[2], scanState);
        scanState.inBlockComment = scan.inBlockComment;
        braceDepth += scan.braceDelta;
        parenDepth += scan.parenDelta;
        bracketDepth += scan.bracketDelta;
        scopeStack.push({
          kind: 'block',
          frameName: fnScope.frameName,
          isAsync: fnScope.isAsync,
          hasSelf: fnScope.hasSelf,
          className: curScope.className,
          vars: new Set(),
          braceDepth,
          wrappedCloseIdx: -1,
          lastCheckpointedLine: abapLine,
        });
        pendingLoopStack.push({
          loopId,
          abapLine,
          file: fileBase,
          frame,
          hasSelf: fnScope.hasSelf,
          targetDepth: braceDepth,
          waitingHeaderSetup: true,
        });
        continue;
      }

      if (/^(?:for\s+await\s*\(|for\s*\(|while\s*\()/.test(trimmed) && trimmed.endsWith('{')) {
        loopSeq += 1;
        loopMatchInfo = {
          loopId: loopSeq,
          abapLine,
          file: fileBase,
          frame: getActiveFrameName(abapLine),
          hasSelf: fnScope.hasSelf,
        };
      }
    }

    // 5. Inject normal checkpoint BEFORE executable statement
    if (loopMatchInfo) {
      outLines.push(`let __dbgLoop_${loopMatchInfo.loopId} = 0;`);
      if (curScope.lastCheckpointedLine !== loopMatchInfo.abapLine) {
        outLines.push(
          buildCheckpointStmt({
            file: loopMatchInfo.file,
            line: loopMatchInfo.abapLine,
            frame: loopMatchInfo.frame,
            hasSelf: loopMatchInfo.hasSelf,
            visibleVars: collectVisibleVars(),
          })
        );
        curScope.lastCheckpointedLine = loopMatchInfo.abapLine;
      }
    } else if (
      atStatementBoundary &&
      canAwaitHere() &&
      abapLine &&
      !isSkippableLine(trimmed) &&
      curScope.lastCheckpointedLine !== abapLine
    ) {
      const ckpt = buildCheckpointStmt({
        file: fileBase,
        line: abapLine,
        frame: getActiveFrameName(abapLine),
        hasSelf: fnScope.hasSelf,
        visibleVars: collectVisibleVars(),
      });
      outLines.push(ckpt);
      curScope.lastCheckpointedLine = abapLine;
    }

    // 6. Emit original JS line
    outLines.push(line);

    // 7. Register any declared ABAP variables on this line into current scope
    if (atStatementBoundary && curScope.kind !== 'class') {
      for (const v of extractDeclaredVars(trimmed)) {
        curScope.vars.add(v);
      }
    }

    // 8. Scan braces/parens/brackets & update scope stack
    const prevBraceDepth = braceDepth;
    const scan = scanJsLine(line, scanState);
    scanState.inBlockComment = scan.inBlockComment;
    braceDepth += scan.braceDelta;
    parenDepth += scan.parenDelta;
    bracketDepth += scan.bracketDelta;

    // Detect scope entries when braceDepth increased
    if (scan.braceDelta > 0) {
      // a) Class declaration
      const classMatch = atStatementBoundary && trimmed.match(/^class\s+([a-zA-Z0-9_$]+)\b/);
      if (classMatch) {
        scopeStack.push({
          kind: 'class',
          frameName: classMatch[1].toUpperCase(),
          isAsync: false,
          hasSelf: false,
          className: classMatch[1].toUpperCase(),
          vars: new Set(),
          braceDepth,
          wrappedCloseIdx: -1,
          lastCheckpointedLine: -1,
        });
        continue;
      }

      // b) Inside class body: method or synchronous constructor
      if (curScope.kind === 'class' && atStatementBoundary) {
        const asyncMethMatch = trimmed.match(/^(static\s+)?async\s+([a-zA-Z0-9_$]+)\s*\(/);
        if (asyncMethMatch) {
          const isStatic = Boolean(asyncMethMatch[1]);
          const jsMethName = asyncMethMatch[2];
          const frameName = formatMethodFrameName(curScope.className, jsMethName);
          const bodyInfo = findFunctionBodyInfo(lines, i, jsLineToRawAbap, mapLine);
          const shouldWrap = bodyInfo.executableCount > 0 && bodyInfo.closeLineIdx > i;

          if (shouldWrap) {
            const entryLine = bodyInfo.firstMappedLine || 1;
            outLines.push(
              `  const __dbgFrame = globalThis.__SAP_DBG__?.pushFrame(${JSON.stringify(frameName)}, ${JSON.stringify(fileBase)}, ${entryLine});`
            );
            outLines.push('  try {');
          }

          scopeStack.push({
            kind: 'async_fn',
            frameName,
            isAsync: true,
            isForm: false,
            isStatic,
            hasSelf: true,
            className: curScope.className,
            vars: new Set(),
            braceDepth,
            wrappedCloseIdx: shouldWrap ? bodyInfo.closeLineIdx : -1,
            lastCheckpointedLine: -1,
          });
          continue;
        }

        // Synchronous class method or `constructor()`
        scopeStack.push({
          kind: 'sync_fn',
          frameName: curScope.className,
          isAsync: false,
          hasSelf: false,
          className: curScope.className,
          vars: new Set(),
          braceDepth,
          wrappedCloseIdx: -1,
          lastCheckpointedLine: -1,
        });
        continue;
      }

      // c) Top-level ABAP FORM: `async function <name>(INPUT) {`
      const asyncFormMatch = atStatementBoundary && trimmed.match(/^async\s+function\s+([a-zA-Z0-9_$]+)\s*\(/);
      if (asyncFormMatch) {
        const jsFormName = asyncFormMatch[1];
        const frameName = formatFormFrameName(jsFormName);
        const bodyInfo = findFunctionBodyInfo(lines, i, jsLineToRawAbap, mapLine);
        const shouldWrap = bodyInfo.executableCount > 0 && bodyInfo.closeLineIdx > i;

        if (shouldWrap) {
          const entryLine = bodyInfo.firstMappedLine || 1;
          outLines.push(
            `  const __dbgFrame = globalThis.__SAP_DBG__?.pushFrame(${JSON.stringify(frameName)}, ${JSON.stringify(fileBase)}, ${entryLine});`
          );
          outLines.push('  try {');
        }

        scopeStack.push({
          kind: 'async_fn',
          frameName,
          isAsync: true,
          isForm: true,
          isStatic: false,
          hasSelf: false,
          className: null,
          vars: new Set(),
          braceDepth,
          wrappedCloseIdx: shouldWrap ? bodyInfo.closeLineIdx : -1,
          lastCheckpointedLine: -1,
        });
        continue;
      }

      // d) Synchronous function (`function $t_...()` or sync arrow function `=> {`)
      const isSyncFn =
        /^function\b/.test(trimmed) ||
        (/(?:=>\s*\{|\bfunction\s*\()/.test(trimmed) && !/\basync\b/.test(trimmed));
      if (isSyncFn) {
        scopeStack.push({
          kind: 'sync_fn',
          frameName: fnScope.frameName,
          isAsync: false,
          hasSelf: false,
          className: curScope.className,
          vars: new Set(),
          braceDepth,
          wrappedCloseIdx: -1,
          lastCheckpointedLine: -1,
        });
        continue;
      }

      // e) Regular block (`if`, `else`, `for`, `while`, `try`, `catch`, `finally`, etc.)
      for (let b = prevBraceDepth + 1; b <= braceDepth; b++) {
        scopeStack.push({
          kind: 'block',
          frameName: fnScope.frameName,
          isAsync: fnScope.isAsync,
          hasSelf: fnScope.hasSelf,
          className: curScope.className,
          vars: new Set(),
          braceDepth: b,
          wrappedCloseIdx: -1,
          lastCheckpointedLine: -1,
        });
      }

      if (loopMatchInfo) {
        pendingLoopStack.push({
          ...loopMatchInfo,
          targetDepth: braceDepth,
          waitingHeaderSetup: true,
        });
      }
    } else if (scan.braceDelta < 0) {
      // Pop scopes whose braceDepth is now greater than current braceDepth
      while (scopeStack.length > 1 && scopeStack[scopeStack.length - 1].braceDepth > braceDepth) {
        scopeStack.pop();
      }
      // Also pop any stale pending loop if loop body closed early
      while (pendingLoopStack.length > 0 && pendingLoopStack[pendingLoopStack.length - 1].targetDepth > braceDepth) {
        pendingLoopStack.pop();
      }
      // Reset lastCheckpointedLine on enclosing scope after closing a block so subsequent statements always break
      if (scopeStack.length > 0) {
        scopeStack[scopeStack.length - 1].lastCheckpointedLine = -1;
      }
    }
  }

  return outLines.join('\n');
}
