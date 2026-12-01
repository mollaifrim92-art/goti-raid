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
  scope: 'passenger_login' | 'driver_login' | 'forgot_password',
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
  scope: 'passenger_login' | 'driver_login' | 'forgot_password',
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
  scope: 'passenger_login' | 'driver_login' | 'forgot_password',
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
