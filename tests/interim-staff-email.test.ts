import { expect, test } from "bun:test";
import { notifyStaff } from "../supabase/functions/interim-bookings/staff-email";

test("booking-created staff emails and their retries stay disabled", async () => {
  expect(await notifyStaff()).toBe("disabled");
  expect(await notifyStaff()).toBe("disabled");
});
