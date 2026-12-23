import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  UserCredential,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, FIREBASE_PROJECT_ID, handleFirestoreError, OperationType } from './firebase';
import { ALL_DOMAIN_COLLECTIONS } from './workspaceSync';
import {
  AccessGrantDoc,
  LoginHistoryItem,
  RegistrationDoc,
} from '../types/auth';
import { AppLanguage, getStoredUiLanguage } from '../utils/i18n';

const LOGIN_HISTORY_KEY = 'lifesync_login_history_v2';
const SAFE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const LICENSES_COL = 'lifesync_licenses';
const GRANTS_COL = 'lifesync_grants';
const ADMIN_COL = 'lifesync_admin';
const ADMIN_CONFIG_COL = 'adminConfig';
const ADMIN_CONFIG_DOC_ID = 'lifesync_config';

const MAX_ACTIVATION_VERSION_PROBE = 20;
const MAX_SIGNIN_DEFAULT_PROBE = 5;
const MAX_SIGNIN_EXTENDED_PROBE = 15;

export function normalizeRegistrationId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^A-Z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isValidRegistrationIdFormat(regId: string): boolean {
  return /^[A-Z0-9][A-Z0-9-]{2,62}[A-Z0-9]$/.test(regId);
}

export function generateRandomRegistrationId(prefix = 'LS'): string {
  const cleanPrefix = normalizeRegistrationId(prefix) || 'LS';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => SAFE_ALPHABET[b % SAFE_ALPHABET.length]);
  return `${cleanPrefix}-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function deriveAccountEmail(regId: string, resetVersion = 0): Promise<string> {
  const seed =
    resetVersion > 0
      ? `lifesync:${FIREBASE_PROJECT_ID}:${regId}:r${resetVersion}`
      : `lifesync:${FIREBASE_PROJECT_ID}:${regId}`;
  const hex = await sha256Hex(seed);
  return `ls.${hex.slice(0, 36)}@users.lifesync.local`;
}

export function clearSensitiveBrowserStorage(): void {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        key === 'lifesync_data_v1' ||
        key === 'dailyhub_data_v1' ||
        key === 'dailys_data_v1' ||
        key === 'dailyst_data_v1' ||
        key.startsWith('lifesync_ws_cache_') ||
        key.startsWith('dailyhub_ws_cache_') ||
        key.startsWith('dailys_ws_cache_') ||
        key.startsWith('dailyst_ws_cache_') ||
        key.startsWith('lifesync_admin_bootstrapped_') ||
        key.startsWith('dailyhub_admin_bootstrapped_') ||
        key.startsWith('dailys_admin_bootstrapped_') ||
        key.startsWith('dailyst_admin_bootstrapped_')
      ) {
        toRemove.push(key);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

export function getLoginHistory(): LoginHistoryItem[] {
  try {
    const raw = localStorage.getItem(LOGIN_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is LoginHistoryItem =>
          Boolean(item) &&
          typeof item.registrationId === 'string' &&
          isValidRegistrationIdFormat(item.registrationId)
      )
      .map((item) => ({
        registrationId: item.registrationId,
        resetVersion: typeof item.resetVersion === 'number' ? item.resetVersion : 0,
        lastLoginAt: typeof item.lastLoginAt === 'string' ? item.lastLoginAt : '',
      }))
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function saveLoginHistoryEntry(entry: LoginHistoryItem): LoginHistoryItem[] {
  const cleanEntry: LoginHistoryItem = {
    registrationId: entry.registrationId,
    resetVersion: entry.resetVersion,
    lastLoginAt: entry.lastLoginAt,
  };
  const current = getLoginHistory().filter((x) => x.registrationId !== cleanEntry.registrationId);
  const next = [cleanEntry, ...current].slice(0, 6);
  try {
    localStorage.setItem(LOGIN_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function removeLoginHistoryEntry(regId: string): LoginHistoryItem[] {
  const next = getLoginHistory().filter((x) => x.registrationId !== regId);
  try {
    localStorage.setItem(LOGIN_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export interface AuthErrorResult {
  message: string;
}

export function translateAuthError(error: unknown, lang: AppLanguage = getStoredUiLanguage()): AuthErrorResult {
  const isEn = lang === 'en';
  const code =
    typeof error === 'object' && error && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error);

  if (msg === 'NEEDS_PASSWORD_RESET_ACTIVATION') {
    return {
      message: isEn
        ? 'Your password was reset. Please open the "Create Password" tab to set your password.'
        : 'Password untuk ID ini baru saja direset. Silakan buka tab "Buat Password" untuk mengatur password Anda.',
    };
  }
  if (msg === 'ACCOUNT_REVOKED') {
    return {
      message: isEn
        ? 'Your Registration ID access is currently disabled. Please contact Customer Service.'
        : 'Akses ID Registrasi Anda sedang dinonaktifkan. Silakan hubungi Layanan Pelanggan (CS).',
    };
  }
  if (msg === 'INVALID_CREDENTIALS') {
    return {
      message: isEn
        ? 'Invalid Registration ID or password. Check your details or contact Customer Service if you forgot your password.'
        : 'ID Registrasi atau password tidak sesuai. Periksa kembali atau hubungi CS jika lupa password.',
    };
  }
  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return {
      message: isEn
        ? 'Authentication service is currently unavailable. Please contact Customer Service.'
        : 'Layanan masuk sedang tidak tersedia sementara. Silakan hubungi Layanan Pelanggan (CS).',
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      message: isEn
        ? 'This ID already has a password. Please sign in on the "Sign In" tab or contact Customer Service for a reset.'
        : 'ID ini sudah memiliki password. Silakan masuk di tab "Masuk", atau hubungi CS jika ingin reset password.',
    };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return {
      message: isEn
        ? 'Invalid Registration ID or password. Check your details or contact Customer Service if you forgot your password.'
        : 'ID Registrasi atau password tidak sesuai. Periksa kembali atau hubungi CS jika lupa password.',
    };
  }
  if (code === 'auth/weak-password') {
    return {
      message: isEn
        ? 'Password is too weak. Use at least 8 characters with letters and numbers.'
        : 'Password terlalu lemah. Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.',
    };
  }
  if (code === 'auth/too-many-requests') {
    return {
      message: isEn
        ? 'Too many attempts. Please wait a few minutes and try again.'
        : 'Terlalu banyak percobaan masuk. Tunggu beberapa menit lalu coba kembali.',
    };
  }
  if (msg.includes('Missing or insufficient permissions') || code === 'permission-denied') {
    return {
      message: isEn
        ? 'Registration ID is invalid, not yet active, or access has been disabled.'
        : 'ID Registrasi tidak valid, belum diizinkan, atau akses Anda telah dinonaktifkan.',
    };
  }
  return {
    message: msg || (isEn ? 'Authentication error occurred.' : 'Terjadi kesalahan saat memproses akses.'),
  };
}

export async function signInWithRegistrationId(opts: {
  rawRegId: string;
  password: string;
  rememberMe: boolean;
}): Promise<{ grant: AccessGrantDoc; registration: RegistrationDoc | null; isAdmin: boolean }> {
  const regId = normalizeRegistrationId(opts.rawRegId);
  const lang = getStoredUiLanguage();
  const isEn = lang === 'en';

  if (!isValidRegistrationIdFormat(regId)) {
    throw new Error(
      isEn
        ? 'Invalid Registration ID format (4–64 uppercase letters, numbers, or hyphens).'
        : 'Format ID Registrasi tidak valid (4–64 karakter huruf kapital, angka, atau tanda hubung).'
    );
  }
  if (!opts.password || opts.password.length < 8) {
    throw new Error(isEn ? 'Password must be at least 8 characters.' : 'Password minimal 8 karakter.');
  }

  await setPersistence(auth, opts.rememberMe ? browserLocalPersistence : browserSessionPersistence);

  const historyItem = getLoginHistory().find((h) => h.registrationId === regId);
  const queue: number[] = [];
  const seen = new Set<number>();
  const enqueue = (v: number) => {
    if (v >= 0 && !seen.has(v)) {
      seen.add(v);
      queue.push(v);
    }
  };

  if (historyItem && typeof historyItem.resetVersion === 'number' && historyItem.resetVersion >= 0) {
    enqueue(historyItem.resetVersion);
  }
  for (let v = 0; v <= MAX_SIGNIN_DEFAULT_PROBE; v++) {
    enqueue(v);
  }

  let lastError: unknown = null;
  let sawRevokedGrant = false;

  for (let idx = 0; idx < queue.length; idx++) {
    const ver = queue[idx];
    let cred: UserCredential;
    try {
      const email = await deriveAccountEmail(regId, ver);
      cred = await signInWithEmailAndPassword(auth, email, opts.password);
    } catch (err) {
      lastError = err;
      const code =
        typeof err === 'object' && err && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/too-many-requests') {
        throw err;
      }
      continue;
    }

    const signedUid = cred.user.uid;

    let isAdminUser = false;
    try {
      const adminSnap = await getDoc(doc(db, ADMIN_COL, signedUid));
      isAdminUser = adminSnap.exists() && adminSnap.data()?.role === 'admin';
    } catch {
      isAdminUser = false;
    }

    let grantSnap;
    try {
      grantSnap = await getDoc(doc(db, GRANTS_COL, signedUid));
    } catch (err) {
      await signOut(auth).catch(() => {});
      handleFirestoreError(err, OperationType.GET, `${GRANTS_COL}/${signedUid}`);
    }

    const grant = grantSnap.exists() ? (grantSnap.data() as AccessGrantDoc) : null;

    if (grant && grant.status === 'active') {
      let regData: RegistrationDoc | null = null;
      if (!isAdminUser) {
        try {
          const regSnap = await getDoc(doc(db, LICENSES_COL, regId));
          if (regSnap.exists()) {
            regData = regSnap.data() as RegistrationDoc;
          }
        } catch {
          regData = null;
        }

        if (regData && regData.status === 'pending') {
          await signOut(auth).catch(() => {});
          throw new Error('NEEDS_PASSWORD_RESET_ACTIVATION');
        }
        if (regData && regData.status !== 'active') {
          await signOut(auth).catch(() => {});
          throw new Error('ACCOUNT_REVOKED');
        }
      }

      if (opts.rememberMe) {
        saveLoginHistoryEntry({
          registrationId: regId,
          resetVersion: regData?.resetVersion ?? ver,
          lastLoginAt: new Date().toISOString(),
        });
      } else {
        removeLoginHistoryEntry(regId);
      }

      return { grant, registration: regData, isAdmin: isAdminUser };
    }

    // Authenticated against an older/revoked resetVersion (including when reusing the same password!).
    sawRevokedGrant = true;
    try {
      const regSnap = await getDoc(doc(db, LICENSES_COL, regId));
      if (regSnap.exists()) {
        const regData = regSnap.data() as RegistrationDoc;
        if (regData.status === 'pending') {
          await signOut(auth).catch(() => {});
          throw new Error('NEEDS_PASSWORD_RESET_ACTIVATION');
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'NEEDS_PASSWORD_RESET_ACTIVATION') {
        throw err;
      }
    }

    await signOut(auth).catch(() => {});

    // Extend probe range if an older credential matched, so multi-reset same-password logins succeed cleanly
    for (let v = 0; v <= MAX_SIGNIN_EXTENDED_PROBE; v++) {
      enqueue(v);
    }
  }

  if (sawRevokedGrant) {
    throw new Error('ACCOUNT_REVOKED');
  }
  throw lastError || new Error('INVALID_CREDENTIALS');
}

export async function activateRegistrationId(opts: {
  rawRegId: string;
  password: string;
  rememberMe: boolean;
}): Promise<{ grant: AccessGrantDoc; registration: RegistrationDoc }> {
  const regId = normalizeRegistrationId(opts.rawRegId);
  const lang = getStoredUiLanguage();
  const isEn = lang === 'en';

  if (!isValidRegistrationIdFormat(regId)) {
    throw new Error(
      isEn
        ? 'Invalid Registration ID format (4–64 uppercase letters, numbers, or hyphens).'
        : 'Format ID Registrasi tidak valid (4–64 karakter huruf kapital, angka, atau tanda hubung).'
    );
  }
  if (!opts.password || opts.password.length < 8 || opts.password.length > 128) {
    throw new Error(
      isEn ? 'Password must be 8 to 128 characters.' : 'Password harus terdiri dari 8 hingga 128 karakter.'
    );
  }

  await setPersistence(auth, opts.rememberMe ? browserLocalPersistence : browserSessionPersistence);

  const cleanupTempUser = async (targetCred: UserCredential | null) => {
    if (!targetCred) return;
    try {
      await deleteUser(targetCred.user);
    } catch {
      await signOut(auth).catch(() => {});
    }
  };

  // Step 1: Automatically locate an available Auth slot to inspect the license document securely
  let probeCred: UserCredential | null = null;
  let probeVer = 0;

  for (let v = 0; v <= MAX_ACTIVATION_VERSION_PROBE; v++) {
    try {
      const email = await deriveAccountEmail(regId, v);
      probeCred = await createUserWithEmailAndPassword(auth, email, opts.password);
      probeVer = v;
      break;
    } catch (err) {
      const code =
        typeof err === 'object' && err && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/email-already-in-use') {
        continue;
      }
      throw err;
    }
  }

  if (!probeCred) {
    throw new Error(
      isEn
        ? 'This Registration ID already has an active password. Please use the "Sign In" tab or contact Customer Service.'
        : 'ID Registrasi ini sudah memiliki password. Silakan gunakan tab "Masuk" atau hubungi CS.'
    );
  }

  // Step 2: Inspect license status & exact active resetVersion
  let regSnap;
  try {
    regSnap = await getDoc(doc(db, LICENSES_COL, regId));
  } catch {
    await cleanupTempUser(probeCred);
    throw new Error(
      isEn
        ? 'Registration ID was not found, is already active, or has been disabled.'
        : 'ID Registrasi tidak ditemukan, sudah aktif, atau telah dinonaktifkan.'
    );
  }

  if (!regSnap.exists()) {
    await cleanupTempUser(probeCred);
    throw new Error(
      isEn
        ? 'Registration ID is not registered. Please use an official ID.'
        : 'ID Registrasi tidak terdaftar. Pastikan Anda menggunakan ID resmi.'
    );
  }

  const regData = regSnap.data() as RegistrationDoc;
  if (regData.status !== 'pending') {
    await cleanupTempUser(probeCred);
    throw new Error(
      regData.status === 'active'
        ? isEn
          ? 'This Registration ID is already active. Please use the "Sign In" tab.'
          : 'ID Registrasi ini sudah aktif. Gunakan tab "Masuk" untuk masuk.'
        : isEn
        ? 'This Registration ID has been disabled. Please contact Customer Service.'
        : 'ID Registrasi ini telah dinonaktifkan. Hubungi Layanan Pelanggan (CS).'
    );
  }

  // Step 3: Ensure the Auth user matches exact regData.resetVersion so future logins align seamlessly
  const expectedVer = typeof regData.resetVersion === 'number' ? regData.resetVersion : 0;
  let finalCred: UserCredential = probeCred;

  if (probeVer !== expectedVer) {
    await cleanupTempUser(probeCred);
    const exactEmail = await deriveAccountEmail(regId, expectedVer);
    try {
      finalCred = await createUserWithEmailAndPassword(auth, exactEmail, opts.password);
    } catch (err) {
      const code =
        typeof err === 'object' && err && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/email-already-in-use') {
        try {
          finalCred = await signInWithEmailAndPassword(auth, exactEmail, opts.password);
        } catch {
          throw new Error(
            isEn
              ? 'Activation slot needs a fresh reset. Please contact Customer Service.'
              : 'ID ini perlu direset ulang terlebih dahulu. Silakan hubungi CS untuk bantuan.'
          );
        }
      } else {
        throw err;
      }
    }
  }

  const uid = finalCred.user.uid;
  const targetWorkspaceId = regData.workspaceId || uid;
  const batch = writeBatch(db);
  batch.update(doc(db, LICENSES_COL, regId), {
    status: 'active',
    claimedByUid: uid,
    passwordSet: true,
    workspaceId: targetWorkspaceId,
    claimedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const grantPayload: AccessGrantDoc = {
    ownerId: uid,
    registrationId: regId,
    role: 'member',
    plan: 'pro',
    status: 'active',
    workspaceId: targetWorkspaceId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  batch.set(doc(db, GRANTS_COL, uid), grantPayload);

  try {
    await batch.commit();
  } catch (err) {
    await cleanupTempUser(finalCred);
    handleFirestoreError(err, OperationType.WRITE, `${LICENSES_COL}/${regId}`);
  }

  const activatedReg: RegistrationDoc = {
    ...regData,
    plan: 'pro',
    status: 'active',
    claimedByUid: uid,
    passwordSet: true,
    workspaceId: targetWorkspaceId,
  };

  if (opts.rememberMe) {
    saveLoginHistoryEntry({
      registrationId: regId,
      resetVersion: expectedVer,
      lastLoginAt: new Date().toISOString(),
    });
  } else {
    removeLoginHistoryEntry(regId);
  }

  return { grant: grantPayload, registration: activatedReg };
}

export async function signOutLifeSync(): Promise<void> {
  clearSensitiveBrowserStorage();
  await signOut(auth);
}

// ============================================================
// Admin License Management Operations
// ============================================================

export async function listAllRegistrations(): Promise<RegistrationDoc[]> {
  try {
    const q = query(collection(db, LICENSES_COL), orderBy('createdAt', 'desc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RegistrationDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, LICENSES_COL);
  }
}

export async function createBulkRegistrations(opts: {
  count: number;
  prefix?: string;
  buyerLabel?: string;
}): Promise<RegistrationDoc[]> {
  const count = Math.max(1, Math.min(50, Math.floor(opts.count || 1)));
  const label = (opts.buyerLabel || '').trim().slice(0, 80);
  const created: RegistrationDoc[] = [];
  const used = new Set<string>();

  const batch = writeBatch(db);
  for (let i = 0; i < count; i++) {
    let regId = generateRandomRegistrationId(opts.prefix || 'LS');
    while (used.has(regId)) {
      regId = generateRandomRegistrationId(opts.prefix || 'LS');
    }
    used.add(regId);

    const payload: RegistrationDoc = {
      registrationId: regId,
      plan: 'pro',
      status: 'pending',
      buyerLabel: count > 1 && label ? `${label} #${i + 1}`.slice(0, 80) : label,
      claimedByUid: '',
      passwordSet: false,
      workspaceId: '',
      resetVersion: 0,
      createdAt: serverTimestamp(),
      claimedAt: null,
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, LICENSES_COL, regId), payload);
    created.push(payload);
  }

  try {
    await batch.commit();
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, LICENSES_COL);
  }
}

