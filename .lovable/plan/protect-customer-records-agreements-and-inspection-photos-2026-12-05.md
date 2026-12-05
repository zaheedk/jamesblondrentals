# Protect customer records, agreements and inspection photos

## Confirmed initial findings
- **Inspection photos are public:** the vehicle-photos store contains 55,014 files and allows anonymous listing. These are booking-linked inspection images, not simply public fleet marketing photos.
- **Signed agreements are public:** the signed-agreements store contains 816 files. Anyone with a file link can access a public store; its listing rule also permits any signed-in account, not only the owner or staff.
- **Payment status can be changed without permission:** the payment-update operation is callable by anonymous visitors and runs with elevated access. A harmless empty-reference test returned success with zero updates; no customer payment was changed.
- **Agreement saving has no identity check:** an unsigned-out request reaches input validation, and the handler can update a booking's signature using a supplied reservation reference with elevated access.
- Production dependency checks reported known vulnerabilities. Review actual exposure and compatible fixes rather than blindly applying breaking upgrades.

## What passed the initial checks
- Anonymous tests returned no customer/profile/booking/driver/document/payment-attempt records and no broker credentials or role records.
- Licence/document storage is private, with owner-specific access and restricted administrator access.
- Interim reservation and payment-changing operations are not executable by anonymous or ordinary signed-in accounts.
- These checks do **not** establish that every signed-in customer is isolated from other customers, nor that historical public files were never accessed.

## Protection work
1. **Close payment and agreement write gaps first.** Restrict the payment-update operation to server use, replace its browser caller with an authenticated, booking-scoped operation that verifies payment with the provider, and require verified customer ownership or authorised staff access for agreement saving. Never trust customer-supplied payment status, identity or booking data as proof.
2. **Make customer files private without breaking staff access.** Replace public inspection-photo links with short-lived authorised links throughout uploading, galleries, agreements and PDF generation, then make both inspection-photo and signed-agreement stores private. Restrict listing/download to appropriate staff and verified owners where customer access is needed. Do not grant access based solely on a guessed booking number or registration. Preserve public fleet and blog marketing images separately. Coordinate the change so existing staff workflows do not lose photos mid-rollout; assess old links and caching exposure.
3. **Review the remaining customer-facing services.** Check booking/profile changes, document review, additional drivers, emails, payment verification, exports, account creation/recovery and external-service forwarding for identity, ownership, input validation and safe responses. Review who can edit payment, ownership and document-approval fields, not just who can read records.
4. **Apply compatible dependency security fixes.** Update within supported versions where possible; separately assess any required major upgrade and test affected screens before changing it.
5. **Review passwords and device storage.** Enable leaked-password protection if available on the connected Supabase plan; review staff authentication and customer/offline photo retention on shared devices without deleting unsynced photos unexpectedly. Rotate the previously exposed RCM credentials when replacements are supplied.

## Verification
- Add tests for every changed access rule, using two separate customer accounts, an ordinary signed-in account and authorised staff.
- Confirm anonymous and unrelated users cannot list, download or sign links for another customer's files, or alter payment/signature data.
- Verify authorised staff photo upload, gallery, agreement and PDF workflows and authorised customer document access end to end.
- Use synthetic data; do not modify real bookings, view private customer photos unnecessarily or charge money during testing.
- Rerun database/dependency checks and incorporate the deeper security scan already running.

## Technical approach
- Use database migrations for grants and access policies, Storage API for store privacy, and server-side validation for elevated operations.
- Short-lived file URLs must be issued only after session and booking/staff authorisation; denial must not fall back to public URLs.
- Keep the existing interim booking service active and preserve historical records.

## Limits and dependencies
The initial review is not a complete security certification. The deeper scan is running and may identify additional work. Signed-in isolation and staff workflows require usable authorised test sessions; payment-provider and RCM verification may require functioning provider access. Historical access to public files needs available access logs to assess; no breach has been established.