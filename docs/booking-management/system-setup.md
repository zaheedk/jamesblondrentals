# System Setup mapping — 7 December 2026

The supplied RCM System Setup screen was compared with these public RCM help articles: Getting Started, Seasons, Rate Structure, Rates by Season, Extra Fees, Free Kms Per Day, Tender Type, Payment Card Type, States/Provinces, Rental Source, Referrals, Area of Use, Reservation Cancellation Reason, Working with Notes and Quote Statuses.

## Implemented as isolated staff configuration

| RCM screen | James Blond implementation | Safeguards |
|---|---|---|
| Company Info, Locations | Existing Company and Locations sections | All locations remain online locations. |
| Seasons | Location seasons with a protected Default fallback | Real dates, positive interval, no same-location overlap; adjacent seasons share the boundary date as RCM instructs. |
| Rate Structure | Day bands, with To Day 0 meaning “or more” | Bands cannot overlap; coverage warnings show gaps or no open-ended band. |
| Rates | Daily NZD rate by location, Default/named season, category and band | Supplied rates are retained as GST-inclusive; one active rate per combination. |
| Extra Fees | Daily, fixed or percentage fee rules with eligibility, caps, accounting and handling flags | Bonds remain separate from cancellation/recovered-expense charges. |
| Free Kms Per Day | Included km, daily option charge, excess per km, duration and date eligibility | 0 km means unlimited and cannot carry an excess charge. |
| Tender Type, Payment Card Type | Payment classifications only | No card number storage and no gateway charging. |
| States/Provinces, Rental Source, Referrals, Area of Use, Cancellation Reasons, Notes Subject, Quote Statuses | Reference directories | Optional source fields only; no invented tax, commission or status values. |

All setup records store the original RCM numeric ID when supplied. Once saved, it cannot be changed. Missing IDs are shown as pending and are never generated. These records do not yet change website, phone, interim, RCM or broker bookings and do not provide an agent API.

## Deferred modules
Rate Discount, insurance and advanced/agency pricing; Agreement & Other Templates; Manage System Emails; Email Attachments; Broadcast Message; SMS Text Message Setup; Email Servers; Payment Gateway; Users; Agencies and Agency List; System Parameters; Workflow Setup; Custom Data Fields; Sales Budgets; and ID Check Setup. These need module-specific manuals plus approved company policies, credentials, recipient rules or user permissions before implementation.
