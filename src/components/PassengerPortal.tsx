import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Banknote,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  LogOut,
  MapPin,
  Phone,
  ShieldAlert,
  Siren,
  Smartphone,
  Star,
  UserCog,
  XCircle,
} from 'lucide-react';
import {
  calculateFare,
  calculateFareBreakdown,
  calculateZoneDistanceKm,
  FarePricingOptions,
} from '../data/seedData';
import {
  ConnectionMode,
  CustomLocation,
  Driver,
  FaresZonesConfig,
  PaymentMethod,
  Ride,
  RideStatus,
  UpazilaName,
  User,
  VehicleType,
} from '../types';
import { fetchOsrmRoadDistanceKm } from '../utils/geocodingUtils';
import { HAS_GOOGLE_MAPS_API_KEY } from '../utils/googleMapsConfig';
import { getPointLatLng, haversineDistanceKm, LatLngTuple } from '../utils/narailGeo';
import { AccountSettingsView } from './AccountSettingsView';
import { AuthScreen } from './AuthScreen';
import { InteractiveRouteMap } from './InteractiveRouteMap';
import { LocationAutocompleteInput } from './LocationAutocompleteInput';
import { RideChatBox } from './RideChatBox';
import { RideRatingCard } from './RideRatingCard';
import { ShareTripButton } from './ShareTripButton';
import { VehicleIcon } from './VehicleIcon';
import { safeTelHref, sanitizeText } from '../utils/securityUtils';

