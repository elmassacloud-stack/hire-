# Security Specification - ALMASA AI CV Screening (Strict Admin-Only Allowlist)

## 1. Data Invariants
1. **Strict Invite-Only Access**: Only the primary bootstrapped admin (`elmassacloud@gmail.com`) and emails explicitly added by an Admin in `/authorizedEmails/{emailKey}` with `active == true` may access the system or any Firestore collection.
2. **Admin-Only Provisioning**: ONLY Admins (`isAdmin()`) may create, update roles/status, list, or delete entries in `/authorizedEmails/{emailKey}`. Public self-signup is completely disabled.
3. **Primary Admin Immutability**: The primary admin (`elmassacloud@gmail.com`) can never be deleted, deactivated, or demoted from `admin`.
4. **No Self-Role Escalation**: A non-admin user can never modify `role`, `active`, `email`, `addedBy`, or `createdAt` in `/authorizedEmails` or `/users`. When signing in, they can only sync `uid`, `lastLogin`, and `updatedAt` on their own active record.
5. **Email Verification Enforced**: Every `request.auth.token.email` check strictly mandates `request.auth.token.email_verified == true` to prevent email spoofing.
6. **Immutable Audit Trail**: `/auditLogs/{logId}` is strictly append-only for authorized staff (`actorUid == request.auth.uid`); updates and deletes are unconditionally denied.
7. **Role-Scoped Writes**: Candidates and Vacancies can only be created/updated by Admins or Recruiters (Hiring Managers may update interview feedback/notes on candidates and create matches). Candidate and Vacancy deletions are strictly Admin-only.

## 2. Dirty Dozen Threat Vectors & Mitigations
1. **Unauthenticated PII Read**: Anonymous read on `/candidates/{id}` or `/authorizedEmails/{id}` -> Denied by default-deny catch-all and `isAuthorizedUser()`.
2. **Unauthorized Google Account Login**: Random verified Gmail not in `/authorizedEmails` attempts to read `/candidates` -> Denied because `exists(/authorizedEmails/$(email))` is false.
3. **Unauthorized Self-Allowlisting**: Non-admin user attempts `create` on `/authorizedEmails/attacker@gmail.com` -> Denied (`allow create: if isAdmin()`).
4. **Self-Role Escalation**: Authorized recruiter updates own `/authorizedEmails/{email}` setting `role: 'admin'` -> Denied (`affectedKeys().hasOnly(['uid', 'lastLogin', 'updatedAt'])` + `incoming().role == existing().role`).
5. **Email Spoofing Attack**: Unverified token with `email: 'elmassacloud@gmail.com'` and `email_verified: false` -> Denied (`isVerifiedEmail()` checks `email_verified == true`).
6. **PII Directory Scraping**: Recruiter attempts `list` on `/authorizedEmails` or `/users` -> Denied (`allow list: if isAdmin()`).
7. **Ghost Field Poisoning**: Injecting unexpected fields like `isSuperUser: true` into `/authorizedEmails` -> Denied via `keys().hasOnly(...)`.
8. **Audit Log Tampering**: Any user (even Admin) tries to `update` or `delete` `/auditLogs/{logId}` -> Denied (`allow update, delete: if false`).
9. **Audit Impersonation**: Creating an audit log with `actorUid != request.auth.uid` -> Denied (`incoming().actorUid == request.auth.uid`).
10. **Primary Admin Lockout / Sabotage**: Secondary admin tries to delete or demote `elmassacloud@gmail.com` -> Denied (`emailKey != 'elmassacloud@gmail.com'`).
11. **Deactivated User Persistence**: Suspended user (`active: false`) tries to read candidates -> Immediately denied synchronously (`getAuthorizedEmailData().active == true`).
12. **Path/Payload Poisoning**: Submitting oversized IDs or string fields -> Blocked by `isValidId()`, `isValidEmailId()`, and `.size()` limits.
