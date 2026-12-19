import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Check, X, ShieldAlert, Flag, MapPin, BellOff, Bell, AlertCircle, CheckCircle2 } from 'lucide-react';
import { BLOOD_GROUPS, BloodGroup, BloodRequest, ScreenRoute, VALIDATION_LIMITS } from '../types/models';
import { useAuth } from '../hooks/useAuth';
import { INDIA_REGIONS, formatIST } from '../data/indiaGeography';
import {
  listActiveBloodRequests,
  saveDonorProfile,
  submitAbuseReport,
  submitDonorResponse,
  updateUserPrivatePhone,
} from '../services/firestoreService';

export const DonorDashboardScreen: React.FC<{
  onNavigate: (route: ScreenRoute) => void;
  onSelectRequest: (req: BloodRequest) => void;
}> = ({ onNavigate, onSelectRequest }) => {
  const { firebaseUser, profile, donorProfile, privateContact, refreshUserData } = useAuth();
  const [displayName, setDisplayName] = useState(donorProfile?.displayName || profile?.displayName || '');
  const [phone, setPhone] = useState(privateContact?.phone || '');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(
    donorProfile?.bloodGroup || (profile?.bloodGroup && profile.bloodGroup !== 'Unknown' ? profile.bloodGroup : 'O+')
  );
  const [stateName, setStateName] = useState(donorProfile?.state || profile?.state || 'Andhra Pradesh');
  const [district, setDistrict] = useState(donorProfile?.district || profile?.district || 'NTR');
  const [city, setCity] = useState(donorProfile?.city || profile?.city || 'Vijayawada');
  const [pincode, setPincode] = useState(donorProfile?.pincode || profile?.pincode || '');
  const [totalDonations, setTotalDonations] = useState<number>(donorProfile?.totalDonations || 0);
  const [lastDonatedAt, setLastDonatedAt] = useState<string>(donorProfile?.lastDonatedAt || '');
  const [availabilityStatus, setAvailabilityStatus] = useState<'available' | 'unavailable' | 'paused'>(
    donorProfile?.availabilityStatus || 'available'
  );
  const [consentToNotify, setConsentToNotify] = useState<boolean>(donorProfile?.consentToNotify ?? true);
  const [locationSharingEnabled, setLocationSharingEnabled] = useState<boolean>(
    donorProfile?.locationSharingEnabled ?? false
  );
  const [dataConsentAccepted, setDataConsentAccepted] = useState<boolean>(Boolean(donorProfile));
  const [validationIssues, setValidationIssues] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');
  const [matchingRequests, setMatchingRequests] = useState<BloodRequest[]>([]);
  const [shareContactOnAccept, setShareContactOnAccept] = useState(true);
  const [responseBusyId, setResponseBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [reportedIds, setReportedIds] = useState<string[]>([]);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if ((donorProfile || profile) && !hydratedRef.current) {
      hydratedRef.current = true;
      if (donorProfile) {
        setDisplayName(donorProfile.displayName);
        setBloodGroup(donorProfile.bloodGroup);
        setStateName(donorProfile.state);
        setDistrict(donorProfile.district);
        setCity(donorProfile.city);
        setPincode(donorProfile.pincode || '');
        setTotalDonations(donorProfile.totalDonations || 0);
        setLastDonatedAt(donorProfile.lastDonatedAt || '');
        setAvailabilityStatus(donorProfile.availabilityStatus);
        setConsentToNotify(donorProfile.consentToNotify);
        setLocationSharingEnabled(donorProfile.locationSharingEnabled);
        setDataConsentAccepted(true);
      } else if (profile) {
        setDisplayName(profile.displayName || '');
        if (profile.bloodGroup && profile.bloodGroup !== 'Unknown') setBloodGroup(profile.bloodGroup);
        setStateName(profile.state);
        setDistrict(profile.district);
        setCity(profile.city);
        setPincode(profile.pincode || '');
      }
    }
  }, [donorProfile, profile]);

  useEffect(() => {
    if (privateContact?.phone) {
      setPhone((prev) => prev || privateContact.phone);
    }
  }, [privateContact?.phone]);

  const handleStateChange = (nextState: string) => {
    setStateName(nextState);
    const region = INDIA_REGIONS.find((r) => r.name === nextState);
    if (region?.majorCities[0]) {
      setCity(region.majorCities[0].city);
      setDistrict(region.majorCities[0].district);
    }
  };

  const loadMatching = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      const all = await listActiveBloodRequests();
      const bg = donorProfile?.bloodGroup || bloodGroup;
      const filtered = all.filter(
        (r) =>
          r.requesterUid !== firebaseUser.uid &&
          (r.bloodGroup === bg || r.state.toLowerCase() === stateName.toLowerCase())
      );
      setMatchingRequests(filtered);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load matching requests.');
    }
  }, [firebaseUser, donorProfile?.bloodGroup, bloodGroup, stateName]);

  useEffect(() => {
    void loadMatching();
  }, [loadMatching]);

  const handleSaveDonor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    const issues: string[] = [];
    const trimmedName = displayName.trim();
    const cleanPhone = phone.replace(/[\s-]/g, '');
    const trimmedCity = city.trim();
    const trimmedDistrict = district.trim();
    const trimmedPin = pincode.trim();
    const todayIso = new Date().toISOString().slice(0, 10);

    if (trimmedName.length < VALIDATION_LIMITS.NAME_MIN || trimmedName.length > VALIDATION_LIMITS.NAME_MAX) {
      issues.push('Full Name must be between 2 and 80 characters.');
    }
    if (!firebaseUser.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(firebaseUser.email)) {
      issues.push('A valid verified account email address is required.');
    }
    if (cleanPhone && !VALIDATION_LIMITS.INDIAN_PHONE_PATTERN.test(cleanPhone)) {
      issues.push('Private mobile number must be a valid 10-digit Indian number (optionally prefixed with +91).');
    } else if (!cleanPhone) {
      issues.push('Please provide a private mobile number (stored isolated from public listings).');
    }
    if (!BLOOD_GROUPS.includes(bloodGroup)) {
      issues.push('Select a valid ABO/Rh blood group.');
    }
    if (trimmedDistrict.length < VALIDATION_LIMITS.CITY_STATE_MIN) {
      issues.push('District must be at least 2 characters.');
    }
    if (trimmedCity.length < VALIDATION_LIMITS.CITY_STATE_MIN) {
      issues.push('City must be at least 2 characters.');
    }
    if (trimmedPin && !VALIDATION_LIMITS.PINCODE_PATTERN.test(trimmedPin)) {
      issues.push('Indian PIN code must be 6 digits and cannot start with 0.');
    }
    if (totalDonations < 0 || totalDonations > 500 || !Number.isFinite(totalDonations)) {
      issues.push('Total donations must be between 0 and 500.');
    }
    if (lastDonatedAt && lastDonatedAt > todayIso) {
      issues.push('Last donation date cannot be in the future.');
    }
    if (!dataConsentAccepted) {
      issues.push('Please confirm donor data-use consent before saving personal information.');
    }

    setValidationIssues(issues);
    setSaveMessage('');
    setSaveError('');
    if (issues.length > 0) return;

    setSaving(true);
    try {
      await saveDonorProfile({
        uid: firebaseUser.uid,
        displayName: trimmedName,
        bloodGroup,
        state: stateName,
        district: trimmedDistrict,
        city: trimmedCity,
        pincode: trimmedPin,
        availabilityStatus,
        consentToNotify,
        locationSharingEnabled,
        totalDonations: Math.floor(totalDonations),
        lastDonatedAt: lastDonatedAt.trim(),
        isNew: !donorProfile,
      });
      await updateUserPrivatePhone(firebaseUser.uid, cleanPhone, privateContact?.emergencyContact || '');
      await refreshUserData();
      setSaveMessage('Donor profile, private contact, and consent preferences saved successfully.');
      await loadMatching();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save donor profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleRespond = async (req: BloodRequest, decision: 'accepted' | 'declined') => {
    if (!firebaseUser || !donorProfile) {
      setFeedback('Please save your Donor Profile above first before responding to requests.');
      return;
    }
    setResponseBusyId(req.requestId);
    setFeedback('');
    try {
      await submitDonorResponse({
        request: req,
        donorUid: firebaseUser.uid,
        donorName: donorProfile.displayName,
        donorBloodGroup: donorProfile.bloodGroup,
        donorCity: donorProfile.city,
        status: decision,
        consentToShareContact: decision === 'accepted' ? shareContactOnAccept : false,
        sharedPhone: decision === 'accepted' && shareContactOnAccept ? privateContact?.phone || '' : '',
        message:
          decision === 'accepted'
            ? `Voluntary donor response from ${donorProfile.city}. Will confirm eligibility with hospital staff.`
            : 'Unavailable for this request.',
      });
      setFeedback(
        decision === 'accepted'
          ? 'Response recorded! Coordinate directly with the treating hospital blood bank.'
          : 'Request declined.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not submit response.');
    } finally {
      setResponseBusyId(null);
    }
  };

  const handleReportSuspicious = async (req: BloodRequest) => {
    if (!firebaseUser || reportedIds.includes(req.requestId)) return;
    try {
      await submitAbuseReport({
        reporterUid: firebaseUser.uid,
        targetType: 'blood_request',
        targetId: req.requestId,
        reason: 'Suspicious or unverified blood request flagged by donor',
        details: `Flagged from Donor Console for ${req.hospitalName} (${req.city})`,
      });
      setReportedIds((prev) => [...prev, req.requestId]);
      setFeedback(`Reported request ${req.requestId} to Super Admin moderation queue.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to report request.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Blood Donor Console</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Smart registration, availability confirmation, consent preferences, and voluntary request responses.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onNavigate('donation-history')}
            className="rounded-lg border border-slate-700 bg-[#11182B] px-3.5 py-2 text-xs font-medium text-white hover:border-[#8B5CF6]"
          >
            Donation History
          </button>
          <button
            type="button"
            onClick={() => onNavigate('privacy-consent')}
            className="rounded-lg border border-slate-700 bg-[#11182B] px-3.5 py-2 text-xs font-medium text-white hover:border-[#8B5CF6]"
          >
            Location Consent
          </button>
        </div>
      </div>

      {/* Medical Eligibility Disclaimer */}
      <div className="rounded-xl border border-amber-800/50 bg-amber-950/20 p-4 flex items-start gap-3 text-xs text-amber-100">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <strong>Medical Screening Notice:</strong> Current status:{' '}
          <span className="font-semibold">
            {donorProfile?.medicalEligibilityStatus === 'hospital_screened'
              ? 'Hospital Screened Record'
              : 'Self-Reported (Unverified)'}
          </span>
          {donorProfile?.updatedAt ? (
            <span className="text-amber-200/80"> · Last updated {formatIST(donorProfile.updatedAt)}</span>
          ) : null}
          . Final blood donation eligibility, haemoglobin checks, and crossmatching must always be determined by qualified medical professionals at a licensed blood bank.
        </div>
      </div>

      {/* Smart Donor Enrollment / Availability Form */}
      <form onSubmit={handleSaveDonor} noValidate className="rounded-xl border border-slate-800 bg-[#11182B] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">Smart Donor Registration & Consent Settings</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Private phone and email are protected and never exposed publicly on donor cards.
            </p>
          </div>
          {donorProfile?.suspended && (
            <span className="text-xs font-semibold text-[#EF4444]">Account Suspended</span>
          )}
        </div>

        {validationIssues.length > 0 && (
          <div className="rounded-lg border border-red-800/70 bg-red-950/40 p-3.5 text-xs text-red-100 space-y-1">
            <div className="font-semibold flex items-center gap-1.5 text-red-200">
              <AlertCircle className="w-4 h-4 text-[#EF4444]" />
              Please correct the following before saving:
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {validationIssues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Full Name *</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Ananya Sharma"
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Verified Account Email (Private)</label>
            <input
              type="email"
              readOnly
              value={firebaseUser?.email || ''}
              className="w-full rounded-lg border border-slate-800 bg-[#080B18]/60 px-3 py-2 text-sm text-[#94A3B8] cursor-not-allowed"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Indian Mobile Number (Private) *</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Blood Group *</label>
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">State / UT *</label>
            <select
              value={stateName}
              onChange={(e) => handleStateChange(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
            >
              {INDIA_REGIONS.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">District *</label>
            <input
              type="text"
              required
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">City / PIN *</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="PIN"
                className="w-24 rounded-lg border border-slate-700 bg-[#080B18] px-2.5 py-2 text-sm text-white font-mono-tabular"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-slate-800/80">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Availability Preference</label>
            <select
              value={availabilityStatus}
              onChange={(e) => setAvailabilityStatus(e.target.value as 'available' | 'unavailable' | 'paused')}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
            >
              <option value="available">Available for Discovery (Confirm Before Donating)</option>
              <option value="paused">Notifications Paused</option>
              <option value="unavailable">Unavailable</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Past Donations Count (Self-Reported)</label>
            <input
              type="number"
              min={0}
              max={500}
              value={totalDonations}
              onChange={(e) => setTotalDonations(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Last Donation Date (Optional)</label>
            <input
              type="date"
              max={new Date().toISOString().slice(0, 10)}
              value={lastDonatedAt}
              onChange={(e) => setLastDonatedAt(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white font-mono-tabular"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex items-center gap-3 rounded-lg border border-slate-800 bg-[#080B18] p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={consentToNotify}
              onChange={(e) => setConsentToNotify(e.target.checked)}
              className="h-4 w-4 accent-[#8B5CF6]"
            />
            <div className="text-xs">
              <div className="font-medium text-white flex items-center gap-1.5">
                {consentToNotify ? <Bell className="w-3.5 h-3.5 text-[#8B5CF6]" /> : <BellOff className="w-3.5 h-3.5 text-[#94A3B8]" />}
                Consent to Matching Alerts & Discovery
              </div>
              <div className="text-[#94A3B8]">Opt in/out anytime. Only consented records appear in search.</div>
            </div>
          </label>

          <label className="flex items-center gap-3 rounded-lg border border-slate-800 bg-[#080B18] p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={locationSharingEnabled}
              onChange={(e) => setLocationSharingEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#3B82F6]"
            />
            <div className="text-xs">
              <div className="font-medium text-white flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#3B82F6]" />
                Approximate Zone Map Pin (Optional)
              </div>
              <div className="text-[#94A3B8]">Shows ~2 km zone only, time-limited and revocable anytime.</div>
            </div>
          </label>
        </div>

        <label className="flex items-start gap-3 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 p-3.5 cursor-pointer text-xs text-slate-200">
          <input
            type="checkbox"
            checked={dataConsentAccepted}
            onChange={(e) => setDataConsentAccepted(e.target.checked)}
            className="h-4 w-4 mt-0.5 accent-[#8B5CF6]"
          />
          <span>
            I explicitly consent to LIFE LINK AI storing my donor preferences to assist blood donor discovery. I understand my private phone number and exact home address are never shown publicly, I can revoke consent anytime, and final medical eligibility must be confirmed by a qualified professional.
          </span>
        </label>

        {saveError && (
          <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="text-xs text-emerald-400 flex items-center gap-1.5">
            {saveMessage && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {saveMessage}
          </span>
          <button
            type="submit"
            disabled={saving || Boolean(profile?.suspended)}
            className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : donorProfile ? 'Update Donor Settings' : 'Activate Donor Profile'}
          </button>
        </div>
      </form>

      {/* Matching Requests Queue */}
      <div className="rounded-xl border border-slate-800 bg-[#11182B] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Matching & Regional Blood Requests</h2>
            <p className="text-xs text-[#94A3B8]">
              Accepting a request is strictly voluntary. You choose whether to share your contact phone.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <input
              type="checkbox"
              checked={shareContactOnAccept}
              onChange={(e) => setShareContactOnAccept(e.target.checked)}
              className="accent-[#8B5CF6]"
            />
            Share my phone when accepting
          </label>
        </div>

        {feedback && (
          <div className="px-5 py-2.5 bg-[#8B5CF6]/15 border-b border-[#8B5CF6]/30 text-xs text-white">
            {feedback}
          </div>
        )}

        {matchingRequests.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#94A3B8]">
            No active requests matching your blood group or state right now.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {matchingRequests.map((req) => (
              <div key={req.requestId} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                    <span className="text-[#EF4444] font-mono-tabular">{req.bloodGroup}</span>
                    <span aria-hidden="true">·</span>
                    <span>{req.hospitalName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-xs font-normal text-[#94A3B8] capitalize">{req.urgency}</span>
                  </div>
                  <div className="text-xs text-[#94A3B8]">
                    {req.city}, {req.district}, {req.state} · {req.unitsRequired} unit(s) ({req.component}) · Required {req.requiredDate}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectRequest(req)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-white hover:border-[#3B82F6]"
                  >
                    View
                  </button>
                  <button
                    type="button"
                    disabled={responseBusyId === req.requestId}
                    onClick={() => handleRespond(req, 'accepted')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={responseBusyId === req.requestId}
                    onClick={() => handleRespond(req, 'declined')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={reportedIds.includes(req.requestId)}
                    onClick={() => handleReportSuspicious(req)}
                    title={reportedIds.includes(req.requestId) ? 'Already reported' : 'Report suspicious request'}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-900/60 px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-950/40 disabled:opacity-40"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
