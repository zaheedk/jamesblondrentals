# Booking reports: staged delivery

## Coverage
The four supplied RCM screenshots contain 75 report entries: 28 daily activity, 18 monthly financial, 19 hireage/sales and 10 other reports. All are searchable in Booking Management → Reports with the original report names. Nineteen entries provide existing read-only screens or newly implemented saved-record reports. Fifty-six entries explicitly await setup; these are requirements, not completed reports.

## Working saved-record reports
- Vehicle Activity Report opens the existing pickup/drop-off report.
- Vehicle Scheduling and Availability Report opens the reservation sheet in a new tab. Saved allocations are not a live availability guarantee.
- Forward Bookings Report reuses the private dated forward rental-value chart, including location and 30/365-day selection. The comparison is recorded hire value, not historical advance-booking pace.
- Sixteen new table reports: Vehicle Overdue Report; Fleet Status; Vehicles On Hire by Category; New Booking Report; Booking Status Report; Future Rentals Report; Reservation Log Report; View Notes; Extra Items Report; Agent Booking List; Bookings Summary; Location Ins and Outs Report; One Way Hire Summary Report; Customer Age Break Down Report; Bookings Export; Vehicle Export.

Tables provide applicable date/location/category/status filters, result search, sorting, 50-row page navigation and CSV export of every matching row. Reservation links open the existing booking form in a separate window. Exports protect untrusted text from spreadsheet formulas. These are independent desk exports, not final RCM-compatible export contracts. No XLSX/PDF generation has been added.

## Definitions and limits
- Most booking lists use inclusive scheduled pickup dates in Pacific/Auckland. Local audit and new-record reports use event/creation dates instead. New-booking results exclude RCM imports because import creation time is not original DateBooked.
- Overdue uses saved `on_hire` plus a return strictly before the user-selected NZ as-of instant. It never assumes a vehicle was hired or returned from elapsed time. Current hired counts use saved statuses and count bookings, not a historical utilisation denominator.
- Location ins/outs count each endpoint at its own branch and date; non-rentals and cancelled bookings are excluded. Net scheduled in equals returns minus pickups.
- Future rentals are outstanding reservations whose pickup has not passed the selected as-of instant. One-way hires require different endpoints and exclude cancelled/quotation records.
- Customer age breakdown uses saved primary-driver age, one value per booking; missing ages remain Not recorded. It is not a unique customer demographic report.
- Fleet export/status are current register data and saved Hired counts. Extra Items Report is physical inventory, not assigned-booking stock or usage.
- Audit history contains local save/import events only. Raw stored actor IDs are not resolved into guessed staff names.
- Imported bookings retain their last imported RCM statuses. Nothing here writes to RCM, alters allocation, processes payments, exposes payment tokens or changes live/interim booking paths.

## Remaining reports and staged dependencies
Every remaining entry names its missing input on its detail screen. Complete financial reporting requires reconciled rate/fee lines, tax treatment, receipting/refund ledger, invoices, deposits, bonds, commission and approved GL mappings. Existing website payment rows alone do not represent the entire RCM ledger or prove settlement.

Next stages:
1. Financial daily/monthly reports after the GL Posting filter screen/sample output and authoritative accounting mappings are supplied and reviewed.
2. Sales/hireage analyses after original booking dates, durations, source/agent/country fields, discounts/insurance/fee lines and recognition rules are complete. Historical forward bookings require genuine as-of snapshots, not final rental exports. Budget comparison needs approved budgets.
3. Operational audit reports after original operator/allocation events, maintenance work orders/costs, booking odometer readings, closure rules, SMS and login events are available.
4. Private customer/export/compliance reports after customer reporting/retention, consent, ID checks and RCM export definitions are reviewed. GDPR Customer Management must not become an arbitrary browser deletion tool.

## Documentation review
Consulted RCM's reporting overview (parameter-driven reports, consistent screens, summary/details and export): https://www.rentalcarmanager.com/features/reporting/

Financial integration reference explains that invoices are distinct from reservations, can differ after editing and have separate posting/audit workflows: https://web.rentalcarmanager.com/KnowledgeBase/Rental%20Car%20Manager%20Financial%20Integration%20Guide.pdf

Attempted the RCM knowledge-base landing page and named report articles on 8 December 2026; responses contained no readable article text. Therefore no claim of an exhaustive report-manual review or exact RCM calculation parity is made. Owner-supplied report filter screens and sample outputs are required for each remaining stage.

## Verification
Ten report calculation/export tests plus twenty related overview, revenue and customer-security tests pass. Synthetic desktop (2095×901) and phone (390×844) checks exercise the catalogue, missing-setup state, search/date filters, pagination, booking-window destination, all sixteen tables and 75-row CSV export. Signed-out Reports redirects to login. Existing database SELECT policies restrict private sources to office roles. Real staff sign-in/readback remains unverified because the external Supabase project cannot mint a preview test session.