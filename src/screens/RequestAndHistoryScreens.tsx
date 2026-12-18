import React, { useEffect, useState, useCallback } from 'react';
import { Bell, Check, Trash2, ArrowLeft, Flag, Phone, Activity, FileCheck2 } from 'lucide-react';
import {
  BloodRequest,
  BloodRequestContact,
  DonorResponse,
  NotificationItem,
  REQUEST_STATUSES,
  ScreenRoute,
} from '../types/models';
import { useAuth } from '../hooks/useAuth';
import {
  deleteNotification,
  getBloodRequestContact,
  listActiveBloodRequests,
  listDonorResponsesForRequest,
  listMyBloodRequests,
  listMyDonorResponses,
  listMyNotifications,
  markNotificationRead,
  submitAbuseReport,
} from '../services/firestoreService';
import { formatIST } from '../data/indiaGeography';

export const RequestDetailsScreen: React.FC<{
  request: BloodRequest | null;
  onNavigate: (route: ScreenRoute) => void;
}> = ({ request, onNavigate }) => {
  const { firebaseUser, isAdmin, hospitalProfile } = useAuth();
  const [contact, setContact] = useState<BloodRequestContact | null>(null);
  const [responses, setResponses] = useState<DonorResponse[]>([]);
  const [reported, setReported] = useState(false);
  const [reportError, setReportError] = useState('');

  useEffect(() => {
    if (!request || !firebaseUser) return;
    const isOwner = firebaseUser.uid === request.requesterUid;
    const isVerifiedHosp = hospitalProfile?.verificationStatus === 'verified';
    if (isOwner || isAdmin || isVerifiedHosp) {
      getBloodRequestContact(request.requestId).then(setContact);
    } else {
      setContact(null);
    }
    listDonorResponsesForRequest({
      requestId: request.requestId,
      viewerUid: firebaseUser.uid,
      isRequestOwner: isOwner,
      isVerifiedHospital: isVerifiedHosp,
      isAdmin,
    })
      .then(setResponses)
      .catch(() => setResponses([]));
  }, [request, firebaseUser, isAdmin, hospitalProfile?.verificationStatus]);

  if (!request) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#11182B] p-8 text-center space-y-3">
        <p className="text-sm text-[#94A3B8]">Select a blood request to inspect full details and coordination status.</p>
        <button
          type="button"
          onClick={() => onNavigate('request-tracking')}
          className="rounded-lg bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white"
        >
          Go to Request Tracking
        </button>
      </div>
    );
  }

  const handleReport = async () => {
    if (!firebaseUser || reported) return;
    setReportError('');
    try {
      await submitAbuseReport({
        reporterUid: firebaseUser.uid,
        targetType: 'blood_request',
        targetId: request.requestId,
        reason: 'Suspicious or duplicate request flagged from Request Details',
      });
      setReported(true);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to submit report.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('request-tracking')}
        className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] hover:text-white"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Request Tracking
      </button>

      <div className="rounded-2xl border border-slate-800 bg-[#11182B] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs text-[#94A3B8] font-mono-tabular">Request ID: {request.requestId}</div>
            <h1 className="font-display text-2xl font-bold text-white mt-1">
              <span className="text-[#EF4444] font-mono-tabular">{request.bloodGroup}</span> · {request.hospitalName}
            </h1>
            <p className="text-sm text-[#94A3B8] mt-1">
              {request.hospitalLocation} · {request.city}, {request.district}, {request.state}
            </p>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold text-[#8B5CF6]">{request.status}</div>
            <div className="text-xs text-[#94A3B8] capitalize">Urgency: {request.urgency}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-800 text-xs">
          <div>
            <div className="text-[#94A3B8]">Patient</div>
            <div className="text-white font-medium mt-0.5">{request.patientName}</div>
          </div>
          <div>
            <div className="text-[#94A3B8]">Units & Component</div>
            <div className="text-white font-medium mt-0.5 font-mono-tabular">
              {request.unitsRequired} · {request.component}
            </div>
          </div>
          <div>
            <div className="text-[#94A3B8]">Required Date</div>
            <div className="text-white font-medium mt-0.5 font-mono-tabular">{request.requiredDate}</div>
          </div>
          <div>
            <div className="text-[#94A3B8]">Hospital Stock Verified</div>
            <div className="text-white font-medium mt-0.5">
              {request.hospitalVerifiedAvailability ? 'Verified by Hospital' : 'Pending Verification'}
            </div>
          </div>
        </div>

        {request.additionalInfo && (
          <div className="rounded-lg border border-slate-800 bg-[#080B18] p-3.5 text-xs text-slate-300">
            {request.additionalInfo}
          </div>
        )}

        {contact && (
          <div className="rounded-lg border border-emerald-800/50 bg-emerald-950/20 p-3.5 flex items-center justify-between text-xs">
            <span className="text-emerald-200">Authorized Contact Phone: {contact.contactPhone}</span>
            <a
              href={`tel:${contact.contactPhone}`}
              className="inline-flex items-center gap-1 text-emerald-300 font-semibold hover:underline"
            >
              <Phone className="w-3.5 h-3.5" />
              Call
            </a>
          </div>
        )}

        {reportError && <div className="text-xs text-red-300">{reportError}</div>}

        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
          <span className="text-xs text-[#94A3B8]">Created: {formatIST(request.createdAt)}</span>
          <button
            type="button"
            disabled={reported}
            onClick={handleReport}
            className="inline-flex items-center gap-1.5 text-xs text-red-300 hover:text-red-200 disabled:opacity-50"
          >
            <Flag className="w-3.5 h-3.5" />
            {reported ? 'Flagged for Admin Review' : 'Report Suspicious Request'}
          </button>
        </div>
      </div>

      {/* Responses visible to authorized owner/donor/hospital */}
      {responses.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Donor Responses ({responses.length})</h2>
          <div className="divide-y divide-slate-800">
            {responses.map((r) => (
              <div key={r.responseId} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-white">{r.donorName}</span> · {r.donorBloodGroup} · {r.donorCity}
                </div>
                <span className="capitalize text-[#8B5CF6]">{r.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const NotificationsScreen: React.FC<{
  onRefreshUnread: () => void;
}> = ({ onRefreshUnread }) => {
  const { firebaseUser } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError('');
    try {
      const list = await listMyNotifications(firebaseUser.uid);
      setItems(list);
      onRefreshUnread();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, onRefreshUnread]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Notifications</h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Matching blood requests, donor responses, hospital verification updates, and security notices.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-[#94A3B8]">Loading notifications...</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-8 text-center space-y-2">
          <Bell className="w-8 h-8 text-[#94A3B8] mx-auto" />
          <p className="text-sm text-white font-medium">You are all caught up</p>
          <p className="text-xs text-[#94A3B8]">
            Notifications arrive when consented donors respond or matching requests need help.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] divide-y divide-slate-800">
          {items.map((n) => (
            <div key={n.notificationId} className={`p-4 flex items-start justify-between gap-4 ${n.read ? 'opacity-65' : ''}`}>
              <div className="space-y-1">
                <div className="text-sm font-semibold text-white">{n.title}</div>
                <div className="text-xs text-[#94A3B8]">{n.body}</div>
                <div className="text-[11px] text-slate-500">{formatIST(n.createdAt)}</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!n.read && (
                  <button
                    type="button"
                    onClick={async () => {
                      setError('');
                      try {
                        await markNotificationRead(n.notificationId);
                        await load();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Unable to mark notification read.');
                      }
                    }}
                    title="Mark read"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-700 text-emerald-400 hover:border-emerald-500"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    setError('');
                    try {
                      await deleteNotification(n.notificationId);
                      await load();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Unable to delete notification.');
                    }
                  }}
                  title="Delete"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-700 text-[#94A3B8] hover:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const RequestTrackingScreen: React.FC<{
  onSelectRequest: (req: BloodRequest) => void;
}> = ({ onSelectRequest }) => {
  const { firebaseUser } = useAuth();
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseUser) return;
    setLoading(true);
    Promise.all([
      listMyBloodRequests(firebaseUser.uid).catch(() => []),
      listActiveBloodRequests().catch(() => []),
    ]).then(([mine, active]) => {
      const seen = new Set<string>();
      const combined: BloodRequest[] = [];
      for (const item of [...mine, ...active]) {
        if (!seen.has(item.requestId)) {
          seen.add(item.requestId);
          combined.push(item);
        }
      }
      setRequests(combined);
      setLoading(false);
    });
  }, [firebaseUser]);

  const filtered = statusFilter === 'ALL' ? requests : requests.filter((r) => r.status === statusFilter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Request Status Tracking</h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Live lifecycle across all 8 statuses from Submitted to Hospital Coordination and Completion.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 bg-[#11182B] p-1.5 rounded-xl border border-slate-800">
        {['ALL', ...REQUEST_STATUSES].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              statusFilter === st ? 'bg-[#8B5CF6] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {st === 'ALL' ? 'All' : st}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-sm text-[#94A3B8]">Loading request tracking pipeline...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-8 text-center text-sm text-[#94A3B8]">
          No requests in this status filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((req) => (
            <div key={req.requestId} className="rounded-xl border border-slate-800 bg-[#11182B] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Activity className="w-4 h-4 text-[#EF4444]" />
                  <span className="font-mono-tabular text-[#EF4444]">{req.bloodGroup}</span>
                  <span aria-hidden="true">·</span>
                  <span>{req.hospitalName}</span>
                </div>
                <div className="text-xs text-[#94A3B8]">
                  {req.city}, {req.state} · Status: <strong className="text-white">{req.status}</strong> · Responses: <span className="font-mono-tabular">{req.responseCount}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectRequest(req)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-white hover:border-[#8B5CF6] whitespace-nowrap"
              >
                Open Timeline
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const DonationHistoryScreen: React.FC<{ onNavigate: (route: ScreenRoute) => void }> = ({ onNavigate }) => {
  const { firebaseUser, donorProfile } = useAuth();
  const [responses, setResponses] = useState<DonorResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!firebaseUser) return;
    setError('');
    listMyDonorResponses(firebaseUser.uid)
      .then(setResponses)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load donation history.'))
      .finally(() => setLoading(false));
  }, [firebaseUser]);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {error && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200">
          {error}
        </div>
      )}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Donation & Response History</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Your voluntary donor responses and hospital-confirmed donations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('donor-dashboard')}
          className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs text-white"
        >
          Donor Console
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4">
          <div className="text-xs text-[#94A3B8]">Completed Donations</div>
          <div className="font-display text-2xl font-bold text-white font-mono-tabular mt-1">
            {donorProfile?.totalDonations || 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4">
          <div className="text-xs text-[#94A3B8]">Requests Responded</div>
          <div className="font-display text-2xl font-bold text-[#8B5CF6] font-mono-tabular mt-1">
            {responses.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4">
          <div className="text-xs text-[#94A3B8]">Clinical Screening</div>
          <div className="text-sm font-semibold text-white mt-2">
            {donorProfile?.medicalEligibilityStatus === 'hospital_screened' ? 'Hospital Screened' : 'Self-Reported'}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-[#94A3B8]">Loading donation history...</div>
      ) : responses.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-8 text-center space-y-2">
          <FileCheck2 className="w-8 h-8 text-[#94A3B8] mx-auto" />
          <p className="text-sm text-white">No donor responses recorded yet.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] divide-y divide-slate-800">
          {responses.map((r) => (
            <div key={r.responseId} className="p-4 flex items-center justify-between gap-4 text-xs">
              <div>
                <div className="font-semibold text-white">
                  Request {r.requestId} · {r.donorBloodGroup}
                </div>
                <div className="text-[#94A3B8] mt-0.5">
                  {r.message || 'Voluntary donor response'} · {formatIST(r.createdAt)}
                </div>
              </div>
              <span className="capitalize font-semibold text-[#8B5CF6]">{r.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
