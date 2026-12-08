# Dashboard layout and rental revenue

Each dashboard panel has a drag handle, a move menu (up, down or column) and a minimise/expand control. The layout is saved in this browser under the staff user ID; Reset layout restores the original four-column board. Pointer, touch and keyboard moves use dnd-kit. These controls change no bookings.

## Revenue source and interpretation

Staff-only `booking_dashboard_revenue_snapshots` stores dated aggregates with no customer identifiers. Browsers have read-only access for admins/moderators; anonymous and non-staff users cannot read them.

Snapshot dated **8 December 2026**, from:
- `Booking_Export_08-12-2026.xlsx`: 250 records, 157 reservation-status records; 155 have pickup dates from 8 December onward.
- `Booking_Export_1-1-25_to_31-12-2025.xlsx`: 4,411 records.
- `Booking_Export_1-1-26_to_19-9-26.xlsx`: 3,672 records.

Values use RCM **TotalRates**, the whole hire rental value grouped by pickup date, in NZD and GST-inclusive exactly as exported. No insurance, extras, bonds, payments or estimated draft prices are added. Reservation numbers are deduplicated in historical exports before aggregation; repeated header rows are ignored.

The 30-day display follows the dashboard's existing inclusive date boundary:
- Forward pickups **8 December 2026–7 January 2027**: **$89,736.75**, 136 reservations.
- Corresponding last-year pickups **8 December 2025–7 January 2026**: **$312,837.08**, 503 recorded bookings.

The comparison is **current outstanding rental value versus the recorded rental value of last year's hires**, not same-date advance booking pace. Historical export amounts may include later rate edits. No growth/decline percentage is presented.

365-day current forward value: **$112,758.75**, 155 reservations. The corresponding historical year extends beyond the supplied historical coverage ending 19 September 2026; its total and chart bar remain unavailable, not zero or an extrapolation. A complete 2026 export through 8 December is required to complete that comparison.

Snapshot figures do not update when a local unpriced draft is added or when RCM changes. The export date remains visible; refresh reloads the most recent saved snapshot rather than pretending to fetch RCM.

## Verification

Focused tests cover export values/GST preservation, missing historical coverage, branch isolation, invalid data, panel movement and saved-layout recovery. Browser layout/control checks use synthetic staff data because a real staff test session cannot be minted for the connected user-managed Supabase project.