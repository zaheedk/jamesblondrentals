# Independent booking system — verified RCM requirements

Reviewed 7 December 2026. This is a source-backed implementation specification, not a claim that the complete RCM knowledge base has been read or that the full replacement is ready.

## Scope and non-negotiable safeguards
- All locations are online locations: one location record and one rules form, no separate web directory or web enablement flag.
- Preserve the current RCM and interim services, their reservations, payments and historical document links. New setup does not activate a new booking engine.
- Configuration changes must never silently reprice bookings or move allocations.
- Public RCM documentation describes product capabilities, not James Blond's prices, opening hours, contractual terms or approval policies.
- No raw card details; gateway tokens and verified provider payment state only.

## Requirements matrix

| Area | Verified behaviour / required data | Implementation status |
|---|---|---|
| Locations | Address/contact, region/country, timezone/currency, document overrides, parent/shared-stock locations, pickup/return permissions, flights, notice/quote validity, office hours, dated closures, turnaround, after-hours charges | Unified staff forms and persistence implemented; actual branch settings await export. New rules are not live booking restrictions yet. |
| Category types | High-level grouping, rate basis, ordering, tolling metadata | Staff directory implemented. 24-hour vs calendar-day vs per-night stored separately; per-night interpretation requires policy approval before quoting. |
| Selling categories | Type, renting status, description, ordering, minimum age, adult/child/luggage capacity, image reference, emissions | Staff directory implemented; data awaits export. |
| Fleet | Identity, make/model/type, ownership/location, specifications, fleet dates, compliance, RUC/service intervals, finance, incident history and maintenance blocks | Basic register/details/compliance implemented; directories, history, costs and automated maintenance constraints remain. |
| Company | Legal/contact/document details and default terms | Staff-only company form and supplied details implemented; document inheritance/templates remain. |
| Pricing | Location seasons with default fallback, complete non-overlapping duration bands, category/location/season prices, hourly/part-day/weekend options | Staff-only seasons, day bands and daily rates implemented in isolated System Setup; actual rates, hourly/part-day/weekend/agency pricing and shadow quote engine remain. |
| Fees and insurance | Fixed/daily/percentage rules, caps, tax and revenue classification, age/category/location eligibility, excess amounts, default preference | Isolated extra-fee and free-km rule catalogue implemented; insurance/excess rules, application engine and actual settings remain. Separate physical extra inventory already exists. |
| Reservations | Quotes, allocated/unallocated reservations, drivers, customer/company details, payments, non-revenue/maintenance bookings | Independent unpriced draft desk, enquiry/update, allocation, sheet and audit implemented; see reservations-stages.md. Priced booking, full drivers, payments and counter lifecycle remain. Existing live booking/planner retained. |
| Availability | Occupancy overlap, turnaround and staffing calendars, directional transfer times, shared stock, maintenance, locked allocations, contingency | Existing allocation retained; new shadow availability and conflict reports remain. |
| Counter operations | Reserved → Hired → Returned → Closed, odometer/fuel/condition/signing, zero-balance closure | New guarded lifecycle remains. |
| Payments | Receipts/refunds, bond vs rental, cancellation balances and reconciled accounting | Existing verified Airwallex flow retained; new ledger and bond/refund workflows require capability and policy verification. |
| Agreements | Scoped/default templates, versioned terms, exact issued/signed document, signatory evidence | Existing secure agreements retained; independent template/versioning workflow remains. |
| Security/reporting | Server permissions and audit, overdue/activity/availability/due-to-close/receipts/utilisation/revenue reporting | Staff-only setup protected; booking-specific audit and reconciled reports remain. |

## Build order and cutover gates
1. Unified locations, category types and categories; import reviewed actual data.
2. Company, make/model/fuel directories, inventory and maintenance records.
3. Duration bands, seasons and rate schedules; compare shadow quotes with existing quotes across GST, peak windows and daylight-saving boundaries.
4. Fee/insurance rules, routes/transfer times, staffing calendar and shadow availability.
5. Independent customer/driver/reservation lifecycle with atomic allocation and immutable quote snapshots.
6. Payment ledger, authorised receipts/refunds/bonds, counter check-out/return and financial closure.
7. Versioned documents, audit/reporting and broker integrations.
8. Reconcile all open/paid bookings, approved cutover by channel, rollback tests and operational sign-off before replacing the active service.

## Source articles actually reviewed
- [Getting Started](https://support.rentalcarmanager.com/portal/en/kb/articles/getting-started-with-rental-car-manager)
- [Locations](https://support.rentalcarmanager.com/portal/en/kb/articles/locations)
- [Online location booking rules](https://support.rentalcarmanager.com/portal/en/kb/articles/web-locations) — folded into normal locations, not duplicated
- [Location Hours](https://support.rentalcarmanager.com/portal/en/kb/articles/location-hours)
- [Category Types](https://support.rentalcarmanager.com/portal/en/kb/articles/categories-type)
- [Vehicle Categories](https://support.rentalcarmanager.com/portal/en/kb/articles/vehicle-categories)
- [Vehicle Update](https://support.rentalcarmanager.com/portal/en/kb/articles/vehicle-update)
- [Turnaround](https://support.rentalcarmanager.com/portal/en/kb/articles/turnao)
- [Seasons](https://support.rentalcarmanager.com/portal/en/kb/articles/seasons)
- [Rate Structure](https://support.rentalcarmanager.com/portal/en/kb/articles/rate-structure)
- [Rates by Season](https://support.rentalcarmanager.com/portal/en/kb/articles/rates-by-season)
- [Extra Fees](https://support.rentalcarmanager.com/portal/en/kb/articles/extra-fees)
- [Insurance Fees](https://support.rentalcarmanager.com/portal/en/kb/articles/insurance-fees)
- [Online/Agent Insurance](https://support.rentalcarmanager.com/portal/en/kb/articles/web-or-agent-insurance)
- [Adding/Updating Reservations](https://support.rentalcarmanager.com/portal/en/kb/articles/adding-and-updating-reservation)
- [Standard Procedures](https://support.rentalcarmanager.com/portal/en/kb/articles/standard-rental-car-manager-procedures)
- [Availability Engine](https://support.rentalcarmanager.com/portal/en/kb/articles/availability-engine-getting-started-guide)
- [Availability Settings](https://support.rentalcarmanager.com/portal/en/kb/articles/availability-engine-settings)
- [Security and Access](https://support.rentalcarmanager.com/portal/en/kb/articles/security-and-access-within-rcm)
- [Agreement Template](https://support.rentalcarmanager.com/portal/en/kb/articles/rental-agreement-template-15-3-2021)
- [E-signing](https://support.rentalcarmanager.com/portal/en/kb/articles/e-signing-of-rental-agreements)
- [Card Vault Deprecation](https://support.rentalcarmanager.com/portal/en/kb/articles/credit-card-vault-deprecation-faqs)
- [Hourly Rate Structure](https://support.rentalcarmanager.com/portal/en/kb/articles/hourly-rate-structure)

## Coverage limitations and open decisions
Not exhaustively reviewed: embedded videos, every screenshot, report-by-report manuals, corporate/agent price rules, detailed conflict/contingency optimisation, API contracts, financial integration, and advanced signing settings. These remain explicit research tasks before implementing those modules.

Awaiting company-authoritative exports/settings: branch contacts/hours/rules and selling category definitions; rate matrices and insurance/fee policies; cancellation/refund and bond procedures; grace/rounding and cross-season policy; locked allocation/overbooking authority; approved agreement terms and retention; ledger/accounting mappings and cutover scope.
