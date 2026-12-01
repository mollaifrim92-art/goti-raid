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
  findMissingSeedLocations,
  getDriverWalletBalance,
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
  User,
  VehicleFare,
  WalletTopUpRequest,
  Zone,
} from '../types';
import {
  hashPassword,
  isHashedPassword,
  isValidMobilePhone,
  normalizePhoneInput,
} from '../utils/authUtils';
import {
  isValidAdminSession,
  sanitizeId,
  sanitizeText,
} from '../utils/securityUtils';

const LS_KEYS = {
  USERS: 'goti_ride_users_v1',
  DRIVERS: 'goti_ride_drivers_v1',
  FARES_ZONES: 'goti_ride_fares_zones_v3',
  RIDES: 'goti_ride_rides_v1',
  WALLET_TOPUPS: 'goti_ride_wallet_topups_v1',
  LOCATIONS: 'goti_ride_locations_v1',
  COMMISSION_PAYMENTS: 'goti_ride_comm_payments_v1',
};

const AUTHORIZED_ADMIN_EMAIL = 'mollaifrim92@gmail.com';

export function isVerifiedFirebaseAdmin(): boolean {
  const user = auth?.currentUser;
  return Boolean(
    user &&
      user.emailVerified &&
      (user.email || '').toLowerCase() === AUTHORIZED_ADMIN_EMAIL
  );
}

function needsNarail39Upgrade(zones?: Zone[]): boolean {
  if (!zones || zones.length < 39) return true;
  return (
    !zones.some((z) => z.id === 'narail_bichhali') ||
    !zones.some((z) => z.id === 'narail_baranal_iliachhabad')
  );
}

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

