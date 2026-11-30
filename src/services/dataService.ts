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
import { useEffect, useState } from 'react';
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
  User,
  VehicleFare,
  WalletTopUpMethod,
  WalletTopUpRequest,
  Zone,
} from '../types';
import {
  hashPassword,
  isHashedPassword,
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

const LS_KEYS = {
  USERS: 'goti_ride_users_v1',
  DRIVERS: 'goti_ride_drivers_v1',
  FARES_ZONES: 'goti_ride_fares_zones_v3',
  RIDES: 'goti_ride_rides_v1',
  WALLET_TOPUPS: 'goti_ride_wallet_topups_v1',
  LOCATIONS: 'goti_ride_locations_v1',
  COMMISSION_PAYMENTS: 'goti_ride_comm_payments_v1',
  MESSAGES_PREFIX: 'goti_ride_messages_v1_',
};

function needsNarail39Upgrade(zones?: Zone[]): boolean {
  if (!zones || zones.length < 39) return true;
  return (
    !zones.some((z) => z.id === 'narail_bichhali') ||
    !zones.some((z) => z.id === 'narail_baranal_iliachhabad')
  );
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
      minFare: typeof f.minFare === 'number' ? f.minFare : f.baseFare,
      adjustmentPercent: typeof f.adjustmentPercent === 'number' ? f.adjustmentPercent : 0,
      extraCharge: typeof f.extraCharge === 'number' ? f.extraCharge : 0,
    })),
    fareRoundingStep: step,
    globalAdjustmentPercent:
      typeof raw.globalAdjustmentPercent === 'number'
        ? raw.globalAdjustmentPercent
        : DEFAULT_GLOBAL_ADJUSTMENT_PERCENT,
    nightPeakEnabled:
      typeof raw.nightPeakEnabled === 'boolean'
        ? raw.nightPeakEnabled
        : DEFAULT_NIGHT_PEAK_ENABLED,
    nightPeakCharge:
      typeof raw.nightPeakCharge === 'number'
        ? raw.nightPeakCharge
        : DEFAULT_NIGHT_PEAK_CHARGE,
    commissionRate:
      typeof raw.commissionRate === 'number' ? raw.commissionRate : DEFAULT_COMMISSION_RATE,
    commissionMode:
      raw.commissionMode === 'fixed' ? 'fixed' : DEFAULT_COMMISSION_MODE,
    fixedCommissionAmount:
      typeof raw.fixedCommissionAmount === 'number'
        ? raw.fixedCommissionAmount
        : DEFAULT_FIXED_COMMISSION,
    minWalletThreshold:
      typeof raw.minWalletThreshold === 'number'
        ? raw.minWalletThreshold
        : DEFAULT_MIN_WALLET_THRESHOLD,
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
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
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

