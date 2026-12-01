# Security Specification — গতি রাইড (Goti Ride)

## 1. Data Invariants
1. **User Identity Integrity**: Every `/users/{userId}` document must have a valid `id` matching the path `{userId}`, bounded strings for `name` (1..100), `phone` (3..32), `password` (1..128), `status` restricted to `['active', 'blocked']`, and immutable `createdAt`.
2. **Driver Vehicle & Online Invariant**: Every `/drivers/{driverId}` document must specify one of the 5 allowed `vehicleType` values (`ভ্যান`, `ইজিবাইক`, `মটরবাইক`, `প্রাইভেট কার`, `এ্যাম্বুলেন্স`), a bounded `vehicleNumber` (<= 64), `status` in `['approved', 'suspended', 'blocked', 'pending']`, boolean `isOnline` (enforced `false` unless `status == 'approved'`), and bounded `walletBalance` (`-100000..1000000`).
3. **Fare, Commission & Zone Bounds**: `/fares_zones/{configId}` must enforce `zones` as a bounded list (`1..100`) and `fares` as a fixed 5-item list, with bounded rounding step (`1`, `5`, `10`), commission mode (`percent` / `fixed`), rate (`0..50`), and threshold (`-10000..5000`).
4. **Ride Lifecycle & Terminal State Locking**: Every `/rides/{rideId}` document starts with `status == 'searching'` (with empty `driverId` and no pre-deducted `commissionDeducted`), positive `distanceKm` (`<= 1000`), valid `fare` (`0..100000`), `commissionAmount <= fare`, valid `paymentMethod` (`Cash`, `bKash`, `Nagad`), valid `accepted` transition requiring a valid `driverId`, and cannot transition out of terminal states (`completed`, `cancelled`) unless overridden by an authenticated Admin (with one-time rating fields on `completed`).
5. **Wallet Top-Up, Chat, Locations & Commission Ledger Integrity**: `/wallet_topups/{topupId}` starts `pending` for existing drivers and transitions once (`approved`/`rejected`) strictly by verified `isAdmin()`; `/rides/{rideId}/messages/{messageId}` is append-only during active trips; `/locations/{locationId}` enforces bounded coordinates (`lat -90..90`, `lng -180..180`) and is writable/deletable strictly by `isAdmin()`; `/commission_payments/{paymentId}` is append-only for existing drivers (`create` by `isAdmin()` only, `update: false`); `/fares_zones/{configId}` writes and `/users` & `/drivers` deletions/status changes require verified `isAdmin()`.
6. **No Shadow Fields**: All `create` and `update` operations reject unknown keys via `hasOnly` and `affectedKeys().hasOnly()`.

## 2. Adversarial Payloads
1. **Shadow Field Injection on User Create**: `{ id: 'u1', name: 'Test', phone: '01700', password: '123', status: 'active', createdAt: 1, updatedAt: 1, isAdmin: true }` -> Rejected (`hasOnly` blocks `isAdmin`).
2. **Oversized ID Poisoning**: Creating `/users/` with 200-char ID -> Rejected (`isValidId` max 128 chars + regex).
3. **Invalid User Status Enum**: Setting `status: 'superuser'` on `/users/{id}` -> Rejected.
4. **Invalid Driver Vehicle Type / Online Bypass**: Creating driver with `vehicleType: 'Helicopter'` or `isOnline: true` while `status: 'pending'` -> Rejected.
5. **Ride Created Directly as Completed or Pre-Assigned**: Creating `/rides/{id}` with `status: 'completed'` or non-empty `driverId` -> Rejected.
6. **Negative Fare or Inflated Commission**: Creating `/rides/{id}` with `fare: -500` or `commissionAmount > fare` -> Rejected.
7. **Invalid Payment Method**: Creating `/rides/{id}` with `paymentMethod: 'Bitcoin'` -> Rejected.
8. **Mutating Completed Ride**: Updating `/rides/{id}` when `existing().status == 'completed'` -> Rejected (Terminal State Lock).
9. **Mutating Immutable Ride Fields**: Changing `passengerId` or `createdAt` during ride update -> Rejected.
10. **Oversized Pickup String (DoW)**: Setting `pickup` to a 5,000-character string -> Rejected (`size() <= 120`).
11. **Unbounded Zones Array**: Writing >100 zones into `/fares_zones/main` -> Rejected (`zones.size() <= 100`).
12. **Unknown Collection Write / Commission Ledger Mutation**: Writing to `/secret_logs/doc1` or updating an existing `/commission_payments/{id}` -> Rejected.
