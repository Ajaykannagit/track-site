# Functional Test Matrix — Site & Steel

**Branch:** `audit/pre-release-checkpoint`
**Test Environment:** `http://localhost:8080` (Demo session: `accounts@demo.brickweld.in` · `Viewer, Accounts / Back Office`) + Vitest (`@vitest/coverage-v8`)

> **Classification Rule:** Page rendering alone does not qualify a module as functionally passed. Live multi-role CRUD and Supabase RLS tests are marked **BLOCKED** where isolated test database / per-role credentials (`md`, `supervisor`, `viewer`) are unavailable.

| Module | Feature / Scenario | User Role | Expected Behaviour | Actual Result & Evidence | Status |
|---|---|---|---|---|---|
| Auth | Unauthenticated route gate (`/_authenticated/*`) | Anonymous | Redirects to `/auth` when no session | Verified in `src/routes/_authenticated/route.tsx` (`supabase.auth.getUser()`) | PASS |
| Auth | Authenticated `/auth` redirect | `accounts` | Visiting `/auth` with active session redirects to `/dashboard` | Redirected to `/dashboard` in browser QA | PASS |
| Auth | Session expiry & re-authentication | All | Expired session redirects to `/auth` | Not executed in live browser | NOT TESTED |
| RBAC | Role permission matrix (`canAccess`, etc.) | `md`, `supervisor`, `accounts`, `viewer` | Enforces role-based permissions | `src/tests/permissions.test.ts` (4/4 tests pass; 83.33% Stmts) | PASS |
| RBAC / RLS | Live Supabase RLS policies at DB/API level | `md`, `supervisor`, `accounts`, `viewer` | Unauthorized role API calls rejected by RLS | No isolated test DB or per-role credentials available | BLOCKED |
| Dashboard | Page render, KPIs, 0 console/network errors | `accounts` | Renders cleanly on desktop & mobile | 0 console errors, 0 failed requests in browser QA | PASS |
| Projects | Status `TabsList` mobile layout (`390x844`) | `accounts` | Wrapped tabs do not overlap `All Clients` dropdown | Fixed `h-auto gap-1` in `projects.index.tsx:330` | PASS |
| Projects | Create / Edit / Delete project (UI -> DB -> Refresh) | `md`, `accounts` | Persists to Supabase & survives refresh | No isolated test DB for live mutations | BLOCKED |
| Attendance | Wage & rate-lock calculations | System | Computes daily/overtime/rate-locked wages accurately | `attendanceRateLock.test.ts` (6/6) + `wageRules.test.ts` (10/10) pass | PASS |
| Attendance | Live attendance grid save & persistence | `supervisor`, `accounts` | Saves attendance & persists after refresh | Page rendered cleanly; live DB mutation blocked | BLOCKED |
| Materials | PO-linked GRN receipt status sync (`BUG-001`) | System | Syncs PO status without `ReferenceError` or double-count | Fixed `savedReceiptId` -> `receiptId`; `regressionBugFixes.test.ts` passes | PASS |
| Materials | Live Indent -> PO -> GRN -> Payment CRUD | `supervisor`, `accounts` | Full workflow persists in Supabase | Page rendered cleanly; live DB mutation blocked | BLOCKED |
| Contractors | Bill validation (`gross <= 0`, `deductions > gross`) (`BUG-003`) | System | Rejects invalid bill amounts with `toast.error` | Added `toast` import; `regressionBugFixes.test.ts` passes | PASS |
| Contractors | Live Work Order -> Bill -> Payment CRUD | `accounts` | Persists in Supabase | Page rendered cleanly; live DB mutation blocked | BLOCKED |
| Accounts | Ledger, passbook, contra page render | `accounts` | Renders cleanly with 0 console/network errors | Verified in browser QA | PASS |
| Reports | Zoho P&L CSV export (`BUG-002`, `BUG-004`) | System | Exports `ACCOUNT,TRANSACTIONS,TOTAL (INR)` with formula-injection protection | Fixed `CsvColumn` mapping; `regressionBugFixes.test.ts` & `csv.test.ts` pass | PASS |
| Reports | Live browser CSV download & file inspection | `accounts` | Downloaded `.csv` matches UI totals | Not executed in live browser | NOT TESTED |
| DB Engine | Soft-delete, receipt reconciliation, notification severity | System | Enforces constraints & reconciliation | `databaseEngine.test.ts` (4/4) + `duplicateAndReceiptFixes.test.ts` (18/18) pass | PASS |
| Masters / Audit / Settings | Page render & 0 console/network errors | `accounts` | Renders cleanly on desktop & mobile | Verified in browser QA | PASS |
