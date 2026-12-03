import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {
  buildAdminOfficeZipBuffer,
  buildCompleteArchiveZipBuffer,
  buildUserRiderZipBuffer,
} from './scripts/zipBuilder.ts';

type AppBuildTarget = 'all' | 'user' | 'admin';

function resolveBuildTarget(): AppBuildTarget {
  const raw = (process.env.VITE_APP_TARGET || 'all').trim().toLowerCase();
  if (raw === 'user' || raw === 'admin') {
    return raw;
  }
  return 'all';
}

function officeAdminRewritePlugin(target: AppBuildTarget): Plugin | null {
  if (target === 'user') {
    return null;
  }

  const rewriteMiddleware = (
    req: {url?: string},
    _res: unknown,
    next: () => void
  ) => {
    const rawUrl = req.url || '';
    const [pathname, search] = rawUrl.split('?');
    if (
      pathname === '/office-admin' ||
      pathname === '/office-admin/' ||
      pathname === '/office-admin/index.html'
    ) {
      req.url = '/office-admin.html' + (search ? `?${search}` : '');
    }
    next();
  };

  return {
    name: 'office-admin-rewrite',
    configureServer(server) {
      server.middlewares.use(rewriteMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewriteMiddleware);
    },
  };
}

const ROOT_DIR = import.meta.dirname || path.resolve();

export default defineConfig(() => {
  const target = resolveBuildTarget();
  const isAdminOnly = target === 'admin';
  const isUserOnly = target === 'user';

  const rollupInput: Record<string, string> = isUserOnly
    ? {
        main: path.resolve(ROOT_DIR, 'index.html'),
      }
    : isAdminOnly
      ? {
          officeAdmin: path.resolve(ROOT_DIR, 'office-admin.html'),
        }
      : {
          main: path.resolve(ROOT_DIR, 'index.html'),
          officeAdmin: path.resolve(ROOT_DIR, 'office-admin.html'),
        };

  const pwaManifest = isAdminOnly
    ? {
        id: '/',
        name: 'গতি রাইড · অফিস অ্যাডমিন',
        short_name: 'গতি রাইড',
        description: 'গতি রাইড অফিস কন্ট্রোল প্যানেল।',
        theme_color: '#0b5e43',
        background_color: '#0b5e43',
        display: 'standalone' as const,
        start_url: '/',
        scope: '/',
        icons: [
          {src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
          {src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
          {src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
          {src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
        ],
      }
    : {
        id: '/',
        name: 'গতি রাইড',
        short_name: 'গতি রাইড',
        description: 'গতি রাইড — নড়াইল, যশোর, খুলনা ও গোপালগঞ্জের স্মার্ট রাইড শেয়ারিং অ্যাপ।',
        theme_color: '#0b5e43',
        background_color: '#0b5e43',
        display: 'standalone' as const,
        start_url: '/',
        scope: '/',
        icons: [
          {src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
          {src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
          {src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
          {src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
        ],
      };

  const navigateFallbackDenylist = isUserOnly
    ? [/^\/api\//, /^\/_redirects$/, /^\/downloads\//, /\.zip$/i]
    : [
        /^\/api\//,
        /^\/_redirects$/,
        /^\/downloads\//,
        /\.zip$/i,
        /^\/office-admin/,
        /^\/office-admin\.html$/,
        /^\/office-admin-manifest\.json$/,
      ];

  const includeAssets = isUserOnly
    ? ['icon.png', 'favicon.png', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png']
    : ['icon.png', 'favicon.png', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'office-admin-manifest.json'];

  const adminRewrite = officeAdminRewritePlugin(target);

  return {
    base: '/',
    build: {
      rollupOptions: {
        input: rollupInput,
      },
    },
    plugins: [
      ...(adminRewrite ? [adminRewrite] : []),
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        manifestFilename: 'manifest.json',
        includeAssets,
        manifest: pwaManifest,
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2}'],
          globIgnores: [
            '**/downloads/**',
            '**/*.zip',
            '**/assets/aistudio/1_248630a9.png',
            '**/assets/aistudio/1_534475ec.png',
            '**/assets/aistudio/1_602eca4e.png',
            '**/assets/aistudio/1_c47bf3a2.png',
            '**/assets/aistudio/2_9a456c4a.png',
            '**/assets/aistudio/3_f60ea602.png',
            '**/assets/aistudio/WhatsApp*',
          ],
          navigateFallback: '/index.html',
          navigateFallbackDenylist,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        async closeBundle(error?: Error): Promise<void> {
          if (error) {
            return;
          }
          const distDir = path.resolve(ROOT_DIR, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }

          const unusedChatScreenshots = [
            '1_248630a9.png',
            '1_534475ec.png',
            '1_602eca4e.png',
            '1_c47bf3a2.png',
            '2_9a456c4a.png',
            '3_f60ea602.png',
            'WhatsApp_Image_2026-11-30_at_12.27.31_PM_e6ea9722.jpeg',
          ];
          for (const fname of unusedChatScreenshots) {
            const p = path.resolve(distDir, 'assets/aistudio', fname);
            if (fs.existsSync(p)) {
              fs.rmSync(p, {force: true});
            }
          }

          if (!isAdminOnly) {
            const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
            const distAssets = path.resolve(distDir, 'src/assets');
            if (fs.existsSync(srcAssets)) {
              fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
            }
          }

          if (isUserOnly) {
            const extraAdminManifest = path.resolve(distDir, 'office-admin-manifest.json');
            if (fs.existsSync(extraAdminManifest)) {
              fs.rmSync(extraAdminManifest, {force: true});
            }
            return;
          }

          const builtAdminHtml = path.resolve(distDir, 'office-admin.html');
          if (fs.existsSync(builtAdminHtml)) {
            if (isAdminOnly) {
              // Promote office-admin.html as root index.html for standalone Admin deploys
              fs.copyFileSync(builtAdminHtml, path.resolve(distDir, 'index.html'));
            }
            const dirAdmin = path.resolve(distDir, 'office-admin');
            fs.mkdirSync(dirAdmin, {recursive: true});
            fs.copyFileSync(builtAdminHtml, path.resolve(dirAdmin, 'index.html'));
          }

          // Emit static source ZIP bundles for Netlify / static hosting admin panel downloads
          const downloadsDir = path.resolve(distDir, 'downloads');
          fs.mkdirSync(downloadsDir, {recursive: true});
          const [userZip, adminZip, completeZip] = await Promise.all([
            buildUserRiderZipBuffer(),
            buildAdminOfficeZipBuffer(),
            buildCompleteArchiveZipBuffer(),
          ]);
          fs.writeFileSync(path.resolve(downloadsDir, 'user-rider.zip'), userZip.buffer);
          fs.writeFileSync(path.resolve(downloadsDir, 'admin-office.zip'), adminZip.buffer);
          fs.writeFileSync(path.resolve(downloadsDir, 'complete-archive.zip'), completeZip.buffer);
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(ROOT_DIR, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
