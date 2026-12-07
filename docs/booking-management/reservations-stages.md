# Reservations implementation — 7 December 2026

The owner approved all Reservations modules in stages, with a review after each group. Stage 1 is an independent, unpriced **draft desk**, not a replacement for RCM or the interim live system. No customer emails, payments, real confirmations, contracts, or counter status changes are produced.

## Stage 1 delivered
- Enquiry/update: reference, name, email, phone, agent reference and registration search; search overrides date/location/status filters. Date filters support pickup date and date entered.
- New unallocated reservation drafts and quotation drafts: driver name/contact/age, category, locations, zoned pickup/return dates, agent details, flight and notes. Quotations do not hold vehicles.
- Explicit vehicle allocation within this independent register: category/location matching, existing/following draft location continuity, overlap/turnaround checks; atomic server-side writes, duplicate-request protection and stale-edit protection. No claim of real-world availability: the register does not yet contain all live bookings, maintenance, transfer calendars or approved rate data.
- Fourteen-day sheet for draft allocations and a draft vehicle check. Unallocated demand is shown separately; full capacity/contingency optimisation is deferred.
- Cancellation reason, terminal cancellation, immutable staff history (direct browser writes denied). No hire/return/closed states available in this stage.
- Saving uses internally generated `D-` references. These are not RCM IDs or final agent-facing reservation numbers.

## Source-backed distinctions
RCM's quick quote returns a price without saving a quotation or requiring a customer. This is **not implemented** as a saved draft. RCM allocation converts an unallocated reference to a new allocated reservation number; that compatibility conversion is deferred until verified numeric IDs, numbering and original-reference mapping are available. The independent draft keeps one reference rather than pretending to implement that API contract.

RCM's full booking form has Driver Details, Booking Details, Fees, Payments and Documents (plus Insurance for configured companies). Stage 1 only implements the first two and internal notes. No inactive fake fees/payments/documents controls are displayed. Primary/additional-driver lookup, licence/address fields and customer/company linking follow in Stage 2.

## Next review groups — not implemented this round
2. Quick Quote, New Quotation, Release Quotation and Customer Maintenance: approved rates/seasons, fees/insurance, immutable pricing snapshots, quote expiry/acceptance, reusable customers/drivers and customer document templates.
3. Quick Update Vehicle Status, Quick Return, Reopen Contract, Cash Receipts and Print Blank Contract: versioned agreements, check-out/return odometer/fuel/condition/signatures, ledger, authorised receipts and guarded financial closure.
4. Infringement Processing, New Maintenance Booking, Bookings without Credit Card or Token Expiry, Thank You Email Exclusions and Email History: maintenance blocks and costs, verified provider tokens (no raw cards), fines process and durable message history/preferences.
Quick Reservation by Vehicle belongs with the Stage 1 draft vehicle-selection path but is not a priced operational booking yet. Full Vehicle Availability, drag/drop moves, do-not-move locks, category-type filtering, automated allocation and maintenance impacts need the shadow availability engine before live use.

## Articles read for this stage
- https://support.rentalcarmanager.com/portal/en/kb/articles/adding-and-updating-reservation
- https://support.rentalcarmanager.com/portal/en/kb/articles/standard-rental-car-manager-procedures
- https://support.rentalcarmanager.com/portal/en/kb/articles/reservation-sheet
- https://support.rentalcarmanager.com/portal/en/kb/articles/quick-reservation-12-8-2020
- https://support.rentalcarmanager.com/portal/en/kb/articles/allocate-reservation
- https://support.rentalcarmanager.com/portal/en/kb/articles/new-unallocated-reservation
- https://support.rentalcarmanager.com/portal/en/kb/articles/quick-quote
- https://support.rentalcarmanager.com/portal/en/kb/articles/reservation-enquiry-and-update

## Verification and go-live gates
25 focused tests pass, including anonymous read/save denial and NZ daylight-saving handling. Synthetic desktop (1334×900) and phone (390×844) create/read/edit/allocate/sheet/history/cancel flows pass without page errors or page overflow. Live database grants deny direct browser writes and anonymous save execution; actual vehicle/category directories remain empty. The latest preview compiles successfully.

Real staff-browser verification requires a usable external Supabase session; Lovable cannot mint it. Synthetic browser checks do not satisfy that gate. Preserve both live services until reviewed fleet/category/location IDs, complete occupancy/maintenance calendars, pricing policies, ledger/document handling and broker API contract tests pass. Role-checked SECURITY DEFINER saves intentionally provide an atomic write boundary; browser roles have read grants only on reservation and audit tables, and anon cannot execute the save.