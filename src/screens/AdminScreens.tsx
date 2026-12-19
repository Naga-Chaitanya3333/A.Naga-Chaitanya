import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  BarChart3,
  Bot,
  CheckCircle2,
  XCircle,
  Ban,
  RotateCcw,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  Users,
  Sparkles,
} from 'lucide-react';
import {
  AbuseReport,
  AdminAuditLog,
  AppLanguage,
  BLOOD_GROUPS,
  BloodRequest,
  DonorProfile,
  DonorResponse,
  HospitalProfile,
  SystemConfig,
  UserProfile,
  VerificationRecord,
} from '../types/models';
import { useAuth } from '../hooks/useAuth';
import {
  adminFetchAllDashboardData,
  adminGrantAdminAccess,
  adminReviewHospitalVerification,
  adminSaveSystemConfig,
  adminToggleUserSuspension,
  adminUpdateBloodRequestStatus,
  adminUpdateReportStatus,
  getSystemConfig,
} from '../services/firestoreService';
import { askDonorProfileAssistant, generateAdminInsights } from '../services/geminiService';
import { formatIST } from '../data/indiaGeography';
import { analyzeDonorDataQuality } from '../utils/donorQuality';

interface AdminDataState {
  users: UserProfile[];
  donors: DonorProfile[];
  hospitals: HospitalProfile[];
  requests: BloodRequest[];
  responses: DonorResponse[];
  verifications: VerificationRecord[];
  reports: AbuseReport[];
  auditLogs: AdminAuditLog[];
  admins: { uid: string; email: string; grantedByUid: string }[];
}

