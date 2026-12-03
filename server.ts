import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildAdminOfficeZipBuffer,
  buildCompleteArchiveZipBuffer,
  buildUserRiderZipBuffer,
  ROOT_DIR,
} from './scripts/zipBuilder.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
void __dirname;

async function startServer() {
  const app = express();
  const isDev = process.env.NODE_ENV === 'development';
  const port = isDev ? 3000 : Number(process.env.PORT) || 3000;

  app.use('/api/download', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/download/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      endpoints: {
        userRider: '/api/download/user-rider.zip',
        adminOffice: '/api/download/admin-office.zip',
        completeArchive: '/api/download/complete-archive.zip',
      },
    });
  });

  app.get('/api/download/user-rider.zip', async (_req, res) => {
    try {
      const { buffer, filename } = await buildUserRiderZipBuffer();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build user-rider ZIP',
      });
    }
  });

  app.get('/api/download/admin-office.zip', async (_req, res) => {
    try {
      const { buffer, filename } = await buildAdminOfficeZipBuffer();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build admin-office ZIP',
      });
    }
  });

  app.get('/api/download/complete-archive.zip', async (_req, res) => {
    try {
      const { buffer, filename } = await buildCompleteArchiveZipBuffer();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build complete-archive ZIP',
      });
    }
  });

  if (isDev) {
    process.env.DISABLE_HMR = 'true';
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
export class ErrorOverlay extends HTMLElement {}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function updateStyle(id, css) {
  let style = document.querySelector('style[data-vite-dev-id="' + id + '"]');
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
  }
  style.textContent = css;
}
export function removeStyle(id) {
  const style = document.querySelector('style[data-vite-dev-id="' + id + '"]');
  if (style) style.remove();
}
export function injectQuery(url) {
  return url;
}
`);
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir, { index: false }));

    app.get(['/office-admin', '/office-admin/', '/office-admin/index.html'], (_req, res) => {
      const adminHtml = path.join(distDir, 'office-admin.html');
      const rootHtml = path.join(distDir, 'index.html');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(fs.existsSync(adminHtml) ? adminHtml : rootHtml);
    });

    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const rootHtml = path.join(distDir, 'index.html');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(rootHtml);
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`GOTI RIDE server running on http://0.0.0.0:${port} (${isDev ? 'dev' : 'prod'})`);
  });
}

void startServer();
