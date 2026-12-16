import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  activateRegistrationId,
  clearSensitiveBrowserStorage,
  signInWithRegistrationId,
  signOutLifeSync,
  translateAuthError,
} from '../lib/authService';
import { AccessGrantDoc, RegistrationDoc } from '../types/auth';
import { getStoredUiLanguage } from '../utils/i18n';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  accessGrant: AccessGrantDoc | null;
  registration: RegistrationDoc | null;
  workspaceId: string | null;
  authNotice: string;
  clearAuthNotice: () => void;
  signInCustomer: (opts: {
    rawRegId: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<void>;
  activateCustomer: (opts: {
    rawRegId: string;
    password: string;
    rememberMe: boolean;
  }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accessGrant, setAccessGrant] = useState<AccessGrantDoc | null>(null);
  const [registration, setRegistration] = useState<RegistrationDoc | null>(null);
  const [authNotice, setAuthNotice] = useState('');
  const busyFlowRef = useRef(false);

  const clearAuthNotice = useCallback(() => setAuthNotice(''), []);

  const syncUserSession = useCallback(async (firebaseUser: User | null) => {
    const isEn = getStoredUiLanguage() === 'en';
    if (!firebaseUser) {
      clearSensitiveBrowserStorage();
      setUser(null);
      setIsAdmin(false);
      setAccessGrant(null);
      setRegistration(null);
      setAuthReady(true);
      return;
    }

    const uid = firebaseUser.uid;
    let adminFlag = false;
    try {
      const adminSnap = await getDoc(doc(db, 'lifesync_admin', uid));
      adminFlag = adminSnap.exists() && adminSnap.data()?.role === 'admin';
    } catch {
      adminFlag = false;
    }

    let grantData: AccessGrantDoc | null = null;
    try {
      const grantSnap = await getDoc(doc(db, 'lifesync_grants', uid));
      if (grantSnap.exists()) {
        grantData = grantSnap.data() as AccessGrantDoc;
      }
    } catch (err) {
      if (!adminFlag) {
        clearSensitiveBrowserStorage();
        await signOut(auth).catch(() => {});
        setUser(null);
        setIsAdmin(false);
        setAccessGrant(null);
        setRegistration(null);
        setAuthNotice(
          isEn
            ? 'Failed to verify account access. Please sign in again.'
            : 'Gagal memverifikasi izin akun. Silakan masuk kembali.'
        );
        setAuthReady(true);
        handleFirestoreError(err, OperationType.GET, `lifesync_grants/${uid}`);
      }
    }

    if (!adminFlag && (!grantData || grantData.status !== 'active')) {
      clearSensitiveBrowserStorage();
      await signOut(auth).catch(() => {});
      setUser(null);
      setIsAdmin(false);
      setAccessGrant(null);
      setRegistration(null);
      setAuthNotice(
        isEn
          ? 'Your Registration ID access is inactive or has been disabled.'
          : 'Akses ID Registrasi Anda belum aktif atau telah dinonaktifkan.'
      );
      setAuthReady(true);
      return;
    }

    let regData: RegistrationDoc | null = null;
    if (!adminFlag && grantData?.registrationId) {
      try {
        const regSnap = await getDoc(doc(db, 'lifesync_licenses', grantData.registrationId));
        if (regSnap.exists()) {
          regData = regSnap.data() as RegistrationDoc;
        }
      } catch {
        regData = null;
      }
    }

    setUser(firebaseUser);
    setIsAdmin(adminFlag);
    setAccessGrant(
      grantData || {
        ownerId: uid,
        registrationId: 'ADMIN',
        role: 'admin',
        plan: 'pro',
        status: 'active',
        workspaceId: uid,
      }
    );
    setRegistration(regData);
    setAuthReady(true);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (busyFlowRef.current) return;
      void syncUserSession(firebaseUser);
    });
    return unsubscribe;
  }, [syncUserSession]);

  // Real-time access revocation listener
  useEffect(() => {
    if (!authReady || !user || isAdmin) return;
    const uid = user.uid;
    const grantRef = doc(db, 'lifesync_grants', uid);
    const unsubscribe = onSnapshot(
      grantRef,
      (snap) => {
        if (busyFlowRef.current) return;
        const isEn = getStoredUiLanguage() === 'en';
        if (!snap.exists()) {
          clearSensitiveBrowserStorage();
          setAuthNotice(
            isEn ? 'Your Registration ID has been removed.' : 'ID Registrasi Anda telah dihapus.'
          );
          void signOut(auth);
          return;
        }
        const data = snap.data() as AccessGrantDoc;
        if (data.status !== 'active') {
          clearSensitiveBrowserStorage();
          setAuthNotice(
            isEn
              ? 'Your access was disabled or reset. If reset, please use "Create Password".'
              : 'Akses ID Anda dinonaktifkan atau direset. Jika baru direset, silakan buka tab "Buat Password".'
          );
          void signOut(auth);
          return;
        }
        setAccessGrant(data);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `lifesync_grants/${uid}`);
      }
    );
    return unsubscribe;
  }, [authReady, user, isAdmin]);

  const signInCustomer = useCallback(
    async (opts: {
      rawRegId: string;
      password: string;
      rememberMe: boolean;
    }) => {
      busyFlowRef.current = true;
      setAuthNotice('');
      try {
        await signInWithRegistrationId(opts);
        await syncUserSession(auth.currentUser);
      } catch (err) {
        const translated = translateAuthError(err);
        throw new Error(translated.message);
      } finally {
        busyFlowRef.current = false;
      }
    },
    [syncUserSession]
  );

  const activateCustomer = useCallback(
    async (opts: {
      rawRegId: string;
      password: string;
      rememberMe: boolean;
    }) => {
      busyFlowRef.current = true;
      setAuthNotice('');
      try {
        await activateRegistrationId(opts);
        await syncUserSession(auth.currentUser);
      } catch (err) {
        const translated = translateAuthError(err);
        throw new Error(translated.message);
      } finally {
        busyFlowRef.current = false;
      }
    },
    [syncUserSession]
  );

  const logout = useCallback(async () => {
    setAuthNotice('');
    await signOutLifeSync();
  }, []);

  const workspaceId = user ? accessGrant?.workspaceId || user.uid : null;

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        isAdmin,
        accessGrant,
        registration,
        workspaceId,
        authNotice,
        clearAuthNotice,
        signInCustomer,
        activateCustomer,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
