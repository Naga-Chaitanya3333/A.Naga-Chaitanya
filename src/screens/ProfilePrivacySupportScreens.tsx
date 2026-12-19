import React, { useEffect, useRef, useState } from 'react';
import { deleteUser, reauthenticateWithPopup } from 'firebase/auth';
import { Lock, PhoneCall, ShieldAlert, Trash2, Bot, User as UserIcon } from 'lucide-react';
import { AppLanguage, BLOOD_GROUPS, BloodGroup, ScreenRoute } from '../types/models';
import { useAuth } from '../hooks/useAuth';
import { googleProvider } from '../firebase';
import { INDIA_REGIONS } from '../data/indiaGeography';
import {
  deleteAccountData,
  getLocationConsent,
  saveDonorProfile,
  saveUserRegistration,
} from '../services/firestoreService';

export const UserProfileScreen: React.FC<{ onNavigate: (route: ScreenRoute) => void }> = ({ onNavigate }) => {
  const { firebaseUser, profile, privateContact, refreshUserData, setLanguage } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | 'Unknown'>(profile?.bloodGroup || 'Unknown');
  const [stateName, setStateName] = useState(profile?.state || 'Andhra Pradesh');
  const [district, setDistrict] = useState(profile?.district || 'NTR');
  const [city, setCity] = useState(profile?.city || 'Vijayawada');
  const [pincode, setPincode] = useState(profile?.pincode || '');
  const [phone, setPhone] = useState(privateContact?.phone || '');
  const [preferredLanguage, setPreferredLanguage] = useState<AppLanguage>(profile?.preferredLanguage || 'en');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const hydratedRef = useRef(false);
  const hydratedPhoneRef = useRef(false);

  useEffect(() => {
    if (profile && !hydratedRef.current) {
      hydratedRef.current = true;
      setDisplayName(profile.displayName);
      setBloodGroup(profile.bloodGroup || 'Unknown');
      setStateName(profile.state);
      setDistrict(profile.district);
      setCity(profile.city);
      setPincode(profile.pincode || '');
      setPreferredLanguage(profile.preferredLanguage || 'en');
    }
  }, [profile]);

  useEffect(() => {
    if (privateContact?.phone && !hydratedPhoneRef.current) {
      hydratedPhoneRef.current = true;
      setPhone(privateContact.phone);
    }
  }, [privateContact]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setSaving(true);
    setMsg('');
    setError('');
    try {
      await saveUserRegistration({
        uid: firebaseUser.uid,
        email: profile.email,
        displayName,
        role: profile.role,
        bloodGroup,
        state: stateName,
        district,
        city,
        pincode,
        phone,
        preferredLanguage,
        isNewUser: false,
      });
      setLanguage(preferredLanguage);
      await refreshUserData();
      setMsg('Profile and isolated contact record updated.');
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unable to update profile.';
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
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">User Profile</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Manage your account information. Phone numbers are stored in a private owner-only subcollection.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('role-select')}
          className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs text-white hover:border-[#8B5CF6]"
        >
          Switch Role
        </button>
      </div>

      {error && <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200">{error}</div>}
      {msg && <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/30 p-3 text-xs text-emerald-200">{msg}</div>}

      <form onSubmit={handleSave} className="rounded-xl border border-slate-800 bg-[#11182B] p-6 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-800">
          <UserIcon className="w-5 h-5 text-[#8B5CF6]" />
          <div className="text-xs text-[#94A3B8]">
            Signed in as <strong className="text-white">{firebaseUser?.email}</strong>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Private Mobile Number</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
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
              <option value="Unknown">Unknown</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Preferred Language</label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as AppLanguage)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            >
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="te">Telugu (తెలుగు)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">State / UT</label>
            <select
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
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
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">City</label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">PIN Code</label>
            <input
              type="text"
              maxLength={6}
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white font-mono-tabular"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
};

export const PrivacyConsentScreen: React.FC<{ onNavigate: (route: ScreenRoute) => void }> = ({ onNavigate }) => {
  const { firebaseUser, donorProfile, refreshUserData, signOut } = useAuth();
  const [locationEnabled, setLocationEnabled] = useState(donorProfile?.locationSharingEnabled ?? false);
  const [notifyConsent, setNotifyConsent] = useState(donorProfile?.consentToNotify ?? true);
  const [durationHours, setDurationHours] = useState(12);
  const [expiresAt, setExpiresAt] = useState(donorProfile?.locationExpiresAt || '');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!firebaseUser) return;
    getLocationConsent(firebaseUser.uid)
      .then((lc) => {
        if (lc) {
          setLocationEnabled(lc.consentGranted);
          setDurationHours(lc.durationHours);
          if (lc.expiresAt) setExpiresAt(lc.expiresAt);
        }
      })
      .catch(() => undefined);
  }, [firebaseUser]);

  const handleSavePrivacy = async () => {
    if (!firebaseUser || !donorProfile) {
      setMsg('Enroll as a donor in the Donor Console to manage donor location & notification consents.');
      return;
    }
    setSaving(true);
    setMsg('');
    setError('');
    try {
      await saveDonorProfile({
        uid: firebaseUser.uid,
        displayName: donorProfile.displayName,
        bloodGroup: donorProfile.bloodGroup,
        state: donorProfile.state,
        district: donorProfile.district,
        city: donorProfile.city,
        pincode: donorProfile.pincode,
        availabilityStatus: donorProfile.availabilityStatus,
        consentToNotify: notifyConsent,
        locationSharingEnabled: locationEnabled,
        locationDurationHours: durationHours,
        totalDonations: donorProfile.totalDonations,
        lastDonatedAt: donorProfile.lastDonatedAt,
        isNew: false,
      });
      await refreshUserData();
      setMsg(locationEnabled ? `Approximate location consent active for ${durationHours} hours.` : 'Location consent revoked.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update privacy preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!firebaseUser || deleting) return;
    setDeleting(true);
    setError('');
    try {
      await deleteAccountData(firebaseUser.uid);
      try {
        await deleteUser(firebaseUser);
      } catch (authErr) {
        const msgStr = authErr instanceof Error ? authErr.message : '';
        if (msgStr.includes('requires-recent-login')) {
          await reauthenticateWithPopup(firebaseUser, googleProvider);
          await deleteUser(firebaseUser);
        } else {
          await signOut();
        }
      }
      onNavigate('welcome');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete account data. Please re-authenticate and retry.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Privacy, Location & Consent Settings</h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Explicit, revocable, time-limited controls. No silent tracking or background GPS collection.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/30 p-3 text-xs text-emerald-200">
          {msg}
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-[#11182B] p-6 space-y-5">
        <div className="flex items-start gap-3">
          <Lock className="w-5 h-5 text-[#8B5CF6] shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-[#94A3B8]">
            <div className="text-sm font-semibold text-white">How Location Privacy Works</div>
            <p>
              Location sharing is strictly opt-in, time-limited, and rounds your coordinates to an approximate ~2 km zone. Exact home addresses and private mobile numbers are never shown on public maps or donor cards.
            </p>
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-800">
          <label className="flex items-center justify-between gap-4 p-3 rounded-lg border border-slate-800 bg-[#080B18] cursor-pointer">
            <div>
              <div className="text-sm font-medium text-white">Approximate Map Location Sharing</div>
              <div className="text-xs text-[#94A3B8]">
                {expiresAt && locationEnabled ? `Current window expires: ${new Date(expiresAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST` : 'Revoke anytime; falls back to City / District search.'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={locationEnabled}
              onChange={(e) => setLocationEnabled(e.target.checked)}
              className="h-5 w-5 accent-[#8B5CF6]"
            />
          </label>

          {locationEnabled && (
            <div className="flex items-center justify-between p-3 rounded-lg border border-slate-800 bg-[#080B18]">
              <span className="text-xs text-[#94A3B8]">Time-Limited Sharing Duration</span>
              <select
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="rounded-md border border-slate-700 bg-[#11182B] px-3 py-1.5 text-xs text-white"
              >
                <option value={4}>4 Hours</option>
                <option value={12}>12 Hours</option>
                <option value={24}>24 Hours</option>
                <option value={48}>48 Hours</option>
              </select>
            </div>
          )}

          <label className="flex items-center justify-between gap-4 p-3 rounded-lg border border-slate-800 bg-[#080B18] cursor-pointer">
            <div>
              <div className="text-sm font-medium text-white">Matching Request Notifications</div>
              <div className="text-xs text-[#94A3B8]">Allow notifications when nearby patients need your blood group</div>
            </div>
            <input
              type="checkbox"
              checked={notifyConsent}
              onChange={(e) => setNotifyConsent(e.target.checked)}
              className="h-5 w-5 accent-[#8B5CF6]"
            />
          </label>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSavePrivacy}
          className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white"
        >
          {saving ? 'Updating Consent...' : 'Save Privacy & Consent Preferences'}
        </button>
      </div>

      {/* Account Data Deletion Workflow */}
      <div className="rounded-xl border border-red-900/50 bg-[#11182B] p-6 space-y-3">
        <h2 className="text-sm font-semibold text-red-300 flex items-center gap-2">
          <Trash2 className="w-4 h-4" />
          Account Data Deletion
        </h2>
        <p className="text-xs text-[#94A3B8]">
          Delete your user profile, private contact record, donor listing, and location consent records from Firestore.
        </p>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="rounded-lg border border-red-800/70 px-4 py-2 text-xs font-medium text-red-300 hover:bg-red-950/40"
          >
            Request Account Deletion
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteAccount}
              className="rounded-lg bg-[#EF4444] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
            >
              {deleting ? 'Deleting Account...' : 'Confirm Permanent Deletion'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="text-xs text-[#94A3B8] hover:text-white"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const HelpSupportScreen: React.FC<{
  onOpenAI: (mode?: 'request_guide' | 'support' | 'translate') => void;
}> = ({ onOpenAI }) => {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Help, Safety & Support</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Platform guidance, Indian emergency helplines, and multilingual Gemini support.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenAI('support')}
          className="inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#7C3AED]"
        >
          <Bot className="w-4 h-4" />
          Open AI Support (EN / HI / TE)
        </button>
      </div>

      <div className="rounded-xl border border-red-900/50 bg-red-950/25 p-5 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <PhoneCall className="w-4 h-4 text-[#EF4444]" />
          Indian Emergency Services & Official Blood Resources
        </div>
        <p className="text-xs text-red-100 leading-relaxed">
          • National Emergency / Ambulance: <strong>108</strong> or <strong>112</strong>
          <br />
          • Official Government Blood Availability Portal: <strong>e-RaktKosh (eraktkosh.mohfw.gov.in)</strong>
          <br />
          • Note: LIFE LINK AI does not claim an automated e-RaktKosh feed without official authorization and never replaces licensed blood banks.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          {
            q: 'Does matching an ABO/Rh label mean blood is safe to transfuse?',
            a: 'No. ABO/Rh labels are only for initial donor discovery. Blood components, infectious disease screening, and crossmatching must always be performed by qualified medical staff at a licensed blood bank.',
          },
          {
            q: 'How is donor privacy protected?',
            a: 'Donor phone numbers are isolated in owner-only private subcollections and never shown publicly. Maps round coordinates to ~2 km zones and require explicit, time-limited consent.',
          },
          {
            q: 'How do hospitals receive a Verified Badge?',
            a: 'Facilities submit their license number and licensing authority via Hospital Verification. A Super Admin reviews and approves the record before the verified badge appears.',
          },
          {
            q: 'Can I use the app in Hindi or Telugu?',
            a: 'Yes. Switch your language in the top bar or ask the Gemini Language Assistant to translate platform instructions into Hindi, Telugu, or other Indian languages.',
          },
        ].map((faq) => (
          <div key={faq.q} className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-2">
            <h2 className="text-sm font-semibold text-white">{faq.q}</h2>
            <p className="text-xs text-[#94A3B8] leading-relaxed">{faq.a}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4 flex items-start gap-2.5 text-xs text-[#94A3B8]">
        <ShieldAlert className="w-4 h-4 text-[#8B5CF6] shrink-0 mt-0.5" />
        <span>
          Production Launch Compliance Reminder: Before public production rollout across India, complete formal legal, CDSCO/NBTC blood-bank regulatory, and DPDP Act compliance review.
        </span>
      </div>
    </div>
  );
};
