import React, { useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  Ban,
  Car,
  Check,
  CheckCircle2,
  Coins,
  Database,
  Download,
  Edit3,
  Eye,
  FileJson,
  FileSpreadsheet,
  Lock,
  LogOut,
  MapPin,
  PackageCheck,
  PauseCircle,
  Percent,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Siren,
  Smartphone,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  AMBULANCE_CATEGORIES,
  calculateCommissionAmount,
  DEFAULT_ADMIN_BKASH,
  DEFAULT_ADMIN_NAGAD,
  DEFAULT_COMMISSION_RATE,
  DEFAULT_MIN_WALLET_THRESHOLD,
  DEFAULT_REQUIRE_RIDER_APPROVAL,
  getDriverWalletBalance,
  SECURITY_QUESTIONS,
  VEHICLE_TYPES,
} from '../data/seedData';
import { firebaseConfig } from '../firebase';
import {
  isHashedPassword,
  isValidMobilePhone,
  normalizePhoneInput,
} from '../utils/authUtils';
import {
  downloadCsvFile,
  downloadJsonFile,
  downloadPublicAsset,
  downloadTextFile,
} from '../utils/exportUtils';
import { generateAndDownloadAllFilesZip } from '../utils/zipExport';
import {
  ConnectionMode,
  Driver,
  DriverStatus,
  FaresZonesConfig,
  Ride,
  UpazilaName,
  User,
  VehicleFare,
  VehicleType,
  WalletTopUpRequest,
  Zone,
} from '../types';
import { AdminAddRiderModal } from './AdminAddRiderModal';
import { VehicleIcon } from './VehicleIcon';

