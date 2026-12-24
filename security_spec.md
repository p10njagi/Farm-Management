# Fieldledger Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Tenant Ownership**: Every record in every operational collection carries an immutable `ownerId` matching `request.auth.uid`. Cross-user `get`, `list`, `create`, `update`, or `delete` operations are denied.
2. **Verified Identity for Writes**: All write operations (`create`, `update`, `delete`) require `request.auth.token.email_verified == true`.
3. **PII Isolation**: User email and phone are isolated in `/users/{userId}/private/contact`, never stored in `/users/{userId}`.
4. **Relational Integrity**:
   - `scoutingLogs`, `harvestRecords`, `cropActivities`, and `soilTests` reference an existing `fieldId` owned by the same user (verified with `getAfter()` to allow atomic batch seeding).
   - `vetRecords`, `breedingLogs`, `dailyAnimalLogs`, and `animalSales` reference an existing `animalId` owned by the same user (verified with `getAfter()`). `productionLogs` optionally references a user-owned `animalId` when non-empty.
   - `inventoryMovements` reference an existing `inventoryItemId` owned by the same user (verified with `getAfter()` to allow atomic batch stock creation and deduction).
   - `leaveRequests` and `payrollRuns` reference an existing `workerId` owned by the same user (verified with `getAfter()`).
   - `workspaceMembers` reference an existing `roleId` in `workspaceRoles` owned by the same user (verified with `getAfter()`).
5. **Immutable Audit Fields**: `ownerId` and `createdAt` cannot be modified after creation. `createdAt == request.time` on create; `updatedAt == request.time` on update. `inventoryMovements` records are append-only (`allow update: if false;`). `auditLogs` records are strictly append-only and tamper-proof (`allow update, delete: if false;`), and `actorUid` must equal `request.auth.uid`.
6. **Terminal State Locking & System Role Protection**:
   - `tasks`: Once `status == 'completed'`, no further updates are permitted.
   - `transactions`: Once `status == 'paid'`, no further updates are permitted.
   - `leaveRequests`: Once `status` is `'rejected'` or `'cancelled'`, no further updates are permitted.
   - `payrollRuns`: Once `status == 'paid'`, financial amounts are locked (only one-time `postedToLedger: false -> true` sync allowed).
   - `animalSales`: Once `postedToLedger == true`, financial amounts and sale quantities are locked (only `paymentStatus` and `notes` updates allowed).
   - `traceabilityLots`: Once `status == 'shipped'`, no further updates are permitted.
   - `complianceLogs`: Once `status == 'certified'`, no further updates are permitted.
   - `workspaceRoles`: The built-in `'owner'` role cannot be modified or deleted; system roles (`isSystem == true`) cannot be deleted.
7. **Strict Schema Enforcement**: Every `create` verifies `hasAll` and `hasOnly` allowed keys; every `update` wraps `isValid[Entity](incoming())` and uses named action branches with `affectedKeys().hasOnly(...)`. `budgets` enforces immutable `budgetType` and `module` on update. `workspaceRoles` enforces bounded module allowlists via `.hasOnly(...)` on `allowedPages`, `createPages`, `editPages`, and `deletePages`. `workspaceMembers` PII (`email`) is strictly restricted to `isOwner(ownerId)`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Cross-Owner Read**: User B lists `/fields` without `where('ownerId', '==', uidB)`.
2. **Owner Spoofing on Create**: User A creates `/fields/f1` with `ownerId: "user_b"`.
3. **Unverified Email Write**: Token with `email_verified: false` creates `/inventoryItems/i1`.
4. **Shadow Field Injection**: User A updates `/tasks/t1` with extra ghost field `isAdminApproved: true`.
5. **ID Poisoning**: User A writes `/fields/` with a 200-char ID or ID containing `../$`.
6. **Oversized String Exhaustion**: User A creates `/fields/f2` with `notes` exceeding 500 chars.
7. **Orphaned Scouting Log**: User A creates `/scoutingLogs/s1` with nonexistent `fieldId: "missing_field"`.
8. **Cross-Tenant Vet Record**: User A creates `/vetRecords/v1` referencing User B's `animalId`.
9. **Client Timestamp Forgery**: User A creates `/transactions/tx1` with backdated `createdAt` not equal to `request.time`.
10. **Immutable Field Tampering**: User A updates `/harvestRecords/h1` changing `ownerId` or `createdAt`.
11. **Terminal State Bypass**: User A updates `/tasks/t1` after `status` is already `'completed'`.
12. **PII Leak Attempt**: User B reads `/users/user_a/private/contact`.
