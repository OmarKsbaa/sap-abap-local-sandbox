import fs from 'fs';
import path from 'path';
import { WORKSPACE_DIR } from './registry.mjs';

export const FORMS_DIR = path.join(WORKSPACE_DIR, 'forms');

function ensureFormsDir() {
  if (!fs.existsSync(FORMS_DIR)) {
    fs.mkdirSync(FORMS_DIR, { recursive: true });
  }
}

export function sanitizeFormName(name) {
  const clean = String(name || '')
    .trim()
    .replace(/\.form\.json$/i, '')
    .toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,39}$/.test(clean)) {
    throw new Error(
      `Invalid form name '${name}'. Use letters, digits, and underscores starting with a letter (e.g. ZIST_AF_MY_FORM).`
    );
  }
  return clean;
}

function getFormPath(upperName) {
  return path.join(FORMS_DIR, `${upperName.toLowerCase()}.form.json`);
}

export function normalizeFormModel(raw = {}) {
  const name = sanitizeFormName(raw.name || 'ZIST_AF_CUSTOM');
  const interfaceName = String(raw.interfaceName || name.replace(/^ZIST_AF_/i, 'ZIST_IF_')).trim().toUpperCase();

  const importParams = Array.isArray(raw.importParams) && raw.importParams.length > 0
    ? raw.importParams
        .filter((p) => p && String(p.name || '').trim())
        .map((p) => ({
          name: String(p.name).trim().toUpperCase(),
          type: String(p.type || 'STRING').trim().toUpperCase(),
        }))
    : [
        { name: 'IS_HEAD', type: 'ZIST_S_FI_HEAD' },
        { name: 'IT_LINES', type: 'ZIST_TT_FI_LINE' },
        { name: 'IV_UNAME', type: 'SYUNAME' },
      ];

  const headerFields = Array.isArray(raw.headerFields)
    ? raw.headerFields
        .filter((f) => f && (String(f.label || '').trim() || String(f.template || '').trim()))
        .map((f) => ({
          label: String(f.label || '').trim(),
          template: String(f.template || '').trim(),
        }))
    : [];

  const tableColumns = Array.isArray(raw.tableColumns)
    ? raw.tableColumns
        .filter((c) => c && String(c.field || '').trim())
        .map((c) => ({
          field: String(c.field).trim().toUpperCase(),
          label: String(c.label || c.field).trim(),
          align: ['left', 'center', 'right'].includes(String(c.align || '').toLowerCase())
            ? String(c.align).toLowerCase()
            : c.isAmount
            ? 'right'
            : 'left',
          isAmount: Boolean(c.isAmount),
        }))
    : [];

  const totalsFields = Array.isArray(raw.totalsFields)
    ? raw.totalsFields
        .filter((t) => t && (String(t.label || '').trim() || String(t.field || '').trim()))
        .map((t) => ({
          label: String(t.label || t.field || '').trim(),
          field: String(t.field || '').trim().toUpperCase(),
        }))
    : [];

  const conditionalBlocks = Array.isArray(raw.conditionalBlocks)
    ? raw.conditionalBlocks
        .filter((b) => b && String(b.text || '').trim())
        .map((b) => ({
          text: String(b.text).trim(),
          hideWhen: b.hideWhen
            ? {
                param: String(b.hideWhen.param || 'IV_UNAME').trim().toUpperCase(),
                operator: String(b.hideWhen.operator || '=').trim().toUpperCase(),
                value: String(b.hideWhen.value ?? '').trim(),
              }
            : null,
        }))
    : [];

  return {
    name,
    interfaceName,
    title: String(raw.title || name).trim(),
    subtitle: String(raw.subtitle || '').trim(),
    showLogo: raw.showLogo !== false,
    logoText: String(raw.logoText || 'SAP').trim(),
    importParams,
    headerFields,
    tableBinding: String(raw.tableBinding || 'IT_LINES').trim().toUpperCase(),
    repeatHeaderOnNewPage: raw.repeatHeaderOnNewPage !== false,
    tableColumns,
    totalsFields,
    conditionalBlocks,
    footerLeft: raw.footerLeft !== undefined ? String(raw.footerLeft) : 'Prepared by: ______________________',
    footerRight: raw.footerRight !== undefined ? String(raw.footerRight) : 'Reviewed by: ______________________',
    showPageNumbers: raw.showPageNumbers !== false,
  };
}

