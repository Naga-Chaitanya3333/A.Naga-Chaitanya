import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AppLanguage,
  DonorProfile,
  HospitalProfile,
  ScreenRoute,
  UserPrivateContact,
  UserProfile,
} from '../types/models';
import { getDonorProfile, getHospitalByUid, getUserPrivateContact, getUserProfile } from '../services/firestoreService';

const BOOTSTRAP_ADMIN_EMAIL = 'akhilnag87@gmail.com';

export type DomainAuthStatus = 'checking' | 'authorized' | 'unauthorized' | 'unknown';

async function checkFirebaseDomainAuthorized(): Promise<DomainAuthStatus> {
  if (typeof window === 'undefined') return 'unknown';
  const host = window.location.hostname.toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1') {
    return 'authorized';
  }
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(firebaseConfig.apiKey)}`
    );
    if (!res.ok) return 'unknown';
    const data = (await res.json()) as { authorizedDomains?: unknown };
    if (!Array.isArray(data.authorizedDomains)) return 'unknown';
    const allowed = data.authorizedDomains.some((entry) => {
      if (typeof entry !== 'string') return false;
      const normalized = entry.toLowerCase().trim();
      return host === normalized || (normalized.startsWith('*.') && host.endsWith(normalized.slice(1)));
    });
    return allowed ? 'authorized' : 'unauthorized';
  } catch {
    return 'unknown';
  }
}

export function getRoleDashboardRoute(
  profile: UserProfile | null,
  hospitalProfile: HospitalProfile | null,
  isAdmin: boolean
): ScreenRoute {
  if (isAdmin) return 'admin-dashboard';
  if (profile?.role === 'donor') return 'donor-dashboard';
  if (profile?.role === 'hospital') {
    return hospitalProfile?.verificationStatus === 'verified' ? 'hospital-dashboard' : 'hospital-verification';
  }
  if (profile?.role === 'patient') return 'patient-dashboard';
  return 'dashboard';
}

interface AuthContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  profileLoading: boolean;
  profile: UserProfile | null;
  privateContact: UserPrivateContact | null;
  donorProfile: DonorProfile | null;
  hospitalProfile: HospitalProfile | null;
  isAdmin: boolean;
  domainAuthStatus: DomainAuthStatus;
  recheckAuthDomain: () => Promise<DomainAuthStatus>;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  signInWithGoogle: () => Promise<User>;
  signInWithEmail: (email: string, password: string) => Promise<User>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<User>;
  resendVerificationEmail: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  reloadAuthUser: () => Promise<boolean>;
  signOut: () => Promise<void>;
  refreshUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateContact, setPrivateContact] = useState<UserPrivateContact | null>(null);
  const [donorProfile, setDonorProfile] = useState<DonorProfile | null>(null);
  const [hospitalProfile, setHospitalProfile] = useState<HospitalProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [domainAuthStatus, setDomainAuthStatus] = useState<DomainAuthStatus>('checking');
  const [language, setLanguage] = useState<AppLanguage>('en');

  const recheckAuthDomain = useCallback(async (): Promise<DomainAuthStatus> => {
    setDomainAuthStatus('checking');
    const status = await checkFirebaseDomainAuthorized();
    setDomainAuthStatus(status);
    return status;
  }, []);

  useEffect(() => {
    let active = true;
    void checkFirebaseDomainAuthorized().then((status) => {
      if (active) setDomainAuthStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadUserRecords = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      setPrivateContact(null);
      setDonorProfile(null);
      setHospitalProfile(null);
      setIsAdmin(false);
      return;
    }

    try {
      const [uProf, uContact, dProf, hProf] = await Promise.all([
        getUserProfile(user.uid).catch(() => null),
        getUserPrivateContact(user.uid).catch(() => null),
        getDonorProfile(user.uid).catch(() => null),
        getHospitalByUid(user.uid).catch(() => null),
      ]);

      setProfile(uProf);
      setPrivateContact(uContact);
      setDonorProfile(dProf);
      setHospitalProfile(hProf);
      if (uProf?.preferredLanguage) {
        setLanguage(uProf.preferredLanguage);
      }

      // Check Super Admin authorization via verified bootstrap email or /admins/{uid}
      let adminVerified =
        Boolean(user.emailVerified) &&
        (user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

      if (!adminVerified && user.emailVerified) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', user.uid));
          adminVerified = adminDoc.exists();
        } catch {
          adminVerified = false;
        }
      }
      setIsAdmin(adminVerified);
    } catch {
      // Handled gracefully
    }
  }, []);

  useEffect(() => {
    void getRedirectResult(auth).catch(() => null);
    const unsub = onAuthStateChanged(auth, async (user) => {
      setProfileLoading(true);
      setFirebaseUser(user);
      await loadUserRecords(user);
      setProfileLoading(false);
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserRecords]);

  const signInWithGoogle = async (): Promise<User> => {
    // Abort synchronously before window.open() if the current hostname is not authorized in Firebase Console
    if (domainAuthStatus === 'unauthorized') {
      const err = new Error('auth/unauthorized-domain') as Error & { code: string };
      err.code = 'auth/unauthorized-domain';
      throw err;
    }
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  };

  const signInWithEmail = async (email: string, password: string): Promise<User> => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    return cred.user;
  };

  const registerWithEmail = async (
    email: string,
    password: string,
    displayName: string
  ): Promise<User> => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const trimmedName = displayName.trim();
    if (trimmedName) {
      await updateProfile(cred.user, { displayName: trimmedName });
    }
    await sendEmailVerification(cred.user);
    return cred.user;
  };

  const resendVerificationEmail = async (): Promise<void> => {
    if (!auth.currentUser) {
      throw new Error('No signed-in user found.');
    }
    await sendEmailVerification(auth.currentUser);
  };

  const sendPasswordReset = async (email: string): Promise<void> => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const reloadAuthUser = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    await current.getIdToken(true);
    setFirebaseUser(auth.currentUser);
    await loadUserRecords(auth.currentUser);
    return Boolean(auth.currentUser?.emailVerified);
  }, [loadUserRecords]);

  const signOut = async () => {
    await fbSignOut(auth);
  };

  const refreshUserData = useCallback(async () => {
    setProfileLoading(true);
    await loadUserRecords(auth.currentUser);
    setProfileLoading(false);
  }, [loadUserRecords]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        authReady,
        profileLoading,
        profile,
        privateContact,
        donorProfile,
        hospitalProfile,
        isAdmin,
        domainAuthStatus,
        recheckAuthDomain,
        language,
        setLanguage,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        sendPasswordReset,
        reloadAuthUser,
        signOut,
        refreshUserData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
