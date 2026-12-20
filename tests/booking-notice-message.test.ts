import { expect, test } from "bun:test";
import { bookingNoticeMessage } from "../src/lib/booking-notice-message";

test("explains a one-day notice refusal and offers same-day phone help", () => {
  expect(bookingNoticeMessage(new Error("Location does not accept bookings less than 1 days from today")))
    .toBe("This branch requires at least 1 day's notice for online bookings. Choose a later pickup time or call 0800 525 663 for same-day hire.");
});

test("uses the actual notice period rather than assuming one day", () => {
  expect(bookingNoticeMessage("RCM replied with an error: Location does not accept bookings less than 3 days from today"))
    .toBe("This branch requires at least 3 days' notice for online bookings. Choose a later pickup time or call 0800 525 663 for same-day hire.");
});

test("does not mislabel empty stock or a connection failure as a notice rule", () => {
  for (const reason of [undefined, "Fully booked", "RCM did not list category Premium SUV", "HTTP 520", "Location does not accept bookings less than 0 days from today"])
    expect(bookingNoticeMessage(reason)).toBeUndefined();
});