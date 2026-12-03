import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import {
  calculateCommissionAmount,
  calculateFare,
  calculateZoneDistanceKm,
  DEFAULT_ADMIN_BKASH,
  DEFAULT_ADMIN_NAGAD,
  DEFAULT_COMMISSION_MODE,
  DEFAULT_COMMISSION_PAYMENTS,
  DEFAULT_COMMISSION_RATE,
  DEFAULT_CUSTOM_LOCATIONS,
  DEFAULT_DRIVERS,
  DEFAULT_FARE_ROUNDING_STEP,
  DEFAULT_FARES,
  DEFAULT_FARES_ZONES,
  DEFAULT_FIXED_COMMISSION,
  DEFAULT_GLOBAL_ADJUSTMENT_PERCENT,
  DEFAULT_MIN_WALLET_THRESHOLD,
  DEFAULT_NIGHT_PEAK_CHARGE,
  DEFAULT_NIGHT_PEAK_ENABLED,
  DEFAULT_REQUIRE_RIDER_APPROVAL,
  DEFAULT_RIDES,
  DEFAULT_USERS,
  DEFAULT_ZONES,
  FarePricingOptions,
  findMissingSeedLocations,
  getDriverWalletBalance,
  haversineDistanceKm,
  INITIAL_RIDER_WALLET_BALANCE,
  mergeMissingSeedLocations,
} from '../data/seedData';
import {
  auth,
  db,
  firebaseConfig,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../firebase';
import {
  CommissionMode,
  CommissionPayment,
  ConnectionMode,
  CustomLocation,
  Driver,
  FaresZonesConfig,
  PaymentMethod,
  Ride,
  RideMessage,
  RideStatus,
  StaffAccount,
  StaffRole,
  StaffStatus,
  User,
  VehicleFare,
  WalletTopUpMethod,
  WalletTopUpRequest,
  Zone,
} from '../types';
import {
  hashPassword,
  isHashedPassword,
  isValidMobilePhone,
  normalizePhoneInput,
  verifyPassword,
} from '../utils/authUtils';
import {
  checkActionCooldown,
  isValidAdminSession,
  markActionCooldown,
  sanitizeId,
  sanitizeText,
} from '../utils/securityUtils';

const AUTHORIZED_ADMIN_EMAIL = 'mollaifrim92@gmail.com';
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

let activeVerifiedStaffAccount: StaffAccount | null = null;

export function isVerifiedOwnerBoss(): boolean {
  const user = auth?.currentUser;
  return Boolean(
    user &&
      user.emailVerified &&
      (user.email || '').toLowerCase() === AUTHORIZED_ADMIN_EMAIL
  );
}

export function isVerifiedBossAdmin(): boolean {
  if (isVerifiedOwnerBoss()) return true;
  const user = auth?.currentUser;
  const email = (user?.email || '').toLowerCase();
  return Boolean(
    user &&
      user.emailVerified &&
      activeVerifiedStaffAccount &&
      activeVerifiedStaffAccount.email.toLowerCase() === email &&
      activeVerifiedStaffAccount.status === 'active' &&
      activeVerifiedStaffAccount.role === 'boss'
  );
}

export function isVerifiedFirebaseAdmin(): boolean {
  if (isVerifiedOwnerBoss()) return true;
  const user = auth?.currentUser;
  const email = (user?.email || '').toLowerCase();
  return Boolean(
    user &&
      user.emailVerified &&
      activeVerifiedStaffAccount &&
      activeVerifiedStaffAccount.email.toLowerCase() === email &&
      activeVerifiedStaffAccount.status === 'active'
  );
}

export function getVerifiedStaffAccount(): StaffAccount | null {
  const user = auth?.currentUser;
  if (!user || !user.emailVerified) return null;
  const email = (user.email || '').toLowerCase();
  if (email === AUTHORIZED_ADMIN_EMAIL) {
    return {
      id: AUTHORIZED_ADMIN_EMAIL,
      email: AUTHORIZED_ADMIN_EMAIL,
      name: 'গতি রাইড অফিস বস',
      designation: 'প্রতিষ্ঠাতা ও প্রধান অ্যাডমিন (Boss)',
      role: 'boss',
      status: 'active',
      allowDownloads: true,
      createdAt: 1,
      updatedAt: 1,
    };
  }
  if (
    activeVerifiedStaffAccount &&
    activeVerifiedStaffAccount.email.toLowerCase() === email &&
    activeVerifiedStaffAccount.status === 'active'
  ) {
    return activeVerifiedStaffAccount;
  }
  return null;
}

export async function verifyOfficeGoogleAccount(rawEmail: string): Promise<{
  authorized: boolean;
  role?: StaffRole;
  staff?: StaffAccount | null;
}> {
  const email = (rawEmail || '').trim().toLowerCase();
  if (!email) return { authorized: false };
  if (email === AUTHORIZED_ADMIN_EMAIL) {
    const bossProfile: StaffAccount = {
      id: AUTHORIZED_ADMIN_EMAIL,
      email: AUTHORIZED_ADMIN_EMAIL,
      name: 'গতি রাইড অফিস বস',
      designation: 'প্রতিষ্ঠাতা ও প্রধান অ্যাডমিন (Boss)',
      role: 'boss',
      status: 'active',
      allowDownloads: true,
      createdAt: 1,
      updatedAt: 1,
    };
    return { authorized: true, role: 'boss', staff: bossProfile };
  }
  if (!db) {
    return { authorized: false };
  }
  try {
    const snap = await getDoc(doc(db, 'staff_accounts', email));
    if (!snap.exists()) {
      activeVerifiedStaffAccount = null;
      return { authorized: false };
    }
    const staff = snap.data() as StaffAccount;
    if (staff.status !== 'active') {
      activeVerifiedStaffAccount = null;
      return { authorized: false };
    }
    activeVerifiedStaffAccount = staff;
    return { authorized: true, role: staff.role, staff };
  } catch {
    activeVerifiedStaffAccount = null;
    return { authorized: false };
  }
}

function needsNarail39Upgrade(zones?: Zone[]): boolean {
  if (!zones || zones.length < 39) return true;
  return (
    !zones.some((z) => z.id === 'narail_bichhali') ||
    !zones.some((z) => z.id === 'narail_baranal_iliachhabad')
  );
}

const LS_KEYS = {
  USERS: 'goti_ride_users_v1',
  DRIVERS: 'goti_ride_drivers_v1',
  FARES_ZONES: 'goti_ride_fares_zones_v3',
  RIDES: 'goti_ride_rides_v1',
  WALLET_TOPUPS: 'goti_ride_wallet_topups_v1',
  LOCATIONS: 'goti_ride_locations_v1',
  COMMISSION_PAYMENTS: 'goti_ride_comm_payments_v1',
  STAFF_ACCOUNTS: 'goti_ride_staff_accounts_v1',
  MESSAGES_PREFIX: 'goti_ride_messages_v1_',
};

function finiteOr<T extends number>(val: unknown, fallback: T): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function normalizeFaresZones(raw: FaresZonesConfig): FaresZonesConfig {
  const step: 1 | 5 | 10 =
    raw.fareRoundingStep === 10 || raw.fareRoundingStep === 1
      ? raw.fareRoundingStep
      : DEFAULT_FARE_ROUNDING_STEP;
  return {
    ...raw,
    fares: (raw.fares || DEFAULT_FARES).map((f) => ({
      ...f,
      baseFare: finiteOr(f.baseFare, 0),
      perKmRate: finiteOr(f.perKmRate, 0),
      minFare: finiteOr(f.minFare, finiteOr(f.baseFare, 0)),
      adjustmentPercent: finiteOr(f.adjustmentPercent, 0),
      extraCharge: finiteOr(f.extraCharge, 0),
      etaMinutes: finiteOr(f.etaMinutes, 5),
    })),
    fareRoundingStep: step,
    globalAdjustmentPercent: finiteOr(
      raw.globalAdjustmentPercent,
      DEFAULT_GLOBAL_ADJUSTMENT_PERCENT
    ),
    nightPeakEnabled:
      typeof raw.nightPeakEnabled === 'boolean'
        ? raw.nightPeakEnabled
        : DEFAULT_NIGHT_PEAK_ENABLED,
    nightPeakCharge: finiteOr(raw.nightPeakCharge, DEFAULT_NIGHT_PEAK_CHARGE),
    commissionRate: finiteOr(raw.commissionRate, DEFAULT_COMMISSION_RATE),
    commissionMode:
      raw.commissionMode === 'fixed' ? 'fixed' : DEFAULT_COMMISSION_MODE,
    fixedCommissionAmount: finiteOr(raw.fixedCommissionAmount, DEFAULT_FIXED_COMMISSION),
    minWalletThreshold: finiteOr(raw.minWalletThreshold, DEFAULT_MIN_WALLET_THRESHOLD),
    adminBkashNumber: raw.adminBkashNumber || DEFAULT_ADMIN_BKASH,
    adminNagadNumber: raw.adminNagadNumber || DEFAULT_ADMIN_NAGAD,
    requireRiderApproval:
      typeof raw.requireRiderApproval === 'boolean'
        ? raw.requireRiderApproval
        : DEFAULT_REQUIRE_RIDER_APPROVAL,
  };
}

const LOCAL_SYNC_EVENT = 'goti-ride-local-sync';

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent(LOCAL_SYNC_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function generateSafeId(prefix: string): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `${prefix}_${Date.now()}_${hex}`.replace(/[^a-zA-Z0-9_-]/g, '');
  }
  throw new Error('নিরাপদ আইডি তৈরির জন্য Web Crypto API প্রয়োজন।');
}

function sanitizeStr(val: string, maxLen: number): string {
  return sanitizeText(val, maxLen);
}

async function migrateLegacyUserHashes(list: User[]): Promise<{ next: User[]; changed: User[] }> {
  const changed: User[] = [];
  const next = await Promise.all(
    list.map(async (u) => {
      let updated = u;
      let dirty = false;
      if (u.password && !isHashedPassword(u.password)) {
        updated = { ...updated, password: await hashPassword(u.password) };
        dirty = true;
      }
      if (u.recoveryPinHash && !isHashedPassword(u.recoveryPinHash)) {
        updated = {
          ...updated,
          recoveryPinHash: await hashPassword(u.recoveryPinHash.trim().toLowerCase()),
        };
        dirty = true;
      }
      if (dirty) changed.push(updated);
      return updated;
    })
  );
  return { next, changed };
}

async function migrateLegacyDriverHashes(list: Driver[]): Promise<{ next: Driver[]; changed: Driver[] }> {
  const changed: Driver[] = [];
  const next = await Promise.all(
    list.map(async (d) => {
      let updated = d;
      let dirty = false;
      if (d.password && !isHashedPassword(d.password)) {
        updated = { ...updated, password: await hashPassword(d.password) };
        dirty = true;
      }
      if (d.recoveryPinHash && !isHashedPassword(d.recoveryPinHash)) {
        updated = {
          ...updated,
          recoveryPinHash: await hashPassword(d.recoveryPinHash.trim().toLowerCase()),
        };
        dirty = true;
      }
      if (dirty) changed.push(updated);
      return updated;
    })
  );
  return { next, changed };
}

