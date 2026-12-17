# RCM
- RCM website API URL: https://apis.rentalcarmanager.com/booking/v3.2/<key>?apikey=<key>; other forms return 401.
- RCM booking writes send our per-day rate (rental/days) as `dailyrate`; RCM applies it (live-verified), so RCM totals match our pricing.
- RCM step2 `available: 2` ("after hours needs approval, place a request") counts as available, never sold out; treating it as a refusal blocked every after-hours broker and website booking.
- Broker step2/step3 are RCM's live replies with our hire rate overlaid; a broker booking is validated against RCM's step3 and sent to RCM with RCM's insurance, kilometre and extra ids plus our `dailyrate`. One-way and after-hours fees are RCM's mandatory fees (one-way prepaid only for Zuzuche bookings flagged agentcollected, owner-confirmed).
- The browser can never set a price: rcm-checkout drops any rate/discount field and adds `dailyrate` itself, only when our rate differs from RCM's.
- rcm-checkout validates the website booking, opens RCM's Windcave session and records an approved payment server-side once per transaction; every call about an existing reservation needs the HMAC checkout token issued to the browser that created it or opened its emailed quote link, so a browser can never record a payment or read another booking.
