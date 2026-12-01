import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  LogIn,
  Phone,
  ShieldAlert,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import {
  AMBULANCE_CATEGORIES,
  DEFAULT_FARES,
  SECURITY_QUESTIONS,
  SERVICE_AREAS,
} from '../data/seedData';
import { Driver, User, VehicleType } from '../types';
import { isValidMobilePhone, normalizePhoneInput, verifyPassword } from '../utils/authUtils';
import {
  checkAuthLockout,
  clearAuthFailures,
  recordAuthFailure,
  sanitizeText,
} from '../utils/securityUtils';
import gotiRideSplashImg from '../assets/images/goti_ride_splash_1795889094872.jpg';
import { VehicleIcon } from './VehicleIcon';

interface AuthScreenProps {
  defaultRole: 'passenger' | 'driver';
  users: User[];
  drivers: Driver[];
  requireRiderApproval?: boolean;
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
  onResetUserPassword?: (id: string, newPassword: string, recoveryAnswer: string) => Promise<void>;
  onResetDriverPassword?: (id: string, newPassword: string, recoveryAnswer: string) => Promise<void>;
  onAuthenticated: (role: 'passenger' | 'driver', id: string) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  defaultRole,
  users,
  drivers,
  requireRiderApproval = true,
  onCreateUser,
  onCreateDriver,
  onResetUserPassword,
  onResetDriverPassword,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [role, setRole] = useState<'passenger' | 'driver'>(defaultRole);

  // Shared Fields
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Security Question / Recovery PIN Fields
  const [securityQuestion, setSecurityQuestion] = useState<string>(SECURITY_QUESTIONS[0]);
  const [recoveryAnswerInput, setRecoveryAnswerInput] = useState('');

  // Forgot Password Recovery State
  const [forgotStep, setForgotStep] = useState<'lookup' | 'verify'>('lookup');
  const [recoveryTargetId, setRecoveryTargetId] = useState<string | null>(null);
  const [forgotAnswerInput, setForgotAnswerInput] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [resetSuccessMsg, setResetSuccessMsg] = useState('');

