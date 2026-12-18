import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Building2, ShieldCheck, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { BloodRequest, BLOOD_COMPONENTS, RequestStatus, ScreenRoute, VerificationRecord } from '../types/models';
import { useAuth } from '../hooks/useAuth';
import { INDIA_REGIONS } from '../data/indiaGeography';
import {
  listActiveBloodRequests,
  listMyVerificationRecords,
  saveHospitalAndSubmitVerification,
  updateBloodRequestByHospital,
} from '../services/firestoreService';

export const HospitalDashboardScreen: React.FC<{
  onNavigate: (route: ScreenRoute) => void;
  onSelectRequest: (req: BloodRequest) => void;
}> = ({ onNavigate, onSelectRequest }) => {
  const { firebaseUser, hospitalProfile } = useAuth();
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [loadError, setLoadError] = useState('');

  const loadRequests = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setLoadError('');
    try {
      const list = await listActiveBloodRequests();
      setRequests(list);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load incoming requests.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const isVerified = hospitalProfile?.verificationStatus === 'verified';

  const handleUpdateStatus = async (
    req: BloodRequest,
    newStatus: RequestStatus,
    verifiedAvail: boolean
  ) => {
    if (!firebaseUser || !isVerified) return;
    setBusyId(req.requestId);
    setStatusMsg('');
    try {
      await updateBloodRequestByHospital(
        req.requestId,
        firebaseUser.uid,
        newStatus,
        verifiedAvail,
        req.requesterUid
      );
      setStatusMsg(`Updated ${req.requestId} to "${newStatus}".`);
      await loadRequests();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to update request.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Hospital & Blood Bank Console</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Review incoming blood requests, confirm stock availability, and coordinate donations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('hospital-verification')}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#11182B] px-4 py-2 text-xs font-medium text-white hover:border-[#3B82F6]"
        >
          <ShieldCheck className="w-4 h-4 text-[#3B82F6]" />
          {hospitalProfile ? 'Verification & License' : 'Register Hospital'}
        </button>
      </div>

      {/* Verification Status Banner */}
      <div className="rounded-xl border border-slate-800 bg-[#11182B] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Building2 className="w-6 h-6 text-[#3B82F6] shrink-0" />
          <div>
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <span>{hospitalProfile?.name || 'Organization Not Registered'}</span>
              {isVerified && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified Hospital
                </span>
              )}
            </div>
            <div className="text-xs text-[#94A3B8] mt-0.5">
              {hospitalProfile
                ? `License: ${hospitalProfile.licenseNumber} · ${hospitalProfile.city}, ${hospitalProfile.state} · Status: ${hospitalProfile.verificationStatus}`
                : 'Register your hospital or licensed blood bank to unlock request coordination updates.'}
            </div>
          </div>
        </div>
        {!isVerified && (
          <button
            type="button"
            onClick={() => onNavigate('hospital-verification')}
            className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600 whitespace-nowrap"
          >
            Submit Verification
          </button>
        )}
      </div>

      {/* Operational Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4">
          <div className="text-xs text-[#94A3B8]">Active Requests Queue</div>
          <div className="font-display text-2xl font-bold text-white font-mono-tabular mt-1">{requests.length}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4">
          <div className="text-xs text-[#94A3B8]">In Hospital Coordination</div>
          <div className="font-display text-2xl font-bold text-[#3B82F6] font-mono-tabular mt-1">
            {requests.filter((r) => r.status === 'Hospital coordination').length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4">
          <div className="text-xs text-[#94A3B8]">Donor Responded</div>
          <div className="font-display text-2xl font-bold text-emerald-400 font-mono-tabular mt-1">
            {requests.filter((r) => r.status === 'Donor responded').length}
          </div>
        </div>
      </div>

      {loadError && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/30 px-4 py-2.5 text-xs text-red-200">
          {loadError}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-lg border border-blue-800/60 bg-blue-950/30 px-4 py-2.5 text-xs text-blue-200">
          {statusMsg}
        </div>
      )}

      {/* Incoming Requests */}
      <div className="rounded-xl border border-slate-800 bg-[#11182B] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="text-base font-semibold text-white">Incoming Requests Coordination</h2>
          <p className="text-xs text-[#94A3B8]">
            Only admin-verified hospitals can mark availability verified and advance coordination status.
          </p>
        </div>

        {loading ? (
          <div className="p-6 text-sm text-[#94A3B8]">Loading incoming requests...</div>
        ) : requests.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#94A3B8]">No active requests in queue.</div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {requests.map((req) => {
              const claimedByOther = Boolean(req.assignedHospitalUid && req.assignedHospitalUid !== firebaseUser?.uid);
              return (
                <div key={req.requestId} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                      <span className="text-[#EF4444] font-mono-tabular">{req.bloodGroup}</span>
                      <span aria-hidden="true">·</span>
                      <span>{req.hospitalName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-xs font-normal text-[#94A3B8]">{req.status}</span>
                      {claimedByOther && (
                        <span className="text-[11px] font-medium text-amber-300">· Claimed by another coordinator</span>
                      )}
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      Patient: {req.patientName} · {req.unitsRequired} unit(s) {req.component} · {req.city}, {req.state} · Responses: {req.responseCount}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectRequest(req)}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-white hover:border-[#8B5CF6]"
                    >
                      Inspect
                    </button>
                    {isVerified && !claimedByOther && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === req.requestId}
                          onClick={() => handleUpdateStatus(req, 'Hospital coordination', true)}
                          className="rounded-lg bg-[#3B82F6] hover:bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                        >
                          Verify Stock & Coordinate
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.requestId}
                          onClick={() => handleUpdateStatus(req, 'Completed', true)}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                        >
                          Mark Completed
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export const HospitalVerificationScreen: React.FC<{ onNavigate: (route: ScreenRoute) => void }> = ({ onNavigate }) => {
  const { firebaseUser, hospitalProfile, profile, refreshUserData } = useAuth();
  const [name, setName] = useState(hospitalProfile?.name || '');
  const [type, setType] = useState<'hospital' | 'blood_bank' | 'medical_college'>(hospitalProfile?.type || 'hospital');
  const [licenseNumber, setLicenseNumber] = useState(hospitalProfile?.licenseNumber || '');
  const [registrationAuthority, setRegistrationAuthority] = useState('State Blood Transfusion Council / CDSCO');
  const [documentSummary, setDocumentSummary] = useState('');
  const [stateName, setStateName] = useState(hospitalProfile?.state || profile?.state || 'Andhra Pradesh');
  const [district, setDistrict] = useState(hospitalProfile?.district || profile?.district || 'NTR');
  const [city, setCity] = useState(hospitalProfile?.city || profile?.city || 'Vijayawada');
  const [pincode, setPincode] = useState(hospitalProfile?.pincode || '');
  const [address, setAddress] = useState(hospitalProfile?.address || '');
  const [deskPhone, setDeskPhone] = useState(hospitalProfile?.deskPhone || '');
  const [components, setComponents] = useState<string[]>(hospitalProfile?.availableComponents || ['Whole Blood', 'Packed Red Blood Cells (PRBC)']);
  const [records, setRecords] = useState<VerificationRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const hydratedHospRef = useRef(false);

  useEffect(() => {
    if ((hospitalProfile || profile) && !hydratedHospRef.current) {
      hydratedHospRef.current = true;
      if (hospitalProfile) {
        setName(hospitalProfile.name);
        setType(hospitalProfile.type);
        setLicenseNumber(hospitalProfile.licenseNumber);
        setStateName(hospitalProfile.state);
        setDistrict(hospitalProfile.district);
        setCity(hospitalProfile.city);
        setPincode(hospitalProfile.pincode || '');
        setAddress(hospitalProfile.address);
        setDeskPhone(hospitalProfile.deskPhone);
        if (hospitalProfile.availableComponents?.length) {
          setComponents(hospitalProfile.availableComponents);
        }
      } else if (profile) {
        setStateName(profile.state);
        setDistrict(profile.district);
        setCity(profile.city);
        setPincode(profile.pincode || '');
      }
    }
  }, [hospitalProfile, profile]);

  const handleStateChange = (nextState: string) => {
    setStateName(nextState);
    const region = INDIA_REGIONS.find((r) => r.name === nextState);
    if (region?.majorCities[0]) {
      setCity(region.majorCities[0].city);
      setDistrict(region.majorCities[0].district);
    }
  };

  const loadRecords = useCallback(async () => {
    if (!firebaseUser) return;
    const list = await listMyVerificationRecords(firebaseUser.uid).catch(() => []);
    setRecords(list);
  }, [firebaseUser]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const toggleComponent = (c: string) => {
    setComponents((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSaving(true);
    setMsg('');
    setError('');
    try {
      await saveHospitalAndSubmitVerification({
        ownerUid: firebaseUser.uid,
        name,
        type,
        licenseNumber,
        registrationAuthority,
        documentSummary: documentSummary || `License ${licenseNumber} issued by ${registrationAuthority}`,
        state: stateName,
        district,
        city,
        pincode,
        address,
        deskPhone,
        availableComponents: components,
        isNew: !hospitalProfile,
      });
      await refreshUserData();
      await loadRecords();
      setMsg('Hospital profile saved and verification request submitted to Super Admin review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit verification.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Hospital & Blood Bank Verification</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Only authorized, Super Admin-verified organizations receive a verified hospital badge.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('hospital-dashboard')}
          className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs text-white hover:border-[#3B82F6]"
        >
          Back to Console
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#EF4444]" />
          <span>{error}</span>
        </div>
      )}
      {msg && (
        <div className="rounded-lg border border-emerald-700/60 bg-emerald-950/30 p-3 text-xs text-emerald-200">
          {msg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-800 bg-[#11182B] p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Organization Name</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Vijayawada Central Blood Bank"
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Facility Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as 'hospital' | 'blood_bank' | 'medical_college')}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            >
              <option value="hospital">Hospital Blood Center</option>
              <option value="blood_bank">Licensed Standalone Blood Bank</option>
              <option value="medical_college">Medical College Hospital</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Blood Bank License / Registration No.</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={64}
              value={licenseNumber}
              onChange={(e) => setLicenseNumber(e.target.value)}
              placeholder="e.g. AP-BB-2026-0412"
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Licensing Authority</label>
            <input
              type="text"
              required
              value={registrationAuthority}
              onChange={(e) => setRegistrationAuthority(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Public Reception / Blood Bank Desk Phone</label>
            <input
              type="text"
              required
              value={deskPhone}
              onChange={(e) => setDeskPhone(e.target.value)}
              placeholder="0866-2451100"
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">State / UT</label>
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
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">City & PIN Code</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
              />
              <input
                type="text"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="PIN"
                className="w-28 rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white font-mono-tabular"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs text-[#94A3B8] mb-1">Hospital Street Address</label>
          <input
            type="text"
            required
            minLength={5}
            maxLength={200}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs text-[#94A3B8] mb-2">Available Blood Components</label>
          <div className="flex flex-wrap gap-2">
            {BLOOD_COMPONENTS.filter((c) => c !== 'Hospital Specified').map((comp) => (
              <button
                key={comp}
                type="button"
                onClick={() => toggleComponent(comp)}
                className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                  components.includes(comp)
                    ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                    : 'border-slate-700 text-[#94A3B8]'
                }`}
              >
                {comp}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs text-[#94A3B8] mb-1">Verification Notes & Accreditation Summary</label>
          <textarea
            rows={2}
            value={documentSummary}
            onChange={(e) => setDocumentSummary(e.target.value)}
            placeholder="NABH accreditation, e-RaktKosh ID, or SBTC renewal details for Super Admin review"
            className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[#3B82F6] hover:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          {saving ? 'Submitting...' : 'Submit for Admin Verification'}
        </button>
      </form>

      {/* Verification Submissions History */}
      <div className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">Your Verification Submissions</h2>
        {records.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">No verification submissions recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-800">
            {records.map((rec) => (
              <div key={rec.recordId} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold text-white">{rec.hospitalName}</div>
                  <div className="text-[#94A3B8]">
                    License: {rec.licenseNumber} · Authority: {rec.registrationAuthority}
                  </div>
                  {rec.reviewNotes && <div className="text-slate-300 mt-1">Review note: {rec.reviewNotes}</div>}
                </div>
                <span className="inline-flex items-center gap-1 font-semibold capitalize text-white">
                  {rec.status === 'verified' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-400" />
                  )}
                  {rec.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
