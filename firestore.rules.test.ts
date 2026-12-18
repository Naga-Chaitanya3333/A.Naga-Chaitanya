/**
 * Security Rules Verification Spec for LIFE LINK AI
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules invariants.
 * Run in an environment with @firebase/rules-unit-testing & Firestore Emulator when available.
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Self-Admin Registration',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'role=super_admin rejected on self-registration',
  },
  {
    id: 2,
    name: 'Role Escalation Update',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'affectedKeys blocks non-admin mutation of role or suspended',
  },
  {
    id: 3,
    name: 'Ghost Field Injection on Donor',
    collection: 'donors',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'keys().hasOnly() rejects unknown ghost fields',
  },
  {
    id: 4,
    name: 'Self-Verified Hospital Creation',
    collection: 'hospitals',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'verificationStatus must equal pending on create',
  },
  {
    id: 5,
    name: 'Unverified Email Admin Spoof',
    collection: 'admin_audit_logs',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'isAdmin() mandates request.auth.token.email_verified == true',
  },
  {
    id: 6,
    name: 'PII Contact Scraping',
    collection: 'users/{uid}/private/contact',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'private subcollection restricted to isOwner(uid) || isAdmin()',
  },
  {
    id: 7,
    name: 'Cross-Owner Request Hijack',
    collection: 'blood_requests',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Requester update requires existing().requesterUid == request.auth.uid',
  },
  {
    id: 8,
    name: 'Terminal State Re-opening',
    collection: 'blood_requests',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Completed/Cancelled/Expired requests locked for non-admins',
  },
  {
    id: 9,
    name: 'Spoofed Client Timestamp',
    collection: 'blood_requests',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'createdAt and updatedAt must strictly equal request.time',
  },
  {
    id: 10,
    name: 'Path ID Poisoning',
    collection: 'blood_requests',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId enforces <= 128 chars and ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 11,
    name: 'Audit Log Mutation',
    collection: 'admin_audit_logs',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Audit logs are strictly append-only (update/delete: false)',
  },
  {
    id: 12,
    name: 'Blanket User List Scraping',
    collection: 'users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'allow list requires resource.data.uid == request.auth.uid || isAdmin()',
  },
];
