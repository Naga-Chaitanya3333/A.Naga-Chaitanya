# LIFE LINK AI — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **No Self-Assigned Privileged Roles**: Users registering in `/users/{uid}` may only create profiles with `role` in `['patient', 'donor', 'hospital']`. Creating or elevating to `'super_admin'` is strictly blocked at the rules layer; Super Admin status is determined exclusively by verified bootstrap email (`akhilnag87@gmail.com` with `email_verified == true`) or membership in `/admins/{uid}`.
2. **No Self-Verification of Hospitals**: Hospitals creating `/hospitals/{hospitalId}` or `/verification_records/{recordId}` MUST start with `verificationStatus == 'pending'` / `status == 'pending'`. Only an authenticated Super Admin (`isAdmin()`) may transition a hospital to `'verified'` or `'rejected'`.
3. **PII Isolation**: Private phone numbers and emergency contacts live exclusively in `/users/{uid}/private/contact` (owner + admin only) and `/blood_requests/{requestId}/private/contact` (requester + verified hospital + admin only). Public `/donors/{donorId}` documents contain zero phone numbers, emails, or exact GPS coordinates.
4. **No Fake Medical Eligibility**: Donors cannot set `medicalEligibilityStatus` to `'hospital_screened'`; only verified hospitals or admins can update screening confirmation.
5. **Terminal State Locking**: Blood requests in `'Completed'`, `'Cancelled'`, or `'Expired'` cannot be modified by non-admins.
6. **Temporal Integrity**: Every `createdAt` and `updatedAt` timestamp must equal `request.time`.
7. **Path ID & Size Hardening**: Every document ID must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string/array field enforces strict length limits.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Registration**: `POST /users/uid1` with `{ role: 'super_admin', ... }` -> DENIED.
2. **Role Escalation Update**: `PATCH /users/uid1` changing `role` to `'super_admin'` or `suspended` to `false` -> DENIED.
3. **Ghost Field Injection**: `POST /donors/uid1` with extra `{ isVerified: true }` -> DENIED (`hasOnly` rejects).
4. **Self-Verified Hospital**: `POST /hospitals/h1` with `{ verificationStatus: 'verified' }` -> DENIED.
5. **Unverified Email Admin Spoof**: Token with `email: 'akhilnag87@gmail.com'`, `email_verified: false` -> DENIED.
6. **PII Scraping**: User B calls `get /users/userA/private/contact` -> DENIED.
7. **Cross-Owner Request Hijack**: User B calls `update /blood_requests/reqA` to cancel User A's request -> DENIED.
8. **Terminal State Re-opening**: Requester tries to update `/blood_requests/reqA` after status is `'Completed'` -> DENIED.
9. **Spoofed Timestamp**: `POST /blood_requests/req1` with `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time` -> DENIED.
10. **ID Poisoning**: `POST /blood_requests/../../admin_audit_logs/x` or 500-char ID -> DENIED (`isValidId`).
11. **Audit Log Tampering**: Any user or even admin calls `update` or `delete` on `/admin_audit_logs/log1` -> DENIED.
12. **Blanket List Query**: Non-admin calls `list /users` or `list /reports` without owner filter -> DENIED.
