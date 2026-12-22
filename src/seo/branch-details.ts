// One source for branch facts shown on city pages and written into the
// initial HTML that search engines and AI assistants read.
export interface BranchFaq {
  question: string;
  answer: string;
}

export interface BranchDetails {
  key: 'hamilton' | 'wellington' | 'christchurchCentral' | 'christchurchAirport' | 'aucklandWest' | 'aucklandAirport' | 'aucklandEast';
  name: string;
  city: string;
  street: string;
  suburb: string;
  /** Left out where the website does not publish one. */
  postalCode?: string;
  phoneDisplay: string;
  telephone: string;
  /** schema.org days the branch is open */
  openDays: string[];
  opens: string;
  closes: string;
  hoursText: string;
  contactPath: string;
  vehiclePages: { label: string; path: string }[];
  /** Added to the address answer in cities with more than one branch. */
  otherBranchNote?: string;
}

const SITE_URL = 'https://www.jamesblond.co.nz';
const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const aucklandPages = [
  { label: 'Truck hire Auckland', path: '/auckland-truck-rentals-hire' },
  { label: 'Van hire Auckland', path: '/van-hire-auckland' },
  { label: 'Car hire Auckland', path: '/car-hire-auckland' },
  { label: 'Car rental West Auckland', path: '/west-auckland-car-hire' },
  { label: 'Long-term car rental Auckland', path: '/long-term-car-hire-auckland' },
  { label: 'Auckland Airport car rental', path: '/auckland-airport-car-rentals' },
  { label: 'Car and van hire East Auckland', path: '/car-van-hire-east-auckland' },
  { label: 'Minibus hire Auckland', path: '/auckland-minibus-hire' },
  { label: 'Trailer hire Auckland', path: '/trailer-hire-auckland' },
];

