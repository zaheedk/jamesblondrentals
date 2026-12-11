// Reuse the product photographs published on /fleet/accessories.
const trolley = "/lovable-uploads/2462a28e-2cb6-44ef-82b9-b46b5559d465.png";
const photos: Record<string, string> = {
  "child seat": "/lovable-uploads/9f1b5c5b-6407-4c14-be34-a8594a1fac59.png",
  "baby seat": "/lovable-uploads/9f1b5c5b-6407-4c14-be34-a8594a1fac59.png",
  "booster seat": "/lovable-uploads/aded4525-6592-42ec-9193-53b898de2c13.png",
  "pallet jack": "/lovable-uploads/7399d499-7037-41fe-b5c3-3d013ad2163e.png",
  "straps ratchet": "/lovable-uploads/6242ae39-7570-4898-b18a-1fa9753856af.png",
  "ratchet straps": "/lovable-uploads/6242ae39-7570-4898-b18a-1fa9753856af.png",
  "truck ratchet straps": "/lovable-uploads/6242ae39-7570-4898-b18a-1fa9753856af.png",
  "hand trolley": trolley,
  "large hand trolley": trolley,
  "big hand trolley": trolley,
};

export function bookingAccessoryPhoto(name: string): string | undefined {
  const normalized = name.toLowerCase().replace(/\(pair\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  return photos[normalized];
}