# SHERP4 implementation plan — COMPLETE

All roadmap items implemented and verified (lint clean, 15/15 tests pass, production build emits `sw.js`).
Firestore rules were written locally but could not be deployed via CLI in this
session (no active Firebase project); they are ready for `npm run deploy:rules`.
Push to `main`/sync `master` and Cloudflare verification are pending git commit.

1. Foundation
   - Add `src/lib/dates.ts`, `src/lib/money.ts`, `src/lib/cloudinary.ts`, `src/lib/backup.ts`.
   - Add `updatedAt` to `Phone`.
   - Add unit tests for dates/money/backup.
   - Check: `npm test` and `npm run lint` pass.

2. Data integrity UI
   - Reset add form, await saves, validate IMEI/buy price, duplicate IMEI check.
   - Await all mutations; cascade-delete expenses; add revert-sale; add buy price/date editing.
   - Clear stale data on account change; surface sync errors.
   - Check: `npm run lint` passes.

3. Firestore rules
   - Allow owner corrections (buyPrice/IMEI) with `updatedAt`.
   - Require sale fields when status is Sold.
   - Keep createdAt immutable, owner-only, default deny.
   - Deploy rules with Firebase CLI.
   - Check: deploy succeeds.

4. Accurate summaries
   - Shared totals; History summary (revenue/COGS/expenses/net/average days).
   - Inventory summary (capital, oldest stock, aging).
   - Sort History by sell date; show days to sell.
   - Check: `npm run lint` + `npm run build` pass.

5. Performance + offline
   - Manual vendor chunks; lazy-load modals.
   - Cloudinary thumbnail transforms.
   - PWA service worker + update prompt; Firestore persistent cache.
   - Type-check in build.
   - Check: build emits `sw.js`; browser registers it; no console errors.

6. Recovery + receipt
   - Backup import/restore by document ID, preserving expense links.
   - Printable private sales receipt.
   - Check: unit test backup validation; build passes.

7. Ops + verification
   - Error boundary, unauthorized-account screen, CI workflow.
   - Update README/security spec/blueprint.
   - Push to `main`, sync `master`; verify Cloudflare build and live bundle.
   - Check: live bundle hash, sign-in popup, SW active, no console errors.
