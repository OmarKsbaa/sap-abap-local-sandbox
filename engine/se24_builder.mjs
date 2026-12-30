import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import {
  GLOBAL_DIR,
  generateClassXml,
  generateInterfaceXml,
  invalidateStaticCache,
} from './registry.mjs';
import { checkAbap } from './checker.mjs';
import { runAbapProgram } from './runner.mjs';

function ensureGlobalDir() {
  if (!fs.existsSync(GLOBAL_DIR)) {
    fs.mkdirSync(GLOBAL_DIR, { recursive: true });
  }
}

export function sanitizeObjectName(name) {
  const clean = String(name || '')
    .trim()
    .replace(/\.(clas|intf)\.(abap|xml)$/i, '')
    .toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,29}$/.test(clean)) {
    throw new Error(
      `Invalid ABAP global object name '${name}'. Use letters, digits, and underscores (max 30 chars).`
    );
  }
  return clean;
}

/**
 * Strips full-line `*` comments and inline `"` comments while preserving `'...'` and `|...|` literals.
 */
function stripAbapComments(src) {
  const lines = String(src || '').split(/\r?\n/);
  const out = [];
  for (const line of lines) {
    if (/^\s*\*/.test(line)) {
      out.push('');
      continue;
    }
    let inSingle = false;
    let inPipe = false;
    let cutIdx = -1;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === "'" && !inPipe) {
        inSingle = !inSingle;
      } else if (ch === '|' && !inSingle) {
        inPipe = !inPipe;
      } else if (ch === '"' && !inSingle && !inPipe) {
        cutIdx = i;
        break;
      }
    }
    out.push(cutIdx >= 0 ? line.slice(0, cutIdx) : line);
  }
  return out.join('\n');
}

/**
 * Splits ABAP code into individual dot-terminated statements, ignoring dots inside string literals.
 */
function splitStatements(code) {
  const stmts = [];
  let buf = '';
  let inSingle = false;
  let inPipe = false;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (ch === "'" && !inPipe) {
      inSingle = !inSingle;
      buf += ch;
    } else if (ch === '|' && !inSingle) {
      inPipe = !inPipe;
      buf += ch;
    } else if (ch === '.' && !inSingle && !inPipe) {
      const trimmed = buf.trim();
      if (trimmed) stmts.push(trimmed);
      buf = '';
    } else {
      buf += ch;
    }
  }
  const rem = buf.trim();
  if (rem) stmts.push(rem);
  return stmts;
}

/**
 * Splits a chained statement body by top-level commas (ignoring commas inside quotes or parentheses).
 */
function splitChainParts(body) {
  const parts = [];
  let buf = '';
  let inSingle = false;
  let inPipe = false;
  let parenDepth = 0;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "'" && !inPipe) {
      inSingle = !inSingle;
      buf += ch;
    } else if (ch === '|' && !inSingle) {
      inPipe = !inPipe;
      buf += ch;
    } else if (!inSingle && !inPipe && ch === '(') {
      parenDepth++;
      buf += ch;
    } else if (!inSingle && !inPipe && ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      buf += ch;
    } else if (!inSingle && !inPipe && parenDepth === 0 && ch === ',') {
      const trimmed = buf.trim();
      if (trimmed) parts.push(trimmed);
      buf = '';
    } else {
      buf += ch;
    }
  }
  const rem = buf.trim();
  if (rem) parts.push(rem);
  return parts;
}

function dedentBody(raw) {
  const lines = String(raw || '').replace(/^\r?\n/, '').replace(/\r?\n\s*$/, '').split(/\r?\n/);
  if (lines.length === 0) return '';
  let minIndent = Infinity;
  for (const l of lines) {
    if (!l.trim()) continue;
    const m = l.match(/^(\s*)/);
    if (m && m[1].length < minIndent) minIndent = m[1].length;
  }
  if (!Number.isFinite(minIndent) || minIndent === 0) return lines.join('\n');
  return lines.map((l) => (l.trim() ? l.slice(minIndent) : '')).join('\n');
}

function extractImplBodies(rawSource) {
  const bodies = new Map();
  const implMatch = rawSource.match(/CLASS\s+[a-zA-Z0-9_]+\s+IMPLEMENTATION\s*\.([\s\S]*?)ENDCLASS\s*\./i);
  if (!implMatch) return bodies;
  const implBlock = implMatch[1];

  const methRe = /^\s*METHOD\s+([a-zA-Z0-9_~]+)\s*\.([\s\S]*?)^\s*ENDMETHOD\s*\./gim;
  let m;
  while ((m = methRe.exec(implBlock)) !== null) {
    const mName = m[1].trim().toUpperCase();
    bodies.set(mName, dedentBody(m[2]));
  }
  return bodies;
}

function parseTypesParts(parts, visibility) {
  const results = [];
  let i = 0;
  while (i < parts.length) {
    const part = parts[i].trim();
    const beginMatch = part.match(/^BEGIN\s+OF\s+([a-zA-Z0-9_]+)$/i);
    if (beginMatch) {
      const structName = beginMatch[1].toUpperCase();
      const collected = [part];
      i++;
      while (i < parts.length) {
        const cur = parts[i].trim();
        collected.push(cur);
        if (new RegExp(`^END\\s+OF\\s+${structName}$`, 'i').test(cur)) {
          i++;
          break;
        }
        i++;
      }
      results.push({
        name: structName,
        visibility,
        definition: collected.join(',\n  '),
      });
    } else {
      const m = part.match(/^([a-zA-Z0-9_]+)\s+([\s\S]+)$/);
      if (m) {
        results.push({
          name: m[1].toUpperCase(),
          visibility,
          definition: m[2].trim().replace(/\s+/g, ' '),
        });
      }
      i++;
    }
  }
  return results;
}

