import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  LogOut,
  Navigation,
  Phone,
  Power,
  Send,
  Siren,
  Star,
  TrendingUp,
  UserCog,
  Wallet,
  X,
} from 'lucide-react';
import {
  calculateCommissionAmount,
  DEFAULT_ADMIN_BKASH,
  DEFAULT_ADMIN_NAGAD,
  DEFAULT_COMMISSION_MODE,
  DEFAULT_COMMISSION_RATE,
  DEFAULT_FIXED_COMMISSION,
  DEFAULT_MIN_WALLET_THRESHOLD,
  getDriverWalletBalance,
} from '../data/seedData';
import {
  CommissionPayment,
  ConnectionMode,
  CustomLocation,
  Driver,
  FaresZonesConfig,
  Ride,
  RideStatus,
  User,
  VehicleType,
  WalletTopUpMethod,
  WalletTopUpRequest,
} from '../types';
import { AccountSettingsView } from './AccountSettingsView';
import { AuthScreen } from './AuthScreen';
import { InteractiveRouteMap } from './InteractiveRouteMap';
import { RideChatBox } from './RideChatBox';
import { RideRatingCard } from './RideRatingCard';
import { ShareTripButton } from './ShareTripButton';
import { VehicleIcon } from './VehicleIcon';
import { safeTelHref, sanitizeText } from '../utils/securityUtils';

interface DriverPortalProps {
  users: User[];
  drivers: Driver[];
  faresZones: FaresZonesConfig;
  customLocations?: CustomLocation[];
  rides: Ride[];
  walletTopUps: WalletTopUpRequest[];
  commissionPayments: CommissionPayment[];
  connectionMode: ConnectionMode;
  loggedInId: string | null;
  onAuthenticated: (role: 'passenger' | 'driver', id: string) => void;
  onLogout: () => void;
  onCreateUser: (input: {
    name: string;
    phone: string;
    password: string;
    securityQuestion?: string;
    recoveryAnswer?: string;
  }) => Promise<User>;
  onCreateDriver: (input: {
    name: string;
    phone: string;
    password: string;
    vehicleType: VehicleType;
    vehicleNumber?: string;
    nidNumber?: string;
    serviceArea?: string;
    vehicleModel?: string;
    licenseNumber?: string;
    seatCapacity?: string;
    ambulanceCategory?: string;
    hospitalName?: string;
    emergencyContactPhone?: string;
    status?: Driver['status'];
    isOnline?: boolean;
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
  onResetUserPassword?: (id: string, newPassword: string, recoveryAnswer: string) => Promise<void>;
  onResetDriverPassword?: (id: string, newPassword: string, recoveryAnswer: string) => Promise<void>;
  onToggleOnline: (driverId: string, isOnline: boolean) => Promise<void>;
  onAcceptRide: (rideId: string, driver: Driver) => Promise<void>;
  onUpdateRideStatus: (rideId: string, status: RideStatus) => Promise<void>;
  onSubmitWalletTopUp: (input: {
    driver: Driver;
    method: WalletTopUpMethod;
    amount: number;
    transactionId: string;
    senderPhone?: string;
  }) => Promise<WalletTopUpRequest>;
  onSubmitRideRating: (
    rideId: string,
    byRole: 'passenger' | 'driver',
    rating: number,
    note?: string
  ) => Promise<void>;
  onSendRideMessage: (input: {
    rideId: string;
    senderRole: 'passenger' | 'driver';
    senderId: string;
    senderName: string;
    text: string;
  }) => Promise<void>;
}

export const DriverPortal: React.FC<DriverPortalProps> = ({
  users,
  drivers,
  faresZones,
  customLocations = [],
  rides,
  walletTopUps,
  commissionPayments,
  connectionMode,
  loggedInId,
  onAuthenticated,
  onLogout,
  onCreateUser,
  onCreateDriver,
  onUpdateDriver,
  onResetUserPassword,
  onResetDriverPassword,
  onToggleOnline,
  onAcceptRide,
  onUpdateRideStatus,
  onSubmitWalletTopUp,
  onSubmitRideRating,
  onSendRideMessage,
}) => {
  const [tab, setTab] = useState<'requests' | 'active' | 'earnings' | 'wallet' | 'account'>('requests');
  const [rejectedRideIds, setRejectedRideIds] = useState<string[]>([]);
  const [busyRideId, setBusyRideId] = useState<string | null>(null);
  const [toggleOnlineBusy, setToggleOnlineBusy] = useState(false);
  const [acceptError, setAcceptError] = useState('');

  // Top-up Wallet Form State
  const [topUpMethod, setTopUpMethod] = useState<WalletTopUpMethod>('bKash');
  const [topUpAmount, setTopUpAmount] = useState('200');
  const [topUpTrxId, setTopUpTrxId] = useState('');
  const [topUpSenderPhone, setTopUpSenderPhone] = useState('');
  const [topUpBusy, setTopUpBusy] = useState(false);
  const [topUpError, setTopUpError] = useState('');
  const [topUpSuccess, setTopUpSuccess] = useState('');
  const [copiedNumber, setCopiedNumber] = useState('');

  const currentDriver = useMemo(
    () => drivers.find((d) => d.id === loggedInId) || null,
    [drivers, loggedInId]
  );

  const commissionMode = faresZones.commissionMode ?? DEFAULT_COMMISSION_MODE;
  const commissionRate = faresZones.commissionRate ?? DEFAULT_COMMISSION_RATE;
  const fixedCommissionAmount = faresZones.fixedCommissionAmount ?? DEFAULT_FIXED_COMMISSION;
  const commissionPolicyLabel =
    commissionMode === 'fixed'
      ? `নির্দিষ্ট ৳${fixedCommissionAmount} / ট্রিপ`
      : `${commissionRate}% / ট্রিপ`;
  const minThreshold = faresZones.minWalletThreshold ?? DEFAULT_MIN_WALLET_THRESHOLD;
  const adminBkash = faresZones.adminBkashNumber || DEFAULT_ADMIN_BKASH;
  const adminNagad = faresZones.adminNagadNumber || DEFAULT_ADMIN_NAGAD;
  const walletBalance = currentDriver ? getDriverWalletBalance(currentDriver) : 0;
  const isWalletBlocked = Boolean(currentDriver && walletBalance < minThreshold);
  const isWalletLowWarning = Boolean(currentDriver && !isWalletBlocked && walletBalance < 0);

  const myTopUps = useMemo(
    () => (currentDriver ? walletTopUps.filter((t) => t.driverId === currentDriver.id) : []),
    [walletTopUps, currentDriver]
  );

  const myCommissionPayments = useMemo(
    () =>
      currentDriver
        ? commissionPayments
            .filter((cp) => cp.driverId === currentDriver.id)
            .sort((a, b) => b.paidAt - a.paidAt)
        : [],
    [commissionPayments, currentDriver]
  );

  const pendingTopUpsCount = useMemo(
    () => myTopUps.filter((t) => t.status === 'pending').length,
    [myTopUps]
  );

  const onlineApprovedDrivers = useMemo(
    () => drivers.filter((d) => d.isOnline && d.status === 'approved'),
    [drivers]
  );

  const driverRides = useMemo(
    () => (currentDriver ? rides.filter((r) => r.driverId === currentDriver.id) : []),
    [rides, currentDriver]
  );

  const activeTrip = useMemo(
    () =>
      driverRides.find((r) => ['accepted', 'arrived', 'on_trip'].includes(r.status)) || null,
    [driverRides]
  );

  const incomingRequests = useMemo(() => {
    if (
      !currentDriver ||
      currentDriver.status !== 'approved' ||
      !currentDriver.isOnline ||
      isWalletBlocked ||
      activeTrip
    ) {
      return [];
    }
    return rides
      .filter(
        (r) =>
          r.status === 'searching' &&
          r.vehicleType === currentDriver.vehicleType &&
          !rejectedRideIds.includes(r.id)
      )
      .sort((a, b) => {
        const aUrgent = Number(Boolean(a.isEmergency || a.vehicleType === 'এ্যাম্বুলেন্স'));
        const bUrgent = Number(Boolean(b.isEmergency || b.vehicleType === 'এ্যাম্বুলেন্স'));
        if (bUrgent !== aUrgent) return bUrgent - aUrgent;
        return b.createdAt - a.createdAt;
      });
  }, [rides, currentDriver, isWalletBlocked, activeTrip, rejectedRideIds]);

  const completedTrips = useMemo(
    () => driverRides.filter((r) => r.status === 'completed'),
    [driverRides]
  );

  const todayCompletedTrips = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    return completedTrips.filter((r) => r.updatedAt >= startOfDay.getTime());
  }, [completedTrips]);