async function seedFirestoreIfEmpty() {
  if (!db) return;
  try {
    const [usersSnap, driversSnap, fzSnap, ridesSnap, locationsSnap, commPaySnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), where('createdAt', '>', 0))),
      getDocs(query(collection(db, 'drivers'), where('createdAt', '>', 0))),
      getDoc(doc(db, 'fares_zones', 'default')),
      getDocs(query(collection(db, 'rides'), where('createdAt', '>', 0))),
      getDocs(query(collection(db, 'locations'), where('createdAt', '>', 0))),
      getDocs(query(collection(db, 'commission_payments'), where('createdAt', '>', 0))),
    ]);

    const writes: Promise<void>[] = [];

    if (usersSnap.empty) {
      for (const u of DEFAULT_USERS) {
        writes.push(setDoc(doc(db, 'users', u.id), u));
      }
    }
    if (driversSnap.empty) {
      for (const d of DEFAULT_DRIVERS) {
        writes.push(setDoc(doc(db, 'drivers', d.id), d));
      }
    }
    if (!fzSnap.exists()) {
      writes.push(
        setDoc(doc(db, 'fares_zones', DEFAULT_FARES_ZONES.id), {
          ...DEFAULT_FARES_ZONES,
          updatedAt: Date.now(),
        })
      );
    } else {
      const existingFz = fzSnap.data() as FaresZonesConfig;
      if (needsNarail39Upgrade(existingFz.zones)) {
        writes.push(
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
    if (ridesSnap.empty) {
      for (const r of DEFAULT_RIDES) {
        const rideDocRef = doc(db, 'rides', r.id);
        writes.push(
          (async () => {
            await setDoc(rideDocRef, {
              ...r,
              driverId: '',
              driverName: '',
              driverPhone: '',
              driverVehicleNumber: '',
              status: 'searching',
            });
            if (r.status !== 'searching') {
              await updateDoc(rideDocRef, {
                driverId: r.driverId || '',
                driverName: r.driverName || '',
                driverPhone: r.driverPhone || '',
                driverVehicleNumber: r.driverVehicleNumber || '',
                status: 'accepted',
                updatedAt: r.updatedAt - 300,
              });
              await updateDoc(rideDocRef, { status: 'arrived', updatedAt: r.updatedAt - 200 });
              await updateDoc(rideDocRef, { status: 'on_trip', updatedAt: r.updatedAt - 100 });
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
    const existingRemoteLocations = locationsSnap.docs.map((d) => d.data() as CustomLocation);
    const missingSeedLocations = findMissingSeedLocations(existingRemoteLocations);
    for (const loc of missingSeedLocations) {
      writes.push(setDoc(doc(db, 'locations', loc.id), loc));
    }
    if (commPaySnap.empty) {
      for (const cp of DEFAULT_COMMISSION_PAYMENTS) {
        writes.push(setDoc(doc(db, 'commission_payments', cp.id), cp));
      }
    }

    if (writes.length > 0) {
      const BATCH_SIZE = 25;
      for (let i = 0; i < writes.length; i += BATCH_SIZE) {
        await Promise.all(writes.slice(i, i + BATCH_SIZE));
      }
    }
  } catch (err) {
    console.warn('Firestore initial seed check error:', err);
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

export function useGotiRideStore() {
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
  const [connectionNote, setConnectionNote] = useState<string>('সংযোগ যাচাই হচ্ছে...');

  useEffect(() => {
    let active = true;
    const unsubs: Array<() => void> = [];

    const syncFromLocal = () => {
      if (!active) return;
      setUsers(readLocal(LS_KEYS.USERS, DEFAULT_USERS));
      setDrivers(readLocal(LS_KEYS.DRIVERS, DEFAULT_DRIVERS));
      setFaresZones(normalizeFaresZones(readLocal(LS_KEYS.FARES_ZONES, DEFAULT_FARES_ZONES)));
      setRides(readLocal(LS_KEYS.RIDES, DEFAULT_RIDES));
      setWalletTopUps(readLocal<WalletTopUpRequest[]>(LS_KEYS.WALLET_TOPUPS, []));
      setLocations(
        mergeMissingSeedLocations(
          readLocal<CustomLocation[]>(LS_KEYS.LOCATIONS, DEFAULT_CUSTOM_LOCATIONS)
        ).merged
      );
      setCommissionPayments(
        readLocal<CommissionPayment[]>(LS_KEYS.COMMISSION_PAYMENTS, DEFAULT_COMMISSION_PAYMENTS)
      );
    };

    window.addEventListener(LOCAL_SYNC_EVENT, syncFromLocal);
    window.addEventListener('storage', syncFromLocal);

    async function init() {
      // Always migrate any legacy plaintext local passwords/PINs on startup (even in local mode)
      const localUsersMig = await migrateLegacyUserHashes(readLocal(LS_KEYS.USERS, DEFAULT_USERS));
      if (localUsersMig.changed.length > 0 && active) {
        setUsers(localUsersMig.next);
        writeLocal(LS_KEYS.USERS, localUsersMig.next);
      }
      const localDriversMig = await migrateLegacyDriverHashes(
        readLocal(LS_KEYS.DRIVERS, DEFAULT_DRIVERS)
      );
      if (localDriversMig.changed.length > 0 && active) {
        setDrivers(localDriversMig.next);
        writeLocal(LS_KEYS.DRIVERS, localDriversMig.next);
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

      await seedFirestoreIfEmpty();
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
                setUsers(next);
                writeLocal(LS_KEYS.USERS, next);
                for (const u of changed) {
                  updateDoc(doc(db!, 'users', u.id), {
                    password: u.password,
                    ...(u.recoveryPinHash ? { recoveryPinHash: u.recoveryPinHash } : {}),
                    updatedAt: Date.now(),
                  }).catch(() => {});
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
                setDrivers(next);
                writeLocal(LS_KEYS.DRIVERS, next);
                for (const d of changed) {
                  updateDoc(doc(db!, 'drivers', d.id), {
                    password: d.password,
                    ...(d.recoveryPinHash ? { recoveryPinHash: d.recoveryPinHash } : {}),
                    updatedAt: Date.now(),
                  }).catch(() => {});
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
              if (needsNarail39Upgrade(data.zones)) {
                const upgraded: FaresZonesConfig = {
                  ...data,
                  id: 'default',
                  zones: DEFAULT_ZONES,
                  fares: data.fares?.length === 5 ? data.fares : DEFAULT_FARES_ZONES.fares,
                  updatedAt: Date.now(),
                };
                setFaresZones(upgraded);
                writeLocal(LS_KEYS.FARES_ZONES, upgraded);
                setDoc(doc(db!, 'fares_zones', 'default'), upgraded).catch(() => {});
              } else {
                setFaresZones(data);
                writeLocal(LS_KEYS.FARES_ZONES, data);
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
            const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
            setRides(sorted);
            writeLocal(LS_KEYS.RIDES, sorted);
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
            setWalletTopUps(sorted);
            writeLocal(LS_KEYS.WALLET_TOPUPS, sorted);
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
            if (list.length > 0 || !snap.metadata.fromCache) {
              const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
              setLocations(sorted);
              writeLocal(LS_KEYS.LOCATIONS, sorted);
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
            if (list.length > 0 || !snap.metadata.fromCache) {
              const sorted = [...list].sort((a, b) => b.paidAt - a.paidAt);
              setCommissionPayments(sorted);
              writeLocal(LS_KEYS.COMMISSION_PAYMENTS, sorted);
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

  // --- CRUD Actions ---

  async function createUser(input: {
    name: string;
    phone: string;
    password: string;
    securityQuestion?: string;
    recoveryAnswer?: string;
  }) {
    const now = Date.now();
    const cleanPhone = normalizePhoneInput(sanitizeStr(input.phone, 32));
    const hashedPassword = await hashPassword(sanitizeStr(input.password, 64));
    const cleanRecovery = sanitizeStr(input.recoveryAnswer || '', 64).toLowerCase();
    const recoveryPinHash = cleanRecovery ? await hashPassword(cleanRecovery) : '';
    const securityQuestion = sanitizeStr(input.securityQuestion || '', 160);

    const newUser: User = {
      id: generateSafeId('usr'),
      name: sanitizeStr(input.name, 100),
      phone: cleanPhone,
      password: hashedPassword,
      ...(securityQuestion ? { securityQuestion } : {}),
      ...(recoveryPinHash ? { recoveryPinHash } : {}),
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    const next = [newUser, ...users];
    setUsers(next);
    writeLocal(LS_KEYS.USERS, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'users', newUser.id), newUser);
      } catch (err) {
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
    const existing = users.find((u) => u.id === id);
    if (!existing) return;

    const adminAuthorized = isValidAdminSession(caller.adminToken);
    if (patch.status !== undefined && !adminAuthorized) {
      throw new Error('অ্যাকাউন্ট স্ট্যাটাস পরিবর্তনের অনুমতি নেই।');
    }
    if (!adminAuthorized) {
      const isSelf = Boolean(caller.actorUserId && caller.actorUserId === id);
      const isRecoveryAttempt =
        Boolean(caller.recoveryProofAnswer) &&
        Object.keys(patch).length === 1 &&
        patch.password !== undefined;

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
      name: patch.name !== undefined ? sanitizeStr(patch.name, 100) : existing.name,
      phone:
        patch.phone !== undefined
          ? normalizePhoneInput(sanitizeStr(patch.phone, 32))
          : existing.phone,
      password: nextPassword,
      ...(nextSecurityQuestion !== undefined ? { securityQuestion: nextSecurityQuestion } : {}),
      ...(nextRecoveryHash !== undefined ? { recoveryPinHash: nextRecoveryHash } : {}),
      status: patch.status !== undefined && adminAuthorized ? patch.status : existing.status,
      updatedAt: now,
    };

    const next = users.map((u) => (u.id === id ? updated : u));
    setUsers(next);
    writeLocal(LS_KEYS.USERS, next);

    if (connectionMode === 'firestore' && db) {
      try {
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
            status: updated.status,
            updatedAt: now,
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${id}`);
      }
    }
  }

  async function deleteUser(id: string, adminToken?: string | null) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া যাত্রী মুছে ফেলা যাবে না।');
    }
    const next = users.filter((u) => u.id !== id);
    setUsers(next);
    writeLocal(LS_KEYS.USERS, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await deleteDoc(doc(db, 'users', id));
      } catch (err) {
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
    caller?: { adminToken?: string | null }
  ) {
    const now = Date.now();
    const adminAuthorized = isValidAdminSession(caller?.adminToken);
    const cleanPhone = normalizePhoneInput(sanitizeStr(input.phone, 32));
    const hashedPassword = await hashPassword(sanitizeStr(input.password, 64));
    const cleanRecovery = sanitizeStr(input.recoveryAnswer || '', 64).toLowerCase();
    const recoveryPinHash = cleanRecovery ? await hashPassword(cleanRecovery) : '';
    const securityQuestion = sanitizeStr(input.securityQuestion || '', 160);

    // Every self-registered rider strictly defaults to 'pending' and offline until Admin approval.
    const assignedStatus: Driver['status'] =
      adminAuthorized && input.status ? input.status : 'pending';
    const assignedOnline =
      assignedStatus === 'approved' ? Boolean(input.isOnline ?? false) : false;

    const assignedWallet =
      adminAuthorized &&
      input.walletBalance !== undefined &&
      Number.isFinite(Number(input.walletBalance))
        ? Math.max(-100000, Math.min(1000000, Math.round(Number(input.walletBalance))))
        : assignedStatus === 'approved'
          ? INITIAL_RIDER_WALLET_BALANCE
          : 0;

    const nidNumber = sanitizeStr(input.nidNumber || '', 32);
    const serviceArea = sanitizeStr(input.serviceArea || '', 64);
    const adminNote = adminAuthorized ? sanitizeStr(input.adminNote || '', 200) : '';
    const vehicleModel = sanitizeStr(input.vehicleModel || '', 100);
    const licenseNumber = sanitizeStr(input.licenseNumber || '', 64);
    const seatCapacity = sanitizeStr(input.seatCapacity || '', 32);
    const ambulanceCategory = sanitizeStr(input.ambulanceCategory || '', 64);
    const hospitalName = sanitizeStr(input.hospitalName || '', 120);
    const emergencyContactPhone = sanitizeStr(input.emergencyContactPhone || '', 32);

    const newDriver: Driver = {
      id: generateSafeId('drv'),
      name: sanitizeStr(input.name, 100),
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

    const next = [newDriver, ...drivers];
    setDrivers(next);
    writeLocal(LS_KEYS.DRIVERS, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'drivers', newDriver.id), newDriver);
      } catch (err) {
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
    const existing = drivers.find((d) => d.id === id);
    if (!existing) return;

    const adminAuthorized = isValidAdminSession(caller.adminToken);
    const touchesPrivilegedFields =
      patch.status !== undefined ||
      patch.adminNote !== undefined ||
      patch.walletBalance !== undefined ||
      patch.totalCommissionPaid !== undefined;
    if (touchesPrivilegedFields && !adminAuthorized) {
      throw new Error('অ্যাডমিন ছাড়া রাইডার স্ট্যাটাস বা ওয়ালেট ব্যালেন্স পরিবর্তন করা যাবে না।');
    }
    if (!adminAuthorized) {
      const isSelf = Boolean(caller.actorDriverId && caller.actorDriverId === id);
      const isRecoveryAttempt =
        Boolean(caller.recoveryProofAnswer) &&
        Object.keys(patch).length === 1 &&
        patch.password !== undefined;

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
    }

    const minThreshold =
      faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;
    const targetWallet =
      patch.walletBalance !== undefined && adminAuthorized
        ? Math.max(-100000, Math.min(1000000, Math.round(Number(patch.walletBalance))))
        : getDriverWalletBalance(existing);
    const nextStatus =
      patch.status !== undefined && adminAuthorized ? patch.status : existing.status;

    // Only Approved riders with sufficient wallet balance can go online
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
      patch.nidNumber !== undefined
        ? sanitizeStr(patch.nidNumber, 32)
        : existing.nidNumber;
    const nextServiceArea =
      patch.serviceArea !== undefined
        ? sanitizeStr(patch.serviceArea, 64)
        : existing.serviceArea;
    const nextAdminNote =
      patch.adminNote !== undefined && adminAuthorized
        ? sanitizeStr(patch.adminNote, 200)
        : existing.adminNote;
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
      name: patch.name !== undefined ? sanitizeStr(patch.name, 100) : existing.name,
      phone:
        patch.phone !== undefined
          ? normalizePhoneInput(sanitizeStr(patch.phone, 32))
          : existing.phone,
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
          ? patch.totalCommissionPaid
          : existing.totalCommissionPaid ?? 0,
      updatedAt: now,
    };

    const next = drivers.map((d) => (d.id === id ? updated : d));
    setDrivers(next);
    writeLocal(LS_KEYS.DRIVERS, next);

    if (connectionMode === 'firestore' && db) {
      try {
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
            ...(updated.adminNote !== undefined ? { adminNote: updated.adminNote } : {}),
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
            status: updated.status,
            isOnline: updated.isOnline,
            walletBalance: updated.walletBalance,
            totalCommissionPaid: updated.totalCommissionPaid,
            updatedAt: now,
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `drivers/${id}`);
      }
    }
  }

  async function deleteDriver(id: string, adminToken?: string | null) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া রাইডার মুছে ফেলা যাবে না।');
    }
    const next = drivers.filter((d) => d.id !== id);
    setDrivers(next);
    writeLocal(LS_KEYS.DRIVERS, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await deleteDoc(doc(db, 'drivers', id));
      } catch (err) {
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
        Math.min(200, Math.round(Number(f.adjustmentPercent || 0)))
      );
      const extraCharge = Math.max(0, Math.min(5000, Math.round(Number(f.extraCharge || 0))));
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

    const rawStep = settingsPatch?.fareRoundingStep ?? faresZones.fareRoundingStep;
    const fareRoundingStep: 1 | 5 | 10 =
      rawStep === 10 || rawStep === 1 ? rawStep : DEFAULT_FARE_ROUNDING_STEP;

    const now = Date.now();
    const updated: FaresZonesConfig = {
      id: faresZones.id || 'default',
      zones: sanitizedZones,
      fares: sanitizedFares,
      fareRoundingStep,
      globalAdjustmentPercent:
        settingsPatch?.globalAdjustmentPercent !== undefined
          ? Math.max(-50, Math.min(200, Math.round(Number(settingsPatch.globalAdjustmentPercent) || 0)))
          : faresZones.globalAdjustmentPercent ?? DEFAULT_GLOBAL_ADJUSTMENT_PERCENT,
      nightPeakEnabled:
        settingsPatch?.nightPeakEnabled !== undefined
          ? Boolean(settingsPatch.nightPeakEnabled)
          : faresZones.nightPeakEnabled ?? DEFAULT_NIGHT_PEAK_ENABLED,
      nightPeakCharge:
        settingsPatch?.nightPeakCharge !== undefined
          ? Math.max(0, Math.min(2000, Math.round(Number(settingsPatch.nightPeakCharge) || 0)))
          : faresZones.nightPeakCharge ?? DEFAULT_NIGHT_PEAK_CHARGE,
      commissionRate:
        settingsPatch?.commissionRate !== undefined
          ? Math.max(0, Math.min(50, Number(settingsPatch.commissionRate)))
          : faresZones.commissionRate ?? DEFAULT_COMMISSION_RATE,
      commissionMode:
        settingsPatch?.commissionMode !== undefined
          ? settingsPatch.commissionMode === 'fixed'
            ? 'fixed'
            : 'percent'
          : faresZones.commissionMode ?? DEFAULT_COMMISSION_MODE,
      fixedCommissionAmount:
        settingsPatch?.fixedCommissionAmount !== undefined
          ? Math.max(0, Math.min(5000, Math.round(Number(settingsPatch.fixedCommissionAmount) || 0)))
          : faresZones.fixedCommissionAmount ?? DEFAULT_FIXED_COMMISSION,
      minWalletThreshold:
        settingsPatch?.minWalletThreshold !== undefined
          ? Math.max(-10000, Math.min(5000, Number(settingsPatch.minWalletThreshold)))
          : faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD,
      adminBkashNumber:
        settingsPatch?.adminBkashNumber !== undefined
          ? sanitizeStr(settingsPatch.adminBkashNumber, 32)
          : faresZones.adminBkashNumber || DEFAULT_ADMIN_BKASH,
      adminNagadNumber:
        settingsPatch?.adminNagadNumber !== undefined
          ? sanitizeStr(settingsPatch.adminNagadNumber, 32)
          : faresZones.adminNagadNumber || DEFAULT_ADMIN_NAGAD,
      requireRiderApproval:
        settingsPatch?.requireRiderApproval !== undefined
          ? Boolean(settingsPatch.requireRiderApproval)
          : faresZones.requireRiderApproval ?? DEFAULT_REQUIRE_RIDER_APPROVAL,
      updatedAt: now,
    };

    setFaresZones(updated);
    writeLocal(LS_KEYS.FARES_ZONES, updated);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'fares_zones', updated.id), updated);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `fares_zones/${updated.id}`);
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
    const existingActive = rides.find(
      (r) =>
        r.passengerId === safePassengerId &&
        ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
    );
    if (existingActive) {
      throw new Error('আপনার ইতিমধ্যে একটি চলমান রাইড রয়েছে।');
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

    const newRide: Ride = {
      id: generateSafeId('ride'),
      passengerId: safePassengerId,
      passengerName: sanitizeStr(input.passengerName, 100),
      passengerPhone: sanitizeStr(input.passengerPhone, 32),
      driverId: '',
      driverName: '',
      driverPhone: '',
      driverVehicleNumber: '',
      zone: sanitizeStr(input.zone, 64),
      pickup: sanitizeStr(input.pickup, 120),
      dropoff: sanitizeStr(input.dropoff, 120),
      ...(validLat(input.pickupLat) && validLng(input.pickupLng)
        ? {
            pickupLat: Number(input.pickupLat!.toFixed(6)),
            pickupLng: Number(input.pickupLng!.toFixed(6)),
          }
        : {}),
      ...(validLat(input.dropoffLat) && validLng(input.dropoffLng)
        ? {
            dropoffLat: Number(input.dropoffLat!.toFixed(6)),
            dropoffLng: Number(input.dropoffLng!.toFixed(6)),
          }
        : {}),
      distanceKm: Math.max(0.5, Math.min(1000, Number(input.distanceKm.toFixed(1)))),
      vehicleType: input.vehicleType,
      fare: Math.max(0, Math.min(100000, Math.round(input.fare))),
      paymentMethod: input.paymentMethod,
      transactionId: sanitizeStr(input.transactionId || '', 64),
      isEmergency: Boolean(input.isEmergency || input.vehicleType === 'এ্যাম্বুলেন্স'),
      status: 'searching',
      createdAt: now,
      updatedAt: now,
    };

    markActionCooldown(`ride_${safePassengerId}`);
    const next = [newRide, ...rides];
    setRides(next);
    writeLocal(LS_KEYS.RIDES, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'rides', newRide.id), newRide);
      } catch (err) {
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
    const existingRide = rides.find((r) => r.id === rideId);
    if (!existingRide || existingRide.status !== 'searching') {
      throw new Error('এই রাইডটি আর গ্রহণযোগ্য অবস্থায় নেই।');
    }
    if (existingRide.vehicleType !== driver.vehicleType) {
      throw new Error('আপনার গাড়ির ধরনের সাথে এই রাইডের অনুরোধ মিলছে না।');
    }
    const hasOngoing = rides.some(
      (r) =>
        r.driverId === driver.id &&
        ['accepted', 'arrived', 'on_trip'].includes(r.status)
    );
    if (hasOngoing) {
      throw new Error('আপনার ইতিমধ্যে একটি চলমান ট্রিপ রয়েছে।');
    }
    const minThreshold =
      faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;
    if (getDriverWalletBalance(driver) < minThreshold) {
      throw new Error(
        `আপনার ওয়ালেট ব্যালেন্স সর্বনিম্ন সীমা (৳${minThreshold})-এর নিচে। নতুন রাইড নিতে ওয়ালেট রিচার্জ করুন।`
      );
    }

    const now = Date.now();
    const next = rides.map((r) =>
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
    setRides(next);
    writeLocal(LS_KEYS.RIDES, next);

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
        handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
      }
    }
  }

  async function updateRideStatus(
    rideId: string,
    status: RideStatus,
    caller: {
      adminToken?: string | null;
      actorUserId?: string | null;
      actorDriverId?: string | null;
    } = {}
  ) {
    const existingRide = rides.find((r) => r.id === rideId);
    if (!existingRide) {
      throw new Error('রাইড তথ্য পাওয়া যায়নি।');
    }
    const adminAuthorized = isValidAdminSession(caller.adminToken);
    if (!adminAuthorized) {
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
        const driverRecord = drivers.find((d) => d.id === caller.actorDriverId);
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
    }

    const now = Date.now();

    if (
      status === 'completed' &&
      existingRide &&
      existingRide.status !== 'completed' &&
      !existingRide.commissionDeducted
    ) {
      const rate = faresZones.commissionRate ?? DEFAULT_COMMISSION_RATE;
      const mode: CommissionMode = faresZones.commissionMode === 'fixed' ? 'fixed' : 'percent';
      const fixedAmt = faresZones.fixedCommissionAmount ?? DEFAULT_FIXED_COMMISSION;
      const commissionAmount = calculateCommissionAmount(existingRide.fare, rate, mode, fixedAmt);
      const minThreshold =
        faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;

      const nextRides = rides.map((r) =>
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
      setRides(nextRides);
      writeLocal(LS_KEYS.RIDES, nextRides);

      const targetDriver = existingRide.driverId
        ? drivers.find((d) => d.id === existingRide.driverId)
        : undefined;

      let updatedBalance = 0;
      let updatedCommissionPaid = 0;
      let nextOnline = false;

      if (targetDriver) {
        const currentBal = getDriverWalletBalance(targetDriver);
        updatedBalance = Math.round(currentBal - commissionAmount);
        updatedCommissionPaid =
          (targetDriver.totalCommissionPaid ?? 0) + commissionAmount;
        nextOnline =
          updatedBalance < minThreshold ? false : targetDriver.isOnline;

        const nextDrivers = drivers.map((d) =>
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
        setDrivers(nextDrivers);
        writeLocal(LS_KEYS.DRIVERS, nextDrivers);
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
          handleFirestoreError(err, OperationType.UPDATE, `rides/${rideId}`);
        }
      }
      return;
    }

    const next = rides.map((r) => (r.id === rideId ? { ...r, status, updatedAt: now } : r));
    setRides(next);
    writeLocal(LS_KEYS.RIDES, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await updateDoc(doc(db, 'rides', rideId), {
          status,
          updatedAt: now,
        });
      } catch (err) {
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
    const cleanAmount = Math.round(Number(input.amount));
    if (cleanAmount < 10 || cleanAmount > 100000) {
      throw new Error('রিচার্জের পরিমাণ কমপক্ষে ৳১০ থেকে ৳১,০০,০০০ হতে হবে।');
    }
    if (cleanTrx.length < 3) {
      throw new Error('সঠিক Transaction ID (TrxID) লিখুন।');
    }
    const duplicateTrx = walletTopUps.some(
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
    const next = [req, ...walletTopUps];
    setWalletTopUps(next);
    writeLocal(LS_KEYS.WALLET_TOPUPS, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'wallet_topups', req.id), req);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `wallet_topups/${req.id}`);
      }
    }
    return req;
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
    const existing = walletTopUps.find((t) => t.id === topupId);
    if (!existing || existing.status !== 'pending') return;

    const now = Date.now();
    const cleanNote = sanitizeStr(
      adminNote ||
        (decision === 'approved'
          ? 'অ্যাডমিন যাচাই করে ব্যালেন্স যোগ করেছেন'
          : 'Transaction ID যাচাই করা যায়নি'),
      200
    );

    const nextTopUps = walletTopUps.map((t) =>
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
    setWalletTopUps(nextTopUps);
    writeLocal(LS_KEYS.WALLET_TOPUPS, nextTopUps);

    let nextDriverBalance: number | null = null;
    if (decision === 'approved') {
      const drv = drivers.find((d) => d.id === existing.driverId);
      if (drv) {
        nextDriverBalance = Math.round(getDriverWalletBalance(drv) + existing.amount);
        const nextDrivers = drivers.map((d) =>
          d.id === drv.id
            ? {
                ...d,
                walletBalance: nextDriverBalance!,
                updatedAt: now,
              }
            : d
        );
        setDrivers(nextDrivers);
        writeLocal(LS_KEYS.DRIVERS, nextDrivers);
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
        handleFirestoreError(err, OperationType.UPDATE, `wallet_topups/${topupId}`);
      }
    }
  }

  async function submitRideRating(
    rideId: string,
    byRole: 'passenger' | 'driver',
    rating: number,
    note?: string,
    caller: { actorUserId?: string | null; actorDriverId?: string | null } = {}
  ) {
    const existing = rides.find((r) => r.id === rideId);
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

    const cleanRating = Math.max(1, Math.min(5, Math.round(rating)));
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

    const next = rides.map((r) => (r.id === rideId ? { ...r, ...patch } : r));
    setRides(next);
    writeLocal(LS_KEYS.RIDES, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await updateDoc(doc(db, 'rides', rideId), patch);
      } catch (err) {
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

    const ride = rides.find((r) => r.id === safeRideId);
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
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `rides/${safeRideId}/messages/${msg.id}`
        );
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
    const cleanNameBn = sanitizeStr(input.nameBn, 100);
    if (cleanNameBn.length < 2) {
      throw new Error('এলাকা বা স্ট্যান্ডের বাংলা নাম লিখুন।');
    }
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

    const next = [newLoc, ...locations];
    setLocations(next);
    writeLocal(LS_KEYS.LOCATIONS, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'locations', newLoc.id), newLoc);
      } catch (err) {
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
    const existing = locations.find((l) => l.id === id);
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

    const next = locations.map((l) => (l.id === id ? updated : l));
    setLocations(next);
    writeLocal(LS_KEYS.LOCATIONS, next);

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
            const syncedList = locations.map((l) => (l.id === id ? syncedUpdated : l));
            setLocations(syncedList);
            writeLocal(LS_KEYS.LOCATIONS, syncedList);
            return;
          }
        } catch {
          // fall through to standard Firestore error handler
        }
        handleFirestoreError(err, OperationType.UPDATE, `locations/${id}`);
      }
    }
  }

  async function deleteLocation(id: string, adminToken?: string | null) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া লোকেশন মুছে ফেলা যাবে না।');
    }
    const next = locations.filter((l) => l.id !== id);
    setLocations(next);
    writeLocal(LS_KEYS.LOCATIONS, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await deleteDoc(doc(db, 'locations', id));
      } catch (err) {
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
    const cleanAmt = Math.round(Number(input.amount));
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0 || cleanAmt > 500000) {
      throw new Error('সঠিক কমিশন পেমেন্টের পরিমাণ লিখুন (৳১ - ৳৫,০০,০০০)।');
    }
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

    const next = [payment, ...commissionPayments];
    setCommissionPayments(next);
    writeLocal(LS_KEYS.COMMISSION_PAYMENTS, next);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'commission_payments', payment.id), payment);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `commission_payments/${payment.id}`);
      }
    }
    return payment;
  }

  async function resetDemoData(adminToken?: string | null) {
    if (!isValidAdminSession(adminToken)) {
      throw new Error('অ্যাডমিন অনুমোদন ছাড়া ডেমো ডাটা রিসেট করা যাবে না।');
    }
    setUsers(DEFAULT_USERS);
    setDrivers(DEFAULT_DRIVERS);
    setFaresZones(DEFAULT_FARES_ZONES);
    setRides(DEFAULT_RIDES);
    setWalletTopUps([]);
    setLocations(DEFAULT_CUSTOM_LOCATIONS);
    setCommissionPayments(DEFAULT_COMMISSION_PAYMENTS);
    writeLocal(LS_KEYS.USERS, DEFAULT_USERS);
    writeLocal(LS_KEYS.DRIVERS, DEFAULT_DRIVERS);
    writeLocal(LS_KEYS.FARES_ZONES, DEFAULT_FARES_ZONES);
    writeLocal(LS_KEYS.RIDES, DEFAULT_RIDES);
    writeLocal(LS_KEYS.WALLET_TOPUPS, []);
    writeLocal(LS_KEYS.LOCATIONS, DEFAULT_CUSTOM_LOCATIONS);
    writeLocal(LS_KEYS.COMMISSION_PAYMENTS, DEFAULT_COMMISSION_PAYMENTS);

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
    createUser,
    updateUser,
    deleteUser,
    createDriver,
    updateDriver,
    deleteDriver,
    saveFaresZones,
    createRide,
    acceptRide,
    updateRideStatus,
    submitWalletTopUp,
    reviewWalletTopUp,
    submitRideRating,
    sendRideMessage,
    createLocation,
    updateLocation,
    deleteLocation,
    recordCommissionPayment,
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
