import {initializeApp} from 'firebase/app';
import {getAuth} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';

// Firebase configuration for Sri Thallam Krishnaiah Kirana & General Store (tk-kirana-store)
const firebaseConfig = {
  apiKey: 'AIzaSyA8RySA_kgJf99p0KyDK6sZ0SFjZntDrsc',
  authDomain: 'tk-kirana-store.firebaseapp.com',
  projectId: 'tk-kirana-store',
  storageBucket: 'tk-kirana-store.firebasestorage.app',
  messagingSenderId: '28526606111',
  appId: '1:28526606111:web:25e084bbcac39dc014222a',
};

export const app = initializeApp(firebaseConfig);

// Enable auto-detected long polling so Firestore connects reliably inside mobile browsers & iframes
let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(app, {
    experimentalAutoDetectLongPolling: true,
  });
} catch {
  firestoreInstance = getFirestore(app);
}

export const db = firestoreInstance;
export const auth = getAuth(app);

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

export function formatFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = formatFirestoreError(error, operationType, path);
  console.warn('Firestore Operation Error:', errInfo);
  throw new Error(JSON.stringify(errInfo));
}

export type ConnectionCheckResult =
  | {ok: true}
  | {ok: false; reason: 'offline' | 'permission' | 'unknown'; detail: string};

/**
 * Checks whether Cloud Firestore is reachable for `tk-kirana-store`
 * without triggering an unhandled error if Firestore is not yet enabled or offline.
 */
export async function checkFirestoreConnection(): Promise<ConnectionCheckResult> {
  try {
    await getDocFromServer(doc(db, 'storeSettings', 'admin'));
    return {ok: true};
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('permission-denied') || msg.includes('PERMISSION_DENIED')) {
      return {ok: false, reason: 'permission', detail: msg};
    }
    if (
      msg.includes('client is offline') ||
      msg.includes('unavailable') ||
      msg.includes('Could not reach Cloud Firestore')
    ) {
      return {ok: false, reason: 'offline', detail: msg};
    }
    return {ok: false, reason: 'unknown', detail: msg};
  }
}
