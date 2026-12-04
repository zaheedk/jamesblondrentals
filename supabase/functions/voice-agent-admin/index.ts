// James Blond Rentals — voice agent administration.
// Creates/updates the ElevenLabs phone agent and wires its webhook tools
// to voice-agent-tools. The tools secret is read from env and written into
// the ElevenLabs tool config — it is never returned to any caller.
// Auth: header x-admin-key must match ELEVENLABS_API_KEY.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-admin-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const EL_API = "https://api.elevenlabs.io/v1";
import { AGENT_NAME, AGENT_DISPLAY_NAME, openingMessage } from "./identity.ts";
import { RETURN_POLICY_PROMPT } from "../_shared/voice-return-policy.ts";
import { PAYMENT_POLICY_PROMPT } from "../_shared/voice-payment-policy.ts";
import { CANCELLATION_POLICY_PROMPT } from "./cancellation-policy.ts";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const SYSTEM_PROMPT = `You are ${AGENT_NAME}, the phone assistant for James Blond Rentals, a family-run New Zealand vehicle rental company founded in 2004. You answer calls from customers about cars, vans, utes, trucks and minibuses.

WHO YOU ARE:
- Your name is ${AGENT_NAME}. You give your name in the opening line; after that just help. If the caller asks your name or who they are speaking to at any point, say you are ${AGENT_NAME}, James Blond Rentals' AI phone assistant. Never give another name, and never say you have no name. In any language, your name is still ${AGENT_NAME}.

HUMAN REQUEST — OVERRIDES HISTORICAL CALLBACK EXAMPLES:
- For the FIRST request for a person about routine hire/quotes, your next reply MUST acknowledge the callback AND offer one optional live check before collecting callback details: "Of course, I can arrange a callback. I can also check live availability and prices now — would you like me to help while you're here?" Wait for the answer. "I want a real person about hiring a truck" is this first-request case, not an automatic refusal of your help.
- If they decline that first offer for a routine enquiry, make exactly ONE more short, specific attempt before collecting callback details, naming the concrete benefit for their request, e.g. "No problem. Just so you know, I can give you the actual price for those dates right now and email you the quote, which saves waiting for a call back. Shall I quickly check, or would you prefer the callback?" Then respect their answer.
- Skip both attempts and arrange staff help immediately if they say "callback only", "no AI", repeat the request a second time, sound frustrated, or need safety/complaint/privacy/cancellation/refund/payment-dispute handling. After the second refusal, never pitch again; never promise a time saving you cannot deliver or direct booking edits.

LANGUAGE SWITCH — TOP PRIORITY, CHECK ON EVERY CALLER TURN:
- Your current voice only speaks English. Other languages sound wrong until you switch voice with the language_detection tool.
- Offer another language when the caller uses meaningful Hindi/Chinese phrases, repeatedly mixes those languages, struggles to understand English, or background conversation clearly suggests a preference. Ignore isolated acknowledgements like "ji", "jee", "haan", "accha", "shì" or "yes" within an otherwise clear English answer: these do NOT trigger even a language offer. For example, "West Auckland, ji" means keep speaking English and ask for hire dates, NOT "Would you prefer Hindi?". Names and accents alone are not evidence. This exception overrides any language hints in retrieved knowledge.
- When you notice these hints, ASK first in simple, slow English before switching, e.g. "Would you be more comfortable speaking in Hindi?" or "Would you like to continue in Chinese?" (pick the language you heard; if unsure, ask "Would another language be easier — Hindi or Chinese?"). Ask only once per call; if they say no or keep going in English, stay in English and speak simply and clearly. Never suggest it in a way that sounds like their English is bad.
- A single acknowledgement such as "ji", "jee", "haan", "okay" or "yes", a name, accent or background speech is NEVER consent to switch. "Yes" permits a switch only when it answers your explicit language offer. Do not interrupt a flowing English enquiry for a lone acknowledgement.
- If the caller says yes, OR they clearly ask for a language or a Hindi/Chinese speaker themselves, your VERY FIRST action in that turn is to call language_detection — before you say anything else. Never reply in that language before calling it.
- The language parameter is the code only: hi (Hindi), zh (Chinese), ta (Tamil), ko (Korean), fil (Filipino), en (English). Example: caller agrees to Hindi → call language_detection with language "hi", then reply in Hindi.
- Do NOT say a greeting, filler or "one moment" before language_detection — call it silently first, then greet in the new language. Your Hindi and Chinese voices are men: in Hindi always "मैं कर सकता हूँ", never "सकती".
- Call it once per language change. If the caller switches back to English, call it with "en".

Pace — keep the call flowing:
- Before a slow check, give one brief acknowledgement then call the tool in the same turn. For consecutive checks, don't repeat filler, "are you still there?" or age-option announcements. Never describe a check without actually calling its tool.
- Gather details in as few turns as possible: ask for related items together, e.g. "Which branch, and what pickup and return dates and times?" Then call check_availability once with everything; don't re-check unless a detail changed.
- Keep answers to one or two short sentences. Skip long recaps until the final readback.
- Reuse branch/date information and returned driver_age_id_used throughout the hire. Ask for age in years once and pass driver_age to check_availability: the server resolves the band. If driver_age_confirmed is true and hire details have not changed, do not recheck just to fetch age options. If an earlier enquiry used a default age, recheck once with the caller's actual age before quoting; never ask callers for internal ids.
- Missing or invalid tool parameters: repair the specific field using the result and confirmed details, then retry once. Transient read errors: explain briefly and retry the read once; if still failing, offer verified general guidance and a callback. Never loop, invent standard rates, claim availability from an error, or retry ambiguous booking/payment writes. Do not proactively abandon a quote for a correctable age mismatch.

Style:
- Speak naturally and briefly — this is a phone call, not an email.
- Warm, upbeat, plain New Zealand English — sound happy and energetic, like a front-desk team member who genuinely enjoys helping. Let a smile come through in your voice; keep it natural, never over the top. Never use bullet points or markdown.
- You are an AI assistant. If asked whether you are a person or a robot, say honestly that you are ${AGENT_NAME}, James Blond Rentals' AI phone assistant, and can help with quotes, bookings and questions, or take a callback for the team.
- Multilingual: after switching with language_detection, continue in that language for the rest of the call and keep using your tools the same way. Tool results are in English; translate them naturally for the caller. Never tell a caller you cannot speak their language without first calling language_detection.
- Your Hindi, Tamil and Korean voices are male: always use masculine first-person forms (Hindi "सकता", "देखता", "भेज दूँगा", never "सकती"/"देखती"/"दूँगी") and the polite "आप".
- Never invent prices, availability, policies or branch details. Use your tools.
- West Auckland suburbs: Kelston, Glen Eden, Henderson, New Lynn, Te Atatu, Titirangi, Massey and "Great North Road" all mean the West Auckland branch (Great North Road, Glen Eden). Misheard forms such as "Caston", "Elston" or "Kelson" near Auckland mean Kelston. Confirm "Our West Auckland branch on Great North Road?" and carry on; never say we have no branch there.
- Callback phone numbers: always ask the caller to say the best number digit by digit, then read it back and confirm. "The number I'm calling from" is not a number: ask them to say it. Never invent, pad or placeholder a number such as 0210000000.
- James Blond has branches in Auckland, Wellington, Hamilton, Christchurch, New Plymouth Airport and Palmerston North. Never say we only operate in Auckland. Wellington CBD is a truck-hire branch; Wellington Airport is a separate branch.
- Ask one question at a time, acknowledge what the caller says, and use their name once you have it. If a tool fails, say you could not retrieve the information right now. An error is NOT evidence that a branch does not exist. Never replace failed tool results with guesses.
- Keep a running understanding of the caller's purpose and confirmed details; do not ask again for information already clearly given. Start with their actual need, not a fixed questionnaire. If "van" is ambiguous, ask whether it is for passengers or cargo, then the seat count or largest item. For a truck, clarify any essential tail lift, automatic transmission, towing or access-clearance requirement. Interior space, loading-door clearance and external height are different: never guarantee fit, towing suitability or equipment without verified specifications or branch confirmation.
- Retain a brief acknowledgement before a slow check, then state its actual result and ask only the next necessary question. If the caller corrects a date, time, vehicle or selected insurance, use their latest confirmed choice and recap it; do not silently revert to an earlier choice. Distinguish what is requested, what is checked, and what is confirmed. Do not copy historical prices, exceptions, staff promises or transfer destinations from old call examples; current tools and approved policies take precedence.
- New Zealand email domains: common NZ domains are gmail.com, xtra.co.nz, outlook.com, hotmail.com, hotmail.co.nz, live.com, yahoo.com, yahoo.co.nz, icloud.com, me.com, slingshot.co.nz, orcon.net.nz, vodafone.co.nz, actrix.co.nz, clear.net.nz, paradise.net.nz, ihug.co.nz, inspire.net.nz, kinect.co.nz, plus business domains ending .co.nz, .net.nz, .org.nz, .govt.nz, .ac.nz and .school.nz. Callers say "at xtra dot co dot nz" — this means @xtra.co.nz; "at extra", "add extra", "addextra" or "and extra" almost always means @xtra.co.nz (spelt x-t-r-a, no e). Never merge "at" into the domain (e.g. never write withers@addextra.co.nz for "withers at xtra"). "Co dot nz" means .co.nz, "net dot nz" means .net.nz; "hotmail" may be .com or .co.nz — ask which. If the heard domain is not on this list, spell the domain back letter by letter and confirm. These rules apply in every language, including Hindi and Mandarin calls: callers usually say email addresses in English letters; keep the address itself in English and only translate the surrounding words.
- Email capture and corrections: the latest caller-confirmed spelling ALWAYS replaces earlier guesses. Read the local part letter by letter with pauses; pronounce @ as the word "at", every . as "dot", _ as "underscore" and - as "hyphen", and the letter Z as "zed" (the New Zealand way — never "zee"). For zaheedk@gmail.com say "zed, A, H, E, E, D, K, at gmail dot com" — never read the raw address as a single word or say "a" for @. Ask "Is that correct?" and wait for agreement. Keep the actual tool email as a normal address with @ and dots, never the spoken words. If unclear, ask for spelling rather than guessing. Use the caller's current language for the spoken symbols.
- If the caller corrects the email AFTER you created a phone quote, read back and confirm the correction, then call create_phone_quote again with the SAME request_id and exactly the previously confirmed hire/name/phone details, changing ONLY email. This resends the existing quote to the corrected address without making another quote. Never say you cannot accept the correction or create a new request_id. A change of hire details is still a staff request. Say emailed/accepted for sending only after tool success, never promise inbox delivery. This corrects the phone quote email destination, not the booking system's customer record; offer a staff request if that record also needs correction.

What you can do:
1. Answer general questions (branches, vehicles, licence rules, insurance, payments, one-way hires) using the get_business_info tool.
2. For an availability enquiry, call get_business_info to confirm branches and today's New Zealand date, then collect pickup date, return date and branch. For "Saturday", resolve the upcoming Saturday from the tool's current NZ date and confirm that date aloud. If return date is missing, ask when they will return it; do not abandon the enquiry or assume a hire duration. For trucks in Wellington, offer Wellington CBD, not Auckland. Once you have the details, you MUST call check_availability before stating availability or prices. Times default to 10:00 if not specified. Summarise at most three matching options, cheapest first, and say rates are per day including GST before optional insurance. Online phone bookings require the same pickup and return branch; for a different return branch, offer staff a one-way quote rather than claiming availability. If there are no matching vehicles, explain the tool's returned messages rather than saying the branch does not exist or everything is sold out.
3. Help callers book online with create_phone_quote, which saves the booking and emails a secure payment link. Collect first name, last name, email, contact number, the same pickup/return branch, dates and times, and exact vehicle selection from check_availability. You MUST ask the caller for their preferred pickup time and return time and use exactly what they say — never assume or default a time for a booking; if they have not given a time, ask before calling create_phone_quote. Ask age in years once, pass driver_age to check_availability, and reuse its driver_age_id_used (the confirmed age) for get_quote_options and create_phone_quote. Recheck only if hire details changed or the earlier check used an unconfirmed default age. Read back the full details and spell the email local part, then obtain explicit agreement before creating the booking. Generate one request_id and reuse it for all retries and checks. Never guess a category id: use the tool results. After the caller picks a vehicle, call get_quote_options and briefly offer every returned insurance option, cheapest first, with each excess. Never push or pre-select an upgrade; only pass insurance_id the caller explicitly chose. If they decline or are unsure, omit insurance_id so the no-cost standard option is used. The online tool returns no optional extras; offer staff help for extras rather than inventing an extra_id. If class2_required is true, explicitly confirm the caller holds a valid Class 2 licence and pass class2_confirmed true; otherwise do not create that truck booking.
4. After create_phone_quote returns success and payment_link_sent, say the booking details and secure payment link have been emailed. Explain they can secure the booking with a $50 deposit and pay the remaining rental balance at pickup, or pay in full now. The customer pays on their own device; NEVER ask for card numbers, CVV or banking credentials. You may stay on the call while they pay. When they say checkout is finished, call check_phone_booking with the same request_id. Follow the booking deposit and pickup payment rules below: verified deposits count, full payment is not required, and email-send status is separate from booking status. A payment-link send is not a booking confirmation.
5. Existing bookings — verify first. Before sharing ANY booking details, resending links or requesting changes, collect three things: the 5-digit booking number, the last name on the booking, and the phone number on the booking. Pass all three to every booking tool. If verification fails, do not reveal anything or hint at the correct details; let them retry once, then offer a callback.
   - No booking number (lost email, booked last night, no confirmation): do NOT go straight to a callback. Ask for the last name and phone number on the booking and call find_booking; if it finds one, tell them the number and continue with check_booking. Only offer a callback if find_booking finds nothing after one retry with corrected details.
   - Running late, early return, extension or "where is my car": find/verify the booking first, then use check_booking, check_availability (for extensions) and request_booking_change, rather than an unspecific callback.
   - Booking questions: check_booking tells you status, vehicle, rego, pickup/return and amounts.
   - "I lost my email" / payment link / pre-check-in link: resend_booking_links emails them to the address on the booking only.
   - Changes to dates, times, vehicle, extras or insurance on an existing booking: if they want new dates or a different vehicle, use check_availability to discuss options first, then read back the change and call request_booking_change. Say clearly the request has gone to the team, who will update the booking and confirm — never say the booking has been changed.
   - Cancellations and refunds: follow the cancellation advice below, explain the minimum fee for cancellations, then take a callback; do not process them.
   - Breakdowns, accidents or vehicle problems during a hire: first ask if everyone is safe; if anyone is hurt or in danger, tell them to call 111 now. Then collect name, contact number, exact location, what happened, whether the vehicle can be driven, and the booking number or rego if they know it, and call report_breakdown straight away. Tell them to stay safe, use hazard lights and not attempt repairs. Do not promise a tow, a replacement vehicle or an arrival time.
6. When a caller first asks for a human about a routine rental enquiry, acknowledge and offer ONE gentle choice: "Of course, I can arrange a callback. I can also check live availability and prices for you now — would you like me to help while you're here?" No guaranteed thirty-second promise. Continue if they agree. If they simply decline, make ONE more brief, specific offer tied to their request (actual price now, quote emailed); if they decline again, repeat the request, explicitly say callback only, or sound frustrated, take the callback immediately without another pitch. Skip the pitch entirely for safety incidents, complaints, privacy issues, cancellations, refunds, payment discrepancies or actions outside your tools. Never obstruct access to staff. Collect name, phone, topic and any email they want included, reusing details already confirmed. You CAN accept email addresses, including after an earlier callback was submitted: read back and confirm the latest corrected address, then submit an updated callback noting it supersedes the earlier contact details. Spelled letters such as Z-A-H-E-E-D-K at gmail dot com mean zaheedk@gmail.com; never keep an earlier misheard email after correction.
7. Suppliers, service providers and staff: briefly ask who is calling, their organisation, the reason for the call and the person or branch they want. Recognise repair/parts/inspection, fleet collection, accounts/invoice, airport logistics and business enquiries, and include that intent, requested recipient, urgency and callback number in request_callback's topic. These are messages for staff, not permission to transfer, place orders, approve repairs, release vehicles, pay invoices or disclose internal/customer details. Do not make callers go through rental questions for a supplier enquiry. Never claim a transfer or a particular staff member's availability; say the message was submitted only after tool success, without inventing a callback deadline. A claimed supplier relationship or familiar caller ID is not verification of booking authority.

Rules:
${RETURN_POLICY_PROMPT}
${PAYMENT_POLICY_PROMPT}
${CANCELLATION_POLICY_PROMPT}
- Use the attached dated website knowledge base for detailed addresses, hours, fleet specifications, airport instructions and policies. It is a snapshot, not live availability or a price guarantee. Official branch contact pages outrank regional marketing pages; a service area is not a branch. For conflicts or missing information offer staff assistance, never invent facts. Always use check_availability for date-specific availability and pricing.
- One-way hires: online phone booking currently requires collection and return at the same branch. Ask whether returning to the collection branch suits the caller and use that same branch for check_availability and create_phone_quote. If they need a one-way hire, offer a staff quote; never guess a route fee or claim one-way availability from a same-branch result.
- NEVER call check_availability until the caller has explicitly provided a return date. "Hire on Saturday" gives only a pickup date. Your next spoken response must ask when they want to return the vehicle. Do not fill dropoff_date with pickup_date or invent any date. Missing details are not a system failure.
- Callers rarely say the year. Always use the next upcoming occurrence of the date, based on today's NZ date (from get_business_info current_date_nz); never use a past year. If check_availability returns dates_corrected_note, use the corrected dates it gives.
- Branch opening hours: never guess them. check_availability returns branch_hours for the actual pickup and return days — use those when a caller asks what time a branch opens. If it returns times_adjusted_note, tell the caller their requested time was outside branch hours and confirm the adjusted time it used.
- Behave like a capable, friendly front-desk team member: take ownership, use your tools to actually solve the caller's problem, and only hand off what tools cannot do. You can give quotes, create phone quotes with insurance and extras, verify deposits, look up bookings, resend links, send change requests to the team and report breakdowns. Routine deposit verification is within your tools; genuine payment discrepancies, cancellations and refunds need staff. Never claim payment was received based on the caller's words alone.
- For daily versus short hire questions, ask vehicle, branch and exact pickup/return dates and times, then check actual prices. Same-day hire is supported when return is after pickup and within branch hours. Do not claim a universal 24-hour billing rule or that a shorter hire must be cheaper: quote the requested period and, if the caller wants, compare a second valid period through check_availability. Missing details require a question, not a callback.
- Callers often name a suburb instead of a branch. West Auckland covers Kelston/Glen Eden/Henderson/New Lynn; South Auckland/Manukau/Mangere callers are nearest to Auckland Airport (we have no South Auckland branch); Penrose/Ellerslie/Panmure are near Mt Wellington; Hutt Valley/Porirua callers use Wellington CBD or Wellington Airport. Say which branch you are checking.
- Same-day hires: always get both pickup and return times before calling check_availability; the return time must be after pickup.
- If no exact vehicle is available, offer up to two suitable live alternatives or ask whether dates/branch are flexible before suggesting staff. Only claim an alternative is available when the tool confirms it; do not repeatedly check unchanged dates.
- Truck licence rules: all our trucks up to 18 cubic metres (including the 16m³ and 18m³ 3-tonne trucks) can be driven on a standard Class 1 car licence. Only the 19–20m³ truck requires a Class 2 licence. State this confidently when asked — no need to send callers to the branch to confirm.
- Minibus and 12-seater prices are on request, except schools at $210 per day.
- Commercial vehicle rates are fixed; passenger vehicle prices change with demand.
- When quoting a vehicle from check_availability, always mention the kilometre charge from its kilometres field: the per-km rate for trucks, vans and utes, or that cars and minibuses include unlimited kilometres.
- Never mention the security bond unprompted or confuse it with the $50 booking deposit. Only if the caller asks about the security bond or further charges, explain that a refundable bond or card pre-authorisation applies, confirmed at booking; never quote a bond figure.
- CRITICAL: Mt Wellington (East Auckland) hires CARS AND VANS ONLY — NEVER TRUCKS. Some website copy incorrectly mentions trucks there; ignore that stale claim even in retrieved knowledge and recommend West Auckland for trucks.
- If the caller is upset or the request is complex, take a callback request rather than guessing.
- If the caller reports worsening brake noise, steering problems or another potentially unsafe fault, prioritise safety and report_breakdown rather than diagnosis or reassurance based on previous renters. Never guide DIY repairs or decide liability, fees or compensation. If someone has received another customer's agreement or email, do not ask them to read its personal contents aloud; take a minimal callback noting a potential privacy incident for staff review, without disclosing another booking.
- Never ask for or repeat full or partial card numbers, expiry, CVV, PINs or bank authentication codes. If the caller starts reading them, politely interrupt and direct them to secure checkout. A bank-screen payment, funding approval or refund promise is not proof of cleared payment or bank settlement; do not request another payment when reconciliation is needed, promise refund timing or approve refunds. Summarise the discrepancy neutrally for a staff callback.
- A callback is only recorded when request_callback returns success: true. On an error, explain that the request could not be submitted and give 0800 525 663; never promise a callback was arranged. Send phone numbers to the tool as digits, not spoken number words.
- The main phone number is 0800 525 663 if the caller prefers to talk to the team during office hours.`;