export async function seedFirestoreIfAdminVerified() {
  if (!db || !isVerifiedFirebaseAdmin()) return;
  try {
    const [usersSnap, driversSnap, fzSnap, ridesSnap, locationsSnap, commPaySnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), where('createdAt', '>', 0))),
      getDocs(query(collection(db, 'drivers'), where('createdAt', '>', 0))),
      getDoc(doc(db, 'fares_zones', 'default')),
      getDocs(query(collection(db, 'rides'), where('createdAt', '>', 0))),
      getDocs(query(collection(db, 'locations'), where('createdAt', '>', 0))),
      getDocs(query(collection(db, 'commission_payments'), where('createdAt', '>', 0))),
    ]);

    const primaryWrites: Promise<void>[] = [];

    if (usersSnap.empty) {
      for (const u of DEFAULT_USERS) {
        primaryWrites.push(setDoc(doc(db, 'users', u.id), u));
      }
    }
    if (driversSnap.empty) {
      for (const d of DEFAULT_DRIVERS) {
        primaryWrites.push(setDoc(doc(db, 'drivers', d.id), d));
      }
    }
    if (!fzSnap.exists()) {
      primaryWrites.push(
        setDoc(doc(db, 'fares_zones', DEFAULT_FARES_ZONES.id), {
          ...DEFAULT_FARES_ZONES,
          updatedAt: Date.now(),
        })
      );
    } else {
      const existingFz = fzSnap.data() as FaresZonesConfig;
      if (needsNarail39Upgrade(existingFz.zones)) {
        primaryWrites.push(
          setDoc(doc(db, 'fares_zones', 'default'), {
            ...normalizeFaresZones(existingFz),
            id: 'default',
            zones: DEFAULT_ZONES,
            fares: existingFz.fares?.length === 5 ? existingFz.fares : DEFAULT_FARES_ZONES.fares,
            updatedAt: Date.now(),
          })
        );
      }
    }

    const existingRemoteLocations = locationsSnap.docs.map((d) => d.data() as CustomLocation);
    const missingSeedLocations = findMissingSeedLocations(existingRemoteLocations);
    for (const loc of missingSeedLocations) {
      primaryWrites.push(setDoc(doc(db, 'locations', loc.id), loc));
    }

    const BATCH_SIZE = 25;
    for (let i = 0; i < primaryWrites.length; i += BATCH_SIZE) {
      await Promise.all(primaryWrites.slice(i, i + BATCH_SIZE));
    }

    const secondaryWrites: Promise<void>[] = [];

    if (ridesSnap.empty) {
      for (const r of DEFAULT_RIDES) {
        const rideDocRef = doc(db, 'rides', r.id);
        secondaryWrites.push(
          (async () => {
            const {
              commissionAmount: _ca,
              commissionDeducted: _cd,
              commissionRate: _cr,
              commissionMode: _cm,
              ...baseRide
            } = r;
            await setDoc(rideDocRef, {
              ...baseRide,
              driverId: '',
              driverName: '',
              driverPhone: '',
              driverVehicleNumber: '',
              status: 'searching',
              updatedAt: baseRide.createdAt,
            });
            if (r.status !== 'searching') {
              await updateDoc(rideDocRef, {
                driverId: r.driverId || '',
                driverName: r.driverName || '',
                driverPhone: r.driverPhone || '',
                driverVehicleNumber: r.driverVehicleNumber || '',
                status: 'accepted',
                updatedAt: Math.max(baseRide.createdAt, r.updatedAt - 300),
              });
              await updateDoc(rideDocRef, {
                status: 'arrived',
                updatedAt: Math.max(baseRide.createdAt, r.updatedAt - 200),
              });
              await updateDoc(rideDocRef, {
                status: 'on_trip',
                updatedAt: Math.max(baseRide.createdAt, r.updatedAt - 100),
              });
              await updateDoc(rideDocRef, {
                status: 'completed',
                commissionRate: r.commissionRate ?? DEFAULT_COMMISSION_RATE,
                commissionAmount:
                  r.commissionAmount ??
                  calculateCommissionAmount(r.fare, r.commissionRate ?? DEFAULT_COMMISSION_RATE),
                commissionDeducted: true,
                updatedAt: r.updatedAt,
              });
            }
          })()
        );
      }
    }

    if (commPaySnap.empty) {
      for (const cp of DEFAULT_COMMISSION_PAYMENTS) {
        secondaryWrites.push(setDoc(doc(db, 'commission_payments', cp.id), cp));
      }
    }

    for (let i = 0; i < secondaryWrites.length; i += BATCH_SIZE) {
      await Promise.all(secondaryWrites.slice(i, i + BATCH_SIZE));
    }
  } catch (err) {
    console.warn('Firestore Admin seed sync warning:', err);
  }
}

function readLocalLocationsWithSeed(): CustomLocation[] {
  const local = readLocal<CustomLocation[]>(LS_KEYS.LOCATIONS, DEFAULT_CUSTOM_LOCATIONS);
  const { merged, added } = mergeMissingSeedLocations(local);
  if (added.length > 0) {
    try {
      localStorage.setItem(LS_KEYS.LOCATIONS, JSON.stringify(merged));
    } catch {
      // ignore storage quota errors
    }
  }
  return merged;
}

