import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert, Bot, PhoneCall, CheckCircle2 } from 'lucide-react';
import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  BloodComponent,
  BloodGroup,
  RequestUrgency,
  ScreenRoute,
} from '../types/models';
import { useAuth } from '../hooks/useAuth';
import { INDIA_REGIONS } from '../data/indiaGeography';
import { createBloodRequestWithMatching } from '../services/firestoreService';

export const EmergencyRequestScreen: React.FC<{
  onNavigate: (route: ScreenRoute) => void;
  onOpenAI: (mode?: 'request_guide' | 'support' | 'translate') => void;
}> = ({ onNavigate, onOpenAI }) => {
  const { firebaseUser, profile, privateContact } = useAuth();
  const [patientName, setPatientName] = useState(profile?.displayName || '');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [component, setComponent] = useState<BloodComponent>('Hospital Specified');
  const [unitsRequired, setUnitsRequired] = useState(1);
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalLocation, setHospitalLocation] = useState('');
  const [stateName, setStateName] = useState(profile?.state || 'Andhra Pradesh');
  const [district, setDistrict] = useState(profile?.district || 'NTR');
  const [city, setCity] = useState(profile?.city || 'Vijayawada');
  const [pincode, setPincode] = useState(profile?.pincode || '');
  const [contactPhone, setContactPhone] = useState(privateContact?.phone || '');
  const [requiredDate, setRequiredDate] = useState(new Date().toISOString().slice(0, 10));
  const [urgency, setUrgency] = useState<RequestUrgency>('critical');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<{ requestId: string; notifiedCount: number } | null>(null);
  const hydratedProfileRef = useRef(false);
  const hydratedContactRef = useRef(false);

  useEffect(() => {
    if (profile && !hydratedProfileRef.current) {
      hydratedProfileRef.current = true;
      setPatientName((prev) => prev || profile.displayName);
      setStateName(profile.state);
      setDistrict(profile.district);
      setCity(profile.city);
      setPincode(profile.pincode || '');
    }
  }, [profile]);

  useEffect(() => {
    if (privateContact?.phone && !hydratedContactRef.current) {
      hydratedContactRef.current = true;
      setContactPhone((prev) => prev || privateContact.phone);
    }
  }, [privateContact]);

  const handleStateChange = (nextState: string) => {
    setStateName(nextState);
    const region = INDIA_REGIONS.find((r) => r.name === nextState);
    if (region?.majorCities[0]) {
      setCity(region.majorCities[0].city);
      setDistrict(region.majorCities[0].district);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      onNavigate('login');
      return;
    }
    if (profile?.suspended) {
      setError('Suspended accounts cannot submit new blood requests.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await createBloodRequestWithMatching({
        requesterUid: firebaseUser.uid,
        patientName,
        bloodGroup,
        component,
        unitsRequired,
        hospitalName,
        hospitalLocation,
        city,
        district,
        state: stateName,
        pincode,
        contactPhone,
        requiredDate,
        urgency,
        additionalInfo,
      });
      setSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create blood request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-slate-800 bg-[#11182B] p-8 text-center space-y-5">
        <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">Emergency Blood Request Submitted</h1>
        <p className="text-sm text-[#94A3B8]">
          Request ID <span className="font-mono-tabular text-white">{success.requestId}</span> is now active.{' '}
          <strong className="text-white">{success.notifiedCount}</strong> matching consented donor(s) in {stateName} were alerted.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('patient-dashboard')}
            className="rounded-lg bg-[#8B5CF6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7C3AED]"
          >
            Track in Patient Console
          </button>
          <button
            type="button"
            onClick={() => onNavigate('blood-search')}
            className="rounded-lg border border-slate-700 px-5 py-2.5 text-sm font-medium text-white hover:border-[#3B82F6]"
          >
            Search Nearby Donors
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Emergency Blood Request</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Specify exact blood group and component confirmed by your treating hospital.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenAI('request_guide')}
          className="inline-flex items-center gap-2 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-3.5 py-2 text-xs font-medium text-white hover:bg-[#8B5CF6]/25"
        >
          <Bot className="w-4 h-4 text-[#8B5CF6]" />
          AI Request Guide
        </button>
      </div>

      {/* Emergency Guidance */}
      <div className="rounded-xl border border-red-900/50 bg-red-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-100">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
          <span>
            This platform does not replace emergency clinical care or hospital blood bank crossmatching. Contact your treating hospital blood bank immediately for life-threatening emergencies.
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold whitespace-nowrap shrink-0">
          <PhoneCall className="w-3.5 h-3.5 text-[#EF4444]" />
          108 / 112
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-800 bg-[#11182B] p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Patient / Requester Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Required Blood Group</label>
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white font-semibold"
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Blood Component (Hospital Specified)</label>
            <select
              value={component}
              onChange={(e) => setComponent(e.target.value as BloodComponent)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            >
              {BLOOD_COMPONENTS.map((comp) => (
                <option key={comp} value={comp}>
                  {comp}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Units Confirmed by Hospital</label>
            <input
              type="number"
              min={1}
              max={20}
              required
              value={unitsRequired}
              onChange={(e) => setUnitsRequired(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Urgency Level</label>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as RequestUrgency)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            >
              <option value="critical">Critical (Immediate)</option>
              <option value="urgent">Urgent (Within 24 hours)</option>
              <option value="scheduled">Scheduled Surgery / Transfusion</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Required Date</label>
            <input
              type="date"
              min={todayIso}
              required
              value={requiredDate}
              onChange={(e) => setRequiredDate(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white font-mono-tabular"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Treating Hospital Name</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={hospitalName}
              onChange={(e) => setHospitalName(e.target.value)}
              placeholder="e.g. AIIMS Mangalagiri / Apollo Hospital"
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Hospital Location / Ward / Landmark</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={hospitalLocation}
              onChange={(e) => setHospitalLocation(e.target.value)}
              placeholder="e.g. MG Road, Blood Bank Counter 2"
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
            />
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

          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Attendant Contact Phone (Protected)</label>
            <input
              type="tel"
              required
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+919876543210"
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white font-mono-tabular"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-[#94A3B8] mb-1">Additional Clinical / Logistics Notes (No private medical records)</label>
          <textarea
            rows={2}
            maxLength={500}
            value={additionalInfo}
            onChange={(e) => setAdditionalInfo(e.target.value)}
            placeholder="e.g. Hospital blood bank requisition slip available at reception."
            className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-[#94A3B8] hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || Boolean(profile?.suspended)}
            className="rounded-lg bg-[#EF4444] hover:bg-red-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50"
          >
            {submitting ? 'Submitting & Alerting Donors...' : 'Submit Emergency Request'}
          </button>
        </div>
      </form>
    </div>
  );
};
