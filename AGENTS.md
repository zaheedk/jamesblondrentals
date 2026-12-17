# Project Architecture Rules
- Existing booking edits and sheet moves share staff-only revision-checked maintenance and both allocation locks; sync live holds, preserve charges and signed snapshots, never imply an RCM update.
- Booking setup keeps private operational settings beside the shared location/category directories; atomic staff-only saves prevent partial records, and IANA time zones replace fixed GMT offsets to handle daylight saving.
- The booking management workspace extends the existing vehicle register through private detail records and atomic staff-authorised saves; live RCM/interim allocation stays separate until an explicit cutover, preventing admin edits from silently changing bookable stock.
- Customer-file access uses private Storage policies and short-lived signed links; only office staff or the verified owner of the exact booking may read them, preventing booking-number and public-link exposure.
- Elevated customer operations share server-side identity/ownership checks; generic email relays require office/service authority and public enquiries use bounded fields and fixed destinations, preventing impersonation.
- Browser booking writes cannot set payment or signature state; server payment verification binds saved intent/order/amount/currency and leaves settled records unchanged, preventing forged confirmations.
- Personal query caches clear on identity changes; new offline inspection photos stay scoped to their uploader and unowned legacy items are preserved without assuming ownership, preventing cross-account previews.
- Website cards use Windcave (verified server-side); Airwallex only for Klarna.
- Airwallex method checks treat transaction_currencies "*" as all currencies.
- Account activation senders must verify a persisted actual booking and same-email auth activation server-side; quote collection never triggers invitations, and auth lookup is paginated because existing accounts can be beyond the first page.
- PaymentOptions delegates presentation and consent to CheckoutChoices while retaining existing payment handlers; pickup bonds stay outside its rental fee list and unpaid checkout must never display a fabricated payment.
- InsuranceOptions uses card ticks and an accordion; hide tiers without a name, cover text or price because RCM returns blank placeholders.
- New phone bookings use the interim fleet search/reservation and JB-scoped Airwallex verification through the existing branded checkout; durable request claims prevent duplicate writes, existing RCM booking tools remain unchanged, and live payment plus accepted-reservation reads gate confirmation. Never automatically retry booking writes after ambiguous timeouts.
- Confirmed email-only corrections reuse the saved phone quote request and identical other details, with recipient-scoped send idempotency; customer records in RCM are not edited by this resend path, preventing duplicate quotes and false record-update claims.

- Voice-agent webhooks use persisted ElevenLabs tool IDs with api_schema.request_headers, preserve tool failures for the model, and confirm callback success only from the tool response; this prevents silent authentication failures becoming invented answers.
- Voice availability matching filters by the booking system's vehicle category type id plus normalised size words (tonnage, seats), not raw text matching; category names like "2 Ton Box" never contain caller words like "truck".
- Voice availability normalises caller dates server-side to the next upcoming occurrence (NZ time) and reports any correction; the model often fills in a past year when callers omit it.
- Voice website knowledge uses dated, source-linked public-page snapshots with error/private pages excluded; agent updates preserve knowledge attachments and retrieval settings, while live tools remain authoritative for availability and date-specific prices.
- Historical call training contributes anonymised intent patterns and synthetic scenarios only, never raw audio/transcripts or customer identifiers in agent knowledge; historic staff actions cannot grant transfer, purchasing, payment or booking-edit authority because recordings are evidence, not policy.
- Voice-agent language switching only works when the language_detection built-in tool is enabled and called with the ISO code (hi, zh, ta, ko, fil), never the language name, and is called only after the caller agrees (or asks), silently before any reply in the new language because the default English voice otherwise answers first; Hindi and Chinese presets use native library voices (Niraj, Jason Chen) on eleven_multilingual_v2, and the prompt pins masculine first-person Hindi wording because those voices are male.

- Broker demo defaults to an in-memory rehearsal API; live calls use a fixed server signing relay, store no secrets and need confirmation; live updates stay off.

- Truck-hire hubs and city pages reuse TruckHireLocations for collection addresses and city links; this keeps nearby-search content consistent without changing live RCM search or inventing additional branches.

