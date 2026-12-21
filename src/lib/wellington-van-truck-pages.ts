import vanHero from '@/assets/cargo-van-south-auckland-skyline.jpg';
import vanInterior from '@/assets/cargo-van-interior-south-auckland.jpg';
import vanFleet from '@/assets/south-auckland-cargo-van-fleet.jpg';
import truckMoving from '@/assets/family-unloading-removal-truck.jpg';
import truckBoxes from '@/assets/truck-moving-boxes-household-items.jpg';
import truckLoading from '@/assets/truck-open-doors-loading-boxes.jpg';
import couplemoving from '@/assets/couple-moving-boxes-truck.jpg';

export type WellingtonPageKind = 'van' | 'truck';

export interface WellingtonSubPage {
  slug: string;
  path: string;
  kind: WellingtonPageKind;
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  h1: string;
  intro: string;
  heroImage: string;
  heroAlt: string;
  fromPrice: string;
  recommendedSlug: string;
  recommendedName: string;
  useCases: { title: string; description: string }[];
  faqs: { question: string; answer: string }[];
  bodyParagraphs: string[];
  breadcrumbLabel: string;
  locationName: string;
}

const baseFaqs = [
  {
    question: 'Do I need a special licence?',
    answer:
      'Our vans and 2-tonne trucks can be driven on a standard New Zealand Class 1 car licence. All our trucks up to 18m³ — including the 16m³ and 18m³ 3-tonne models — can be driven on a standard Class 1 car licence. Only the 19–20m³ truck requires a Class 2 licence.',
  },
  {
    question: 'Is there a one-way drop-off available?',
    answer:
      'Yes. One-way van and truck hire between our Wellington branch and other North or South Island locations is available on request when you book.',
  },
];

