import fs from 'fs';
import path from 'path';
import express from 'express';
import {
  WORKSPACE_DIR,
  PROGRAMS_DIR,
  GLOBAL_DIR,
  FSDS_DIR,
  generateClassXml,
  generateInterfaceXml,
} from '../engine/registry.mjs';
import { checkAbap, formatAbap } from '../engine/checker.mjs';
import { parseSelectionScreen } from '../engine/selscreen_parser.mjs';
import { runAbapProgram, handleInteractiveEvent, runUnitTests } from '../engine/runner.mjs';
import {
  startDebugSession,
  stepDebugSession,
  setDebugVariable,
  stopDebugSession,
} from '../engine/debugger.mjs';
import { listTables, getTableData, resetDb, createZTable } from '../engine/db.mjs';

const router = express.Router();

function resolveSafeWorkspacePath(relPath) {
  const cleaned = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const full = path.resolve(WORKSPACE_DIR, cleaned);
  if (!full.startsWith(path.resolve(WORKSPACE_DIR))) {
    throw new Error('Invalid file path outside workspace.');
  }
  return { cleaned, full };
}

function categorizeProgram(filename) {
  const low = filename.toLowerCase();
  if (low.includes('starter')) return 'FSD Starter';
  if (low.includes('solution')) return 'FSD Solution';
  if (low.includes('alv') || low.includes('unit') || low.includes('drill')) return 'Exam Drill';
  if (low.includes('template')) return 'Template';
  return 'Playground';
}

function titleFromMarkdown(fullPath, fallback) {
  try {
    const first = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/).find((l) => l.startsWith('# '));
    if (first) return first.replace(/^#\s+/, '').trim();
  } catch {
    // ignore
  }
  return fallback;
}

