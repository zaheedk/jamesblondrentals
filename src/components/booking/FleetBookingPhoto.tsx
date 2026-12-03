import { useState } from "react";
import { fleetBookingPhoto } from "@/lib/fleet-booking-photos";

export default function FleetBookingPhoto({category}:{category:string}) {
  const [failed,setFailed]=useState(false);
  const photo=fleetBookingPhoto(category);
  if(!photo||failed)return null;
  return <img className="aspect-[16/9] w-full object-contain bg-background" src={photo.src} alt={`${category} — ${photo.model} or similar`} loading="lazy" width={400} height={225} onError={()=>setFailed(true)}/>;
}