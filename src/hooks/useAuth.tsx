import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';
import { AppLanguage, DonorProfile, HospitalProfile, UserPrivateContact, UserProfile } from '../types/models';
import { getDonorProfile, getHospitalByUid, getUserPrivateContact, getUserProfile } from '../services/firestoreService';

const BOOTSTRAP_ADMIN_EMAIL = 'akhilnag87@gmail.com';

interface AuthContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  profile: UserProfile | null;
  privateContact: UserPrivateContact | null;
  donorProfile: DonorProfile | null;
  hospitalProfile: HospitalProfile | null;
  isAdmin: boolean;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateContact, setPrivateContact] = useState<UserPrivateContact | null>(null);
  const [donorProfile, setDonorProfile] = useState<DonorProfile | null>(null);
  const [hospitalProfile, setHospitalProfile] = useState<HospitalProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [language, setLanguage] = useState<AppLanguage>('en');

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
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      await loadUserRecords(user);
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserRecords]);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signOut = async () => {
    await fbSignOut(auth);
  };

  const refreshUserData = useCallback(async () => {
    await loadUserRecords(auth.currentUser);
  }, [loadUserRecords]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        authReady,
        profile,
        privateContact,
        donorProfile,
        hospitalProfile,
        isAdmin,
        language,
        setLanguage,
        signInWithGoogle,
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
