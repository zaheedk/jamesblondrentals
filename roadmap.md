## Regional cookie consent — 29 December 2026
- [x] Added regional choices and permanent settings; rejecting tracking leaves booking unchanged.
- [x] Connected Google consent signals and gated other trackers. Eleven tests pass; browser checks cover UK/NZ/unknown countries, rejection, acceptance, withdrawal, policy access, remembered choices, browser privacy and mobile layout. Review clean; build OK. No real payment performed. Production Vercel country response awaits automatic deployment.

## Latest RCM booking export — 28 December 2026
- [x] Inspect Booking_Export_3.xlsx: 1,889 unique bookings, drop-off dates from September 2026 onward; owner chose to leave missing bookings unchanged.
- [x] Compare saved reservations/charges; owner mapped booking 35004’s EAKL return to West Auckland (AKL).
- [x] Imported 68 additions, 108 reservation updates and 169 financial updates; synchronized 174 active imported holds. All 1,889 records and their charges/payments match the file ($1,055,413.53); 36 absent bookings and local extras/drivers remained unchanged. Preserved 56 quarter-day durations; temporary importer, operation and secret removed. Independent review clean; Sarah’s live lookup finds newly imported booking 35003. Corrected lowercase plk305 registrations to the existing PLK305 vehicle.
- [x] Owner approved adding SAR743 (Splash, Hamilton, Premium Midsize); added its fleet/details record and revision-checked links for bookings 35036 and 34995, with allocation history. Unknown specifications left blank; RCM and charges unchanged.

## Uploaded RCM bookings for Sarah — 28 December 2026
- [x] Search imported RCM bookings as well as website bookings, retaining live surname/phone verification and NZ pickup dates.
- [x] All 18 related tests pass; lookup type-check and preview build OK; independent review clean; deployed lookup finds imported booking 34950 with live RCM verification and rejects the wrong phone. No bookings changed.

## RCM fallback for voice booking lookup — 27 December 2026
- [x] Add an RCM fallback when find_booking has no website-booking match: ask for pickup date, search RCM agentbookings, then verify surname and phone with live bookinginfo before returning a number.
- [x] Nine booking-lookup tests and six related voice tests pass; changed lookup module type-checks and preview build is OK. The full voice-function Deno check still reports two pre-existing interim-phone-booking message-type errors.
- [ ] Optional wider live RCM list search (for bookings absent from both saved sources) awaits RCM_AGENT_API_KEY and RCM_AGENT_SHARED_SECRET; uploaded-booking lookup does not need these.
- [x] Deploy voice-agent-tools; live find_booking confirms the wider RCM search is not configured until those credentials are added.
- [ ] Live-test the RCM fallback with real booking-list credentials once supplied.

## Booking system defect log — 26 December 2026
- [x] Add a Defect log section open to every active staff user: log, search and filter defects; administrators set status and resolution notes; no deletes; non-staff cannot read it.
- [x] Four rule tests pass, preview build OK; simulated standard-staff check logs and lists a defect and hides status controls; signed-out requests to the log are refused. Real staff sign-in unavailable on the external Supabase connection.

## Staff reset email destination — 26 December 2026
- [x] Confirm the staff sender requests the main website and the live auth service rejects the booking reset destination using a dummy token, not the user's link.
- [x] Correct staff activation/reset emails to request the booking reset page; deployed booking-staff, 41 regression tests pass, independent review clean and preview build OK. Browser verifies the reset form and invalid-session protection; no real password changed.
- [ ] Owner must allow https://bookings.jamesblond.co.nz/reset-password in Supabase Authentication URL Configuration; then request a fresh email and verify the real reset.

## Manual competitor price checks — 18 December 2026
- [x] Add manual checks for the selected vehicle, every vehicle at its location, and every vehicle at every manageable location.
- [x] Reuse completed daily searches, retry failed searches only in the requested scope, and enforce staff location access in the collector.
- [x] Ten scope/pricing tests and simulated staff browser checks pass for all three options and multi-batch completion; build OK and collector deployed. No live rates changed; real staff sign-in unavailable.