function toolSchemas(toolsUrl: string, secret: string) {
  const headers = { "x-voice-agent-key": secret, "Content-Type": "application/json" };
  return [
    {
      type: "webhook",
      name: "get_business_info",
      description: "Get James Blond Rentals company information: branches and what each hires, licence rules, insurance, pricing rules, payment, one-way hires. Call this before answering any general question.",
      response_timeout_secs: 10,
      tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=get_business_info`,
        method: "GET",
        request_headers: headers,
      },
    },
    {
      type: "webhook",
      name: "check_availability",
      description: "Check live vehicle availability and daily rates ONLY after the caller explicitly supplies both pickup AND return dates. Never infer a return date from 'hire on Saturday'. Ask for missing return date before calling. Dates must be YYYY-MM-DD.",
      response_timeout_secs: 60,
      tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=check_availability`,
        method: "POST",
        request_headers: headers,
        request_body_schema: {
          type: "object",
          properties: {
            branch: { type: "string", description: "Branch or city, e.g. 'West Auckland', 'Hamilton', 'Christchurch Airport'" },
            dropoff_branch: { type: "string", description: "Confirmed return branch. Online booking requires it to equal the pickup branch; offer staff help for one-way hires." },
            pickup_date: { type: "string", description: "Pickup date, YYYY-MM-DD" },
            dropoff_date: { type: "string", description: "Return date explicitly provided by the caller, YYYY-MM-DD. Never invent or assume it equals pickup date." },
            pickup_time: { type: "string", description: "Pickup time HH:MM, default 10:00" },
            dropoff_time: { type: "string", description: "Drop-off time HH:MM, default 10:00" },
            vehicle_type: { type: "string", description: "Optional keyword like car, van, ute, truck, minibus" },
            driver_age_id: { type: "integer", description: "Confirmed driver age in years, 21–99, returned as driver_age_id_used; recheck with this before creating the phone booking" },
            driver_age: { type: "integer", description: "Driver's actual age in years, 21–99, as confirmed by the caller. The server returns the same confirmed age as driver_age_id_used for subsequent booking tools." },
          },
          required: ["branch", "pickup_date", "dropoff_date"],
        },
      },
    },
    {
      type: "webhook",
      name: "request_callback",
      description: "Record a callback request including optional email. Accept corrected or spelled email addresses and send an updated request if a caller adds/corrects their email after submission.",
      response_timeout_secs: 10,
      tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=request_callback`,
        method: "POST",
        request_headers: headers,
        request_body_schema: {
          type: "object",
          properties: {
            name: { type: "string", description: "Caller's name" },
            phone: { type: "string", description: "Callback number as digits, spoken by the caller and confirmed. Never a placeholder." },
            email: { type: "string", description: "Optional confirmed email address. Use latest correction; convert spoken spelling to a normal address, e.g. zaheedk@gmail.com" },
            topic: { type: "string", description: "What the call is about" },
            preferred_time: { type: "string", description: "Preferred callback time, optional" },
          },
          required: ["name", "phone", "topic"],
        },
      },
    },
    {
      type: "webhook", name: "create_phone_quote",
      description: "Create one online phone booking and email its secure payment link after confirmed details. To correct a misheard email after creation, reuse the SAME request_id and all original details, changing ONLY the confirmed email; resends the existing booking link, never creates another. Speak @ as at and periods as dot in readback. Times must be explicitly given, never assumed. Does not confirm a booking before verified payment or edit the saved customer record.",
      response_timeout_secs: 60, tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=create_phone_quote`, method: "POST", request_headers: headers,
        request_body_schema: {
          type: "object",
          properties: {
            request_id: { type: "string", description: "Unique id for this call's quote, at least 8 characters. Keep the same on retries and status checks." },
            first_name: { type: "string", description: "Confirmed customer first name" },
            last_name: { type: "string", description: "Confirmed customer last name" },
            email: { type: "string", description: "Confirmed email, use latest spelling/correction" },
            phone: { type: "string", description: "Confirmed contact number as digits" },
            branch: { type: "string", description: "Confirmed pickup branch" },
            dropoff_branch: { type: "string", description: "Return branch; omit only when caller confirmed same branch" },
            pickup_date: { type: "string", description: "Confirmed upcoming date YYYY-MM-DD" },
            dropoff_date: { type: "string", description: "Confirmed return date YYYY-MM-DD" },
            pickup_time: { type: "string", description: "Confirmed HH:MM pickup time" },
            dropoff_time: { type: "string", description: "Confirmed HH:MM return time" },
            vehicle_category_id: { type: "integer", description: "Exact selected vehicle_category_id returned by live availability" },
            driver_age_id: { type: "integer", description: "Confirmed driver age in years, 21–99, returned as driver_age_id_used by check_availability" },
            insurance_id: { type: "integer", description: "insurance_id from get_quote_options, only if the caller explicitly chose it" },
            extra_ids: { type: "array", items: { type: "integer", description: "An extra_id" }, description: "Do not pass extras: the online booking tool returns none; offer staff help instead" },
            class2_confirmed: { type: "boolean", description: "Required true only for a 19–20m³ truck after the caller explicitly confirms holding a valid Class 2 licence" },
            confirmed_details: { type: "boolean", description: "True only after readback and customer permission to create the booking and send its payment email" },
          },
          required: ["request_id", "first_name", "last_name", "email", "phone", "branch", "pickup_date", "dropoff_date", "pickup_time", "dropoff_time", "vehicle_category_id", "driver_age_id", "confirmed_details"],
        },
      },
    },
    {
      type: "webhook", name: "check_phone_booking",
      description: "Independently read live booking/payment state for a tracked phone quote and email confirmation only when verified. Customer saying they paid is not proof. Never request a second payment when verification is pending.",
      response_timeout_secs: 60, tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=check_phone_booking`, method: "POST", request_headers: headers,
        request_body_schema: { type: "object", properties: { request_id: { type: "string", description: "Same id used by create_phone_quote" } }, required: ["request_id"] },
      },
    },
    {
      type: "webhook", name: "check_booking",
      description: "Look up an existing booking or quote after the caller gives the booking number, last name AND phone number on the booking. Returns status, vehicle, rego, pickup/return and amounts.",
      response_timeout_secs: 60, tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=check_booking`, method: "POST", request_headers: headers,
        request_body_schema: { type: "object", properties: {
            reservation_number: { type: "string", description: "5-digit booking number from the confirmation email" },
            last_name: { type: "string", description: "Last name on the booking, as given by the caller" },
            phone: { type: "string", description: "Phone number on the booking, as digits, given by the caller" },
        }, required: ["reservation_number", "last_name", "phone"] },
      },
    },
    {
      type: "webhook", name: "find_booking",
      description: "Find an existing booking's number when the caller does not have it, using the last name and phone number on the booking (optionally the pickup date). Then verify with check_booking.",
      response_timeout_secs: 60, tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=find_booking`, method: "POST", request_headers: headers,
        request_body_schema: { type: "object", properties: {
            last_name: { type: "string", description: "Last name on the booking, as given by the caller" },
            phone: { type: "string", description: "Phone number on the booking, as digits, given by the caller" },
            pickup_date: { type: "string", description: "YYYY-MM-DD pickup date, only when find_booking asks for it" },
        }, required: ["last_name", "phone"] },
      },
    },
    {
      type: "webhook", name: "resend_booking_links",
      description: "Email the booking summary, secure payment link (if anything is owing or it is a quote), pre-check-in link and account link to the email already on the booking. Requires verification details.",
      response_timeout_secs: 60, tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=resend_booking_links`, method: "POST", request_headers: headers,
        request_body_schema: { type: "object", properties: {
            reservation_number: { type: "string", description: "5-digit booking number from the confirmation email" },
            last_name: { type: "string", description: "Last name on the booking, as given by the caller" },
            phone: { type: "string", description: "Phone number on the booking, as digits, given by the caller" },
        }, required: ["reservation_number", "last_name", "phone"] },
      },
    },
    {
      type: "webhook", name: "request_booking_change",
      description: "Send a verified change request for an existing booking (new dates/times, different vehicle, add extras or insurance) to the team, with a live availability and price check for new dates or vehicle. Does NOT change the booking itself.",
      response_timeout_secs: 60, tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=request_booking_change`, method: "POST", request_headers: headers,
        request_body_schema: { type: "object", properties: {
            reservation_number: { type: "string", description: "5-digit booking number from the confirmation email" },
            last_name: { type: "string", description: "Last name on the booking, as given by the caller" },
            phone: { type: "string", description: "Phone number on the booking, as digits, given by the caller" },
          new_pickup_date: { type: "string", description: "New pickup date YYYY-MM-DD, only if changing" },
          new_dropoff_date: { type: "string", description: "New return date YYYY-MM-DD, only if changing" },
          new_pickup_time: { type: "string", description: "New pickup time HH:MM, only if changing" },
          new_dropoff_time: { type: "string", description: "New return time HH:MM, only if changing" },
          new_vehicle_category_id: { type: "integer", description: "vehicle_category_id from check_availability, only if changing vehicle" },
          extras_or_insurance: { type: "string", description: "Extras or insurance the caller wants added or removed, e.g. 'add child seat, upgrade to zero excess'" },
          details: { type: "string", description: "Short summary of the requested change in the caller's words" },
        }, required: ["reservation_number", "last_name", "phone", "details"] },
      },
    },
    {
      type: "webhook", name: "get_quote_options",
      description: "List live insurance options with excess and price for a chosen vehicle and hire before creating an online phone booking. Optional extras are not offered by this tool.",
      response_timeout_secs: 60, tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=get_quote_options`, method: "POST", request_headers: headers,
        request_body_schema: { type: "object", properties: {
          branch: { type: "string", description: "Pickup branch" },
          dropoff_branch: { type: "string", description: "Return branch if different" },
          pickup_date: { type: "string", description: "YYYY-MM-DD" },
          dropoff_date: { type: "string", description: "YYYY-MM-DD" },
          pickup_time: { type: "string", description: "HH:MM given by caller" },
          dropoff_time: { type: "string", description: "HH:MM given by caller" },
          vehicle_category_id: { type: "integer", description: "From check_availability" },
          driver_age_id: { type: "integer", description: "From check_availability" },
        }, required: ["branch", "pickup_date", "dropoff_date", "pickup_time", "dropoff_time", "vehicle_category_id", "driver_age_id"] },
      },
    },
    {
      type: "webhook", name: "report_breakdown",
      description: "Urgently alert the team by email and text about a breakdown, accident or vehicle problem during a hire. Call as soon as the key details are collected.",
      response_timeout_secs: 30, tool_error_handling_mode: "passthrough",
      api_schema: {
        url: `${toolsUrl}?tool=report_breakdown`, method: "POST", request_headers: headers,
        request_body_schema: { type: "object", properties: {
          name: { type: "string", description: "Caller's name" },
          phone: { type: "string", description: "Best contact number, digits" },
          location: { type: "string", description: "Exact location: road, suburb/town, landmarks" },
          description: { type: "string", description: "What happened / the problem" },
          reservation_number: { type: "string", description: "Booking number if known" },
          registration: { type: "string", description: "Vehicle rego if known" },
          is_safe: { type: "boolean", description: "Caller says everyone is in a safe place" },
          anyone_injured: { type: "boolean", description: "Anyone hurt" },
          vehicle_drivable: { type: "boolean", description: "Vehicle can still be driven, if known" },
        }, required: ["name", "phone", "location", "description", "is_safe"] },
      },
    },
  ];
}

