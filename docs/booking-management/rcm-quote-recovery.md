# RCM quote recovery status — 8 December 2026

This work concerns legacy RCM quotes at Complete Booking, not the independent reservation desk or the interim Airwallex checkout. Those live booking-service settings remain unchanged.

## Implemented
- A private server-only quote-access table stores SHA-256 hashes of random 256-bit link credentials, booking reference, recipient and seven-day expiry. No raw link credential is stored.
- Dedicated quote verification checks expiry, exact reservation and the current RCM customer's email. Its response excludes surname, email, phone, address, licence, document paths and payment tokens.
- Bare references request a link only to the actual RCM booking email. Requests accept no destination, have atomic per-reference and per-caller limits, and return a generic response without claiming an email was delivered.
- Complete Booking reads the link credential from the fragment into memory and removes it from browser history. It displays a verified summary without requiring a local account/booking row. New manual quote-follow-up emails use the same verified recipient-scoped link.
- Legacy quote payment is explicitly unavailable and directs customers to office staff. No payment, quote conversion or arbitrary RCM write was enabled.

## Verification
Eight quote/proxy policy tests pass, including changed emails, wrong references, expired credentials and response field restrictions. Deployed endpoint rejects invalid links with 403 and destination injection with 400. An invalid reference request returns the generic response without sending a customer email. Desktop and phone synthetic request/summary checks pass with no runtime errors or horizontal overflow; these do not prove a real RCM quote opens. Database linter reports no new issues; eleven earlier warnings remain outside this change.

## Blockers and remaining work
RCM read-only service check still returns HTTP 502. Current authoritative Windcave result fields, saved-attempt binding, duplicate reconciliation and paid-quote conversion documentation are not available; a published older guide download returned HTTP 503. Financial writes cannot safely be restored by assuming those contracts.

Payment initiation, persisted attempts, verification/recording, quote conversion, remaining reminder/phone secure-link senders and the future validated RCM new-booking operation remain pending. Live checkout verification needs a working RCM service plus an explicitly authorised test booking and payment. Do not mark the checkout monitoring finding fixed or switch booking services until that verification passes.