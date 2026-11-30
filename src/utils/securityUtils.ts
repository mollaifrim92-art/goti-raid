import { hashPassword, verifyPassword } from './authUtils';

/**
 * Strips HTML tags, dangerous URI protocols, inline event handlers, and control characters
 * to protect against XSS and script injection across all inputs.
 */
export function sanitizeText(raw: string, maxLen = 200): string {
  if (typeof raw !== 'string') return '';
  let cleaned = raw
    // Remove ASCII control characters & zero-width chars
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, ' ')
    // Strip HTML tag brackets and inline event/protocol patterns
    .replace(/[<>]/g, '')
    .replace(/(?:javascript|vbscript|data)\s*:/gi, '')
    .replace(/\bon[a-z]+\s*=/gi, '')
    .trim();

  if (cleaned.length > maxLen) {
    cleaned = cleaned.slice(0, maxLen).trim();
  }
  return cleaned;
}

export function sanitizeId(raw: string, maxLen = 128): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, maxLen);
}

/**
 * Validates and formats a phone number strictly for safe tel: href binding.
 */
export function safeTelHref(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/[^0-9+]/g, '');
  if (!digits || digits.length < 3) return '#';
  return `tel:${digits}`;
}

// --- Brute-Force Protection (5 Failed Attempts -> 3-Minute Lockout) ---

interface LockRecord {
  failures: number;
  lockedUntil: number;
  lastAttempt: number;
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 3 * 60 * 1000; // 3 minutes
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000; // reset failure count after 10 min inactivity
const LOCKOUT_STORAGE_PREFIX = 'goti_lockout_v1_';
const memoryLocks = new Map<string, LockRecord>();

function getLockKey(scope: string, identifier: string): string {
  const safeScope = scope.replace(/[^a-z0-9_-]/gi, '').toLowerCase();
  const safeId = (identifier || 'global').trim().toLowerCase().slice(0, 64);
  return `${LOCKOUT_STORAGE_PREFIX}${safeScope}_${safeId}`;
}

function readLock(storageKey: string): LockRecord {
  const mem = memoryLocks.get(storageKey);
  if (mem) return mem;
  try {
    const raw =
      localStorage.getItem(storageKey) || sessionStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as LockRecord;
      if (parsed && typeof parsed.failures === 'number') {
        memoryLocks.set(storageKey, parsed);
        return parsed;
      }
    }
  } catch {
    // ignore storage access issues
  }
  return { failures: 0, lockedUntil: 0, lastAttempt: 0 };
}

function writeLock(storageKey: string, rec: LockRecord) {
  memoryLocks.set(storageKey, rec);
  try {
    const payload = JSON.stringify(rec);
    localStorage.setItem(storageKey, payload);
    sessionStorage.setItem(storageKey, payload);
  } catch {
    // ignore
  }
}

export function checkAuthLockout(
  scope: 'passenger_login' | 'driver_login' | 'forgot_password' | 'admin_login',
  identifier: string
): { locked: boolean; remainingSeconds: number; failures: number } {
  const keys = [getLockKey(scope, identifier), getLockKey(scope, '__global__')];
  const now = Date.now();
  let maxFailures = 0;

  for (const key of keys) {
    const rec = readLock(key);
    if (rec.lockedUntil > now) {
      return {
        locked: true,
        remainingSeconds: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
        failures: rec.failures,
      };
    }

    if (rec.lockedUntil > 0 && rec.lockedUntil <= now) {
      const reset: LockRecord = { failures: 0, lockedUntil: 0, lastAttempt: 0 };
      writeLock(key, reset);
      continue;
    }

    if (rec.lastAttempt > 0 && now - rec.lastAttempt > ATTEMPT_WINDOW_MS) {
      const reset: LockRecord = { failures: 0, lockedUntil: 0, lastAttempt: 0 };
      writeLock(key, reset);
      continue;
    }

    if (rec.failures > maxFailures) {
      maxFailures = rec.failures;
    }
  }

  return { locked: false, remainingSeconds: 0, failures: maxFailures };
}

function incrementLockKey(
  key: string,
  now: number,
  maxFailuresAllowed: number
): { locked: boolean; remainingSeconds: number; attemptsLeft: number } {
  const current = readLock(key);
  const baseFailures =
    current.lastAttempt > 0 && now - current.lastAttempt > ATTEMPT_WINDOW_MS
      ? 0
      : current.failures;
  const nextFailures = baseFailures + 1;
  const shouldLock = nextFailures >= maxFailuresAllowed;

  const nextRec: LockRecord = {
    failures: nextFailures,
    lockedUntil: shouldLock ? now + LOCKOUT_DURATION_MS : 0,
    lastAttempt: now,
  };
  writeLock(key, nextRec);

  return {
    locked: shouldLock,
    remainingSeconds: shouldLock ? Math.ceil(LOCKOUT_DURATION_MS / 1000) : 0,
    attemptsLeft: Math.max(0, maxFailuresAllowed - nextFailures),
  };
}

