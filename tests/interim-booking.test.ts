import { test, expect } from "bun:test";
import { BRANCHES, available, displaySearchResults, quote, validateSearch, type Vehicle, type Search, type Source } from "../supabase/functions/interim-bookings/engine";
import raw from "../supabase/functions/interim-bookings/source-data.json";
const now=Date.parse("2026-12-03T20:20:00Z");
const s:Search={branch:"AKL",pickup:"2026-12-07T10:00",dropoff:"2026-12-08T10:00",age:25};
const rows=(rs:Record<string,unknown>[])=>rs.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v==null?"":String(v)])));
const source:Source={rates:raw.rates,insurance:rows(raw.insurance),extras:rows(raw.extras),mileage:rows(raw.mileage)};
const v:Vehicle={id:"synthetic",registration:"synthetic",category:"Premium Compact",model:"synthetic",vehicle_type:"Car",branch:"AKL",status:"clear",reason:null};
test("RCM Rate Export 2 updates Hamilton rates without duplicate season rows",()=>{
  const expected=[
    {category:"Premium 7-Seater SUV",season:"Summer 2027",bands:[230,220,210,210,210,200]},
    {category:"Standard 8 Seater",season:"Summer 2027",bands:[224,224,221,221,221,219]},
    {category:"Standard Hybrid",season:"Shoulder Summer 2026",bands:[131,129,127,124,123,119]},
    {category:"Standard Hybrid",season:"Summer 2027",bands:[143,141,139,137,137,130]},
    {category:"Standard Hybrid",season:"Summer Shoulder 2027",bands:[149,147,147,143,141,139]},
    {category:"Standard Midsize",season:"Summer 2027",bands:[161,159,159,154,154,151]},
  ];
  for(const row of expected){
    const rates=source.rates.filter(r=>r.category===row.category&&r.location==="Hamilton"&&r.season===row.season);
    expect(rates).toHaveLength(1);
    expect(rates[0].bands).toEqual(row.bands);
    const pickup=row.season==="Shoulder Summer 2026"?"2026-12-04T10:00":row.season==="Summer 2027"?"2026-12-20T10:00":"2027-01-20T10:00";
    const dropoff=row.season==="Shoulder Summer 2026"?"2026-12-05T10:00":row.season==="Summer 2027"?"2026-12-21T10:00":"2027-01-21T10:00";
    expect(quote({...v,category:row.category,branch:"HML"},{...s,branch:"HML",pickup,dropoff},source,now).rental).toBe(row.bands[0]);
  }
  const keys=source.rates.map(r=>[r.category,r.location,r.season,r.start,r.end].join("|"));
  expect(new Set(keys).size).toBe(keys.length);
  const hybrid={...v,category:"Standard Hybrid",branch:"HML"};
  for(const [days,total] of [[1,131],[2,258],[3,381],[7,868]]) {
    const pickup="2026-12-04T10:00";
    const dropoff=`2026-12-${String(4+days).padStart(2,"0")}T10:00`;
    expect(quote(hybrid,{...s,branch:"HML",pickup,dropoff},source,Date.parse("2026-11-29T00:00:00Z")).rental).toBe(total);
  }
  expect(quote(hybrid,{...s,branch:"HML",pickup:"2026-12-17T10:00",dropoff:"2026-12-19T10:00"},source,now).rental).toBe(129+141);
});
test("Hamilton Standard Hybrids are available on 15 December without losing future booking blocks",()=>{
  const search:Search={branch:"HML",pickup:"2026-12-15T10:00",dropoff:"2026-12-16T10:00",age:30,group:"All"};
  const checkedAt=Date.parse("2026-12-14T04:40:00Z");
  const results=displaySearchResults(raw.vehicles,search,raw.occupancies,source,checkedAt);
  const hybrid=results.find(row=>row.category==="Standard Hybrid");
  expect(hybrid).toMatchObject({available:true,count:2,daily_rate:131,rental:131});
  for(const registration of ["NCW555","REM268"]){
    const vehicle=raw.vehicles.find(row=>row.id===registration)!;
    expect(vehicle).toMatchObject({status:"clear",reason:null});
    expect(available(vehicle,search,raw.occupancies,checkedAt)).toBe(true);
  }
  const future={...search,pickup:"2026-12-31T11:00",dropoff:"2027-01-01T11:00"};
  const ncw555=raw.vehicles.find(row=>row.id==="NCW555")!;
  expect(available(ncw555,future,raw.occupancies,checkedAt)).toBe(false);
});
test("Wellington Airport uses Wellington CBD rental rates",()=>{
  expect(BRANCHES.find(b=>b.code==="WLGAP")?.rateLocation).toBe("Wellington CBD");
  const cbd=quote(v,{...s,branch:"WLG"},source,now);
  const airport=quote(v,{...s,branch:"WLGAP"},source,now);
  expect(airport.rental).toBe(cbd.rental);
});
test("Mt Wellington and New Plymouth are excluded",()=>{
  expect(()=>validateSearch({...s,branch:"EAKL"},now)).toThrow("not included");
  expect(()=>validateSearch({...s,branch:"NPL"},now)).toThrow("not included");
});
test("one-day passenger hires remain bookable throughout the Christmas period",()=>{
  for(const [branch,rental] of [["AAP",160],["CAP",120]] as const){
    expect(quote(v,{...s,branch,pickup:"2026-12-23T10:00",dropoff:"2026-12-24T10:00"},source,now).rental).toBe(rental);
    expect(quote(v,{...s,branch,pickup:"2027-01-04T10:00",dropoff:"2027-01-05T10:00"},source,now).rental).toBe(rental);
  }
});
test("Wellington CBD disallows Sunday pickup and return",()=>{
  expect(()=>validateSearch({...s,branch:"WLG",pickup:"2026-12-13T10:00",dropoff:"2026-12-14T10:00"},now)).toThrow("Sundays");
  expect(()=>validateSearch({...s,branch:"WLG",dropoff:"2026-12-13T10:00"},now)).toThrow("Sundays");
});
test("unknown and overlapping records never show available",()=>{
  expect(available({...v,status:"blocked"},s,[],now)).toBe(false);
  expect(available(v,s,[{vehicle_id:v.id,starts_at:"2026-12-07T09:00:00+13:00",ends_at:"2026-12-08T12:00:00+13:00",pickup_branch:"AKL",dropoff_branch:"AKL",active:true}],now)).toBe(false);
});
test("6 and 25 December 2026 pickups and returns are blocked, Hamilton excepted on 6 December",()=>{
  for(const branch of BRANCHES) for(const d of ["2026-12-06","2026-12-25"]){
    const exempt = d==="2026-12-06" && branch.code==="HML";
    if (exempt) {
      expect(validateSearch({...s,branch:branch.code,pickup:`${d}T10:00`,dropoff:"2026-12-27T10:00"},now).days).toBe(21);
      expect(validateSearch({...s,branch:branch.code,pickup:"2026-12-05T10:00",dropoff:`${d}T10:00`},now).days).toBe(1);
      continue;
    }
    expect(()=>validateSearch({...s,branch:branch.code,pickup:`${d}T10:00`,dropoff:"2026-12-27T10:00"},now)).toThrow();
    expect(()=>validateSearch({...s,branch:branch.code,pickup:"2026-12-05T10:00",dropoff:`${d}T10:00`},now)).toThrow();
  }
});
test("Hamilton remains open on 6 December 2026 while every other branch is closed",()=>{
  expect(validateSearch({...s,branch:"HML",pickup:"2026-12-06T10:00",dropoff:"2026-12-07T10:00"},now).days).toBe(1);
  expect(()=>validateSearch({...s,branch:"AKL",pickup:"2026-12-06T10:00",dropoff:"2026-12-07T10:00"},now)).toThrow("6 December 2026");
  expect(()=>validateSearch({...s,branch:"HML",pickup:"2026-12-25T10:00",dropoff:"2026-12-26T10:00"},now)).toThrow("25 December 2026");
});
test("hires spanning closed days remain allowed",()=>{
  for(const branch of BRANCHES.filter(b=>!b.code.startsWith("WLG"))){
    expect(validateSearch({...s,branch:branch.code,pickup:"2026-12-05T10:00"},now).days).toBe(3);
  }
});
test("Wellington Airport also disallows Sunday pickup and return",()=>{
  expect(()=>validateSearch({...s,branch:"WLGAP",pickup:"2026-12-13T10:00",dropoff:"2026-12-14T10:00"},now)).toThrow("Sundays");
  expect(validateSearch({...s,branch:"HML",pickup:"2026-12-12T10:00",dropoff:"2026-12-13T10:00"},now).days).toBe(1);
});
test("two-hour turnaround and future one-way location are protected",()=>{
  const o={vehicle_id:v.id,starts_at:"2026-12-06T10:00:00+13:00",ends_at:"2026-12-07T09:00:00+13:00",pickup_branch:"AKL",dropoff_branch:"AKL",active:true};
  expect(available(v,s,[o],now)).toBe(false);
  expect(available(v,s,[{...o,ends_at:"2026-12-07T07:00:00+13:00",dropoff_branch:"CAP"}],now)).toBe(false);
});
test("commercial vehicles cannot return to airports",()=>{
  expect(available({...v,vehicle_type:"Truck",branch:"AAP"},{...s,branch:"AAP"},[],now)).toBe(false);
});
test("cars and standard cargo vans have $200 bond; trucks and trailers have approved bonds",()=>{
  expect(quote(v,s,source,now).bond).toBe(200);
  expect(quote({...v,category:"Standard Cargo Van",vehicle_type:"Standard Van"},s,source,now).bond).toBe(200);
  expect(quote({...v,category:"2 Ton Box (9m³ - 12m³)",vehicle_type:"Truck"},s,source,now).bond).toBe(300);
  expect(quote({...v,category:"Luggage Trailer",vehicle_type:"TRAILER"},s,source,now).bond).toBe(200);
});
test("holiday hires of every length stay online without undercutting the peak floor",()=>{
  expect(quote(v,{...s,dropoff:"2026-12-28T10:00"},source,now).rental).toBe(2520);
  expect(quote(v,{...s,dropoff:"2026-12-29T10:00"},source,now).rental).toBe(2660);
  expect(quote(v,{...s,dropoff:"2027-01-05T10:00"},source,now).days).toBe(29);
  expect(quote(v,{...s,pickup:"2026-12-10T10:00",dropoff:"2027-01-09T10:00"},source,now).rental).toBe(3990);
});
test("missing seasonal coverage is blocked and cross-season hires sum each day's season rate",()=>{
  expect(quote({...v,category:"Premium Wagon"},{...s,branch:"AAP",pickup:"2026-12-23T10:00",dropoff:"2026-12-26T10:00"},source,now).rental).toBe(720);
  const q=quote(v,{...s,branch:"CAP",pickup:"2026-12-18T10:00",dropoff:"2026-12-21T10:00"},source,now);
  const band=2,rates=["2026-12-18","2026-12-19","2026-12-20"].map(d=>source.rates.find(r=>r.category===v.category&&r.location==="Christchurch Airport"&&r.start<=d&&d<r.end)!.bands[band]);
  expect(new Set(rates).size).toBeGreaterThan(1);
  expect(q.rental).toBe(rates.reduce((a,b)=>a+b,0));
});
test("private source contains no historic customer contact fields",()=>{
  expect(Object.keys(raw.occupancies[0]).sort()).toEqual(["source_key","vehicle_id","starts_at","ends_at","pickup_branch","dropoff_branch","kind","active"].sort());
  expect(raw.vehicles).toHaveLength(192);
});
test("promo codes are retained for staff review without inventing a discount",()=>{
  const plain=quote(v,s,source,now);const promo=quote(v,{...s,promo_code:"STAFFREVIEW"},source,now);
  expect(promo.rental).toBe(plain.rental);
  expect(()=>validateSearch({...s,promo_code:"x".repeat(51)},now)).toThrow("50 characters");
});
import { covering } from '../supabase/functions/interim-bookings/engine';
test('dates outside every season use the RCM Default rate', () => {
  const rows = [{ category: 'X', location: 'L', season: 'Default', start: '', end: '', bands: [100] }, { category: 'X', location: 'L', season: 'Autumn 2027', start: '2027-02-28', end: '2027-05-31', bands: [80] }];
  expect(covering(rows, '2027-07-01')[0].bands[0]).toBe(100);
  expect(covering(rows, '2027-03-01')[0].bands[0]).toBe(80);
});

test("one-way fee comes from the RCM route table and is refused on unlisted routes", async () => {
  const { oneWayFee } = await import("../supabase/functions/interim-bookings/engine");
  const rows = [{ "Pickup Location": "Auckland Airport", "Dropoff Location": "CAP", "Web Available": "Yes", "Vehicle Category": "All Category", "Minimum Booking Day": "0", "Oneway Fee": "1,600.00", "Days at or over no one way fee on bookings": "0", "Pickup Date Start": "--" }];
  const v = { id: "X", registration: "X", category: "Premium Compact", model: "", vehicle_type: "Car", branch: "AAP", status: "clear", reason: null };
  const s = { branch: "AAP", dropoff_branch: "CAP", pickup: "2027-01-20T10:00", dropoff: "2027-01-23T10:00", age: 30 };
  expect(oneWayFee(rows, v, s, 3)).toBe(1600);
  expect(oneWayFee([{ ...rows[0], "Minimum Booking Day": "5" }], v, s, 3)).toBe(1600);
  expect(oneWayFee(rows, v, { ...s, dropoff_branch: "AAP" }, 3)).toBe(0);
  expect(() => oneWayFee(rows, v, { ...s, dropoff_branch: "WLG" }, 3)).toThrow(/not offered/);
});
