import * as abaplint from '@abaplint/core';
import {
  buildRegistry,
  normalizeAbapFilename,
  generateClassXml,
  generateInterfaceXml,
} from './registry.mjs';

function mapSeverity(sev) {
  if (sev === abaplint.Severity.Error || sev === 'Error') return 'Error';
  if (sev === abaplint.Severity.Warning || sev === 'Warning') return 'Warning';
  return 'Info';
}

export function checkAbap({ filename, code }) {
  const safeFilename = normalizeAbapFilename(filename || 'z_playground.prog.abap');
  const { reg, activeVirtualPath } = buildRegistry({
    activeFilename: safeFilename,
    activeCode: code ?? '',
  });

  const allIssues = reg.findIssues();
  const targetLower = (activeVirtualPath || safeFilename).toLowerCase();
  const baseLower = safeFilename.toLowerCase();

  const codeLines = String(code ?? '').split(/\r?\n/);

  const issues = [];
  for (const issue of allIssues) {
    const issueFile = String(issue.getFilename() || '').replace(/\\/g, '/').toLowerCase();
    // Filter issues to the active file (or companion XML of active global class/intf)
    const isTarget =
      issueFile === targetLower ||
      issueFile.endsWith('/' + baseLower) ||
      issueFile === baseLower;

    if (!isTarget) continue;

    const start = issue.getStart();
    const end = issue.getEnd();
    const baseIssue = {
      severity: mapSeverity(issue.getSeverity()),
      key: issue.getKey(),
      message: issue.getMessage(),
      start: { row: start.getRow(), col: start.getCol() },
      end: { row: end.getRow(), col: end.getCol() },
      filename: safeFilename,
    };
    issues.push(enrichSapDiagnostic(baseIssue, codeLines));
  }

  // Sort by severity (Error first), then line/col
  const rank = { Error: 0, Warning: 1, Info: 2 };
  issues.sort((a, b) => {
    if (rank[a.severity] !== rank[b.severity]) return rank[a.severity] - rank[b.severity];
    if (a.start.row !== b.start.row) return a.start.row - b.start.row;
    return a.start.col - b.start.col;
  });

  const errors = issues.filter((i) => i.severity === 'Error').length;
  const warnings = issues.filter((i) => i.severity === 'Warning').length;

  return {
    ok: errors === 0,
    errors,
    warnings,
    issues,
  };
}

export function formatAbap({ filename, code }) {
  const safeFilename = normalizeAbapFilename(filename || 'z_playground.prog.abap');
  const lowerFilename = safeFilename.toLowerCase();
  const formatConfig = new abaplint.Config(
    JSON.stringify({
      global: { files: '/**/*.*' },
      syntax: { version: 'v754', errorNamespace: '^(Z|Y|LCL_|TY_|LIF_|LCX_|LTCL_)' },
      rules: {
        keyword_case: {
          style: 'upper',
          ignoreExceptions: false,
          ignoreLowerClassImplementationStatement: false,
          ignoreGlobalClassDefinition: false,
          ignoreGlobalInterface: false,
          ignoreFunctionModuleName: false,
        },
        indentation: {
          ignoreExceptions: false,
          alignTryCatch: false,
          globalClassSkipFirst: false,
          ignoreGlobalClassDefinition: false,
          ignoreGlobalInterface: false,
        },
      },
    })
  );

  const reg = new abaplint.Registry(formatConfig);
  const virtualPath = '/' + lowerFilename;
  reg.addFile(new abaplint.MemoryFile(virtualPath, code ?? ''));

  // Add companion XML when formatting global classes/interfaces so abaplint parses them as CLAS/INTF
  if (lowerFilename.endsWith('.clas.abap')) {
    const clsName = lowerFilename.replace(/\.clas\.abap$/, '');
    reg.addFile(new abaplint.MemoryFile('/' + clsName + '.clas.xml', generateClassXml(clsName)));
  } else if (lowerFilename.endsWith('.intf.abap')) {
    const intfName = lowerFilename.replace(/\.intf\.abap$/, '');
    reg.addFile(new abaplint.MemoryFile('/' + intfName + '.intf.xml', generateInterfaceXml(intfName)));
  }

  reg.parse();

  let targetAbapFile = null;
  for (const obj of reg.getObjects()) {
    if (obj instanceof abaplint.ABAPObject) {
      for (const f of obj.getABAPFiles()) {
        if (f.getFilename().toLowerCase().endsWith(lowerFilename)) {
          targetAbapFile = f;
          break;
        }
      }
    }
    if (targetAbapFile) break;
  }

  let formattedCode = code ?? '';
  if (targetAbapFile) {
    const pp = new abaplint.PrettyPrinter(targetAbapFile, formatConfig);
    formattedCode = pp.run();
  }

  formattedCode = applySapIndentationPolish(formattedCode);
  return { ok: true, formattedCode };
}

