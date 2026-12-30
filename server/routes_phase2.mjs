import express from 'express';
import {
  getObject,
  parseSource,
  saveObject,
  testClassMethod,
} from '../engine/se24_builder.mjs';
import {
  listForms,
  getForm,
  saveForm,
  deleteForm,
  previewForm,
} from '../engine/sfp_manager.mjs';
import {
  getCompletionCatalog,
  invalidateCompletionCatalog,
} from '../engine/completion_catalog.mjs';

const router = express.Router();

// =========================================================================
// SE24 Global Class & Interface Builder API
// =========================================================================

// GET /api/se24/object?name=ZCL_...
router.get('/se24/object', (req, res) => {
  try {
    const name = req.query.name;
    if (!name) {
      return res.status(400).json({ ok: false, error: 'Missing query parameter: name' });
    }
    const result = getObject(name);
    res.json(result);
  } catch (err) {
    res.status(404).json({ ok: false, error: err.message });
  }
});

// POST /api/se24/parse
router.post('/se24/parse', (req, res) => {
  try {
    const { name, objectType, source, description } = req.body || {};
    if (typeof source !== 'string') {
      return res.status(400).json({ ok: false, error: 'Missing source string' });
    }
    const model = parseSource(name || 'ZCL_TEMP', objectType || null, source, description || '');
    res.json({ ok: true, model });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// POST /api/se24/save
router.post('/se24/save', (req, res) => {
  try {
    const model = req.body?.model || req.body;
    if (!model || !model.name) {
      return res.status(400).json({ ok: false, error: 'Missing model.name' });
    }
    const result = saveObject(model);
    invalidateCompletionCatalog();
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// POST /api/se24/test
router.post('/se24/test', async (req, res) => {
  try {
    const { name, constructorParams, methodName, methodParams, syUname } = req.body || {};
    if (!name || !methodName) {
      return res.status(400).json({ ok: false, error: 'Missing name or methodName' });
    }
    const result = await testClassMethod({
      name,
      constructorParams: constructorParams || {},
      methodName,
      methodParams: methodParams || {},
      syUname: syUname || 'OMAR',
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// =========================================================================
// Mini-SFP Adobe Form Designer API
// =========================================================================

// GET /api/sfp/forms
router.get('/sfp/forms', (req, res) => {
  try {
    res.json(listForms());
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/sfp/form?name=ZIST_AF_...
router.get('/sfp/form', (req, res) => {
  try {
    const name = req.query.name;
    if (!name) {
      return res.status(400).json({ ok: false, error: 'Missing query parameter: name' });
    }
    res.json(getForm(name));
  } catch (err) {
    res.status(404).json({ ok: false, error: err.message });
  }
});

// POST /api/sfp/form
router.post('/sfp/form', (req, res) => {
  try {
    const form = req.body?.form || req.body;
    if (!form || !form.name) {
      return res.status(400).json({ ok: false, error: 'Missing form.name' });
    }
    res.json(saveForm(form));
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// DELETE /api/sfp/form?name=...
router.delete('/sfp/form', (req, res) => {
  try {
    const name = req.query.name || req.body?.name;
    if (!name) {
      return res.status(400).json({ ok: false, error: 'Missing query parameter: name' });
    }
    res.json(deleteForm(name));
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// POST /api/sfp/preview
router.post('/sfp/preview', (req, res) => {
  try {
    const { form, sampleData } = req.body || {};
    if (!form) {
      return res.status(400).json({ ok: false, error: 'Missing form model' });
    }
    res.json(previewForm(form, sampleData || null));
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

export default router;

// =========================================================================
// Real @abaplint-Backed SAP Code Completion Catalog API
// =========================================================================
router.get('/completion/catalog', (req, res) => {
  try {
    if (req.query.refresh === '1') invalidateCompletionCatalog();
    const catalog = getCompletionCatalog();
    res.json({ ok: true, ...catalog });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});
