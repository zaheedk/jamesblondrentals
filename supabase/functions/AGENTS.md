# RCM
- RCM website API URL: https://apis.rentalcarmanager.com/booking/v3.2/<key>?apikey=<key>; other forms return 401.
- RCM booking writes send our per-day rate (rental/days) as `dailyrate`; RCM applies it (live-verified), so RCM totals match our pricing.
- RCM step2 `available: 2` ("after hours needs approval, place a request") counts as available, never sold out; treating it as a refusal blocked every after-hours broker and website booking.
- Broker step2/step3 are RCM's live replies with our hire rate overlaid; a broker booking is validated against RCM's step3 and sent to RCM with RCM's insurance, kilometre and extra ids plus our `dailyrate`. One-way and after-hours fees are RCM's mandatory fees (one-way prepaid only for Zuzuche bookings flagged agentcollected, owner-confirmed).
- The browser can never set a price: rcm-checkout drops any rate/discount field and adds `dailyrate` itself, only when our rate differs from RCM's.
- rcm-checkout validates the website booking, opens RCM's Windcave session and records an approved payment server-side once per transaction; every call about an existing reservation needs the HMAC checkout token issued to the browser that created it or opened its emailed quote link, so a browser can never record a payment or read another booking.
- Broker API calls must answer within 7 seconds (ECR limit): agent-api runs brokerAction in-process and always in the database's region (ap-southeast-2, via x-region from the Vercel proxy or one self-forward), search calls to RCM time out at 5.5s, and logging runs after the reply; never add a function-to-function hop or awaited bookkeeping to this path.

- Competitor rate intelligence lives separately from bookings: scheduled competitor-rates claims dated public NZD comparison searches, and rate staff apply selected recommendations through the existing revision-checked, location-scoped rate grid save; no collector writes live rates, so failures cannot change customer prices or RCM operations.