  // Driver Sign-Up Vehicle & Identity Fields
  const [vehicleType, setVehicleType] = useState<VehicleType>('ভ্যান');
  const [nidNumber, setNidNumber] = useState('');
  const [serviceArea, setServiceArea] = useState<string>(SERVICE_AREAS[0]);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [seatCapacity, setSeatCapacity] = useState('4 জন · 4 Seats');
  const [ambulanceCategory, setAmbulanceCategory] = useState(AMBULANCE_CATEGORIES[0]);
  const [hospitalName, setHospitalName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');

  const [pendingApprovalInfo, setPendingApprovalInfo] = useState<{
    driverId: string;
    name: string;
    phone: string;
    vehicleType: VehicleType;
    vehicleNumber: string;
    serviceArea?: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function switchMode(nextMode: 'login' | 'signup' | 'forgot') {
    setMode(nextMode);
    setError('');
    setResetSuccessMsg('');
    setPendingApprovalInfo(null);
    setPasswordInput('');
    setConfirmPasswordInput('');
    setForgotStep('lookup');
    setRecoveryTargetId(null);
    setForgotAnswerInput('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
  }

  function findAccountByPhone(targetRole: 'passenger' | 'driver', rawPhone: string) {
    const normalized = normalizePhoneInput(rawPhone);
    if (!normalized) return null;
    if (targetRole === 'passenger') {
      return (
        users.find(
          (u) => normalizePhoneInput(u.phone) === normalized || u.phone.trim() === rawPhone.trim()
        ) || null
      );
    }
    return (
      drivers.find(
        (d) => normalizePhoneInput(d.phone) === normalized || d.phone.trim() === rawPhone.trim()
      ) || null
    );
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResetSuccessMsg('');
    const normalized = normalizePhoneInput(sanitizeText(phoneInput, 32));
    if (!normalized || !passwordInput) {
      setError('মোবাইল নম্বর এবং পাসওয়ার্ড দিন।');
      return;
    }

    const lockScope = role === 'passenger' ? 'passenger_login' : 'driver_login';
    const lockState = checkAuthLockout(lockScope, normalized);
    if (lockState.locked) {
      setError(
        `অতিরিক্ত ভুল প্রচেষ্টার কারণে লগইন সাময়িকভাবে লক করা হয়েছে। অনুগ্রহ করে ${lockState.remainingSeconds} সেকেন্ড পর আবার চেষ্টা করুন।`
      );
      return;
    }

    setBusy(true);
    try {
      if (role === 'passenger') {
        const matched = findAccountByPhone('passenger', normalized) as User | null;
        if (!matched) {
          const fail = recordAuthFailure(lockScope, normalized);
          setError(
            fail.locked
              ? `৫ বার ভুল প্রচেষ্টা! লগইন ${fail.remainingSeconds} সেকেন্ডের জন্য লক হয়েছে।`
              : `এই নম্বরে কোনো যাত্রী অ্যাকাউন্ট পাওয়া যায়নি। (${fail.attemptsLeft} বার চেষ্টা বাকি)`
          );
          return;
        }
        const ok = await verifyPassword(passwordInput, matched.password);
        if (!ok) {
          const fail = recordAuthFailure(lockScope, normalized);
          setError(
            fail.locked
              ? `৫ বার ভুল পাসওয়ার্ড! নিরাপত্তার জন্য ${fail.remainingSeconds} সেকেন্ড অপেক্ষা করুন।`
              : `ভুল পাসওয়ার্ড। আর ${fail.attemptsLeft} বার চেষ্টা বাকি আছে, অথবা নিচের Forgot Password ব্যবহার করুন।`
          );
          return;
        }
        if (matched.status === 'blocked') {
          setError('আপনার যাত্রী অ্যাকাউন্টটি ব্লক করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।');
          return;
        }
        clearAuthFailures(lockScope, normalized);
        onAuthenticated('passenger', matched.id);
      } else {
        const matched = findAccountByPhone('driver', normalized) as Driver | null;
        if (!matched) {
          const fail = recordAuthFailure(lockScope, normalized);
          setError(
            fail.locked
              ? `৫ বার ভুল প্রচেষ্টা! লগইন ${fail.remainingSeconds} সেকেন্ডের জন্য লক হয়েছে।`
              : `এই নম্বরে কোনো রাইডার অ্যাকাউন্ট পাওয়া যায়নি। (${fail.attemptsLeft} বার চেষ্টা বাকি)`
          );
          return;
        }
        const ok = await verifyPassword(passwordInput, matched.password);
        if (!ok) {
          const fail = recordAuthFailure(lockScope, normalized);
          setError(
            fail.locked
              ? `৫ বার ভুল পাসওয়ার্ড! নিরাপত্তার জন্য ${fail.remainingSeconds} সেকেন্ড অপেক্ষা করুন।`
              : `ভুল পাসওয়ার্ড। আর ${fail.attemptsLeft} বার চেষ্টা বাকি আছে, অথবা নিচের Forgot Password ব্যবহার করুন।`
          );
          return;
        }
        clearAuthFailures(lockScope, normalized);
        // Allow driver login so Pending, Suspended, or Blocked riders can inspect
        // their exact account status inside DriverPortal (online & rides remain blocked)
        onAuthenticated('driver', matched.id);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSignupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setPendingApprovalInfo(null);

    const cleanName = sanitizeText(nameInput, 100);
    const cleanPhone = normalizePhoneInput(sanitizeText(phoneInput, 32));
    const cleanRecovery = sanitizeText(recoveryAnswerInput, 64);

    if (cleanName.length < 2) {
      setError('অনুগ্রহ করে আপনার সঠিক নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
      return;
    }
    if (!isValidMobilePhone(cleanPhone)) {
      setError('সঠিক মোবাইল নম্বর দিন (যেমন: 01711223344)।');
      return;
    }
    if (passwordInput.trim().length < 4) {
      setError('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setError('দুটি পাসওয়ার্ড মেলেনি। অনুগ্রহ করে একই পাসওয়ার্ড দিন।');
      return;
    }
    if (cleanRecovery.length < 4) {
      setError('পাসওয়ার্ড পুনরুদ্ধারের জন্য কমপক্ষে ৪ অক্ষরের রিকভারি পিন বা নিরাপত্তা উত্তর দিন।');
      return;
    }

    const cleanNid = sanitizeText(nidNumber, 32);
    const cleanServiceArea = sanitizeText(serviceArea, 64);
    const cleanPlate = sanitizeText(vehicleNumber, 64);
    const cleanModel = sanitizeText(vehicleModel, 100);
    const cleanLicense = sanitizeText(licenseNumber, 64);
    const cleanSeat = sanitizeText(seatCapacity, 32);
    const cleanAmbCat = sanitizeText(ambulanceCategory, 64);
    const cleanHospital = sanitizeText(hospitalName, 120);
    const cleanEmergencyPhone = normalizePhoneInput(sanitizeText(emergencyContactPhone, 32));

    const isLightVehicle = vehicleType === 'ভ্যান' || vehicleType === 'ইজিবাইক';

    if (role === 'driver') {
      if (cleanNid.length < 8) {
        setError('সঠিক এনআইডি / জাতীয় পরিচয়পত্র নম্বর লিখুন (কমপক্ষে ৮ অক্ষর)।');
        return;
      }
      if (cleanServiceArea.length < 2) {
        setError('আপনার এলাকা / উপজেলা নির্বাচন করুন।');
        return;
      }
      if (!isLightVehicle && cleanPlate.length < 2) {
        setError('অনুগ্রহ করে গাড়ির নম্বর প্লেট লিখুন।');
        return;
      }
      if (vehicleType === 'মটরবাইক') {
        if (cleanModel.length < 2) {
          setError('বাইকের মডেল ও ব্র্যান্ড লিখুন (যেমন: Bajaj Pulsar 150)।');
          return;
        }
      } else if (vehicleType === 'প্রাইভেট কার') {
        if (cleanModel.length < 2) {
          setError('গাড়ির মডেল ও ব্র্যান্ড লিখুন (যেমন: Toyota Corolla)।');
          return;
        }
        if (cleanSeat.length < 1) {
          setError('গাড়ির আসন সংখ্যা (Seat Capacity) লিখুন।');
          return;
        }
      } else if (vehicleType === 'এ্যাম্বুলেন্স') {
        if (cleanAmbCat.length < 2) {
          setError('অ্যাম্বুলেন্সের ধরন নির্বাচন করুন।');
          return;
        }
        if (cleanHospital.length < 2) {
          setError('সংযুক্ত হাসপাতাল, ক্লিনিক বা সার্ভিসের নাম লিখুন।');
          return;
        }
        if (!isValidMobilePhone(cleanEmergencyPhone)) {
          setError('জরুরি যোগাযোগের সঠিক মোবাইল নম্বর দিন।');
          return;
        }
      }
    }

    setBusy(true);
    try {
      if (role === 'passenger') {
        const duplicate = users.some((u) => normalizePhoneInput(u.phone) === cleanPhone);
        if (duplicate) {
          setError('এই মোবাইল নম্বর দিয়ে ইতোমধ্যে একটি যাত্রী অ্যাকাউন্ট খোলা আছে। লগইন করুন।');
          return;
        }
        const created = await onCreateUser({
          name: cleanName,
          phone: cleanPhone,
          password: passwordInput,
          securityQuestion,
          recoveryAnswer: cleanRecovery,
        });
        onAuthenticated('passenger', created.id);
      } else {
        const duplicate = drivers.some((d) => normalizePhoneInput(d.phone) === cleanPhone);
        if (duplicate) {
          setError('এই মোবাইল নম্বর দিয়ে ইতোমধ্যে একটি রাইডার অ্যাকাউন্ট খোলা আছে। লগইন করুন।');
          return;
        }
        const created = await onCreateDriver({
          name: cleanName,
          phone: cleanPhone,
          password: passwordInput,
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
          status: requireRiderApproval ? 'pending' : 'approved',
          isOnline: false,
          securityQuestion,
          recoveryAnswer: cleanRecovery,
        });

        if (created.status === 'approved') {
          onAuthenticated('driver', created.id);
        } else {
          setPendingApprovalInfo({
            driverId: created.id,
            name: created.name,
            phone: created.phone,
            vehicleType: created.vehicleType,
            vehicleNumber: created.vehicleNumber,
            serviceArea: created.serviceArea,
          });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'অ্যাকাউন্ট তৈরি করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  function handleForgotLookup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const cleanPhone = normalizePhoneInput(sanitizeText(phoneInput, 32));
    if (!cleanPhone) {
      setError('আপনার নিবন্ধিত মোবাইল নম্বরটি লিখুন।');
      return;
    }
    const lockKey = `${role}_${cleanPhone}`;
    const lockState = checkAuthLockout('forgot_password', lockKey);
    if (lockState.locked) {
      setError(
        `অতিরিক্ত ভুল চেষ্টার কারণে সাময়িকভাবে লক করা হয়েছে। ${lockState.remainingSeconds} সেকেন্ড পর চেষ্টা করুন।`
      );
      return;
    }
    const matched = findAccountByPhone(role, cleanPhone);
    if (!matched) {
      const fail = recordAuthFailure('forgot_password', lockKey);
      setError(
        fail.locked
          ? `৫ বার ভুল প্রচেষ্টা! নিরাপত্তার জন্য ${fail.remainingSeconds} সেকেন্ড অপেক্ষা করুন।`
          : `এই নম্বরে কোনো ${role === 'passenger' ? 'যাত্রী' : 'রাইডার'} অ্যাকাউন্ট পাওয়া যায়নি। ভূমিকা (Passenger/Rider) সঠিক আছে কিনা দেখুন। (${fail.attemptsLeft} বার চেষ্টা বাকি)`
      );
      return;
    }
    if (!matched.recoveryPinHash) {
      setError(
        'এই অ্যাকাউন্টে এখনও রিকভারি পিন বা নিরাপত্তা উত্তর সেট করা নেই। অনুগ্রহ করে অ্যাডমিনের সহায়তা নিন।'
      );
      return;
    }
    setRecoveryTargetId(matched.id);
    setForgotStep('verify');
  }

  async function handleForgotVerifyAndReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!recoveryTargetId) {
      setForgotStep('lookup');
      return;
    }

    const matched =
      role === 'passenger'
        ? users.find((u) => u.id === recoveryTargetId)
        : drivers.find((d) => d.id === recoveryTargetId);

    if (!matched || !matched.recoveryPinHash) {
      setError('অ্যাকাউন্ট তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন।');
      setForgotStep('lookup');
      return;
    }

    const cleanAns = sanitizeText(forgotAnswerInput, 64).toLowerCase();
    if (!cleanAns) {
      setError('আপনার রিকভারি পিন বা নিরাপত্তা উত্তর লিখুন।');
      return;
    }
    if (forgotNewPassword.trim().length < 4) {
      setError('নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setError('নতুন পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড মেলেনি।');
      return;
    }

    const lockKey = `${role}_${matched.phone}`;
    const lockState = checkAuthLockout('forgot_password', lockKey);
    if (lockState.locked) {
      setError(
        `অতিরিক্ত ভুল রিকভারি পিন চেষ্টার কারণে সাময়িকভাবে লক করা হয়েছে। ${lockState.remainingSeconds} সেকেন্ড পর চেষ্টা করুন।`
      );
      return;
    }

    setBusy(true);
    try {
      const ok = await verifyPassword(cleanAns, matched.recoveryPinHash);
      if (!ok) {
        const fail = recordAuthFailure('forgot_password', lockKey);
        setError(
          fail.locked
            ? `৫ বার ভুল রিকভারি পিন! নিরাপত্তার জন্য ${fail.remainingSeconds} সেকেন্ড অপেক্ষা করুন।`
            : `রিকভারি পিন বা নিরাপত্তা উত্তর সঠিক হয়নি। (${fail.attemptsLeft} বার চেষ্টা বাকি)`
        );
        return;
      }
      clearAuthFailures('forgot_password', lockKey);

      if (role === 'passenger') {
        if (!onResetUserPassword) {
          throw new Error('পাসওয়ার্ড রিসেট সুবিধা অনুপলব্ধ।');
        }
        await onResetUserPassword(matched.id, forgotNewPassword, cleanAns);
      } else {
        if (!onResetDriverPassword) {
          throw new Error('পাসওয়ার্ড রিসেট সুবিধা অনুপলব্ধ।');
        }
        await onResetDriverPassword(matched.id, forgotNewPassword, cleanAns);
      }

      const recoveredPhone = matched.phone;
      switchMode('login');
      setPhoneInput(recoveredPhone);
      setResetSuccessMsg(
        'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পাসওয়ার্ড রিসেট করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  const matchedRecoveryAccount =
    mode === 'forgot' && recoveryTargetId
      ? role === 'passenger'
        ? users.find((u) => u.id === recoveryTargetId)
        : drivers.find((d) => d.id === recoveryTargetId)
      : null;

  const demoPassenger =
    users.find((u) => u.id === 'usr_rahul' && u.status === 'active') ||
    users.find((u) => u.status === 'active');
  const approvedDrivers = drivers.filter((d) => d.status === 'approved');

  return (
    <div className="relative h-full overflow-hidden bg-amber-50">
      {/* Full-bleed responsive background illustration (no tiling) */}
      <img
        src={gotiRideSplashImg}
        alt="গতি রাইড গ্রামীণ পটভূমি"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-amber-50/35 via-white/88 to-white/95 backdrop-blur-[2px] pointer-events-none" />

      <div className="relative z-10 h-full flex flex-col justify-between p-5 overflow-y-auto no-scrollbar">
        <div className="space-y-4">
          {/* Brand Header */}
          <div className="flex items-center gap-3 bg-white/85 backdrop-blur-md border border-white/80 rounded-2xl p-2.5 shadow-xs">
          <img
            src="/icon.png"
            alt="GOTI RIDE"
            className="w-11 h-11 rounded-2xl object-contain shadow-sm shrink-0"
          />
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 leading-tight">
              গতি রাইড · {role === 'passenger' ? 'যাত্রী' : 'রাইডার'}
            </h2>
            <p className="text-xs text-slate-500">
              {mode === 'login'
                ? 'ফোন নম্বর ও পাসওয়ার্ড দিয়ে লগইন'
                : mode === 'signup'
                  ? 'নতুন অ্যাকাউন্ট তৈরি করুন · Sign Up'
                  : 'পাসওয়ার্ড পুনরুদ্ধার · Reset Password'}
            </p>
          </div>
        </div>

        {/* Uploaded Hero Banner Photo */}
        <div className="rounded-2xl overflow-hidden border border-white/90 shadow-sm bg-slate-900">
          <img
            src="/assets/aistudio/1_35591f52.png"
            alt="গতি রাইড — প্রতিটি জেলা ও গ্রামের সহজ, সাশ্রয়ী রাইড শেয়ারিং"
            referrerPolicy="no-referrer"
            className="w-full h-auto object-cover block"
          />
        </div>

        {/* Auth Mode Switcher: Login vs Sign Up (hidden on Forgot Password screen) */}
        {mode !== 'forgot' ? (
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`h-10 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>লগইন · Login</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`h-10 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>সাইন আপ · Sign Up</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-emerald-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>লগইন পেজে ফিরে যান · Back to Login</span>
          </button>
        )}

        {/* Role Selector (Passenger or Rider) */}
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
            আপনার ভূমিকা নির্বাচন করুন · Select Role
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setRole('passenger');
                setError('');
                setForgotStep('lookup');
                setRecoveryTargetId(null);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                role === 'passenger'
                  ? 'bg-emerald-50 border-emerald-600 text-emerald-900 ring-1 ring-emerald-600'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <UserIcon className="w-4 h-4 shrink-0 text-emerald-600" />
              <div>
                <div className="text-xs font-bold leading-tight">যাত্রী</div>
                <div className="text-[10px] text-slate-500">Passenger</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setRole('driver');
                setError('');
                setForgotStep('lookup');
                setRecoveryTargetId(null);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                role === 'driver'
                  ? 'bg-emerald-50 border-emerald-600 text-emerald-900 ring-1 ring-emerald-600'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Car className="w-4 h-4 shrink-0 text-emerald-600" />
              <div>
                <div className="text-xs font-bold leading-tight">রাইডার</div>
                <div className="text-[10px] text-slate-500">Rider / Driver</div>
              </div>
            </button>
          </div>
        </div>

        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-3.5">
            {resetSuccessMsg && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{resetSuccessMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                মোবাইল নম্বর · Mobile Phone
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder={role === 'passenger' ? '01711223344' : '01811223344'}
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                পাসওয়ার্ড · Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••"
                  className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-sm transition-colors shadow-sm cursor-pointer"
            >
              {busy
                ? 'যাচাই করা হচ্ছে...'
                : role === 'passenger'
                  ? 'যাত্রী লগইন করুন · Login'
                  : 'রাইডার লগইন করুন · Rider Login'}
            </button>

            {/* Forgot Password? Option Right Below Login Form */}
            <div className="flex items-center justify-between pt-0.5 text-xs">
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>পাসওয়ার্ড ভুলে গেছেন? · Forgot Password?</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="font-bold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
              >
                সাইন আপ
              </button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-3.5">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  পাসওয়ার্ড রিসেট · Forgot Password
                </h3>
                <p className="text-[11px] text-slate-600">
                  ফোন নম্বর ও নিবন্ধনের সময় দেওয়া রিকভারি পিন / নিরাপত্তা উত্তর দিয়ে সাথে সাথে নতুন পাসওয়ার্ড সেট করুন।
                </p>
              </div>
            </div>

            {forgotStep === 'lookup' ? (
              <form onSubmit={handleForgotLookup} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    নিবন্ধিত মোবাইল নম্বর · Registered Phone
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder={role === 'passenger' ? '01711223344' : '01811223344'}
                      className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors cursor-pointer"
                >
                  অ্যাকাউন্ট খুঁজুন · Verify Phone
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotVerifyAndReset} className="space-y-3">
                {matchedRecoveryAccount && (
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-200 text-xs space-y-1">
                    <div className="font-bold text-slate-900">
                      {matchedRecoveryAccount.name} ({matchedRecoveryAccount.phone})
                    </div>
                    <div className="text-[11px] text-emerald-800 font-medium flex items-center gap-1">
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {matchedRecoveryAccount.securityQuestion ||
                          'রিকভারি পিন বা নিরাপত্তা উত্তর দিন'}
                      </span>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    রিকভারি পিন / নিরাপত্তা উত্তর · Recovery PIN / Answer
                  </label>
                  <input
                    type="text"
                    required
                    value={forgotAnswerInput}
                    onChange={(e) => setForgotAnswerInput(e.target.value)}
                    placeholder="আপনার রিকভারি পিন বা উত্তর লিখুন"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      নতুন পাসওয়ার্ড · New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      placeholder="কমপক্ষে ৪ অক্ষর"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      নিশ্চিত করুন · Confirm
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={forgotConfirmPassword}
                      onChange={(e) => setForgotConfirmPassword(e.target.value)}
                      placeholder="আবার লিখুন"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep('lookup');
                      setRecoveryTargetId(null);
                      setError('');
                    }}
                    className="h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    পেছনে
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-xs transition-colors cursor-pointer"
                  >
                    {busy ? 'রিসেট হচ্ছে...' : 'পাসওয়ার্ড পরিবর্তন করুন · Reset'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {mode === 'signup' && pendingApprovalInfo && (
          <div className="p-4 rounded-2xl border-2 border-amber-300 bg-amber-50/70 space-y-3">
            <div className="flex items-start gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <span className="inline-block px-2 py-0.5 rounded-md bg-amber-200 text-amber-950 text-[10px] font-extrabold mb-1">
                  অনুমোদনের অপেক্ষায় · Pending Approval
                </span>
                <h3 className="text-sm font-extrabold text-slate-900">
                  নিবন্ধন জমা হয়েছে · Registration Submitted
                </h3>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  স্বাগতম <strong>{pendingApprovalInfo.name}</strong>! আপনার{' '}
                  <strong>{pendingApprovalInfo.vehicleType}</strong>
                  {pendingApprovalInfo.vehicleNumber
                    ? ` (${pendingApprovalInfo.vehicleNumber})`
                    : ''}
                  {pendingApprovalInfo.serviceArea
                    ? ` · এলাকা: ${pendingApprovalInfo.serviceArea}`
                    : ''}{' '}
                  এর তথ্য সংরক্ষিত হয়েছে। অ্যাডমিন যাচাই করে অনুমোদন দিলে আপনি অনলাইন হতে ও রাইড গ্রহণ করতে পারবেন।
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onAuthenticated('driver', pendingApprovalInfo.driverId)}
                className="h-10 px-3 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer"
              >
                অবস্থা দেখুন · View Status
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = pendingApprovalInfo.phone;
                  switchMode('login');
                  setPhoneInput(p);
                }}
                className="h-10 px-3 rounded-xl border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer"
              >
                লগইন পেজে যান · Login
              </button>
            </div>
          </div>
        )}

        {mode === 'signup' && !pendingApprovalInfo && (
          <form onSubmit={handleSignupSubmit} className="space-y-3">
            {/* Vehicle Type First for Riders */}
            {role === 'driver' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  ১. বাহনের ধরন নির্বাচন করুন · Vehicle Type *
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {DEFAULT_FARES.map((v) => {
                    const active = vehicleType === v.vehicleType;
                    const isAmb = v.vehicleType === 'এ্যাম্বুলেন্স';
                    return (
                      <button
                        key={v.vehicleType}
                        type="button"
                        onClick={() => {
                          setVehicleType(v.vehicleType);
                          if (v.vehicleType === 'ভ্যান' || v.vehicleType === 'ইজিবাইক') {
                            setLicenseNumber('');
                            setVehicleModel('');
                          }
                        }}
                        className={`px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                          isAmb ? 'col-span-2' : ''
                        } ${
                          active
                            ? isAmb
                              ? 'bg-rose-50 border-rose-500 text-rose-900 ring-1 ring-rose-500'
                              : 'bg-emerald-50 border-emerald-600 text-emerald-900 ring-1 ring-emerald-600'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <VehicleIcon
                          type={v.vehicleType}
                          className={`w-7 h-5 shrink-0 ${
                            isAmb ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight truncate flex items-center gap-1">
                            <span>{v.vehicleType}</span>
                            {isAmb && <ShieldAlert className="w-3 h-3 text-rose-600 shrink-0" />}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">{v.nameEn}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                পূর্ণ নাম · Full Name *
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="যেমন: তানভীর হাসান"
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                মোবাইল নম্বর (লগইন আইডি) · Mobile Phone *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 text-sm text-slate-900 font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {role === 'driver' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      এনআইডি / জাতীয় পরিচয়পত্র নম্বর · NID *
                    </label>
                    <input
                      type="text"
                      required
                      value={nidNumber}
                      onChange={(e) => setNidNumber(e.target.value)}
                      placeholder="যেমন: 1994651401234"
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      এলাকা / উপজেলা · Service Area *
                    </label>
                    <select
                      value={serviceArea}
                      onChange={(e) => setServiceArea(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {SERVICE_AREAS.map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Vehicle-Specific Details Card */}
                <div
                  className={`p-3 rounded-xl border space-y-2.5 ${
                    vehicleType === 'এ্যাম্বুলেন্স'
                      ? 'bg-rose-50/50 border-rose-200'
                      : 'bg-emerald-50/40 border-emerald-200'
                  }`}
                >
                  <div className="text-[11px] font-bold text-slate-800">
                    {vehicleType === 'ভ্যান' || vehicleType === 'ইজিবাইক'
                      ? `${vehicleType}-এর তথ্য (লাইসেন্স আবশ্যক নয়)`
                      : vehicleType === 'মটরবাইক'
                        ? 'মটরবাইকের তথ্য ও লাইসেন্স (যদি থাকে)'
                        : vehicleType === 'প্রাইভেট কার'
                          ? 'প্রাইভেট কারের তথ্য ও লাইসেন্স (যদি থাকে)'
                          : 'অ্যাম্বুলেন্স ও হাসপাতালের তথ্য'}
                  </div>

                  {/* Van & Easybike: Only optional Vehicle/Body Number, NO Driving License */}
                  {(vehicleType === 'ভ্যান' || vehicleType === 'ইজিবাইক') && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        গাড়ির / বডি নম্বর (ঐচ্ছিক) · Vehicle/Body No. (Optional)
                      </label>
                      <input
                        type="text"
                        value={vehicleNumber}
                        onChange={(e) => setVehicleNumber(e.target.value)}
                        placeholder="থাকলে লিখুন, না থাকলে ফাঁকা রাখুন"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  )}

                  {/* Bike Fields */}
                  {vehicleType === 'মটরবাইক' && (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          বাইকের মডেল / ব্র্যান্ড · Bike Model / Brand *
                        </label>
                        <input
                          type="text"
                          required
                          value={vehicleModel}
                          onChange={(e) => setVehicleModel(e.target.value)}
                          placeholder="যেমন: Bajaj Pulsar 150 / TVS Apache"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          নম্বর প্লেট · Number Plate *
                        </label>
                        <input
                          type="text"
                          required
                          value={vehicleNumber}
                          onChange={(e) => setVehicleNumber(e.target.value)}
                          placeholder="যেমন: নড়াইল-ল-১২-৩৪৫৬"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          ড্রাইভিং লাইসেন্স নম্বর — ঐচ্ছিক (যদি থাকে)
                        </label>
                        <input
                          type="text"
                          value={licenseNumber}
                          onChange={(e) => setLicenseNumber(e.target.value)}
                          placeholder="লাইসেন্স না থাকলে ফাঁকা রাখুন"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </>
                  )}

                  {/* Private Car Fields */}
                  {vehicleType === 'প্রাইভেট কার' && (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          কার মডেল / ব্র্যান্ড · Car Model / Brand *
                        </label>
                        <input
                          type="text"
                          required
                          value={vehicleModel}
                          onChange={(e) => setVehicleModel(e.target.value)}
                          placeholder="যেমন: Toyota Corolla Axio / Allion"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            নম্বর প্লেট · Number Plate *
                          </label>
                          <input
                            type="text"
                            required
                            value={vehicleNumber}
                            onChange={(e) => setVehicleNumber(e.target.value)}
                            placeholder="নড়াইল-গ-১২-৩৪৫৬"
                            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            আসন সংখ্যা · Seat Capacity *
                          </label>
                          <input
                            type="text"
                            required
                            value={seatCapacity}
                            onChange={(e) => setSeatCapacity(e.target.value)}
                            placeholder="৪ জন / ৭ জন"
                            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          ড্রাইভিং লাইসেন্স নম্বর — ঐচ্ছিক (যদি থাকে)
                        </label>
                        <input
                          type="text"
                          value={licenseNumber}
                          onChange={(e) => setLicenseNumber(e.target.value)}
                          placeholder="লাইসেন্স না থাকলে ফাঁকা রাখুন"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-mono-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </>
                  )}

                  {/* Ambulance Fields */}
                  {vehicleType === 'এ্যাম্বুলেন্স' && (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          অ্যাম্বুলেন্সের ধরন · Ambulance Category *
                        </label>
                        <select
                          value={ambulanceCategory}
                          onChange={(e) => setAmbulanceCategory(e.target.value)}
                          className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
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
                          নম্বর প্লেট · Number Plate *
                        </label>
                        <input
                          type="text"
                          required
                          value={vehicleNumber}
                          onChange={(e) => setVehicleNumber(e.target.value)}
                          placeholder="যেমন: নড়াইল-ছ-৭১-০৯১১"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          হাসপাতাল / ক্লিনিক বা সার্ভিসের নাম · Hospital / Service Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={hospitalName}
                          onChange={(e) => setHospitalName(e.target.value)}
                          placeholder="যেমন: নড়াইল সদর হাসপাতাল / লাইফলাইন সার্ভিস"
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
                          placeholder="018XXXXXXXX"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-mono-nums focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          ড্রাইভিং লাইসেন্স নম্বর — ঐচ্ছিক (যদি থাকে)
                        </label>
                        <input
                          type="text"
                          value={licenseNumber}
                          onChange={(e) => setLicenseNumber(e.target.value)}
                          placeholder="লাইসেন্স না থাকলে ফাঁকা রাখুন"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 font-mono-nums focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                    </>
                  )}
                </div>
              </>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  নতুন পাসওয়ার্ড · Password *
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="কমপক্ষে ৪ অক্ষর"
                    className="w-full h-10 pl-8 pr-8 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  পাসওয়ার্ড নিশ্চিত · Confirm *
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="আবার লিখুন"
                    className="w-full h-10 pl-8 pr-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* Security Question & Recovery PIN Setup for Password Recovery */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                <HelpCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>পাসওয়ার্ড রিকভারি সেটআপ · Recovery PIN / Security Question</span>
              </div>
              <select
                value={securityQuestion}
                onChange={(e) => setSecurityQuestion(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {SECURITY_QUESTIONS.map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                minLength={4}
                value={recoveryAnswerInput}
                onChange={(e) => setRecoveryAnswerInput(e.target.value)}
                placeholder="পিন বা উত্তর লিখুন (যেমন: 4567 বা নড়াইল)"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <p className="text-[10px] text-slate-500">
                পাসওয়ার্ড ভুলে গেলে SMS OTP ছাড়াই এটি দিয়ে নতুন পাসওয়ার্ড সেট করতে পারবেন।
              </p>
            </div>

            {role === 'driver' && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                সব রাইডার নিবন্ধনের পর <strong>অনুমোদনের অপেক্ষায় (Pending Approval)</strong> হিসেবে থাকবে। অ্যাডমিন যাচাই করে অনুমোদন দিলে অনলাইন হতে পারবেন।
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-sm transition-colors shadow-sm cursor-pointer"
            >
              {busy
                ? 'অ্যাকাউন্ট তৈরি হচ্ছে...'
                : role === 'passenger'
                  ? 'যাত্রী অ্যাকাউন্ট খুলুন · Sign Up'
                  : 'রাইডার নিবন্ধন জমা দিন · Register Rider'}
            </button>
          </form>
        )}

        {/* Quick Demo Access in Login Mode */}
        {mode === 'login' && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            {role === 'passenger' && demoPassenger && (
              <button
                type="button"
                onClick={() => onAuthenticated('passenger', demoPassenger.id)}
                className="w-full h-10 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs transition-colors cursor-pointer"
              >
                ডেমো যাত্রী লগইন · Demo ({demoPassenger.phone})
              </button>
            )}

            {role === 'driver' && approvedDrivers.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">
                  দ্রুত ডেমো রাইডার লগইন · Quick Demo Riders
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {approvedDrivers.slice(0, 5).map((drv) => (
                    <button
                      key={drv.id}
                      type="button"
                      onClick={() => onAuthenticated('driver', drv.id)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 flex items-center justify-between text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <VehicleIcon
                          type={drv.vehicleType}
                          className="w-6 h-4 text-emerald-700 shrink-0"
                        />
                        <span className="text-xs font-semibold text-slate-800 truncate">
                          {drv.name} · {drv.vehicleType}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono-nums text-emerald-700 font-semibold shrink-0">
                        {drv.phone}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

        <p className="text-center text-[11px] text-slate-600 font-medium pt-4">
          নড়াইল জেলার ৩ উপজেলার ৩৯টি ইউনিয়ন পরিষদ · Narail District
        </p>
      </div>
    </div>
  );
};
