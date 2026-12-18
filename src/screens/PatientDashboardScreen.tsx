import React, { useEffect, useState, useCallback } from 'react';
import { PlusCircle, Phone, XCircle, RefreshCw, Search } from 'lucide-react';
import { BloodRequest, DonorResponse, ScreenRoute } from '../types/models';
import { useAuth } from '../hooks/useAuth';
import {
  listDonorResponsesForRequest,
  listMyBloodRequests,
  updateBloodRequestByRequester,
} from '../services/firestoreService';
import { formatIST } from '../data/indiaGeography';

export const PatientDashboardScreen: React.FC<{
  onNavigate: (route: ScreenRoute) => void;
  onSelectRequest: (req: BloodRequest) => void;
}> = ({ onNavigate, onSelectRequest }) => {
  const { firebaseUser } = useAuth();
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [responsesMap, setResponsesMap] = useState<Record<string, DonorResponse[]>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError('');
    try {
      const myReqs = await listMyBloodRequests(firebaseUser.uid);
      setRequests(myReqs);
      const map: Record<string, DonorResponse[]> = {};
      await Promise.all(
        myReqs.slice(0, 10).map(async (r) => {
          map[r.requestId] = await listDonorResponsesForRequest({
            requestId: r.requestId,
            viewerUid: firebaseUser.uid,
            isRequestOwner: true,
          }).catch(() => []);
        })
      );
      setResponsesMap(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your blood requests.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCancel = async (req: BloodRequest) => {
    setBusyId(req.requestId);
    setError('');
    try {
      await updateBloodRequestByRequester(req.requestId, { status: 'Cancelled' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel request.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Patient & Requester Console</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Track your blood requests and contact donors who have voluntarily consented to connect.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onNavigate('blood-search')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#11182B] px-3.5 py-2 text-xs font-medium text-white hover:border-[#8B5CF6]"
          >
            <Search className="w-3.5 h-3.5" />
            Find Donors
          </button>
          <button
            type="button"
            onClick={() => onNavigate('emergency-request')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#EF4444] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600"
          >
            <PlusCircle className="w-4 h-4" />
            New Request
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-800/60 bg-red-950/40 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-6 text-sm text-[#94A3B8] flex items-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" />
          Loading your requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-8 text-center space-y-3">
          <h2 className="text-base font-semibold text-white">No Blood Requests Created Yet</h2>
          <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
            Create an emergency or scheduled blood request with your treating hospital details to alert nearby consenting donors.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('emergency-request')}
            className="rounded-lg bg-[#EF4444] px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-600"
          >
            Create Blood Request
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const isTerminal = ['Completed', 'Cancelled', 'Expired'].includes(req.status);
            const responses = (responsesMap[req.requestId] || []).filter((r) => r.status !== 'declined');
            return (
              <div key={req.requestId} className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-base font-semibold text-white">
                      <span className="text-[#EF4444] font-mono-tabular">{req.bloodGroup}</span>
                      <span aria-hidden="true">·</span>
                      <span>{req.patientName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-xs font-normal text-[#94A3B8]">{req.status}</span>
                    </div>
                    <div className="text-xs text-[#94A3B8] flex flex-wrap items-center gap-2">
                      <span>{req.hospitalName}, {req.city}, {req.state}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{req.unitsRequired} unit(s) ({req.component})</span>
                      <span aria-hidden="true">·</span>
                      <span>Needed: {req.requiredDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatIST(req.createdAt)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectRequest(req)}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-white hover:border-[#8B5CF6]"
                    >
                      Details
                    </button>
                    {!isTerminal && (
                      <button
                        type="button"
                        disabled={busyId === req.requestId}
                        onClick={() => handleCancel(req)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-800/70 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-950/40"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                {/* Consenting Donor Responses */}
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  <div className="text-xs font-medium text-[#94A3B8]">
                    Consenting Donor Responses ({responses.length})
                  </div>
                  {responses.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      Waiting for nearby donors to respond. You can also search donors manually.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {responses.map((resp) => (
                        <div
                          key={resp.responseId}
                          className="rounded-lg border border-slate-800 bg-[#080B18] p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-white truncate">
                              {resp.donorName} · {resp.donorBloodGroup}
                            </div>
                            <div className="text-xs text-[#94A3B8]">
                              {resp.donorCity} · {resp.status}
                            </div>
                            {resp.message && (
                              <div className="text-xs text-slate-400 mt-1 truncate">{resp.message}</div>
                            )}
                          </div>
                          {resp.consentToShareContact && resp.sharedPhone ? (
                            <a
                              href={`tel:${resp.sharedPhone}`}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-300 whitespace-nowrap shrink-0"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              {resp.sharedPhone}
                            </a>
                          ) : (
                            <span className="text-[11px] text-[#94A3B8]">Hospital Desk Coordination</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