export async function createCustomRegistration(opts: {
  rawId: string;
  buyerLabel?: string;
}): Promise<RegistrationDoc> {
  const regId = normalizeRegistrationId(opts.rawId);
  const isEn = getStoredUiLanguage() === 'en';
  if (!isValidRegistrationIdFormat(regId)) {
    throw new Error(
      isEn
        ? 'Registration ID must be 4–64 characters (uppercase A–Z, numbers 0–9, and hyphens).'
        : 'ID Registrasi harus 4–64 karakter (huruf kapital A–Z, angka 0–9, dan tanda hubung).'
    );
  }
  const ref = doc(db, LICENSES_COL, regId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error(
        isEn
          ? `Registration ID "${regId}" already exists. Use another ID.`
          : `ID Registrasi "${regId}" sudah ada. Gunakan ID lain.`
      );
    }
    const payload: RegistrationDoc = {
      registrationId: regId,
      plan: 'pro',
      status: 'pending',
      buyerLabel: (opts.buyerLabel || '').trim().slice(0, 80),
      claimedByUid: '',
      passwordSet: false,
      workspaceId: '',
      resetVersion: 0,
      createdAt: serverTimestamp(),
      claimedAt: null,
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return payload;
  } catch (err) {
    if (err instanceof Error && (err.message.includes('sudah ada') || err.message.includes('already exists'))) throw err;
    handleFirestoreError(err, OperationType.CREATE, `${LICENSES_COL}/${regId}`);
  }
}

