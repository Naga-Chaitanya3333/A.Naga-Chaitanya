import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  HeartHandshake,
  Droplet,
  Building2,
  ArrowRight,
  AlertCircle,
  Mail,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  LogOut,
} from 'lucide-react';
import { getRoleDashboardRoute, useAuth } from '../hooks/useAuth';
import { BLOOD_GROUPS, BloodGroup, ScreenRoute, UserRole } from '../types/models';
import { INDIA_REGIONS } from '../data/indiaGeography';
import { saveUserRegistration, updateUserRole } from '../services/firestoreService';

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  const combined = `${code} ${msg}`;
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  if (combined.includes('auth/popup-blocked')) {
    return 'Google sign-in popup was blocked by your browser (which can open an about:blank tab). Allow popups for this site or sign in with Email & Password.';
  }
  if (combined.includes('auth/popup-closed-by-user') || combined.includes('auth/cancelled-popup-request')) {
    return 'Google sign-in window was closed before finishing. Please try again without closing the window.';
  }
  if (combined.includes('auth/unauthorized-domain')) {
    return `Domain "${host}" is not allowlisted in Firebase Authentication. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (combined.includes('auth/email-already-in-use')) {
    return 'An account with this email address already exists. Please sign in instead or reset your password.';
  }
  if (combined.includes('auth/account-exists-with-different-credential')) {
    return 'This email is already registered with another sign-in method. Sign in using your original sign-in method.';
  }
  if (
    combined.includes('auth/invalid-credential') ||
    combined.includes('auth/wrong-password') ||
    combined.includes('auth/user-not-found') ||
    combined.includes('INVALID_LOGIN_CREDENTIALS')
  ) {
    return 'Incorrect email or password. Please verify your credentials and try again.';
  }
  if (combined.includes('auth/weak-password')) {
    return 'Password is too weak. Use at least 8 characters with letters and numbers.';
  }
  if (combined.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (combined.includes('auth/too-many-requests')) {
    return 'Too many attempts detected. Please wait a few minutes or reset your password before trying again.';
  }
  if (combined.includes('auth/operation-not-allowed') || combined.includes('PASSWORD_LOGIN_DISABLED')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console for this project. Use "Continue with Google" below or enable Email/Password under Firebase Console → Authentication → Sign-in method.';
  }
  if (combined.includes('auth/network-request-failed')) {
    return 'Network error while reaching Firebase Authentication. Check your internet connection and try again.';
  }
  return msg || 'Authentication could not be completed. Please try again.';
}

const EmailVerificationPanel: React.FC<{
  email: string;
  onResend: () => Promise<void>;
  onCheckStatus: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
}> = ({ email, onResend, onCheckStatus, onSignOut }) => {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleResend = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await onResend();
      setNotice(`Verification link sent to ${email}. Check your inbox and spam folder.`);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheck = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const verified = await onCheckStatus();
      if (!verified) {
        setNotice('Email is not verified yet. Open the link in your inbox, then click Refresh Status.');
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-amber-700/60 bg-amber-950/30 p-5 space-y-4">
      <div className="flex items-start gap-3">
        <Mail className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-white">Verify Your Email Address</h2>
          <p className="text-xs text-amber-200/90 leading-relaxed">
            A verified email is required before accessing donor discovery, emergency requests, or hospital workflows.
            We sent a verification link to <strong className="text-white">{email}</strong>.
          </p>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/40 p-2.5 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-2.5 text-xs text-red-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={handleCheck}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          I&apos;ve Verified — Continue
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleResend}
          className="rounded-lg border border-slate-700 bg-[#080B18] px-3.5 py-2 text-xs font-medium text-white hover:border-[#8B5CF6] disabled:opacity-50"
        >
          Resend Verification Email
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void onSignOut()}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 px-3 py-2 text-xs text-[#94A3B8] hover:text-white"
        >
          <LogOut className="w-3.5 h-3.5" />
          Switch Account
        </button>
      </div>
    </div>
  );
};

const UnauthorizedDomainBanner: React.FC<{
  checking: boolean;
  onRecheck: () => Promise<unknown>;
}> = ({ checking, onRecheck }) => {
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  return (
    <div className="rounded-xl border border-amber-700/70 bg-amber-950/40 p-3.5 text-xs text-amber-100 space-y-2">
      <div className="flex items-start gap-2">
        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-white">
            Google Sign-In domain authorization pending
          </p>
          <p className="text-amber-200/90 leading-relaxed">
            To prevent a blank popup window, add <strong className="text-white font-mono-tabular">{host}</strong> in{' '}
            <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>, then click Re-check.
          </p>
        </div>
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          disabled={checking}
          onClick={() => void onRecheck()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-600/60 bg-amber-900/40 hover:bg-amber-900/70 px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking...' : 'Re-check Domain'}
        </button>
      </div>
    </div>
  );
};

export const LoginScreen: React.FC<{ onNavigate: (route: ScreenRoute) => void }> = ({ onNavigate }) => {
  const {
    firebaseUser,
    authReady,
    profileLoading,
    profile,
    hospitalProfile,
    isAdmin,
    domainAuthStatus,
    recheckAuthDomain,
    signInWithGoogle,
    signInWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    reloadAuthUser,
    signOut,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!authReady || profileLoading) return;
    if (firebaseUser && firebaseUser.emailVerified) {
      if (profile) {
        onNavigate(getRoleDashboardRoute(profile, hospitalProfile, isAdmin));
      } else {
        onNavigate('register');
      }
    }
  }, [authReady, profileLoading, firebaseUser, profile, hospitalProfile, isAdmin, onNavigate]);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!email.trim()) {
      setError('Enter your email address above first to receive a password reset link.');
      return;
    }
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await sendPasswordReset(email);
      setNotice(`Password reset link sent to ${email.trim()} if an email account exists.`);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080B18] text-[#F8FAFC] flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-[#11182B] p-6 md:p-8 space-y-6">
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onNavigate('welcome')}
            className="text-xs text-[#94A3B8] hover:text-white"
          >
            ← Back to Welcome
          </button>
          <h1 className="font-display text-2xl font-bold text-white">Sign in to LIFE LINK AI</h1>
          <p className="text-sm text-[#94A3B8]">
            Verified authentication protects donor privacy, patient requests, and hospital coordination.
          </p>
        </div>

        {firebaseUser && !firebaseUser.emailVerified ? (
          <EmailVerificationPanel
            email={firebaseUser.email || ''}
            onResend={resendVerificationEmail}
            onCheckStatus={reloadAuthUser}
            onSignOut={signOut}
          />
        ) : (
          <>
            {domainAuthStatus === 'unauthorized' && (
              <UnauthorizedDomainBanner
                checking={false}
                onRecheck={recheckAuthDomain}
              />
            )}

            {error && (
              <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/40 p-3 text-xs text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading || domainAuthStatus === 'checking'}
              className="w-full rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-semibold py-3 px-4 text-sm transition-colors flex items-center justify-center gap-2 min-h-[46px] disabled:opacity-50"
            >
              {loading ? 'Authenticating...' : domainAuthStatus === 'checking' ? 'Preparing Sign-In...' : 'Continue with Google'}
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-800" />
              <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-slate-500">
                Or sign in with email
              </span>
              <div className="flex-grow border-t border-slate-800" />
            </div>

            <form onSubmit={handleEmailLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs text-[#94A3B8]">Password</label>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handlePasswordReset}
                    className="text-[11px] text-[#8B5CF6] hover:text-purple-300"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 pr-10 text-sm text-white"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-white p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] hover:border-[#8B5CF6] text-white font-semibold py-2.5 px-4 text-sm transition-colors disabled:opacity-50"
              >
                {loading ? 'Signing in...' : 'Sign In with Email'}
              </button>
            </form>
          </>
        )}

        <div className="pt-4 border-t border-slate-800 text-xs text-[#94A3B8] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span>New to LIFE LINK AI?</span>
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="font-semibold text-[#8B5CF6] hover:text-purple-300"
            >
              Create Account / Register →
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Super Admin access is granted exclusively to authorized verified accounts — never via public sign-up.
          </p>
        </div>
      </div>
    </div>
  );
};

export const RegistrationScreen: React.FC<{ onNavigate: (route: ScreenRoute) => void }> = ({ onNavigate }) => {
  const {
    firebaseUser,
    authReady,
    profileLoading,
    profile,
    privateContact,
    hospitalProfile,
    isAdmin,
    domainAuthStatus,
    recheckAuthDomain,
    signInWithGoogle,
    registerWithEmail,
    resendVerificationEmail,
    reloadAuthUser,
    signOut,
    refreshUserData,
  } = useAuth();

  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [displayName, setDisplayName] = useState(profile?.displayName || firebaseUser?.displayName || '');
  const [role, setRole] = useState<Exclude<UserRole, 'super_admin'>>(
    profile?.role && profile.role !== 'super_admin' ? profile.role : 'patient'
  );
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | 'Unknown'>(profile?.bloodGroup || 'Unknown');
  const [stateName, setStateName] = useState(profile?.state || 'Andhra Pradesh');
  const [district, setDistrict] = useState(profile?.district || 'NTR');
  const [city, setCity] = useState(profile?.city || 'Vijayawada');
  const [pincode, setPincode] = useState(profile?.pincode || '');
  const [phone, setPhone] = useState(privateContact?.phone || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (firebaseUser && !displayName) {
      setDisplayName(firebaseUser.displayName || '');
    }
  }, [firebaseUser, displayName]);

  useEffect(() => {
    if (profile) {
      setDisplayName((prev) => prev || profile.displayName);
      if (profile.role !== 'super_admin') setRole(profile.role);
      if (profile.bloodGroup) setBloodGroup(profile.bloodGroup);
      setStateName(profile.state);
      setDistrict(profile.district);
      setCity(profile.city);
      setPincode(profile.pincode || '');
    }
  }, [profile]);

  useEffect(() => {
    if (privateContact?.phone) {
      setPhone((prev) => prev || privateContact.phone);
    }
  }, [privateContact]);

  const handleStateChange = (newState: string) => {
    setStateName(newState);
    const region = INDIA_REGIONS.find((r) => r.name === newState);
    if (region && region.majorCities[0]) {
      setCity(region.majorCities[0].city);
      setDistrict(region.majorCities[0].district);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCreateEmailAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (displayName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!authEmail.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (authPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (authPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setAuthLoading(true);
    try {
      await registerWithEmail(authEmail, authPassword, displayName);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setError('Please sign in or create an account first.');
      return;
    }
    if (!firebaseUser.emailVerified) {
      setError('Please verify your email address before saving your profile.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await saveUserRegistration({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName,
        role: isAdmin ? 'super_admin' : role,
        bloodGroup,
        state: stateName,
        district,
        city,
        pincode,
        phone,
        isNewUser: !profile,
      });
      await refreshUserData();
      if (isAdmin) onNavigate('admin-dashboard');
      else if (role === 'donor') onNavigate('donor-dashboard');
      else if (role === 'hospital') onNavigate('hospital-verification');
      else onNavigate('patient-dashboard');
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unable to save registration.';
      try {
        const parsed = JSON.parse(raw) as { error?: string; path?: string; operationType?: string };
        if (parsed.error && parsed.path) {
          setError(
            parsed.error.includes('Missing or insufficient permissions')
              ? `Firestore denied ${parsed.operationType || 'write'} access at ${parsed.path}. Confirm your email is verified and the updated Firestore security rules are published.`
              : parsed.error
          );
          return;
        }
      } catch {
        // Not JSON; show message verbatim
      }
      setError(raw);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080B18] text-[#F8FAFC] py-10 px-4">
      <div className="max-w-2xl mx-auto rounded-2xl border border-slate-800 bg-[#11182B] p-6 md:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => onNavigate('welcome')}
              className="text-xs text-[#94A3B8] hover:text-white mb-2 block"
            >
              ← Back to Welcome
            </button>
            <h1 className="font-display text-2xl font-bold text-white">
              {firebaseUser ? 'Complete Registration' : 'Create Your LIFE LINK AI Account'}
            </h1>
            <p className="text-sm text-[#94A3B8] mt-1">
              India-wide profile · Private phone numbers are isolated from public donor listings.
            </p>
          </div>
          {firebaseUser && profile && firebaseUser.emailVerified && (
            <button
              type="button"
              onClick={() => onNavigate(getRoleDashboardRoute(profile, hospitalProfile, isAdmin))}
              className="rounded-lg border border-slate-700 bg-[#080B18] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#8B5CF6]"
            >
              Open Dashboard →
            </button>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {error.includes('already exists') && (
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="shrink-0 underline font-semibold text-white"
              >
                Sign In
              </button>
            )}
          </div>
        )}

        {!authReady || profileLoading ? (
          <div className="py-10 text-center text-sm text-[#94A3B8]">
            Checking authentication session...
          </div>
        ) : !firebaseUser ? (
          <div className="space-y-5">
            {domainAuthStatus === 'unauthorized' && (
              <UnauthorizedDomainBanner
                checking={false}
                onRecheck={recheckAuthDomain}
              />
            )}

            <button
              type="button"
              disabled={authLoading || domainAuthStatus === 'checking'}
              onClick={handleGoogleSignIn}
              className="w-full rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-3 text-sm font-semibold text-white transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {authLoading ? 'Connecting to Google...' : domainAuthStatus === 'checking' ? 'Preparing Registration...' : 'Register Instantly with Google'}
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-800" />
              <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-slate-500">
                Or create an account with email
              </span>
              <div className="flex-grow border-t border-slate-800" />
            </div>

            <form onSubmit={handleCreateEmailAccount} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Ananya Sharma"
                    className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Password (min 8 characters)</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 pr-10 text-sm text-white"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-white p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Confirm Password</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="text-xs text-[#94A3B8] hover:text-white"
                >
                  Already registered? <span className="text-[#8B5CF6] font-semibold">Sign In</span>
                </button>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="rounded-lg border border-slate-700 bg-[#080B18] hover:border-[#8B5CF6] px-6 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50"
                >
                  {authLoading ? 'Creating Account...' : 'Create Account & Continue'}
                </button>
              </div>
            </form>
          </div>
        ) : !firebaseUser.emailVerified ? (
          <EmailVerificationPanel
            email={firebaseUser.email || ''}
            onResend={resendVerificationEmail}
            onCheckStatus={reloadAuthUser}
            onSignOut={signOut}
          />
        ) : (
          <form onSubmit={handleSubmitProfile} className="space-y-5">
            {!isAdmin && (
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-2">Select Primary Role</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { id: 'patient' as const, label: 'Patient / Family', icon: <HeartHandshake className="w-4 h-4 text-[#EF4444]" /> },
                    { id: 'donor' as const, label: 'Blood Donor', icon: <Droplet className="w-4 h-4 text-[#8B5CF6]" /> },
                    { id: 'hospital' as const, label: 'Hospital / Blood Bank', icon: <Building2 className="w-4 h-4 text-[#3B82F6]" /> },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRole(opt.id)}
                      className={`rounded-xl border p-3.5 text-left flex items-center gap-2.5 text-sm font-medium transition-colors ${
                        role === opt.id
                          ? 'border-[#8B5CF6] bg-[#8B5CF6]/15 text-white'
                          : 'border-slate-800 bg-[#080B18] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Ananya Sharma"
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Indian Mobile Number (Private)</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Blood Group</label>
                <select
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value as BloodGroup | 'Unknown')}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
                >
                  <option value="Unknown">Unknown / Prefer not to say</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">State / Union Territory</label>
                <select
                  value={stateName}
                  onChange={(e) => handleStateChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
                >
                  {INDIA_REGIONS.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">District</label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">City / Town</label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Postal PIN Code (Optional)</label>
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="520001"
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white font-mono-tabular"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-800">
              <button
                type="button"
                onClick={() => void signOut()}
                className="text-xs text-[#94A3B8] hover:text-white"
              >
                Switch Account
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('welcome')}
                  className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-[#94A3B8] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-6 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50"
                >
                  {saving ? 'Saving Profile...' : 'Save & Continue'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export const RoleSelectionScreen: React.FC<{ onNavigate: (route: ScreenRoute) => void }> = ({ onNavigate }) => {
  const { firebaseUser, profile, refreshUserData } = useAuth();
  const [updating, setUpdating] = useState(false);
  const [roleError, setRoleError] = useState('');

  const selectRole = async (role: Exclude<UserRole, 'super_admin'>, targetRoute: ScreenRoute) => {
    if (!firebaseUser) {
      onNavigate('login');
      return;
    }
    if (!profile) {
      onNavigate('register');
      return;
    }
    setUpdating(true);
    setRoleError('');
    try {
      await updateUserRole(firebaseUser.uid, role);
      await refreshUserData();
      onNavigate(targetRoute);
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Unable to switch role.');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Choose Your Active Workspace Role</h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Switch between Patient / Requester, Blood Donor, or Hospital / Blood Bank workflows.
        </p>
      </div>

      {roleError && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200">
          {roleError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            role: 'patient' as const,
            route: 'patient-dashboard' as ScreenRoute,
            title: 'Patient / Family Requester',
            desc: 'Submit emergency blood requests, search nearby consented donors, and track hospital coordination.',
            icon: <HeartHandshake className="w-6 h-6 text-[#EF4444]" />,
          },
          {
            role: 'donor' as const,
            route: 'donor-dashboard' as ScreenRoute,
            title: 'Blood Donor',
            desc: 'Manage availability, control time-limited location consent, and respond to verified nearby requests.',
            icon: <Droplet className="w-6 h-6 text-[#8B5CF6]" />,
          },
          {
            role: 'hospital' as const,
            route: 'hospital-dashboard' as ScreenRoute,
            title: 'Hospital / Blood Bank',
            desc: 'Submit license verification, review incoming requests, confirm stock, and coordinate donations.',
            icon: <Building2 className="w-6 h-6 text-[#3B82F6]" />,
          },
        ].map((item) => {
          const active = profile?.role === item.role;
          return (
            <div
              key={item.role}
              className={`rounded-xl border p-6 flex flex-col justify-between space-y-5 bg-[#11182B] ${
                active ? 'border-[#8B5CF6]' : 'border-slate-800'
              }`}
            >
              <div className="space-y-3">
                {item.icon}
                <h2 className="text-lg font-semibold text-white">{item.title}</h2>
                <p className="text-sm text-[#94A3B8] leading-relaxed">{item.desc}</p>
              </div>
              <button
                type="button"
                disabled={updating}
                onClick={() => selectRole(item.role, item.route)}
                className="w-full rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] py-2.5 text-sm font-semibold text-white transition-colors"
              >
                {active ? 'Open Console' : 'Switch to Role'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4 flex items-center gap-3 text-xs text-[#94A3B8]">
        <ShieldCheck className="w-4 h-4 text-[#8B5CF6] shrink-0" />
        <span>
          Administrator privileges are strictly verified server-side and cannot be selected from role onboarding.
        </span>
      </div>
    </div>
  );
};
