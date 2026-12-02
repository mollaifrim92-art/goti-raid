import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const rootDir = process.cwd();
const splitScript = path.join(rootDir, '.github/scripts/split-branches.mjs');
const userTree = path.join(rootDir, '.tmp-split-user');
const adminTree = path.join(rootDir, '.tmp-split-admin');
const downloadsDir = path.join(rootDir, 'public/downloads');

const STATIC_HEADERS = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-XSS-Protection: 1; mode=block
  Permissions-Policy: geolocation=(self), microphone=(), camera=()

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/sw.js
  Cache-Control: no-cache, no-store, must-revalidate

/index.html
  Cache-Control: no-cache, no-store, must-revalidate

/office-admin.html
  Cache-Control: no-cache, no-store, must-revalidate

/manifest.json
  Cache-Control: public, max-age=0, must-revalidate
`;

function addDirToZip(zip, dirAbs, relPrefix = '') {
  const entries = fs.readdirSync(dirAbs, { withFileTypes: true });
  for (const entry of entries) {
    const abs = path.join(dirAbs, entry.name);
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addDirToZip(zip, abs, rel);
    } else if (entry.isFile()) {
      zip.file(rel, fs.readFileSync(abs));
    }
  }
}

async function buildAndPack(treeDir, outZipPath, isAdmin) {
  const nodeModulesLink = path.join(treeDir, 'node_modules');
  const rootNodeModules = path.join(rootDir, 'node_modules');
  if (!fs.existsSync(nodeModulesLink)) {
    fs.symlinkSync(rootNodeModules, nodeModulesLink, 'dir');
  }

  execSync('npm run build', {
    cwd: treeDir,
    stdio: 'inherit',
    env: { ...process.env, SKIP_DIST_DOWNLOADS: 'true' },
  });

  const distDir = path.join(treeDir, 'dist');
  fs.writeFileSync(path.join(distDir, '_headers'), STATIC_HEADERS);
  fs.writeFileSync(
    path.join(distDir, '_redirects'),
    isAdmin
      ? '/office-admin /index.html 200\n/office-admin/ /index.html 200\n/* /index.html 200\n'
      : '/* /index.html 200\n'
  );

  // Remove any leftover assets that belong to the other target
  if (!isAdmin) {
    fs.rmSync(path.join(distDir, 'office-admin'), { recursive: true, force: true });
    fs.rmSync(path.join(distDir, 'office-admin.html'), { force: true });
    fs.rmSync(path.join(distDir, 'office-admin-manifest.json'), { force: true });
  } else {
    fs.rmSync(path.join(distDir, 'assets/aistudio'), { recursive: true, force: true });
  }

  if (isAdmin) {
    const builtUserZip = path.join(downloadsDir, 'user-rider-web-build.zip');
    if (fs.existsSync(builtUserZip)) {
      const adminDownloadsDir = path.join(distDir, 'downloads');
      fs.mkdirSync(adminDownloadsDir, { recursive: true });
      fs.copyFileSync(builtUserZip, path.join(adminDownloadsDir, 'user-rider-web-build.zip'));
    }
  }

  const zip = new JSZip();
  addDirToZip(zip, distDir);
  const buf = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  fs.writeFileSync(outZipPath, buf);
  console.log(`Generated static web build ZIP: ${outZipPath} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);
}

async function main() {
  execSync(`node "${splitScript}" --no-downloads`, { cwd: rootDir, stdio: 'inherit' });
  fs.mkdirSync(downloadsDir, { recursive: true });

  await buildAndPack(userTree, path.join(downloadsDir, 'user-rider-web-build.zip'), false);
  await buildAndPack(adminTree, path.join(downloadsDir, 'admin-office-web-build.zip'), true);

  fs.rmSync(userTree, { recursive: true, force: true });
  fs.rmSync(adminTree, { recursive: true, force: true });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
