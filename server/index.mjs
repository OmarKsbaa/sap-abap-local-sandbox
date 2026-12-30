import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import apiRoutes from './routes.mjs';
import phase2Routes from './routes_phase2.mjs';
import { initDb } from '../engine/db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SANDBOX_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(SANDBOX_ROOT, 'public');
const MONACO_VS_DIR = path.join(SANDBOX_ROOT, 'node_modules', 'monaco-editor', 'min', 'vs');

const PORT = Number(process.env.PORT || 3456);

export async function createApp() {
  await initDb();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ ok: true, service: 'sap-abap-local-sandbox', port: PORT });
  });

  // REST API
  app.use('/api', apiRoutes);
  app.use('/api', phase2Routes);

  // 100% Offline Monaco Editor assets served locally from node_modules
  app.use('/monaco/vs', express.static(MONACO_VS_DIR, { maxAge: '1d' }));

  // Frontend static files
  app.use(express.static(PUBLIC_DIR));

  // SPA fallback to index.html
  app.get('*', (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  return app;
}

// Start server when executed directly
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isDirectRun) {
  createApp()
    .then((app) => {
      app.listen(PORT, '127.0.0.1', () => {
        console.log(`\n=============================================================`);
        console.log(`  SAP ABAP Offline Local Sandbox IDE`);
        console.log(`  URL: http://localhost:${PORT}`);
        console.log(`  Status: READY (100% Offline SQLite + @abaplint Runtime)`);
        console.log(`=============================================================\n`);
      });
    })
    .catch((err) => {
      console.error('Failed to start SAP ABAP Local Sandbox server:', err);
      process.exit(1);
    });
}
