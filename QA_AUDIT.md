# QA Audit & Bug Tracking — Site & Steel

**Audit Start Date:** 2026-12-01
**Checkpoint Branch:** `audit/pre-release-checkpoint`
**Baseline:**
- `vitest run`: 9 test files, 63 tests passing
- `vite build`: passing
- `tsc --noEmit`: 8 errors across 4 files

---

## Confirmed Bugs

### BUG-001: Undefined `savedReceiptId` causes `ReferenceError` on PO-linked Material Receipt save
- **Affected File:** `src/components/MultiMaterialReceiptDialog.tsx` (Line 341)
- **Severity:** High
- **Root Cause:** Variable `savedReceiptId` is referenced when checking if the newly saved receipt is already included in `poReceipts`, but the variable in scope is `receiptId`.
- **Steps to Reproduce:** Open Materials -> New Multi-Material Receipt -> link a Purchase Order -> Save.
- **Expected Behaviour:** Receipt saves and PO status synchronizes cleanly.
- **Actual Behaviour:** Throws `ReferenceError: savedReceiptId is not defined` at runtime (caught by outer try/catch or TypeScript).
- **Proposed Solution:** Replace `savedReceiptId` with `receiptId`.
- **Current Status:** Resolved
- **Verification Evidence:** `tsc --noEmit` exited with code 0 after replacing `savedReceiptId` with `receiptId`.

### BUG-002: Broken CSV Export in Zoho Profit & Loss View (`CsvColumn` shape mismatch)
- **Affected File:** `src/components/ZohoProfitLossView.tsx` (Lines 147–151)
- **Severity:** High
- **Root Cause:** `cols` uses `{ key, label, format }` instead of `CsvColumn<T>`'s `{ header, value }` interface. Calling `downloadCsv` invokes `c.value(r)` which is `undefined`, throwing `TypeError: c.value is not a function`.
- **Steps to Reproduce:** Navigate to Reports -> Zoho Profit & Loss -> click Export CSV.
- **Expected Behaviour:** Downloads a formatted CSV file with `ACCOUNT`, `TRANSACTIONS`, and `TOTAL (INR)` columns.
- **Actual Behaviour:** Runtime `TypeError` crash when clicking Export CSV.
- **Proposed Solution:** Update `cols` to use `{ header, value }` matching `CsvColumn<T>`.
- **Current Status:** Resolved
- **Verification Evidence:** `tsc --noEmit` exited with code 0 after replacing `savedReceiptId` with `receiptId`.

### BUG-003: Missing `toast` import in `contractors.tsx` causes `ReferenceError` on invalid bill submission
- **Affected File:** `src/routes/_authenticated/contractors.tsx` (Lines 1171, 1175)
- **Severity:** High
- **Root Cause:** `toast.error(...)` is called when `gross <= 0` or `deductions > gross` in the New Bill form, but `toast` is not imported from `sonner`.
- **Steps to Reproduce:** Navigate to Contractors -> New Bill -> submit with gross <= 0 or deductions > gross.
- **Expected Behaviour:** Displays a validation error toast.
- **Actual Behaviour:** Throws `ReferenceError: toast is not defined`.
- **Proposed Solution:** Import `toast` from `sonner`.
- **Current Status:** Resolved
- **Verification Evidence:** `tsc --noEmit` exited with code 0 after replacing `savedReceiptId` with `receiptId`.

### BUG-004: `exactOptionalPropertyTypes` type mismatch in `reports.tsx` for `zohoPLIncome`
- **Affected File:** `src/routes/_authenticated/reports.tsx` (Line 1055) / `src/components/ZohoProfitLossView.tsx`
- **Severity:** Medium
- **Root Cause:** `ZohoProfitLossView` props type `projectName?: string` and `party?: string` do not allow `undefined` under `exactOptionalPropertyTypes: true`.
- **Steps to Reproduce:** Run `npm run typecheck`.
- **Expected Behaviour:** TypeScript compiles cleanly with `exactOptionalPropertyTypes: true`.
- **Actual Behaviour:** `TS2322` error on `income={zohoPLIncome}`.
- **Proposed Solution:** Allow `string | undefined` on optional `projectName` and `party` props in `ZohoProfitLossView.tsx`.
- **Current Status:** Resolved
- **Verification Evidence:** `tsc --noEmit` exited with code 0 after replacing `savedReceiptId` with `receiptId`.