export const branches: Record<BranchDetails['key'], BranchDetails> = {
  hamilton: {
    key: 'hamilton',
    name: 'James Blond Rentals Hamilton',
    city: 'Hamilton',
    street: '17 Bandon Street',
    suburb: 'Frankton',
    postalCode: '3204',
    phoneDisplay: '0800 525 663',
    telephone: '+64800525663',
    openDays: ALL_DAYS,
    opens: '08:00',
    closes: '17:00',
    hoursText: 'Monday to Sunday, 8am to 5pm',
    contactPath: '/contact/hamilton',
    vehiclePages: [
      { label: 'Truck hire Hamilton', path: '/truck-hire-hamilton' },
      { label: 'Van hire Hamilton', path: '/van-hire-hamilton' },
      { label: 'Car rental Hamilton', path: '/car-hire-hamilton' },
      { label: 'Trailer hire Hamilton', path: '/trailer-hire-hamilton' },
      { label: 'Minibus hire Hamilton', path: '/hamilton-minibus-hire' },
    ],
  },
  wellington: {
    key: 'wellington',
    name: 'James Blond Rentals Wellington',
    city: 'Wellington',
    street: '24 Abel Smith Street',
    suburb: 'Te Aro',
    postalCode: '6011',
    phoneDisplay: '0800 525 663',
    telephone: '+64800525663',
    openDays: ALL_DAYS.slice(0, 6),
    opens: '08:00',
    closes: '17:00',
    hoursText: 'Monday to Saturday, 8am to 5pm (closed Sunday)',
    contactPath: '/contact/wellington',
    vehiclePages: [
      { label: 'Truck hire Wellington', path: '/truck-hire-wellington' },
      { label: 'Van hire Wellington', path: '/van-hire-wellington' },
      { label: 'Car hire Wellington', path: '/car-rental-wellington-new-zealand' },
      { label: '12 seater van and minibus hire Wellington', path: '/12-seater-van-hire-wellington' },
      { label: 'Trailer hire Wellington', path: '/trailer-hire-wellington' },
    ],
  },
  christchurchCentral: {
    key: 'christchurchCentral',
    name: 'James Blond Rentals Christchurch Central',
    city: 'Christchurch',
    street: '515 Moorhouse Avenue',
    suburb: 'Waltham',
    postalCode: '8011',
    phoneDisplay: '0800 525 663',
    telephone: '+64800525663',
    openDays: ALL_DAYS,
    opens: '08:00',
    closes: '17:00',
    hoursText: 'Monday to Sunday, 8am to 5pm',
    contactPath: '/contact/christchurch-central',
    vehiclePages: [
      { label: 'Truck hire Christchurch', path: '/truck-hire-christchurch' },
      { label: 'Van hire Christchurch', path: '/van-hire-christchurch' },
      { label: 'Car hire Christchurch', path: '/car-hire-christchurch' },
      { label: '12 seater van and minibus hire Christchurch', path: '/12-seater-van-hire-christchurch' },
      { label: 'Trailer hire Christchurch', path: '/trailer-hire-christchurch' },
      { label: 'Christchurch Airport branch', path: '/airport/christchurch' },
    ],
    otherBranchNote: 'Christchurch also has an airport branch at 25 Logistics Drive, Harewood. Choose your pickup branch when you search.',
  },
  christchurchAirport: {
    key: 'christchurchAirport',
    name: 'James Blond Rentals Christchurch Airport',
    city: 'Christchurch',
    street: '25 Logistics Drive',
    suburb: 'Harewood',
    postalCode: '8544',
    phoneDisplay: '0800 525 663',
    telephone: '+64800525663',
    openDays: ALL_DAYS,
    opens: '08:00',
    closes: '17:00',
    hoursText: 'Monday to Sunday, 8am to 5pm',
    contactPath: '/contact/christchurch',
    vehiclePages: [
      { label: 'Truck hire Christchurch', path: '/truck-hire-christchurch' },
      { label: 'Van hire Christchurch', path: '/van-hire-christchurch' },
      { label: 'Car hire Christchurch', path: '/car-hire-christchurch' },
      { label: '12 seater van and minibus hire Christchurch', path: '/12-seater-van-hire-christchurch' },
      { label: 'Trailer hire Christchurch', path: '/trailer-hire-christchurch' },
      { label: 'Christchurch Central branch', path: '/contact/christchurch-central' },
    ],
    otherBranchNote: 'Christchurch also has a central city branch at 515 Moorhouse Avenue, Waltham. Choose your pickup branch when you search.',
  },
  aucklandWest: {
    key: 'aucklandWest',
    name: 'James Blond Rentals West Auckland',
    city: 'Auckland',
    street: '4004 Great North Road',
    suburb: 'Glen Eden',
    postalCode: '0602',
    phoneDisplay: '0800 525 663',
    telephone: '+64800525663',
    openDays: ALL_DAYS,
    opens: '08:00',
    closes: '17:00',
    hoursText: 'Monday to Sunday, 8am to 5pm',
    contactPath: '/contact/auckland',
    vehiclePages: [
      ...aucklandPages,
      { label: 'Auckland Airport branch', path: '/contact/auckland-airport' },
      { label: 'Mt Wellington branch', path: '/contact/mt-wellington' },
    ],
    otherBranchNote: 'Auckland also has branches at 203 Kirkbride Road, Māngere, near Auckland Airport, and 6C McLennan Road, Mt Wellington, which hires cars and vans only. Choose your pickup branch when you search.',
  },
  aucklandAirport: {
    key: 'aucklandAirport',
    name: 'James Blond Rentals Auckland Airport',
    city: 'Auckland',
    street: '203 Kirkbride Road',
    suburb: 'Māngere',
    postalCode: '2022',
    phoneDisplay: '0800 525 663',
    telephone: '+64800525663',
    openDays: ALL_DAYS,
    opens: '08:00',
    closes: '17:00',
    hoursText: 'Monday to Sunday, 8am to 5pm',
    contactPath: '/contact/auckland-airport',
    vehiclePages: [
      ...aucklandPages,
      { label: 'West Auckland branch', path: '/contact/auckland' },
      { label: 'Mt Wellington branch', path: '/contact/mt-wellington' },
    ],
    otherBranchNote: 'Auckland also has branches at 4004 Great North Road, Glen Eden, and 6C McLennan Road, Mt Wellington. Choose your pickup branch when you search.',
  },
  aucklandEast: {
    key: 'aucklandEast',
    name: 'James Blond Rentals East Auckland',
    city: 'Auckland',
    street: '6C McLennan Road',
    suburb: 'Mt Wellington',
    phoneDisplay: '0800 525 663',
    telephone: '+64800525663',
    openDays: ALL_DAYS,
    opens: '08:00',
    closes: '17:00',
    hoursText: 'Monday to Sunday, 8am to 5pm',
    contactPath: '/contact/mt-wellington',
    vehiclePages: [
      ...aucklandPages,
      { label: 'West Auckland branch', path: '/contact/auckland' },
      { label: 'Auckland Airport branch', path: '/contact/auckland-airport' },
    ],
    otherBranchNote: 'This branch hires cars and vans only; trucks are collected from 4004 Great North Road, Glen Eden. Auckland also has a branch at 203 Kirkbride Road, Māngere, near Auckland Airport.',
  },
};

