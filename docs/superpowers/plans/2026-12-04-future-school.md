# FUTURE School Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans to implement each task. Track completion with the checkboxes below.

**Goal:** Deliver the 17 approved menus as a single-branch Thai school application with verifiable enrollment, scheduling, stock and cash accounting.

**Architecture:** Next.js App Router renders forms and reports. Server mutations authenticate the session, check the menu permission and write each business event to local SQLite in one transaction. The daily worker uses the same domain functions and database. Build vertical workflows in order; do not expose empty menus to staff.

**Tech Stack:** Next.js 16.5, React 19, TypeScript, Node 24, SQLite, node:test. Follow the installed Next.js guides before changing routing or caching. Use the approved design in ../specs/2026-12-04-future-school-design.md for the business rules.

## Delivery sequence and acceptance checks

- [ ] **1. Database and access.** Create lib/db.ts, lib/auth.ts, lib/menu-access.ts, scripts/create-admin.mjs, app/login/page.tsx, app/page.tsx, app/users/page.tsx and app/settings/page.tsx. Bootstrap the first administrator from the local machine. Store one role per user, menu grants, permitted landing page and hashed expiring sessions. Resolve permissions on every protected read and mutation. Verify a scheduling user can move a lesson but cannot read a bill via a direct URL. Verify disabling an account invalidates its session.
- [ ] **2. Appointments, students and catalog.** Create app/appointments, app/students and app/courses route directories and lib/enrollment.ts. Test a multiple-subject assessment followed by one combined invoice; unpaid prospects have an internal identifier only. Permit direct registration and old student returns. Allocate student numbers transactionally, checking the transition from 999 to 1000.
- [ ] **3. Billing and receipts.** Create lib/billing.ts, lib/cash-ledger.ts, app/payments/page.tsx and app/documents/[id]/page.tsx. Snapshot invoice lines, school identity, allocated discounts and course terms. Accept installments on one invoice, assign stable payment and document IDs, charge card fees only on the card portion, print A5, filter and export Excel/JSON. Verify a December deposit of 1000 and January balance of 2000 produces cash income in both months and one January sale of 3000. Retry the settlement concurrently; verify one final receipt and one enrollment per line.
- [ ] **4. Scheduling and renewal.** Create lib/scheduling.ts, lib/renewal.ts, app/schedule/page.tsx and scripts/school-jobs.mjs. Keep capacity reservations, actual attendance, billed hours and open slots distinct. Check booking before full payment, capacity rejection, waiting moves, correction of first attendance, closure-driven transfers and recalculation of actual end dates. Run the 00:05 job twice against one fixture; verify one deduction. Crossing from 3 to 1 hours must open one combined unpaid renewal invoice; crossing the threshold in another subject must reuse the invoice. Verify the 08:00 LINE staff digest excludes invoices and is idempotent. Use simulated time and a local fake sender for tests.
- [ ] **5. Expenses, payroll and assets.** Create lib/vouchers.ts and app/expenses, app/payroll and app/assets route directories. Share one PV reference across source records. Test planned expense 2000 paid 1850 in January, payroll approval immediately paid with one PV, historical payroll without a PV, cash purchases attached to existing PVs and installment purchases without a deposit. Correcting payroll must preserve actual payments and require a reason. Confirm retirement stops depreciation without extinguishing debt.
- [ ] **6. Loans and capital.** Create lib/loans.ts, lib/capital.ts, app/loans/page.tsx and app/capital/page.tsx. Verify equal and stepped installments, full payment only, one PV for principal/interest/penalty, early payoff and interest outstanding at period end. Check transfers sum to zero, approved count adjustments leave profit unchanged, and withdrawals leave cumulative invested capital unchanged.
- [ ] **7. Monthly reports and workbook inventory.** Create lib/monthly-report.ts, lib/stock.ts, app/monthly-report/page.tsx and app/stock/page.tsx. Cover four subjects and subject-specific levels. Test draft issue quantity 3 changed to 4, then confirmed: stock shows 4. Monthly closing distinguishes blank from zero. Unissued sets carry opening plus receipts; counted sets carry actual balances. Reopen January and verify recalculation through February preserves its actual count and prior audit history.
- [ ] **8. Dashboard and recovery.** Create lib/dashboard.ts, app/dashboard/page.tsx and scripts/backup.mjs. Use a common Asia/Bangkok cutoff for cash activity, liabilities and cumulative profit. Check 30-day renewal cohorts, incomplete observation windows, monthly targets and cumulative owner returns independently of distributions. Write consistent local backups to D:\FUTURE-Backups at 01:00; check integrity, missed-run recovery and 30-day retention. Test restoration to a separate database and compare financial totals.

## First executable slice

Start with the permission policy because routing, staff administration and every later workflow consume it. Create tests/menu-access.test.mjs, then lib/menu-access.mjs. The public interface is canOpen(grants, menu) and landingPage(grants, requested). Home itself requires a grant; if no valid grant exists, return null and show access denied. Use route keys as internal IDs and keep their Thai labels in the presentation layer.

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { canOpen, landingPage } from '../lib/menu-access.mjs'

test('a timetable grant cannot open payment records', () => {
  assert.equal(canOpen(['schedule'], 'payments'), false)
  assert.equal(landingPage(['schedule'], 'payments'), 'schedule')
  assert.equal(landingPage([], 'home'), null)
})
```

- [ ] Run `node --test tests/menu-access.test.mjs` before implementation; expect missing module.
- [ ] Implement explicit allow-list checks, then run the same test expecting success. Reject unknown menu IDs even if present in stored grants.
- [ ] Exercise the same checks at the Next.js page and mutation entry points with a temporary SQLite database before marking task 1 complete.
- [ ] For every slice run its domain tests, `npm run lint`, `npx tsc --noEmit` and `npm run build`. Verify critical flows through the running application with synthetic data. Keep school data, credentials and backup files outside Git.
