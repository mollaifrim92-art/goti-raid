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
  DEFAULT_COMMISSION_RATE,
  DEFAULT_DRIVERS,
  DEFAULT_FARES_ZONES,
  DEFAULT_MIN_WALLET_THRESHOLD,
  DEFAULT_REQUIRE_RIDER_APPROVAL,
  DEFAULT_RIDES,
  DEFAULT_USERS,
  DEFAULT_ZONES,
  getDriverWalletBalance,
  INITIAL_RIDER_WALLET_BALANCE,
} from '../data/seedData';
import {
  db,
  firebaseConfig,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../firebase';
import {
  ConnectionMode,
  Driver,
  FaresZonesConfig,
  Ride,
  RideMessage,
  RideStatus,
  User,
  VehicleFare,
  WalletTopUpMethod,
  WalletTopUpRequest,
  Zone,
} from '../types';
import { hashPassword, normalizePhoneInput } from '../utils/authUtils';

const LS_KEYS = {
  USERS: 'goti_ride_users_v1',
  DRIVERS: 'goti_ride_drivers_v1',
  FARES_ZONES: 'goti_ride_fares_zones_v3',
  RIDES: 'goti_ride_rides_v1',
  WALLET_TOPUPS: 'goti_ride_wallet_topups_v1',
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
  return {
    ...raw,
    commissionRate:
      typeof raw.commissionRate === 'number' ? raw.commissionRate : DEFAULT_COMMISSION_RATE,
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
  return val.trim().slice(0, maxLen);
}

async function seedFirestoreIfEmpty() {
  if (!db) return;
  try {
    const [usersSnap, driversSnap, fzSnap, ridesSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), where('createdAt', '>', 0))),
      getDocs(query(collection(db, 'drivers'), where('createdAt', '>', 0))),
      getDoc(doc(db, 'fares_zones', 'default')),
      getDocs(query(collection(db, 'rides'), where('createdAt', '>', 0))),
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

    if (writes.length > 0) {
      await Promise.all(writes);
    }
  } catch (err) {
    console.warn('Firestore initial seed check error:', err);
  }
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
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('checking');
  const [connectionNote, setConnectionNote] = useState<string>('Checking connection...');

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
    };

    window.addEventListener(LOCAL_SYNC_EVENT, syncFromLocal);
    window.addEventListener('storage', syncFromLocal);

    async function init() {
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
              setUsers(sorted);
              writeLocal(LS_KEYS.USERS, sorted);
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
              setDrivers(sorted);
              writeLocal(LS_KEYS.DRIVERS, sorted);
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
    > & { recoveryAnswer?: string }
  ) {
    const existing = users.find((u) => u.id === id);
    if (!existing) return;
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
      status: patch.status !== undefined ? patch.status : existing.status,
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

  async function deleteUser(id: string) {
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

  async function createDriver(input: {
    name: string;
    phone: string;
    password: string;
    vehicleType: Driver['vehicleType'];
    vehicleNumber: string;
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
  }) {
    const now = Date.now();
    const cleanPhone = normalizePhoneInput(sanitizeStr(input.phone, 32));
    const hashedPassword = await hashPassword(sanitizeStr(input.password, 64));
    const cleanRecovery = sanitizeStr(input.recoveryAnswer || '', 64).toLowerCase();
    const recoveryPinHash = cleanRecovery ? await hashPassword(cleanRecovery) : '';
    const securityQuestion = sanitizeStr(input.securityQuestion || '', 160);

    const requiresManualApproval =
      faresZones.requireRiderApproval ?? DEFAULT_REQUIRE_RIDER_APPROVAL;
    const assignedStatus: Driver['status'] = input.status
      ? input.status
      : requiresManualApproval
        ? 'pending'
        : 'approved';
    const assignedOnline =
      assignedStatus === 'approved' ? Boolean(input.isOnline ?? false) : false;

    const assignedWallet =
      input.walletBalance !== undefined && Number.isFinite(Number(input.walletBalance))
        ? Math.max(-100000, Math.min(1000000, Math.round(Number(input.walletBalance))))
        : INITIAL_RIDER_WALLET_BALANCE;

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
      vehicleNumber: sanitizeStr(input.vehicleNumber, 64),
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
    > & { recoveryAnswer?: string }
  ) {
    const existing = drivers.find((d) => d.id === id);
    if (!existing) return;

    const minThreshold =
      faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;
    const targetWallet =
      patch.walletBalance !== undefined
        ? patch.walletBalance
        : getDriverWalletBalance(existing);
    const nextStatus = patch.status !== undefined ? patch.status : existing.status;

    // Only Approved riders with sufficient wallet balance can go online
    if (patch.isOnline === true && (nextStatus !== 'approved' || targetWallet < minThreshold)) {
      return;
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

  async function deleteDriver(id: string) {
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
      commissionRate?: number;
      minWalletThreshold?: number;
      adminBkashNumber?: string;
      adminNagadNumber?: string;
      requireRiderApproval?: boolean;
    }
  ) {
    const now = Date.now();
    const updated: FaresZonesConfig = {
      id: faresZones.id || 'default',
      zones: nextZones.slice(0, 100),
      fares: nextFares.slice(0, 5),
      commissionRate:
        settingsPatch?.commissionRate !== undefined
          ? Math.max(0, Math.min(50, Number(settingsPatch.commissionRate)))
          : faresZones.commissionRate ?? DEFAULT_COMMISSION_RATE,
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
    distanceKm: number;
    vehicleType: Ride['vehicleType'];
    fare: number;
    paymentMethod: Ride['paymentMethod'];
    transactionId?: string;
    isEmergency?: boolean;
  }) {
    const now = Date.now();
    const newRide: Ride = {
      id: generateSafeId('ride'),
      passengerId: input.passengerId,
      passengerName: sanitizeStr(input.passengerName, 100),
      passengerPhone: sanitizeStr(input.passengerPhone, 32),
      driverId: '',
      driverName: '',
      driverPhone: '',
      driverVehicleNumber: '',
      zone: sanitizeStr(input.zone, 64),
      pickup: sanitizeStr(input.pickup, 120),
      dropoff: sanitizeStr(input.dropoff, 120),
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

  async function acceptRide(rideId: string, driver: Driver) {
    if (driver.status !== 'approved') {
      throw new Error(
        'শুধুমাত্র অ্যাডমিন অনুমোদিত রাইডাররা রাইড গ্রহণ করতে পারবেন।'
      );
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

  async function updateRideStatus(rideId: string, status: RideStatus) {
    const existingRide = rides.find((r) => r.id === rideId);
    const now = Date.now();

    if (
      status === 'completed' &&
      existingRide &&
      existingRide.status !== 'completed' &&
      !existingRide.commissionDeducted
    ) {
      const rate = faresZones.commissionRate ?? DEFAULT_COMMISSION_RATE;
      const commissionAmount = calculateCommissionAmount(existingRide.fare, rate);
      const minThreshold =
        faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;

      const nextRides = rides.map((r) =>
        r.id === rideId
          ? {
              ...r,
              status: 'completed' as RideStatus,
              commissionRate: rate,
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

  async function submitWalletTopUp(input: {
    driver: Driver;
    method: WalletTopUpMethod;
    amount: number;
    transactionId: string;
    senderPhone?: string;
  }) {
    const cleanTrx = sanitizeStr(input.transactionId, 64);
    const cleanAmount = Math.round(Number(input.amount));
    if (cleanAmount < 10 || cleanAmount > 100000) {
      throw new Error('রিচার্জের পরিমাণ কমপক্ষে ৳১০ থেকে ৳১,০০,০০০ হতে হবে।');
    }
    if (cleanTrx.length < 3) {
      throw new Error('সঠিক Transaction ID (TrxID) লিখুন।');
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
    adminNote?: string
  ) {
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
    note?: string
  ) {
    const existing = rides.find((r) => r.id === rideId);
    if (!existing || existing.status !== 'completed') return;
    if (byRole === 'passenger' && existing.ratingByPassenger) return;
    if (byRole === 'driver' && existing.ratingByDriver) return;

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

  async function sendRideMessage(input: {
    rideId: string;
    senderRole: 'passenger' | 'driver';
    senderId: string;
    senderName: string;
    text: string;
  }) {
    const cleanText = sanitizeStr(input.text, 300);
    if (!cleanText) return;
    const now = Date.now();
    const msg: RideMessage = {
      id: generateSafeId('msg'),
      rideId: input.rideId,
      senderRole: input.senderRole,
      senderId: input.senderId,
      senderName: sanitizeStr(input.senderName, 100),
      text: cleanText,
      createdAt: now,
    };

    const key = `${LS_KEYS.MESSAGES_PREFIX}${input.rideId}`;
    const existingMsgs = readLocal<RideMessage[]>(key, []);
    const nextMsgs = [...existingMsgs, msg].sort((a, b) => a.createdAt - b.createdAt);
    writeLocal(key, nextMsgs);

    if (connectionMode === 'firestore' && db) {
      try {
        await setDoc(doc(db, 'rides', input.rideId, 'messages', msg.id), msg);
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `rides/${input.rideId}/messages/${msg.id}`
        );
      }
    }
  }

  async function resetDemoData() {
    setUsers(DEFAULT_USERS);
    setDrivers(DEFAULT_DRIVERS);
    setFaresZones(DEFAULT_FARES_ZONES);
    setRides(DEFAULT_RIDES);
    setWalletTopUps([]);
    writeLocal(LS_KEYS.USERS, DEFAULT_USERS);
    writeLocal(LS_KEYS.DRIVERS, DEFAULT_DRIVERS);
    writeLocal(LS_KEYS.FARES_ZONES, DEFAULT_FARES_ZONES);
    writeLocal(LS_KEYS.RIDES, DEFAULT_RIDES);
    writeLocal(LS_KEYS.WALLET_TOPUPS, []);

    if (connectionMode === 'firestore' && db) {
      try {
        await Promise.all([
          ...DEFAULT_USERS.map((u) => setDoc(doc(db!, 'users', u.id), u)),
          ...DEFAULT_DRIVERS.map((d) => setDoc(doc(db!, 'drivers', d.id), d)),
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
