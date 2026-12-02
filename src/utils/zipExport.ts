import JSZip from 'jszip';
import { calculateCommissionAmount, getDriverWalletBalance } from '../data/seedData';
import { firebaseConfig } from '../firebase';
import {
  CommissionPayment,
  CustomLocation,
  Driver,
  FaresZonesConfig,
  Ride,
  StaffAccount,
  User,
  WalletTopUpRequest,
} from '../types';
import { isHashedPassword } from './authUtils';

const SOURCE_FILE_LOADERS = import.meta.glob(
  [
    '/index.html',
    '/office-admin.html',
    '/package.json',
    '/tsconfig.json',
    '/vite.config.ts',
    '/netlify.toml',
    '/vercel.json',
    '/firebase.json',
    '/firebase-applet-config.json',
    '/firebase-blueprint.json',
    '/firestore.rules',
    '/eslint.config.js',
    '/public/_redirects',
    '/metadata.json',
    '/.env.example',
    '/.github/workflows/auto-split-deploy.yml',
    '/.github/scripts/split-branches.mjs',
    '/scripts/build-drop-zips.mjs',
    '/src/**/*.ts',
    '/src/**/*.tsx',
    '/src/**/*.css',
  ],
  { query: '?raw', import: 'default' }
) as Record<string, () => Promise<string>>;

const SRC_ASSET_URL_LOADERS = import.meta.glob(
  ['/src/assets/**/*.jpg', '/src/assets/**/*.jpeg', '/src/assets/**/*.png', '/src/assets/**/*.svg'],
  { query: '?url', import: 'default' }
) as Record<string, () => Promise<string>>;

const ADMIN_ONLY_SOURCE_FILES = new Set([
  'src/AdminApp.tsx',
  'src/adminMain.tsx',
  'src/components/AdminPortal.tsx',
  'src/components/AdminAddRiderModal.tsx',
  'src/utils/zipExport.ts',
  'src/utils/exportUtils.ts',
]);

