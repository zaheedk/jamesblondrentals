import {test,expect} from "bun:test";
import {available,displaySearchResults,rcmCandidates,servable,quote,type Source,type Vehicle,type Search} from "../supabase/functions/interim-bookings/engine";
import raw from "../supabase/functions/interim-bookings/source-data.json";
const clean=(rows:Record<string,unknown>[])=>rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v==null?"":String(v)])));
const source:Source={rates:raw.rates,insurance:clean(raw.insurance),extras:clean(raw.extras),mileage:clean(raw.mileage)};
const now=Date.parse("2026-12-03T20:20:00Z");
const s:Search={branch:"AKL",pickup:"2026-12-07T10:00",dropoff:"2026-12-08T10:00",age:25};
const v:Vehicle={id:"test",registration:"private",category:"Premium Compact",model:"test",vehicle_type:"Car",branch:"AKL",status:"clear",reason:null};
test("unavailable categories remain visible and next date respects the full hire and turnaround",()=>{
 const results=displaySearchResults([v],s,[{vehicle_id:v.id,starts_at:"2026-12-07T09:00:00+13:00",ends_at:"2026-12-09T09:00:00+13:00",pickup_branch:"AKL",dropoff_branch:"AKL",active:true}],source,now);
 expect(results).toHaveLength(1);
 expect(results[0].available).toBe(false);
 expect(results[0].count).toBe(0);
 // Our own holds no longer decide later dates: every priced, open start is offered to RCM to confirm.
 expect(results[0].stock).toBe(1);
 expect(results[0].next_available_offsets[0]).toBe(1);
 expect(results[0]).not.toHaveProperty("next_available_date");
 expect(results[0]).not.toHaveProperty("registration");
});
test("blocked vehicles stay visible but never receive an invented availability date",()=>{
 const [result]=displaySearchResults([{...v,status:"blocked"}],s,[],source,now);
 expect(result.available).toBe(false);
 // A block in our records no longer rules a unit out: RCM decides.
 expect(result.stock).toBe(1);
 expect(result).not.toHaveProperty("next_available_date");
});
test("available and unavailable categories appear together without unrelated branch stock",()=>{
 const results=displaySearchResults([v,{...v,id:"blocked",category:"Premium 7-Seater SUV",status:"blocked"},{...v,id:"other",category:"Other",branch:"CAP"}],s,[],source,now);
 expect(results.map(r=>r.category)).toEqual(["Premium Compact","Premium 7-Seater SUV"]);
 expect(results[0].available).toBe(true);
 expect(results[1].available).toBe(false);
});
test("the five new Hamilton vehicles are available and priced for website booking",()=>{
 const hamilton:Search={...s,branch:"HML"};
 for(const registration of ["HBB957","KTM809","MJB835","RRS564","SEQ179"]){
  const vehicle=raw.vehicles.find(vehicle=>vehicle.registration===registration);
  expect(vehicle).toMatchObject({branch:"HML",status:"clear",reason:null});
  expect(available(vehicle as Vehicle,hamilton,[],now)).toBe(true);
  expect(quote(vehicle as Vehicle,hamilton,source,now).rental).toBeGreaterThan(0);
 }
});

test("RCM candidates list every usable unit with the ones our records show free first",()=>{
 const held={vehicle_id:"held",starts_at:"2026-12-07T09:00:00+13:00",ends_at:"2026-12-09T09:00:00+13:00",pickup_branch:"AKL",dropoff_branch:"AKL",active:true};
 const fleet=[{...v,id:"held"},{...v,id:"free"},{...v,id:"blocked",status:"blocked"},{...v,id:"elsewhere",branch:"CAP"}];
 const {groups}=rcmCandidates(fleet,s,[held],source,now);
 expect(groups.get("Premium Compact")).toMatchObject({ids:["free","held","blocked"],free:1});
 expect(servable({...v,status:"blocked"},s,[])).toBe(true);
 expect(rcmCandidates([{...v,id:"blocked",status:"blocked"},{...v,id:"held"}],s,[held],source,now).groups.get("Premium Compact")).toMatchObject({ids:["held","blocked"],free:0});
 // A category whose only unit is held in our records is still a candidate for RCM to decide.
 expect(rcmCandidates([{...v,id:"held"}],s,[held],source,now).groups.get("Premium Compact")).toMatchObject({ids:["held"],free:0});
});
