import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  Phone,
  ShieldCheck,
  User as UserIcon,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import {
  AMBULANCE_CATEGORIES,
  DEFAULT_FARES,
  SECURITY_QUESTIONS,
  SERVICE_AREAS,
} from '../data/seedData';
import { Driver, DriverStatus, VehicleType } from '../types';
import { isValidMobilePhone, normalizePhoneInput } from '../utils/authUtils';
import { sanitizeText } from '../utils/securityUtils';
import { VehicleIcon } from './VehicleIcon';

interface AdminAddRiderModalProps {
  isOpen: boolean;
  drivers: Driver[];
  onClose: () => void;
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
    status?: DriverStatus;
    isOnline?: boolean;
    walletBalance?: number;
    securityQuestion?: string;
    recoveryAnswer?: string;
  }) => Promise<Driver>;
  onRiderCreated?: (driver: Driver) => void;
}

export const AdminAddRiderModal: React.FC<AdminAddRiderModalProps> = ({
  isOpen,
  drivers,
  onClose,
  onCreateDriver,
  onRiderCreated,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [serviceArea, setServiceArea] = useState<string>(SERVICE_AREAS[0]);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [securityQuestion, setSecurityQuestion] = useState(SECURITY_QUESTIONS[0]);
  const [recoveryPin, setRecoveryPin] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('মটরবাইক');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [seatCapacity, setSeatCapacity] = useState('4 জন · 4 Seats');
  const [ambulanceCategory, setAmbulanceCategory] = useState(AMBULANCE_CATEGORIES[0]);
  const [hospitalName, setHospitalName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [walletBalance, setWalletBalance] = useState('0');
  const [accountStatus, setAccountStatus] = useState<'approved' | 'pending'>('approved');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdRider, setCreatedRider] = useState<Driver | null>(null);

  if (!isOpen) return null;

  function resetForm() {
    setName('');
    setPhone('');
    setNidNumber('');
    setServiceArea(SERVICE_AREAS[0]);
    setPassword('');
    setRecoveryPin('');
    setVehicleType('মটরবাইক');
    setVehicleNumber('');
    setVehicleModel('');
    setLicenseNumber('');
    setSeatCapacity('4 জন · 4 Seats');
    setAmbulanceCategory(AMBULANCE_CATEGORIES[0]);
    setHospitalName('');
    setEmergencyContactPhone('');
    setWalletBalance('0');
    setAccountStatus('approved');
    setError('');
    setCreatedRider(null);
  }

  function handleClose() {
    setError('');
    setCreatedRider(null);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const cleanName = sanitizeText(name, 100);
    const cleanPhone = normalizePhoneInput(sanitizeText(phone, 32));
    const cleanNid = sanitizeText(nidNumber, 32);
    const cleanServiceArea = sanitizeText(serviceArea, 64);
    const cleanRecovery = sanitizeText(recoveryPin, 64);
    const cleanPlate = sanitizeText(vehicleNumber, 64);
    const cleanModel = sanitizeText(vehicleModel, 100);
    const cleanLicense = sanitizeText(licenseNumber, 64);
    const cleanSeat = sanitizeText(seatCapacity, 32);
    const cleanAmbCat = sanitizeText(ambulanceCategory, 64);
    const cleanHospital = sanitizeText(hospitalName, 120);
    const cleanEmergencyPhone = normalizePhoneInput(sanitizeText(emergencyContactPhone, 32));
    const isLightVehicle = vehicleType === 'ভ্যান' || vehicleType === 'ইজিবাইক';

    if (cleanName.length < 2) {
      setError('অনুগ্রহ করে রাইডারের পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
      return;
    }
    if (!isValidMobilePhone(cleanPhone)) {
      setError('সঠিক মোবাইল নম্বর দিন (যেমন: 01811223344)।');
      return;
    }
    if (drivers.some((d) => normalizePhoneInput(d.phone) === cleanPhone)) {
      setError('এই মোবাইল নম্বর দিয়ে ইতোমধ্যে একজন রাইডার নিবন্ধিত আছেন।');
      return;
    }
    if (cleanNid.length < 8) {
      setError('সঠিক এনআইডি / জাতীয় পরিচয়পত্র নম্বর লিখুন (কমপক্ষে ৮ অক্ষর)।');
      return;
    }
    if (password.length < 4) {
      setError('প্রাথমিক পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    if (cleanRecovery.length < 4) {
      setError('রিকভারি পিন বা নিরাপত্তা উত্তর কমপক্ষে ৪ অক্ষরের দিন।');
      return;
    }
    if (!isLightVehicle && cleanPlate.length < 2) {
      setError('গাড়ির নম্বর প্লেট লিখুন।');
      return;
    }

    if (vehicleType === 'মটরবাইক') {
      if (cleanModel.length < 2) {
        setError('বাইকের মডেল ও ব্র্যান্ড লিখুন (যেমন: Bajaj Pulsar 150)।');
        return;
      }
    } else if (vehicleType === 'প্রাইভেট কার') {
      if (cleanModel.length < 2) {
        setError('গাড়ির মডেল ও ব্র্যান্ড লিখুন (যেমন: Toyota Corolla Axio)।');
        return;
      }
      if (cleanSeat.length < 1) {
        setError('গাড়ির আসন সংখ্যা (Seat Count) লিখুন।');
        return;
      }
    } else if (vehicleType === 'এ্যাম্বুলেন্স') {
      if (cleanAmbCat.length < 2) {
        setError('এ্যাম্বুলেন্স ক্যাটাগরি নির্বাচন করুন।');
        return;
      }
      if (cleanHospital.length < 2) {
        setError('সংশ্লিষ্ট হাসপাতাল, ক্লিনিক বা সার্ভিসের নাম লিখুন।');
        return;
      }
      if (!isValidMobilePhone(cleanEmergencyPhone)) {
        setError('জরুরি যোগাযোগের সঠিক মোবাইল নম্বর দিন।');
        return;
      }
    }

    const parsedWallet = Number(walletBalance);
    if (!Number.isFinite(parsedWallet) || parsedWallet < -10000 || parsedWallet > 1000000) {
      setError('সঠিক শুরুর ওয়ালেট ব্যালেন্স লিখুন (৳0 বা তার বেশি)।');
      return;
    }

    setBusy(true);
    try {
      const created = await onCreateDriver({
        name: cleanName,
        phone: cleanPhone,
        password,
        vehicleType,
        vehicleNumber: cleanPlate,
        nidNumber: cleanNid,
        serviceArea: cleanServiceArea,
        ...(!isLightVehicle && cleanModel ? { vehicleModel: cleanModel } : {}),
        ...(!isLightVehicle && cleanLicense ? { licenseNumber: cleanLicense } : {}),
        ...(vehicleType === 'প্রাইভেট কার' ? { seatCapacity: cleanSeat } : {}),
        ...(vehicleType === 'এ্যাম্বুলেন্স'
          ? {
              ambulanceCategory: cleanAmbCat,
              hospitalName: cleanHospital,
              emergencyContactPhone: cleanEmergencyPhone,
            }
          : {}),
        status: accountStatus,
        isOnline: false,
        walletBalance: Math.round(parsedWallet),
        securityQuestion,
        recoveryAnswer: cleanRecovery,
      });

      setCreatedRider(created);
      onRiderCreated?.(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'নতুন রাইডার তৈরি করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                নতুন রাইডার তৈরি করুন · Create / Add New Rider
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                সরাসরি অ্যাডমিন প্যানেল থেকে নতুন রাইডার নিবন্ধন করুন ও তাৎক্ষণিক সক্রিয় করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-200/70 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {createdRider ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-extrabold text-emerald-950">
                    নতুন রাইডার সফলভাবে যুক্ত হয়েছে! · Rider Account Created
                  </div>
                  <p className="text-xs text-emerald-900 leading-relaxed">
                    <strong>{createdRider.name}</strong> এখন রাইডার পোর্টালে মোবাইল নম্বর{' '}
                    <span className="font-mono-nums font-bold">{createdRider.phone}</span> এবং
                    নির্ধারিত পাসওয়ার্ড দিয়ে সাথে সাথে লগইন করতে পারবেন (পাসওয়ার্ড ভুলে গেলে
                    রিকভারি পিন দিয়ে রিসেট করতে পারবেন)।
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] text-slate-500">রাইডার নাম · Rider Name</div>
                  <div className="font-bold text-slate-900 mt-0.5">{createdRider.name}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] text-slate-500">মোবাইল নম্বর (লগইন আইডি)</div>
                  <div className="font-bold font-mono-nums text-slate-900 mt-0.5">
                    {createdRider.phone}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] text-slate-500">গাড়ির ধরন ও নম্বর</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {createdRider.vehicleType}
                    {createdRider.vehicleNumber ? (
                      <>
                        {' '}
                        · <span className="font-mono-nums">{createdRider.vehicleNumber}</span>
                      </>
                    ) : (
                      ' · নম্বর নেই'
                    )}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] text-slate-500">এনআইডি ও এলাকা</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    <span className="font-mono-nums">{createdRider.nidNumber || '—'}</span> ·{' '}
                    {createdRider.serviceArea || '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] text-slate-500">অ্যাকাউন্ট স্ট্যাটাস ও ওয়ালেট</div>
                  <div className="font-bold mt-0.5 flex items-center gap-2">
                    <span
                      className={
                        createdRider.status === 'approved'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }
                    >
                      {createdRider.status === 'approved'
                        ? 'অনুমোদিত · Approved'
                        : 'অপেক্ষমাণ · Pending Approval'}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono-nums text-slate-900">
                      ৳{createdRider.walletBalance ?? 0}
                    </span>
                  </div>
                </div>
                {createdRider.vehicleModel && (
                  <div className="p-3 rounded-xl border border-slate-200 bg-white">
                    <div className="text-[10px] text-slate-500">মডেল ও ব্র্যান্ড</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {createdRider.vehicleModel}
                    </div>
                  </div>
                )}
                {createdRider.licenseNumber && (
                  <div className="p-3 rounded-xl border border-slate-200 bg-white">
                    <div className="text-[10px] text-slate-500">ড্রাইভিং লাইসেন্স নম্বর</div>
                    <div className="font-semibold font-mono-nums text-slate-900 mt-0.5">
                      {createdRider.licenseNumber}
                    </div>
                  </div>
                )}
                {createdRider.seatCapacity && (
                  <div className="p-3 rounded-xl border border-slate-200 bg-white">
                    <div className="text-[10px] text-slate-500">আসন সংখ্যা</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {createdRider.seatCapacity}
                    </div>
                  </div>
                )}
                {createdRider.ambulanceCategory && (
                  <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/50">
                    <div className="text-[10px] text-rose-700">এ্যাম্বুলেন্স ক্যাটাগরি</div>
                    <div className="font-semibold text-rose-950 mt-0.5">
                      {createdRider.ambulanceCategory}
                    </div>
                  </div>
                )}
                {createdRider.hospitalName && (
                  <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/50">
                    <div className="text-[10px] text-rose-700">হাসপাতাল / সার্ভিস</div>
                    <div className="font-semibold text-rose-950 mt-0.5">
                      {createdRider.hospitalName}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="flex-1 h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>আরেকজন রাইডার যোগ করুন · Add Another</span>
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="h-11 px-5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  সম্পন্ন · Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Basic Rider Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    পূর্ণ নাম · Full Name *
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="যেমন: করিম মিয়া"
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    মোবাইল নম্বর · Phone Number *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="018XXXXXXXX"
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    এনআইডি নম্বর · NID Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={nidNumber}
                    onChange={(e) => setNidNumber(e.target.value)}
                    placeholder="যেমন: 1994651401234"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    এলাকা / উপজেলা · Service Area *
                  </label>
                  <select
                    value={serviceArea}
                    onChange={(e) => setServiceArea(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {SERVICE_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    প্রাথমিক পাসওয়ার্ড · Initial Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড"
                      className="w-full h-10 pl-9 pr-9 rounded-xl border border-slate-200 text-xs font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    রিকভারি পিন · Recovery PIN *
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={recoveryPin}
                      onChange={(e) => setRecoveryPin(e.target.value)}
                      placeholder="পাসওয়ার্ড রিসেটের পিন/উত্তর"
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  নিরাপত্তা প্রশ্ন · Security Question
                </label>
                <div className="relative">
                  <HelpCircle className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <select
                    value={securityQuestion}
                    onChange={(e) => setSecurityQuestion(e.target.value)}
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {SECURITY_QUESTIONS.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Vehicle Type Selector */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  গাড়ির ধরন নির্বাচন করুন · Vehicle Type *
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {DEFAULT_FARES.map((vf) => {
                    const active = vehicleType === vf.vehicleType;
                    return (
                      <button
                        key={vf.vehicleType}
                        type="button"
                        onClick={() => setVehicleType(vf.vehicleType)}
                        className={`p-2 rounded-xl border text-center flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                          active
                            ? vf.vehicleType === 'এ্যাম্বুলেন্স'
                              ? 'bg-rose-50 border-rose-500 text-rose-800 ring-1 ring-rose-500'
                              : 'bg-emerald-50 border-emerald-600 text-emerald-800 ring-1 ring-emerald-600'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <VehicleIcon type={vf.vehicleType} className="w-7 h-5" />
                        <span className="text-[11px] font-bold leading-tight">
                          {vf.vehicleType}
                        </span>
                        <span className="text-[9px] opacity-75">{vf.nameEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Vehicle-Specific Details */}
              <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="text-xs font-bold text-slate-800">
                  গাড়ির তথ্য · Vehicle Details ({vehicleType})
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {vehicleType === 'ভ্যান' || vehicleType === 'ইজিবাইক'
                        ? 'গাড়ির / বডি নম্বর (ঐচ্ছিক)'
                        : 'নম্বর প্লেট · Number Plate *'}
                    </label>
                    <input
                      type="text"
                      required={vehicleType !== 'ভ্যান' && vehicleType !== 'ইজিবাইক'}
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      placeholder={
                        vehicleType === 'মটরবাইক'
                          ? 'নড়াইল-ল-১২-৪৫২১'
                          : vehicleType === 'প্রাইভেট কার'
                            ? 'নড়াইল-গ-৩৪-৭৮৯০'
                            : vehicleType === 'এ্যাম্বুলেন্স'
                              ? 'নড়াইল-ছ-৭১-০৯১১'
                              : 'থাকলে লিখুন, না থাকলে ফাঁকা রাখুন'
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  {(vehicleType === 'মটরবাইক' || vehicleType === 'প্রাইভেট কার') && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        {vehicleType === 'মটরবাইক'
                          ? 'বাইকের মডেল ও ব্র্যান্ড · Bike Model *'
                          : 'গাড়ির মডেল ও ব্র্যান্ড · Car Model *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={vehicleModel}
                        onChange={(e) => setVehicleModel(e.target.value)}
                        placeholder={
                          vehicleType === 'মটরবাইক'
                            ? 'যেমন: Bajaj Pulsar 150 / Hero Splendor'
                            : 'যেমন: Toyota Corolla Axio'
                        }
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  )}

                  {vehicleType === 'প্রাইভেট কার' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        আসন সংখ্যা · Seat Count *
                      </label>
                      <input
                        type="text"
                        required
                        value={seatCapacity}
                        onChange={(e) => setSeatCapacity(e.target.value)}
                        placeholder="যেমন: 4 জন · 4 Seats"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  )}

                  {vehicleType === 'এ্যাম্বুলেন্স' && (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          এ্যাম্বুলেন্স ক্যাটাগরি · Category *
                        </label>
                        <select
                          value={ambulanceCategory}
                          onChange={(e) => setAmbulanceCategory(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                        >
                          {AMBULANCE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          সংশ্লিষ্ট হাসপাতাল / সার্ভিস · Hospital / Clinic *
                        </label>
                        <input
                          type="text"
                          required
                          value={hospitalName}
                          onChange={(e) => setHospitalName(e.target.value)}
                          placeholder="নড়াইল সদর হাসপাতাল / সেবা অ্যাম্বুলেন্স"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          জরুরি যোগাযোগ নম্বর · Emergency Contact Phone *
                        </label>
                        <input
                          type="tel"
                          required
                          value={emergencyContactPhone}
                          onChange={(e) => setEmergencyContactPhone(e.target.value)}
                          placeholder="017XXXXXXXX"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                    </>
                  )}

                  {vehicleType !== 'ভ্যান' && vehicleType !== 'ইজিবাইক' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        ড্রাইভিং লাইসেন্স নম্বর — ঐচ্ছিক (যদি থাকে)
                      </label>
                      <input
                        type="text"
                        value={licenseNumber}
                        onChange={(e) => setLicenseNumber(e.target.value)}
                        placeholder="লাইসেন্স না থাকলে ফাঁকা রাখুন"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Starting Wallet Balance & Initial Account Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2">
                  <label className="block text-[11px] font-bold text-slate-700">
                    শুরুর ওয়ালেট ব্যালেন্স (৳) · Starting Wallet Balance
                  </label>
                  <div className="relative">
                    <Wallet className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min={-10000}
                      max={1000000}
                      value={walletBalance}
                      onChange={(e) => setWalletBalance(e.target.value)}
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs font-mono-nums font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    {['0', '100', '200', '500'].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setWalletBalance(amt)}
                        className={`flex-1 h-7 rounded-lg border text-[11px] font-mono-nums font-bold cursor-pointer ${
                          walletBalance === amt
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        ৳{amt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2">
                  <label className="block text-[11px] font-bold text-slate-700">
                    অ্যাকাউন্ট স্ট্যাটাস · Account Status
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAccountStatus('approved')}
                      className={`h-10 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        accountStatus === 'approved'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Approved</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccountStatus('pending')}
                      className={`h-10 px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        accountStatus === 'pending'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>Pending</span>
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {accountStatus === 'approved'
                      ? 'Approved রাখলে রাইডার সাথে সাথে লগইন করে অনলাইন হতে পারবেন।'
                      : 'Pending রাখলে রাইডার অ্যাকাউন্ট তৈরি হবে তবে অ্যাডমিন অনুমোদনের অপেক্ষায় থাকবে।'}
                  </p>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleClose}
                  className="h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  বাতিল · Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{busy ? 'তৈরি হচ্ছে...' : 'নতুন রাইডার সংরক্ষণ করুন · Create Rider'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