function parseAttributePart(part, level, visibility) {
  const clean = part.trim().replace(/\s+/g, ' ');
  const m = clean.match(/^([a-zA-Z0-9_]+)\s+([\s\S]+)$/);
  if (!m) return null;

  const name = m[1].toUpperCase();
  let rest = m[2].trim();

  let readOnly = false;
  if (/\bREAD-ONLY\b/i.test(rest)) {
    readOnly = true;
    rest = rest.replace(/\bREAD-ONLY\b/gi, '').trim();
  }

  let initialValue = '';
  const valMatch = rest.match(/\bVALUE\s+('(?:''|[^'])*'|\S+)\s*$/i);
  if (valMatch) {
    initialValue = valMatch[1].trim();
    rest = rest.slice(0, valMatch.index).trim();
  }

  let typing = 'TYPE';
  let associatedType = 'STRING';
  if (/^TYPE\s+REF\s+TO\s+/i.test(rest)) {
    typing = 'TYPE REF TO';
    associatedType = rest.replace(/^TYPE\s+REF\s+TO\s+/i, '').trim();
  } else if (/^TYPE\s+STANDARD\s+TABLE\s+OF\s+/i.test(rest) || /^TYPE\s+TABLE\s+OF\s+/i.test(rest)) {
    typing = 'TYPE';
    associatedType = rest.replace(/^TYPE\s+/i, '').trim();
  } else if (/^TYPE\s+/i.test(rest)) {
    typing = 'TYPE';
    associatedType = rest.replace(/^TYPE\s+/i, '').trim();
  } else if (/^LIKE\s+/i.test(rest)) {
    typing = 'LIKE';
    associatedType = rest.replace(/^LIKE\s+/i, '').trim();
  } else if (rest) {
    associatedType = rest;
  }

  return {
    name,
    level,
    visibility,
    readOnly,
    typing,
    associatedType: associatedType.toUpperCase(),
    initialValue,
  };
}

/**
 * Parses parameter list inside a single direction clause (IMPORTING / EXPORTING / CHANGING / RETURNING).
 */
function parseParamList(clauseText, direction) {
  const params = [];
  if (!clauseText || !clauseText.trim()) return params;

  const text = clauseText.trim().replace(/\s+/g, ' ');
  // Match each parameter declaration: [VALUE(name)|REFERENCE(name)|name] (TYPE REF TO|TYPE|LIKE) <type> [OPTIONAL] [DEFAULT <val>]
  const paramRe =
    /(?:(VALUE|REFERENCE)\s*\(\s*([a-zA-Z0-9_]+)\s*\)|([a-zA-Z0-9_]+))\s+(TYPE\s+REF\s+TO|TYPE|LIKE)\s+([a-zA-Z0-9_\->~]+(?:\s+LENGTH\s+\d+(?:\s+DECIMALS\s+\d+)?)?)(?:\s+(OPTIONAL))?(?:\s+DEFAULT\s+('(?:''|[^'])*'|\S+))?(?:\s+(OPTIONAL))?/gi;

  let m;
  while ((m = paramRe.exec(text)) !== null) {
    const passMode = (m[1] || '').toUpperCase();
    const pName = (m[2] || m[3] || '').toUpperCase();
    const typing = m[4].replace(/\s+/g, ' ').toUpperCase();
    const associatedType = m[5].trim().toUpperCase();
    const optional = Boolean(m[6] || m[8]);
    const defaultValue = m[7] ? m[7].trim() : '';

    params.push({
      name: pName,
      direction,
      passByValue: passMode === 'VALUE' || direction === 'RETURNING',
      typing,
      associatedType,
      optional,
      defaultValue,
    });
  }

  return params;
}

function parseMethodPart(part, isStatic, visibility, implBodies) {
  const clean = part.trim().replace(/\s+/g, ' ');
  const nameMatch = clean.match(/^([a-zA-Z0-9_~]+)\b([\s\S]*)$/);
  if (!nameMatch) return null;

  const name = nameMatch[1].toUpperCase();
  let rest = (nameMatch[2] || '').trim();

  let level = isStatic ? 'STATIC' : 'INSTANCE';
  if (name === 'CONSTRUCTOR') level = 'CONSTRUCTOR';
  else if (name === 'CLASS_CONSTRUCTOR') level = 'CLASS_CONSTRUCTOR';

  const isRedefinition = /\bREDEFINITION\b/i.test(rest);
  const isAbstract = /\bABSTRACT\b/i.test(rest);
  const isFinal = /\bFINAL\b/i.test(rest);

  let forEvent = '';
  let forEventOf = '';
  const forEvtMatch = rest.match(/\bFOR\s+EVENT\s+([a-zA-Z0-9_~]+)\s+OF\s+([a-zA-Z0-9_]+)/i);
  if (forEvtMatch) {
    forEvent = forEvtMatch[1].toUpperCase();
    forEventOf = forEvtMatch[2].toUpperCase();
    rest = rest.replace(forEvtMatch[0], '').trim();
  }

  // Strip standalone flags before clause splitting
  rest = rest
    .replace(/\bREDEFINITION\b/gi, '')
    .replace(/\bABSTRACT\b/gi, '')
    .replace(/\bFINAL\b/gi, '')
    .replace(/\bDEFAULT\s+(?:IGNORE|FAIL)\b/gi, '')
    .trim();

  // Split by major method signature clauses
  const clauseRe = /\b(IMPORTING|EXPORTING|CHANGING|RETURNING|RAISING|EXCEPTIONS)\b/gi;
  const markers = [];
  let cm;
  while ((cm = clauseRe.exec(rest)) !== null) {
    markers.push({ keyword: cm[1].toUpperCase(), index: cm.index, end: cm.index + cm[0].length });
  }

  const parameters = [];
  const exceptions = [];

  for (let i = 0; i < markers.length; i++) {
    const cur = markers[i];
    const nextIdx = i + 1 < markers.length ? markers[i + 1].index : rest.length;
    const chunk = rest.slice(cur.end, nextIdx).trim();

    if (['IMPORTING', 'EXPORTING', 'CHANGING', 'RETURNING'].includes(cur.keyword)) {
      parameters.push(...parseParamList(chunk, cur.keyword));
    } else if (cur.keyword === 'RAISING' || cur.keyword === 'EXCEPTIONS') {
      const tokens = chunk
        .replace(/RESUMABLE\s*\(\s*([a-zA-Z0-9_]+)\s*\)/gi, '$1')
        .split(/\s+/)
        .map((t) => t.trim().toUpperCase())
        .filter((t) => /^[A-Z][A-Z0-9_]*$/.test(t));
      exceptions.push(...tokens);
    }
  }

  return {
    name,
    level,
    visibility,
    isAbstract,
    isFinal,
    isRedefinition,
    forEvent,
    forEventOf,
    parameters,
    exceptions,
    body: implBodies.get(name) ?? '',
  };
}

