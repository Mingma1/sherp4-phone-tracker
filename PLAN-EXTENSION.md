# SHERP4 Extension Plan — COMPLETE

All extension roadmap items implemented and verified:

| Step | Item | Status | Check |
|------|------|--------|-------|
| 1 | Types — `deviceType`, `acquisitionType`, `Part`, optional `imei` | ✅ | `npm run lint` clean |
| 2 | Firestore rules — `/parts` collection, optional `imei`, `deviceType`/`acquisitionType` enums | ✅ | Rules deployed to `applemingmas` |
| 3 | Robust 3uTools parser — JSON, `Key: Value`, tab-separated, two-space formats; label mapping; warning stripping | ✅ | 7 new tests pass (22 total) |
| 4 | AddPhoneModal — device type selector, conditional IMEI, acquisition type, exchange fields | ✅ | `npm run lint` clean |
| 5 | Parts inventory component + tab, `useFirebaseData` loads parts, backup/restore includes parts | ✅ | `npm test` 22/22 pass |
| 6 | PhoneDetailModal — device-specific fields, exchange display, "Harvest Parts" action | ✅ | `npm run lint` clean |
| 7 | Money/valuation — `summarizeParts`, `exchangeMargin`, `formatNPR` restored | ✅ | `npm run lint` + `npm test` pass |

**Verified:** `npm run lint` clean, `npm test` 22/22 pass, Firestore rules deployed.

## What you can now do

1. **Track AirPods, Android phones alongside iPhones** — Add device with `deviceType` selector. IMEI is only required for iPhone/Android; AirPods/Accessories use serial number instead.

2. **Manage exchange/trade-in acquisitions** — When adding/editing a device, select "Exchange" or "Trade-in" as acquisition type and fill in "Exchanged With" (what you gave away) and "Exchange Value" (what it was worth). `exchangeMargin()` calculates profit/loss.

3. **Inventory parts from broken phones** — New "Parts" tab. When viewing a phone in detail, use "Harvest Parts" to create part records linked to that source phone (display, battery, cable, motherboard, etc.). Parts have condition (New, Tested-Working, Untested, For-Scrap) and compatible models.

4. **Robust 3uTools parsing** — Paste 3uTools exports in any format (JSON, `Key: Value`, tab-separated, or two-space). Labels like "Battery Health" are mapped to standard keys. Warning text ("Battery may be changed!", "⚠ Replaced") is stripped automatically.

5. **Backup/restore everything** — Backup JSON now includes phones, expenses, AND parts. Restore preserves document IDs so expense links stay intact.

## Files changed

- `src/types.ts` — `DeviceType`, `AcquisitionType`, `Phone` extended, new `Part` interface
- `src/services/parse3uDump.ts` — rewritten robust parser (+ new test file)
- `src/lib/money.ts` — `summarizeParts`, `exchangeMargin`
- `src/lib/backup.ts` — parts in backup/restore payload
- `src/firestore.rules` — `/parts` collection, updated phone validation (deployed)
- `src/hooks/useFirebaseData.ts` — loads parts from Firestore
- `src/components/AddPhoneModal.tsx` — device type, conditional IMEI, exchange fields
- `src/components/PhoneDetailModal.tsx` — device-specific fields, exchange display, harvest parts
- `src/components/PartsInventory.tsx` — new parts list with add/edit/delete
- `src/App.tsx` — Parts tab, parts CRUD handlers, backup/restore with parts