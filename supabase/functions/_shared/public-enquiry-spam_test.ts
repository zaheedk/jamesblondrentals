import { assertEquals } from "jsr:@std/assert@1";
import { looksLikeSpam } from "./public-enquiry-policy.ts";
const b = (phone: string) => ({ details: { phone } });
Deno.test("bot phone without NZ or + prefix is spam", () => assertEquals(looksLikeSpam(b("4513911003"), 30), true));
Deno.test("NZ mobile and landline are accepted", () => { assertEquals(looksLikeSpam(b("021 123 4567"), 30), false); assertEquals(looksLikeSpam(b("09 818 1234"), 30), false); assertEquals(looksLikeSpam(b("+64 21 123 4567"), 30), false); });
Deno.test("written international number is accepted", () => assertEquals(looksLikeSpam(b("+61 412 345 678"), 30), false));
Deno.test("form submitted within 3 seconds is spam", () => assertEquals(looksLikeSpam(b("0211234567"), 1), true));