function parseEventPart(part, isStatic, visibility) {
  const clean = part.trim().replace(/\s+/g, ' ');
  const m = clean.match(/^([a-zA-Z0-9_]+)\b([\s\S]*)$/);
  if (!m) return null;

  const name = m[1].toUpperCase();
  const rest = (m[2] || '').trim();
  const expMatch = rest.match(/\bEXPORTING\b([\s\S]*)$/i);
  const parameters = expMatch
    ? parseParamList(expMatch[1], 'EXPORTING').map((p) => ({
        name: p.name,
        typing: p.typing,
        associatedType: p.associatedType,
      }))
    : [];

  return {
    name,
    level: isStatic ? 'STATIC' : 'INSTANCE',
    visibility,
    parameters,
  };
}

/**
 * Loads an interface's declared methods from workspace/global/<intf>.intf.abap if present.
 */
function loadInterfaceMethods(intfName) {
  const lower = String(intfName || '').trim().toLowerCase();
  if (!lower) return [];
  const filePath = path.join(GLOBAL_DIR, `${lower}.intf.abap`);
  if (!fs.existsSync(filePath)) return [];
  try {
    const src = fs.readFileSync(filePath, 'utf8');
    const parsed = parseSource(intfName, 'INTF', src);
    return parsed.methods || [];
  } catch {
    return [];
  }
}

/**
 * Parses any Global Class (*.clas.abap) or Global Interface (*.intf.abap) into Se24ObjectModel.
 */
export function parseSource(name, objectType = null, source = '', description = '') {
  const raw = String(source || '');
  const stripped = stripAbapComments(raw);

  // Detect objectType from source if not explicitly provided
  const isIntf =
    objectType === 'INTF' ||
    (/^\s*INTERFACE\s+/im.test(stripped) && !/^\s*CLASS\s+/im.test(stripped));
  const resolvedType = isIntf ? 'INTF' : 'CLAS';

  const model = {
    name: sanitizeObjectName(name || (isIntf ? 'ZIF_NEW' : 'ZCL_NEW')),
    objectType: resolvedType,
    description: String(description || '').trim(),
    superclass: '',
    isFinal: false,
    isAbstract: false,
    instantiation: 'PUBLIC',
    isExceptionClass: false,
    interfaces: [],
    friends: [],
    types: [],
    attributes: [],
    methods: [],
    events: [],
  };

  let defBlock = '';
  const implBodies = isIntf ? new Map() : extractImplBodies(raw);

  if (isIntf) {
    const intfMatch = stripped.match(/INTERFACE\s+([a-zA-Z0-9_]+)([^.]*)\.([\s\S]*?)ENDINTERFACE\s*\./i);
    if (intfMatch) {
      model.name = intfMatch[1].toUpperCase();
      defBlock = intfMatch[3];
    }
  } else {
    const clsMatch = stripped.match(/CLASS\s+([a-zA-Z0-9_]+)\s+DEFINITION\b([^.]*)\.([\s\S]*?)ENDCLASS\s*\./i);
    if (clsMatch) {
      model.name = clsMatch[1].toUpperCase();
      const header = clsMatch[2].replace(/\s+/g, ' ').trim();
      defBlock = clsMatch[3];

      const inhMatch = header.match(/\bINHERITING\s+FROM\s+([a-zA-Z0-9_]+)/i);
      if (inhMatch) model.superclass = inhMatch[1].toUpperCase();

      model.isFinal = /\bFINAL\b/i.test(header);
      model.isAbstract = /\bABSTRACT\b/i.test(header);

      const createMatch = header.match(/\bCREATE\s+(PUBLIC|PROTECTED|PRIVATE)\b/i);
      if (createMatch) model.instantiation = createMatch[1].toUpperCase();

      const friendsMatch = header.match(/\b(?:GLOBAL\s+)?FRIENDS\s+([a-zA-Z0-9_\s]+)$/i);
      if (friendsMatch) {
        model.friends = friendsMatch[1]
          .trim()
          .split(/\s+/)
          .map((f) => f.toUpperCase())
          .filter((f) => /^[A-Z][A-Z0-9_]*$/.test(f));
      }

      model.isExceptionClass =
        /^(?:CX_|ZCX_|YCX_)/i.test(model.superclass) || /^(?:ZCX_|YCX_)/i.test(model.name);
    }
  }

  let currentVisibility = 'PUBLIC';
  const stmts = splitStatements(defBlock);

  for (const stmt of stmts) {
    const s = stmt.trim();
    if (!s) continue;

    if (/^PUBLIC\s+SECTION$/i.test(s)) {
      currentVisibility = 'PUBLIC';
      continue;
    }
    if (/^PROTECTED\s+SECTION$/i.test(s)) {
      currentVisibility = 'PROTECTED';
      continue;
    }
    if (/^PRIVATE\s+SECTION$/i.test(s)) {
      currentVisibility = 'PRIVATE';
      continue;
    }

    // INTERFACES
    if (/^INTERFACES\b/i.test(s)) {
      const isChain = /^INTERFACES\s*:/i.test(s);
      const rest = s.replace(/^INTERFACES\s*:?\s*/i, '');
      const parts = isChain ? splitChainParts(rest) : [rest];
      for (const p of parts) {
        const im = p.trim().match(/^([a-zA-Z0-9_]+)/);
        if (im) {
          const iName = im[1].toUpperCase();
          if (!model.interfaces.includes(iName)) model.interfaces.push(iName);
        }
      }
      continue;
    }

    // TYPES
    if (/^TYPES\b/i.test(s)) {
      const isChain = /^TYPES\s*:/i.test(s);
      const rest = s.replace(/^TYPES\s*:?\s*/i, '');
      const parts = isChain ? splitChainParts(rest) : [rest];
      model.types.push(...parseTypesParts(parts, currentVisibility));
      continue;
    }

    // DATA / CLASS-DATA / CONSTANTS
    const attrMatch = s.match(/^(CLASS-DATA|DATA|CONSTANTS)\s*(:)?\s*([\s\S]+)$/i);
    if (attrMatch) {
      const kw = attrMatch[1].toUpperCase();
      const level = kw === 'CLASS-DATA' ? 'STATIC' : kw === 'CONSTANTS' ? 'CONSTANT' : 'INSTANCE';
      const isChain = Boolean(attrMatch[2]);
      const parts = isChain ? splitChainParts(attrMatch[3]) : [attrMatch[3]];
      for (const p of parts) {
        const parsedAttr = parseAttributePart(p, level, currentVisibility);
        if (parsedAttr) model.attributes.push(parsedAttr);
      }
      continue;
    }

    // METHODS / CLASS-METHODS
    const methMatch = s.match(/^(CLASS-METHODS|METHODS)\s*(:)?\s*([\s\S]+)$/i);
    if (methMatch) {
      const isStatic = methMatch[1].toUpperCase() === 'CLASS-METHODS';
      const isChain = Boolean(methMatch[2]);
      const parts = isChain ? splitChainParts(methMatch[3]) : [methMatch[3]];
      for (const p of parts) {
        const parsedMeth = parseMethodPart(p, isStatic, currentVisibility, implBodies);
        if (parsedMeth) model.methods.push(parsedMeth);
      }
      continue;
    }

    // EVENTS / CLASS-EVENTS
    const evtMatch = s.match(/^(CLASS-EVENTS|EVENTS)\s*(:)?\s*([\s\S]+)$/i);
    if (evtMatch) {
      const isStatic = evtMatch[1].toUpperCase() === 'CLASS-EVENTS';
      const isChain = Boolean(evtMatch[2]);
      const parts = isChain ? splitChainParts(evtMatch[3]) : [evtMatch[3]];
      for (const p of parts) {
        const parsedEvt = parseEventPart(p, isStatic, currentVisibility);
        if (parsedEvt) model.events.push(parsedEvt);
      }
      continue;
    }
  }

  // Merge interface methods (from implBodies AND from declared interface definitions)
  if (!isIntf) {
    const existingMethods = new Set(model.methods.map((m) => m.name.toUpperCase()));

    for (const intfName of model.interfaces) {
      const intfMethods = loadInterfaceMethods(intfName);
      for (const im of intfMethods) {
        const fullName = `${intfName}~${im.name}`.toUpperCase();
        if (!existingMethods.has(fullName)) {
          existingMethods.add(fullName);
          model.methods.push({
            name: fullName,
            level: im.level || 'INSTANCE',
            visibility: 'PUBLIC',
            isAbstract: false,
            isFinal: false,
            isRedefinition: false,
            forEvent: '',
            forEventOf: '',
            parameters: im.parameters || [],
            exceptions: im.exceptions || [],
            body: implBodies.get(fullName) ?? '',
            isInterfaceMethod: true,
          });
        }
      }
    }

    // Also include any remaining implBodies entries (e.g. interface methods where interface wasn't on disk)
    for (const [mName, body] of implBodies.entries()) {
      if (!existingMethods.has(mName)) {
        existingMethods.add(mName);
        model.methods.push({
          name: mName,
          level: mName === 'CONSTRUCTOR' ? 'CONSTRUCTOR' : 'INSTANCE',
          visibility: 'PUBLIC',
          isAbstract: false,
          isFinal: false,
          isRedefinition: false,
          forEvent: '',
          forEventOf: '',
          parameters: [],
          exceptions: [],
          body,
          isInterfaceMethod: mName.includes('~'),
        });
      }
    }
  }

  return model;
}

