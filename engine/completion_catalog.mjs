import * as abaplint from '@abaplint/core';
import { buildRegistry } from './registry.mjs';

let cachedCatalog = null;

export function invalidateCompletionCatalog() {
  cachedCatalog = null;
}

function extractTypeName(abapType) {
  if (!abapType) return '';
  if (typeof abapType.getQualifiedName === 'function') {
    const q = abapType.getQualifiedName();
    if (q) return String(q).toUpperCase();
  }
  if (typeof abapType.getType === 'function') {
    const inner = abapType.getType();
    if (inner && typeof inner.getQualifiedName === 'function') {
      const q = inner.getQualifiedName();
      if (q) return String(q).toUpperCase();
    }
  }
  if (typeof abapType.toText === 'function') {
    return String(abapType.toText(0) || '').toUpperCase();
  }
  return '';
}

function extractReturningClass(retParam) {
  if (!retParam) return '';
  const t = retParam.getType?.();
  if (!t) return '';
  const ctorName = t.constructor?.name || '';
  if (ctorName === 'ObjectReferenceType' && typeof t.getQualifiedName === 'function') {
    return String(t.getQualifiedName() || '').toUpperCase();
  }
  const q = extractTypeName(t);
  return q;
}

function visibilityName(vis) {
  if (vis === abaplint.Visibility.Public || vis === 3 || vis === 'Public') return 'PUBLIC';
  if (vis === abaplint.Visibility.Protected || vis === 2 || vis === 'Protected') return 'PROTECTED';
  return 'PRIVATE';
}

function extractObjectDefMetadata(def, kind) {
  const name = String(def.getName() || '').toUpperCase();
  const superclass = kind === 'CLAS' && typeof def.getSuperClass === 'function'
    ? String(def.getSuperClass() || '').toUpperCase()
    : '';
  const interfaces = typeof def.getImplementing === 'function'
    ? def.getImplementing().map((i) => String(i.name || '').toUpperCase()).filter(Boolean)
    : [];

  const isAbstract = kind === 'CLAS' && typeof def.isAbstract === 'function' ? Boolean(def.isAbstract()) : false;
  const isFinal = kind === 'CLAS' && typeof def.isFinal === 'function' ? Boolean(def.isFinal()) : false;
  const isException = kind === 'CLAS' && typeof def.isException === 'function'
    ? Boolean(def.isException())
    : /^Z?CX_/i.test(name);

  const methods = [];
  const mdefs = def.getMethodDefinitions?.();
  if (mdefs && typeof mdefs.getAll === 'function') {
    for (const m of Array.from(mdefs.getAll())) {
      const p = m.getParameters();
      const ret = p.getReturning?.();
      const retType = extractReturningClass(ret);
      const retIsRef = Boolean(ret?.getType?.()?.constructor?.name === 'ObjectReferenceType');
      methods.push({
        name: String(m.getName() || '').toUpperCase(),
        isStatic: Boolean(m.isStatic?.()),
        visibility: visibilityName(m.getVisibility?.()),
        returningName: ret ? String(ret.getName() || '').toLowerCase() : '',
        returningType: retType,
        returningIsRef: retIsRef,
        importing: (p.getImporting?.() || []).map((x) => ({
          name: String(x.getName() || '').toLowerCase(),
          type: extractTypeName(x.getType?.()),
          optional: Boolean(p.getDefaultParameter?.(x.getName?.())),
        })),
        exporting: (p.getExporting?.() || []).map((x) => ({
          name: String(x.getName() || '').toLowerCase(),
          type: extractTypeName(x.getType?.()),
        })),
        changing: (p.getChanging?.() || []).map((x) => ({
          name: String(x.getName() || '').toLowerCase(),
          type: extractTypeName(x.getType?.()),
        })),
        raising: (m.getRaising?.() || []).map((r) => String(r || '').toUpperCase()),
      });
    }
  }

  const attributes = [];
  const adefs = def.getAttributes?.();
  if (adefs) {
    const pushAttrs = (list, isStatic, isConstant) => {
      for (const a of list || []) {
        const at = a.getType?.();
        const isRef = Boolean(at?.constructor?.name === 'ObjectReferenceType');
        attributes.push({
          name: String(a.getName() || '').toUpperCase(),
          isStatic,
          isConstant,
          visibility: visibilityName(a.getVisibility?.()),
          type: extractTypeName(at),
          isRef,
        });
      }
    };
    pushAttrs(adefs.getInstance?.(), false, false);
    pushAttrs(adefs.getStatic?.(), true, false);
    pushAttrs(adefs.getConstants?.(), true, true);
  }

  const events = [];
  for (const ev of def.getEvents?.() || []) {
    events.push({
      name: String(ev.getName() || '').toUpperCase(),
      isStatic: false,
      visibility: visibilityName(ev.getVisibility?.()),
      params: (ev.getParameters?.() || []).map((p) => ({
        name: String(p.getName() || '').toLowerCase(),
        type: extractTypeName(p.getType?.()),
      })),
    });
  }

  const types = [];
  const tdefs = def.getTypeDefinitions?.();
  if (tdefs && typeof tdefs.getAll === 'function') {
    for (const t of Array.from(tdefs.getAll())) {
      types.push({
        name: String(t.type?.getName?.() || t.getName?.() || '').toUpperCase(),
        visibility: visibilityName(t.visibility),
      });
    }
  }

  return {
    name,
    kind,
    superclass,
    interfaces,
    isAbstract,
    isFinal,
    isException,
    methods,
    attributes,
    events,
    types: types.filter((x) => x.name),
  };
}