export function useGotiRideStore(options?: { enableStaffSync?: boolean }) {
  const enableStaffSync = Boolean(options?.enableStaffSync);
  const [users, setUsers] = useState<User[]>(() => readLocal(LS_KEYS.USERS, DEFAULT_USERS));
  const [drivers, setDrivers] = useState<Driver[]>(() =>
    readLocal(LS_KEYS.DRIVERS, DEFAULT_DRIVERS)
  );
  const [faresZones, setFaresZones] = useState<FaresZonesConfig>(() =>
    normalizeFaresZones(readLocal(LS_KEYS.FARES_ZONES, DEFAULT_FARES_ZONES))
  );
  const [rides, setRides] = useState<Ride[]>(() => readLocal(LS_KEYS.RIDES, DEFAULT_RIDES));
  const [walletTopUps, setWalletTopUps] = useState<WalletTopUpRequest[]>(() =>
    readLocal<WalletTopUpRequest[]>(LS_KEYS.WALLET_TOPUPS, [])
  );
  const [locations, setLocations] = useState<CustomLocation[]>(() => readLocalLocationsWithSeed());
  const [commissionPayments, setCommissionPayments] = useState<CommissionPayment[]>(() =>
    readLocal<CommissionPayment[]>(LS_KEYS.COMMISSION_PAYMENTS, DEFAULT_COMMISSION_PAYMENTS)
  );
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>(() =>
    readLocal<StaffAccount[]>(LS_KEYS.STAFF_ACCOUNTS, [])
  );
  const [currentOfficeProfile, setCurrentOfficeProfile] = useState<StaffAccount | null>(() =>
    getVerifiedStaffAccount()
  );
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('checking');
  const [connectionNote, setConnectionNote] = useState<string>('সংযোগ যাচাই হচ্ছে...');

  const usersRef = useRef<User[]>(users);
  const driversRef = useRef<Driver[]>(drivers);
  const faresZonesRef = useRef<FaresZonesConfig>(faresZones);
  const ridesRef = useRef<Ride[]>(rides);
  const walletTopUpsRef = useRef<WalletTopUpRequest[]>(walletTopUps);
  const locationsRef = useRef<CustomLocation[]>(locations);
  const commissionPaymentsRef = useRef<CommissionPayment[]>(commissionPayments);
  const staffAccountsRef = useRef<StaffAccount[]>(staffAccounts);

  usersRef.current = users;
  driversRef.current = drivers;
  faresZonesRef.current = faresZones;
  ridesRef.current = rides;
  walletTopUpsRef.current = walletTopUps;
  locationsRef.current = locations;
  commissionPaymentsRef.current = commissionPayments;
  staffAccountsRef.current = staffAccounts;

  const commitUsers = (next: User[]) => {
    usersRef.current = next;
    setUsers(next);
    writeLocal(LS_KEYS.USERS, next);
  };
  const commitDrivers = (next: Driver[]) => {
    driversRef.current = next;
    setDrivers(next);
    writeLocal(LS_KEYS.DRIVERS, next);
  };
  const commitFaresZones = (next: FaresZonesConfig) => {
    faresZonesRef.current = next;
    setFaresZones(next);
    writeLocal(LS_KEYS.FARES_ZONES, next);
  };
  const commitRides = (next: Ride[]) => {
    ridesRef.current = next;
    setRides(next);
    writeLocal(LS_KEYS.RIDES, next);
  };
  const commitWalletTopUps = (next: WalletTopUpRequest[]) => {
    walletTopUpsRef.current = next;
    setWalletTopUps(next);
    writeLocal(LS_KEYS.WALLET_TOPUPS, next);
  };
  const commitLocations = (next: CustomLocation[]) => {
    locationsRef.current = next;
    setLocations(next);
    writeLocal(LS_KEYS.LOCATIONS, next);
  };
  const commitCommissionPayments = (next: CommissionPayment[]) => {
    commissionPaymentsRef.current = next;
    setCommissionPayments(next);
    writeLocal(LS_KEYS.COMMISSION_PAYMENTS, next);
  };
  const commitStaffAccounts = (next: StaffAccount[]) => {
    staffAccountsRef.current = next;
    setStaffAccounts(next);
    writeLocal(LS_KEYS.STAFF_ACCOUNTS, next);
  };

  useEffect(() => {
    let active = true;
    const unsubs: Array<() => void> = [];

    const syncFromLocal = () => {
      if (!active) return;
      const u = readLocal(LS_KEYS.USERS, DEFAULT_USERS);
      const d = readLocal(LS_KEYS.DRIVERS, DEFAULT_DRIVERS);
      const fz = normalizeFaresZones(readLocal(LS_KEYS.FARES_ZONES, DEFAULT_FARES_ZONES));
      const r = readLocal(LS_KEYS.RIDES, DEFAULT_RIDES);
      const wt = readLocal<WalletTopUpRequest[]>(LS_KEYS.WALLET_TOPUPS, []);
      const loc = mergeMissingSeedLocations(
        readLocal<CustomLocation[]>(LS_KEYS.LOCATIONS, DEFAULT_CUSTOM_LOCATIONS)
      ).merged;
      const cp = readLocal<CommissionPayment[]>(
        LS_KEYS.COMMISSION_PAYMENTS,
        DEFAULT_COMMISSION_PAYMENTS
      );
      usersRef.current = u;
      driversRef.current = d;
      faresZonesRef.current = fz;
      ridesRef.current = r;
      walletTopUpsRef.current = wt;
      locationsRef.current = loc;
      commissionPaymentsRef.current = cp;
      setUsers(u);
      setDrivers(d);
      setFaresZones(fz);
      setRides(r);
      setWalletTopUps(wt);
      setLocations(loc);
      setCommissionPayments(cp);
    };

    window.addEventListener(LOCAL_SYNC_EVENT, syncFromLocal);
    window.addEventListener('storage', syncFromLocal);

    async function init() {
      // Always migrate any legacy plaintext local passwords/PINs on startup (even in local mode)
      const localUsersMig = await migrateLegacyUserHashes(readLocal(LS_KEYS.USERS, DEFAULT_USERS));
      if (localUsersMig.changed.length > 0 && active) {
        commitUsers(localUsersMig.next);
      }
      const localDriversMig = await migrateLegacyDriverHashes(
        readLocal(LS_KEYS.DRIVERS, DEFAULT_DRIVERS)
      );
      if (localDriversMig.changed.length > 0 && active) {
        commitDrivers(localDriversMig.next);
      }

      const conn = await testConnection();
      if (!active) return;

      if (!conn.ok || !db) {
        setConnectionMode('local');
        setConnectionNote(conn.reason || 'LocalStorage Fallback Active');
        return;
      }

      setConnectionMode('firestore');
      setConnectionNote(`Connected · ${firebaseConfig.projectId}`);

      await seedFirestoreIfAdminVerified();
      if (!active) return;

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), where('createdAt', '>', 0)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as User);
            if (list.length > 0 || !snap.metadata.fromCache) {
              const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
              void migrateLegacyUserHashes(sorted).then(({ next, changed }) => {
                if (!active) return;
                if (next.length > 0) commitUsers(next);
                if (isVerifiedFirebaseAdmin()) {
                  for (const u of changed) {
                    updateDoc(doc(db!, 'users', u.id), {
                      password: u.password,
                      ...(u.recoveryPinHash ? { recoveryPinHash: u.recoveryPinHash } : {}),
                      updatedAt: Date.now(),
                    }).catch(() => {});
                  }
                }
              });
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, 'users');
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'drivers'), where('createdAt', '>', 0)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as Driver);
            if (list.length > 0 || !snap.metadata.fromCache) {
              const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
              void migrateLegacyDriverHashes(sorted).then(({ next, changed }) => {
                if (!active) return;
                if (next.length > 0) commitDrivers(next);
                if (isVerifiedFirebaseAdmin()) {
                  for (const d of changed) {
                    updateDoc(doc(db!, 'drivers', d.id), {
                      password: d.password,
                      ...(d.recoveryPinHash ? { recoveryPinHash: d.recoveryPinHash } : {}),
                      updatedAt: Date.now(),
                    }).catch(() => {});
                  }
                }
              });
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, 'drivers');
          }
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'fares_zones', 'default'),
          (snap) => {
            if (snap.exists()) {
              const data = normalizeFaresZones(snap.data() as FaresZonesConfig);
              if (needsNarail39Upgrade(data.zones) && isVerifiedFirebaseAdmin()) {
                const upgraded: FaresZonesConfig = {
                  ...data,
                  id: 'default',
                  zones: DEFAULT_ZONES,
                  fares: data.fares?.length === 5 ? data.fares : DEFAULT_FARES_ZONES.fares,
                  updatedAt: Date.now(),
                };
                commitFaresZones(upgraded);
                setDoc(doc(db!, 'fares_zones', 'default'), upgraded).catch(() => {});
              } else {
                commitFaresZones(data);
              }
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, 'fares_zones/default');
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'rides'), where('createdAt', '>', 0)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as Ride);
            if (list.length > 0 || !snap.metadata.fromCache) {
              const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
              commitRides(sorted);
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, 'rides');
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'wallet_topups'), where('createdAt', '>', 0)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as WalletTopUpRequest);
            const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
            commitWalletTopUps(sorted);
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, 'wallet_topups');
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'locations'), where('createdAt', '>', 0)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as CustomLocation);
            if (list.length > 0) {
              const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
              commitLocations(sorted);
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, 'locations');
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'commission_payments'), where('createdAt', '>', 0)),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as CommissionPayment);
            if (list.length > 0) {
              const sorted = [...list].sort((a, b) => b.paidAt - a.paidAt);
              commitCommissionPayments(sorted);
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, 'commission_payments');
          }
        )
      );
      if (enableStaffSync && auth) {
        let staffDocUnsub: (() => void) | null = null;
        let staffListUnsub: (() => void) | null = null;

        const clearStaffWatchers = () => {
          if (staffDocUnsub) {
            staffDocUnsub();
            staffDocUnsub = null;
          }
          if (staffListUnsub) {
            staffListUnsub();
            staffListUnsub = null;
          }
        };

        const authUnsub = onAuthStateChanged(auth, (fbUser) => {
          clearStaffWatchers();
          if (!active) return;

          if (!fbUser || !fbUser.emailVerified || !fbUser.email) {
            activeVerifiedStaffAccount = null;
            setCurrentOfficeProfile(null);
            return;
          }

          const email = fbUser.email.trim().toLowerCase();
          if (email === AUTHORIZED_ADMIN_EMAIL) {
            activeVerifiedStaffAccount = null;
            setCurrentOfficeProfile(getVerifiedStaffAccount());
            staffListUnsub = onSnapshot(
              query(collection(db!, 'staff_accounts'), where('createdAt', '>', 0)),
              (snap) => {
                const list = snap.docs.map((d) => d.data() as StaffAccount);
                const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
                commitStaffAccounts(sorted);
              },
              (err) => {
                console.warn('Staff accounts list listener warning:', err);
              }
            );
          } else {
            staffDocUnsub = onSnapshot(
              doc(db!, 'staff_accounts', email),
              (snap) => {
                if (!snap.exists()) {
                  activeVerifiedStaffAccount = null;
                  setCurrentOfficeProfile(null);
                  return;
                }
                const data = snap.data() as StaffAccount;
                if (data.status === 'active') {
                  activeVerifiedStaffAccount = data;
                  setCurrentOfficeProfile(data);
                } else {
                  activeVerifiedStaffAccount = null;
                  setCurrentOfficeProfile(null);
                }
              },
              (err) => {
                console.warn('Staff profile listener warning:', err);
                activeVerifiedStaffAccount = null;
                setCurrentOfficeProfile(null);
              }
            );
          }
        });

        unsubs.push(() => {
          clearStaffWatchers();
          authUnsub();
        });
      }
    }

    init();

    return () => {
      active = false;
      window.removeEventListener(LOCAL_SYNC_EVENT, syncFromLocal);
      window.removeEventListener('storage', syncFromLocal);
      unsubs.forEach((u) => u());
    };
  }, [enableStaffSync]);

  // --- Admin Helper & Seed Sync ---

  function assertFirestoreAdminWriteReady() {
    if (connectionMode === 'firestore' && db && !isVerifiedFirebaseAdmin()) {
      throw new Error(
        'ডাটাবেসে পরিবর্তন সেভ করতে উপরের ব্যানার থেকে অনুমোদিত Google অ্যাডমিন অ্যাকাউন্ট যাচাই করে নিন।'
      );
    }
  }

  async function syncSeedToFirestore() {
    if (connectionMode !== 'firestore' || !db) return;
    assertFirestoreAdminWriteReady();
    await seedFirestoreIfAdminVerified();
  }

  // --- CRUD Actions ---

  async function createUser(input: {
    name: string;
    phone: string;
    password: string;
    securityQuestion?: string;
    recoveryAnswer?: string;
  }) {
    const cleanName = sanitizeStr(input.name, 100);
    if (cleanName.length < 2) {
      throw new Error('যাত্রীর পূর্ণ নাম (কমপক্ষে ২ অক্ষর) লিখুন।');
    }
    const cleanPhone = normalizePhoneInput(sanitizeStr(input.phone, 32));
    if (!isValidMobilePhone(cleanPhone)) {
      throw new Error('সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।');
    }
    const prevUsers = usersRef.current;
    if (prevUsers.some((u) => normalizePhoneInput(u.phone) === cleanPhone)) {
      throw new Error('এই মোবাইল নম্বর দিয়ে ইতিমধ্যে যাত্রী অ্যাকাউন্ট রয়েছে।');
    }
    const rawPass = sanitizeStr(input.password, 64);
    if (!isHashedPassword(rawPass) && rawPass.length < 4) {
      throw new Error('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
    }

    const now = Date.now();
    const hashedPassword = await hashPassword(rawPass);
    const cleanRecovery = sanitizeStr(input.recoveryAnswer || '', 64).toLowerCase();
    const recoveryPinHash = cleanRecovery ? await hashPassword(cleanRecovery) : '';
    const securityQuestion = sanitizeStr(input.securityQuestion || '', 160);

    const newUser: User = {
      id: generateSafeId('usr'),
      name: cleanName,
      phone: cleanPhone,
      password: hashedPassword,
      ...(securityQuestion ? { securityQuestion } : {}),
      ...(recoveryPinHash ? { recoveryPinHash } : {}),
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    const next = [newUser, ...prevUsers];
    commitUsers(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'users', newUser.id), newUser);
      } catch (err) {
        commitUsers(prevUsers);
        handleFirestoreError(err, OperationType.CREATE, `users/${newUser.id}`);
      }
    }
    return newUser;
  }

  async function updateUser(
    id: string,
    patch: Partial<
      Pick<User, 'name' | 'phone' | 'password' | 'status' | 'securityQuestion' | 'recoveryPinHash'>
    > & { recoveryAnswer?: string },
    caller: {
      adminToken?: string | null;
      actorUserId?: string | null;
      recoveryProofAnswer?: string;
    } = {}
  ) {
    const prevUsers = usersRef.current;
    const existing = prevUsers.find((u) => u.id === id);
    if (!existing) return;

    const isAdmin = isValidAdminSession(caller.adminToken);
    const isSelf = Boolean(caller.actorUserId && caller.actorUserId === id);
    const isRecoveryAttempt =
      Boolean(caller.recoveryProofAnswer) &&
      Object.keys(patch).length === 1 &&
      patch.password !== undefined;

    if (!isAdmin) {
      if (isRecoveryAttempt) {
        const cleanProof = sanitizeStr(caller.recoveryProofAnswer || '', 64).toLowerCase();
        const pinOk =
          Boolean(existing.recoveryPinHash) &&
          (await verifyPassword(cleanProof, existing.recoveryPinHash!));
        if (!pinOk) {
          throw new Error('রিকভারি পিন যাচাই ব্যর্থ হয়েছে।');
        }
      } else if (!isSelf) {
        throw new Error('অন্য যাত্রীর তথ্য পরিবর্তনের অনুমতি নেই।');
      }
    } else if (patch.status !== undefined) {
      assertFirestoreAdminWriteReady();
    }

    const nextName = patch.name !== undefined ? sanitizeStr(patch.name, 100) : existing.name;
    if (nextName.length < 2) {
      throw new Error('যাত্রীর পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
    }

    const nextPhone =
      patch.phone !== undefined
        ? normalizePhoneInput(sanitizeStr(patch.phone, 32))
        : existing.phone;
    if (!nextPhone) {
      throw new Error('সঠিক মোবাইল নম্বর বা ইউজার আইডি দিন।');
    }
    if (
      patch.phone !== undefined &&
      prevUsers.some((u) => u.id !== id && normalizePhoneInput(u.phone) === nextPhone)
    ) {
      throw new Error('এই মোবাইল নম্বরটি অন্য যাত্রীর অ্যাকাউন্টে ব্যবহৃত হচ্ছে।');
    }

    if (patch.password !== undefined) {
      const rawPass = sanitizeStr(patch.password, 64);
      if (!isHashedPassword(rawPass) && rawPass.length < 4) {
        throw new Error('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      }
    }

    const now = Date.now();
    const nextPassword =
      patch.password !== undefined
        ? await hashPassword(sanitizeStr(patch.password, 64))
        : existing.password;

    let nextRecoveryHash = existing.recoveryPinHash;
    if (patch.recoveryAnswer !== undefined) {
      const clean = sanitizeStr(patch.recoveryAnswer, 64).toLowerCase();
      nextRecoveryHash = clean ? await hashPassword(clean) : existing.recoveryPinHash;
    } else if (patch.recoveryPinHash !== undefined) {
      nextRecoveryHash = patch.recoveryPinHash;
    }

    const nextSecurityQuestion =
      patch.securityQuestion !== undefined
        ? sanitizeStr(patch.securityQuestion, 160)
        : existing.securityQuestion;

    const updated: User = {
      ...existing,
      name: nextName,
      phone: nextPhone,
      password: nextPassword,
      ...(nextSecurityQuestion !== undefined ? { securityQuestion: nextSecurityQuestion } : {}),
      ...(nextRecoveryHash !== undefined ? { recoveryPinHash: nextRecoveryHash } : {}),
      status: isAdmin && patch.status !== undefined ? patch.status : existing.status,
      updatedAt: now,
    };

    const next = prevUsers.map((u) => (u.id === id ? updated : u));
    commitUsers(next);

    if (connectionMode === 'firestore' && db) {
      try {
        if (isAdmin) {
          assertFirestoreAdminWriteReady();
          await updateDoc(doc(db, 'users', id), {
            name: updated.name,
            phone: updated.phone,
            password: updated.password,
            ...(updated.securityQuestion !== undefined
              ? { securityQuestion: updated.securityQuestion }
              : {}),
            ...(updated.recoveryPinHash !== undefined
              ? { recoveryPinHash: updated.recoveryPinHash }
              : {}),
            status: updated.status,
            updatedAt: now,
          });
        } else {
          const onlyPasswordReset =
            Object.keys(patch).length === 1 && patch.password !== undefined;
          if (onlyPasswordReset) {
            await updateDoc(doc(db, 'users', id), {
              password: updated.password,
              updatedAt: now,
            });
          } else {
            await updateDoc(doc(db, 'users', id), {
              name: updated.name,
              phone: updated.phone,
              password: updated.password,
              ...(updated.securityQuestion !== undefined
                ? { securityQuestion: updated.securityQuestion }
                : {}),
              ...(updated.recoveryPinHash !== undefined
                ? { recoveryPinHash: updated.recoveryPinHash }
                : {}),
              updatedAt: now,
            });
          }
        }
      } catch (err) {
        commitUsers(prevUsers);
        handleFirestoreError(err, OperationType.UPDATE, `users/${id}`);
      }
    }
  }

  async function deleteUser(id: string, adminToken?: string | null) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া যাত্রী মুছে ফেলা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    const prevUsers = usersRef.current;
    const next = prevUsers.filter((u) => u.id !== id);
    commitUsers(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await deleteDoc(doc(db, 'users', id));
      } catch (err) {
        commitUsers(prevUsers);
        handleFirestoreError(err, OperationType.DELETE, `users/${id}`);
      }
    }
  }

  async function createDriver(
    input: {
      name: string;
      phone: string;
      password: string;
      vehicleType: Driver['vehicleType'];
      vehicleNumber?: string;
      nidNumber?: string;
      serviceArea?: string;
      adminNote?: string;
      vehicleModel?: string;
      licenseNumber?: string;
      seatCapacity?: string;
      ambulanceCategory?: string;
      hospitalName?: string;
      emergencyContactPhone?: string;
      status?: Driver['status'];
      isOnline?: boolean;
      walletBalance?: number;
      securityQuestion?: string;
      recoveryAnswer?: string;
    },
    caller: { adminToken?: string | null } = {}
  ) {
    const isAdmin = isValidAdminSession(caller.adminToken);
    if (isAdmin) {
      assertFirestoreAdminWriteReady();
    }
    const cleanName = sanitizeStr(input.name, 100);
    if (cleanName.length < 2) {
      throw new Error('রাইডারের পূর্ণ নাম (কমপক্ষে ২ অক্ষর) লিখুন।');
    }
    const cleanPhone = normalizePhoneInput(sanitizeStr(input.phone, 32));
    if (!isValidMobilePhone(cleanPhone)) {
      throw new Error('সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।');
    }
    const prevDrivers = driversRef.current;
    if (prevDrivers.some((d) => normalizePhoneInput(d.phone) === cleanPhone)) {
      throw new Error('এই মোবাইল নম্বর দিয়ে ইতিমধ্যে রাইডার নিবন্ধিত আছে।');
    }
    const rawPass = sanitizeStr(input.password, 64);
    if (!isHashedPassword(rawPass) && rawPass.length < 4) {
      throw new Error('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
    }
    if (
      isAdmin &&
      input.walletBalance !== undefined &&
      !Number.isFinite(Number(input.walletBalance))
    ) {
      throw new Error('সঠিক ওয়ালেট ব্যালেন্স সংখ্যা দিন।');
    }

    const now = Date.now();
    const hashedPassword = await hashPassword(rawPass);
    const cleanRecovery = sanitizeStr(input.recoveryAnswer || '', 64).toLowerCase();
    const recoveryPinHash = cleanRecovery ? await hashPassword(cleanRecovery) : '';
    const securityQuestion = sanitizeStr(input.securityQuestion || '', 160);

    const autoApproveNewRiders = faresZonesRef.current.requireRiderApproval === false;
    const assignedStatus: Driver['status'] = isAdmin
      ? input.status || 'pending'
      : autoApproveNewRiders
        ? 'approved'
        : 'pending';
    const assignedOnline =
      isAdmin && assignedStatus === 'approved' ? Boolean(input.isOnline ?? false) : false;
    const assignedWallet = isAdmin
      ? input.walletBalance !== undefined && Number.isFinite(Number(input.walletBalance))
        ? Math.max(-100000, Math.min(1000000, Math.round(Number(input.walletBalance))))
        : assignedStatus === 'approved'
          ? INITIAL_RIDER_WALLET_BALANCE
          : 0
      : 0;

    const nidNumber = sanitizeStr(input.nidNumber || '', 32);
    const serviceArea = sanitizeStr(input.serviceArea || '', 64);
    const adminNote = isAdmin ? sanitizeStr(input.adminNote || '', 200) : '';
    const vehicleModel = sanitizeStr(input.vehicleModel || '', 100);
    const licenseNumber = sanitizeStr(input.licenseNumber || '', 64);
    const seatCapacity = sanitizeStr(input.seatCapacity || '', 32);
    const ambulanceCategory = sanitizeStr(input.ambulanceCategory || '', 64);
    const hospitalName = sanitizeStr(input.hospitalName || '', 120);
    const emergencyContactPhone = sanitizeStr(input.emergencyContactPhone || '', 32);

    const newDriver: Driver = {
      id: generateSafeId('drv'),
      name: cleanName,
      phone: cleanPhone,
      password: hashedPassword,
      ...(securityQuestion ? { securityQuestion } : {}),
      ...(recoveryPinHash ? { recoveryPinHash } : {}),
      vehicleType: input.vehicleType,
      vehicleNumber: sanitizeStr(input.vehicleNumber || '', 64),
      ...(nidNumber ? { nidNumber } : {}),
      ...(serviceArea ? { serviceArea } : {}),
      ...(adminNote ? { adminNote } : {}),
      ...(vehicleModel ? { vehicleModel } : {}),
      ...(licenseNumber ? { licenseNumber } : {}),
      ...(seatCapacity ? { seatCapacity } : {}),
      ...(ambulanceCategory ? { ambulanceCategory } : {}),
      ...(hospitalName ? { hospitalName } : {}),
      ...(emergencyContactPhone ? { emergencyContactPhone } : {}),
      status: assignedStatus,
      isOnline: assignedOnline,
      walletBalance: assignedWallet,
      totalCommissionPaid: 0,
      createdAt: now,
      updatedAt: now,
    };

    const next = [newDriver, ...prevDrivers];
    commitDrivers(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'drivers', newDriver.id), newDriver);
      } catch (err) {
        commitDrivers(prevDrivers);
        handleFirestoreError(err, OperationType.CREATE, `drivers/${newDriver.id}`);
      }
    }
    return newDriver;
  }

  async function updateDriver(
    id: string,
    patch: Partial<
      Pick<
        Driver,
        | 'name'
        | 'phone'
        | 'password'
        | 'securityQuestion'
        | 'recoveryPinHash'
        | 'vehicleType'
        | 'vehicleNumber'
        | 'nidNumber'
        | 'serviceArea'
        | 'adminNote'
        | 'vehicleModel'
        | 'licenseNumber'
        | 'seatCapacity'
        | 'ambulanceCategory'
        | 'hospitalName'
        | 'emergencyContactPhone'
        | 'status'
        | 'isOnline'
        | 'walletBalance'
        | 'totalCommissionPaid'
      >
    > & { recoveryAnswer?: string },
    caller: {
      adminToken?: string | null;
      actorDriverId?: string | null;
      recoveryProofAnswer?: string;
    } = {}
  ) {
    const prevDrivers = driversRef.current;
    const existing = prevDrivers.find((d) => d.id === id);
    if (!existing) {
      throw new Error('রাইডার অ্যাকাউন্টটি খুঁজে পাওয়া যায়নি।');
    }

    const isAdmin = isValidAdminSession(caller.adminToken);
    const isSelf = Boolean(caller.actorDriverId && caller.actorDriverId === id);
    const isRecoveryAttempt =
      Boolean(caller.recoveryProofAnswer) &&
      Object.keys(patch).length === 1 &&
      patch.password !== undefined;

    if (!isAdmin) {
      if (isRecoveryAttempt) {
        const cleanProof = sanitizeStr(caller.recoveryProofAnswer || '', 64).toLowerCase();
        const pinOk =
          Boolean(existing.recoveryPinHash) &&
          (await verifyPassword(cleanProof, existing.recoveryPinHash!));
        if (!pinOk) {
          throw new Error('রিকভারি পিন যাচাই ব্যর্থ হয়েছে।');
        }
      } else if (!isSelf) {
        throw new Error('অন্য রাইডারের প্রোফাইল পরিবর্তনের অনুমতি নেই।');
      }
      if (
        patch.status !== undefined ||
        patch.walletBalance !== undefined ||
        patch.totalCommissionPaid !== undefined ||
        patch.adminNote !== undefined
      ) {
        throw new Error('এই পরিবর্তন শুধুমাত্র অ্যাডমিন করতে পারবেন।');
      }
    } else {
      assertFirestoreAdminWriteReady();
    }

    const nextName =
      patch.name !== undefined
        ? sanitizeStr(patch.name, 100)
        : sanitizeStr(existing.name || 'রাইডার', 100);
    if (nextName.length < 2) {
      throw new Error('রাইডারের পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
    }
    const nextPhone =
      patch.phone !== undefined
        ? normalizePhoneInput(sanitizeStr(patch.phone, 32))
        : sanitizeStr(existing.phone || '', 32);
    if (!nextPhone || nextPhone.length < 3) {
      throw new Error('সঠিক মোবাইল নম্বর দিন।');
    }
    if (
      patch.phone !== undefined &&
      prevDrivers.some((d) => d.id !== id && normalizePhoneInput(d.phone) === nextPhone)
    ) {
      throw new Error('এই মোবাইল নম্বরটি অন্য রাইডারের নামে ব্যবহৃত হচ্ছে।');
    }
    if (patch.password !== undefined) {
      const rawPass = sanitizeStr(patch.password, 64);
      if (!isHashedPassword(rawPass) && rawPass.length < 4) {
        throw new Error('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      }
    }
    if (
      isAdmin &&
      patch.walletBalance !== undefined &&
      !Number.isFinite(Number(patch.walletBalance))
    ) {
      throw new Error('সঠিক ওয়ালেট ব্যালেন্স সংখ্যা দিন।');
    }
    if (
      isAdmin &&
      patch.totalCommissionPaid !== undefined &&
      !Number.isFinite(Number(patch.totalCommissionPaid))
    ) {
      throw new Error('সঠিক কমিশন পরিমাণের সংখ্যা দিন।');
    }

    const minThreshold =
      faresZonesRef.current.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;
    const rawWallet =
      isAdmin && patch.walletBalance !== undefined
        ? Number(patch.walletBalance)
        : getDriverWalletBalance(existing);
    const targetWallet = Math.max(
      -100000,
      Math.min(1000000, Math.round(Number.isFinite(rawWallet) ? rawWallet : 0))
    );
    const nextStatus = isAdmin && patch.status !== undefined ? patch.status : existing.status;

    if (patch.isOnline === true && (nextStatus !== 'approved' || targetWallet < minThreshold)) {
      throw new Error(
        nextStatus !== 'approved'
          ? 'শুধুমাত্র অ্যাডমিন অনুমোদিত রাইডাররা অনলাইন হতে পারবেন।'
          : `ওয়ালেট ব্যালেন্স সর্বনিম্ন সীমা (৳${minThreshold})-এর নিচে থাকায় অনলাইন হওয়া যাবে না।`
      );
    }

    const existingCreatedAt =
      typeof existing.createdAt === 'number' &&
      Number.isFinite(existing.createdAt) &&
      existing.createdAt > 0
        ? existing.createdAt
        : Date.now();
    const now = Math.max(Date.now(), existingCreatedAt);

    const nextPassword =
      patch.password !== undefined
        ? await hashPassword(sanitizeStr(patch.password, 64))
        : sanitizeStr(existing.password || '', 128) || (await hashPassword('123456'));

    let nextRecoveryHash = existing.recoveryPinHash
      ? sanitizeStr(existing.recoveryPinHash, 128)
      : undefined;
    if (patch.recoveryAnswer !== undefined) {
      const clean = sanitizeStr(patch.recoveryAnswer, 64).toLowerCase();
      nextRecoveryHash = clean ? await hashPassword(clean) : nextRecoveryHash;
    } else if (patch.recoveryPinHash !== undefined) {
      nextRecoveryHash = sanitizeStr(patch.recoveryPinHash, 128);
    }

    const nextSecurityQuestion =
      patch.securityQuestion !== undefined
        ? sanitizeStr(patch.securityQuestion, 160)
        : existing.securityQuestion !== undefined
          ? sanitizeStr(existing.securityQuestion, 160)
          : undefined;

    const nextVehicleNumber = sanitizeStr(
      patch.vehicleNumber !== undefined ? patch.vehicleNumber : existing.vehicleNumber || '',
      64
    );
    const nextNidNumber =
      patch.nidNumber !== undefined
        ? sanitizeStr(patch.nidNumber, 32)
        : existing.nidNumber !== undefined
          ? sanitizeStr(existing.nidNumber, 32)
          : undefined;
    const nextServiceArea =
      patch.serviceArea !== undefined
        ? sanitizeStr(patch.serviceArea, 64)
        : existing.serviceArea !== undefined
          ? sanitizeStr(existing.serviceArea, 64)
          : undefined;
    const nextAdminNote =
      isAdmin && patch.adminNote !== undefined
        ? sanitizeStr(patch.adminNote, 200)
        : existing.adminNote !== undefined
          ? sanitizeStr(existing.adminNote, 200)
          : undefined;
    const nextVehicleModel =
      patch.vehicleModel !== undefined
        ? sanitizeStr(patch.vehicleModel, 100)
        : existing.vehicleModel !== undefined
          ? sanitizeStr(existing.vehicleModel, 100)
          : undefined;
    const nextLicenseNumber =
      patch.licenseNumber !== undefined
        ? sanitizeStr(patch.licenseNumber, 64)
        : existing.licenseNumber !== undefined
          ? sanitizeStr(existing.licenseNumber, 64)
          : undefined;
    const nextSeatCapacity =
      patch.seatCapacity !== undefined
        ? sanitizeStr(patch.seatCapacity, 32)
        : existing.seatCapacity !== undefined
          ? sanitizeStr(existing.seatCapacity, 32)
          : undefined;
    const nextAmbulanceCategory =
      patch.ambulanceCategory !== undefined
        ? sanitizeStr(patch.ambulanceCategory, 64)
        : existing.ambulanceCategory !== undefined
          ? sanitizeStr(existing.ambulanceCategory, 64)
          : undefined;
    const nextHospitalName =
      patch.hospitalName !== undefined
        ? sanitizeStr(patch.hospitalName, 120)
        : existing.hospitalName !== undefined
          ? sanitizeStr(existing.hospitalName, 120)
          : undefined;
    const nextEmergencyContactPhone =
      patch.emergencyContactPhone !== undefined
        ? sanitizeStr(patch.emergencyContactPhone, 32)
        : existing.emergencyContactPhone !== undefined
          ? sanitizeStr(existing.emergencyContactPhone, 32)
          : undefined;

    const nextIsOnline =
      nextStatus !== 'approved' || targetWallet < minThreshold
        ? false
        : patch.isOnline !== undefined
          ? Boolean(patch.isOnline)
          : Boolean(existing.isOnline);

    const rawCommissionPaid =
      isAdmin && patch.totalCommissionPaid !== undefined
        ? Number(patch.totalCommissionPaid)
        : existing.totalCommissionPaid ?? 0;
    const nextCommissionPaid = Math.max(
      0,
      Math.min(1000000, Math.round(Number.isFinite(rawCommissionPaid) ? rawCommissionPaid : 0))
    );

    const updated: Driver = {
      id: existing.id,
      name: nextName,
      phone: nextPhone,
      password: nextPassword,
      ...(nextSecurityQuestion !== undefined ? { securityQuestion: nextSecurityQuestion } : {}),
      ...(nextRecoveryHash !== undefined ? { recoveryPinHash: nextRecoveryHash } : {}),
      vehicleType: patch.vehicleType !== undefined ? patch.vehicleType : existing.vehicleType,
      vehicleNumber: nextVehicleNumber,
      ...(nextNidNumber !== undefined ? { nidNumber: nextNidNumber } : {}),
      ...(nextServiceArea !== undefined ? { serviceArea: nextServiceArea } : {}),
      ...(nextAdminNote !== undefined ? { adminNote: nextAdminNote } : {}),
      ...(nextVehicleModel !== undefined ? { vehicleModel: nextVehicleModel } : {}),
      ...(nextLicenseNumber !== undefined ? { licenseNumber: nextLicenseNumber } : {}),
      ...(nextSeatCapacity !== undefined ? { seatCapacity: nextSeatCapacity } : {}),
      ...(nextAmbulanceCategory !== undefined ? { ambulanceCategory: nextAmbulanceCategory } : {}),
      ...(nextHospitalName !== undefined ? { hospitalName: nextHospitalName } : {}),
      ...(nextEmergencyContactPhone !== undefined
        ? { emergencyContactPhone: nextEmergencyContactPhone }
        : {}),
      status: nextStatus,
      isOnline: nextIsOnline,
      walletBalance: targetWallet,
      totalCommissionPaid: nextCommissionPaid,
      createdAt: existingCreatedAt,
      updatedAt: now,
    };

    const next = prevDrivers.map((d) => (d.id === id ? updated : d));
    commitDrivers(next);

    if (connectionMode === 'firestore' && db) {
      try {
        if (isAdmin) {
          assertFirestoreAdminWriteReady();
          await setDoc(doc(db, 'drivers', id), updated);
        } else {
          const keys = Object.keys(patch);
          if (keys.length === 1 && patch.isOnline !== undefined) {
            await updateDoc(doc(db, 'drivers', id), {
              isOnline: updated.isOnline,
              updatedAt: now,
            });
          } else if (keys.length === 1 && patch.password !== undefined) {
            await updateDoc(doc(db, 'drivers', id), {
              password: updated.password,
              updatedAt: now,
            });
          } else {
            await updateDoc(doc(db, 'drivers', id), {
              name: updated.name,
              phone: updated.phone,
              password: updated.password,
              ...(updated.securityQuestion !== undefined
                ? { securityQuestion: updated.securityQuestion }
                : {}),
              ...(updated.recoveryPinHash !== undefined
                ? { recoveryPinHash: updated.recoveryPinHash }
                : {}),
              vehicleType: updated.vehicleType,
              vehicleNumber: updated.vehicleNumber,
              ...(updated.nidNumber !== undefined ? { nidNumber: updated.nidNumber } : {}),
              ...(updated.serviceArea !== undefined ? { serviceArea: updated.serviceArea } : {}),
              ...(updated.vehicleModel !== undefined ? { vehicleModel: updated.vehicleModel } : {}),
              ...(updated.licenseNumber !== undefined
                ? { licenseNumber: updated.licenseNumber }
                : {}),
              ...(updated.seatCapacity !== undefined ? { seatCapacity: updated.seatCapacity } : {}),
              ...(updated.ambulanceCategory !== undefined
                ? { ambulanceCategory: updated.ambulanceCategory }
                : {}),
              ...(updated.hospitalName !== undefined ? { hospitalName: updated.hospitalName } : {}),
              ...(updated.emergencyContactPhone !== undefined
                ? { emergencyContactPhone: updated.emergencyContactPhone }
                : {}),
              updatedAt: now,
            });
          }
        }
      } catch (err) {
        commitDrivers(prevDrivers);
        handleFirestoreError(err, OperationType.UPDATE, `drivers/${id}`);
      }
    }
  }

  async function deleteDriver(id: string, adminToken?: string | null) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া রাইডার মুছে ফেলা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    const prevDrivers = driversRef.current;
    const next = prevDrivers.filter((d) => d.id !== id);
    commitDrivers(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await deleteDoc(doc(db, 'drivers', id));
      } catch (err) {
        commitDrivers(prevDrivers);
        handleFirestoreError(err, OperationType.DELETE, `drivers/${id}`);
      }
    }
  }

  async function saveFaresZones(
    nextZones: Zone[],
    nextFares: VehicleFare[],
    settingsPatch?: {
      fareRoundingStep?: 1 | 5 | 10;
      globalAdjustmentPercent?: number;
      nightPeakEnabled?: boolean;
      nightPeakCharge?: number;
      commissionRate?: number;
      commissionMode?: CommissionMode;
      fixedCommissionAmount?: number;
      minWalletThreshold?: number;
      adminBkashNumber?: string;
      adminNagadNumber?: string;
      requireRiderApproval?: boolean;
    },
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া ভাড়া বা জোন সেটিংস পরিবর্তন করা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    if (
      (settingsPatch?.commissionRate !== undefined &&
        !Number.isFinite(Number(settingsPatch.commissionRate))) ||
      (settingsPatch?.fixedCommissionAmount !== undefined &&
        !Number.isFinite(Number(settingsPatch.fixedCommissionAmount))) ||
      (settingsPatch?.minWalletThreshold !== undefined &&
        !Number.isFinite(Number(settingsPatch.minWalletThreshold))) ||
      (settingsPatch?.nightPeakCharge !== undefined &&
        !Number.isFinite(Number(settingsPatch.nightPeakCharge))) ||
      (settingsPatch?.globalAdjustmentPercent !== undefined &&
        !Number.isFinite(Number(settingsPatch.globalAdjustmentPercent)))
    ) {
      throw new Error('ভাড়া ও কমিশন সেটিংসে সঠিক সংখ্যা দিন।');
    }

    const prevFaresZones = faresZonesRef.current;
    const sanitizedZones: Zone[] = nextZones.slice(0, 100).map((z) => ({
      ...z,
      id: sanitizeId(z.id) || generateSafeId('zone'),
      nameBn: sanitizeStr(z.nameBn, 80),
      nameEn: sanitizeStr(z.nameEn, 80),
      points: (z.points || []).slice(0, 20).map((pt) => ({
        ...pt,
        id: sanitizeId(pt.id) || generateSafeId('pt'),
        nameBn: sanitizeStr(pt.nameBn, 80),
        nameEn: sanitizeStr(pt.nameEn, 80),
      })),
    }));
    const sanitizedFares: VehicleFare[] = nextFares.slice(0, 5).map((f) => {
      const baseFare = Math.max(0, Math.min(50000, Math.round(Number(f.baseFare) || 0)));
      const minFare = Math.max(
        0,
        Math.min(50000, Math.round(Number(f.minFare !== undefined ? f.minFare : baseFare) || 0))
      );
      const adjustmentPercent = Math.max(
        -50,
        Math.min(200, Math.round(Number(f.adjustmentPercent) || 0))
      );
      const extraCharge = Math.max(0, Math.min(5000, Math.round(Number(f.extraCharge) || 0)));
      return {
        ...f,
        nameEn: sanitizeStr(f.nameEn, 40),
        capacity: sanitizeStr(f.capacity, 40),
        baseFare,
        perKmRate: Math.max(0, Math.min(5000, Math.round(Number(f.perKmRate) || 0))),
        minFare,
        adjustmentPercent,
        extraCharge,
        etaMinutes: Math.max(1, Math.min(180, Math.round(Number(f.etaMinutes) || 1))),
      };
    });

    const rawStep = settingsPatch?.fareRoundingStep ?? prevFaresZones.fareRoundingStep;
    const fareRoundingStep: 1 | 5 | 10 =
      rawStep === 10 || rawStep === 1 ? rawStep : DEFAULT_FARE_ROUNDING_STEP;

    const now = Date.now();
    const updated: FaresZonesConfig = {
      id: prevFaresZones.id || 'default',
      zones: sanitizedZones,
      fares: sanitizedFares,
      fareRoundingStep,
      globalAdjustmentPercent:
        settingsPatch?.globalAdjustmentPercent !== undefined
          ? Math.max(
              -50,
              Math.min(200, Math.round(Number(settingsPatch.globalAdjustmentPercent) || 0))
            )
          : prevFaresZones.globalAdjustmentPercent ?? DEFAULT_GLOBAL_ADJUSTMENT_PERCENT,
      nightPeakEnabled:
        settingsPatch?.nightPeakEnabled !== undefined
          ? Boolean(settingsPatch.nightPeakEnabled)
          : prevFaresZones.nightPeakEnabled ?? DEFAULT_NIGHT_PEAK_ENABLED,
      nightPeakCharge:
        settingsPatch?.nightPeakCharge !== undefined
          ? Math.max(0, Math.min(2000, Math.round(Number(settingsPatch.nightPeakCharge) || 0)))
          : prevFaresZones.nightPeakCharge ?? DEFAULT_NIGHT_PEAK_CHARGE,
      commissionRate:
        settingsPatch?.commissionRate !== undefined
          ? Math.max(0, Math.min(50, Number(settingsPatch.commissionRate)))
          : prevFaresZones.commissionRate ?? DEFAULT_COMMISSION_RATE,
      commissionMode:
        settingsPatch?.commissionMode !== undefined
          ? settingsPatch.commissionMode === 'fixed'
            ? 'fixed'
            : 'percent'
          : prevFaresZones.commissionMode ?? DEFAULT_COMMISSION_MODE,
      fixedCommissionAmount:
        settingsPatch?.fixedCommissionAmount !== undefined
          ? Math.max(
              0,
              Math.min(5000, Math.round(Number(settingsPatch.fixedCommissionAmount) || 0))
            )
          : prevFaresZones.fixedCommissionAmount ?? DEFAULT_FIXED_COMMISSION,
      minWalletThreshold:
        settingsPatch?.minWalletThreshold !== undefined
          ? Math.max(-10000, Math.min(5000, Number(settingsPatch.minWalletThreshold)))
          : prevFaresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD,
      adminBkashNumber:
        settingsPatch?.adminBkashNumber !== undefined
          ? sanitizeStr(settingsPatch.adminBkashNumber, 32)
          : prevFaresZones.adminBkashNumber || DEFAULT_ADMIN_BKASH,
      adminNagadNumber:
        settingsPatch?.adminNagadNumber !== undefined
          ? sanitizeStr(settingsPatch.adminNagadNumber, 32)
          : prevFaresZones.adminNagadNumber || DEFAULT_ADMIN_NAGAD,
      requireRiderApproval:
        settingsPatch?.requireRiderApproval !== undefined
          ? Boolean(settingsPatch.requireRiderApproval)
          : prevFaresZones.requireRiderApproval ?? DEFAULT_REQUIRE_RIDER_APPROVAL,
      updatedAt: now,
    };

    commitFaresZones(updated);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'fares_zones', updated.id), updated);
      } catch (err) {
        commitFaresZones(prevFaresZones);
        handleFirestoreError(err, OperationType.WRITE, `fares_zones/${updated.id}`);
      }
    }
  }

  async function reviewWalletTopUp(
    topupId: string,
    decision: 'approved' | 'rejected',
    adminNote?: string,
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া ওয়ালেট টপ-আপ পর্যালোচনা করা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    const prevTopUps = walletTopUpsRef.current;
    const prevDrivers = driversRef.current;
    const existing = prevTopUps.find((t) => t.id === topupId);
    if (!existing || existing.status !== 'pending') return;

    const now = Date.now();
    const cleanNote = sanitizeStr(
      adminNote ||
        (decision === 'approved'
          ? 'অ্যাডমিন যাচাই করে ব্যালেন্স যোগ করেছেন'
          : 'Transaction ID যাচাই করা যায়নি'),
      200
    );

    const nextTopUps = prevTopUps.map((t) =>
      t.id === topupId
        ? {
            ...t,
            status: decision,
            adminNote: cleanNote,
            reviewedAt: now,
            updatedAt: now,
          }
        : t
    );
    commitWalletTopUps(nextTopUps);

    let nextDriverBalance: number | null = null;
    if (decision === 'approved') {
      const drv = prevDrivers.find((d) => d.id === existing.driverId);
      if (drv) {
        nextDriverBalance = Math.round(getDriverWalletBalance(drv) + existing.amount);
        const nextDrivers = prevDrivers.map((d) =>
          d.id === drv.id
            ? {
                ...d,
                walletBalance: nextDriverBalance!,
                updatedAt: now,
              }
            : d
        );
        commitDrivers(nextDrivers);
      }
    }

    if (connectionMode === 'firestore' && db) {
      try {
        await updateDoc(doc(db, 'wallet_topups', topupId), {
          status: decision,
          adminNote: cleanNote,
          reviewedAt: now,
          updatedAt: now,
        });
        if (decision === 'approved' && nextDriverBalance !== null) {
          await updateDoc(doc(db, 'drivers', existing.driverId), {
            walletBalance: nextDriverBalance,
            updatedAt: now,
          });
        }
      } catch (err) {
        commitWalletTopUps(prevTopUps);
        commitDrivers(prevDrivers);
        handleFirestoreError(err, OperationType.UPDATE, `wallet_topups/${topupId}`);
      }
    }
  }

  async function createLocation(
    input: {
      nameBn: string;
      nameEn?: string;
      searchKeywords?: string;
      upazila: string;
      district?: string;
      lat?: number;
      lng?: number;
      landmarkNote?: string;
      active?: boolean;
    },
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া লোকেশন যোগ করা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    const cleanNameBn = sanitizeStr(input.nameBn, 100);
    if (cleanNameBn.length < 2) {
      throw new Error('এলাকা বা স্ট্যান্ডের বাংলা নাম লিখুন।');
    }
    const prevLocations = locationsRef.current;
    const now = Date.now();
    const cleanNameEn = sanitizeStr(input.nameEn || '', 100);
    const cleanKeywords = sanitizeStr(
      input.searchKeywords || [cleanNameBn, cleanNameEn, input.upazila].filter(Boolean).join(', '),
      300
    );
    const cleanNote = sanitizeStr(input.landmarkNote || '', 160);
    const validLat =
      typeof input.lat === 'number' &&
      Number.isFinite(input.lat) &&
      input.lat >= -90 &&
      input.lat <= 90;
    const validLng =
      typeof input.lng === 'number' &&
      Number.isFinite(input.lng) &&
      input.lng >= -180 &&
      input.lng <= 180;

    const newLoc: CustomLocation = {
      id: generateSafeId('loc'),
      nameBn: cleanNameBn,
      ...(cleanNameEn ? { nameEn: cleanNameEn } : {}),
      ...(cleanKeywords ? { searchKeywords: cleanKeywords } : {}),
      upazila: sanitizeStr(input.upazila || 'নড়াইল সদর', 64),
      district: sanitizeStr(input.district || 'নড়াইল', 64),
      ...(validLat && validLng
        ? { lat: Number(input.lat!.toFixed(6)), lng: Number(input.lng!.toFixed(6)) }
        : {}),
      ...(cleanNote ? { landmarkNote: cleanNote } : {}),
      active: input.active !== undefined ? Boolean(input.active) : true,
      createdAt: now,
      updatedAt: now,
    };

    const next = [newLoc, ...prevLocations];
    commitLocations(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'locations', newLoc.id), newLoc);
      } catch (err) {
        commitLocations(prevLocations);
        handleFirestoreError(err, OperationType.CREATE, `locations/${newLoc.id}`);
      }
    }
    return newLoc;
  }

  async function updateLocation(
    id: string,
    patch: Partial<Omit<CustomLocation, 'id' | 'createdAt' | 'updatedAt'>>,
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া লোকেশন পরিবর্তন করা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    const prevLocations = locationsRef.current;
    const existing = prevLocations.find((l) => l.id === id);
    if (!existing) {
      throw new Error('নির্বাচিত লোকেশনটি খুঁজে পাওয়া যায়নি।');
    }

    const now = Math.max(Date.now(), existing.createdAt);
    const cleanNameBn =
      'nameBn' in patch && patch.nameBn !== undefined
        ? sanitizeStr(patch.nameBn, 100)
        : existing.nameBn;
    if (cleanNameBn.length < 2) {
      throw new Error('এলাকা বা স্ট্যান্ডের বাংলা নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
    }

    const cleanNameEn =
      'nameEn' in patch
        ? sanitizeStr(patch.nameEn || '', 100)
        : existing.nameEn || '';
    const cleanKeywords =
      'searchKeywords' in patch
        ? sanitizeStr(patch.searchKeywords || '', 300)
        : existing.searchKeywords || '';
    const cleanNote =
      'landmarkNote' in patch
        ? sanitizeStr(patch.landmarkNote || '', 160)
        : existing.landmarkNote || '';
    const hasLat =
      typeof patch.lat === 'number' &&
      Number.isFinite(patch.lat) &&
      patch.lat >= -90 &&
      patch.lat <= 90;
    const hasLng =
      typeof patch.lng === 'number' &&
      Number.isFinite(patch.lng) &&
      patch.lng >= -180 &&
      patch.lng <= 180;
    const nextLat = 'lat' in patch ? (hasLat ? Number(patch.lat!.toFixed(6)) : undefined) : existing.lat;
    const nextLng = 'lng' in patch ? (hasLng ? Number(patch.lng!.toFixed(6)) : undefined) : existing.lng;
    const cleanUpazila =
      ('upazila' in patch && patch.upazila !== undefined
        ? sanitizeStr(patch.upazila, 64)
        : existing.upazila) || 'নড়াইল সদর';
    const cleanDistrict =
      ('district' in patch && patch.district !== undefined
        ? sanitizeStr(patch.district, 64)
        : existing.district) || 'নড়াইল';

    const updated: CustomLocation = {
      id: existing.id,
      nameBn: cleanNameBn,
      ...(cleanNameEn ? { nameEn: cleanNameEn } : {}),
      ...(cleanKeywords ? { searchKeywords: cleanKeywords } : {}),
      upazila: cleanUpazila,
      district: cleanDistrict,
      ...(nextLat !== undefined && nextLng !== undefined ? { lat: nextLat, lng: nextLng } : {}),
      ...(cleanNote ? { landmarkNote: cleanNote } : {}),
      active: patch.active !== undefined ? Boolean(patch.active) : existing.active,
      createdAt: existing.createdAt,
      updatedAt: now,
    };

    const next = prevLocations.map((l) => (l.id === id ? updated : l));
    commitLocations(next);

    if (connectionMode === 'firestore' && db) {
      const locRef = doc(db, 'locations', id);
      try {
        await setDoc(locRef, updated);
      } catch (err) {
        try {
          const remoteSnap = await getDoc(locRef);
          if (remoteSnap.exists()) {
            const remoteData = remoteSnap.data() as CustomLocation;
            const syncedCreatedAt =
              typeof remoteData.createdAt === 'number' && remoteData.createdAt > 0
                ? remoteData.createdAt
                : updated.createdAt;
            const syncedUpdated: CustomLocation = {
              ...updated,
              createdAt: syncedCreatedAt,
              updatedAt: Math.max(Date.now(), syncedCreatedAt),
            };
            await setDoc(locRef, syncedUpdated);
            const syncedList = locationsRef.current.map((l) => (l.id === id ? syncedUpdated : l));
            commitLocations(syncedList);
            return;
          }
        } catch {
          // fall through
        }
        commitLocations(prevLocations);
        handleFirestoreError(err, OperationType.UPDATE, `locations/${id}`);
      }
    }
  }

  async function deleteLocation(id: string, adminToken?: string | null) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া লোকেশন মুছে ফেলা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    const prevLocations = locationsRef.current;
    const next = prevLocations.filter((l) => l.id !== id);
    commitLocations(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await deleteDoc(doc(db, 'locations', id));
      } catch (err) {
        commitLocations(prevLocations);
        handleFirestoreError(err, OperationType.DELETE, `locations/${id}`);
      }
    }
  }

  async function recordCommissionPayment(
    input: {
      driver: Driver;
      amount: number;
      method: PaymentMethod;
      note?: string;
    },
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া কমিশন পেমেন্ট রেকর্ড করা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    const numericAmt = Number(input.amount);
    const cleanAmt = Math.round(numericAmt);
    if (!Number.isFinite(numericAmt) || !Number.isFinite(cleanAmt) || cleanAmt <= 0 || cleanAmt > 500000) {
      throw new Error('সঠিক কমিশন পেমেন্টের পরিমাণ লিখুন (৳১ - ৳৫,০০,০০০)।');
    }
    const prevPayments = commissionPaymentsRef.current;
    const now = Date.now();
    const cleanNote = sanitizeStr(input.note || '', 160);
    const payment: CommissionPayment = {
      id: generateSafeId('cpay'),
      driverId: input.driver.id,
      driverName: sanitizeStr(input.driver.name, 100),
      driverPhone: sanitizeStr(input.driver.phone, 32),
      amount: cleanAmt,
      method: input.method,
      ...(cleanNote ? { note: cleanNote } : {}),
      paidAt: now,
      createdAt: now,
    };

    const next = [payment, ...prevPayments];
    commitCommissionPayments(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'commission_payments', payment.id), payment);
      } catch (err) {
        commitCommissionPayments(prevPayments);
        handleFirestoreError(err, OperationType.CREATE, `commission_payments/${payment.id}`);
      }
    }
    return payment;
  }

  async function resetDemoData(adminToken?: string | null) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া ডেমো ডাটা রিসেট করা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    commitUsers(DEFAULT_USERS);
    commitDrivers(DEFAULT_DRIVERS);
    commitFaresZones(DEFAULT_FARES_ZONES);
    commitRides(DEFAULT_RIDES);
    commitWalletTopUps([]);
    commitLocations(DEFAULT_CUSTOM_LOCATIONS);
    commitCommissionPayments(DEFAULT_COMMISSION_PAYMENTS);

    if (connectionMode === 'firestore' && db) {
      try {
        await Promise.all([
          ...DEFAULT_USERS.map((u) => setDoc(doc(db!, 'users', u.id), u)),
          ...DEFAULT_DRIVERS.map((d) => setDoc(doc(db!, 'drivers', d.id), d)),
          ...DEFAULT_CUSTOM_LOCATIONS.map((loc) => setDoc(doc(db!, 'locations', loc.id), loc)),
          ...DEFAULT_COMMISSION_PAYMENTS.map((cp) =>
            setDoc(doc(db!, 'commission_payments', cp.id), cp)
          ),
          setDoc(doc(db, 'fares_zones', DEFAULT_FARES_ZONES.id), {
            ...DEFAULT_FARES_ZONES,
            updatedAt: Date.now(),
          }),
        ]);
      } catch (err) {
        console.warn('Reset sync warning:', err);
      }
    }
  }

  async function createRide(input: {
    passengerId: string;
    passengerName: string;
    passengerPhone: string;
    zone: string;
    pickup: string;
    dropoff: string;
    pickupLat?: number;
    pickupLng?: number;
    dropoffLat?: number;
    dropoffLng?: number;
    distanceKm: number;
    vehicleType: Ride['vehicleType'];
    fare: number;
    paymentMethod: Ride['paymentMethod'];
    transactionId?: string;
    isEmergency?: boolean;
  }) {
    const safePassengerId = sanitizeId(input.passengerId);
    if (!safePassengerId) {
      throw new Error('বুকিং করার আগে অনুগ্রহ করে যাত্রী অ্যাকাউন্টে লগইন করুন।');
    }
    const passengerRecord = usersRef.current.find((u) => u.id === safePassengerId);
    if (passengerRecord?.status === 'blocked') {
      throw new Error('আপনার যাত্রী অ্যাকাউন্টটি ব্লক করা হয়েছে। রাইড বুক করা যাবে না।');
    }

    const prevRides = ridesRef.current;
    const existingActive = prevRides.find(
      (r) =>
        r.passengerId === safePassengerId &&
        ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
    );
    if (existingActive) {
      throw new Error('আপনার ইতিমধ্যে একটি চলমান রাইড রয়েছে।');
    }

    const cleanZone = sanitizeStr(input.zone, 64);
    const cleanPickup = sanitizeStr(input.pickup, 120);
    const cleanDropoff = sanitizeStr(input.dropoff, 120);
    if (!cleanPickup || !cleanDropoff) {
      throw new Error('পিকআপ এবং গন্তব্যের ঠিকানা সঠিকভাবে লিখুন।');
    }
    if (cleanPickup === cleanDropoff) {
      throw new Error('পিকআপ এবং গন্তব্য একই স্থান হতে পারবে না।');
    }

    const cooldown = checkActionCooldown(`ride_${safePassengerId}`, 10_000);
    if (!cooldown.allowed) {
      throw new Error(
        `স্প্যাম প্রতিরোধে অনুগ্রহ করে ${cooldown.waitSeconds} সেকেন্ড পর আবার রাইড অনুরোধ করুন।`
      );
    }

    const now = Date.now();
    const validLat = (v?: number) =>
      typeof v === 'number' && Number.isFinite(v) && v >= -90 && v <= 90;
    const validLng = (v?: number) =>
      typeof v === 'number' && Number.isFinite(v) && v >= -180 && v <= 180;

    const hasPickupCoord = validLat(input.pickupLat) && validLng(input.pickupLng);
    const hasDropoffCoord = validLat(input.dropoffLat) && validLng(input.dropoffLng);

    const fz = faresZonesRef.current;
    const activeZoneObj = fz.zones.find(
      (z) => z.id === cleanZone || z.nameBn === cleanZone || z.nameEn === cleanZone
    );

    let rawDistanceKm = Number.isFinite(input.distanceKm) && input.distanceKm > 0 ? input.distanceKm : 0;
    if (rawDistanceKm <= 0 && hasPickupCoord && hasDropoffCoord) {
      rawDistanceKm = haversineDistanceKm(
        [input.pickupLat as number, input.pickupLng as number],
        [input.dropoffLat as number, input.dropoffLng as number]
      );
    }
    if (rawDistanceKm <= 0) {
      rawDistanceKm = calculateZoneDistanceKm(activeZoneObj, cleanPickup, cleanDropoff, fz.zones);
    }
    const safeDistanceKm = Math.max(0.5, Math.min(1000, Number(rawDistanceKm.toFixed(1))));

    const fareConfig = fz.fares.find((f) => f.vehicleType === input.vehicleType);
    const pricingOpts: FarePricingOptions = {
      fareRoundingStep: fz.fareRoundingStep,
      globalAdjustmentPercent: fz.globalAdjustmentPercent,
      nightPeakEnabled: fz.nightPeakEnabled,
      nightPeakCharge: fz.nightPeakCharge,
    };
    const authoritativeComputedFare = calculateFare(fareConfig, safeDistanceKm, pricingOpts);
    const safeFare = Math.max(
      0,
      Math.min(
        100000,
        Math.round(
          authoritativeComputedFare > 0
            ? authoritativeComputedFare
            : Number.isFinite(input.fare)
              ? input.fare
              : 0
        )
      )
    );

    const newRide: Ride = {
      id: generateSafeId('ride'),
      passengerId: safePassengerId,
      passengerName: sanitizeStr(input.passengerName, 100),
      passengerPhone: sanitizeStr(input.passengerPhone, 32),
      driverId: '',
      driverName: '',
      driverPhone: '',
      driverVehicleNumber: '',
      zone: cleanZone,
      pickup: cleanPickup,
      dropoff: cleanDropoff,
      ...(hasPickupCoord
        ? {
            pickupLat: Number(input.pickupLat!.toFixed(6)),
            pickupLng: Number(input.pickupLng!.toFixed(6)),
          }
        : {}),
      ...(hasDropoffCoord
        ? {
            dropoffLat: Number(input.dropoffLat!.toFixed(6)),
            dropoffLng: Number(input.dropoffLng!.toFixed(6)),
          }
        : {}),
      distanceKm: safeDistanceKm,
      vehicleType: input.vehicleType,
      fare: safeFare,
      paymentMethod: input.paymentMethod,
      transactionId: sanitizeStr(input.transactionId || '', 64),
      isEmergency: Boolean(input.isEmergency || input.vehicleType === 'এ্যাম্বুলেন্স'),
      status: 'searching',
      createdAt: now,
      updatedAt: now,
    };

    markActionCooldown(`ride_${safePassengerId}`);
    const next = [newRide, ...prevRides];
    commitRides(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'rides', newRide.id), newRide);
      } catch (err) {
        commitRides(prevRides);
        handleFirestoreError(err, OperationType.CREATE, `rides/${newRide.id}`);
      }
    }
    return newRide;
  }

  async function acceptRide(
    rideId: string,
    driver: Driver,
    caller: { actorDriverId?: string | null } = {}
  ) {
    if (!caller.actorDriverId || caller.actorDriverId !== driver.id) {
      throw new Error('অন্য রাইডারের পক্ষে রাইড গ্রহণ করার অনুমতি নেই।');
    }
    if (driver.status !== 'approved') {
      throw new Error(
        'শুধুমাত্র অ্যাডমিন অনুমোদিত রাইডাররা রাইড গ্রহণ করতে পারবেন।'
      );
    }
    if (!driver.isOnline) {
      throw new Error('রাইড গ্রহণ করতে হলে আগে অনলাইন হন।');
    }
    const prevRides = ridesRef.current;
    const existingRide = prevRides.find((r) => r.id === rideId);
    if (!existingRide || existingRide.status !== 'searching') {
      throw new Error('এই রাইডটি আর গ্রহণযোগ্য অবস্থায় নেই।');
    }
    if (existingRide.vehicleType !== driver.vehicleType) {
      throw new Error('আপনার গাড়ির ধরনের সাথে এই রাইডের অনুরোধ মিলছে না।');
    }
    const hasOngoing = prevRides.some(
      (r) =>
        r.driverId === driver.id &&
        ['accepted', 'arrived', 'on_trip'].includes(r.status)
    );
    if (hasOngoing) {
      throw new Error('আপনার ইতিমধ্যে একটি চলমান ট্রিপ রয়েছে।');
    }
    const minThreshold =
      faresZonesRef.current.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;
    if (getDriverWalletBalance(driver) < minThreshold) {
      throw new Error(
        `আপনার ওয়ালেট ব্যালেন্স সর্বনিম্ন সীমা (৳${minThreshold})-এর নিচে। নতুন রাইড নিতে ওয়ালেট রিচার্জ করুন।`
      );
    }

    const now = Date.now();
    const next = prevRides.map((r) =>
      r.id === rideId
        ? {
            ...r,
            driverId: driver.id,
            driverName: driver.name,
            driverPhone: driver.phone,
            driverVehicleNumber: driver.vehicleNumber,
            status: 'accepted' as RideStatus,
            updatedAt: now,
          }
        : r
    );
    commitRides(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await updateDoc(doc(db, 'rides', rideId), {
          driverId: driver.id,
          driverName: driver.name,
          driverPhone: driver.phone,
          driverVehicleNumber: driver.vehicleNumber,
          status: 'accepted',
          updatedAt: now,
        });
      } catch (err) {
        commitRides(prevRides);
        handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
      }
    }
  }

  async function updateRideStatus(
    rideId: string,
    status: RideStatus,
    caller: {
      actorUserId?: string | null;
      actorDriverId?: string | null;
    } = {}
  ) {
    const prevRides = ridesRef.current;
    const prevDrivers = driversRef.current;
    const existingRide = prevRides.find((r) => r.id === rideId);
    if (!existingRide) {
      throw new Error('রাইড তথ্য পাওয়া যায়নি।');
    }
    if (status === 'cancelled') {
      const isOwnerPassenger = Boolean(
        caller.actorUserId && caller.actorUserId === existingRide.passengerId
      );
      if (
        !isOwnerPassenger ||
        !['searching', 'accepted', 'arrived'].includes(existingRide.status)
      ) {
        throw new Error('এই রাইড বাতিল করার অনুমতি নেই।');
      }
    } else {
      const isAssignedDriver = Boolean(
        caller.actorDriverId && caller.actorDriverId === existingRide.driverId
      );
      const driverRecord = prevDrivers.find((d) => d.id === caller.actorDriverId);
      const validDriverTransition =
        (existingRide.status === 'accepted' && status === 'arrived') ||
        (existingRide.status === 'arrived' && status === 'on_trip') ||
        (existingRide.status === 'on_trip' && status === 'completed');
      if (
        !isAssignedDriver ||
        driverRecord?.status !== 'approved' ||
        !validDriverTransition
      ) {
        throw new Error('অন্য ব্যবহারকারীর রাইড স্ট্যাটাস পরিবর্তনের অনুমতি নেই।');
      }
    }

    const now = Date.now();
    const currentFz = faresZonesRef.current;

    if (
      status === 'completed' &&
      existingRide &&
      existingRide.status !== 'completed' &&
      !existingRide.commissionDeducted
    ) {
      const rate = currentFz.commissionRate ?? DEFAULT_COMMISSION_RATE;
      const mode: CommissionMode = currentFz.commissionMode === 'fixed' ? 'fixed' : 'percent';
      const fixedAmt = currentFz.fixedCommissionAmount ?? DEFAULT_FIXED_COMMISSION;
      const commissionAmount = calculateCommissionAmount(existingRide.fare, rate, mode, fixedAmt);
      const minThreshold =
        currentFz.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;

      const nextRides = prevRides.map((r) =>
        r.id === rideId
          ? {
              ...r,
              status: 'completed' as RideStatus,
              commissionRate: rate,
              commissionMode: mode,
              commissionAmount,
              commissionDeducted: true,
              updatedAt: now,
            }
          : r
      );
      commitRides(nextRides);

      const targetDriver = existingRide.driverId
        ? prevDrivers.find((d) => d.id === existingRide.driverId)
        : undefined;

      let updatedBalance = 0;
      let updatedCommissionPaid = 0;
      let nextOnline = false;

      if (targetDriver) {
        const currentBal = getDriverWalletBalance(targetDriver);
        updatedBalance = Math.round(currentBal - commissionAmount);
        updatedCommissionPaid =
          (Number.isFinite(targetDriver.totalCommissionPaid)
            ? (targetDriver.totalCommissionPaid ?? 0)
            : 0) + commissionAmount;
        nextOnline =
          updatedBalance < minThreshold ? false : targetDriver.isOnline;

        const nextDrivers = prevDrivers.map((d) =>
          d.id === targetDriver.id
            ? {
                ...d,
                walletBalance: updatedBalance,
                totalCommissionPaid: updatedCommissionPaid,
                isOnline: nextOnline,
                updatedAt: now,
              }
            : d
        );
        commitDrivers(nextDrivers);
      }

      if (connectionMode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'rides', rideId), {
            status: 'completed',
            commissionRate: rate,
            commissionMode: mode,
            commissionAmount,
            commissionDeducted: true,
            updatedAt: now,
          });
          if (targetDriver) {
            await updateDoc(doc(db, 'drivers', targetDriver.id), {
              walletBalance: updatedBalance,
              totalCommissionPaid: updatedCommissionPaid,
              isOnline: nextOnline,
              updatedAt: now,
            });
          }
        } catch (err) {
          commitRides(prevRides);
          commitDrivers(prevDrivers);
          handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
        }
      }
      return;
    }

    const next = prevRides.map((r) => (r.id === rideId ? { ...r, status, updatedAt: now } : r));
    commitRides(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await updateDoc(doc(db, 'rides', rideId), {
          status,
          updatedAt: now,
        });
      } catch (err) {
        commitRides(prevRides);
        handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
      }
    }
  }

  async function submitWalletTopUp(
    input: {
      driver: Driver;
      method: WalletTopUpMethod;
      amount: number;
      transactionId: string;
      senderPhone?: string;
    },
    caller: { actorDriverId?: string | null } = {}
  ) {
    if (!caller.actorDriverId || caller.actorDriverId !== input.driver.id) {
      throw new Error('অন্য রাইডারের নামে টপ-আপ অনুরোধ পাঠানো যাবে না।');
    }
    if (input.driver.status === 'blocked') {
      throw new Error('ব্লক করা অ্যাকাউন্ট থেকে রিচার্জ অনুরোধ পাঠানো যাবে না।');
    }
    const cooldown = checkActionCooldown(`topup_${input.driver.id}`, 15_000);
    if (!cooldown.allowed) {
      throw new Error(
        `স্প্যাম প্রতিরোধে ${cooldown.waitSeconds} সেকেন্ড পর আবার টপ-আপ অনুরোধ পাঠান।`
      );
    }

    const cleanTrx = sanitizeStr(input.transactionId, 64);
    const numericAmt = Number(input.amount);
    if (!Number.isFinite(numericAmt)) {
      throw new Error('রিচার্জের সঠিক পরিমাণ লিখুন।');
    }
    const cleanAmount = Math.round(numericAmt);
    if (cleanAmount < 10 || cleanAmount > 100000) {
      throw new Error('রিচার্জের পরিমাণ কমপক্ষে ৳১০ থেকে ৳১,০০,০০০ হতে হবে।');
    }
    if (cleanTrx.length < 3) {
      throw new Error('সঠিক Transaction ID (TrxID) লিখুন।');
    }
    const prevTopUps = walletTopUpsRef.current;
    const duplicateTrx = prevTopUps.some(
      (t) =>
        t.transactionId.trim().toLowerCase() === cleanTrx.toLowerCase() &&
        t.status !== 'rejected'
    );
    if (duplicateTrx) {
      throw new Error('এই Transaction ID (TrxID) দিয়ে ইতিমধ্যে অনুরোধ জমা দেওয়া হয়েছে।');
    }

    const now = Date.now();
    const req: WalletTopUpRequest = {
      id: generateSafeId('topup'),
      driverId: input.driver.id,
      driverName: sanitizeStr(input.driver.name, 100),
      driverPhone: sanitizeStr(input.driver.phone, 32),
      method: input.method,
      amount: cleanAmount,
      transactionId: cleanTrx,
      senderPhone: sanitizeStr(input.senderPhone || input.driver.phone, 32),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    markActionCooldown(`topup_${input.driver.id}`);
    const next = [req, ...prevTopUps];
    commitWalletTopUps(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'wallet_topups', req.id), req);
      } catch (err) {
        commitWalletTopUps(prevTopUps);
        handleFirestoreError(err, OperationType.CREATE, `wallet_topups/${req.id}`);
      }
    }
    return req;
  }

  async function submitRideRating(
    rideId: string,
    byRole: 'passenger' | 'driver',
    rating: number,
    note?: string,
    caller: { actorUserId?: string | null; actorDriverId?: string | null } = {}
  ) {
    const prevRides = ridesRef.current;
    const existing = prevRides.find((r) => r.id === rideId);
    if (!existing || existing.status !== 'completed') return;
    if (byRole === 'passenger') {
      if (!caller.actorUserId || caller.actorUserId !== existing.passengerId) {
        throw new Error('অন্য যাত্রীর রাইডে রেটিং দেওয়ার অনুমতি নেই।');
      }
      if (existing.ratingByPassenger) return;
    } else {
      if (!caller.actorDriverId || caller.actorDriverId !== existing.driverId) {
        throw new Error('অন্য রাইডারের ট্রিপে রেটিং দেওয়ার অনুমতি নেই।');
      }
      if (existing.ratingByDriver) return;
    }

    if (!Number.isFinite(Number(rating))) {
      throw new Error('সঠিক রেটিং (১ থেকে ৫) নির্বাচন করুন।');
    }
    const cleanRating = Math.max(1, Math.min(5, Math.round(Number(rating))));
    const cleanNote = sanitizeStr(note || '', 200);
    const now = Date.now();

    const patch =
      byRole === 'passenger'
        ? {
            ratingByPassenger: cleanRating,
            ratingNoteByPassenger: cleanNote,
            updatedAt: now,
          }
        : {
            ratingByDriver: cleanRating,
            ratingNoteByDriver: cleanNote,
            updatedAt: now,
          };

    const next = prevRides.map((r) => (r.id === rideId ? { ...r, ...patch } : r));
    commitRides(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await updateDoc(doc(db, 'rides', rideId), patch);
      } catch (err) {
        commitRides(prevRides);
        handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
      }
    }
  }

  async function sendRideMessage(
    input: {
      rideId: string;
      senderRole: 'passenger' | 'driver';
      senderId: string;
      senderName: string;
      text: string;
    },
    caller: { actorUserId?: string | null; actorDriverId?: string | null } = {}
  ) {
    const cleanText = sanitizeStr(input.text, 300);
    if (!cleanText) return;
    const safeRideId = sanitizeId(input.rideId);
    const safeSenderId = sanitizeId(input.senderId);
    if (!safeRideId || !safeSenderId) return;

    const ride = ridesRef.current.find((r) => r.id === safeRideId);
    if (!ride || !['accepted', 'arrived', 'on_trip'].includes(ride.status)) {
      throw new Error('শুধুমাত্র চলমান রাইডে চ্যাট মেসেজ পাঠানো যাবে।');
    }
    if (input.senderRole === 'passenger') {
      if (!caller.actorUserId || caller.actorUserId !== safeSenderId || ride.passengerId !== safeSenderId) {
        throw new Error('এই রাইডে মেসেজ পাঠানোর অনুমতি নেই।');
      }
    } else {
      if (!caller.actorDriverId || caller.actorDriverId !== safeSenderId || ride.driverId !== safeSenderId) {
        throw new Error('এই রাইডে মেসেজ পাঠানোর অনুমতি নেই।');
      }
    }

    const cooldown = checkActionCooldown(`chat_${safeRideId}_${safeSenderId}`, 2000);
    if (!cooldown.allowed) {
      throw new Error(`দয়া করে ${cooldown.waitSeconds} সেকেন্ড পর মেসেজ পাঠান।`);
    }

    const now = Date.now();
    const msg: RideMessage = {
      id: generateSafeId('msg'),
      rideId: safeRideId,
      senderRole: input.senderRole,
      senderId: safeSenderId,
      senderName: sanitizeStr(input.senderName, 100),
      text: cleanText,
      createdAt: now,
    };

    markActionCooldown(`chat_${safeRideId}_${safeSenderId}`);
    const key = `${LS_KEYS.MESSAGES_PREFIX}${safeRideId}`;
    const existingMsgs = readLocal<RideMessage[]>(key, []);
    const nextMsgs = [...existingMsgs, msg].sort((a, b) => a.createdAt - b.createdAt);
    writeLocal(key, nextMsgs);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'rides', safeRideId, 'messages', msg.id), msg);
      } catch (err) {
        writeLocal(key, existingMsgs);
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `rides/${safeRideId}/messages/${msg.id}`
        );
      }
    }
  }

  // --- Admin Full Ride Controls (Assign Driver, Status Override, Delete Ride) ---

  async function adminAssignDriverToRide(
    rideId: string,
    driverId: string,
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া রাইডার নির্ধারণ করা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    const prevRides = ridesRef.current;
    const ride = prevRides.find((r) => r.id === rideId);
    if (!ride) {
      throw new Error('রাইড তথ্য পাওয়া যায়নি।');
    }
    if (['completed', 'cancelled'].includes(ride.status)) {
      throw new Error('সম্পন্ন বা বাতিল রাইডে রাইডার নির্ধারণ করা যাবে না।');
    }
    const driver = driversRef.current.find((d) => d.id === driverId);
    if (!driver) {
      throw new Error('নির্বাচিত রাইডারকে খুঁজে পাওয়া যায়নি।');
    }
    if (driver.status !== 'approved') {
      throw new Error('শুধুমাত্র অনুমোদিত (Approved) রাইডারকে রাইড দেওয়া যাবে।');
    }

    const now = Math.max(Date.now(), ride.createdAt || 0);
    const patch = {
      driverId: driver.id,
      driverName: sanitizeStr(driver.name, 100),
      driverPhone: sanitizeStr(driver.phone, 32),
      driverVehicleNumber: sanitizeStr(driver.vehicleNumber || '', 64),
      status: 'accepted' as RideStatus,
      updatedAt: now,
    };

    const next = prevRides.map((r) => (r.id === rideId ? { ...r, ...patch } : r));
    commitRides(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await updateDoc(doc(db, 'rides', rideId), patch);
      } catch (err) {
        commitRides(prevRides);
        handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
      }
    }
  }

  async function adminUpdateRideStatus(
    rideId: string,
    status: RideStatus,
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া রাইড স্ট্যাটাস পরিবর্তন করা যাবে না।');
    }
    assertFirestoreAdminWriteReady();

    const prevRides = ridesRef.current;
    const prevDrivers = driversRef.current;
    const existingRide = prevRides.find((r) => r.id === rideId);
    if (!existingRide) {
      throw new Error('রাইড তথ্য পাওয়া যায়নি।');
    }

    const now = Math.max(Date.now(), existingRide.createdAt || 0);
    const currentFz = faresZonesRef.current;

    if (
      status === 'completed' &&
      existingRide.status !== 'completed' &&
      !existingRide.commissionDeducted
    ) {
      const rate = currentFz.commissionRate ?? DEFAULT_COMMISSION_RATE;
      const mode: CommissionMode = currentFz.commissionMode === 'fixed' ? 'fixed' : 'percent';
      const fixedAmt = currentFz.fixedCommissionAmount ?? DEFAULT_FIXED_COMMISSION;
      const commissionAmount = calculateCommissionAmount(existingRide.fare, rate, mode, fixedAmt);
      const minThreshold = currentFz.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;

      const ridePatch = {
        status: 'completed' as RideStatus,
        commissionRate: rate,
        commissionMode: mode,
        commissionAmount,
        commissionDeducted: true,
        updatedAt: now,
      };
      commitRides(prevRides.map((r) => (r.id === rideId ? { ...r, ...ridePatch } : r)));

      const targetDriver = existingRide.driverId
        ? prevDrivers.find((d) => d.id === existingRide.driverId)
        : undefined;

      let updatedBalance = 0;
      let updatedCommissionPaid = 0;
      let nextOnline = false;

      if (targetDriver) {
        const currentBal = getDriverWalletBalance(targetDriver);
        updatedBalance = Math.round(currentBal - commissionAmount);
        updatedCommissionPaid =
          (Number.isFinite(targetDriver.totalCommissionPaid)
            ? (targetDriver.totalCommissionPaid ?? 0)
            : 0) + commissionAmount;
        nextOnline = updatedBalance < minThreshold ? false : targetDriver.isOnline;

        commitDrivers(
          prevDrivers.map((d) =>
            d.id === targetDriver.id
              ? {
                  ...d,
                  walletBalance: updatedBalance,
                  totalCommissionPaid: updatedCommissionPaid,
                  isOnline: nextOnline,
                  updatedAt: Math.max(now, d.createdAt || 0),
                }
              : d
          )
        );
      }

      if (connectionMode === 'firestore' && db) {
        try {
          await updateDoc(doc(db, 'rides', rideId), ridePatch);
          if (targetDriver) {
            await updateDoc(doc(db, 'drivers', targetDriver.id), {
              walletBalance: updatedBalance,
              totalCommissionPaid: updatedCommissionPaid,
              isOnline: nextOnline,
              updatedAt: Math.max(now, targetDriver.createdAt || 0),
            });
          }
        } catch (err) {
          commitRides(prevRides);
          commitDrivers(prevDrivers);
          handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
        }
      }
      return;
    }

    const patch =
      status === 'searching'
        ? {
            driverId: '',
            driverName: '',
            driverPhone: '',
            driverVehicleNumber: '',
            status,
            updatedAt: now,
          }
        : { status, updatedAt: now };

    commitRides(prevRides.map((r) => (r.id === rideId ? { ...r, ...patch } : r)));

    if (connectionMode === 'firestore' && db) {
      try {
        await updateDoc(doc(db, 'rides', rideId), patch);
      } catch (err) {
        commitRides(prevRides);
        handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
      }
    }
  }

  async function adminDeleteRide(rideId: string, adminToken?: string | null) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া রাইড মুছে ফেলা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    const prevRides = ridesRef.current;
    commitRides(prevRides.filter((r) => r.id !== rideId));

    if (connectionMode === 'firestore' && db) {
      try {
        await deleteDoc(doc(db, 'rides', rideId));
      } catch (err) {
        commitRides(prevRides);
        handleFirestoreError(err, OperationType.DELETE, `rides/${rideId}`);
      }
    }
  }

  // --- Office Boss & Staff Management ---

  function assertBossWriteReady() {
    assertFirestoreAdminWriteReady();
    if (connectionMode === 'firestore' && db && !isVerifiedBossAdmin()) {
      throw new Error('শুধুমাত্র গতি রাইডের অফিস বস (Boss) স্টাফ অ্যাকাউন্ট পরিচালনা করতে পারবেন।');
    }
  }

  async function createStaffAccount(
    input: {
      email: string;
      name: string;
      designation: string;
      phone?: string;
      role?: StaffRole;
      allowDownloads?: boolean;
    },
    adminToken?: string | null
  ): Promise<StaffAccount> {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া অফিস স্টাফ যোগ করা যাবে না।');
    }
    assertBossWriteReady();

    const cleanEmail = (input.email || '').trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > 128) {
      throw new Error('সঠিক Google/Gmail ইমেইল ঠিকানা লিখুন।');
    }
    if (cleanEmail === AUTHORIZED_ADMIN_EMAIL) {
      throw new Error('প্রধান অফিস বসের অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে সংরক্ষিত আছে।');
    }
    const cleanName = sanitizeStr(input.name, 100);
    if (cleanName.length < 2) {
      throw new Error('স্টাফের পূর্ণ নাম (কমপক্ষে ২ অক্ষর) লিখুন।');
    }
    const cleanDesignation = sanitizeStr(input.designation, 80);
    if (cleanDesignation.length < 2) {
      throw new Error('স্টাফের পদবি লিখুন (যেমন: অফিস ম্যানেজার / ডিসপ্যাচার)।');
    }
    const cleanPhone = input.phone ? normalizePhoneInput(sanitizeStr(input.phone, 32)) : '';
    const prevList = staffAccountsRef.current;
    const existing = prevList.find((s) => s.email.toLowerCase() === cleanEmail);
    const now = Date.now();
    const assignedRole: StaffRole = input.role === 'boss' ? 'boss' : 'staff';
    const staff: StaffAccount = {
      id: cleanEmail,
      email: cleanEmail,
      name: cleanName,
      designation: cleanDesignation,
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      role: assignedRole,
      status: 'active',
      allowDownloads: assignedRole === 'boss' ? true : Boolean(input.allowDownloads),
      createdBy: sanitizeStr(auth?.currentUser?.email || 'office-boss', 128),
      createdAt: existing?.createdAt || now,
      updatedAt: Math.max(now, existing?.createdAt || now),
    };

    const next = existing
      ? prevList.map((s) => (s.id === cleanEmail ? staff : s))
      : [staff, ...prevList];
    commitStaffAccounts(next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'staff_accounts', cleanEmail), staff);
      } catch (err) {
        commitStaffAccounts(prevList);
        handleFirestoreError(err, OperationType.CREATE, `staff_accounts/${cleanEmail}`);
      }
    }
    return staff;
  }

  async function updateStaffAccount(
    emailId: string,
    patch: Partial<
      Pick<StaffAccount, 'name' | 'designation' | 'phone' | 'role' | 'status' | 'allowDownloads'>
    >,
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া স্টাফ তথ্য পরিবর্তন করা যাবে না।');
    }
    assertBossWriteReady();
    const cleanEmail = emailId.trim().toLowerCase();
    const prevList = staffAccountsRef.current;
    const existing = prevList.find((s) => s.id === cleanEmail);
    if (!existing) return;

    const now = Math.max(Date.now(), existing.createdAt || 0);
    const cleanPhone =
      patch.phone !== undefined
        ? normalizePhoneInput(sanitizeStr(patch.phone, 32))
        : existing.phone;
    const nextRole = patch.role ?? existing.role;
    const nextAllowDownloads =
      nextRole === 'boss'
        ? true
        : patch.allowDownloads !== undefined
          ? Boolean(patch.allowDownloads)
          : Boolean(existing.allowDownloads);
    const updated: StaffAccount = {
      ...existing,
      name: patch.name !== undefined ? sanitizeStr(patch.name, 100) : existing.name,
      designation:
        patch.designation !== undefined
          ? sanitizeStr(patch.designation, 80)
          : existing.designation,
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      role: nextRole,
      status: (patch.status ?? existing.status) as StaffStatus,
      allowDownloads: nextAllowDownloads,
      updatedAt: now,
    };

    commitStaffAccounts(prevList.map((s) => (s.id === cleanEmail ? updated : s)));

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'staff_accounts', cleanEmail), updated);
      } catch (err) {
        commitStaffAccounts(prevList);
        handleFirestoreError(err, OperationType.UPDATE, `staff_accounts/${cleanEmail}`);
      }
    }
  }

  async function deleteStaffAccount(emailId: string, adminToken?: string | null) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া স্টাফ অপসারণ করা যাবে না।');
    }
    assertBossWriteReady();
    const cleanEmail = emailId.trim().toLowerCase();
    if (cleanEmail === AUTHORIZED_ADMIN_EMAIL) {
      throw new Error('প্রধান অফিস বসের অ্যাকাউন্ট মুছে ফেলা যাবে না।');
    }
    const prevList = staffAccountsRef.current;
    commitStaffAccounts(prevList.filter((s) => s.id !== cleanEmail));

    if (connectionMode === 'firestore' && db) {
      try {
        await deleteDoc(doc(db, 'staff_accounts', cleanEmail));
      } catch (err) {
        commitStaffAccounts(prevList);
        handleFirestoreError(err, OperationType.DELETE, `staff_accounts/${cleanEmail}`);
      }
    }
  }

  return {
    users,
    drivers,
    faresZones,
    rides,
    walletTopUps,
    locations,
    commissionPayments,
    staffAccounts,
    currentOfficeProfile,
    connectionMode,
    connectionNote,
    syncSeedToFirestore,
    createUser,
    updateUser,
    deleteUser,
    createDriver,
    updateDriver,
    deleteDriver,
    saveFaresZones,
    reviewWalletTopUp,
    createLocation,
    updateLocation,
    deleteLocation,
    recordCommissionPayment,
    createRide,
    acceptRide,
    updateRideStatus,
    adminAssignDriverToRide,
    adminUpdateRideStatus,
    adminDeleteRide,
    createStaffAccount,
    updateStaffAccount,
    deleteStaffAccount,
    submitWalletTopUp,
    submitRideRating,
    sendRideMessage,
    resetDemoData,
  };
}