// ---------------------------------------------------------------------------
// Code Generation (Se24ObjectModel -> ABAP source)
// ---------------------------------------------------------------------------

function formatParameterLine(p) {
  const pName = String(p.name || '').trim().toLowerCase();
  const wrapped = p.passByValue || p.direction === 'RETURNING' ? `VALUE(${pName})` : pName;
  const typing = String(p.typing || 'TYPE').trim().toUpperCase();
  const assoc = String(p.associatedType || 'STRING').trim().toLowerCase();
  const parts = [`        ${wrapped} ${typing} ${assoc}`];
  if (p.defaultValue !== undefined && String(p.defaultValue).trim() !== '') {
    parts.push(`DEFAULT ${String(p.defaultValue).trim()}`);
  } else if (p.optional && p.direction !== 'RETURNING') {
    parts.push('OPTIONAL');
  }
  return parts.join(' ');
}

function generateMethodDefLines(m) {
  const kw = m.level === 'STATIC' || m.level === 'CLASS_CONSTRUCTOR' ? 'CLASS-METHODS' : 'METHODS';
  const mName = String(m.name || '').trim().toLowerCase();

  if (m.isRedefinition) {
    return [`    ${kw} ${mName} REDEFINITION.`];
  }

  let head = `    ${kw} ${mName}`;
  if (m.isAbstract) head += ' ABSTRACT';
  else if (m.isFinal) head += ' FINAL';

  if (m.forEvent && m.forEventOf) {
    head += ` FOR EVENT ${m.forEvent.toLowerCase()} OF ${m.forEventOf.toLowerCase()}`;
  }

  const lines = [head];
  const params = Array.isArray(m.parameters) ? m.parameters : [];
  for (const dir of ['IMPORTING', 'EXPORTING', 'CHANGING', 'RETURNING']) {
    const dirParams = params.filter((p) => String(p.direction || '').toUpperCase() === dir);
    if (dirParams.length > 0) {
      lines.push(`      ${dir}`);
      for (const p of dirParams) {
        lines.push(formatParameterLine(p));
      }
    }
  }

  const excs = Array.isArray(m.exceptions) ? m.exceptions.filter((e) => String(e || '').trim()) : [];
  if (excs.length > 0) {
    lines.push(`      RAISING`);
    for (const ex of excs) {
      lines.push(`        ${String(ex).trim().toLowerCase()}`);
    }
  }

  lines[lines.length - 1] += '.';
  return lines;
}