interface PassengerPortalProps {
  users: User[];
  drivers: Driver[];
  faresZones: FaresZonesConfig;
  customLocations: CustomLocation[];
  rides: Ride[];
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
  onUpdateUser: (
    id: string,
    patch: Partial<
      Pick<User, 'name' | 'phone' | 'password' | 'status' | 'securityQuestion' | 'recoveryPinHash'>
    > & { recoveryAnswer?: string }
  ) => Promise<void>;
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
  onResetUserPassword?: (id: string, newPassword: string, recoveryAnswer: string) => Promise<void>;
  onResetDriverPassword?: (id: string, newPassword: string, recoveryAnswer: string) => Promise<void>;
  onCreateRide: (input: {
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
    vehicleType: VehicleType;
    fare: number;
    paymentMethod: PaymentMethod;
    transactionId?: string;
    isEmergency?: boolean;
  }) => Promise<Ride>;
  onCancelRide: (rideId: string) => Promise<void>;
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

const RIDE_STEPS: { key: RideStatus; labelBn: string; labelEn: string }[] = [
  { key: 'searching', labelBn: 'ড্রাইভার খোঁজা হচ্ছে', labelEn: 'Searching' },
  { key: 'accepted', labelBn: 'গৃহীত হয়েছে', labelEn: 'Accepted' },
  { key: 'arrived', labelBn: 'পিকআপে পৌঁছেছেন', labelEn: 'Arriving' },
  { key: 'on_trip', labelBn: 'যাত্রা চলছে', labelEn: 'On Trip' },
  { key: 'completed', labelBn: 'সম্পন্ন', labelEn: 'Completed' },
];

export const PassengerPortal: React.FC<PassengerPortalProps> = ({
  users,
  drivers,
  faresZones,
  customLocations,
  rides,
  connectionMode,
  loggedInId,
  onAuthenticated,
  onLogout,
  onCreateUser,
  onUpdateUser,
  onCreateDriver,
  onResetUserPassword,
  onResetDriverPassword,
  onCreateRide,
  onCancelRide,
  onSubmitRideRating,
  onSendRideMessage,
}) => {
  const [tab, setTab] = useState<'book' | 'live' | 'history' | 'account'>('book');
  const [showEmergencyPanel, setShowEmergencyPanel] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'completed' | 'cancelled'>('all');

  const activeZones = useMemo(
    () => faresZones.zones.filter((z) => z.active),
    [faresZones.zones]
  );

  const [upazilaFilter, setUpazilaFilter] = useState<'all' | UpazilaName>('all');
  const [zoneSearch, setZoneSearch] = useState('');

  const filteredZones = useMemo(() => {
    const q = zoneSearch.trim().toLowerCase();
    return activeZones.filter((z) => {
      if (upazilaFilter !== 'all' && (z.upazila || 'অন্যান্য') !== upazilaFilter) {
        return false;
      }
      if (!q) return true;
      return (
        z.nameBn.toLowerCase().includes(q) ||
        z.nameEn.toLowerCase().includes(q) ||
        z.points.some(
          (p) => p.nameBn.toLowerCase().includes(q) || p.nameEn.toLowerCase().includes(q)
        )
      );
    });
  }, [activeZones, upazilaFilter, zoneSearch]);

  const [selectedZoneName, setSelectedZoneName] = useState<string>(
    activeZones[0]?.nameBn || 'মাইজপাড়া'
  );

  const currentZone = useMemo(
    () => activeZones.find((z) => z.nameBn === selectedZoneName) || activeZones[0],
    [activeZones, selectedZoneName]
  );

  const [pickup, setPickup] = useState<string>(currentZone?.points[0]?.nameBn || '');
  const [dropoff, setDropoff] = useState<string>(currentZone?.points[1]?.nameBn || '');
  const [pickupCoords, setPickupCoords] = useState<LatLngTuple | null>(null);
  const [dropoffCoords, setDropoffCoords] = useState<LatLngTuple | null>(null);
  const [mapSelectMode, setMapSelectMode] = useState<'pickup' | 'dropoff'>('pickup');

  const [selectedVehicle, setSelectedVehicle] = useState<VehicleType>('মটরবাইক');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [transactionId, setTransactionId] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');

  function resolveKnownCoords(nameBn: string, preferredZone?: typeof currentZone): LatLngTuple | null {
    const clean = nameBn.trim().toLowerCase();
    if (!clean) return null;
    const customMatch = customLocations.find(
      (l) =>
        l.active &&
        typeof l.lat === 'number' &&
        typeof l.lng === 'number' &&
        (l.nameBn.trim().toLowerCase() === clean ||
          (l.nameEn || '').trim().toLowerCase() === clean)
    );
    if (customMatch && typeof customMatch.lat === 'number' && typeof customMatch.lng === 'number') {
      return [customMatch.lat, customMatch.lng];
    }
    if (preferredZone) {
      const pt = preferredZone.points.find((p) => p.nameBn.trim().toLowerCase() === clean);
      if (pt) return getPointLatLng(preferredZone, pt);
    }
    for (const z of activeZones) {
      const pt = z.points.find((p) => p.nameBn.trim().toLowerCase() === clean);
      if (pt) return getPointLatLng(z, pt);
    }
    return null;
  }

  // Initialize default pickup & dropoff when empty or on initial load
  useEffect(() => {
    if (!currentZone) return;
    const pts = currentZone.points;
    if (pts.length >= 2) {
      if (!pickup) {
        setPickup(pts[0].nameBn);
        setPickupCoords(getPointLatLng(currentZone, pts[0]));
      }
      if (!dropoff) {
        setDropoff(pts[1].nameBn);
        setDropoffCoords(getPointLatLng(currentZone, pts[1]));
      }
    }
  }, [currentZone, pickup, dropoff]);

  function selectZoneAndResetPoints(zoneNameBn: string) {
    setSelectedZoneName(zoneNameBn);
    const nextZone = activeZones.find((z) => z.nameBn === zoneNameBn);
    if (nextZone && nextZone.points.length >= 2) {
      setPickup(nextZone.points[0].nameBn);
      setDropoff(nextZone.points[1].nameBn);
      setPickupCoords(getPointLatLng(nextZone, nextZone.points[0]));
      setDropoffCoords(getPointLatLng(nextZone, nextZone.points[1]));
    }
  }

  const currentUser = useMemo(
    () => users.find((u) => u.id === loggedInId) || null,
    [users, loggedInId]
  );

  const passengerRides = useMemo(
    () => (currentUser ? rides.filter((r) => r.passengerId === currentUser.id) : []),
    [rides, currentUser]
  );

  const activeRide = useMemo(
    () =>
      passengerRides.find((r) =>
        ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
      ) || null,
    [passengerRides]
  );

  const latestCompletedOrCancelled = useMemo(
    () =>
      passengerRides.find((r) => r.status === 'completed' || r.status === 'cancelled') || null,
    [passengerRides]
  );

  const completedPassengerRides = useMemo(
    () => passengerRides.filter((r) => r.status === 'completed'),
    [passengerRides]
  );

  const totalSpent = useMemo(
    () =>
      completedPassengerRides.reduce(
        (sum, r) => sum + (Number.isFinite(r.fare) && r.fare > 0 ? r.fare : 0),
        0
      ),
    [completedPassengerRides]
  );

  const filteredHistoryRides = useMemo(() => {
    if (historyFilter === 'all') return passengerRides;
    return passengerRides.filter((r) => r.status === historyFilter);
  }, [passengerRides, historyFilter]);

  // Prioritize approved & online Ambulance drivers for Emergency Ambulance panel
  const prioritizedAmbulanceDrivers = useMemo(() => {
    return drivers
      .filter((d) => d.vehicleType === 'এ্যাম্বুলেন্স' && d.status === 'approved')
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline));
  }, [drivers]);

  // Approved online riders for live OpenStreetMap markers
  const onlineApprovedDrivers = useMemo(
    () => drivers.filter((d) => d.isOnline && d.status === 'approved'),
    [drivers]
  );

  // Compute average ratings per driver from completed rides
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

  const resolvedP1Coord = useMemo(
    () => pickupCoords || resolveKnownCoords(pickup, currentZone),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pickupCoords, pickup, currentZone, customLocations, activeZones]
  );

  const resolvedP2Coord = useMemo(
    () => dropoffCoords || resolveKnownCoords(dropoff, currentZone),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dropoffCoords, dropoff, currentZone, customLocations, activeZones]
  );

  const instantDistanceKm = useMemo(() => {
    if (!pickup.trim() || !dropoff.trim() || pickup.trim() === dropoff.trim()) {
      return 0;
    }
    if (resolvedP1Coord && resolvedP2Coord) {
      return haversineDistanceKm(resolvedP1Coord, resolvedP2Coord);
    }
    return calculateZoneDistanceKm(currentZone, pickup, dropoff, activeZones);
  }, [resolvedP1Coord, resolvedP2Coord, currentZone, pickup, dropoff, activeZones]);

  const [googleRoadKm, setGoogleRoadKm] = useState<number | null>(null);
  const [osrmRoadKm, setOsrmRoadKm] = useState<number | null>(null);

  useEffect(() => {
    setGoogleRoadKm(null);
    if (
      HAS_GOOGLE_MAPS_API_KEY ||
      !resolvedP1Coord ||
      !resolvedP2Coord ||
      !pickup.trim() ||
      !dropoff.trim() ||
      pickup.trim() === dropoff.trim()
    ) {
      setOsrmRoadKm(null);
      return;
    }
    const controller = new AbortController();
    setOsrmRoadKm(null);
    const timer = setTimeout(async () => {
      const roadKm = await fetchOsrmRoadDistanceKm(resolvedP1Coord, resolvedP2Coord, controller.signal);
      if (!controller.signal.aborted && typeof roadKm === 'number' && roadKm > 0) {
        setOsrmRoadKm(roadKm);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [resolvedP1Coord, resolvedP2Coord, pickup, dropoff]);

  const distanceKm = googleRoadKm ?? osrmRoadKm ?? instantDistanceKm;
  const distanceMethodLabelBn =
    googleRoadKm !== null
      ? 'Google Maps রুট'
      : osrmRoadKm !== null
        ? 'সড়ক দূরত্ব'
        : resolvedP1Coord && resolvedP2Coord
          ? 'GPS আনুমানিক'
          : 'আনুমানিক রুট';

  const pricingOptions = useMemo<FarePricingOptions>(
    () => ({
      fareRoundingStep: faresZones.fareRoundingStep,
      globalAdjustmentPercent: faresZones.globalAdjustmentPercent,
      nightPeakEnabled: faresZones.nightPeakEnabled,
      nightPeakCharge: faresZones.nightPeakCharge,
    }),
    [
      faresZones.fareRoundingStep,
      faresZones.globalAdjustmentPercent,
      faresZones.nightPeakEnabled,
      faresZones.nightPeakCharge,
    ]
  );

  const selectedFareConfig = useMemo(
    () => faresZones.fares.find((f) => f.vehicleType === selectedVehicle),
    [faresZones.fares, selectedVehicle]
  );

  const ambulanceFareConfig = useMemo(
    () => faresZones.fares.find((f) => f.vehicleType === 'এ্যাম্বুলেন্স'),
    [faresZones.fares]
  );

  const selectedBreakdown = useMemo(
    () => calculateFareBreakdown(selectedFareConfig, distanceKm, pricingOptions),
    [selectedFareConfig, distanceKm, pricingOptions]
  );

  const estimatedFare = selectedBreakdown.finalFare;

  const ambulanceEstimatedFare = useMemo(
    () => calculateFare(ambulanceFareConfig, distanceKm, pricingOptions),
    [ambulanceFareConfig, distanceKm, pricingOptions]
  );

  function handleAuthSuccess(role: 'passenger' | 'driver', id: string) {
    onAuthenticated(role, id);
    if (role === 'passenger') {
      const hasActive = rides.some(
        (r) =>
          r.passengerId === id &&
          ['searching', 'accepted', 'arrived', 'on_trip'].includes(r.status)
      );
      setTab(hasActive ? 'live' : 'book');
    }
  }

  function handleMapPointSelect(pointNameBn: string) {
    const nextCoord = resolveKnownCoords(pointNameBn, currentZone);
    if (mapSelectMode === 'pickup') {
      setPickup(pointNameBn);
      setPickupCoords(nextCoord);
      if (pointNameBn === dropoff && currentZone) {
        const alt = currentZone.points.find((p) => p.nameBn !== pointNameBn);
        if (alt) {
          setDropoff(alt.nameBn);
          setDropoffCoords(getPointLatLng(currentZone, alt));
        }
      }
      setMapSelectMode('dropoff');
    } else {
      if (pointNameBn === pickup && currentZone) {
        const alt = currentZone.points.find((p) => p.nameBn !== pointNameBn);
        if (alt) {
          setPickup(alt.nameBn);
          setPickupCoords(getPointLatLng(currentZone, alt));
        }
      }
      setDropoff(pointNameBn);
      setDropoffCoords(nextCoord);
      setMapSelectMode('pickup');
    }
  }

  function handleSwapLocations() {
    const prevPickup = pickup;
    const prevPickupCoords = pickupCoords;
    setPickup(dropoff);
    setPickupCoords(dropoffCoords);
    setDropoff(prevPickup);
    setDropoffCoords(prevPickupCoords);
  }

  async function submitRideBooking(vehicleOverride?: VehicleType, forceEmergency?: boolean) {
    if (!currentUser || !currentZone) return;
    if (activeRide) {
      setTab('live');
      return;
    }
    const cleanPickup = sanitizeText(pickup, 120);
    const cleanDropoff = sanitizeText(dropoff, 120);
    if (!cleanPickup || !cleanDropoff || cleanPickup === cleanDropoff) {
      setBookingError('পিকআপ এবং গন্তব্য আলাদা হতে হবে।');
      return;
    }
    const targetVehicle = vehicleOverride || selectedVehicle;
    const cfg = faresZones.fares.find((f) => f.vehicleType === targetVehicle);
    const fare = calculateFare(cfg, distanceKm, pricingOptions);
    const cleanTrxId = paymentMethod === 'Cash' ? '' : sanitizeText(transactionId, 64);

    setBookingError('');
    setBookingBusy(true);
    try {
      await onCreateRide({
        passengerId: currentUser.id,
        passengerName: currentUser.name,
        passengerPhone: currentUser.phone,
        zone: currentZone.nameBn,
        pickup: cleanPickup,
        dropoff: cleanDropoff,
        ...(resolvedP1Coord
          ? { pickupLat: resolvedP1Coord[0], pickupLng: resolvedP1Coord[1] }
          : {}),
        ...(resolvedP2Coord
          ? { dropoffLat: resolvedP2Coord[0], dropoffLng: resolvedP2Coord[1] }
          : {}),
        distanceKm,
        vehicleType: targetVehicle,
        fare,
        paymentMethod,
        transactionId: cleanTrxId,
        isEmergency: Boolean(forceEmergency || targetVehicle === 'এ্যাম্বুলেন্স'),
      });
      setTransactionId('');
      setShowEmergencyPanel(false);
      setTab('live');
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'বুকিং সম্পন্ন করা যায়নি।');
    } finally {
      setBookingBusy(false);
    }
  }

  // --- Unauthenticated Login / Sign-Up View ---
  if (!currentUser) {
    return (
      <AuthScreen
        defaultRole="passenger"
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

  // --- Authenticated Passenger View ---
  const displayRide = activeRide || (tab === 'live' ? latestCompletedOrCancelled : null);
  const currentStepIdx = displayRide
    ? RIDE_STEPS.findIndex((s) => s.key === displayRide.status)
    : -1;

  const liveZoneObj = displayRide
    ? faresZones.zones.find((z) => z.nameBn === displayRide.zone) || currentZone
    : currentZone;

  return (
    <div className="h-full flex flex-col bg-slate-50 relative">
      {/* Compact Sticky App Header */}
      <header className="shrink-0 h-14 px-4 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setTab('account')}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
          title="প্রোফাইল ও অ্যাকাউন্ট সেটিংস"
        >
          <img
            src="/icon.png"
            alt="গতি রাইড"
            className="w-9 h-9 rounded-xl object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 truncate">
              {currentUser.name}
            </div>
            <div className="text-[11px] text-slate-500 font-mono-nums truncate">
              {currentUser.phone} · যাত্রী
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
          title="লগআউট / Logout"
        >
          <LogOut className="w-4 h-4" />
          <span>লগআউট</span>
        </button>
      </header>

      {/* Scrollable Body */}
      <main className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
        {tab === 'book' && (
          <>
            {/* Featured Rural Ride-Sharing Hero Banner */}
            <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-xs bg-slate-900">
              <img
                src="/assets/aistudio/1_35591f52.png"
                alt="গতি রাইড — প্রতিটি জেলা ও গ্রামের সহজ, সাশ্রয়ী রাইড শেয়ারিং"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-cover block"
              />
            </div>

            {activeRide && (
              <button
                type="button"
                onClick={() => setTab('live')}
                className="w-full p-3 rounded-2xl bg-emerald-700 text-white text-left flex items-center justify-between shadow-sm cursor-pointer"
              >
                <div>
                  <div className="text-xs font-semibold text-emerald-100">
                    চলমান রাইড · Active Ride
                  </div>
                  <div className="text-sm font-bold">
                    {activeRide.pickup} → {activeRide.dropoff}
                  </div>
                </div>
                <span className="text-xs font-semibold underline shrink-0">দেখুন →</span>
              </button>
            )}

            {/* Prominent Red Emergency Ambulance Button & Priority Dispatch Panel */}
            <section className="rounded-2xl overflow-hidden border border-rose-300 bg-rose-50/70 shadow-xs">
              <button
                type="button"
                onClick={() => {
                  setSelectedVehicle('এ্যাম্বুলেন্স');
                  setShowEmergencyPanel((v) => !v);
                }}
                className="w-full px-4 py-3 bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 text-left min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Siren className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold tracking-tight truncate">
                      জরুরি এ্যাম্বুলেন্স · Emergency Ambulance
                    </div>
                    <div className="text-[11px] text-rose-100 truncate">
                      {prioritizedAmbulanceDrivers.filter((d) => d.isOnline).length > 0
                        ? `${prioritizedAmbulanceDrivers.filter((d) => d.isOnline).length} টি এ্যাম্বুলেন্স এখন অনলাইনে · ১-ট্যাপে কল`
                        : 'তাৎক্ষণিক কল ও অগ্রাধিকার বুকিং'}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-white/20 px-2.5 py-1 rounded-lg shrink-0">
                  <span>{showEmergencyPanel ? 'বন্ধ' : 'জরুরি কল'}</span>
                  {showEmergencyPanel ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>

              {showEmergencyPanel && (
                <div className="p-3.5 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-rose-900">
                      নিকটস্থ এ্যাম্বুলেন্স চালক · Available Ambulances
                    </span>
                    <span className="font-mono-nums text-[11px] font-semibold text-rose-700">
                      রুট: {(Number.isFinite(distanceKm) ? distanceKm : 0).toFixed(1)} km · ৳{Number.isFinite(ambulanceEstimatedFare) ? ambulanceEstimatedFare : 0}
                    </span>
                  </div>

                  {prioritizedAmbulanceDrivers.length === 0 ? (
                    <div className="p-3 rounded-xl bg-white border border-rose-200 text-xs text-rose-800">
                      এই মুহূর্তে কোনো নিবন্ধিত এ্যাম্বুলেন্স ড্রাইভার নেই। অগ্রাধিকার অনুরোধ পাঠালে অ্যাডমিন মনিটরে সাথে সাথে সতর্কতা যাবে।
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {prioritizedAmbulanceDrivers.map((amb) => {
                        const rStats = driverRatingMap.get(amb.id);
                        const avgRating =
                          rStats && rStats.count > 0 && Number.isFinite(rStats.total / rStats.count)
                            ? (rStats.total / rStats.count).toFixed(1)
                            : null;
                        return (
                          <div
                            key={amb.id}
                            className="p-2.5 rounded-xl bg-white border border-rose-200 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {amb.name}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                                    amb.isOnline
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {amb.isOnline ? 'অনলাইন' : 'অফলাইন'}
                                </span>
                                {avgRating && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                    {avgRating}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono-nums truncate">
                                {amb.vehicleNumber} · {amb.phone}
                              </div>
                            </div>

                            <a
                              href={safeTelHref(amb.phone)}
                              className="min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>কল</span>
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={bookingBusy || distanceKm <= 0 || Boolean(activeRide)}
                    onClick={() => submitRideBooking('এ্যাম্বুলেন্স', true)}
                    className="w-full h-11 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <Siren className="w-4 h-4" />
                    <span>
                      {activeRide
                        ? 'আগে চলমান রাইড দেখুন'
                        : `জরুরি এ্যাম্বুলেন্স বুক করুন · Priority Request (৳${ambulanceEstimatedFare})`}
                    </span>
                  </button>
                </div>
              )}
            </section>

            {/* Pickup & Drop-off Searchable Autocomplete Inputs (Top Priority) */}
            <section className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-700">রুট নির্বাচন · Route</span>
                  <p className="text-[10px] text-slate-500">
                    পিকআপ বা গন্তব্যে জায়গার নাম লিখলেই অটো সাজেশন আসবে
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMapSelectMode('pickup')}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      mapSelectMode === 'pickup'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    পিকআপ পিন
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapSelectMode('dropoff')}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      mapSelectMode === 'dropoff'
                        ? 'bg-rose-100 text-rose-800'
                        : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    গন্তব্য পিন
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 space-y-2.5 min-w-0">
                  <LocationAutocompleteInput
                    roleLabel="পিকআপ স্থান"
                    placeholder="পিকআপ লিখুন বা GPS ব্যবহার করুন..."
                    dotColorClass="bg-emerald-600"
                    value={pickup}
                    otherValue={dropoff}
                    otherRoleLabel="গন্তব্য"
                    zones={activeZones}
                    currentZone={currentZone}
                    customLocations={customLocations}
                    enableGpsButton
                    onSelect={(opt) => {
                      setPickup(opt.nameBn);
                      if (typeof opt.lat === 'number' && typeof opt.lng === 'number') {
                        setPickupCoords([opt.lat, opt.lng]);
                      } else {
                        setPickupCoords(resolveKnownCoords(opt.nameBn, opt.zone || currentZone));
                      }
                      if (opt.zone && opt.zone.nameBn !== currentZone?.nameBn) {
                        setSelectedZoneName(opt.zone.nameBn);
                      }
                      if (opt.nameBn === dropoff && opt.zone && opt.zone.points.length >= 2) {
                        const alt = opt.zone.points.find((p) => p.nameBn !== opt.nameBn);
                        if (alt) {
                          setDropoff(alt.nameBn);
                          setDropoffCoords(getPointLatLng(opt.zone, alt));
                        }
                      }
                    }}
                  />

                  <LocationAutocompleteInput
                    roleLabel="গন্তব্য"
                    placeholder="গন্তব্য লিখুন (যেমন: লোহাগড়া, চিত্রা ঘাট...)"
                    dotColorClass="bg-rose-600"
                    value={dropoff}
                    otherValue={pickup}
                    otherRoleLabel="পিকআপ"
                    zones={activeZones}
                    currentZone={currentZone}
                    customLocations={customLocations}
                    onSelect={(opt) => {
                      setDropoff(opt.nameBn);
                      if (typeof opt.lat === 'number' && typeof opt.lng === 'number') {
                        setDropoffCoords([opt.lat, opt.lng]);
                      } else {
                        setDropoffCoords(resolveKnownCoords(opt.nameBn, opt.zone || currentZone));
                      }
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSwapLocations}
                  className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
                  title="অদলবদল করুন · Swap"
                >
                  <ArrowUpDown className="w-4 h-4" />
                </button>
              </div>
            </section>

            {/* Interactive Route Map */}
            <InteractiveRouteMap
              zone={currentZone}
              allZones={activeZones}
              customLocations={customLocations}
              pickup={pickup}
              dropoff={dropoff}
              pickupCoords={resolvedP1Coord}
              dropoffCoords={resolvedP2Coord}
              distanceKm={distanceKm}
              vehicleType={selectedVehicle}
              onlineDrivers={onlineApprovedDrivers}
              selectionMode={mapSelectMode}
              onSelectPoint={handleMapPointSelect}
              onRouteComputed={(info) => setGoogleRoadKm(info.distanceKm)}
            />

            {/* Service Zone Selector (39 Unions across 3 Upazilas) */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  ইউনিয়ন / সার্ভিস জোন · Service Union
                </label>
                <span className="text-[11px] text-slate-500 font-mono-nums">
                  {filteredZones.length} / {activeZones.length} টি ইউনিয়ন
                </span>
              </div>

              {/* Upazila Filter Strip */}
              <div className="flex gap-1 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'সব (৩৯)' },
                    { id: 'নড়াইল সদর', label: 'নড়াইল সদর (১৩)' },
                    { id: 'লোহাগড়া', label: 'লোহাগড়া (১২)' },
                    { id: 'কালিয়া', label: 'কালিয়া (১৪)' },
                  ] as const
                ).map((u) => {
                  const isActive = upazilaFilter === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setUpazilaFilter(u.id);
                        if (u.id !== 'all') {
                          const firstInUpazila = activeZones.find((z) => z.upazila === u.id);
                          if (firstInUpazila && currentZone?.upazila !== u.id) {
                            selectZoneAndResetPoints(firstInUpazila.nameBn);
                          }
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                        isActive
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {u.label}
                    </button>
                  );
                })}
              </div>

              {/* Quick Union or Bazar Search */}
              <input
                type="text"
                value={zoneSearch}
                onChange={(e) => setZoneSearch(e.target.value)}
                placeholder="ইউনিয়ন, বাজার বা মোড়ের নাম লিখুন..."
                className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />

              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {filteredZones.length === 0 ? (
                  <div className="text-xs text-slate-500 py-2">
                    কোনো ইউনিয়ন বা মোড় পাওয়া যায়নি।
                  </div>
                ) : (
                  filteredZones.map((zone) => {
                    const isSelected = currentZone?.id === zone.id;
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => selectZoneAndResetPoints(zone.nameBn)}
                        className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                          isSelected
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                        }`}
                      >
                        {zone.nameBn}
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* Vehicle Selection (5 Exact Vehicles) */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold text-slate-700">
                  গাড়ি নির্বাচন করুন · Choose Vehicle
                </h3>
                <span className="text-[11px] text-emerald-700 font-bold font-mono-nums">
                  {distanceMethodLabelBn}: {(Number.isFinite(distanceKm) ? distanceKm : 0).toFixed(1)} কিমি
                </span>
              </div>

              <div className="space-y-2">
                {faresZones.fares.map((item) => {
                  const price = calculateFare(item, distanceKm, pricingOptions);
                  const isSelected = selectedVehicle === item.vehicleType;
                  const isAmbulance = item.vehicleType === 'এ্যাম্বুলেন্স';

                  return (
                    <button
                      key={item.vehicleType}
                      type="button"
                      onClick={() => setSelectedVehicle(item.vehicleType)}
                      className={`w-full p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                        isSelected
                          ? isAmbulance
                            ? 'bg-rose-50/70 border-rose-500 ring-1 ring-rose-500'
                            : 'bg-emerald-50/70 border-emerald-600 ring-1 ring-emerald-600'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-12 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isAmbulance
                              ? 'bg-rose-50 text-rose-600'
                              : isSelected
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <VehicleIcon type={item.vehicleType} className="w-9 h-7" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 truncate">
                              {item.vehicleType} ({item.nameEn})
                            </span>
                            {isAmbulance && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700">
                                <ShieldAlert className="w-3 h-3" />
                                জরুরি
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                            <span>{item.capacity}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-nums font-medium text-slate-600">
                              বেস ৳{item.baseFare} + ৳{item.perKmRate}/কিমি
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`text-base font-bold font-mono-nums ${
                            isAmbulance ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          ৳{price}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono-nums">
                          ~{item.etaMinutes} মিনিট
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Automatic Distance-Based Fare Breakdown Card */}
            {selectedFareConfig && (
              <section className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-emerald-900">
                    <Calculator className="w-4 h-4 text-emerald-700" />
                    <h3 className="text-xs font-bold">
                      স্বয়ংক্রিয় ভাড়া হিসাব · আনুমানিক ভাড়া
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold font-mono-nums text-emerald-800">
                    {selectedFareConfig.vehicleType}
                  </span>
                </div>

                <div className="space-y-1 text-xs text-slate-700">
                  <div className="flex items-center justify-between">
                    <span>মোট দূরত্ব ({distanceMethodLabelBn})</span>
                    <span className="font-mono-nums font-semibold">
                      {(Number.isFinite(distanceKm) ? distanceKm : 0).toFixed(1)} কিমি
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>বেস ভাড়া</span>
                    <span className="font-mono-nums font-semibold">
                      ৳{selectedBreakdown.baseFare}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>
                      দূরত্ব চার্জ ({(Number.isFinite(distanceKm) ? distanceKm : 0).toFixed(1)} কিমি × ৳{selectedFareConfig.perKmRate}/কিমি)
                    </span>
                    <span className="font-mono-nums font-semibold">
                      ৳{selectedBreakdown.distanceCharge}
                    </span>
                  </div>
                  {selectedBreakdown.extraCharge > 0 && (
                    <div className="flex items-center justify-between text-amber-800">
                      <span>অতিরিক্ত / পিক চার্জ</span>
                      <span className="font-mono-nums font-semibold">
                        +৳{selectedBreakdown.extraCharge}
                      </span>
                    </div>
                  )}
                  {selectedBreakdown.adjustmentPercent !== 0 && (
                    <div
                      className={`flex items-center justify-between ${
                        selectedBreakdown.adjustmentAmount < 0
                          ? 'text-emerald-700'
                          : 'text-amber-800'
                      }`}
                    >
                      <span>
                        {selectedBreakdown.adjustmentAmount < 0
                          ? `বিশেষ ছাড় (${Math.abs(selectedBreakdown.adjustmentPercent)}%)`
                          : `পিক / উৎসব সমন্বয় (+${selectedBreakdown.adjustmentPercent}%)`}
                      </span>
                      <span className="font-mono-nums font-semibold">
                        {selectedBreakdown.adjustmentAmount > 0
                          ? `+৳${selectedBreakdown.adjustmentAmount}`
                          : `-৳${Math.abs(selectedBreakdown.adjustmentAmount)}`}
                      </span>
                    </div>
                  )}
                  {selectedBreakdown.minFareApplied && (
                    <div className="flex items-center justify-between text-slate-600 text-[11px]">
                      <span>সর্বনিম্ন ভাড়া প্রযোজ্য</span>
                      <span className="font-mono-nums font-semibold">
                        ৳{selectedBreakdown.minFare}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-emerald-200 text-sm font-extrabold text-emerald-900">
                    <span>সর্বমোট আনুমানিক ভাড়া</span>
                    <span className="font-mono-nums text-base">৳{estimatedFare}</span>
                  </div>
                </div>
              </section>
            )}

            {/* Payment Method */}
            <section className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
              <h3 className="text-xs font-bold text-slate-700">
                পেমেন্ট মাধ্যম · Payment Method
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'Cash', labelBn: 'ক্যাশ', labelEn: 'Cash' },
                    { id: 'bKash', labelBn: 'বিকাশ', labelEn: 'bKash' },
                    { id: 'Nagad', labelBn: 'নগদ', labelEn: 'Nagad' },
                  ] as const
                ).map((pm) => {
                  const active = paymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`min-h-[44px] py-2 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="text-xs font-bold">{pm.labelBn}</div>
                      <div
                        className={`text-[10px] ${
                          active ? 'text-emerald-100' : 'text-slate-500'
                        }`}
                      >
                        {pm.labelEn}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  ট্রানজেকশন আইডি (ঐচ্ছিক) · Transaction ID (Optional)
                </label>
                <div className="relative">
                  <Banknote className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder={
                      paymentMethod === 'Cash'
                        ? 'নগদ পেমেন্টে প্রয়োজন নেই'
                        : `${paymentMethod} TrxID লিখুন (যদি থাকে)`
                    }
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs text-slate-900 font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </section>

            {bookingError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {bookingError}
              </div>
            )}

            <button
              type="button"
              disabled={bookingBusy || distanceKm <= 0 || Boolean(activeRide)}
              onClick={() => submitRideBooking()}
              className={`w-full h-12 rounded-xl disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer ${
                selectedVehicle === 'এ্যাম্বুলেন্স'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <span>
                {activeRide
                  ? 'আগে চলমান রাইড সম্পন্ন করুন'
                  : bookingBusy
                    ? 'অনুরোধ পাঠানো হচ্ছে...'
                    : selectedVehicle === 'এ্যাম্বুলেন্স'
                      ? `জরুরি এ্যাম্বুলেন্স কনফার্ম করুন (৳${estimatedFare})`
                      : `রাইড কনফার্ম করুন · Confirm Ride (৳${estimatedFare})`}
              </span>
            </button>
          </>
        )}

        {tab === 'live' && (
          <>
            {!displayRide ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                  <MapPin className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  কোনো চলমান রাইড নেই · No Active Ride
                </h3>
                <p className="text-xs text-slate-500">
                  নতুন রাইড বুক করতে নিচের বুক ট্যাবে যান।
                </p>
                <button
                  type="button"
                  onClick={() => setTab('book')}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                >
                  রাইড বুক করুন · Book a Ride
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {(displayRide.isEmergency || displayRide.vehicleType === 'এ্যাম্বুলেন্স') &&
                  ['searching', 'accepted', 'arrived', 'on_trip'].includes(displayRide.status) && (
                    <div className="p-3 rounded-2xl bg-rose-600 text-white flex items-center gap-2.5 text-xs font-bold shadow-xs">
                      <Siren className="w-4 h-4 shrink-0" />
                      <span>জরুরি এ্যাম্বুলেন্স রাইড · Priority Emergency Dispatch</span>
                    </div>
                  )}

                <InteractiveRouteMap
                  zone={liveZoneObj}
                  allZones={faresZones.zones}
                  customLocations={customLocations}
                  pickup={displayRide.pickup}
                  dropoff={displayRide.dropoff}
                  pickupCoords={
                    typeof displayRide.pickupLat === 'number' &&
                    typeof displayRide.pickupLng === 'number'
                      ? [displayRide.pickupLat, displayRide.pickupLng]
                      : null
                  }
                  dropoffCoords={
                    typeof displayRide.dropoffLat === 'number' &&
                    typeof displayRide.dropoffLng === 'number'
                      ? [displayRide.dropoffLat, displayRide.dropoffLng]
                      : null
                  }
                  distanceKm={displayRide.distanceKm}
                  rideStatus={displayRide.status}
                  vehicleType={displayRide.vehicleType}
                  onlineDrivers={onlineApprovedDrivers}
                  compact
                />

                {/* Live Status Stepper */}
                <section className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-700">
                      লাইভ স্ট্যাটাস · Live Status
                    </span>
                    <span className="text-xs font-semibold text-emerald-700">
                      {displayRide.status === 'cancelled'
                        ? 'বাতিল হয়েছে · Cancelled'
                        : RIDE_STEPS[Math.max(0, currentStepIdx)]?.labelBn}
                    </span>
                  </div>

                  {displayRide.status === 'cancelled' ? (
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>এই রাইডটি বাতিল করা হয়েছে।</span>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {RIDE_STEPS.map((step, idx) => {
                        const done = idx < currentStepIdx || displayRide.status === 'completed';
                        const current =
                          idx === currentStepIdx && displayRide.status !== 'completed';
                        return (
                          <div key={step.key} className="flex items-center gap-3">
                            <div
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                done
                                  ? 'bg-emerald-600 text-white'
                                  : current
                                    ? 'bg-emerald-100 text-emerald-800 ring-2 ring-emerald-500'
                                    : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              {done ? '✓' : idx + 1}
                            </div>
                            <div className="flex-1 flex items-center justify-between">
                              <span
                                className={`text-xs font-semibold ${
                                  done || current ? 'text-slate-900' : 'text-slate-400'
                                }`}
                              >
                                {step.labelBn}
                              </span>
                              <span className="text-[11px] text-slate-400">{step.labelEn}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Driver & Trip Details + Direct Call + Share Trip */}
                <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                        <VehicleIcon type={displayRide.vehicleType} className="w-8 h-6" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {displayRide.vehicleType}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-nums">
                          {(Number.isFinite(displayRide.distanceKm) ? displayRide.distanceKm : 0).toFixed(1)} km · {displayRide.paymentMethod}
                          {displayRide.transactionId ? ` (${displayRide.transactionId})` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-lg font-bold font-mono-nums text-emerald-700">
                      ৳{Number.isFinite(displayRide.fare) ? displayRide.fare : 0}
                    </div>
                  </div>

                  {displayRide.driverId ? (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-500">
                          নির্ধারিত রাইডার · Assigned Rider
                        </div>
                        <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5 truncate">
                          <span>{displayRide.driverName}</span>
                          {(() => {
                            const rStats = driverRatingMap.get(displayRide.driverId);
                            if (!rStats || rStats.count <= 0) return null;
                            const avg = rStats.total / rStats.count;
                            if (!Number.isFinite(avg)) return null;
                            return (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-600">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                {avg.toFixed(1)}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="text-xs text-slate-600 font-mono-nums truncate">
                          {displayRide.driverVehicleNumber} · {displayRide.driverPhone}
                        </div>
                      </div>
                      <a
                        href={safeTelHref(displayRide.driverPhone || '')}
                        className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex flex-col items-center justify-center shrink-0"
                      >
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5" /> কল করুন
                        </span>
                        <span className="text-[10px] font-mono-nums opacity-90">
                          {displayRide.driverPhone}
                        </span>
                      </a>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>
                          কাছাকাছি {displayRide.vehicleType} ড্রাইভারের কাছে অনুরোধ পাঠানো হয়েছে...
                        </span>
                      </div>

                      {displayRide.vehicleType === 'এ্যাম্বুলেন্স' &&
                        prioritizedAmbulanceDrivers.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2">
                            <div className="text-xs text-rose-900">
                              <div className="font-bold">সরাসরি কল করুন · Call Ambulance</div>
                              <div className="text-[11px] font-mono-nums">
                                {prioritizedAmbulanceDrivers[0].name} ({prioritizedAmbulanceDrivers[0].phone})
                              </div>
                            </div>
                            <a
                              href={safeTelHref(prioritizedAmbulanceDrivers[0].phone)}
                              className="h-9 px-3 rounded-xl bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                            >
                              <Phone className="w-3.5 h-3.5" /> কল
                            </a>
                          </div>
                        )}
                    </div>
                  )}

                  {/* Share Trip Button during Active Ride */}
                  {['searching', 'accepted', 'arrived', 'on_trip'].includes(displayRide.status) && (
                    <div className="flex flex-col gap-2">
                      <ShareTripButton ride={displayRide} />
                    </div>
                  )}

                  {['searching', 'accepted', 'arrived'].includes(displayRide.status) && (
                    <div className="space-y-1.5">
                      {cancelError && (
                        <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700 font-medium">
                          {cancelError}
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={cancelBusy}
                        onClick={async () => {
                          if (cancelBusy) return;
                          setCancelError('');
                          setCancelBusy(true);
                          try {
                            await onCancelRide(displayRide.id);
                          } catch (err) {
                            setCancelError(
                              err instanceof Error
                                ? err.message
                                : 'রাইড বাতিল করা যায়নি। পুনরায় চেষ্টা করুন।'
                            );
                          } finally {
                            setCancelBusy(false);
                          }
                        }}
                        className="w-full h-11 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-700 font-semibold text-xs transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        {cancelBusy ? 'বাতিল হচ্ছে...' : 'রাইড বাতিল করুন · Cancel Ride'}
                      </button>
                    </div>
                  )}

                  {(displayRide.status === 'completed' || displayRide.status === 'cancelled') && (
                    <button
                      type="button"
                      onClick={() => setTab('book')}
                      className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors cursor-pointer"
                    >
                      নতুন রাইড বুক করুন · Book Another Ride
                    </button>
                  )}
                </section>

                {/* Real-time Quick Chat once Ride is Accepted */}
                {displayRide.driverId &&
                  ['accepted', 'arrived', 'on_trip'].includes(displayRide.status) && (
                    <RideChatBox
                      rideId={displayRide.id}
                      role="passenger"
                      senderId={currentUser.id}
                      senderName={currentUser.name}
                      otherPartyName={displayRide.driverName || 'রাইডার'}
                      connectionMode={connectionMode}
                      onSendMessage={onSendRideMessage}
                    />
                  )}

                {/* 1-to-5 Star Rating Prompt after Completion */}
                {displayRide.status === 'completed' && (
                  <RideRatingCard
                    ride={displayRide}
                    role="passenger"
                    onSubmitRating={onSubmitRideRating}
                  />
                )}
              </div>
            )}
          </>
        )}

        {tab === 'history' && (
          <section className="space-y-3">
            {/* History Summary Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-white rounded-2xl border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">সম্পন্ন রাইড · Completed</div>
                <div className="text-xl font-bold font-mono-nums text-emerald-700">
                  {completedPassengerRides.length} টি
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">মোট খরচ · Total Spent</div>
                <div className="text-xl font-bold font-mono-nums text-slate-900">
                  ৳{totalSpent}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-700">
                রাইড ইতিহাস · Trip History ({filteredHistoryRides.length})
              </h3>
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                {(
                  [
                    { id: 'all', label: 'সব' },
                    { id: 'completed', label: 'সম্পন্ন' },
                    { id: 'cancelled', label: 'বাতিল' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryFilter(f.id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      historyFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredHistoryRides.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                কোনো রাইড ইতিহাস পাওয়া যায়নি।
              </div>
            ) : (
              filteredHistoryRides.map((r) => (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 min-w-0">
                      <VehicleIcon type={r.vehicleType} className="w-6 h-5 text-emerald-700 shrink-0" />
                      <span className="truncate">{r.vehicleType}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600 truncate">{r.zone}</span>
                    </div>
                    <span className="text-sm font-bold font-mono-nums text-emerald-700 shrink-0">
                      ৳{Number.isFinite(r.fare) ? r.fare : 0}
                    </span>
                  </div>

                  <div className="text-xs font-medium text-slate-800">
                    {r.pickup} → {r.dropoff}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1.5 border-t border-slate-100">
                    <span className="font-mono-nums">
                      {new Date(r.createdAt).toLocaleDateString('bn-BD', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}{' '}
                      ·{' '}
                      {new Date(r.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="font-mono-nums">
                      {(Number.isFinite(r.distanceKm) ? r.distanceKm : 0).toFixed(1)} km · {r.paymentMethod}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">
                      {r.driverName ? `রাইডার: ${r.driverName}` : 'রাইডার নির্ধারিত হয়নি'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        r.status === 'completed'
                          ? 'text-emerald-700'
                          : r.status === 'cancelled'
                            ? 'text-rose-600'
                            : 'text-amber-600'
                      }`}
                    >
                      {r.status === 'completed' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> সম্পন্ন
                        </>
                      ) : r.status === 'cancelled' ? (
                        <>
                          <XCircle className="w-3.5 h-3.5" /> বাতিল
                        </>
                      ) : (
                        'চলমান'
                      )}
                    </span>
                  </div>

                  {r.status === 'completed' && (
                    <RideRatingCard
                      ride={r}
                      role="passenger"
                      onSubmitRating={onSubmitRideRating}
                    />
                  )}
                </div>
              ))
            )}
          </section>
        )}

        {tab === 'account' && (
          <AccountSettingsView
            role="passenger"
            account={currentUser}
            allAccounts={users}
            onUpdateAccount={(id, patch) => onUpdateUser(id, patch)}
            onLogout={onLogout}
          />
        )}
      </main>

      {/* Fixed Bottom Navigation */}
      <nav className="shrink-0 h-16 bg-white border-t border-slate-200 grid grid-cols-4">
        <button
          type="button"
          onClick={() => setTab('book')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            tab === 'book' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <MapPin className="w-5 h-5" />
          <span>বুক করুন</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('live')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors relative cursor-pointer ${
            tab === 'live' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Smartphone className="w-5 h-5" />
          <span>লাইভ রাইড</span>
          {activeRide && (
            <span className="absolute top-2.5 right-1/4 w-2 h-2 rounded-full bg-emerald-600" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab('history')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            tab === 'history' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <History className="w-5 h-5" />
          <span>ইতিহাস</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('account')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            tab === 'account' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <UserCog className="w-5 h-5" />
          <span>অ্যাকাউন্ট</span>
        </button>
      </nav>
    </div>
  );
};