export function recordAuthFailure(
  scope: 'passenger_login' | 'driver_login' | 'forgot_password' | 'admin_login',
  identifier: string
): { locked: boolean; remainingSeconds: number; attemptsLeft: number } {
  const now = Date.now();
  const specific = incrementLockKey(
    getLockKey(scope, identifier),
    now,
    MAX_FAILED_ATTEMPTS
  );
  // Global cap (2x threshold) prevents rotating usernames/phones to bypass lockouts
  const global = incrementLockKey(
    getLockKey(scope, '__global__'),
    now,
    MAX_FAILED_ATTEMPTS * 2
  );

  if (global.locked && !specific.locked) {
    return global;
  }
  return specific;
}

export function clearAuthFailures(
  scope: 'passenger_login' | 'driver_login' | 'forgot_password' | 'admin_login',
  identifier: string
) {
  const keys = [getLockKey(scope, identifier), getLockKey(scope, '__global__')];
  for (const key of keys) {
    memoryLocks.delete(key);
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
}

// --- Action Rate Limiting / Cooldowns (Anti-Spam) ---

const actionTimestamps = new Map<string, number>();

export function checkActionCooldown(
  actionKey: string,
  cooldownMs: number
): { allowed: boolean; waitSeconds: number } {
  const last = actionTimestamps.get(actionKey) || 0;
  const elapsed = Date.now() - last;
  if (elapsed < cooldownMs) {
    return {
      allowed: false,
      waitSeconds: Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000)),
    };
  }
  return { allowed: true, waitSeconds: 0 };
}

export function markActionCooldown(actionKey: string) {
  actionTimestamps.set(actionKey, Date.now());
}

// --- Hashed Admin Credentials & In-Memory Session Guard ---

const ADMIN_CREDENTIAL_HASH_KEY = 'goti_ride_admin_cred_hash_v1';
const ADMIN_RECOVERY_HASH_KEY = 'goti_ride_admin_recovery_hash_v1';
const WEAK_ADMIN_PASSWORDS = new Set([
  '1234',
  '12345',
  '123456',
  '12345678',
  '0000',
  '000000',
  'admin',
  'admin123',
  'password',
  'qwerty',
]);

let activeAdminSessionToken: string | null = null;

export function getExpectedAdminUsername(): string {
  const envUser = import.meta.env?.VITE_ADMIN_USERNAME;
  return (typeof envUser === 'string' && envUser.trim()) || 'admin';
}

export function isEnvAdminPasswordActive(): boolean {
  const envHash = import.meta.env?.VITE_ADMIN_PASSWORD_HASH;
  return typeof envHash === 'string' && envHash.trim().startsWith('s2$');
}

function getEffectiveAdminPasswordHash(): string | null {
  try {
    const customHash = localStorage.getItem(ADMIN_CREDENTIAL_HASH_KEY);
    if (customHash && customHash.startsWith('s2$')) {
      return customHash;
    }
  } catch {
    // ignore
  }
  const envHash = import.meta.env?.VITE_ADMIN_PASSWORD_HASH;
  if (typeof envHash === 'string' && envHash.trim().startsWith('s2$')) {
    return envHash.trim();
  }
  return null;
}

function getEffectiveAdminRecoveryHash(): string | null {
  try {
    const customHash = localStorage.getItem(ADMIN_RECOVERY_HASH_KEY);
    if (customHash && customHash.startsWith('s2$')) {
      return customHash;
    }
  } catch {
    // ignore
  }
  const envHash = import.meta.env?.VITE_ADMIN_RECOVERY_HASH;
  if (typeof envHash === 'string' && envHash.trim().startsWith('s2$')) {
    return envHash.trim();
  }
  return null;
}

export function isAdminPasswordConfigured(): boolean {
  return getEffectiveAdminPasswordHash() !== null;
}

export function hasAdminRecoveryPin(): boolean {
  return getEffectiveAdminRecoveryHash() !== null;
}