export function useAdminStore() {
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
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('checking');
  const [connectionNote, setConnectionNote] = useState<string>('Connecting to Firestore...');

  const usersRef = useRef(users);
  usersRef.current = users;
  const driversRef = useRef(drivers);
  driversRef.current = drivers;
  const faresZonesRef = useRef(faresZones);
  faresZonesRef.current = faresZones;
  const ridesRef = useRef(rides);
  ridesRef.current = rides;
  const walletTopUpsRef = useRef(walletTopUps);
  walletTopUpsRef.current = walletTopUps;
  const locationsRef = useRef(locations);
  locationsRef.current = locations;
  const commissionPaymentsRef = useRef(commissionPayments);
  commissionPaymentsRef.current = commissionPayments;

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
    }

    init();

    return () => {
      active = false;
      window.removeEventListener(LOCAL_SYNC_EVENT, syncFromLocal);
      window.removeEventListener('storage', syncFromLocal);
      unsubs.forEach((u) => u());
    };
  }, []);

  function assertFirestoreAdminWriteReady() {
    if (connectionMode === 'firestore' && db && !isVerifiedFirebaseAdmin()) {
      throw new Error(
        `ডাটাবেসে পরিবর্তন সেভ করতে উপরের ব্যানার থেকে Google অ্যাডমিন অ্যাকাউন্ট (${AUTHORIZED_ADMIN_EMAIL}) যাচাই করে নিন।`
      );
    }
  }

  async function syncSeedToFirestore() {
    if (connectionMode !== 'firestore' || !db) return;
    assertFirestoreAdminWriteReady();
    await seedFirestoreIfAdminVerified();
  }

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
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া যাত্রীর তথ্য পরিবর্তন করা যাবে না।');
    }
    if (patch.status !== undefined) {
      assertFirestoreAdminWriteReady();
    }
    const prevUsers = usersRef.current;
    const existing = prevUsers.find((u) => u.id === id);
    if (!existing) return;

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
      status: patch.status !== undefined ? patch.status : existing.status,
      updatedAt: now,
    };

    const next = prevUsers.map((u) => (u.id === id ? updated : u));
    commitUsers(next);

    if (connectionMode === 'firestore' && db) {
      try {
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
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া রাইডার তৈরি করা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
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
    if (input.walletBalance !== undefined && !Number.isFinite(Number(input.walletBalance))) {
      throw new Error('সঠিক ওয়ালেট ব্যালেন্স সংখ্যা দিন।');
    }

    const now = Date.now();
    const hashedPassword = await hashPassword(rawPass);
    const cleanRecovery = sanitizeStr(input.recoveryAnswer || '', 64).toLowerCase();
    const recoveryPinHash = cleanRecovery ? await hashPassword(cleanRecovery) : '';
    const securityQuestion = sanitizeStr(input.securityQuestion || '', 160);

    const assignedStatus: Driver['status'] = input.status || 'pending';
    const assignedOnline =
      assignedStatus === 'approved' ? Boolean(input.isOnline ?? false) : false;

    const assignedWallet =
      input.walletBalance !== undefined && Number.isFinite(Number(input.walletBalance))
        ? Math.max(-100000, Math.min(1000000, Math.round(Number(input.walletBalance))))
        : assignedStatus === 'approved'
          ? INITIAL_RIDER_WALLET_BALANCE
          : 0;

    const nidNumber = sanitizeStr(input.nidNumber || '', 32);
    const serviceArea = sanitizeStr(input.serviceArea || '', 64);
    const adminNote = sanitizeStr(input.adminNote || '', 200);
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
    adminToken?: string | null
  ) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া রাইডারের তথ্য পরিবর্তন করা যাবে না।');
    }
    assertFirestoreAdminWriteReady();
    const prevDrivers = driversRef.current;
    const existing = prevDrivers.find((d) => d.id === id);
    if (!existing) return;

    const nextName = patch.name !== undefined ? sanitizeStr(patch.name, 100) : existing.name;
    if (nextName.length < 2) {
      throw new Error('রাইডারের পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
    }
    const nextPhone =
      patch.phone !== undefined
        ? normalizePhoneInput(sanitizeStr(patch.phone, 32))
        : existing.phone;
    if (!nextPhone) {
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
    if (patch.walletBalance !== undefined && !Number.isFinite(Number(patch.walletBalance))) {
      throw new Error('সঠিক ওয়ালেট ব্যালেন্স সংখ্যা দিন।');
    }
    if (
      patch.totalCommissionPaid !== undefined &&
      !Number.isFinite(Number(patch.totalCommissionPaid))
    ) {
      throw new Error('সঠিক কমিশন পরিমাণের সংখ্যা দিন।');
    }

    const minThreshold =
      faresZonesRef.current.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;
    const targetWallet =
      patch.walletBalance !== undefined
        ? Math.max(-100000, Math.min(1000000, Math.round(Number(patch.walletBalance))))
        : getDriverWalletBalance(existing);
    const nextStatus = patch.status !== undefined ? patch.status : existing.status;

    if (patch.isOnline === true && (nextStatus !== 'approved' || targetWallet < minThreshold)) {
      throw new Error(
        nextStatus !== 'approved'
          ? 'শুধুমাত্র অ্যাডমিন অনুমোদিত রাইডাররা অনলাইন হতে পারবেন।'
          : `ওয়ালেট ব্যালেন্স সর্বনিম্ন সীমা (৳${minThreshold})-এর নিচে থাকায় অনলাইন হওয়া যাবে না।`
      );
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

    const nextNidNumber =
      patch.nidNumber !== undefined ? sanitizeStr(patch.nidNumber, 32) : existing.nidNumber;
    const nextServiceArea =
      patch.serviceArea !== undefined ? sanitizeStr(patch.serviceArea, 64) : existing.serviceArea;
    const nextAdminNote =
      patch.adminNote !== undefined ? sanitizeStr(patch.adminNote, 200) : existing.adminNote;
    const nextVehicleModel =
      patch.vehicleModel !== undefined
        ? sanitizeStr(patch.vehicleModel, 100)
        : existing.vehicleModel;
    const nextLicenseNumber =
      patch.licenseNumber !== undefined
        ? sanitizeStr(patch.licenseNumber, 64)
        : existing.licenseNumber;
    const nextSeatCapacity =
      patch.seatCapacity !== undefined
        ? sanitizeStr(patch.seatCapacity, 32)
        : existing.seatCapacity;
    const nextAmbulanceCategory =
      patch.ambulanceCategory !== undefined
        ? sanitizeStr(patch.ambulanceCategory, 64)
        : existing.ambulanceCategory;
    const nextHospitalName =
      patch.hospitalName !== undefined
        ? sanitizeStr(patch.hospitalName, 120)
        : existing.hospitalName;
    const nextEmergencyContactPhone =
      patch.emergencyContactPhone !== undefined
        ? sanitizeStr(patch.emergencyContactPhone, 32)
        : existing.emergencyContactPhone;

    const nextIsOnline =
      nextStatus !== 'approved' || targetWallet < minThreshold
        ? false
        : patch.isOnline !== undefined
          ? patch.isOnline
          : existing.isOnline;

    const updated: Driver = {
      ...existing,
      name: nextName,
      phone: nextPhone,
      password: nextPassword,
      ...(nextSecurityQuestion !== undefined ? { securityQuestion: nextSecurityQuestion } : {}),
      ...(nextRecoveryHash !== undefined ? { recoveryPinHash: nextRecoveryHash } : {}),
      vehicleType: patch.vehicleType !== undefined ? patch.vehicleType : existing.vehicleType,
      vehicleNumber:
        patch.vehicleNumber !== undefined
          ? sanitizeStr(patch.vehicleNumber, 64)
          : existing.vehicleNumber,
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
      totalCommissionPaid:
        patch.totalCommissionPaid !== undefined
          ? Math.max(0, Math.round(Number(patch.totalCommissionPaid)))
          : existing.totalCommissionPaid ?? 0,
      updatedAt: now,
    };

    const next = prevDrivers.map((d) => (d.id === id ? updated : d));
    commitDrivers(next);

    if (connectionMode === 'firestore' && db) {
      try {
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
          ...(updated.adminNote !== undefined ? { adminNote: updated.adminNote } : {}),
          ...(updated.vehicleModel !== undefined ? { vehicleModel: updated.vehicleModel } : {}),
          ...(updated.licenseNumber !== undefined ? { licenseNumber: updated.licenseNumber } : {}),
          ...(updated.seatCapacity !== undefined ? { seatCapacity: updated.seatCapacity } : {}),
          ...(updated.ambulanceCategory !== undefined
            ? { ambulanceCategory: updated.ambulanceCategory }
            : {}),
          ...(updated.hospitalName !== undefined ? { hospitalName: updated.hospitalName } : {}),
          ...(updated.emergencyContactPhone !== undefined
            ? { emergencyContactPhone: updated.emergencyContactPhone }
            : {}),
          status: updated.status,
          isOnline: updated.isOnline,
          walletBalance: updated.walletBalance,
          totalCommissionPaid: updated.totalCommissionPaid,
          updatedAt: now,
        });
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

  return {
    users,
    drivers,
    faresZones,
    rides,
    walletTopUps,
    locations,
    commissionPayments,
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
    resetDemoData,
  };
}
