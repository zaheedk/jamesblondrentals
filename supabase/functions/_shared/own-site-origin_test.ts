import { assertEquals } from "jsr:@std/assert@1";
import { ownSiteUrl } from "./own-site-origin.ts";
import { allowedStaffCardReturnOrigin } from "./booking-card-policy.ts";
import { bookingPayload, minimumPayment } from "./rcm-checkout-policy.ts";

const ok = (v: string) => ownSiteUrl(new URL(v));
Deno.test("returns go only to our own site", () => {
  for (const v of ["https://www.jamesblond.co.nz/portal", "https://jamesblond.co.nz/x", "https://jamesblondrentals.lovable.app/x", "https://id-preview--bbabef89-1715-4237-a293-328432b251f5.lovable.app/x", "https://bbabef89-1715-4237-a293-328432b251f5.lovableproject.com/x", "http://localhost:8080/x"]) assertEquals(ok(v), true, v);
  for (const v of ["https://evil.lovable.app/x", "https://someone-else.lovableproject.com/x", "https://www.jamesblond.co.nz:8443/x", "https://jamesblondrentals.lovable.app:444/x", "http://www.jamesblond.co.nz/x", "https://user@www.jamesblond.co.nz/x", "https://jamesblond.co.nz.evil.com/x"]) assertEquals(ok(v), false, v);
});
Deno.test("staff card link origin follows the same rule", () => {
  assertEquals(allowedStaffCardReturnOrigin("https://www.jamesblond.co.nz"), true);
  assertEquals(allowedStaffCardReturnOrigin("https://evil.lovable.app"), false);
  assertEquals(allowedStaffCardReturnOrigin("https://www.jamesblond.co.nz:8443"), false);
});
Deno.test("booking keeps only known fields", () => {
  const out = bookingPayload({ vehiclecategoryid: 5, bookingtype: 2, agentcode: "X", relocationspecialid: 9, dailyrate: 1, customer: { email: "a@b.nz", firstname: "A", isvip: true } })!;
  assertEquals(out, { vehiclecategoryid: 5, bookingtype: 2, customer: { email: "a@b.nz", firstname: "A" } });
  assertEquals(bookingPayload({ apikey: "x", customer: { email: "a@b.nz" } }), null);
});
Deno.test("online payment is at least the deposit or the amount owing", () => {
  const info = (b: Record<string, unknown>, bond = 0) => ({ bookinginfo: [b], extrafees: bond ? [{ isbondfee: true, fees: bond }] : [] });
  assertEquals(minimumPayment(info({ totalcost: "400.00", payment: 0 }, 150)), 50);
  assertEquals(minimumPayment(info({ totalcost: 185, payment: 0 }, 150)), 35);
  assertEquals(minimumPayment(info({ totalcost: 400, payment: 380 })), 20);
  assertEquals(minimumPayment(info({ totalcost: 400, payment: 400 })), 50);
  assertEquals(minimumPayment(info({})), null);
  assertEquals(minimumPayment({}), null);
});