type VehicleKind = 'truck' | 'van' | 'car' | 'minibus' | 'trailer' | 'branch';

const branchPages: Record<string, { branch: BranchDetails['key']; kind: VehicleKind }> = {
  '/vehicle-hire-hamilton': { branch: 'hamilton', kind: 'branch' },
  '/contact/hamilton': { branch: 'hamilton', kind: 'branch' },
  '/truck-hire-hamilton': { branch: 'hamilton', kind: 'truck' },
  '/van-hire-hamilton': { branch: 'hamilton', kind: 'van' },
  '/car-hire-hamilton': { branch: 'hamilton', kind: 'car' },
  '/trailer-hire-hamilton': { branch: 'hamilton', kind: 'trailer' },
  '/hamilton-minibus-hire': { branch: 'hamilton', kind: 'minibus' },
  '/contact/wellington': { branch: 'wellington', kind: 'branch' },
  '/truck-hire-wellington': { branch: 'wellington', kind: 'truck' },
  '/van-hire-wellington': { branch: 'wellington', kind: 'van' },
  '/car-rental-wellington-new-zealand': { branch: 'wellington', kind: 'car' },
  '/trailer-hire-wellington': { branch: 'wellington', kind: 'trailer' },
  '/12-seater-van-hire-wellington': { branch: 'wellington', kind: 'minibus' },
  '/contact/christchurch-central': { branch: 'christchurchCentral', kind: 'branch' },
  '/truck-hire-christchurch': { branch: 'christchurchCentral', kind: 'truck' },
  '/van-hire-christchurch': { branch: 'christchurchCentral', kind: 'van' },
  '/trailer-hire-christchurch': { branch: 'christchurchCentral', kind: 'trailer' },
  '/12-seater-van-hire-christchurch': { branch: 'christchurchCentral', kind: 'minibus' },
  '/contact/christchurch': { branch: 'christchurchAirport', kind: 'branch' },
  '/airport/christchurch': { branch: 'christchurchAirport', kind: 'branch' },
  '/car-hire-christchurch': { branch: 'christchurchAirport', kind: 'car' },
  '/contact/auckland': { branch: 'aucklandWest', kind: 'branch' },
  '/auckland-truck-rentals-hire': { branch: 'aucklandWest', kind: 'truck' },
  '/west-auckland-truck-rentals-hire': { branch: 'aucklandWest', kind: 'truck' },
  '/van-hire-auckland': { branch: 'aucklandWest', kind: 'van' },
  '/west-auckland-van-hire': { branch: 'aucklandWest', kind: 'van' },
  '/west-auckland-cargo-van-rentals-hire': { branch: 'aucklandWest', kind: 'van' },
  '/car-hire-auckland': { branch: 'aucklandWest', kind: 'car' },
  '/west-auckland-car-hire': { branch: 'aucklandWest', kind: 'car' },
  '/long-term-car-hire-auckland': { branch: 'aucklandWest', kind: 'car' },
  '/contact/auckland-airport': { branch: 'aucklandAirport', kind: 'branch' },
  '/airport/auckland': { branch: 'aucklandAirport', kind: 'branch' },
  '/auckland-airport-car-rentals': { branch: 'aucklandAirport', kind: 'car' },
  // Commercial vehicles return to city branches, so this page carries no return answer.
  '/auckland-airport-cargo-van-rentals-hire': { branch: 'aucklandAirport', kind: 'branch' },
  '/auckland-airport-minibus-rentals-hire': { branch: 'aucklandAirport', kind: 'minibus' },
  '/contact/mt-wellington': { branch: 'aucklandEast', kind: 'branch' },
  '/car-van-hire-east-auckland': { branch: 'aucklandEast', kind: 'branch' },
};

export const branchForPath = (path: string): BranchDetails | undefined => {
  const page = branchPages[path];
  return page ? branches[page.branch] : undefined;
};

export const branchAddress = (branch: BranchDetails) =>
  `${branch.street}, ${branch.suburb}, ${branch.city}${branch.postalCode ? ` ${branch.postalCode}` : ''}`;

