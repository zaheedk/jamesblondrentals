// Category display order, taken from the RCM vehicle-category export (the order
// staff see in the booking system): Car, People Mover, Standard Van, Jumbo Van,
// Truck, UTE, TRAILER, with the test category last. The website copy in
// src/lib/booking-category-order.ts and the server copy in
// supabase/functions/_shared/booking-category-order.ts must stay identical;
// tests/category-order.test.ts checks it.
export const CATEGORY_TYPE_ORDER = [
  "Car", "People Mover", "Standard Van", "Jumbo Van", "Truck", "UTE", "TRAILER",
] as const;

export const BOOKING_CATEGORY_ORDER: string[] = [
  // Car
  "Premium 7-Seater SUV",
  "Premium Compact",
  "Premium Compact SUV",
  "Premium Electric Vehicle",
  "Premium Midsize",
  "Premium SUV",
  "Premium Wagon",
  "Standard Economy Wagon",
  "Standard Hybrid",
  "Standard Midsize",
  "Standard Wagon",
  // People Mover
  "Standard 14 Seater",
  "Premium 10 Seat Minibus",
  "Premium 12 Seat Minibus",
  "Premium 8-Seater",
  "Standard 10 Seat Minibus",
  "Standard 11 Seater",
  "Standard 12 Seat Minibus",
  "Standard 8 Seater",
  // Standard Van
  "Premium Cargo Van",
  "Rear Seat Cargo Van",
  "Standard Cargo Van",
  // Jumbo Van
  "High Roof Van",
  "Jumbo Van (Diesel)",
  // Truck
  "10m3 Tail Lift Manual",
  "2 Ton Box ( 9m³)",
  "2 Ton Box ( 9m³) Tail Lift",
  "2 Ton Box (16m³-18m³)",
  "2 Ton Box (9m³ - 12m³)",
  "2 Ton Box (9m³-12m³) Tail Lift",
  "2 Ton Tipper",
  "3 Ton 20m3 Tail Lift Manual",
  "3 Ton Box (16m³-18m³)Tail Lift",
  "3 Ton Box (18m³)",
  "3 Ton Box (19m³-20m³)Tail Lift",
  // UTE
  "Premium Double Cab Ute Diesel",
  "Premium Double Cab Ute Petrol",
  "Single Cab Ute",
  "Single Cab Ute (Diesel)",
  // TRAILER
  "Caged Standard Trailer",
  "Car Transporter Trailer",
  "Furniture Trailer",
  "Luggage Trailer",
  "Standard Trailer",
  // Not a rental category
  "TESTING - Do not rent",
];

const RANK = new Map(BOOKING_CATEGORY_ORDER.map((category, index) => [category, index]));

export function categoryRank(category: string): number {
  return RANK.has(category) ? RANK.get(category)! : BOOKING_CATEGORY_ORDER.length;
}

export function compareBookingCategories(a: string, b: string): number {
  const byOrder = categoryRank(a) - categoryRank(b);
  return byOrder !== 0 ? byOrder : a.localeCompare(b);
}
