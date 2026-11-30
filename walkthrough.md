# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| CSV Formula Injection | `src/utils/exportUtils.ts` | 22 | User-entered strings such as passenger names, locations, and notes starting with `=`, `+`, `-`, `@`, `\t`, or `\r` were exported unescaped into CSV cells. | High | Fixed | Updated `escapeCsvCell` in both `src/utils/exportUtils.ts` and `src/utils/zipExport.ts` to neutralize leading spreadsheet formula characters by prefixing `'` before quoting. |
| Client Fare Bypass on Ride Creation | `src/services/dataService.ts` | 1388 | `createRide` accepted caller-supplied `fare` and `distanceKm` without re-deriving distance or fare from Admin zone/rate settings and blocked-user status. | High | Fixed | Added blocked-passenger rejection, same-location rejection, bounded `distanceKm`, and authoritative server-aligned `calculateFare(...)` recalculation inside `createRide`. |
| Weak Random Token & ID Fallbacks | `src/utils/securityUtils.ts` | 414 | `issueAdminSessionToken`, `randomSaltHex` (`src/utils/authUtils.ts`), and `generateSafeId` (`src/services/dataService.ts`) fell back to `Math.random()` when `crypto.getRandomValues` was unavailable. | Medium | Fixed | Removed all `Math.random()` fallbacks across session tokens, password salts, and document ID generators so cryptographic randomness fails closed when unavailable. |
| Missing Admin Session Gate on JSON Export | `src/components/AdminPortal.tsx` | 2539 | The Rides Monitor JSON export button lacked an `ensureAdminSession()` check before triggering download. | Medium | Fixed | Added `if (!ensureAdminSession()) return;` to the Rides Monitor JSON export handler matching all other Admin export controls. |
| Forgot-Password Lockout Key Mismatch | `src/components/AuthScreen.tsx` | 394 | `handleForgotLookup` checked lockout under raw `cleanPhone` while `handleForgotVerifyAndReset` recorded failures under `${role}_${cleanPhone}`, allowing bypass of brute-force lockouts on lookup. | Medium | Fixed | Unified both functions to use the scoped `${role}_${cleanPhone}` lockout identifier. |
| Pre-Assigned Driver & Inflated Commission on Ride Rules | `firestore.rules` | 170 | Ride creation rules did not reject pre-filled `driverId` or pre-deducted `commissionDeducted`, ride acceptance did not enforce a valid `driverId` and `driverName`, and `commissionAmount` was not capped at `fare`. | High | Fixed | Enforced `commissionAmount <= data.fare`, required empty `driverId` and unset `commissionAmount` on ride creation, and required valid `driverId` and non-empty `driverName` on `searching -> accepted` transitions. |
| Stale State & Optimistic Drift on Failed Firestore Writes | `src/services/dataService.ts` | 180 | Async CRUD, wallet, ride, location, and commission handlers read stale closure arrays and did not roll back optimistic state when Firestore mutations failed. | Medium | Fixed | Introduced synchronized state refs (`usersRef`, `driversRef`, etc.) and `commit*` helpers that capture pre-mutation snapshots and roll back state on Firestore errors. |
| Unbounded Numeric Inputs & NaN Propagation | `src/data/seedData.ts` | 1215 | Non-finite numeric inputs (`NaN`/`Infinity`) could propagate through fare breakdowns, wallet balances, commission ledgers, rating averages, and `.toFixed(1)` renders. | Medium | Fixed | Added `Number.isFinite(...)` guards across `seedData.ts`, `dataService.ts`, `AdminPortal.tsx`, `DriverPortal.tsx`, `PassengerPortal.tsx`, and `ShareTripButton.tsx`, plus duplicate-phone and length validation in Admin/driver forms. |
| Unconfirmed Destructive Actions | `src/components/AdminPortal.tsx` | 2262 | Deleting passengers, drivers, custom locations, service zones, and resetting demo data executed immediately on single click without confirmation, and left stale modal/editing IDs behind. | Low | Fixed | Added an in-app React confirmation modal (`confirmDialog` with busy locking) across all delete and demo-reset actions, clearing orphaned editing/detail IDs after deletion. |
| Mutable Subcollection / Ledger Rule Clarity | `firestore.rules` | 387 | `rides/{rideId}/messages/{messageId}` and `commission_payments/{paymentId}` relied only on global deny without explicit `allow update: if false;` guards. | Low | Fixed | Added explicit `allow update: if false;` rules on active ride chat messages and commission payment records, and synchronized `security_spec.md`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Admin Password & Session Security | `src/utils/securityUtils.ts` | Verifies salted PBKDF2/SHA-256 credentials, enforces brute-force lockout counters, issues cryptographic session tokens stored in `sessionStorage`, and protects all Admin mutations with `ensureAdminSession()`. |
| Password & Recovery PIN Storage | `src/utils/authUtils.ts` | Hashes user and driver passwords and recovery answers with per-record random salts (`crypto.getRandomValues`) and redacts credentials/hashes from Admin JSON/CSV exports. |
| Safe Text Rendering & URL Validation | `src/utils/securityUtils.ts` | Sanitizes user-entered text, enforces `tel:` allowlists via `safeTelHref`, and uses React text bindings throughout without raw HTML injection. |
| Firestore Schema & Transition Guards | `firestore.rules` | Rejects unknown fields via `hasOnly`/`affectedKeys().hasOnly()`, validates document ID formats, bounds numeric fields and array sizes (`zones <= 100`, `fares == 5`), enforces rider `isOnline` only when `approved`, and locks terminal ride states (`completed`, `cancelled`). |
| Concurrent Submission & Error Boundaries | `src/components/*` | Guards async submissions with busy locks (`userSaving`, `driverSaving`, `faresSaving`, `walletSettingsSaving`, `zoneBusy`, `toggleOnlineBusy`, `cancelBusy`) and surfaces inline Bengali error alerts instead of unhandled rejections. |