/**
 * Authentic SAP Pretty Printer polish pass:
 * - Indents chained statement continuation lines (DATA:, TYPES:, SELECT, CALL FUNCTION, CALL METHOD, etc.)
 * - Indents BEGIN OF ... END OF blocks cleanly
 * - Uppercases standalone block keywords even if user hits Shift+F1 mid-typing before closing a dot
 * - Trims trailing spaces while preserving blank lines & full-line comments
 */
function applySapIndentationPolish(source) {
  const rawLines = String(source || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inContinuation = false;
  let contBaseIndent = 0;
  let inBeginOfDepth = 0;
  let inCallBlock = false;
  let callBaseIndent = 0;

  const BLOCK_UPPER_RE = /^(\s*)(endif|endloop|endmethod|endclass|endform|endtry|endcase|enddo|endwhile|else|elseif|catch|cleanup|when|public section|protected section|private section)\b(\s*\.)?$/i;
  const CALL_SECTION_RE = /^(EXPORTING|IMPORTING|CHANGING|TABLES|RECEIVING|EXCEPTIONS|USING|RAISING)\b/i;

  for (let i = 0; i < rawLines.length; i++) {
    let line = rawLines[i].replace(/[ \t]+$/, '');
    const trimmed = line.trim();

    if (!trimmed) {
      out.push('');
      continue;
    }

    // Full-line comments (* at col 1 or " indented) stay untouched except trailing trim
    if (trimmed.startsWith('*') || trimmed.startsWith('"')) {
      out.push(line);
      continue;
    }

    // Fix unparsed standalone block keywords (e.g., user hit Shift+F1 while a previous line lacked a period)
    const blockMatch = line.match(BLOCK_UPPER_RE);
    if (blockMatch) {
      const upperBlock = `${blockMatch[2].toUpperCase()}${blockMatch[3] || ''}`;
      if (inContinuation) {
        inContinuation = false;
        inCallBlock = false;
        inBeginOfDepth = 0;
        const dedent = Math.max(0, contBaseIndent - 2);
        out.push(' '.repeat(dedent) + upperBlock);
      } else {
        out.push(`${blockMatch[1]}${upperBlock}`);
      }
      continue;
    }

    // Strip inline comment to inspect statement code safely
    const codePart = stripAbapInlineComment(trimmed);
    const leadingSpaces = (line.match(/^(\s*)/) || ['', ''])[1].length;

    const isEndOf = /^END\s+OF\b/i.test(codePart);
    const isBeginOf = /\bBEGIN\s+OF\b/i.test(codePart);

    if (inContinuation) {
      if (isEndOf && inBeginOfDepth > 0) {
        inBeginOfDepth--;
      }

      let targetIndent;
      if (inCallBlock) {
        targetIndent = CALL_SECTION_RE.test(codePart) ? callBaseIndent + 2 : callBaseIndent + 4;
      } else {
        targetIndent = contBaseIndent + 2 + inBeginOfDepth * 2;
      }

      // Only increase indent when abaplint left continuation line flush with or left of base
      if (leadingSpaces <= contBaseIndent || inBeginOfDepth > 0 || isEndOf || inCallBlock) {
        line = ' '.repeat(targetIndent) + trimmed;
      }

      if (isBeginOf) {
        inBeginOfDepth++;
      }

      if (codePart.endsWith('.')) {
        inContinuation = false;
        inCallBlock = false;
        inBeginOfDepth = 0;
      }
      out.push(line);
      continue;
    }

    // Starting a new statement
    if (!codePart.endsWith('.')) {
      inContinuation = true;
      contBaseIndent = leadingSpaces;
      inBeginOfDepth = isBeginOf ? 1 : 0;
      inCallBlock = /^(CALL\s+(?:FUNCTION|METHOD)|CREATE\s+OBJECT|RAISE\s+(?:EXCEPTION|EVENT))\b/i.test(codePart);
      callBaseIndent = leadingSpaces;
    }

    out.push(line);
  }

  return out.join('\n');
}

function stripAbapInlineComment(line) {
  let inSingle = false;
  let inBacktick = false;
  let inPipe = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inBacktick && !inPipe) inSingle = !inSingle;
    else if (ch === '`' && !inSingle && !inPipe) inBacktick = !inBacktick;
    else if (ch === '|' && !inSingle && !inBacktick) inPipe = !inPipe;
    else if (ch === '"' && !inSingle && !inBacktick && !inPipe) {
      return line.slice(0, i).trim();
    }
  }
  return line.trim();
}

