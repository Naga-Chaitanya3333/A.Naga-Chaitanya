import { BLOOD_GROUPS, BloodGroup, BloodRequest, DonorProfile, UserProfile, VALIDATION_LIMITS } from '../types/models';

export interface IncompleteDonorIssue {
  donor: DonorProfile;
  missingFields: string[];
  invalidFields: string[];
  suggestions: string[];
  isStale: boolean;
}

export interface DuplicateDonorAlert {
  id: string;
  reasons: string[];
  donors: {
    uid: string;
    displayName: string;
    bloodGroup: BloodGroup;
    city: string;
    district: string;
    state: string;
    pincode?: string;
    email?: string;
    medicalEligibilityStatus: string;
    availabilityStatus: string;
  }[];
}

export interface DonorQualityReport {
  totalDonors: number;
  verifiedDonors: number;
  unverifiedDonors: number;
  consentedDonors: number;
  availableDonors: number;
  pausedDonors: number;
  unavailableDonors: number;
  suspendedDonors: number;
  bloodGroupCounts: Record<BloodGroup, number>;
  incompleteProfiles: IncompleteDonorIssue[];
  duplicateAlerts: DuplicateDonorAlert[];
  emergencyRequestsCount: number;
  activeRequestsCount: number;
}

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string') {
    const t = Date.parse(val);
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof val === 'object' && val !== null) {
    if ('toMillis' in val && typeof (val as { toMillis?: unknown }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in val && typeof (val as { seconds?: unknown }).seconds === 'number') {
      return (val as { seconds: number }).seconds * 1000;
    }
  }
  return 0;
}

function normalizeText(value: string | undefined): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

const STALE_DAYS_MS = 180 * 24 * 60 * 60 * 1000;