// GET /api/files
router.get('/files', (req, res) => {
  try {
    const programs = [];
    if (fs.existsSync(PROGRAMS_DIR)) {
      for (const f of fs.readdirSync(PROGRAMS_DIR).sort()) {
        if (f.endsWith('.abap')) {
          programs.push({
            name: f.replace(/\.prog\.abap$/i, '').toUpperCase(),
            path: `programs/${f}`,
            category: categorizeProgram(f),
          });
        }
      }
    }

    const globals = [];
    if (fs.existsSync(GLOBAL_DIR)) {
      for (const f of fs.readdirSync(GLOBAL_DIR).sort()) {
        if (f.endsWith('.clas.abap') || f.endsWith('.intf.abap')) {
          const isIntf = f.endsWith('.intf.abap');
          globals.push({
            name: f.replace(/\.(clas|intf)\.abap$/i, '').toUpperCase(),
            type: isIntf ? 'INTF' : 'CLAS',
            path: `global/${f}`,
          });
        }
      }
    }

    const fsds = [];
    if (fs.existsSync(FSDS_DIR)) {
      for (const f of fs.readdirSync(FSDS_DIR).sort()) {
        if (f.endsWith('.md')) {
          const full = path.join(FSDS_DIR, f);
          fsds.push({
            id: f.replace(/\.md$/i, ''),
            title: titleFromMarkdown(full, f.replace(/\.md$/i, '')),
            filename: f,
            path: `fsds/${f}`,
          });
        }
      }
    }

    res.json({ programs, globals, fsds });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/file?path=<rel>
router.get('/file', (req, res) => {
  try {
    const { cleaned, full } = resolveSafeWorkspacePath(req.query.path);
    if (!fs.existsSync(full)) {
      return res.status(404).json({ ok: false, error: `File not found: ${cleaned}` });
    }
    const content = fs.readFileSync(full, 'utf8');
    const type = cleaned.endsWith('.md')
      ? 'markdown'
      : cleaned.endsWith('.clas.abap')
      ? 'CLAS'
      : cleaned.endsWith('.intf.abap')
      ? 'INTF'
      : 'PROG';
    res.json({ path: cleaned, content, type });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// POST /api/file
router.post('/file', (req, res) => {
  try {
    const { path: relPath, content = '' } = req.body || {};
    const { cleaned, full } = resolveSafeWorkspacePath(relPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, String(content), 'utf8');

    // Auto-create companion .clas.xml or .intf.xml when creating a new SE24 global class/interface
    if (cleaned.endsWith('.clas.abap')) {
      const xmlFull = full.replace(/\.clas\.abap$/i, '.clas.xml');
      if (!fs.existsSync(xmlFull)) {
        const clsName = path.basename(cleaned, '.clas.abap');
        fs.writeFileSync(xmlFull, generateClassXml(clsName), 'utf8');
      }
    } else if (cleaned.endsWith('.intf.abap')) {
      const xmlFull = full.replace(/\.intf\.abap$/i, '.intf.xml');
      if (!fs.existsSync(xmlFull)) {
        const intfName = path.basename(cleaned, '.intf.abap');
        fs.writeFileSync(xmlFull, generateInterfaceXml(intfName), 'utf8');
      }
    }

    res.json({ ok: true, path: cleaned });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// DELETE /api/file?path=<rel>
router.delete('/file', (req, res) => {
  try {
    const { cleaned, full } = resolveSafeWorkspacePath(req.query.path);
    if (fs.existsSync(full)) {
      fs.unlinkSync(full);
    }
    // Remove companion XML if global class/interface
    if (cleaned.endsWith('.clas.abap')) {
      const xmlFull = full.replace(/\.clas\.abap$/i, '.clas.xml');
      if (fs.existsSync(xmlFull)) fs.unlinkSync(xmlFull);
    } else if (cleaned.endsWith('.intf.abap')) {
      const xmlFull = full.replace(/\.intf\.abap$/i, '.intf.xml');
      if (fs.existsSync(xmlFull)) fs.unlinkSync(xmlFull);
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// POST /api/check (Ctrl+F2)
router.post('/check', (req, res) => {
  try {
    const { filename, code } = req.body || {};
    const result = checkAbap({ filename, code });
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, errors: 1, warnings: 0, issues: [{ severity: 'Error', key: 'internal', message: err.message, start: { row: 1, col: 1 }, end: { row: 1, col: 1 }, filename: req.body?.filename || '' }] });
  }
});

// POST /api/format (Shift+F1)
router.post('/format', (req, res) => {
  try {
    const { filename, code } = req.body || {};
    const result = formatAbap({ filename, code });
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message, formattedCode: req.body?.code || '' });
  }
});

// POST /api/selscreen
router.post('/selscreen', (req, res) => {
  try {
    const { code } = req.body || {};
    const result = parseSelectionScreen(code || '');
    res.json(result);
  } catch (err) {
    res.status(500).json({ hasSelectionScreen: false, blocks: [], error: err.message });
  }
});

// POST /api/run (F8)
router.post('/run', async (req, res) => {
  try {
    const { filename, code, selection, syUname } = req.body || {};
    const result = await runAbapProgram({ filename, code, selection, syUname });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      ok: false,
      sessionId: '',
      issues: [],
      console: [],
      messages: [{ type: 'E', text: err.message }],
      alvs: [],
      activePopupAlv: null,
      screenDepth: 0,
      forms: [],
      dump: null,
      sqlLog: [],
      timingMs: 0,
    });
  }
});

// POST /api/event (Interactive ALV events)
router.post('/event', async (req, res) => {
  try {
    const result = await handleInteractiveEvent(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({
      ok: false,
      sessionId: req.body?.sessionId || '',
      console: [],
      messages: [{ type: 'E', text: err.message }],
      alvs: [],
      activePopupAlv: null,
      screenDepth: 0,
      forms: [],
      dump: null,
      sqlLog: [],
    });
  }
});

// POST /api/unit-test (Ctrl+Shift+U)
router.post('/unit-test', async (req, res) => {
  try {
    const { filename, code } = req.body || {};
    const result = await runUnitTests({ filename, code });
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, passed: 0, failed: 1, tests: [{ className: 'RUNNER', methodName: 'ERROR', status: 'FAIL', message: err.message, durationMs: 0 }] });
  }
});

// GET /api/db/tables
router.get('/db/tables', async (req, res) => {
  try {
    const result = await listTables();
    res.json(result);
  } catch (err) {
    res.status(500).json({ tables: [], error: err.message });
  }
});

// GET /api/db/table/:name
router.get('/db/table/:name', async (req, res) => {
  try {
    const result = await getTableData(req.params.name, req.query.limit);
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// POST /api/db/reset
router.post('/db/reset', async (req, res) => {
  try {
    const target = req.body?.target || 'all';
    const result = await resetDb(target);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/db/create-ztable
router.post('/db/create-ztable', async (req, res) => {
  try {
    const result = await createZTable(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// POST /api/debug/start
router.post('/debug/start', async (req, res) => {
  try {
    const result = await startDebugSession(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({
      ok: false,
      debugSessionId: '',
      status: 'ERROR',
      error: err.message,
    });
  }
});

// POST /api/debug/step
router.post('/debug/step', async (req, res) => {
  try {
    const result = await stepDebugSession(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({
      ok: false,
      debugSessionId: req.body?.debugSessionId || '',
      status: 'ERROR',
      error: err.message,
    });
  }
});

// POST /api/debug/set-var
router.post('/debug/set-var', (req, res) => {
  try {
    const result = setDebugVariable(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err.message,
    });
  }
});

// POST /api/debug/stop
router.post('/debug/stop', (req, res) => {
  try {
    const result = stopDebugSession(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err.message,
    });
  }
});

export default router;