export function getCompletionCatalog() {
  if (cachedCatalog) return cachedCatalog;

  const { reg } = buildRegistry({});
  const classes = {};
  const functionModules = [];
  const dataElements = [];
  const structures = {};

  for (const obj of reg.getObjects()) {
    const objType = obj.getType();
    const objName = String(obj.getName() || '').toUpperCase();

    if (objType === 'CLAS' || objType === 'INTF') {
      try {
        const spag = new abaplint.SyntaxLogic(reg, obj).run().spaghetti;
        const gScope = spag.getTop()?.getChildren?.()?.[0];
        const def = objType === 'CLAS'
          ? gScope?.findClassDefinition?.(objName)
          : gScope?.findInterfaceDefinition?.(objName);
        if (def) {
          classes[objName] = extractObjectDefMetadata(def, objType);
        }
      } catch {
        // Skip malformed object without crashing catalog
      }
    } else if (objType === 'FUGR') {
      try {
        for (const mod of obj.getModules?.() || []) {
          const fmName = String(mod.getName?.() || '').toUpperCase();
          if (!fmName) continue;
          const params = mod.getParameters?.() || [];
          functionModules.push({
            name: fmName,
            params: params.map((p) => ({
              name: String(p.name || '').toLowerCase(),
              dir: String(p.direction || '').toUpperCase(),
              type: String(p.type || '').toUpperCase(),
            })),
          });
        }
      } catch {
        // ignore
      }
    } else if (objType === 'DTEL') {
      try {
        const dType = obj.parseType?.(reg);
        dataElements.push({
          name: objName,
          type: extractTypeName(dType) || 'DTEL',
          desc: String(obj.getDescription?.() || ''),
        });
      } catch {
        dataElements.push({ name: objName, type: 'DTEL', desc: '' });
      }
    } else if (objType === 'TABL') {
      try {
        const tType = obj.parseType?.(reg);
        const comps = typeof tType?.getComponents === 'function' ? tType.getComponents() : [];
        if (comps.length > 0) {
          structures[objName] = {
            name: objName,
            category: String(obj.getTableCategory?.() || ''),
            columns: comps.map((c) => ({
              name: String(c.name || '').toUpperCase(),
              type: extractTypeName(c.type) || '',
            })),
          };
        }
      } catch {
        // ignore
      }
    }
  }

  // Ensure standard conversion exits are always available in FM completion
  for (const extraFm of ['CONVERSION_EXIT_ALPHA_INPUT', 'CONVERSION_EXIT_ALPHA_OUTPUT', 'REUSE_ALV_FIELDCATALOG_MERGE']) {
    if (!functionModules.some((f) => f.name === extraFm)) {
      functionModules.push({ name: extraFm, params: [] });
    }
  }

  cachedCatalog = {
    classes,
    functionModules,
    dataElements,
    structures,
  };
  return cachedCatalog;
}
