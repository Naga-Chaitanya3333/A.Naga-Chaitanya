export type UserRole = 'patient' | 'donor' | 'hospital' | 'super_admin';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export type BloodComponent =
  | 'Whole Blood'
  | 'Packed Red Blood Cells (PRBC)'
  | 'Fresh Frozen Plasma (FFP)'
  | 'Platelet Concentrate'
  | 'Cryoprecipitate'
  | 'Hospital Specified';

export type RequestUrgency = 'critical' | 'urgent' | 'scheduled';

export type RequestStatus =
  | 'Submitted'
  | 'Under review'
  | 'Searching for donors'
  | 'Donor responded'
  | 'Hospital coordination'
  | 'Completed'
  | 'Cancelled'
  | 'Expired';

export type AppLanguage = 'en' | 'hi' | 'te';

export type ScreenRoute =
  | 'splash'
  | 'welcome'
  | 'login'
  | 'register'
  | 'role-select'
  | 'dashboard'
  | 'patient-dashboard'
  | 'donor-dashboard'
  | 'hospital-dashboard'
  | 'emergency-request'
  | 'blood-search'
  | 'nearby-donors'
  | 'interactive-map'
  | 'donor-profile'
  | 'request-details'
  | 'notifications'
  | 'request-tracking'
  | 'donation-history'
  | 'hospital-verification'
  | 'profile'
  | 'privacy-consent'
  | 'admin-dashboard'
  | 'admin-analytics'
  | 'help-support'
  | 'ai-hub';

// Validation constants synchronized verbatim with firebase-blueprint.json
export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  NAME_MIN: 2,
  NAME_MAX: 80,
  HOSPITAL_NAME_MIN: 3,
  HOSPITAL_NAME_MAX: 120,
  LOCATION_MAX: 200,
  CITY_STATE_MIN: 2,
  CITY_STATE_MAX: 64,
  PINCODE_PATTERN: /^[1-9][0-9]{5}$/,
  INDIAN_PHONE_PATTERN: /^(\+91)?[6-9][0-9]{9}$/,
  ADDITIONAL_INFO_MAX: 500,
  MESSAGE_MAX: 300,
} as const;

export const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const BLOOD_COMPONENTS: BloodComponent[] = [
  'Whole Blood',
  'Packed Red Blood Cells (PRBC)',
  'Fresh Frozen Plasma (FFP)',
  'Platelet Concentrate',
  'Cryoprecipitate',
  'Hospital Specified',
];

export const REQUEST_STATUSES: RequestStatus[] = [
  'Submitted',
  'Under review',
  'Searching for donors',
  'Donor responded',
  'Hospital coordination',
  'Completed',
  'Cancelled',
  'Expired',
];

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  bloodGroup?: BloodGroup | 'Unknown';
  state: string;
  district: string;
  city: string;
  pincode?: string;
  preferredLanguage?: AppLanguage;
  suspended: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateContact {
  uid: string;
  phone: string;
  emergencyContact?: string;
  updatedAt?: unknown;
}

export interface DonorProfile {
  uid: string;
  displayName: string;
  bloodGroup: BloodGroup;
  state: string;
  district: string;
  city: string;
  pincode?: string;
  approxLat?: number;
  approxLng?: number;
  availabilityStatus: 'available' | 'unavailable' | 'paused';
  consentToNotify: boolean;
  locationSharingEnabled: boolean;
  locationUpdatedAt?: string;
  locationExpiresAt?: string;
  medicalEligibilityStatus: 'self_reported_unverified' | 'hospital_screened';
  totalDonations: number;
  lastDonatedAt?: string;
  suspended: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HospitalProfile {
  hospitalId: string;
  ownerUid: string;
  name: string;
  type: 'hospital' | 'blood_bank' | 'medical_college';
  licenseNumber: string;
  state: string;
  district: string;
  city: string;
  pincode?: string;
  address: string;
  deskPhone: string;
  lat?: number;
  lng?: number;
  verificationStatus: 'pending' | 'verified' | 'rejected';
  availableComponents?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BloodRequest {
  requestId: string;
  requesterUid: string;
  patientName: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsRequired: number;
  hospitalName: string;
  hospitalLocation: string;
  hospitalId?: string;
  assignedHospitalUid?: string;
  city: string;
  district: string;
  state: string;
  pincode?: string;
  requiredDate: string;
  urgency: RequestUrgency;
  additionalInfo?: string;
  status: RequestStatus;
  hospitalVerifiedAvailability?: boolean;
  responseCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BloodRequestContact {
  requestId: string;
  requesterUid: string;
  contactPhone: string;
  attendantName?: string;
  updatedAt?: unknown;
}

export interface DonorResponse {
  responseId: string;
  requestId: string;
  requestOwnerUid: string;
  donorUid: string;
  donorName: string;
  donorBloodGroup: BloodGroup;
  donorCity: string;
  status: 'accepted' | 'declined' | 'completed';
  consentToShareContact: boolean;
  sharedPhone?: string;
  message?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  notificationId: string;
  recipientUid: string;
  senderUid: string;
  type:
    | 'matching_request'
    | 'donor_response'
    | 'status_change'
    | 'hospital_verification'
    | 'request_expiry'
    | 'security_alert';
  title: string;
  body: string;
  requestId?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface LocationConsent {
  uid: string;
  consentGranted: boolean;
  purposeAcknowledged: boolean;
  durationHours: number;
  expiresAt?: string;
  updatedAt?: unknown;
}

export interface VerificationRecord {
  recordId: string;
  hospitalId: string;
  ownerUid: string;
  hospitalName: string;
  licenseNumber: string;
  registrationAuthority: string;
  documentSummary: string;
  status: 'pending' | 'verified' | 'rejected';
  reviewNotes?: string;
  reviewedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AbuseReport {
  reportId: string;
  reporterUid: string;
  targetType: 'blood_request' | 'donor' | 'hospital' | 'user';
  targetId: string;
  reason: string;
  details?: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminAuditLog {
  logId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface SystemConfig {
  maxActiveRequestsPerUser: number;
  notificationCooldownMinutes: number;
  locationShareMaxHours: number;
  emergencyNotice: string;
  updatedByUid?: string;
  updatedAt?: unknown;
}