export async function updateRegistrationBuyerLabel(
  registrationId: string,
  buyerLabel: string
): Promise<string> {
  const cleanLabel = buyerLabel.trim().slice(0, 80);
  try {
    await updateDoc(doc(db, LICENSES_COL, registrationId), {
      buyerLabel: cleanLabel,
      updatedAt: serverTimestamp(),
    });
    return cleanLabel;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${LICENSES_COL}/${registrationId}`);
  }
}

export async function toggleRegistrationStatus(reg: RegistrationDoc): Promise<'active' | 'revoked'> {
  const nextStatus: 'active' | 'revoked' = reg.status === 'revoked' ? 'active' : 'revoked';
  const batch = writeBatch(db);
  batch.update(doc(db, LICENSES_COL, reg.registrationId), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });

  if (reg.claimedByUid) {
    const grantRef = doc(db, GRANTS_COL, reg.claimedByUid);
    const grantSnap = await getDoc(grantRef).catch(() => null);
    if (grantSnap?.exists()) {
      batch.update(grantRef, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    return nextStatus;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${LICENSES_COL}/${reg.registrationId}`);
  }
}

export async function resetRegistrationPasswordInPlace(
  reg: RegistrationDoc
): Promise<{ registrationId: string; newResetVersion: number }> {
  const nextVersion = (reg.resetVersion || 0) + 1;
  const preservedWorkspaceId = reg.workspaceId || reg.claimedByUid || '';
  const batch = writeBatch(db);

  batch.update(doc(db, LICENSES_COL, reg.registrationId), {
    status: 'pending',
    claimedByUid: '',
    passwordSet: false,
    workspaceId: preservedWorkspaceId,
    resetVersion: nextVersion,
    claimedAt: null,
    updatedAt: serverTimestamp(),
  });

  if (reg.claimedByUid) {
    const grantRef = doc(db, GRANTS_COL, reg.claimedByUid);
    const grantSnap = await getDoc(grantRef).catch(() => null);
    if (grantSnap?.exists()) {
      batch.update(grantRef, {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    return { registrationId: reg.registrationId, newResetVersion: nextVersion };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${LICENSES_COL}/${reg.registrationId}`);
  }
}

export async function deleteRegistrationPermanently(reg: RegistrationDoc): Promise<void> {
  const adminUid = auth.currentUser?.uid || '';
  const workspaceIds = new Set<string>();
  const grantRefsToDelete = new Map<string, ReturnType<typeof doc>>();

  if (reg.workspaceId) workspaceIds.add(reg.workspaceId);
  if (reg.claimedByUid) {
    workspaceIds.add(reg.claimedByUid);
    const directGrantRef = doc(db, GRANTS_COL, reg.claimedByUid);
    grantRefsToDelete.set(directGrantRef.path, directGrantRef);
  }

  // Locate any historical/revoked grants linked to this Registration ID
  try {
    const grantSnap = await getDocs(
      query(collection(db, GRANTS_COL), where('registrationId', '==', reg.registrationId), limit(100))
    );
    grantSnap.docs.forEach((d) => {
      grantRefsToDelete.set(d.ref.path, d.ref);
      const data = d.data() as Partial<AccessGrantDoc>;
      if (data.workspaceId) workspaceIds.add(data.workspaceId);
      if (data.ownerId) workspaceIds.add(data.ownerId);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, GRANTS_COL);
  }

  // Delete all isolated workspace records & profile belonging to this Registration ID
  for (const wsId of workspaceIds) {
    if (!wsId || wsId === adminUid) continue;
    for (const colName of ALL_DOMAIN_COLLECTIONS) {
      while (true) {
        let snap;
        try {
          snap = await getDocs(
            query(
              collection(db, 'lifesync_workspaces', wsId, colName),
              where('ownerId', '==', wsId),
              limit(400)
            )
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, `lifesync_workspaces/${wsId}/${colName}`);
        }
        if (snap.empty) break;
        const delBatch = writeBatch(db);
        snap.docs.forEach((d) => delBatch.delete(d.ref));
        try {
          await delBatch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `lifesync_workspaces/${wsId}/${colName}`);
        }
        if (snap.docs.length < 400) break;
      }
    }

    try {
      await deleteDoc(doc(db, 'lifesync_workspaces', wsId, 'profile', 'settings'));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `lifesync_workspaces/${wsId}/profile/settings`);
    }
  }

  // Delete grants and the Registration ID document itself
  const finalBatch = writeBatch(db);
  grantRefsToDelete.forEach((ref) => finalBatch.delete(ref));
  finalBatch.delete(doc(db, LICENSES_COL, reg.registrationId));

  try {
    await finalBatch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${LICENSES_COL}/${reg.registrationId}`);
  }
}

// ============================================================
// Legacy Collection Cleanup Utility
// ============================================================

const LEGACY_ROOT_COLLECTIONS = ['registrations', 'accessGrants', 'admins', 'lifesync_system'];
const LEGACY_USER_SUBCOLLECTIONS = [
  'profile',
  'products',
  'stockHistory',
  'sales',
  'customers',
  'debtRecords',
  'suppliers',
  'purchases',
  'finance',
  'orders',
  'notes',
  'records',
];

async function deleteAllDocsInPath(pathSegments: string[], excludeDocId?: string): Promise<number> {
  let deleted = 0;
  try {
    const colRef = collection(db, pathSegments[0], ...pathSegments.slice(1));
    const snap = await getDocs(query(colRef, limit(400)));
    const docsToDelete = excludeDocId ? snap.docs.filter((d) => d.id !== excludeDocId) : snap.docs;
    if (docsToDelete.length === 0) return 0;
    const batch = writeBatch(db);
    docsToDelete.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += docsToDelete.length;
  } catch {
    return 0;
  }
  return deleted;
}

export async function cleanupLegacyCollections(): Promise<{
  deletedDocs: number;
  cleanedPaths: string[];
}> {
  let deletedDocs = 0;
  const cleanedPaths: string[] = [];

  for (const rootCol of LEGACY_ROOT_COLLECTIONS) {
    const count = await deleteAllDocsInPath([rootCol]);
    if (count > 0) {
      deletedDocs += count;
      cleanedPaths.push(rootCol);
    }
  }

  const oldAdminConfigCount = await deleteAllDocsInPath([ADMIN_CONFIG_COL], ADMIN_CONFIG_DOC_ID);
  if (oldAdminConfigCount > 0) {
    deletedDocs += oldAdminConfigCount;
    cleanedPaths.push(getStoredUiLanguage() === 'en' ? 'legacy configuration' : 'konfigurasi lama');
  }

  const uidsToCheck = new Set<string>();
  try {
    const usersSnap = await getDocs(query(collection(db, 'users'), limit(200)));
    usersSnap.docs.forEach((d) => uidsToCheck.add(d.id));
  } catch {
    // ignore
  }
  if (auth.currentUser?.uid) {
    uidsToCheck.add(auth.currentUser.uid);
  }

  for (const uid of uidsToCheck) {
    for (const sub of LEGACY_USER_SUBCOLLECTIONS) {
      const subCount = await deleteAllDocsInPath(['users', uid, sub]);
      if (subCount > 0) {
        deletedDocs += subCount;
        if (!cleanedPaths.includes(`users/${sub}`)) cleanedPaths.push(`users/${sub}`);
      }
    }
  }

  const usersRootCount = await deleteAllDocsInPath(['users']);
  if (usersRootCount > 0) {
    deletedDocs += usersRootCount;
    cleanedPaths.push('users');
  }

  return { deletedDocs, cleanedPaths };
}
