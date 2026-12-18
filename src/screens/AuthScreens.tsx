import React, { useState, useEffect } from 'react';
import { ShieldCheck, HeartHandshake, Droplet, Building2, ArrowRight, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { BLOOD_GROUPS, BloodGroup, ScreenRoute, UserRole } from '../types/models';
import { INDIA_REGIONS } from '../data/indiaGeography';
import { saveUserRegistration, updateUserRole } from '../services/firestoreService';

export const LoginScreen: React.FC<{ onNavigate: (route: ScreenRoute) => void }> = ({ onNavigate }) => {
  const { firebaseUser, profile, signInWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (firebaseUser) {
      if (profile) {
        onNavigate('dashboard');
      } else {
        onNavigate('register');
      }
    }
  }, [firebaseUser, profile, onNavigate]);

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('auth/popup-blocked')) {
        setError('Sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
      } else if (msg.includes('auth/unauthorized-domain')) {
        setError('This domain is not yet allowlisted in Firebase Authentication Authorized Domains.');
      } else if (msg.includes('auth/popup-closed-by-user')) {
        setError('Google sign-in popup was closed before completing authentication.');
      } else {
        setError(msg || 'Sign in failed. Please allow the popup and try again.');
      }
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
            Verified Google Authentication protects donor privacy, patient requests, and hospital coordination.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-semibold py-3 px-4 text-sm transition-colors flex items-center justify-center gap-2 min-h-[46px] disabled:opacity-50"
        >
          {loading ? 'Signing in...' : 'Continue with Google'}
          <ArrowRight className="w-4 h-4" />
        </button>

        <div className="pt-4 border-t border-slate-800 text-xs text-[#94A3B8] space-y-2">
          <p>
            New to LIFE LINK AI? Sign in with Google above to complete your Patient, Blood Donor, or Hospital registration.
          </p>
          <p className="text-[11px] text-slate-500">
            Super Admin access is granted exclusively to authorized verified accounts — never via public sign-up.
          </p>
        </div>
      </div>
    </div>
  );
};

export const RegistrationScreen: React.FC<{ onNavigate: (route: ScreenRoute) => void }> = ({ onNavigate }) => {
  const { firebaseUser, profile, privateContact, signInWithGoogle, refreshUserData } = useAuth();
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setError('Please authenticate with Google first.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await saveUserRegistration({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName,
        role,
        bloodGroup,
        state: stateName,
        district,
        city,
        pincode,
        phone,
        isNewUser: !profile,
      });
      await refreshUserData();
      if (role === 'donor') onNavigate('donor-dashboard');
      else if (role === 'hospital') onNavigate('hospital-verification');
      else onNavigate('dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save registration.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080B18] text-[#F8FAFC] py-10 px-4">
      <div className="max-w-2xl mx-auto rounded-2xl border border-slate-800 bg-[#11182B] p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">Complete Registration</h1>
            <p className="text-sm text-[#94A3B8] mt-1">
              India-wide profile · Private phone numbers are isolated from public donor listings.
            </p>
          </div>
          {!firebaseUser && (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="rounded-lg bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7C3AED]"
            >
              Sign in with Google
            </button>
          )}
        </div>

        {firebaseUser && !firebaseUser.emailVerified && (
          <div className="rounded-lg border border-amber-700/60 bg-amber-950/40 p-3 text-xs text-amber-200">
            Your email address is not marked verified by Firebase Auth. Verified Google sign-in is required to create or modify records.
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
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

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => onNavigate('welcome')}
              className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-[#94A3B8] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !firebaseUser}
              className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-6 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving Profile...' : 'Save & Continue'}
            </button>
          </div>
        </form>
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
