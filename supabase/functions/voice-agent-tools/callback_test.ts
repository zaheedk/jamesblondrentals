import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { callbackSchema } from "./booking-policy.ts";
import { resolveLocation } from "./availability.ts";

const ok = (phone: string) => callbackSchema.safeParse({ name: "Darren", phone, topic: "x" }).success;

Deno.test("placeholder callback numbers are rejected", () => {
  assertEquals(ok("0210000000"), false);
  assertEquals(ok("0000000"), false);
});

Deno.test("real callback numbers are accepted", () => {
  assertEquals(ok("0221085212"), true);
  assertEquals(ok("+64 21 023 4567"), true);
});

Deno.test("West Auckland suburbs resolve to the West Auckland branch", () => {
  const locs = [{ id: 1, location: "West Auckland" }, { id: 16, location: "Christchurch" }] as any;
  for (const q of ["Kelston", "Glen Eden", "New Lynn", "Henderson"]) assertEquals(resolveLocation(locs, q)?.id, 1);
});