/**
 * Generates the exact SAP 4-FM Adobe Forms Driver ABAP snippet for a custom form.
 */
export function generateDriverSnippet(formModel) {
  const form = normalizeFormModel(formModel);
  const paramLines = form.importParams.map((p) => {
    const pLower = p.name.toLowerCase();
    let varExpr = `l_${pLower}`;
    if (p.name === 'IV_UNAME') varExpr = 'sy-uname';
    else if (p.name.startsWith('IS_')) varExpr = `ls_${pLower.slice(3)}`;
    else if (p.name.startsWith('IT_')) varExpr = `lt_${pLower.slice(3)}`;
    else if (p.name.startsWith('IV_')) varExpr = `lv_${pLower.slice(3)}`;
    return `      ${pLower.padEnd(14, ' ')} = ${varExpr}`;
  });

  const declLines = form.importParams
    .filter((p) => p.name !== 'IV_UNAME')
    .map((p) => {
      const pLower = p.name.toLowerCase();
      let varName = `l_${pLower}`;
      if (p.name.startsWith('IS_')) varName = `ls_${pLower.slice(3)}`;
      else if (p.name.startsWith('IT_')) varName = `lt_${pLower.slice(3)}`;
      else if (p.name.startsWith('IV_')) varName = `lv_${pLower.slice(3)}`;
      return `DATA ${varName.padEnd(14, ' ')} TYPE ${p.type.toLowerCase()}.`;
    });

  return [
    `*&---------------------------------------------------------------------*`,
    `*& Adobe Form Driver Snippet for ${form.name} (Interface: ${form.interfaceName})`,
    `*&---------------------------------------------------------------------*`,
    `DATA lv_fm          TYPE funcname.`,
    `DATA ls_outparams   TYPE sfpoutputparams.`,
    `DATA ls_docparams   TYPE sfpdocparams.`,
    `DATA ls_formoutput  TYPE fpformoutput.`,
    ...declLines,
    ``,
    `ls_outparams-preview = abap_true.`,
    `ls_outparams-nodialog = abap_true.`,
    ``,
    `CALL FUNCTION 'FP_FUNCTION_MODULE_NAME'`,
    `  EXPORTING`,
    `    i_name     = '${form.name}'`,
    `  IMPORTING`,
    `    e_funcname = lv_fm.`,
    ``,
    `CALL FUNCTION 'FP_JOB_OPEN'`,
    `  CHANGING`,
    `    ie_outputparams = ls_outparams.`,
    ``,
    `CALL FUNCTION lv_fm`,
    `  EXPORTING`,
    `    /1bcdwb/docparams  = ls_docparams`,
    ...paramLines,
    `  IMPORTING`,
    `    /1bcdwb/formoutput = ls_formoutput.`,
    ``,
    `CALL FUNCTION 'FP_JOB_CLOSE'.`,
  ].join('\n');
}

export function listForms() {
  ensureFormsDir();
  const entries = fs.readdirSync(FORMS_DIR, { withFileTypes: true });
  const forms = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.form.json')) continue;
    const full = path.join(FORMS_DIR, entry.name);
    try {
      const raw = JSON.parse(fs.readFileSync(full, 'utf8'));
      const form = normalizeFormModel(raw);
      forms.push({
        name: form.name,
        title: form.title,
        interfaceName: form.interfaceName,
        path: `workspace/forms/${entry.name}`,
      });
    } catch {
      // skip malformed JSON
    }
  }
  forms.sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, forms };
}

export function loadFormByName(name) {
  if (!name) return null;
  let upper;
  try {
    upper = sanitizeFormName(name);
  } catch {
    return null;
  }
  ensureFormsDir();
  const full = getFormPath(upper);
  if (!fs.existsSync(full)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(full, 'utf8'));
    return normalizeFormModel(raw);
  } catch {
    return null;
  }
}