  const todayEarnings = useMemo(
    () =>
      todayCompletedTrips.reduce(
        (sum, r) => sum + (Number.isFinite(r.fare) ? r.fare : 0),
        0
      ),
    [todayCompletedTrips]
  );

  const totalEarnings = useMemo(
    () =>
      completedTrips.reduce(
        (sum, r) => sum + (Number.isFinite(r.fare) ? r.fare : 0),
        0
      ),
    [completedTrips]
  );

  const totalCommissionPayable = useMemo(
    () =>
      completedTrips.reduce(
        (sum, r) =>
          sum +
          (typeof r.commissionAmount === 'number' && Number.isFinite(r.commissionAmount)
            ? r.commissionAmount
            : calculateCommissionAmount(
                r.fare,
                commissionRate,
                commissionMode,
                fixedCommissionAmount
              )),
        0
      ),
    [completedTrips, commissionRate, commissionMode, fixedCommissionAmount]
  );

  const totalCommissionPaidLedger = useMemo(
    () =>
      myCommissionPayments.reduce(
        (sum, cp) => sum + (Number.isFinite(cp.amount) ? cp.amount : 0),
        0
      ),
    [myCommissionPayments]
  );

  const remainingCommissionDue = Math.max(0, totalCommissionPayable - totalCommissionPaidLedger);

  const averageRating = useMemo(() => {
    const rated = completedTrips.filter(
      (r) => typeof r.ratingByPassenger === 'number' && Number.isFinite(r.ratingByPassenger)
    );
    if (rated.length === 0) return null;
    const sum = rated.reduce((acc, r) => acc + (r.ratingByPassenger || 0), 0);
    return (sum / rated.length).toFixed(1);
  }, [completedTrips]);

  const latestUnratedCompleted = useMemo(
    () => completedTrips.find((r) => !r.ratingByDriver) || null,
    [completedTrips]
  );

  function handleAuthSuccess(role: 'passenger' | 'driver', id: string) {
    onAuthenticated(role, id);
    if (role === 'driver') {
      const hasActive = rides.some(
        (r) => r.driverId === id && ['accepted', 'arrived', 'on_trip'].includes(r.status)
      );
      setTab(hasActive ? 'active' : 'requests');
    }
  }

  async function handleAccept(rideId: string) {
    if (!currentDriver || currentDriver.status !== 'approved') return;
    setAcceptError('');
    if (isWalletBlocked) {
      setAcceptError(
        `আপনার ওয়ালেট ব্যালেন্স (৳${walletBalance}) সর্বনিম্ন সীমা (৳${minThreshold})-এর নিচে। আগে ওয়ালেট টপ-আপ করুন।`
      );
      setTab('wallet');
      return;
    }
    setBusyRideId(rideId);
    try {
      await onAcceptRide(rideId, currentDriver);
      setTab('active');
    } catch (err) {
      setAcceptError(err instanceof Error ? err.message : 'রাইড গ্রহণ করা যায়নি।');
    } finally {
      setBusyRideId(null);
    }
  }

  async function handleToggleOnlineSafe(nextOnline: boolean) {
    if (!currentDriver || toggleOnlineBusy) return;
    setAcceptError('');
    setToggleOnlineBusy(true);
    try {
      await onToggleOnline(currentDriver.id, nextOnline);
    } catch (err) {
      setAcceptError(err instanceof Error ? err.message : 'অনলাইন স্ট্যাটাস পরিবর্তন করা যায়নি।');
    } finally {
      setToggleOnlineBusy(false);
    }
  }

