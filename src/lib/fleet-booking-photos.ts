import premiumMinibusPhoto from "@/assets/fleet-premium-12-seat.jpg.asset.json";

interface FleetPhoto { src:string; model:string; sourcePage:string }
const photo=(file:string,model:string,sourcePage:string):FleetPhoto=>({src:`/lovable-uploads/${file}.png`,model,sourcePage});
// Explicit category matches only: no vehicle-type fallback to an unrelated photo.
const photos:Record<string,FleetPhoto>={
  "Premium Compact":photo("e7217b00-38b3-40d6-9ef7-fdc2760ee602","Suzuki Swift","/fleet/cars/premium-economy"),
  "Premium Midsize":photo("88ff5179-c7dc-499f-9b7d-e3d934ec686c","Toyota Corolla Hatch","/fleet/cars/premium-midsize"),
  "Premium Wagon":photo("9b8d1865-27f0-467a-a59e-aff51e626e79","Toyota Corolla Wagon","/fleet/cars"),
  "Standard Wagon":photo("9b8d1865-27f0-467a-a59e-aff51e626e79","Toyota Corolla Wagon","/fleet/cars"),
  "Premium Compact SUV":photo("bdb0efeb-afa5-4ce7-b1fc-aace84a0222f","Kia Seltos","/fleet/cars/premium-compact-suv"),
  "Premium SUV":photo("841454d4-8948-4c3b-ad99-d73b843deee8","Kia Sportage","/fleet/cars/premium-2wd-suv"),
  "Premium 7-Seater SUV":photo("2aa5cc60-af01-4571-864b-f2955d9e129b","Kia Sorento","/fleet/cars/premium-seven-seat-suv"),
  "Premium 8-Seater":photo("aea09399-eccd-4a25-801d-c8cb2cd4cd9b","Kia Carnival","/people-mover"),
  "Standard 8 Seater":photo("959f182c-4210-4140-a46a-86ced485f4bd","Toyota Estima","/fleet/minibus"),
  "Premium Cargo Van":photo("3cb301ec-ead2-492a-a9a0-3361c1876b76","Toyota Hiace","/fleet/vans/premium-van"),
  "Standard Cargo Van":photo("40c4c11d-0a27-40d6-9c5c-3fdbb1c138a0","Toyota Hiace","/fleet/vans/standard-van"),
  "Rear Seat Cargo Van":photo("7924107a-afb6-4c13-aa1d-8dba18465760","Toyota Hiace rear-seat van","/fleet/vans/standard-rear-seat-van"),
  "Jumbo Van (Diesel)":photo("2af57e90-ce77-4175-9a7f-c4473147c071","Fiat Ducato / Ford Transit","/fleet/vans/jumbo-van"),
  "Standard 10 Seat Minibus":photo("f40953dd-07c7-405f-a446-bbb6de3b2aac","Toyota Hiace ZL","/fleet/minibus/10-seat-minibus"),
  "Premium 10 Seat Minibus":photo("f40953dd-07c7-405f-a446-bbb6de3b2aac","Toyota Hiace ZL","/fleet/minibus/10-seat-minibus"),
  "Standard 12 Seat Minibus":photo("bdd5521d-5fab-4187-8d79-fcf80b3f46db","Toyota Hiace ZX","/fleet/minibus/12-seat-minibus"),
  "Premium 12 Seat Minibus":{src:premiumMinibusPhoto.url,model:"LDV Deliver 9",sourcePage:"/fleet/minibus/premium-12-seat-minibus"},
  "2 Ton Box (9m³ - 12m³)":photo("072db196-b7e0-4726-bd11-9dd208534e9e","2-tonne box truck","/fleet/trucks/2-tonne-box-9m3"),
  "2 Ton Box (9m³-12m³) Tail Lift":photo("d4f3f3f9-68b5-425e-83e7-7e468c0da49f","2-tonne tail-lift truck","/fleet/trucks/2-tonne-box-12m3-tail"),
  "2 Ton Box (16m³-18m³)":photo("a00bb0d9-fccc-4d69-a9ab-28d894f74538","2-tonne 16m³ box truck","/fleet/trucks/2-tonne-box-16m3"),
  "3 Ton Box (16m³-18m³)Tail Lift":photo("4506c6fc-4eef-4997-a040-7482f1872bab","3-tonne 18m³ tail-lift truck","/fleet/trucks/3-tonne-box-18m3"),
  "3 Ton Box (19m³-20m³)Tail Lift":photo("e4f29c45-82c9-460d-a508-4abd64ca9dd4","3-tonne 19m³ tail-lift truck","/fleet/trucks/3-tonne-box-19m3"),
  "2 Ton Tipper":photo("ca896f7e-9bda-4926-b23c-e80cbeb348cb","2-tonne tipper","/fleet/trucks/2-tonne-tipper"),
  "Premium Double Cab Ute Petrol":photo("6213906e-4949-494b-b006-8d6e516cdd9a","Toyota Hilux double cab","/fleet/utes/premium-double-cab-ute"),
  "Single Cab Ute (Diesel)":photo("234be2bf-bb8a-4e38-90ba-899a4b1eaf38","Toyota Hilux single cab","/fleet/utes/single-cab-ute-diesel"),
  "Caged Standard Trailer":photo("ca4fe6a5-97a6-4d6c-a675-a0ad2e3e4856","Caged trailer","/fleet/trailers/cage-trailer"),
  "Luggage Trailer":photo("ea4af725-7713-464d-83cb-34d5cd4c0e7f","Luggage trailer","/fleet/trailers/luggage-trailer"),
};
export function fleetBookingPhoto(category:string):FleetPhoto|undefined {return photos[category];}