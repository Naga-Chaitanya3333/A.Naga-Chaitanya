import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  writeBatch,
  increment,
  deleteField,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AbuseReport,
  AdminAuditLog,
  AppLanguage,
  BloodComponent,
  BloodGroup,
  BloodRequest,
  BloodRequestContact,
  DonorProfile,
  DonorResponse,
  HospitalProfile,
  LocationConsent,
  NotificationItem,
  RequestStatus,
  RequestUrgency,
  SystemConfig,
  UserPrivateContact,
  UserProfile,
  UserRole,
  VALIDATION_LIMITS,
  VerificationRecord,
} from '../types/models';
import { INDIA_REGIONS, calculateDistanceKm, getRegionCoordinates, obfuscateCoordinates } from '../data/indiaGeography';

function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

// ============================================================================
// USER PROFILE & PRIVATE CONTACT
// ============================================================================

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function getUserPrivateContact(uid: string): Promise<UserPrivateContact | null> {
  const path = `users/${uid}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
    return snap.exists() ? (snap.data() as UserPrivateContact) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserRegistration(params: {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  bloodGroup?: BloodGroup | 'Unknown';
  state: string;
  district: string;
  city: string;
  pincode?: string;
  phone: string;
  emergencyContact?: string;
  preferredLanguage?: AppLanguage;
  isNewUser: boolean;
}): Promise<void> {
  const cleanName = clampStr(params.displayName, VALIDATION_LIMITS.NAME_MAX);
  const cleanEmail = clampStr(params.email, 120);
  const cleanState = clampStr(params.state, VALIDATION_LIMITS.CITY_STATE_MAX);
  const cleanDistrict = clampStr(params.district, VALIDATION_LIMITS.CITY_STATE_MAX);
  const cleanCity = clampStr(params.city, VALIDATION_LIMITS.CITY_STATE_MAX);
  const cleanPincode = (params.pincode || '').trim();
  const cleanPhone = params.phone.replace(/[\s-]/g, '');

  if (cleanName.length < VALIDATION_LIMITS.NAME_MIN) {
    throw new Error('Name must be at least 2 characters.');
  }
  if (cleanEmail.length < 3) {
    throw new Error('A valid verified account email address is required.');
  }
  if (
    cleanState.length < VALIDATION_LIMITS.CITY_STATE_MIN ||
    cleanDistrict.length < VALIDATION_LIMITS.CITY_STATE_MIN ||
    cleanCity.length < VALIDATION_LIMITS.CITY_STATE_MIN
  ) {
    throw new Error('State, District, and City must each be at least 2 characters.');
  }
  if (!VALIDATION_LIMITS.INDIAN_PHONE_PATTERN.test(cleanPhone)) {
    throw new Error('Please enter a valid 10-digit Indian mobile number (optionally prefixed with +91).');
  }
  if (cleanPincode && !VALIDATION_LIMITS.PINCODE_PATTERN.test(cleanPincode)) {
    throw new Error('Indian PIN code must be 6 digits and cannot start with 0.');
  }

  const userRef = doc(db, 'users', params.uid);
  const contactRef = doc(db, 'users', params.uid, 'private', 'contact');

  try {
    // Check live doc existence so a transient read failure during auth init never triggers setDoc on an existing doc
    const existingSnap = await getDoc(userRef);
    const shouldCreate = params.isNewUser && !existingSnap.exists();

    if (shouldCreate || !existingSnap.exists()) {
      await setDoc(userRef, {
        uid: params.uid,
        displayName: cleanName,
        email: cleanEmail,
        role: params.role,
        bloodGroup: params.bloodGroup || 'Unknown',
        state: cleanState,
        district: cleanDistrict,
        city: cleanCity,
        pincode: cleanPincode,
        preferredLanguage: params.preferredLanguage || 'en',
        suspended: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName: cleanName,
        role: params.role,
        bloodGroup: params.bloodGroup || 'Unknown',
        state: cleanState,
        district: cleanDistrict,
        city: cleanCity,
        pincode: cleanPincode,
        preferredLanguage: params.preferredLanguage || 'en',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.uid}`);
  }

  try {
    await setDoc(contactRef, {
      uid: params.uid,
      phone: cleanPhone,
      emergencyContact: clampStr(params.emergencyContact || '', 120),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.uid}/private/contact`);
  }
}

export async function updateUserRole(uid: string, role: Exclude<UserRole, 'super_admin'>): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserPrivatePhone(uid: string, phone: string, emergencyContact = ''): Promise<void> {
  const cleanPhone = phone.replace(/[\s-]/g, '');
  if (!VALIDATION_LIMITS.INDIAN_PHONE_PATTERN.test(cleanPhone)) {
    throw new Error('Please enter a valid 10-digit Indian mobile number (optionally prefixed with +91).');
  }
  try {
    await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
      uid,
      phone: cleanPhone,
      emergencyContact: clampStr(emergencyContact, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/private/contact`);
  }
}

