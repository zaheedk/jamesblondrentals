# Restore secure RCM quote checkout

## Confirmed issue
Legacy RCM links sent to `/complete-booking` require a signed-in owner and a local booking record. The deployed service returns 401 for guest lookup and 403 for the old payment-session calls. The current interim booking flow remains separate and must not be switched off to fix this.

The reservation-sheet driver-loss issue has been fixed separately: dragging now sends the full permitted draft details. All 31 regression tests and the synthetic drag/reopen check passed; real staff-session verification was unavailable.

## What to change
1. Add a dedicated secure quote-access flow. New quote emails and reminders carry an expiring, booking-scoped random link. Existing bare-reference links ask for verification sent only to the email saved on the actual RCM booking; a reference or surname alone never reveals customer details.
2. Restore card-payment initiation through a dedicated server operation. Read the saved RCM booking, validate its status and outstanding rental amount, and offer the existing $50 deposit or full balance without charging the pickup bond.
3. Save the payment attempt before redirecting. Verify the provider result server-side against that booking, amount, currency and saved attempt before recording payment in RCM or showing confirmation. Make recording idempotent; ambiguous writes are reconciled, not automatically retried.
4. Update Complete Booking and payment return screens to use these narrow operations while keeping the familiar appearance. Update all legacy RCM email, reminder and phone-link senders to use the same secure access process.
5. Preserve both booking services. Inventory the normal RCM new-booking calls and provide a dedicated validated booking operation before any future RCM cutover; do not enable it or change the current service setting in this work.

## Technical safeguards
- Keep the generic RCM proxy read-only and retain current owner/staff access checks for customer records and files.
- Store hashed link credentials and payment-attempt state privately; no raw card details, server keys or rebilling tokens reach the browser.
- Reuse existing server-side RCM signing and payment verification where appropriate; verify the provider's supported transaction-query and reconciliation contract before implementing financial writes.
- Apply staff/booking-scoped access rules, bounded requests and rate limits to verification and payment operations.

## Verification
- Test expired, altered and wrong-booking links; enumeration and unauthorised requests; amount tampering; settled bookings; deposit/full-balance calculations; duplicate callbacks and ambiguous provider responses.
- Check guest link → verified quote → payment initiation → verified provider result → RCM readback → customer confirmation on desktop and phone.
- Use an explicitly authorised test booking and payment for the live payment check. If RCM is unavailable or no payment authorisation is provided, report that check as blocked rather than claim checkout is restored.

## Outside this change
GL Posting remains deferred. The rate-structure request is still pending: its interrupted migration did not execute, and no rate values were changed. Live RCM cutover, unrelated security findings and changes to the interim booking flow are excluded.