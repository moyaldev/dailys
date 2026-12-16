# LifeSync Exclusive Access & Workspace Security Specification

## 1. Data Invariants
1. No public sign-up: Only `isAdmin()` can create license IDs in `/lifesync_licenses/{regId}` (automatically assigned `plan: 'pro'`).
2. One-time immutable Admin bootstrap: `/adminConfig/lifesync_config` can only be read by `isAdmin()` and can never be updated or deleted once locked.
3. Atomic license activation: Activating a `'pending'` ID in `/lifesync_licenses/{regId}` MUST atomically create a matching `'active'` `/lifesync_grants/{request.auth.uid}` in the same `writeBatch`.
4. Workspace preservation & privacy isolation: `workspaceId` stays locked to the license owner; even `isAdmin()` can ONLY access their own workspace (`request.auth.uid == workspaceId`), never buyers' private workspaces.
5. Instant access revocation: Setting `/lifesync_grants/{uid}.status` to `'revoked'` immediately blocks all reads and writes in `/lifesync_workspaces/{workspaceId}/...`.
6. Clean LifeSync schema isolation: Only LifeSync-relevant collections (`profile`, `tasks`, `focus_sessions`, `calendar_events`, `habits`, `goals`, `notes_wellness`, `finance_items`, `health_personal`, `system_logs`) are permitted; all list queries require `resource.data.ownerId == workspaceId`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/lifesync_licenses/LS-1111-2222-3333`.
2. Non-admin list scrape on `/lifesync_licenses` or get on `/adminConfig/lifesync_config`.
3. Non-admin create on `/lifesync_licenses/LS-FAKE-0000-0001`.
4. Shadow field injection on license activation (`isAdmin: true`).
5. Plan tampering during activation (`plan != 'pro'`).
6. Non-atomic `/lifesync_grants/{uid}` creation without a pending license.
7. Cross-user workspace snooping (even by `isAdmin()` on a buyer's `workspaceId`).
8. Overwriting locked `/adminConfig/lifesync_config`.
9. Self-admin privilege escalation on `/lifesync_admin/{attackerUid}`.
10. Revoked user accessing `/lifesync_workspaces/{workspaceId}/tasks/{id}`.
11. Invalid subcollection item ID (`bad..id/hack`) or shadow key in `data`.
12. Client-spoofed `createdAt` or unguarded `list` without `ownerId == workspaceId`.