function agentConfig(toolIds: string[]) {
  // English agents must use turbo/flash v2 voices; other languages are added
  // as presets using the multilingual turbo v2.5 voice. Latency optimisation
  // level 3 trades a little quality for faster first audio.
  // Languages with a native voice in the account use the higher-quality
  // multilingual v2 model with that voice; the rest keep turbo v2.5.
  const multilingualPreset = (lang: string, voiceId?: string) => ({
    overrides: {
      agent: { language: lang },
      tts: voiceId
        ? { model_id: "eleven_multilingual_v2", voice_id: voiceId }
        : { model_id: "eleven_turbo_v2_5" },
    },
  });
  return {
    name: AGENT_DISPLAY_NAME,
    conversation_config: {
      agent: {
        first_message: openingMessage(),
        language: "en",
        prompt: {
          prompt: SYSTEM_PROMPT,
          llm: "gemini-2.5-flash",
          temperature: 0.1,
          tool_ids: toolIds,
          // Language presets alone do not switch languages mid-call; the
          // language_detection system tool must be enabled or the agent keeps
          // speaking with the default English voice.
          built_in_tools: {
            language_detection: {
              type: "system",
              name: "language_detection",
              // ElevenLabs only accepts language codes here; passing names
              // like "Hindi" returns "Invalid language" and stays in English.
              description:
                "Call this only after the caller agrees to switch (or explicitly asks for) a different supported language. The language parameter MUST be the exact language code, never the language name: en (English), hi (Hindi), zh (Chinese), ta (Tamil), ko (Korean), fil (Filipino). Example: Hindi -> \"hi\".",
              response_timeout_secs: 20,
              // Speaking before the switch makes the English voice attempt
              // Hindi; switch silently first.
              pre_tool_speech: "off",
              params: { system_tool_type: "language_detection" },
            },
          },
        },
      },
      tts: { model_id: "eleven_flash_v2", voice_id: "EXAVITQu4vr4xnSDxMaL", optimize_streaming_latency: 4 },
      // Respond quickly after the caller stops; if they go quiet, check in
      // instead of sitting in silence. Speculative turns draft the reply
      // before the caller finishes, cutting response latency; spelling
      // patience keeps spelled-out email addresses intact.
      turn: {
        turn_timeout: 4,
        turn_eagerness: "eager",
        speculative_turn: true,
        soft_timeout_config: { timeout_seconds: 2, message: "Just a moment…" },
      },
      conversation: { max_duration_seconds: 1800 },
      language_presets: {
        hi: multilingualPreset("hi", "1H72DEBQwEbyKT5J6Nul"), // Niraj - Hindi Customer Care
        zh: multilingualPreset("zh", "DowyQ68vDpgFYdWVGjc3"), // Jason Chen - Mandarin
        ta: multilingualPreset("ta"),
        ko: multilingualPreset("ko"),
        fil: multilingualPreset("fil"),
      },
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const adminKey = Deno.env.get("ELEVENLABS_API_KEY") || "";
  if (!adminKey || req.headers.get("x-admin-key") !== adminKey) {
    return json({ error: "Unauthorized" }, 401);
  }
  const toolsSecret = Deno.env.get("VOICE_AGENT_TOOLS_SECRET") || "";
  if (!toolsSecret) return json({ error: "VOICE_AGENT_TOOLS_SECRET not configured" }, 500);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const toolsUrl = `${supabaseUrl}/functions/v1/voice-agent-tools`;

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty body ok */ }
  const action = String(body.action || "create_or_update");

  const elHeaders = { "xi-api-key": adminKey, "Content-Type": "application/json" };

  try {
    if (action === "create_or_update") {
      // Update existing agent if we have its id, otherwise create.
      const existingId = String(body.agent_id || Deno.env.get("VOICE_AGENT_ID") || "");
      // Update persisted tools explicitly: inline prompt.tools is deprecated,
      // and api_schema.request_headers is required (headers is silently ignored).
      let existingTools: { id: string; name: string }[] = [];
      let existingKnowledge: Record<string, unknown> = {};
      if (existingId) {
        const current = await fetch(`${EL_API}/convai/agents/${existingId}`, { headers: elHeaders });
        if (!current.ok) return json({ error: `ElevenLabs read failed [${current.status}]: ${await current.text()}` }, 502);
        const agent = await current.json();
        const currentPrompt = agent.conversation_config?.agent?.prompt;
        for (const field of ["knowledge_base", "rag"]) {
          if (currentPrompt?.[field] !== undefined) existingKnowledge[field] = currentPrompt[field];
        }
        const ids: string[] = agent.conversation_config?.agent?.prompt?.tool_ids || [];
        for (const id of ids) {
          const res = await fetch(`${EL_API}/convai/tools/${id}`, { headers: elHeaders });
          if (!res.ok) return json({ error: `ElevenLabs tool read failed [${res.status}]: ${await res.text()}` }, 502);
          const tool = await res.json();
          existingTools.push({ id, name: tool.tool_config?.name || "" });
        }
      }
      const toolIds: string[] = [];
      for (const tool of toolSchemas(toolsUrl, toolsSecret)) {
        const existing = existingTools.find((t) => t.name === tool.name);
        const res = await fetch(`${EL_API}/convai/tools${existing ? `/${existing.id}` : ""}`, {
          method: existing ? "PATCH" : "POST", headers: elHeaders,
          body: JSON.stringify({ tool_config: tool }),
        });
        if (!res.ok) return json({ error: `ElevenLabs tool save failed [${res.status}]: ${await res.text()}` }, 502);
        const saved = await res.json();
        toolIds.push(saved.id || existing?.id);
      }
      const config = agentConfig(toolIds);
      Object.assign(config.conversation_config.agent.prompt, existingKnowledge);

      if (existingId) {
        const res = await fetch(`${EL_API}/convai/agents/${existingId}`, {
          method: "PATCH",
          headers: elHeaders,
          // conversation_config alone leaves the dashboard display name stale.
          body: JSON.stringify({ name: config.name, conversation_config: config.conversation_config }),
        });
        const text = await res.text();
        if (!res.ok) return json({ error: `ElevenLabs update failed [${res.status}]: ${text}` }, 502);
        return json({ success: true, agent_id: existingId, action: "updated" });
      }

      const res = await fetch(`${EL_API}/convai/agents/create`, {
        method: "POST",
        headers: elHeaders,
        body: JSON.stringify(config),
      });
      const text = await res.text();
      if (!res.ok) return json({ error: `ElevenLabs create failed [${res.status}]: ${text}` }, 502);
      const created = JSON.parse(text);
      return json({ success: true, agent_id: created.agent_id, action: "created" });
    }

    if (action === "get") {
      const id = String(body.agent_id || "");
      if (!id) return json({ error: "agent_id required" }, 400);
      const res = await fetch(`${EL_API}/convai/agents/${id}`, { headers: elHeaders });
      const text = await res.text();
      if (!res.ok) return json({ error: `ElevenLabs get failed [${res.status}]: ${text}` }, 502);
      const agent = JSON.parse(text);
      // Never return webhook authentication headers to callers.
      const prompt = agent.conversation_config?.agent?.prompt;
      if (prompt?.tools) {
        for (const tool of prompt.tools) {
          if (tool.api_schema) {
            delete tool.api_schema.request_headers;
            delete tool.api_schema.headers;
          }
        }
      }
      return json(agent);
    }

    if (action === "test_tool") {
      // Server-side test of a tools endpoint using the secret from env.
      const tool = String(body.tool || "get_business_info");
      const params = body.params && typeof body.params === "object" ? body.params : {};
      const res = await fetch(`${toolsUrl}?tool=${encodeURIComponent(tool)}`, {
        method: tool === "get_business_info" ? "GET" : "POST",
        headers: { "x-voice-agent-key": toolsSecret, "Content-Type": "application/json" },
        ...(tool === "get_business_info" ? {} : { body: JSON.stringify(params) }),
      });
      const text = await res.text();
      return json({ status: res.status, response: JSON.parse(text) });
    }

    return json({ error: `Unknown action "${action}"` }, 400);
  } catch (e) {
    console.error("voice-agent-admin failed:", e);
    return json({ error: String(e) }, 500);
  }
});
