export const ADMIN_ONLY_SOURCE_FILES = new Set([
  'src/AdminApp.tsx',
  'src/adminMain.tsx',
  'src/components/AdminPortal.tsx',
  'src/components/AdminAddRiderModal.tsx',
  'src/utils/zipExport.ts',
  'src/utils/exportUtils.ts',
  'src/utils/standaloneTemplates.ts',
]);

export const USER_ONLY_SOURCE_FILES = new Set([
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
  'src/utils/googleMapsConfig.ts',
]);

export const UNUSED_CHAT_SCREENSHOTS = new Set([
  '1_248630a9.png',
  '1_534475ec.png',
  '1_602eca4e.png',
  '1_c47bf3a2.png',
  '2_9a456c4a.png',
  '3_f60ea602.png',
  'WhatsApp_Image_2026-11-30_at_12.27.31_PM_e6ea9722.jpeg',
]);

export const DEFAULT_GITIGNORE = `node_modules/
dist/
.env
.env.local
.env.*.local
*.local
.DS_Store
`;

export function buildUserRiderManifestJson(): string {
  return JSON.stringify(
    {
      id: '/',
      name: 'গতি রাইড',
      short_name: 'গতি রাইড',
      description: 'গতি রাইড — নড়াইল, যশোর, খুলনা ও গোপালগঞ্জের স্মার্ট রাইড শেয়ারিং অ্যাপ।',
      theme_color: '#0b5e43',
      background_color: '#0b5e43',
      display: 'standalone',
      start_url: '/',
      scope: '/',
      icons: [
        { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        {
          src: '/pwa-maskable-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    null,
    2
  );
}

export function buildAdminOfficeManifestJson(standalone = false): string {
  return JSON.stringify(
    {
      id: standalone ? '/' : '/office-admin',
      name: 'গতি রাইড · অফিস অ্যাডমিন',
      short_name: 'গতি রাইড',
      description: 'গতি রাইড অফিস কন্ট্রোল প্যানেল।',
      theme_color: '#0b5e43',
      background_color: '#0b5e43',
      display: 'standalone',
      start_url: standalone ? '/' : '/office-admin',
      scope: standalone ? '/' : '/office-admin',
      icons: [
        { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        {
          src: '/pwa-maskable-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    null,
    2
  );
}

export function buildCleanStandalonePackageJson(
  rawPackageJson: string,
  target: 'user' | 'admin'
): string {
  try {
    const parsed = JSON.parse(rawPackageJson) as {
      name?: string;
      private?: boolean;
      version?: string;
      type?: string;
      scripts?: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const nextScripts: Record<string, string> = {
      dev: 'vite --port=3000 --host=0.0.0.0',
      build: 'vite build',
      preview: 'vite preview',
      lint: 'tsc --noEmit',
    };
    return JSON.stringify(
      {
        name: target === 'user' ? 'goti-ride-user-rider' : 'goti-ride-admin-office',
        private: parsed.private ?? true,
        version: parsed.version || '1.0.0',
        type: parsed.type || 'module',
        engines: {
          node: '>=20.19.0',
        },
        scripts: nextScripts,
        dependencies: parsed.dependencies || {},
        devDependencies: parsed.devDependencies || {},
      },
      null,
      2
    );
  } catch {
    return rawPackageJson;
  }
}

export function buildUserRiderViteConfig(): string {
  return `import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    base: '/',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        manifestFilename: 'manifest.json',
        includeAssets: ['icon.png', 'favicon.png', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'গতি রাইড',
          short_name: 'গতি রাইড',
          description: 'গতি রাইড — নড়াইল, যশোর, খুলনা ও গোপালগঞ্জের স্মার্ট রাইড শেয়ারিং অ্যাপ।',
          theme_color: '#0b5e43',
          background_color: '#0b5e43',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
            {src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
            {src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
            {src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\\/api\\//, /^\\/_redirects$/],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const rootDir = import.meta.dirname || path.resolve();
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname || path.resolve(), '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
`;
}

export function buildUserRiderNetlifyToml(): string {
  return `[build]
  command = "npm run build"
  publish = "dist"

[build.environment]
  NODE_VERSION = "22"
  NPM_FLAGS = "--include=dev"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200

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

[[headers]]
  for = "/downloads/*.zip"
  [headers.values]
    Content-Type = "application/zip"
    Content-Disposition = "attachment"
    Cache-Control = "public, max-age=300"
`;
}

export function buildUserRiderVercelJson(): string {
  return JSON.stringify(
    {
      $schema: 'https://openapi.vercel.sh/vercel.json',
      rewrites: [{ source: '/(.*)', destination: '/index.html' }],
      headers: [
        {
          source: '/sw.js',
          headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
        },
        {
          source: '/index.html',
          headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
        },
        {
          source: '/manifest.json',
          headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
        },
        {
          source: '/assets/(.*)',
          headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
        },
      ],
    },
    null,
    2
  );
}

export function buildUserRiderFirebaseJson(): string {
  return JSON.stringify(
    {
      firestore: { rules: 'firestore.rules' },
      hosting: {
        public: 'dist',
        ignore: ['firebase.json', '**/.*', '**/node_modules/**'],
        rewrites: [{ source: '**', destination: '/index.html' }],
      },
    },
    null,
    2
  );
}

export function buildAdminStandaloneHtml(): string {
  return `<!doctype html>
<html lang="bn">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="theme-color" content="#0b5e43" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="গতি রাইড" />
    <link rel="manifest" href="/manifest.json" />
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
    <link rel="icon" type="image/png" sizes="512x512" href="/icon.png" />
    <link rel="icon" type="image/png" sizes="192x192" href="/pwa-192x192.png" />
    <link rel="icon" type="image/png" sizes="64x64" href="/favicon.png" />
    <link rel="shortcut icon" type="image/png" href="/favicon.png" />
    <title>গতি রাইড · অফিস অ্যাডমিন</title>
    <meta
      name="description"
      content="গতি রাইড অফিস কন্ট্রোল প্যানেল — অনুমোদিত অফিস বস ও স্টাফদের জন্য।"
    />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
      rel="stylesheet"
    />
  </head>
  <body class="bg-slate-100 text-slate-900 antialiased selection:bg-emerald-100 selection:text-emerald-900">
    <div id="admin-root"></div>
    <script type="module" src="/src/adminMain.tsx"></script>
  </body>
</html>
`;
}

export function buildAdminStandaloneViteConfig(): string {
  return `import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    base: '/',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        manifestFilename: 'manifest.json',
        includeAssets: ['icon.png', 'favicon.png', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'গতি রাইড · অফিস অ্যাডমিন',
          short_name: 'গতি রাইড',
          description: 'গতি রাইড অফিস কন্ট্রোল প্যানেল।',
          theme_color: '#0b5e43',
          background_color: '#0b5e43',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
            {src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
            {src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
            {src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\\/api\\//, /^\\/_redirects$/],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      {
        name: 'mirror-office-admin-routes',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const rootDir = import.meta.dirname || path.resolve();
          const distDir = path.resolve(rootDir, 'dist');
          const builtIndex = path.resolve(distDir, 'index.html');
          if (fs.existsSync(builtIndex)) {
            fs.copyFileSync(builtIndex, path.resolve(distDir, 'office-admin.html'));
            const dirAdmin = path.resolve(distDir, 'office-admin');
            fs.mkdirSync(dirAdmin, {recursive: true});
            fs.copyFileSync(builtIndex, path.resolve(dirAdmin, 'index.html'));
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname || path.resolve(), '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
`;
}