## PoC Verification

### CSV Formula Injection Neutralization

#### Summary
| Field | Value |
|---|---|
| Issue Type | Spreadsheet Formula Injection |
| Impact | High |
| Affected File | `src/utils/exportUtils.ts:22` |
| Test Scenario | Passenger name set to `=HYPERLINK("https://example.com","Click")` and exported via Admin CSV download. |

#### How It Was Fixed
Updated `escapeCsvCell` in `src/utils/exportUtils.ts` and `src/utils/zipExport.ts` to inspect trimmed/BOM-stripped text for leading formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) and prefix `'` before CSV quoting.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Admin clicks CSV download in `AdminPortal.tsx`, passing passenger rows to `downloadCsvFile` | Input reaches `escapeCsvCell` |
| 2 | `escapeCsvCell` trims leading whitespace/BOM and matches `/^[=+\-@\t\r]/` at `src/utils/exportUtils.ts:31` | Payload flagged as formula trigger |
| 3 | Cell is prefixed with `'` and double-quoted (`"'=HYPERLINK(...)"`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Leading spreadsheet formula operators are neutralized with a literal apostrophe prefix before CSV serialization.

---

### Authoritative Fare Calculation & Blocked Passenger Enforcement on Ride Booking

#### Summary
| Field | Value |
|---|---|
| Issue Type | Client-Supplied Price Manipulation |
| Impact | High |
| Affected File | `src/services/dataService.ts:1388` |
| Test Scenario | Blocked passenger or tampered request submitting `fare: 1`, `distanceKm: 10`, or identical pickup and dropoff strings to `createRide`. |

#### How It Was Fixed
`createRide` now checks `usersRef.current` for `blocked` passenger status, rejects empty or identical pickup/dropoff values, clamps `distanceKm` to `0.5..1000`, and computes `fare` directly from `faresZonesRef.current` via `calculateFare(...)`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Tampered payload enters `createRide` at `src/services/dataService.ts:1388` | Input arrives in store handler |
| 2 | `passengerRecord?.status === 'blocked'` is checked at `src/services/dataService.ts:1411`, and `cleanPickup === cleanDropoff` at line `1431` | Blocked or invalid routes throw immediately |
| 3 | Valid route enters `calculateFare(fareConfig, safeDistanceKm, pricingOpts)` at `src/services/dataService.ts:1475` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Client-tampered fares are overwritten by server-config fare calculation and blocked accounts cannot create rides.

---

### Firestore Ride Creation & Driver Acceptance State Guard

#### Summary
| Field | Value |
|---|---|
| Issue Type | Workflow & State Transition Integrity |
| Impact | High |
| Affected File | `firestore.rules:339` |
| Test Scenario | Direct Firestore `create` on `/rides/{rideId}` with `driverId: "drv_1"`, `commissionAmount: 5000`, or `commissionDeducted: true`, or `update` to `accepted` with `driverId: ""`. |

#### How It Was Fixed
Tightened `firestore.rules` so ride creation requires empty `driverId`, absent `commissionAmount`, and `commissionDeducted != true`, capped `commissionAmount <= data.fare`, and required valid `driverId` and non-empty `driverName` during `searching -> accepted`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Crafted document write reaches `/databases/{database}/documents/rides/{rideId}` | Evaluated by `match /rides/{rideId}` |
| 2 | `allow create` evaluates `(!('driverId' in incoming()) || incoming().driverId == '')` and `!('commissionAmount' in incoming())` at `firestore.rules:343-344` | Pre-assigned/inflated ride rejected |
| 3 | Empty-driver acceptance hits `incoming().driverId is string && isValidId(incoming().driverId)` at `firestore.rules:353` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Rides must enter Firestore unassigned in `searching` state and can only be accepted with a valid non-empty driver identifier.

---

### Forgot-Password Lockout Identifier Consistency

#### Summary
| Field | Value |
|---|---|
| Issue Type | Rate-Limit / Brute-Force Bypass |
| Impact | Medium |
| Affected File | `src/components/AuthScreen.tsx:394` |
| Test Scenario | Repeated wrong PIN verification attempts against `driver_01811223344`, followed by a lookup request targeting the same phone number. |

#### How It Was Fixed
Updated `handleForgotLookup` in `src/components/AuthScreen.tsx` to build `lockKey = `${role}_${cleanPhone}`` matching `handleForgotVerifyAndReset`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Verification failures increment failure state under `'forgot_password'` and `driver_01811223344` | Lockout counter reaches threshold |
| 2 | Next lookup call runs `checkAuthLockout('forgot_password', lockKey)` at `src/components/AuthScreen.tsx:394` with `lockKey = 'driver_01811223344'` | Matches the locked identifier |
| 3 | `if (lockState.locked)` returns early with remaining wait time | **Handled Safely** |

#### Conclusion
**Fix Verified** - Both forgot-password lookup and verification phases share a single role-scoped lockout bucket.
