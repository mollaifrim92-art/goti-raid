import React, { useState } from 'react';
import {
  AlertCircle,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Phone,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { DEFAULT_FARES, SERVICE_AREAS } from '../data/seedData';
import { Driver, User, VehicleType } from '../types';
import { isValidMobilePhone, normalizePhoneInput, verifyPassword } from '../utils/authUtils';
import { sanitizeText } from '../utils/securityUtils';
import { VehicleIcon } from './VehicleIcon';

type AccountSettingsViewProps =
  | {
      role: 'passenger';
      account: User;
      allAccounts: User[];
      onUpdateAccount: (
        id: string,
        patch: Partial<Pick<User, 'name' | 'phone' | 'password' | 'securityQuestion'>> & {
          recoveryAnswer?: string;
        }
      ) => Promise<void>;
      onLogout: () => void;
    }
  | {
      role: 'driver';
      account: Driver;
      allAccounts: Driver[];
      onUpdateAccount: (
        id: string,
        patch: Partial<
          Pick<
            Driver,
            | 'name'
            | 'phone'
            | 'password'
            | 'vehicleType'
            | 'vehicleNumber'
            | 'nidNumber'
            | 'serviceArea'
            | 'securityQuestion'
          >
        > & { recoveryAnswer?: string }
      ) => Promise<void>;
      onLogout: () => void;
    };

export const AccountSettingsView: React.FC<AccountSettingsViewProps> = (props) => {
  const { role, account, onLogout } = props;

  // Profile / Vehicle update state
  const [nameInput, setNameInput] = useState(account.name);
  const [vehicleTypeInput, setVehicleTypeInput] = useState<VehicleType>(
    role === 'driver' ? account.vehicleType : 'মটরবাইক'
  );
  const [vehicleNumberInput, setVehicleNumberInput] = useState(
    role === 'driver' ? account.vehicleNumber : ''
  );
  const [serviceAreaInput, setServiceAreaInput] = useState(
    role === 'driver' ? (account as Driver).serviceArea || SERVICE_AREAS[0] : ''
  );
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Phone update state
  const [newPhone, setNewPhone] = useState('');
  const [phoneAuthPassword, setPhoneAuthPassword] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passBusy, setPassBusy] = useState(false);
  const [passMsg, setPassMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Recovery PIN / Security Question update state
  const [recoveryQuestion, setRecoveryQuestion] = useState(
    account.securityQuestion || '৪-৬ সংখ্যার রিকভারি পিন · Recovery PIN'
  );
  const [recoveryAnswer, setRecoveryAnswer] = useState('');
  const [recoveryAuthPass, setRecoveryAuthPass] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryMsg, setRecoveryMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    const cleanName = sanitizeText(nameInput, 100);
    if (cleanName.length < 2) {
      setProfileMsg({ type: 'err', text: 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।' });
      return;
    }
    setProfileBusy(true);
    try {
      if (props.role === 'passenger') {
        await props.onUpdateAccount(account.id, { name: cleanName });
      } else {
        const cleanVehNum = sanitizeText(vehicleNumberInput, 64);
        const isLightVehicle = vehicleTypeInput === 'ভ্যান' || vehicleTypeInput === 'ইজিবাইক';
        if (!isLightVehicle && cleanVehNum.length < 2) {
          setProfileMsg({ type: 'err', text: 'সঠিক গাড়ির নম্বর দিন।' });
          return;
        }
        await props.onUpdateAccount(account.id, {
          name: cleanName,
          vehicleType: vehicleTypeInput,
          vehicleNumber: cleanVehNum,
          serviceArea: sanitizeText(serviceAreaInput, 64),
        });
      }
      setProfileMsg({ type: 'ok', text: 'প্রোফাইল তথ্য আপডেট হয়েছে।' });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'তথ্য আপডেট করা যায়নি।',
      });
    } finally {
      setProfileBusy(false);
    }
  }

  async function handlePhoneUpdate(e: React.FormEvent) {
    e.preventDefault();
    setPhoneMsg(null);

    const normalized = normalizePhoneInput(sanitizeText(newPhone, 32));
    if (!isValidMobilePhone(normalized)) {
      setPhoneMsg({ type: 'err', text: 'সঠিক নতুন মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।' });
      return;
    }
    if (normalized === normalizePhoneInput(account.phone)) {
      setPhoneMsg({ type: 'err', text: 'নতুন নম্বরটি বর্তমান নম্বরের থেকে আলাদা হতে হবে।' });
      return;
    }

    const duplicate = props.allAccounts.some(
      (item) => item.id !== account.id && normalizePhoneInput(item.phone) === normalized
    );
    if (duplicate) {
      setPhoneMsg({ type: 'err', text: 'এই মোবাইল নম্বরটি অন্য অ্যাকাউন্টে ব্যবহৃত হচ্ছে।' });
      return;
    }

    const passOk = await verifyPassword(phoneAuthPassword, account.password);
    if (!passOk) {
      setPhoneMsg({ type: 'err', text: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' });
      return;
    }

    setPhoneBusy(true);
    try {
      await props.onUpdateAccount(account.id, { phone: normalized });
      setNewPhone('');
      setPhoneAuthPassword('');
      setPhoneMsg({ type: 'ok', text: `মোবাইল নম্বর সফলভাবে ${normalized}-এ পরিবর্তন হয়েছে।` });
    } catch (err) {
      setPhoneMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'নম্বর পরিবর্তন করা যায়নি।',
      });
    } finally {
      setPhoneBusy(false);
    }
  }

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setPassMsg(null);

    const passOk = await verifyPassword(currentPassword, account.password);
    if (!passOk) {
      setPassMsg({ type: 'err', text: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' });
      return;
    }
    if (newPassword.trim().length < 4) {
      setPassMsg({ type: 'err', text: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPassMsg({ type: 'err', text: 'নতুন পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড মেলেনি।' });
      return;
    }

    setPassBusy(true);
    try {
      await props.onUpdateAccount(account.id, { password: newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPassMsg({ type: 'ok', text: 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।' });
    } catch (err) {
      setPassMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করা যায়নি।',
      });
    } finally {
      setPassBusy(false);
    }
  }

  async function handleRecoverySave(e: React.FormEvent) {
    e.preventDefault();
    setRecoveryMsg(null);
    const passOk = await verifyPassword(recoveryAuthPass, account.password);
    if (!passOk) {
      setRecoveryMsg({ type: 'err', text: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' });
      return;
    }
    const cleanQuestion = sanitizeText(recoveryQuestion, 160);
    const cleanAnswer = sanitizeText(recoveryAnswer, 64);
    if (cleanAnswer.length < 4) {
      setRecoveryMsg({ type: 'err', text: 'রিকভারি পিন বা উত্তর কমপক্ষে ৪ অক্ষরের হতে হবে।' });
      return;
    }
    setRecoveryBusy(true);
    try {
      await props.onUpdateAccount(account.id, {
        securityQuestion: cleanQuestion,
        recoveryAnswer: cleanAnswer,
      });
      setRecoveryAnswer('');
      setRecoveryAuthPass('');
      setRecoveryMsg({
        type: 'ok',
        text: 'রিকভারি পিন / নিরাপত্তা উত্তর সফলভাবে সেভ হয়েছে।',
      });
    } catch (err) {
      setRecoveryMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।',
      });
    } finally {
      setRecoveryBusy(false);
    }
  }

  return (
    <div className="space-y-4 pb-2">
      {/* Account Overview Card */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            {role === 'driver' ? (
              <VehicleIcon type={(account as Driver).vehicleType} className="w-8 h-6" />
            ) : (
              <UserIcon className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">{account.name}</div>
            <div className="text-xs text-slate-600 font-mono-nums truncate">{account.phone}</div>
            <div className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {role === 'passenger'
                  ? 'যাত্রী অ্যাকাউন্ট · Passenger'
                  : `রাইডার · ${(account as Driver).vehicleType}`}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
          <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-[10px] text-slate-500">নিবন্ধন তারিখ · Reg. Date</div>
            <div className="font-bold font-mono-nums text-slate-800 mt-0.5">
              {new Date(account.createdAt).toLocaleDateString('bn-BD', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </div>
          </div>
          {role === 'driver' ? (
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
              <div className="text-[10px] text-slate-500">সার্ভিস এলাকা · Area</div>
              <div className="font-bold text-slate-800 mt-0.5 truncate">
                {(account as Driver).serviceArea || 'নড়াইল'}
              </div>
            </div>
          ) : null}
          {role === 'driver' && (
            <>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[10px] text-slate-500">এনআইডি নম্বর · NID</div>
                <div className="font-semibold font-mono-nums text-slate-800 mt-0.5 truncate">
                  {(account as Driver).nidNumber || 'দেওয়া হয়নি'}
                </div>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[10px] text-slate-500">ড্রাইভিং লাইসেন্স</div>
                <div className="font-semibold font-mono-nums text-slate-800 mt-0.5 truncate">
                  {(account as Driver).licenseNumber ||
                    ((account as Driver).vehicleType === 'ভ্যান' ||
                    (account as Driver).vehicleType === 'ইজিবাইক'
                      ? 'প্রযোজ্য নয়'
                      : 'লাইসেন্স দেওয়া হয়নি / নেই')}
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Update Phone Number */}
      <form
        onSubmit={handlePhoneUpdate}
        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
      >
        <div className="flex items-center gap-2 text-slate-900">
          <Phone className="w-4 h-4 text-emerald-600" />
          <h3 className="text-xs font-bold">
            মোবাইল নম্বর পরিবর্তন · Update Phone Number
          </h3>
        </div>

        <div className="text-[11px] text-slate-500">
          বর্তমান নম্বর:{' '}
          <span className="font-mono-nums font-bold text-slate-800">{account.phone}</span>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            নতুন মোবাইল নম্বর · New Phone Number
          </label>
          <input
            type="tel"
            required
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            placeholder="017XXXXXXXX"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            বর্তমান পাসওয়ার্ড নিশ্চিত করুন · Current Password
          </label>
          <input
            type="password"
            required
            value={phoneAuthPassword}
            onChange={(e) => setPhoneAuthPassword(e.target.value)}
            placeholder="••••"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {phoneMsg && (
          <div
            className={`flex items-start gap-2 p-2.5 rounded-xl text-xs border ${
              phoneMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {phoneMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{phoneMsg.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={phoneBusy}
          className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold transition-colors cursor-pointer"
        >
          {phoneBusy ? 'আপডেট হচ্ছে...' : 'মোবাইল নম্বর সেভ করুন · Save Phone'}
        </button>
      </form>

      {/* Change Password */}
      <form
        onSubmit={handlePasswordChange}
        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-slate-900">
            <KeyRound className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold">
              পাসওয়ার্ড পরিবর্তন · Change Password
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswords((v) => !v)}
            className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPasswords ? 'লুকান' : 'দেখুন'}</span>
          </button>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            বর্তমান পাসওয়ার্ড · Current Password
          </label>
          <input
            type={showPasswords ? 'text' : 'password'}
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="••••"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              নতুন পাসওয়ার্ড · New Password
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              minLength={4}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="কমপক্ষে ৪ অক্ষর"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              নিশ্চিত করুন · Confirm
            </label>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              minLength={4}
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="আবার লিখুন"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {passMsg && (
          <div
            className={`flex items-start gap-2 p-2.5 rounded-xl text-xs border ${
              passMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {passMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{passMsg.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={passBusy}
          className="w-full h-10 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-bold transition-colors cursor-pointer"
        >
          {passBusy ? 'পরিবর্তন হচ্ছে...' : 'পাসওয়ার্ড পরিবর্তন করুন · Update Password'}
        </button>
      </form>

      {/* Recovery PIN / Security Question */}
      <form
        onSubmit={handleRecoverySave}
        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
      >
        <div className="flex items-center gap-2 text-slate-900">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <h3 className="text-xs font-bold">
            রিকভারি পিন ও নিরাপত্তা প্রশ্ন · Recovery PIN / Security Question
          </h3>
        </div>
        <p className="text-[11px] text-slate-500">
          {account.recoveryPinHash
            ? 'পাসওয়ার্ড রিকভারি সক্রিয় আছে। চাইলে পিন/প্রশ্ন পরিবর্তন করতে পারেন।'
            : 'পাসওয়ার্ড ভুলে গেলে রিসেট করার জন্য একটি রিকভারি পিন সেট করুন।'}
        </p>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            নিরাপত্তা প্রশ্ন · Security Question
          </label>
          <input
            type="text"
            required
            value={recoveryQuestion}
            onChange={(e) => setRecoveryQuestion(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              নতুন পিন / উত্তর · Recovery Answer
            </label>
            <input
              type="text"
              required
              minLength={4}
              value={recoveryAnswer}
              onChange={(e) => setRecoveryAnswer(e.target.value)}
              placeholder="কমপক্ষে ৪ অক্ষর"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              বর্তমান পাসওয়ার্ড · Password
            </label>
            <input
              type="password"
              required
              value={recoveryAuthPass}
              onChange={(e) => setRecoveryAuthPass(e.target.value)}
              placeholder="••••"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {recoveryMsg && (
          <div
            className={`flex items-start gap-2 p-2.5 rounded-xl text-xs border ${
              recoveryMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {recoveryMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{recoveryMsg.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={recoveryBusy}
          className="w-full h-10 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition-colors cursor-pointer"
        >
          {recoveryBusy ? 'সংরক্ষণ হচ্ছে...' : 'রিকভারি পিন সেভ করুন · Save Recovery PIN'}
        </button>
      </form>

      {/* Profile Name & Vehicle Details */}
      <form
        onSubmit={handleProfileSave}
        className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
      >
        <div className="flex items-center gap-2 text-slate-900">
          {role === 'driver' ? (
            <Car className="w-4 h-4 text-emerald-600" />
          ) : (
            <UserIcon className="w-4 h-4 text-emerald-600" />
          )}
          <h3 className="text-xs font-bold">
            {role === 'driver'
              ? 'নাম ও গাড়ির তথ্য · Profile & Vehicle'
              : 'প্রোফাইল নাম · Profile Name'}
          </h3>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            নাম · Full Name
          </label>
          <input
            type="text"
            required
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {role === 'driver' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                গাড়ির ধরন · Vehicle Type
              </label>
              <select
                value={vehicleTypeInput}
                onChange={(e) => setVehicleTypeInput(e.target.value as VehicleType)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {DEFAULT_FARES.map((f) => (
                  <option key={f.vehicleType} value={f.vehicleType}>
                    {f.vehicleType} ({f.nameEn})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {vehicleTypeInput === 'ভ্যান' || vehicleTypeInput === 'ইজিবাইক'
                  ? 'গাড়ির / বডি নম্বর (ঐচ্ছিক)'
                  : 'গাড়ির নম্বর · Vehicle Number'}
              </label>
              <input
                type="text"
                required={vehicleTypeInput !== 'ভ্যান' && vehicleTypeInput !== 'ইজিবাইক'}
                value={vehicleNumberInput}
                onChange={(e) => setVehicleNumberInput(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                সার্ভিস এলাকা · Service Area
              </label>
              <select
                value={serviceAreaInput}
                onChange={(e) => setServiceAreaInput(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {SERVICE_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {profileMsg && (
          <div
            className={`flex items-start gap-2 p-2.5 rounded-xl text-xs border ${
              profileMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {profileMsg.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{profileMsg.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={profileBusy}
          className="w-full h-10 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold transition-colors cursor-pointer"
        >
          {profileBusy ? 'সংরক্ষণ হচ্ছে...' : 'প্রোফাইল তথ্য সেভ করুন · Save Info'}
        </button>
      </form>

      {/* Logout Action */}
      <button
        type="button"
        onClick={onLogout}
        className="w-full h-11 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        <span>অ্যাকাউন্ট থেকে লগআউট · Logout</span>
      </button>
    </div>
  );
};