- Hamilton's hub reuses SearchForm and search-location-default for local branch defaults without changing other forms' saved locations or live quoting.
- Website one-way: `return` URL param → `dropoff_branch`; fee charged online, drop-off sent to RCM.
- Wellington aliases preserve queries and use Vercel 301s to existing canonicals, avoiding duplicate pages.
- Auckland and Wellington car/van/airport heads share static SEO metadata; Wellington pages pass local search defaults without writing cookies to preserve other forms' preferences.

- Vehicle search display uses shared availability and ordering helpers; the originating search page travels in the URL so Wellington van intent survives navigation without changing RCM pricing or availability.

- Customer portal booking cards must use the `vehicleimage` and `urlpathfordocuments` returned by RCM `bookinginfo`, never infer vehicle photos from names; this keeps displayed vehicles aligned with live booking data.
- Portal profile saves push to all open RCM bookings, while additional drivers are retained in the customer's reusable list and assigned/synced only to a selected booking through `booking_additional_drivers`; closed/returned bookings remain read-only because RCM rejects edits to them.
- Portal saved cards go through RCM's Windcave (rcm-save-card: createdpspayment $0 transactiontype Validate, then confirmpayment transtype Auth with the rebilling token on every open booking) so staff can charge them inside RCM; Airwallex tokens are unusable in RCM.
- Broker routing uses authenticated api_backend at the shared endpoint; new keys use server-only env references, preserving legacy keys. Provider templates never expose another broker's identity. RCM forwarding retains broker-specific credentials and the trailing slash.
- api.jamesblond.co.nz/agent/* is proxied to the agent-api edge function by the Vercel Edge Function `api/agent-proxy.js (reached via vercel.json rewrite /agent/:path* — catch-all filenames failed on dotted paths like v3.2)`, not by vercel.json — Vercel's Vite preset ignores vercel.json external rewrites on this project (SPA fallback wins), so external proxying must live in a function.
- Quote reminders run daily via pg_cron calling send-quote-reminders with a vault-stored token; quote_reminder_log claims each (quote, kind) before sending so reminders are never duplicated.
- Quote reminder opens/clicks are tracked by the public quote-reminder-track function keyed on the quote_reminder_log row id (pixel + redirect to /complete-booking); keeps tracking in our DB without depending on Resend webhooks.
- Pickup activation texts use TNZ REST with a server-only Auth Token and TNZ-assigned NZ short code; store its MessageID in the existing per-booking channel log so switching providers preserves deduplication.
- Pickup reminders resolve account destinations server-side and reuse one generated recovery link across email/SMS for never-signed-in users; activated users receive the login URL so reminders never reset their credentials. Activation links are built as www.jamesblond.co.nz/reset-password?token_hash=...&type=recovery (verified via verifyOtp on the reset page) so customers never see the auth provider domain.
- Admin Tools sends sample pickup texts through the existing authenticated reminder function, never directly to TNZ from the browser; this preserves server-side credentials and admin checks.
- Password recovery retains the recovery session, verifies the user after password saving, and opens the portal profile directly; avoid hash-only checks because the auth client consumes recovery URLs during initialization.
- Admin pickup reminder logs read the existing admin-only log with pagination and check TNZ delivery through the authenticated reminder function; never label provider acceptance as confirmed delivery or display activation tokens.
- Voice availability quotes include the published per-kilometre charge for commercial vehicles (unlimited kms for cars/minibuses) from a price-guide lookup keyed by category type and name; the bond is described only when the caller asks about further charges, never with a figure.
- Voice booking-system calls retry transient 5xx/network failures briefly and cache branches; a final failure has the model retry once then offer a callback, since edge blips (520) otherwise end quotes.
- Voice front-desk tools verify callers server-side on every call (booking number + surname + phone on the booking) and only send links to the booking's own email; existing-booking changes become verified staff change requests with a live availability check because our booking API cannot edit bookings.

- RCM proxy signs server-side, permits public search and verified owner/admin reads, and denies generic writes; restoration uses dedicated validated operations, never reopening the relay.
- RCM quote access uses hashed expiring fragment credentials, live email scope and a summary whitelist; bare references only request fixed-recipient emails. Financial writes await verified provider contracts.
- Browser RCM writes go only through rcm-checkout; rcm-proxy stays read-only.
- Competitor rate intelligence lives separately from bookings: scheduled competitor-rates claims dated public NZD comparison searches, and rate staff apply selected recommendations through the existing revision-checked, location-scoped rate grid save; no collector writes live rates, so failures cannot change customer prices or RCM operations.
