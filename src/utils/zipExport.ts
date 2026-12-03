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
import {
  ADMIN_ONLY_SOURCE_FILES,
  buildAdminOfficeManifestJson,
  buildAdminStandaloneHtml,
  buildAdminStandaloneViteConfig,
  buildCleanStandalonePackageJson,
  buildUserRiderFirebaseJson,
  buildUserRiderManifestJson,
  buildUserRiderNetlifyToml,
  buildUserRiderVercelJson,
  buildUserRiderViteConfig,
  DEFAULT_GITIGNORE,
  USER_ONLY_SOURCE_FILES,
} from './standaloneTemplates';

const SOURCE_FILE_LOADERS = import.meta.glob(
  [
    '/index.html',
    '/office-admin.html',
    '/package.json',
    '/tsconfig.json',
    '/vite.config.ts',
    '/server.ts',
    '/netlify.toml',
    '/vercel.json',
    '/firebase.json',
    '/firebase-applet-config.json',
    '/firebase-blueprint.json',
    '/firestore.rules',
    '/eslint.config.js',
    '/metadata.json',
    '/.env.example',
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

async function addBinaryAssetsToZip(
  zip: JSZip,
  assetUrls: string[],
  targetPrefix: string
): Promise<number> {
  let added = 0;
  await Promise.all(
    assetUrls.map(async (assetUrl) => {
      try {
        const res = await fetch(assetUrl);
        if (!res.ok) return;
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const isBinaryAsset = /\.(png|jpg|jpeg|svg|ico|webp)$/i.test(assetUrl);
        if (isBinaryAsset && contentType.includes('text/html')) {
          return;
        }
        const buf = await res.arrayBuffer();
        const cleanPath = assetUrl.replace(/^\//, '');
        zip.file(`${targetPrefix}${cleanPath}`, buf);
        added++;
      } catch {
        // Skip unavailable asset cleanly
      }
    })
  );
  return added;
}

async function loadSourceEntriesInBatches(
  entries: Array<[string, () => Promise<string>]>,
  onBatchDone: (completed: number) => void,
  onFileLoaded: (relPath: string, content: string) => void
) {
  const BATCH_SIZE = 10;
  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const batch = entries.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async ([rawPath, loader]) => {
        const relPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;
        try {
          const content = await loader();
          onFileLoaded(relPath, content);
        } catch {
          // Skip unreadable file cleanly
        }
      })
    );
    onBatchDone(Math.min(entries.length, i + batch.length));
  }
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

export function triggerZipDownload(blob: Blob, filename: string): string {
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) {
        a.parentNode.removeChild(a);
      }
    }, 1500);
  } catch {
    // Fallback link remains accessible via returned blob URL
  }
  return url;
}

export async function fetchAndDownloadStaticZip(
  urlPath: string,
  filename: string,
  onProgress?: (percent: number, stage: string) => void
): Promise<{ fileCount: number; filename: string; downloadUrl: string }> {
  onProgress?.(25, 'সার্ভার থেকে প্রস্তুত ZIP ফাইল ডাউনলোড হচ্ছে...');
  const res = await fetch(urlPath, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`ZIP ডাউনলোড ব্যর্থ হয়েছে (HTTP ${res.status})।`);
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    throw new Error('ZIP ফাইলের পরিবর্তে HTML পেজ ফিরে এসেছে।');
  }
  onProgress?.(70, 'ZIP ফাইল যাচাই ও সংরক্ষণ হচ্ছে...');
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.length < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('ডাউনলোড করা ফাইলটি বৈধ ZIP আর্কাইভ নয়।');
  }
  const blob = new Blob([buf], { type: 'application/zip' });
  onProgress?.(100, 'ডাউনলোড শুরু হয়েছে!');
  const downloadUrl = triggerZipDownload(blob, filename);
  return { fileCount: 1, filename, downloadUrl };
}

/**
 * 1. Standalone User (Passenger) + Rider (Driver) Source ZIP
 *    - Extract to a folder and build/deploy anywhere (`npm run build` -> `dist`)
 *    - Contains ZERO Admin code or routes.
 */
