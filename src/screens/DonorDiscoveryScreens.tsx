import React, { useEffect, useState, useCallback } from 'react';
import { Bot, MapPin, Search, ShieldAlert, ShieldCheck, ArrowLeft, Flag, Sparkles } from 'lucide-react';
import { BLOOD_GROUPS, DonorProfile, HospitalProfile, ScreenRoute } from '../types/models';
import { useAuth } from '../hooks/useAuth';
import { INDIA_REGIONS, formatIST, obfuscateCoordinates } from '../data/indiaGeography';
import { listVerifiedHospitals, searchConsentedDonors, submitAbuseReport } from '../services/firestoreService';
import { parseNaturalLanguageSearch, runSemanticMatch } from '../services/geminiService';
import { InteractiveIndiaMap } from '../components/InteractiveIndiaMap';

export const BloodGroupSearchScreen: React.FC<{
  onNavigate: (route: ScreenRoute) => void;
  onSelectDonor: (donor: DonorProfile) => void;
}> = ({ onNavigate, onSelectDonor }) => {
  const { firebaseUser, language } = useAuth();
  const [aiQuery, setAiQuery] = useState('');
  const [aiNote, setAiNote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [bloodGroup, setBloodGroup] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(true);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [results, setResults] = useState<(DonorProfile & { distanceKm?: number; semanticPct?: number })[]>([]);
  const [semanticRanking, setSemanticRanking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const runSearch = useCallback(async (override?: {
    bloodGroup?: string;
    state?: string;
    district?: string;
    city?: string;
  }) => {
    if (!firebaseUser) return;
    setLoading(true);
    setError('');
    try {
      const list = await searchConsentedDonors({
        bloodGroup: override?.bloodGroup ?? bloodGroup,
        state: override?.state ?? stateFilter,
        district: override?.district ?? districtFilter,
        city: override?.city ?? cityFilter,
        onlyAvailable,
        verifiedScreenedOnly: verifiedOnly,
      });
      setResults(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search donors.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, bloodGroup, stateFilter, districtFilter, cityFilter, onlyAvailable, verifiedOnly]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  const handleAISearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuery.trim() || !firebaseUser) return;
    setAiLoading(true);
    setError('');
    setAiNote('');
    try {
      const parsed = await parseNaturalLanguageSearch(aiQuery, language);
      setBloodGroup(parsed.filters.bloodGroup);
      setStateFilter(parsed.filters.state);
      setDistrictFilter(parsed.filters.district);
      setCityFilter(parsed.filters.city);
      setAiNote(`${parsed.guidance} — ${parsed.disclaimer}`);
      await runSearch({
        bloodGroup: parsed.filters.bloodGroup,
        state: parsed.filters.state,
        district: parsed.filters.district,
        city: parsed.filters.city,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI search failed; use manual filters below.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Blood Group Search & AI Discovery</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Search consented, active donors across all Indian states and union territories.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('interactive-map')}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#11182B] px-3.5 py-2 text-xs font-medium text-white hover:border-[#8B5CF6]"
        >
          <MapPin className="w-4 h-4 text-[#8B5CF6]" />
          View Interactive Map
        </button>
      </div>

      {/* Medical Safety Notice */}
      <div className="rounded-xl border border-amber-800/40 bg-amber-950/20 p-3.5 flex items-start gap-2.5 text-xs text-amber-100">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <span>
          ABO/Rh group labels assist discovery only. Blood components, crossmatching, and donor eligibility must be determined by qualified blood bank professionals.
        </span>
      </div>

      {/* Gemini Natural Language Search Bar */}
      <form onSubmit={handleAISearch} className="rounded-xl border border-[#8B5CF6]/40 bg-[#11182B] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#8B5CF6]">
          <Bot className="w-4 h-4" />
          <span>Gemini AI Search Assistant (Natural Language to Structured Filters)</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            placeholder='Try: "I need O positive donors near Vijayawada"'
            className="flex-1 rounded-lg border border-slate-700 bg-[#080B18] px-3.5 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={aiLoading || !aiQuery.trim()}
            className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap disabled:opacity-50"
          >
            {aiLoading ? 'Parsing...' : 'AI Search'}
          </button>
          <button
            type="button"
            disabled={semanticRanking || !aiQuery.trim() || results.length === 0}
            onClick={async () => {
              if (!aiQuery.trim() || results.length === 0) return;
              setSemanticRanking(true);
              setError('');
              try {
                const top = results.slice(0, 25);
                const ranked = await runSemanticMatch({
                  queryText: aiQuery.trim(),
                  candidates: top.map((d) => ({
                    id: d.uid,
                    text: `${d.bloodGroup} donor ${d.displayName} in ${d.city}, ${d.district}, ${d.state}. Availability: ${d.availabilityStatus}. Eligibility: ${d.medicalEligibilityStatus}. Donations: ${d.totalDonations}.`,
                  })),
                });
                const scoreMap = new Map(ranked.ranked.map((r) => [r.id, r.matchPercent]));
                setResults((prev) =>
                  [...prev]
                    .map((d) => ({ ...d, semanticPct: scoreMap.get(d.uid) }))
                    .sort((a, b) => (b.semanticPct ?? -1) - (a.semanticPct ?? -1))
                );
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Semantic ranking failed.');
              } finally {
                setSemanticRanking(false);
              }
            }}
            className="rounded-lg border border-[#8B5CF6]/60 bg-[#080B18] hover:border-[#8B5CF6] px-4 py-2.5 text-xs font-semibold text-purple-200 whitespace-nowrap disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#8B5CF6]" />
            {semanticRanking ? 'Matching...' : 'Semantic Rank'}
          </button>
        </div>
        {aiNote && <p className="text-xs text-slate-300">{aiNote}</p>}
      </form>

      {/* Structured Filters */}
      <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Blood Group</label>
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
            >
              <option value="">All 8 Groups</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">State / UT</label>
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
            >
              <option value="">All States & UTs</option>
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
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              placeholder="Any district"
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">City or 6-Digit PIN</label>
            <input
              type="text"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="e.g. Vijayawada or 520001"
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#94A3B8]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="accent-[#8B5CF6]"
              />
              Available Donors Only
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="accent-[#3B82F6]"
              />
              Hospital Screened Only
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBloodGroup('');
                setStateFilter('');
                setDistrictFilter('');
                setCityFilter('');
                setOnlyAvailable(true);
                setVerifiedOnly(false);
                setAiNote('');
                void runSearch({ bloodGroup: '', state: '', district: '', city: '' });
              }}
              className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-[#94A3B8] hover:text-white"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => runSearch()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] hover:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
            >
              <Search className="w-3.5 h-3.5" />
              Apply Filters
            </button>
          </div>
        </div>
      </div>

      {error && <div className="text-xs text-red-300">{error}</div>}

      {/* Results Grid */}
      {loading ? (
        <div className="text-sm text-[#94A3B8]">Searching consented donor records...</div>
      ) : results.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-8 text-center space-y-2">
          <p className="text-sm font-medium text-white">No Matching Consented Donors Found</p>
          <p className="text-xs text-[#94A3B8]">
            Try broadening your city/district filter or submit an Emergency Blood Request so matching donors receive notifications.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {results.map((donor) => (
            <div key={donor.uid} className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold text-[#EF4444] font-mono-tabular">
                  {donor.bloodGroup}
                </span>
                <div className="flex items-center gap-2 text-xs">
                  {typeof donor.semanticPct === 'number' && (
                    <span className="font-mono-tabular text-[#8B5CF6] font-semibold">
                      {donor.semanticPct}% match
                    </span>
                  )}
                  <span className="text-[#94A3B8] capitalize">
                    {donor.availabilityStatus}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-sm font-semibold text-white">{donor.displayName}</div>
                <div className="text-xs text-[#94A3B8] mt-0.5">
                  {donor.city}, {donor.district}, {donor.state}
                </div>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      donor.medicalEligibilityStatus === 'hospital_screened'
                        ? 'text-emerald-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {donor.medicalEligibilityStatus === 'hospital_screened' ? (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Hospital Screened
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Self-Reported (Unverified)
                      </>
                    )}
                  </span>
                  <span className="text-slate-400 font-mono-tabular">
                    {donor.totalDonations} donation(s)
                  </span>
                </div>
                <div className="text-slate-400">
                  Consent active · Last updated {formatIST(donor.updatedAt || donor.locationUpdatedAt)}
                </div>
                <div className="text-slate-500">
                  Availability is self-reported — confirm directly before travel.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectDonor(donor)}
                className="w-full rounded-lg border border-slate-700 py-2 text-xs font-medium text-white hover:border-[#8B5CF6] transition-colors"
              >
                View Discovery Card
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const NearbyDonorsScreen: React.FC<{
  onNavigate: (route: ScreenRoute) => void;
  onSelectDonor: (donor: DonorProfile) => void;
}> = ({ onNavigate, onSelectDonor }) => {
  const { firebaseUser, profile } = useAuth();
  const [donors, setDonors] = useState<(DonorProfile & { distanceKm?: number })[]>([]);
  const [maxDist, setMaxDist] = useState(50);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locLabel, setLocLabel] = useState(profile ? `${profile.city}, ${profile.state}` : 'India');
  const [loading, setLoading] = useState(true);
  const [geoError, setGeoError] = useState('');

  const loadNearby = useCallback(async (coords: { lat: number; lng: number } | null, dist: number) => {
    if (!firebaseUser) return;
    setLoading(true);
    setGeoError('');
    try {
      const list = await searchConsentedDonors({
        onlyAvailable: true,
        userLat: coords?.lat,
        userLng: coords?.lng,
        maxDistanceKm: coords ? dist : undefined,
      });
      setDonors(list);
    } catch (err) {
      setGeoError(err instanceof Error ? err.message : 'Unable to load nearby donors.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadNearby(userCoords, maxDist);
  }, [loadNearby, userCoords, maxDist]);

  const requestGeo = () => {
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable. Use Blood Group Search by city or state instead.');
      return;
    }
    setGeoError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const approx = obfuscateCoordinates(pos.coords.latitude, pos.coords.longitude);
        setUserCoords({ lat: approx.approxLat, lng: approx.approxLng });
        setLocLabel('Your Approximate Zone (~2 km)');
      },
      () => {
        setGeoError('Location permission denied or timed out. Use manual city filtering in Blood Group Search.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Nearby Donor Discovery</h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Distance-sorted potential donors based on approximate zone · Active center: {locLabel}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={requestGeo}
            className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white"
          >
            Sort by My Location
          </button>
          <button
            type="button"
            onClick={() => onNavigate('interactive-map')}
            className="rounded-lg border border-slate-700 bg-[#11182B] px-4 py-2 text-xs font-medium text-white"
          >
            Open Map
          </button>
        </div>
      </div>

      {geoError && (
        <div className="rounded-lg border border-amber-700/60 bg-amber-950/30 p-3 text-xs text-amber-200">
          {geoError}
        </div>
      )}

      {userCoords && (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4 flex items-center justify-between gap-4">
          <span className="text-xs text-[#94A3B8]">
            Radius Filter: <strong className="text-white font-mono-tabular">{maxDist} km</strong>
          </span>
          <input
            type="range"
            min={10}
            max={500}
            step={10}
            value={maxDist}
            onChange={(e) => setMaxDist(Number(e.target.value))}
            className="w-48 accent-[#8B5CF6]"
          />
        </div>
      )}

      {loading ? (
        <div className="text-sm text-[#94A3B8]">Finding nearby consented donors...</div>
      ) : donors.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#11182B] p-8 text-center text-sm text-[#94A3B8]">
          No nearby available donors within this range. Try expanding the distance slider or using City Search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {donors.map((d) => (
            <div key={d.uid} className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-lg font-bold text-[#EF4444] font-mono-tabular">{d.bloodGroup}</span>
                {d.distanceKm !== undefined && (
                  <span className="text-xs text-[#8B5CF6] font-mono-tabular">~{d.distanceKm} km</span>
                )}
              </div>
              <div className="text-sm font-semibold text-white">{d.displayName}</div>
              <div className="text-xs text-[#94A3B8]">
                {d.city}, {d.district}, {d.state}
              </div>
              <button
                type="button"
                onClick={() => onSelectDonor(d)}
                className="w-full rounded-lg border border-slate-700 py-2 text-xs font-medium text-white hover:border-[#8B5CF6]"
              >
                View Profile
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const InteractiveMapScreen: React.FC<{
  onSelectDonor: (donor: DonorProfile) => void;
}> = ({ onSelectDonor }) => {
  const { firebaseUser, language, profile } = useAuth();
  const [donors, setDonors] = useState<DonorProfile[]>([]);
  const [hospitals, setHospitals] = useState<HospitalProfile[]>([]);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locLabel, setLocLabel] = useState(profile ? `${profile.city}, ${profile.state}` : 'Hyderabad, Telangana');

  useEffect(() => {
    if (!firebaseUser) return;
    Promise.all([
      searchConsentedDonors({ onlyAvailable: false }).catch(() => []),
      listVerifiedHospitals().catch(() => []),
    ]).then(([d, h]) => {
      setDonors(d);
      setHospitals(h);
    });
  }, [firebaseUser]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Interactive Donor & Hospital Map</h1>
        <p className="text-sm text-[#94A3B8] mt-1">
          Approximate donor zones (~2 km privacy radius) and verified Indian hospitals / licensed blood banks.
        </p>
      </div>
      <InteractiveIndiaMap
        donors={donors}
        hospitals={hospitals}
        language={language}
        onSelectDonor={onSelectDonor}
        userCoords={userCoords}
        onUpdateUserCoords={(c, label) => {
          setUserCoords(c);
          setLocLabel(label);
        }}
        locationSourceLabel={locLabel}
      />
    </div>
  );
};

export const DonorProfileScreen: React.FC<{
  donor: DonorProfile | null;
  onNavigate: (route: ScreenRoute) => void;
}> = ({ donor, onNavigate }) => {
  const { firebaseUser } = useAuth();
  const [reported, setReported] = useState(false);
  const [reportError, setReportError] = useState('');

  if (!donor) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#11182B] p-8 text-center space-y-3">
        <p className="text-sm text-[#94A3B8]">Select a donor from Search or Nearby Donors to inspect their discovery profile.</p>
        <button
          type="button"
          onClick={() => onNavigate('blood-search')}
          className="rounded-lg bg-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Search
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
        targetType: 'donor',
        targetId: donor.uid,
        reason: 'Reported from Donor Profile screen',
      });
      setReported(true);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to submit report.');
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <button
        type="button"
        onClick={() => onNavigate('blood-search')}
        className="inline-flex items-center gap-1.5 text-xs text-[#94A3B8] hover:text-white"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Discovery
      </button>

      <div className="rounded-2xl border border-slate-800 bg-[#11182B] p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-2xl font-bold text-[#EF4444] font-mono-tabular">{donor.bloodGroup}</div>
            <h1 className="font-display text-xl font-bold text-white mt-1">{donor.displayName}</h1>
            <p className="text-sm text-[#94A3B8]">
              {donor.city}, {donor.district}, {donor.state} {donor.pincode ? `· ${donor.pincode}` : ''}
            </p>
          </div>
          <span className="text-xs font-medium text-emerald-400 capitalize">{donor.availabilityStatus}</span>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-800 text-xs">
          <div>
            <div className="text-[#94A3B8]">Recorded Donations</div>
            <div className="text-base font-semibold text-white font-mono-tabular mt-0.5">{donor.totalDonations}</div>
          </div>
          <div>
            <div className="text-[#94A3B8]">Medical Eligibility Verification</div>
            <div className="text-sm font-medium text-white mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#3B82F6]" />
              {donor.medicalEligibilityStatus === 'hospital_screened'
                ? 'Hospital Screened'
                : 'Self-Reported (Needs Blood Bank Screening)'}
            </div>
          </div>
          <div>
            <div className="text-[#94A3B8]">Location Privacy</div>
            <div className="text-white mt-0.5">
              {donor.locationSharingEnabled ? 'Approximate Zone Enabled (~2 km)' : 'City / District Only'}
            </div>
          </div>
          <div>
            <div className="text-[#94A3B8]">Last Updated</div>
            <div className="text-white mt-0.5">{formatIST(donor.locationUpdatedAt)}</div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#080B18] p-3.5 text-xs text-[#94A3B8] space-y-1.5">
          <div>
            <strong>Contact Privacy:</strong> Direct phone numbers are never publicly displayed. Submit a Blood Request so matching consented donors can voluntarily accept and connect through your treating hospital.
          </div>
          <div>
            <strong>Availability &amp; Safety:</strong> Availability is self-reported — confirm directly before travel. Medical eligibility and cross-matching must always be verified by a licensed blood bank.
          </div>
        </div>

        {reportError && <div className="text-xs text-red-300">{reportError}</div>}

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={handleReport}
            disabled={reported}
            className="inline-flex items-center gap-1.5 text-xs text-red-300 hover:text-red-200 disabled:opacity-50"
          >
            <Flag className="w-3.5 h-3.5" />
            {reported ? 'Reported to Moderators' : 'Report Profile'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('emergency-request')}
            className="rounded-lg bg-[#EF4444] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600"
          >
            Create Request to Alert Matching Donors
          </button>
        </div>
      </div>
    </div>
  );
};