function generateEventDefLines(ev) {
  const kw = ev.level === 'STATIC' ? 'CLASS-EVENTS' : 'EVENTS';
  const evName = String(ev.name || '').trim().toLowerCase();
  const lines = [`    ${kw} ${evName}`];
  const params = Array.isArray(ev.parameters) ? ev.parameters : [];
  if (params.length > 0) {
    lines.push('      EXPORTING');
    for (const p of params) {
      const pName = String(p.name || '').trim().toLowerCase();
      const typing = String(p.typing || 'TYPE').trim().toUpperCase();
      const assoc = String(p.associatedType || 'STRING').trim().toLowerCase();
      lines.push(`        VALUE(${pName}) ${typing} ${assoc}`);
    }
  }
  lines[lines.length - 1] += '.';
  return lines;
}

function generateAttributeDefLine(a) {
  const kw = a.level === 'STATIC' ? 'CLASS-DATA' : a.level === 'CONSTANT' ? 'CONSTANTS' : 'DATA';
  const aName = String(a.name || '').trim().toLowerCase();
  const typing = String(a.typing || 'TYPE').trim().toUpperCase();
  const assoc = String(a.associatedType || 'STRING').trim().toLowerCase();
  let line = `    ${kw} ${aName} ${typing} ${assoc}`;
  if (a.readOnly && a.level !== 'CONSTANT') {
    line += ' READ-ONLY';
  }
  if (a.initialValue !== undefined && String(a.initialValue).trim() !== '') {
    line += ` VALUE ${String(a.initialValue).trim()}`;
  } else if (a.level === 'CONSTANT') {
    line += ` VALUE ''`;
  }
  return line + '.';
}

function generateTypeDefLines(t) {
  const def = String(t.definition || '').trim();
  if (/^BEGIN\s+OF\b/i.test(def)) {
    const indented = def
      .split(/\r?\n/)
      .map((l) => `      ${l.trim()}`)
      .join('\n');
    return [`    TYPES:`, `${indented}.`];
  }
  const tName = String(t.name || '').trim().toLowerCase();
  return [`    TYPES ${tName} ${def}.`];
}

