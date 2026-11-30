import JSZip from 'jszip';
import { calculateCommissionAmount, getDriverWalletBalance } from '../data/seedData';
import { firebaseConfig } from '../firebase';
import { Driver, FaresZonesConfig, Ride, User } from '../types';
import { isHashedPassword } from './authUtils';

// Bundle project source & configuration files cleanly using Vite raw glob loaders
const SOURCE_FILE_LOADERS = import.meta.glob(
  [
    '/index.html',
    '/package.json',
    '/tsconfig.json',
    '/vite.config.ts',
    '/netlify.toml',
    '/public/_redirects',
    '/metadata.json',
    '/firebase-blueprint.json',
    '/firestore.rules',
    '/src/**/*.ts',
    '/src/**/*.tsx',
    '/src/**/*.css',
    '!/src/utils/zipExport.ts',
  ],
  { query: '?raw', import: 'default' }
) as Record<string, () => Promise<string>>;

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
  onProgress?: (percent: number, stage: string) => void;
}

export async function generateAndDownloadAllFilesZip(input: BundleZipInput): Promise<{
  fileCount: number;
  filename: string;
}> {
  const { users, drivers, rides, faresZones, onProgress } = input;
  const zip = new JSZip();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `goti-ride-all-files-${dateStamp}.zip`;

  let fileCount = 0;
  onProgress?.(10, 'অ্যাপ্লিকেশন সোর্স ফাইল সংগ্রহ করা হচ্ছে...');

  // 1. Project Source Files
  const sourceEntries = Object.entries(SOURCE_FILE_LOADERS);
  for (let i = 0; i < sourceEntries.length; i++) {
    const [rawPath, loader] = sourceEntries[i];
    try {
      const content = await loader();
      const zipPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;
      zip.file(`source/${zipPath}`, content);
      fileCount++;
    } catch {
      // Skip any unreadable loader cleanly
    }
    if (sourceEntries.length > 0) {
      const pct = 10 + Math.round(((i + 1) / sourceEntries.length) * 35);
      onProgress?.(pct, `সোর্স ফাইল যোগ হচ্ছে (${i + 1}/${sourceEntries.length})...`);
    }
  }

  // 2. Public PWA Assets & Manifest
  onProgress?.(50, 'PWA ও আইকন অ্যাসেট সংগ্রহ করা হচ্ছে...');
  const publicAssets = [
    '/manifest.json',
    '/_redirects',
    '/icon.png',
    '/favicon.png',
    '/pwa-192x192.png',
    '/pwa-512x512.png',
    '/pwa-maskable-512x512.png',
    '/apple-touch-icon.png',
    '/assets/aistudio/1_35591f52.png',
  ];

  for (const assetUrl of publicAssets) {
    try {
      const res = await fetch(assetUrl);
      if (res.ok) {
        const buf = await res.arrayBuffer();
        zip.file(`public-assets/${assetUrl.replace(/^\//, '')}`, buf);
        fileCount++;
      }
    } catch {
      // Skip if asset is unavailable in current preview mode
    }
  }

  // 3. Live Database Snapshots (JSON + CSV, credentials redacted)
  onProgress?.(65, 'ডাটাবেস স্ন্যাপশট ও রিপোর্ট তৈরি হচ্ছে...');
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

  zip.file(
    `data-snapshots/full-backup-${dateStamp}.json`,
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        appName: 'GOTI RIDE (গতি রাইড)',
        summary: {
          totalPassengers: users.length,
          totalDrivers: drivers.length,
          activeRides: rides.filter((r) =>
            ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
          ).length,
          completedRides: completedRides.length,
          totalRevenue,
        },
        users: safeUsers,
        drivers: safeDrivers,
        faresZones,
        rides,
      },
      null,
      2
    )
  );
  fileCount++;

  zip.file(`data-snapshots/passengers-${dateStamp}.json`, JSON.stringify(safeUsers, null, 2));
  zip.file(`data-snapshots/drivers-${dateStamp}.json`, JSON.stringify(safeDrivers, null, 2));
  zip.file(`data-snapshots/rides-${dateStamp}.json`, JSON.stringify(rides, null, 2));
  zip.file(`data-snapshots/fares-zones-${dateStamp}.json`, JSON.stringify(faresZones, null, 2));
  fileCount += 4;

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
        'VehicleType',
        'VehicleNumber',
        'Status',
        'IsOnline',
        'WalletBalanceBDT',
        'CreatedAt',
      ],
      drivers.map((d) => [
        d.id,
        d.name,
        d.phone,
        d.vehicleType,
        d.vehicleNumber,
        d.status,
        d.isOnline,
        getDriverWalletBalance(d),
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
  fileCount += 3;

  // 4. Publish Config & AssetLinks Template
  zip.file(
    `publish/publish-config-${dateStamp}.json`,
    JSON.stringify(
      {
        appInfo: {
          name: 'GOTI RIDE',
          banglaName: 'গতি রাইড',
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
          ],
        },
      },
      null,
      2
    )
  );
  zip.file(
    'publish/assetlinks.json',
    JSON.stringify(
      [
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'com.gotiride.app',
            sha256_cert_fingerprints: ['REPLACE_WITH_YOUR_PLAY_STORE_SHA256_FINGERPRINT'],
          },
        },
      ],
      null,
      2
    )
  );
  zip.file(
    'README.txt',
    [
      'গতি রাইড (Goti Ride) — সম্পূর্ণ প্রজেক্ট ও ডেটা আর্কাইভ',
      `Exported At: ${new Date().toISOString()}`,
      `Total Files Bundled: ${fileCount + 1}`,
      '',
      'Folders:',
      '- source/: React + TypeScript + Tailwind + Firebase + Netlify config (netlify.toml & public/_redirects)',
      '- public-assets/: PWA manifest, _redirects, icons, and banner media',
      '- data-snapshots/: Live JSON and UTF-8 CSV exports (credentials redacted)',
      '- publish/: Deployment configuration and Android TWA assetlinks template',
      '',
      'To deploy on Netlify (fixes 404 Page Not Found):',
      '  1. Extract source/ and push to Git or run "npm install && npm run build" inside source/',
      '  2. Publish directory: dist (dist/ contains top-level index.html and _redirects with /* /index.html 200)',
      '  3. Or drag-and-drop the built dist/ folder directly into Netlify Drop.',
    ].join('\n')
  );
  fileCount += 3;

  onProgress?.(75, 'ZIP আর্কাইভ কম্প্রেস করা হচ্ছে...');
  const blob = await zip.generateAsync(
    {
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    },
    (meta) => {
      const pct = 75 + Math.round((meta.percent / 100) * 24);
      onProgress?.(Math.min(99, pct), `ZIP তৈরি হচ্ছে (${Math.round(meta.percent)}%)...`);
    }
  );

  onProgress?.(100, 'ডাউনলোড শুরু হয়েছে!');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);

  return { fileCount, filename };
}