function validateStrongAdminPassword(rawPassword: string): string {
  const clean = sanitizeText(rawPassword, 64);
  if (clean.length < 6) {
    throw new Error('অ্যাডমিন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
  }
  if (WEAK_ADMIN_PASSWORDS.has(clean.toLowerCase())) {
    throw new Error('সহজ বা সাধারণ পাসওয়ার্ড ব্যবহার করবেন না। আরও শক্তিশালী পাসওয়ার্ড দিন।');
  }
  return clean;
}

function validateRecoveryPin(rawPin: string): string {
  const clean = sanitizeText(rawPin, 64).trim();
  if (clean.length < 4) {
    throw new Error('রিকভারি পিন কমপক্ষে ৪ অক্ষরের হতে হবে।');
  }
  return clean.toLowerCase();
}

export async function claimInitialAdminPassword(
  inputUsername: string,
  newPassword: string,
  recoveryPin?: string
): Promise<string> {
  if (isAdminPasswordConfigured()) {
    throw new Error('অ্যাডমিন পাসওয়ার্ড ইতোমধ্যে সেট করা আছে। লগইন করুন।');
  }
  const expectedUser = getExpectedAdminUsername();
  if (sanitizeText(inputUsername, 64) !== expectedUser) {
    throw new Error(`সঠিক অ্যাডমিন আইডি ("${expectedUser}") লিখুন।`);
  }
  const clean = validateStrongAdminPassword(newPassword);
  const hashed = await hashPassword(clean);
  let hashedRecovery: string | null = null;
  if (recoveryPin !== undefined && recoveryPin.trim().length > 0) {
    const cleanPin = validateRecoveryPin(recoveryPin);
    hashedRecovery = await hashPassword(cleanPin);
  }
  try {
    localStorage.setItem(ADMIN_CREDENTIAL_HASH_KEY, hashed);
    if (hashedRecovery) {
      localStorage.setItem(ADMIN_RECOVERY_HASH_KEY, hashedRecovery);
    }
  } catch {
    throw new Error('অ্যাডমিন পাসওয়ার্ড সংরক্ষণ করা যায়নি।');
  }
  return issueAdminSessionToken();
}

export async function verifyAdminCredentials(
  inputUsername: string,
  inputPassword: string
): Promise<boolean> {
  const expectedUser = getExpectedAdminUsername();
  if (sanitizeText(inputUsername, 64) !== expectedUser) {
    return false;
  }
  const storedHash = getEffectiveAdminPasswordHash();
  if (!storedHash) {
    return false;
  }
  return verifyPassword(inputPassword, storedHash);
}

export async function updateAdminPasswordHash(newPassword: string): Promise<void> {
  const clean = validateStrongAdminPassword(newPassword);
  const hashed = await hashPassword(clean);
  try {
    localStorage.setItem(ADMIN_CREDENTIAL_HASH_KEY, hashed);
  } catch {
    throw new Error('অ্যাডমিন পাসওয়ার্ড সংরক্ষণ করা যায়নি।');
  }
}

export async function updateAdminRecoveryPin(recoveryPin: string): Promise<void> {
  const cleanPin = validateRecoveryPin(recoveryPin);
  const hashed = await hashPassword(cleanPin);
  try {
    localStorage.setItem(ADMIN_RECOVERY_HASH_KEY, hashed);
  } catch {
    throw new Error('অ্যাডমিন রিকভারি পিন সংরক্ষণ করা যায়নি।');
  }
}

export async function verifyAdminRecoveryPin(
  inputUsername: string,
  recoveryPin: string
): Promise<boolean> {
  const expectedUser = getExpectedAdminUsername();
  if (sanitizeText(inputUsername, 64) !== expectedUser) {
    return false;
  }
  const storedRecoveryHash = getEffectiveAdminRecoveryHash();
  if (!storedRecoveryHash) {
    return false;
  }
  const cleanPin = sanitizeText(recoveryPin, 64).trim().toLowerCase();
  if (!cleanPin) return false;
  return verifyPassword(cleanPin, storedRecoveryHash);
}

export async function resetAdminPasswordWithRecovery(
  inputUsername: string,
  recoveryPin: string,
  newPassword: string
): Promise<string> {
  const expectedUser = getExpectedAdminUsername();
  if (sanitizeText(inputUsername, 64) !== expectedUser) {
    throw new Error('সঠিক অ্যাডমিন ইউজারনেম দিন।');
  }
  const pinValid = await verifyAdminRecoveryPin(inputUsername, recoveryPin);
  if (!pinValid) {
    throw new Error('রিকভারি পিন সঠিক নয়।');
  }
  await updateAdminPasswordHash(newPassword);
  return issueAdminSessionToken();
}

export async function resetAdminPasswordWithOwnerAuth(
  newPassword: string,
  newRecoveryPin?: string
): Promise<string> {
  await updateAdminPasswordHash(newPassword);
  if (newRecoveryPin && newRecoveryPin.trim().length > 0) {
    await updateAdminRecoveryPin(newRecoveryPin);
  }
  return issueAdminSessionToken();
}

export function issueAdminSessionToken(): string {
  const bytes = new Uint8Array(24);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const token = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  activeAdminSessionToken = token;
  return token;
}

export function isValidAdminSession(token: string | null | undefined): boolean {
  return Boolean(token && activeAdminSessionToken && token === activeAdminSessionToken);
}

export function revokeAdminSession() {
  activeAdminSessionToken = null;
}
