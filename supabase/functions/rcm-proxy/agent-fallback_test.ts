import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { shouldTryAgentFallback } from "./agent-fallback.ts";

Deno.test("read-only availability and quote requests may fall back during an outage", () => {
  for (const method of ["step1", "step2", "step3", "bookinginfo"]) {
    assertEquals(shouldTryAgentFallback(method, 403, "application/json", '{"error":"API access is currently restricted"}'), true);
    assertEquals(shouldTryAgentFallback(method, 502, "text/html", "<html>error</html>"), true);
  }
});

Deno.test("healthy responses do not trigger the agent fallback", () => {
  assertEquals(shouldTryAgentFallback("step2", 200, "application/json", '{"status":"OK"}'), false);
});

Deno.test("booking, payment and other writes never fall back", () => {
  for (const method of ["booking", "createdpspayment", "confirmpayment", "editbooking", "cancelbooking", "updatecustomer"]) {
    assertEquals(shouldTryAgentFallback(method, 403, "application/json", '{"error":"API access is currently restricted"}'), false);
    assertEquals(shouldTryAgentFallback(method, 504, "text/html", "<html>timeout</html>"), false);
  }
});
