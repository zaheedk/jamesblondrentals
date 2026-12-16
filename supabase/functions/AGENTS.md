# RCM
- RCM website API URL: https://apis.rentalcarmanager.com/booking/v3.2/<key>?apikey=<key>; other forms return 401.
- RCM booking writes send our per-day rate (rental/days) as `dailyrate`; RCM applies it (live-verified), so RCM totals match our pricing.
- RCM step2 `available: 2` ("after hours needs approval, place a request") counts as available, never sold out; treating it as a refusal blocked every after-hours broker and website booking.
- Broker one-way hires price from the RCM one-way route table in source-data (`oneWayFee`), return the fee as a step3 mandatory fee owing at pickup (prepaid only for Zuzuche bookings flagged agentcollected, owner-confirmed), and book the occupancy to end at the return branch; unlisted routes are refused. The website and phone flows stay same-branch.
