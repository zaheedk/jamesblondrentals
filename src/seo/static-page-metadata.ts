import { sitemapRoutes, type SitemapRoute } from '../sitemap-routes';
import { wellingtonCarSEO, wellingtonVanSEO, wellingtonAirportSEO } from './wellington';
import { aucklandCarSEO, aucklandVanSEO, aucklandAirportCarSEO } from './auckland';
import { wellingtonBlogSEO } from './wellington-blog';

export interface StaticPageMetadata {
  path: string;
  title: string;
  description: string;
  heading: string;
  body: string;
}

const SITE_NAME = 'James Blond Rentals';

const titleCase = (value: string) =>
  value
    .replace(/^\//, '')
    .replace(/\//g, ' ')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, char => char.toUpperCase())
    .replace(/\bNz\b/g, 'NZ')
    .replace(/\bCbd\b/g, 'CBD')
    .replace(/\bSuv\b/g, 'SUV')
    .replace(/\bAwd\b/g, 'AWD')
    .replace(/\b2wd\b/gi, '2WD')
    .replace(/\bM3\b/g, 'm3');

const inferCategory = (path: string) => {
  if (path.includes('truck')) return 'truck hire';
  if (path.includes('van') || path.includes('cargo')) return 'van hire';
  if (path.includes('minibus') || path.includes('12-seat') || path.includes('10-seat')) return 'minibus hire';
  if (path.includes('car') || path.includes('suv') || path.includes('economy') || path.includes('midsize')) return 'car rental';
  if (path.includes('ute')) return 'ute hire';
  if (path.includes('trailer')) return 'trailer hire';
  if (path.includes('airport')) return 'airport vehicle rental';
  return 'vehicle rental';
};

const makeDefaultMetadata = (path: string): StaticPageMetadata => {
  const heading = path === '/' ? 'Car, Van and Truck Hire NZ' : titleCase(path);
  const category = inferCategory(path);
  return {
    path,
    title: path === '/' ? 'Low Cost Car, Van & Truck Hire New Zealand' : `${heading} | ${SITE_NAME}`,
    description: `Book ${category} with James Blond Rentals across Auckland, Wellington and Christchurch. Reliable vehicles, simple online booking and local support.`,
    heading,
    body: `${heading} from James Blond Rentals. Compare vehicles, check rental options and book online for Auckland, Wellington and Christchurch locations.`,
  };
};

const overrides: Record<string, Partial<Omit<StaticPageMetadata, 'path'>>> = {
  '/blog/wellington': { ...wellingtonBlogSEO },
  '/van-hire-auckland': { ...aucklandVanSEO },
  '/car-hire-auckland': { ...aucklandCarSEO },
  '/auckland-airport-car-rentals': { ...aucklandAirportCarSEO },
  '/car-rental-auckland-airport-new-zealand': {
    title: 'Auckland Airport Pickup & Travel Guide | James Blond Rentals',
    description: 'Plan your Auckland Airport car collection, terminal shuttle and onward travel. Check current rental prices for your dates and read our Māngere pickup guide.',
    heading: 'Auckland Airport Pickup & Travel Guide',
    body: 'Plan collection at 5/203 Kirkbride Road, Māngere, terminal shuttle pickup and onward travel from Auckland Airport. Visit our Auckland Airport car rental page to compare cars and live quotes for your dates.',
  },
  '/airport/auckland': {
    title: 'Auckland Airport Shuttle & Directions | James Blond Rentals',
    description: 'Find James Blond Rentals at Auckland Airport: terminal shuttle collection, Māngere branch directions and car return details.',
    heading: 'Auckland Airport Shuttle & Directions',
    body: 'Auckland Airport terminal shuttle and directions to James Blond Rentals at 5/203 Kirkbride Road, Māngere. Read car collection and return instructions, or visit our Auckland Airport car rental page for live quotes.',
  },
  '/car-van-hire-east-auckland': {
    title: 'Car & Van Hire East Auckland – Mt Wellington | James Blond Rentals',
    description: 'Car hire and van hire in East Auckland from our Mt Wellington branch. Handy for Panmure, Ellerslie, Howick and Botany. Live prices and availability online.',
    heading: 'Car & van hire East Auckland',
    body: 'Car hire and cargo van hire in East Auckland from James Blond Rentals. Pick up at 6C McLennan Road, Mt Wellington — close to Penrose, Ellerslie, Panmure, Glen Innes, Pakuranga, Howick, Botany and East Tamaki. Search your dates for live availability and prices.',
  },
  '/vehicle-hire-hamilton': {
    title: 'Car, Van & Truck Hire Hamilton | James Blond Rentals',
    description: 'Compare car rental, cargo van and moving truck hire in Hamilton. Check live prices and availability, collect in Frankton and check in online before pickup.',
    heading: 'Car, van & truck hire Hamilton',
    body: 'Hamilton car rental, cargo van hire and moving truck hire from James Blond Rentals. Pick up at 17 Bandon Street, Frankton, Hamilton. Search your dates for live availability and prices. Explore our Hamilton car, van and truck pages, one-way hire options and online pre-check-in. Vehicle availability depends on your dates; contact the team about collection arrangements for Hamilton Airport arrivals.',
  },
  '/van-hire-hamilton': {
    title: 'Van Hire Hamilton from $95/day | Cargo & Jumbo Vans | James Blond',
    description: 'Cargo van rental in Hamilton from $95/day. Standard, jumbo and 12-seat vans for trades, couriers and moves. Same-day pickup available. Drive on a car licence.',
    heading: 'Van Hire Hamilton — Cargo, Jumbo and 12-Seat Vans',
    body: 'Cargo van hire in Hamilton from James Blond Rentals. Pick up at 17 Bandon Street, Frankton. Standard and jumbo cargo vans and 12-seat vans, driven on a standard NZ car licence. Search your dates for live prices. Same-day pickup is available in Hamilton and at all James Blond branches, subject to vehicle availability and branch opening hours.',
  },
  '/car-hire-hamilton': {
    title: 'Car Rental Hamilton from $45/day | Car Hire in Frankton | James Blond',
    description: 'Car rental in Hamilton from $45 per day. Economy cars, sedans and SUVs from 17 Bandon Street, Frankton. Open 7 days, same-day pickup, unlimited km on cars.',
    heading: 'Car Rental Hamilton — Economy Cars, Sedans and SUVs from $45/day',
    body: 'Car rental and car hire in Hamilton from James Blond Rentals. Pick up at 17 Bandon Street, Frankton, open 8am to 5pm, seven days a week. Economy cars, sedans and SUVs with unlimited kilometres and a $200 pickup bond. Same-day pickup is available, subject to availability and opening hours. Search your dates for live prices.',
  },
  '/west-auckland-car-hire': {
    title: 'Car Rental West Auckland | Car Hire in Glen Eden | James Blond',
    description: 'Car rental in West Auckland from 4004 Great North Road, Glen Eden. Economy cars, SUVs and 7-seaters near New Lynn, Henderson and Titirangi. Open 7 days, same-day pickup.',
    heading: 'Car Rental West Auckland — Car Hire from Glen Eden',
    body: 'Car rental and car hire in West Auckland from James Blond Rentals. Pick up at 4004 Great North Road, Glen Eden, open 8am to 5pm, seven days a week, minutes from Kelston, New Lynn, Titirangi, Henderson and Avondale. Economy cars, sedans, SUVs and 7-seaters with a $200 pickup bond. Same-day pickup is available, subject to availability and opening hours. Search your dates for live prices.',
  },
  '/long-term-car-hire-auckland': {
    title: 'Long Term Car Rental Auckland | Monthly Car Hire | James Blond',
    description: 'Long-term car rental in Auckland by the month. Unlimited km on cars, servicing and roadside assistance included, $200 bond. Pick up in Glen Eden or near Auckland Airport.',
    heading: 'Long-Term Car Rental Auckland — Monthly Car Hire',
    body: 'Long-term and monthly car rental in Auckland from James Blond Rentals. No maximum hire length, unlimited kilometres on cars, and servicing, WOF, registration and roadside assistance included. The pickup bond for a car is $200. Collect from 4004 Great North Road, Glen Eden, or 203 Kirkbride Road, Māngere, near Auckland Airport. Search your full dates for a live price, or call 0800 525 663 for a monthly quote.',
  },
  '/airport': {
    title: 'Airport Car Rental NZ | Auckland, Wellington & Christchurch',
    description: 'Convenient airport car, van and truck rental services at Auckland, Wellington and Christchurch airports. Free shuttle service available.',
    heading: 'Airport Car Rental — Auckland, Wellington and Christchurch',
    body: 'Airport car, van and truck rental from James Blond Rentals at Auckland, Wellington and Christchurch airports. Choose your airport for shuttle collection, directions and return details, then search your dates for live prices.',
  },
  '/booking': {
    title: 'Book Your Rental Vehicle | James Blond Rentals',
    description: 'Complete your vehicle booking with James Blond Rentals. Choose from cars, vans, trucks and utes across Auckland, Wellington and Christchurch.',
    heading: 'Book Your Rental Vehicle',
    body: 'Start or continue your James Blond Rentals booking for cars, vans, trucks, utes, minibuses and trailers across New Zealand.',
  },
  '/vehicles': {
    title: 'Available Rental Vehicles | James Blond Rentals',
    description: 'Search available rental cars, vans, trucks, utes, minibuses and trailers from James Blond Rentals across New Zealand.',
    heading: 'Available Rental Vehicles',
  },
  '/fleet': {
    title: 'Vehicle Fleet | James Blond Rentals',
    description: 'Explore the James Blond Rentals fleet including cars, cargo vans, trucks, utes, minibuses, trailers and moving accessories.',
    heading: 'Vehicle Fleet',
  },
  '/fleet/vans/premium-van': {
    title: 'Premium Van Hire | James Blond Rentals',
    description: 'Rent a premium cargo van for business deliveries, courier work or moving. Spacious, reliable and well-maintained.',
  },
  '/fleet/vans/standard-van': {
    title: 'Standard Van Hire | James Blond Rentals',
    description: 'Affordable standard van hire for deliveries, small moves and general cargo transport across NZ.',
  },
  '/fleet/vans/standard-rear-seat-van': {
    title: 'Standard Rear Seat Van Hire | James Blond Rentals',
    description: 'Hire a van with rear seating – carry passengers and cargo in one versatile vehicle. Great for tradespeople.',
  },
  '/fleet/vans/jumbo-van': {
    title: 'Jumbo Van Hire – Extra Large Cargo Van | James Blond',
    description: 'Rent a jumbo van for maximum cargo capacity. Ideal for large deliveries, furniture moves and commercial logistics.',
  },
  '/van-hire': {
    title: 'Van Hire NZ from $115/day | Cargo & Moving Vans | James Blond',
    description: 'Van hire in Auckland, Wellington, Christchurch and Hamilton. Cargo vans from $115/day, jumbo and high-roof vans, crew vans and 12-seaters. Car licence, GST included.',
    heading: 'Van Hire NZ — Cargo, Moving and Passenger Vans',
    body: 'Van hire at James Blond branches in Auckland, Wellington, Christchurch and Hamilton. 6m³ cargo vans from $115/day, 9m³ jumbo and high-roof vans from $130/day, crew vans and 10–12 seat passenger vans on request. Cargo vans drive on a standard NZ car licence.',
  },
  '/truck-hire': {
    title: 'Truck Hire NZ | Moving Truck Hire Near You | James Blond',
    description: 'Find truck hire near you in Auckland, Wellington, Christchurch and Hamilton. Compare moving trucks, tail lifts and collection locations. Check live availability.',
    heading: 'Truck Hire NZ — Moving Trucks Near You',
    body: 'Truck hire and moving truck rental in Auckland, Wellington, Christchurch and Hamilton. Collect in Glen Eden, Te Aro, Waltham, Harewood or Frankton. Compare 9m³ to 19m³ trucks and tail-lift options, check the price guide and search your dates for availability. All trucks up to 18m³ drive on a standard car licence; only the 19–20m³ truck requires Class 2.',
  },
  '/moving-truck-rental': {
    title: 'Moving Truck Hire Near You | NZ Truck Rental | James Blond',
    description: 'Find moving truck hire near you in Auckland, Wellington, Christchurch and Hamilton. Compare 2-tonne and 3-tonne trucks, tail lifts and local collection options.',
    heading: 'Moving Truck Hire Near You',
    body: 'Moving truck hire for house moves, furniture pickups and deliveries. Collection locations include Glen Eden in West Auckland, Te Aro in Wellington, Waltham and Harewood in Christchurch, and Frankton in Hamilton. Compare cargo volume, load weight, tail lifts and licence requirements before booking. Same-day hire is subject to availability.',
  },
  '/truck-hire-hamilton': {
    title: 'Truck Hire Hamilton | Furniture & Moving Trucks | James Blond',
    description: 'Furniture and moving truck hire in Hamilton. Collect at 17 Bandon Street, Frankton. Trucks up to 18m³ drive on a car licence. Same-day pickup subject to availability.',
    heading: 'Truck Hire Hamilton — Furniture and Moving Trucks',
    body: 'Furniture truck and moving truck hire from 17 Bandon Street, Frankton, Hamilton for Waikato house moves, furniture pickups and deliveries. Compare 12m³, 16m³ and 19m³ trucks and tail-lift options, then check live availability for your dates. All trucks up to 18m³ drive on a standard Class 1 car licence; only the 19–20m³ truck requires Class 2.',
  },
  '/auckland-truck-rentals-hire': {
    title: 'Truck Hire Auckland | Moving Truck Rental Near You | James Blond',
    description: 'Truck hire in Auckland for moving house, furniture and deliveries. Compare 12m³ to 19m³ trucks, tail lifts and local collection options. Check live availability.',
    heading: 'Truck Hire Auckland — Moving Truck Rental Near You',
    body: 'Truck hire Auckland for house moves and deliveries. West Auckland collection is at 4004 Great North Road, Glen Eden, serving customers across Auckland. Compare 2-tonne and 3-tonne moving trucks, tail lifts, rates and live availability. All trucks up to 18m³ drive on a Class 1 car licence; only the 19–20m³ truck requires Class 2. Mt Wellington offers cars and vans only; collect moving trucks from West Auckland.',
  },
  '/west-auckland-truck-rentals-hire': {
    title: 'Truck Hire Auckland West — Moving Trucks from $125/day | James Blond',
    description: 'Truck hire in West Auckland from $70 (4 hrs) or $125/day. 12m³ to 19m³ moving trucks with tail lifts and a 2T tipper, 50% off midweek. Glen Eden branch near Henderson & New Lynn.',
  },
  '/truck-hire-wellington': {
    title: 'Truck Hire Wellington from $35/hr — Moving Trucks on a Car Licence | James Blond',
    description: 'Moving truck hire in Wellington from $35/hr. Trucks up to 18m³ drive on a car licence, tail lifts available. Pickup at 24 Abel Smith St, Te Aro, for CBD, Hutt and Porirua moves.',
    heading: 'Truck Hire Wellington — Moving Truck Rental',
    body: 'Truck hire Wellington with collection at 24 Abel Smith Street, Te Aro. Moving trucks, furniture trucks and small trucks for Wellington CBD, Lower Hutt, Upper Hutt and Porirua moves, with pickup in Te Aro rather than those suburbs. Compare truck sizes, tail lifts and live availability. All trucks up to 18m³ drive on a standard Class 1 car licence; only the 19–20m³ truck requires Class 2.',
  },
  '/truck-hire-christchurch': {
    title: 'Truck Hire Christchurch from $35/hr — Moving & Furniture Trucks | James Blond',
    description: 'Moving truck and furniture truck hire in Christchurch from $35/hr. Trucks up to 18m³ drive on a car licence, tail lifts available. Same-day pickup in Waltham or Harewood.',
    heading: 'Truck Hire Christchurch — Moving Truck Rental',
    body: 'Truck hire Christchurch with collection at 515 Moorhouse Avenue, Waltham, or 25 Logistics Drive, Harewood. Moving trucks and tail lifts for Christchurch house moves and Canterbury deliveries. Compare 2-tonne and 3-tonne vehicles and check availability for your dates. All trucks up to 18m³ drive on a standard Class 1 car licence; only the 19–20m³ truck requires Class 2.',
  },
  '/van-hire-christchurch': {
    title: 'Cheap Van Hire Christchurch — Prices From $95/Day, No Hidden Fees',
    description: 'Cheap van hire prices in Christchurch from $95/day. Standard, jumbo and 12-seat vans for trades, couriers and moves. No hidden fees, same-day pickup — compare rates and book online.',
    heading: 'Van Hire Christchurch — Cargo and Jumbo Vans',
    body: 'Van hire Christchurch from $95/day with collection at 515 Moorhouse Avenue, Waltham. Standard and jumbo cargo vans for trades, couriers, deliveries and house moves across Christchurch and Canterbury, all driven on a standard car licence. Search your dates for live prices and availability.',
  },
  '/car-hire-christchurch': {
    title: 'Car Hire Christchurch | Cheap Car Rental from $45/day | James Blond',
    description: 'Car hire in Christchurch from $45/day. Two pickup locations — city (Moorhouse Ave) and Christchurch Airport. Economy cars, SUVs and AWD for South Island road trips. No hidden fees.',
    heading: 'Car Hire Christchurch — City and Airport Pickup',
    body: 'Car hire Christchurch from $45/day with two pickup locations: Christchurch Airport at 25 Logistics Drive, Harewood, and Christchurch Central at 515 Moorhouse Avenue, Waltham. Economy cars, family cars, SUVs and AWD vehicles for South Island road trips. Search your dates for live prices and availability.',
  },
  '/12-seater-van-hire-christchurch': {
    title: '12 Seater Van Hire Christchurch — Minibus Rental on a Car Licence',
    description: '12 seater van hire in Christchurch for sports teams, weddings, ski trips and airport shuttles. Automatic minibus on a car licence. Rates quoted for your dates; schools $210/day.',
    heading: '12 Seater Van and Minibus Hire Christchurch',
    body: '12 seater van and minibus hire in Christchurch, collected from 515 Moorhouse Avenue, Waltham. Automatic 12-seat vans driven on a standard car licence, for teams, schools, tours and family groups. Rates are quoted for your dates; schools pay a flat $210 per day.',
  },
  '/contact/christchurch-central': {
    title: 'James Blond Rentals Christchurch Central | Truck, Van & Car Hire in Waltham',
    description: 'James Blond Rentals Christchurch Central, 515 Moorhouse Avenue, Waltham. Truck, van, car and 12-seater hire. Open 7 days, 8am to 5pm. Phone 0800 525 663.',
    heading: 'James Blond Rentals Christchurch Central — 515 Moorhouse Avenue',
    body: 'James Blond Rentals Christchurch Central is at 515 Moorhouse Avenue, Waltham, Christchurch 8011. Truck, van, car, trailer and 12-seater hire, open Monday to Sunday, 8am to 5pm. Phone 0800 525 663 or search your dates online.',
  },
  '/contact/christchurch': {
    title: 'James Blond Rentals Christchurch Airport | Car Hire at 25 Logistics Drive',
    description: 'James Blond Rentals Christchurch Airport, 25 Logistics Drive, Harewood. Car and SUV hire with airport shuttle. Open 7 days, 8am to 5pm. Phone 0800 525 663.',
    heading: 'James Blond Rentals Christchurch Airport — 25 Logistics Drive',
    body: 'James Blond Rentals Christchurch Airport is at 25 Logistics Drive, Harewood, Christchurch 8544, minutes from the terminal with a shuttle to and from the airport. Open Monday to Sunday, 8am to 5pm. Phone 0800 525 663 or search your dates online.',
  },
  '/van-hire-wellington': {
    ...wellingtonVanSEO,
  },
  '/car-rental-wellington-new-zealand': {
    ...wellingtonCarSEO,
  },
  '/airport/wellington': {
    ...wellingtonAirportSEO,
  },
  '/12-seater-van-hire-wellington': {
    title: '12 Seater Van & Minibus Hire Wellington | 10–12 Seats | James Blond',
    description: '12 seater van and minibus hire in Wellington CBD. 10 and 12 seat Toyota Hiace and LDV Deliver 9, driven on a car licence. Schools $210/day flat. Collect in Te Aro.',
    heading: '12 Seater Van and Minibus Hire Wellington',
    body: '12 seater van hire and minibus hire in Wellington from 24 Abel Smith Street, Te Aro. Choose a 12-seat Toyota Hiace, a premium 12-seat LDV Deliver 9 or a 10-seat Hiace for sports teams, school trips, weddings and group travel. All drive on a standard Class 1 car licence. Rates are quoted for your dates; schools pay a flat $210 per day for a 12-seater.',
  },
  '/contact/hamilton': {
    title: 'James Blond Rentals Hamilton | Truck, Van & Car Hire in Frankton',
    description: 'Hire trucks, vans, cars and trailers from James Blond Rentals at 17 Bandon Street, Frankton, Hamilton. Open 7 days, same-day pickup subject to availability. Call 0800 525 663.',
    heading: 'James Blond Rentals Hamilton — Frankton Branch',
    body: 'James Blond Rentals Hamilton hires trucks, cargo vans, cars, minibuses and trailers from 17 Bandon Street, Frankton, Hamilton 3204. Search your dates online for live prices and availability, or call 0800 525 663.',
  },
  '/contact/wellington': {
    title: 'James Blond Rentals Wellington | Car, Van & Truck Hire in Te Aro',
    description: 'Hire cars, vans, trucks and 12 seater minibuses from James Blond Rentals at 24 Abel Smith Street, Te Aro, Wellington. Open Monday to Saturday, 8am–5pm. Call 0800 525 663.',
    heading: 'James Blond Rentals Wellington — Te Aro Branch',
    body: 'James Blond Rentals Wellington hires cars, cargo vans, trucks, 12 seater minibuses and trailers from 24 Abel Smith Street, Te Aro, Wellington 6011. Search your dates online for live prices and availability, or call 0800 525 663.',
  },
  '/trailer-hire-hamilton': {
    title: 'Trailer Hire Hamilton — Cage, Luggage & Car Transporter Trailers',
    description: 'Trailer hire in Hamilton from our Frankton branch. Cage trailers, luggage trailers and car transporter trailers — daily and weekly rates, same-day pickup, tow on a standard licence.',
    heading: 'Trailer Hire Hamilton — Cage, Luggage & Car Transporters',
    body: 'Trailer hire in Hamilton from James Blond Rentals at 17 Bandon Street, Frankton. Cage trailers, luggage trailers and car transporter trailers with daily and weekly rates. Search your dates for availability.',
  },
  '/trailer-hire-wellington': {
    title: 'Trailer Hire Wellington — Cage, Luggage & Car Transporter Trailers',
    description: 'Trailer hire in Wellington from $65/day. Cage, luggage and car-transporter trailers with same-day pickup. Tow on a standard NZ car licence.',
    heading: 'Trailer Hire Wellington — Cage, Luggage & Car Transporters',
    body: 'Trailer hire in Wellington from James Blond Rentals at 24 Abel Smith Street, Te Aro. Cage, luggage and car-transporter trailers. Search your dates for availability.',
  },

  '/auckland-airport-cargo-van-rentals-hire': {
    title: 'Cargo Van Hire Auckland Airport | James Blond Rentals',
    description: 'Rent cargo vans near Auckland Airport for courier work, deliveries and commercial transport. Easy airport pickup.',
  },
  '/central-auckland-cargo-van-rentals-hire': {
    title: 'Cargo Van Hire Central Auckland | James Blond Rentals',
    description: 'Rent cargo vans in central Auckland CBD for urban deliveries, courier services and business logistics.',
  },
  '/south-auckland-cargo-van-rentals-hire': {
    title: 'Cargo Van Hire South Auckland | James Blond Rentals',
    description: 'Cargo van rental in South Auckland for trade, courier and business transport needs.',
  },
  '/west-auckland-cargo-van-rentals-hire': {
    title: 'Cargo Van Hire West Auckland | James Blond Rentals',
    description: 'Hire cargo vans in West Auckland for deliveries, courier work and commercial transport in the western suburbs.',
  },
  '/12-seater-van-hire-auckland': {
    title: '12-Seater Van Hire Auckland | James Blond Rentals',
    description: 'Rent a 12-seater van in Auckland for group travel, sports teams and events. Comfortable and easy to drive.',
  },
  '/win': {
    title: 'Win Up to $200 Back on Your Rental | James Blond Rentals',
    description: 'Every month 5 lucky James Blond Rentals customers win up to $200 back on their rental. Hire a car, van, ute or truck in Auckland, Wellington or Christchurch to be automatically entered.',
    heading: 'Win up to $200 back on your rental',
    body: 'Every month James Blond Rentals draws 5 lucky winners who each receive up to $200 back from their rental amount. Hire a car, van, ute, minibus or truck in Auckland, Wellington or Christchurch to be automatically entered.',
  },
  '/one-way-car-hire': {
    title: 'One-Way Car Hire NZ | Pick Up & Drop Off in Different Cities | James Blond',
    description: 'One-way car hire across New Zealand. Pick up in Auckland, Hamilton, Wellington or Christchurch and drop off at any other James Blond branch. Transparent one-way fees, modern fleet.',
    heading: 'One-Way Car Hire New Zealand',
    body: 'One-way car rental between James Blond branches in Auckland, Auckland Airport, Hamilton, Wellington and Christchurch. Drive one direction and skip the return trip — fees are quoted live during online booking.',
  },
  '/one-way-car-hire/auckland-to-wellington': {
    title: 'One-Way Car Hire Auckland to Wellington | James Blond Rentals',
    description: 'One-way car hire from Auckland to Wellington — 640km, 8h 30m drive. Pick up in Auckland, drop off in Wellington. Modern fleet and transparent one-way fee.',
    heading: 'One-Way Car Hire Auckland to Wellington',
  },
  '/one-way-car-hire/wellington-to-auckland': {
    title: 'One-Way Car Hire Wellington to Auckland | James Blond Rentals',
    description: 'One-way car hire from Wellington to Auckland — 640km up SH1. Pick up in Wellington, drop off in Auckland city or airport.',
    heading: 'One-Way Car Hire Wellington to Auckland',
  },
  '/one-way-car-hire/auckland-to-christchurch': {
    title: 'One-Way Car Hire Auckland to Christchurch | James Blond',
    description: 'One-way car hire from Auckland to Christchurch via the Cook Strait ferry. North-to-South Island road trip with drop-off in Christchurch.',
    heading: 'One-Way Car Hire Auckland to Christchurch',
  },
  '/one-way-car-hire/christchurch-to-auckland': {
    title: 'One-Way Car Hire Christchurch to Auckland | James Blond',
    description: 'One-way car hire from Christchurch to Auckland via the Kaikoura coast and Cook Strait ferry. Drop off in Auckland or Auckland Airport.',
    heading: 'One-Way Car Hire Christchurch to Auckland',
  },
  '/one-way-car-hire/wellington-to-christchurch': {
    title: 'One-Way Car Hire Wellington to Christchurch | James Blond',
    description: 'One-way car hire from Wellington to Christchurch via the Interislander ferry and Kaikoura coast. Easy South Island arrival.',
    heading: 'One-Way Car Hire Wellington to Christchurch',
  },
  '/one-way-car-hire/christchurch-to-wellington': {
    title: 'One-Way Car Hire Christchurch to Wellington | James Blond',
    description: 'One-way car hire from Christchurch to Wellington via Kaikoura and the Cook Strait ferry. Drop off in the capital.',
    heading: 'One-Way Car Hire Christchurch to Wellington',
  },
  '/one-way-car-hire/auckland-to-hamilton': {
    title: 'One-Way Car Hire Auckland to Hamilton | James Blond Rentals',
    description: 'One-way car hire from Auckland to Hamilton — short 125km run down the Waikato Expressway. Pickup in Auckland, drop-off in Hamilton.',
    heading: 'One-Way Car Hire Auckland to Hamilton',
  },
  '/one-way-car-hire/hamilton-to-auckland': {
    title: 'One-Way Car Hire Hamilton to Auckland | James Blond Rentals',
    description: 'One-way car hire from Hamilton to Auckland or Auckland Airport. Quick 125km drive — great for outbound flights and city trips.',
    heading: 'One-Way Car Hire Hamilton to Auckland',
  },
  '/one-way-car-hire/hamilton-to-wellington': {
    title: 'One-Way Car Hire Hamilton to Wellington | James Blond Rentals',
    description: 'One-way car hire from Hamilton to Wellington — 525km down SH1 through Taupo and the Desert Road. Drop off in the capital.',
    heading: 'One-Way Car Hire Hamilton to Wellington',
  },
  '/one-way-car-hire/wellington-to-hamilton': {
    title: 'One-Way Car Hire Wellington to Hamilton | James Blond Rentals',
    description: 'One-way car hire from Wellington to Hamilton — 525km up SH1 through Manawatu and Taupo to the heart of the Waikato.',
    heading: 'One-Way Car Hire Wellington to Hamilton',
  },
};

export const staticPageMetadata: StaticPageMetadata[] = sitemapRoutes.map((route: SitemapRoute) => ({
  ...makeDefaultMetadata(route.path),
  ...overrides[route.path],
  path: route.path,
}));