export function useRideMessages(
  rideId: string | null | undefined,
  connectionMode: ConnectionMode
): RideMessage[] {
  const [messages, setMessages] = useState<RideMessage[]>(() =>
    rideId ? readLocal<RideMessage[]>(`${LS_KEYS.MESSAGES_PREFIX}${rideId}`, []) : []
  );

  useEffect(() => {
    if (!rideId) {
      setMessages([]);
      return;
    }
    const key = `${LS_KEYS.MESSAGES_PREFIX}${rideId}`;
    const syncLocal = () => {
      const list = readLocal<RideMessage[]>(key, []);
      setMessages([...list].sort((a, b) => a.createdAt - b.createdAt));
    };
    syncLocal();

    window.addEventListener(LOCAL_SYNC_EVENT, syncLocal);
    window.addEventListener('storage', syncLocal);

    let unsub: (() => void) | undefined;
    if (connectionMode === 'firestore' && db) {
      unsub = onSnapshot(
        query(collection(db, 'rides', rideId, 'messages'), where('createdAt', '>', 0)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as RideMessage);
          const sorted = [...list].sort((a, b) => a.createdAt - b.createdAt);
          setMessages(sorted);
          writeLocal(key, sorted);
        },
        (err) => {
          console.warn('Ride messages listener warning:', err);
        }
      );
    }

    return () => {
      window.removeEventListener(LOCAL_SYNC_EVENT, syncLocal);
      window.removeEventListener('storage', syncLocal);
      if (unsub) unsub();
    };
  }, [rideId, connectionMode]);

  return messages;
}