export function analyzeDonorDataQuality(
  donors: DonorProfile[],
  users: UserProfile[],
  requests: BloodRequest[]
): DonorQualityReport {
  const userByUid = new Map<string, UserProfile>();
  for (const u of users) userByUid.set(u.uid, u);

  const bloodGroupCounts = BLOOD_GROUPS.reduce((acc, bg) => {
    acc[bg] = 0;
    return acc;
  }, {} as Record<BloodGroup, number>);

  let verifiedDonors = 0;
  let unverifiedDonors = 0;
  let consentedDonors = 0;
  let availableDonors = 0;
  let pausedDonors = 0;
  let unavailableDonors = 0;
  let suspendedDonors = 0;

  const incompleteProfiles: IncompleteDonorIssue[] = [];
  const now = Date.now();

  for (const d of donors) {
    if (BLOOD_GROUPS.includes(d.bloodGroup)) {
      bloodGroupCounts[d.bloodGroup] += 1;
    }
    if (d.medicalEligibilityStatus === 'hospital_screened') verifiedDonors += 1;
    else unverifiedDonors += 1;
    if (d.consentToNotify) consentedDonors += 1;
    if (d.suspended) suspendedDonors += 1;
    if (d.availabilityStatus === 'available') availableDonors += 1;
    else if (d.availabilityStatus === 'paused') pausedDonors += 1;
    else unavailableDonors += 1;

    const missingFields: string[] = [];
    const invalidFields: string[] = [];
    const suggestions: string[] = [];

    const name = (d.displayName || '').trim();
    if (!name) missingFields.push('Full Name');
    else if (name.length < VALIDATION_LIMITS.NAME_MIN) invalidFields.push('Full Name too short');

    if (!d.bloodGroup || !BLOOD_GROUPS.includes(d.bloodGroup)) {
      missingFields.push('Blood Group');
    }

    const city = (d.city || '').trim();
    const district = (d.district || '').trim();
    const state = (d.state || '').trim();
    if (!city) missingFields.push('City');
    else if (city.length < VALIDATION_LIMITS.CITY_STATE_MIN) invalidFields.push('City too short');
    if (!district) missingFields.push('District');
    else if (district.length < VALIDATION_LIMITS.CITY_STATE_MIN) invalidFields.push('District too short');
    if (!state) missingFields.push('State');

    const pin = (d.pincode || '').trim();
    if (!pin) {
      missingFields.push('PIN Code');
      suggestions.push('Ask donor to add a 6-digit Indian PIN code for tighter regional matching.');
    } else if (!VALIDATION_LIMITS.PINCODE_PATTERN.test(pin)) {
      invalidFields.push(`Invalid PIN Code (${pin})`);
      suggestions.push('Verify that the PIN code has 6 digits and does not start with 0.');
    }

    if ((d.totalDonations || 0) > 0 && !(d.lastDonatedAt || '').trim()) {
      missingFields.push('Last Donation Date');
      suggestions.push('Request the last donation date so hospital staff can verify interval guidelines.');
    } else if (d.lastDonatedAt) {
      const donatedMs = Date.parse(d.lastDonatedAt);
      if (Number.isNaN(donatedMs) || donatedMs > now) {
        invalidFields.push('Invalid Last Donation Date');
      }
    }

    if (d.locationSharingEnabled && d.locationExpiresAt) {
      const expMs = Date.parse(d.locationExpiresAt);
      if (!Number.isNaN(expMs) && expMs < now) {
        suggestions.push('Approximate location share has expired; donor should re-confirm consent if desired.');
      }
    }

    const updatedMs = Math.max(toMs(d.updatedAt), toMs(d.locationUpdatedAt));
    const isStale = updatedMs > 0 && now - updatedMs > STALE_DAYS_MS;
    if (isStale) {
      suggestions.push('Profile has not been updated in over 180 days; prompt donor to re-confirm availability.');
    }

    if (missingFields.length > 0 || invalidFields.length > 0 || isStale) {
      if (missingFields.length > 0) {
        suggestions.unshift(`Prompt donor to complete: ${missingFields.join(', ')}.`);
      }
      incompleteProfiles.push({
        donor: d,
        missingFields,
        invalidFields,
        suggestions,
        isStale,
      });
    }
  }

  // Deterministic duplicate candidate detection (never auto-deletes or merges!)
  const duplicateAlerts: DuplicateDonorAlert[] = [];
  const seenPair = new Set<string>();

  for (let i = 0; i < donors.length; i++) {
    for (let j = i + 1; j < donors.length; j++) {
      const a = donors[i];
      const b = donors[j];
      const key = [a.uid, b.uid].sort().join('__');
      if (seenPair.has(key)) continue;

      const reasons: string[] = [];
      const normNameA = normalizeText(a.displayName);
      const normNameB = normalizeText(b.displayName);
      const normCityA = normalizeText(a.city);
      const normCityB = normalizeText(b.city);
      const normDistA = normalizeText(a.district);
      const normDistB = normalizeText(b.district);
      const emailA = (userByUid.get(a.uid)?.email || '').trim().toLowerCase();
      const emailB = (userByUid.get(b.uid)?.email || '').trim().toLowerCase();

      if (emailA && emailB && emailA === emailB) {
        reasons.push('Matching account email address');
      }
      if (normNameA && normNameA === normNameB && a.bloodGroup === b.bloodGroup) {
        if (normCityA && normCityA === normCityB) {
          reasons.push('Identical normalized name, blood group, and city');
        } else if (normDistA && normDistA === normDistB) {
          reasons.push('Identical normalized name, blood group, and district');
        } else if (a.pincode && b.pincode && a.pincode.trim() === b.pincode.trim()) {
          reasons.push('Identical normalized name, blood group, and PIN code');
        }
      }

      if (reasons.length > 0) {
        seenPair.add(key);
        duplicateAlerts.push({
          id: key,
          reasons,
          donors: [
            {
              uid: a.uid,
              displayName: a.displayName,
              bloodGroup: a.bloodGroup,
              city: a.city,
              district: a.district,
              state: a.state,
              pincode: a.pincode,
              email: emailA || undefined,
              medicalEligibilityStatus: a.medicalEligibilityStatus,
              availabilityStatus: a.availabilityStatus,
            },
            {
              uid: b.uid,
              displayName: b.displayName,
              bloodGroup: b.bloodGroup,
              city: b.city,
              district: b.district,
              state: b.state,
              pincode: b.pincode,
              email: emailB || undefined,
              medicalEligibilityStatus: b.medicalEligibilityStatus,
              availabilityStatus: b.availabilityStatus,
            },
          ],
        });
      }
    }
  }

  const activeRequests = requests.filter((r) => !['Completed', 'Cancelled', 'Expired'].includes(r.status));
  const emergencyRequests = activeRequests.filter((r) => r.urgency === 'critical' || r.urgency === 'urgent');

  return {
    totalDonors: donors.length,
    verifiedDonors,
    unverifiedDonors,
    consentedDonors,
    availableDonors,
    pausedDonors,
    unavailableDonors,
    suspendedDonors,
    bloodGroupCounts,
    incompleteProfiles,
    duplicateAlerts,
    emergencyRequestsCount: emergencyRequests.length,
    activeRequestsCount: activeRequests.length,
  };
}
