import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const outUserDir = path.resolve(rootDir, '.tmp-split-user');
const outAdminDir = path.resolve(rootDir, '.tmp-split-admin');
const skipDownloads = process.argv.includes('--no-downloads');

const ADMIN_ONLY_SRC = new Set([
  'src/AdminApp.tsx',
  'src/adminMain.tsx',
  'src/components/AdminPortal.tsx',
  'src/components/AdminAddRiderModal.tsx',
  'src/utils/zipExport.ts',
  'src/utils/exportUtils.ts',
]);

const USER_ONLY_SRC = new Set([
  'src/App.tsx',
  'src/main.tsx',
  'src/components/AuthScreen.tsx',
  'src/components/AccountSettingsView.tsx',
  'src/components/DriverPortal.tsx',
  'src/components/InteractiveRouteMap.tsx',
  'src/components/LocationAutocompleteInput.tsx',
  'src/components/PWAInstallButton.tsx',
  'src/components/PassengerPortal.tsx',
  'src/components/RideChatBox.tsx',
  'src/components/RideRatingCard.tsx',
  'src/components/ShareTripButton.tsx',
  'src/components/SplashScreen.tsx',
  'src/hooks/usePWAInstall.ts',
]);

function ensureCleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function copyFileSafe(srcRel, destDir, destRel = srcRel) {
  const srcAbs = path.join(rootDir, srcRel);
  if (!fs.existsSync(srcAbs)) return;
  const destAbs = path.join(destDir, destRel);
  fs.mkdirSync(path.dirname(destAbs), { recursive: true });
  fs.copyFileSync(srcAbs, destAbs);
}

function walkDir(dirAbs, baseRel = '') {
  const results = [];
  if (!fs.existsSync(dirAbs)) return results;
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const rel = baseRel ? `${baseRel}/${entry.name}` : entry.name;
    const abs = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDir(abs, rel));
    } else if (entry.isFile()) {
      results.push(rel);
    }
  }
  return results;
}

function writeNetlifyToml(destDir, isAdmin) {
  const redirects = isAdmin
    ? `[[redirects]]
  from = "/office-admin"
  to = "/index.html"
  status = 200

[[redirects]]
  from = "/office-admin/"
  to = "/index.html"
  status = 200

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200`
    : `[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200`;

  const content = `[build]
  command = "npm run build"
  publish = "dist"

${redirects}

[[headers]]
  for = "/*"
  [headers.values]
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    X-XSS-Protection = "1; mode=block"
    Permissions-Policy = "geolocation=(self), microphone=(), camera=()"

[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache, no-store, must-revalidate"

[[headers]]
  for = "/index.html"
  [headers.values]
    Cache-Control = "no-cache, no-store, must-revalidate"

[[headers]]
  for = "/manifest.json"
  [headers.values]
    Cache-Control = "public, max-age=0, must-revalidate"
`;
  fs.writeFileSync(path.join(destDir, 'netlify.toml'), content);
}

function writeTargetedPackageJson(destDir, target) {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  pkg.name = target === 'admin' ? 'goti-ride-office-admin' : 'goti-ride-user-rider';
  pkg.scripts = {
    ...pkg.scripts,
    build: target === 'admin' ? 'VITE_APP_TARGET=admin vite build' : 'VITE_APP_TARGET=user vite build',
  };
  fs.writeFileSync(path.join(destDir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
}

ensureCleanDir(outUserDir);
ensureCleanDir(outAdminDir);

// 1. Build User + Rider standalone tree
for (const rootFile of [
  'index.html',
  'tsconfig.json',
  'eslint.config.js',
  'vite.config.ts',
  'metadata.json',
  'firebase-applet-config.json',
  '.env.example',
  '.gitignore',
]) {
  copyFileSafe(rootFile, outUserDir);
}
writeTargetedPackageJson(outUserDir, 'user');
writeNetlifyToml(outUserDir, false);

for (const pubRel of walkDir(path.join(rootDir, 'public'), 'public')) {
  if (pubRel === 'public/office-admin-manifest.json') continue;
  if (pubRel.startsWith('public/downloads/')) continue;
  copyFileSafe(pubRel, outUserDir);
}
fs.writeFileSync(path.join(outUserDir, 'public/_redirects'), '/* /index.html 200\n');

for (const srcRel of walkDir(path.join(rootDir, 'src'), 'src')) {
  if (ADMIN_ONLY_SRC.has(srcRel)) continue;
  copyFileSafe(srcRel, outUserDir);
}

// 2. Build Office Admin standalone tree
for (const rootFile of [
  'office-admin.html',
  'tsconfig.json',
  'eslint.config.js',
  'vite.config.ts',
  'metadata.json',
  'firebase-applet-config.json',
  'firebase-blueprint.json',
  'firestore.rules',
  '.env.example',
  '.gitignore',
]) {
  copyFileSafe(rootFile, outAdminDir);
}
copyFileSafe('office-admin.html', outAdminDir, 'index.html');
writeTargetedPackageJson(outAdminDir, 'admin');
writeNetlifyToml(outAdminDir, true);

for (const pubRel of walkDir(path.join(rootDir, 'public'), 'public')) {
  if (pubRel.startsWith('public/assets/')) continue;
  if (skipDownloads && pubRel.startsWith('public/downloads/')) continue;
  copyFileSafe(pubRel, outAdminDir);
}
const adminManifestSrc = path.join(rootDir, 'public/office-admin-manifest.json');
if (fs.existsSync(adminManifestSrc)) {
  const adminManifest = JSON.parse(fs.readFileSync(adminManifestSrc, 'utf8'));
  adminManifest.id = '/';
  adminManifest.start_url = '/';
  adminManifest.scope = '/';
  fs.writeFileSync(
    path.join(outAdminDir, 'public/manifest.json'),
    JSON.stringify(adminManifest, null, 2) + '\n'
  );
}
fs.writeFileSync(
  path.join(outAdminDir, 'public/_redirects'),
  '/office-admin /index.html 200\n/office-admin/ /index.html 200\n/* /index.html 200\n'
);

for (const srcRel of walkDir(path.join(rootDir, 'src'), 'src')) {
  if (USER_ONLY_SRC.has(srcRel)) continue;
  if (srcRel.startsWith('src/assets/')) continue;
  copyFileSafe(srcRel, outAdminDir);
}

console.log('Split trees prepared:', outUserDir, outAdminDir);
