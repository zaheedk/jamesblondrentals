import { assertEquals } from "jsr:@std/assert@1";
import { matchCandidates } from "./booking-lookup.ts";
import { resolveLocation } from "./availability.ts";

const rows = [
  { reservation_reference: "A", customer_phone: "+64211380106", pickup_date: "2026-12-01" },
  { reservation_reference: "B", customer_phone: "0211380106", pickup_date: "2026-12-08" },
  { reservation_reference: "C", customer_phone: "0220000001", pickup_date: "2026-12-01" },
];

Deno.test("find booking matches phone in any NZ format and narrows by pickup date", () => {
  assertEquals(matchCandidates(rows, "021 138 0106").map((r) => r.reservation_reference), ["A", "B"]);
  assertEquals(matchCandidates(rows, "0211380106", "2026-12-08").map((r) => r.reservation_reference), ["B"]);
  assertEquals(matchCandidates(rows, "0279999999"), []);
});

const locs = [1, 7, 11, 16, 19].map((id) => ({ id, location: `Branch ${id}` }));
Deno.test("suburb and bracketed branch names resolve to the nearest branch", () => {
  assertEquals(resolveLocation(locs, "West Auckland (Henderson)")?.id, 1);
  assertEquals(resolveLocation(locs, "South Auckland")?.id, 7);
  assertEquals(resolveLocation(locs, "Upper Hutt")?.id, 11);
  assertEquals(resolveLocation(locs, "Mt. Wellington branch")?.id, 19);
});
