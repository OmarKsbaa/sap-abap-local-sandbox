import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as abaplint from '@abaplint/core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SANDBOX_ROOT = path.resolve(__dirname, '..');
export const DDIC_DIR = path.join(SANDBOX_ROOT, 'ddic');
export const STDLIB_DIR = path.join(SANDBOX_ROOT, 'stdlib');
export const WORKSPACE_DIR = path.join(SANDBOX_ROOT, 'workspace');
export const GLOBAL_DIR = path.join(WORKSPACE_DIR, 'global');
export const PROGRAMS_DIR = path.join(WORKSPACE_DIR, 'programs');
export const FSDS_DIR = path.join(WORKSPACE_DIR, 'fsds');
export const DB_DIR = path.join(SANDBOX_ROOT, 'db');
export const DATA_DIR = path.join(SANDBOX_ROOT, 'data');

let cachedStaticFiles = null;
let cachedConfig = null;

function walkFiles(dir, prefix = '') {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, rel));
    } else if (entry.isFile()) {
      results.push({ full, rel: rel.replace(/\\/g, '/') });
    }
  }
  return results;
}

export function getAbaplintConfig() {
  if (cachedConfig) return cachedConfig;
  const cfgPath = path.join(SANDBOX_ROOT, 'abaplint.json');
  if (fs.existsSync(cfgPath)) {
    const raw = fs.readFileSync(cfgPath, 'utf8');
    cachedConfig = new abaplint.Config(raw);
  } else {
    cachedConfig = abaplint.Config.getDefault();
  }
  return cachedConfig;
}

export function invalidateStaticCache() {
  cachedStaticFiles = null;
  cachedConfig = null;
}

export function loadStaticFiles() {
  if (cachedStaticFiles) return cachedStaticFiles;
  const files = [];
  for (const { full, rel } of walkFiles(DDIC_DIR, 'ddic')) {
    if (/\.(xml|abap)$/i.test(rel)) {
      files.push({ filename: '/' + rel, content: fs.readFileSync(full, 'utf8') });
    }
  }
  for (const { full, rel } of walkFiles(STDLIB_DIR, 'stdlib')) {
    if (/\.(xml|abap)$/i.test(rel)) {
      files.push({ filename: '/' + rel, content: fs.readFileSync(full, 'utf8') });
    }
  }
  cachedStaticFiles = files;
  return cachedStaticFiles;
}

export function loadGlobalWorkspaceFiles() {
  const files = [];
  for (const { full, rel } of walkFiles(GLOBAL_DIR, 'workspace/global')) {
    if (/\.(xml|abap)$/i.test(rel)) {
      files.push({ filename: '/' + rel, content: fs.readFileSync(full, 'utf8') });
    }
  }
  return files;
}

export function normalizeAbapFilename(filename) {
  let base = path.basename(String(filename || 'z_playground.prog.abap')).toLowerCase();
  if (!/\.(prog|clas|intf|fugr|tabl|dtel|ttyp)\.abap$/i.test(base) && !/\.xml$/i.test(base)) {
    base = base.replace(/\.abap$/i, '') + '.prog.abap';
  }
  return base;
}

export function generateClassXml(className, description = 'Global Class') {
  const upper = className.toUpperCase();
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>${upper}</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>${description}</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>
`;
}

export function generateInterfaceXml(intfName, description = 'Global Interface') {
  const upper = intfName.toUpperCase();
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_INTF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOINTERF>
    <CLSNAME>${upper}</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>${description}</DESCRIPT>
    <EXPOSURE>2</EXPOSURE>
    <STATE>1</STATE>
    <UNICODE>X</UNICODE>
   </VSEOINTERF>
  </asx:values>
 </asx:abap>
</abapGit>
`;
}

/**
 * Builds a parsed @abaplint/core Registry containing:
 *   ddic/* + stdlib/* + workspace/global/* + active program/class/interface
 */
export function buildRegistry({ activeFilename, activeCode, extraFiles = [], configOverride = null } = {}) {
  const config = configOverride || getAbaplintConfig();
  const reg = new abaplint.Registry(config);

  const staticFiles = loadStaticFiles();
  const globalFiles = loadGlobalWorkspaceFiles();

  const normalizedActive = activeFilename ? normalizeAbapFilename(activeFilename) : null;
  let activeVirtualPath = null;
  if (normalizedActive) {
    if (normalizedActive.endsWith('.clas.abap') || normalizedActive.endsWith('.intf.abap')) {
      activeVirtualPath = '/workspace/global/' + normalizedActive;
    } else {
      activeVirtualPath = '/workspace/programs/' + normalizedActive;
    }
  }

  const memFiles = [];
  for (const f of staticFiles) {
    memFiles.push(new abaplint.MemoryFile(f.filename, f.content));
  }

  const addedGlobalPaths = new Set();
  for (const f of globalFiles) {
    if (activeVirtualPath && f.filename.toLowerCase() === activeVirtualPath.toLowerCase()) {
      continue;
    }
    addedGlobalPaths.add(f.filename.toLowerCase());
    memFiles.push(new abaplint.MemoryFile(f.filename, f.content));
  }

  if (activeVirtualPath && typeof activeCode === 'string') {
    memFiles.push(new abaplint.MemoryFile(activeVirtualPath, activeCode));
    // Auto-provide matching .clas.xml or .intf.xml if missing for unsaved global classes/interfaces
    if (normalizedActive.endsWith('.clas.abap')) {
      const xmlPath = activeVirtualPath.replace(/\.clas\.abap$/i, '.clas.xml');
      if (!addedGlobalPaths.has(xmlPath.toLowerCase())) {
        const clsName = normalizedActive.replace(/\.clas\.abap$/i, '');
        memFiles.push(new abaplint.MemoryFile(xmlPath, generateClassXml(clsName)));
      }
    } else if (normalizedActive.endsWith('.intf.abap')) {
      const xmlPath = activeVirtualPath.replace(/\.intf\.abap$/i, '.intf.xml');
      if (!addedGlobalPaths.has(xmlPath.toLowerCase())) {
        const intfName = normalizedActive.replace(/\.intf\.abap$/i, '');
        memFiles.push(new abaplint.MemoryFile(xmlPath, generateInterfaceXml(intfName)));
      }
    }
  }

  for (const ef of extraFiles) {
    memFiles.push(new abaplint.MemoryFile(ef.filename, ef.content));
  }

  reg.addFiles(memFiles);
  reg.parse();

  return {
    reg,
    activeFilename: normalizedActive,
    activeVirtualPath,
  };
}