interface AdminPortalProps {
  users: User[];
  drivers: Driver[];
  faresZones: FaresZonesConfig;
  rides: Ride[];
  walletTopUps: WalletTopUpRequest[];
  connectionMode: ConnectionMode;
  connectionNote: string;
  onCreateUser: (input: {
    name: string;
    phone: string;
    password: string;
    securityQuestion?: string;
    recoveryAnswer?: string;
  }) => Promise<User>;
  onUpdateUser: (
    id: string,
    patch: Partial<
      Pick<User, 'name' | 'phone' | 'password' | 'status' | 'securityQuestion' | 'recoveryPinHash'>
    > & { recoveryAnswer?: string }
  ) => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
  onCreateDriver: (input: {
    name: string;
    phone: string;
    password: string;
    vehicleType: VehicleType;
    vehicleNumber: string;
    vehicleModel?: string;
    licenseNumber?: string;
    seatCapacity?: string;
    ambulanceCategory?: string;
    hospitalName?: string;
    emergencyContactPhone?: string;
    status?: DriverStatus;
    isOnline?: boolean;
    walletBalance?: number;
    securityQuestion?: string;
    recoveryAnswer?: string;
  }) => Promise<Driver>;
  onUpdateDriver: (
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
  ) => Promise<void>;
  onDeleteDriver: (id: string) => Promise<void>;
  onSaveFaresZones: (
    zones: Zone[],
    fares: VehicleFare[],
    settingsPatch?: {
      commissionRate?: number;
      minWalletThreshold?: number;
      adminBkashNumber?: string;
      adminNagadNumber?: string;
      requireRiderApproval?: boolean;
    }
  ) => Promise<void>;
  onReviewWalletTopUp: (
    topupId: string,
    decision: 'approved' | 'rejected',
    adminNote?: string
  ) => Promise<void>;
  onResetDemoData: () => Promise<void>;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  users,
  drivers,
  faresZones,
  rides,
  walletTopUps,
  connectionMode,
  connectionNote,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onCreateDriver,
  onUpdateDriver,
  onDeleteDriver,
  onSaveFaresZones,
  onReviewWalletTopUp,
  onResetDemoData,
}) => {
  const [isAdminAuth, setIsAdminAuth] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [tab, setTab] = useState<
    'rides' | 'passengers' | 'drivers' | 'fares' | 'wallet' | 'zones' | 'publish'
  >('rides');
  const [rideFilter, setRideFilter] = useState<'all' | 'ongoing' | 'emergency' | 'completed' | 'cancelled'>('all');
  const [driverStatusFilter, setDriverStatusFilter] = useState<'all' | DriverStatus>('all');
  const [driverVehicleFilter, setDriverVehicleFilter] = useState<'all' | VehicleType>('all');
  const [selectedDriverDetailId, setSelectedDriverDetailId] = useState<string | null>(null);
  const [isAddRiderModalOpen, setIsAddRiderModalOpen] = useState(false);
  const [driverFormError, setDriverFormError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [exportNotice, setExportNotice] = useState('');
  const [zipProgress, setZipProgress] = useState<{ percent: number; stage: string } | null>(null);

  // Passenger Form State
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [userForm, setUserForm] = useState({ name: '', phone: '', password: '' });

  // Driver Form State
  const [editingDriverId, setEditingDriverId] = useState<string | null>(null);
  const [driverForm, setDriverForm] = useState<{
    name: string;
    phone: string;
    password: string;
    recoveryAnswer: string;
    vehicleType: VehicleType;
    vehicleNumber: string;
    vehicleModel: string;
    licenseNumber: string;
    seatCapacity: string;
    ambulanceCategory: string;
    hospitalName: string;
    emergencyContactPhone: string;
    walletBalance: string;
    status: 'approved' | 'pending';
  }>({
    name: '',
    phone: '',
    password: '',
    recoveryAnswer: '',
    vehicleType: 'মটরবাইক',
    vehicleNumber: '',
    vehicleModel: '',
    licenseNumber: '',
    seatCapacity: '4 জন · 4 Seats',
    ambulanceCategory: AMBULANCE_CATEGORIES[0],
    hospitalName: '',
    emergencyContactPhone: '',
    walletBalance: '0',
    status: 'approved',
  });

  // Fares Draft State
  const [faresDraft, setFaresDraft] = useState<VehicleFare[]>(faresZones.fares);
  const [faresSavedNotice, setFaresSavedNotice] = useState(false);

  // Commission & Wallet Settings Draft State
  const [commissionRateDraft, setCommissionRateDraft] = useState<number>(
    faresZones.commissionRate ?? DEFAULT_COMMISSION_RATE
  );
  const [minThresholdDraft, setMinThresholdDraft] = useState<number>(
    faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD
  );
  const [adminBkashDraft, setAdminBkashDraft] = useState<string>(
    faresZones.adminBkashNumber || DEFAULT_ADMIN_BKASH
  );
  const [adminNagadDraft, setAdminNagadDraft] = useState<string>(
    faresZones.adminNagadNumber || DEFAULT_ADMIN_NAGAD
  );
  const [walletSettingsSavedNotice, setWalletSettingsSavedNotice] = useState(false);
  const [topUpBusyId, setTopUpBusyId] = useState<string | null>(null);
  const [walletActionError, setWalletActionError] = useState('');

  // Keep faresDraft & wallet settings synced when external changes occur unless editing
  React.useEffect(() => {
    setFaresDraft(faresZones.fares);
    setCommissionRateDraft(faresZones.commissionRate ?? DEFAULT_COMMISSION_RATE);
    setMinThresholdDraft(faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD);
    setAdminBkashDraft(faresZones.adminBkashNumber || DEFAULT_ADMIN_BKASH);
    setAdminNagadDraft(faresZones.adminNagadNumber || DEFAULT_ADMIN_NAGAD);
  }, [faresZones]);

  // New Zone Form & Filter State
  const [newZoneBn, setNewZoneBn] = useState('');
  const [newZoneEn, setNewZoneEn] = useState('');
  const [newZoneUpazila, setNewZoneUpazila] = useState<UpazilaName>('নড়াইল সদর');
  const [newZonePointsInput, setNewZonePointsInput] = useState('');
  const [zoneUpazilaFilter, setZoneUpazilaFilter] = useState<'all' | UpazilaName>('all');
  const [zoneSearchQuery, setZoneSearchQuery] = useState('');

  const filteredZones = useMemo(() => {
    const q = zoneSearchQuery.trim().toLowerCase();
    return faresZones.zones.filter((z) => {
      if (zoneUpazilaFilter !== 'all' && (z.upazila || 'অন্যান্য') !== zoneUpazilaFilter) {
        return false;
      }
      if (!q) return true;
      return (
        z.nameBn.toLowerCase().includes(q) ||
        z.nameEn.toLowerCase().includes(q) ||
        (z.upazila || '').toLowerCase().includes(q) ||
        z.points.some((p) => p.nameBn.toLowerCase().includes(q) || p.nameEn.toLowerCase().includes(q))
      );
    });
  }, [faresZones.zones, zoneUpazilaFilter, zoneSearchQuery]);

  const stats = useMemo(() => {
    const commissionRate = faresZones.commissionRate ?? DEFAULT_COMMISSION_RATE;
    const minThreshold = faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;
    const activeList = rides.filter((r) =>
      ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
    );
    const activeEmergencyRides = activeList.filter(
      (r) => Boolean(r.isEmergency || r.vehicleType === 'এ্যাম্বুলেন্স')
    ).length;
    const completedRides = rides.filter((r) => r.status === 'completed');
    const revenue = completedRides.reduce((sum, r) => sum + r.fare, 0);
    const totalCommission = completedRides.reduce(
      (sum, r) =>
        sum +
        (typeof r.commissionAmount === 'number'
          ? r.commissionAmount
          : calculateCommissionAmount(r.fare, commissionRate)),
      0
    );
    const pendingTopUpsCount = walletTopUps.filter((t) => t.status === 'pending').length;
    const lowBalanceDrivers = drivers.filter(
      (d) => getDriverWalletBalance(d) < minThreshold
    ).length;
    return {
      totalPassengers: users.length,
      activeUsers: users.filter((u) => u.status === 'active').length,
      blockedUsers: users.filter((u) => u.status === 'blocked').length,
      totalDrivers: drivers.length,
      onlineDrivers: drivers.filter((d) => d.isOnline && d.status === 'approved').length,
      pendingDrivers: drivers.filter((d) => d.status === 'pending').length,
      approvedDrivers: drivers.filter((d) => d.status === 'approved').length,
      suspendedDrivers: drivers.filter((d) => d.status === 'suspended').length,
      blockedDrivers: drivers.filter((d) => d.status === 'blocked').length,
      activeRides: activeList.length,
      activeEmergencyRides,
      completedRides: completedRides.length,
      totalRevenue: revenue,
      totalCommission,
      commissionRate,
      minThreshold,
      pendingTopUpsCount,
      lowBalanceDrivers,
    };
  }, [users, drivers, rides, faresZones.commissionRate, faresZones.minWalletThreshold, walletTopUps]);

  const driverRatingMap = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const r of rides) {
      if (r.driverId && r.ratingByPassenger) {
        const cur = map.get(r.driverId) || { total: 0, count: 0 };
        map.set(r.driverId, { total: cur.total + r.ratingByPassenger, count: cur.count + 1 });
      }
    }
    return map;
  }, [rides]);

  const filteredDrivers = useMemo(() => {
    return drivers.filter((d) => {
      if (driverStatusFilter !== 'all' && d.status !== driverStatusFilter) return false;
      if (driverVehicleFilter !== 'all' && d.vehicleType !== driverVehicleFilter) return false;
      return true;
    });
  }, [drivers, driverStatusFilter, driverVehicleFilter]);

  const selectedDriverDetail = useMemo(
    () => (selectedDriverDetailId ? drivers.find((d) => d.id === selectedDriverDetailId) || null : null),
    [drivers, selectedDriverDetailId]
  );

  const requireRiderApproval =
    faresZones.requireRiderApproval ?? DEFAULT_REQUIRE_RIDER_APPROVAL;

  const filteredRides = useMemo(() => {
    return rides
      .filter((r) => {
        if (
          rideFilter === 'ongoing' &&
          !['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
        ) {
          return false;
        }
        if (
          rideFilter === 'emergency' &&
          !(r.isEmergency || r.vehicleType === 'এ্যাম্বুলেন্স')
        ) {
          return false;
        }
        if (rideFilter === 'completed' && r.status !== 'completed') return false;
        if (rideFilter === 'cancelled' && r.status !== 'cancelled') return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            r.passengerName.toLowerCase().includes(q) ||
            (r.driverName || '').toLowerCase().includes(q) ||
            r.zone.toLowerCase().includes(q) ||
            r.pickup.toLowerCase().includes(q) ||
            r.dropoff.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aActiveUrgent =
          ['searching', 'accepted', 'arrived', 'on_trip'].includes(a.status) &&
          Boolean(a.isEmergency || a.vehicleType === 'এ্যাম্বুলেন্স');
        const bActiveUrgent =
          ['searching', 'accepted', 'arrived', 'on_trip'].includes(b.status) &&
          Boolean(b.isEmergency || b.vehicleType === 'এ্যাম্বুলেন্স');
        if (aActiveUrgent !== bActiveUrgent) return Number(bActiveUrgent) - Number(aActiveUrgent);
        return b.createdAt - a.createdAt;
      });
  }, [rides, rideFilter, searchQuery]);

  function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    if (username.trim() === 'admin' && password === '1234') {
      setIsAdminAuth(true);
      setLoginError('');
    } else {
      setLoginError('ভুল অ্যাডমিন ইউজারনেম বা পাসওয়ার্ড (ডেমো: admin / 1234)');
    }
  }

  function handleDemoAdminLogin() {
    setUsername('admin');
    setPassword('1234');
    setIsAdminAuth(true);
    setLoginError('');
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    if (!userForm.name.trim() || !userForm.phone.trim()) return;
    if (editingUserId) {
      const patch: Partial<Pick<User, 'name' | 'phone' | 'password'>> = {
        name: userForm.name,
        phone: userForm.phone,
      };
      if (userForm.password.trim()) {
        patch.password = userForm.password;
      }
      await onUpdateUser(editingUserId, patch);
      setEditingUserId(null);
    } else {
      if (!userForm.password.trim()) return;
      await onCreateUser(userForm);
    }
    setUserForm({ name: '', phone: '', password: '' });
  }

  async function handleSaveDriver(e: React.FormEvent) {
    e.preventDefault();
    setDriverFormError('');

    const cleanName = driverForm.name.trim();
    const cleanPhone = normalizePhoneInput(driverForm.phone);
    const cleanPlate = driverForm.vehicleNumber.trim();
    const cleanModel = driverForm.vehicleModel.trim();
    const cleanLicense = driverForm.licenseNumber.trim();
    const cleanSeat = driverForm.seatCapacity.trim();
    const cleanAmbCat = driverForm.ambulanceCategory.trim();
    const cleanHospital = driverForm.hospitalName.trim();
    const cleanEmergencyPhone = normalizePhoneInput(driverForm.emergencyContactPhone);
    const cleanRecovery = driverForm.recoveryAnswer.trim();

    if (cleanName.length < 2) {
      setDriverFormError('রাইডারের সঠিক নাম লিখুন।');
      return;
    }
    if (!isValidMobilePhone(cleanPhone)) {
      setDriverFormError('সঠিক মোবাইল নম্বর দিন (যেমন: 01811223344)।');
      return;
    }
    if (cleanPlate.length < 2) {
      setDriverFormError('গাড়ির নম্বর প্লেট লিখুন।');
      return;
    }

    const isBike = driverForm.vehicleType === 'মটরবাইক';
    const isCar = driverForm.vehicleType === 'প্রাইভেট কার';
    const isAmbulance = driverForm.vehicleType === 'এ্যাম্বুলেন্স';

    if (isBike) {
      if (cleanModel.length < 2 || cleanLicense.length < 3) {
        setDriverFormError('মটরবাইকের মডেল ও ড্রাইভিং লাইসেন্স/আইডি নম্বর লিখুন।');
        return;
      }
    } else if (isCar) {
      if (cleanModel.length < 2 || cleanSeat.length < 1 || cleanLicense.length < 3) {
        setDriverFormError('প্রাইভেট কারের মডেল, আসন সংখ্যা ও লাইসেন্স/রেজিঃ নম্বর লিখুন।');
        return;
      }
    } else if (isAmbulance) {
      if (cleanAmbCat.length < 2 || cleanHospital.length < 2 || !isValidMobilePhone(cleanEmergencyPhone)) {
        setDriverFormError('এ্যাম্বুলেন্সের ধরন, হাসপাতাল/সার্ভিসের নাম এবং জরুরি যোগাযোগ নম্বর দিন।');
        return;
      }
    }

    const parsedWallet = Number(driverForm.walletBalance);
    if (!Number.isFinite(parsedWallet) || parsedWallet < -10000 || parsedWallet > 1000000) {
      setDriverFormError('সঠিক শুরুর ওয়ালেট ব্যালেন্স লিখুন।');
      return;
    }

    const vehicleExtras = {
      vehicleModel: isBike || isCar || cleanModel ? cleanModel : '',
      licenseNumber: cleanLicense,
      seatCapacity: isCar ? cleanSeat : '',
      ambulanceCategory: isAmbulance ? cleanAmbCat : '',
      hospitalName: isAmbulance ? cleanHospital : '',
      emergencyContactPhone: isAmbulance ? cleanEmergencyPhone : '',
    };

    if (editingDriverId) {
      const patch: Partial<
        Pick<
          Driver,
          | 'name'
          | 'phone'
          | 'password'
          | 'vehicleType'
          | 'vehicleNumber'
          | 'vehicleModel'
          | 'licenseNumber'
          | 'seatCapacity'
          | 'ambulanceCategory'
          | 'hospitalName'
          | 'emergencyContactPhone'
          | 'walletBalance'
        >
      > & { recoveryAnswer?: string; securityQuestion?: string } = {
        name: cleanName,
        phone: cleanPhone,
        vehicleType: driverForm.vehicleType,
        vehicleNumber: cleanPlate,
        walletBalance: Math.round(parsedWallet),
        ...vehicleExtras,
      };
      if (driverForm.password.trim()) {
        patch.password = driverForm.password.trim();
      }
      if (cleanRecovery.length >= 4) {
        patch.securityQuestion = SECURITY_QUESTIONS[0];
        patch.recoveryAnswer = cleanRecovery;
      }
      await onUpdateDriver(editingDriverId, patch);
      setEditingDriverId(null);
      showExportToast(`রাইডার "${cleanName}"-এর তথ্য আপডেট করা হয়েছে।`);
    } else {
      if (drivers.some((d) => normalizePhoneInput(d.phone) === cleanPhone)) {
        setDriverFormError('এই মোবাইল নম্বর দিয়ে ইতোমধ্যে একজন রাইডার নিবন্ধিত আছেন।');
        return;
      }
      if (driverForm.password.trim().length < 4) {
        setDriverFormError('প্রাথমিক পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
        return;
      }
      if (cleanRecovery.length < 4) {
        setDriverFormError('রিকভারি পিন কমপক্ষে ৪ অক্ষরের দিন (পাসওয়ার্ড রিসেটের জন্য)।');
        return;
      }
      const created = await onCreateDriver({
        name: cleanName,
        phone: cleanPhone,
        password: driverForm.password.trim(),
        vehicleType: driverForm.vehicleType,
        vehicleNumber: cleanPlate,
        ...vehicleExtras,
        status: driverForm.status,
        isOnline: false,
        walletBalance: Math.round(parsedWallet),
        securityQuestion: SECURITY_QUESTIONS[0],
        recoveryAnswer: cleanRecovery,
      });
      showExportToast(
        `নতুন রাইডার "${created.name}" (${created.vehicleType} · ${created.phone}) সফলভাবে যোগ হয়েছে!`
      );
    }
    setDriverForm({
      name: '',
      phone: '',
      password: '',
      recoveryAnswer: '',
      vehicleType: 'মটরবাইক',
      vehicleNumber: '',
      vehicleModel: '',
      licenseNumber: '',
      seatCapacity: '4 জন · 4 Seats',
      ambulanceCategory: AMBULANCE_CATEGORIES[0],
      hospitalName: '',
      emergencyContactPhone: '',
      walletBalance: '0',
      status: 'approved',
    });
  }

  async function handleToggleRequireApproval() {
    const nextValue = !requireRiderApproval;
    await onSaveFaresZones(faresZones.zones, faresZones.fares, {
      requireRiderApproval: nextValue,
    });
    showExportToast(
      nextValue
        ? 'নতুন রাইডারদের জন্য ম্যানুয়াল অ্যাডমিন অনুমোদন চালু করা হয়েছে।'
        : 'তাৎক্ষণিক রাইডার অনুমোদন (Auto-Approve) চালু করা হয়েছে।'
    );
  }

  async function handleSaveFares() {
    await onSaveFaresZones(faresZones.zones, faresDraft);
    setFaresSavedNotice(true);
    setTimeout(() => setFaresSavedNotice(false), 2500);
  }

  async function handleSaveWalletSettings(e: React.FormEvent) {
    e.preventDefault();
    setWalletActionError('');
    const safeRate = Math.min(50, Math.max(0, Number(commissionRateDraft) || 0));
    const safeThreshold = Math.min(0, Math.max(-2000, Number(minThresholdDraft) || 0));
    await onSaveFaresZones(faresZones.zones, faresZones.fares, {
      commissionRate: safeRate,
      minWalletThreshold: safeThreshold,
      adminBkashNumber: adminBkashDraft.trim() || DEFAULT_ADMIN_BKASH,
      adminNagadNumber: adminNagadDraft.trim() || DEFAULT_ADMIN_NAGAD,
    });
    setWalletSettingsSavedNotice(true);
    setTimeout(() => setWalletSettingsSavedNotice(false), 2500);
  }

  async function handleReviewTopUp(topupId: string, decision: 'approved' | 'rejected') {
    setWalletActionError('');
    setTopUpBusyId(topupId);
    try {
      await onReviewWalletTopUp(topupId, decision);
      showExportToast(
        decision === 'approved'
          ? 'টপ-আপ অনুমোদন করা হয়েছে ও রাইডার ওয়ালেটে টাকা যোগ হয়েছে।'
          : 'টপ-আপ রিকোয়েস্ট প্রত্যাখ্যান করা হয়েছে।'
      );
    } catch (err) {
      setWalletActionError(err instanceof Error ? err.message : 'অপারেশন সম্পন্ন করা যায়নি।');
    } finally {
      setTopUpBusyId(null);
    }
  }

  async function handleAddZone(e: React.FormEvent) {
    e.preventDefault();
    if (!newZoneBn.trim()) return;
    const rawPts = newZonePointsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const pointNames =
      rawPts.length >= 2 ? rawPts : [`${newZoneBn.trim()} বাজার`, `${newZoneBn.trim()} মোড়`, `${newZoneBn.trim()} স্টেশন`];

    const coords = [
      { x: 48, y: 48 },
      { x: 68, y: 36 },
      { x: 28, y: 62 },
      { x: 74, y: 70 },
      { x: 32, y: 28 },
    ];

    const newZone: Zone = {
      id: `zone_${Date.now()}`,
      nameBn: newZoneBn.trim(),
      nameEn: newZoneEn.trim() || newZoneBn.trim(),
      upazila: newZoneUpazila,
      active: true,
      points: pointNames.slice(0, 6).map((ptName, idx) => ({
        id: `pt_${Date.now()}_${idx}`,
        nameBn: ptName,
        nameEn: ptName,
        x: coords[idx % coords.length].x,
        y: coords[idx % coords.length].y,
      })),
    };

    await onSaveFaresZones([...faresZones.zones, newZone], faresZones.fares);
    setNewZoneBn('');
    setNewZoneEn('');
    setNewZonePointsInput('');
  }

  async function handleToggleZone(zoneId: string) {
    const nextZones = faresZones.zones.map((z) =>
      z.id === zoneId ? { ...z, active: !z.active } : z
    );
    await onSaveFaresZones(nextZones, faresZones.fares);
  }

  async function handleDeleteZone(zoneId: string) {
    if (faresZones.zones.length <= 1) return;
    const nextZones = faresZones.zones.filter((z) => z.id !== zoneId);
    await onSaveFaresZones(nextZones, faresZones.fares);
  }

  function showExportToast(msg: string) {
    setExportNotice(msg);
    setTimeout(() => setExportNotice(''), 3000);
  }

  function dateStamp() {
    return new Date().toISOString().slice(0, 10);
  }

  function handleDownloadPassengersCsv() {
    downloadCsvFile(
      `goti-ride-passengers-${dateStamp()}.csv`,
      ['ID', 'Name', 'Phone', 'PasswordStatus', 'Status', 'CreatedAt'],
      users.map((u) => [
        u.id,
        u.name,
        u.phone,
        isHashedPassword(u.password) ? 'Protected' : u.password,
        u.status,
        new Date(u.createdAt).toISOString(),
      ])
    );
    showExportToast('যাত্রী তালিকা CSV ডাউনলোড হয়েছে।');
  }

  function handleDownloadDriversCsv() {
    downloadCsvFile(
      `goti-ride-drivers-${dateStamp()}.csv`,
      [
        'ID',
        'Name',
        'Phone',
        'PasswordStatus',
        'VehicleType',
        'VehicleNumber',
        'VehicleModel',
        'LicenseNumber',
        'SeatCapacity',
        'AmbulanceCategory',
        'HospitalName',
        'EmergencyContactPhone',
        'Status',
        'IsOnline',
        'CreatedAt',
      ],
      drivers.map((d) => [
        d.id,
        d.name,
        d.phone,
        isHashedPassword(d.password) ? 'Protected' : d.password,
        d.vehicleType,
        d.vehicleNumber,
        d.vehicleModel || '',
        d.licenseNumber || '',
        d.seatCapacity || '',
        d.ambulanceCategory || '',
        d.hospitalName || '',
        d.emergencyContactPhone || '',
        d.status,
        d.isOnline,
        new Date(d.createdAt).toISOString(),
      ])
    );
    showExportToast('রাইডার তালিকা CSV ডাউনলোড হয়েছে।');
  }

  function handleDownloadRidesCsv(list: Ride[] = rides) {
    downloadCsvFile(
      `goti-ride-trips-${dateStamp()}.csv`,
      [
        'RideID',
        'Zone',
        'Pickup',
        'Dropoff',
        'DistanceKM',
        'VehicleType',
        'FareBDT',
        'PaymentMethod',
        'TransactionID',
        'Status',
        'PassengerName',
        'PassengerPhone',
        'DriverName',
        'DriverPhone',
        'DriverVehicleNumber',
        'CreatedAt',
      ],
      list.map((r) => [
        r.id,
        r.zone,
        r.pickup,
        r.dropoff,
        r.distanceKm,
        r.vehicleType,
        r.fare,
        r.paymentMethod,
        r.transactionId || '',
        r.status,
        r.passengerName,
        r.passengerPhone,
        r.driverName || '',
        r.driverPhone || '',
        r.driverVehicleNumber || '',
        new Date(r.createdAt).toISOString(),
      ])
    );
    showExportToast('রাইড রিপোর্ট CSV ডাউনলোড হয়েছে।');
  }

  function handleDownloadFullBackup() {
    downloadJsonFile(`goti-ride-full-backup-${dateStamp()}.json`, {
      exportedAt: new Date().toISOString(),
      appName: 'গতি রাইড (Goti Ride)',
      summary: stats,
      users,
      drivers,
      faresZones,
      rides,
      walletTopUps,
    });
    showExportToast('সম্পূর্ণ ডাটাবেস ব্যাকআপ JSON ডাউনলোড হয়েছে।');
  }

  async function handleDownloadAllFilesZip() {
    if (zipProgress) return;
    setZipProgress({ percent: 5, stage: 'প্রস্তুত করা হচ্ছে...' });
    try {
      const { fileCount, filename } = await generateAndDownloadAllFilesZip({
        users,
        drivers,
        rides,
        faresZones,
        onProgress: (percent, stage) => {
          setZipProgress({ percent, stage });
        },
      });
      showExportToast(`${filename} সফলভাবে তৈরি ও ডাউনলোড হয়েছে (${fileCount} টি ফাইল)।`);
    } catch (err) {
      showExportToast(
        err instanceof Error ? `ZIP তৈরি ব্যর্থ: ${err.message}` : 'ZIP ফাইল তৈরি করা যায়নি।'
      );
    } finally {
      setTimeout(() => setZipProgress(null), 1200);
    }
  }

  function handleDownloadPublishBundle() {
    downloadJsonFile(`goti-ride-publish-config-${dateStamp()}.json`, {
      appInfo: {
        name: 'Goti Ride',
        banglaName: 'গতি রাইড',
        shortName: 'Goti Ride',
        suggestedAndroidPackageId: 'com.gotiride.app',
        version: '1.0.0',
        themeColor: '#059669',
        backgroundColor: '#ffffff',
        display: 'standalone',
        liveUrl: typeof window !== 'undefined' ? window.location.origin : '',
      },
      firebase: {
        projectId: firebaseConfig?.projectId || '',
        authDomain: firebaseConfig?.authDomain || '',
        firestoreDatabaseId: firebaseConfig?.firestoreDatabaseId || '',
        storageBucket: firebaseConfig?.storageBucket || '',
        messagingSenderId: firebaseConfig?.messagingSenderId || '',
        appId: firebaseConfig?.appId || '',
        collections: ['users', 'drivers', 'fares_zones', 'rides'],
      },
      serviceZones: faresZones.zones,
      vehicleFares: faresZones.fares,
    });
    showExportToast('অ্যাপ পাবলিশ কনফিগ বান্ডেল ডাউনলোড হয়েছে।');
  }

  function handleDownloadAssetLinks() {
    const assetLinks = [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'com.gotiride.app',
          sha256_cert_fingerprints: ['REPLACE_WITH_YOUR_PLAY_STORE_SHA256_FINGERPRINT'],
        },
      },
    ];
    downloadTextFile(
      'assetlinks.json',
      JSON.stringify(assetLinks, null, 2),
      'application/json;charset=utf-8'
    );
    showExportToast('Android TWA assetlinks.json টেমপ্লেট ডাউনলোড হয়েছে।');
  }

  async function handleDownloadAsset(urlPath: string, filename: string) {
    try {
      await downloadPublicAsset(urlPath, filename);
      showExportToast(`${filename} ডাউনলোড হয়েছে।`);
    } catch {
      if (filename === 'manifest.json') {
        downloadJsonFile('manifest.json', {
          id: '/',
          name: 'Goti Ride',
          short_name: 'Goti Ride',
          description: 'গতি রাইড (Goti Ride) — স্মার্ট রাইড শেয়ারিং অ্যাপ',
          theme_color: '#059669',
          background_color: '#ffffff',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        });
        showExportToast('manifest.json ডাউনলোড হয়েছে।');
      }
    }
  }

  // --- Admin Login Gate ---
  if (!isAdminAuth) {
    return (
      <div className="max-w-md mx-auto my-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">অ্যাডমিন প্যানেল · Admin</h2>
            <p className="text-xs text-slate-500">গতি রাইড সেন্ট্রাল কন্ট্রোল</p>
          </div>
        </div>

        <form onSubmit={handleAdminLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              অ্যাডমিন আইডি · Username
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              পাসওয়ার্ড · Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="1234"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {loginError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {loginError}
            </div>
          )}

          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            লগইন করুন · Sign In
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={handleDemoAdminLogin}
            className="w-full h-11 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs transition-colors cursor-pointer"
          >
            ডেমো অ্যাডমিন লগইন · Demo Admin Login (admin / 1234)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Admin Header + Firestore Connection Status */}
      <header className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            গতি রাইড · অ্যাডমিন ড্যাশবোর্ড
          </h2>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                connectionMode === 'firestore'
                  ? 'text-emerald-700'
                  : connectionMode === 'checking'
                    ? 'text-amber-700'
                    : 'text-slate-600'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              {connectionMode === 'firestore'
                ? 'Firebase Firestore: Live Sync'
                : connectionMode === 'checking'
                  ? 'Firestore: Connecting...'
                  : 'LocalStorage Fallback Mode'}
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-500 font-mono-nums">{connectionNote}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsAddRiderModalOpen(true)}
            className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ Add New Rider</span>
          </button>

          <button
            type="button"
            disabled={Boolean(zipProgress)}
            onClick={handleDownloadAllFilesZip}
            className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>
              {zipProgress
                ? `ZIP (${zipProgress.percent}%)`
                : 'Download All Files (.ZIP)'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadFullBackup}
            className="h-9 px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            সব ব্যাকআপ (JSON)
          </button>

          <button
            type="button"
            onClick={onResetDemoData}
            className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            ডেমো রিসেট
          </button>

          <button
            type="button"
            onClick={() => setIsAdminAuth(false)}
            className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            লগআউট
          </button>
        </div>
      </header>

      {/* ZIP Generation Progress Bar */}
      {zipProgress && (
        <div className="px-5 py-3 bg-emerald-50 border-b border-emerald-200 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span>{zipProgress.stage}</span>
            <span className="font-mono-nums">{zipProgress.percent}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-emerald-200/70 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-200"
              style={{ width: `${zipProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {/* Dashboard KPI Strip (Live Summary) */}
      <section className="p-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 border-b border-slate-200 bg-white">
        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
          <div className="text-[11px] font-medium text-slate-500">নিবন্ধিত যাত্রী · Passengers</div>
          <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
            {stats.totalPassengers}
          </div>
          <div className="text-[10px] text-slate-500 font-mono-nums mt-0.5">
            সক্রিয়: {stats.activeUsers} · ব্লক: {stats.blockedUsers}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
          <div className="text-[11px] font-medium text-slate-500">নিবন্ধিত রাইডার · Riders</div>
          <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
            {stats.totalDrivers}
          </div>
          <div className="text-[10px] text-slate-500 font-mono-nums mt-0.5">
            অনলাইন: {stats.onlineDrivers} · অপেক্ষমাণ: {stats.pendingDrivers} · স্থগিত: {stats.suspendedDrivers}
          </div>
        </div>
        <div
          className={`p-3.5 rounded-xl border ${
            stats.activeEmergencyRides > 0
              ? 'border-rose-300 bg-rose-50/70'
              : 'border-emerald-200 bg-emerald-50/60'
          }`}
        >
          <div
            className={`text-[11px] font-medium ${
              stats.activeEmergencyRides > 0 ? 'text-rose-800' : 'text-emerald-700'
            }`}
          >
            চলমান রাইড · Active Rides
          </div>
          <div
            className={`text-2xl font-bold font-mono-nums mt-1 ${
              stats.activeEmergencyRides > 0 ? 'text-rose-900' : 'text-emerald-800'
            }`}
          >
            {stats.activeRides}
          </div>
          <div className="text-[10px] font-semibold mt-0.5 text-rose-700">
            {stats.activeEmergencyRides > 0
              ? `জরুরি এ্যাম্বুলেন্স: ${stats.activeEmergencyRides} টি`
              : 'স্বাভাবিক অবস্থা'}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
          <div className="text-[11px] font-medium text-slate-500">সম্পন্ন রাইড · Completed</div>
          <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
            {stats.completedRides}
          </div>
          <div className="text-[10px] text-slate-500 font-mono-nums mt-0.5">
            মোট বুকিং: {rides.length}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60">
          <div className="text-[11px] font-medium text-emerald-700">মোট আয় · Revenue</div>
          <div className="text-2xl font-bold font-mono-nums text-emerald-800 mt-1">
            ৳{stats.totalRevenue}
          </div>
          <div className="text-[10px] text-emerald-700 font-mono-nums mt-0.5">
            জোন: {faresZones.zones.filter((z) => z.active).length} সক্রিয়
          </div>
        </div>
        <button
          type="button"
          onClick={() => setTab('wallet')}
          className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 text-left hover:bg-amber-50 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-amber-800">
            প্ল্যাটফর্ম কমিশন · Commission
          </div>
          <div className="text-2xl font-bold font-mono-nums text-amber-900 mt-1">
            ৳{stats.totalCommission}
          </div>
          <div className="text-[10px] text-amber-800 font-mono-nums mt-0.5 font-semibold">
            হার: {stats.commissionRate}% · টপ-আপ: {stats.pendingTopUpsCount}
          </div>
        </button>
      </section>

      {/* Admin Sub-Navigation Tabs */}
      <nav className="px-5 py-2.5 border-b border-slate-200 flex gap-1.5 overflow-x-auto no-scrollbar bg-slate-50/50">
        {(
          [
            { id: 'rides', label: 'লাইভ মনিটর · Rides', icon: Activity },
            { id: 'passengers', label: 'যাত্রী · Passengers', icon: Users },
            {
              id: 'drivers',
              label:
                stats.pendingDrivers > 0
                  ? `রাইডার · Drivers (${stats.pendingDrivers} অপেক্ষমাণ)`
                  : 'রাইডার · Drivers',
              icon: Car,
            },
            { id: 'fares', label: 'গাড়ি ও ভাড়া · Fares', icon: CheckCircle2 },
            {
              id: 'wallet',
              label:
                stats.pendingTopUpsCount > 0
                  ? `ওয়ালেট ও কমিশন (${stats.pendingTopUpsCount})`
                  : 'ওয়ালেট ও কমিশন · Wallet',
              icon: Wallet,
            },
            { id: 'zones', label: `সার্ভিস জোন (${faresZones.zones.length}) · Zones`, icon: MapPin },
            { id: 'publish', label: 'ডাউনলোড ও পাবলিশ · Export & Publish', icon: Rocket },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : (item.id === 'wallet' && stats.pendingTopUpsCount > 0) ||
                      (item.id === 'drivers' && stats.pendingDrivers > 0)
                    ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                    : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {exportNotice && (
        <div className="mx-5 mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          {exportNotice}
        </div>
      )}

      {/* Tab Content */}
      <div className="p-5">
        {/* 1. ALL RIDES MONITOR */}
        {tab === 'rides' && (
          <div className="space-y-4">
            {stats.activeEmergencyRides > 0 && (
              <div className="p-3.5 rounded-2xl bg-rose-600 text-white flex flex-wrap items-center justify-between gap-2 text-xs font-bold shadow-xs">
                <div className="flex items-center gap-2">
                  <Siren className="w-4 h-4 animate-pulse shrink-0" />
                  <span>
                    সতর্কতা: বর্তমানে {stats.activeEmergencyRides} টি জরুরি এ্যাম্বুলেন্স অনুরোধ চলমান রয়েছে!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setRideFilter('emergency')}
                  className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-bold cursor-pointer"
                >
                  জরুরি রাইড দেখুন
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'সব' },
                    { id: 'ongoing', label: 'চলমান' },
                    { id: 'emergency', label: 'জরুরি এ্যাম্বুলেন্স' },
                    { id: 'completed', label: 'সম্পন্ন' },
                    { id: 'cancelled', label: 'বাতিল' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRideFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      rideFilter === f.id
                        ? f.id === 'emergency'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="যাত্রী, রাইডার বা জোন খুঁজুন..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadRidesCsv(filteredRides)}
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadJsonFile(`goti-ride-trips-${dateStamp()}.json`, filteredRides);
                    showExportToast('রাইড ডেটা JSON ডাউনলোড হয়েছে।');
                  }}
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                  JSON
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-3.5 font-semibold">যাত্রী · Passenger</th>
                    <th className="py-3 px-3.5 font-semibold">রুট · Route</th>
                    <th className="py-3 px-3.5 font-semibold">গাড়ি · Vehicle</th>
                    <th className="py-3 px-3.5 font-semibold">রাইডার · Driver</th>
                    <th className="py-3 px-3.5 font-semibold text-right">ভাড়া · Fare</th>
                    <th className="py-3 px-3.5 font-semibold">অবস্থা · Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRides.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        কোনো রাইড পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    filteredRides.map((r) => {
                      const isUrgent = Boolean(
                        r.isEmergency || r.vehicleType === 'এ্যাম্বুলেন্স'
                      );
                      const isActiveUrgent =
                        isUrgent &&
                        ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status);
                      return (
                        <tr
                          key={r.id}
                          className={
                            isActiveUrgent
                              ? 'bg-rose-50/70 hover:bg-rose-50'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="py-3 px-3.5">
                            <div className="font-semibold text-slate-900">{r.passengerName}</div>
                            <div className="text-[11px] text-slate-500 font-mono-nums">
                              {r.passengerPhone}
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="font-medium text-slate-800">
                              {r.pickup} → {r.dropoff}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono-nums">
                              {r.zone} · {r.distanceKm.toFixed(1)} km
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="font-semibold text-slate-800 flex items-center gap-1">
                              <span>{r.vehicleType}</span>
                              {isUrgent && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                  <Siren className="w-3 h-3" /> জরুরি
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {r.paymentMethod}
                              {r.transactionId ? ` · ${r.transactionId}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            {r.driverName ? (
                              <>
                                <div className="font-medium text-slate-800">{r.driverName}</div>
                                <div className="text-[11px] text-slate-500 font-mono-nums">
                                  {r.driverVehicleNumber}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-400">অপেক্ষমাণ...</span>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-right font-mono-nums">
                            <div className="font-bold text-emerald-700">৳{r.fare}</div>
                            {r.status === 'completed' && (
                              <div className="text-[10px] text-amber-700 font-semibold">
                                কমিশন: ৳
                                {typeof r.commissionAmount === 'number'
                                  ? r.commissionAmount
                                  : calculateCommissionAmount(r.fare, stats.commissionRate)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3.5">
                            <span
                              className={`text-xs font-semibold ${
                                r.status === 'completed'
                                  ? 'text-emerald-700'
                                  : r.status === 'cancelled'
                                    ? 'text-rose-600'
                                    : isActiveUrgent
                                      ? 'text-rose-700 font-bold'
                                      : 'text-amber-700'
                              }`}
                            >
                              {r.status}
                            </span>
                            {r.ratingByPassenger && (
                              <div className="inline-flex items-center gap-0.5 text-[10px] text-amber-600 font-bold ml-1.5">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                {r.ratingByPassenger}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 2. PASSENGER MANAGEMENT */}
        {tab === 'passengers' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleSaveUser}
              className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 h-fit"
            >
              <h3 className="text-sm font-bold text-slate-900">
                {editingUserId ? 'যাত্রী তথ্য সম্পাদনা · Edit User' : 'নতুন যাত্রী যোগ · Add Passenger'}
              </h3>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  নাম · Name
                </label>
                <input
                  type="text"
                  required
                  value={userForm.name}
                  onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                  placeholder="রহিম উদ্দিন"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ফোন / ইউজার আইডি · Phone / User ID
                </label>
                <input
                  type="text"
                  required
                  value={userForm.phone}
                  onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                  placeholder="017XXXXXXXX"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {editingUserId ? 'নতুন পাসওয়ার্ড (ঐচ্ছিক)' : 'পাসওয়ার্ড · Password'}
                </label>
                <input
                  type="text"
                  required={!editingUserId}
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  placeholder={editingUserId ? 'অপরিবর্তিত রাখতে ফাঁকা রাখুন' : '1234'}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {editingUserId ? 'আপডেট করুন' : 'যাত্রী যোগ করুন'}
                </button>
                {editingUserId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUserId(null);
                      setUserForm({ name: '', phone: '', password: '' });
                    }}
                    className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold cursor-pointer"
                  >
                    বাতিল
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-2 space-y-3 h-fit">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  নিবন্ধিত যাত্রী ({users.length})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadPassengersCsv}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    CSV ডাউনলোড
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadJsonFile(`goti-ride-passengers-${dateStamp()}.json`, users);
                      showExportToast('যাত্রী তালিকা JSON ডাউনলোড হয়েছে।');
                    }}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                    JSON
                  </button>
                </div>
              </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-3.5 font-semibold">নাম · Name</th>
                    <th className="py-3 px-3.5 font-semibold">ফোন / আইডি</th>
                    <th className="py-3 px-3.5 font-semibold">পাসওয়ার্ড</th>
                    <th className="py-3 px-3.5 font-semibold">অবস্থা</th>
                    <th className="py-3 px-3.5 font-semibold text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3.5 font-semibold text-slate-900">{u.name}</td>
                      <td className="py-3 px-3.5 font-mono-nums text-slate-700">{u.phone}</td>
                      <td className="py-3 px-3.5 font-mono-nums text-slate-500">
                        {isHashedPassword(u.password) ? 'সুরক্ষিত (Protected)' : u.password}
                      </td>
                      <td className="py-3 px-3.5">
                        <span
                          className={`font-semibold ${
                            u.status === 'active' ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {u.status === 'active' ? 'সক্রিয়' : 'ব্লকড'}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUserId(u.id);
                              setUserForm({
                                name: u.name,
                                phone: u.phone,
                                password: isHashedPassword(u.password) ? '' : u.password,
                              });
                            }}
                            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title="সম্পাদনা"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateUser(u.id, {
                                status: u.status === 'active' ? 'blocked' : 'active',
                              })
                            }
                            className={`p-2 rounded-lg cursor-pointer ${
                              u.status === 'active'
                                ? 'text-amber-600 hover:bg-amber-50'
                                : 'text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={u.status === 'active' ? 'ব্লক করুন' : 'আনব্লক করুন'}
                          >
                            {u.status === 'active' ? (
                              <Ban className="w-3.5 h-3.5" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteUser(u.id)}
                            className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </div>
          </div>
        )}

        {/* 3. DRIVER MANAGEMENT */}
        {tab === 'drivers' && (
          <div className="space-y-5">
            {/* Admin Approval Setting Banner + Quick + Add New Rider Button */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    নতুন রাইডার অ্যাডমিন অনুমোদন ব্যবস্থা · Require Manual Rider Approval
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {requireRiderApproval
                    ? 'চালু (ডিফল্ট): নতুন রাইডার সাইন-আপ করলে "Pending Approval" হিসেবে থাকবে; আপনি Approve না করা পর্যন্ত অনলাইন হতে পারবে না।'
                    : 'বন্ধ: নতুন রাইডার সাইন-আপ করার সাথে সাথে স্বয়ংক্রিয়ভাবে Approved হয়ে যাবে।'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAddRiderModalOpen(true)}
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>+ নতুন রাইডার যোগ · + Add New Rider</span>
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={requireRiderApproval}
                  onClick={handleToggleRequireApproval}
                  className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0 border ${
                    requireRiderApproval
                      ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <span>{requireRiderApproval ? 'ম্যানুয়াল অনুমোদন: চালু (ON)' : 'স্বয়ংক্রিয় অনুমোদন (OFF)'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={handleSaveDriver}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 h-fit"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  {editingDriverId ? 'রাইডার সম্পাদনা · Edit Driver' : '+ নতুন রাইডার যোগ · Add Rider'}
                </h3>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    পূর্ণ নাম · Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={driverForm.name}
                    onChange={(e) => setDriverForm({ ...driverForm, name: e.target.value })}
                    placeholder="আলী হোসেন"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    ফোন নম্বর · Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={driverForm.phone}
                    onChange={(e) => setDriverForm({ ...driverForm, phone: e.target.value })}
                    placeholder="018XXXXXXXX"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {editingDriverId ? 'নতুন পাসওয়ার্ড (ঐচ্ছিক)' : 'পাসওয়ার্ড · Password *'}
                    </label>
                    <input
                      type="text"
                      required={!editingDriverId}
                      value={driverForm.password}
                      onChange={(e) => setDriverForm({ ...driverForm, password: e.target.value })}
                      placeholder={editingDriverId ? 'ফাঁকা রাখলে আগেরটি থাকবে' : '1234'}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {editingDriverId ? 'নতুন রিকভারি পিন' : 'রিকভারি পিন · PIN *'}
                    </label>
                    <input
                      type="text"
                      required={!editingDriverId}
                      value={driverForm.recoveryAnswer}
                      onChange={(e) =>
                        setDriverForm({ ...driverForm, recoveryAnswer: e.target.value })
                      }
                      placeholder={editingDriverId ? 'ঐচ্ছিক' : '1234'}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    গাড়ির ধরন · Vehicle Type *
                  </label>
                  <select
                    value={driverForm.vehicleType}
                    onChange={(e) =>
                      setDriverForm({ ...driverForm, vehicleType: e.target.value as VehicleType })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium"
                  >
                    {VEHICLE_TYPES.map((vt) => (
                      <option key={vt} value={vt}>
                        {vt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    নম্বর প্লেট / গাড়ি নম্বর · Number Plate
                  </label>
                  <input
                    type="text"
                    required
                    value={driverForm.vehicleNumber}
                    onChange={(e) =>
                      setDriverForm({ ...driverForm, vehicleNumber: e.target.value })
                    }
                    placeholder="নড়াইল-ল-১২-০০০০"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>

                {(driverForm.vehicleType === 'মটরবাইক' ||
                  driverForm.vehicleType === 'প্রাইভেট কার') && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      মডেল ও ব্র্যান্ড · Model / Brand *
                    </label>
                    <input
                      type="text"
                      required
                      value={driverForm.vehicleModel}
                      onChange={(e) =>
                        setDriverForm({ ...driverForm, vehicleModel: e.target.value })
                      }
                      placeholder={
                        driverForm.vehicleType === 'মটরবাইক'
                          ? 'যেমন: Bajaj Pulsar 150'
                          : 'যেমন: Toyota Corolla Axio'
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                )}

                {driverForm.vehicleType === 'প্রাইভেট কার' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      আসন সংখ্যা · Seat Capacity *
                    </label>
                    <input
                      type="text"
                      required
                      value={driverForm.seatCapacity}
                      onChange={(e) =>
                        setDriverForm({ ...driverForm, seatCapacity: e.target.value })
                      }
                      placeholder="যেমন: 4 জন · 4 Seats"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                )}

                {driverForm.vehicleType === 'এ্যাম্বুলেন্স' ? (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        এ্যাম্বুলেন্স ক্যাটাগরি · Category *
                      </label>
                      <select
                        value={driverForm.ambulanceCategory}
                        onChange={(e) =>
                          setDriverForm({ ...driverForm, ambulanceCategory: e.target.value })
                        }
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                      >
                        {AMBULANCE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        সংশ্লিষ্ট হাসপাতাল / সার্ভিস · Hospital / Clinic *
                      </label>
                      <input
                        type="text"
                        required
                        value={driverForm.hospitalName}
                        onChange={(e) =>
                          setDriverForm({ ...driverForm, hospitalName: e.target.value })
                        }
                        placeholder="নড়াইল সদর হাসপাতাল এ্যাম্বুলেন্স"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        জরুরি যোগাযোগ নম্বর · Emergency Contact *
                      </label>
                      <input
                        type="tel"
                        required
                        value={driverForm.emergencyContactPhone}
                        onChange={(e) =>
                          setDriverForm({
                            ...driverForm,
                            emergencyContactPhone: e.target.value,
                          })
                        }
                        placeholder="017XXXXXXXX"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {driverForm.vehicleType === 'মটরবাইক' ||
                      driverForm.vehicleType === 'প্রাইভেট কার'
                        ? 'ড্রাইভিং লাইসেন্স / রেজিঃ বা রাইডার আইডি · License / ID *'
                        : 'ড্রাইভিং লাইসেন্স / রাইডার আইডি (ঐচ্ছিক)'}
                    </label>
                    <input
                      type="text"
                      required={
                        driverForm.vehicleType === 'মটরবাইক' ||
                        driverForm.vehicleType === 'প্রাইভেট কার'
                      }
                      value={driverForm.licenseNumber}
                      onChange={(e) =>
                        setDriverForm({ ...driverForm, licenseNumber: e.target.value })
                      }
                      placeholder="DL-NR-2026-0000"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      ওয়ালেট ব্যালেন্স (৳) · Wallet
                    </label>
                    <input
                      type="number"
                      min={-10000}
                      max={1000000}
                      value={driverForm.walletBalance}
                      onChange={(e) =>
                        setDriverForm({ ...driverForm, walletBalance: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                    />
                  </div>
                  {!editingDriverId && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        অ্যাকাউন্ট স্ট্যাটাস · Status
                      </label>
                      <select
                        value={driverForm.status}
                        onChange={(e) =>
                          setDriverForm({
                            ...driverForm,
                            status: e.target.value as 'approved' | 'pending',
                          })
                        }
                        className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                      >
                        <option value="approved">Approved</option>
                        <option value="pending">Pending Approval</option>
                      </select>
                    </div>
                  )}
                </div>

                {driverFormError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
                    {driverFormError}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    {editingDriverId ? 'আপডেট করুন' : 'রাইডার যোগ করুন'}
                  </button>
                  {editingDriverId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDriverId(null);
                        setDriverFormError('');
                        setDriverForm({
                          name: '',
                          phone: '',
                          password: '',
                          recoveryAnswer: '',
                          vehicleType: 'মটরবাইক',
                          vehicleNumber: '',
                          vehicleModel: '',
                          licenseNumber: '',
                          seatCapacity: '4 জন · 4 Seats',
                          ambulanceCategory: AMBULANCE_CATEGORIES[0],
                          hospitalName: '',
                          emergencyContactPhone: '',
                          walletBalance: '0',
                          status: 'approved',
                        });
                      }}
                      className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold cursor-pointer"
                    >
                      বাতিল
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-2 space-y-3 h-fit">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    {(
                      [
                        { id: 'all', label: `সব (${drivers.length})` },
                        { id: 'pending', label: `অপেক্ষমাণ · Pending (${stats.pendingDrivers})` },
                        { id: 'approved', label: `অনুমোদিত (${stats.approvedDrivers})` },
                        { id: 'suspended', label: `স্থগিত (${stats.suspendedDrivers})` },
                        { id: 'blocked', label: `ব্লকড (${stats.blockedDrivers})` },
                      ] as const
                    ).map((sf) => (
                      <button
                        key={sf.id}
                        type="button"
                        onClick={() => setDriverStatusFilter(sf.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          driverStatusFilter === sf.id
                            ? sf.id === 'pending' && stats.pendingDrivers > 0
                              ? 'bg-amber-600 text-white shadow-xs'
                              : 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {sf.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadDriversCsv}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      CSV ডাউনলোড
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadJsonFile(`goti-ride-drivers-${dateStamp()}.json`, drivers);
                        showExportToast('রাইডার তালিকা JSON ডাউনলোড হয়েছে।');
                      }}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                      JSON
                    </button>
                  </div>
                </div>

                {/* Vehicle Type Filter Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 mr-1">
                    গাড়ির ধরন:
                  </span>
                  {(
                    [
                      { id: 'all', label: `সব গাড়ি (${drivers.length})` },
                      {
                        id: 'মটরবাইক',
                        label: `মটরবাইক / Bike (${drivers.filter((d) => d.vehicleType === 'মটরবাইক').length})`,
                      },
                      {
                        id: 'প্রাইভেট কার',
                        label: `প্রাইভেট কার / Car (${drivers.filter((d) => d.vehicleType === 'প্রাইভেট কার').length})`,
                      },
                      {
                        id: 'এ্যাম্বুলেন্স',
                        label: `এ্যাম্বুলেন্স / Ambulance (${drivers.filter((d) => d.vehicleType === 'এ্যাম্বুলেন্স').length})`,
                      },
                      {
                        id: 'ভ্যান',
                        label: `ভ্যান (${drivers.filter((d) => d.vehicleType === 'ভ্যান').length})`,
                      },
                      {
                        id: 'ইজিবাইক',
                        label: `ইজিবাইক (${drivers.filter((d) => d.vehicleType === 'ইজিবাইক').length})`,
                      },
                    ] as const
                  ).map((vf) => (
                    <button
                      key={vf.id}
                      type="button"
                      onClick={() => setDriverVehicleFilter(vf.id)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                        driverVehicleFilter === vf.id
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {vf.label}
                    </button>
                  ))}
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="py-3 px-3.5 font-semibold">রাইডার · Driver</th>
                        <th className="py-3 px-3.5 font-semibold">গাড়ি ও তথ্য · Vehicle</th>
                        <th className="py-3 px-3.5 font-semibold">অবস্থা · Status</th>
                        <th className="py-3 px-3.5 font-semibold text-right">অ্যাকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDrivers.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-slate-500">
                            এই ফিল্টারে কোনো রাইডার পাওয়া যায়নি।
                          </td>
                        </tr>
                      ) : (
                        filteredDrivers.map((d) => {
                          const rInfo = driverRatingMap.get(d.id);
                          const avgRating = rInfo ? (rInfo.total / rInfo.count).toFixed(1) : null;
                          return (
                            <tr
                              key={d.id}
                              className={
                                d.status === 'pending'
                                  ? 'bg-amber-50/40 hover:bg-amber-50/70'
                                  : 'hover:bg-slate-50/70'
                              }
                            >
                              <td className="py-3 px-3.5">
                                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                                  <span>{d.name}</span>
                                  {avgRating && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                                      <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                      {avgRating}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono-nums">
                                  {d.phone}
                                </div>
                              </td>
                              <td className="py-3 px-3.5">
                                <div className="font-semibold text-slate-800">{d.vehicleType}</div>
                                <div className="text-[11px] text-slate-600 font-mono-nums">
                                  {d.vehicleNumber}
                                </div>
                                {(d.vehicleModel || d.ambulanceCategory) && (
                                  <div className="text-[10px] text-slate-500 truncate max-w-[180px]">
                                    {d.vehicleModel || d.ambulanceCategory}
                                    {d.hospitalName ? ` · ${d.hospitalName}` : ''}
                                  </div>
                                )}
                                {(d.licenseNumber || d.seatCapacity) && (
                                  <div className="text-[10px] text-slate-400 font-mono-nums truncate max-w-[180px]">
                                    {d.licenseNumber ? `ID/DL: ${d.licenseNumber}` : ''}
                                    {d.licenseNumber && d.seatCapacity ? ' · ' : ''}
                                    {d.seatCapacity || ''}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3.5">
                                <div
                                  className={`font-semibold ${
                                    d.status === 'approved'
                                      ? 'text-emerald-700'
                                      : d.status === 'suspended'
                                        ? 'text-amber-600'
                                        : d.status === 'pending'
                                          ? 'text-amber-700'
                                          : 'text-rose-600'
                                  }`}
                                >
                                  {d.status === 'approved'
                                    ? 'অনুমোদিত · Approved'
                                    : d.status === 'suspended'
                                      ? 'স্থগিত · Suspended'
                                      : d.status === 'pending'
                                        ? 'অপেক্ষমাণ · Pending'
                                        : 'ব্লকড · Blocked'}
                                </div>
                                <div className="text-[11px] text-slate-400 font-mono-nums">
                                  {d.isOnline && d.status === 'approved' ? 'অনলাইন' : 'অফলাইন'} · ওয়ালেট: ৳
                                  {getDriverWalletBalance(d)}
                                </div>
                              </td>
                              <td className="py-3 px-3.5 text-right">
                                <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedDriverDetailId(d.id)}
                                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    title="পূর্ণ তথ্য দেখুন · View Full Details"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>বিস্তারিত</span>
                                  </button>
                                  {d.status !== 'approved' && (
                                    <button
                                      type="button"
                                      onClick={() => onUpdateDriver(d.id, { status: 'approved' })}
                                      className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      title="অনুমোদন দিন · Approve"
                                    >
                                      <UserCheck className="w-3 h-3" />
                                      <span>Approve</span>
                                    </button>
                                  )}
                                  {d.status !== 'suspended' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateDriver(d.id, { status: 'suspended', isOnline: false })
                                      }
                                      className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      title="সাময়িক স্থগিত · Suspend"
                                    >
                                      <PauseCircle className="w-3 h-3" />
                                      <span>Suspend</span>
                                    </button>
                                  )}
                                  {d.status !== 'blocked' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateDriver(d.id, { status: 'blocked', isOnline: false })
                                      }
                                      className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      title="ব্লক করুন · Block"
                                    >
                                      <Ban className="w-3 h-3" />
                                      <span>Block</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingDriverId(d.id);
                                      setDriverFormError('');
                                      setDriverForm({
                                        name: d.name,
                                        phone: d.phone,
                                        password: isHashedPassword(d.password) ? '' : d.password,
                                        recoveryAnswer: '',
                                        vehicleType: d.vehicleType,
                                        vehicleNumber: d.vehicleNumber,
                                        vehicleModel: d.vehicleModel || '',
                                        licenseNumber: d.licenseNumber || '',
                                        seatCapacity: d.seatCapacity || '4 জন · 4 Seats',
                                        ambulanceCategory:
                                          d.ambulanceCategory || AMBULANCE_CATEGORIES[0],
                                        hospitalName: d.hospitalName || '',
                                        emergencyContactPhone: d.emergencyContactPhone || '',
                                        walletBalance: String(getDriverWalletBalance(d)),
                                        status: d.status === 'pending' ? 'pending' : 'approved',
                                      });
                                    }}
                                    className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                                    title="সম্পাদনা"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteDriver(d.id)}
                                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                    title="মুছে ফেলুন"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Full Rider & Vehicle Registration Details Modal */}
            {selectedDriverDetail && (
              <div
                className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
                onClick={() => setSelectedDriverDetailId(null)}
              >
                <div
                  className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <VehicleIcon
                          type={selectedDriverDetail.vehicleType}
                          className="w-8 h-6"
                        />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate">
                          {selectedDriverDetail.name}
                        </h4>
                        <div className="text-xs text-slate-500 font-mono-nums">
                          {selectedDriverDetail.phone} · {selectedDriverDetail.vehicleType}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedDriverDetailId(null)}
                      className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      <div>
                        <span className="text-slate-500">অ্যাকাউন্ট স্ট্যাটাস: </span>
                        <strong
                          className={
                            selectedDriverDetail.status === 'approved'
                              ? 'text-emerald-700'
                              : selectedDriverDetail.status === 'pending'
                                ? 'text-amber-700'
                                : selectedDriverDetail.status === 'suspended'
                                  ? 'text-amber-600'
                                  : 'text-rose-700'
                          }
                        >
                          {selectedDriverDetail.status === 'approved'
                            ? 'অনুমোদিত · Approved'
                            : selectedDriverDetail.status === 'pending'
                              ? 'অপেক্ষমাণ · Pending Approval'
                              : selectedDriverDetail.status === 'suspended'
                                ? 'স্থগিত · Suspended'
                                : 'ব্লকড · Blocked'}
                        </strong>
                      </div>
                      <span className="font-mono-nums text-[11px] text-slate-500">
                        নিবন্ধন: {new Date(selectedDriverDetail.createdAt).toLocaleDateString('bn-BD')}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="p-3 rounded-xl border border-slate-200 bg-white">
                        <div className="text-[10px] text-slate-500">গাড়ির ধরন</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {selectedDriverDetail.vehicleType}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 bg-white">
                        <div className="text-[10px] text-slate-500">নম্বর প্লেট / গাড়ি নম্বর</div>
                        <div className="font-bold font-mono-nums text-slate-900 mt-0.5">
                          {selectedDriverDetail.vehicleNumber}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 bg-white">
                        <div className="text-[10px] text-slate-500">মডেল ও ব্র্যান্ড</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {selectedDriverDetail.vehicleModel || '—'}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 bg-white">
                        <div className="text-[10px] text-slate-500">লাইসেন্স / রেজিঃ বা রাইডার আইডি</div>
                        <div className="font-semibold font-mono-nums text-slate-900 mt-0.5">
                          {selectedDriverDetail.licenseNumber || '—'}
                        </div>
                      </div>
                      {selectedDriverDetail.vehicleType === 'প্রাইভেট কার' && (
                        <div className="p-3 rounded-xl border border-slate-200 bg-white col-span-2">
                          <div className="text-[10px] text-slate-500">আসন সংখ্যা · Seat Capacity</div>
                          <div className="font-semibold text-slate-900 mt-0.5">
                            {selectedDriverDetail.seatCapacity || '—'}
                          </div>
                        </div>
                      )}
                      {selectedDriverDetail.vehicleType === 'এ্যাম্বুলেন্স' && (
                        <>
                          <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/50">
                            <div className="text-[10px] text-rose-700">এ্যাম্বুলেন্স ক্যাটাগরি</div>
                            <div className="font-semibold text-rose-950 mt-0.5">
                              {selectedDriverDetail.ambulanceCategory || '—'}
                            </div>
                          </div>
                          <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/50">
                            <div className="text-[10px] text-rose-700">জরুরি যোগাযোগ নম্বর</div>
                            <div className="font-semibold font-mono-nums text-rose-950 mt-0.5">
                              {selectedDriverDetail.emergencyContactPhone || '—'}
                            </div>
                          </div>
                          <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/50 col-span-2">
                            <div className="text-[10px] text-rose-700">
                              সংশ্লিষ্ট হাসপাতাল / ক্লিনিক / সার্ভিস
                            </div>
                            <div className="font-semibold text-rose-950 mt-0.5">
                              {selectedDriverDetail.hospitalName || '—'}
                            </div>
                          </div>
                        </>
                      )}
                      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                        <div className="text-[10px] text-slate-500">ওয়ালেট ব্যালেন্স</div>
                        <div className="font-bold font-mono-nums text-emerald-700 mt-0.5">
                          ৳{getDriverWalletBalance(selectedDriverDetail)}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                        <div className="text-[10px] text-slate-500">মোট পরিশোধিত কমিশন</div>
                        <div className="font-bold font-mono-nums text-slate-800 mt-0.5">
                          ৳{selectedDriverDetail.totalCommissionPaid ?? 0}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedDriverDetail.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDriver(selectedDriverDetail.id, { status: 'approved' })
                            }
                            className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        )}
                        {selectedDriverDetail.status !== 'suspended' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDriver(selectedDriverDetail.id, {
                                status: 'suspended',
                                isOnline: false,
                              })
                            }
                            className="h-9 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Suspend</span>
                          </button>
                        )}
                        {selectedDriverDetail.status !== 'blocked' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDriver(selectedDriverDetail.id, {
                                status: 'blocked',
                                isOnline: false,
                              })
                            }
                            className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Block</span>
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          const targetId = selectedDriverDetail.id;
                          setSelectedDriverDetailId(null);
                          await onDeleteDriver(targetId);
                        }}
                        className="h-9 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 4. VEHICLE & FARE SETTINGS */}
        {tab === 'fares' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  গাড়ি ও ভাড়া নির্ধারণ · Vehicle & Fare Settings
                </h3>
                <p className="text-xs text-slate-500">
                  ৫টি গাড়ির বেস ভাড়া (৳) এবং প্রতি কিলোমিটার ভাড়া (৳/km) পরিবর্তন করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveFares}
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                ভাড়া সংরক্ষণ করুন · Save Fares
              </button>
            </div>

            {faresSavedNotice && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                ভাড়ার তালিকা সফলভাবে সংরক্ষণ করা হয়েছে এবং সব পোর্টালে লাইভ আপডেট হয়েছে।
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {faresDraft.map((fare, idx) => {
                const sample5Km = Math.round(fare.baseFare + 5 * fare.perKmRate);
                return (
                  <div
                    key={fare.vehicleType}
                    className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-emerald-700 flex items-center justify-center">
                          <VehicleIcon type={fare.vehicleType} className="w-8 h-6" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900">{fare.vehicleType}</div>
                          <div className="text-[11px] text-slate-500">{fare.nameEn}</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono-nums font-semibold text-emerald-700">
                        ৫ কিমি: ৳{sample5Km}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          বেস ভাড়া (৳)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={fare.baseFare}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setFaresDraft((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, baseFare: val } : item))
                            );
                          }}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          প্রতি কিমি (৳/km)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={fare.perKmRate}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setFaresDraft((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, perKmRate: val } : item
                              )
                            );
                          }}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4.5. RIDER COMMISSION & WALLET MANAGEMENT */}
        {tab === 'wallet' && (
          <div className="space-y-6">
            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/70">
                <div className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-amber-700" />
                  <span>মোট অর্জিত কমিশন · Total Commission</span>
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-amber-950 mt-1">
                  ৳{stats.totalCommission}
                </div>
                <div className="text-[11px] text-amber-800 mt-0.5">
                  সম্পন্ন {stats.completedRides} টি রাইড থেকে ({stats.commissionRate}% হার)
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/70">
                <div className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-emerald-700" />
                  <span>পেন্ডিং টপ-আপ · Pending Top-Ups</span>
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-emerald-950 mt-1">
                  {stats.pendingTopUpsCount} টি
                </div>
                <div className="text-[11px] text-emerald-800 mt-0.5">
                  মোট রিকোয়েস্ট: {walletTopUps.length} টি
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70">
                <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <Ban className="w-4 h-4 text-rose-600" />
                  <span>কম ব্যালেন্স রাইডার · Below ৳{stats.minThreshold}</span>
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-slate-900 mt-1">
                  {stats.lowBalanceDrivers} জন
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  সীমার নিচে থাকলে রাইডার অফলাইনে থাকে
                </div>
              </div>
            </div>

            {walletActionError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {walletActionError}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Commission & Payment Settings Form */}
              <form
                onSubmit={handleSaveWalletSettings}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 h-fit"
              >
                <div className="flex items-center gap-2 text-slate-900">
                  <Percent className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-sm font-bold">
                    কমিশন ও পেমেন্ট সেটিংস · Settings
                  </h3>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    কমিশন শতাংশ (%) · Commission Rate (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    required
                    value={commissionRateDraft}
                    onChange={(e) => setCommissionRateDraft(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    সর্বনিম্ন ওয়ালেট সীমা (৳) · Min Wallet Threshold
                  </label>
                  <input
                    type="number"
                    min={-2000}
                    max={0}
                    required
                    value={minThresholdDraft}
                    onChange={(e) => setMinThresholdDraft(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    যেমন -100 দিলে ব্যালেন্স -৳১০০ এর নিচে নামলে রাইডার অনলাইন হতে পারবে না।
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    অ্যাডমিন বিকাশ নম্বর · Admin bKash Number
                  </label>
                  <input
                    type="text"
                    required
                    value={adminBkashDraft}
                    onChange={(e) => setAdminBkashDraft(e.target.value)}
                    placeholder="01700-001122"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    অ্যাডমিন নগদ নম্বর · Admin Nagad Number
                  </label>
                  <input
                    type="text"
                    required
                    value={adminNagadDraft}
                    onChange={(e) => setAdminNagadDraft(e.target.value)}
                    placeholder="01800-001122"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                  />
                </div>

                {walletSettingsSavedNotice && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                    কমিশন ও ওয়ালেট সেটিংস সংরক্ষণ হয়েছে।
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  সেটিংস সংরক্ষণ · Save Settings
                </button>
              </form>

              {/* Rider Top-Up Requests Queue */}
              <div className="lg:col-span-2 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    বিকাশ / নগদ টপ-আপ রিকোয়েস্ট · Top-Up Requests ({walletTopUps.length})
                  </h3>
                </div>

                {walletTopUps.length === 0 ? (
                  <div className="p-8 rounded-2xl border border-slate-200 bg-slate-50/40 text-center text-xs text-slate-500">
                    এখনও কোনো রাইডার ওয়ালেট টপ-আপ রিকোয়েস্ট পাঠায়নি।
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {walletTopUps.map((req) => {
                      const isPending = req.status === 'pending';
                      const isBusy = topUpBusyId === req.id;
                      return (
                        <div
                          key={req.id}
                          className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                            isPending
                              ? 'border-amber-300 bg-amber-50/50'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                  req.method === 'bKash'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {req.method}
                              </span>
                              <span className="text-xs font-bold text-slate-900">
                                {req.driverName}
                              </span>
                              <span className="text-[11px] font-mono-nums text-slate-500">
                                ({req.driverPhone})
                              </span>
                            </div>
                            <div className="text-xs font-mono-nums text-slate-700">
                              পরিমাণ: <strong className="text-emerald-700">৳{req.amount}</strong> · TrxID:{' '}
                              <strong>{req.transactionId}</strong>
                              {req.senderPhone ? ` · প্রেরক: ${req.senderPhone}` : ''}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono-nums">
                              {new Date(req.createdAt).toLocaleString('bn-BD')}
                              {req.adminNote ? ` · ${req.adminNote}` : ''}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isPending ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleReviewTopUp(req.id, 'approved')}
                                  className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>অনুমোদন (+৳{req.amount})</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleReviewTopUp(req.id, 'rejected')}
                                  className="h-9 px-3 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>প্রত্যাখ্যান</span>
                                </button>
                              </>
                            ) : (
                              <span
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                                  req.status === 'approved'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {req.status === 'approved' ? 'অনুমোদিত' : 'প্রত্যাখ্যাত'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Rider Wallets Table */}
                <div className="pt-2 space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    রাইডার ওয়ালেট ব্যালেন্স · Rider Wallets ({drivers.length})
                  </h3>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2.5 px-3 font-semibold">রাইডার</th>
                          <th className="py-2.5 px-3 font-semibold text-right">ব্যালেন্স</th>
                          <th className="py-2.5 px-3 font-semibold text-right">মোট কমিশন</th>
                          <th className="py-2.5 px-3 font-semibold text-right">অ্যাডমিন রিচার্জ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {drivers.map((d) => {
                          const bal = getDriverWalletBalance(d);
                          const isLow = bal < stats.minThreshold;
                          return (
                            <tr key={d.id} className={isLow ? 'bg-rose-50/50' : ''}>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900">{d.name}</div>
                                <div className="text-[11px] text-slate-500 font-mono-nums">
                                  {d.vehicleType} · {d.phone}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-nums font-bold">
                                <span className={isLow ? 'text-rose-700' : 'text-emerald-700'}>
                                  ৳{bal}
                                </span>
                                {isLow && (
                                  <div className="text-[10px] text-rose-600 font-semibold">
                                    সীমার নিচে
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-nums text-slate-700">
                                ৳{d.totalCommissionPaid ?? 0}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => onUpdateDriver(d.id, { walletBalance: bal + 100 })}
                                  className="h-8 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold cursor-pointer"
                                >
                                  +৳100 যোগ
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. SERVICE ZONES */}
        {tab === 'zones' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddZone}
              className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 h-fit"
            >
              <h3 className="text-sm font-bold text-slate-900">
                নতুন ইউনিয়ন / এলাকা যোগ · Add Zone
              </h3>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  উপজেলা · Upazila
                </label>
                <select
                  value={newZoneUpazila}
                  onChange={(e) => setNewZoneUpazila(e.target.value as UpazilaName)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium"
                >
                  <option value="নড়াইল সদর">নড়াইল সদর উপজেলা</option>
                  <option value="লোহাগড়া">লোহাগড়া উপজেলা</option>
                  <option value="কালিয়া">কালিয়া উপজেলা</option>
                  <option value="অন্যান্য">অন্যান্য</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ইউনিয়ন / এলাকার নাম (বাংলা) · Zone Name (BN)
                </label>
                <input
                  type="text"
                  required
                  value={newZoneBn}
                  onChange={(e) => setNewZoneBn(e.target.value)}
                  placeholder="যেমন: নড়াইল পৌরসভা"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  এলাকার নাম (English)
                </label>
                <input
                  type="text"
                  value={newZoneEn}
                  onChange={(e) => setNewZoneEn(e.target.value)}
                  placeholder="e.g. Narail Pourashava"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  বাজার ও মোড়সমূহ (কমা দিয়ে আলাদা করুন)
                </label>
                <input
                  type="text"
                  value={newZonePointsInput}
                  onChange={(e) => setNewZonePointsInput(e.target.value)}
                  placeholder="বাজার মোড়, বাস স্ট্যান্ড, ঘাট"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                জোন যোগ করুন · Add Zone
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3 h-fit">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                  {(
                    [
                      { id: 'all', label: `সব (${faresZones.zones.length})` },
                      {
                        id: 'নড়াইল সদর',
                        label: `নড়াইল সদর (${faresZones.zones.filter((z) => z.upazila === 'নড়াইল সদর').length})`,
                      },
                      {
                        id: 'লোহাগড়া',
                        label: `লোহাগড়া (${faresZones.zones.filter((z) => z.upazila === 'লোহাগড়া').length})`,
                      },
                      {
                        id: 'কালিয়া',
                        label: `কালিয়া (${faresZones.zones.filter((z) => z.upazila === 'কালিয়া').length})`,
                      },
                    ] as const
                  ).map((uf) => (
                    <button
                      key={uf.id}
                      type="button"
                      onClick={() => setZoneUpazilaFilter(uf.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        zoneUpazilaFilter === uf.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {uf.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={zoneSearchQuery}
                    onChange={(e) => setZoneSearchQuery(e.target.value)}
                    placeholder="ইউনিয়ন বা বাজার খুঁজুন..."
                    className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredZones.map((z) => (
                  <div
                    key={z.id}
                    className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-slate-900">{z.nameBn}</div>
                          <div className="text-[11px] text-slate-500">
                            {z.nameEn}
                            {z.upazila ? ` · ${z.upazila}` : ''}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            z.active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {z.active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                        </span>
                      </div>
                      <div className="mt-2 text-[11px] text-slate-600 leading-relaxed">
                        {z.points.map((p) => p.nameBn).join(' · ')}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleToggleZone(z.id)}
                        className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        {z.active ? 'বন্ধ করুন' : 'চালু করুন'}
                      </button>
                      {faresZones.zones.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteZone(z.id)}
                          className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          মুছুন
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 6. EXPORT & APP PUBLISH CENTER */}
        {tab === 'publish' && (
          <div className="space-y-6">
            {/* Prominent Download All Files (.ZIP) Banner */}
            <section className="p-4 rounded-2xl border border-emerald-300 bg-emerald-50/80 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-sm font-extrabold text-emerald-950 flex items-center gap-2">
                  <Archive className="w-4 h-4 text-emerald-700" />
                  <span>সম্পূর্ণ প্রজেক্ট ও ডেটা আর্কাইভ · Download All Files (.ZIP)</span>
                </div>
                <p className="text-xs text-emerald-900/80">
                  সব সোর্স কোড, PWA আইকন, পাবলিশ কনফিগ এবং লাইভ CSV/JSON ডেটাবেস স্ন্যাপশট একসাথে .ZIP ফাইলে ডাউনলোড করুন।
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(zipProgress)}
                onClick={handleDownloadAllFilesZip}
                className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm shrink-0"
              >
                <Archive className="w-4 h-4" />
                <span>
                  {zipProgress
                    ? `তৈরি হচ্ছে (${zipProgress.percent}%)...`
                    : 'Download All Files (.ZIP)'}
                </span>
              </button>
            </section>

            {/* Section A: Full Data Export & Backups */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    সব ডেটা ডাউনলোড ও ব্যাকআপ · All Data Export & Backup
                  </h3>
                  <p className="text-xs text-slate-500">
                    Excel-এ খোলার জন্য UTF-8 CSV অথবা ব্যাকআপের জন্য সম্পূর্ণ JSON ফাইল ডাউনলোড করুন।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadFullBackup}
                  className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  <PackageCheck className="w-4 h-4" />
                  সম্পূর্ণ ব্যাকআপ ডাউনলোড (Full JSON)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">যাত্রী তালিকা · Passengers</div>
                    <div className="text-[11px] text-slate-500 font-mono-nums">
                      {users.length} টি অ্যাকাউন্ট
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadPassengersCsv}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadJsonFile(`goti-ride-passengers-${dateStamp()}.json`, users);
                        showExportToast('যাত্রী JSON ডাউনলোড হয়েছে।');
                      }}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                      JSON
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">রাইডার তালিকা · Drivers</div>
                    <div className="text-[11px] text-slate-500 font-mono-nums">
                      {drivers.length} জন রাইডার
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadDriversCsv}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadJsonFile(`goti-ride-drivers-${dateStamp()}.json`, drivers);
                        showExportToast('রাইডার JSON ডাউনলোড হয়েছে।');
                      }}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                      JSON
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">ট্রিপ ও আয় · Rides & Revenue</div>
                    <div className="text-[11px] text-slate-500 font-mono-nums">
                      {rides.length} টি ট্রিপ · ৳{stats.totalRevenue}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadRidesCsv(rides)}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadJsonFile(`goti-ride-trips-${dateStamp()}.json`, rides);
                        showExportToast('রাইড JSON ডাউনলোড হয়েছে।');
                      }}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                      JSON
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">ভাড়া ও জোন · Fares & Zones</div>
                    <div className="text-[11px] text-slate-500 font-mono-nums">
                      {faresZones.zones.length} জোন · {faresZones.fares.length} গাড়ি
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      downloadJsonFile(`goti-ride-fares-zones-${dateStamp()}.json`, faresZones);
                      showExportToast('ভাড়া ও জোন কনফিগ ডাউনলোড হয়েছে।');
                    }}
                    className="w-full h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                    Config JSON ডাউনলোড
                  </button>
                </div>
              </div>
            </section>

            {/* Section B: App Publish & Store Assets */}
            <section className="pt-4 border-t border-slate-200 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  অ্যাপ পাবলিশ করার ফাইল ও ডেটা · App Publish & Store Package
                </h3>
                <p className="text-xs text-slate-500">
                  Play Store (TWA/APK), Firebase Hosting বা PWABuilder-এ অ্যাপ পাবলিশ করার জন্য প্রয়োজনীয় Manifest, আইকন ও কনফিগ ডাউনলোড করুন।
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-900">
                    <Rocket className="w-4 h-4 text-emerald-700" />
                    <span className="text-xs font-bold">
                      পাবলিশ কনফিগারেশন ও ম্যানিফেস্ট · Config & Manifest
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadPublishBundle}
                      className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Publish Config JSON
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadAsset('/manifest.json', 'manifest.json')}
                      className="h-10 px-3 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <FileJson className="w-3.5 h-3.5" />
                      PWA manifest.json
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadAssetLinks}
                      className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer sm:col-span-2"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                      Android Play Store assetlinks.json টেমপ্লেট
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                  <div className="text-xs font-bold text-slate-900">
                    অ্যাপ আইকন অ্যাসেটস · Store & Home Screen Icons
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { path: '/pwa-192x192.png', name: 'pwa-192x192.png', label: 'Icon 192×192' },
                        { path: '/pwa-512x512.png', name: 'pwa-512x512.png', label: 'Icon 512×512' },
                        {
                          path: '/pwa-maskable-512x512.png',
                          name: 'pwa-maskable-512x512.png',
                          label: 'Maskable 512',
                        },
                        {
                          path: '/apple-touch-icon.png',
                          name: 'apple-touch-icon.png',
                          label: 'iOS 180×180',
                        },
                        { path: '/icon.svg', name: 'icon.svg', label: 'Vector SVG' },
                      ] as const
                    ).map((icon) => (
                      <button
                        key={icon.name}
                        type="button"
                        onClick={() => handleDownloadAsset(icon.path, icon.name)}
                        className="h-10 px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-[11px] font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span className="truncate">{icon.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Publish Checklist */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 text-xs text-slate-700 space-y-1.5">
                <div className="font-bold text-slate-900">
                  অ্যাপ পাবলিশ করার সংক্ষিপ্ত নির্দেশনা · Publish Checklist
                </div>
                <p>
                  ১. <strong>Web / PWA লাইভ:</strong> অ্যাপটি Shared URL-এ হোস্ট করলে Android Chrome-এ সরাসরি &quot;Add to Home Screen / Install App&quot; হিসেবে কাজ করবে।
                </p>
                <p>
                  ২. <strong>Google Play Store (Android APK / AAB):</strong>{' '}
                  <span className="font-mono-nums">pwabuilder.com</span> বা{' '}
                  <span className="font-mono-nums">Bubblewrap CLI</span>-তে এই অ্যাপের URL এবং উপরের{' '}
                  <span className="font-mono-nums">manifest.json</span>,{' '}
                  <span className="font-mono-nums">512×512</span> আইকন ও{' '}
                  <span className="font-mono-nums">assetlinks.json</span> ব্যবহার করে সাইনড AAB/APK তৈরি করুন।
                </p>
                <p>
                  ৩. <strong>ডাটাবেস ব্যাকআপ:</strong> পাবলিশ বা আপডেটের আগে &quot;সম্পূর্ণ ব্যাকআপ ডাউনলোড (Full JSON)&quot; সংরক্ষণ করুন।
                </p>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Admin Create / Add New Rider Modal */}
      <AdminAddRiderModal
        isOpen={isAddRiderModalOpen}
        drivers={drivers}
        onClose={() => setIsAddRiderModalOpen(false)}
        onCreateDriver={onCreateDriver}
        onRiderCreated={(created) => {
          setTab('drivers');
          showExportToast(
            `নতুন রাইডার "${created.name}" (${created.vehicleType} · ${created.phone}) সফলভাবে যুক্ত হয়েছে!`
          );
        }}
      />
    </div>
  );
};