const USER_ONLY_SOURCE_FILES = new Set([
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

function escapeCsvCell(value: string | number | boolean | undefined | null): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '0';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  let str = value === undefined || value === null ? '' : String(value);
  if (/^[\s\uFEFF\xA0]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvString(
  headers: string[],
  rows: Array<Array<string | number | boolean | undefined | null>>
): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export interface BundleZipInput {
  users: User[];
  drivers: Driver[];
  rides: Ride[];
  faresZones: FaresZonesConfig;
  locations?: CustomLocation[];
  walletTopUps?: WalletTopUpRequest[];
  commissionPayments?: CommissionPayment[];
  staffAccounts?: StaffAccount[];
  onProgress?: (percent: number, stage: string) => void;
}

const DEFAULT_GITIGNORE = `node_modules/
dist/
.env
.env.local
.env.*.local
*.local
.DS_Store
`;

function buildUserRiderViteConfig(): string {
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
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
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

function buildUserRiderNetlifyToml(): string {
  return `[build]
  command = "npm run build"
  publish = "dist"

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
`;
}

function buildUserRiderVercelJson(): string {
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

function buildUserRiderFirebaseJson(): string {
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

function buildAdminStandaloneHtml(): string {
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

function buildAdminStandaloneViteConfig(): string {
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
          const distDir = path.resolve(__dirname, 'dist');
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
        '@': path.resolve(__dirname, '.'),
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

async function addBinaryAssetsToZip(
  zip: JSZip,
  assetUrls: string[],
  targetPrefix: string
): Promise<number> {
  let added = 0;
  for (const assetUrl of assetUrls) {
    try {
      const res = await fetch(assetUrl);
      if (res.ok) {
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const isBinaryAsset = /\.(png|jpg|jpeg|svg|ico|webp)$/i.test(assetUrl);
        if (isBinaryAsset && contentType.includes('text/html')) {
          continue;
        }
        const buf = await res.arrayBuffer();
        const cleanPath = assetUrl.replace(/^\//, '');
        zip.file(`${targetPrefix}${cleanPath}`, buf);
        added++;
      }
    } catch {
      // Skip unavailable asset cleanly
    }
  }
  return added;
}

async function addSrcAssetsToZip(zip: JSZip): Promise<number> {
  let added = 0;
  for (const [rawPath, loader] of Object.entries(SRC_ASSET_URL_LOADERS)) {
    const cleanZipPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;
    try {
      const assetUrl = await loader();
      const res = await fetch(assetUrl);
      if (res.ok) {
        zip.file(cleanZipPath, await res.arrayBuffer());
        added++;
        continue;
      }
    } catch {
      // Fallback to root path fetch below
    }
    try {
      const res = await fetch(rawPath);
      if (res.ok) {
        zip.file(cleanZipPath, await res.arrayBuffer());
        added++;
      }
    } catch {
      // Skip unreadable asset
    }
  }
  return added;
}

function appendAllDataSnapshotsToZip(zip: JSZip, input: BundleZipInput, dateStamp: string): number {
  const {
    users,
    drivers,
    rides,
    faresZones,
    locations = [],
    walletTopUps = [],
    commissionPayments = [],
    staffAccounts = [],
  } = input;

  let count = 0;
  const safeUsers = users.map(({ recoveryPinHash: _rp, ...rest }) => ({
    ...rest,
    password: '[PROTECTED]',
  }));
  const safeDrivers = drivers.map(({ recoveryPinHash: _rp, ...rest }) => ({
    ...rest,
    password: '[PROTECTED]',
  }));

  const completedRides = rides.filter((r) => r.status === 'completed');
  const totalRevenue = completedRides.reduce(
    (sum, r) => sum + (Number.isFinite(r.fare) ? r.fare : 0),
    0
  );
  const totalCommission = completedRides.reduce((sum, r) => {
    const safeFare = Number.isFinite(r.fare) && r.fare > 0 ? r.fare : 0;
    const comm =
      typeof r.commissionAmount === 'number' && Number.isFinite(r.commissionAmount)
        ? r.commissionAmount
        : calculateCommissionAmount(
            safeFare,
            faresZones.commissionRate,
            faresZones.commissionMode,
            faresZones.fixedCommissionAmount
          );
    return sum + (Number.isFinite(comm) ? comm : 0);
  }, 0);

  zip.file(
    `data-snapshots/full-backup-${dateStamp}.json`,
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        appName: 'গতি রাইড · অফিস অ্যাডমিন',
        summary: {
          totalPassengers: users.length,
          totalDrivers: drivers.length,
          activeRides: rides.filter((r) =>
            ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
          ).length,
          completedRides: completedRides.length,
          totalRevenue,
          totalCommission,
          totalLocations: locations.length,
          totalWalletTopUps: walletTopUps.length,
          totalCommissionPayments: commissionPayments.length,
          totalStaffAccounts: staffAccounts.length,
        },
        users: safeUsers,
        drivers: safeDrivers,
        faresZones,
        rides,
        locations,
        walletTopUps,
        commissionPayments,
        staffAccounts,
      },
      null,
      2
    )
  );
  count++;

  zip.file(`data-snapshots/passengers-${dateStamp}.json`, JSON.stringify(safeUsers, null, 2));
  zip.file(`data-snapshots/drivers-${dateStamp}.json`, JSON.stringify(safeDrivers, null, 2));
  zip.file(`data-snapshots/rides-${dateStamp}.json`, JSON.stringify(rides, null, 2));
  zip.file(`data-snapshots/fares-zones-${dateStamp}.json`, JSON.stringify(faresZones, null, 2));
  zip.file(`data-snapshots/locations-${dateStamp}.json`, JSON.stringify(locations, null, 2));
  zip.file(`data-snapshots/wallet-topups-${dateStamp}.json`, JSON.stringify(walletTopUps, null, 2));
  zip.file(
    `data-snapshots/commission-payments-${dateStamp}.json`,
    JSON.stringify(commissionPayments, null, 2)
  );
  zip.file(`data-snapshots/staff-accounts-${dateStamp}.json`, JSON.stringify(staffAccounts, null, 2));
  count += 8;

  zip.file(
    `data-snapshots/passengers-${dateStamp}.csv`,
    buildCsvString(
      ['ID', 'Name', 'Phone', 'PasswordStatus', 'Status', 'CreatedAt'],
      users.map((u) => [
        u.id,
        u.name,
        u.phone,
        isHashedPassword(u.password) ? 'Protected' : 'Migrating',
        u.status,
        new Date(u.createdAt).toISOString(),
      ])
    )
  );

  zip.file(
    `data-snapshots/drivers-${dateStamp}.csv`,
    buildCsvString(
      [
        'ID',
        'Name',
        'Phone',
        'NID',
        'ServiceArea',
        'VehicleType',
        'VehicleNumber',
        'VehicleModel',
        'LicenseNumber',
        'Status',
        'IsOnline',
        'WalletBalanceBDT',
        'TotalCommissionPaidBDT',
        'CreatedAt',
      ],
      drivers.map((d) => [
        d.id,
        d.name,
        d.phone,
        d.nidNumber || '',
        d.serviceArea || '',
        d.vehicleType,
        d.vehicleNumber,
        d.vehicleModel || '',
        d.licenseNumber || '',
        d.status,
        d.isOnline,
        getDriverWalletBalance(d),
        d.totalCommissionPaid ?? 0,
        new Date(d.createdAt).toISOString(),
      ])
    )
  );

  zip.file(
    `data-snapshots/rides-${dateStamp}.csv`,
    buildCsvString(
      [
        'RideID',
        'Zone',
        'Pickup',
        'Dropoff',
        'DistanceKM',
        'VehicleType',
        'Emergency',
        'FareBDT',
        'CommissionBDT',
        'NetEarningBDT',
        'PaymentMethod',
        'TransactionID',
        'Status',
        'PassengerName',
        'PassengerPhone',
        'DriverName',
        'DriverPhone',
        'DriverVehicleNumber',
        'PassengerRating',
        'DriverRating',
        'CreatedAt',
        'CompletedAt',
      ],
      rides.map((r) => {
        const fare = Number.isFinite(r.fare) ? r.fare : 0;
        const comm =
          r.status === 'completed'
            ? typeof r.commissionAmount === 'number' && Number.isFinite(r.commissionAmount)
              ? r.commissionAmount
              : calculateCommissionAmount(
                  fare,
                  faresZones.commissionRate,
                  faresZones.commissionMode,
                  faresZones.fixedCommissionAmount
                )
            : 0;
        const net = r.status === 'completed' ? Math.max(0, fare - comm) : 0;
        return [
          r.id,
          r.zone,
          r.pickup,
          r.dropoff,
          Number.isFinite(r.distanceKm) ? r.distanceKm : 0,
          r.vehicleType,
          Boolean(r.isEmergency),
          fare,
          comm,
          net,
          r.paymentMethod,
          r.transactionId || '',
          r.status,
          r.passengerName,
          r.passengerPhone,
          r.driverName || '',
          r.driverPhone || '',
          r.driverVehicleNumber || '',
          r.ratingByPassenger ?? '',
          r.ratingByDriver ?? '',
          new Date(r.createdAt).toISOString(),
          r.status === 'completed' && Number.isFinite(r.updatedAt)
            ? new Date(r.updatedAt).toISOString()
            : '',
        ];
      })
    )
  );

  zip.file(
    `data-snapshots/locations-${dateStamp}.csv`,
    buildCsvString(
      ['ID', 'NameBn', 'NameEn', 'Upazila', 'District', 'Lat', 'Lng', 'LandmarkNote', 'Active'],
      locations.map((loc) => [
        loc.id,
        loc.nameBn,
        loc.nameEn,
        loc.upazila,
        loc.district,
        loc.lat ?? '',
        loc.lng ?? '',
        loc.landmarkNote || '',
        loc.active,
      ])
    )
  );

  zip.file(
    `data-snapshots/wallet-topups-${dateStamp}.csv`,
    buildCsvString(
      ['ID', 'DriverID', 'DriverName', 'DriverPhone', 'Method', 'AmountBDT', 'TransactionID', 'SenderPhone', 'Status', 'AdminNote', 'CreatedAt'],
      walletTopUps.map((wt) => [
        wt.id,
        wt.driverId,
        wt.driverName,
        wt.driverPhone,
        wt.method,
        wt.amount,
        wt.transactionId,
        wt.senderPhone || '',
        wt.status,
        wt.adminNote || '',
        new Date(wt.createdAt).toISOString(),
      ])
    )
  );

  zip.file(
    `data-snapshots/commission-payments-${dateStamp}.csv`,
    buildCsvString(
      ['ID', 'DriverID', 'DriverName', 'DriverPhone', 'AmountBDT', 'Method', 'Note', 'PaidAt'],
      commissionPayments.map((cp) => [
        cp.id,
        cp.driverId,
        cp.driverName,
        cp.driverPhone,
        cp.amount,
        cp.method,
        cp.note || '',
        new Date(cp.paidAt).toISOString(),
      ])
    )
  );

  zip.file(
    `data-snapshots/staff-accounts-${dateStamp}.csv`,
    buildCsvString(
      ['Email', 'Name', 'Designation', 'Phone', 'Role', 'Status', 'CreatedAt'],
      staffAccounts.map((st) => [
        st.email,
        st.name,
        st.designation,
        st.phone || '',
        st.role,
        st.status,
        new Date(st.createdAt).toISOString(),
      ])
    )
  );
  count += 7;

  zip.file(
    `publish/publish-config-${dateStamp}.json`,
    JSON.stringify(
      {
        appInfo: {
          name: 'গতি রাইড · অফিস অ্যাডমিন',
          banglaName: 'গতি রাইড · অফিস অ্যাডমিন',
          version: '1.0.0',
          themeColor: '#0b5e43',
          liveUrl: typeof window !== 'undefined' ? window.location.origin : '',
        },
        firebase: {
          projectId: firebaseConfig?.projectId || '',
          firestoreDatabaseId: firebaseConfig?.firestoreDatabaseId || '',
          collections: [
            'users',
            'drivers',
            'fares_zones',
            'rides',
            'rides/{rideId}/messages',
            'wallet_topups',
            'locations',
            'commission_payments',
            'staff_accounts',
          ],
        },
      },
      null,
      2
    )
  );
  count += 1;
  return count;
}

function triggerZipDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

/**
 * 1. Standalone User (Passenger) + Rider (Driver) Source ZIP
 *    - Extract to a folder and build/deploy anywhere (`npm run build` -> `dist`)
 *    - Contains ZERO Admin code or routes.
 */
export async function generateAndDownloadUserRiderZip(
  onProgress?: (percent: number, stage: string) => void
): Promise<{ fileCount: number; filename: string }> {
  const zip = new JSZip();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `goti-ride-user-rider-source-${dateStamp}.zip`;
  let fileCount = 0;

  if (!SOURCE_FILE_LOADERS['/src/App.tsx']) {
    throw new Error(
      'এই অ্যাডমিন প্যানেলটি আলাদা Admin-only বিল্ড থেকে চলছে, তাই এখানে যাত্রী ও রাইডার অ্যাপের সোর্স ফাইল নেই। যাত্রী ও রাইডার ZIP মূল প্রজেক্ট বা কম্বাইন্ড আর্কাইভ থেকে ডাউনলোড করুন।'
    );
  }

  onProgress?.(10, 'যাত্রী ও রাইডার অ্যাপের সোর্স ফাইল সংগ্রহ করা হচ্ছে...');

  const rootAllowed = new Set([
    'index.html',
    'package.json',
    'tsconfig.json',
    'eslint.config.js',
    'metadata.json',
    '.env.example',
    'firebase-applet-config.json',
  ]);

  const entries = Object.entries(SOURCE_FILE_LOADERS);
  for (let i = 0; i < entries.length; i++) {
    const [rawPath, loader] = entries[i];
    const relPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;

    const isSrcFile = relPath.startsWith('src/');
    const isAllowed = isSrcFile ? !ADMIN_ONLY_SOURCE_FILES.has(relPath) : rootAllowed.has(relPath);
    if (!isAllowed) continue;

    try {
      const content = await loader();
      zip.file(relPath, content);
      fileCount++;
    } catch {
      // Skip unreadable file
    }
    const pct = 10 + Math.round(((i + 1) / Math.max(1, entries.length)) * 40);
    onProgress?.(pct, `যাত্রী ও রাইডার ফাইল যুক্ত হচ্ছে (${fileCount})...`);
  }

  // Standalone hosting & build configuration (User + Rider ONLY)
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
  fileCount += 7;

  onProgress?.(55, 'ইমেজ ও PWA আইকন সংগ্রহ করা হচ্ছে...');
  fileCount += await addBinaryAssetsToZip(
    zip,
    [
      '/manifest.json',
      '/icon.png',
      '/icon.svg',
      '/favicon.png',
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/pwa-maskable-512x512.png',
      '/apple-touch-icon.png',
      '/assets/aistudio/1_35591f52.png',
    ],
    'public/'
  );
  fileCount += await addSrcAssetsToZip(zip);

  onProgress?.(78, 'যাত্রী ও রাইডার সোর্স ZIP তৈরি হচ্ছে...');
  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
    (meta) => {
      const pct = 78 + Math.round((meta.percent / 100) * 21);
      onProgress?.(Math.min(99, pct), `ZIP কম্প্রেস হচ্ছে (${Math.round(meta.percent)}%)...`);
    }
  );

  onProgress?.(100, 'ডাউনলোড শুরু হয়েছে!');
  triggerZipDownload(blob, filename);
  return { fileCount, filename };
}

/**
 * 2. Standalone Office Admin Panel (Boss & Staff) + Complete Live Data ZIP
 *    - Extract to a folder and deploy directly to its own URL (`npm run build` -> `dist`)
 *    - Includes ALL live data backups (CSV + JSON) across all collections.
 */
export async function generateAndDownloadAdminStandaloneZip(
  input: BundleZipInput
): Promise<{ fileCount: number; filename: string }> {
  const { onProgress } = input;
  const zip = new JSZip();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `goti-ride-admin-office-source-${dateStamp}.zip`;
  let fileCount = 0;

  onProgress?.(10, 'অফিস অ্যাডমিন প্যানেলের সোর্স ফাইল সংগ্রহ করা হচ্ছে...');

  const rootAllowed = new Set([
    'package.json',
    'tsconfig.json',
    'eslint.config.js',
    'metadata.json',
    '.env.example',
    'firebase-applet-config.json',
    'firebase-blueprint.json',
    'firestore.rules',
  ]);

  const entries = Object.entries(SOURCE_FILE_LOADERS);
  for (let i = 0; i < entries.length; i++) {
    const [rawPath, loader] = entries[i];
    const relPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;

    const isSrcFile = relPath.startsWith('src/');
    const isAllowed = isSrcFile ? !USER_ONLY_SOURCE_FILES.has(relPath) : rootAllowed.has(relPath);
    if (!isAllowed) continue;

    try {
      const content = await loader();
      zip.file(relPath, content);
      fileCount++;
    } catch {
      // Skip unreadable file
    }
    const pct = 10 + Math.round(((i + 1) / Math.max(1, entries.length)) * 35);
    onProgress?.(pct, `অ্যাডমিন সোর্স ফাইল যুক্ত হচ্ছে (${fileCount})...`);
  }

  // Standalone Office Admin Entry & universal static hosting configs
  const adminHtml = buildAdminStandaloneHtml();
  zip.file('.gitignore', DEFAULT_GITIGNORE);
  zip.file('index.html', adminHtml);
  zip.file('office-admin.html', adminHtml);
  zip.file('vite.config.ts', buildAdminStandaloneViteConfig());
  zip.file('netlify.toml', buildUserRiderNetlifyToml());
  zip.file('vercel.json', buildUserRiderVercelJson());
  zip.file('firebase.json', buildUserRiderFirebaseJson());
  zip.file('public/_redirects', '/office-admin /index.html 200\n/office-admin/ /index.html 200\n/* /index.html 200\n');
  zip.file(
    'DEPLOY-GUIDE.txt',
    `গতি রাইড — অফিস অ্যাডমিন প্যানেল (Boss & Staff Standalone)
==========================================================
১. এই ZIP ফাইলটি Extract (আনজিপ) করুন।
২. এখানে শুধুমাত্র অফিস বস ও স্টাফদের অ্যাডমিন প্যানেল + সব গুরুত্বপূর্ণ লাইভ ডেটাবেস ব্যাকআপ ("data-snapshots/") রয়েছে।
৩. নতুন আলাদা সাইটে পাবলিশ করার নিয়ম:
   - GitHub-এ পুশ করে আপনার হোস্টিংয়ে Connect করুন অথবা "npm install && npm run build" চালিয়ে "dist" ফোল্ডার আপলোড করুন।
   - Build command: npm run build
   - Publish directory: dist
৪. অবশ্যই Firebase Console -> Authentication -> Settings -> Authorized domains-এ এই নতুন Admin ডোমেইন নাম যুক্ত করুন, তাহলে বস ও স্টাফদের Google লগইন কাজ করবে।
৫. যেকোনো সময় আপনার প্রোজেক্টের সব যাত্রী, রাইডার, রাইড, ভাড়া, জোন, লোকেশন, ওয়ালেট, কমিশন ও স্টাফ ডেটা "data-snapshots/" ফোল্ডারে CSV ও JSON আকারে পাবেন।
`
  );
  fileCount += 9;

  onProgress?.(50, 'অ্যাডমিন আইকন ও ম্যানিফেস্ট সংগ্রহ করা হচ্ছে...');
  fileCount += await addBinaryAssetsToZip(
    zip,
    [
      '/icon.png',
      '/icon.svg',
      '/favicon.png',
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/pwa-maskable-512x512.png',
      '/apple-touch-icon.png',
    ],
    'public/'
  );

  // Use office-admin manifest as primary manifest.json for standalone Admin deploy
  try {
    const manifestRes = await fetch('/office-admin-manifest.json');
    if (manifestRes.ok) {
      const rawManifest = await manifestRes.json();
      const standaloneManifest = {
        ...rawManifest,
        id: '/',
        start_url: '/',
        scope: '/',
      };
      zip.file('public/manifest.json', JSON.stringify(standaloneManifest, null, 2));
      zip.file('public/office-admin-manifest.json', JSON.stringify(rawManifest, null, 2));
      fileCount += 2;
    }
  } catch {
    // Fallback handled by VitePWA manifest generator
  }

  onProgress?.(65, 'সব লাইভ ডেটা (CSV ও JSON) ব্যাকআপ তৈরি হচ্ছে...');
  fileCount += appendAllDataSnapshotsToZip(zip, input, dateStamp);

  onProgress?.(80, 'অফিস অ্যাডমিন ও ডেটা ZIP তৈরি হচ্ছে...');
  const blob = await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
    (meta) => {
      const pct = 80 + Math.round((meta.percent / 100) * 19);
      onProgress?.(Math.min(99, pct), `ZIP কম্প্রেস হচ্ছে (${Math.round(meta.percent)}%)...`);
    }
  );

  onProgress?.(100, 'ডাউনলোড শুরু হয়েছে!');
  triggerZipDownload(blob, filename);
  return { fileCount, filename };
}

/**
 * 3. Full Combined Multi-App Archive + All Live Data Backup (.ZIP)
 */
export async function generateAndDownloadAllFilesZip(
  input: BundleZipInput
): Promise<{ fileCount: number; filename: string }> {
  const { onProgress } = input;
  const zip = new JSZip();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `goti-ride-complete-archive-${dateStamp}.zip`;

  let fileCount = 0;
  onProgress?.(10, 'অ্যাপ্লিকেশন সোর্স ফাইল সংগ্রহ করা হচ্ছে...');

  const sourceEntries = Object.entries(SOURCE_FILE_LOADERS);
  for (let i = 0; i < sourceEntries.length; i++) {
    const [rawPath, loader] = sourceEntries[i];
    try {
      const content = await loader();
      const zipPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;
      zip.file(`source/${zipPath}`, content);
      fileCount++;
    } catch {
      // Skip unreadable loader cleanly
    }
    if (sourceEntries.length > 0) {
      const pct = 10 + Math.round(((i + 1) / sourceEntries.length) * 35);
      onProgress?.(pct, `সোর্স ফাইল যোগ হচ্ছে (${i + 1}/${sourceEntries.length})...`);
    }
  }
  zip.file('source/.gitignore', DEFAULT_GITIGNORE);
  fileCount++;

  onProgress?.(50, 'PWA ও আইকন অ্যাসেট সংগ্রহ করা হচ্ছে...');
  fileCount += await addBinaryAssetsToZip(
    zip,
    [
      '/manifest.json',
      '/office-admin-manifest.json',
      '/_redirects',
      '/icon.png',
      '/icon.svg',
      '/favicon.png',
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/pwa-maskable-512x512.png',
      '/apple-touch-icon.png',
      '/assets/aistudio/1_35591f52.png',
    ],
    'source/public/'
  );

  // Also include src/assets binaries under source/
  for (const [rawPath, loader] of Object.entries(SRC_ASSET_URL_LOADERS)) {
    const cleanZipPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;
    try {
      const url = await loader();
      const res = await fetch(url);
      if (res.ok) {
        zip.file(`source/${cleanZipPath}`, await res.arrayBuffer());
        fileCount++;
        continue;
      }
    } catch {
      // Fallback below
    }
    try {
      const res = await fetch(rawPath);
      if (res.ok) {
        zip.file(`source/${cleanZipPath}`, await res.arrayBuffer());
        fileCount++;
      }
    } catch {
      // Skip unreadable asset
    }
  }

  onProgress?.(65, 'ডাটাবেস স্ন্যাপশট ও রিপোর্ট তৈরি হচ্ছে...');
  fileCount += appendAllDataSnapshotsToZip(zip, input, dateStamp);

  onProgress?.(78, 'ZIP আর্কাইভ কম্প্রেস করা হচ্ছে...');
  const blob = await zip.generateAsync(
    {
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    },
    (meta) => {
      const pct = 78 + Math.round((meta.percent / 100) * 21);
      onProgress?.(Math.min(99, pct), `ZIP তৈরি হচ্ছে (${Math.round(meta.percent)}%)...`);
    }
  );

  onProgress?.(100, 'ডাউনলোড শুরু হয়েছে!');
  triggerZipDownload(blob, filename);

  return { fileCount, filename };
}

function isZipMagicBuffer(buf: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buf);
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

async function fetchValidZipBuffer(assetUrl: string): Promise<ArrayBuffer> {
  const candidates = [assetUrl, `${assetUrl}?v=${Date.now()}`];
  let lastStatus = 0;
  let gotHtml = false;

  for (const url of candidates) {
    const res = await fetch(url, { cache: 'no-store' });
    lastStatus = res.status;
    if (!res.ok) continue;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const buf = await res.arrayBuffer();
    if (!contentType.includes('text/html') && isZipMagicBuffer(buf)) {
      return buf;
    }
    gotHtml = true;
  }

  if (gotHtml) {
    throw new Error(
      'এই ডোমেইনে সরাসরি স্ট্যাটিক ZIP ফাইল পাওয়া যায়নি (সার্ভার HTML পেজ দিয়েছে)। অনুগ্রহ করে প্রজেক্ট আপডেট/পুনরায় পাবলিশ করুন অথবা নিচের সোর্স কোড ZIP বাটন ব্যবহার করুন।'
    );
  }
  throw new Error(
    `প্যাকেজ ফাইল পাওয়া যায়নি (${lastStatus || 'network'})। নিচের সোর্স কোড ZIP ব্যবহার করে npm run build চালিয়ে dist আপলোড করুন।`
  );
}

async function downloadPrebuiltWebBuildZip(
  assetUrl: string,
  targetFilename: string,
  labelBn: string,
  onProgress?: (percent: number, stage: string) => void
): Promise<{ fileCount: number; filename: string }> {
  onProgress?.(20, `${labelBn} ওয়েব বিল্ড প্যাকেজ ডাউনলোড হচ্ছে...`);
  const buf = await fetchValidZipBuffer(assetUrl);
  onProgress?.(60, 'স্ট্যাটিক ফাইল যাচাই করা হচ্ছে...');
  const parsed = await JSZip.loadAsync(buf);
  if (!parsed.file('index.html')) {
    throw new Error('অকার্যকর ওয়েব বিল্ড বান্ডেল পাওয়া গেছে।');
  }
  const fileCount = Object.values(parsed.files).filter((f) => !f.dir).length;
  onProgress?.(100, 'ডাউনলোড শুরু হয়েছে!');
  triggerZipDownload(new Blob([buf], { type: 'application/zip' }), targetFilename);
  return { fileCount, filename: targetFilename };
}

/**
 * 4. Pre-Built Static Web Build ZIP (User + Rider ONLY)
 *    - Extract & upload directly to any static web host (NO npm run build needed)
 */
export async function generateAndDownloadUserRiderWebBuildZip(
  onProgress?: (percent: number, stage: string) => void
): Promise<{ fileCount: number; filename: string }> {
  const dateStamp = new Date().toISOString().slice(0, 10);
  return downloadPrebuiltWebBuildZip(
    '/downloads/user-rider-web-build.zip',
    `goti-ride-user-rider-web-build-${dateStamp}.zip`,
    'যাত্রী ও রাইডার',
    onProgress
  );
}

/**
 * 5. Pre-Built Static Web Build ZIP (Office Admin ONLY)
 *    - Extract & upload directly to any static web host (NO npm run build needed)
 */
export async function generateAndDownloadAdminWebBuildZip(
  onProgress?: (percent: number, stage: string) => void
): Promise<{ fileCount: number; filename: string }> {
  const dateStamp = new Date().toISOString().slice(0, 10);
  return downloadPrebuiltWebBuildZip(
    '/downloads/admin-office-web-build.zip',
    `goti-ride-admin-office-web-build-${dateStamp}.zip`,
    'অফিস অ্যাডমিন',
    onProgress
  );
}