export function getForm(name) {
  const upper = sanitizeFormName(name);
  const form = loadFormByName(upper);
  if (!form) {
    throw new Error(`Form '${upper}' not found in workspace/forms/.`);
  }
  return {
    ok: true,
    form,
    driverSnippet: generateDriverSnippet(form),
  };
}

export function saveForm(rawForm) {
  ensureFormsDir();
  const form = normalizeFormModel(rawForm);
  const full = getFormPath(form.name);
  fs.writeFileSync(full, JSON.stringify(form, null, 2) + '\n', 'utf8');
  return {
    ok: true,
    form,
    driverSnippet: generateDriverSnippet(form),
  };
}

export function deleteForm(name) {
  ensureFormsDir();
  const upper = sanitizeFormName(name);
  const full = getFormPath(upper);
  if (fs.existsSync(full)) {
    fs.unlinkSync(full);
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Live Data Binding & Rendering
// ---------------------------------------------------------------------------

function normalizeLiveData(liveData = {}) {
  const upperMap = {};
  if (liveData && typeof liveData === 'object') {
    for (const [k, v] of Object.entries(liveData)) {
      const uk = String(k).toUpperCase();
      if (Array.isArray(v)) {
        upperMap[uk] = v.map((row) => {
          if (row && typeof row === 'object' && !Array.isArray(row)) {
            const r = {};
            for (const [rk, rv] of Object.entries(row)) {
              r[String(rk).toUpperCase()] = rv;
            }
            return r;
          }
          return { VALUE: row };
        });
      } else if (v && typeof v === 'object') {
        const s = {};
        for (const [sk, sv] of Object.entries(v)) {
          s[String(sk).toUpperCase()] = sv;
        }
        upperMap[uk] = s;
      } else {
        upperMap[uk] = v;
      }
    }
  }
  return upperMap;
}

function getPrimaryHead(dataMap) {
  for (const key of ['IS_HEAD', 'IS_HEADER', 'GS_HEAD', 'HEADER', 'HEAD']) {
    if (dataMap[key] && typeof dataMap[key] === 'object' && !Array.isArray(dataMap[key])) {
      return dataMap[key];
    }
  }
  for (const [k, v] of Object.entries(dataMap)) {
    if (k.startsWith('IS_') && v && typeof v === 'object' && !Array.isArray(v)) {
      return v;
    }
  }
  return {};
}

function resolveExpression(expr, dataMap, primaryHead) {
  const clean = String(expr || '').trim().replace(/^\{|\}$/g, '').trim().toUpperCase();
  if (!clean) return '';

  // Case 1: PARAM-FIELD (e.g. IS_HEAD-BELNR)
  const dashIdx = clean.indexOf('-');
  if (dashIdx > 0) {
    const paramName = clean.slice(0, dashIdx).trim();
    const fieldName = clean.slice(dashIdx + 1).trim();
    const container = dataMap[paramName];
    if (container && typeof container === 'object' && !Array.isArray(container)) {
      if (fieldName in container) return container[fieldName];
    }
    // Fallback to primaryHead if paramName is IS_HEAD-like
    if (primaryHead && fieldName in primaryHead) {
      return primaryHead[fieldName];
    }
    return '';
  }

  // Case 2: Direct scalar param (e.g. IV_UNAME)
  if (clean in dataMap && (typeof dataMap[clean] !== 'object' || dataMap[clean] === null)) {
    return dataMap[clean];
  }

  // Case 3: Field in primaryHead (e.g. {BELNR})
  if (primaryHead && clean in primaryHead) {
    return primaryHead[clean];
  }

  return '';
}

function substituteTemplate(template, dataMap, primaryHead) {
  return String(template || '').replace(/\{([^}]+)\}/g, (_, token) => {
    const val = resolveExpression(token, dataMap, primaryHead);
    return val === null || val === undefined ? '' : String(val);
  });
}

function evaluateCondition(hideWhen, dataMap, primaryHead) {
  if (!hideWhen || !hideWhen.param) return false;
  const rawLeft = resolveExpression(hideWhen.param, dataMap, primaryHead);
  const leftStr = String(rawLeft ?? '').trim().toUpperCase();
  const rightStr = String(hideWhen.value ?? '').trim().toUpperCase();
  const op = String(hideWhen.operator || '=').trim().toUpperCase();

  const leftNum = Number(rawLeft);
  const rightNum = Number(hideWhen.value);
  const bothNumeric =
    leftStr !== '' && rightStr !== '' && !Number.isNaN(leftNum) && !Number.isNaN(rightNum);

  switch (op) {
    case '=':
    case 'EQ':
    case '==':
      return bothNumeric ? leftNum === rightNum : leftStr === rightStr;
    case '<>':
    case '!=':
    case 'NE':
      return bothNumeric ? leftNum !== rightNum : leftStr !== rightStr;
    case '>':
    case 'GT':
      return bothNumeric ? leftNum > rightNum : leftStr > rightStr;
    case '<':
    case 'LT':
      return bothNumeric ? leftNum < rightNum : leftStr < rightStr;
    case '>=':
    case 'GE':
      return bothNumeric ? leftNum >= rightNum : leftStr >= rightStr;
    case '<=':
    case 'LE':
      return bothNumeric ? leftNum <= rightNum : leftStr <= rightStr;
    case 'CONTAINS':
    case 'CS':
      return leftStr.includes(rightStr);
    case 'INITIAL':
      return leftStr === '' || leftStr === '0';
    case 'NOT_INITIAL':
      return leftStr !== '' && leftStr !== '0';
    default:
      return leftStr === rightStr;
  }
}

export function renderCustomForm(formModel, liveData = {}) {
  const form = normalizeFormModel(formModel);
  const dataMap = normalizeLiveData(liveData);
  const primaryHead = getPrimaryHead(dataMap);

  const unameVal = String(
    dataMap.IV_UNAME ?? dataMap.SY_UNAME ?? dataMap.UNAME ?? primaryHead.UNAME ?? 'OMAR'
  )
    .trim()
    .toUpperCase();
  dataMap.IV_UNAME = unameVal;

  // 1. Header fields with {PARAM-FIELD} substitution
  const headerFields = form.headerFields.map((hf) => ({
    label: hf.label,
    template: hf.template,
    value: substituteTemplate(hf.template, dataMap, primaryHead),
  }));

  // 2. Table rows binding
  const bindingKey = form.tableBinding || 'IT_LINES';
  let boundRows = Array.isArray(dataMap[bindingKey])
    ? dataMap[bindingKey]
    : Array.isArray(dataMap.IT_LINES)
    ? dataMap.IT_LINES
    : Array.isArray(dataMap.IT_ITEMS)
    ? dataMap.IT_ITEMS
    : [];

  // Fallback columns if form didn't specify any
  const tableColumns =
    form.tableColumns.length > 0
      ? form.tableColumns
      : boundRows.length > 0
      ? Object.keys(boundRows[0]).map((k) => ({
          field: k,
          label: k,
          align: typeof boundRows[0][k] === 'number' ? 'right' : 'left',
          isAmount: typeof boundRows[0][k] === 'number',
        }))
      : [];

  // 3. Totals fields
  const totals = form.totalsFields.map((tf) => {
    let val = resolveExpression(tf.field, dataMap, primaryHead);
    if (val === '' || val === undefined || val === null) {
      // Try summing the column across boundRows if field matches a row column
      const colName = tf.field.includes('-') ? tf.field.split('-').pop() : tf.field;
      if (boundRows.length > 0 && colName in boundRows[0]) {
        const sum = boundRows.reduce((acc, r) => acc + (Number(r[colName]) || 0), 0);
        val = Math.round(sum * 100) / 100;
      } else {
        val = 0;
      }
    }
    return {
      label: tf.label,
      field: tf.field,
      value: val,
    };
  });

  // 4. Conditional blocks
  const conditionalNotices = form.conditionalBlocks.map((blk) => {
    const hidden = evaluateCondition(blk.hideWhen, dataMap, primaryHead);
    return {
      text: blk.text,
      visible: !hidden,
      hidden,
      hideWhen: blk.hideWhen,
    };
  });

  // Backward-compatible Phase 1 internal copy flags
  const internalBlock = conditionalNotices.find((n) => /internal copy/i.test(n.text)) || conditionalNotices[0];
  const hideInternalCopy = internalBlock ? internalBlock.hidden : unameVal === 'ISLAM';
  const internalNotice = internalBlock
    ? internalBlock.text
    : 'Internal copy - for accounting use only';

  return {
    isCustomSfp: true,
    formName: form.name,
    interfaceName: form.interfaceName,
    title: form.title,
    subtitle: form.subtitle,
    showLogo: form.showLogo,
    logoText: form.logoText,
    headerFields,
    tableBinding: bindingKey,
    tableColumns,
    rows: boundRows,
    totals,
    conditionalNotices,
    footerLeft: form.footerLeft,
    footerRight: form.footerRight,
    showPageNumbers: form.showPageNumbers,
    repeatHeaderOnNewPage: form.repeatHeaderOnNewPage,
    // Backward-compatible Phase 1 fields
    head: primaryHead,
    header: primaryHead,
    lines: boundRows,
    ivUname: unameVal,
    isIslam: unameVal === 'ISLAM',
    hideInternalCopy,
    showInternalCopy: !hideInternalCopy,
    internalNotice,
  };
}

/**
 * Generates realistic sample data when previewing a form in Mini-SFP Designer without live ABAP data.
 */
export function buildSampleDataForForm(formModel, userSample = null) {
  const form = normalizeFormModel(formModel);
  const sampleHead = {
    BUKRS: '3310',
    BELNR: '5000000000',
    GJAHR: '2022',
    BLART: 'WE',
    BUDAT: '20220505',
    BLDAT: '20261201',
    LIFNR: '33300082',
    NAME1: 'Domestic AE Supplier',
    EBELN: '4500000005',
    BEDAT: '20261201',
    BSART: 'NB',
    HWAER: 'AED',
    WAERS: 'AED',
    DEBIT: 1000,
    CREDIT: 1000,
    NETWR: 7600,
    TOTAL: 8664,
    VAT: 1064,
    USNAM: 'OMAR',
  };

  const sampleLines = [
    {
      BUZEI: '001',
      EBELP: '00010',
      SHKZG: 'S',
      HKONT: '13600000',
      MATNR: '1',
      MAKTX: 'test ptp',
      MENGE: 10,
      MEINS: 'PC',
      NETPR: 100,
      NETWR: 1000,
      DMBTR: 1000,
      WAERS: 'AED',
      KTOSL: 'BSX',
    },
    {
      BUZEI: '002',
      EBELP: '00020',
      SHKZG: 'H',
      HKONT: '21120000',
      MATNR: 'SG-CFP-ADAPTER',
      MAKTX: 'Adapter',
      MENGE: 10,
      MEINS: 'EA',
      NETPR: 100,
      NETWR: 1000,
      DMBTR: 1000,
      WAERS: 'AED',
      KTOSL: 'WRX',
    },
  ];

  const base = {
    IS_HEAD: sampleHead,
    [form.tableBinding || 'IT_LINES']: sampleLines,
    IT_LINES: sampleLines,
    IV_UNAME: 'OMAR',
  };

  if (userSample && typeof userSample === 'object') {
    const uNorm = normalizeLiveData(userSample);
    for (const [k, v] of Object.entries(uNorm)) {
      if (k === 'IS_HEAD' && v && typeof v === 'object' && !Array.isArray(v)) {
        base.IS_HEAD = { ...sampleHead, ...v };
      } else {
        base[k] = v;
      }
    }
    if (uNorm.IT_LINES && !uNorm[form.tableBinding]) {
      base[form.tableBinding] = uNorm.IT_LINES;
    }
  }

  return base;
}

export function previewForm(formModel, sampleData = null) {
  const merged = buildSampleDataForForm(formModel, sampleData);
  const voucher = renderCustomForm(formModel, merged);
  return {
    ok: true,
    renderedVouchers: [voucher],
  };
}