/**
 * Translates raw @abaplint diagnostics into authentic, actionable SAP SE38-style
 * error messages with exact token pinpointing, root-cause Explanation ("Why"),
 * and concrete Fix ("Correct SAP Syntax").
 */
function enrichSapDiagnostic(issue, lines) {
  const rowIdx = Math.max(0, Math.min(lines.length - 1, (issue.start?.row || 1) - 1));
  const rawLine = lines[rowIdx] || '';
  const codeLine = stripAbapInlineComment(rawLine);
  const key = String(issue.key || '');
  const origMsg = String(issue.message || '');

  // Helper to locate previous/next non-blank, non-comment line
  const findPrevCodeLine = () => {
    for (let r = rowIdx - 1; r >= 0; r--) {
      const t = (lines[r] || '').trim();
      if (!t || t.startsWith('*') || t.startsWith('"')) continue;
      return { row: r + 1, raw: lines[r], code: stripAbapInlineComment(t) };
    }
    return null;
  };
  const findNextCodeLine = () => {
    for (let r = rowIdx + 1; r < lines.length; r++) {
      const t = (lines[r] || '').trim();
      if (!t || t.startsWith('*') || t.startsWith('"')) continue;
      return { row: r + 1, raw: lines[r], code: stripAbapInlineComment(t) };
    }
    return null;
  };

  // ==================== 0. PARSER MISSING SPACE ====================
  if (key === 'parser_missing_space') {
    return {
      ...issue,
      category: 'Syntax Error',
      explanation: 'In SAP ABAP, you MUST put a space immediately after "(" and immediately before ")" in method calls, expressions, and conditions (e.g. meth( \'VAL\' ), NOT meth(\'VAL\')).',
      fix: 'Add spaces inside the parentheses: ( ... ) — exception: inline DATA(lv_x) has NO space before "(".',
    };
  }

  // ==================== 1. PARSER ERRORS (pinpoint exact SAP ABAP mistake!) ====================
  if (key === 'parser_error') {
    // 1a. String template `|...{var}|` missing spaces inside `{ ... }`
    const pipeRe = /\|([^|]*)\|/g;
    let pm;
    while ((pm = pipeRe.exec(rawLine)) !== null) {
      const tplStart = pm.index;
      const tplBody = pm[1];
      const braceRe = /\{([^}]*)\}/g;
      let bm;
      while ((bm = braceRe.exec(tplBody)) !== null) {
        const inner = bm[1];
        if (inner.length > 0 && (!inner.startsWith(' ') || !inner.endsWith(' '))) {
          const absStart = tplStart + 1 + bm.index; // 0-based index of '{'
          const absEnd = absStart + bm[0].length;
          const badToken = bm[0];
          const fixedToken = `{ ${inner.trim()} }`;
          return {
            ...issue,
            category: 'Syntax Error',
            message: `Syntax error in string template: missing spaces inside "${badToken}"`,
            explanation: `In SAP ABAP string templates (|...|), embedded expressions MUST have a space immediately after "{" and immediately before "}". Without spaces, ABAP cannot tokenize the expression.`,
            fix: `Replace ${badToken} with ${fixedToken}`,
            start: { row: rowIdx + 1, col: absStart + 1 },
            end: { row: rowIdx + 1, col: absEnd + 1 },
          };
        }
      }
    }

    // 1b. Unclosed string template `|` or single-quoted literal `'`
    const pipeCount = (codeLine.match(/\|/g) || []).length;
    if (pipeCount % 2 === 1) {
      const pIdx = rawLine.lastIndexOf('|');
      return {
        ...issue,
        category: 'Syntax Error',
        message: 'Unclosed string template literal "|...|"',
        explanation: 'A string template opened with "|" was not closed with a matching "|" before the end of the line.',
        fix: 'Close the string template with "|" before the period ".", e.g. |Hello { lv_name }|.',
        start: { row: rowIdx + 1, col: pIdx >= 0 ? pIdx + 1 : issue.start.col },
        end: { row: rowIdx + 1, col: rawLine.length + 1 },
      };
    }
    const quoteCount = (codeLine.replace(/''/g, '').match(/'/g) || []).length;
    if (quoteCount % 2 === 1) {
      const qIdx = rawLine.lastIndexOf("'");
      return {
        ...issue,
        category: 'Syntax Error',
        message: "Unclosed character literal '...' (missing closing single quote)",
        explanation: "Every ABAP text literal opened with ' must be closed with a matching '.",
        fix: "Add the missing closing single quote ' before the period.",
        start: { row: rowIdx + 1, col: qIdx >= 0 ? qIdx + 1 : issue.start.col },
        end: { row: rowIdx + 1, col: rawLine.length + 1 },
      };
    }

    // 1c. Space before '(' in inline DATA (lv_x) or FIELD-SYMBOL (<fs>)
    const badInlineM = rawLine.match(/\b(DATA|FIELD-SYMBOL)\s+\(([^)]*)\)/i);
    if (badInlineM) {
      const col = badInlineM.index + 1;
      const kw = badInlineM[1].toUpperCase();
      return {
        ...issue,
        category: 'Syntax Error',
        message: `Unexpected space before "(" in inline declaration "${badInlineM[0]}"`,
        explanation: `In ABAP inline declarations, there must be NO space between ${kw} and "(".`,
        fix: `Write ${kw}(${badInlineM[2].trim()}) without a space before "(".`,
        start: { row: rowIdx + 1, col },
        end: { row: rowIdx + 1, col: col + badInlineM[0].length },
      };
    }

    // 1d. Missing spaces inside method/function call parentheses: `obj->meth(arg)` -> `obj->meth( arg )`
    const badCallM = rawLine.match(/((?:->|=>)\s*\w+)\(([^\s)][^)]*|[^)]*[^\s(])\)/);
    if (badCallM) {
      const col = badCallM.index + 1;
      const fixed = `${badCallM[1]}( ${badCallM[2].trim()} )`;
      return {
        ...issue,
        category: 'Syntax Error',
        message: `Missing spaces inside parentheses in method call "${badCallM[0]}"`,
        explanation: 'In SAP ABAP functional method calls, you MUST put a space after "(" and a space before ")" when passing arguments.',
        fix: `Replace ${badCallM[0]} with ${fixed}`,
        start: { row: rowIdx + 1, col },
        end: { row: rowIdx + 1, col: col + badCallM[0].length },
      };
    }

    // 1e. Missing spaces around assignment/comparison operator (`lv_x=1` or `lv_a+lv_b`)
    const badOpM = codeLine.match(/\b([a-zA-Z_][\w-]*)(=|<>|>=|<=)([a-zA-Z0-9_'|])/);
    if (badOpM && !/['|]/.test(codeLine.slice(0, badOpM.index))) {
      const idxInRaw = rawLine.indexOf(badOpM[0]);
      const col = idxInRaw >= 0 ? idxInRaw + 1 : issue.start.col;
      return {
        ...issue,
        category: 'Syntax Error',
        message: `Missing spaces around operator "${badOpM[2]}" in "${badOpM[0]}"`,
        explanation: `SAP ABAP requires spaces on BOTH sides of operators like "${badOpM[2]}" (e.g. a = b, NOT a=b).`,
        fix: `Write "${badOpM[1]} ${badOpM[2]} ${badOpM[3]}..." with spaces around "${badOpM[2]}".`,
        start: { row: rowIdx + 1, col },
        end: { row: rowIdx + 1, col: col + badOpM[0].length },
      };
    }

    // 1f. Current or previous statement missing closing period '.'
    const STMT_KW_RE = /^(REPORT|DATA|TYPES|CONSTANTS|PARAMETERS|SELECT-OPTIONS|SELECTION-SCREEN|TABLES|WRITE|SELECT|LOOP|ENDLOOP|IF|ELSEIF|ELSE|ENDIF|CASE|WHEN|ENDCASE|TRY|CATCH|ENDTRY|CLASS|ENDCLASS|METHOD|ENDMETHOD|FORM|ENDFORM|CALL|APPEND|SORT|READ|CLEAR|MOVE|MESSAGE|START-OF-SELECTION|END-OF-SELECTION|INITIALIZATION|AT)\b/i;
    const next = findNextCodeLine();
    if (codeLine && !/[.,:]$/.test(codeLine) && next && STMT_KW_RE.test(next.code)) {
      const nextKw = next.code.split(/[\s:.]+/)[0].toUpperCase();
      return {
        ...issue,
        category: 'Syntax Error',
        message: `Missing closing period "." at end of line ${rowIdx + 1} (before "${nextKw}" on line ${next.row})`,
        explanation: `Every ABAP statement must end with a period "." (or comma "," in a chained statement). Without ".", ABAP merged line ${next.row} ("${nextKw}") into line ${rowIdx + 1}.`,
        fix: `Add "." at the end of line ${rowIdx + 1}: ${codeLine}.`,
        start: { row: rowIdx + 1, col: Math.max(1, rawLine.trimEnd().length) },
        end: { row: rowIdx + 1, col: rawLine.trimEnd().length + 1 },
      };
    }
    const prev = findPrevCodeLine();
    if (prev && !/[.,:]$/.test(prev.code) && STMT_KW_RE.test(codeLine)) {
      return {
        ...issue,
        category: 'Syntax Error',
        message: `Possible missing period "." on line ${prev.row} (breaks "${codeLine.split(/\s+/)[0].toUpperCase()}" on line ${rowIdx + 1})`,
        explanation: `Line ${prev.row} ("${prev.code.slice(0, 60)}") does not end with a period "." or comma ",", so ABAP tried to merge line ${rowIdx + 1} into the previous statement.`,
        fix: `Add a closing period "." at the end of line ${prev.row} (or "," if it is a chained statement).`,
      };
    }

    // 1g. PARAMETERS / SELECT-OPTIONS clause order
    if (/^PARAMETERS\b/i.test(codeLine) && /\bDEFAULT\b/i.test(codeLine) && !/\b(TYPE|LIKE|CHECKBOX|RADIOBUTTON)\b/i.test(codeLine.split(/\bDEFAULT\b/i)[0])) {
      return {
        ...issue,
        category: 'Syntax Error',
        message: 'Invalid PARAMETERS syntax: TYPE / LIKE must come BEFORE DEFAULT',
        explanation: 'In SAP ABAP, a parameter must declare its data type (TYPE / LIKE / AS CHECKBOX / RADIOBUTTON GROUP) before specifying DEFAULT or OBLIGATORY.',
        fix: 'Example: PARAMETERS p_ebeln TYPE ekko-ebeln DEFAULT \'4500000001\' OBLIGATORY.',
      };
    }
    if (/^SELECT-OPTIONS\b/i.test(codeLine) && !/\bFOR\b/i.test(codeLine)) {
      return {
        ...issue,
        category: 'Syntax Error',
        message: 'Invalid SELECT-OPTIONS syntax: missing mandatory "FOR <table-field>" clause',
        explanation: 'Every SELECT-OPTIONS statement in SAP ABAP requires FOR <field> (e.g. FOR ekko-ebeln) to define the selection range type.',
        fix: 'Example: SELECT-OPTIONS s_ebeln FOR ekko-ebeln.',
      };
    }

    // 1h. SELECT with comma-separated fields missing '@' host variable prefix
    if (/^SELECT\b/i.test(codeLine) && codeLine.includes(',') && /\b(INTO|WHERE)\b/i.test(codeLine) && !codeLine.includes('@')) {
      return {
        ...issue,
        category: 'Open SQL Syntax Error',
        message: 'Strict Open SQL error: host variables must be escaped with "@" when using commas',
        explanation: 'In modern SAP Open SQL (ABAP 7.40+), once you use comma-separated fields in SELECT, all ABAP variables in WHERE and INTO MUST be prefixed with "@".',
        fix: 'Prefix ABAP variables with "@", e.g. WHERE ebeln IN @s_ebeln INTO TABLE @DATA(lt_ekko).',
      };
    }

    // 1i. Generic SAP-friendly parser error fallback (replaces cryptic abaplint text!)
    const kwMatch = origMsg.match(/"([^"]+)"$/);
    const stmtKw = kwMatch ? kwMatch[1] : (codeLine.split(/[\s:.]+/)[0] || 'statement').toUpperCase();
    return {
      ...issue,
      category: 'Syntax Error',
      message: `Syntax error in "${stmtKw}" statement (invalid ABAP syntax or misplaced token)`,
      explanation: `ABAP could not parse this "${stmtKw}" statement. Common causes: missing spaces inside { ... } or ( ... ), missing period "." on the previous line, missing comma "," in a chained statement, or wrong keyword order.`,
      fix: `Check spacing around operators/braces/parentheses and verify the "${stmtKw}" clause order & closing period ".".`,
    };
  }

  // ==================== 2. SYNTAX / SCOPE / TYPE ERRORS ====================
  if (key === 'check_syntax') {
    let m;
    if ((m = origMsg.match(/field\s+([A-Z0-9_]+)\s+not found/i))) {
      const f = m[1].toUpperCase();
      return {
        ...issue,
        category: 'DDIC / Field Error',
        message: `Field "${f}" does not exist in this table or structure`,
        explanation: `Column or component "${f}" was not found in the referenced DDIC table or local structure.`,
        fix: `Double-click the table name to inspect its real columns in SE16N, or check the field spelling in your TYPES definition.`,
      };
    }
    if ((m = origMsg.match(/Method\s+"([^"]+)"\s+not found/i))) {
      const meth = m[1].toUpperCase();
      return {
        ...issue,
        category: 'OOP Error',
        message: `Method "${meth}" does not exist or is not accessible on this class/object`,
        explanation: `Either "${meth}" is misspelled, belongs to another class, is PRIVATE/PROTECTED, or was called with the wrong operator ("->" instance vs "=>" static).`,
        fix: `Check the exact method name via Ctrl+Space after "->" or "=>", or inspect the class in SE24.`,
      };
    }
    if ((m = origMsg.match(/"([^"]+)"\s+not found/i))) {
      const sym = m[1];
      return {
        ...issue,
        category: 'Undeclared Symbol',
        message: `Variable or object "${sym}" is not declared`,
        explanation: `"${sym}" is used here but has no DATA / PARAMETERS / SELECT-OPTIONS / FIELD-SYMBOLS / attribute declaration in the current scope.`,
        fix: `Declare it first (e.g. DATA ${sym.toLowerCase()} TYPE ...) or check for a typo in its name.`,
      };
    }
    if (/incompatible|cannot be converted|type conflict|not compatible/i.test(origMsg)) {
      return {
        ...issue,
        category: 'Type Conflict',
        message: `Type conflict: ${origMsg}`,
        explanation: 'The source expression and target variable/parameter have incompatible ABAP data types.',
        fix: 'Match the DDIC Data Elements (e.g. TYPE ekko-ebeln) or convert explicitly using CONV <type>( ... ).',
      };
    }
    return {
      ...issue,
      category: 'Syntax / Type Error',
      explanation: 'ABAP semantic check rejected this statement due to an invalid symbol, signature, or type.',
      fix: 'Check variable declarations, method parameter names/types, and DDIC structure fields.',
    };
  }

  // ==================== 3. STRUCTURE ERRORS (Unclosed blocks) ====================
  if (key === 'structure') {
    return {
      ...issue,
      category: 'Structure Error',
      explanation: 'An ABAP control block or class/method/form block is missing its matching opening or closing statement (e.g. IF/ENDIF, LOOP/ENDLOOP, TRY/ENDTRY, CLASS/ENDCLASS, METHOD/ENDMETHOD).',
      fix: 'Check that every IF, LOOP, CASE, DO, WHILE, TRY, CLASS, METHOD, and FORM has its matching END* statement.',
    };
  }

  // ==================== 4. UNCAUGHT STATIC EXCEPTION ====================
  if (key === 'uncaught_exception') {
    const cxM = origMsg.match(/([A-Z0-9_]*CX_[A-Z0-9_]+)/i);
    const cx = cxM ? cxM[1].toLowerCase() : 'cx_root';
    return {
      ...issue,
      category: 'Exception Error',
      explanation: `Static exception "${cx.toUpperCase()}" (inherits from CX_STATIC_CHECK) can be raised here and MUST either be caught with TRY...CATCH or declared in the method's RAISING clause.`,
      fix: `Wrap the call in: TRY. ... CATCH ${cx} INTO DATA(lx_err). MESSAGE lx_err->get_text( ) TYPE 'E'. ENDTRY.`,
    };
  }

  // ==================== 5. UNIMPLEMENTED INTERFACE / ABSTRACT METHOD ====================
  if (key === 'implement_methods') {
    const mm = origMsg.match(/method\s+"([^"]+)"(?:\s+from interface\s+"([^"]+)")?/i);
    const fullMeth = mm && mm[2] ? `${mm[2].toLowerCase()}~${mm[1].toLowerCase()}` : (mm ? mm[1].toLowerCase() : 'method_name');
    return {
      ...issue,
      category: 'OOP Error',
      explanation: 'Every non-optional interface method and inherited ABSTRACT method must be implemented in the CLASS ... IMPLEMENTATION block.',
      fix: `Add inside CLASS ... IMPLEMENTATION: METHOD ${fullMeth}. ... ENDMETHOD.`,
    };
  }

  // ==================== 6. UNKNOWN TYPE ====================
  if (key === 'unknown_types') {
    return {
      ...issue,
      category: 'DDIC / Type Error',
      explanation: 'The referenced Data Element, Structure, Table Type, or local TYPE does not exist in DDIC or the current program.',
      fix: 'Check spelling, use an existing DDIC type (check SE16N/SE11 or Ctrl+Space after TYPE), or define it with TYPES.',
    };
  }

  // ==================== 7. COMMON WARNINGS ====================
  if (key === 'unused_variables') {
    return {
      ...issue,
      category: 'Warning',
      explanation: 'This variable is declared but never read or used anywhere in the program.',
      fix: 'Remove the unused declaration or use the variable in your logic.',
    };
  }

  return {
    ...issue,
    category: issue.severity === 'Warning' ? 'Warning' : 'ABAP Check',
    explanation: '',
    fix: '',
  };
}