export function generateSource(rawModel) {
  const name = sanitizeObjectName(rawModel?.name || 'ZCL_NEW');
  const lowerName = name.toLowerCase();
  const objectType = String(rawModel?.objectType || 'CLAS').toUpperCase() === 'INTF' ? 'INTF' : 'CLAS';

  const interfaces = Array.isArray(rawModel?.interfaces)
    ? [...new Set(rawModel.interfaces.map((i) => String(i || '').trim().toUpperCase()).filter(Boolean))]
    : [];
  const friends = Array.isArray(rawModel?.friends)
    ? [...new Set(rawModel.friends.map((f) => String(f || '').trim().toUpperCase()).filter(Boolean))]
    : [];
  const types = Array.isArray(rawModel?.types) ? rawModel.types : [];
  const attributes = Array.isArray(rawModel?.attributes) ? rawModel.attributes : [];
  const methods = Array.isArray(rawModel?.methods) ? rawModel.methods : [];
  const events = Array.isArray(rawModel?.events) ? rawModel.events : [];

  if (objectType === 'INTF') {
    const lines = [`INTERFACE ${lowerName}`, `  PUBLIC.`, ''];
    for (const intf of interfaces) {
      lines.push(`  INTERFACES ${intf.toLowerCase()}.`);
    }
    if (interfaces.length > 0) lines.push('');

    for (const t of types) {
      lines.push(...generateTypeDefLines(t).map((l) => l.slice(2)));
    }
    if (types.length > 0) lines.push('');

    for (const a of attributes) {
      lines.push(generateAttributeDefLine(a).slice(2));
    }
    if (attributes.length > 0) lines.push('');

    for (const ev of events) {
      lines.push(...generateEventDefLines(ev).map((l) => l.slice(2)));
      lines.push('');
    }

    for (const m of methods) {
      lines.push(...generateMethodDefLines(m).map((l) => l.slice(2)));
      lines.push('');
    }

    lines.push('ENDINTERFACE.');
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  // Global Class
  let superclass = String(rawModel?.superclass || '').trim().toUpperCase();
  if (rawModel?.isExceptionClass && !superclass) {
    superclass = 'CX_STATIC_CHECK';
  }
  const isAbstract = Boolean(rawModel?.isAbstract);
  const isFinal = !isAbstract && Boolean(rawModel?.isFinal);
  const instantiation = ['PUBLIC', 'PROTECTED', 'PRIVATE'].includes(
    String(rawModel?.instantiation || 'PUBLIC').toUpperCase()
  )
    ? String(rawModel.instantiation).toUpperCase()
    : 'PUBLIC';

  const defLines = [`CLASS ${lowerName} DEFINITION`, `  PUBLIC`];
  if (superclass) defLines.push(`  INHERITING FROM ${superclass.toLowerCase()}`);
  if (isAbstract) defLines.push(`  ABSTRACT`);
  if (isFinal) defLines.push(`  FINAL`);
  defLines.push(`  CREATE ${instantiation}`);
  if (friends.length > 0) {
    defLines.push(`  GLOBAL FRIENDS ${friends.map((f) => f.toLowerCase()).join(' ')}`);
  }
  defLines[defLines.length - 1] += '.';

  const sections = ['PUBLIC', 'PROTECTED', 'PRIVATE'];
  let emittedAnySection = false;

  for (const vis of sections) {
    const secLines = [];
    if (vis === 'PUBLIC') {
      for (const intf of interfaces) {
        secLines.push(`    INTERFACES ${intf.toLowerCase()}.`);
      }
      if (interfaces.length > 0) secLines.push('');
    }

    const secTypes = types.filter((t) => String(t.visibility || 'PUBLIC').toUpperCase() === vis);
    for (const t of secTypes) {
      secLines.push(...generateTypeDefLines(t));
    }
    if (secTypes.length > 0) secLines.push('');

    const secAttrs = attributes.filter((a) => String(a.visibility || 'PRIVATE').toUpperCase() === vis);
    for (const a of secAttrs) {
      secLines.push(generateAttributeDefLine(a));
    }
    if (secAttrs.length > 0) secLines.push('');

    const secEvents = events.filter((e) => String(e.visibility || 'PUBLIC').toUpperCase() === vis);
    for (const ev of secEvents) {
      secLines.push(...generateEventDefLines(ev));
      secLines.push('');
    }

    // Do not emit interface method definitions (containing ~) in CLASS DEFINITION; INTERFACES <x>. declares them
    const secMethods = methods.filter(
      (m) =>
        String(m.visibility || 'PUBLIC').toUpperCase() === vis &&
        !String(m.name || '').includes('~') &&
        !m.isInterfaceMethod
    );
    for (const m of secMethods) {
      secLines.push(...generateMethodDefLines(m));
      secLines.push('');
    }

    const cleanedSec = secLines.join('\n').trimEnd();
    if (cleanedSec) {
      emittedAnySection = true;
      defLines.push('');
      defLines.push(`  ${vis} SECTION.`);
      defLines.push(cleanedSec);
    }
  }

  if (!emittedAnySection) {
    defLines.push('');
    defLines.push('  PUBLIC SECTION.');
  }

  defLines.push('ENDCLASS.');
  defLines.push('');
  defLines.push(`CLASS ${lowerName} IMPLEMENTATION.`);

  // Collect all methods to implement (non-abstract declared methods + interface methods + auto-stubs)
  const emittedImpl = new Set();
  const implBlocks = [];

  for (const m of methods) {
    if (m.isAbstract) continue;
    const mUpper = String(m.name || '').trim().toUpperCase();
    if (!mUpper || emittedImpl.has(mUpper)) continue;
    emittedImpl.add(mUpper);

    const bodyText = String(m.body || '').trimEnd();
    const blockLines = [`  METHOD ${mUpper.toLowerCase()}.`];
    if (bodyText) {
      for (const bl of bodyText.split(/\r?\n/)) {
        blockLines.push(bl.trim() ? `    ${bl}` : '');
      }
    }
    blockLines.push('  ENDMETHOD.');
    implBlocks.push(blockLines.join('\n'));
  }

  // Auto-populate missing interface method stubs when an interface is added
  for (const intfName of interfaces) {
    const intfMethods = loadInterfaceMethods(intfName);
    for (const im of intfMethods) {
      const fullUpper = `${intfName}~${im.name}`.toUpperCase();
      if (!emittedImpl.has(fullUpper)) {
        emittedImpl.add(fullUpper);
        implBlocks.push(`  METHOD ${fullUpper.toLowerCase()}.\n    " TODO: Implement ${fullUpper}\n  ENDMETHOD.`);
      }
    }
  }

  if (implBlocks.length > 0) {
    defLines.push(implBlocks.join('\n\n'));
  }
  defLines.push('ENDCLASS.');

  return defLines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// ---------------------------------------------------------------------------
// Workspace Read / Save / Activation Check
// ---------------------------------------------------------------------------

function extractDescriptionFromXml(xmlPath) {
  if (!fs.existsSync(xmlPath)) return '';
  try {
    const xml = fs.readFileSync(xmlPath, 'utf8');
    return xml.match(/<DESCRIPT>([^<]*)<\/DESCRIPT>/i)?.[1]?.trim() || '';
  } catch {
    return '';
  }
}

export function getObject(name) {
  ensureGlobalDir();
  const upper = sanitizeObjectName(name);
  const lower = upper.toLowerCase();

  const clasPath = path.join(GLOBAL_DIR, `${lower}.clas.abap`);
  const intfPath = path.join(GLOBAL_DIR, `${lower}.intf.abap`);

  if (fs.existsSync(clasPath)) {
    const source = fs.readFileSync(clasPath, 'utf8');
    const desc = extractDescriptionFromXml(path.join(GLOBAL_DIR, `${lower}.clas.xml`));
    const model = parseSource(upper, 'CLAS', source, desc);
    return {
      ok: true,
      model,
      source,
      path: `workspace/global/${lower}.clas.abap`,
    };
  }

  if (fs.existsSync(intfPath)) {
    const source = fs.readFileSync(intfPath, 'utf8');
    const desc = extractDescriptionFromXml(path.join(GLOBAL_DIR, `${lower}.intf.xml`));
    const model = parseSource(upper, 'INTF', source, desc);
    return {
      ok: true,
      model,
      source,
      path: `workspace/global/${lower}.intf.abap`,
    };
  }

  throw new Error(`Global class or interface '${upper}' not found in workspace/global/.`);
}

export function saveObject(model) {
  ensureGlobalDir();
  const upper = sanitizeObjectName(model?.name);
  const lower = upper.toLowerCase();
  const objectType = String(model?.objectType || 'CLAS').toUpperCase() === 'INTF' ? 'INTF' : 'CLAS';
  const ext = objectType === 'INTF' ? 'intf' : 'clas';

  const source = generateSource({ ...model, name: upper, objectType });
  const xml =
    objectType === 'INTF'
      ? generateInterfaceXml(upper, model?.description || `Global Interface ${upper}`)
      : generateClassXml(upper, model?.description || `Global Class ${upper}`);

  const abapFile = `${lower}.${ext}.abap`;
  const xmlFile = `${lower}.${ext}.xml`;

  fs.writeFileSync(path.join(GLOBAL_DIR, abapFile), source, 'utf8');
  fs.writeFileSync(path.join(GLOBAL_DIR, xmlFile), xml, 'utf8');

  invalidateStaticCache();

  const check = checkAbap({ filename: abapFile, code: source });

  return {
    ok: true,
    path: `workspace/global/${abapFile}`,
    source,
    check,
  };
}

// ---------------------------------------------------------------------------
// SE24 F8 Direct Class & Method Tester
// ---------------------------------------------------------------------------

function formatAbapLiteral(val, associatedType = 'STRING') {
  const t = String(associatedType || 'STRING').toUpperCase();
  if (val === null || val === undefined) {
    if (/^(I|INT4|INT2|INT1|P|F|DEC|CURR|QUAN|DMBTR|WRBTR|NETPR|NETWR|MENGE)/.test(t)) return '0';
    return `''`;
  }
  if (typeof val === 'boolean') {
    return val ? 'abap_true' : 'abap_false';
  }
  if (typeof val === 'number') {
    return Number.isInteger(val) ? String(val) : `'${val}'`;
  }
  const s = String(val).trim();
  if (/^(I|INT4|INT2|INT1)$/.test(t) && /^-?\d+$/.test(s)) {
    return s;
  }
  if (/^(P|F|DEC|CURR|QUAN|DMBTR|WRBTR|NETPR|NETWR|MENGE)/.test(t) && /^-?\d+$/.test(s)) {
    return s;
  }
  const escaped = String(val).replace(/'/g, "''");
  return `'${escaped}'`;
}

function resolveHarnessType(rawType, className, classTypes) {
  const t = String(rawType || 'STRING').trim().toUpperCase();
  // Keep built-in primitive types as-is
  if (/^(I|F|STRING|XSTRING|D|T|C|N|P|ABAP_BOOL|ANY|SIMPLE|CLIKE|NUMERIC)$/.test(t)) {
    if (t === 'P') return 'p LENGTH 13 DECIMALS 2';
    return t.toLowerCase();
  }
  if (/^P\s+LENGTH/i.test(t) || /^C\s+LENGTH/i.test(t) || /^N\s+LENGTH/i.test(t)) {
    return t.toLowerCase();
  }
  // If type is declared inside the class itself, qualify as <class>=><type>
  const localTypeNames = new Set((classTypes || []).map((ct) => String(ct.name || '').toUpperCase()));
  if (localTypeNames.has(t)) {
    return `${className.toLowerCase()}=>${t.toLowerCase()}`;
  }
  return t.toLowerCase();
}

function findConstructorParams(model, visited = new Set()) {
  if (!model || visited.has(model.name)) return [];
  visited.add(model.name);
  const ctor = (model.methods || []).find((m) => m.name === 'CONSTRUCTOR');
  if (ctor) {
    return (ctor.parameters || []).filter((p) => p.direction === 'IMPORTING');
  }
  if (model.superclass && !/^(CX_|CL_OBJECT)/i.test(model.superclass)) {
    try {
      const parent = getObject(model.superclass);
      return findConstructorParams(parent.model, visited);
    } catch {
      return [];
    }
  }
  return [];
}

function findMethodWithInheritance(model, targetMethodUpper, visited = new Set()) {
  if (!model || visited.has(model.name)) return null;
  visited.add(model.name);
  const found = (model.methods || []).find((m) => m.name.toUpperCase() === targetMethodUpper);
  if (found && !found.isRedefinition) return found;
  if (model.superclass) {
    try {
      const parent = getObject(model.superclass);
      const parentMeth = findMethodWithInheritance(parent.model, targetMethodUpper, visited);
      if (parentMeth) {
        return found ? { ...parentMeth, body: found.body, isRedefinition: true } : parentMeth;
      }
    } catch {
      // ignore
    }
  }
  return found || null;
}

export async function testClassMethod({
  name,
  constructorParams = {},
  methodName,
  methodParams = {},
  syUname = 'OMAR',
}) {
  const t0 = performance.now();
  const { model } = getObject(name);

  if (model.objectType !== 'CLAS') {
    return {
      ok: false,
      console: [],
      messages: [{ type: 'E', text: `${model.name} is an Interface and cannot be executed directly.` }],
      dump: null,
      timingMs: Number((performance.now() - t0).toFixed(1)),
    };
  }

  const targetUpper = String(methodName || '').trim().toUpperCase();
  if (!targetUpper) {
    return {
      ok: false,
      console: [],
      messages: [{ type: 'E', text: 'Method name is required for SE24 F8 test execution.' }],
      dump: null,
      timingMs: Number((performance.now() - t0).toFixed(1)),
    };
  }

  const method = findMethodWithInheritance(model, targetUpper);
  if (!method) {
    return {
      ok: false,
      console: [],
      messages: [{ type: 'E', text: `Method '${targetUpper}' not found on class ${model.name}.` }],
      dump: null,
      timingMs: Number((performance.now() - t0).toFixed(1)),
    };
  }

  const isStatic = method.level === 'STATIC';
  if (!isStatic && model.isAbstract) {
    return {
      ok: false,
      console: [],
      messages: [{ type: 'E', text: `Class ${model.name} is ABSTRACT and cannot be instantiated directly. Test a concrete subclass instead.` }],
      dump: null,
      timingMs: Number((performance.now() - t0).toFixed(1)),
    };
  }

  const clsLower = model.name.toLowerCase();
  const mLower = method.name.toLowerCase();

  // Case-insensitive lookup helper for user-supplied param maps
  const lookupParam = (map, paramName) => {
    if (!map || typeof map !== 'object') return undefined;
    const upper = paramName.toUpperCase();
    for (const [k, v] of Object.entries(map)) {
      if (k.toUpperCase() === upper) return v;
    }
    return undefined;
  };

  const params = method.parameters || [];
  const impParams = params.filter((p) => p.direction === 'IMPORTING');
  const expParams = params.filter((p) => p.direction === 'EXPORTING');
  const chgParams = params.filter((p) => p.direction === 'CHANGING');
  const retParam = params.find((p) => p.direction === 'RETURNING') || null;

  const harnessLines = [
    `REPORT z_se24_test_harness.`,
    `START-OF-SELECTION.`,
  ];

  // Declare output / changing / returning variables
  if (retParam) {
    const rType = resolveHarnessType(retParam.associatedType, model.name, model.types);
    harnessLines.push(`  DATA lv_se24_ret TYPE ${rType}.`);
  }
  for (const p of expParams) {
    const pType = resolveHarnessType(p.associatedType, model.name, model.types);
    harnessLines.push(`  DATA lv_se24_exp_${p.name.toLowerCase()} TYPE ${pType}.`);
  }
  for (const p of chgParams) {
    const pType = resolveHarnessType(p.associatedType, model.name, model.types);
    harnessLines.push(`  DATA lv_se24_chg_${p.name.toLowerCase()} TYPE ${pType}.`);
    const initVal = lookupParam(methodParams, p.name);
    if (initVal !== undefined && initVal !== '') {
      harnessLines.push(`  lv_se24_chg_${p.name.toLowerCase()} = ${formatAbapLiteral(initVal, p.associatedType)}.`);
    }
  }

  harnessLines.push(`  TRY.`);

  // Instantiate if instance method
  if (!isStatic) {
    const ctorImp = findConstructorParams(model);
    const ctorArgs = [];
    for (const cp of ctorImp) {
      const val = lookupParam(constructorParams, cp.name);
      if (val !== undefined && val !== '') {
        ctorArgs.push(`${cp.name.toLowerCase()} = ${formatAbapLiteral(val, cp.associatedType)}`);
      } else if (!cp.optional && !cp.defaultValue) {
        ctorArgs.push(`${cp.name.toLowerCase()} = ${formatAbapLiteral('', cp.associatedType)}`);
      }
    }
    if (ctorArgs.length > 0) {
      harnessLines.push(`      DATA(lo_se24_obj) = NEW ${clsLower}( ${ctorArgs.join(' ')} ).`);
    } else {
      harnessLines.push(`      DATA(lo_se24_obj) = NEW ${clsLower}( ).`);
    }
  }

  // Build method invocation
  const callTarget = isStatic ? `${clsLower}=>${mLower}` : `lo_se24_obj->${mLower}`;
  const callClauses = [];

  const impArgList = [];
  for (const p of impParams) {
    const val = lookupParam(methodParams, p.name);
    if (val !== undefined && val !== '') {
      impArgList.push(`${p.name.toLowerCase()} = ${formatAbapLiteral(val, p.associatedType)}`);
    } else if (!p.optional && !p.defaultValue) {
      impArgList.push(`${p.name.toLowerCase()} = ${formatAbapLiteral('', p.associatedType)}`);
    }
  }

  if (impArgList.length > 0) {
    callClauses.push(`EXPORTING ${impArgList.join(' ')}`);
  }
  if (expParams.length > 0) {
    callClauses.push(
      `IMPORTING ${expParams.map((p) => `${p.name.toLowerCase()} = lv_se24_exp_${p.name.toLowerCase()}`).join(' ')}`
    );
  }
  if (chgParams.length > 0) {
    callClauses.push(
      `CHANGING ${chgParams.map((p) => `${p.name.toLowerCase()} = lv_se24_chg_${p.name.toLowerCase()}`).join(' ')}`
    );
  }
  if (retParam) {
    callClauses.push(`RECEIVING ${retParam.name.toLowerCase()} = lv_se24_ret`);
  }

  if (callClauses.length > 0) {
    harnessLines.push(`      ${callTarget}( ${callClauses.join(' ')} ).`);
  } else {
    harnessLines.push(`      ${callTarget}( ).`);
  }

  // Emit structured output markers via CL_DEMO_OUTPUT=>WRITE (handles scalars, structs, AND tables!)
  if (retParam) {
    harnessLines.push(`      cl_demo_output=>write( data = lv_se24_ret name = '__SE24_RET__|${retParam.name}' ).`);
  }
  for (const p of expParams) {
    harnessLines.push(
      `      cl_demo_output=>write( data = lv_se24_exp_${p.name.toLowerCase()} name = '__SE24_EXP__|${p.name}' ).`
    );
  }
  for (const p of chgParams) {
    harnessLines.push(
      `      cl_demo_output=>write( data = lv_se24_chg_${p.name.toLowerCase()} name = '__SE24_CHG__|${p.name}' ).`
    );
  }

  harnessLines.push(`    CATCH cx_root INTO DATA(lx_se24_err).`);
  harnessLines.push(`      DATA(lv_se24_exc_txt) = lx_se24_err->get_text( ).`);
  harnessLines.push(`      cl_demo_output=>write( data = lv_se24_exc_txt name = '__SE24_EXC__' ).`);
  harnessLines.push(`  ENDTRY.`);

  const harnessCode = harnessLines.join('\n') + '\n';
  const runRes = await runAbapProgram({
    filename: 'z_se24_test_harness.prog.abap',
    code: harnessCode,
    syUname,
  });

  // Extract structured markers from console output
  let returning = undefined;
  const exporting = {};
  const changing = {};
  const cleanConsole = [];
  let raisedException = null;

  let currentTarget = null;
  for (const line of runRes.console || []) {
    if (line.startsWith('__SE24_RET__|')) {
      const colonIdx = line.indexOf(': ');
      const val = colonIdx >= 0 ? line.slice(colonIdx + 2) : '';
      returning = val;
      currentTarget = { kind: 'RET' };
    } else if (line.startsWith('__SE24_EXP__|')) {
      const colonIdx = line.indexOf(': ');
      const header = colonIdx >= 0 ? line.slice(0, colonIdx) : line;
      const pName = header.split('|')[1] || 'EXP';
      exporting[pName] = colonIdx >= 0 ? line.slice(colonIdx + 2) : '';
      currentTarget = { kind: 'EXP', name: pName };
    } else if (line.startsWith('__SE24_CHG__|')) {
      const colonIdx = line.indexOf(': ');
      const header = colonIdx >= 0 ? line.slice(0, colonIdx) : line;
      const pName = header.split('|')[1] || 'CHG';
      changing[pName] = colonIdx >= 0 ? line.slice(colonIdx + 2) : '';
      currentTarget = { kind: 'CHG', name: pName };
    } else if (line.startsWith('__SE24_EXC__')) {
      const colonIdx = line.indexOf(': ');
      raisedException = colonIdx >= 0 ? line.slice(colonIdx + 2) : 'Exception raised';
      currentTarget = null;
    } else if (currentTarget && (line.includes(' | ') || line.startsWith('---'))) {
      // Multi-line table formatted by CL_DEMO_OUTPUT
      if (currentTarget.kind === 'RET') returning = `${returning}\n${line}`;
      else if (currentTarget.kind === 'EXP') exporting[currentTarget.name] = `${exporting[currentTarget.name]}\n${line}`;
      else if (currentTarget.kind === 'CHG') changing[currentTarget.name] = `${changing[currentTarget.name]}\n${line}`;
    } else {
      currentTarget = null;
      cleanConsole.push(line);
    }
  }

  const messages = [...(runRes.messages || [])];
  if (raisedException) {
    messages.push({ type: 'E', text: `Exception raised: ${raisedException}` });
  }

  return {
    ok: runRes.ok && !raisedException && !runRes.dump,
    returning,
    exporting,
    changing,
    exception: raisedException,
    console: cleanConsole,
    messages,
    dump: runRes.dump || null,
    timingMs: Number((performance.now() - t0).toFixed(1)),
  };
}
