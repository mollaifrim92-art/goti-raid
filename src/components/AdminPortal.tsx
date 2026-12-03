import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Archive,
  Ban,
  Briefcase,
  Calendar,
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
  KeyRound,
  Loader2,
  LocateFixed,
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
  Send,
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
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User as FirebaseAuthUser,
} from 'firebase/auth';
import {
  AMBULANCE_CATEGORIES,
  calculateCommissionAmount,
  calculateFareBreakdown,
  DEFAULT_ADMIN_BKASH,
  DEFAULT_ADMIN_NAGAD,
  DEFAULT_COMMISSION_MODE,
  DEFAULT_COMMISSION_RATE,
  DEFAULT_FARE_ROUNDING_STEP,
  DEFAULT_FIXED_COMMISSION,
  DEFAULT_GLOBAL_ADJUSTMENT_PERCENT,
  DEFAULT_MIN_WALLET_THRESHOLD,
  DEFAULT_NIGHT_PEAK_CHARGE,
  DEFAULT_NIGHT_PEAK_ENABLED,
  DEFAULT_REQUIRE_RIDER_APPROVAL,
  getDriverWalletBalance,
  SECURITY_QUESTIONS,
  SERVICE_AREAS,
  VEHICLE_TYPES,
} from '../data/seedData';
import { auth, firebaseConfig } from '../firebase';
import {
  generateSafeId,
  isVerifiedBossAdmin,
  isVerifiedFirebaseAdmin,
  verifyOfficeGoogleAccount,
} from '../services/dataService';
import {
  isHashedPassword,
  isValidMobilePhone,
  normalizePhoneInput,
} from '../utils/authUtils';
import { detectBrowserGps } from '../utils/geocodingUtils';
import { scoreBilingualLocationMatch } from '../utils/locationSearch';
import {
  checkAuthLockout,
  claimInitialAdminPassword,
  clearAuthFailures,
  getExpectedAdminUsername,
  hasAdminRecoveryPin,
  isAdminPasswordConfigured,
  isEnvAdminPasswordActive,
  isValidAdminSession,
  issueAdminSessionToken,
  recordAuthFailure,
  resetAdminPasswordWithOwnerAuth,
  resetAdminPasswordWithRecovery,
  revokeAdminSession,
  sanitizeText,
  updateAdminPasswordHash,
  updateAdminRecoveryPin,
  verifyAdminCredentials,
} from '../utils/securityUtils';
import {
  downloadCsvFile,
  downloadJsonFile,
  downloadPublicAsset,
  downloadTextFile,
} from '../utils/exportUtils';
import {
  fetchAndDownloadStaticZip,
  generateAndDownloadAdminStandaloneZip,
  generateAndDownloadAllFilesZip,
  generateAndDownloadUserRiderZip,
} from '../utils/zipExport';
import {
  CommissionMode,
  CommissionPayment,
  ConnectionMode,
  CustomLocation,
  Driver,
  DriverStatus,
  FaresZonesConfig,
  PaymentMethod,
  Ride,
  RideStatus,
  StaffAccount,
  StaffRole,
  UpazilaName,
  User,
  VehicleFare,
  VehicleType,
  WalletTopUpRequest,
  Zone,
} from '../types';
import { AdminAddRiderModal } from './AdminAddRiderModal';
import { VehicleIcon } from './VehicleIcon';

const PRIMARY_SERVER_DOWNLOAD_BASE =
  'https://ais-dev-mdae3jmrfds6g5onk7tdau-677073967654.asia-east1.run.app';