## RCM booking export — 17 December 2026
- [x] Loaded Booking_Export_1_sep_26_to_17_dec_27.xlsx (1,741 bookings): 123 added, 117 refreshed, fees/payments/totals match the export ($923,912.82); five-digit RCM numbers kept.
- [x] 24 RCM bookings absent from the export marked cancelled and their vehicle holds released; website availability holds resynced (199 live RCM holds), 55 website bookings hidden behind their RCM copy, 20 of their holds released where RCM uses another vehicle, JB-40071 left unallocated (clash with #34828 on NFF145).
- [x] Re-read all records after the load: zero differences from the export; temporary loader deleted.
- [ ] JHP18 is "2 Ton Box (16m³-18m³)" in RCM but "3 Ton Box (16m³-18m³)Tail Lift" in our fleet — awaiting owner decision.

## Zuzuche booking request compatibility — 17 December 2026
- [x] Identify the attached agentcollected amount ("720") as invalid under the confirmed Boolean collection contract; retain payment-accounting rules and explain the required 1/0 values.
- [x] Accept the supplied RCM agentrefno alias without changing existing reference precedence, and clarify invalid collection errors.
- [x] All 25 broker collection/response tests pass, preview build OK, and interim-bookings deployed with the reference alias and clearer validation.
- [ ] Partner must retry with agentcollected: 1; no live booking was created for this check.

## Rental agreement number lookup — 17 December 2026
- [x] Preserve the surname for RCM number lookups and resolve imported booking numbers to their saved RCM reference for verified office staff.
- [x] Stop disguising service/access errors as a missing booking and require a real agreement reference before opening it.
- [x] Correct the review's CSV import edge case: a saved reference equal to the booking number retains the number-and-surname RCM lookup; genuine RCM references remain preferred.
- [x] Eight security tests and the handler regression test pass; simulated browser checks cover accurate access errors, empty replies and opening 34057's exact agreement reference. Deployed rcm-proxy; preview build OK.
- [ ] Real front-desk lookup cannot be exercised here because external Supabase cannot mint that user's session.

## Front-desk rental agreement access — 17 December 2026
- [x] Reuse verified office roles for RCM agreement reads, retaining customer ownership checks and the operation allowlist.
- [x] Fifteen security tests and the handler test pass (front desk/admin allowed, unrelated customer denied, role-read failure closed); deployed rcm-proxy and confirmed invalid-session reads return 401. Preview build OK.
- [ ] Real frontdesk account opening of 34057 requires the user’s signed-in session; external Supabase cannot mint a test session.

## Stop routine staff payment emails — 16 December 2026
- [x] Disable Windcave and Airwallex/Klarna payment-received staff emails and retries without changing customer confirmations or RCM/refund exception alerts.
- [x] Five Deno runtime tests and 37 payment/customer-email tests pass; preview build OK. Deployed booking-payments, interim-bookings and airwallex-webhook. No live payment was made; standalone Deno strict checking encounters existing untyped database-query errors, so runtime tests use --no-check as deployed functions do.

## Required RCM search availability — 16 December 2026
- [x] Require a positive fresh RCM availability answer for website/phone and broker search results; no local-available fallback for errors or missing categories, and retain our rates and local restrictions.
- [x] Fifteen RCM gate tests and fifty booking/phone/broker regression tests pass; deployed interim-bookings. Live Hamilton search returns thirteen categories with eight selectable, all RCM-confirmed. Simulated unconfirmed replies show no Select buttons; preview build OK.
- [ ] Live signed broker search verification requires broker-signed requests; no booking or payment was created.

## No hire-duration blocks — 16 December 2026
- [x] Removed long-hire, Christmas minimum and one-way minimum-duration refusals from the shared booking engine while retaining date, branch, availability, rate-coverage and payment checks.
- [x] All 20 booking tests pass; deployed live searches price one-day Christmas, 22-day and 30-day hires without duration refusals, and the one-day Christmas vehicle is selectable. Longer test categories are genuinely RCM fully booked.

## ECR customer collection — 15 December 2026
- [x] Confirm owner terms and authenticated ECR identity: James Blond collects all charges; no ECR prepaid amount is assumed.
- [x] Enforce zero agent-collected money on new ECR bookings, retain full balance and advertise no agent collection; preserve other brokers and existing records.
- [x] All 27 payment/service tests pass, preview build OK and interim-bookings deployed; unauthorised broker writes remain forbidden. All four existing ECR bookings already have zero agent collection.
- [x] Independent review completed with no findings in the change.
- [ ] Live ECR end-to-end testing requires ECR’s signed request; no test booking or payment created.

## Hamilton Standard Hybrid availability — 14 December 2026
- [x] Reproduce the 15–16 December search: RCM reports Standard Hybrid available, while local vehicles NCW555 and REM268 retain expired “currently hired” blocks despite no overlapping active booking.
- [x] Cleared only those two stale vehicle blocks in live data and source data; all three saved booking records per vehicle remain intact. Twenty-nine focused tests pass, the deployed search returns two available Hybrids at $131 with RCM also available, and the customer page selects the Hybrid into Insurance Options; preview build OK.

## RCM Rate Export 2 — 14 December 2026
- [x] Compare all 662 exported seasonal rate rows against website and office pricing: every date range was already covered, 656 rows matched and six Hamilton rate sets had different prices.
- [x] Apply the owner-approved export values to all six differing sets, including the lower Standard Hybrid Shoulder Summer rates that supersede the earlier Rate 1 choice; do not reprice saved bookings or change vehicle occupancy.
- [x] Update 36 existing duration-band rates in both website source data and office setup without inserting duplicates; active office rate rows remain 5,610 and 36 before/after history records were saved.
- [x] Eighteen booking tests pass, all 662 exported rows match the website exactly once, and deployed live searches return the changed Hamilton daily rates, including $131, $143 and $149 for the three Standard Hybrid seasons; preview build OK.
- [x] Investigate automatic RCM pricing: current integration uses imported local rates, while RCM search supports date-specific quotes. Full schedule synchronisation requires confirming Data Export API rate-dataset access; no automatic sync enabled.

## RCM security follow-up — 11 December 2026
- [x] Reproduce RCM's plain `step1` rejection while confirming the website-wrapped search reaches the upstream service, anonymous booking reads require sign-in, and cancellation writes are denied.
- [x] Accept native v3.2 read bodies through the existing strict method allowlist; keep credential overrides and all generic booking/payment writes denied. Nine tests pass; deployed plain search/branch-hours requests reach RCM (upstream still unavailable), anonymous booking reads return 401, credential overrides 400 and cancellation writes 403.
- [x] Key suffix request — no portion of the RCM key or secret disclosed; RCM must identify the issued credential from its own records or arrange rotation.

## Supplied RCM rates, fees and actual booking charges — 8 December 2026
- [x] Import 808 supplied seasonal rate rows as 4,848 duration-band records, plus 26 seasons, 6 bands, 40 insurance, 14 kilometre and 368 one-way fee records; existing 98 extra fees remain intact.
- [x] Attach exact RCM totals, fee lines and 306 payment entries to all 250 imported bookings without recalculating saved RCM charges; totals and payment sums match the source ($212,680.81 and $58,290.92), and all imported bookings are linked.
- [x] Use imported setup for office-draft estimates, save only option IDs/quantities, keep existing RCM charges immutable and leave live website/RCM pricing and payment writes unchanged.
- [x] 56 focused tests pass; synthetic desktop/mobile checks cover actual fees/payments, draft selection save/readback and aligned layouts with no runtime errors or page overflow; temporary import function deleted and preview build OK.
- [ ] Real staff-session fee/payment readback — blocked: external Supabase cannot mint an authorised preview session.

## Reservation sheet header and default window
- [x] Move the colour key onto the date row and open the sheet three days back / thirty-five days forward.
- [x] Date-window tests and a simulated staff check pass (legend on the date line, tick boxes control the bars, Today restores the window, mobile wraps); preview build OK. Real staff sign-in unavailable.

## Standalone reservation sheet and category sequence
- [x] Open the reservation sheet in a menu-free new tab.
- [x] Use the supplied 45-category sequence and saved category/type display orders across booking management.
- [x] 12 ordering/date tests pass; simulated staff new-tab opening, menu-free desktop/mobile sheet and date navigation pass; preview build OK. Real staff verification unavailable because external Supabase cannot mint a session.

## Confirmed weekday hire discount
- [x] Remember 50% on hire rates for four hours or more Monday–Thursday, retaining existing category scope.
- [x] Update the 13 EarlyWeek50 setup records with explicit hour/day/basis fields and history; live pricing stays separate.
- [x] Verify all 13 saved records retain 50%, four hours, Monday–Thursday and hire-rate-only basis; 27 tests passed and simulated staff save/readback rejected a three-hour change. Real signed-in verification remains unavailable; live pricing unchanged.

# Rate discount setup
- [x] Add an RCM-style discount list and editable setup form with filters, sorting, paging, CSV export and reviewed archiving.
- [x] Import all 751 supplied rows, including the screenshot's 20 EarlyWeek entries once; exact source/database hash matched, duplicates and blank restrictions preserved.
- [x] Verify 36 tests, clean build and simulated staff edit/create/archive readback on desktop/mobile; real signed-in verification unavailable with external Supabase. Live pricing remains unchanged.

# Roadmap

## Abizer reservation-sheet and daily-activity visibility — 11 December 2026
- [x] Correct the vehicle-register read policy to use active managed-staff booking rights; retain administrator-only fleet changes and location-scoped booking/financial access.
- [x] Database checks under Abizer's authenticated identity read all 193 vehicles and 372 bookings, including 21 pickups and 13 returns on 11 December.
- [x] Forty staff/routing/activity tests pass; simulated Abizer sheet and dashboard show bookings, and pickup/drop-off navigation shows vehicle registrations with no runtime errors; preview build OK. Live database identity checks pass; an actual Abizer browser session cannot be minted on user-managed Supabase.

## CAPTCHA on website contact forms — 11 December 2026
- [x] Protect main and eight branch contact forms, WINZ requests and vehicle-owner enquiries with submission-bound, expiring CAPTCHA verified before email sending.
- [x] Connect the main Contact page's simulated send to the existing fixed-recipient email service and remove personal-data logging.
- [x] Fourteen security tests pass; deployed email endpoint rejects missing/forged proofs and challenge endpoint returns signed challenges. Browser checks cover all 11 pages, actual challenge solving, changed-field reset, simulated branch/main sending and mobile fit with no runtime errors; preview build OK. No real test email sent.

## Booking-only navigation and logout — 11 December 2026
- [x] Remove the website admin-dashboard exit from Booking Management on every hostname and expose Log out; restrict the booking hostname to booking-system pages.
- [x] Fifteen route/staff tests pass; simulated signed-in admin-page redirects and desktop/mobile logout return to staff login with no runtime errors; preview build OK. Real staff-session verification remains unavailable with user-managed Supabase.

## Enterprise staff system presentation — 11 December 2026
- [x] Isolate staff-host navigation from public pages and customer portal; apply the existing enterprise theme to login and replace portal exit links with staff sign-out.
- [x] Thirty-eight tests pass; simulated desktop/mobile checks confirm enterprise login, dashboard/sign-out, no public navigation/footer/provider controls and public/customer-page redirects; customer login unchanged and preview build OK.
- [ ] Real staff-session dashboard verification — blocked: user-managed Supabase cannot mint an authorised session; simulated checks are not live staff verification.

## Staff username login — 11 December 2026
- [x] Add server-only username/password login with private identity resolution and attempt limits; staff signup and provider buttons remain unavailable on the staff hostname.
- [x] Thirty-six tests pass, including unknown/disabled/deleted/duplicate staff and mismatched sessions; simulated username success/failure, dashboard navigation, registration blocking and mobile layout pass; customer login unchanged and preview build OK.
- [x] Deployed booking-staff-login; live unknown-username attempts return 401 and the eleventh attempt returns 429 without creating an account or returning tokens. Fourteen older security warnings unchanged.
- [ ] Real staff password login — blocked: user-managed Supabase cannot mint an authorised staff test session; simulated success is not live credential verification.

## Staff booking address — 11 December 2026
- [x] Route the booking hostname root and successful login to Booking Management; retain customer-site destinations and staff permissions.
- [x] Thirty-one routing/recovery/staff tests pass; simulated password login, root entry and existing-session dashboard opening pass with no runtime errors; preview build OK.
- [ ] Real staff login — blocked: user-managed Supabase cannot mint a staff session; staff email-link and OAuth login have been superseded by username/password only.

## Existing staff save error — 11 December 2026
- [x] Reproduce timestamp rejection on an existing staff record; send only editable details for Save, disable, remove and restore actions without loosening server validation.
- [x] Twenty-four staff regression tests pass; the reproduced timestamp-bearing edit now saves and reopens with revision 2 and no errors in a simulated staff session; preview build OK.
- [ ] Real signed-in staff save/readback — blocked: user-managed Supabase cannot mint an authorised administrator session.

## Granular staff menu access — 11 December 2026
- [x] Add supplied reservation, report, financial, sales, other, vehicle and setup access groups; save explicit menu choices without expanding existing staff rights.
- [x] Filter dashboard shortcuts/panels, navigation, reservation actions, report choices and setup options; direct page access follows the same visibility checks while server location and financial restrictions remain unchanged.
- [x] Forty access/dashboard/report tests pass; simulated administrator save/reopen and restricted-staff dashboard/report visibility, direct page denial and mobile layout pass with no runtime errors; preview build OK and booking-staff deployed.
- [ ] Real signed-in staff access save/readback and navigation — blocked: user-managed Supabase cannot mint an authorised staff session; simulated checks are not live staff verification.

## Staff password entry — 11 December 2026
- [x] Add optional confirmed password entry to new and existing staff; blank retains current credentials and only server-verified administrators can apply changes through Auth.
- [x] Fifteen focused tests pass; synthetic create/edit, mismatch rejection, blank preservation and credential clearing pass with no runtime errors or mobile overflow; preview build OK and booking-staff deployed.
- [ ] Real signed-in password save and staff login — blocked: user-managed Supabase cannot mint an authorised administrator session.

## Additional-driver existing-record lookup — 8 December 2026
- [x] Reuse the staff-only primary-driver search in additional-driver surname, email and mobile fields; selection fills contact, address and licence details without changing the primary driver or existing customer record
- [x] Read primary/additional-driver form, shared lookup, live search function, portal reuse/sync and agreement display; portal remains owner-scoped and no background process searches staff customer records
- [x] 37 focused booking tests pass, including selected-record mapping and clearing stale details
- [x] Synthetic desktop and phone checks pass for surname/email/mobile suggestions and selection, driver save/readback and unchanged primary driver; no runtime errors or phone horizontal overflow; preview build OK
- [ ] Real staff search verification — blocked: external Supabase cannot mint an authorised preview session

## RCM booking form layouts and additional drivers — 8 December 2026
- [x] Match the supplied Drivers Details, Booking Details, Booking Fees, Booking Payments and Booking Documents layouts without inventing prices, payments or documents
- [x] Add, edit, remove and save up to eight additional drivers with the booking draft; preserve all details during vehicle allocation and verify the saved revision/readback
- [x] 35 focused tests pass; server validation rejects unsupported fields, blank driver surnames and a ninth driver; synthetic desktop/mobile six-tab add/save/readback and signed-out checks pass with no runtime errors or page overflow
- [ ] Real staff save/readback — blocked: external Supabase cannot mint an authorised preview session; synthetic checks are not live signed-in verification

## Reservation numbering and window layout — 8 December 2026
- [x] Search prefixed reservations by booking digits alone (04000 or 4000); booking form shows 04000 without altering the stored location-prefixed number
- [x] Compact menu-free booking window with visible driver fields and a separate saved-record internal reference
- [x] Confirmed PREFIX-04000 format; new server-controlled series begins at 4000, keeps exactly five digits and skips existing matching numbers without renumbering any saved booking; UUID remains the unique internal reference
- [x] Synthetic staff window checks at 1864×901, 1148×720, 1024×650 and 390×844 show all driver fields above the footer without page or form scrolling; 17 reservation tests pass and build OK
- [ ] Real staff verification — blocked: external Supabase cannot mint an authorised session

## Extra fee groups and fees — 8 December 2026
- [x] Add all 13 supplied groups with blank/tied orders preserved and import all 98 fee rows without merging duplicates or inferring provider IDs; database checksum matches exported names, rates, scopes and flags
- [x] Capture screenshot fee details, signed discounts/refunds, group selection and unresolved category scope; unknown exported settings remain unset; first fee screenshot settings captured; live pricing unchanged
- [x] 28 fee/country/setup tests pass, including anonymous denial; synthetic desktop/phone group list, 98-fee search, discount edit, group selection and save/readback pass without overflow or runtime errors; build OK
- [x] Populate Trackable Item dropdown from the supplied image: Baby Seats, Car Transporter Heavy Duty Strops, GPS, Hand Trolley and Ratchet Straps, plus None; verify choices and saved selection
- [ ] Real staff browser save/readback — blocked: external Supabase cannot mint an authorised session; 11 pre-existing security warnings unchanged and outside this request

## Country setup — 8 December 2026
- [x] Import all 194 supplied countries with exact tax/culture settings and New Zealand default; database checksum matches supplied data, all original IDs/codes remain unset rather than inferred from row numbers, and 194 import history records are saved
- [x] Add searchable country setup and existing versioned staff edits; live RCM and booking prices unchanged
- [x] 22 country/setup tests pass, including anonymous denial; synthetic desktop/phone list/search/edit-field checks pass without runtime errors or horizontal overflow; preview build OK; 11 pre-existing security warnings unchanged
- [ ] Real staff browser save/readback — blocked: external Supabase cannot mint an authorised session; synthetic checks are not live staff verification

## Vehicle Status screens — 8 December 2026
- [x] Match supplied searchable vehicle grid and update form, with registration/fleet/model, cleaning, fuel/charge, mileage and current location; add staff navigation and dashboard shortcut
- [x] Keep submitted changes as explicitly labelled in-memory previews; no live booking or vehicle writes
- [x] Nine fleet/dashboard regression tests pass; synthetic desktop/phone checks pass for registration/fleet search, table filter/sort, CSV/copy, opening/back and preview submission; no saved-record writes, runtime errors or horizontal overflow; preview build OK
- [ ] Persist vehicle cleaning/fuel status — outside this presentation request; needs a reviewed status-save operation; real staff readback remains unverified because an authorised external Supabase test session is unavailable

## Dashboard dragging and next-login placement — 8 December 2026
- [x] Enable dragging from section titles as well as grips; prioritise panel drop targets and allow drops into column whitespace
- [x] Preserve per-staff browser placement across logins and report storage failures instead of silently losing changes
- [x] Eight focused tests pass; desktop/phone synthetic staff checks confirm title/grip dragging, empty-column drops, sign-out/re-login persistence, staff isolation and expand/minimise without runtime errors or horizontal overflow; preview build OK
- [ ] Real staff-account verification — blocked: external Supabase cannot mint an authorised test session; saved placement is browser-specific, not cross-device

## Allocate reservation — 8 December 2026
- [x] Record owner eligibility: paid reserved website/agent API bookings without a vehicle, or accepted quotes with a booking-scoped card
- [x] Design allocation grid with location/category/date filters, booking review, pagination and separate records awaiting payment/card verification
- [x] 28 focused/regression tests pass; synthetic desktop/mobile eligibility separation, disabled card charging, date/search filters and booking review popup pass; build OK. Real staff readback remains unavailable because user-managed Supabase cannot mint a preview session
- [ ] Connect verified payment, quote acceptance and booking-card reads, allocation and staff charging — blocked: independent desk lacks these financial records and verified payment operations; RCM quote work remains on hold

## Reservation quick search — 8 December 2026
- [x] Add staff quick search by reservation/reference, email, surname, rego or mobile, with sortable, filtered and paginated enquiry results over all saved desk records; imported RCM copies remain read-only
- [x] 28 focused/regression tests pass; synthetic desktop/mobile checks pass for all five fields, historical returned records, no-match results, booking-window links and no page overflow; signed-out access redirects to login; build OK
- [ ] Real staff search/readback — blocked: user-managed Supabase cannot mint an authorised preview session
- RCM quote changes are on hold at the owner's request until the API is live again; no quote changes in this task

## Monitoring findings and rate structures — 8 December 2026
- [x] Confirm drag payload omits 11 driver fields and reproduce loss by dragging/reopening a synthetic booking; deployed save also resets missing fields
- [x] Preserve the full whitelisted draft payload on allocation; 31 regression tests and synthetic drag/reopen pass with all 11 driver fields retained; build OK. Real staff-session verification remains unavailable on the external Supabase connection
- [x] Clarify scope: checkout recovery concerns existing RCM quote links, not the independent booking desk or interim Airwallex payments
- [x] Add server-only hashed expiring quote links and rate-limited email verification; Complete Booking requests a secure email link instead of exposing records from a reference; send-quote-email uses verified recipient-scoped links. Eight policy/security tests, deployed invalid-token/destination rejection and synthetic desktop/phone flows pass; build OK
- [ ] Verify real quote readback/email delivery — blocked: RCM still returns HTTP 502; no customer email sent during tests
- [ ] Restore legacy RCM payment initiation, persisted attempts, provider verification, idempotent recording and quote conversion; update remaining reminder/phone senders and provide validated RCM new-booking operation — blocked: current RCM payment/quote-conversion documentation and available RCM service; real paid end-to-end check additionally needs authorised test booking/payment. Generic proxy writes remain denied; legacy quote payment button now directs customers to staff instead of a failing checkout
- [ ] Review 11 pre-existing database advisory warnings separately — outside this request; new quote tables introduce no remaining warnings
- [x] Daily structures imported from the supplied export as 1, 2, 3–6, 7–14, 15–21 and 22–90 days; hourly structure values still require their own setup data

## Booking reports — 8 December 2026
- [x] Add all 75 reports in four searchable groups matching the supplied screenshots
- [x] Implement 16 saved-record table reports with applicable filters, booking-window links, sorting, pagination and safe CSV exports; link existing activity/sheet/revenue reports (19 available entries)
- [x] Document actual source coverage, RCM reporting/financial overview references and unavailable article text in docs/booking-management/reports.md; no exact RCM formula parity claimed
- [x] 30 focused/regression tests pass; synthetic desktop/phone catalogue, pending screens, filters, pagination, booking-popup destination, all tables and 75-row exports pass; private SELECT policies reviewed, signed-out report access redirects to login
- [ ] Remaining 56 reports — blocked: reviewed report examples and missing financial ledger/mappings, original sales/quote data, operational audit and private customer rules; requested GL Posting filter screen and sample results first
- [ ] Real staff report readback — blocked: external Supabase cannot mint a preview staff session; synthetic checks are not live signed-in verification

## Dashboard customisation and revenue — 8 December 2026
- [x] Add movable, minimisable boxes with per-staff browser layout persistence and reset
- [x] Show source-backed forward rental revenue versus corresponding last-year recorded pickup-period rental values with comparison chart; private dated aggregates, no live booking changes
- [x] 15 focused tests pass; synthetic desktop/phone move/minimise/persistence/reset and revenue-filter/chart checks pass, no overlap or page overflow; anonymous revenue access returns 401; build OK
- [ ] Complete annual historical comparison — blocked: full 2026 RCM export through 8 December required; current annual forward value shown, missing comparison remains unavailable
- [ ] Verify with real staff session — blocked: user-managed Supabase cannot mint a test session

## Daily activity — 8 December 2026
- [x] Link dashboard pickup/drop-off labels to filtered daily activity lists with booking-window links and completed/remaining status bars; live booking operations unchanged
- [x] 18 focused tests passed; synthetic desktop/phone checks passed for both labels, completed/remaining counts, filters and booking-window links; build OK
- [ ] Verify Daily Activity using a real staff session — blocked: user-managed Supabase cannot mint a test session; RCM copies show saved/imported statuses, not live RCM updates

## Fleet details and RCM booking import — 8 December 2026
- [x] Populate 186 vehicle detail records and years from Report_Fleet_List_3.xlsx, excluding East Auckland
- [x] Import 249 missing RCM bookings (156 reservations, 18 hired, 75 returned) with original numbers, read-only locally; PZZ969 added from booking #34694
- [x] Owner approved: added Queenstown Airport (QTAP) location and booking #34178; QTAP has no contact/hours details yet
- [x] Verified counts, no duplicates/active overlaps, 20 tests pass; real staff-browser verification remains blocked by the external Supabase test-session limitation

## System setup — 7 December 2026
- [x] Review the supplied System Setup menu against RCM help; document implemented versus deferred modules in docs/booking-management/system-setup.md
- [x] Add isolated staff-only setup for seasons, duration bands, rates, extra fees, free km, tender/card classifications, states/provinces, rental sources, referrals, areas of use, cancellation reasons, note subjects and quote statuses; original RCM IDs preserved and locked once saved
- [x] Verify 21 setup unit/anonymous tests and 12 rolled-back server checks (authorised save/read, overlaps, duplicates, stale edits, locked IDs, references, audit, non-staff denial); synthetic desktop/mobile create/read for all 14 forms plus edit/archive/history passes without overflow or runtime errors; build OK
- [ ] Verify with a real staff browser session — blocked: external Supabase cannot mint a test session
- [x] Populate supplied actual setup records: 194 countries, 13 fee groups, 98 extra fees, 751 discounts, 808 seasonal rate rows, insurance, kilometre and one-way schedules; unprovided IDs and settings remain unset rather than invented
- [ ] Advanced agency pricing, hourly/part-day/weekend rates, templates/emails/SMS, users/permissions, agencies, system parameters, workflows, custom fields, budgets, ID checks and payment/email integrations — require reviewed module specifications and approved settings before implementation

## Reservations — staged build approved 7 December 2026
- [x] Stage 1: source-backed independent unpriced draft desk, enquiry/update, allocation, 14-day sheet and history; 25 tests pass, synthetic desktop/phone create/read/edit/allocate/history/cancel checks pass, build OK; live RCM/interim unchanged
- [ ] Stage 1 real staff save/read and allocation verification — blocked: external Supabase cannot mint a staff session; actual categories and vehicles have not been imported, so synthetic browser checks are not live verification
- [ ] Stage 2 (next review): priced quick quote/new quotation/release quotation and customer documents; supplied rate/fee estimates and additional drivers now exist, while release and templates remain pending
- [ ] Stage 3 (next review): vehicle status, quick return, reopen contract, cash receipts and blank contracts; needs approved financial/contract rules
- [ ] Stage 4 (next review): infringement processing, maintenance bookings, missing-card/token-expiry report, email history and thank-you exclusions; needs each module's RCM specification and relevant integrations
- [ ] Verify RCM numeric identifiers, numbering and API contract mapping before any agent-facing launch; internal draft numbers are not RCM reservation numbers

## Complete booking system from RCM documentation — 7 December 2026
- [x] Review 22 core RCM setup/booking articles and document source-linked requirements, unreviewed advanced articles and implementation/cutover stages in docs/booking-management/rcm-requirements.md; this is not an exhaustive whole-knowledge-base scan
- [x] Expand locations with address/contact, timezone/currency, document overrides, parent/shared locations, pickup/return rules, flight requirement, age/notice/quote validity, cutoff/turnaround/after-hours charges, weekly staff hours and dated closures; no separate online-location flag
- [x] Add category types and expand selling categories with type, renting status, descriptions, age, ordering, passenger/luggage capacity, image reference and emissions
- [x] Verify staff create/edit/read, atomic rollback on invalid settings and non-staff rejection in a rolled-back database test; 11 tests pass and synthetic desktop/mobile location/type/category save/read flows pass with no overflow or runtime errors; build OK
- [x] Populate the eight supplied RCM locations and company setup from screenshots, with freephone/mobile fields and a staff-only Company section; omitted values left blank
- [ ] Keep RCM agent-API compatibility: record RCM numeric location/category IDs and match RCM agent API request/response shapes before go-live — needs RCM ID list
- [ ] Populate actual category/type records — blocked: authoritative category details still required; example settings must not be invented
- [ ] Verify new setup with a real staff browser session — blocked: external Supabase cannot mint a test session; synthetic browser checks and database role tests are not real signed-in UI verification
- [ ] Complete and activate the independent booking replacement (company/fleet directories, rates/seasons, fees/insurance, reservations, counter, payments/documents/reports) — blocked: approved actual rates, fee/excess rules, cancellation/refund and bond policies, legal terms, accounting mappings and cutover scope required; advanced module manuals remain to be reviewed before each implementation

## Booking management workspace — 8 December 2026
- [x] Rework Overview into an RCM-inspired four-column operational dashboard with module shortcuts, quick actions, daily activity, forward bookings, compliance/maintenance lists and fleet utilisation; use actual fleet/reservation counts and mark unconnected messages, tasks and revenue reporting without invented figures
- [x] Replace the generic corporate styling with a SAP/Dynamics AX-like application shell, grouped navigation, compact record grids and structured forms across Booking Management; presentation only, with live booking behaviour unchanged
- [x] Verify the enterprise redesign on desktop/mobile synthetic staff screens and with 24 focused reservation tests/build; empty-day booking-window flow passes with no runtime errors or mobile body overflow; real staff-session verification remains blocked below
- [x] Refine the workspace with a scoped corporate theme, charcoal navigation, restrained teal actions, denser fleet tables and grouped vehicle forms with fixed action footers; desktop/mobile synthetic edit flows pass without overflow or runtime errors, 5 fleet tests pass; real staff-session verification remains blocked below
- [x] Add a separate staff management workspace with fleet, compliance, locations, categories and extra items
- [x] Add secure vehicle details and extra-item records without changing live booking availability or RCM
- [x] Verify atomic vehicle save/edit, extra-item save/read and non-staff rejection in a rolled-back database test; 8 fleet/planner tests and 3 customer-storage tests pass; desktop/mobile synthetic form flows have no overflow or runtime errors; build OK
- [ ] Verify the workspace with a real staff browser session — blocked: user-managed Supabase cannot mint a test session; synthetic layout checks are not live signed-in verification

## Customer-data security audit — 5 December 2026
- [x] Run quick database and dependency checks; inspect file policies, elevated operations and agreement/photo callers; anonymous read probes returned no private customer rows
- [x] Confirm public inspection-photo listing, public signed-agreement storage, anonymous elevated payment-update execution using empty references, and agreement saving without an identity check; no real booking or payment changed
- [x] Review deeper code scan and protect confirmed file, payment/agreement, email relay and customer-service gaps; private storage and access changes deployed
- [x] Update vulnerable dependencies; final dependency scan clean, database scan returns informational findings, 45 targeted tests and 17 deployed rejection checks pass; signed-out browser screens, editor and HTML sanitisation verified; latest preview build OK
- [ ] Verify signed-in customer/staff isolation and authorised photo/agreement workflows — blocked: external Supabase cannot mint a test session
- [ ] Enable leaked-password protection, shorten OTP expiry and apply database security patches — blocked: owner-controlled Supabase settings and maintenance
- [ ] Assess historical public-file exposure — blocked: historical access logs and independent investigation required; no breach established

## RCM security lockdown — 5 December 2026
- [x] Remove browser credentials/signing and unsecured hosting pass-throughs; sign only server-side; remove historical fallbacks from phone and saved-card functions
- [x] Permit public browsing only; require verified booking ownership/admin access for customer reads; reject generic booking/payment writes
- [x] Deploy all three changed functions; nine live rejection checks passed; public RCM read remains upstream-unavailable; current Hamilton search to insurance works with six vehicles and no runtime errors; preview build OK
- [ ] Rotate previously exposed RCM credentials — blocked: provider must issue replacement credentials
- [ ] Verify signed-in customer/admin reads against live RCM — blocked: usable session and functioning RCM required
- [ ] Before restoring RCM, replace generic legacy browser writes and anonymous quote-link access with dedicated validated operations

## Sarah interim online bookings — 4 December 2026
- [x] Route new phone availability, insurance, reservation and verified-payment checks through the interim booking service while retaining existing-booking tools
- [x] Email the same branded interim checkout link with reference + request credentials so it opens on the customer's own device; update Sarah's live instructions without service-status wording
- [x] Verify 49 related tests, live Hamilton availability and insurance, live three-day holiday message, ElevenLabs instruction/knowledge preservation, duplicate prevention and unpaid status; synthetic JB-0535BA911A21 checkout opened in a fresh browser with card/instalments and was cancelled/released without payment
- [ ] Verify a real paid phone booking and Sarah's confirmation email — blocked: authorised real payment test required; no real money charged

## Admin RCM vehicle planner — 4 December 2026
- [x] Build an admin-only vehicle-by-date sheet resembling the supplied RCM planner, grouped by category with vehicle rows, scrollable dates and existing occupancy bars
- [x] Let authorised staff add, edit and cancel RCM booking holds against a specific vehicle, branch and date range; overlaps and duplicate submissions rejected server-side; no RCM reservation created or changed
- [x] Store customer name, email and phone on each staff-entered RCM hold, returned only to the staff desk
- [x] Rolled-back live database checks passed (contact saved, repeat safe, overlap rejected, cancel); 4 date tests pass; unauthenticated save refused
- [ ] Browser-check the signed-in staff sheet — blocked: external sign-in system, no test session can be created

## Christchurch and Wellington booking emails — 4 December 2026
- [x] Copy info@, christchurch@ and wellington@ on every initial website booking request and verified-payment confirmation; owner confirmed both regional addresses receive all bookings, not only their own city
- [x] Verify exact all-booking recipients, reply-to behaviour and send idempotency with 14 passing tests; deployed interim-bookings and airwallex-webhook, build OK; no live customer or staff test email sent, so inbox delivery remains unverified

## Existing Airwallex checkout and remaining booking layout differences
- [x] Keep original PaymentOptions/CheckoutChoices appearance; disable Windcave selection and submission, default to existing Airwallex/Klarna; 16 tests and browser check passed without a payment
- [x] Reuse original mileage and pending-status controls, insurance-information accordion, fixed mobile continue button and centered receipt layout; desktop/mobile checks and 28 tests passed, no real reservation or payment created
- [x] Inspect existing Klarna integration: Airwallex account credentials are already stored; this is a direct integration, not a linked Lovable connector
- [x] Offer both owner-approved $50 deposit and full rental-plus-insurance payment, excluding pickup bonds and usage charges
- [x] Reuse existing production Airwallex credentials for JB checkout; charges bind to serialized saved attempts, and only matching SUCCEEDED payments confirm retained allocations
- [x] Keep shared CheckoutChoices with Windcave disabled; deposit/full selection verified on desktop/mobile with a real saved synthetic unpaid booking, cancelled afterwards; 40 tests pass and build OK
- [x] Owner confirmed supplied rental and insurance rates include GST; never add GST again
- [x] Explain where to find the webhook signing secret: Developer → Webhooks → selected webhook → Details → Secret key (eye icon)
- [x] Securely save AIRWALLEX_WEBHOOK_SECRET and redeploy both payment handlers; GST-inclusive deposit/full Klarna checkout can now open
- [ ] Verify real paid checkout, return/webhook reconciliation and staff paid-booking notices — blocked: no authorised real payment test; owner must replace old webhook URL with deployed /functions/v1/airwallex-webhook and select payment_intent.succeeded, payment_intent.cancelled, payment_intent.requires_capture. No real money charged.
- [x] Recognise active Visa/debit cards using Airwallex's all-currencies wildcard; deployed read returns card + Klarna, 10 tests pass, browser card selection verified against saved cancelled test booking without charging; layout unchanged. Real paid checkout remains unverified.

## Restore original RCM booking screens
- [x] Reuse original four-step navigation, full-width vehicle grid/cards and insurance cards; remove the new persistent search sidebar
- [x] Separate insurance selection from review/customer details, preserving verified estimates, consent and staff handoff; do not add unsupported extras, fake vehicle specifications or payment controls
- [x] Verify selection, insurance estimate change ($408 to $360), progress/back navigation, retained customer details and consent on desktop/mobile with no overflow or runtime errors; 40 tests pass and build OK; no reservation, payment or staff email created

## 6 December pickup restriction
- [x] Reject 6 December 2026 pickups at all included branches except Hamilton in shared server-side search and reservation validation; preserve returns, spanning hires and other dates, subject to existing restrictions
- [x] Verify 32 tests, deployed rejection of a non-Hamilton reservation request, successful Hamilton search and website message; Hamilton shows five selectable categories, no reservation or email created

## Familiar booking experience and staff handoff — 4 December 2026
- [x] Remove customer-facing temporary-service/outage wording and restore the original location/calendar/time/age/category layout on /vehicles, preserving availability and pricing safeguards; new request references use JB rather than TEMP
- [x] Email each saved reservation to info@jamesblond.co.nz for manual RCM entry using the existing verified Resend sender; persist provider acceptance/errors, atomically claim delivery and reuse one idempotency key; staff desk shows delivery status and safe retry
- [x] Verify real website search/reservation and persisted email acceptance (JB-8E12528BF116, $114 unpaid estimate), desktop/mobile/calendar screenshots, no horizontal overflow or runtime errors, 29 tests and edge handler check; synthetic reservation and hold removed; inbox delivery and signed-in staff desk remain unverified
- [x] Leave payment collection unchanged: Airwallex is technically suitable but final tax/fee approval and a separately verified reservation/payment reconciliation flow are still required; no money charged during testing

## Interim website bookings from fleet exports — 4 December 2026
- [x] Build and activate clearly labelled temporary website reservations: deployed interim-bookings service, seven approved branches, private source data, 187 fleet records/196 imported occupied periods, 80 conservatively blocked vehicles, atomic allocation and unpaid TEMP references; website forms and /vehicles use /temporary-booking; staff desk at /admin/temporary-bookings
- [x] Inspect uploaded fleet and booking exports: 187 fleet entries (including one do-not-rent test entry), 255 bookings, all booking registrations match the fleet
- [x] Audit pricing and coverage: export contains existing-booking daily rates, not a complete current rate matrix; pickup-date filter starts 27 November and may omit earlier ongoing hires; preserve occupied periods extending into February
- [x] Audit supplied Rate Export (1).xlsx: 808 seasonal rate rows, 38 categories, eight named locations; six non-weekend hire-length bands (daily, 2, 3–6, 7–14, 15–21, 22+ days), all populated with positive values; every rentable fleet category appears somewhere in the export
- [x] Record interim branch instructions: use Wellington CBD rental rate schedules for Wellington Airport; exclude Mt Wellington and New Plymouth from the interim booking system only, without removing their existing public location pages or changing normal RCM searches; the rate alias does not copy fleet availability or branch-specific fees
- [ ] Complete remaining branch/date rate coverage — blocked: Auckland Airport Premium Wagon has a Christmas-season gap; do not offer dates without an approved rate or substitute other branch rates beyond the explicitly approved Wellington Airport → Wellington CBD rental-rate alias
- [x] Record owner-confirmed pickup bonds: NZ$200 for cars, standard cargo vans and trailers; NZ$300 for 10/12-seaters, high-roof vans, jumbo vans and trucks; keep bonds separate from rental charges
- [x] Audit 40 insurance rows, 98 extra-fee rows, 14 mileage rows and 368 route rows; temporary same-branch estimates offer age/category-matched insurance, reject conflicting excess descriptions, keep bonds separate, and show kilometre charges; utes use the exported $300 bond, unlisted mappings are not invented
- [x] Contain uncertain pricing: permit only fully covered, unchanged-season rental estimates, bill partial days upwards with visible duration, reject 21+ day holiday passenger hires, show tax/final-extra-fee review explicitly; same-branch 9am–4pm only, no one-way or after-hours charge assumptions, passenger 3-day holiday minimum enforced server-side
- [ ] Enable final automatic pricing/payment — blocked: cross-season calculation, tax treatment and additional fee application still need owner verification; current reservations are explicitly estimates pending staff review, not final-price confirmations
- [x] Audit wider Booking Export (1).xlsx (pickup filter 1 August 2026–28 February 2027): 1,903 bookings (1,702 Returned, 151 Reservation, 50 Hired), actual pickups through 26 February and returns through 28 February; 16 ongoing hires began before 27 November; all 201 active bookings match the fleet, 39 unmatched historic bookings are Returned; no duplicate reservation IDs or overlapping active intervals found
- [x] Resolve missing reservation #34525 (West Auckland truck, 4 December): owner confirmed cancelled; exclude this prior-export reservation from interim occupied periods, without changing RCM or claiming a cancellation was performed
- [x] Review five maintenance screenshots and save private source data in docs/interim-maintenance.json: 26 visible maintenance-bar vehicles, all matched to fleet registrations; retain LYP212 through 2 March and LBW113 through 28 February; clipped dates remain null and staff release is required, not inferred from calendar bar endings; source list is not yet connected to live searches
- [x] Record owner-confirmed maintenance releases at 4 December 09:11 NZDT: PJD133, JPJ616, MQZ776, RLF449, PUQ670, HPZ458, KWZ288, HPT710 and KNM379 are fixed and available subject to existing bookings and branch restrictions; confirmation supersedes screenshot maintenance holds from that time onward, including RLF449's displayed future bars
- [x] Import maintenance holds and explicit releases into private interim fleet; 17 screenshot vehicles still require release, nine repaired vehicles retain independent booked/hired restrictions; no standalone information icons treated as maintenance proof
- [ ] Reconcile remaining occupied-date exceptions — blocked: five Hired records are overdue and must not automatically become available; two Returned records have future scheduled returns
- [x] Implement private fleet/calendar search and reservation with database-serialized conflicts, conservative two-hour turnaround buffer, future one-way location compatibility and no public export customer data; full existing booking identifiers remain server-only
- [x] Establish staff desk for temporary reservations with 10/25/50-record pagination (25 default), staff notes, accepted/cancelled/completed status, phone-booking entry, vehicle block/release, actual imported return/cancellation and pause/resume; instructions require new outside bookings to be recorded/blocked before allocation
- [ ] Enable confirmations/payment only after rate and availability coverage are verified and an independent payment/reconciliation path is tested; do not claim RCM reservations or reuse failing RCM-dependent payment handlers
- [x] Verify 23 selective tests and service check, live public search, real browser reservation persisted unpaid ($114), held category removed from results, concurrent single-vehicle requests allow exactly one reservation, Auckland Airport short-holiday minimum, mobile no overflow, latest build OK; both synthetic holds released; security linter adds no new warnings (11 existing warnings unchanged)
- [ ] Verify signed-in staff desk end-to-end — blocked: project uses external user-managed Supabase and no testing session can be minted; signed-out staff endpoint correctly refuses access

## RCM booking-service restriction — 4 December 2026
- [x] Add a read-only agent-service fallback for availability, quotes and booking lookup; never replay booking/payment writes onto another API
- [x] Test a production Auckland Airport search: normal service and agent service both reject the existing website key with HTTP 403; no third-party broker credentials used
- [ ] Restore live website availability and quotes — blocked: website-approved RCM agent API key/shared secret must be saved as RCM_AGENT_API_KEY and RCM_AGENT_SHARED_SECRET
- [ ] Verify production searches and consider explicitly rejected booking writes only after dedicated agent credentials work; payment writes remain on the normal service

## Auckland car forms and live quotes
- [x] Default six Auckland car search forms to Cars and the relevant airport/West Auckland branch, preserving saved preferences until a customer changes them
- [x] Use /auckland-airport-car-rentals as the main airport car page; other airport pages retain their URLs and self-canonicals, with distinct pickup/travel/directions content and links to the main car page, no redirects
- [x] Replace fixed Auckland car prices and outdated AUD comparisons with date-specific live quote searches; correct same-pickup return submission
- [x] Verify six forms, December airport quotes and selected car at insurance/extras (NZ$510 for 1–4 Dec), unchanged airport URLs and mobile layout; 31 relevant tests passed and build OK, no booking or payment made. Vehicle-result photos did not load during checking; photo retrieval was not changed.

## Wellington blog
- [x] Add a local hire tips and moving guides page with verified branch information
- [x] Link from Wellington van/truck pages and register search metadata/sitemap
- [x] Verify desktop/mobile reading and navigation — both hire-page links and return booking links passed, photos loaded, no mobile overflow/runtime errors; 17 existing Wellington tests passed, build OK, direct-load static metadata verified
- [ ] Add genuine customer stories — user confirmed stories should remain pending approval; no testimonials or customer details published

## Wellington booking growth — November follow-up
- [x] Correct Wellington car/van booking defaults and add airport booking entry point; remove unsupported price/collection promises
- [x] Strengthen existing Wellington car/airport metadata and local links, preserving Sunday and return restrictions
- [x] Correct Wellington van ad's Auckland copy/homepage destination; Google readback confirms review in progress, budget unchanged at NZD 90/day
- [x] Verify all three search-to-results journeys and mobile layouts; 19 tests/clean build, production titles verified. Cars unavailable in tested 24–26 Nov results; vans available. No booking/payment made; ranking effects require later data.
- [ ] Resolve Wellington car inventory for requested dates — blocked: RCM staff allocation/availability review; no rate or inventory writes authorized or supported here

## Activation email eligibility
- [x] Stop quote-only activation emails at all send paths and match activation status by email
- [x] Test booked/unactivated, quote-only, and already-activated cases; both senders deployed, live no-booking skip verified, four eligibility tests passed; no customer email sent during testing

## Checkout clarity
- [x] Replace competing payment tiles with a card/four-installments toggle and contextual amount choices
- [x] Clarify consent and separate the pickup bond from rental charges without changing payment processing
- [x] Verify card, deposit, Klarna and consent states on desktop and narrow screens
- [x] Collapse rental details and price breakdown into one-line accordions using a simulated booking; no real charge made
- [x] Show insurance choice as a card tick with details in an accordion, and hide the section when the booking returns no cover tiers

## Broker booking demo
- [x] Build a shareable rehearsal flow and credential-protected live API test mode
- [x] Add request/response inspection, lookup and cancellation, with explicit live-write confirmation
- [x] Test the rehearsal end-to-end and validate API safeguards
- [ ] Verify live booking and cancellation — blocked: dedicated approved broker test credentials and test-booking authorization are needed; live updates need a separate approved maintenance endpoint

## Password activation journey
- [x] Keep customers signed in after password saving and open their profile directly
- [x] Replace hash-only link checks with user verification and test successful/failed completion
- [ ] Verify a real activation link end-to-end — blocked: external Supabase session unavailable to testing tools

## TNZ pickup reminders
- [x] Show paginated pickup email/text records and TNZ delivery checks in Admin Tools; build and sender tests passed, signed-in panel verification unavailable on external Supabase
- [x] Use secure activation links for unactivated customers and login links for activated customers with missing details; routing tests passed, real activation unverified on external Supabase
- [x] Securely store TNZ authentication
- [x] Replace Twilio for day-before pickup texts, preserving email and deduplication
- [x] Run eight phone/provider tests and deploy the TNZ reminder sender
- [x] Add a Send test text dialog to desktop and mobile Admin Tools using the existing admin session
- [x] Send sample and verify TNZ delivery — owner received the test text on their mobile (17 Oct)
- [x] Put the brand on its own first line and use "assistance" wording in the pick-up text
- [x] Turn day-before texts back on — owner confirmed paid TNZ account; PICKUP_SMS_ENABLED=true

## Truck hire nearby and city search
- [x] Strengthen the existing national and moving-truck pages for broad and nearby searches
- [x] Add accurate collection addresses and related-city links to existing truck pages
- [x] Align city and national search descriptions and verify the pages

## Truck licence consistency
- [x] Replace blanket 3-tonne licence claims across pages, FAQs and search descriptions with vehicle-specific guidance
- [x] Verify Auckland and 3-tonne detail pages show consistent guidance

## Caprice broker integration
- [x] Review Caprice's published API contract and existing RCM broker architecture
- [x] Record contract, endpoint requirements and onboarding checklist
- [ ] Verify Caprice-specific RCM operation mappings — blocked by missing Caprice RCM agency credentials
- [ ] Implement and test the supported integration — blocked by declined secure setup form (appId, shared password, vendor code, RCM credentials)
- [ ] Configure broker credentials and verify the connection with Caprice — blocked by missing credentials, agreed commercial terms and test contact; hosted management read also returned an authorization error

## Hamilton hire page
- [x] Add a car, van and truck hire hub with Hamilton booking search and search-focused FAQs
- [x] Add navigation, page metadata and sitemap entry
- [x] Verify the page and Hamilton search flow

## Wellington search improvements
- [x] Strengthen Wellington car/van search metadata and local collection copy without changing rates or booking handlers
- [x] Add clean car-hire aliases and consolidate Wellington navigation/blog links on existing canonical pages
- [x] Verify Wellington links, aliases, metadata and booking entry points — eight tests passed; browser checked canonical redirects, contact/menu links and van booking anchor with no runtime errors; production 301 rollout and ranking effects not yet verified
- [x] Prioritise available vans for Wellington van-page searches without hiding other categories
- [x] Hide unavailable vehicle prices and discount badges; use the 0800 contact number
- [x] Verify ordering and the booking selection flow

## Auckland search improvements
- [x] Strengthen Auckland van, car and truck hire pages and relevant internal links, preserving local branch pages
- [x] Verify Auckland booking entry points, page metadata and Mt Wellington cars/vans-only guidance — nine SEO tests passed; browser checked fleet-to-van, car-to-Mt Wellington and selected-truck booking links; build OK. No booking write or payment made; ranking changes remain unverified.

## In progress
- Customer portal additional drivers
  - [x] Move driver management from the profile navigation into individual bookings
  - [x] Let customers reuse drivers retained from earlier bookings
  - [x] Sync add, edit, and removal only to the selected open RCM booking
  - [x] Distinguish duplicate names and allow saved past drivers to be deleted
- Earn-from-your-van prospectus (PDF artifact)
  - [x] Remove utes, tipper trucks and trailers from all data, charts and copy
  - [ ] Put the real James Blond logo on the cover
  - [ ] Upgrade typography/spacing to a corporate look; vertical image panels on some pages, horizontal panels on others

## Waiting on user
- Profit & cost work plan — user to share updated Freedom 2 Drive numbers later today
  - [ ] Re-run booking analysis once numbers arrive: F2D recovery trajectory vs 2024 baseline ($204k/yr West Auckland)
  - [ ] Cost-reduction review (rent 34% + wages 44% of income were the two big items flagged)
  - [ ] Profit-growth opportunities: F2D re-marketing scale-up, Wellington growth, repeat-customer win-back (excluding F2D from "lost" business)

## In progress (new)
- [x] Simplify Midweek popup: photo + overlay text only, heading in white box, remove buttons/condition
- [ ] Search Console: publish www sitemap, submit to www property, confirm data flowing

- [x] Resume day-before pickup texts after paid TNZ account confirmation

## Voice agent (3CX / phone assistant)
- [x] Explain the $50 minimum cancellation fee before staff callbacks; eight tests passed, deployed and verified live instructions with six knowledge attachments retained; no customer cancellation or real phone test performed
- [x] Review all 249 available sessions (224 phone calls; 68 callbacks), scan 200 public URLs (197 usable), refresh six indexed references, deploy $50 deposit/pickup-balance and independent-resolution instructions; 17 local and five live response tests passed; actual booking 17949 recheck confirmed $50 paid/$460 rental balance with existing email recorded; real phone audio/future callback reduction unverified
- [x] Update Sarah's confident greeting, one-off optional human-request bridge, bounded error recovery and age-band handling; deployed and verified six knowledge attachments, 56-year-old truck availability, 21 local tests and three live text-response tests; real phone audio/timing remains unverified
- [x] Update Sarah's city/airport and commercial-vehicle return instructions; live agent and business-info readback verified all four restrictions, six knowledge attachments retained, 14 tests passed; real phone audio not tested
- [x] Inventory seven uploaded recording archives: 646 audio files, 641 unique, approximately 21.7 hours; expected 676 leaves 30 missing
- [ ] Transcribe and analyse every unique supplied recording, with explicit coverage and privacy-safe customer/supplier separation
- [ ] Apply supported conversation improvements and test them; supplier transfers require a verified routing list and working transfer capability
- [x] Accept confirmed email-only corrections on the same saved phone quote without duplicate booking writes; live read-back explicitly instructs "at" and "dot"; real spoken pronunciation remains caller-tested
- [x] Resend quote 17422 to the owner's confirmed corrected address and verify live assistant settings; email provider accepted sending, inbox delivery unverified
- [x] Accept and correct callback email addresses; email field deployed and attached to ElevenLabs
- [x] Create phone quotes from confirmed customer and hire details and email existing branded checkout links, with durable duplicate prevention
- [x] Read live payment and non-quotation/non-request booking status before sending phone confirmation emails
- [x] Deploy phone quote/status tools and update live ElevenLabs while preserving six knowledge documents; validate input rejection, tracking access, and live Hamilton availability
- [ ] Verify a real phone quote through paid checkout and confirmation — blocked: confirmed test-customer surname/details and payment authorization needed; current checkout also depends on customer returning from payment
- [ ] Support payment completion without customer returning from checkout — blocked: documented Windcave/RCM notification or server transaction-query contract not available; no unsupported payment conversion or polling added
- [x] Scan 249 public URLs, generate dated knowledge base from 224 content pages, attach six indexed references to ElevenLabs and verify Wellington address/hours and Mt Wellington cars/vans-only answers; excludes errors, placeholders and duplicates
- [x] Correct rejected tool authentication and prevent invented branch/callback answers; live conversation asked for return date and successfully checked Wellington CBD trucks
- [x] Build voice-agent-tools edge function (business info, live availability, callback requests)
- [x] Build voice-agent-admin edge function (creates/updates ElevenLabs agent, wires tools)
- [x] Create the ElevenLabs agent (agent_7301m5gmedjzf31rgcecyx4cg0q0) and verify tools end-to-end
- [ ] Connect a phone number (3CX AI Edition upgrade vs separate number + overflow forwarding — user checking upgrade cost with Logical Solutions)
- [ ] Test a real phone call, then go live
- [x] Settle the go-live approach: 24/7 with staff as fallback, owner configures it in 3CX, number not advertised on the website
- [ ] Point 0800 282 629 at the phone assistant in 3CX (own outbound rule + Call Flow App + DID reassignment) and verify a real mobile call — blocked: owner's hands in the 3CX console
- [ ] Restrict ElevenLabs allowed addresses to the single address calls arrive from (currently accepts any address, no password)

## Staff saved cards
- [x] Add Windcave and Airwallex save-card actions to Booking Payments for staff phone and counter use, with provider-hosted card entry and no immediate charge
- [x] Verify and persist booking-scoped saved-card evidence without storing card numbers or changing RCM bookings
- [x] Replace the unused Windcave REST connector with the owner's securely saved PxPay credentials; hosted $0 Validate/token flow uses encrypted server-side result verification plus Windcave's recommended fail-proof server callback, and PxPost remains reserved for later reviewed charges
- [ ] Complete a real staff/provider save-card test — needs an authorised test card and staff session; credential check also needs staff sign-in because this external backend cannot mint one for testing; no live card entry or charge during development

## Windcave checkout and staff charges/refunds — 9 December 2026
- [x] Replace non-Klarna website payments with Windcave and remove Airwallex from staff card saving.
- [x] Add staff-only saved-card charges with balance default, editable amount, verified refunds and durable payment history.
- [x] 55 focused tests, unauthorised/forged-notice rejection and build OK
- [ ] Live Windcave charge, refund and website card payment — needs a staff login and a real card

## Broker API switch (9 Dec 2026)
- [x] Agent API reads authenticated agent_brokers.api_backend per broker on the shared endpoint; JB availability, pricing, booking/lookup/cancel and per-booking agent collection are implemented for verified contracts.

## Show unavailable vehicles — 9 December 2026
- [x] Show all branch vehicle categories without stock counts and verified next dates; retain reservation safety.
- [x] 22 tests pass; live public search shows 30 categories, unavailable vehicles and four verified next dates, zero stock counts; desktop/mobile show no runtime errors or horizontal overflow.

## Broker API on our booking system (built, kept OFF until owner switches)
- [x] Capture real RCM broker requests/replies per method (agent_api_samples)
- [ ] Build JB backend replies for step2, step3, booking, bookinginfo matching captured RCM schema exactly
- [x] Verify the QEEQ/Zuzuche backend with a signed synthetic booking, lookup and cancellation; provider switching uses agent_brokers.api_backend.

## Missing website booking confirmation
- [x] Connect customer confirmations to Windcave/Klarna verification and reuse the booking document template/company settings.
- [x] Exclude registration numbers from customer confirmations and add regression tests.
- [x] Send and verify the missing confirmation for JB-40E265872F08 (provider acceptance persisted).

## Customer email booking numbers
- [x] Assign permanent customer numbers to website bookings from the staff numbering series.
- [x] Use five-digit numbers in confirmation, invoice, receipt, card-link and phone-booking emails.
- [x] Verify reminder/rental-agreement email numbers and regression tests.
- [x] Send the corrected confirmation as 04067 (provider acceptance persisted).

## Customer document booking numbers
- [x] Apply five-digit references to generated rental agreements, email attachments and downloaded filenames.
- [x] Stop infringement documents falling back to internal references.
- [x] Run document-number regression tests (17 passed) and confirm the app compiles.

## QEEQ own-system broker test — 10 December 2026
- [x] Add an authenticated, broker-scoped JB backend while retaining the existing RCM backend for other brokers.
- [x] Mirror verified RCM availability/options and booking response contracts; save and retrieve bookings atomically with shared website stock protection.
- [x] Verify broker-collected balances, lookup isolation and cancellation with focused tests and a live signed test (synthetic 04073 booked, read back, cancelled, vehicle released).
- [x] Use the existing Zuzuche broker connection for QEEQ (owner confirmed they are the same company); do not create duplicate credentials.
- [ ] QEEQ to confirm a booking through the shared /agent/booking/v3.2/ address; RCM-only category and insurance IDs not yet captured stay unavailable.

## Shared broker endpoint — 10 December 2026
- [x] Save the owner's one-endpoint requirement and replace URL-based provider selection with authenticated broker configuration.
- [x] Keep QEEQ/Zuzuche on its existing credentials using JB; leave other brokers' provider defaults on RCM.
- [x] Deploy agent-api and interim-bookings, run 12 routing/contract tests and verify the shared public address returns the expected RCM-shaped invalid-key response.
- [ ] Verify QEEQ's signed shared-endpoint search/booking/lookup — blocked by unavailable staff session on this user-managed backend; awaits QEEQ's signed test call. The earlier signed booking test used the superseded separate address.

## Economy Car Rentals onboarding — 10 December 2026
- [x] Confirm Economy Car Rentals will use our booking system at the shared broker endpoint.
- [x] Securely issue a dedicated API key and signing secret for the owner to copy to Economy Car Rentals.
- [x] Register ECR with server-only credential references and JB routing, without requiring RCM credentials or changing Zuzuche.
- [x] Deploy and verify signed availability, options, booking creation, lookup and cancellation through the shared public endpoint; synthetic booking 04074 was cancelled and its vehicle released; 20 credential/routing/permission tests pass.
- [ ] Economy Car Rentals to complete its own integration certification; unknown numeric broker metadata remains omitted rather than reusing Zuzuche's identity.

## Staff access and main booking-system readiness — 10 December 2026
- [x] Review staff permissions, live staff-booking separation, notification wording and rental-agreement dependencies; draft the cutover plan.
- [ ] Present the plan for review; implementation and live cutover await approval and readiness checks.

## ECR documentation and reported endpoint failure — 10 December 2026
- [x] Public endpoint reachable; ECR logs show unsupported search calls and a bad signature. Real signed ECR step1/step2/step3 calls returned OK during this review.
- [x] Produce and validate a 10-page Word developer guide covering every implemented method, examples, signing, collection, errors and current limitations; inspect all pages.
- [x] Prepare a one-page Word reply attaching the documentation and explicitly requesting sanitised error evidence, as the owner requested at 11:04 UTC.
- [ ] ECR to retry supported signed calls and supply sanitised details if they still fail; awaiting ECR, not a local change.

## Open existing and new bookings — 11 December 2026
- [x] Enable local customer-detail maintenance on imported RCM copies without changing their original charges or live RCM records.
- [x] Bring website, phone and broker bookings into Booking Management with preserved live availability, verified payments and booking identity — 75 records linked without duplication; broker saves reuse the same record.
- [x] Connect the existing electronic agreement presentation, PDF/print and immutable staff-signed snapshot to the exact JB booking UUID alongside fees, payments and documents.
- [x] Verify staff user-setup status — broad roles only; no user-management screen or per-area permissions. Full staff-access implementation remains separate unfinished work, not a completed cutover.
- [x] Test booking maintenance, source isolation and document/payment totals — 36 tests pass; unsigned-in staff screen redirects to login, agreement access denied, no runtime errors; build OK.
- [ ] Verify signed-in customer saves, fee saves, card charge/refund and agreement signing/printing end-to-end — blocked: this user-managed backend cannot provide a staff test session; no live card payment authorised.

## Editable bookings and paper agreements — 11 December 2026
- [x] Documents Agreement opens a printable PDF without photos, with handwritten signature spaces; synthetic browser opens the PDF and both pages visually inspected.
- [x] Enable staff editing for imported and live bookings, including locations/times and vehicle moves; shared locks, revision checks and live holds retain financial verification. Rolled-back database edits/readback pass.
- [x] Enable reservation-sheet dragging through the same atomic save; 52 focused tests pass. Fixed existing ambiguous-field validator blocking fee/driver saves.
- [ ] Real signed-in form save, sheet drag and PDF opening — blocked: user-managed Supabase cannot mint a staff test session; synthetic PDF and database transaction checks are not live staff verification.

## Staff management — 11 December 2026
- [x] Create screenshot-aligned staff list, user details, access levels, permissions, menu access, notes, access history and account actions; do not import screenshot users with duplicate sign-in emails.
- [x] Enforce assigned-pickup-location booking/financial reads and edits through RLS, save guards and payment/document actions; permit cross-location creation with a five-minute creator-only save confirmation.
- [x] 37 focused tests pass; synthetic desktop/mobile staff create/save/reopen/menu checks pass, no runtime errors or horizontal overflow; signed-out endpoint refuses access; build OK.
- [ ] Real staff invitation, login and cross-location read/write verification — blocked: user-managed Supabase cannot mint a test session. MFA, IP restrictions, agent portal roles and provider-unsupported unlinked refunds are not implemented.
- Two intentionally elevated read helpers remain advisor-flagged: booking permission checks return only the caller’s own access decision, and just-created readback returns only the creator’s new booking for five minutes; 12 older security warnings remain unchanged.

## RCM availability check before confirming — 11 December 2026
- [x] Website and broker bookings check RCM first; fully booked in RCM refuses, RCM unreachable confirms and emails staff to check RCM.
- [x] 5 rule tests pass; booking service redeployed and starts normally.
- [ ] Live check against RCM — waits on the RCM API coming back.

## RCM export overrides website availability — 11 December 2026
- [x] Load 302 current/upcoming RCM bookings into website/broker availability so new bookings avoid them.
- [x] 16 same-customer website copies hidden behind their RCM booking; 10 different-customer clashes had no free same-type vehicle and are now unallocated for staff.

## Payment before RCM booking — 14 December 2026
- [x] Keep new website bookings unpaid in our system until provider verification; then create the RCM booking and record the funds received.
- [x] Reuse existing RCM reservations, exclude legacy payments, prevent duplicate/unclear automatic retries and alert staff for manual resolution.
- [ ] Verify the new order with a real online payment and matching RCM booking/payment; no live charge has been authorised for this test.

## Card synchronization and refund-on-RCM-failure — 14 December 2026
- [x] Include verified Windcave card settlements in the same persistently claimed RCM booking/payment flow as Klarna.
- [x] Refund and cancel when post-payment RCM booking creation fails; preserve uncertain provider outcomes for review without duplicate refunds.
- [x] Verify focused tests and deploy both payment paths (35 focused tests passed; simulated checkout distinguishes pending/completed/review; live endpoints reject invalid notices).
- [ ] Live card/Klarna payment and refund verification — awaits authorised real transactions.

## RCM booking before checkout — 14 December 2026
- [x] Record the owner's revised order and inspect the current website booking/payment paths and available cancellation evidence.
- [ ] Verify website-key cancellation capability and the current RCM cancellation request/response contract — live authorised test failed: bookingtype 2 created quotation/request 18317 (no vehicle allocated or payment), website `cancelbooking` returned "Reservation not found" with Test Booking reason 11, and the agent route returned HTTP 401. Needs RCM's website-request cancellation process and any required agent credentials.
- [ ] Manually cancel/remove RCM test quotation 18317 (API TEST / DO NOT RENT, West Auckland, 20–21 January 2027) — waiting for staff action in RCM; API cancellation was refused.
- [x] Agree abandoned-checkout expiry — owner requires immediate cancellation within five minutes for abandoned unpaid bookings.
- [ ] Implement five-minute abandoned-payment cancellation with provider verification and protection for paid/in-progress payments — held until RCM cancellation capability is verified.
- [ ] Switch creation before checkout, preserve in-flight records, gate confirmation on verified payment, post payment to the same RCM reservation and cancel only after definite payment failure — held until cancellation capability is verified.
- [ ] Exercise booking creation, payment success/failure and verified RCM cancellation end-to-end — needs the verified contract and authorised test transactions.

## Faster vehicle search — 17 December 2026
- [x] Search replies after one RCM availability check (about 1–4 seconds, was up to 12); next available dates load afterwards on each unavailable card.
- [x] Bookings unchanged: our system and RCM are both written when the customer's payment is verified.

## Back to RCM for new bookings (17 Dec 2026)
- [x] Website: search, booking and card payment through RCM (validated rcm-checkout path); tested to the Windcave payment page
- [x] Phone assistant (Sarah): new quotes and payment links through RCM again; emailed quote links can be paid online
- [x] Brokers (ECR, Zuzuche): our rates, RCM availability, booking created in RCM with our rate
- [ ] Staff: delete RCM test quotation 18341 (Test DoNotAction) and earlier test 18317
- [ ] Not restored: Klarna on the RCM checkout for customers who are not signed in

## Competitor rates (Phase 2) — 18 December 2026
- [x] Tables, daily schedule and price-reading/recommendation rules (9 tests pass); owner confirmed 5% under the typical price.
- [x] Price collector deployed; live daily collection found 140 compact-SUV prices across 18 dated searches. Unauthorized callers rejected.
- [x] Competitor rates screen in System setup: rule save, minimum guardrails, source links, selected rate apply, and older-price lock exercised with simulated staff data; 23 pricing tests pass. No live rates changed.
- [x] Extended to all cars at West Auckland, Auckland Airport, Hamilton, Christchurch Central and Christchurch Airport (52 tracked vehicle/location pairs); separate location and vehicle pickers; daily check spread over short early-morning batches. Screen exercised with simulated staff data.
- [ ] First full collection for the new locations completes with the next early-morning run (19 Dec NZ time).

## Vehicle costs — 1 January 2027
- [x] Connected accounts@jamesblond.co.nz and changed all invoice picker reads to its verified Paid folder; Microsoft lists this folder at mailbox level. Live folder, 25-message list and attachment reads pass; seven cost/routing tests pass; invalid-session function call denied. Real signed-in picker saving remains untested.
- [x] Vehicle costs section: rego, invoice date, invoice total, supplier/repairer, summary of work, attached invoice or saved email; all staff see all costs (owner's choice), administrators delete.
- [x] Outlook connected; administrators pick incoming attachments from the connected inbox and review before saving; duplicate Outlook attachment index added.
- [x] All active staff can view every cost and attached invoice; Outlook inbox limited to administrators so unrelated mail is not exposed.
- [x] Cost rules (5 tests), desktop/mobile screen, uploads, totals, date filters and Outlook picker exercised with simulated data; live Outlook list/attachment reads and anonymous denial checked. Real signed-in saving not checked: user-managed sign-in unavailable here.

## Automatic invoice reading — 2 January 2027
- [x] Choosing a PDF or photo invoice in Vehicle costs (upload or Outlook Paid folder) fills rego, date, total, supplier, invoice number and work done for staff to check; nothing saves until Save. Staff's own typing is kept, several regos are offered as choices, a replaced invoice takes its read values with it. 10 rule tests and the screen check pass with simulated data; the reader returned correct details for a sample PDF; unsigned callers are refused.
- [ ] Read a real invoice while signed in as staff — needs a staff sign-in, unavailable here.
- [ ] Run Nov 2023–Dec 2026 Paid-folder import — owner approved; requires a signed-in company administrator to start/continue the private importer.

## Bulk invoice import — 2 January 2027
- [x] Confirm 3,208 Paid-folder emails in the requested NZ received-date range.
- [x] Add resumable administrator-run import, duplicate checks, private original attachments and review queue for unassignable invoices.
- [x] Show all-time and date-filtered totals beside existing per-vehicle totals.
- [ ] Complete live bulk import and reconcile totals — needs administrator sign-in in the booking system.
