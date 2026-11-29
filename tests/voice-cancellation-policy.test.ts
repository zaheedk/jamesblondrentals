import { expect, test } from "bun:test";
import { CANCELLATION_POLICY } from "../supabase/functions/voice-agent-admin/cancellation-policy.ts";

test("cancellation advice uses the user-confirmed $50 minimum", () => {
  expect(CANCELLATION_POLICY.minimumFeeNzd).toBe(50);
});

test("cancellations still require a staff callback", () => {
  expect(CANCELLATION_POLICY.processing).toBe("staff_callback");
});