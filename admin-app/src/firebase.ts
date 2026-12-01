import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import rawFirebaseConfig from '../firebase-applet-config.json';

const env = import.meta.env || ({} as Record<string, string | undefined>);

function sanitizeEnvVal(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let val = raw.trim();
  // Strip accidental trailing commas and wrapping quotes from copy-pasted JSON snippets
  if (val.endsWith(',')) val = val.slice(0, -1).trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (val.endsWith(',')) val = val.slice(0, -1).trim();
  return val;
}

function isValidConfigValue(val: string | undefined, placeholder: string): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  return (
    Boolean(trimmed) &&
    !trimmed.includes(placeholder) &&
    !trimmed.includes('remixed-project-id')
  );
}

const rawHasValidConfig =
  isValidConfigValue(rawFirebaseConfig?.apiKey, 'YOUR_API_KEY') &&
  isValidConfigValue(rawFirebaseConfig?.projectId, 'YOUR_PROJECT_ID');

const envDbId = sanitizeEnvVal(env.VITE_FIREBASE_DATABASE_ID);
const safeEnvDbId =
  envDbId && !envDbId.startsWith('http://') && !envDbId.startsWith('https://')
    ? envDbId
    : '';

const firebaseConfig = rawHasValidConfig
  ? {
      apiKey: rawFirebaseConfig.apiKey,
      authDomain: rawFirebaseConfig.authDomain,
      projectId: rawFirebaseConfig.projectId,
      firestoreDatabaseId: rawFirebaseConfig.firestoreDatabaseId,
      storageBucket: rawFirebaseConfig.storageBucket,
      messagingSenderId: rawFirebaseConfig.messagingSenderId,
      appId: rawFirebaseConfig.appId,
    }
  : {
      apiKey: sanitizeEnvVal(env.VITE_FIREBASE_API_KEY) || rawFirebaseConfig.apiKey,
      authDomain: sanitizeEnvVal(env.VITE_FIREBASE_AUTH_DOMAIN) || rawFirebaseConfig.authDomain,
      projectId: sanitizeEnvVal(env.VITE_FIREBASE_PROJECT_ID) || rawFirebaseConfig.projectId,
      firestoreDatabaseId: safeEnvDbId || rawFirebaseConfig.firestoreDatabaseId,
      storageBucket:
        sanitizeEnvVal(env.VITE_FIREBASE_STORAGE_BUCKET) || rawFirebaseConfig.storageBucket,
      messagingSenderId:
        sanitizeEnvVal(env.VITE_FIREBASE_MESSAGING_SENDER_ID) ||
        rawFirebaseConfig.messagingSenderId,
      appId: sanitizeEnvVal(env.VITE_FIREBASE_APP_ID) || rawFirebaseConfig.appId,
    };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isFirebaseConfigured(): boolean {
  const key = firebaseConfig?.apiKey || '';
  const project = firebaseConfig?.projectId || '';
  return (
    Boolean(key) &&
    Boolean(project) &&
    !key.includes('YOUR_API_KEY') &&
    !project.includes('YOUR_PROJECT_ID')
  );
}

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;

if (isFirebaseConfigured()) {
  try {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    try {
      db =
        typeof window !== 'undefined'
          ? initializeFirestore(
              app,
              {
                experimentalForceLongPolling: true,
                ignoreUndefinedProperties: true,
              },
              firebaseConfig.firestoreDatabaseId || undefined
            )
          : firebaseConfig.firestoreDatabaseId
            ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
            : getFirestore(app);
    } catch {
      db = firebaseConfig.firestoreDatabaseId
        ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
        : getFirestore(app);
    }
    auth = getAuth(app);
  } catch (err) {
    console.warn('Firebase initialization failed, falling back to localStorage:', err);
    app = null;
    db = null;
    auth = null;
  }
}

export { app, auth, db, firebaseConfig };

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid ?? null,
      email: auth?.currentUser?.email ?? null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId ?? null,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<{ ok: boolean; reason?: string }> {
  if (!db) {
    return { ok: false, reason: 'Firebase keys not configured — using localStorage fallback.' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, reason: 'Browser offline — using localStorage fallback.' };
  }

  const probe = async () => {
    await getDocFromServer(doc(db!, 'test', 'connection'));
  };

  try {
    await probe();
    return { ok: true };
  } catch (firstErr) {
    const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
    if (firstMsg.includes('permission-denied') || firstMsg.includes('Missing or insufficient permissions')) {
      return { ok: true };
    }
    if (firstMsg.includes('the client is offline') && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      await new Promise((resolve) => setTimeout(resolve, 750));
      try {
        await probe();
        return { ok: true };
      } catch (retryErr) {
        const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
        if (
          retryMsg.includes('permission-denied') ||
          retryMsg.includes('Missing or insufficient permissions')
        ) {
          return { ok: true };
        }
        if (retryMsg.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
          return { ok: false, reason: 'Firestore client offline — using localStorage fallback.' };
        }
        return { ok: false, reason: retryMsg };
      }
    }
    if (firstMsg.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return { ok: false, reason: 'Firestore client offline — using localStorage fallback.' };
    }
    return { ok: false, reason: firstMsg };
  }
}