export const AdminDashboardScreen: React.FC = () => {
  const { firebaseUser, isAdmin } = useAuth();
  const [data, setData] = useState<AdminDataState | null>(null);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [tab, setTab] = useState<'donor-quality' | 'verifications' | 'users' | 'requests' | 'reports' | 'config' | 'audit' | 'roles'>('verifications');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [aiLang, setAiLang] = useState<AppLanguage>('en');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [aiDisclaimer, setAiDisclaimer] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState('');

  const loadAll = useCallback(async () => {
    if (!firebaseUser || !isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [dash, cfg] = await Promise.all([adminFetchAllDashboardData(), getSystemConfig()]);
      setData(dash);
      setConfig(cfg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin governance data.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAdminAction = async (key: string, fn: () => Promise<void>, successMessage: string) => {
    setBusyKey(key);
    setError('');
    setMsg('');
    try {
      await fn();
      setMsg(successMessage);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin operation failed.');
    } finally {
      setBusyKey(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-red-900/50 bg-[#11182B] p-8 text-center space-y-3">
        <ShieldCheck className="w-10 h-10 text-[#EF4444] mx-auto" />
        <h1 className="font-display text-xl font-bold text-white">Super Admin Access Restricted</h1>
        <p className="text-sm text-[#94A3B8]">
          This console requires server-verified Super Admin authorization in Firestore and Firebase Authentication.
        </p>
      </div>
    );
  }

  const quality = data ? analyzeDonorDataQuality(data.donors, data.users, data.requests) : null;
  const pendingVerifications = data?.verifications.filter((v) => v.status === 'pending').length || 0;
  const qualityAlertCount = (quality?.incompleteProfiles.length || 0) + (quality?.duplicateAlerts.length || 0);

  const runDonorAssistant = async (promptText: string) => {
    if (!quality) return;
    const trimmed = promptText.trim();
    if (!trimmed) {
      setAiErr('Please enter a question or select a quick action.');
      return;
    }
    setAiBusy(true);
    setAiErr('');
    try {
      const snapshot = {
        totalDonors: quality.totalDonors,
        verifiedDonors: quality.verifiedDonors,
        unverifiedDonors: quality.unverifiedDonors,
        consentedDonors: quality.consentedDonors,
        availableDonors: quality.availableDonors,
        pausedDonors: quality.pausedDonors,
        unavailableDonors: quality.unavailableDonors,
        suspendedDonors: quality.suspendedDonors,
        bloodGroupCounts: quality.bloodGroupCounts,
        pendingVerifications,
        emergencyRequestsCount: quality.emergencyRequestsCount,
        activeRequestsCount: quality.activeRequestsCount,
        incompleteProfiles: quality.incompleteProfiles.slice(0, 25).map((item) => ({
          uid: item.donor.uid,
          bloodGroup: item.donor.bloodGroup,
          city: item.donor.city,
          district: item.donor.district,
          state: item.donor.state,
          missingFields: item.missingFields,
          invalidFields: item.invalidFields,
          isStale: item.isStale,
          suggestions: item.suggestions,
        })),
        duplicateAlerts: quality.duplicateAlerts.slice(0, 20).map((alert) => ({
          id: alert.id,
          reasons: alert.reasons,
          records: alert.donors.map((d) => ({
            uid: d.uid,
            bloodGroup: d.bloodGroup,
            city: d.city,
            district: d.district,
            state: d.state,
            medicalEligibilityStatus: d.medicalEligibilityStatus,
            availabilityStatus: d.availabilityStatus,
          })),
        })),
      };
      const res = await askDonorProfileAssistant({
        question: trimmed,
        language: aiLang,
        snapshot,
      });
      setAiReply(res.reply);
      setAiDisclaimer(res.disclaimer);
    } catch (err) {
      setAiErr(err instanceof Error ? err.message : 'Unable to reach AI Donor Profile Assistant.');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Super Admin Governance Console</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Smart donor data quality, AI review assistant, hospital verification, account moderation, and audit logs.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#11182B] px-3.5 py-2 text-xs text-white"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-4 py-2.5 text-xs text-white">
          {msg}
        </div>
      )}

      {quality && data && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Total Donors', value: quality.totalDonors, accent: 'text-white', onClick: () => setTab('donor-quality') },
            { label: 'Available Donors', value: quality.availableDonors, accent: 'text-emerald-400', onClick: () => setTab('donor-quality') },
            { label: 'Incomplete Profiles', value: quality.incompleteProfiles.length, accent: quality.incompleteProfiles.length > 0 ? 'text-amber-400' : 'text-white', onClick: () => setTab('donor-quality') },
            { label: 'Duplicate Alerts', value: quality.duplicateAlerts.length, accent: quality.duplicateAlerts.length > 0 ? 'text-[#EF4444]' : 'text-white', onClick: () => setTab('donor-quality') },
            { label: 'Pending Verifications', value: pendingVerifications, accent: pendingVerifications > 0 ? 'text-[#8B5CF6]' : 'text-white', onClick: () => setTab('verifications') },
            { label: 'Emergency Requests', value: quality.emergencyRequestsCount, accent: quality.emergencyRequestsCount > 0 ? 'text-[#EF4444]' : 'text-white', onClick: () => setTab('requests') },
          ].map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="text-left rounded-xl border border-slate-800 bg-[#11182B] hover:border-slate-600 p-3.5 transition-colors"
            >
              <div className="text-[11px] text-[#94A3B8]">{kpi.label}</div>
              <div className={`font-display text-2xl font-bold font-mono-tabular mt-1 ${kpi.accent}`}>{kpi.value}</div>
            </button>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-[#11182B] p-1.5 rounded-xl border border-slate-800">
        {[
          { id: 'verifications' as const, label: `Verifications (${pendingVerifications})` },
          { id: 'donor-quality' as const, label: `Donor Quality & AI (${qualityAlertCount})` },
          { id: 'users' as const, label: `Users & Donors (${data?.users.length || 0})` },
          { id: 'requests' as const, label: `Requests (${data?.requests.length || 0})` },
          { id: 'reports' as const, label: `Abuse Reports (${data?.reports.filter((r) => r.status === 'open').length || 0})` },
          { id: 'config' as const, label: 'System Config' },
          { id: 'audit' as const, label: 'Audit Logs' },
          { id: 'roles' as const, label: 'Admin Roles' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              tab === t.id ? 'bg-[#8B5CF6] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading || !data ? (
        <div className="text-sm text-[#94A3B8]">Loading administrative records...</div>
      ) : (
        <>
          {tab === 'donor-quality' && quality && (
            <div className="space-y-6">
              {/* Distribution + Availability */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#EF4444]" />
                      Blood-Group Distribution (Registered Donors)
                    </h2>
                    <span className="text-xs font-mono-tabular text-[#94A3B8]">{quality.totalDonors} total</span>
                  </div>
                  <div className="space-y-2.5">
                    {BLOOD_GROUPS.map((bg) => {
                      const count = quality.bloodGroupCounts[bg] || 0;
                      const pct = quality.totalDonors > 0 ? Math.round((count / quality.totalDonors) * 100) : 0;
                      return (
                        <div key={bg} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="font-mono-tabular font-semibold text-white">{bg}</span>
                            <span className="font-mono-tabular text-[#94A3B8]">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#080B18] overflow-hidden">
                            <div className="h-full bg-[#EF4444]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Donor Availability &amp; Verification Status
                  </h2>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {[
                      { label: 'Available (Self-Reported)', value: quality.availableDonors, cls: 'text-emerald-400' },
                      { label: 'Paused', value: quality.pausedDonors, cls: 'text-amber-400' },
                      { label: 'Unavailable', value: quality.unavailableDonors, cls: 'text-slate-300' },
                      { label: 'Suspended', value: quality.suspendedDonors, cls: 'text-[#EF4444]' },
                      { label: 'Hospital Screened', value: quality.verifiedDonors, cls: 'text-[#3B82F6]' },
                      { label: 'Self-Reported (Unverified)', value: quality.unverifiedDonors, cls: 'text-amber-300' },
                    ].map((row) => (
                      <div key={row.label} className="rounded-lg border border-slate-800 bg-[#080B18] p-3">
                        <div className="text-[11px] text-[#94A3B8]">{row.label}</div>
                        <div className={`text-xl font-bold font-mono-tabular mt-1 ${row.cls}`}>{row.value}</div>
                      </div>
                    ))}
                  </div>
                  <div className="text-[11px] text-[#94A3B8] pt-2 border-t border-slate-800">
                    Consented to notify: <strong className="text-white font-mono-tabular">{quality.consentedDonors}</strong> / {quality.totalDonors} donors. Availability is self-reported and medical eligibility must always be verified by a licensed blood bank.
                  </div>
                </div>
              </div>

              {/* Gemini AI Donor Profile Assistant */}
              <div className="rounded-xl border border-[#8B5CF6]/40 bg-[#11182B] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#8B5CF6]" />
                      Gemini AI Donor Profile Assistant
                    </h2>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
                      Privacy-safe summaries, incomplete-record explanations, and review suggestions. Phone numbers and emails are never sent to AI.
                    </p>
                  </div>
                  <select
                    aria-label="Assistant language"
                    value={aiLang}
                    onChange={(e) => setAiLang(e.target.value as AppLanguage)}
                    className="rounded-lg border border-slate-700 bg-[#080B18] px-3 py-1.5 text-xs text-white"
                  >
                    <option value="en">English</option>
                    <option value="te">తెలుగు (Telugu)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { label: 'Summarize Donor Pool', prompt: 'Summarize the current donor pool, blood-group coverage, and verification breakdown concisely.' },
                    { label: 'Explain Incomplete Profiles', prompt: 'Explain the incomplete donor profiles and suggest safe follow-up actions for admins without modifying data.' },
                    { label: 'Review Duplicate Alerts', prompt: 'Review the potential duplicate donor alerts and recommend what a human admin should verify before taking any action.' },
                    { label: 'Suggest Review Priorities', prompt: 'Prioritize which data-quality and verification tasks admins should handle first given current emergency requests.' },
                  ].map((qa) => (
                    <button
                      key={qa.label}
                      type="button"
                      disabled={aiBusy}
                      onClick={() => {
                        setAiQuestion(qa.prompt);
                        void runDonorAssistant(qa.prompt);
                      }}
                      className="rounded-lg border border-slate-700 bg-[#080B18] hover:border-[#8B5CF6] px-3 py-1.5 text-xs text-slate-200 disabled:opacity-50"
                    >
                      {qa.label}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runDonorAssistant(aiQuestion);
                  }}
                  className="flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={aiQuestion}
                    onChange={(e) => setAiQuestion(e.target.value)}
                    placeholder="Ask about donor pool coverage, incomplete fields, or duplicate review steps..."
                    className="flex-1 rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white placeholder:text-slate-500"
                  />
                  <button
                    type="submit"
                    disabled={aiBusy || !aiQuestion.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    {aiBusy ? 'Analyzing...' : 'Ask AI'}
                  </button>
                </form>

                {aiErr && (
                  <div className="rounded-lg border border-red-800/60 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                    {aiErr}
                  </div>
                )}

                {aiReply && (
                  <div className="rounded-lg border border-slate-800 bg-[#080B18] p-4 space-y-2">
                    <div className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">{aiReply}</div>
                    <div className="text-[11px] text-amber-300/90 pt-2 border-t border-slate-800">
                      {aiDisclaimer || 'Human review required. AI does not modify donor records or make medical eligibility decisions.'}
                    </div>
                  </div>
                )}
              </div>

              {/* Incomplete Donor Profiles */}
              <div className="rounded-xl border border-slate-800 bg-[#11182B] overflow-hidden">
                <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-400" />
                      Incomplete Donor Profiles ({quality.incompleteProfiles.length})
                    </h2>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
                      Read-only review — records are never automatically modified. Ask donors to confirm or update missing details.
                    </p>
                  </div>
                </div>
                {quality.incompleteProfiles.length === 0 ? (
                  <div className="p-8 text-center text-sm text-emerald-400">
                    All registered donor profiles currently meet completeness checks.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800">
                    {quality.incompleteProfiles.map((item) => (
                      <div key={item.donor.uid} className="p-4 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-white">
                            <span className="text-[#EF4444] font-mono-tabular">{item.donor.bloodGroup}</span> · {item.donor.displayName || 'Unnamed Donor'}{' '}
                            <span className="font-normal text-[#94A3B8]">
                              ({item.donor.city || 'No city'}, {item.donor.state || 'No state'})
                            </span>
                          </div>
                          <span className="font-mono-tabular text-[11px] text-slate-400">UID: {item.donor.uid}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {item.missingFields.map((f) => (
                            <span key={`m_${f}`} className="rounded border border-amber-700/60 bg-amber-950/40 px-2 py-0.5 text-[11px] text-amber-300">
                              Missing: {f}
                            </span>
                          ))}
                          {item.invalidFields.map((f) => (
                            <span key={`i_${f}`} className="rounded border border-red-700/60 bg-red-950/40 px-2 py-0.5 text-[11px] text-red-300">
                              Invalid: {f}
                            </span>
                          ))}
                          {item.isStale && (
                            <span className="rounded border border-slate-600 bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-200">
                              Stale (&gt;180 days)
                            </span>
                          )}
                        </div>
                        {item.suggestions.length > 0 && (
                          <ul className="list-disc list-inside text-[#94A3B8] space-y-0.5">
                            {item.suggestions.map((s) => (
                              <li key={s}>{s}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Duplicate Record Alerts */}
              <div className="rounded-xl border border-slate-800 bg-[#11182B] overflow-hidden">
                <div className="p-5 border-b border-slate-800">
                  <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#EF4444]" />
                    Potential Duplicate Record Alerts ({quality.duplicateAlerts.length})
                  </h2>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Human review required — records are never automatically merged or deleted. Verify identity independently before any action.
                  </p>
                </div>
                {quality.duplicateAlerts.length === 0 ? (
                  <div className="p-8 text-center text-sm text-emerald-400">
                    No potential duplicate donor records detected.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800">
                    {quality.duplicateAlerts.map((alert) => (
                      <div key={alert.id} className="p-4 space-y-3 text-xs">
                        <div className="flex flex-wrap gap-1.5">
                          {alert.reasons.map((r) => (
                            <span key={r} className="rounded border border-red-800/60 bg-red-950/40 px-2 py-0.5 text-[11px] text-red-200">
                              {r}
                            </span>
                          ))}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {alert.donors.map((d) => (
                            <div key={d.uid} className="rounded-lg border border-slate-800 bg-[#080B18] p-3 space-y-1">
                              <div className="font-semibold text-white">
                                <span className="text-[#EF4444] font-mono-tabular">{d.bloodGroup}</span> · {d.displayName}
                              </div>
                              <div className="text-[#94A3B8]">
                                {d.city}, {d.district}, {d.state} {d.pincode ? `· ${d.pincode}` : ''}
                              </div>
                              {d.email && <div className="text-slate-400">Account: {d.email}</div>}
                              <div className="flex flex-wrap justify-between gap-2 text-[11px] pt-1 border-t border-slate-800/80 text-slate-400">
                                <span className="capitalize">
                                  {d.medicalEligibilityStatus === 'hospital_screened' ? 'Hospital Screened' : 'Self-Reported'} · {d.availabilityStatus}
                                </span>
                                <span className="font-mono-tabular">{d.uid}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'verifications' && (
            <div className="rounded-xl border border-slate-800 bg-[#11182B] divide-y divide-slate-800">
              {data.verifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#94A3B8]">No hospital verification requests yet.</div>
              ) : (
                data.verifications.map((rec) => (
                  <div key={rec.recordId} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-white">
                        {rec.hospitalName} · <span className="capitalize text-[#8B5CF6]">{rec.status}</span>
                      </div>
                      <div className="text-xs text-[#94A3B8]">
                        License: {rec.licenseNumber} · Authority: {rec.registrationAuthority}
                      </div>
                      <div className="text-xs text-slate-400">{rec.documentSummary}</div>
                    </div>
                    {rec.status === 'pending' && firebaseUser && (
                      <div className="flex gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyKey === `ver_${rec.recordId}`}
                          onClick={() =>
                            runAdminAction(
                              `ver_${rec.recordId}`,
                              () =>
                                adminReviewHospitalVerification({
                                  record: rec,
                                  decision: 'verified',
                                  reviewNotes: 'Approved by Super Admin',
                                  actorUid: firebaseUser.uid,
                                  actorEmail: firebaseUser.email || '',
                                }),
                              `Verified ${rec.hospitalName}`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verify
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `ver_${rec.recordId}`}
                          onClick={() =>
                            runAdminAction(
                              `ver_${rec.recordId}`,
                              () =>
                                adminReviewHospitalVerification({
                                  record: rec,
                                  decision: 'rejected',
                                  reviewNotes: 'License documentation incomplete',
                                  actorUid: firebaseUser.uid,
                                  actorEmail: firebaseUser.email || '',
                                }),
                              `Rejected ${rec.hospitalName}`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-red-800/70 px-3 py-1.5 text-xs text-red-300 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'users' && (
            <div className="rounded-xl border border-slate-800 bg-[#11182B] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-[#94A3B8]">
                  <tr>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {data.users.map((u) => (
                    <tr key={u.uid} className="hover:bg-[#080B18]/40">
                      <td className="py-3 px-4">
                        <div className="font-medium text-white">{u.displayName}</div>
                        <div className="text-[#94A3B8]">{u.email}</div>
                      </td>
                      <td className="py-3 px-4 capitalize text-white">{u.role}</td>
                      <td className="py-3 px-4 text-[#94A3B8]">{u.city}, {u.state}</td>
                      <td className="py-3 px-4">
                        <span className={u.suspended ? 'text-[#EF4444]' : 'text-emerald-400'}>
                          {u.suspended ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {firebaseUser && u.uid !== firebaseUser.uid && (
                          <button
                            type="button"
                            disabled={busyKey === `usr_${u.uid}`}
                            onClick={() =>
                              runAdminAction(
                                `usr_${u.uid}`,
                                () =>
                                  adminToggleUserSuspension(
                                    u.uid,
                                    !u.suspended,
                                    firebaseUser.uid,
                                    firebaseUser.email || ''
                                  ),
                                `${!u.suspended ? 'Suspended' : 'Reinstated'} ${u.displayName}`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-white hover:border-[#8B5CF6] disabled:opacity-50"
                          >
                            {u.suspended ? <RotateCcw className="w-3 h-3" /> : <Ban className="w-3 h-3 text-red-400" />}
                            {u.suspended ? 'Reinstate' : 'Suspend'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'requests' && (
            <div className="rounded-xl border border-slate-800 bg-[#11182B] divide-y divide-slate-800">
              {data.requests.map((r) => (
                <div key={r.requestId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-white">
                      <span className="text-[#EF4444] font-mono-tabular">{r.bloodGroup}</span> · {r.hospitalName} ({r.city}, {r.state})
                    </div>
                    <div className="text-[#94A3B8]">
                      Status: <strong className="text-white">{r.status}</strong> · Urgency: {r.urgency} · Responses: {r.responseCount}
                    </div>
                  </div>
                  {firebaseUser && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-slate-400">{r.requestId}</span>
                      {!['Completed', 'Cancelled', 'Expired'].includes(r.status) && (
                        <>
                          <button
                            type="button"
                            disabled={busyKey === `req_${r.requestId}`}
                            onClick={() =>
                              runAdminAction(
                                `req_${r.requestId}`,
                                () => adminUpdateBloodRequestStatus(r.requestId, 'Expired', firebaseUser.uid, firebaseUser.email || ''),
                                `Marked ${r.requestId} as Expired`
                              )
                            }
                            className="rounded-lg border border-slate-700 px-2.5 py-1 text-slate-300 hover:border-amber-500 disabled:opacity-50"
                          >
                            Expire
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `req_${r.requestId}`}
                            onClick={() =>
                              runAdminAction(
                                `req_${r.requestId}`,
                                () => adminUpdateBloodRequestStatus(r.requestId, 'Cancelled', firebaseUser.uid, firebaseUser.email || ''),
                                `Cancelled request ${r.requestId}`
                              )
                            }
                            className="rounded-lg border border-red-800/70 px-2.5 py-1 text-red-300 hover:bg-red-950/30 disabled:opacity-50"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'reports' && (
            <div className="rounded-xl border border-slate-800 bg-[#11182B] divide-y divide-slate-800">
              {data.reports.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#94A3B8]">No suspicious activity reports filed.</div>
              ) : (
                data.reports.map((rep) => (
                  <div key={rep.reportId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-white">
                        {rep.targetType} ({rep.targetId}) · <span className="text-amber-400 capitalize">{rep.status}</span>
                      </div>
                      <div className="text-[#94A3B8]">{rep.reason}</div>
                    </div>
                    {firebaseUser && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busyKey === `rep_${rep.reportId}`}
                          onClick={() =>
                            runAdminAction(
                              `rep_${rep.reportId}`,
                              () => adminUpdateReportStatus(rep.reportId, 'resolved', firebaseUser.uid, firebaseUser.email || ''),
                              `Resolved report ${rep.reportId}`
                            )
                          }
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-white disabled:opacity-50"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `rep_${rep.reportId}`}
                          onClick={() =>
                            runAdminAction(
                              `rep_${rep.reportId}`,
                              () => adminUpdateReportStatus(rep.reportId, 'dismissed', firebaseUser.uid, firebaseUser.email || ''),
                              `Dismissed report ${rep.reportId}`
                            )
                          }
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-[#94A3B8] disabled:opacity-50"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'config' && config && firebaseUser && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAdminAction(
                  'cfg_save',
                  () =>
                    adminSaveSystemConfig(
                      {
                        maxActiveRequestsPerUser: config.maxActiveRequestsPerUser,
                        notificationCooldownMinutes: config.notificationCooldownMinutes,
                        locationShareMaxHours: config.locationShareMaxHours,
                        emergencyNotice: config.emergencyNotice,
                      },
                      firebaseUser.uid,
                      firebaseUser.email || ''
                    ),
                  'System safety & rate-limit configuration saved.'
                );
              }}
              className="rounded-xl border border-slate-800 bg-[#11182B] p-6 space-y-4 max-w-xl"
            >
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Max Active Requests Per User</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={config.maxActiveRequestsPerUser}
                  onChange={(e) => setConfig({ ...config, maxActiveRequestsPerUser: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Donor Notification Cooldown (Minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={config.notificationCooldownMinutes}
                  onChange={(e) => setConfig({ ...config, notificationCooldownMinutes: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Max Donor Location Share Window (Hours)</label>
                <input
                  type="number"
                  min={1}
                  max={72}
                  value={config.locationShareMaxHours}
                  onChange={(e) => setConfig({ ...config, locationShareMaxHours: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Emergency Guidance Banner</label>
                <input
                  type="text"
                  maxLength={300}
                  value={config.emergencyNotice}
                  onChange={(e) => setConfig({ ...config, emergencyNotice: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busyKey === 'cfg_save'}
                className="rounded-lg bg-[#8B5CF6] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busyKey === 'cfg_save' ? 'Saving...' : 'Save Configuration'}
              </button>
            </form>
          )}

          {tab === 'audit' && (
            <div className="rounded-xl border border-slate-800 bg-[#11182B] divide-y divide-slate-800">
              {data.auditLogs.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#94A3B8]">No audit entries logged yet.</div>
              ) : (
                data.auditLogs.map((log) => (
                  <div key={log.logId} className="p-4 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-white">{log.action} · {log.targetCollection}</div>
                      <div className="text-[#94A3B8]">{log.summary} · By {log.actorEmail}</div>
                    </div>
                    <span className="text-slate-400 font-mono-tabular whitespace-nowrap">{formatIST(log.createdAt)}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'roles' && firebaseUser && (
            <div className="rounded-xl border border-slate-800 bg-[#11182B] p-6 space-y-5 max-w-xl">
              <div>
                <h2 className="text-sm font-semibold text-white">Authorized Super Admins</h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Granting Super Admin requires the target user&apos;s verified Firebase UID and email.
                </p>
              </div>
              <div className="space-y-2 text-xs">
                {data.admins.map((a) => (
                  <div key={a.uid} className="p-2.5 rounded-lg border border-slate-800 bg-[#080B18] flex justify-between">
                    <span className="text-white">{a.email}</span>
                    <span className="font-mono-tabular text-[#94A3B8]">{a.uid}</span>
                  </div>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await runAdminAction(
                    'grant_admin',
                    async () => {
                      await adminGrantAdminAccess(newAdminUid.trim(), newAdminEmail.trim(), firebaseUser.uid, firebaseUser.email || '');
                      setNewAdminUid('');
                      setNewAdminEmail('');
                    },
                    'Granted Super Admin access.'
                  );
                }}
                className="space-y-3 pt-3 border-t border-slate-800"
              >
                <input
                  type="text"
                  required
                  placeholder="Target Firebase UID"
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white font-mono-tabular"
                />
                <input
                  type="email"
                  required
                  placeholder="Target Verified Email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={busyKey === 'grant_admin'}
                  className="rounded-lg bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {busyKey === 'grant_admin' ? 'Authorizing...' : 'Authorize Admin'}
                </button>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export const AdminAnalyticsScreen: React.FC = () => {
  const { firebaseUser, isAdmin } = useAuth();
  const [data, setData] = useState<AdminDataState | null>(null);
  const [aiInsight, setAiInsight] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    if (!firebaseUser || !isAdmin) return;
    adminFetchAllDashboardData().then(setData).catch(() => undefined);
  }, [firebaseUser, isAdmin]);

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-red-900/50 bg-[#11182B] p-8 text-center">
        <h1 className="font-display text-xl font-bold text-white">Admin Analytics Restricted</h1>
        <p className="text-sm text-[#94A3B8] mt-2">Authorized Super Admin privileges required.</p>
      </div>
    );
  }

  const totalUsers = data?.users.length || 0;
  const totalDonors = data?.donors.length || 0;
  const verifiedHospitals = data?.hospitals.filter((h) => h.verificationStatus === 'verified').length || 0;
  const totalRequests = data?.requests.length || 0;
  const activeRequests = data?.requests.filter((r) => !['Completed', 'Cancelled', 'Expired'].includes(r.status)).length || 0;
  const completedRequests = data?.requests.filter((r) => r.status === 'Completed').length || 0;
  const cancelledRequests = data?.requests.filter((r) => r.status === 'Cancelled').length || 0;
  const acceptedResponses = data?.responses.filter((r) => r.status !== 'declined').length || 0;
  const responseRate = totalRequests > 0 ? Math.round((acceptedResponses / totalRequests) * 100) : 0;

  const quality = data ? analyzeDonorDataQuality(data.donors, data.users, data.requests) : null;
  const stateCounts: Record<string, number> = {};
  const bgCounts: Record<string, number> = {};
  for (const bg of BLOOD_GROUPS) bgCounts[bg] = 0;
  for (const r of data?.requests || []) {
    stateCounts[r.state] = (stateCounts[r.state] || 0) + 1;
    bgCounts[r.bloodGroup] = (bgCounts[r.bloodGroup] || 0) + 1;
  }

  const handleGenerateInsights = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const res = await generateAdminInsights({
        totalUsers,
        totalDonors,
        verifiedHospitals,
        totalRequests,
        activeRequests,
        completedRequests,
        cancelledRequests,
        donorResponseRatePercent: responseRate,
        stateDistribution: stateCounts,
        bloodGroupDistribution: bgCounts,
        openReportsCount: data?.reports.filter((r) => r.status === 'open').length || 0,
      });
      setAiInsight(res.summary);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI insights.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-[#3B82F6]" />
            Aggregate Operational Analytics
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Privacy-conscious aggregate operational metrics — zero personal medical data exposed.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerateInsights}
          disabled={aiLoading}
          className="inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2.5 text-xs font-semibold text-white"
        >
          <Bot className="w-4 h-4" />
          {aiLoading ? 'Analyzing Trends...' : 'Generate Gemini AI Insights'}
        </button>
      </div>

      {aiError && <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200">{aiError}</div>}
      {aiInsight && (
        <div className="rounded-xl border border-[#8B5CF6]/40 bg-[#11182B] p-5 space-y-2">
          <div className="text-xs font-semibold text-[#8B5CF6]">Gemini Operational Summary (Anonymized Aggregate Data)</div>
          <div className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">{aiInsight}</div>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Users', value: totalUsers },
          { label: 'Registered Donors', value: totalDonors },
          { label: 'Verified Hospitals', value: verifiedHospitals },
          { label: 'Donor Response Rate', value: `${responseRate}%` },
          { label: 'Total Requests', value: totalRequests },
          { label: 'Active Requests', value: activeRequests },
          { label: 'Completed Requests', value: completedRequests },
          { label: 'Cancelled Requests', value: cancelledRequests },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-800 bg-[#11182B] p-4">
            <div className="text-xs text-[#94A3B8]">{kpi.label}</div>
            <div className="font-display text-2xl font-bold text-white font-mono-tabular mt-1">{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Distributions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">Blood-Group-Wise Request Distribution</h2>
          <div className="space-y-2.5">
            {BLOOD_GROUPS.map((bg) => {
              const count = bgCounts[bg] || 0;
              const pct = totalRequests > 0 ? Math.round((count / totalRequests) * 100) : 0;
              return (
                <div key={bg} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-mono-tabular font-semibold text-white">{bg}</span>
                    <span className="font-mono-tabular text-[#94A3B8]">{count} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#080B18] overflow-hidden">
                    <div className="h-full bg-[#EF4444]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">State-Wise Request Distribution</h2>
          {Object.keys(stateCounts).length === 0 ? (
            <p className="text-xs text-[#94A3B8]">No request volume recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {Object.entries(stateCounts)
                .sort((a, b) => b[1] - a[1])
                .map(([st, count]) => {
                  const pct = totalRequests > 0 ? Math.round((count / totalRequests) * 100) : 0;
                  return (
                    <div key={st} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-white">{st}</span>
                        <span className="font-mono-tabular text-[#94A3B8]">{count} ({pct}%)</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#080B18] overflow-hidden">
                        <div className="h-full bg-[#3B82F6]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      {quality && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">Registered Donor Blood-Group Distribution</h2>
            <div className="space-y-2.5">
              {BLOOD_GROUPS.map((bg) => {
                const count = quality.bloodGroupCounts[bg] || 0;
                const pct = quality.totalDonors > 0 ? Math.round((count / quality.totalDonors) * 100) : 0;
                return (
                  <div key={bg} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-mono-tabular font-semibold text-white">{bg}</span>
                      <span className="font-mono-tabular text-[#94A3B8]">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#080B18] overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">Donor Availability &amp; Verification Breakdown</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                { label: 'Available', value: quality.availableDonors, cls: 'text-emerald-400' },
                { label: 'Paused', value: quality.pausedDonors, cls: 'text-amber-400' },
                { label: 'Unavailable', value: quality.unavailableDonors, cls: 'text-slate-300' },
                { label: 'Suspended', value: quality.suspendedDonors, cls: 'text-[#EF4444]' },
                { label: 'Hospital Screened', value: quality.verifiedDonors, cls: 'text-[#3B82F6]' },
                { label: 'Self-Reported', value: quality.unverifiedDonors, cls: 'text-amber-300' },
                { label: 'Incomplete Profiles', value: quality.incompleteProfiles.length, cls: 'text-amber-400' },
                { label: 'Duplicate Alerts', value: quality.duplicateAlerts.length, cls: 'text-[#EF4444]' },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border border-slate-800 bg-[#080B18] p-3">
                  <div className="text-[11px] text-[#94A3B8]">{item.label}</div>
                  <div className={`text-lg font-bold font-mono-tabular mt-0.5 ${item.cls}`}>{item.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
