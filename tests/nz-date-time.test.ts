import { expect, test } from "bun:test";
import { dayDifference, isoToNzDateTimeLocal, nzDateKey, nzDateTimeToIso, shiftDateKey } from "../src/lib/nz-date-time";

test("NZ summer admin booking times convert to the correct UTC instant", () => {
  expect(nzDateTimeToIso("2026-12-06T10:00")).toBe("2026-12-05T21:00:00.000Z");
  expect(nzDateKey("2026-12-05T21:00:00.000Z")).toBe("2026-12-06");
});

test("NZ winter admin booking times use the +12 offset", () => {
  expect(nzDateTimeToIso("2027-06-06T10:00")).toBe("2027-06-05T22:00:00.000Z");
});

test("date navigation and planner day positions cross month boundaries", () => {
  expect(shiftDateKey("2026-12-28", 14)).toBe("2027-01-11");
  expect(dayDifference("2026-12-06", "2026-12-01")).toBe(5);
});

test("UTC instants round-trip to NZ calendar inputs", () => {
  const iso = "2027-01-15T03:30:00.000Z";
  const local = isoToNzDateTimeLocal(iso);
  expect(local).toBe("2027-01-15T16:30");
  expect(nzDateTimeToIso(local)).toBe(iso);
});