  async function handleAdvanceTrip(ride: Ride) {
    setAcceptError('');
    setBusyRideId(ride.id);
    try {
      if (ride.status === 'accepted') {
        await onUpdateRideStatus(ride.id, 'arrived');
      } else if (ride.status === 'arrived') {
        await onUpdateRideStatus(ride.id, 'on_trip');
      } else if (ride.status === 'on_trip') {
        await onUpdateRideStatus(ride.id, 'completed');
        setTab('earnings');
      }
    } catch (err) {
      setAcceptError(err instanceof Error ? err.message : 'ট্রিপের অবস্থা পরিবর্তন করা যায়নি।');
    } finally {
      setBusyRideId(null);
    }
  }

  async function handleTopUpSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentDriver) return;
    setTopUpError('');
    setTopUpSuccess('');

    const parsedAmount = Math.round(Number(topUpAmount));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 50) {
      setTopUpError('সর্বনিম্ন ৫০ টাকা (৳50) টপ-আপ পরিমাণ লিখুন।');
      return;
    }
    const cleanTrx = sanitizeText(topUpTrxId, 64).toUpperCase();
    if (cleanTrx.length < 5) {
      setTopUpError('সঠিক Transaction ID (TrxID) লিখুন (কমপক্ষে ৫ অক্ষর)।');
      return;
    }
    const cleanSender = sanitizeText(topUpSenderPhone, 32) || currentDriver.phone;

    setTopUpBusy(true);
    try {
      await onSubmitWalletTopUp({
        driver: currentDriver,
        method: topUpMethod,
        amount: parsedAmount,
        transactionId: cleanTrx,
        senderPhone: cleanSender,
      });
      setTopUpTrxId('');
      setTopUpSuccess(
        `৳${parsedAmount} (${topUpMethod}) টপ-আপ রিকোয়েস্ট পাঠানো হয়েছে! অ্যাডমিন অনুমোদন করলে ওয়ালেটে যোগ হবে।`
      );
    } catch (err) {
      setTopUpError(err instanceof Error ? err.message : 'টপ-আপ রিকোয়েস্ট পাঠানো যায়নি।');
    } finally {
      setTopUpBusy(false);
    }
  }

  async function handleCopyPaymentNumber(label: string, num: string) {
    try {
      await navigator.clipboard?.writeText(num);
      setCopiedNumber(label);
      setTimeout(() => setCopiedNumber(''), 2000);
    } catch {
      setCopiedNumber(label);
      setTimeout(() => setCopiedNumber(''), 2000);
    }
  }

  // --- Unauthenticated Driver Login / Sign-Up ---
  if (!currentDriver) {
    return (
      <AuthScreen
        defaultRole="driver"
        users={users}
        drivers={drivers}
        requireRiderApproval={faresZones.requireRiderApproval ?? true}
        onCreateUser={onCreateUser}
        onCreateDriver={onCreateDriver}
        onResetUserPassword={onResetUserPassword}
        onResetDriverPassword={onResetDriverPassword}
        onAuthenticated={handleAuthSuccess}
      />
    );
  }

  const isAccountRestricted = currentDriver.status !== 'approved';
  const activeZoneObj = activeTrip
    ? faresZones.zones.find((z) => z.nameBn === activeTrip.zone)
    : undefined;

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {/* Compact Header with Online/Offline Toggle */}
      <header className="shrink-0 px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setTab('account')}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
          title="প্রোফাইল ও অ্যাকাউন্ট সেটিংস"
        >
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <VehicleIcon type={currentDriver.vehicleType} className="w-7 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 flex items-center gap-1 truncate">
              <span className="truncate">{currentDriver.name}</span>
              {averageRating && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 shrink-0">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                  {averageRating}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {currentDriver.vehicleType} · {currentDriver.phone}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setTab('wallet')}
            className={`min-h-[38px] px-2.5 rounded-xl text-[11px] font-bold font-mono-nums inline-flex items-center gap-1 border cursor-pointer ${
              isWalletBlocked
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : isWalletLowWarning
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
            title="ওয়ালেট ব্যালেন্স · Wallet Balance"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>৳{walletBalance}</span>
          </button>

          <button
            type="button"
            disabled={isAccountRestricted || isWalletBlocked || toggleOnlineBusy}
            onClick={() => handleToggleOnlineSafe(!currentDriver.isOnline)}
            className={`min-h-[38px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              currentDriver.isOnline && !isAccountRestricted && !isWalletBlocked
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>
              {currentDriver.isOnline && !isAccountRestricted && !isWalletBlocked
                ? 'অনলাইন'
                : 'অফলাইন'}
            </span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[38px] w-9 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 flex items-center justify-center cursor-pointer"
            title="লগআউট"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
        {isAccountRestricted && (
          <div
            className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs ${
              currentDriver.status === 'pending'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {currentDriver.status === 'pending' ? (
              <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            ) : (
              <Ban className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            )}
            <div className="space-y-1">
              <div className="font-bold flex flex-wrap items-center gap-1.5">
                <span>
                  {currentDriver.status === 'suspended'
                    ? 'অ্যাকাউন্ট সাময়িকভাবে স্থগিত · Account Suspended'
                    : currentDriver.status === 'blocked'
                      ? 'অ্যাকাউন্ট ব্লক করা হয়েছে · Account Blocked'
                      : 'অ্যাকাউন্ট অ্যাডমিন অনুমোদনের অপেক্ষায় · Pending Approval'}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed">
                {currentDriver.status === 'pending'
                  ? 'আপনার নিবন্ধন ও গাড়ির তথ্য অ্যাডমিন যাচাই করছেন। অ্যাডমিন "Approved" করার আগে অনলাইন হওয়া বা রাইড গ্রহণ করা যাবে না।'
                  : currentDriver.status === 'suspended'
                    ? 'অ্যাডমিন আপনার রাইডার অ্যাকাউন্ট সাময়িকভাবে স্থগিত করেছেন। অনলাইন হওয়া ও রাইড গ্রহণ বন্ধ রয়েছে।'
                    : 'অ্যাডমিন আপনার রাইডার অ্যাকাউন্ট ব্লক করেছেন। বিস্তারিত জানতে অ্যাডমিনের সাথে যোগাযোগ করুন।'}
              </p>
            </div>
          </div>
        )}

        {isWalletBlocked && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 space-y-2 text-xs text-rose-900">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div>
                <div className="font-bold">
                  ওয়ালেট ব্যালেন্স কম (৳{walletBalance}) · Wallet Blocked
                </div>
                <p className="text-[11px] mt-0.5 text-rose-800">
                  ব্যালেন্স সর্বনিম্ন সীমা ৳{minThreshold}-এর নিচে নামায় অনলাইন হওয়া ও নতুন রাইড গ্রহণ বন্ধ রয়েছে।
                </p>
              </div>
            </div>
            {tab !== 'wallet' && (
              <button
                type="button"
                onClick={() => setTab('wallet')}
                className="w-full h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                ওয়ালেট টপ-আপ করুন · Top-up Wallet
              </button>
            )}
          </div>
        )}

        {isWalletLowWarning && tab !== 'wallet' && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-900">
            <div className="min-w-0">
              <span className="font-bold">কম ব্যালেন্স (৳{walletBalance})</span>{' '}
              <span className="text-[11px]">· ৳{minThreshold} হলে অনলাইন বন্ধ হবে।</span>
            </div>
            <button
              type="button"
              onClick={() => setTab('wallet')}
              className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold shrink-0 cursor-pointer"
            >
              টপ-আপ
            </button>
          </div>
        )}

        {acceptError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
            {acceptError}
          </div>
        )}

        {tab === 'requests' && (
          <>
            {activeTrip && (
              <button
                type="button"
                onClick={() => setTab('active')}
                className="w-full p-3.5 rounded-2xl bg-emerald-700 text-white flex items-center justify-between text-left shadow-sm cursor-pointer"
              >
                <div>
                  <div className="text-[11px] text-emerald-100 font-semibold">
                    একটি চলমান ট্রিপ আছে · Active Trip
                  </div>
                  <div className="text-sm font-bold">
                    {activeTrip.pickup} → {activeTrip.dropoff}
                  </div>
                </div>
                <span className="text-xs font-bold underline shrink-0">পরিচালনা →</span>
              </button>
            )}

            {isAccountRestricted ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      দাখিলকৃত গাড়ির তথ্য · Submitted Vehicle Details
                    </div>
                    <div className="text-[11px] text-slate-500">
                      অ্যাকাউন্ট স্ট্যাটাস:{' '}
                      <strong
                        className={
                          currentDriver.status === 'pending'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }
                      >
                        {currentDriver.status === 'pending'
                          ? 'Pending Approval'
                          : currentDriver.status === 'suspended'
                            ? 'Suspended'
                            : 'Blocked'}
                      </strong>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      currentDriver.status === 'pending'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {currentDriver.status === 'pending'
                      ? 'অপেক্ষমাণ'
                      : currentDriver.status === 'suspended'
                        ? 'স্থগিত'
                        : 'ব্লকড'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">গাড়ির ধরন</div>
                    <div className="font-bold text-slate-900">{currentDriver.vehicleType}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">গাড়ির / বডি নম্বর</div>
                    <div className="font-bold font-mono-nums text-slate-900">
                      {currentDriver.vehicleNumber || 'দেওয়া হয়নি'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">নিবন্ধন তারিখ · Reg. Date</div>
                    <div className="font-semibold font-mono-nums text-slate-900">
                      {new Date(currentDriver.createdAt).toLocaleDateString('bn-BD', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">এলাকা · Service Area</div>
                    <div className="font-semibold text-slate-900">
                      {currentDriver.serviceArea || 'নড়াইল'}
                    </div>
                  </div>
                  {currentDriver.nidNumber && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[10px] text-slate-500">এনআইডি নম্বর · NID</div>
                      <div className="font-semibold font-mono-nums text-slate-900">
                        {currentDriver.nidNumber}
                      </div>
                    </div>
                  )}
                  {currentDriver.vehicleModel && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[10px] text-slate-500">মডেল / ব্র্যান্ড</div>
                      <div className="font-semibold text-slate-900">
                        {currentDriver.vehicleModel}
                      </div>
                    </div>
                  )}
                  {currentDriver.vehicleType !== 'ভ্যান' &&
                    currentDriver.vehicleType !== 'ইজিবাইক' && (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-500">ড্রাইভিং লাইসেন্স</div>
                        <div className="font-semibold font-mono-nums text-slate-900">
                          {currentDriver.licenseNumber || 'লাইসেন্স দেওয়া হয়নি / নেই'}
                        </div>
                      </div>
                    )}
                  {currentDriver.seatCapacity && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-[10px] text-slate-500">আসন সংখ্যা</div>
                      <div className="font-semibold text-slate-900">
                        {currentDriver.seatCapacity}
                      </div>
                    </div>
                  )}
                  {currentDriver.ambulanceCategory && (
                    <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100">
                      <div className="text-[10px] text-rose-700">এ্যাম্বুলেন্স ক্যাটাগরি</div>
                      <div className="font-semibold text-rose-950">
                        {currentDriver.ambulanceCategory}
                      </div>
                    </div>
                  )}
                  {currentDriver.hospitalName && (
                    <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100 col-span-2">
                      <div className="text-[10px] text-rose-700">সংশ্লিষ্ট হাসপাতাল / সার্ভিস</div>
                      <div className="font-semibold text-rose-950">
                        {currentDriver.hospitalName}
                      </div>
                    </div>
                  )}
                  {currentDriver.emergencyContactPhone && (
                    <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100 col-span-2">
                      <div className="text-[10px] text-rose-700">জরুরি যোগাযোগ নম্বর</div>
                      <div className="font-semibold font-mono-nums text-rose-950">
                        {currentDriver.emergencyContactPhone}
                      </div>
                    </div>
                  )}
                  {currentDriver.adminNote && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 col-span-2">
                      <div className="text-[10px] font-bold text-amber-800">অ্যাডমিন নোট · Admin Note</div>
                      <div className="text-xs text-amber-950 mt-0.5">{currentDriver.adminNote}</div>
                    </div>
                  )}
                </div>
              </div>
            ) : isWalletBlocked ? null : !currentDriver.isOnline ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                  <Power className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  আপনি এখন অফলাইনে আছেন · You are Offline
                </h3>
                <p className="text-xs text-slate-500">
                  নতুন রাইড রিকোয়েস্ট পেতে অনলাইন বাটন চালু করুন।
                </p>
                <button
                  type="button"
                  disabled={toggleOnlineBusy}
                  onClick={() => handleToggleOnlineSafe(true)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 disabled:bg-emerald-400 text-white text-xs font-bold cursor-pointer"
                >
                  {toggleOnlineBusy ? 'অপেক্ষা করুন...' : 'অনলাইন হোন · Go Online'}
                </button>
              </div>
            ) : incomingRequests.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                  <BellRing className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  {currentDriver.vehicleType}-এর জন্য নতুন অনুরোধ খোঁজা হচ্ছে
                </h3>
                <p className="text-xs text-slate-500">
                  কোনো যাত্রী {currentDriver.vehicleType} বুক করলে এখানে সাথে সাথে দেখা যাবে।
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-700">
                    নতুন রাইড অনুরোধ · Incoming ({incomingRequests.length})
                  </h3>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    {currentDriver.vehicleType}
                  </span>
                </div>

                {incomingRequests.map((req) => {
                  const isUrgent = Boolean(
                    req.isEmergency || req.vehicleType === 'এ্যাম্বুলেন্স'
                  );
                  return (
                    <div
                      key={req.id}
                      className={`rounded-2xl p-4 space-y-3 shadow-xs ${
                        isUrgent
                          ? 'bg-rose-50/70 border-2 border-rose-500'
                          : 'bg-white border border-emerald-200'
                      }`}
                    >
                      {isUrgent && (
                        <div className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-extrabold flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5">
                            <Siren className="w-3.5 h-3.5 animate-pulse" />
                            জরুরি এ্যাম্বুলেন্স অনুরোধ · URGENT EMERGENCY
                          </span>
                          <a
                            href={safeTelHref(req.passengerPhone)}
                            className="underline font-mono-nums"
                          >
                            কল: {req.passengerPhone}
                          </a>
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            {req.passengerName}
                          </div>
                          <div className="text-xs text-slate-500 font-mono-nums">
                            {req.passengerPhone} · {req.zone}
                          </div>
                        </div>

                        <div className="text-right">
                          <div
                            className={`text-lg font-bold font-mono-nums ${
                              isUrgent ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            ৳{req.fare}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-nums">
                            {(Number.isFinite(req.distanceKm) ? req.distanceKm : 0).toFixed(1)} km · {req.paymentMethod}
                          </div>
                        </div>
                      </div>

                      <div className="bg-white/90 border border-slate-200/80 rounded-xl p-2.5 text-xs space-y-1">
                        <div>
                          <span className="text-emerald-700 font-semibold">পিকআপ:</span>{' '}
                          {req.pickup}
                        </div>
                        <div>
                          <span className="text-rose-700 font-semibold">গন্তব্য:</span>{' '}
                          {req.dropoff}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-nums pt-1 border-t border-slate-100">
                          {(() => {
                            const estComm = calculateCommissionAmount(
                              req.fare,
                              commissionRate,
                              commissionMode,
                              fixedCommissionAmount
                            );
                            return (
                              <>
                                কমিশন ({commissionPolicyLabel}): -৳{estComm} · নিট আয়: ৳
                                {req.fare - estComm}
                              </>
                            );
                          })()}
                        </div>
                        {req.transactionId && (
                          <div className="font-mono-nums text-[11px] text-slate-600">
                            TrxID: {req.transactionId}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setRejectedRideIds((prev) => [...prev, req.id])}
                          className="h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                          বাতিল · Reject
                        </button>

                        <button
                          type="button"
                          disabled={busyRideId === req.id}
                          onClick={() => handleAccept(req.id)}
                          className={`h-11 rounded-xl text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                            isUrgent
                              ? 'bg-rose-600 hover:bg-rose-700'
                              : 'bg-emerald-600 hover:bg-emerald-700'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                          গ্রহণ করুন · Accept
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === 'active' && (
          <>
            {!activeTrip ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  কোনো চলমান ট্রিপ নেই · No Active Trip
                </h3>
                <p className="text-xs text-slate-500">
                  অনুরোধ ট্যাব থেকে একটি রাইড গ্রহণ করুন।
                </p>
                <button
                  type="button"
                  onClick={() => setTab('requests')}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                >
                  অনুরোধ দেখুন · View Requests
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {(activeTrip.isEmergency || activeTrip.vehicleType === 'এ্যাম্বুলেন্স') && (
                  <div className="p-3 rounded-2xl bg-rose-600 text-white flex items-center gap-2 text-xs font-extrabold shadow-xs">
                    <Siren className="w-4 h-4 shrink-0" />
                    <span>জরুরি এ্যাম্বুলেন্স ট্রিপ চলছে · PRIORITY EMERGENCY TRIP</span>
                  </div>
                )}

                <InteractiveRouteMap
                  zone={activeZoneObj}
                  allZones={faresZones.zones}
                  customLocations={customLocations}
                  pickup={activeTrip.pickup}
                  dropoff={activeTrip.dropoff}
                  pickupCoords={
                    typeof activeTrip.pickupLat === 'number' &&
                    typeof activeTrip.pickupLng === 'number'
                      ? [activeTrip.pickupLat, activeTrip.pickupLng]
                      : null
                  }
                  dropoffCoords={
                    typeof activeTrip.dropoffLat === 'number' &&
                    typeof activeTrip.dropoffLng === 'number'
                      ? [activeTrip.dropoffLat, activeTrip.dropoffLng]
                      : null
                  }
                  distanceKm={activeTrip.distanceKm}
                  rideStatus={activeTrip.status}
                  vehicleType={activeTrip.vehicleType}
                  onlineDrivers={onlineApprovedDrivers}
                  compact
                />

                <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-500">যাত্রী · Passenger</div>
                      <div className="text-base font-bold text-slate-900 truncate">
                        {activeTrip.passengerName}
                      </div>
                      <div className="text-xs text-slate-600 font-mono-nums">
                        {activeTrip.passengerPhone}
                      </div>
                    </div>
                    <a
                      href={safeTelHref(activeTrip.passengerPhone)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex flex-col items-center justify-center shrink-0"
                    >
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" /> কল করুন
                      </span>
                      <span className="text-[10px] font-mono-nums opacity-90">
                        {activeTrip.passengerPhone}
                      </span>
                    </a>
                  </div>

                  <div className="text-xs space-y-1.5">
                    <div>
                      <span className="font-semibold text-emerald-700">পিকআপ:</span>{' '}
                      {activeTrip.pickup} ({activeTrip.zone})
                    </div>
                    <div>
                      <span className="font-semibold text-rose-700">গন্তব্য:</span>{' '}
                      {activeTrip.dropoff}
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="text-slate-500 font-mono-nums">
                        {(Number.isFinite(activeTrip.distanceKm) ? activeTrip.distanceKm : 0).toFixed(1)} km · {activeTrip.paymentMethod}
                        {activeTrip.transactionId ? ` (${activeTrip.transactionId})` : ''}
                      </span>
                      <div className="text-right">
                        <span className="text-base font-bold font-mono-nums text-emerald-700">
                          ৳{activeTrip.fare}
                        </span>
                        <div className="text-[10px] text-slate-500 font-mono-nums">
                          কমিশন ({commissionPolicyLabel}): -৳
                          {calculateCommissionAmount(
                            activeTrip.fare,
                            commissionRate,
                            commissionMode,
                            fixedCommissionAmount
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <ShareTripButton ride={activeTrip} />

                  {/* Step-by-Step Controls */}
                  <button
                    type="button"
                    disabled={busyRideId === activeTrip.id}
                    onClick={() => handleAdvanceTrip(activeTrip)}
                    className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-colors cursor-pointer"
                  >
                    {activeTrip.status === 'accepted'
                      ? 'পিকআপে পৌঁছেছি / Arrived'
                      : activeTrip.status === 'arrived'
                        ? 'ট্রিপ শুরু করুন / Start Trip'
                        : 'ট্রিপ সম্পন্ন / Complete Trip'}
                  </button>
                </section>

                {/* Real-Time Quick Chat Box */}
                <RideChatBox
                  rideId={activeTrip.id}
                  role="driver"
                  senderId={currentDriver.id}
                  senderName={currentDriver.name}
                  otherPartyName={activeTrip.passengerName}
                  connectionMode={connectionMode}
                  onSendMessage={onSendRideMessage}
                />
              </div>
            )}
          </>
        )}

        {tab === 'earnings' && (
          <div className="space-y-4">
            {/* Highlighted Post-Trip Rating Prompt */}
            {latestUnratedCompleted && (
              <RideRatingCard
                ride={latestUnratedCompleted}
                role="driver"
                onSubmitRating={onSubmitRideRating}
              />
            )}

            {/* Rider Registration & Area Strip */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold text-slate-900">{currentDriver.name}</div>
                <div className="text-[11px] text-slate-500">
                  {currentDriver.vehicleType}
                  {currentDriver.serviceArea ? ` · ${currentDriver.serviceArea}` : ''}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-500">নিবন্ধন তারিখ · Reg. Date</div>
                <div className="font-bold font-mono-nums text-slate-800">
                  {new Date(currentDriver.createdAt).toLocaleDateString('bn-BD', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </div>
              </div>
            </div>

            {/* Today's & Total Earnings Summary */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-3.5">
                <div className="text-[11px] font-semibold text-emerald-800">
                  আজকের সম্পন্ন রাইড · Today Rides
                </div>
                <div className="text-2xl font-bold font-mono-nums text-emerald-900 mt-1">
                  {todayCompletedTrips.length} টি
                </div>
              </div>
              <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-3.5">
                <div className="text-[11px] font-semibold text-emerald-800">
                  আজকের মোট আয় · Today Earnings
                </div>
                <div className="text-2xl font-bold font-mono-nums text-emerald-700 mt-1">
                  ৳{todayEarnings}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                <div className="text-[11px] text-slate-500">
                  সর্বমোট আয় · All-Time ({completedTrips.length} টি ট্রিপ)
                </div>
                <div className="text-xl font-bold font-mono-nums text-slate-900 mt-1">
                  ৳{totalEarnings}
                </div>
                <div className="text-[10px] text-emerald-700 font-mono-nums mt-0.5">
                  নিট আয়: ৳{Math.max(0, totalEarnings - totalCommissionPayable)}
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
                <div className="text-[11px] text-slate-500">গড় রেটিং · Avg Rating</div>
                <div className="text-xl font-bold font-mono-nums text-amber-600 mt-1 flex items-center gap-1">
                  <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
                  <span>{averageRating || '—'}</span>
                </div>
              </div>
            </div>

            {/* Financial Ledger Summary Card */}
            <section className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">কমিশন ও বকেয়া হিসাব · Ledger</h3>
                <span className="text-[10px] font-semibold text-slate-500 font-mono-nums">
                  নীতি: {commissionPolicyLabel}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] text-slate-500">মোট কমিশন</div>
                  <div className="text-sm font-bold font-mono-nums text-slate-900 mt-0.5">
                    ৳{totalCommissionPayable}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-100">
                  <div className="text-[10px] text-emerald-800">পরিশোধিত</div>
                  <div className="text-sm font-bold font-mono-nums text-emerald-700 mt-0.5">
                    ৳{totalCommissionPaidLedger}
                  </div>
                </div>
                <div
                  className={`p-2 rounded-xl border ${
                    remainingCommissionDue > 0
                      ? 'bg-rose-50 border-rose-200'
                      : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <div
                    className={`text-[10px] ${
                      remainingCommissionDue > 0 ? 'text-rose-700' : 'text-slate-500'
                    }`}
                  >
                    বকেয়া · Due
                  </div>
                  <div
                    className={`text-sm font-bold font-mono-nums mt-0.5 ${
                      remainingCommissionDue > 0 ? 'text-rose-700' : 'text-slate-800'
                    }`}
                  >
                    ৳{remainingCommissionDue}
                  </div>
                </div>
              </div>

              {/* Commission Payment Dates & History inside Earnings */}
              <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>কমিশন পরিশোধের ইতিহাস (তারিখসহ)</span>
                  <span className="font-mono-nums text-slate-500">
                    {myCommissionPayments.length} বার
                  </span>
                </div>
                {myCommissionPayments.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    এখনও কোনো কমিশন পেমেন্ট রেকর্ড করা হয়নি।
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {myCommissionPayments.slice(0, 5).map((cp) => (
                      <div
                        key={cp.id}
                        className="p-2 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 truncate">
                            {cp.method === 'Cash'
                              ? 'নগদ পরিশোধ'
                              : cp.method === 'bKash'
                                ? 'বিকাশ পরিশোধ'
                                : 'নগদ অ্যাপ'}
                            {cp.note ? ` · ${cp.note}` : ''}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono-nums">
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
                          </div>
                        </div>
                        <span className="font-bold font-mono-nums text-emerald-700 shrink-0">
                          ৳{cp.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-700">
                সম্পন্ন ট্রিপ ও প্রতি ট্রিপ কমিশন ({completedTrips.length})
              </h3>
              {completedTrips.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  এখনও কোনো ট্রিপ সম্পন্ন হয়নি।
                </div>
              ) : (
                completedTrips.map((trip) => {
                  const tripComm =
                    typeof trip.commissionAmount === 'number'
                      ? trip.commissionAmount
                      : calculateCommissionAmount(
                          trip.fare,
                          commissionRate,
                          commissionMode,
                          fixedCommissionAmount
                        );
                  return (
                  <div
                    key={trip.id}
                    className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {trip.pickup} → {trip.dropoff}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-nums">
                          {trip.passengerName} · {(Number.isFinite(trip.distanceKm) ? trip.distanceKm : 0).toFixed(1)} কিমি · {trip.paymentMethod}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono-nums mt-0.5">
                          {new Date(trip.updatedAt).toLocaleDateString('bn-BD', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          ·{' '}
                          {new Date(trip.updatedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold font-mono-nums text-emerald-700">
                          ভাড়া: ৳{trip.fare}
                        </div>
                        <div className="text-[10px] text-rose-600 font-mono-nums">
                          কমিশন: -৳{tripComm} · নিট: ৳{Math.max(0, trip.fare - tripComm)}
                        </div>
                        <div className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> সম্পন্ন
                        </div>
                        {trip.ratingByPassenger && (
                          <div className="inline-flex items-center gap-0.5 text-[10px] text-amber-600 font-bold ml-1.5">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {trip.ratingByPassenger}
                          </div>
                        )}
                      </div>
                    </div>

                    {trip.id !== latestUnratedCompleted?.id && (
                      <RideRatingCard
                        ride={trip}
                        role="driver"
                        onSubmitRating={onSubmitRideRating}
                      />
                    )}
                  </div>
                  );
                })
              )}
            </section>
          </div>
        )}

        {tab === 'wallet' && (
          <div className="space-y-4">
            {/* Wallet Balance Summary */}
            <section
              className={`rounded-2xl p-4 border space-y-3 ${
                isWalletBlocked
                  ? 'bg-rose-50 border-rose-300'
                  : 'bg-emerald-700 border-emerald-700 text-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div
                    className={`text-[11px] font-semibold ${
                      isWalletBlocked ? 'text-rose-800' : 'text-emerald-100'
                    }`}
                  >
                    রাইডার ওয়ালেট ব্যালেন্স · Wallet Balance
                  </div>
                  <div
                    className={`text-3xl font-extrabold font-mono-nums mt-1 ${
                      isWalletBlocked ? 'text-rose-900' : 'text-white'
                    }`}
                  >
                    ৳{walletBalance}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    isWalletBlocked
                      ? 'bg-rose-600 text-white'
                      : 'bg-white/20 text-white'
                  }`}
                >
                  {isWalletBlocked ? 'রিচার্জ প্রয়োজন' : 'সক্রিয় ওয়ালেট'}
                </span>
              </div>

              <div
                className={`grid grid-cols-3 gap-2 pt-2.5 border-t text-[11px] ${
                  isWalletBlocked
                    ? 'border-rose-200 text-rose-900'
                    : 'border-emerald-600 text-emerald-50'
                }`}
              >
                <div>
                  <div className="opacity-80">কমিশন নীতি</div>
                  <div className="font-bold font-mono-nums">{commissionPolicyLabel}</div>
                </div>
                <div>
                  <div className="opacity-80">বাকি কমিশন</div>
                  <div className="font-bold font-mono-nums">৳{remainingCommissionDue}</div>
                </div>
                <div>
                  <div className="opacity-80">সর্বনিম্ন সীমা</div>
                  <div className="font-bold font-mono-nums">৳{minThreshold}</div>
                </div>
              </div>
            </section>

            {/* Commission Financial Ledger & Receipt History */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">কমিশন ও আর্থিক হিসাব</h3>
                <span className="text-[11px] font-semibold text-emerald-700 font-mono-nums">
                  {completedTrips.length} টি সম্পন্ন ট্রিপ
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="text-[10px] text-slate-500">মোট প্রদেয়</div>
                  <div className="text-sm font-extrabold font-mono-nums text-slate-900 mt-0.5">
                    ৳{totalCommissionPayable}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                  <div className="text-[10px] text-emerald-800">পরিশোধিত</div>
                  <div className="text-sm font-extrabold font-mono-nums text-emerald-700 mt-0.5">
                    ৳{totalCommissionPaidLedger}
                  </div>
                </div>
                <div
                  className={`p-2.5 rounded-xl border ${
                    remainingCommissionDue > 0
                      ? 'bg-rose-50 border-rose-200'
                      : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <div
                    className={`text-[10px] ${
                      remainingCommissionDue > 0 ? 'text-rose-700' : 'text-slate-500'
                    }`}
                  >
                    বাকি আছে
                  </div>
                  <div
                    className={`text-sm font-extrabold font-mono-nums mt-0.5 ${
                      remainingCommissionDue > 0 ? 'text-rose-700' : 'text-slate-800'
                    }`}
                  >
                    ৳{remainingCommissionDue}
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="text-[11px] font-bold text-slate-700">
                  কমিশন পেমেন্ট রসিদ তালিকা ({myCommissionPayments.length})
                </div>
                {myCommissionPayments.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    এখনও কোনো কমিশন পেমেন্ট রেকর্ড করা হয়নি।
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {myCommissionPayments.map((cp) => (
                      <div
                        key={cp.id}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800">
                            {cp.method === 'Cash'
                              ? 'নগদ পরিশোধ'
                              : cp.method === 'bKash'
                                ? 'বিকাশ পরিশোধ'
                                : 'নগদ অ্যাপ পরিশোধ'}
                            {cp.note ? ` · ${cp.note}` : ''}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono-nums">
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
                          </div>
                        </div>
                        <span className="font-bold font-mono-nums text-emerald-700 shrink-0">
                          ৳{cp.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Admin bKash & Nagad Numbers */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  টাকা পাঠানোর নম্বর · Admin Payment Numbers
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  নিচের বিকাশ বা নগদ নম্বরে Send Money করে নিচে Transaction ID (TrxID) দিন।
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-rose-800">বিকাশ (bKash Personal)</div>
                    <div className="text-sm font-extrabold font-mono-nums text-slate-900">
                      {adminBkash}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyPaymentNumber('bKash', adminBkash)}
                    className="h-9 px-3 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedNumber === 'bKash' ? 'কপি হয়েছে!' : 'কপি'}</span>
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-amber-800">নগদ (Nagad Personal)</div>
                    <div className="text-sm font-extrabold font-mono-nums text-slate-900">
                      {adminNagad}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyPaymentNumber('Nagad', adminNagad)}
                    className="h-9 px-3 rounded-lg bg-white border border-amber-200 hover:bg-amber-100 text-amber-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedNumber === 'Nagad' ? 'কপি হয়েছে!' : 'কপি'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Top-up Request Form */}
            <form
              onSubmit={handleTopUpSubmit}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5"
            >
              <h3 className="text-xs font-bold text-slate-900">
                টপ-আপ রিকোয়েস্ট পাঠান · Top-up Wallet
              </h3>

              <div className="grid grid-cols-2 gap-2">
                {(['bKash', 'Nagad'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTopUpMethod(m)}
                    className={`h-10 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      topUpMethod === m
                        ? m === 'bKash'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-amber-600 text-white border-amber-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {m === 'bKash' ? 'বিকাশ (bKash)' : 'নগদ (Nagad)'}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  পরিমাণ (টাকা) · Amount (BDT)
                </label>
                <div className="grid grid-cols-4 gap-1.5 mb-2">
                  {['100', '200', '500', '1000'].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTopUpAmount(amt)}
                      className={`h-8 rounded-lg border text-xs font-mono-nums font-bold cursor-pointer ${
                        topUpAmount === amt
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      ৳{amt}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={50}
                  max={50000}
                  required
                  value={topUpAmount}
                  onChange={(e) => setTopUpAmount(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-nums font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  ট্রানজেকশন আইডি · Transaction ID (TrxID)
                </label>
                <input
                  type="text"
                  required
                  value={topUpTrxId}
                  onChange={(e) => setTopUpTrxId(e.target.value)}
                  placeholder="যেমন: BKA8X92K10"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-nums uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  যে নম্বর থেকে পাঠিয়েছেন (ঐচ্ছিক) · Sender Phone
                </label>
                <input
                  type="tel"
                  value={topUpSenderPhone}
                  onChange={(e) => setTopUpSenderPhone(e.target.value)}
                  placeholder={currentDriver.phone}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {topUpError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {topUpError}
                </div>
              )}

              {topUpSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                  {topUpSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={topUpBusy}
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{topUpBusy ? 'পাঠানো হচ্ছে...' : 'টপ-আপ রিকোয়েস্ট পাঠান · Submit'}</span>
              </button>
            </form>

            {/* Top-Up History */}
            <section className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-700">
                টপ-আপ ইতিহাস · Top-Up History ({myTopUps.length})
              </h3>
              {myTopUps.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                  এখনও কোনো টপ-আপ রিকোয়েস্ট পাঠানো হয়নি।
                </div>
              ) : (
                myTopUps.map((req) => (
                  <div
                    key={req.id}
                    className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900">{req.method}</span>
                        <span className="text-[11px] font-mono-nums text-slate-600">
                          · TrxID: {req.transactionId}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono-nums mt-0.5">
                        {new Date(req.createdAt).toLocaleDateString('bn-BD', {
                          day: 'numeric',
                          month: 'short',
                        })}{' '}
                        ·{' '}
                        {new Date(req.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                      {req.adminNote && (
                        <div className="text-[11px] text-slate-600 mt-1">{req.adminNote}</div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono-nums text-slate-900">
                        +৳{req.amount}
                      </div>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          req.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'rejected'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {req.status === 'approved'
                          ? 'অনুমোদিত'
                          : req.status === 'rejected'
                            ? 'বাতিল'
                            : 'অপেক্ষমাণ'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        )}

        {tab === 'account' && (
          <AccountSettingsView
            role="driver"
            account={currentDriver}
            allAccounts={drivers}
            onUpdateAccount={(id, patch) => onUpdateDriver(id, patch)}
            onLogout={onLogout}
          />
        )}
      </main>

      {/* Bottom Tab Bar */}
      <nav className="shrink-0 h-16 bg-white border-t border-slate-200 grid grid-cols-5">
        <button
          type="button"
          onClick={() => setTab('requests')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold relative cursor-pointer ${
            tab === 'requests' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <BellRing className="w-4 h-4" />
          <span>অনুরোধ ({incomingRequests.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('active')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold relative cursor-pointer ${
            tab === 'active' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Navigation className="w-4 h-4" />
          <span>চলমান</span>
          {activeTrip && (
            <span className="absolute top-2.5 right-1/4 w-2 h-2 rounded-full bg-emerald-600" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab('earnings')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            tab === 'earnings' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>আয় (৳{todayEarnings})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('wallet')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold relative cursor-pointer ${
            tab === 'wallet'
              ? 'text-emerald-700'
              : isWalletBlocked
                ? 'text-rose-600'
                : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>ওয়ালেট</span>
          {(isWalletBlocked || pendingTopUpsCount > 0) && (
            <span
              className={`absolute top-2 right-1/4 w-2 h-2 rounded-full ${
                isWalletBlocked ? 'bg-rose-600' : 'bg-amber-500'
              }`}
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab('account')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            tab === 'account' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <UserCog className="w-4 h-4" />
          <span>অ্যাকাউন্ট</span>
        </button>
      </nav>
    </div>
  );
};
