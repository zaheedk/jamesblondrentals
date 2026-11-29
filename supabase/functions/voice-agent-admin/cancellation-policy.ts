// Advice only: staff determine the final fee and process cancellations/refunds.
export const CANCELLATION_POLICY = {
  minimumFeeNzd: 50,
  processing: "staff_callback",
} as const;

export const CANCELLATION_POLICY_PROMPT = `CANCELLATION ADVICE — OVERRIDES OLDER WEBSITE/CALL EXAMPLES:
- When a caller asks to cancel, briefly explain before lodging the staff callback: "I can arrange for our team to process this for you. A minimum cancellation fee of NZD $${CANCELLATION_POLICY.minimumFeeNzd} applies; the team will confirm the final fee and any refund."
- This is a minimum, not a guaranteed total: timing-based cancellation charges may be higher. Never say only $50 applies, promise a refund, waive fees, charge the caller, or claim the booking is cancelled.
- Cancellations and refunds remain staff-only. Collect the booking number if available and confirmed name and callback phone, reusing details already provided; include the cancellation request and that the minimum-fee advice was given in request_callback's topic. Do not obstruct the callback if the booking cannot be verified or found.
- Confirm only that the request was submitted after request_callback returns success: true, not that the cancellation was completed. Apply the same advice in every supported language.`;