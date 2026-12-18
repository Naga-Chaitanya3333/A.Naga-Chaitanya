import React, { useEffect, useState } from 'react';
import { Activity, Building2, Droplet, MapPin, PlusCircle, Search, ArrowRight, ShieldAlert } from 'lucide-react';
import { BloodRequest, DonorProfile, HospitalProfile, ScreenRoute } from '../types/models';
import { useAuth } from '../hooks/useAuth';
import { listActiveBloodRequests, listVerifiedHospitals, searchConsentedDonors } from '../services/firestoreService';
import { formatIST } from '../data/indiaGeography';

export const MainDashboardScreen: React.FC<{
  onNavigate: (route: ScreenRoute) => void;
  onSelectRequest: (req: BloodRequest) => void;
}> = ({ onNavigate, onSelectRequest }) => {
  const { firebaseUser, profile, donorProfile, isAdmin } = useAuth();
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [donors, setDonors] = useState<DonorProfile[]>([]);
  const [hospitals, setHospitals] = useState<HospitalProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    Promise.all([
      listActiveBloodRequests().catch(() => []),
      searchConsentedDonors({ onlyAvailable: true }).catch(() => []),
      listVerifiedHospitals().catch(() => []),
    ]).then(([reqs, dons, hosps]) => {
      if (!mounted) return;
      setRequests(reqs);
      setDonors(dons);
      setHospitals(hosps);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [firebaseUser]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white">
            Welcome{profile?.displayName ? `, ${profile.displayName}` : ''}
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            {profile ? `${profile.city}, ${profile.district}, ${profile.state}` : 'India Blood Donor & Emergency Coordination Hub'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('blood-search')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#11182B] px-4 py-2.5 text-sm font-medium text-white hover:border-[#8B5CF6] transition-colors"
          >
            <Search className="w-4 h-4 text-[#8B5CF6]" />
            Find Blood Donors
          </button>
          <button
            type="button"
            onClick={() => onNavigate('emergency-request')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#EF4444] px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600 transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            New Emergency Request
          </button>
        </div>
      </div>

      {/* Emergency Guidance Strip */}
      <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-4 flex items-start gap-3 text-xs text-red-100">
        <ShieldAlert className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
        <span>
          <strong>Clinical Notice:</strong> LIFE LINK AI facilitates discovery and voluntary connection only. Transfusion compatibility, crossmatching, and donor eligibility must always be verified by your treating hospital and licensed blood bank. Call <strong>108 / 112</strong> for ambulance emergencies.
        </span>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Active Blood Requests',
            value: loading ? '—' : String(requests.length),
            sub: 'Across Indian hospitals',
            icon: <Activity className="w-4 h-4 text-[#EF4444]" />,
            route: 'request-tracking' as ScreenRoute,
          },
          {
            label: 'Consented Available Donors',
            value: loading ? '—' : String(donors.length),
            sub: 'Active & discoverable',
            icon: <Droplet className="w-4 h-4 text-[#8B5CF6]" />,
            route: 'nearby-donors' as ScreenRoute,
          },
          {
            label: 'Verified Hospitals & Banks',
            value: loading ? '—' : String(hospitals.length),
            sub: 'Admin-reviewed licenses',
            icon: <Building2 className="w-4 h-4 text-[#3B82F6]" />,
            route: 'interactive-map' as ScreenRoute,
          },
          {
            label: 'Your Donor Status',
            value: donorProfile ? (donorProfile.availabilityStatus === 'available' ? 'Available' : 'Paused') : 'Not Enrolled',
            sub: donorProfile ? `${donorProfile.bloodGroup} · ${donorProfile.city}` : 'Opt in as a donor',
            icon: <MapPin className="w-4 h-4 text-emerald-400" />,
            route: 'donor-dashboard' as ScreenRoute,
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.route)}
            className="rounded-xl border border-slate-800 bg-[#11182B] p-5 text-left hover:border-slate-700 transition-colors space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
              <span>{kpi.label}</span>
              {kpi.icon}
            </div>
            <div className="font-display text-2xl font-bold text-white font-mono-tabular">{kpi.value}</div>
            <div className="text-xs text-[#94A3B8]">{kpi.sub}</div>
          </button>
        ))}
      </div>

      {/* Role Shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('patient-dashboard')}
          className="rounded-xl border border-slate-800 bg-[#11182B] p-5 text-left hover:border-[#EF4444]/50 transition-colors flex items-center justify-between"
        >
          <div>
            <div className="text-sm font-semibold text-white">Patient / Requester Console</div>
            <div className="text-xs text-[#94A3B8] mt-1">Manage requests & view donor responses</div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#94A3B8]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('donor-dashboard')}
          className="rounded-xl border border-slate-800 bg-[#11182B] p-5 text-left hover:border-[#8B5CF6]/50 transition-colors flex items-center justify-between"
        >
          <div>
            <div className="text-sm font-semibold text-white">Donor Console</div>
            <div className="text-xs text-[#94A3B8] mt-1">Toggle availability & respond to matches</div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#94A3B8]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate(isAdmin ? 'admin-dashboard' : 'hospital-dashboard')}
          className="rounded-xl border border-slate-800 bg-[#11182B] p-5 text-left hover:border-[#3B82F6]/50 transition-colors flex items-center justify-between"
        >
          <div>
            <div className="text-sm font-semibold text-white">
              {isAdmin ? 'Super Admin Console' : 'Hospital / Blood Bank Console'}
            </div>
            <div className="text-xs text-[#94A3B8] mt-1">
              {isAdmin ? 'Verifications, audits & analytics' : 'Coordinate verified requests'}
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#94A3B8]" />
        </button>
      </div>

      {/* Live Active Requests Feed */}
      <div className="rounded-xl border border-slate-800 bg-[#11182B] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Active Blood Requests</h2>
            <p className="text-xs text-[#94A3B8]">Open requests seeking voluntary donor connections</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('request-tracking')}
            className="text-xs font-medium text-[#8B5CF6] hover:underline"
          >
            View All
          </button>
        </div>

        {loading ? (
          <div className="p-6 text-sm text-[#94A3B8]">Loading active requests...</div>
        ) : requests.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-[#94A3B8]">No active emergency requests in the database yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('emergency-request')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#EF4444] px-4 py-2 text-xs font-semibold text-white"
            >
              Create First Blood Request
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {requests.slice(0, 6).map((req) => (
              <div
                key={req.requestId}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#080B18]/40 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                    <span className="text-[#EF4444] font-mono-tabular">{req.bloodGroup}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{req.hospitalName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-xs font-normal text-[#94A3B8] capitalize">{req.urgency}</span>
                  </div>
                  <div className="text-xs text-[#94A3B8] flex flex-wrap items-center gap-2">
                    <span>{req.city}, {req.state}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{req.unitsRequired} unit(s) ({req.component})</span>
                    <span aria-hidden="true">·</span>
                    <span>Status: {req.status}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatIST(req.createdAt)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectRequest(req)}
                  className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-white hover:border-[#8B5CF6] transition-colors whitespace-nowrap shrink-0"
                >
                  Open Request
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