export async function generateAndDownloadUserRiderZip(
  onProgress?: (percent: number, stage: string) => void
): Promise<{ fileCount: number; filename: string; downloadUrl: string }> {
  const zip = new JSZip();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `goti-ride-user-rider-source-${dateStamp}.zip`;
  let fileCount = 0;

  if (!SOURCE_FILE_LOADERS['/src/App.tsx']) {
    return fetchAndDownloadStaticZip('/downloads/user-rider.zip', filename, onProgress);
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

  const entries = Object.entries(SOURCE_FILE_LOADERS).filter(([rawPath]) => {
    const relPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;
    const isSrcFile = relPath.startsWith('src/');
    return isSrcFile ? !ADMIN_ONLY_SOURCE_FILES.has(relPath) : rootAllowed.has(relPath);
  });

  await loadSourceEntriesInBatches(
    entries,
    (done) => {
      const pct = 10 + Math.round((done / Math.max(1, entries.length)) * 40);
      onProgress?.(pct, `যাত্রী ও রাইডার ফাইল যুক্ত হচ্ছে (${fileCount})...`);
    },
    (relPath, content) => {
      zip.file(
        relPath,
        relPath === 'package.json' ? buildCleanStandalonePackageJson(content, 'user') : content
      );
      fileCount++;
    }
  );

  // Standalone hosting & build configuration (User + Rider ONLY)
  zip.file('.gitignore', DEFAULT_GITIGNORE);
  zip.file('.node-version', '22\n');
  zip.file('.nvmrc', '22\n');
  zip.file('vite.config.ts', buildUserRiderViteConfig());
  zip.file('netlify.toml', buildUserRiderNetlifyToml());
  zip.file('vercel.json', buildUserRiderVercelJson());
  zip.file('firebase.json', buildUserRiderFirebaseJson());
  zip.file('public/manifest.json', buildUserRiderManifestJson());
  zip.file(
    'DEPLOY-GUIDE.txt',
    `গতি রাইড — যাত্রী ও রাইডার অ্যাপ (User & Rider Standalone)
==========================================================
১. এই ZIP ফাইলটি Extract (আনজিপ) করুন।
২. এখানে শুধুমাত্র যাত্রী (Passenger) ও রাইডার (Driver) অ্যাপ রয়েছে—অ্যাডমিন প্যানেলের কোনো কোড নেই।
৩. বিল্ড ও পাবলিশ করার নিয়ম (Cloudflare Pages / Netlify / Vercel / Firebase):
   - Build command: npm run build
   - Publish directory: dist
   - Node.js version: 22 (.node-version ও .nvmrc ফাইল যুক্ত করা আছে)
৪. পাবলিশ হওয়ার পর Firebase Console -> Authentication -> Settings -> Authorized domains-এ আপনার নতুন ডোমেইন নাম যুক্ত করুন।
`
  );
  fileCount += 9;

  onProgress?.(55, 'ইমেজ ও PWA আইকন সংগ্রহ করা হচ্ছে...');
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
  const downloadUrl = triggerZipDownload(blob, filename);
  return { fileCount, filename, downloadUrl };
}

/**
 * 2. Standalone Office Admin Panel (Boss & Staff) + Complete Live Data ZIP
 *    - Extract to a folder and deploy directly to its own URL (`npm run build` -> `dist`)
 *    - Includes ALL live data backups (CSV + JSON) across all collections.
 */
export async function generateAndDownloadAdminStandaloneZip(
  input: BundleZipInput
): Promise<{ fileCount: number; filename: string; downloadUrl: string }> {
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

  const entries = Object.entries(SOURCE_FILE_LOADERS).filter(([rawPath]) => {
    const relPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;
    const isSrcFile = relPath.startsWith('src/');
    return isSrcFile ? !USER_ONLY_SOURCE_FILES.has(relPath) : rootAllowed.has(relPath);
  });

  await loadSourceEntriesInBatches(
    entries,
    (done) => {
      const pct = 10 + Math.round((done / Math.max(1, entries.length)) * 35);
      onProgress?.(pct, `অ্যাডমিন সোর্স ফাইল যুক্ত হচ্ছে (${fileCount})...`);
    },
    (relPath, content) => {
      zip.file(
        relPath,
        relPath === 'package.json' ? buildCleanStandalonePackageJson(content, 'admin') : content
      );
      fileCount++;
    }
  );
  if (fileCount === 0) {
    throw new Error('অ্যাডমিন সোর্স ফাইল লোড করা যায়নি।');
  }

  // Standalone Office Admin Entry & universal static hosting configs
  const adminHtml = buildAdminStandaloneHtml();
  zip.file('.gitignore', DEFAULT_GITIGNORE);
  zip.file('.node-version', '22\n');
  zip.file('.nvmrc', '22\n');
  zip.file('index.html', adminHtml);
  zip.file('office-admin.html', adminHtml);
  zip.file('vite.config.ts', buildAdminStandaloneViteConfig());
  zip.file('netlify.toml', buildUserRiderNetlifyToml());
  zip.file('vercel.json', buildUserRiderVercelJson());
  zip.file('firebase.json', buildUserRiderFirebaseJson());
  zip.file(
    'DEPLOY-GUIDE.txt',
    `গতি রাইড — অফিস অ্যাডমিন প্যানেল (Boss & Staff Standalone)
==========================================================
১. এই ZIP ফাইলটি Extract (আনজিপ) করুন।
২. এখানে শুধুমাত্র অফিস বস ও স্টাফদের অ্যাডমিন প্যানেল + সব গুরুত্বপূর্ণ লাইভ ডেটাবেস ব্যাকআপ ("data-snapshots/") রয়েছে।
৩. নতুন আলাদা সাইটে পাবলিশ করার নিয়ম (Cloudflare Pages / Netlify / Vercel / Firebase):
   - Build command: npm run build
   - Publish directory: dist
   - Node.js version: 22 (.node-version ও .nvmrc ফাইল যুক্ত করা আছে)
৪. অবশ্যই Firebase Console -> Authentication -> Settings -> Authorized domains-এ এই নতুন Admin ডোমেইন নাম যুক্ত করুন, তাহলে বস ও স্টাফদের Google লগইন কাজ করবে।
৫. যেকোনো সময় আপনার প্রোজেক্টের সব যাত্রী, রাইডার, রাইড, ভাড়া, জোন, লোকেশন, ওয়ালেট, কমিশন ও স্টাফ ডেটা "data-snapshots/" ফোল্ডারে CSV ও JSON আকারে পাবেন।
`
  );
  fileCount += 10;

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

  zip.file('public/manifest.json', buildAdminOfficeManifestJson(true));
  zip.file('public/office-admin-manifest.json', buildAdminOfficeManifestJson(false));
  fileCount += 2;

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
  const downloadUrl = triggerZipDownload(blob, filename);
  return { fileCount, filename, downloadUrl };
}

/**
 * 3. Full Combined Multi-App Archive + All Live Data Backup (.ZIP)
 */
export async function generateAndDownloadAllFilesZip(
  input: BundleZipInput
): Promise<{ fileCount: number; filename: string; downloadUrl: string }> {
  const { onProgress } = input;
  const zip = new JSZip();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `goti-ride-complete-archive-${dateStamp}.zip`;

  if (!SOURCE_FILE_LOADERS['/src/App.tsx']) {
    return fetchAndDownloadStaticZip('/downloads/complete-archive.zip', filename, onProgress);
  }

  let fileCount = 0;
  onProgress?.(10, 'অ্যাপ্লিকেশন সোর্স ফাইল সংগ্রহ করা হচ্ছে...');

  const sourceEntries = Object.entries(SOURCE_FILE_LOADERS);
  await loadSourceEntriesInBatches(
    sourceEntries,
    (done) => {
      const pct = 10 + Math.round((done / Math.max(1, sourceEntries.length)) * 35);
      onProgress?.(pct, `সোর্স ফাইল যোগ হচ্ছে (${done}/${sourceEntries.length})...`);
    },
    (relPath, content) => {
      zip.file(`source/${relPath}`, content);
      fileCount++;
    }
  );
  zip.file('source/.gitignore', DEFAULT_GITIGNORE);
  zip.file('source/.node-version', '22\n');
  zip.file('source/.nvmrc', '22\n');
  zip.file('source/public/manifest.json', buildUserRiderManifestJson());
  zip.file('source/public/office-admin-manifest.json', buildAdminOfficeManifestJson(false));
  fileCount += 5;

  onProgress?.(50, 'PWA ও আইকন অ্যাসেট সংগ্রহ করা হচ্ছে...');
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
  const downloadUrl = triggerZipDownload(blob, filename);

  return { fileCount, filename, downloadUrl };
}