// ============================================================================
// DONORS & LOCATION CONSENT
// ============================================================================

export async function getDonorProfile(uid: string): Promise<DonorProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'donors', uid));
    return snap.exists() ? (snap.data() as DonorProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `donors/${uid}`);
  }
}

export async function getLocationConsent(uid: string): Promise<LocationConsent | null> {
  try {
    const snap = await getDoc(doc(db, 'location_consents', uid));
    return snap.exists() ? (snap.data() as LocationConsent) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `location_consents/${uid}`);
  }
}

export async function saveDonorProfile(params: {
  uid: string;
  displayName: string;
  bloodGroup: BloodGroup;
  state: string;
  district: string;
  city: string;
  pincode?: string;
  availabilityStatus: 'available' | 'unavailable' | 'paused';
  consentToNotify: boolean;
  locationSharingEnabled: boolean;
  lat?: number;
  lng?: number;
  locationDurationHours?: number;
  totalDonations?: number;
  lastDonatedAt?: string;
  isNew: boolean;
}): Promise<void> {
  if (params.pincode && params.pincode.trim() !== '' && !VALIDATION_LIMITS.PINCODE_PATTERN.test(params.pincode.trim())) {
    throw new Error('Indian PIN code must be 6 digits and cannot start with 0.');
  }
  const cleanDistrict = clampStr(params.district, VALIDATION_LIMITS.CITY_STATE_MAX);
  const cleanCity = clampStr(params.city, VALIDATION_LIMITS.CITY_STATE_MAX);
  if (cleanDistrict.length < VALIDATION_LIMITS.CITY_STATE_MIN || cleanCity.length < VALIDATION_LIMITS.CITY_STATE_MIN) {
    throw new Error('District and City must each be at least 2 characters.');
  }

  const cfg = await getSystemConfig();
  const maxHours = Math.max(1, Math.min(72, cfg.locationShareMaxHours || 24));
  const durationHours = Math.max(1, Math.min(maxHours, params.locationDurationHours || 12));
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + durationHours * 3600_000).toISOString();

  const coords = params.locationSharingEnabled
    ? typeof params.lat === 'number' && typeof params.lng === 'number'
      ? obfuscateCoordinates(params.lat, params.lng)
      : obfuscateCoordinates(
          getRegionCoordinates(params.state, params.city).lat,
          getRegionCoordinates(params.state, params.city).lng
        )
    : null;

  const donorRef = doc(db, 'donors', params.uid);
  try {
    if (params.isNew) {
      await setDoc(donorRef, {
        uid: params.uid,
        displayName: clampStr(params.displayName, VALIDATION_LIMITS.NAME_MAX),
        bloodGroup: params.bloodGroup,
        state: clampStr(params.state, VALIDATION_LIMITS.CITY_STATE_MAX),
        district: cleanDistrict,
        city: cleanCity,
        pincode: params.pincode?.trim() || '',
        ...(coords ? { approxLat: coords.approxLat, approxLng: coords.approxLng } : {}),
        availabilityStatus: params.availabilityStatus,
        consentToNotify: params.consentToNotify,
        locationSharingEnabled: params.locationSharingEnabled,
        locationUpdatedAt: nowIso,
        locationExpiresAt: params.locationSharingEnabled ? expiresIso : '',
        medicalEligibilityStatus: 'self_reported_unverified',
        totalDonations: Math.max(0, Math.min(500, params.totalDonations || 0)),
        lastDonatedAt: clampStr(params.lastDonatedAt || '', 32),
        suspended: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(donorRef, {
        displayName: clampStr(params.displayName, VALIDATION_LIMITS.NAME_MAX),
        bloodGroup: params.bloodGroup,
        state: clampStr(params.state, VALIDATION_LIMITS.CITY_STATE_MAX),
        district: cleanDistrict,
        city: cleanCity,
        pincode: params.pincode?.trim() || '',
        approxLat: coords ? coords.approxLat : deleteField(),
        approxLng: coords ? coords.approxLng : deleteField(),
        availabilityStatus: params.availabilityStatus,
        consentToNotify: params.consentToNotify,
        locationSharingEnabled: params.locationSharingEnabled,
        locationUpdatedAt: nowIso,
        locationExpiresAt: params.locationSharingEnabled ? expiresIso : '',
        totalDonations: Math.max(0, Math.min(500, params.totalDonations || 0)),
        lastDonatedAt: clampStr(params.lastDonatedAt || '', 32),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `donors/${params.uid}`);
  }

  // Sync location_consents collection
  try {
    await setDoc(doc(db, 'location_consents', params.uid), {
      uid: params.uid,
      consentGranted: params.locationSharingEnabled,
      purposeAcknowledged: true,
      durationHours,
      expiresAt: params.locationSharingEnabled ? expiresIso : '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `location_consents/${params.uid}`);
  }
}

export async function searchConsentedDonors(filters: {
  bloodGroup?: string;
  state?: string;
  district?: string;
  city?: string;
  onlyAvailable?: boolean;
  verifiedScreenedOnly?: boolean;
  userLat?: number;
  userLng?: number;
  maxDistanceKm?: number;
}): Promise<(DonorProfile & { distanceKm?: number })[]> {
  try {
    const constraints = [
      where('suspended', '==', false),
      where('consentToNotify', '==', true),
    ];
    if (filters.bloodGroup) {
      constraints.push(where('bloodGroup', '==', filters.bloodGroup));
    }
    if (filters.state) {
      const matchedState = INDIA_REGIONS.find(
        (r) => r.name.toLowerCase() === filters.state!.trim().toLowerCase()
      );
      if (matchedState) {
        constraints.push(where('state', '==', matchedState.name));
      }
    }
    const q = query(collection(db, 'donors'), ...constraints, limit(80));
    const snap = await getDocs(q);
    const nowMs = Date.now();

    // Privacy gate: strip approx coordinates if donor disabled location sharing or window expired
    let results: DonorProfile[] = snap.docs.map((d) => {
      const raw = d.data() as DonorProfile;
      const locationActive =
        Boolean(raw.locationSharingEnabled) &&
        (!raw.locationExpiresAt || Number.isNaN(Date.parse(raw.locationExpiresAt)) || Date.parse(raw.locationExpiresAt) > nowMs);

      if (!locationActive) {
        const sanitized = { ...raw, locationSharingEnabled: false };
        delete sanitized.approxLat;
        delete sanitized.approxLng;
        return sanitized;
      }
      return raw;
    });

    if (filters.bloodGroup) {
      results = results.filter((d) => d.bloodGroup === filters.bloodGroup);
    }
    if (filters.state) {
      const s = filters.state.trim().toLowerCase();
      results = results.filter((d) => d.state.toLowerCase().includes(s));
    }
    if (filters.district) {
      const dist = filters.district.trim().toLowerCase();
      results = results.filter((d) => d.district.toLowerCase().includes(dist));
    }
    if (filters.city) {
      const c = filters.city.trim().toLowerCase();
      results = results.filter((d) => d.city.toLowerCase().includes(c) || (d.pincode || '').includes(c));
    }
    if (filters.onlyAvailable) {
      results = results.filter((d) => d.availabilityStatus === 'available');
    }
    if (filters.verifiedScreenedOnly) {
      results = results.filter((d) => d.medicalEligibilityStatus === 'hospital_screened');
    }

    const withDist = results.map((d) => {
      let distanceKm: number | undefined;
      if (
        d.locationSharingEnabled &&
        typeof filters.userLat === 'number' &&
        typeof filters.userLng === 'number' &&
        typeof d.approxLat === 'number' &&
        typeof d.approxLng === 'number'
      ) {
        distanceKm = calculateDistanceKm(filters.userLat, filters.userLng, d.approxLat, d.approxLng);
      }
      return { ...d, distanceKm };
    });

    const filteredDist =
      typeof filters.maxDistanceKm === 'number' && filters.maxDistanceKm > 0
        ? withDist.filter((d) => d.distanceKm === undefined || d.distanceKm <= filters.maxDistanceKm!)
        : withDist;

    return filteredDist.sort((a, b) => {
      if (a.distanceKm !== undefined && b.distanceKm !== undefined) {
        return a.distanceKm - b.distanceKm;
      }
      return a.availabilityStatus === 'available' ? -1 : 1;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'donors');
  }
}

// ============================================================================
// HOSPITALS & VERIFICATION
// ============================================================================

export async function getHospitalByUid(uid: string): Promise<HospitalProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'hospitals', uid));
    return snap.exists() ? (snap.data() as HospitalProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `hospitals/${uid}`);
  }
}

export async function listVerifiedHospitals(): Promise<HospitalProfile[]> {
  try {
    const q = query(collection(db, 'hospitals'), where('verificationStatus', '==', 'verified'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as HospitalProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'hospitals');
  }
}

export async function saveHospitalAndSubmitVerification(params: {
  ownerUid: string;
  name: string;
  type: 'hospital' | 'blood_bank' | 'medical_college';
  licenseNumber: string;
  registrationAuthority: string;
  documentSummary: string;
  state: string;
  district: string;
  city: string;
  pincode?: string;
  address: string;
  deskPhone: string;
  availableComponents: string[];
  isNew: boolean;
}): Promise<void> {
  if (params.name.trim().length < VALIDATION_LIMITS.HOSPITAL_NAME_MIN) {
    throw new Error('Organization name must be at least 3 characters.');
  }
  if (params.licenseNumber.trim().length < 3) {
    throw new Error('License / registration number must be at least 3 characters.');
  }
  if (params.address.trim().length < 5) {
    throw new Error('Hospital street address must be at least 5 characters.');
  }
  if (params.deskPhone.trim().length < 6) {
    throw new Error('Hospital desk phone must be at least 6 characters.');
  }
  if (params.pincode && params.pincode.trim() !== '' && !VALIDATION_LIMITS.PINCODE_PATTERN.test(params.pincode.trim())) {
    throw new Error('Indian PIN code must be 6 digits and cannot start with 0.');
  }
  const hospitalId = params.ownerUid; // Enforces 1:1 with ownerUid so rules O(1) lookup works cleanly
  const coords = getRegionCoordinates(params.state, params.city);
  const hospitalRef = doc(db, 'hospitals', hospitalId);

  try {
    if (params.isNew) {
      await setDoc(hospitalRef, {
        hospitalId,
        ownerUid: params.ownerUid,
        name: clampStr(params.name, VALIDATION_LIMITS.HOSPITAL_NAME_MAX),
        type: params.type,
        licenseNumber: clampStr(params.licenseNumber, 64),
        state: clampStr(params.state, VALIDATION_LIMITS.CITY_STATE_MAX),
        district: clampStr(params.district, VALIDATION_LIMITS.CITY_STATE_MAX),
        city: clampStr(params.city, VALIDATION_LIMITS.CITY_STATE_MAX),
        pincode: params.pincode?.trim() || '',
        address: clampStr(params.address, VALIDATION_LIMITS.LOCATION_MAX),
        deskPhone: clampStr(params.deskPhone, 20),
        lat: coords.lat,
        lng: coords.lng,
        verificationStatus: 'pending',
        availableComponents: params.availableComponents.slice(0, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(hospitalRef, {
        name: clampStr(params.name, VALIDATION_LIMITS.HOSPITAL_NAME_MAX),
        type: params.type,
        licenseNumber: clampStr(params.licenseNumber, 64),
        state: clampStr(params.state, VALIDATION_LIMITS.CITY_STATE_MAX),
        district: clampStr(params.district, VALIDATION_LIMITS.CITY_STATE_MAX),
        city: clampStr(params.city, VALIDATION_LIMITS.CITY_STATE_MAX),
        pincode: params.pincode?.trim() || '',
        address: clampStr(params.address, VALIDATION_LIMITS.LOCATION_MAX),
        deskPhone: clampStr(params.deskPhone, 20),
        lat: coords.lat,
        lng: coords.lng,
        availableComponents: params.availableComponents.slice(0, 10),
        updatedAt: serverTimestamp(),
      });
    }

    const recordId = generateId('ver');
    await setDoc(doc(db, 'verification_records', recordId), {
      recordId,
      hospitalId,
      ownerUid: params.ownerUid,
      hospitalName: clampStr(params.name, VALIDATION_LIMITS.HOSPITAL_NAME_MAX),
      licenseNumber: clampStr(params.licenseNumber, 64),
      registrationAuthority: clampStr(params.registrationAuthority, 120),
      documentSummary: clampStr(params.documentSummary, 500),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hospitals/${hospitalId}`);
  }
}

export async function listMyVerificationRecords(ownerUid: string): Promise<VerificationRecord[]> {
  try {
    const q = query(collection(db, 'verification_records'), where('ownerUid', '==', ownerUid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VerificationRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'verification_records');
  }
}

// ============================================================================
// BLOOD REQUESTS, RESPONSES & MATCHING NOTIFICATIONS
// ============================================================================

export async function createBloodRequestWithMatching(params: {
  requesterUid: string;
  patientName: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsRequired: number;
  hospitalName: string;
  hospitalLocation: string;
  city: string;
  district: string;
  state: string;
  pincode?: string;
  contactPhone: string;
  requiredDate: string;
  urgency: RequestUrgency;
  additionalInfo?: string;
}): Promise<{ requestId: string; notifiedCount: number }> {
  const cleanPatient = clampStr(params.patientName, VALIDATION_LIMITS.NAME_MAX);
  const cleanHospital = clampStr(params.hospitalName, VALIDATION_LIMITS.HOSPITAL_NAME_MAX);
  const cleanHospitalLoc = clampStr(params.hospitalLocation, VALIDATION_LIMITS.LOCATION_MAX);
  const cleanCity = clampStr(params.city, VALIDATION_LIMITS.CITY_STATE_MAX);
  const cleanDistrict = clampStr(params.district, VALIDATION_LIMITS.CITY_STATE_MAX);
  const cleanState = clampStr(params.state, VALIDATION_LIMITS.CITY_STATE_MAX);
  const cleanPhone = params.contactPhone.trim();

  if (cleanPatient.length < VALIDATION_LIMITS.NAME_MIN) {
    throw new Error('Patient or requester name must be at least 2 characters.');
  }
  if (cleanHospital.length < VALIDATION_LIMITS.HOSPITAL_NAME_MIN || cleanHospitalLoc.length < 3) {
    throw new Error('Hospital name and ward/location must be at least 3 characters.');
  }
  if (cleanCity.length < VALIDATION_LIMITS.CITY_STATE_MIN || cleanDistrict.length < VALIDATION_LIMITS.CITY_STATE_MIN) {
    throw new Error('City and district must each be at least 2 characters.');
  }
  if (!VALIDATION_LIMITS.INDIAN_PHONE_PATTERN.test(cleanPhone)) {
    throw new Error('Enter a valid 10-digit Indian phone number for the treating hospital contact.');
  }
  if (params.pincode && params.pincode.trim() !== '' && !VALIDATION_LIMITS.PINCODE_PATTERN.test(params.pincode.trim())) {
    throw new Error('Indian PIN code must be 6 digits and cannot start with 0.');
  }
  if (params.requiredDate) {
    const reqMs = Date.parse(params.requiredDate);
    const yesterdayMs = Date.now() - 24 * 3600_000;
    if (!Number.isNaN(reqMs) && reqMs < yesterdayMs) {
      throw new Error('Required date cannot be in the past.');
    }
  }

  const userProfile = await getUserProfile(params.requesterUid);
  if (userProfile?.suspended) {
    throw new Error('Suspended accounts cannot submit new blood requests.');
  }

  const cfg = await getSystemConfig();
  const maxActive = Math.max(1, Math.min(50, cfg.maxActiveRequestsPerUser || 5));

  // Duplicate & rate-limit prevention: check user's existing active requests
  try {
    const existingQ = query(
      collection(db, 'blood_requests'),
      where('requesterUid', '==', params.requesterUid),
      limit(Math.max(15, maxActive + 5))
    );
    const existingSnap = await getDocs(existingQ);
    const active = existingSnap.docs
      .map((d) => d.data() as BloodRequest)
      .filter((r) => !['Completed', 'Cancelled', 'Expired'].includes(r.status));

    if (active.length >= maxActive) {
      throw new Error(`You already have ${active.length} active requests (limit ${maxActive}). Please close or cancel completed requests before submitting another.`);
    }
    const duplicate = active.find(
      (r) =>
        r.bloodGroup === params.bloodGroup &&
        r.hospitalName.toLowerCase() === cleanHospital.toLowerCase() &&
        r.city.toLowerCase() === cleanCity.toLowerCase()
    );
    if (duplicate) {
      throw new Error('An active request for this blood group at the same hospital already exists.');
    }
  } catch (err) {
    if (err instanceof Error && (err.message.includes('active request') || err.message.includes('already exists'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.LIST, 'blood_requests');
  }

  const requestId = generateId('req');
  const reqRef = doc(db, 'blood_requests', requestId);
  const contactRef = doc(db, 'blood_requests', requestId, 'private', 'contact');

  try {
    const createBatch = writeBatch(db);
    createBatch.set(reqRef, {
      requestId,
      requesterUid: params.requesterUid,
      patientName: cleanPatient,
      bloodGroup: params.bloodGroup,
      component: params.component,
      unitsRequired: Math.max(1, Math.min(20, Math.round(params.unitsRequired))),
      hospitalName: cleanHospital,
      hospitalLocation: cleanHospitalLoc,
      city: cleanCity,
      district: cleanDistrict,
      state: cleanState,
      pincode: params.pincode?.trim() || '',
      requiredDate: clampStr(params.requiredDate, 32),
      urgency: params.urgency,
      additionalInfo: clampStr(params.additionalInfo || '', VALIDATION_LIMITS.ADDITIONAL_INFO_MAX),
      status: 'Submitted',
      hospitalVerifiedAvailability: false,
      responseCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    createBatch.set(contactRef, {
      requestId,
      requesterUid: params.requesterUid,
      contactPhone: cleanPhone,
      attendantName: cleanPatient,
      updatedAt: serverTimestamp(),
    });

    await createBatch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `blood_requests/${requestId}`);
  }

  // Match nearby consenting donors prioritized by city -> district -> state (max 10 deduplicated alerts)
  let notifiedCount = 0;
  try {
    const matchedDonors = await searchConsentedDonors({
      bloodGroup: params.bloodGroup,
      state: cleanState,
      onlyAvailable: true,
    });
    const cityNorm = cleanCity.toLowerCase();
    const districtNorm = cleanDistrict.toLowerCase();
    const prioritized = matchedDonors
      .filter((d) => d.uid !== params.requesterUid)
      .sort((a, b) => {
        const score = (d: DonorProfile) =>
          (d.city.toLowerCase() === cityNorm ? 4 : 0) +
          (d.district.toLowerCase() === districtNorm ? 2 : 0) +
          (d.medicalEligibilityStatus === 'hospital_screened' ? 1 : 0);
        return score(b) - score(a);
      })
      .slice(0, 10);

    if (prioritized.length > 0) {
      const batch = writeBatch(db);
      for (const donor of prioritized) {
        // Deterministic ID per request+donor prevents duplicate notifications per request
        const nid = `notif_${requestId}_${donor.uid}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
        batch.set(doc(db, 'notifications', nid), {
          notificationId: nid,
          recipientUid: donor.uid,
          senderUid: params.requesterUid,
          type: 'matching_request',
          title: `${params.urgency.toUpperCase()}: ${params.bloodGroup} needed in ${cleanCity}`,
          body: `${cleanHospital} (${cleanCity}, ${cleanState}) requires ${params.unitsRequired} unit(s) of ${params.component}.`,
          requestId,
          read: false,
          createdAt: serverTimestamp(),
        });
        notifiedCount += 1;
      }
      batch.update(reqRef, {
        status: 'Searching for donors',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch {
    // Notification dispatch is best-effort; request itself succeeded
  }

  return { requestId, notifiedCount };
}

export async function listActiveBloodRequests(): Promise<BloodRequest[]> {
  try {
    const q = query(
      collection(db, 'blood_requests'),
      where('status', 'in', ['Submitted', 'Under review', 'Searching for donors', 'Donor responded', 'Hospital coordination']),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as BloodRequest);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'blood_requests');
  }
}

export async function listMyBloodRequests(uid: string): Promise<BloodRequest[]> {
  try {
    const q = query(collection(db, 'blood_requests'), where('requesterUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as BloodRequest);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'blood_requests');
  }
}

export async function getBloodRequest(requestId: string): Promise<BloodRequest | null> {
  try {
    const snap = await getDoc(doc(db, 'blood_requests', requestId));
    return snap.exists() ? (snap.data() as BloodRequest) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `blood_requests/${requestId}`);
  }
}

export async function getBloodRequestContact(requestId: string): Promise<BloodRequestContact | null> {
  try {
    const snap = await getDoc(doc(db, 'blood_requests', requestId, 'private', 'contact'));
    return snap.exists() ? (snap.data() as BloodRequestContact) : null;
  } catch {
    return null; // Restricted to requester, verified hospital, and admin
  }
}

export async function updateBloodRequestByRequester(
  requestId: string,
  updates: { status?: 'Submitted' | 'Searching for donors' | 'Cancelled'; additionalInfo?: string; urgency?: RequestUrgency; unitsRequired?: number }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'blood_requests', requestId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `blood_requests/${requestId}`);
  }
}

export async function updateBloodRequestByHospital(
  requestId: string,
  hospitalUid: string,
  status: RequestStatus,
  hospitalVerifiedAvailability: boolean,
  requesterUid: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'blood_requests', requestId), {
      status,
      hospitalVerifiedAvailability,
      assignedHospitalUid: hospitalUid,
      updatedAt: serverTimestamp(),
    });
    const nid = generateId('notif');
    batch.set(doc(db, 'notifications', nid), {
      notificationId: nid,
      recipientUid: requesterUid,
      senderUid: hospitalUid,
      type: 'status_change',
      title: `Request status updated: ${status}`,
      body: `Hospital coordinator updated your blood request to "${status}".`,
      requestId,
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `blood_requests/${requestId}`);
  }
}

export async function submitDonorResponse(params: {
  request: BloodRequest;
  donorUid: string;
  donorName: string;
  donorBloodGroup: BloodGroup;
  donorCity: string;
  status: 'accepted' | 'declined';
  consentToShareContact: boolean;
  sharedPhone?: string;
  message?: string;
}): Promise<void> {
  const responseId = `${params.request.requestId}_${params.donorUid}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const respRef = doc(db, 'donor_responses', responseId);
  const safePhone =
    params.consentToShareContact && params.status === 'accepted'
      ? clampStr(params.sharedPhone || '', 20)
      : '';
  try {
    // Query with donorUid filter rather than getDoc(respRef) so non-existent docs never trigger resource == null rule denial
    const existingQ = query(
      collection(db, 'donor_responses'),
      where('donorUid', '==', params.donorUid),
      where('requestId', '==', params.request.requestId),
      limit(1)
    );
    const existingSnap = await getDocs(existingQ);
    if (!existingSnap.empty) {
      await updateDoc(existingSnap.docs[0].ref, {
        status: params.status,
        consentToShareContact: params.consentToShareContact,
        sharedPhone: safePhone,
        message: clampStr(params.message || '', VALIDATION_LIMITS.MESSAGE_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      const batch = writeBatch(db);
      batch.set(respRef, {
        responseId,
        requestId: params.request.requestId,
        requestOwnerUid: params.request.requesterUid,
        donorUid: params.donorUid,
        donorName: clampStr(params.donorName, VALIDATION_LIMITS.NAME_MAX),
        donorBloodGroup: params.donorBloodGroup,
        donorCity: clampStr(params.donorCity, VALIDATION_LIMITS.CITY_STATE_MAX),
        status: params.status,
        consentToShareContact: params.consentToShareContact,
        sharedPhone: safePhone,
        message: clampStr(params.message || '', VALIDATION_LIMITS.MESSAGE_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (params.status === 'accepted') {
        batch.update(doc(db, 'blood_requests', params.request.requestId), {
          responseCount: increment(1),
          status: 'Donor responded',
          updatedAt: serverTimestamp(),
        });

        const nid = `notif_resp_${params.request.requestId}_${params.donorUid}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
        batch.set(doc(db, 'notifications', nid), {
          notificationId: nid,
          recipientUid: params.request.requesterUid,
          senderUid: params.donorUid,
          type: 'donor_response',
          title: `Donor responded to ${params.request.bloodGroup} request`,
          body: `${params.donorName} (${params.donorCity}) voluntarily accepted your request.`,
          requestId: params.request.requestId,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `donor_responses/${responseId}`);
  }
}

export async function listDonorResponsesForRequest(params: {
  requestId: string;
  viewerUid: string;
  isRequestOwner?: boolean;
  isVerifiedHospital?: boolean;
  isAdmin?: boolean;
}): Promise<DonorResponse[]> {
  try {
    const base = [where('requestId', '==', params.requestId)];
    if (!params.isAdmin && !params.isVerifiedHospital) {
      if (params.isRequestOwner) {
        base.push(where('requestOwnerUid', '==', params.viewerUid));
      } else {
        base.push(where('donorUid', '==', params.viewerUid));
      }
    }
    const q = query(collection(db, 'donor_responses'), ...base, limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DonorResponse);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'donor_responses');
  }
}

export async function listMyDonorResponses(donorUid: string): Promise<DonorResponse[]> {
  try {
    const q = query(collection(db, 'donor_responses'), where('donorUid', '==', donorUid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DonorResponse);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'donor_responses');
  }
}

// ============================================================================
// NOTIFICATIONS & REPORTS
// ============================================================================

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export async function listMyNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const q = query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as NotificationItem)
      .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function deleteNotification(notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `notifications/${notificationId}`);
  }
}

export async function submitAbuseReport(params: {
  reporterUid: string;
  targetType: 'blood_request' | 'donor' | 'hospital' | 'user';
  targetId: string;
  reason: string;
  details?: string;
}): Promise<void> {
  const reportId = generateId('rep');
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reportId,
      reporterUid: params.reporterUid,
      targetType: params.targetType,
      targetId: clampStr(params.targetId, 128),
      reason: clampStr(params.reason, 120),
      details: clampStr(params.details || '', 500),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
  }
}

// ============================================================================
// SUPER ADMIN OPERATIONS
// ============================================================================

export async function writeAuditLog(params: {
  actorUid: string;
  actorEmail: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  const logId = generateId('log');
  try {
    await setDoc(doc(db, 'admin_audit_logs', logId), {
      logId,
      actorUid: params.actorUid,
      actorEmail: clampStr(params.actorEmail, 120),
      action: clampStr(params.action, 80),
      targetCollection: clampStr(params.targetCollection, 64),
      targetId: clampStr(params.targetId, 128),
      summary: clampStr(params.summary, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admin_audit_logs/${logId}`);
  }
}

export async function adminFetchAllDashboardData() {
  try {
    const [usersSnap, donorsSnap, hospitalsSnap, reqSnap, respSnap, verSnap, repSnap, logSnap, adminsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'donors'), limit(100))),
        getDocs(query(collection(db, 'hospitals'), limit(100))),
        getDocs(query(collection(db, 'blood_requests'), limit(100))),
        getDocs(query(collection(db, 'donor_responses'), limit(100))),
        getDocs(query(collection(db, 'verification_records'), limit(50))),
        getDocs(query(collection(db, 'reports'), limit(50))),
        getDocs(query(collection(db, 'admin_audit_logs'), limit(50))),
        getDocs(query(collection(db, 'admins'), limit(25))),
      ]);

    return {
      users: usersSnap.docs.map((d) => d.data() as UserProfile),
      donors: donorsSnap.docs.map((d) => d.data() as DonorProfile),
      hospitals: hospitalsSnap.docs.map((d) => d.data() as HospitalProfile),
      requests: reqSnap.docs.map((d) => d.data() as BloodRequest),
      responses: respSnap.docs.map((d) => d.data() as DonorResponse),
      verifications: verSnap.docs.map((d) => d.data() as VerificationRecord),
      reports: repSnap.docs.map((d) => d.data() as AbuseReport),
      auditLogs: logSnap.docs.map((d) => d.data() as AdminAuditLog),
      admins: adminsSnap.docs.map((d) => d.data() as { uid: string; email: string; grantedByUid: string }),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_dashboard');
  }
}

export async function adminToggleUserSuspension(
  targetUid: string,
  suspend: boolean,
  actorUid: string,
  actorEmail: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      suspended: suspend,
      updatedAt: serverTimestamp(),
    });
    const donorSnap = await getDoc(doc(db, 'donors', targetUid));
    if (donorSnap.exists()) {
      await updateDoc(doc(db, 'donors', targetUid), {
        suspended: suspend,
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog({
      actorUid,
      actorEmail,
      action: suspend ? 'SUSPEND_ACCOUNT' : 'REINSTATE_ACCOUNT',
      targetCollection: 'users',
      targetId: targetUid,
      summary: `${suspend ? 'Suspended' : 'Reinstated'} user account ${targetUid}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminReviewHospitalVerification(params: {
  record: VerificationRecord;
  decision: 'verified' | 'rejected';
  reviewNotes: string;
  actorUid: string;
  actorEmail: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'verification_records', params.record.recordId), {
      status: params.decision,
      reviewNotes: clampStr(params.reviewNotes, 300),
      reviewedByUid: params.actorUid,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'hospitals', params.record.hospitalId), {
      verificationStatus: params.decision,
      updatedAt: serverTimestamp(),
    });
    const nid = generateId('notif');
    await setDoc(doc(db, 'notifications', nid), {
      notificationId: nid,
      recipientUid: params.record.ownerUid,
      senderUid: params.actorUid,
      type: 'hospital_verification',
      title: `Hospital verification ${params.decision}`,
      body: `${params.record.hospitalName} verification status: ${params.decision}. ${params.reviewNotes}`,
      read: false,
      createdAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: `HOSPITAL_${params.decision.toUpperCase()}`,
      targetCollection: 'hospitals',
      targetId: params.record.hospitalId,
      summary: `Marked ${params.record.hospitalName} as ${params.decision}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `verification_records/${params.record.recordId}`);
  }
}

export async function adminUpdateReportStatus(
  reportId: string,
  status: AbuseReport['status'],
  actorUid: string,
  actorEmail: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid,
      actorEmail,
      action: 'UPDATE_REPORT',
      targetCollection: 'reports',
      targetId: reportId,
      summary: `Updated abuse report ${reportId} to ${status}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminSaveSystemConfig(
  config: Omit<SystemConfig, 'updatedAt' | 'updatedByUid'>,
  actorUid: string,
  actorEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'system_config', 'default'), {
      ...config,
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid,
      actorEmail,
      action: 'UPDATE_SYSTEM_CONFIG',
      targetCollection: 'system_config',
      targetId: 'default',
      summary: `Updated rate-limit & operational safety config`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'system_config/default');
  }
}

export async function getSystemConfig(): Promise<SystemConfig> {
  try {
    const snap = await getDoc(doc(db, 'system_config', 'default'));
    if (snap.exists()) {
      return snap.data() as SystemConfig;
    }
  } catch {
    // Use defaults if not configured yet
  }
  return {
    maxActiveRequestsPerUser: 5,
    notificationCooldownMinutes: 30,
    locationShareMaxHours: 24,
    emergencyNotice: 'In medical emergencies, contact your treating hospital or call 108 / 112 immediately.',
  };
}

export async function adminGrantAdminAccess(
  targetUid: string,
  targetEmail: string,
  actorUid: string,
  actorEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'admins', targetUid), {
      uid: targetUid,
      email: targetEmail,
      grantedByUid: actorUid,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', targetUid), {
      role: 'super_admin',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid,
      actorEmail,
      action: 'GRANT_ADMIN',
      targetCollection: 'admins',
      targetId: targetUid,
      summary: `Granted Super Admin access to ${targetEmail}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${targetUid}`);
  }
}

export async function adminUpdateBloodRequestStatus(
  requestId: string,
  status: RequestStatus,
  actorUid: string,
  actorEmail: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'blood_requests', requestId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid,
      actorEmail,
      action: 'ADMIN_UPDATE_REQUEST_STATUS',
      targetCollection: 'blood_requests',
      targetId: requestId,
      summary: `Admin set blood request ${requestId} status to ${status}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `blood_requests/${requestId}`);
  }
}

export async function deleteAccountData(uid: string): Promise<void> {
  try {
    const notifsSnap = await getDocs(query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(100)));
    if (!notifsSnap.empty) {
      const batch = writeBatch(db);
      notifsSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid, 'private', 'contact'));
    await deleteDoc(doc(db, 'donors', uid));
    await deleteDoc(doc(db, 'location_consents', uid));
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}
