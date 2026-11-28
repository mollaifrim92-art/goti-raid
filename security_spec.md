# Security Specification — গতি রাইড (Goti Ride)

## 1. Data Invariants
1. **User Identity Integrity**: Every `/users/{userId}` document must have a valid `id` matching the path `{userId}`, bounded strings for `name` (1..100), `phone` (3..32), `password` (1..64), `status` restricted to `['active', 'blocked']`, and immutable `createdAt`.
2. **Driver Vehicle Invariant**: Every `/drivers/{driverId}` document must specify one of the 5 allowed `vehicleType` values (`ভ্যান`, `ইজিবাইক`, `মটরবাইক`, `প্রাইভেট কার`, `এ্যাম্বুলেন্স`), a bounded `vehicleNumber` (2..64), `status` in `['approved', 'blocked', 'pending']`, and boolean `isOnline`.
3. **Fare & Zone Bounds**: `/fares_zones/{configId}` must enforce `zones` as a bounded list (`<= 50`) and `fares` as a bounded list (`<= 10`).
4. **Ride Lifecycle & Terminal State Locking**: Every `/rides/{rideId}` document starts with `status == 'searching'`, positive `distanceKm` and `fare`, valid `paymentMethod` (`Cash`, `bKash`, `Nagad`), and cannot transition out of terminal states (`completed`, `cancelled`) unless overridden by an authenticated Admin.
5. **No Shadow Fields**: All `create` and `update` operations reject unknown keys via `hasOnly` and `affectedKeys().hasOnly()`.

## 2. "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Create**: `{ id: 'u1', name: 'Test', phone: '01700', password: '123', status: 'active', createdAt: 1, updatedAt: 1, isAdmin: true }` -> Rejected (`hasOnly` blocks `isAdmin`).
2. **Oversized ID Poisoning**: Creating `/users/` with 200-char ID -> Rejected (`isValidId` max 128 chars + regex).
3. **Invalid User Status Enum**: Setting `status: 'superuser'` on `/users/{id}` -> Rejected.
4. **Invalid Driver Vehicle Type**: Creating driver with `vehicleType: 'Helicopter'` -> Rejected.
5. **Ride Created Directly as Completed**: Creating `/rides/{id}` with `status: 'completed'` -> Rejected (`create` enforces `status == 'searching'`).
6. **Negative Fare Injection**: Creating `/rides/{id}` with `fare: -500` -> Rejected.
7. **Invalid Payment Method**: Creating `/rides/{id}` with `paymentMethod: 'Bitcoin'` -> Rejected.
8. **Mutating Completed Ride**: Updating `/rides/{id}` when `existing().status == 'completed'` -> Rejected (Terminal State Lock).
9. **Mutating Immutable Ride Fields**: Changing `passengerId` or `createdAt` during ride update -> Rejected.
10. **Oversized Pickup String (DoW)**: Setting `pickup` to a 5,000-character string -> Rejected (`size() <= 120`).
11. **Unbounded Zones Array**: Writing 100 zones into `/fares_zones/main` -> Rejected (`zones.size() <= 50`).
12. **Unknown Collection Write**: Writing to `/secret_logs/doc1` -> Rejected by global deny catch-all.
