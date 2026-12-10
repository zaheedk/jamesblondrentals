# Staff access and James Blond booking-system cutover

## Current position
- Website bookings already use the James Blond booking service. QEEQ/Zuzuche and Economy Car Rentals are configured for that service through the shared broker endpoint; other broker connections must be checked individually before switching.
- Staff reservation forms and the live booking service are still separate. Making the staff screen the main booking system requires connecting its saves, allocations and changes to the live availability record, not merely changing a setting.
- Staff access currently uses broad admin/moderator/user roles, with some additional email-based checks; there is no complete RCM-style user and area-permission setup.
- Website staff notifications already exist, but their template describes every booking as an unpaid request. They need to distinguish saved requests, verified paid bookings and agent-collected bookings accurately.
- The electronic rental agreement still loads booking details through RCM and saves signatures in the legacy booking records.

## 1. Users and application access
Add **Users & permissions** under System setup so authorised administrators can invite staff, deactivate their staff access and assign permission profiles or individual exceptions.

Offer access by area: reservations/sheet, customers, fleet, pickup/return, documents, reports, agencies, setup and user administration. Separate viewing from creating/editing, cancelling, charging cards, refunding and sending documents. Include location restrictions where relevant.

Use deny-by-default permissions, checked both when opening a screen and when reading or changing records. Existing administrators retain access; customer accounts never gain staff permissions. Keep an audit trail of invitations and permission changes. Removal of staff access must not erase historic actions or inadvertently delete a customer's account.

## 2. One authoritative booking and availability record
Connect staff-created bookings, website bookings, phone bookings and own-system broker bookings to the same live stock and occupancy checks. Staff allocation, date changes, cancellation, check-out and check-in must update that same record atomically.

Keep internal IDs separate from five-digit display numbers. Preserve exact imported RCM charges, payment provenance, drivers and documents. Imported copies must not become editable live bookings until reconciled and explicitly adopted; do not silently overwrite existing RCM records.

Validate the final fleet, current bookings, maintenance blocks, rates, seasonal/default pricing, insurance, mileage, extras, opening hours and after-hours rules before cutover. Reconcile all open payments and allocations.

## 3. Staff emails and manual RCM blocking
Keep website booking emails to the existing staff recipients. Include the five-digit number, customer/contact details, selected vehicle and registration for staff only, pickup/return locations and times, insurance/extras, verified payment or agent collection, outstanding balance, optional age and flight number, and a link to the James Blond booking.

Distinguish an initial saved request from a verified confirmed booking. Preserve duplicate-send protection and show failed notifications for staff to review. Never label an unpaid request paid.

Add an explicit **RCM block pending / recorded** checklist and the RCM reference where staff record the block. Do not report synchronisation merely because an email was sent. Keep JB availability blocked throughout the process.

**Transition risk:** manual emails cannot guarantee protection against simultaneous bookings from brokers still connected directly to RCM. Before removing RCM as the main stock system, migrate those channels, isolate their stock, or establish a verified synchronisation process. Review notifications for all JB channels, not just the website, so broker/phone reservations are not missed.

## 4. Electronic rental agreement linked to JB
Retain the existing agreement appearance and signature experience, but load the authoritative James Blond booking, customer, vehicle, fees and payment details. Save the agreement, signatures and signed document against that exact booking's internal ID; display only its five-digit number to customers.

Expose **Send rental agreement / View signed agreement** from Booking Documents. Use protected customer access and short-lived links rather than a bare booking number. Customers can access only their own agreement. Record signer identity and time and preserve the signed version without silently replacing it after booking edits.

Retain a separate legacy RCM lookup for historic agreements; do not relink old signatures by matching display numbers alone.

## 5. Verification and cutover
Test with real authorised staff accounts: invite/sign in, allowed and denied areas, booking creation and allocation, competing availability, fee edits, card charge/refund permissions, check-out/check-in, staff email delivery and manual block acknowledgement.

Test a customer agreement link end-to-end: correct JB booking displayed, signature saved, signed document read back in Booking Documents, and another customer denied access.

Complete each broker's signed search/book/read/cancel tests with unchanged RCM request/response shapes and the shared endpoint. Keep other providers unchanged until their migration is approved.

Cut over only after reconciliation and these checks pass. Retain existing RCM quote/payment paths and both booking implementations for outstanding records and rollback; do not switch them automatically.

## Technical approach
- Keep roles in the protected role table; add server-checked granular staff permissions rather than putting authority in profiles, browser storage or email-only allowlists.
- Apply matching access rules to database reads, atomic booking operations, payment functions, documents and private storage; hiding menus alone is insufficient.
- Use one live booking/occupancy service for new staff and public bookings, preserving existing locking, idempotency and verified payment contracts.
- Store agreement ownership through an explicit booking identity and source, with immutable signed snapshots and scoped access.
- Add focused tests for each permission and booking-status rule, including duplicate requests and legacy-record boundaries.

## Scope and sequencing
Implement staff access first, then unify live staff bookings, correct notifications, connect agreements, and perform reconciliation/cutover checks. No live provider switch or automatic RCM write occurs merely by approving this plan; final cutover follows verified readiness.