const kindFaqs = (branch: BranchDetails, kind: VehicleKind): BranchFaq[] => {
  const city = branch.city;
  switch (kind) {
    case 'truck':
      return [
        {
          question: `What licence do I need to hire a truck in ${city}?`,
          answer: 'All our trucks up to 18m³, including the 16m³ and 18m³ 3-tonne models, can be driven on a standard Class 1 car licence. Only the 19–20m³ truck requires a Class 2 licence.',
        },
        {
          question: `Do you hire furniture and moving trucks in ${city}?`,
          answer: `Yes. The same ${city} trucks are hired for house moves, furniture pickups and business deliveries, and tail-lift trucks are available. Search your dates online to see which sizes are free.`,
        },
        {
          question: `Is there a midweek discount on truck hire in ${city}?`,
          answer: 'Eligible trucks and jumbo vans are 50% off the hire rate Monday to Thursday for hires of four hours or more. See the midweek truck and van deal for the vehicles and conditions.',
        },
        {
          question: 'Where do I return a hire truck?',
          answer: `Trucks and other commercial vehicles are returned to the ${branch.suburb} branch during opening hours.`,
        },
      ];
    case 'van':
      return [
        {
          question: `What licence do I need to hire a van in ${city}?`,
          answer: 'Cargo vans and jumbo vans are driven on a standard Class 1 car licence.',
        },
        {
          question: `Is there a midweek discount on van hire in ${city}?`,
          answer: 'Eligible jumbo vans and trucks are 50% off the hire rate Monday to Thursday for hires of four hours or more. See the midweek truck and van deal for the vehicles and conditions.',
        },
        {
          question: 'Where do I return a hire van?',
          answer: `Cargo vans and other commercial vehicles are returned to the ${branch.suburb} branch during opening hours.`,
        },
      ];
    case 'minibus':
      return [
        {
          question: `How much is 12 seater van or minibus hire in ${city}?`,
          answer: 'Minibus and 12-seater rates change with demand and season, so they are quoted for your dates rather than published. Schools pay a flat $210 per day for a 12-seater. Search your dates online or call 0800 525 663.',
        },
        {
          question: 'What licence do I need for a 12 seater van?',
          answer: 'A standard Class 1 car licence, or a valid overseas equivalent.',
        },
      ];
    case 'car':
      return [
        {
          question: `How do I get a price for car hire in ${city}?`,
          answer: `Search your dates online for live prices and availability at the ${branch.suburb} branch. Economy cars, family cars and SUVs are listed with the price for your hire.`,
        },
      ];
    default:
      return [];
  }
};

export const branchFaqsForPath = (path: string): BranchFaq[] => {
  const page = branchPages[path];
  if (!page) return [];
  const branch = branches[page.branch];
  const sunday = branch.openDays.includes('Sunday')
    ? ''
    : ` The ${branch.city} city branch is closed on Sundays, so there are no Sunday pickups or returns there.`;
  return [
    {
      question: `Where is James Blond Rentals in ${branch.city}?`,
      answer: `Vehicles are collected from ${branchAddress(branch)}. Phone ${branch.phoneDisplay}.${branch.otherBranchNote ? ` ${branch.otherBranchNote}` : ''}`,
    },
    {
      question: `What are the ${branch.city} branch opening hours?`,
      answer: `${branch.hoursText}.${sunday}`,
    },
    {
      question: `Can I pick up a vehicle the same day in ${branch.city}?`,
      answer: 'Yes. Same-day pickup is available, subject to vehicle availability and branch opening hours. Book online to check live availability or call 0800 525 663.',
    },
    ...kindFaqs(branch, page.kind),
    {
      question: 'What do I need to bring when I collect the vehicle?',
      answer: "A full, valid driver's licence (in English or with an approved translation) and a credit or debit card for the bond. Prepaid cards are not accepted. Drivers must be at least 21 years old.",
    },
  ];
};

export const branchJsonLd = (path: string): Record<string, unknown> | undefined => {
  const branch = branchForPath(path);
  if (!branch) return undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'AutoRental',
    '@id': `${SITE_URL}${branch.contactPath}#branch`,
    name: branch.name,
    url: `${SITE_URL}${path}`,
    telephone: branch.telephone,
    address: {
      '@type': 'PostalAddress',
      streetAddress: branch.street,
      addressLocality: branch.suburb,
      addressRegion: branch.city,
      postalCode: branch.postalCode,
      addressCountry: 'NZ',
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: branch.openDays,
        opens: branch.opens,
        closes: branch.closes,
      },
    ],
    areaServed: { '@type': 'City', name: branch.city },
    parentOrganization: { '@type': 'Organization', name: 'James Blond Rentals', url: SITE_URL },
  };
};