export const wellingtonVanTruckPages: WellingtonSubPage[] = [
  // ============== VAN SATELLITES ==============
  {
    slug: 'van-hire-wellington-airport',
    path: '/van-hire-wellington-airport',
    kind: 'van',
    metaTitle: 'Van Hire Wellington Airport — Cargo & Jumbo Vans on Arrival',
    metaDescription:
      'Van rental near Wellington Airport for arriving travellers, families and trades. Cargo vans, jumbo vans and minibuses, quick pickup from our Te Aro branch.',
    eyebrow: 'Wellington Airport · Vans',
    h1: 'Van Hire near Wellington Airport',
    intro:
      'Land at WLG and pick up a van the same hour. Our Te Aro branch is a short ride from Wellington Airport, with cargo vans, jumbo vans and 12-seat minibuses ready to drive away.',
    heroImage: vanHero,
    heroAlt: 'Van rental at Wellington Airport',
    fromPrice: '$95',
    recommendedSlug: '/fleet/vans/standard-van',
    recommendedName: 'Standard Cargo Van',
    locationName: 'Wellington Airport',
    breadcrumbLabel: 'Van Hire Wellington Airport',
    useCases: [
      { title: 'Arriving for a tour or wedding', description: 'Pick up a jumbo van or 12-seat minibus and head straight to Martinborough, the Wairarapa or the Kāpiti Coast.' },
      { title: 'Trades flying in for a project', description: 'Cargo van waiting on arrival — sized for tools, materials and a tight Wellington parking spot.' },
      { title: 'One-way drop in another city', description: 'Drive north to Auckland or south to Christchurch (via the ferry) and drop the van at the next branch — one-way hire available on request.' },
    ],
    faqs: [
      {
        question: 'How do I get from Wellington Airport to your branch?',
        answer:
          'Our Te Aro branch is around 10 minutes from Wellington Airport (WLG) by taxi or rideshare. Call the branch when you land and we\'ll have the van ready.',
      },
      {
        question: 'Can I pick up a van after a late flight?',
        answer:
          'After-hours and late-flight pickups can be arranged in advance — give the Wellington branch a call when you book.',
      },
      ...baseFaqs,
    ],
    bodyParagraphs: [
      'Wellington Airport is the front door to the lower North Island, and arriving travellers often need a van rather than a car — for golf bags, for trade tools, for a touring group, or for a one-way drive north. Our Wellington van fleet sits minutes from the WLG terminal in Te Aro.',
      'Standard cargo vans, long-wheelbase jumbo vans and 12-seat minibuses are all available, all on a Class 1 car licence and all automatic.',
    ],
  },
  {
    slug: 'van-hire-lower-hutt',
    path: '/van-hire-lower-hutt',
    kind: 'van',
    metaTitle: 'Van Hire Lower Hutt — Cargo & Moving Vans from Te Aro Branch',
    metaDescription:
      'Van hire serving Lower Hutt, Petone and the Hutt Valley. Cargo, jumbo and 12-seat vans from our Wellington Te Aro branch — quick collection via SH2.',
    eyebrow: 'Hutt Valley · Lower Hutt',
    h1: 'Van Hire in Lower Hutt',
    intro:
      'Lower Hutt and the wider Hutt Valley sit a 15-minute drive from our Te Aro branch via SH2. Pick up a cargo van, jumbo van or 12-seat minibus and head straight back out to Petone, Naenae or Stokes Valley.',
    heroImage: vanFleet,
    heroAlt: 'Van hire for Lower Hutt and Hutt Valley customers',
    fromPrice: '$95',
    recommendedSlug: '/fleet/vans/standard-van',
    recommendedName: 'Standard Cargo Van',
    locationName: 'Lower Hutt',
    breadcrumbLabel: 'Van Hire Lower Hutt',
    useCases: [
      { title: 'Hutt Valley tradies', description: 'Daily and weekly cargo van hire for jobs across Petone, Naenae, Wainuiomata and Upper Hutt.' },
      { title: 'House & flat moves', description: 'Jumbo van plus hand trolley for moves between Petone, Lower Hutt and the inner city.' },
      { title: 'Sports clubs & schools', description: '12-seat minibus for Saturday-sport runs and weekend trips out of the Hutt.' },
    ],
    faqs: [
      {
        question: 'Do you have a Lower Hutt branch?',
        answer:
          'Our nearest branch is in Te Aro, Wellington — about 15 minutes from Lower Hutt via SH2. We regularly serve Petone, Lower Hutt, Naenae, Wainuiomata and Upper Hutt from there.',
      },
      ...baseFaqs,
    ],
    bodyParagraphs: [
      'The Hutt Valley packs a lot of trade work, suburban moving and weekend furniture runs into a relatively small area, and the short hop down SH2 means our Te Aro fleet is a practical alternative to driving further afield. Most jobs out here are van jobs, not truck jobs.',
      'Hire a cargo van, jumbo van or 12-seat minibus from our Wellington branch and you\'ll be back in Lower Hutt inside half an hour.',
    ],
  },
  {
    slug: 'van-hire-porirua',
    path: '/van-hire-porirua',
    kind: 'van',
    metaTitle: 'Van Hire Porirua — Cargo & Moving Vans from Wellington',
    metaDescription:
      'Van hire for Porirua, Tawa, Whitby and Cannons Creek. Cargo vans, jumbo vans and 12-seat minibuses from our Wellington Te Aro branch.',
    eyebrow: 'Wellington Region · Porirua',
    h1: 'Van Hire in Porirua',
    intro:
      'Porirua sits 20 minutes north of our Te Aro branch on SH1. Pick up a cargo van, jumbo van or 12-seat minibus and you\'ll be back in Porirua, Tawa or Whitby inside the hour.',
    heroImage: vanHero,
    heroAlt: 'Van hire for Porirua customers',
    fromPrice: '$95',
    recommendedSlug: '/fleet/vans/standard-van',
    recommendedName: 'Standard Cargo Van',
    locationName: 'Porirua',
    breadcrumbLabel: 'Van Hire Porirua',
    useCases: [
      { title: 'Porirua & Tawa trades', description: 'Cargo van hire for sparkies, plumbers, builders and couriers working across the northern suburbs.' },
      { title: 'Subdivision & first-home moves', description: 'Jumbo van for moves around Whitby, Aotea, Pāuatahanui and Plimmerton.' },
      { title: 'Marae, church & community groups', description: '12-seat minibus for weekend trips, hui and sports runs.' },
    ],
    faqs: [
      {
        question: 'Do you have a Porirua branch?',
        answer:
          'Our nearest branch is in Te Aro, Wellington, around 20 minutes south of Porirua via SH1. We serve Porirua, Tawa, Whitby, Plimmerton and the wider region from there.',
      },
      ...baseFaqs,
    ],
    bodyParagraphs: [
      'Porirua has grown into one of Wellington\'s busiest commuter and trade hubs — and a lot of those jobs need a van. SH1 makes the trip from Te Aro a quick 20-minute run, with motorway parking and a fleet sized for tight suburban driveways.',
      'Cargo vans for trades, jumbo vans for moves, and 12-seat minibuses for group trips — all available from our Wellington branch.',
    ],
  },
  {
    slug: 'van-hire-kapiti-coast',
    path: '/van-hire-kapiti-coast',
    kind: 'van',
    metaTitle: 'Van Hire Kapiti Coast — Paraparaumu, Waikanae & Otaki Van Rental',
    metaDescription:
      'Van hire serving the Kāpiti Coast — Paraparaumu, Waikanae, Raumati and Ōtaki. Cargo, jumbo and 12-seat vans from our Wellington Te Aro branch.',
    eyebrow: 'Wellington Region · Kāpiti Coast',
    h1: 'Van Hire on the Kāpiti Coast',
    intro:
      'Paraparaumu, Waikanae, Raumati and Ōtaki are a 40-minute drive up the Kāpiti Expressway from our Te Aro branch. Pick up a van and you\'ll be on the coast inside the hour.',
    heroImage: vanFleet,
    heroAlt: 'Van hire for Kapiti Coast customers',
    fromPrice: '$95',
    recommendedSlug: '/fleet/vans/jumbo-van',
    recommendedName: 'Jumbo Van',
    locationName: 'Kāpiti Coast',
    breadcrumbLabel: 'Van Hire Kapiti Coast',
    useCases: [
      { title: 'Kāpiti trades & deliveries', description: 'Cargo van hire for projects across Paraparaumu, Waikanae and Ōtaki.' },
      { title: 'Bach & beach-house moves', description: 'Jumbo van for furniture and white-ware runs between Wellington and the coast.' },
      { title: 'Group trips & retreats', description: '12-seat minibus for weekend retreats, family weddings and surf-trip crews.' },
    ],
    faqs: [
      {
        question: 'How long is the drive from Wellington to Paraparaumu?',
        answer:
          'Around 40 minutes via the Kāpiti Expressway, traffic depending. Most customers find it a comfortable out-and-back morning collection.',
      },
      ...baseFaqs,
    ],
    bodyParagraphs: [
      'The Kāpiti Coast is increasingly a Wellington suburb with a 40-minute commute, and the Kāpiti Expressway has made our Te Aro fleet a practical choice for Paraparaumu, Waikanae and Ōtaki customers. Whether it\'s a bach refit, a beach move or a Kāpiti Island day-trip, a van is usually the right tool.',
      'Cargo vans, jumbo vans and 12-seat minibuses are all available from our Wellington branch — and one-way drops further north can be arranged on request.',
    ],
  },

  // ============== TRUCK SATELLITES ==============
  {
    slug: 'truck-hire-lower-hutt',
    path: '/truck-hire-lower-hutt',
    kind: 'truck',
    metaTitle: 'Truck Hire Lower Hutt — Moving & Furniture Trucks from Wellington',
    metaDescription:
      'Truck hire serving Lower Hutt, Petone and the Hutt Valley. 2 and 3 tonne box trucks from our Wellington Te Aro branch — car licence for 2-tonne models; confirm 3-tonne requirements.',
    eyebrow: 'Hutt Valley · Lower Hutt',
    h1: 'Truck Hire in Lower Hutt',
    intro:
      'Lower Hutt, Petone and the Hutt Valley sit a short drive down SH2 from our Te Aro branch. Hire a 2 or 3-tonne box truck for moving day and you\'ll be parked outside your Petone or Naenae place inside half an hour.',
    heroImage: truckBoxes,
    heroAlt: 'Box truck for hire serving Lower Hutt',
    fromPrice: '$129',
    recommendedSlug: '/fleet/trucks/2-tonne-box-12m3',
    recommendedName: '2 Tonne Box Truck (12 m³)',
    locationName: 'Lower Hutt',
    breadcrumbLabel: 'Truck Hire Lower Hutt',
    useCases: [
      { title: 'Hutt Valley house moves', description: 'Box trucks sized for two and three-bedroom moves across Petone, Naenae, Wainuiomata and Stokes Valley.' },
      { title: 'Furniture pickups', description: 'Single-trip runs to Wellington warehouses for new lounge, bedroom or dining furniture.' },
      { title: 'Garage & estate clear-outs', description: 'Big enough to clear a Hutt Valley garage in one or two trips to the transfer station.' },
    ],
    faqs: [
      {
        question: 'Do you have a Lower Hutt truck branch?',
        answer:
          'Our nearest branch is in Te Aro, Wellington — about 15 minutes from Lower Hutt via SH2. We serve Petone, Lower Hutt, Naenae, Wainuiomata and Upper Hutt from there.',
      },
      {
        question: 'Can I drive your trucks on a car licence?',
        answer:
          'Our 2-tonne trucks can be driven on a standard Class 1 car licence. All our trucks up to 18m³ — including the 16m³ and 18m³ 3-tonne models — can be driven on a standard Class 1 car licence. Only the 19–20m³ truck requires a Class 2 licence.',
      },
      ...baseFaqs,
    ],
    bodyParagraphs: [
      'The Hutt Valley does a steady volume of house moves, furniture pickups and dump runs, and the short hop down SH2 makes our Wellington truck fleet a practical alternative to driving across town. Most Hutt jobs are box-truck jobs — 2-tonne for one and two-bedroom moves, 3-tonne for family-sized loads.',
      'Hire a moving truck from Te Aro and you\'ll be in Petone, Lower Hutt or Upper Hutt inside half an hour.',
    ],
  },
  {
    slug: 'truck-hire-porirua',
    path: '/truck-hire-porirua',
    kind: 'truck',
    metaTitle: 'Truck Hire Porirua — Moving Trucks from Wellington',
    metaDescription:
      'Truck hire for Porirua, Tawa, Whitby and Cannons Creek. 2 and 3 tonne box trucks from our Wellington Te Aro branch — car licence for 2-tonne models; confirm 3-tonne requirements.',
    eyebrow: 'Wellington Region · Porirua',
    h1: 'Truck Hire in Porirua',
    intro:
      'Porirua and the northern suburbs are 20 minutes up SH1 from our Te Aro branch. Hire a 2 or 3-tonne box truck and you\'ll be back in Porirua, Tawa or Whitby inside the hour — ready to move.',
    heroImage: truckLoading,
    heroAlt: 'Box truck for hire serving Porirua',
    fromPrice: '$129',
    recommendedSlug: '/fleet/trucks/3-tonne-box-19m3',
    recommendedName: '3 Tonne Box Truck (19 m³)',
    locationName: 'Porirua',
    breadcrumbLabel: 'Truck Hire Porirua',
    useCases: [
      { title: 'Subdivision & first-home moves', description: '18–19 m³ box trucks sized for new-build moves around Whitby, Aotea and Plimmerton.' },
      { title: 'Family house moves', description: 'Two and three-bedroom moves across Tawa, Porirua and Cannons Creek.' },
      { title: 'Bulk pickups & dump runs', description: 'Single-trip transfer-station runs and bulky-item pickups across the northern suburbs.' },
    ],
    faqs: [
      {
        question: 'Do you have a Porirua branch?',
        answer:
          'Our nearest branch is in Te Aro, Wellington — around 20 minutes south via SH1. We serve Porirua, Tawa, Whitby, Plimmerton and the wider region from there.',
      },
      ...baseFaqs,
    ],
    bodyParagraphs: [
      'Porirua keeps adding new homes, new families and new moving jobs to the calendar — and SH1 puts our Wellington truck fleet within easy reach. Most Porirua moves fit a 2-tonne box truck; family moves and bigger subdivisions step up to the 3-tonne range.',
      'Our trucks can be picked up from our Te Aro branch. Car licence for 2-tonne models. All our trucks up to 18m³ — including the 16m³ and 18m³ 3-tonne models — can be driven on a standard Class 1 car licence. Only the 19–20m³ truck requires a Class 2 licence.',
    ],
  },
];

export const getWellingtonSubPageBySlug = (slug: string) =>
  wellingtonVanTruckPages.find((p) => p.slug === slug);