interface AdminPortalProps {
  users: User[];
  drivers: Driver[];
  faresZones: FaresZonesConfig;
  rides: Ride[];
  walletTopUps: WalletTopUpRequest[];
  locations: CustomLocation[];
  commissionPayments: CommissionPayment[];
  connectionMode: ConnectionMode;
  connectionNote: string;
  adminToken: string | null;
  onAdminAuthenticated: (token: string | null) => void;
  onSyncSeedToFirestore?: () => Promise<void>;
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
    > & { recoveryAnswer?: string }
  ) => Promise<void>;
  onDeleteDriver: (id: string) => Promise<void>;
  onSaveFaresZones: (
    zones: Zone[],
    fares: VehicleFare[],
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
    }
  ) => Promise<void>;
  onReviewWalletTopUp: (
    topupId: string,
    decision: 'approved' | 'rejected',
    adminNote?: string
  ) => Promise<void>;
  onCreateLocation: (input: {
    nameBn: string;
    nameEn?: string;
    searchKeywords?: string;
    upazila: string;
    district?: string;
    lat?: number;
    lng?: number;
    landmarkNote?: string;
    active?: boolean;
  }) => Promise<CustomLocation>;
  onUpdateLocation: (
    id: string,
    patch: Partial<Omit<CustomLocation, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteLocation: (id: string) => Promise<void>;
  onRecordCommissionPayment: (input: {
    driver: Driver;
    amount: number;
    method: PaymentMethod;
    note?: string;
  }) => Promise<CommissionPayment>;
  staffAccounts?: StaffAccount[];
  currentOfficeProfile?: StaffAccount | null;
  onAdminAssignDriverToRide?: (rideId: string, driverId: string) => Promise<void>;
  onAdminUpdateRideStatus?: (rideId: string, status: RideStatus) => Promise<void>;
  onAdminDeleteRide?: (rideId: string) => Promise<void>;
  onCreateStaffAccount?: (input: {
    email: string;
    name: string;
    designation: string;
    phone?: string;
    role?: StaffRole;
    allowDownloads?: boolean;
  }) => Promise<StaffAccount>;
  onUpdateStaffAccount?: (
    emailId: string,
    patch: Partial<
      Pick<StaffAccount, 'name' | 'designation' | 'phone' | 'role' | 'status' | 'allowDownloads'>
    >
  ) => Promise<void>;
  onDeleteStaffAccount?: (emailId: string) => Promise<void>;
  onResetDemoData: () => Promise<void>;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  users,
  drivers,
  faresZones,
  rides,
  walletTopUps,
  locations,
  commissionPayments,
  staffAccounts = [],
  currentOfficeProfile = null,
  connectionMode,
  connectionNote,
  adminToken,
  onAdminAuthenticated,
  onSyncSeedToFirestore,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onCreateDriver,
  onUpdateDriver,
  onDeleteDriver,
  onSaveFaresZones,
  onReviewWalletTopUp,
  onCreateLocation,
  onUpdateLocation,
  onDeleteLocation,
  onRecordCommissionPayment,
  onAdminAssignDriverToRide,
  onAdminUpdateRideStatus,
  onAdminDeleteRide,
  onCreateStaffAccount,
  onUpdateStaffAccount,
  onDeleteStaffAccount,
  onResetDemoData,
}) => {
  const isAdminAuth = isValidAdminSession(adminToken);
  const [firebaseAuthUser, setFirebaseAuthUser] = useState<FirebaseAuthUser | null>(
    () => auth?.currentUser ?? null
  );
  const [officeVerified, setOfficeVerified] = useState<boolean>(() => isVerifiedFirebaseAdmin());
  const [verifiedOfficeProfile, setVerifiedOfficeProfile] = useState<StaffAccount | null>(
    () => currentOfficeProfile
  );
  const explicitLogoutRef = useRef(false);
  const [loginMethod, setLoginMethod] = useState<'password' | 'google' | null>(null);
  const [kpiDetailModal, setKpiDetailModal] = useState<
    'passengers' | 'riders' | 'active_rides' | 'completed_rides' | 'revenue' | 'commission' | null
  >(null);
  const [passengerResetPass, setPassengerResetPass] = useState('');
  const [passengerResetBusy, setPassengerResetBusy] = useState(false);
  const [passengerResetError, setPassengerResetError] = useState('');
  const [passengerResetSuccess, setPassengerResetSuccess] = useState('');
  const [driverResetPass, setDriverResetPass] = useState('');
  const [driverResetBusy, setDriverResetBusy] = useState(false);
  const [driverResetError, setDriverResetError] = useState('');
  const [driverResetSuccess, setDriverResetSuccess] = useState('');

  const effectiveOfficeProfile = currentOfficeProfile || verifiedOfficeProfile;
  const isFirebaseAdminConnected = Boolean(
    firebaseAuthUser?.emailVerified &&
      (officeVerified ||
        isVerifiedFirebaseAdmin() ||
        (effectiveOfficeProfile && effectiveOfficeProfile.status === 'active'))
  );
  const isStaffGoogleSession =
    connectionMode === 'firestore' &&
    Boolean(firebaseAuthUser?.emailVerified) &&
    !isVerifiedBossAdmin() &&
    effectiveOfficeProfile?.role === 'staff';
  const isBossUser =
    connectionMode === 'local'
      ? true
      : isStaffGoogleSession
        ? false
        : Boolean(
            isVerifiedBossAdmin() ||
              effectiveOfficeProfile?.role === 'boss' ||
              loginMethod === 'password'
          );
  const canDownloadFiles =
    isBossUser ||
    (connectionMode === 'firestore' &&
      Boolean(
        effectiveOfficeProfile?.status === 'active' && effectiveOfficeProfile?.allowDownloads
      ));
  const seedSyncedRef = useRef(false);

  useEffect(() => {
    if (currentOfficeProfile) {
      setVerifiedOfficeProfile(currentOfficeProfile);
      setOfficeVerified(currentOfficeProfile.status === 'active');
    }
  }, [currentOfficeProfile]);

  useEffect(() => {
    const handlePageExit = () => {
      revokeAdminSession();
    };
    window.addEventListener('pagehide', handlePageExit);
    return () => {
      window.removeEventListener('pagehide', handlePageExit);
      revokeAdminSession();
      onAdminAuthenticated(null);
    };
  }, [onAdminAuthenticated]);

  useEffect(() => {
    if (!auth) return;
    getRedirectResult(auth)
      .then(async (result) => {
        if (!result?.user) return;
        const email = (result.user.email || '').toLowerCase();
        const verification = result.user.emailVerified
          ? await verifyOfficeGoogleAccount(email)
          : { authorized: false as const };
        if (!verification.authorized) {
          await signOut(auth!).catch(() => {});
          setOfficeVerified(false);
          setVerifiedOfficeProfile(null);
          setLoginError(
            'অননুমোদিত Google অ্যাকাউন্ট। শুধুমাত্র গতি রাইডের অফিস বস বা অফিস বসের যোগ করা সক্রিয় স্টাফ অ্যাকাউন্ট দিয়ে প্রবেশ করা যাবে।'
          );
          return;
        }
        explicitLogoutRef.current = false;
        setOfficeVerified(true);
        setVerifiedOfficeProfile(verification.staff ?? null);
        setLoginMethod('google');
        if (!isValidAdminSession(adminToken)) {
          const token = issueAdminSessionToken();
          onAdminAuthenticated(token);
        }
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : '';
        if (msg && !msg.includes('null')) {
          setLoginError(formatAdminError(err, 'Google সাইন-ইন সম্পন্ন করা যায়নি।'));
        }
      });

    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseAuthUser(user);
      if (!user || !user.emailVerified) {
        setOfficeVerified(false);
        setVerifiedOfficeProfile(null);
        return;
      }
      verifyOfficeGoogleAccount(user.email || '')
        .then((res) => {
          setOfficeVerified(res.authorized);
          setVerifiedOfficeProfile(res.authorized ? res.staff ?? null : null);
        })
        .catch(() => {
          setOfficeVerified(false);
          setVerifiedOfficeProfile(null);
        });
    });
    return () => unsub();
  }, [adminToken, onAdminAuthenticated]);

  useEffect(() => {
    if (
      isFirebaseAdminConnected &&
      connectionMode === 'firestore' &&
      onSyncSeedToFirestore &&
      !seedSyncedRef.current
    ) {
      seedSyncedRef.current = true;
      onSyncSeedToFirestore().catch(() => {
        seedSyncedRef.current = false;
      });
    }
  }, [isFirebaseAdminConnected, connectionMode, onSyncSeedToFirestore]);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  const [adminAuthMode, setAdminAuthMode] = useState<'login' | 'forgot'>('login');
  const [forgotMethod, setForgotMethod] = useState<'pin' | 'google'>(() =>
    hasAdminRecoveryPin() ? 'pin' : 'google'
  );
  const [forgotUsername, setForgotUsername] = useState(() => getExpectedAdminUsername());
  const [forgotPin, setForgotPin] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotConfirmPass, setForgotConfirmPass] = useState('');
  const [forgotNewRecoveryPin, setForgotNewRecoveryPin] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotNotice, setForgotNotice] = useState('');
  const [googleVerifiedEmail, setGoogleVerifiedEmail] = useState<string | null>(null);
  const [googleAuthBusy, setGoogleAuthBusy] = useState(false);

  const [setupUsername, setSetupUsername] = useState(() => getExpectedAdminUsername());
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [setupRecoveryPin, setSetupRecoveryPin] = useState('');
  const [setupError, setSetupError] = useState('');

  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [adminPassError, setAdminPassError] = useState('');
  const [adminPassNotice, setAdminPassNotice] = useState('');
  const [newAdminRecoveryPin, setNewAdminRecoveryPin] = useState('');
  const [adminPinError, setAdminPinError] = useState('');
  const [adminPinNotice, setAdminPinNotice] = useState('');

  const [tab, setTab] = useState<
    | 'rides'
    | 'passengers'
    | 'drivers'
    | 'fares'
    | 'wallet'
    | 'locations'
    | 'zones'
    | 'staff'
    | 'publish'
  >('rides');
  const [rideFilter, setRideFilter] = useState<
    'all' | 'pending' | 'ongoing' | 'emergency' | 'completed' | 'cancelled'
  >('all');
  const [rideDateFilter, setRideDateFilter] = useState('');
  const [rideAssignMap, setRideAssignMap] = useState<Record<string, string>>({});
  const [rideActionBusyId, setRideActionBusyId] = useState<string | null>(null);
  const [selectedPassengerDetailId, setSelectedPassengerDetailId] = useState<string | null>(null);
  const [staffForm, setStaffForm] = useState<{
    name: string;
    email: string;
    designation: string;
    phone: string;
    role: StaffRole;
    allowDownloads: boolean;
  }>({
    name: '',
    email: '',
    designation: '',
    phone: '',
    role: 'staff',
    allowDownloads: false,
  });
  const [staffFormError, setStaffFormError] = useState('');
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffActionBusyEmail, setStaffActionBusyEmail] = useState<string | null>(null);
  const [driverStatusFilter, setDriverStatusFilter] = useState<'all' | DriverStatus>('all');
  const [driverVehicleFilter, setDriverVehicleFilter] = useState<'all' | VehicleType>('all');
  const [selectedDriverDetailId, setSelectedDriverDetailId] = useState<string | null>(null);
  const [detailAdminNote, setDetailAdminNote] = useState('');
  const [detailStatusBusy, setDetailStatusBusy] = useState(false);
  const [detailActionError, setDetailActionError] = useState('');
  const [detailActionSuccess, setDetailActionSuccess] = useState('');
  const [detailPayOpen, setDetailPayOpen] = useState(false);
  const [detailPayAmount, setDetailPayAmount] = useState('');
  const [detailPayMethod, setDetailPayMethod] = useState<PaymentMethod>('Cash');
  const [detailPayNote, setDetailPayNote] = useState('');
  const [detailPayBusy, setDetailPayBusy] = useState(false);
  const [detailPayError, setDetailPayError] = useState('');
  const [isAddRiderModalOpen, setIsAddRiderModalOpen] = useState(false);
  const [driverFormError, setDriverFormError] = useState('');
  const [driverActionBusyId, setDriverActionBusyId] = useState<string | null>(null);
  const [driverActionError, setDriverActionError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [exportNotice, setExportNotice] = useState('');
  const [actionErrorBanner, setActionErrorBanner] = useState('');
  const [zipProgress, setZipProgress] = useState<{ percent: number; stage: string } | null>(null);
  const [lastZipDownload, setLastZipDownload] = useState<{
    filename: string;
    url: string;
    fileCount: number;
  } | null>(null);
  const [serverDownloadAvailable, setServerDownloadAvailable] = useState(false);
  const [staticDownloadsAvailable, setStaticDownloadsAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/download/health', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('application/json')) return;
        const data = (await res.json()) as { ok?: boolean };
        if (active && data?.ok) {
          setServerDownloadAvailable(true);
        }
      })
      .catch(() => {});
    fetch('/downloads/user-rider.zip', { method: 'HEAD', cache: 'no-store' })
      .then((res) => {
        if (!active || !res.ok) return;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('text/html')) {
          setStaticDownloadsAvailable(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const directUserRiderZipUrl = serverDownloadAvailable
    ? '/api/download/user-rider.zip'
    : staticDownloadsAvailable
      ? '/downloads/user-rider.zip'
      : `${PRIMARY_SERVER_DOWNLOAD_BASE}/api/download/user-rider.zip`;
  const directAdminOfficeZipUrl = serverDownloadAvailable
    ? '/api/download/admin-office.zip'
    : staticDownloadsAvailable
      ? '/downloads/admin-office.zip'
      : `${PRIMARY_SERVER_DOWNLOAD_BASE}/api/download/admin-office.zip`;
  const directCompleteArchiveZipUrl = serverDownloadAvailable
    ? '/api/download/complete-archive.zip'
    : staticDownloadsAvailable
      ? '/downloads/complete-archive.zip'
      : `${PRIMARY_SERVER_DOWNLOAD_BASE}/api/download/complete-archive.zip`;

  useEffect(() => {
    return () => {
      if (lastZipDownload?.url?.startsWith('blob:')) {
        URL.revokeObjectURL(lastZipDownload.url);
      }
    };
  }, [lastZipDownload]);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Passenger Form State
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [userForm, setUserForm] = useState({ name: '', phone: '', password: '' });
  const [userFormError, setUserFormError] = useState('');
  const [userSaving, setUserSaving] = useState(false);

  // Driver Form State
  const [editingDriverId, setEditingDriverId] = useState<string | null>(null);
  const [driverSaving, setDriverSaving] = useState(false);
  const [driverForm, setDriverForm] = useState<{
    name: string;
    phone: string;
    nidNumber: string;
    serviceArea: string;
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
    status: DriverStatus;
  }>({
    name: '',
    phone: '',
    nidNumber: '',
    serviceArea: SERVICE_AREAS[0],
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

  // Fares & Dynamic Pricing Draft State
  const [faresDraft, setFaresDraft] = useState<VehicleFare[]>(faresZones.fares);
  const [fareRoundingStepDraft, setFareRoundingStepDraft] = useState<1 | 5 | 10>(
    faresZones.fareRoundingStep === 10 || faresZones.fareRoundingStep === 1
      ? faresZones.fareRoundingStep
      : DEFAULT_FARE_ROUNDING_STEP
  );
  const [globalAdjustmentDraft, setGlobalAdjustmentDraft] = useState<number>(
    faresZones.globalAdjustmentPercent ?? DEFAULT_GLOBAL_ADJUSTMENT_PERCENT
  );
  const [nightPeakEnabledDraft, setNightPeakEnabledDraft] = useState<boolean>(
    faresZones.nightPeakEnabled ?? DEFAULT_NIGHT_PEAK_ENABLED
  );
  const [nightPeakChargeDraft, setNightPeakChargeDraft] = useState<number>(
    faresZones.nightPeakCharge ?? DEFAULT_NIGHT_PEAK_CHARGE
  );
  const [faresSavedNotice, setFaresSavedNotice] = useState(false);
  const [faresSaving, setFaresSaving] = useState(false);
  const [faresError, setFaresError] = useState('');

  // Commission & Wallet Settings Draft State
  const [commissionModeDraft, setCommissionModeDraft] = useState<CommissionMode>(
    faresZones.commissionMode ?? DEFAULT_COMMISSION_MODE
  );
  const [commissionRateDraft, setCommissionRateDraft] = useState<number>(
    faresZones.commissionRate ?? DEFAULT_COMMISSION_RATE
  );
  const [fixedCommissionDraft, setFixedCommissionDraft] = useState<number>(
    faresZones.fixedCommissionAmount ?? DEFAULT_FIXED_COMMISSION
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
  const [walletSettingsSaving, setWalletSettingsSaving] = useState(false);
  const [topUpBusyId, setTopUpBusyId] = useState<string | null>(null);
  const [walletActionError, setWalletActionError] = useState('');

  // Commission Payment Modal / Panel State
  const [payCommissionDriver, setPayCommissionDriver] = useState<Driver | null>(null);
  const [payCommissionAmount, setPayCommissionAmount] = useState('');
  const [payCommissionMethod, setPayCommissionMethod] = useState<PaymentMethod>('Cash');
  const [payCommissionNote, setPayCommissionNote] = useState('');
  const [payCommissionBusy, setPayCommissionBusy] = useState(false);

  // Location Management State
  const [editingLocationId, setEditingLocationId] = useState<string | null>(null);
  const [locationSearchQuery, setLocationSearchQuery] = useState('');
  const [locationGpsBusy, setLocationGpsBusy] = useState(false);
  const [locationSaving, setLocationSaving] = useState(false);
  const [locationFormError, setLocationFormError] = useState('');
  const [locationListError, setLocationListError] = useState('');
  const [editLocationForm, setEditLocationForm] = useState<{
    nameBn: string;
    nameEn: string;
    searchKeywords: string;
    upazila: string;
    district: string;
    lat: string;
    lng: string;
    landmarkNote: string;
    active: boolean;
  }>({
    nameBn: '',
    nameEn: '',
    searchKeywords: '',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: '',
    lng: '',
    landmarkNote: '',
    active: true,
  });
  const [editLocationGpsBusy, setEditLocationGpsBusy] = useState(false);
  const [editLocationSaving, setEditLocationSaving] = useState(false);
  const [editLocationError, setEditLocationError] = useState('');
  const [locationForm, setLocationForm] = useState<{
    nameBn: string;
    nameEn: string;
    searchKeywords: string;
    upazila: string;
    district: string;
    lat: string;
    lng: string;
    landmarkNote: string;
    active: boolean;
  }>({
    nameBn: '',
    nameEn: '',
    searchKeywords: '',
    upazila: 'নড়াইল সদর',
    district: 'নড়াইল',
    lat: '',
    lng: '',
    landmarkNote: '',
    active: true,
  });

  // Keep faresDraft & wallet settings synced when external changes occur unless editing
  React.useEffect(() => {
    setFaresDraft(faresZones.fares);
    setFareRoundingStepDraft(
      faresZones.fareRoundingStep === 10 || faresZones.fareRoundingStep === 1
        ? faresZones.fareRoundingStep
        : DEFAULT_FARE_ROUNDING_STEP
    );
    setGlobalAdjustmentDraft(
      faresZones.globalAdjustmentPercent ?? DEFAULT_GLOBAL_ADJUSTMENT_PERCENT
    );
    setNightPeakEnabledDraft(faresZones.nightPeakEnabled ?? DEFAULT_NIGHT_PEAK_ENABLED);
    setNightPeakChargeDraft(faresZones.nightPeakCharge ?? DEFAULT_NIGHT_PEAK_CHARGE);
    setCommissionModeDraft(faresZones.commissionMode ?? DEFAULT_COMMISSION_MODE);
    setCommissionRateDraft(faresZones.commissionRate ?? DEFAULT_COMMISSION_RATE);
    setFixedCommissionDraft(faresZones.fixedCommissionAmount ?? DEFAULT_FIXED_COMMISSION);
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
  const [zoneError, setZoneError] = useState('');
  const [zoneBusy, setZoneBusy] = useState(false);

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
    const commissionMode: CommissionMode =
      faresZones.commissionMode === 'fixed' ? 'fixed' : 'percent';
    const fixedCommissionAmount = faresZones.fixedCommissionAmount ?? DEFAULT_FIXED_COMMISSION;
    const minThreshold = faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;
    const activeList = rides.filter((r) =>
      ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
    );
    const activeEmergencyRides = activeList.filter(
      (r) => Boolean(r.isEmergency || r.vehicleType === 'এ্যাম্বুলেন্স')
    ).length;
    const completedRides = rides.filter((r) => r.status === 'completed');
    const revenue = completedRides.reduce(
      (sum, r) => sum + (Number.isFinite(r.fare) && r.fare > 0 ? r.fare : 0),
      0
    );
    const totalCommission = completedRides.reduce((sum, r) => {
      const safeFare = Number.isFinite(r.fare) && r.fare > 0 ? r.fare : 0;
      const comm =
        typeof r.commissionAmount === 'number' && Number.isFinite(r.commissionAmount) && r.commissionAmount >= 0
          ? r.commissionAmount
          : calculateCommissionAmount(
              safeFare,
              commissionRate,
              commissionMode,
              fixedCommissionAmount
            );
      return sum + (Number.isFinite(comm) ? comm : 0);
    }, 0);
    const totalCommissionSettled = commissionPayments.reduce(
      (sum, cp) => sum + (Number.isFinite(cp.amount) && cp.amount > 0 ? cp.amount : 0),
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
      totalCommissionSettled,
      commissionMode,
      commissionRate,
      fixedCommissionAmount,
      minThreshold,
      pendingTopUpsCount,
      lowBalanceDrivers,
    };
  }, [
    users,
    drivers,
    rides,
    faresZones.commissionRate,
    faresZones.commissionMode,
    faresZones.fixedCommissionAmount,
    faresZones.minWalletThreshold,
    walletTopUps,
    commissionPayments,
  ]);

  const driverRatingMap = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const r of rides) {
      if (
        r.driverId &&
        typeof r.ratingByPassenger === 'number' &&
        Number.isFinite(r.ratingByPassenger) &&
        r.ratingByPassenger >= 1 &&
        r.ratingByPassenger <= 5
      ) {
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
        if (rideFilter === 'pending' && r.status !== 'searching') {
          return false;
        }
        if (
          rideFilter === 'ongoing' &&
          !['accepted', 'arrived', 'on_trip'].includes(r.status)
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
        if (rideDateFilter) {
          const d = new Date(r.createdAt);
          const localYmd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
            d.getDate()
          ).padStart(2, '0')}`;
          if (localYmd !== rideDateFilter) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            r.passengerName.toLowerCase().includes(q) ||
            r.passengerPhone.toLowerCase().includes(q) ||
            (r.driverName || '').toLowerCase().includes(q) ||
            (r.driverPhone || '').toLowerCase().includes(q) ||
            (r.driverVehicleNumber || '').toLowerCase().includes(q) ||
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
  }, [rides, rideFilter, rideDateFilter, searchQuery]);

  const filteredLocations = useMemo(() => {
    const q = locationSearchQuery.trim();
    if (!q) return locations;
    return locations
      .map((loc) => ({
        loc,
        score: scoreBilingualLocationMatch(q, {
          nameBn: loc.nameBn,
          nameEn: loc.nameEn,
          searchKeywords: loc.searchKeywords,
          subtitle: loc.landmarkNote,
          upazila: `${loc.upazila} ${loc.district}`,
        }),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.loc);
  }, [locations, locationSearchQuery]);

  const driverFinancialSummaries = useMemo(() => {
    return drivers.map((d) => {
      const driverCompleted = rides
        .filter((r) => r.driverId === d.id && r.status === 'completed')
        .sort((a, b) => b.updatedAt - a.updatedAt);
      const totalEarned = driverCompleted.reduce(
        (sum, r) => sum + (Number.isFinite(r.fare) && r.fare > 0 ? r.fare : 0),
        0
      );
      const totalCommissionPayable = driverCompleted.reduce((sum, r) => {
        const safeFare = Number.isFinite(r.fare) && r.fare > 0 ? r.fare : 0;
        const comm =
          typeof r.commissionAmount === 'number' && Number.isFinite(r.commissionAmount) && r.commissionAmount >= 0
            ? r.commissionAmount
            : calculateCommissionAmount(
                safeFare,
                stats.commissionRate,
                stats.commissionMode,
                stats.fixedCommissionAmount
              );
        return sum + (Number.isFinite(comm) ? comm : 0);
      }, 0);
      const payments = commissionPayments
        .filter((cp) => cp.driverId === d.id)
        .sort((a, b) => b.paidAt - a.paidAt);
      const totalCommissionPaid = payments.reduce(
        (sum, cp) => sum + (Number.isFinite(cp.amount) && cp.amount > 0 ? cp.amount : 0),
        0
      );
      const remainingDue = Math.max(0, totalCommissionPayable - totalCommissionPaid);
      return {
        driver: d,
        completedTrips: driverCompleted,
        payments,
        completedCount: driverCompleted.length,
        totalEarned,
        totalCommissionPayable,
        totalCommissionPaid,
        remainingDue,
      };
    });
  }, [
    drivers,
    rides,
    commissionPayments,
    stats.commissionRate,
    stats.commissionMode,
    stats.fixedCommissionAmount,
  ]);

  const driverFinancialMap = useMemo(() => {
    const map = new Map<string, (typeof driverFinancialSummaries)[number]>();
    for (const item of driverFinancialSummaries) {
      map.set(item.driver.id, item);
    }
    return map;
  }, [driverFinancialSummaries]);

  React.useEffect(() => {
    if (selectedDriverDetail) {
      setDetailAdminNote(selectedDriverDetail.adminNote || '');
      setDetailActionError('');
      setDetailActionSuccess('');
      setDriverResetPass('');
      setDriverResetError('');
      setDriverResetSuccess('');
      const summary = driverFinancialMap.get(selectedDriverDetail.id);
      setDetailPayOpen(false);
      setDetailPayAmount(
        String(summary && summary.remainingDue > 0 ? summary.remainingDue : 50)
      );
      setDetailPayMethod('Cash');
      setDetailPayNote('');
      setDetailPayError('');
    }
  }, [selectedDriverDetailId]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    setPassengerResetPass('');
    setPassengerResetError('');
    setPassengerResetSuccess('');
  }, [selectedPassengerDetailId]);

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    const cleanUser = sanitizeText(username, 64);
    if (!cleanUser || !password) {
      setLoginError('অ্যাডমিন আইডি এবং পাসওয়ার্ড দিন।');
      return;
    }

    const lock = checkAuthLockout('admin_login', cleanUser);
    if (lock.locked) {
      setLoginError(
        `অতিরিক্ত ভুল প্রচেষ্টার কারণে অ্যাডমিন লগইন সাময়িকভাবে লক করা হয়েছে। ${lock.remainingSeconds} সেকেন্ড পর চেষ্টা করুন।`
      );
      return;
    }

    setAdminBusy(true);
    try {
      const ok = await verifyAdminCredentials(cleanUser, password);
      if (!ok) {
        const fail = recordAuthFailure('admin_login', cleanUser);
        setLoginError(
          fail.locked
            ? `৫ বার ভুল প্রচেষ্টা! অ্যাডমিন লগইন ${fail.remainingSeconds} সেকেন্ডের জন্য লক হয়েছে।`
            : `ভুল অ্যাডমিন ইউজারনেম বা পাসওয়ার্ড। (${fail.attemptsLeft} বার চেষ্টা বাকি)`
        );
        return;
      }
      clearAuthFailures('admin_login', cleanUser);
      setLoginMethod('password');
      const token = issueAdminSessionToken();
      onAdminAuthenticated(token);
      setPassword('');
    } finally {
      setAdminBusy(false);
    }
  }

  function ensureAdminSession(): boolean {
    if (!isValidAdminSession(adminToken)) {
      onAdminAuthenticated(null);
      return false;
    }
    return true;
  }

  function ensureDownloadAuthorized(): boolean {
    if (!ensureAdminSession()) return false;
    if (!canDownloadFiles) {
      setActionErrorBanner(
        'ডাউনলোড লক করা আছে: অফিস বসের (Boss) অনুমোদন ছাড়া কোনো স্টাফ ফাইল বা ZIP ডাউনলোড করতে পারবেন না।'
      );
      return false;
    }
    return true;
  }

  async function handleClaimAdminPassword(e: React.FormEvent) {
    e.preventDefault();
    setSetupError('');
    if (setupPassword !== setupConfirm) {
      setSetupError('নতুন পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড মেলেনি।');
      return;
    }
    if (setupRecoveryPin.trim().length < 4) {
      setSetupError('পাসওয়ার্ড রিসেটের জন্য কমপক্ষে ৪ অক্ষরের একটি রিকভারি পিন দিন।');
      return;
    }
    setAdminBusy(true);
    try {
      const token = await claimInitialAdminPassword(
        setupUsername,
        setupPassword,
        setupRecoveryPin
      );
      setSetupPassword('');
      setSetupConfirm('');
      setSetupRecoveryPin('');
      setLoginMethod('password');
      onAdminAuthenticated(token);
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'অ্যাডমিন পাসওয়ার্ড সেট করা যায়নি।');
    } finally {
      setAdminBusy(false);
    }
  }

  async function handleAdminForgotResetWithPin(e: React.FormEvent) {
    e.preventDefault();
    setForgotError('');
    setForgotNotice('');
    const cleanUser = sanitizeText(forgotUsername, 64);
    const lock = checkAuthLockout('admin_login', cleanUser);
    if (lock.locked) {
      setForgotError(
        `অতিরিক্ত ভুল প্রচেষ্টার কারণে লক করা হয়েছে। ${lock.remainingSeconds} সেকেন্ড পর চেষ্টা করুন।`
      );
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setForgotError('নতুন পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড মেলেনি।');
      return;
    }
    setAdminBusy(true);
    try {
      const token = await resetAdminPasswordWithRecovery(cleanUser, forgotPin, forgotNewPass);
      clearAuthFailures('admin_login', cleanUser);
      setForgotPin('');
      setForgotNewPass('');
      setForgotConfirmPass('');
      setAdminAuthMode('login');
      setLoginMethod('password');
      onAdminAuthenticated(token);
      showExportToast('অ্যাডমিন পাসওয়ার্ড সফলভাবে রিসেট ও লগইন হয়েছে!');
    } catch (err) {
      const fail = recordAuthFailure('admin_login', cleanUser);
      const baseMsg = err instanceof Error ? err.message : 'পাসওয়ার্ড রিসেট করা যায়নি।';
      setForgotError(
        fail.locked
          ? `৫ বার ভুল চেষ্টা! নিরাপত্তার জন্য ${fail.remainingSeconds} সেকেন্ড অপেক্ষা করুন।`
          : `${baseMsg} (${fail.attemptsLeft} বার চেষ্টা বাকি)`
      );
    } finally {
      setAdminBusy(false);
    }
  }

  async function handleVerifyGoogleAdmin() {
    setForgotError('');
    setForgotNotice('');
    if (!auth) {
      setForgotError('Firebase Authentication অনুপলব্ধ। রিকভারি পিন দিয়ে চেষ্টা করুন।');
      return;
    }
    setGoogleAuthBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const email = (result.user?.email || '').toLowerCase();
      const verification = result.user?.emailVerified
        ? await verifyOfficeGoogleAccount(email)
        : { authorized: false as const };
      if (!verification.authorized) {
        await signOut(auth).catch(() => {});
        setOfficeVerified(false);
        setVerifiedOfficeProfile(null);
        setForgotError(
          'দুঃখিত, এই Google অ্যাকাউন্টটি গতি রাইড অফিস প্যানেলের জন্য অনুমোদিত নয়। শুধুমাত্র অফিস বস ও অনুমোদিত স্টাফ প্রবেশ করতে পারবেন।'
        );
        return;
      }
      explicitLogoutRef.current = false;
      setOfficeVerified(true);
      setVerifiedOfficeProfile(verification.staff ?? null);
      setGoogleVerifiedEmail(email);
      setForgotNotice('অফিস Google অ্যাকাউন্ট যাচাই সফল হয়েছে! এখন নিচে নতুন পাসওয়ার্ড সেট করুন।');
    } catch (err) {
      setForgotError(
        err instanceof Error ? `Google যাচাই ব্যর্থ: ${err.message}` : 'Google যাচাই করা যায়নি।'
      );
    } finally {
      setGoogleAuthBusy(false);
    }
  }

  function formatAdminError(err: unknown, fallback: string): string {
    const raw = err instanceof Error ? err.message : String(err || '');
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        const inner = parsed.error;
        if (
          inner.includes('permission-denied') ||
          inner.includes('Missing or insufficient permissions')
        ) {
          return 'Firestore অনুমতি প্রত্যাখ্যান করেছে (permission-denied)। অনুগ্রহ করে অনুমোদিত অফিস Google অ্যাকাউন্ট যাচাই করুন।';
        }
        if (inner.includes('not-found') || inner.includes('No document to update')) {
          return 'ডাটাবেসে সংশ্লিষ্ট ডকুমেন্ট খুঁজে পাওয়া যায়নি। আবার চেষ্টা করুন।';
        }
        return inner;
      }
    } catch {
      // plain string error
    }
    if (raw.includes('auth/unauthorized-domain')) {
      const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
      const activeProject = firebaseConfig?.projectId || 'gen-lang-client-0742652011';
      return `এই ডোমেইনটি (${currentHost || 'বর্তমান ডোমেইন'}) Firebase প্রজেক্ট "${activeProject}"-এ অনুমোদিত নয় (auth/unauthorized-domain)। নিচের লিংক থেকে Authorized domains-এ এই ডোমেইনটি যুক্ত করুন।`;
    }
    if (raw.includes('auth/popup-blocked')) {
      return 'ব্রাউজার Google সাইন-ইন পপ-আপ ব্লক করেছে। অনুগ্রহ করে পপ-আপ অনুমতি দিন এবং "Google অফিস যাচাই করুন" বাটনে ক্লিক করুন।';
    }
    if (raw.includes('auth/popup-closed-by-user') || raw.includes('auth/cancelled-popup-request')) {
      return 'Google যাচাই পপ-আপ সম্পন্ন হওয়ার আগেই বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
    }
    if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
      return 'ডাটাবেস অনুমতি পাওয়া যায়নি। অনুগ্রহ করে অনুমোদিত অফিস Google অ্যাকাউন্ট যাচাই করে নিন।';
    }
    return raw;
  }

  async function ensureGoogleAdminForWrite(
    target: 'banner' | 'driver' | 'detail' = 'banner'
  ): Promise<boolean> {
    if (connectionMode !== 'firestore' || isVerifiedFirebaseAdmin()) {
      return true;
    }
    if (!auth) {
      const msg =
        'Firebase Authentication অনুপলব্ধ। অনুগ্রহ করে ইন্টারনেট ও Firebase কনফিগ পরীক্ষা করুন।';
      setActionErrorBanner(msg);
      if (target === 'driver') setDriverActionError(msg);
      if (target === 'detail') setDetailActionError(msg);
      return false;
    }
    setGoogleAuthBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const email = (result.user?.email || '').toLowerCase();
      const verification = result.user?.emailVerified
        ? await verifyOfficeGoogleAccount(email)
        : { authorized: false as const };
      if (!verification.authorized) {
        await signOut(auth).catch(() => {});
        setOfficeVerified(false);
        setVerifiedOfficeProfile(null);
        const msg =
          'অননুমোদিত অ্যাকাউন্ট। শুধুমাত্র গতি রাইডের অফিস বস বা নিবন্ধিত স্টাফ Google অ্যাকাউন্ট দিয়ে প্রবেশ অনুমোদিত।';
        setActionErrorBanner(msg);
        if (target === 'driver') setDriverActionError(msg);
        if (target === 'detail') setDetailActionError(msg);
        return false;
      }
      explicitLogoutRef.current = false;
      setOfficeVerified(true);
      setVerifiedOfficeProfile(verification.staff ?? null);
      if (!isAdminAuth) {
        const token = issueAdminSessionToken();
        onAdminAuthenticated(token);
      }
      return true;
    } catch (err) {
      const msg = formatAdminError(
        err,
        'অফিস Google অ্যাকাউন্ট যাচাই করা যায়নি।'
      );
      setActionErrorBanner(msg);
      if (target === 'driver') setDriverActionError(msg);
      if (target === 'detail') setDetailActionError(msg);
      return false;
    } finally {
      setGoogleAuthBusy(false);
    }
  }

  async function handleGoogleAdminDirectSignIn(mode: 'login' | 'setup' | 'banner' = 'login') {
    setLoginError('');
    setSetupError('');
    setActionErrorBanner('');
    setDriverActionError('');
    setDetailActionError('');
    if (!auth) {
      const msg = 'Firebase Authentication অনুপলব্ধ। অনুগ্রহ করে অ্যাডমিন পাসওয়ার্ড দিয়ে লগইন করুন।';
      if (mode === 'setup') setSetupError(msg);
      else if (mode === 'banner') setActionErrorBanner(msg);
      else setLoginError(msg);
      return;
    }
    setGoogleAuthBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const email = (result.user?.email || '').toLowerCase();
      const verification = result.user?.emailVerified
        ? await verifyOfficeGoogleAccount(email)
        : { authorized: false as const };
      if (!verification.authorized) {
        await signOut(auth).catch(() => {});
        setOfficeVerified(false);
        setVerifiedOfficeProfile(null);
        const msg =
          'অননুমোদিত Google অ্যাকাউন্ট। শুধুমাত্র গতি রাইডের অফিস বস বা অফিস বসের যোগ করা সক্রিয় স্টাফ অ্যাকাউন্ট দিয়ে প্রবেশ করা যাবে।';
        if (mode === 'setup') setSetupError(msg);
        else if (mode === 'banner') setActionErrorBanner(msg);
        else setLoginError(msg);
        return;
      }
      explicitLogoutRef.current = false;
      setOfficeVerified(true);
      setVerifiedOfficeProfile(verification.staff ?? null);
      if (mode === 'login' || mode === 'setup') {
        setLoginMethod('google');
      }
      if (!isAdminAuth) {
        const token = issueAdminSessionToken();
        onAdminAuthenticated(token);
      }
      if (mode === 'banner') {
        showExportToast(
          verification.role === 'boss'
            ? 'অফিস বস অ্যাকাউন্ট (RBAC) সফলভাবে যাচাই হয়েছে!'
            : 'অফিস স্টাফ অ্যাকাউন্ট (RBAC) সফলভাবে যাচাই হয়েছে!'
        );
      }
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
      if (
        auth &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment' ||
          code === 'auth/web-storage-unsupported')
      ) {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await signInWithRedirect(auth, provider).catch(() => {});
        return;
      }
      const msg = formatAdminError(err, 'Google সাইন-ইন করা যায়নি।');
      if (mode === 'setup') setSetupError(msg);
      else if (mode === 'banner') setActionErrorBanner(msg);
      else setLoginError(msg);
    } finally {
      setGoogleAuthBusy(false);
    }
  }

  async function handleAdminGoogleReset(e: React.FormEvent) {
    e.preventDefault();
    setForgotError('');
    if (!googleVerifiedEmail) {
      setForgotError('প্রথমে Google অ্যাডমিন অ্যাকাউন্ট দিয়ে যাচাই করুন।');
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setForgotError('নতুন পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড মেলেনি।');
      return;
    }
    setAdminBusy(true);
    try {
      const token = await resetAdminPasswordWithOwnerAuth(
        forgotNewPass,
        forgotNewRecoveryPin.trim() || undefined
      );
      setGoogleVerifiedEmail(null);
      setForgotNewPass('');
      setForgotConfirmPass('');
      setForgotNewRecoveryPin('');
      setAdminAuthMode('login');
      setLoginMethod('password');
      onAdminAuthenticated(token);
      showExportToast('Google অ্যাডমিন যাচাইয়ের মাধ্যমে পাসওয়ার্ড রিসেট হয়েছে!');
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : 'পাসওয়ার্ড রিসেট করা যায়নি।');
    } finally {
      setAdminBusy(false);
    }
  }

  async function handleUpdateAdminPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!ensureAdminSession()) return;
    if (!isBossUser) {
      setAdminPassError('অফিস বস (Boss) ছাড়া অ্যাডমিন পাসওয়ার্ড পরিবর্তন করা যাবে না।');
      return;
    }
    setAdminPassError('');
    setAdminPassNotice('');
    if (newAdminPassword.length < 6) {
      setAdminPassError('নতুন অ্যাডমিন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      setAdminPassError('নতুন পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড মেলেনি।');
      return;
    }
    try {
      await updateAdminPasswordHash(newAdminPassword);
      setNewAdminPassword('');
      setConfirmAdminPassword('');
      setAdminPassNotice('অ্যাডমিন পাসওয়ার্ড হ্যাশ নিরাপদে আপডেট হয়েছে।');
    } catch (err) {
      setAdminPassError(err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করা যায়নি।');
    }
  }

  async function handleUpdateAdminRecoveryPin(e: React.FormEvent) {
    e.preventDefault();
    if (!ensureAdminSession()) return;
    if (!isBossUser) {
      setAdminPinError('অফিস বস (Boss) ছাড়া রিকভারি পিন পরিবর্তন করা যাবে না।');
      return;
    }
    setAdminPinError('');
    setAdminPinNotice('');
    try {
      await updateAdminRecoveryPin(newAdminRecoveryPin);
      setNewAdminRecoveryPin('');
      setAdminPinNotice('অ্যাডমিন রিকভারি পিন নিরাপদে সেভ হয়েছে! এখন পাসওয়ার্ড ভুলে গেলে এটি দিয়ে রিসেট করতে পারবেন।');
    } catch (err) {
      setAdminPinError(err instanceof Error ? err.message : 'রিকভারি পিন সেভ করা যায়নি।');
    }
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    if (!ensureAdminSession() || userSaving) return;
    setUserFormError('');
    const cleanName = sanitizeText(userForm.name, 100);
    const cleanPhone = normalizePhoneInput(sanitizeText(userForm.phone, 32));
    if (cleanName.length < 2) {
      setUserFormError('যাত্রীর সঠিক নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
      return;
    }
    if (!isValidMobilePhone(cleanPhone)) {
      setUserFormError('সঠিক মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।');
      return;
    }
    if (
      users.some(
        (u) => u.id !== editingUserId && normalizePhoneInput(u.phone) === cleanPhone
      )
    ) {
      setUserFormError('এই মোবাইল নম্বর দিয়ে ইতোমধ্যে একজন যাত্রী নিবন্ধিত আছেন।');
      return;
    }

    const trimmedPass = userForm.password.trim();
    if (!editingUserId && trimmedPass.length < 4) {
      setUserFormError('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    if (editingUserId && trimmedPass.length > 0 && trimmedPass.length < 4) {
      setUserFormError('নতুন পাসওয়ার্ড দিলে কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }

    setUserSaving(true);
    try {
      if (editingUserId) {
        const patch: Partial<Pick<User, 'name' | 'phone' | 'password'>> = {
          name: cleanName,
          phone: cleanPhone,
        };
        if (trimmedPass) {
          patch.password = trimmedPass;
        }
        await onUpdateUser(editingUserId, patch);
        setEditingUserId(null);
        showExportToast(`যাত্রী "${cleanName}"-এর তথ্য আপডেট করা হয়েছে।`);
      } else {
        await onCreateUser({
          name: cleanName,
          phone: cleanPhone,
          password: trimmedPass,
        });
        showExportToast(`নতুন যাত্রী "${cleanName}" যোগ করা হয়েছে।`);
      }
      setUserForm({ name: '', phone: '', password: '' });
    } catch (err) {
      setUserFormError(err instanceof Error ? err.message : 'যাত্রীর তথ্য সংরক্ষণ করা যায়নি।');
    } finally {
      setUserSaving(false);
    }
  }

  async function handleDriverStatusChange(
    driver: Driver,
    nextStatus: DriverStatus,
    options: { adminNote?: string; fromDetailModal?: boolean } = {}
  ) {
    if (!ensureAdminSession()) return;
    if (driverActionBusyId || detailStatusBusy) return;
    setActionErrorBanner('');
    setDriverActionError('');
    setDetailActionError('');
    setDetailActionSuccess('');

    const rbacReady = await ensureGoogleAdminForWrite(
      options.fromDetailModal ? 'detail' : 'driver'
    );
    if (!rbacReady) return;

    if (options.fromDetailModal) {
      setDetailStatusBusy(true);
    } else {
      setDriverActionBusyId(driver.id);
    }
    try {
      await onUpdateDriver(driver.id, {
        status: nextStatus,
        ...(nextStatus !== 'approved' ? { isOnline: false } : {}),
        ...(options.adminNote !== undefined ? { adminNote: options.adminNote } : {}),
      });
      const statusLabel =
        nextStatus === 'approved'
          ? 'অনুমোদিত (Approved)'
          : nextStatus === 'suspended'
            ? 'সাময়িক স্থগিত (Suspended)'
            : nextStatus === 'blocked'
              ? 'ব্লকড (Blocked)'
              : 'অপেক্ষমাণ (Pending)';
      const successMsg = `রাইডার "${driver.name}" এখন ${statusLabel} অবস্থায় আছেন।`;
      showExportToast(successMsg);
      if (options.fromDetailModal) {
        setDetailActionSuccess(successMsg);
      }
    } catch (err) {
      const msg = formatAdminError(
        err,
        nextStatus === 'approved'
          ? 'রাইডার অনুমোদন করা যায়নি।'
          : 'রাইডারের স্ট্যাটাস পরিবর্তন করা যায়নি।'
      );
      setActionErrorBanner(msg);
      setDriverActionError(msg);
      if (options.fromDetailModal) {
        setDetailActionError(msg);
      }
    } finally {
      if (options.fromDetailModal) {
        setDetailStatusBusy(false);
      } else {
        setDriverActionBusyId(null);
      }
    }
  }

  async function handleSaveDriver(e: React.FormEvent) {
    e.preventDefault();
    if (!ensureAdminSession() || driverSaving) return;
    setDriverFormError('');

    const cleanName = sanitizeText(driverForm.name, 100);
    const cleanPhone = normalizePhoneInput(sanitizeText(driverForm.phone, 32));
    const cleanNid = sanitizeText(driverForm.nidNumber, 32);
    const cleanServiceArea = sanitizeText(driverForm.serviceArea, 64);
    const cleanPlate = sanitizeText(driverForm.vehicleNumber, 64);
    const cleanModel = sanitizeText(driverForm.vehicleModel, 100);
    const cleanLicense = sanitizeText(driverForm.licenseNumber, 64);
    const cleanSeat = sanitizeText(driverForm.seatCapacity, 32);
    const cleanAmbCat = sanitizeText(driverForm.ambulanceCategory, 64);
    const cleanHospital = sanitizeText(driverForm.hospitalName, 120);
    const cleanEmergencyPhone = normalizePhoneInput(
      sanitizeText(driverForm.emergencyContactPhone, 32)
    );
    const cleanRecovery = sanitizeText(driverForm.recoveryAnswer, 64);

    const isLightVehicle =
      driverForm.vehicleType === 'ভ্যান' || driverForm.vehicleType === 'ইজিবাইক';
    const isBike = driverForm.vehicleType === 'মটরবাইক';
    const isCar = driverForm.vehicleType === 'প্রাইভেট কার';
    const isAmbulance = driverForm.vehicleType === 'এ্যাম্বুলেন্স';

    if (cleanName.length < 2) {
      setDriverFormError('রাইডারের সঠিক নাম লিখুন।');
      return;
    }
    if (!isValidMobilePhone(cleanPhone)) {
      setDriverFormError('সঠিক মোবাইল নম্বর দিন (যেমন: 01811223344)।');
      return;
    }
    if (
      drivers.some(
        (d) => d.id !== editingDriverId && normalizePhoneInput(d.phone) === cleanPhone
      )
    ) {
      setDriverFormError('এই মোবাইল নম্বর দিয়ে ইতোমধ্যে একজন রাইডার নিবন্ধিত আছেন।');
      return;
    }
    if ((!editingDriverId && cleanNid.length < 8) || (editingDriverId && cleanNid.length > 0 && cleanNid.length < 8)) {
      setDriverFormError('সঠিক এনআইডি / জাতীয় পরিচয়পত্র নম্বর লিখুন (কমপক্ষে ৮ অক্ষর)।');
      return;
    }
    if (!isLightVehicle && cleanPlate.length < 2) {
      setDriverFormError('গাড়ির নম্বর প্লেট লিখুন।');
      return;
    }

    if (isBike) {
      if (cleanModel.length < 2) {
        setDriverFormError('মটরবাইকের মডেল ও ব্র্যান্ড লিখুন।');
        return;
      }
    } else if (isCar) {
      if (cleanModel.length < 2 || cleanSeat.length < 1) {
        setDriverFormError('প্রাইভেট কারের মডেল ও আসন সংখ্যা লিখুন।');
        return;
      }
    } else if (isAmbulance) {
      if (
        cleanAmbCat.length < 2 ||
        cleanHospital.length < 2 ||
        !isValidMobilePhone(cleanEmergencyPhone)
      ) {
        setDriverFormError('এ্যাম্বুলেন্সের ধরন, হাসপাতাল/সার্ভিসের নাম এবং জরুরি যোগাযোগ নম্বর দিন।');
        return;
      }
    }

    const parsedWallet = Number(driverForm.walletBalance);
    if (!Number.isFinite(parsedWallet) || parsedWallet < -10000 || parsedWallet > 1000000) {
      setDriverFormError('সঠিক শুরুর ওয়ালেট ব্যালেন্স লিখুন।');
      return;
    }

    const trimmedPass = driverForm.password.trim();
    if (!editingDriverId && trimmedPass.length < 4) {
      setDriverFormError('প্রাথমিক পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    if (editingDriverId && trimmedPass.length > 0 && trimmedPass.length < 4) {
      setDriverFormError('নতুন পাসওয়ার্ড দিলে কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    if (!editingDriverId && cleanRecovery.length < 4) {
      setDriverFormError('রিকভারি পিন কমপক্ষে ৪ অক্ষরের দিন (পাসওয়ার্ড রিসেটের জন্য)।');
      return;
    }
    if (editingDriverId && cleanRecovery.length > 0 && cleanRecovery.length < 4) {
      setDriverFormError('নতুন রিকভারি পিন দিলে কমপক্ষে ৪ অক্ষরের দিন।');
      return;
    }

    const rbacReady = await ensureGoogleAdminForWrite('driver');
    if (!rbacReady) {
      setDriverFormError(
        'লাইভ ডাটাবেসে সেভ করতে অনুমোদিত Google অ্যাডমিন অ্যাকাউন্ট যাচাই করুন।'
      );
      return;
    }

    const vehicleExtras = {
      vehicleModel: isBike || isCar || (!isLightVehicle && cleanModel) ? cleanModel : '',
      licenseNumber: isLightVehicle ? '' : cleanLicense,
      seatCapacity: isCar ? cleanSeat : '',
      ambulanceCategory: isAmbulance ? cleanAmbCat : '',
      hospitalName: isAmbulance ? cleanHospital : '',
      emergencyContactPhone: isAmbulance ? cleanEmergencyPhone : '',
    };

    setDriverSaving(true);
    try {
      if (editingDriverId) {
        const patch: Partial<
          Pick<
            Driver,
            | 'name'
            | 'phone'
            | 'nidNumber'
            | 'serviceArea'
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
            | 'status'
            | 'isOnline'
          >
        > & { recoveryAnswer?: string; securityQuestion?: string } = {
          name: cleanName,
          phone: cleanPhone,
          nidNumber: cleanNid,
          serviceArea: cleanServiceArea,
          vehicleType: driverForm.vehicleType,
          vehicleNumber: cleanPlate,
          walletBalance: Math.round(parsedWallet),
          status: driverForm.status,
          ...(driverForm.status !== 'approved' ? { isOnline: false } : {}),
          ...vehicleExtras,
        };
        if (trimmedPass) {
          patch.password = trimmedPass;
        }
        if (cleanRecovery.length >= 4) {
          patch.securityQuestion = SECURITY_QUESTIONS[0];
          patch.recoveryAnswer = cleanRecovery;
        }
        await onUpdateDriver(editingDriverId, patch);
        setEditingDriverId(null);
        showExportToast(`রাইডার "${cleanName}"-এর তথ্য আপডেট করা হয়েছে।`);
      } else {
        const created = await onCreateDriver({
          name: cleanName,
          phone: cleanPhone,
          nidNumber: cleanNid,
          serviceArea: cleanServiceArea,
          password: trimmedPass,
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
        nidNumber: '',
        serviceArea: SERVICE_AREAS[0],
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
    } catch (err) {
      setDriverFormError(formatAdminError(err, 'রাইডারের তথ্য সংরক্ষণ করা যায়নি।'));
    } finally {
      setDriverSaving(false);
    }
  }

  async function handleToggleRequireApproval() {
    if (!ensureAdminSession()) return;
    setActionErrorBanner('');
    setDriverActionError('');
    const rbacReady = await ensureGoogleAdminForWrite('driver');
    if (!rbacReady) return;
    const nextValue = !requireRiderApproval;
    try {
      await onSaveFaresZones(faresZones.zones, faresZones.fares, {
        requireRiderApproval: nextValue,
      });
      showExportToast(
        nextValue
          ? 'নতুন রাইডারদের জন্য ম্যানুয়াল অ্যাডমিন অনুমোদন চালু করা হয়েছে।'
          : 'তাৎক্ষণিক রাইডার অনুমোদন (Auto-Approve) চালু করা হয়েছে।'
      );
    } catch (err) {
      const msg = formatAdminError(
        err,
        'রাইডার অনুমোদন সেটিংস পরিবর্তন করা যায়নি।'
      );
      setActionErrorBanner(msg);
      setDriverActionError(msg);
    }
  }

  async function handleSaveFares() {
    if (!ensureAdminSession() || faresSaving) return;
    setFaresError('');
    setFaresSaving(true);
    try {
      const sanitizedFares = faresDraft.map((f) => {
        const rawBase = Number(f.baseFare);
        const baseFare = Math.max(0, Math.min(50000, Math.round(Number.isFinite(rawBase) ? rawBase : 0)));
        const rawMin = Number(f.minFare !== undefined ? f.minFare : baseFare);
        const minFare = Math.max(0, Math.min(50000, Math.round(Number.isFinite(rawMin) ? rawMin : 0)));
        const rawAdj = Number(f.adjustmentPercent ?? 0);
        const adjustmentPercent = Math.max(-50, Math.min(200, Math.round(Number.isFinite(rawAdj) ? rawAdj : 0)));
        const rawExtra = Number(f.extraCharge ?? 0);
        const extraCharge = Math.max(0, Math.min(5000, Math.round(Number.isFinite(rawExtra) ? rawExtra : 0)));
        const rawPerKm = Number(f.perKmRate);
        const rawEta = Number(f.etaMinutes);
        return {
          ...f,
          nameEn: sanitizeText(f.nameEn, 40),
          capacity: sanitizeText(f.capacity, 40),
          baseFare,
          perKmRate: Math.max(0, Math.min(5000, Math.round(Number.isFinite(rawPerKm) ? rawPerKm : 0))),
          minFare,
          adjustmentPercent,
          extraCharge,
          etaMinutes: Math.max(1, Math.min(180, Math.round(Number.isFinite(rawEta) ? rawEta : 1))),
        };
      });
      const rawGlobalAdj = Number(globalAdjustmentDraft);
      const safeGlobalAdj = Math.max(-50, Math.min(200, Math.round(Number.isFinite(rawGlobalAdj) ? rawGlobalAdj : 0)));
      const rawPeakCharge = Number(nightPeakChargeDraft);
      const safePeakCharge = Math.max(0, Math.min(2000, Math.round(Number.isFinite(rawPeakCharge) ? rawPeakCharge : 0)));
      await onSaveFaresZones(faresZones.zones, sanitizedFares, {
        fareRoundingStep: fareRoundingStepDraft,
        globalAdjustmentPercent: safeGlobalAdj,
        nightPeakEnabled: nightPeakEnabledDraft,
        nightPeakCharge: safePeakCharge,
      });
      setFaresSavedNotice(true);
      setTimeout(() => setFaresSavedNotice(false), 3000);
    } catch (err) {
      setFaresError(err instanceof Error ? err.message : 'ভাড়া সেটিংস সংরক্ষণ করা যায়নি।');
    } finally {
      setFaresSaving(false);
    }
  }

  async function handleSaveWalletSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!ensureAdminSession() || walletSettingsSaving) return;
    setWalletActionError('');
    const rawRate = Number(commissionRateDraft);
    const rawFixed = Number(fixedCommissionDraft);
    const rawThreshold = Number(minThresholdDraft);
    if (!Number.isFinite(rawRate) || rawRate < 0 || rawRate > 50) {
      setWalletActionError('কমিশন শতাংশ ০% থেকে ৫০%-এর মধ্যে হতে হবে।');
      return;
    }
    if (!Number.isFinite(rawFixed) || rawFixed < 0 || rawFixed > 5000) {
      setWalletActionError('নির্দিষ্ট কমিশন ফি ৳০ থেকে ৳৫,০০০-এর মধ্যে হতে হবে।');
      return;
    }
    if (!Number.isFinite(rawThreshold) || rawThreshold < -2000 || rawThreshold > 0) {
      setWalletActionError('সর্বনিম্ন ওয়ালেট সীমা -৳২,০০০ থেকে ৳০-এর মধ্যে হতে হবে।');
      return;
    }
    const safeRate = Math.min(50, Math.max(0, rawRate));
    const safeFixed = Math.min(5000, Math.max(0, Math.round(rawFixed)));
    const safeThreshold = Math.min(0, Math.max(-2000, Math.round(rawThreshold)));
    setWalletSettingsSaving(true);
    try {
      await onSaveFaresZones(faresZones.zones, faresZones.fares, {
        commissionMode: commissionModeDraft,
        commissionRate: safeRate,
        fixedCommissionAmount: safeFixed,
        minWalletThreshold: safeThreshold,
        adminBkashNumber: sanitizeText(adminBkashDraft, 32) || DEFAULT_ADMIN_BKASH,
        adminNagadNumber: sanitizeText(adminNagadDraft, 32) || DEFAULT_ADMIN_NAGAD,
      });
      setWalletSettingsSavedNotice(true);
      setTimeout(() => setWalletSettingsSavedNotice(false), 2500);
    } catch (err) {
      setWalletActionError(
        err instanceof Error ? err.message : 'কমিশন ও ওয়ালেট সেটিংস সংরক্ষণ করা যায়নি।'
      );
    } finally {
      setWalletSettingsSaving(false);
    }
  }

  async function handleSubmitCommissionPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!ensureAdminSession() || !payCommissionDriver) return;
    setWalletActionError('');
    const amt = Math.round(Number(payCommissionAmount));
    if (!Number.isFinite(amt) || amt <= 0) {
      setWalletActionError('সঠিক কমিশন পেমেন্ট পরিমাণ লিখুন।');
      return;
    }
    setPayCommissionBusy(true);
    try {
      await onRecordCommissionPayment({
        driver: payCommissionDriver,
        amount: amt,
        method: payCommissionMethod,
        note: sanitizeText(payCommissionNote, 160),
      });
      showExportToast(
        `${payCommissionDriver.name}-এর ৳${amt} কমিশন পেমেন্ট সফলভাবে রেকর্ড হয়েছে।`
      );
      setPayCommissionDriver(null);
      setPayCommissionAmount('');
      setPayCommissionNote('');
    } catch (err) {
      setWalletActionError(
        err instanceof Error ? err.message : 'কমিশন পেমেন্ট রেকর্ড করা যায়নি।'
      );
    } finally {
      setPayCommissionBusy(false);
    }
  }

  async function handleFillLocationGps() {
    if (locationGpsBusy) return;
    setLocationFormError('');
    setLocationGpsBusy(true);
    try {
      const coords = await detectBrowserGps();
      setLocationForm((prev) => ({
        ...prev,
        lat: String(coords.lat),
        lng: String(coords.lng),
      }));
    } catch (err) {
      setLocationFormError(
        err instanceof Error ? err.message : 'বর্তমান GPS অবস্থান পাওয়া যায়নি।'
      );
    } finally {
      setLocationGpsBusy(false);
    }
  }

  async function handleSaveCustomLocation(e: React.FormEvent) {
    e.preventDefault();
    if (!ensureAdminSession() || locationSaving) return;
    setLocationFormError('');
    const cleanNameBn = sanitizeText(locationForm.nameBn, 100);
    if (cleanNameBn.length < 2) {
      setLocationFormError('এলাকা বা স্ট্যান্ডের বাংলা নাম লিখুন।');
      return;
    }

    const parsedLat = locationForm.lat.trim() ? Number(locationForm.lat.trim()) : undefined;
    const parsedLng = locationForm.lng.trim() ? Number(locationForm.lng.trim()) : undefined;
    if (
      (parsedLat !== undefined && (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLng !== undefined && (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180))
    ) {
      setLocationFormError('অক্ষাংশ (-90 থেকে 90) এবং দ্রাঘিমাংশ (-180 থেকে 180) সঠিক হতে হবে।');
      return;
    }

    setLocationSaving(true);
    try {
      await onCreateLocation({
        nameBn: cleanNameBn,
        nameEn: sanitizeText(locationForm.nameEn, 100),
        searchKeywords: sanitizeText(locationForm.searchKeywords, 300),
        upazila: sanitizeText(locationForm.upazila, 64) || 'নড়াইল সদর',
        district: sanitizeText(locationForm.district, 64) || 'নড়াইল',
        lat: parsedLat,
        lng: parsedLng,
        landmarkNote: sanitizeText(locationForm.landmarkNote, 160),
        active: locationForm.active,
      });
      showExportToast(`নতুন লোকেশন "${cleanNameBn}" যোগ করা হয়েছে এবং সার্চে যুক্ত হয়েছে!`);
      setLocationForm({
        nameBn: '',
        nameEn: '',
        searchKeywords: '',
        upazila: 'নড়াইল সদর',
        district: 'নড়াইল',
        lat: '',
        lng: '',
        landmarkNote: '',
        active: true,
      });
    } catch (err) {
      setLocationFormError(err instanceof Error ? err.message : 'লোকেশন সংরক্ষণ করা যায়নি।');
    } finally {
      setLocationSaving(false);
    }
  }

  function openEditLocationModal(loc: CustomLocation) {
    setLocationListError('');
    setEditLocationError('');
    setEditingLocationId(loc.id);
    setEditLocationForm({
      nameBn: loc.nameBn,
      nameEn: loc.nameEn || '',
      searchKeywords: loc.searchKeywords || '',
      upazila: loc.upazila || 'নড়াইল সদর',
      district: loc.district || 'নড়াইল',
      lat: typeof loc.lat === 'number' ? String(loc.lat) : '',
      lng: typeof loc.lng === 'number' ? String(loc.lng) : '',
      landmarkNote: loc.landmarkNote || '',
      active: loc.active,
    });
  }

  async function handleFillEditLocationGps() {
    if (editLocationGpsBusy) return;
    setEditLocationError('');
    setEditLocationGpsBusy(true);
    try {
      const coords = await detectBrowserGps();
      setEditLocationForm((prev) => ({
        ...prev,
        lat: String(coords.lat),
        lng: String(coords.lng),
      }));
    } catch (err) {
      setEditLocationError(
        err instanceof Error ? err.message : 'বর্তমান GPS অবস্থান পাওয়া যায়নি।'
      );
    } finally {
      setEditLocationGpsBusy(false);
    }
  }

  async function handleUpdateLocationSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ensureAdminSession() || !editingLocationId || editLocationSaving) return;
    setEditLocationError('');
    const cleanNameBn = sanitizeText(editLocationForm.nameBn, 100);
    if (cleanNameBn.length < 2) {
      setEditLocationError('এলাকা বা স্ট্যান্ডের বাংলা নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
      return;
    }

    const parsedLat = editLocationForm.lat.trim() ? Number(editLocationForm.lat.trim()) : undefined;
    const parsedLng = editLocationForm.lng.trim() ? Number(editLocationForm.lng.trim()) : undefined;
    if (
      (parsedLat !== undefined && (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLng !== undefined && (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180))
    ) {
      setEditLocationError('অক্ষাংশ (-90 থেকে 90) এবং দ্রাঘিমাংশ (-180 থেকে 180) সঠিক হতে হবে।');
      return;
    }

    setEditLocationSaving(true);
    try {
      await onUpdateLocation(editingLocationId, {
        nameBn: cleanNameBn,
        nameEn: sanitizeText(editLocationForm.nameEn, 100),
        searchKeywords: sanitizeText(editLocationForm.searchKeywords, 300),
        upazila: sanitizeText(editLocationForm.upazila, 64) || 'নড়াইল সদর',
        district: sanitizeText(editLocationForm.district, 64) || 'নড়াইল',
        lat: parsedLat,
        lng: parsedLng,
        landmarkNote: sanitizeText(editLocationForm.landmarkNote, 160),
        active: editLocationForm.active,
      });
      setEditingLocationId(null);
      showExportToast(`লোকেশন "${cleanNameBn}" সফলভাবে আপডেট হয়েছে।`);
    } catch (err) {
      setEditLocationError(err instanceof Error ? err.message : 'লোকেশন আপডেট করা যায়নি।');
    } finally {
      setEditLocationSaving(false);
    }
  }

  async function handleToggleLocationActive(loc: CustomLocation) {
    if (!ensureAdminSession()) return;
    setLocationListError('');
    try {
      await onUpdateLocation(loc.id, { active: !loc.active });
      showExportToast(
        !loc.active
          ? `"${loc.nameBn}" সার্চ সাজেশনে চালু করা হয়েছে।`
          : `"${loc.nameBn}" সার্চ সাজেশন থেকে বন্ধ করা হয়েছে।`
      );
    } catch (err) {
      setLocationListError(err instanceof Error ? err.message : 'অবস্থা পরিবর্তন করা যায়নি।');
    }
  }

  async function handleDeleteCustomLocation(loc: CustomLocation) {
    if (!ensureAdminSession()) return;
    setLocationListError('');
    try {
      await onDeleteLocation(loc.id);
      if (editingLocationId === loc.id) {
        setEditingLocationId(null);
      }
      showExportToast(`লোকেশন "${loc.nameBn}" মুছে ফেলা হয়েছে।`);
    } catch (err) {
      setLocationListError(err instanceof Error ? err.message : 'লোকেশন মুছে ফেলা যায়নি।');
    }
  }

  async function handleReviewTopUp(topupId: string, decision: 'approved' | 'rejected') {
    if (!ensureAdminSession()) return;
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
    if (!ensureAdminSession() || zoneBusy) return;
    setZoneError('');
    const cleanZoneBn = sanitizeText(newZoneBn, 80);
    const cleanZoneEn = sanitizeText(newZoneEn, 80);
    if (cleanZoneBn.length < 2) {
      setZoneError('ইউনিয়ন বা এলাকার বাংলা নাম কমপক্ষে ২ অক্ষরের হতে হবে।');
      return;
    }
    const rawPts = sanitizeText(newZonePointsInput, 400)
      .split(',')
      .map((s) => sanitizeText(s, 80))
      .filter(Boolean);
    const pointNames =
      rawPts.length >= 2 ? rawPts : [`${cleanZoneBn} বাজার`, `${cleanZoneBn} মোড়`, `${cleanZoneBn} স্টেশন`];

    const coords = [
      { x: 48, y: 48 },
      { x: 68, y: 36 },
      { x: 28, y: 62 },
      { x: 74, y: 70 },
      { x: 32, y: 28 },
    ];

    const newZone: Zone = {
      id: generateSafeId('zone'),
      nameBn: cleanZoneBn,
      nameEn: cleanZoneEn || cleanZoneBn,
      upazila: newZoneUpazila,
      active: true,
      points: pointNames.slice(0, 6).map((ptName, idx) => ({
        id: `${generateSafeId('pt')}_${idx}`,
        nameBn: ptName,
        nameEn: ptName,
        x: coords[idx % coords.length].x,
        y: coords[idx % coords.length].y,
      })),
    };

    setZoneBusy(true);
    try {
      await onSaveFaresZones([...faresZones.zones, newZone], faresZones.fares);
      setNewZoneBn('');
      setNewZoneEn('');
      setNewZonePointsInput('');
      showExportToast(`নতুন জোন "${cleanZoneBn}" যোগ করা হয়েছে।`);
    } catch (err) {
      setZoneError(err instanceof Error ? err.message : 'নতুন জোন যোগ করা যায়নি।');
    } finally {
      setZoneBusy(false);
    }
  }

  async function handleToggleZone(zoneId: string) {
    if (!ensureAdminSession()) return;
    setZoneError('');
    const nextZones = faresZones.zones.map((z) =>
      z.id === zoneId ? { ...z, active: !z.active } : z
    );
    try {
      await onSaveFaresZones(nextZones, faresZones.fares);
    } catch (err) {
      setZoneError(err instanceof Error ? err.message : 'জোন অবস্থা পরিবর্তন করা যায়নি।');
    }
  }

  async function handleDeleteZone(zoneId: string) {
    if (!ensureAdminSession()) return;
    if (faresZones.zones.length <= 1) return;
    setZoneError('');
    const nextZones = faresZones.zones.filter((z) => z.id !== zoneId);
    try {
      await onSaveFaresZones(nextZones, faresZones.fares);
      showExportToast('জোন মুছে ফেলা হয়েছে।');
    } catch (err) {
      setZoneError(err instanceof Error ? err.message : 'জোন মুছে ফেলা যায়নি।');
    }
  }

  function showExportToast(msg: string) {
    setExportNotice(msg);
    setTimeout(() => setExportNotice(''), 3000);
  }

  function dateStamp() {
    return new Date().toISOString().slice(0, 10);
  }

  function redactUsersForExport(list: User[]) {
    return list.map(({ recoveryPinHash: _rp, ...rest }) => ({
      ...rest,
      password: '[PROTECTED]',
    }));
  }

  function redactDriversForExport(list: Driver[]) {
    return list.map(({ recoveryPinHash: _rp, ...rest }) => ({
      ...rest,
      password: '[PROTECTED]',
    }));
  }

  function handleDownloadPassengersCsv() {
    if (!ensureDownloadAuthorized()) return;
    downloadCsvFile(
      `goti-ride-passengers-${dateStamp()}.csv`,
      ['ID', 'Name', 'Phone', 'PasswordStatus', 'Status', 'CreatedAt'],
      users.map((u) => [
        u.id,
        u.name,
        u.phone,
        isHashedPassword(u.password) ? 'Protected' : 'Migrating',
        u.status,
        new Date(u.createdAt).toISOString(),
      ])
    );
    showExportToast('যাত্রী তালিকা CSV ডাউনলোড হয়েছে।');
  }

  function handleDownloadDriversCsv() {
    if (!ensureDownloadAuthorized()) return;
    downloadCsvFile(
      `goti-ride-drivers-${dateStamp()}.csv`,
      [
        'ID',
        'Name',
        'Phone',
        'NIDNumber',
        'ServiceArea',
        'PasswordStatus',
        'VehicleType',
        'VehicleNumber',
        'VehicleModel',
        'LicenseNumber',
        'SeatCapacity',
        'AmbulanceCategory',
        'HospitalName',
        'EmergencyContactPhone',
        'CompletedTrips',
        'TotalEarningsBDT',
        'TotalCommissionBDT',
        'CommissionPaidBDT',
        'CommissionDueBDT',
        'WalletBalanceBDT',
        'Status',
        'IsOnline',
        'CreatedAt',
      ],
      drivers.map((d) => {
        const fin = driverFinancialMap.get(d.id);
        return [
          d.id,
          d.name,
          d.phone,
          d.nidNumber || '',
          d.serviceArea || '',
          isHashedPassword(d.password) ? 'Protected' : 'Migrating',
          d.vehicleType,
          d.vehicleNumber,
          d.vehicleModel || '',
          d.licenseNumber || '',
          d.seatCapacity || '',
          d.ambulanceCategory || '',
          d.hospitalName || '',
          d.emergencyContactPhone || '',
          fin?.completedCount ?? 0,
          fin?.totalEarned ?? 0,
          fin?.totalCommissionPayable ?? 0,
          fin?.totalCommissionPaid ?? 0,
          fin?.remainingDue ?? 0,
          getDriverWalletBalance(d),
          d.status,
          d.isOnline,
          new Date(d.createdAt).toISOString(),
        ];
      })
    );
    showExportToast('রাইডার তালিকা ও কমিশন হিসাব CSV ডাউনলোড হয়েছে।');
  }

  function handleDownloadRidesCsv(list: Ride[] = rides) {
    if (!ensureDownloadAuthorized()) return;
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
        'CreatedAt',
        'CompletedAt',
      ],
      list.map((r) => {
        const safeFare = Number.isFinite(r.fare) && r.fare > 0 ? r.fare : 0;
        const tripComm =
          typeof r.commissionAmount === 'number' && Number.isFinite(r.commissionAmount)
            ? r.commissionAmount
            : calculateCommissionAmount(
                safeFare,
                stats.commissionRate,
                stats.commissionMode,
                stats.fixedCommissionAmount
              );
        const netEarning = Math.max(0, safeFare - tripComm);
        return [
          r.id,
          r.zone,
          r.pickup,
          r.dropoff,
          Number.isFinite(r.distanceKm) ? r.distanceKm : 0,
          r.vehicleType,
          safeFare,
          tripComm,
          netEarning,
          r.paymentMethod,
          r.transactionId || '',
          r.status,
          r.passengerName,
          r.passengerPhone,
          r.driverName || '',
          r.driverPhone || '',
          r.driverVehicleNumber || '',
          new Date(r.createdAt).toISOString(),
          r.status === 'completed' ? new Date(r.updatedAt).toISOString() : '',
        ];
      })
    );
    showExportToast('রাইড রিপোর্ট CSV ডাউনলোড হয়েছে।');
  }

  function handleDownloadLocationsCsv() {
    if (!ensureDownloadAuthorized()) return;
    downloadCsvFile(
      `goti-ride-locations-${dateStamp()}.csv`,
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
    );
    showExportToast('লোকেশন ও স্ট্যান্ড তালিকা CSV ডাউনলোড হয়েছে।');
  }

  function handleDownloadWalletTopUpsCsv() {
    if (!ensureDownloadAuthorized()) return;
    downloadCsvFile(
      `goti-ride-wallet-topups-${dateStamp()}.csv`,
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
    );
    showExportToast('ওয়ালেট টপ-আপ তালিকা CSV ডাউনলোড হয়েছে।');
  }

  function handleDownloadCommissionPaymentsCsv() {
    if (!ensureDownloadAuthorized()) return;
    downloadCsvFile(
      `goti-ride-commission-payments-${dateStamp()}.csv`,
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
    );
    showExportToast('কমিশন পেমেন্ট হিস্ট্রি CSV ডাউনলোড হয়েছে।');
  }

  function handleDownloadStaffAccountsCsv() {
    if (!ensureDownloadAuthorized()) return;
    downloadCsvFile(
      `goti-ride-staff-${dateStamp()}.csv`,
      ['Email', 'Name', 'Designation', 'Phone', 'Role', 'Status', 'AllowDownloads', 'CreatedAt'],
      staffAccounts.map((st) => [
        st.email,
        st.name,
        st.designation,
        st.phone || '',
        st.role,
        st.status,
        Boolean(st.allowDownloads),
        new Date(st.createdAt).toISOString(),
      ])
    );
    showExportToast('অফিস স্টাফ তালিকা CSV ডাউনলোড হয়েছে।');
  }

  function handleDownloadFullBackup() {
    if (!ensureDownloadAuthorized()) return;
    downloadJsonFile(`goti-ride-full-backup-${dateStamp()}.json`, {
      exportedAt: new Date().toISOString(),
      appName: 'গতি রাইড',
      summary: {
        ...stats,
        totalLocations: locations.length,
        totalWalletTopUps: walletTopUps.length,
        totalCommissionPayments: commissionPayments.length,
        totalStaffAccounts: staffAccounts.length,
      },
      users: redactUsersForExport(users),
      drivers: redactDriversForExport(drivers),
      faresZones,
      locations,
      rides,
      walletTopUps,
      commissionPayments,
      staffAccounts,
    });
    showExportToast('সম্পূর্ণ ডাটাবেস ব্যাকআপ JSON ডাউনলোড হয়েছে।');
  }

  // Standalone User+Rider and Office Admin ZIP exports run directly in-browser or via prebuilt /downloads/*.zip

  async function handleDownloadUserRiderZip() {
    if (!ensureDownloadAuthorized()) return;
    if (zipProgress) return;
    setActionErrorBanner('');
    setZipProgress({ percent: 5, stage: 'যাত্রী ও রাইডার ZIP প্রস্তুত হচ্ছে...' });
    try {
      const { fileCount, filename, downloadUrl } = await generateAndDownloadUserRiderZip(
        (percent, stage) => {
          setZipProgress({ percent, stage });
        }
      );
      setLastZipDownload({ filename, url: downloadUrl, fileCount });
      showExportToast(
        `${filename} প্রস্তুত হয়েছে (${fileCount} টি ফাইল)। অটো ডাউনলোড না হলে নিচের লিংকে ক্লিক করুন।`
      );
    } catch (err) {
      const fallbackFilename = `goti-ride-user-rider-source-${dateStamp()}.zip`;
      const fallbackUrl = serverDownloadAvailable
        ? '/api/download/user-rider.zip'
        : staticDownloadsAvailable
          ? '/downloads/user-rider.zip'
          : '';
      if (fallbackUrl) {
        try {
          const result = await fetchAndDownloadStaticZip(fallbackUrl, fallbackFilename);
          setLastZipDownload({
            filename: fallbackFilename,
            url: result.downloadUrl,
            fileCount: result.fileCount,
          });
          showExportToast(`${fallbackFilename} ডাউনলোড শুরু হয়েছে!`);
          return;
        } catch (fetchErr) {
          setActionErrorBanner(
            fetchErr instanceof Error
              ? fetchErr.message
              : 'যাত্রী-রাইডার ZIP ফাইল ডাউনলোড করা যায়নি। পুনরায় চেষ্টা করুন।'
          );
          return;
        }
      }
      setActionErrorBanner(
        err instanceof Error
          ? `যাত্রী-রাইডার ZIP তৈরি করা যায়নি: ${err.message}`
          : 'যাত্রী-রাইডার ZIP তৈরি করা যায়নি।'
      );
    } finally {
      setTimeout(() => setZipProgress(null), 1200);
    }
  }

  async function handleDownloadAdminStandaloneZip() {
    if (!ensureDownloadAuthorized()) return;
    if (zipProgress) return;
    setActionErrorBanner('');
    setZipProgress({ percent: 5, stage: 'অফিস অ্যাডমিন ও ডেটা ZIP প্রস্তুত হচ্ছে...' });
    try {
      const { fileCount, filename, downloadUrl } = await generateAndDownloadAdminStandaloneZip({
        users,
        drivers,
        rides,
        faresZones,
        locations,
        walletTopUps,
        commissionPayments,
        staffAccounts,
        onProgress: (percent, stage) => {
          setZipProgress({ percent, stage });
        },
      });
      setLastZipDownload({ filename, url: downloadUrl, fileCount });
      showExportToast(
        `${filename} প্রস্তুত হয়েছে (${fileCount} টি ফাইল ও সব লাইভ ডেটা ব্যাকআপ)।`
      );
    } catch (err) {
      const fallbackFilename = `goti-ride-admin-office-source-${dateStamp()}.zip`;
      const fallbackUrl = serverDownloadAvailable
        ? '/api/download/admin-office.zip'
        : staticDownloadsAvailable
          ? '/downloads/admin-office.zip'
          : '';
      if (fallbackUrl) {
        try {
          const result = await fetchAndDownloadStaticZip(fallbackUrl, fallbackFilename);
          setLastZipDownload({
            filename: fallbackFilename,
            url: result.downloadUrl,
            fileCount: result.fileCount,
          });
          showExportToast(`${fallbackFilename} ডাউনলোড শুরু হয়েছে!`);
          return;
        } catch (fetchErr) {
          setActionErrorBanner(
            fetchErr instanceof Error
              ? fetchErr.message
              : 'অ্যাডমিন ZIP ফাইল ডাউনলোড করা যায়নি। পুনরায় চেষ্টা করুন।'
          );
          return;
        }
      }
      setActionErrorBanner(
        err instanceof Error
          ? `অ্যাডমিন ZIP তৈরি করা যায়নি: ${err.message}`
          : 'অ্যাডমিন ZIP তৈরি করা যায়নি।'
      );
    } finally {
      setTimeout(() => setZipProgress(null), 1200);
    }
  }

  async function handleDownloadAllFilesZip() {
    if (!ensureDownloadAuthorized()) return;
    if (zipProgress) return;
    setActionErrorBanner('');
    setZipProgress({ percent: 5, stage: 'সম্পূর্ণ আর্কাইভ প্রস্তুত হচ্ছে...' });
    try {
      const { fileCount, filename, downloadUrl } = await generateAndDownloadAllFilesZip({
        users,
        drivers,
        rides,
        faresZones,
        locations,
        walletTopUps,
        commissionPayments,
        staffAccounts,
        onProgress: (percent, stage) => {
          setZipProgress({ percent, stage });
        },
      });
      setLastZipDownload({ filename, url: downloadUrl, fileCount });
      showExportToast(`${filename} সফলভাবে তৈরি হয়েছে (${fileCount} টি ফাইল)।`);
    } catch (err) {
      const fallbackFilename = `goti-ride-complete-archive-${dateStamp()}.zip`;
      const fallbackUrl = serverDownloadAvailable
        ? '/api/download/complete-archive.zip'
        : staticDownloadsAvailable
          ? '/downloads/complete-archive.zip'
          : '';
      if (fallbackUrl) {
        try {
          const result = await fetchAndDownloadStaticZip(fallbackUrl, fallbackFilename);
          setLastZipDownload({
            filename: fallbackFilename,
            url: result.downloadUrl,
            fileCount: result.fileCount,
          });
          showExportToast(`${fallbackFilename} ডাউনলোড শুরু হয়েছে!`);
          return;
        } catch (fetchErr) {
          setActionErrorBanner(
            fetchErr instanceof Error
              ? fetchErr.message
              : 'সম্পূর্ণ আর্কাইভ ZIP ডাউনলোড করা যায়নি। পুনরায় চেষ্টা করুন।'
          );
          return;
        }
      }
      setActionErrorBanner(
        err instanceof Error
          ? `সম্পূর্ণ আর্কাইভ ZIP তৈরি করা যায়নি: ${err.message}`
          : 'সম্পূর্ণ আর্কাইভ ZIP তৈরি করা যায়নি।'
      );
    } finally {
      setTimeout(() => setZipProgress(null), 1200);
    }
  }

  function handleDownloadPublishBundle() {
    if (!ensureDownloadAuthorized()) return;
    downloadJsonFile(`goti-ride-publish-config-${dateStamp()}.json`, {
      appInfo: {
        name: 'গতি রাইড',
        banglaName: 'গতি রাইড',
        shortName: 'গতি রাইড',
        suggestedAndroidPackageId: 'com.gotiride.app',
        version: '1.0.0',
        themeColor: '#0b5e43',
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
      serviceZones: faresZones.zones,
      vehicleFares: faresZones.fares,
    });
    showExportToast('অ্যাপ পাবলিশ কনফিগ বান্ডেল ডাউনলোড হয়েছে।');
  }

  function handleDownloadAssetLinks() {
    if (!ensureDownloadAuthorized()) return;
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
    if (!ensureDownloadAuthorized()) return;
    try {
      await downloadPublicAsset(urlPath, filename);
      showExportToast(`${filename} ডাউনলোড হয়েছে।`);
    } catch {
      if (filename === 'manifest.json') {
        downloadJsonFile('manifest.json', {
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
            { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        });
        showExportToast('manifest.json ডাউনলোড হয়েছে।');
      }
    }
  }

  // --- Admin Login / Office Gate / First-Run Claim / Forgot Password Gate ---
  if (!isAdminAuth) {
    const adminPasswordReady = isAdminPasswordConfigured();
    const recoveryPinConfigured = hasAdminRecoveryPin();
    if (!adminPasswordReady) {
      return (
        <div className="max-w-md mx-auto my-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                প্রথমবার অ্যাডমিন পাসওয়ার্ড সেটআপ
              </h2>
              <p className="text-xs text-slate-500">
                গতি রাইড · অফিস বস ও স্টাফ কন্ট্রোল সেন্টার
              </p>
            </div>
          </div>

          <form onSubmit={handleClaimAdminPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                অ্যাডমিন আইডি · Username
              </label>
              <input
                type="text"
                required
                value={setupUsername}
                onChange={(e) => setSetupUsername(e.target.value)}
                placeholder={getExpectedAdminUsername()}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                শক্তিশালী অ্যাডমিন পাসওয়ার্ড · New Admin Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="কমপক্ষে ৬ অক্ষরের শক্তিশালী পাসওয়ার্ড"
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                পাসওয়ার্ড নিশ্চিত করুন · Confirm Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                পাসওয়ার্ড রিকভারি পিন · Recovery PIN *
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  minLength={4}
                  value={setupRecoveryPin}
                  onChange={(e) => setSetupRecoveryPin(e.target.value)}
                  placeholder="পাসওয়ার্ড ভুলে গেলে রিসেটের জন্য পিন (কমপক্ষে ৪ অক্ষর)"
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {setupError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 space-y-2">
                <div>{setupError}</div>
                {setupError.includes('auth/unauthorized-domain') && (
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseConfig?.projectId || 'gen-lang-client-0742652011'}/authentication/settings`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center w-full h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                  >
                    Firebase Authorized Domains পেজ খুলুন ↗
                  </a>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={adminBusy}
              className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              {adminBusy ? 'সংরক্ষণ হচ্ছে...' : 'অ্যাডমিন পাসওয়ার্ড সেট ও প্রবেশ করুন'}
            </button>
          </form>

          {connectionMode === 'firestore' && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="text-center text-[11px] font-semibold text-slate-500">
                অথবা · অফিস বস / স্টাফ Google অ্যাকাউন্ট দিয়ে প্রবেশ করুন
              </div>
              <button
                type="button"
                disabled={googleAuthBusy}
                onClick={() => handleGoogleAdminDirectSignIn('setup')}
                className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
              >
                {googleAuthBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                )}
                <span>
                  {googleAuthBusy
                    ? 'অফিস অ্যাকাউন্ট যাচাই হচ্ছে...'
                    : 'অফিস Google অ্যাকাউন্ট দিয়ে প্রবেশ করুন (Boss & Staff)'}
                </span>
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100">
            <p className="text-[11px] text-slate-500 leading-relaxed">
              নিরাপত্তার জন্য পাসওয়ার্ড সল্টেড SHA-256 হ্যাশ হিসেবে সংরক্ষিত হয় এবং অ্যাডমিন প্যানেল থেকে বের হলে প্রতিবার পুনরায় প্রবেশের সময় পাসওয়ার্ড প্রয়োজন হবে।
            </p>
          </div>
        </div>
      );
    }

    if (adminAuthMode === 'forgot') {
      return (
        <div className="max-w-md mx-auto my-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  অ্যাডমিন পাসওয়ার্ড রিসেট
                </h2>
                <p className="text-xs text-slate-500">
                  Forgot Password · রিকভারি পিন বা Google অ্যাকাউন্ট যাচাই
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setAdminAuthMode('login');
                setForgotError('');
                setForgotNotice('');
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              লগইনে ফিরুন
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setForgotMethod('pin');
                setForgotError('');
              }}
              className={`h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                forgotMethod === 'pin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              রিকভারি পিন দিয়ে
            </button>
            <button
              type="button"
              onClick={() => {
                setForgotMethod('google');
                setForgotError('');
              }}
              className={`h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                forgotMethod === 'google'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Google অ্যাডমিন যাচাই
            </button>
          </div>

          {forgotMethod === 'pin' ? (
            !recoveryPinConfigured ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5 text-xs text-amber-900">
                <p className="font-semibold">
                  এই অ্যাডমিন অ্যাকাউন্টে এখনও রিকভারি পিন সেট করা নেই।
                </p>
                <p>
                  অনুগ্রহ করে &quot;Google অ্যাডমিন যাচাই&quot; পদ্ধতি ব্যবহার করে নতুন পাসওয়ার্ড ও রিকভারি পিন সেট করুন।
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMethod('google');
                    setForgotError('');
                  }}
                  className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                >
                  Google অ্যাডমিন অ্যাকাউন্ট দিয়ে রিসেট করুন →
                </button>
              </div>
            ) : (
              <form onSubmit={handleAdminForgotResetWithPin} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    অ্যাডমিন আইডি · Username
                  </label>
                  <input
                    type="text"
                    required
                    value={forgotUsername}
                    onChange={(e) => setForgotUsername(e.target.value)}
                    placeholder={getExpectedAdminUsername()}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    অ্যাডমিন রিকভারি পিন · Recovery PIN
                  </label>
                  <input
                    type="text"
                    required
                    value={forgotPin}
                    onChange={(e) => setForgotPin(e.target.value)}
                    placeholder="আপনার সেট করা রিকভারি পিন লিখুন"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      নতুন পাসওয়ার্ড (৬+ অক্ষর)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={forgotNewPass}
                      onChange={(e) => setForgotNewPass(e.target.value)}
                      placeholder="••••••"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      নিশ্চিত করুন · Confirm
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={forgotConfirmPass}
                      onChange={(e) => setForgotConfirmPass(e.target.value)}
                      placeholder="••••••"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {forgotError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    {forgotError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={adminBusy}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-xs cursor-pointer"
                >
                  {adminBusy ? 'যাচাই হচ্ছে...' : 'নতুন পাসওয়ার্ড সেট ও লগইন করুন'}
                </button>
              </form>
            )
          ) : (
            <div className="space-y-3.5">
              {!googleVerifiedEmail ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs text-slate-700">
                  <p className="leading-relaxed">
                    অনুমোদিত অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন-ইন যাচাই করলে সাথে সাথে নতুন পাসওয়ার্ড ও রিকভারি পিন সেট করতে পারবেন।
                  </p>
                  {forgotError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                      {forgotError}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={googleAuthBusy}
                    onClick={handleVerifyGoogleAdmin}
                    className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>
                      {googleAuthBusy
                        ? 'Google যাচাই চলছে...'
                        : 'Google অ্যাডমিন অ্যাকাউন্ট দিয়ে যাচাই করুন'}
                    </span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAdminGoogleReset} className="space-y-3">
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                    যাচাইকৃত অ্যাডমিন: অনুমোদিত Google অ্যাকাউন্ট
                  </div>
                  {forgotNotice && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                      {forgotNotice}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        নতুন পাসওয়ার্ড (৬+ অক্ষর)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={forgotNewPass}
                        onChange={(e) => setForgotNewPass(e.target.value)}
                        placeholder="••••••"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        নিশ্চিত করুন · Confirm
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={forgotConfirmPass}
                        onChange={(e) => setForgotConfirmPass(e.target.value)}
                        placeholder="••••••"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      নতুন রিকভারি পিন সেট করুন (ঐচ্ছিক, ৪+ অক্ষর)
                    </label>
                    <input
                      type="text"
                      value={forgotNewRecoveryPin}
                      onChange={(e) => setForgotNewRecoveryPin(e.target.value)}
                      placeholder="ভবিষ্যতের জন্য পিন সেট করুন"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  {forgotError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                      {forgotError}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={adminBusy}
                    className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-xs cursor-pointer"
                  >
                    {adminBusy ? 'সংরক্ষণ হচ্ছে...' : 'পাসওয়ার্ড রিসেট ও প্রবেশ করুন'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="max-w-md mx-auto my-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <img
            src="/icon.png"
            alt="গতি রাইড"
            className="w-11 h-11 rounded-2xl object-contain shrink-0 shadow-xs"
          />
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
              placeholder={getExpectedAdminUsername()}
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
                placeholder="অ্যাডমিন পাসওয়ার্ড লিখুন"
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
            disabled={adminBusy}
            className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            {adminBusy ? 'যাচাই করা হচ্ছে...' : 'লগইন করুন · Sign In'}
          </button>

          {connectionMode === 'firestore' && (
            <button
              type="button"
              disabled={googleAuthBusy}
              onClick={() => handleGoogleAdminDirectSignIn('login')}
              className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>
                {googleAuthBusy
                  ? 'অফিস অ্যাকাউন্ট যাচাই চলছে...'
                  : 'অফিস Google অ্যাকাউন্ট দিয়ে প্রবেশ করুন (Boss & Staff)'}
              </span>
            </button>
          )}

          <div className="flex items-center justify-center pt-1">
            <button
              type="button"
              onClick={() => {
                setAdminAuthMode('forgot');
                setForgotMethod(hasAdminRecoveryPin() ? 'pin' : 'google');
                setForgotError('');
                setForgotNotice('');
                setLoginError('');
              }}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>পাসওয়ার্ড ভুলে গেছেন? · Forgot Password?</span>
            </button>
          </div>
        </form>

        <div className="mt-4 pt-4 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed space-y-1">
          <div>
            সুরক্ষিত অফিস প্যানেল: শুধুমাত্র গতি রাইডের অফিস বস ও অনুমোদিত স্টাফ প্রবেশ করতে পারবেন। লাইভ ডাটাবেস পরিবর্তন করতে অফিস Google যাচাই প্রয়োজন।
          </div>
          <div className="text-emerald-700 font-semibold">
            নিরাপত্তা নীতি: প্যানেল থেকে একবার বের হলে বা পেজ রিফ্রেশ করলে প্রতিবার পুনরায় পাসওয়ার্ড দিয়ে প্রবেশ করতে হবে।
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Admin Header + Firestore Connection Status */}
      <header className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex items-center gap-3">
          <img
            src="/icon.png"
            alt="গতি রাইড"
            className="w-10 h-10 rounded-xl object-contain shrink-0 shadow-xs"
          />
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
            {connectionMode === 'firestore' && isFirebaseAdminConnected && (
              <>
                <span className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-semibold text-[11px]">
                  <ShieldCheck className="w-3 h-3" />
                  {isBossUser
                    ? 'অফিস বস · Boss'
                    : `স্টাফ · ${effectiveOfficeProfile?.name || 'Office Staff'}`}
                </span>
              </>
            )}
          </div>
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

          {canDownloadFiles ? (
            <>
              <button
                type="button"
                disabled={Boolean(zipProgress)}
                onClick={handleDownloadUserRiderZip}
                className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="শুধুমাত্র যাত্রী ও রাইডার অ্যাপের সম্পূর্ণ স্ট্যান্ডঅ্যালোন ZIP ডাউনলোড করুন"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>
                  {zipProgress ? `ZIP (${zipProgress.percent}%)` : 'যাত্রী-রাইডার (.ZIP)'}
                </span>
              </button>

              <button
                type="button"
                disabled={Boolean(zipProgress)}
                onClick={handleDownloadAdminStandaloneZip}
                className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:bg-slate-400 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="অফিস অ্যাডমিন প্যানেল ও সব লাইভ ডেটা ব্যাকআপ ZIP ডাউনলোড করুন"
              >
                <Archive className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {zipProgress ? `ZIP (${zipProgress.percent}%)` : 'অ্যাডমিন ও ডেটা (.ZIP)'}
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
            </>
          ) : (
            <span
              className="h-9 px-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-bold inline-flex items-center gap-1.5"
              title="ফাইল ও ZIP ডাউনলোডের জন্য অফিস বসের অনুমোদন প্রয়োজন"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>ডাউনলোড লকড (বসের অনুমতি প্রয়োজন)</span>
            </span>
          )}

          {isBossUser && (
            <button
              type="button"
              onClick={() => {
                if (!ensureAdminSession()) return;
                setConfirmDialog({
                  title: 'ডেমো ডাটাবেস রিসেট নিশ্চিত করুন',
                  message:
                    'ডেমো রিসেট করলে বর্তমান ব্রাউজারের লোকাল টেস্ট ডাটা পুনরায় ডিফল্ট অবস্থায় ফিরে যাবে। আপনি কি নিশ্চিত?',
                  confirmLabel: 'হ্যাঁ, রিসেট করুন',
                  danger: true,
                  onConfirm: async () => {
                    await onResetDemoData();
                    showExportToast('ডেমো ডাটা রিসেট করা হয়েছে।');
                  },
                });
              }}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              ডেমো রিসেট
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              explicitLogoutRef.current = true;
              setLoginMethod(null);
              setKpiDetailModal(null);
              setOfficeVerified(false);
              setVerifiedOfficeProfile(null);
              revokeAdminSession();
              onAdminAuthenticated(null);
              if (auth) {
                signOut(auth).catch(() => {});
              }
            }}
            className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            লগআউট
          </button>
        </div>
      </header>

      {/* Firebase RBAC Admin Verification Banner */}
      {connectionMode === 'firestore' && !isFirebaseAdminConnected && (
        <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                লাইভ ডাটাবেস পরিবর্তন (RBAC) সক্রিয় করতে অফিস Google অ্যাকাউন্ট যাচাই করুন
              </div>
              <div className="text-[11px] text-amber-800 mt-0.5">
                রাইডার অনুমোদন, ভাড়া পরিবর্তন, রাইড ডিসপ্যাচ ও কমিশন সেভ করার জন্য গতি রাইডের অফিস বস বা অনুমোদিত স্টাফ Google অ্যাকাউন্ট দিয়ে Firebase যাচাই প্রয়োজন।
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={googleAuthBusy}
            onClick={() => handleGoogleAdminDirectSignIn('banner')}
            className="h-9 px-3.5 rounded-xl bg-amber-900 hover:bg-amber-950 disabled:bg-amber-400 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>{googleAuthBusy ? 'যাচাই চলছে...' : 'অফিস Google যাচাই করুন'}</span>
          </button>
        </div>
      )}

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

      {/* Dashboard KPI Strip (Interactive Clickable Summary Cards) */}
      <section className="p-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 border-b border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setKpiDetailModal('passengers')}
          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 text-left hover:border-emerald-400 hover:bg-emerald-50/40 transition-all cursor-pointer flex flex-col justify-between group"
        >
          <div>
            <div className="text-[11px] font-medium text-slate-500">নিবন্ধিত যাত্রী · Passengers</div>
            <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
              {stats.totalPassengers}
            </div>
            <div className="text-[10px] text-slate-500 font-mono-nums mt-0.5">
              সক্রিয়: {stats.activeUsers} · ব্লক: {stats.blockedUsers}
            </div>
          </div>
          <div className="text-[10px] font-bold text-emerald-700 mt-2 opacity-80 group-hover:opacity-100">
            বিস্তারিত দেখুন →
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKpiDetailModal('riders')}
          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 text-left hover:border-emerald-400 hover:bg-emerald-50/40 transition-all cursor-pointer flex flex-col justify-between group"
        >
          <div>
            <div className="text-[11px] font-medium text-slate-500">নিবন্ধিত রাইডার · Riders</div>
            <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
              {stats.totalDrivers}
            </div>
            <div className="text-[10px] text-slate-500 font-mono-nums mt-0.5">
              অনলাইন: {stats.onlineDrivers} · অপেক্ষমাণ: {stats.pendingDrivers} · স্থগিত: {stats.suspendedDrivers}
            </div>
          </div>
          <div className="text-[10px] font-bold text-emerald-700 mt-2 opacity-80 group-hover:opacity-100">
            বিস্তারিত দেখুন →
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKpiDetailModal('active_rides')}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between group ${
            stats.activeEmergencyRides > 0
              ? 'border-rose-300 bg-rose-50/70 hover:bg-rose-100/70'
              : 'border-emerald-200 bg-emerald-50/60 hover:border-emerald-400 hover:bg-emerald-100/50'
          }`}
        >
          <div>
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
          <div
            className={`text-[10px] font-bold mt-2 opacity-80 group-hover:opacity-100 ${
              stats.activeEmergencyRides > 0 ? 'text-rose-800' : 'text-emerald-800'
            }`}
          >
            বিস্তারিত দেখুন →
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKpiDetailModal('completed_rides')}
          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 text-left hover:border-emerald-400 hover:bg-emerald-50/40 transition-all cursor-pointer flex flex-col justify-between group"
        >
          <div>
            <div className="text-[11px] font-medium text-slate-500">সম্পন্ন রাইড · Completed</div>
            <div className="text-2xl font-bold font-mono-nums text-slate-900 mt-1">
              {stats.completedRides}
            </div>
            <div className="text-[10px] text-slate-500 font-mono-nums mt-0.5">
              মোট বুকিং: {rides.length}
            </div>
          </div>
          <div className="text-[10px] font-bold text-emerald-700 mt-2 opacity-80 group-hover:opacity-100">
            বিস্তারিত দেখুন →
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKpiDetailModal('revenue')}
          className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60 text-left hover:border-emerald-400 hover:bg-emerald-100/50 transition-all cursor-pointer flex flex-col justify-between group"
        >
          <div>
            <div className="text-[11px] font-medium text-emerald-700">মোট আয় · Revenue</div>
            <div className="text-2xl font-bold font-mono-nums text-emerald-800 mt-1">
              ৳{stats.totalRevenue}
            </div>
            <div className="text-[10px] text-emerald-700 font-mono-nums mt-0.5">
              জোন: {faresZones.zones.filter((z) => z.active).length} সক্রিয়
            </div>
          </div>
          <div className="text-[10px] font-bold text-emerald-800 mt-2 opacity-80 group-hover:opacity-100">
            বিস্তারিত দেখুন →
          </div>
        </button>

        <button
          type="button"
          onClick={() => setKpiDetailModal('commission')}
          className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 text-left hover:border-amber-400 hover:bg-amber-100/70 transition-all cursor-pointer flex flex-col justify-between group"
        >
          <div>
            <div className="text-[11px] font-medium text-amber-800">
              প্ল্যাটফর্ম কমিশন · Commission
            </div>
            <div className="text-2xl font-bold font-mono-nums text-amber-900 mt-1">
              ৳{stats.totalCommission}
            </div>
            <div className="text-[10px] text-amber-800 font-mono-nums mt-0.5 font-semibold">
              {stats.commissionMode === 'fixed'
                ? `নির্দিষ্ট: ৳${stats.fixedCommissionAmount}/ট্রিপ`
                : `হার: ${stats.commissionRate}%`}{' '}
              · পরিশোধিত: ৳{stats.totalCommissionSettled}
            </div>
          </div>
          <div className="text-[10px] font-bold text-amber-900 mt-2 opacity-80 group-hover:opacity-100">
            বিস্তারিত দেখুন →
          </div>
        </button>
      </section>

      {/* Admin Sub-Navigation Tabs */}
      <nav className="px-5 py-2.5 border-b border-slate-200 flex gap-1.5 overflow-x-auto no-scrollbar bg-slate-50/50">
        {(
          [
            { id: 'rides', label: 'লাইভ মনিটর', icon: Activity },
            { id: 'passengers', label: 'যাত্রী ব্যবস্থাপনা', icon: Users },
            {
              id: 'drivers',
              label:
                stats.pendingDrivers > 0
                  ? `রাইডার (${stats.pendingDrivers} অপেক্ষমাণ)`
                  : 'রাইডার ব্যবস্থাপনা',
              icon: Car,
            },
            { id: 'fares', label: 'ভাড়া সেটিংস', icon: CheckCircle2 },
            {
              id: 'wallet',
              label:
                stats.pendingTopUpsCount > 0
                  ? `কমিশন ও ওয়ালেট (${stats.pendingTopUpsCount})`
                  : 'কমিশন ও ওয়ালেট',
              icon: Wallet,
            },
            {
              id: 'locations',
              label: `লোকেশন ম্যানেজমেন্ট (${locations.length})`,
              icon: LocateFixed,
            },
            { id: 'zones', label: `সার্ভিস জোন (${faresZones.zones.length})`, icon: MapPin },
            { id: 'staff', label: `অফিস বস ও স্টাফ (${staffAccounts.length})`, icon: Briefcase },
            { id: 'publish', label: 'ডাউনলোড ও পাবলিশ', icon: Rocket },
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

      {canDownloadFiles && lastZipDownload && (
        <div className="mx-5 mt-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-emerald-950">
            <div className="font-bold">ডাউনলোড লিংক প্রস্তুত: {lastZipDownload.filename}</div>
            <div className="text-[11px] text-emerald-800 mt-0.5">
              অটো-ডাউনলোড শুরু না হলে পাশের সবুজ বাটনে সরাসরি ক্লিক করুন।
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={lastZipDownload.url}
              target={lastZipDownload.url.startsWith('http') ? '_blank' : undefined}
              rel={lastZipDownload.url.startsWith('http') ? 'noopener noreferrer' : undefined}
              download={lastZipDownload.filename}
              className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>এখানে ক্লিক করে ডাউনলোড করুন</span>
            </a>
            <button
              type="button"
              onClick={() => setLastZipDownload(null)}
              className="w-8 h-8 rounded-lg border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-100 flex items-center justify-center cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {actionErrorBanner && (
        <div className="mx-5 mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center justify-between gap-2">
          <span>{actionErrorBanner}</span>
          <button
            type="button"
            onClick={() => setActionErrorBanner('')}
            className="p-1 rounded-lg hover:bg-rose-100 text-rose-700 cursor-pointer"
            aria-label="বার্তা বন্ধ করুন"
          >
            <X className="w-3.5 h-3.5" />
          </button>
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
                    { id: 'pending', label: 'অপেক্ষমাণ' },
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
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="মোবাইল, যাত্রী, রাইডার, প্লেট বা স্থান..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={rideDateFilter}
                    onChange={(e) => setRideDateFilter(e.target.value)}
                    aria-label="তারিখ অনুযায়ী ফিল্টার"
                    className="h-10 pl-8 pr-2 rounded-xl border border-slate-200 text-xs font-mono-nums text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                {(rideDateFilter || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRideDateFilter('');
                      setSearchQuery('');
                    }}
                    className="h-10 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    পরিষ্কার
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadRidesCsv(filteredRides)}
                  className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                    canDownloadFiles
                      ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                  title={canDownloadFiles ? 'CSV ডাউনলোড' : 'ডাউনলোডের জন্য বসের অনুমতি প্রয়োজন'}
                >
                  {canDownloadFiles ? (
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-amber-700" />
                  )}
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!ensureDownloadAuthorized()) return;
                    downloadJsonFile(`goti-ride-trips-${dateStamp()}.json`, filteredRides);
                    showExportToast('রাইড ডেটা JSON ডাউনলোড হয়েছে।');
                  }}
                  className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                    canDownloadFiles
                      ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                  title={canDownloadFiles ? 'JSON ডাউনলোড' : 'ডাউনলোডের জন্য বসের অনুমতি প্রয়োজন'}
                >
                  {canDownloadFiles ? (
                    <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-amber-700" />
                  )}
                  JSON
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-3.5 font-semibold">যাত্রী ও মোবাইল</th>
                    <th className="py-3 px-3.5 font-semibold">পিকআপ, গন্তব্য ও সময়</th>
                    <th className="py-3 px-3.5 font-semibold">গাড়ি ও পেমেন্ট</th>
                    <th className="py-3 px-3.5 font-semibold">নির্ধারিত রাইডার</th>
                    <th className="py-3 px-3.5 font-semibold text-right">ভাড়া ও কমিশন</th>
                    <th className="py-3 px-3.5 font-semibold">অবস্থা</th>
                    <th className="py-3 px-3.5 font-semibold text-right">অ্যাকশন · Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRides.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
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
                      const statusBn =
                        r.status === 'searching'
                          ? 'অপেক্ষমাণ'
                          : r.status === 'accepted'
                            ? 'গৃহীত (Accepted)'
                            : r.status === 'arrived'
                              ? 'রাইডার এসেছেন'
                              : r.status === 'on_trip'
                                ? 'ট্রিপ চলমান'
                                : r.status === 'completed'
                                  ? 'সম্পন্ন'
                                  : 'বাতিল';
                      const tripComm =
                        typeof r.commissionAmount === 'number'
                          ? r.commissionAmount
                          : calculateCommissionAmount(
                              r.fare,
                              stats.commissionRate,
                              stats.commissionMode,
                              stats.fixedCommissionAmount
                            );
                      const approvedDrivers = drivers
                        .filter((d) => d.status === 'approved')
                        .sort((a, b) => {
                          const aMatch = Number(a.vehicleType === r.vehicleType);
                          const bMatch = Number(b.vehicleType === r.vehicleType);
                          if (aMatch !== bMatch) return bMatch - aMatch;
                          return Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline));
                        });
                      const selectedAssignDriverId = rideAssignMap[r.id] || '';
                      const isRideBusy = rideActionBusyId === r.id;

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
                              {r.zone} · {(Number.isFinite(r.distanceKm) ? r.distanceKm : 0).toFixed(1)} কিমি
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono-nums mt-0.5">
                              {new Date(r.createdAt).toLocaleDateString('bn-BD', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}{' '}
                              ·{' '}
                              {new Date(r.createdAt).toLocaleTimeString('bn-BD', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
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
                              {r.paymentMethod === 'Cash'
                                ? 'ক্যাশ'
                                : r.paymentMethod === 'bKash'
                                  ? 'বিকাশ'
                                  : 'নগদ'}
                              {r.transactionId ? ` · ${r.transactionId}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            {r.driverName ? (
                              <>
                                <div className="font-medium text-slate-800">{r.driverName}</div>
                                <div className="text-[11px] text-slate-500 font-mono-nums">
                                  {r.driverPhone || '—'}
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono-nums">
                                  {r.driverVehicleNumber || '—'}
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
                                কমিশন: ৳{tripComm}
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
                                      : r.status === 'searching'
                                        ? 'text-amber-700'
                                        : 'text-blue-700'
                              }`}
                            >
                              {statusBn}
                            </span>
                            {r.ratingByPassenger && (
                              <div className="inline-flex items-center gap-0.5 text-[10px] text-amber-600 font-bold ml-1.5">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                {r.ratingByPassenger}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {r.status === 'searching' && onAdminAssignDriverToRide && (
                                <div className="inline-flex items-center gap-1">
                                  <select
                                    value={selectedAssignDriverId}
                                    onChange={(e) =>
                                      setRideAssignMap((prev) => ({
                                        ...prev,
                                        [r.id]: e.target.value,
                                      }))
                                    }
                                    className="h-7 max-w-[145px] px-1.5 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-800"
                                    aria-label="রাইডার নির্বাচন করুন"
                                  >
                                    <option value="">রাইডার বাছাই...</option>
                                    {approvedDrivers.map((ad) => (
                                      <option key={ad.id} value={ad.id}>
                                        {ad.name} ({ad.vehicleType}
                                        {ad.isOnline ? ' · অন' : ''})
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={isRideBusy || !selectedAssignDriverId}
                                    onClick={async () => {
                                      if (!ensureAdminSession() || !selectedAssignDriverId) return;
                                      const rbacOk = await ensureGoogleAdminForWrite('banner');
                                      if (!rbacOk) return;
                                      setRideActionBusyId(r.id);
                                      setActionErrorBanner('');
                                      try {
                                        await onAdminAssignDriverToRide(r.id, selectedAssignDriverId);
                                        setRideAssignMap((prev) => {
                                          const copy = { ...prev };
                                          delete copy[r.id];
                                          return copy;
                                        });
                                        showExportToast('রাইডে রাইডার নির্ধারণ করা হয়েছে।');
                                      } catch (err) {
                                        setActionErrorBanner(
                                          formatAdminError(err, 'রাইডার নির্ধারণ করা যায়নি।')
                                        );
                                      } finally {
                                        setRideActionBusyId(null);
                                      }
                                    }}
                                    className="h-7 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                    title="রাইডার নির্ধারণ করুন"
                                  >
                                    <Send className="w-3 h-3" />
                                    <span>দিন</span>
                                  </button>
                                </div>
                              )}

                              {onAdminUpdateRideStatus &&
                                (r.status === 'accepted' ||
                                  r.status === 'arrived' ||
                                  r.status === 'on_trip') && (
                                  <button
                                    type="button"
                                    disabled={isRideBusy}
                                    onClick={async () => {
                                      if (!ensureAdminSession()) return;
                                      const rbacOk = await ensureGoogleAdminForWrite('banner');
                                      if (!rbacOk) return;
                                      const nextStatus: RideStatus =
                                        r.status === 'accepted'
                                          ? 'arrived'
                                          : r.status === 'arrived'
                                            ? 'on_trip'
                                            : 'completed';
                                      setRideActionBusyId(r.id);
                                      setActionErrorBanner('');
                                      try {
                                        await onAdminUpdateRideStatus(r.id, nextStatus);
                                        showExportToast('রাইড স্ট্যাটাস আপডেট হয়েছে।');
                                      } catch (err) {
                                        setActionErrorBanner(
                                          formatAdminError(err, 'রাইড স্ট্যাটাস পরিবর্তন করা যায়নি।')
                                        );
                                      } finally {
                                        setRideActionBusyId(null);
                                      }
                                    }}
                                    className="h-7 px-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {r.status === 'accepted'
                                      ? 'এসেছেন'
                                      : r.status === 'arrived'
                                        ? 'ট্রিপ শুরু'
                                        : 'সম্পন্ন'}
                                  </button>
                                )}

                              {onAdminUpdateRideStatus &&
                                ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status) && (
                                  <button
                                    type="button"
                                    disabled={isRideBusy}
                                    onClick={() => {
                                      if (!ensureAdminSession()) return;
                                      setConfirmDialog({
                                        title: 'রাইড বাতিল নিশ্চিত করুন',
                                        message: `আপনি কি যাত্রী "${r.passengerName}"-এর (${r.pickup} → ${r.dropoff}) রাইডটি বাতিল করতে চান?`,
                                        confirmLabel: 'হ্যাঁ, বাতিল করুন',
                                        danger: true,
                                        onConfirm: async () => {
                                          const rbacOk = await ensureGoogleAdminForWrite('banner');
                                          if (!rbacOk) return;
                                          await onAdminUpdateRideStatus(r.id, 'cancelled');
                                          showExportToast('রাইডটি বাতিল করা হয়েছে।');
                                        },
                                      });
                                    }}
                                    className="h-7 px-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    বাতিল
                                  </button>
                                )}

                              {onAdminDeleteRide && (
                                <button
                                  type="button"
                                  disabled={isRideBusy}
                                  onClick={() => {
                                    if (!ensureAdminSession()) return;
                                    setConfirmDialog({
                                      title: 'রাইড রেকর্ড মুছে ফেলা নিশ্চিত করুন',
                                      message: `আপনি কি "${r.passengerName}"-এর (${r.pickup} → ${r.dropoff}) রাইডটি স্থায়ীভাবে মুছে ফেলতে চান?`,
                                      confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
                                      danger: true,
                                      onConfirm: async () => {
                                        const rbacOk = await ensureGoogleAdminForWrite('banner');
                                        if (!rbacOk) return;
                                        await onAdminDeleteRide(r.id);
                                        showExportToast('রাইড রেকর্ড মুছে ফেলা হয়েছে।');
                                      },
                                    });
                                  }}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                                  title="রাইড মুছে ফেলুন"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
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
                  placeholder={editingUserId ? 'অপরিবর্তিত রাখতে ফাঁকা রাখুন' : 'কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড'}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                />
              </div>
              {userFormError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
                  {userFormError}
                </div>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={userSaving}
                  className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-4 h-4" />
                  {userSaving
                    ? 'সংরক্ষণ হচ্ছে...'
                    : editingUserId
                      ? 'আপডেট করুন'
                      : 'যাত্রী যোগ করুন'}
                </button>
                {editingUserId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUserId(null);
                      setUserFormError('');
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
                    className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      canDownloadFiles
                        ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {canDownloadFiles ? (
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-amber-700" />
                    )}
                    CSV ডাউনলোড
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!ensureDownloadAuthorized()) return;
                      downloadJsonFile(
                        `goti-ride-passengers-${dateStamp()}.json`,
                        redactUsersForExport(users)
                      );
                      showExportToast('যাত্রী তালিকা JSON ডাউনলোড হয়েছে।');
                    }}
                    className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      canDownloadFiles
                        ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {canDownloadFiles ? (
                      <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-amber-700" />
                    )}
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
                      <td className="py-3 px-3.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPassengerDetailId(u.id)}
                          className="text-left font-semibold text-slate-900 hover:text-emerald-700 underline decoration-dotted decoration-slate-300 cursor-pointer"
                        >
                          {u.name}
                        </button>
                      </td>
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
                            onClick={() => setSelectedPassengerDetailId(u.id)}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="বিস্তারিত দেখুন"
                          >
                            <Eye className="w-3 h-3" />
                            <span>বিস্তারিত</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedPassengerDetailId(u.id)}
                            className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="যাত্রীর পাসওয়ার্ড পরিবর্তন বা রিসেট করুন"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>পাসওয়ার্ড</span>
                          </button>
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
                            onClick={async () => {
                              if (!ensureAdminSession()) return;
                              const rbacOk = await ensureGoogleAdminForWrite('banner');
                              if (!rbacOk) return;
                              setActionErrorBanner('');
                              try {
                                await onUpdateUser(u.id, {
                                  status: u.status === 'active' ? 'blocked' : 'active',
                                });
                              } catch (err) {
                                setActionErrorBanner(
                                  err instanceof Error
                                    ? err.message
                                    : 'যাত্রীর অবস্থা পরিবর্তন করা যায়নি।'
                                );
                              }
                            }}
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
                            onClick={() => {
                              if (!ensureAdminSession()) return;
                              setConfirmDialog({
                                title: 'যাত্রী মুছে ফেলা নিশ্চিত করুন',
                                message: `আপনি কি যাত্রী "${u.name}" (${u.phone})-কে স্থায়ীভাবে মুছে ফেলতে চান?`,
                                confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
                                danger: true,
                                onConfirm: async () => {
                                  const rbacOk = await ensureGoogleAdminForWrite('banner');
                                  if (!rbacOk) return;
                                  await onDeleteUser(u.id);
                                  if (editingUserId === u.id) {
                                    setEditingUserId(null);
                                    setUserForm({ name: '', phone: '', password: '' });
                                    setUserFormError('');
                                  }
                                  if (selectedPassengerDetailId === u.id) {
                                    setSelectedPassengerDetailId(null);
                                  }
                                  showExportToast(`যাত্রী "${u.name}"-কে মুছে ফেলা হয়েছে।`);
                                },
                              });
                            }}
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      এনআইডি নম্বর · NID {!editingDriverId && '*'}
                    </label>
                    <input
                      type="text"
                      required={!editingDriverId}
                      value={driverForm.nidNumber}
                      onChange={(e) => setDriverForm({ ...driverForm, nidNumber: e.target.value })}
                      placeholder="1994651401234"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      এলাকা · Service Area
                    </label>
                    <select
                      value={driverForm.serviceArea}
                      onChange={(e) => setDriverForm({ ...driverForm, serviceArea: e.target.value })}
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium"
                    >
                      {SERVICE_AREAS.map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                    </select>
                  </div>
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
                      placeholder={editingDriverId ? 'ফাঁকা রাখলে আগেরটি থাকবে' : 'কমপক্ষে ৪ অক্ষর'}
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
                      placeholder={editingDriverId ? 'ঐচ্ছিক' : 'কমপক্ষে ৪ অক্ষর'}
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
                    {driverForm.vehicleType === 'ভ্যান' || driverForm.vehicleType === 'ইজিবাইক'
                      ? 'গাড়ির / বডি নম্বর (ঐচ্ছিক)'
                      : 'নম্বর প্লেট · Number Plate *'}
                  </label>
                  <input
                    type="text"
                    required={
                      driverForm.vehicleType !== 'ভ্যান' && driverForm.vehicleType !== 'ইজিবাইক'
                    }
                    value={driverForm.vehicleNumber}
                    onChange={(e) =>
                      setDriverForm({ ...driverForm, vehicleNumber: e.target.value })
                    }
                    placeholder={
                      driverForm.vehicleType === 'ভ্যান' || driverForm.vehicleType === 'ইজিবাইক'
                        ? 'থাকলে লিখুন, না থাকলে ফাঁকা রাখুন'
                        : 'নড়াইল-ল-১২-০০০০'
                    }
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

                {driverForm.vehicleType === 'এ্যাম্বুলেন্স' && (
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
                )}

                {driverForm.vehicleType !== 'ভ্যান' && driverForm.vehicleType !== 'ইজিবাইক' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      ড্রাইভিং লাইসেন্স নম্বর — ঐচ্ছিক (যদি থাকে)
                    </label>
                    <input
                      type="text"
                      value={driverForm.licenseNumber}
                      onChange={(e) =>
                        setDriverForm({ ...driverForm, licenseNumber: e.target.value })
                      }
                      placeholder="লাইসেন্স না থাকলে ফাঁকা রাখুন"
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
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      অ্যাকাউন্ট স্ট্যাটাস · Status
                    </label>
                    <select
                      value={driverForm.status}
                      onChange={(e) =>
                        setDriverForm({
                          ...driverForm,
                          status: e.target.value as DriverStatus,
                        })
                      }
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                    >
                      <option value="approved">অনুমোদিত · Approved</option>
                      <option value="pending">অপেক্ষমাণ · Pending Approval</option>
                      {editingDriverId && (
                        <>
                          <option value="suspended">স্থগিত · Suspended</option>
                          <option value="blocked">ব্লকড · Blocked</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>

                {driverFormError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
                    {driverFormError}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={driverSaving}
                    className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Plus className="w-4 h-4" />
                    {driverSaving
                      ? 'সংরক্ষণ হচ্ছে...'
                      : editingDriverId
                        ? 'আপডেট করুন'
                        : 'রাইডার যোগ করুন'}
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
                          nidNumber: '',
                          serviceArea: SERVICE_AREAS[0],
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
                      className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        canDownloadFiles
                          ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {canDownloadFiles ? (
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-amber-700" />
                      )}
                      CSV ডাউনলোড
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!ensureDownloadAuthorized()) return;
                        downloadJsonFile(
                          `goti-ride-drivers-${dateStamp()}.json`,
                          redactDriversForExport(drivers)
                        );
                        showExportToast('রাইডার তালিকা JSON ডাউনলোড হয়েছে।');
                      }}
                      className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        canDownloadFiles
                          ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {canDownloadFiles ? (
                        <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-amber-700" />
                      )}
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

                {driverActionError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                      <span>{driverActionError}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {connectionMode === 'firestore' && !isFirebaseAdminConnected && (
                        <button
                          type="button"
                          disabled={googleAuthBusy}
                          onClick={() => handleGoogleAdminDirectSignIn('banner')}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {googleAuthBusy ? 'যাচাই চলছে...' : 'Google যাচাই করুন'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDriverActionError('')}
                        className="p-1 rounded-lg hover:bg-rose-100 text-rose-700 cursor-pointer"
                        aria-label="বার্তা বন্ধ করুন"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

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
                          const avgRating =
                            rInfo && rInfo.count > 0 && Number.isFinite(rInfo.total / rInfo.count)
                              ? (rInfo.total / rInfo.count).toFixed(1)
                              : null;
                          const fin = driverFinancialMap.get(d.id);
                          const isLight = d.vehicleType === 'ভ্যান' || d.vehicleType === 'ইজিবাইক';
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
                                <button
                                  type="button"
                                  onClick={() => setSelectedDriverDetailId(d.id)}
                                  className="text-left group cursor-pointer"
                                >
                                  <div className="font-semibold text-slate-900 group-hover:text-emerald-700 flex items-center gap-1.5">
                                    <span className="underline decoration-dotted decoration-slate-300 group-hover:decoration-emerald-500">
                                      {d.name}
                                    </span>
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
                                  <div className="text-[10px] text-slate-500 mt-0.5">
                                    নিবন্ধন:{' '}
                                    <span className="font-mono-nums font-semibold text-slate-700">
                                      {new Date(d.createdAt).toLocaleDateString('bn-BD')}
                                    </span>
                                    {d.serviceArea ? ` · ${d.serviceArea}` : ''}
                                  </div>
                                  {d.nidNumber && (
                                    <div className="text-[10px] text-slate-400 font-mono-nums">
                                      NID: {d.nidNumber}
                                    </div>
                                  )}
                                </button>
                              </td>
                              <td className="py-3 px-3.5">
                                <div className="font-semibold text-slate-800">{d.vehicleType}</div>
                                <div className="text-[11px] text-slate-600 font-mono-nums">
                                  {d.vehicleNumber || 'নম্বর নেই'}
                                </div>
                                {(d.vehicleModel || d.ambulanceCategory) && (
                                  <div className="text-[10px] text-slate-500 truncate max-w-[180px]">
                                    {d.vehicleModel || d.ambulanceCategory}
                                    {d.hospitalName ? ` · ${d.hospitalName}` : ''}
                                  </div>
                                )}
                                {!isLight && (
                                  <div className="text-[10px] font-mono-nums truncate max-w-[190px]">
                                    {d.licenseNumber ? (
                                      <span className="text-slate-500">
                                        ID/DL: {d.licenseNumber}
                                      </span>
                                    ) : (
                                      <span className="text-amber-700 font-medium">
                                        লাইসেন্স দেওয়া হয়নি / নেই
                                      </span>
                                    )}
                                    {d.seatCapacity ? ` · ${d.seatCapacity}` : ''}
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
                                {fin && (
                                  <div className="text-[10px] font-mono-nums text-slate-600 mt-0.5">
                                    ট্রিপ: {fin.completedCount} · আয়: ৳{fin.totalEarned} · পরিশোধ: ৳
                                    {fin.totalCommissionPaid} ·{' '}
                                    <span
                                      className={
                                        fin.remainingDue > 0
                                          ? 'text-rose-700 font-bold'
                                          : 'text-emerald-700 font-semibold'
                                      }
                                    >
                                      বকেয়া: ৳{fin.remainingDue}
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3.5 text-right">
                                <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedDriverDetailId(d.id)}
                                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    title="পূর্ণ তথ্য ও লেজার দেখুন · View Full Ledger"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>বিস্তারিত</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedDriverDetailId(d.id)}
                                    className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    title="রাইডারের পাসওয়ার্ড পরিবর্তন বা রিসেট করুন"
                                  >
                                    <KeyRound className="w-3 h-3" />
                                    <span>পাসওয়ার্ড</span>
                                  </button>
                                  {d.status !== 'approved' && (
                                    <button
                                      type="button"
                                      disabled={driverActionBusyId === d.id || googleAuthBusy}
                                      onClick={() => handleDriverStatusChange(d, 'approved')}
                                      className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 text-emerald-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                                      title="অনুমোদন দিন · Approve"
                                    >
                                      {driverActionBusyId === d.id ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <UserCheck className="w-3 h-3" />
                                      )}
                                      <span>
                                        {driverActionBusyId === d.id ? 'অপেক্ষা...' : 'Approve'}
                                      </span>
                                    </button>
                                  )}
                                  {d.status !== 'suspended' && (
                                    <button
                                      type="button"
                                      disabled={driverActionBusyId === d.id || googleAuthBusy}
                                      onClick={() => handleDriverStatusChange(d, 'suspended')}
                                      className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 disabled:opacity-60 text-amber-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                                      title="সাময়িক স্থগিত · Suspend"
                                    >
                                      <PauseCircle className="w-3 h-3" />
                                      <span>Suspend</span>
                                    </button>
                                  )}
                                  {d.status !== 'blocked' && (
                                    <button
                                      type="button"
                                      disabled={driverActionBusyId === d.id || googleAuthBusy}
                                      onClick={() => handleDriverStatusChange(d, 'blocked')}
                                      className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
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
                                        nidNumber: d.nidNumber || '',
                                        serviceArea: d.serviceArea || SERVICE_AREAS[0],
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
                                        status: d.status,
                                      });
                                    }}
                                    className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                                    title="সম্পাদনা"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!ensureAdminSession()) return;
                                      setConfirmDialog({
                                        title: 'রাইডার মুছে ফেলা নিশ্চিত করুন',
                                        message: `আপনি কি রাইডার "${d.name}" (${d.phone})-কে স্থায়ীভাবে মুছে ফেলতে চান?`,
                                        confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
                                        danger: true,
                                        onConfirm: async () => {
                                          await onDeleteDriver(d.id);
                                          if (editingDriverId === d.id) {
                                            setEditingDriverId(null);
                                            setDriverFormError('');
                                          }
                                          if (selectedDriverDetailId === d.id) {
                                            setSelectedDriverDetailId(null);
                                          }
                                          if (payCommissionDriver?.id === d.id) {
                                            setPayCommissionDriver(null);
                                          }
                                          showExportToast(`রাইডার "${d.name}"-কে মুছে ফেলা হয়েছে।`);
                                        },
                                      });
                                    }}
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

            {/* Full Rider Profile, Approval & Per-Driver Commission/Trip Ledger Modal */}
            {selectedDriverDetail && (() => {
              const fin = driverFinancialMap.get(selectedDriverDetail.id);
              const driverTrips = fin?.completedTrips || [];
              const driverPayments = fin?.payments || [];
              const isLight =
                selectedDriverDetail.vehicleType === 'ভ্যান' ||
                selectedDriverDetail.vehicleType === 'ইজিবাইক';

              return (
              <div
                className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
                onClick={() => setSelectedDriverDetailId(null)}
              >
                <div
                  className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <VehicleIcon
                          type={selectedDriverDetail.vehicleType}
                          className="w-8 h-6"
                        />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate">
                          {selectedDriverDetail.name} — রাইডার লেজার ও বিবরণ
                        </h4>
                        <div className="text-xs text-slate-500 font-mono-nums">
                          {selectedDriverDetail.phone} · {selectedDriverDetail.vehicleType} · নিবন্ধন:{' '}
                          {new Date(selectedDriverDetail.createdAt).toLocaleDateString('bn-BD', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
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

                  <div className="p-5 space-y-4 overflow-y-auto">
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
                      <span className="font-mono-nums text-[11px] text-slate-600 font-semibold">
                        নিবন্ধন তারিখ:{' '}
                        {new Date(selectedDriverDetail.createdAt).toLocaleDateString('bn-BD', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </span>
                    </div>

                    {/* Profile & Vehicle Details Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-3 rounded-xl border border-slate-200 bg-white">
                        <div className="text-[10px] text-slate-500">গাড়ির ধরন</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {selectedDriverDetail.vehicleType}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 bg-white">
                        <div className="text-[10px] text-slate-500">নম্বর প্লেট / বডি নম্বর</div>
                        <div className="font-bold font-mono-nums text-slate-900 mt-0.5">
                          {selectedDriverDetail.vehicleNumber || 'দেওয়া হয়নি'}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 bg-white">
                        <div className="text-[10px] text-slate-500">সার্ভিস এলাকা · Service Area</div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {selectedDriverDetail.serviceArea || 'নড়াইল'}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 bg-white">
                        <div className="text-[10px] text-slate-500">এনআইডি নম্বর · NID</div>
                        <div className="font-semibold font-mono-nums text-slate-900 mt-0.5">
                          {selectedDriverDetail.nidNumber || 'দেওয়া হয়নি'}
                        </div>
                      </div>
                      {!isLight && (
                        <>
                          <div className="p-3 rounded-xl border border-slate-200 bg-white">
                            <div className="text-[10px] text-slate-500">মডেল ও ব্র্যান্ড</div>
                            <div className="font-semibold text-slate-900 mt-0.5">
                              {selectedDriverDetail.vehicleModel || '—'}
                            </div>
                          </div>
                          <div className="p-3 rounded-xl border border-slate-200 bg-white">
                            <div className="text-[10px] text-slate-500">ড্রাইভিং লাইসেন্স</div>
                            <div className="font-semibold font-mono-nums text-slate-900 mt-0.5">
                              {selectedDriverDetail.licenseNumber ? (
                                selectedDriverDetail.licenseNumber
                              ) : (
                                <span className="text-amber-700 font-semibold">
                                  লাইসেন্স দেওয়া হয়নি / নেই
                                </span>
                              )}
                            </div>
                          </div>
                        </>
                      )}
                      {selectedDriverDetail.vehicleType === 'প্রাইভেট কার' && (
                        <div className="p-3 rounded-xl border border-slate-200 bg-white">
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
                          <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/50 col-span-2 sm:col-span-3">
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
                    </div>

                    {/* 5-Card Per-Driver Financial Ledger Summary */}
                    <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-slate-900">
                          রাইডার ট্রিপ ও কমিশন লেজার · Trip & Commission Ledger
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (detailPayOpen) {
                              setDetailPayOpen(false);
                            } else {
                              setDetailPayAmount(
                                String(fin && fin.remainingDue > 0 ? fin.remainingDue : 50)
                              );
                              setDetailPayError('');
                              setDetailPayNote('');
                              setDetailPayOpen(true);
                            }
                          }}
                          className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Coins className="w-3.5 h-3.5" />
                          <span>কমিশন পেমেন্ট রেকর্ড করুন</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
                        <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                          <div className="text-[10px] text-slate-500">সম্পন্ন ট্রিপ</div>
                          <div className="text-base font-extrabold font-mono-nums text-slate-900 mt-0.5">
                            {fin?.completedCount ?? 0} টি
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                          <div className="text-[10px] text-slate-500">মোট আয়</div>
                          <div className="text-base font-extrabold font-mono-nums text-slate-900 mt-0.5">
                            ৳{fin?.totalEarned ?? 0}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white border border-amber-200">
                          <div className="text-[10px] text-amber-800">মোট কমিশন</div>
                          <div className="text-base font-extrabold font-mono-nums text-amber-800 mt-0.5">
                            ৳{fin?.totalCommissionPayable ?? 0}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-emerald-100/70 border border-emerald-200">
                          <div className="text-[10px] text-emerald-900">পরিশোধিত</div>
                          <div className="text-base font-extrabold font-mono-nums text-emerald-800 mt-0.5">
                            ৳{fin?.totalCommissionPaid ?? 0}
                          </div>
                        </div>
                        <div
                          className={`p-2.5 rounded-xl border col-span-2 sm:col-span-1 ${
                            (fin?.remainingDue ?? 0) > 0
                              ? 'bg-rose-50 border-rose-200'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div
                            className={`text-[10px] ${
                              (fin?.remainingDue ?? 0) > 0 ? 'text-rose-700' : 'text-slate-500'
                            }`}
                          >
                            বকেয়া · Due
                          </div>
                          <div
                            className={`text-base font-extrabold font-mono-nums mt-0.5 ${
                              (fin?.remainingDue ?? 0) > 0 ? 'text-rose-700' : 'text-slate-700'
                            }`}
                          >
                            ৳{fin?.remainingDue ?? 0}
                          </div>
                        </div>
                      </div>

                      {detailPayOpen && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!ensureAdminSession()) return;
                            setDetailPayError('');
                            const amt = Math.round(Number(detailPayAmount));
                            if (!Number.isFinite(amt) || amt <= 0) {
                              setDetailPayError('সঠিক পরিমাণ লিখুন।');
                              return;
                            }
                            setDetailPayBusy(true);
                            try {
                              await onRecordCommissionPayment({
                                driver: selectedDriverDetail,
                                amount: amt,
                                method: detailPayMethod,
                                note: sanitizeText(detailPayNote, 160),
                              });
                              setDetailPayOpen(false);
                              setDetailPayNote('');
                              showExportToast(
                                `${selectedDriverDetail.name}-এর ৳${amt} কমিশন পেমেন্ট রেকর্ড হয়েছে।`
                              );
                            } catch (err) {
                              setDetailPayError(
                                err instanceof Error ? err.message : 'পেমেন্ট রেকর্ড করা যায়নি।'
                              );
                            } finally {
                              setDetailPayBusy(false);
                            }
                          }}
                          className="p-3 rounded-xl bg-white border border-emerald-300 space-y-2.5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                পরিমাণ (৳)
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={500000}
                                required
                                value={detailPayAmount}
                                onChange={(e) => setDetailPayAmount(e.target.value)}
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono-nums font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                মাধ্যম
                              </label>
                              <select
                                value={detailPayMethod}
                                onChange={(e) =>
                                  setDetailPayMethod(e.target.value as PaymentMethod)
                                }
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
                              >
                                <option value="Cash">নগদ (Cash)</option>
                                <option value="bKash">বিকাশ (bKash)</option>
                                <option value="Nagad">নগদ অ্যাপ (Nagad)</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                মন্তব্য (ঐচ্ছিক)
                              </label>
                              <input
                                type="text"
                                value={detailPayNote}
                                onChange={(e) => setDetailPayNote(e.target.value)}
                                placeholder="যেমন: নগদ পরিশোধ"
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                              />
                            </div>
                          </div>
                          {detailPayError && (
                            <div className="text-[11px] font-semibold text-rose-600">
                              {detailPayError}
                            </div>
                          )}
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setDetailPayOpen(false)}
                              className="h-8 px-3 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                            >
                              বাতিল
                            </button>
                            <button
                              type="submit"
                              disabled={detailPayBusy}
                              className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {detailPayBusy ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Per-Driver Completed Trips & Per-Trip Commission Table */}
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-900">
                        সম্পন্ন ট্রিপ ও প্রতি ট্রিপ কমিশন ({driverTrips.length})
                      </div>
                      {driverTrips.length === 0 ? (
                        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-500 text-center">
                          এই রাইডারের এখনও কোনো সম্পন্ন ট্রিপ নেই।
                        </div>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-56 overflow-y-auto">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                                <th className="py-2 px-3 font-semibold">তারিখ ও সময়</th>
                                <th className="py-2 px-3 font-semibold">রুট ও দূরত্ব</th>
                                <th className="py-2 px-3 font-semibold text-right">ট্রিপ ভাড়া</th>
                                <th className="py-2 px-3 font-semibold text-right">কমিশন</th>
                                <th className="py-2 px-3 font-semibold text-right">নিট আয়</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {driverTrips.map((r) => {
                                const safeFare = Number.isFinite(r.fare) && r.fare > 0 ? r.fare : 0;
                                const safeDist = Number.isFinite(r.distanceKm) ? r.distanceKm : 0;
                                const tripComm =
                                  typeof r.commissionAmount === 'number' && Number.isFinite(r.commissionAmount)
                                    ? r.commissionAmount
                                    : calculateCommissionAmount(
                                        safeFare,
                                        stats.commissionRate,
                                        stats.commissionMode,
                                        stats.fixedCommissionAmount
                                      );
                                return (
                                  <tr key={r.id} className="hover:bg-slate-50/60">
                                    <td className="py-2 px-3 font-mono-nums text-slate-600 whitespace-nowrap">
                                      {new Date(r.updatedAt).toLocaleDateString('bn-BD', {
                                        day: 'numeric',
                                        month: 'short',
                                        year: 'numeric',
                                      })}{' '}
                                      ·{' '}
                                      {new Date(r.updatedAt).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </td>
                                    <td className="py-2 px-3">
                                      <div className="font-semibold text-slate-800 truncate max-w-[200px]">
                                        {r.pickup} → {r.dropoff}
                                      </div>
                                      <div className="text-[10px] text-slate-500 font-mono-nums">
                                        {safeDist.toFixed(1)} কিমি · {r.passengerName}
                                      </div>
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono-nums font-bold text-slate-900">
                                      ৳{safeFare}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono-nums font-bold text-amber-700">
                                      ৳{tripComm}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono-nums font-bold text-emerald-700">
                                      ৳{Math.max(0, safeFare - tripComm)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Dated Commission Payment History Table */}
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-900">
                        কমিশন পরিশোধের ইতিহাস (তারিখসহ · {driverPayments.length})
                      </div>
                      {driverPayments.length === 0 ? (
                        <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-500 text-center">
                          এখনও কোনো কমিশন পেমেন্ট রেকর্ড করা হয়নি।
                        </div>
                      ) : (
                        <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-44 overflow-y-auto">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                                <th className="py-2 px-3 font-semibold">তারিখ ও সময়</th>
                                <th className="py-2 px-3 font-semibold">মাধ্যম</th>
                                <th className="py-2 px-3 font-semibold">মন্তব্য</th>
                                <th className="py-2 px-3 font-semibold text-right">পরিমাণ</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {driverPayments.map((cp) => (
                                <tr key={cp.id} className="hover:bg-slate-50/60">
                                  <td className="py-2 px-3 font-mono-nums text-slate-600 whitespace-nowrap">
                                    {new Date(cp.paidAt).toLocaleDateString('bn-BD', {
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                    })}{' '}
                                    ·{' '}
                                    {new Date(cp.paidAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </td>
                                  <td className="py-2 px-3 font-semibold text-slate-800">
                                    {cp.method === 'Cash'
                                      ? 'নগদ'
                                      : cp.method === 'bKash'
                                        ? 'বিকাশ'
                                        : 'নগদ অ্যাপ'}
                                  </td>
                                  <td className="py-2 px-3 text-slate-600">{cp.note || '—'}</td>
                                  <td className="py-2 px-3 text-right font-mono-nums font-bold text-emerald-700">
                                    ৳{cp.amount}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Rider Password Reset by Admin */}
                    <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                          <span>রাইডার লগইন পাসওয়ার্ড পরিবর্তন / রিসেট · Reset Rider Password</span>
                        </div>
                        <span className="text-[10px] font-mono-nums text-slate-500">
                          {isHashedPassword(selectedDriverDetail.password)
                            ? 'সুরক্ষিত (Protected)'
                            : `বর্তমান: ${selectedDriverDetail.password}`}
                        </span>
                      </div>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!ensureAdminSession() || driverResetBusy) return;
                          setDriverResetError('');
                          setDriverResetSuccess('');
                          const trimmed = driverResetPass.trim();
                          if (trimmed.length < 4) {
                            setDriverResetError('নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
                            return;
                          }
                          const rbacOk = await ensureGoogleAdminForWrite('detail');
                          if (!rbacOk) return;
                          setDriverResetBusy(true);
                          try {
                            await onUpdateDriver(selectedDriverDetail.id, { password: trimmed });
                            setDriverResetPass('');
                            setDriverResetSuccess(
                              `রাইডার "${selectedDriverDetail.name}"-এর নতুন লগইন পাসওয়ার্ড সফলভাবে সেট হয়েছে।`
                            );
                            showExportToast(
                              `রাইডার "${selectedDriverDetail.name}"-এর পাসওয়ার্ড আপডেট হয়েছে।`
                            );
                          } catch (err) {
                            setDriverResetError(
                              formatAdminError(err, 'রাইডারের পাসওয়ার্ড পরিবর্তন করা যায়নি।')
                            );
                          } finally {
                            setDriverResetBusy(false);
                          }
                        }}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <input
                          type="text"
                          value={driverResetPass}
                          onChange={(e) => setDriverResetPass(e.target.value)}
                          placeholder="নতুন পাসওয়ার্ড লিখুন (কমপক্ষে ৪ অক্ষর)"
                          className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-amber-200 bg-white text-xs font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <button
                          type="submit"
                          disabled={driverResetBusy || driverResetPass.trim().length < 4}
                          className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{driverResetBusy ? 'সেভ হচ্ছে...' : 'নতুন পাসওয়ার্ড সেট করুন'}</span>
                        </button>
                      </form>
                      {driverResetError && (
                        <div className="text-[11px] font-semibold text-rose-700">{driverResetError}</div>
                      )}
                      {driverResetSuccess && (
                        <div className="text-[11px] font-semibold text-emerald-800">{driverResetSuccess}</div>
                      )}
                    </div>

                    {/* Admin Note & Approval Action Bar */}
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          অ্যাডমিন নোট / যাচাই মন্তব্য · Admin Note (ঐচ্ছিক)
                        </label>
                        <input
                          type="text"
                          value={detailAdminNote}
                          onChange={(e) => setDetailAdminNote(e.target.value)}
                          placeholder="অনুমোদন বা বাতিলের কারণ লিখুন (ঐচ্ছিক)"
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs"
                        />
                      </div>

                      {connectionMode === 'firestore' && !isFirebaseAdminConnected && (
                        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            লাইভ ডাটাবেসে অনুমোদন সেভ করতে অনুমোদিত Google অ্যাডমিন অ্যাকাউন্ট যাচাই প্রয়োজন — নিচের বাটনে ক্লিক করলে যাচাই পপ-আপ খুলবে।
                          </span>
                          <button
                            type="button"
                            disabled={googleAuthBusy}
                            onClick={() => handleGoogleAdminDirectSignIn('banner')}
                            className="px-2.5 py-1 rounded-md bg-amber-900 hover:bg-amber-950 text-white text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            {googleAuthBusy ? 'যাচাই চলছে...' : 'এখনই যাচাই করুন'}
                          </button>
                        </div>
                      )}

                      {detailActionError && (
                        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700 flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                          <span>{detailActionError}</span>
                        </div>
                      )}

                      {detailActionSuccess && (
                        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                          <span>{detailActionSuccess}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {selectedDriverDetail.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={detailStatusBusy || googleAuthBusy}
                              onClick={() =>
                                handleDriverStatusChange(selectedDriverDetail, 'approved', {
                                  adminNote: sanitizeText(detailAdminNote, 200),
                                  fromDetailModal: true,
                                })
                              }
                              className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                            >
                              {detailStatusBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {detailStatusBusy
                                  ? 'অনুমোদন হচ্ছে...'
                                  : 'অনুমোদন দিন (Approve)'}
                              </span>
                            </button>
                          )}
                          {selectedDriverDetail.status !== 'suspended' && (
                            <button
                              type="button"
                              disabled={detailStatusBusy || googleAuthBusy}
                              onClick={() =>
                                handleDriverStatusChange(selectedDriverDetail, 'suspended', {
                                  adminNote: sanitizeText(detailAdminNote, 200),
                                  fromDetailModal: true,
                                })
                              }
                              className="h-9 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <PauseCircle className="w-3.5 h-3.5" />
                              <span>স্থগিত করুন (Suspend)</span>
                            </button>
                          )}
                          {selectedDriverDetail.status !== 'blocked' && (
                            <button
                              type="button"
                              disabled={detailStatusBusy || googleAuthBusy}
                              onClick={() =>
                                handleDriverStatusChange(selectedDriverDetail, 'blocked', {
                                  adminNote: sanitizeText(detailAdminNote, 200),
                                  fromDetailModal: true,
                                })
                              }
                              className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>বাতিল / ব্লক (Reject/Block)</span>
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (!ensureAdminSession()) return;
                            const targetId = selectedDriverDetail.id;
                            const targetName = selectedDriverDetail.name;
                            const targetPhone = selectedDriverDetail.phone;
                            setConfirmDialog({
                              title: 'রাইডার মুছে ফেলা নিশ্চিত করুন',
                              message: `আপনি কি রাইডার "${targetName}" (${targetPhone})-কে স্থায়ীভাবে মুছে ফেলতে চান?`,
                              confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
                              danger: true,
                              onConfirm: async () => {
                                setSelectedDriverDetailId(null);
                                await onDeleteDriver(targetId);
                                if (editingDriverId === targetId) {
                                  setEditingDriverId(null);
                                  setDriverFormError('');
                                }
                                if (payCommissionDriver?.id === targetId) {
                                  setPayCommissionDriver(null);
                                }
                                showExportToast(`রাইডার "${targetName}"-কে মুছে ফেলা হয়েছে।`);
                              },
                            });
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
              </div>
              );
            })()}
          </div>
        )}

        {/* 4. VEHICLE & FARE SETTINGS */}
        {tab === 'fares' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  ভাড়া সেটিংস ও ডাইনামিক প্রাইসিং · Fare Management
                </h3>
                <p className="text-xs text-slate-500">
                  বেস ভাড়া, প্রতি কিমি হার, সর্বনিম্ন ভাড়া ও উৎসব/পিক আওয়ার হার সমন্বয় করুন। সংরক্ষণের সাথে সাথে নতুন বুকিংয়ে কার্যকর হবে।
                </p>
              </div>
              <button
                type="button"
                disabled={faresSaving}
                onClick={handleSaveFares}
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shadow-xs"
              >
                <Save className="w-4 h-4" />
                <span>{faresSaving ? 'সংরক্ষণ হচ্ছে...' : 'ভাড়া সেটিংস সংরক্ষণ করুন'}</span>
              </button>
            </div>

            {faresError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {faresError}
              </div>
            )}

            {faresSavedNotice && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                নতুন ভাড়া সেটিংস সফলভাবে সংরক্ষিত হয়েছে! এখন থেকে সব নতুন রাইড বুকিংয়ে এই হার কার্যকর হবে (পূর্বের বুক করা/সম্পন্ন রাইডের ভাড়া অপরিবর্তিত থাকবে)।
              </div>
            )}

            {/* Global Dynamic Pricing & Rounding Card */}
            <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold text-emerald-950">
                    সার্বিক ভাড়া সমন্বয় ও রাউন্ডিং নীতি · Global Pricing Controls
                  </h4>
                  <p className="text-[11px] text-emerald-800">
                    সব গাড়ির ওপর একসাথে উৎসব ছাড়/বৃদ্ধি, রাতের/পিক চার্জ এবং টাকার রাউন্ডিং নির্ধারণ করুন
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Rounding Step */}
                <div className="p-3 rounded-xl bg-white border border-emerald-200/80 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-700">
                    ভাড়া রাউন্ডিং (৳)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { step: 1, label: 'সঠিক ৳১' },
                        { step: 5, label: 'নিকটতম ৳৫' },
                        { step: 10, label: 'নিকটতম ৳১০' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.step}
                        type="button"
                        onClick={() => setFareRoundingStepDraft(opt.step)}
                        className={`h-8 px-2 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                          fareRoundingStepDraft === opt.step
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Global Surge / Discount % */}
                <div className="p-3 rounded-xl bg-white border border-emerald-200/80 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-700">
                      উৎসব / বিশেষ ছাড় বা হার সমন্বয় (%)
                    </label>
                    <span
                      className={`text-[11px] font-mono-nums font-extrabold ${
                        globalAdjustmentDraft < 0
                          ? 'text-emerald-700'
                          : globalAdjustmentDraft > 0
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {globalAdjustmentDraft > 0
                        ? `+${globalAdjustmentDraft}%`
                        : `${globalAdjustmentDraft}%`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={-50}
                      max={200}
                      value={globalAdjustmentDraft}
                      onChange={(e) =>
                        setGlobalAdjustmentDraft(
                          Math.max(-50, Math.min(200, Math.round(Number(e.target.value) || 0)))
                        )
                      }
                      className="w-20 h-8 px-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-mono-nums font-bold"
                    />
                    <div className="flex gap-1 flex-wrap">
                      {[-10, 0, 15, 25].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setGlobalAdjustmentDraft(preset)}
                          className={`px-2 h-8 rounded-lg text-[10px] font-bold border cursor-pointer ${
                            globalAdjustmentDraft === preset
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {preset > 0 ? `+${preset}%` : preset === 0 ? 'স্বাভাবিক' : `${preset}%`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Night / Peak Charge */}
                <div className="p-3 rounded-xl bg-white border border-emerald-200/80 space-y-1.5">
                  <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 cursor-pointer">
                    <span>পিক / রাতের অতিরিক্ত চার্জ (৳)</span>
                    <input
                      type="checkbox"
                      checked={nightPeakEnabledDraft}
                      onChange={(e) => setNightPeakEnabledDraft(e.target.checked)}
                      className="w-4 h-4 rounded accent-emerald-600"
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={2000}
                      disabled={!nightPeakEnabledDraft}
                      value={nightPeakChargeDraft}
                      onChange={(e) =>
                        setNightPeakChargeDraft(
                          Math.max(0, Math.min(2000, Math.round(Number(e.target.value) || 0)))
                        )
                      }
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 disabled:opacity-50 text-xs font-mono-nums font-bold"
                      placeholder="যেমন: ২০"
                    />
                    <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                      {nightPeakEnabledDraft ? 'চালু' : 'বন্ধ'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Per-Vehicle Fare Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {faresDraft.map((fare, idx) => {
                const previewOptions = {
                  fareRoundingStep: fareRoundingStepDraft,
                  globalAdjustmentPercent: globalAdjustmentDraft,
                  nightPeakEnabled: nightPeakEnabledDraft,
                  nightPeakCharge: nightPeakChargeDraft,
                };
                const sample5Km = calculateFareBreakdown(fare, 5, previewOptions).finalFare;
                const sample10Km = calculateFareBreakdown(fare, 10, previewOptions).finalFare;
                const minFareVal = fare.minFare !== undefined ? fare.minFare : fare.baseFare;
                const vehicleAdjVal = fare.adjustmentPercent ?? 0;
                const vehicleExtraVal = fare.extraCharge ?? 0;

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
                      <div className="text-right font-mono-nums">
                        <div className="text-[11px] font-bold text-emerald-700">
                          ৫ কিমি: ৳{sample5Km}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          ১০ কিমি: ৳{sample10Km}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          বেস ভাড়া (৳)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50000}
                          value={fare.baseFare}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(50000, Number(e.target.value) || 0));
                            setFaresDraft((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, baseFare: val } : item))
                            );
                          }}
                          className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          প্রতি কিমি (৳/কিমি)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={5000}
                          value={fare.perKmRate}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(5000, Number(e.target.value) || 0));
                            setFaresDraft((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, perKmRate: val } : item
                              )
                            );
                          }}
                          className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          সর্বনিম্ন ভাড়া (৳)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50000}
                          value={minFareVal}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(50000, Number(e.target.value) || 0));
                            setFaresDraft((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, minFare: val } : item))
                            );
                          }}
                          className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          গাড়ির হার সমন্বয় (%)
                        </label>
                        <input
                          type="number"
                          min={-50}
                          max={200}
                          value={vehicleAdjVal}
                          onChange={(e) => {
                            const val = Math.max(
                              -50,
                              Math.min(200, Math.round(Number(e.target.value) || 0))
                            );
                            setFaresDraft((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, adjustmentPercent: val } : item
                              )
                            );
                          }}
                          className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        গাড়ির অতিরিক্ত / অপেক্ষা চার্জ (৳, ঐচ্ছিক)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={vehicleExtraVal}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(5000, Number(e.target.value) || 0));
                          setFaresDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, extraCharge: val } : item
                            )
                          );
                        }}
                        className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                      />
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
                  <span>মোট কমিশন ও পরিশোধ</span>
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-amber-950 mt-1">
                  ৳{stats.totalCommission}
                </div>
                <div className="text-[11px] text-amber-800 mt-0.5">
                  পরিশোধিত: ৳{stats.totalCommissionSettled} · বাকি: ৳
                  {Math.max(0, stats.totalCommission - stats.totalCommissionSettled)}
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/70">
                <div className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-emerald-700" />
                  <span>পেন্ডিং ওয়ালেট টপ-আপ</span>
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
                  <span>কম ব্যালেন্স রাইডার (৳{stats.minThreshold} নিচে)</span>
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

            {/* Rider Commission Financial Breakdown Table */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    রাইডার কমিশন ও আর্থিক হিসাব ({driverFinancialSummaries.length} জন)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    প্রতি রাইডারের সম্পন্ন ট্রিপ, মোট কমিশন, পরিশোধিত এবং বকেয়া হিসাব ও পেমেন্ট রেকর্ড করুন।
                  </p>
                </div>
              </div>

              {payCommissionDriver && (
                <form
                  onSubmit={handleSubmitCommissionPayment}
                  className="p-4 rounded-2xl border-2 border-emerald-500 bg-emerald-50/60 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-emerald-950">
                        কমিশন পেমেন্ট রেকর্ড করুন: {payCommissionDriver.name}
                      </div>
                      <div className="text-[11px] text-emerald-800 font-mono-nums">
                        {payCommissionDriver.phone} · {payCommissionDriver.vehicleType}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPayCommissionDriver(null)}
                      className="w-8 h-8 rounded-lg bg-white border border-emerald-200 text-slate-600 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        পরিশোধের পরিমাণ (৳)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={500000}
                        required
                        value={payCommissionAmount}
                        onChange={(e) => setPayCommissionAmount(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-emerald-200 bg-white text-xs font-mono-nums font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        পেমেন্ট মাধ্যম
                      </label>
                      <select
                        value={payCommissionMethod}
                        onChange={(e) => setPayCommissionMethod(e.target.value as PaymentMethod)}
                        className="w-full h-10 px-3 rounded-xl border border-emerald-200 bg-white text-xs font-semibold"
                      >
                        <option value="Cash">নগদ (Cash)</option>
                        <option value="bKash">বিকাশ (bKash)</option>
                        <option value="Nagad">নগদ অ্যাপ (Nagad)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        মন্তব্য (ঐচ্ছিক)
                      </label>
                      <input
                        type="text"
                        value={payCommissionNote}
                        onChange={(e) => setPayCommissionNote(e.target.value)}
                        placeholder="যেমন: সাপ্তাহিক কমিশন পরিশোধ"
                        className="w-full h-10 px-3 rounded-xl border border-emerald-200 bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPayCommissionDriver(null)}
                      className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      বাতিল
                    </button>
                    <button
                      type="submit"
                      disabled={payCommissionBusy}
                      className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {payCommissionBusy ? 'সংরক্ষণ হচ্ছে...' : 'পরিশোধিত হিসেবে সংরক্ষণ করুন'}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-3 px-3.5 font-semibold">রাইডার ও গাড়ি</th>
                      <th className="py-3 px-3.5 font-semibold text-right">সম্পন্ন ট্রিপ</th>
                      <th className="py-3 px-3.5 font-semibold text-right">মোট আয়</th>
                      <th className="py-3 px-3.5 font-semibold text-right">মোট কমিশন</th>
                      <th className="py-3 px-3.5 font-semibold text-right">পরিশোধিত</th>
                      <th className="py-3 px-3.5 font-semibold text-right">বাকি আছে</th>
                      <th className="py-3 px-3.5 font-semibold text-right">পেমেন্ট</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {driverFinancialSummaries.map((row) => (
                      <tr key={row.driver.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3.5">
                          <div className="font-semibold text-slate-900">{row.driver.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono-nums">
                            {row.driver.vehicleType} · {row.driver.phone}
                          </div>
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-nums font-semibold text-slate-800">
                          {row.completedCount} টি
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-nums font-semibold text-slate-900">
                          ৳{row.totalEarned}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-nums font-bold text-amber-800">
                          ৳{row.totalCommissionPayable}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-nums font-bold text-emerald-700">
                          ৳{row.totalCommissionPaid}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono-nums font-bold">
                          <span
                            className={
                              row.remainingDue > 0 ? 'text-rose-700' : 'text-slate-500'
                            }
                          >
                            ৳{row.remainingDue}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setPayCommissionDriver(row.driver);
                              setPayCommissionAmount(
                                String(row.remainingDue > 0 ? row.remainingDue : 50)
                              );
                              setPayCommissionMethod('Cash');
                              setPayCommissionNote('');
                            }}
                            className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            পেমেন্ট রেকর্ড করুন
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Commission & Payment Settings Form */}
              <form
                onSubmit={handleSaveWalletSettings}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 h-fit"
              >
                <div className="flex items-center gap-2 text-slate-900">
                  <Percent className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-sm font-bold">কমিশন নীতি ও পেমেন্ট সেটিংস</h3>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    কমিশন হিসাবের ধরন
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setCommissionModeDraft('percent')}
                      className={`h-8 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        commissionModeDraft === 'percent'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      শতাংশ (%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommissionModeDraft('fixed')}
                      className={`h-8 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        commissionModeDraft === 'fixed'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      নির্দিষ্ট ফি (৳)
                    </button>
                  </div>
                </div>

                {commissionModeDraft === 'percent' ? (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      কমিশন শতাংশ (%)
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
                ) : (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      প্রতি ট্রিপ নির্দিষ্ট কমিশন (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      required
                      value={fixedCommissionDraft}
                      onChange={(e) => setFixedCommissionDraft(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums font-bold"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    সর্বনিম্ন ওয়ালেট সীমা (৳)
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
                    অ্যাডমিন বিকাশ নম্বর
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
                    অ্যাডমিন নগদ নম্বর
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
                  disabled={walletSettingsSaving}
                  className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4" />
                  {walletSettingsSaving ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সংরক্ষণ করুন'}
                </button>
              </form>

              {/* Commission Payment Logs + Rider Top-Up Requests Queue */}
              <div className="lg:col-span-2 space-y-5">
                {/* Recent Commission Payment Logs */}
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    সাম্প্রতিক কমিশন পেমেন্ট লগ ({commissionPayments.length})
                  </h3>
                  {commissionPayments.length === 0 ? (
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 text-xs text-slate-500">
                      এখনও কোনো কমিশন পেমেন্ট রেকর্ড করা হয়নি।
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {commissionPayments.map((cp) => (
                        <div
                          key={cp.id}
                          className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900">
                              {cp.driverName}{' '}
                              <span className="font-mono-nums font-normal text-slate-500">
                                ({cp.driverPhone})
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              মাধ্যম:{' '}
                              {cp.method === 'Cash'
                                ? 'নগদ'
                                : cp.method === 'bKash'
                                  ? 'বিকাশ'
                                  : 'নগদ অ্যাপ'}
                              {cp.note ? ` · ${cp.note}` : ''} ·{' '}
                              <span className="font-mono-nums">
                                {new Date(cp.paidAt).toLocaleString('bn-BD')}
                              </span>
                            </div>
                          </div>
                          <span className="font-extrabold font-mono-nums text-emerald-700 shrink-0">
                            +৳{cp.amount}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      বিকাশ / নগদ টপ-আপ রিকোয়েস্ট ({walletTopUps.length})
                    </h3>
                  </div>

                  {walletTopUps.length === 0 ? (
                    <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50/40 text-center text-xs text-slate-500">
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
                </div>

                {/* Rider Wallets Table */}
                <div className="pt-2 space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    রাইডার ওয়ালেট ব্যালেন্স ({drivers.length})
                  </h3>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2.5 px-3 font-semibold">রাইডার</th>
                          <th className="py-2.5 px-3 font-semibold text-right">ব্যালেন্স</th>
                          <th className="py-2.5 px-3 font-semibold text-right">মোট কাটা কমিশন</th>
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
                                  onClick={async () => {
                                    if (!ensureAdminSession()) return;
                                    setWalletActionError('');
                                    try {
                                      await onUpdateDriver(d.id, { walletBalance: bal + 100 });
                                      showExportToast(`${d.name}-এর ওয়ালেটে +৳১০০ যোগ করা হয়েছে।`);
                                    } catch (err) {
                                      setWalletActionError(
                                        err instanceof Error ? err.message : 'ওয়ালেট ব্যালেন্স যোগ করা যায়নি।'
                                      );
                                    }
                                  }}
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

        {/* 4.75. CUSTOM LOCATIONS MANAGEMENT */}
        {tab === 'locations' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleSaveCustomLocation}
              className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 h-fit"
            >
              <h3 className="text-sm font-bold text-slate-900">
                নতুন লোকেশন / স্ট্যান্ড যোগ করুন
              </h3>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  এলাকা / স্ট্যান্ডের বাংলা নাম *
                </label>
                <input
                  type="text"
                  required
                  value={locationForm.nameBn}
                  onChange={(e) => setLocationForm({ ...locationForm, nameBn: e.target.value })}
                  placeholder="যেমন: নড়াইল সরকারি ভিক্টোরিয়া কলেজ মোড়"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ইংরেজি নাম (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={locationForm.nameEn}
                  onChange={(e) => setLocationForm({ ...locationForm, nameEn: e.target.value })}
                  placeholder="যেমন: Victoria College More"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  সার্চ কিওয়ার্ড (বাংলা ও ইংরেজি বানান, ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={locationForm.searchKeywords}
                  onChange={(e) =>
                    setLocationForm({ ...locationForm, searchKeywords: e.target.value })
                  }
                  placeholder="যেমন: Noldi Bazar, Naldi, Lohagara, নলদী বাজার"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    উপজেলা *
                  </label>
                  <select
                    value={locationForm.upazila}
                    onChange={(e) => {
                      const nextUpazila = e.target.value;
                      const jessoreUpazilas = [
                        'যশোর সদর',
                        'শার্শা',
                        'মনিরামপুর',
                        'কেশবপুর',
                        'ঝিকরগাছা',
                        'চৌগাছা',
                        'বাঘারপাড়া',
                        'অভয়নগর',
                      ];
                      const khulnaUpazilas = [
                        'খুলনা সদর',
                        'সোনাডাঙ্গা',
                        'দৌলতপুর',
                        'খালিশপুর',
                        'ফুলতলা',
                        'ডুমুরিয়া',
                        'রূপসা',
                        'বটিয়াঘাটা',
                        'তেরখাদা',
                        'দাকোপ',
                        'কয়রা',
                        'পাইকগাছা',
                      ];
                      const gopalganjUpazilas = [
                        'গোপালগঞ্জ সদর',
                        'কোটালীপাড়া',
                        'টুঙ্গিপাড়া',
                        'মুকসুদপুর',
                        'কাশিয়ানী',
                      ];
                      const narailUpazilas = ['নড়াইল সদর', 'লোহাগড়া', 'কালিয়া'];
                      const nextDistrict = jessoreUpazilas.includes(nextUpazila)
                        ? 'যশোর'
                        : khulnaUpazilas.includes(nextUpazila)
                          ? 'খুলনা'
                          : gopalganjUpazilas.includes(nextUpazila)
                            ? 'গোপালগঞ্জ'
                            : narailUpazilas.includes(nextUpazila)
                              ? 'নড়াইল'
                              : locationForm.district;
                      setLocationForm({
                        ...locationForm,
                        upazila: nextUpazila,
                        district: nextDistrict,
                      });
                    }}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium"
                  >
                    <optgroup label="নড়াইল জেলা">
                      <option value="নড়াইল সদর">নড়াইল সদর</option>
                      <option value="লোহাগড়া">লোহাগড়া</option>
                      <option value="কালিয়া">কালিয়া</option>
                    </optgroup>
                    <optgroup label="যশোর জেলা">
                      <option value="যশোর সদর">যশোর সদর</option>
                      <option value="শার্শা">শার্শা</option>
                      <option value="মনিরামপুর">মনিরামপুর</option>
                      <option value="কেশবপুর">কেশবপুর</option>
                      <option value="ঝিকরগাছা">ঝিকরগাছা</option>
                      <option value="চৌগাছা">চৌগাছা</option>
                      <option value="বাঘারপাড়া">বাঘারপাড়া</option>
                      <option value="অভয়নগর">অভয়নগর</option>
                    </optgroup>
                    <optgroup label="খুলনা জেলা">
                      <option value="খুলনা সদর">খুলনা সদর</option>
                      <option value="সোনাডাঙ্গা">সোনাডাঙ্গা</option>
                      <option value="দৌলতপুর">দৌলতপুর</option>
                      <option value="খালিশপুর">খালিশপুর</option>
                      <option value="ফুলতলা">ফুলতলা</option>
                      <option value="ডুমুরিয়া">ডুমুরিয়া</option>
                      <option value="রূপসা">রূপসা</option>
                      <option value="বটিয়াঘাটা">বটিয়াঘাটা</option>
                      <option value="তেরখাদা">তেরখাদা</option>
                      <option value="দাকোপ">দাকোপ</option>
                      <option value="কয়রা">কয়রা</option>
                      <option value="পাইকগাছা">পাইকগাছা</option>
                    </optgroup>
                    <optgroup label="গোপালগঞ্জ জেলা">
                      <option value="গোপালগঞ্জ সদর">গোপালগঞ্জ সদর</option>
                      <option value="কোটালীপাড়া">কোটালীপাড়া</option>
                      <option value="টুঙ্গিপাড়া">টুঙ্গিপাড়া</option>
                      <option value="মুকসুদপুর">মুকসুদপুর</option>
                      <option value="কাশিয়ানী">কাশিয়ানী</option>
                    </optgroup>
                    <option value="অন্যান্য">অন্যান্য</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    জেলা
                  </label>
                  <input
                    type="text"
                    value={locationForm.district}
                    onChange={(e) => setLocationForm({ ...locationForm, district: e.target.value })}
                    placeholder="নড়াইল / যশোর"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600">
                    স্থানাঙ্ক (ঐচ্ছিক)
                  </span>
                  <button
                    type="button"
                    disabled={locationGpsBusy}
                    onClick={handleFillLocationGps}
                    className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    {locationGpsBusy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <LocateFixed className="w-3 h-3" />
                    )}
                    <span>বর্তমান GPS থেকে নিন</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={locationForm.lat}
                    onChange={(e) => setLocationForm({ ...locationForm, lat: e.target.value })}
                    placeholder="অক্ষাংশ (23.1656)"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                  />
                  <input
                    type="text"
                    value={locationForm.lng}
                    onChange={(e) => setLocationForm({ ...locationForm, lng: e.target.value })}
                    placeholder="দ্রাঘিমাংশ (89.5067)"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ল্যান্ডমার্ক নোট (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={locationForm.landmarkNote}
                  onChange={(e) =>
                    setLocationForm({ ...locationForm, landmarkNote: e.target.value })
                  }
                  placeholder="যেমন: প্রধান গেটের সামনে বা মেইন রোড মোড়"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={locationForm.active}
                  onChange={(e) => setLocationForm({ ...locationForm, active: e.target.checked })}
                  className="w-4 h-4 rounded accent-emerald-600"
                />
                <span>যাত্রী সার্চ সাজেশনে সক্রিয় রাখুন</span>
              </label>

              {locationFormError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {locationFormError}
                </div>
              )}

              <button
                type="submit"
                disabled={locationSaving}
                className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {locationSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>লোকেশন সংরক্ষণ করুন</span>
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3 h-fit">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  সংরক্ষিত স্থানীয় লোকেশনসমূহ ({filteredLocations.length})
                </span>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={locationSearchQuery}
                    onChange={(e) => setLocationSearchQuery(e.target.value)}
                    placeholder="বাংলা বা ইংরেজিতে লোকেশন খুঁজুন..."
                    className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {locationListError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {locationListError}
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-3 px-3.5 font-semibold">স্থান ও নোট</th>
                      <th className="py-3 px-3.5 font-semibold">উপজেলা ও জেলা</th>
                      <th className="py-3 px-3.5 font-semibold">GPS স্থানাঙ্ক</th>
                      <th className="py-3 px-3.5 font-semibold">অবস্থা</th>
                      <th className="py-3 px-3.5 font-semibold text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLocations.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          কোনো কাস্টম লোকেশন পাওয়া যায়নি।
                        </td>
                      </tr>
                    ) : (
                      filteredLocations.map((loc) => (
                        <tr key={loc.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3.5">
                            <div className="font-bold text-slate-900">{loc.nameBn}</div>
                            {loc.nameEn && (
                              <div className="text-[11px] text-slate-500">{loc.nameEn}</div>
                            )}
                            {loc.searchKeywords && (
                              <div className="text-[10px] text-emerald-700/80 mt-0.5 line-clamp-1">
                                কিওয়ার্ড: {loc.searchKeywords}
                              </div>
                            )}
                            {loc.landmarkNote && (
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {loc.landmarkNote}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="font-semibold text-slate-800">{loc.upazila}</div>
                            <div className="text-[11px] text-slate-500">{loc.district}</div>
                          </td>
                          <td className="py-3 px-3.5 font-mono-nums text-[11px] text-slate-600">
                            {typeof loc.lat === 'number' &&
                            Number.isFinite(loc.lat) &&
                            typeof loc.lng === 'number' &&
                            Number.isFinite(loc.lng)
                              ? `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`
                              : 'নির্ধারিত নয়'}
                          </td>
                          <td className="py-3 px-3.5">
                            <button
                              type="button"
                              onClick={() => handleToggleLocationActive(loc)}
                              className={`text-xs font-bold cursor-pointer ${
                                loc.active ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {loc.active ? 'সক্রিয়' : 'বন্ধ'}
                            </button>
                          </td>
                          <td className="py-3 px-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditLocationModal(loc)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                title="সম্পাদনা করুন"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>এডিট</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!ensureAdminSession()) return;
                                  setConfirmDialog({
                                    title: 'লোকেশন মুছে ফেলা নিশ্চিত করুন',
                                    message: `আপনি কি লোকেশন "${loc.nameBn}"-কে তালিকা থেকে মুছে ফেলতে চান?`,
                                    confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
                                    danger: true,
                                    onConfirm: async () => {
                                      await handleDeleteCustomLocation(loc);
                                    },
                                  });
                                }}
                                className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="মুছে ফেলুন"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Dedicated Edit Location Modal */}
            {editingLocationId && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
                role="dialog"
                aria-modal="true"
                aria-label="লোকেশন সম্পাদনা"
              >
                <form
                  onSubmit={handleUpdateLocationSubmit}
                  className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-3.5 max-h-[90vh] overflow-y-auto"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        লোকেশন সম্পাদনা করুন
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        পরিবর্তন সংরক্ষণ করলে সাথে সাথে যাত্রী সার্চে আপডেট হবে
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLocationId(null);
                        setEditLocationError('');
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                      aria-label="বন্ধ করুন"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      এলাকা / স্ট্যান্ডের বাংলা নাম *
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={editLocationForm.nameBn}
                      onChange={(e) =>
                        setEditLocationForm({ ...editLocationForm, nameBn: e.target.value })
                      }
                      placeholder="বাংলা নাম লিখুন"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      ইংরেজি নাম (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={editLocationForm.nameEn}
                      onChange={(e) =>
                        setEditLocationForm({ ...editLocationForm, nameEn: e.target.value })
                      }
                      placeholder="ইংরেজি নাম লিখুন"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      সার্চ কিওয়ার্ড (বাংলা ও ইংরেজি বানান, ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={editLocationForm.searchKeywords}
                      onChange={(e) =>
                        setEditLocationForm({
                          ...editLocationForm,
                          searchKeywords: e.target.value,
                        })
                      }
                      placeholder="যেমন: Noldi Bazar, Naldi, Lohagara, নলদী বাজার"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        উপজেলা *
                      </label>
                      <select
                        value={editLocationForm.upazila}
                        onChange={(e) => {
                          const nextUpazila = e.target.value;
                          const jessoreUpazilas = [
                            'যশোর সদর',
                            'শার্শা',
                            'মনিরামপুর',
                            'কেশবপুর',
                            'ঝিকরগাছা',
                            'চৌগাছা',
                            'বাঘারপাড়া',
                            'অভয়নগর',
                          ];
                          const khulnaUpazilas = [
                            'খুলনা সদর',
                            'সোনাডাঙ্গা',
                            'দৌলতপুর',
                            'খালিশপুর',
                            'ফুলতলা',
                            'ডুমুরিয়া',
                            'রূপসা',
                            'বটিয়াঘাটা',
                            'তেরখাদা',
                            'দাকোপ',
                            'কয়রা',
                            'পাইকগাছা',
                          ];
                          const gopalganjUpazilas = [
                            'গোপালগঞ্জ সদর',
                            'কোটালীপাড়া',
                            'টুঙ্গিপাড়া',
                            'মুকসুদপুর',
                            'কাশিয়ানী',
                          ];
                          const narailUpazilas = ['নড়াইল সদর', 'লোহাগড়া', 'কালিয়া'];
                          const nextDistrict = jessoreUpazilas.includes(nextUpazila)
                            ? 'যশোর'
                            : khulnaUpazilas.includes(nextUpazila)
                              ? 'খুলনা'
                              : gopalganjUpazilas.includes(nextUpazila)
                                ? 'গোপালগঞ্জ'
                                : narailUpazilas.includes(nextUpazila)
                                  ? 'নড়াইল'
                                  : editLocationForm.district;
                          setEditLocationForm({
                            ...editLocationForm,
                            upazila: nextUpazila,
                            district: nextDistrict,
                          });
                        }}
                        className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium"
                      >
                        <optgroup label="নড়াইল জেলা">
                          <option value="নড়াইল সদর">নড়াইল সদর</option>
                          <option value="লোহাগড়া">লোহাগড়া</option>
                          <option value="কালিয়া">কালিয়া</option>
                        </optgroup>
                        <optgroup label="যশোর জেলা">
                          <option value="যশোর সদর">যশোর সদর</option>
                          <option value="শার্শা">শার্শা</option>
                          <option value="মনিরামপুর">মনিরামপুর</option>
                          <option value="কেশবপুর">কেশবপুর</option>
                          <option value="ঝিকরগাছা">ঝিকরগাছা</option>
                          <option value="চৌগাছা">চৌগাছা</option>
                          <option value="বাঘারপাড়া">বাঘারপাড়া</option>
                          <option value="অভয়নগর">অভয়নগর</option>
                        </optgroup>
                        <optgroup label="খুলনা জেলা">
                          <option value="খুলনা সদর">খুলনা সদর</option>
                          <option value="সোনাডাঙ্গা">সোনাডাঙ্গা</option>
                          <option value="দৌলতপুর">দৌলতপুর</option>
                          <option value="খালিশপুর">খালিশপুর</option>
                          <option value="ফুলতলা">ফুলতলা</option>
                          <option value="ডুমুরিয়া">ডুমুরিয়া</option>
                          <option value="রূপসা">রূপসা</option>
                          <option value="বটিয়াঘাটা">বটিয়াঘাটা</option>
                          <option value="তেরখাদা">তেরখাদা</option>
                          <option value="দাকোপ">দাকোপ</option>
                          <option value="কয়রা">কয়রা</option>
                          <option value="পাইকগাছা">পাইকগাছা</option>
                        </optgroup>
                        <optgroup label="গোপালগঞ্জ জেলা">
                          <option value="গোপালগঞ্জ সদর">গোপালগঞ্জ সদর</option>
                          <option value="কোটালীপাড়া">কোটালীপাড়া</option>
                          <option value="টুঙ্গিপাড়া">টুঙ্গিপাড়া</option>
                          <option value="মুকসুদপুর">মুকসুদপুর</option>
                          <option value="কাশিয়ানী">কাশিয়ানী</option>
                        </optgroup>
                        <option value="অন্যান্য">অন্যান্য</option>
                        {![
                          'নড়াইল সদর',
                          'লোহাগড়া',
                          'কালিয়া',
                          'যশোর সদর',
                          'শার্শা',
                          'মনিরামপুর',
                          'কেশবপুর',
                          'ঝিকরগাছা',
                          'চৌগাছা',
                          'বাঘারপাড়া',
                          'অভয়নগর',
                          'খুলনা সদর',
                          'সোনাডাঙ্গা',
                          'দৌলতপুর',
                          'খালিশপুর',
                          'ফুলতলা',
                          'ডুমুরিয়া',
                          'রূপসা',
                          'বটিয়াঘাটা',
                          'তেরখাদা',
                          'দাকোপ',
                          'কয়রা',
                          'পাইকগাছা',
                          'গোপালগঞ্জ সদর',
                          'কোটালীপাড়া',
                          'টুঙ্গিপাড়া',
                          'মুকসুদপুর',
                          'কাশিয়ানী',
                          'অন্যান্য',
                        ].includes(editLocationForm.upazila) &&
                          editLocationForm.upazila && (
                            <option value={editLocationForm.upazila}>
                              {editLocationForm.upazila}
                            </option>
                          )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        জেলা
                      </label>
                      <input
                        type="text"
                        value={editLocationForm.district}
                        onChange={(e) =>
                          setEditLocationForm({ ...editLocationForm, district: e.target.value })
                        }
                        placeholder="নড়াইল / যশোর"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-600">
                        GPS স্থানাঙ্ক (ঐচ্ছিক)
                      </span>
                      <button
                        type="button"
                        disabled={editLocationGpsBusy}
                        onClick={handleFillEditLocationGps}
                        className="text-[11px] font-bold text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {editLocationGpsBusy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <LocateFixed className="w-3 h-3" />
                        )}
                        <span>বর্তমান GPS থেকে নিন</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editLocationForm.lat}
                        onChange={(e) =>
                          setEditLocationForm({ ...editLocationForm, lat: e.target.value })
                        }
                        placeholder="অক্ষাংশ (23.1656)"
                        className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                      />
                      <input
                        type="text"
                        value={editLocationForm.lng}
                        onChange={(e) =>
                          setEditLocationForm({ ...editLocationForm, lng: e.target.value })
                        }
                        placeholder="দ্রাঘিমাংশ (89.5067)"
                        className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      ল্যান্ডমার্ক নোট (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={editLocationForm.landmarkNote}
                      onChange={(e) =>
                        setEditLocationForm({ ...editLocationForm, landmarkNote: e.target.value })
                      }
                      placeholder="যেমন: প্রধান গেটের সামনে বা মেইন রোড মোড়"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editLocationForm.active}
                      onChange={(e) =>
                        setEditLocationForm({ ...editLocationForm, active: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-emerald-600"
                    />
                    <span>যাত্রী সার্চ সাজেশনে সক্রিয় রাখুন</span>
                  </label>

                  {editLocationError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                      {editLocationError}
                    </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={editLocationSaving}
                      className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {editLocationSaving ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>আপডেট সংরক্ষণ করুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLocationId(null);
                        setEditLocationError('');
                      }}
                      className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                    >
                      বাতিল
                    </button>
                  </div>
                </form>
              </div>
            )}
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
              {zoneError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
                  {zoneError}
                </div>
              )}
              <button
                type="submit"
                disabled={zoneBusy}
                className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" />
                {zoneBusy ? 'যোগ হচ্ছে...' : 'জোন যোগ করুন · Add Zone'}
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
                          onClick={() => {
                            if (!ensureAdminSession()) return;
                            setConfirmDialog({
                              title: 'সার্ভিস জোন মুছে ফেলা নিশ্চিত করুন',
                              message: `আপনি কি সার্ভিস জোন "${z.nameBn}"-কে মুছে ফেলতে চান?`,
                              confirmLabel: 'হ্যাঁ, মুছুন',
                              danger: true,
                              onConfirm: async () => {
                                await handleDeleteZone(z.id);
                              },
                            });
                          }}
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
            {!canDownloadFiles ? (
              <div className="p-6 rounded-2xl border-2 border-amber-300 bg-amber-50/80 space-y-3 text-center">
                <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  ডাউনলোড ও ব্যাকআপ অনুমোদন বন্ধ রয়েছে
                </h3>
                <p className="text-xs text-slate-700 max-w-lg mx-auto leading-relaxed">
                  নিরাপত্তার স্বার্থে গতি রাইডের <strong>অফিস বস (Boss)</strong> ছাড়া বা বসের অনুমোদন ছাড়া কোনো অফিস স্টাফ ZIP ফাইল, সোর্স কোড, বা CSV/JSON ডেটা ডাউনলোড করতে পারবেন না। ডাউনলোড অনুমতি পেতে আপনার প্রধান অফিস বসের সাথে যোগাযোগ করুন।
                </p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-xs font-bold text-amber-900">
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  <span>অফিস বস "অফিস বস ও স্টাফ" ট্যাব থেকে এই অনুমতি চালু করতে পারবেন</span>
                </div>
              </div>
            ) : (
              <>
            {/* 1. Separate Standalone Source Code + Full Live Data Backup ZIP Archives */}
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Archive className="w-4 h-4 text-emerald-700" />
                  <span>আলাদা অ্যাপ ও সম্পূর্ণ ডেটা ব্যাকআপ (.ZIP) · Export &amp; Backups</span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  যাত্রী/রাইডার ও অফিস অ্যাডমিন আলাদা করে পাবলিশ করতে কিংবা অফলাইনে সম্পূর্ণ ব্যাকআপ রাখতে নিচের যেকোনো ZIP ডাউনলোড করুন। ম্যানুয়ালি হোস্ট করতে চাইলে Extract করে{' '}
                  <span className="font-mono-nums font-semibold">npm install &amp;&amp; npm run build</span> চালিয়ে তৈরি হওয়া{' '}
                  <span className="font-mono-nums font-semibold">dist</span> ফোল্ডারটি আপলোড করুন।
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                {/* 1. User + Rider Source ZIP */}
                <div className="p-4 rounded-2xl border-2 border-emerald-400 bg-emerald-50/70 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-bold">
                      ১. পাবলিক অ্যাপ (যাত্রী ও রাইডার)
                    </div>
                    <div className="text-sm font-extrabold text-emerald-950">
                      যাত্রী ও রাইডার স্ট্যান্ডঅ্যালোন (.ZIP)
                    </div>
                    <p className="text-xs text-emerald-900/90 leading-relaxed">
                      অ্যাডমিন কোড ছাড়া শুধুমাত্র যাত্রী ও রাইডার অ্যাপের সম্পূর্ণ প্রজেক্ট — GitHub বা যেকোনো হোস্টিংয়ে <span className="font-mono-nums font-semibold">npm run build</span> করে লাইভ করার জন্য।
                    </p>
                  </div>
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={Boolean(zipProgress)}
                      onClick={handleDownloadUserRiderZip}
                      className="w-full h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Archive className="w-4 h-4" />
                      <span>
                        {zipProgress
                          ? `তৈরি হচ্ছে (${zipProgress.percent}%)...`
                          : 'যাত্রী-রাইডার ZIP ডাউনলোড'}
                      </span>
                    </button>
                    <a
                      href={directUserRiderZipUrl}
                      target={directUserRiderZipUrl.startsWith('http') ? '_blank' : undefined}
                      rel={directUserRiderZipUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                      download="user-rider.zip"
                      className="w-full h-9 px-3 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>সরাসরি ডাউনলোড: user-rider.zip</span>
                    </a>
                  </div>
                </div>

                {/* 2. Office Admin Source + Full Data ZIP */}
                <div className="p-4 rounded-2xl border-2 border-slate-900 bg-slate-900 text-white flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                      ২. অফিস প্রাইভেট + সব ডেটা ব্যাকআপ
                    </div>
                    <div className="text-sm font-extrabold text-white">
                      অ্যাডমিন ও সব লাইভ ডেটা (.ZIP)
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      অফিস অ্যাডমিন প্যানেলের সম্পূর্ণ প্রজেক্ট + <span className="font-mono-nums">data-snapshots/</span> ফোল্ডারে সব কালেকশনের CSV ও JSON ব্যাকআপ।
                    </p>
                  </div>
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={Boolean(zipProgress)}
                      onClick={handleDownloadAdminStandaloneZip}
                      className="w-full h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-700 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <Archive className="w-4 h-4" />
                      <span>
                        {zipProgress
                          ? `তৈরি হচ্ছে (${zipProgress.percent}%)...`
                          : 'অ্যাডমিন ও ডেটা ZIP ডাউনলোড'}
                      </span>
                    </button>
                    <a
                      href={directAdminOfficeZipUrl}
                      target={directAdminOfficeZipUrl.startsWith('http') ? '_blank' : undefined}
                      rel={directAdminOfficeZipUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                      download="admin-office.zip"
                      className="w-full h-9 px-3 rounded-xl border border-emerald-500/40 bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[11px] font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>সরাসরি ডাউনলোড: admin-office.zip</span>
                    </a>
                  </div>
                </div>

                {/* 3. Complete Combined Archive */}
                <div className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                      ৩. সম্পূর্ণ প্রজেক্ট আর্কাইভ
                    </div>
                    <div className="text-sm font-extrabold text-slate-900">
                      সব ফাইল একত্রে (.ZIP)
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      মূল মাল্টি-পেজ প্রজেক্ট (<span className="font-mono-nums">/</span> + <span className="font-mono-nums">/office-admin</span>) এবং সব লাইভ ডেটা একসাথে সংরক্ষণ করুন।
                    </p>
                  </div>
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={Boolean(zipProgress)}
                      onClick={handleDownloadAllFilesZip}
                      className="w-full h-10 px-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-60 text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Archive className="w-4 h-4 text-emerald-700" />
                      <span>
                        {zipProgress
                          ? `তৈরি হচ্ছে (${zipProgress.percent}%)...`
                          : 'সব ফাইল (.ZIP) ডাউনলোড'}
                      </span>
                    </button>
                    <a
                      href={directCompleteArchiveZipUrl}
                      target={directCompleteArchiveZipUrl.startsWith('http') ? '_blank' : undefined}
                      rel={directCompleteArchiveZipUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                      download="complete-archive.zip"
                      className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-700" />
                      <span>সরাসরি ডাউনলোড: complete-archive.zip</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Direct Download Links Panel (Uses local static /downloads/*.zip on Netlify or /api/download/* on Express) */}
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-2.5">
                <div className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-emerald-700" />
                  <span>সব ৩টি প্রজেক্ট ZIP এক প্যানেল থেকে সরাসরি ডাউনলোড লিংক</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        label: '১. যাত্রী ও রাইডার অ্যাপ (.ZIP)',
                        href: directUserRiderZipUrl,
                        filename: 'user-rider.zip',
                      },
                      {
                        label: '২. অফিস অ্যাডমিন প্যানেল (.ZIP)',
                        href: directAdminOfficeZipUrl,
                        filename: 'admin-office.zip',
                      },
                      {
                        label: '৩. সম্পূর্ণ প্রজেক্ট আর্কাইভ (.ZIP)',
                        href: directCompleteArchiveZipUrl,
                        filename: 'complete-archive.zip',
                      },
                    ] as const
                  ).map((item) => {
                    const displayUrl =
                      item.href.startsWith('http') || typeof window === 'undefined'
                        ? item.href
                        : `${window.location.origin}${item.href}`;
                    return (
                      <a
                        key={item.filename}
                        href={item.href}
                        target={item.href.startsWith('http') ? '_blank' : undefined}
                        rel={item.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                        download={item.filename}
                        className="p-3 rounded-xl border border-emerald-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/70 transition-colors flex flex-col justify-between gap-1.5"
                      >
                        <div className="text-xs font-bold text-slate-900 flex items-center justify-between gap-2">
                          <span>{item.label}</span>
                          <Download className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        </div>
                        <div className="text-[10px] font-mono-nums text-emerald-700 break-all">
                          {displayUrl}
                        </div>
                      </a>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Section A: Full Data Export & Backups */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    সব গুরুত্বপূর্ণ ডেটা ডাউনলোড ও ব্যাকআপ · All Data Export &amp; Backup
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
                        if (!ensureDownloadAuthorized()) return;
                        downloadJsonFile(
                          `goti-ride-passengers-${dateStamp()}.json`,
                          redactUsersForExport(users)
                        );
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
                        if (!ensureDownloadAuthorized()) return;
                        downloadJsonFile(
                          `goti-ride-drivers-${dateStamp()}.json`,
                          redactDriversForExport(drivers)
                        );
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
                    <div className="text-xs font-bold text-slate-900">ট্রিপ ও আয় · Rides &amp; Revenue</div>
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
                        if (!ensureDownloadAuthorized()) return;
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
                    <div className="text-xs font-bold text-slate-900">ভাড়া ও জোন · Fares &amp; Zones</div>
                    <div className="text-[11px] text-slate-500 font-mono-nums">
                      {faresZones.zones.length} জোন · {faresZones.fares.length} গাড়ি
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!ensureDownloadAuthorized()) return;
                      downloadJsonFile(`goti-ride-fares-zones-${dateStamp()}.json`, faresZones);
                      showExportToast('ভাড়া ও জোন কনফিগ ডাউনলোড হয়েছে।');
                    }}
                    className="w-full h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                    Config JSON ডাউনলোড
                  </button>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">লোকেশন ও স্ট্যান্ড · Locations</div>
                    <div className="text-[11px] text-slate-500 font-mono-nums">
                      {locations.length} টি স্থান
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadLocationsCsv}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!ensureDownloadAuthorized()) return;
                        downloadJsonFile(`goti-ride-locations-${dateStamp()}.json`, locations);
                        showExportToast('লোকেশন JSON ডাউনলোড হয়েছে।');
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
                    <div className="text-xs font-bold text-slate-900">ওয়ালেট টপ-আপ · Wallet Top-ups</div>
                    <div className="text-[11px] text-slate-500 font-mono-nums">
                      {walletTopUps.length} টি রিকোয়েস্ট
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadWalletTopUpsCsv}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!ensureDownloadAuthorized()) return;
                        downloadJsonFile(`goti-ride-wallet-topups-${dateStamp()}.json`, walletTopUps);
                        showExportToast('ওয়ালেট টপ-আপ JSON ডাউনলোড হয়েছে।');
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
                    <div className="text-xs font-bold text-slate-900">কমিশন পেমেন্ট · Commission</div>
                    <div className="text-[11px] text-slate-500 font-mono-nums">
                      {commissionPayments.length} টি লেনদেন
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadCommissionPaymentsCsv}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!ensureDownloadAuthorized()) return;
                        downloadJsonFile(
                          `goti-ride-commission-payments-${dateStamp()}.json`,
                          commissionPayments
                        );
                        showExportToast('কমিশন পেমেন্ট JSON ডাউনলোড হয়েছে।');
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
                    <div className="text-xs font-bold text-slate-900">অফিস স্টাফ · Office Staff</div>
                    <div className="text-[11px] text-slate-500 font-mono-nums">
                      {staffAccounts.length} জন অনুমোদিত
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadStaffAccountsCsv}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!ensureDownloadAuthorized()) return;
                        downloadJsonFile(`goti-ride-staff-${dateStamp()}.json`, staffAccounts);
                        showExportToast('অফিস স্টাফ JSON ডাউনলোড হয়েছে।');
                      }}
                      className="flex-1 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileJson className="w-3.5 h-3.5 text-emerald-600" />
                      JSON
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Section B: App Publish & Store Assets */}
            <section className="pt-4 border-t border-slate-200 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  অ্যাপ পাবলিশ করার ফাইল ও ডেটা · App Publish &amp; Store Package
                </h3>
                <p className="text-xs text-slate-500">
                  অ্যাপ স্টোর (TWA/APK) ও যেকোনো ওয়েব হোস্টিংয়ে গতি রাইড পাবলিশ করার জন্য প্রয়োজনীয় Manifest, আইকন ও কনফিগ ডাউনলোড করুন।
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-900">
                    <Rocket className="w-4 h-4 text-emerald-700" />
                    <span className="text-xs font-bold">
                      পাবলিশ কনফিগারেশন ও ম্যানিফেস্ট · Config &amp; Manifest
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
                      className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                      Android assetlinks.json
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!ensureDownloadAuthorized()) return;
                        downloadTextFile(
                          '_redirects',
                          '/office-admin /office-admin.html 200\n/office-admin/ /office-admin.html 200\n',
                          'text/plain;charset=utf-8'
                        );
                        showExportToast('অ্যাডমিন রাউট রিডাইরেক্ট ফাইল (_redirects) ডাউনলোড হয়েছে।');
                      }}
                      className="h-10 px-3 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      অ্যাডমিন রাউট (_redirects)
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                  <div className="text-xs font-bold text-slate-900">
                    অ্যাপ আইকন অ্যাসেটস · Store &amp; Home Screen Icons
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { path: '/icon.png', name: 'icon.png', label: 'App Icon 512×512' },
                        { path: '/favicon.png', name: 'favicon.png', label: 'Favicon 64×64' },
                        { path: '/pwa-192x192.png', name: 'pwa-192x192.png', label: 'PWA 192×192' },
                        { path: '/pwa-512x512.png', name: 'pwa-512x512.png', label: 'PWA 512×512' },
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
            </section>
              </>
            )}

              {/* Admin Security Password & Recovery PIN Update (Boss Only) */}
              {isBossUser && (
              <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-4">
                <form onSubmit={handleUpdateAdminPassword} className="space-y-3">
                  <div className="flex items-center gap-2 text-slate-900">
                    <Lock className="w-4 h-4 text-emerald-600" />
                    <h4 className="text-xs font-bold">
                      অ্যাডমিন পাসওয়ার্ড পরিবর্তন · Change Admin Password (অফিস বস)
                    </h4>
                  </div>
                  {isEnvAdminPasswordActive() && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                      নোট: <span className="font-mono-nums font-semibold">VITE_ADMIN_PASSWORD_HASH</span> সক্রিয় থাকলেও আপনি চাইলে এখান থেকে নতুন পাসওয়ার্ড সেট করতে পারেন (ব্রাউজারে তাৎক্ষণিক কার্যকর হবে)।
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newAdminPassword}
                      onChange={(e) => setNewAdminPassword(e.target.value)}
                      placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
                      className="h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmAdminPassword}
                      onChange={(e) => setConfirmAdminPassword(e.target.value)}
                      placeholder="নতুন পাসওয়ার্ড নিশ্চিত করুন"
                      className="h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      পাসওয়ার্ড আপডেট করুন
                    </button>
                  </div>
                  {adminPassError && (
                    <div className="text-xs text-rose-600 font-medium">{adminPassError}</div>
                  )}
                  {adminPassNotice && (
                    <div className="text-xs text-emerald-700 font-semibold">{adminPassNotice}</div>
                  )}
                </form>

                <form
                  onSubmit={handleUpdateAdminRecoveryPin}
                  className="pt-3 border-t border-slate-100 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-slate-900">
                      <KeyRound className="w-4 h-4 text-emerald-600" />
                      <h4 className="text-xs font-bold">
                        অ্যাডমিন রিকভারি পিন · Admin Forgot Password PIN
                      </h4>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        hasAdminRecoveryPin()
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {hasAdminRecoveryPin() ? 'সেট করা আছে' : 'সেট করা নেই'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      required
                      minLength={4}
                      value={newAdminRecoveryPin}
                      onChange={(e) => setNewAdminRecoveryPin(e.target.value)}
                      placeholder="নতুন রিকভারি পিন (কমপক্ষে ৪ অক্ষর)"
                      className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      রিকভারি পিন সংরক্ষণ করুন
                    </button>
                  </div>
                  {adminPinError && (
                    <div className="text-xs text-rose-600 font-medium">{adminPinError}</div>
                  )}
                  {adminPinNotice && (
                    <div className="text-xs text-emerald-700 font-semibold">{adminPinNotice}</div>
                  )}
                </form>
              </div>
              )}

              {/* Publish & GitHub Auto-Update Checklist */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 text-xs text-slate-700 space-y-2.5">
                <div className="font-bold text-slate-900">
                  GitHub অটো-আপডেট ও আলাদা সাইট ডিপ্লয়মেন্ট নির্দেশনা · Deployment Checklist
                </div>
                <p>
                  ১. <strong>একটি GitHub রিপো থেকে সরাসরি দুটি আলাদা সাইট অটো-আপডেট (<span className="font-mono-nums">mollaifrim92-art/goti-raid</span>):</strong> এখান থেকে GitHub-এ পুশ করলেই দুটি আলাদা সাইট স্বয়ংক্রিয়ভাবে আলাদা হয়ে আপডেট হবে:
                  <br />• <strong>যাত্রী ও রাইডার সাইট</strong> — Build command: <span className="font-mono-nums font-semibold">npm run build:user</span> · Publish directory: <span className="font-mono-nums font-semibold">dist</span>
                  <br />• <strong>অফিস অ্যাডমিন সাইট</strong> — Build command: <span className="font-mono-nums font-semibold">npm run build:admin</span> · Publish directory: <span className="font-mono-nums font-semibold">dist</span>
                </p>
                <p>
                  ২. <strong>ডাউনলোড করা ZIP থেকে ম্যানুয়ালি আপলোড করতে চাইলে:</strong> ZIP ফাইল Extract করে ফোল্ডারের ভেতর <span className="font-mono-nums font-semibold">npm install &amp;&amp; npm run build</span> চালিয়ে তৈরি হওয়া <span className="font-mono-nums font-semibold">dist</span> ফোল্ডারটি যেকোনো স্ট্যাটিক হোস্টিংয়ে দিন।
                </p>
                <p>
                  ৩. <strong>Google লগইন চালু রাখতে:</strong> <span className="font-mono-nums font-semibold text-emerald-700">gen-lang-client-0742652011</span> প্রজেক্টের Firebase Authorized domains-এ আপনার নতুন ডোমেইন নাম যুক্ত করুন।
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseConfig?.projectId || 'gen-lang-client-0742652011'}/authentication/settings`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                  >
                    Firebase Authorized Domains ↗
                  </a>
                  <a
                    href="https://github.com/mollaifrim92-art/goti-raid"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1.5"
                  >
                    GitHub: mollaifrim92-art/goti-raid ↗
                  </a>
                </div>
              </div>
          </div>
        )}

        {/* 7. OFFICE BOSS & STAFF ACCESS CONTROL */}
        {tab === 'staff' && (
          <div className="space-y-5">
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-emerald-600" />
                  <span>অফিস বস ও স্টাফ অ্যাক্সেস কন্ট্রোল · Boss &amp; Staff Management</span>
                </div>
                <p className="text-xs text-slate-600">
                  এখান থেকে গতি রাইডের অফিস বস তাঁর বিশ্বস্ত স্টাফদের Google/Gmail অ্যাকাউন্ট যোগ করলে, শুধুমাত্র সেই স্টাফরা <span className="font-mono-nums font-semibold">/office-admin</span> প্যানেলে প্রবেশ করে যাত্রী ও রাইডারদের সবকিছু পরিচালনা করতে পারবেন।
                </p>
              </div>
              <span
                className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                  isBossUser
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {isBossUser ? 'আপনি: অফিস বস (Boss)' : 'আপনি: অফিস স্টাফ (Staff)'}
              </span>
            </div>

            {!isBossUser ? (
              <div className="p-5 rounded-2xl border border-amber-200 bg-amber-50/70 space-y-3 text-xs text-amber-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sm">স্টাফ প্রোফাইল ও অনুমতি</div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                      canDownloadFiles
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-100 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {canDownloadFiles ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {canDownloadFiles
                      ? 'ফাইল ও ZIP ডাউনলোড: অনুমোদিত ✓'
                      : 'ফাইল ও ZIP ডাউনলোড: বন্ধ — বসের অনুমতি প্রয়োজন'}
                  </span>
                </div>
                <p>
                  আপনি বর্তমানে সক্রিয় অফিস স্টাফ হিসেবে লগইন আছেন ({effectiveOfficeProfile?.name || 'Staff'} · {effectiveOfficeProfile?.designation || 'অফিস স্টাফ'})। স্টাফ অ্যাকাউন্ট যোগ, বাতিল বা ডাউনলোড অনুমতি দেওয়ার অধিকার শুধুমাত্র গতি রাইডের প্রধান অফিস বসের (Boss)।
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!ensureAdminSession() || !onCreateStaffAccount || staffSaving) return;
                    setStaffFormError('');
                    const rbacOk = await ensureGoogleAdminForWrite('banner');
                    if (!rbacOk) return;
                    setStaffSaving(true);
                    try {
                      const created = await onCreateStaffAccount({
                        name: staffForm.name,
                        email: staffForm.email,
                        designation: staffForm.designation,
                        phone: staffForm.phone || undefined,
                        role: staffForm.role,
                        allowDownloads:
                          staffForm.role === 'boss' ? true : staffForm.allowDownloads,
                      });
                      setStaffForm({
                        name: '',
                        email: '',
                        designation: '',
                        phone: '',
                        role: 'staff',
                        allowDownloads: false,
                      });
                      showExportToast(
                        `অফিস স্টাফ "${created.name}" (${created.email}) সফলভাবে যুক্ত হয়েছে!`
                      );
                    } catch (err) {
                      setStaffFormError(
                        formatAdminError(err, 'স্টাফ অ্যাকাউন্ট যোগ করা যায়নি।')
                      );
                    } finally {
                      setStaffSaving(false);
                    }
                  }}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3 h-fit"
                >
                  <h3 className="text-sm font-bold text-slate-900">
                    নতুন অফিস স্টাফ যোগ · Add Office Staff
                  </h3>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      স্টাফের নাম · Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={staffForm.name}
                      onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                      placeholder="যেমন: মো. হাসান"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Google / Gmail ইমেইল *
                    </label>
                    <input
                      type="email"
                      required
                      value={staffForm.email}
                      onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                      placeholder="staff.name@gmail.com"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      পদবি · Designation *
                    </label>
                    <input
                      type="text"
                      required
                      value={staffForm.designation}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, designation: e.target.value })
                      }
                      placeholder="যেমন: অপারেশন ম্যানেজার / ডিসপ্যাচার"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        মোবাইল (ঐচ্ছিক)
                      </label>
                      <input
                        type="tel"
                        value={staffForm.phone}
                        onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                        placeholder="017XXXXXXXX"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        ভূমিকা · Role
                      </label>
                      <select
                        value={staffForm.role}
                        onChange={(e) =>
                          setStaffForm({ ...staffForm, role: e.target.value as StaffRole })
                        }
                        className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                      >
                        <option value="staff">অফিস স্টাফ (Staff)</option>
                        <option value="boss">সহ-বস (Co-Boss)</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex items-start gap-2 p-2.5 rounded-xl border border-slate-200 bg-white cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={staffForm.role === 'boss' ? true : staffForm.allowDownloads}
                      disabled={staffForm.role === 'boss'}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, allowDownloads: e.target.checked })
                      }
                      className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="text-[11px] text-slate-700 leading-snug">
                      <strong className="text-slate-900">ফাইল ও ZIP ডাউনলোড অনুমতি দিন</strong>
                      <br />
                      বন্ধ থাকলে এই স্টাফ কোনো ZIP, CSV বা JSON ফাইল ডাউনলোড করতে পারবেন না।
                    </span>
                  </label>

                  {staffFormError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700">
                      {staffFormError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={staffSaving}
                    className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{staffSaving ? 'সংরক্ষণ হচ্ছে...' : 'অফিস স্টাফ যোগ করুন'}</span>
                  </button>
                </form>

                <div className="lg:col-span-2 space-y-3 h-fit">
                  <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/60 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-emerald-950">প্রধান অফিস বস (Owner Boss)</div>
                      <div className="text-[11px] text-emerald-800">
                        পূর্ণ মালিকানা ও নিয়ন্ত্রণ · সিস্টেমে স্থায়ীভাবে সুরক্ষিত
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold">
                      সক্রিয় (Boss)
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-3 px-3.5 font-semibold">নাম ও পদবি</th>
                          <th className="py-3 px-3.5 font-semibold">Google ইমেইল</th>
                          <th className="py-3 px-3.5 font-semibold">ভূমিকা ও ডাউনলোড অনুমতি</th>
                          <th className="py-3 px-3.5 font-semibold text-right">অ্যাকশন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {staffAccounts.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-slate-500">
                              এখনও কোনো অতিরিক্ত অফিস স্টাফ যোগ করা হয়নি। বাম পাশের ফর্ম থেকে স্টাফের Gmail যোগ করুন।
                            </td>
                          </tr>
                        ) : (
                          staffAccounts.map((st) => {
                            const hasDownloadPerm = st.role === 'boss' || Boolean(st.allowDownloads);
                            return (
                            <tr key={st.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-3.5">
                                <div className="font-semibold text-slate-900">{st.name}</div>
                                <div className="text-[11px] text-slate-500">{st.designation}</div>
                                {st.phone && (
                                  <div className="text-[10px] text-slate-400 font-mono-nums">
                                    {st.phone}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3.5 font-mono-nums text-slate-700">
                                {st.email}
                              </td>
                              <td className="py-3 px-3.5 space-y-1">
                                <div className="font-semibold text-slate-800">
                                  {st.role === 'boss' ? 'সহ-বস (Boss)' : 'অফিস স্টাফ'}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      st.status === 'active' ? 'text-emerald-700' : 'text-rose-600'
                                    }`}
                                  >
                                    {st.status === 'active' ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                                  </span>
                                  <span className="text-slate-300">·</span>
                                  <span
                                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      hasDownloadPerm
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                                    }`}
                                  >
                                    {hasDownloadPerm ? (
                                      <Download className="w-2.5 h-2.5" />
                                    ) : (
                                      <Lock className="w-2.5 h-2.5" />
                                    )}
                                    {hasDownloadPerm ? 'ডাউনলোড: অনুমোদিত' : 'ডাউনলোড: লকড'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-3.5 text-right">
                                <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                  {onUpdateStaffAccount && st.role !== 'boss' && (
                                    <button
                                      type="button"
                                      disabled={staffActionBusyEmail === st.id}
                                      onClick={async () => {
                                        if (!ensureAdminSession()) return;
                                        const rbacOk = await ensureGoogleAdminForWrite('banner');
                                        if (!rbacOk) return;
                                        setStaffActionBusyEmail(st.id);
                                        setActionErrorBanner('');
                                        try {
                                          await onUpdateStaffAccount(st.id, {
                                            allowDownloads: !st.allowDownloads,
                                          });
                                          showExportToast(
                                            !st.allowDownloads
                                              ? `"${st.name}"-কে ফাইল ডাউনলোড অনুমতি দেওয়া হয়েছে।`
                                              : `"${st.name}"-এর ডাউনলোড অনুমতি বন্ধ করা হয়েছে।`
                                          );
                                        } catch (err) {
                                          setActionErrorBanner(
                                            formatAdminError(err, 'ডাউনলোড অনুমতি পরিবর্তন করা যায়নি।')
                                          );
                                        } finally {
                                          setStaffActionBusyEmail(null);
                                        }
                                      }}
                                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                        st.allowDownloads
                                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                                      }`}
                                      title="ফাইল ডাউনলোড অনুমতি পরিবর্তন করুন"
                                    >
                                      {st.allowDownloads ? 'ডাউনলোড বন্ধ' : 'ডাউনলোড দিন'}
                                    </button>
                                  )}
                                  {onUpdateStaffAccount && (
                                    <button
                                      type="button"
                                      disabled={staffActionBusyEmail === st.id}
                                      onClick={async () => {
                                        if (!ensureAdminSession()) return;
                                        const rbacOk = await ensureGoogleAdminForWrite('banner');
                                        if (!rbacOk) return;
                                        setStaffActionBusyEmail(st.id);
                                        setActionErrorBanner('');
                                        try {
                                          await onUpdateStaffAccount(st.id, {
                                            status: st.status === 'active' ? 'disabled' : 'active',
                                          });
                                          showExportToast(
                                            `স্টাফ "${st.name}"-এর অবস্থা আপডেট হয়েছে।`
                                          );
                                        } catch (err) {
                                          setActionErrorBanner(
                                            formatAdminError(err, 'স্টাফ অবস্থা পরিবর্তন করা যায়নি।')
                                          );
                                        } finally {
                                          setStaffActionBusyEmail(null);
                                        }
                                      }}
                                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                        st.status === 'active'
                                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-700'
                                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                                      }`}
                                    >
                                      {st.status === 'active' ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                                    </button>
                                  )}
                                  {onDeleteStaffAccount && (
                                    <button
                                      type="button"
                                      disabled={staffActionBusyEmail === st.id}
                                      onClick={() => {
                                        if (!ensureAdminSession()) return;
                                        setConfirmDialog({
                                          title: 'স্টাফ অ্যাকাউন্ট অপসারণ নিশ্চিত করুন',
                                          message: `আপনি কি অফিস স্টাফ "${st.name}" (${st.email})-কে প্যানেল থেকে অপসারণ করতে চান?`,
                                          confirmLabel: 'হ্যাঁ, অপসারণ করুন',
                                          danger: true,
                                          onConfirm: async () => {
                                            const rbacOk = await ensureGoogleAdminForWrite('banner');
                                            if (!rbacOk) return;
                                            await onDeleteStaffAccount(st.id);
                                            showExportToast(`স্টাফ "${st.name}"-কে অপসারণ করা হয়েছে।`);
                                          },
                                        });
                                      }}
                                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                      title="অপসারণ"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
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
            )}
          </div>
        )}
      </div>

      {/* Passenger Full Profile & Trip History Modal */}
      {selectedPassengerDetailId && (() => {
        const pUser = users.find((u) => u.id === selectedPassengerDetailId);
        if (!pUser) return null;
        const pRides = rides
          .filter((r) => r.passengerId === pUser.id)
          .sort((a, b) => b.createdAt - a.createdAt);
        const completedCount = pRides.filter((r) => r.status === 'completed').length;
        const cancelledCount = pRides.filter((r) => r.status === 'cancelled').length;
        const totalSpent = pRides
          .filter((r) => r.status === 'completed')
          .reduce((sum, r) => sum + (Number.isFinite(r.fare) ? r.fare : 0), 0);

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setSelectedPassengerDetailId(null)}
          >
            <div
              className="w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{pUser.name}</h3>
                  <div className="text-xs text-slate-500 font-mono-nums">
                    {pUser.phone} · নিবন্ধন: {new Date(pUser.createdAt).toLocaleDateString('bn-BD')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPassengerDetailId(null)}
                  className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="text-[11px] text-slate-500">অবস্থা</div>
                    <div
                      className={`font-bold mt-0.5 ${
                        pUser.status === 'active' ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {pUser.status === 'active' ? 'সক্রিয়' : 'ব্লকড'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="text-[11px] text-slate-500">মোট বুকিং</div>
                    <div className="font-bold font-mono-nums text-slate-900 mt-0.5">
                      {pRides.length} টি
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70">
                    <div className="text-[11px] text-emerald-700">সম্পন্ন · বাতিল</div>
                    <div className="font-bold font-mono-nums text-emerald-900 mt-0.5">
                      {completedCount} · {cancelledCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/70">
                    <div className="text-[11px] text-amber-800">মোট খরচ</div>
                    <div className="font-bold font-mono-nums text-amber-900 mt-0.5">
                      ৳{totalSpent}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!ensureAdminSession()) return;
                      const rbacOk = await ensureGoogleAdminForWrite('banner');
                      if (!rbacOk) return;
                      await onUpdateUser(pUser.id, {
                        status: pUser.status === 'active' ? 'blocked' : 'active',
                      });
                      showExportToast(`যাত্রী "${pUser.name}"-এর অবস্থা আপডেট হয়েছে।`);
                    }}
                    className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      pUser.status === 'active'
                        ? 'bg-amber-600 hover:bg-amber-700 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {pUser.status === 'active' ? (
                      <>
                        <Ban className="w-3.5 h-3.5" />
                        <span>যাত্রী ব্লক করুন</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>আনব্লক করুন</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUserId(pUser.id);
                      setUserForm({
                        name: pUser.name,
                        phone: pUser.phone,
                        password: isHashedPassword(pUser.password) ? '' : pUser.password,
                      });
                      setSelectedPassengerDetailId(null);
                    }}
                    className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>তথ্য সম্পাদনা করুন</span>
                  </button>
                </div>

                {/* Inline Passenger Password Reset by Admin */}
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                      <span>যাত্রীর লগইন পাসওয়ার্ড পরিবর্তন / রিসেট · Reset Password</span>
                    </div>
                    <span className="text-[10px] font-mono-nums text-slate-500">
                      {isHashedPassword(pUser.password)
                        ? 'সুরক্ষিত (Protected)'
                        : `বর্তমান: ${pUser.password}`}
                    </span>
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!ensureAdminSession() || passengerResetBusy) return;
                      setPassengerResetError('');
                      setPassengerResetSuccess('');
                      const trimmed = passengerResetPass.trim();
                      if (trimmed.length < 4) {
                        setPassengerResetError('নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
                        return;
                      }
                      const rbacOk = await ensureGoogleAdminForWrite('banner');
                      if (!rbacOk) return;
                      setPassengerResetBusy(true);
                      try {
                        await onUpdateUser(pUser.id, { password: trimmed });
                        setPassengerResetPass('');
                        setPassengerResetSuccess(
                          `যাত্রী "${pUser.name}"-এর নতুন লগইন পাসওয়ার্ড সফলভাবে সেট হয়েছে।`
                        );
                        showExportToast(`যাত্রী "${pUser.name}"-এর পাসওয়ার্ড আপডেট হয়েছে।`);
                      } catch (err) {
                        setPassengerResetError(
                          formatAdminError(err, 'যাত্রীর পাসওয়ার্ড পরিবর্তন করা যায়নি।')
                        );
                      } finally {
                        setPassengerResetBusy(false);
                      }
                    }}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input
                      type="text"
                      value={passengerResetPass}
                      onChange={(e) => setPassengerResetPass(e.target.value)}
                      placeholder="নতুন পাসওয়ার্ড লিখুন (কমপক্ষে ৪ অক্ষর)"
                      className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-amber-200 bg-white text-xs font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="submit"
                      disabled={passengerResetBusy || passengerResetPass.trim().length < 4}
                      className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{passengerResetBusy ? 'সেভ হচ্ছে...' : 'নতুন পাসওয়ার্ড সেট করুন'}</span>
                    </button>
                  </form>
                  {passengerResetError && (
                    <div className="text-[11px] font-semibold text-rose-700">{passengerResetError}</div>
                  )}
                  {passengerResetSuccess && (
                    <div className="text-[11px] font-semibold text-emerald-800">{passengerResetSuccess}</div>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-900">
                    যাত্রীর ট্রিপ ইতিহাস ({pRides.length})
                  </h4>
                  {pRides.length === 0 ? (
                    <div className="p-4 rounded-xl border border-slate-200 text-xs text-slate-500 text-center">
                      এই যাত্রীর কোনো ট্রিপ পাওয়া যায়নি।
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                      {pRides.slice(0, 20).map((pr) => (
                        <div key={pr.id} className="p-3 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold text-slate-800">
                              {pr.pickup} → {pr.dropoff}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono-nums">
                              {pr.vehicleType} · {pr.driverName || 'রাইডার নির্ধারিত হয়নি'} ·{' '}
                              {new Date(pr.createdAt).toLocaleDateString('bn-BD')}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-bold font-mono-nums text-emerald-700">
                              ৳{pr.fare}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                              {pr.status}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Interactive Top KPI Breakdown Modal */}
      {kpiDetailModal && (() => {
        const activeRidesList = rides
          .filter((r) => ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status))
          .sort((a, b) => b.createdAt - a.createdAt);
        const completedRidesList = rides
          .filter((r) => r.status === 'completed')
          .sort((a, b) => b.updatedAt - a.updatedAt);
        const vehicleBreakdown = VEHICLE_TYPES.map((vt) => {
          const vtRides = completedRidesList.filter((r) => r.vehicleType === vt);
          const vtRevenue = vtRides.reduce(
            (sum, r) => sum + (Number.isFinite(r.fare) && r.fare > 0 ? r.fare : 0),
            0
          );
          return { vehicleType: vt, count: vtRides.length, revenue: vtRevenue };
        });

        const titleMap = {
          passengers: `নিবন্ধিত যাত্রী বিস্তারিত (${stats.totalPassengers} জন)`,
          riders: `নিবন্ধিত রাইডার বিস্তারিত (${stats.totalDrivers} জন)`,
          active_rides: `চলমান ও অপেক্ষমাণ রাইড (${stats.activeRides} টি)`,
          completed_rides: `সম্পন্ন রাইড ও বুকিং (${stats.completedRides} / ${rides.length})`,
          revenue: `মোট আয় ও গাড়িভিত্তিক হিসাব (৳${stats.totalRevenue})`,
          commission: `প্ল্যাটফর্ম কমিশন ও রাইডার বকেয়া (৳${stats.totalCommission})`,
        } as const;

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setKpiDetailModal(null)}
          >
            <div
              className="w-full max-w-3xl max-h-[88vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {titleMap[kpiDetailModal]}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    যেকোনো নাম বা আইটেমে ক্লিক করে সরাসরি প্রোফাইল ও পাসওয়ার্ড পরিচালনা করুন
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setKpiDetailModal(null)}
                  className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                {kpiDetailModal === 'passengers' && (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                        <div className="text-[11px] text-slate-500">মোট যাত্রী</div>
                        <div className="text-xl font-bold font-mono-nums text-slate-900 mt-0.5">
                          {stats.totalPassengers}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70">
                        <div className="text-[11px] text-emerald-700">সক্রিয় যাত্রী</div>
                        <div className="text-xl font-bold font-mono-nums text-emerald-800 mt-0.5">
                          {stats.activeUsers}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/70">
                        <div className="text-[11px] text-rose-700">ব্লকড যাত্রী</div>
                        <div className="text-xl font-bold font-mono-nums text-rose-800 mt-0.5">
                          {stats.blockedUsers}
                        </div>
                      </div>
                    </div>
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {users.length === 0 ? (
                        <div className="p-6 text-center text-slate-500">কোনো যাত্রী নিবন্ধিত নেই।</div>
                      ) : (
                        users.map((u) => {
                          const pCount = rides.filter((r) => r.passengerId === u.id).length;
                          return (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => {
                                setKpiDetailModal(null);
                                setTab('passengers');
                                setSelectedPassengerDetailId(u.id);
                              }}
                              className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-emerald-50/50 text-left cursor-pointer"
                            >
                              <div>
                                <div className="font-bold text-slate-900">{u.name}</div>
                                <div className="text-[11px] text-slate-500 font-mono-nums">
                                  {u.phone} · ট্রিপ: {pCount} টি · নিবন্ধন:{' '}
                                  {new Date(u.createdAt).toLocaleDateString('bn-BD')}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    u.status === 'active'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-rose-100 text-rose-700'
                                  }`}
                                >
                                  {u.status === 'active' ? 'সক্রিয়' : 'ব্লকড'}
                                </span>
                                <span className="text-[11px] font-bold text-emerald-700">
                                  প্রোফাইল / পাসওয়ার্ড →
                                </span>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </>
                )}

                {kpiDetailModal === 'riders' && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70">
                        <div className="text-[11px] text-emerald-700">অনলাইন রাইডার</div>
                        <div className="text-xl font-bold font-mono-nums text-emerald-800 mt-0.5">
                          {stats.onlineDrivers}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                        <div className="text-[11px] text-slate-500">অনুমোদিত (Approved)</div>
                        <div className="text-xl font-bold font-mono-nums text-slate-900 mt-0.5">
                          {stats.approvedDrivers}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/70">
                        <div className="text-[11px] text-amber-800">অপেক্ষমাণ (Pending)</div>
                        <div className="text-xl font-bold font-mono-nums text-amber-900 mt-0.5">
                          {stats.pendingDrivers}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/70">
                        <div className="text-[11px] text-rose-700">স্থগিত · ব্লকড</div>
                        <div className="text-xl font-bold font-mono-nums text-rose-800 mt-0.5">
                          {stats.suspendedDrivers} · {stats.blockedDrivers}
                        </div>
                      </div>
                    </div>
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {drivers.length === 0 ? (
                        <div className="p-6 text-center text-slate-500">কোনো রাইডার নিবন্ধিত নেই।</div>
                      ) : (
                        drivers.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              setKpiDetailModal(null);
                              setTab('drivers');
                              setSelectedDriverDetailId(d.id);
                            }}
                            className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-emerald-50/50 text-left cursor-pointer"
                          >
                            <div>
                              <div className="font-bold text-slate-900">
                                {d.name}{' '}
                                <span className="text-[11px] font-normal text-slate-500">
                                  ({d.vehicleType} · {d.vehicleNumber || 'নম্বর নেই'})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono-nums">
                                {d.phone} · ওয়ালেট: ৳{getDriverWalletBalance(d)} ·{' '}
                                {d.isOnline && d.status === 'approved' ? 'অনলাইন' : 'অফলাইন'}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  d.status === 'approved'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : d.status === 'pending'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {d.status}
                              </span>
                              <span className="text-[11px] font-bold text-emerald-700">
                                বিস্তারিত →
                              </span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </>
                )}

                {kpiDetailModal === 'active_rides' && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70">
                        <div className="text-[11px] text-emerald-700">মোট চলমান / অপেক্ষমাণ</div>
                        <div className="text-xl font-bold font-mono-nums text-emerald-900 mt-0.5">
                          {activeRidesList.length} টি
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/70">
                        <div className="text-[11px] text-amber-800">অপেক্ষমাণ (Searching)</div>
                        <div className="text-xl font-bold font-mono-nums text-amber-900 mt-0.5">
                          {activeRidesList.filter((r) => r.status === 'searching').length} টি
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/70">
                        <div className="text-[11px] text-rose-700">জরুরি এ্যাম্বুলেন্স</div>
                        <div className="text-xl font-bold font-mono-nums text-rose-800 mt-0.5">
                          {stats.activeEmergencyRides} টি
                        </div>
                      </div>
                    </div>
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {activeRidesList.length === 0 ? (
                        <div className="p-6 text-center text-slate-500">
                          এই মুহূর্তে কোনো চলমান বা অপেক্ষমাণ রাইড নেই।
                        </div>
                      ) : (
                        activeRidesList.map((r) => (
                          <div key={r.id} className="px-4 py-3 flex items-center justify-between gap-3">
                            <div>
                              <div className="font-bold text-slate-900">
                                {r.pickup} → {r.dropoff}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono-nums">
                                যাত্রী: {r.passengerName} ({r.passengerPhone}) · রাইডার:{' '}
                                {r.driverName || 'অপেক্ষমাণ'} · {r.vehicleType}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-bold font-mono-nums text-emerald-700">৳{r.fare}</div>
                              <div className="text-[10px] font-bold text-blue-700">{r.status}</div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}

                {kpiDetailModal === 'completed_rides' && (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                        <div className="text-[11px] text-slate-500">মোট বুকিং</div>
                        <div className="text-xl font-bold font-mono-nums text-slate-900 mt-0.5">
                          {rides.length}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70">
                        <div className="text-[11px] text-emerald-700">সম্পন্ন (Completed)</div>
                        <div className="text-xl font-bold font-mono-nums text-emerald-800 mt-0.5">
                          {completedRidesList.length}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/70">
                        <div className="text-[11px] text-rose-700">বাতিল (Cancelled)</div>
                        <div className="text-xl font-bold font-mono-nums text-rose-800 mt-0.5">
                          {rides.filter((r) => r.status === 'cancelled').length}
                        </div>
                      </div>
                    </div>
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {completedRidesList.length === 0 ? (
                        <div className="p-6 text-center text-slate-500">কোনো সম্পন্ন রাইড নেই।</div>
                      ) : (
                        completedRidesList.slice(0, 30).map((r) => (
                          <div key={r.id} className="px-4 py-3 flex items-center justify-between gap-3">
                            <div>
                              <div className="font-bold text-slate-900">
                                {r.pickup} → {r.dropoff}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono-nums">
                                যাত্রী: {r.passengerName} · রাইডার: {r.driverName || '—'} ·{' '}
                                {new Date(r.updatedAt).toLocaleDateString('bn-BD')}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-bold font-mono-nums text-emerald-700">৳{r.fare}</div>
                              <div className="text-[10px] text-slate-500">{r.vehicleType}</div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}

                {kpiDetailModal === 'revenue' && (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70">
                        <div className="text-[11px] text-emerald-700">সর্বমোট ট্রিপ আয়</div>
                        <div className="text-xl font-bold font-mono-nums text-emerald-900 mt-0.5">
                          ৳{stats.totalRevenue}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/70">
                        <div className="text-[11px] text-amber-800">প্ল্যাটফর্ম কমিশন</div>
                        <div className="text-xl font-bold font-mono-nums text-amber-900 mt-0.5">
                          ৳{stats.totalCommission}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                        <div className="text-[11px] text-slate-500">সক্রিয় সার্ভিস জোন</div>
                        <div className="text-xl font-bold font-mono-nums text-slate-900 mt-0.5">
                          {faresZones.zones.filter((z) => z.active).length} / {faresZones.zones.length}
                        </div>
                      </div>
                    </div>
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                            <th className="py-2.5 px-3.5 font-semibold">গাড়ির ধরন</th>
                            <th className="py-2.5 px-3.5 font-semibold text-right">সম্পন্ন ট্রিপ</th>
                            <th className="py-2.5 px-3.5 font-semibold text-right">মোট আয়</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {vehicleBreakdown.map((vb) => (
                            <tr key={vb.vehicleType}>
                              <td className="py-2.5 px-3.5 font-semibold text-slate-900">
                                {vb.vehicleType}
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-mono-nums text-slate-700">
                                {vb.count} টি
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-mono-nums font-bold text-emerald-700">
                                ৳{vb.revenue}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {kpiDetailModal === 'commission' && (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/70">
                        <div className="text-[11px] text-amber-800">মোট নির্ধারিত কমিশন</div>
                        <div className="text-xl font-bold font-mono-nums text-amber-900 mt-0.5">
                          ৳{stats.totalCommission}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70">
                        <div className="text-[11px] text-emerald-700">পরিশোধিত কমিশন</div>
                        <div className="text-xl font-bold font-mono-nums text-emerald-800 mt-0.5">
                          ৳{stats.totalCommissionSettled}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/70">
                        <div className="text-[11px] text-rose-700">মোট বকেয়া কমিশন</div>
                        <div className="text-xl font-bold font-mono-nums text-rose-800 mt-0.5">
                          ৳{Math.max(0, stats.totalCommission - stats.totalCommissionSettled)}
                        </div>
                      </div>
                    </div>
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-72 overflow-y-auto">
                      {driverFinancialSummaries.map((item) => (
                        <button
                          key={item.driver.id}
                          type="button"
                          onClick={() => {
                            setKpiDetailModal(null);
                            setTab('drivers');
                            setSelectedDriverDetailId(item.driver.id);
                          }}
                          className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-amber-50/40 text-left cursor-pointer"
                        >
                          <div>
                            <div className="font-bold text-slate-900">{item.driver.name}</div>
                            <div className="text-[11px] text-slate-500 font-mono-nums">
                              ট্রিপ: {item.completedCount} · কমিশন: ৳{item.totalCommissionPayable} · পরিশোধ: ৳
                              {item.totalCommissionPaid}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div
                              className={`font-bold font-mono-nums ${
                                item.remainingDue > 0 ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              বকেয়া: ৳{item.remainingDue}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">লেজার দেখুন →</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="text-[11px] text-slate-500">
                  অন্য কোনো ট্যাবে সরাসরি যেতে পাশের বাটন ব্যবহার করুন
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const targetTab =
                        kpiDetailModal === 'passengers'
                          ? 'passengers'
                          : kpiDetailModal === 'riders'
                            ? 'drivers'
                            : kpiDetailModal === 'commission'
                              ? 'wallet'
                              : 'rides';
                      setTab(targetTab);
                      if (kpiDetailModal === 'active_rides') setRideFilter('ongoing');
                      if (kpiDetailModal === 'completed_rides') setRideFilter('completed');
                      setKpiDetailModal(null);
                    }}
                    className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    পূর্ণ ট্যাবে যান →
                  </button>
                  <button
                    type="button"
                    onClick={() => setKpiDetailModal(null)}
                    className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    বন্ধ করুন
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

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

      {/* In-App Destructive Action Confirmation Dialog (No Browser Dialogs) */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label={confirmDialog.title}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                {confirmDialog.title}
              </h3>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="w-7 h-7 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 flex items-center justify-center cursor-pointer disabled:opacity-50"
                aria-label="বন্ধ করুন"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {confirmDialog.message}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  if (confirmBusy) return;
                  setActionErrorBanner('');
                  setConfirmBusy(true);
                  try {
                    await confirmDialog.onConfirm();
                    setConfirmDialog(null);
                  } catch (err) {
                    setActionErrorBanner(
                      err instanceof Error ? err.message : 'অপারেশন সম্পন্ন করা যায়নি।'
                    );
                    setConfirmDialog(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className={`h-9 px-4 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  confirmDialog.danger
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {confirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{confirmBusy ? 'অপেক্ষা করুন...' : confirmDialog.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
