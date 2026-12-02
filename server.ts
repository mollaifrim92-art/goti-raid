import express from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  ADMIN_ONLY_SOURCE_FILES,
  buildAdminStandaloneHtml,
  buildAdminStandaloneViteConfig,
  buildCleanStandalonePackageJson,
  buildUserRiderFirebaseJson,
  buildUserRiderNetlifyToml,
  buildUserRiderVercelJson,
  buildUserRiderViteConfig,
  DEFAULT_GITIGNORE,
  UNUSED_CHAT_SCREENSHOTS,
  USER_ONLY_SOURCE_FILES,
} from './src/utils/standaloneTemplates.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;

function walkFiles(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function addRelativeFile(zip: JSZip, srcAbsPath: string, zipRelPath: string) {
  if (!fs.existsSync(srcAbsPath)) return;
  const data = fs.readFileSync(srcAbsPath);
  zip.file(zipRelPath, data);
}

async function buildUserRiderZipBuffer(): Promise<{ buffer: Buffer; filename: string }> {
  const zip = new JSZip();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `goti-ride-user-rider-source-${dateStamp}.zip`;

  const srcFiles = walkFiles(path.join(ROOT_DIR, 'src'));
  for (const absPath of srcFiles) {
    const relPath = path.relative(ROOT_DIR, absPath).replace(/\\/g, '/');
    if (ADMIN_ONLY_SOURCE_FILES.has(relPath)) continue;
    addRelativeFile(zip, absPath, relPath);
  }

  for (const rootFile of [
    'index.html',
    'tsconfig.json',
    'eslint.config.js',
    'metadata.json',
    '.env.example',
    'firebase-applet-config.json',
  ]) {
    addRelativeFile(zip, path.join(ROOT_DIR, rootFile), rootFile);
  }

  const pkgPath = path.join(ROOT_DIR, 'package.json');
  if (fs.existsSync(pkgPath)) {
    zip.file(
      'package.json',
      buildCleanStandalonePackageJson(fs.readFileSync(pkgPath, 'utf8'), 'user')
    );
  }

  zip.file('.gitignore', DEFAULT_GITIGNORE);
  zip.file('vite.config.ts', buildUserRiderViteConfig());
  zip.file('netlify.toml', buildUserRiderNetlifyToml());
  zip.file('vercel.json', buildUserRiderVercelJson());
  zip.file('firebase.json', buildUserRiderFirebaseJson());
  zip.file('public/_redirects', '/* /index.html 200\n');
  zip.file(
    'DEPLOY-GUIDE.txt',
    `গতি রাইড — যাত্রী ও রাইডার অ্যাপ (User & Rider Standalone)
==========================================================
১. এই ZIP ফাইলটি Extract (আনজিপ) করুন।
২. এখানে শুধুমাত্র যাত্রী (Passenger) ও রাইডার (Driver) অ্যাপ রয়েছে—অ্যাডমিন প্যানেলের কোনো কোড নেই।
৩. বিল্ড ও পাবলিশ করার নিয়ম:
   - GitHub-এ ফোল্ডারটি পুশ করে আপনার হোস্টিংয়ে Connect করুন অথবা টার্মিনালে "npm install && npm run build" চালিয়ে "dist" ফোল্ডার আপলোড করুন।
   - Build command: npm run build
   - Publish directory: dist
৪. পাবলিশ হওয়ার পর Firebase Console -> Authentication -> Settings -> Authorized domains-এ আপনার নতুন ডোমেইন নাম যুক্ত করুন।
`
  );

  for (const pubFile of [
    'manifest.json',
    'icon.png',
    'icon.svg',
    'favicon.png',
    'pwa-192x192.png',
    'pwa-512x512.png',
    'pwa-maskable-512x512.png',
    'apple-touch-icon.png',
    'assets/aistudio/1_35591f52.png',
  ]) {
    addRelativeFile(zip, path.join(ROOT_DIR, 'public', pubFile), `public/${pubFile}`);
  }

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  return { buffer, filename };
}

async function buildAdminOfficeZipBuffer(): Promise<{ buffer: Buffer; filename: string }> {
  const zip = new JSZip();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `goti-ride-admin-office-source-${dateStamp}.zip`;

  const srcFiles = walkFiles(path.join(ROOT_DIR, 'src'));
  for (const absPath of srcFiles) {
    const relPath = path.relative(ROOT_DIR, absPath).replace(/\\/g, '/');
    if (USER_ONLY_SOURCE_FILES.has(relPath)) continue;
    addRelativeFile(zip, absPath, relPath);
  }

  for (const rootFile of [
    'tsconfig.json',
    'eslint.config.js',
    'metadata.json',
    '.env.example',
    'firebase-applet-config.json',
    'firebase-blueprint.json',
    'firestore.rules',
  ]) {
    addRelativeFile(zip, path.join(ROOT_DIR, rootFile), rootFile);
  }

  const pkgPath = path.join(ROOT_DIR, 'package.json');
  if (fs.existsSync(pkgPath)) {
    zip.file(
      'package.json',
      buildCleanStandalonePackageJson(fs.readFileSync(pkgPath, 'utf8'), 'admin')
    );
  }

  const adminHtml = buildAdminStandaloneHtml();
  zip.file('.gitignore', DEFAULT_GITIGNORE);
  zip.file('index.html', adminHtml);
  zip.file('office-admin.html', adminHtml);
  zip.file('vite.config.ts', buildAdminStandaloneViteConfig());
  zip.file('netlify.toml', buildUserRiderNetlifyToml());
  zip.file('vercel.json', buildUserRiderVercelJson());
  zip.file('firebase.json', buildUserRiderFirebaseJson());
  zip.file(
    'public/_redirects',
    '/office-admin /index.html 200\n/office-admin/ /index.html 200\n/* /index.html 200\n'
  );
  zip.file(
    'DEPLOY-GUIDE.txt',
    `গতি রাইড — অফিস অ্যাডমিন প্যানেল (Boss & Staff Standalone)
==========================================================
১. এই ZIP ফাইলটি Extract (আনজিপ) করুন।
২. এখানে শুধুমাত্র অফিস বস ও স্টাফদের অ্যাডমিন প্যানেলের সম্পূর্ণ প্রজেক্ট রয়েছে।
৩. নতুন আলাদা সাইটে পাবলিশ করার নিয়ম:
   - GitHub-এ পুশ করে আপনার হোস্টিংয়ে Connect করুন অথবা "npm install && npm run build" চালিয়ে "dist" ফোল্ডার আপলোড করুন।
   - Build command: npm run build
   - Publish directory: dist
৪. অবশ্যই Firebase Console -> Authentication -> Settings -> Authorized domains-এ এই নতুন Admin ডোমেইন নাম যুক্ত করুন।
`
  );

  for (const pubFile of [
    'icon.png',
    'icon.svg',
    'favicon.png',
    'pwa-192x192.png',
    'pwa-512x512.png',
    'pwa-maskable-512x512.png',
    'apple-touch-icon.png',
  ]) {
    addRelativeFile(zip, path.join(ROOT_DIR, 'public', pubFile), `public/${pubFile}`);
  }

  const adminManifestPath = path.join(ROOT_DIR, 'public', 'office-admin-manifest.json');
  if (fs.existsSync(adminManifestPath)) {
    const rawManifest = JSON.parse(fs.readFileSync(adminManifestPath, 'utf8')) as Record<
      string,
      unknown
    >;
    const standaloneManifest = {
      ...rawManifest,
      id: '/',
      start_url: '/',
      scope: '/',
    };
    zip.file('public/manifest.json', JSON.stringify(standaloneManifest, null, 2));
    zip.file('public/office-admin-manifest.json', JSON.stringify(rawManifest, null, 2));
  }

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  return { buffer, filename };
}

async function buildCompleteArchiveZipBuffer(): Promise<{ buffer: Buffer; filename: string }> {
  const zip = new JSZip();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `goti-ride-complete-archive-${dateStamp}.zip`;

  for (const rootFile of [
    'index.html',
    'office-admin.html',
    'package.json',
    'tsconfig.json',
    'vite.config.ts',
    'server.ts',
    'netlify.toml',
    'vercel.json',
    'firebase.json',
    'firebase-applet-config.json',
    'firebase-blueprint.json',
    'firestore.rules',
    'eslint.config.js',
    'metadata.json',
    '.env.example',
  ]) {
    addRelativeFile(zip, path.join(ROOT_DIR, rootFile), `source/${rootFile}`);
  }
  zip.file('source/.gitignore', DEFAULT_GITIGNORE);

  for (const absPath of walkFiles(path.join(ROOT_DIR, 'src'))) {
    const relPath = path.relative(ROOT_DIR, absPath).replace(/\\/g, '/');
    addRelativeFile(zip, absPath, `source/${relPath}`);
  }

  for (const absPath of walkFiles(path.join(ROOT_DIR, 'public'))) {
    const baseName = path.basename(absPath);
    if (UNUSED_CHAT_SCREENSHOTS.has(baseName)) continue;
    const relPath = path.relative(ROOT_DIR, absPath).replace(/\\/g, '/');
    addRelativeFile(zip, absPath, `source/${relPath}`);
  }

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  return { buffer, filename };
}

async function startServer() {
  const app = express();
  const isDev = process.env.NODE_ENV === 'development';
  const port = isDev ? 3000 : Number(process.env.PORT) || 3000;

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
