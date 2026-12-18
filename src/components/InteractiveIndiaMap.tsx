import React, { useState, useMemo } from 'react';
import { APIProvider, Map as GoogleMap, AdvancedMarker, Pin, InfoWindow } from '@vis.gl/react-google-maps';
import { MapPin, Navigation, Shield, Building2, AlertCircle, Bot, ExternalLink } from 'lucide-react';
import { DonorProfile, HospitalProfile, AppLanguage } from '../types/models';
import { INDIA_REGIONS, calculateDistanceKm, formatIST, obfuscateCoordinates } from '../data/indiaGeography';
import { GroundedPlaceLink, sendGeminiChat } from '../services/geminiService';
import { MarkdownBlock } from './MarkdownBlock';

interface Props {
  donors: DonorProfile[];
  hospitals: HospitalProfile[];
  language: AppLanguage;
  onSelectDonor?: (donor: DonorProfile) => void;
  userCoords: { lat: number; lng: number } | null;
  onUpdateUserCoords: (coords: { lat: number; lng: number } | null, sourceLabel: string) => void;
  locationSourceLabel: string;
}

type SelectedItem =
  | { kind: 'donor'; data: DonorProfile }
  | { kind: 'hospital'; data: HospitalProfile }
  | null;

export const InteractiveIndiaMap: React.FC<Props> = ({
  donors,
  hospitals,
  language,
  onSelectDonor,
  userCoords,
  onUpdateUserCoords,
  locationSourceLabel,
}) => {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [selected, setSelected] = useState<SelectedItem>(null);
  const [showDonors, setShowDonors] = useState(true);
  const [showHospitals, setShowHospitals] = useState(true);
  const [manualState, setManualState] = useState('Andhra Pradesh');
  const [manualCity, setManualCity] = useState('Vijayawada');
  const [geoStatus, setGeoStatus] = useState<string>('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [mapsQuery, setMapsQuery] = useState('Licensed 24x7 blood banks and multi-specialty hospitals nearby');
  const [mapsGroundingLoading, setMapsGroundingLoading] = useState(false);
  const [mapsGroundingReply, setMapsGroundingReply] = useState('');
  const [mapsGroundingPlaces, setMapsGroundingPlaces] = useState<GroundedPlaceLink[]>([]);
  const [mapsGroundingError, setMapsGroundingError] = useState('');

  const handleMapsGroundingSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mapsQuery.trim() || mapsGroundingLoading) return;
    setMapsGroundingLoading(true);
    setMapsGroundingError('');
    try {
      const targetCoords = userCoords || center;
      const resp = await sendGeminiChat({
        message: `${mapsQuery.trim()} (near ${locationSourceLabel})`,
        model: 'gemini-4-hydrogen',
        language,
        useMapsGrounding: true,
        latitude: targetCoords.lat,
        longitude: targetCoords.lng,
      });
      setMapsGroundingReply(resp.reply);
      setMapsGroundingPlaces(resp.places);
    } catch (err) {
      setMapsGroundingError(err instanceof Error ? err.message : 'Unable to query Google Maps grounding.');
    } finally {
      setMapsGroundingLoading(false);
    }
  };

  const activeMapDonors = useMemo(() => {
    const nowMs = Date.now();
    return donors.filter(
      (d) =>
        Boolean(d.locationSharingEnabled) &&
        typeof d.approxLat === 'number' &&
        typeof d.approxLng === 'number' &&
        (!d.locationExpiresAt || Number.isNaN(Date.parse(d.locationExpiresAt)) || Date.parse(d.locationExpiresAt) > nowMs)
    );
  }, [donors]);

  const center = useMemo(() => {
    if (userCoords) return userCoords;
    if (activeMapDonors.length > 0 && activeMapDonors[0].approxLat && activeMapDonors[0].approxLng) {
      return { lat: activeMapDonors[0].approxLat, lng: activeMapDonors[0].approxLng };
    }
    return { lat: 17.385, lng: 78.4867 }; // Hyderabad / Central-South India default
  }, [userCoords, activeMapDonors]);

  const handleRequestBrowserLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Geolocation is not supported in this browser. Select a city manually below.');
      setPermissionDenied(true);
      return;
    }
    setGeoStatus('Requesting one-time approximate browser location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const approx = obfuscateCoordinates(pos.coords.latitude, pos.coords.longitude);
        onUpdateUserCoords({ lat: approx.approxLat, lng: approx.approxLng }, 'Browser Approximate Location (~2 km)');
        setPermissionDenied(false);
        setGeoStatus(`Approximate locality updated at ${new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`);
      },
      () => {
        setPermissionDenied(true);
        setGeoStatus('Location permission unavailable. Use manual Indian state & city selection below.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };

  const handleManualSelect = () => {
    const region = INDIA_REGIONS.find((r) => r.name === manualState);
    if (region) {
      const cityObj = region.majorCities.find((c) => c.city === manualCity) || region.majorCities[0];
      if (cityObj) {
        onUpdateUserCoords({ lat: cityObj.lat, lng: cityObj.lng }, `${cityObj.city}, ${region.name}`);
        setGeoStatus(`Map centered on ${cityObj.city}, ${region.name}`);
      } else {
        onUpdateUserCoords({ lat: region.lat, lng: region.lng }, region.name);
      }
    }
  };

  const selectedRegion = INDIA_REGIONS.find((r) => r.name === manualState);

  const sortedDonors = useMemo(() => {
    return activeMapDonors
      .map((d) => ({
        donor: d,
        dist: userCoords && d.approxLat && d.approxLng
          ? calculateDistanceKm(userCoords.lat, userCoords.lng, d.approxLat, d.approxLng)
          : undefined,
      }))
      .sort((a, b) => (a.dist ?? 9999) - (b.dist ?? 9999));
  }, [activeMapDonors, userCoords]);

  return (
    <div className="space-y-4">
      {/* Privacy & Location Controls Bar */}
      <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <Shield className="w-4 h-4 text-[#8B5CF6] shrink-0" />
            <span>
              Privacy Protection: Map pins show approximate locality (~2 km zone) only for consenting donors. Exact addresses are never exposed.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDonors((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                showDonors
                  ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-white'
                  : 'border-slate-700 bg-transparent text-[#94A3B8]'
              }`}
            >
              Donors ({donors.length})
            </button>
            <button
              type="button"
              onClick={() => setShowHospitals((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                showHospitals
                  ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                  : 'border-slate-700 bg-transparent text-[#94A3B8]'
              }`}
            >
              Hospitals ({hospitals.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-2 border-t border-slate-800/80">
          <div className="md:col-span-4">
            <label className="block text-xs text-[#94A3B8] mb-1">State / Union Territory</label>
            <select
              value={manualState}
              onChange={(e) => {
                setManualState(e.target.value);
                const reg = INDIA_REGIONS.find((r) => r.name === e.target.value);
                if (reg && reg.majorCities[0]) setManualCity(reg.majorCities[0].city);
              }}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-[#F8FAFC]"
            >
              {INDIA_REGIONS.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs text-[#94A3B8] mb-1">City / Hub</label>
            <select
              value={manualCity}
              onChange={(e) => setManualCity(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-[#F8FAFC]"
            >
              {(selectedRegion?.majorCities || []).map((c) => (
                <option key={c.city} value={c.city}>
                  {c.city}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleManualSelect}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#080B18] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#3B82F6] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <MapPin className="w-3.5 h-3.5 text-[#3B82F6]" />
              Center on City
            </button>
            <button
              type="button"
              onClick={handleRequestBrowserLocation}
              className="flex items-center gap-1.5 rounded-lg bg-[#8B5CF6] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#7C3AED] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Navigation className="w-3.5 h-3.5" />
              Use My Location
            </button>
          </div>
        </div>

        {(geoStatus || locationSourceLabel) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
            <span>Active Center: <strong className="text-[#F8FAFC]">{locationSourceLabel}</strong></span>
            {geoStatus && (
              <>
                <span aria-hidden="true">·</span>
                <span className={permissionDenied ? 'text-amber-400' : 'text-emerald-400'}>{geoStatus}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Map Viewport */}
      {!mapsApiKey ? (
        <div className="rounded-xl border border-amber-500/30 bg-[#11182B] p-6 text-center space-y-2">
          <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
          <h3 className="text-sm font-semibold text-[#F8FAFC]">Interactive Map API Key Unavailable</h3>
          <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
            City, district, and postal-code donor discovery below remains fully operational.
          </p>
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#11182B] h-[460px] w-full relative">
          <APIProvider apiKey={mapsApiKey} language={language} region="IN">
            <GoogleMap
              defaultCenter={center}
              center={center}
              defaultZoom={11}
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              gestureHandling="greedy"
              style={{ width: '100%', height: '100%' }}
            >
              {userCoords && (
                <AdvancedMarker position={userCoords} title="Search Center">
                  <Pin background="#8B5CF6" glyphColor="#FFFFFF" borderColor="#FFFFFF" />
                </AdvancedMarker>
              )}

              {showDonors &&
                sortedDonors.map(({ donor }) =>
                  donor.approxLat && donor.approxLng ? (
                    <AdvancedMarker
                      key={donor.uid}
                      position={{ lat: donor.approxLat, lng: donor.approxLng }}
                      title={`${donor.bloodGroup} · ${donor.city}`}
                      onClick={() => setSelected({ kind: 'donor', data: donor })}
                    >
                      <Pin
                        background={donor.availabilityStatus === 'available' ? '#EF4444' : '#64748B'}
                        glyphColor="#F8FAFC"
                        borderColor="#080B18"
                      />
                    </AdvancedMarker>
                  ) : null
                )}

              {showHospitals &&
                hospitals.map((hosp) =>
                  typeof hosp.lat === 'number' && typeof hosp.lng === 'number' ? (
                    <AdvancedMarker
                      key={hosp.hospitalId}
                      position={{ lat: hosp.lat, lng: hosp.lng }}
                      title={hosp.name}
                      onClick={() => setSelected({ kind: 'hospital', data: hosp })}
                    >
                      <Pin background="#3B82F6" glyphColor="#F8FAFC" borderColor="#080B18" />
                    </AdvancedMarker>
                  ) : null
                )}

              {selected?.kind === 'donor' && selected.data.approxLat && selected.data.approxLng && (
                <InfoWindow
                  position={{ lat: selected.data.approxLat, lng: selected.data.approxLng }}
                  onCloseClick={() => setSelected(null)}
                >
                  <div className="text-slate-900 p-1 min-w-[200px] space-y-1">
                    <div className="font-semibold text-sm">
                      {selected.data.bloodGroup} Donor · {selected.data.city}
                    </div>
                    <div className="text-xs text-slate-600">
                      {selected.data.district}, {selected.data.state}
                    </div>
                    <div className="text-xs text-slate-600">
                      Status: {selected.data.availabilityStatus} · Screening: {selected.data.medicalEligibilityStatus === 'hospital_screened' ? 'Hospital Screened' : 'Self-Reported'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Approx zone updated: {formatIST(selected.data.locationUpdatedAt)}
                    </div>
                    {onSelectDonor && (
                      <button
                        type="button"
                        onClick={() => onSelectDonor(selected.data)}
                        className="mt-1 w-full rounded bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        View Donor Profile
                      </button>
                    )}
                  </div>
                </InfoWindow>
              )}

              {selected?.kind === 'hospital' && selected.data.lat && selected.data.lng && (
                <InfoWindow
                  position={{ lat: selected.data.lat, lng: selected.data.lng }}
                  onCloseClick={() => setSelected(null)}
                >
                  <div className="text-slate-900 p-1 min-w-[210px] space-y-1">
                    <div className="font-semibold text-sm flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-blue-600" />
                      {selected.data.name}
                    </div>
                    <div className="text-xs text-slate-600">
                      {selected.data.address}, {selected.data.city}
                    </div>
                    <div className="text-xs font-medium text-blue-700">
                      {selected.data.verificationStatus === 'verified' ? 'Verified Hospital / Blood Bank' : 'Verification Pending'}
                    </div>
                    <div className="text-xs text-slate-700">Desk: {selected.data.deskPhone}</div>
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>
          </APIProvider>
        </div>
      )}

      {/* Distance-sorted summary strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {sortedDonors.slice(0, 6).map(({ donor, dist }) => (
          <div
            key={donor.uid}
            className="rounded-xl border border-slate-800 bg-[#11182B] p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <span className="text-[#EF4444] font-mono-tabular">{donor.bloodGroup}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{donor.displayName}</span>
              </div>
              <div className="text-xs text-[#94A3B8] mt-1 truncate">
                {donor.city}, {donor.district} {dist !== undefined ? `· ~${dist} km away` : ''}
              </div>
            </div>
            {onSelectDonor && (
              <button
                type="button"
                onClick={() => onSelectDonor(donor)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#8B5CF6] transition-colors whitespace-nowrap shrink-0"
              >
                Profile
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Gemini Google Maps Grounding Blood Bank Finder */}
      <div className="rounded-xl border border-slate-800 bg-[#11182B] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#3B82F6]">
          <Bot className="w-4 h-4" />
          <span>Gemini Google Maps Grounding · Discover Nearby Licensed Blood Banks & Hospitals</span>
        </div>
        <form onSubmit={handleMapsGroundingSearch} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={mapsQuery}
            onChange={(e) => setMapsQuery(e.target.value)}
            placeholder="Ask for 24x7 blood banks, platelet centers, or government hospitals..."
            className="flex-1 rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            disabled={mapsGroundingLoading}
            className="rounded-lg bg-[#3B82F6] hover:bg-blue-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap disabled:opacity-50"
          >
            {mapsGroundingLoading ? 'Searching Maps...' : 'Ask Maps AI'}
          </button>
        </form>
        {mapsGroundingError && <div className="text-xs text-red-300">{mapsGroundingError}</div>}
        {mapsGroundingReply && (
          <div className="rounded-lg border border-slate-800 bg-[#080B18] p-3.5 space-y-3">
            <MarkdownBlock content={mapsGroundingReply} />
            {mapsGroundingPlaces.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                {mapsGroundingPlaces.map((pl, idx) => (
                  <a
                    key={idx}
                    href={pl.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#11182B] px-3 py-1.5 text-xs text-blue-300 hover:border-[#3B82F6]"
                  >
                    <span>{pl.name || pl.url}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
