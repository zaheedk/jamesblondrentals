export const BRANCHES = [
  { code: "AKL", name: "West Auckland - Kelston", rateLocation: "West Auckland - Kelston" },
  { code: "AAP", name: "Auckland Airport", rateLocation: "Auckland Airport" },
  { code: "CAP", name: "Christchurch Airport", rateLocation: "Christchurch Airport" },
  { code: "CHC", name: "Christchurch Central", rateLocation: "Christchurch Central" },
  { code: "WLG", name: "Wellington CBD", rateLocation: "Wellington CBD" },
  { code: "WLGAP", name: "Wellington Airport", rateLocation: "Wellington CBD" },
  { code: "HML", name: "Hamilton", rateLocation: "Hamilton" },
];
import { afterHours, checkOpen, extraOptions, type HoursConfig } from "./extras.ts";
export interface Vehicle { id: string; registration: string; category: string; model: string; vehicle_type: string; branch: string; status: string; reason: string | null }
export interface Occupancy { vehicle_id: string; starts_at: string; ends_at: string; pickup_branch: string; dropoff_branch: string; active: boolean }
// Dates no season covers are priced at RCM's "Default" rate for the location.
export const DEFAULT_SEASONS=new Set(["Default"]);
export function covering(rows:Rate[],d:string){const hit=rows.filter(r=>r.start<=d && d<r.end);return hit.length?hit:rows.filter(r=>DEFAULT_SEASONS.has(r.season));}
export interface Rate { category: string; location: string; season: string; start: string; end: string; bands: number[] }
export interface Source { rates: Rate[]; insurance: Record<string,string>[]; extras: Record<string,string>[]; mileage: Record<string,string>[]; oneway?: Record<string,string>[]; hours?: HoursConfig }
export interface Search { branch: string; pickup: string; dropoff: string; age: number; group?: string; promo_code?: string; dropoff_branch?: string }
export const money = (v: string) => Number(String(v).replace(/[^\d.-]/g,""));
export const round = (v: number) => Math.round(v * 100) / 100;
export function timestamp(local: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) throw new Error("Choose valid pickup and return dates and times.");
  const n = Date.parse(`${local}:00+13:00`);
  if (!Number.isFinite(n) || new Date(n + 13*3600000).toISOString().slice(0,16) !== local) throw new Error("Invalid date or time.");
  return n;
}
export function validateSearch(s: Search, now = Date.now()) {
  if (!s || !BRANCHES.some(b => b.code === s.branch)) throw new Error("This branch is not included in online bookings.");
  if (s.dropoff_branch !== undefined && !BRANCHES.some(b => b.code === s.dropoff_branch)) throw new Error("This return branch is not included in online bookings.");
  const ret = returnBranch(s);
  if (s.promo_code!==undefined && (typeof s.promo_code!=="string" || s.promo_code.length>50)) throw new Error("Promo codes must be 50 characters or less.");
  const a = timestamp(s.pickup), b = timestamp(s.dropoff);
  if (a <= now || b <= a) throw new Error("Return must be after pickup, and pickup must be in the future.");
  if (s.pickup.slice(0,10) < "2026-12-04" || s.dropoff.slice(0,10) > "2027-01-31") throw new Error("Online bookings are available from 4 December 2026 to 31 January 2027. Please contact us for other dates.");
  if (!Number.isInteger(s.age) || s.age < 21 || s.age > 99) throw new Error("Drivers must be aged 21–99.");
  const sunday = (d: string) => new Date(`${d.slice(0,10)}T12:00:00Z`).getUTCDay() === 0, wellington = (b: string) => b === "WLG" || b === "WLGAP";
  if ((wellington(s.branch) && sunday(s.pickup)) || (wellington(ret) && sunday(s.dropoff))) throw new Error("Wellington branches are closed on Sundays for pickup and return.");
  const closed: Record<string,string> = { "2026-12-06": "6 December 2026", "2026-12-25": "25 December 2026" };
  const closedOpen: Record<string,string[]> = { "2026-12-06": ["HML"] };
  const branchClosed: Record<string,{label:string;branches:string[]}> = { "2026-12-14": { label: "Monday 14 December 2026", branches: ["WLG","WLGAP"] } };
  for (const [d, at] of [[s.pickup, s.branch], [s.dropoff, ret]]) {
    const day = d.slice(0,10);
    if (branchClosed[day]?.branches.includes(at)) throw new Error(`Pickups and returns are not available at this branch on ${branchClosed[day].label}. Please choose another date.`);
    if (closed[day] && !(closedOpen[day] || []).includes(at)) throw new Error(`Pickups and returns are not available on ${closed[day]}. Please choose another date.`);
  }
  return { start: a, end: b, days: Math.ceil((b-a)/86400000) };
}
export const returnBranch = (s: Search) => s.dropoff_branch || s.branch;
const COMMERCIAL = ["Truck","Standard Van","Jumbo Van","UTE"], AIRPORTS = ["AAP","CAP","WLGAP"];
// RCM one-way table: pickup by location name, dropoff by branch code; category row beats "All Category".
export function oneWayFee(rows: Record<string,string>[] | undefined, v: Vehicle, s: Search, days: number) {
  const ret = returnBranch(s);
  if (ret === s.branch) return 0;
  const from = BRANCHES.find(b => b.code === s.branch)?.name;
  const route = (rows || []).filter(r => r["Pickup Location"] === from && r["Dropoff Location"] === ret && r["Web Available"] === "Yes" && (!r["Pickup Date Start"] || r["Pickup Date Start"] === "--"));
  const row = route.find(r => r["Vehicle Category"] === v.category) || route.find(r => r["Vehicle Category"] === "All Category");
  if (!row) throw new Error("One-way hire is not offered online for this vehicle on this route.");
  const freeFrom = Number(row["Days at or over no one way fee on bookings"] || 0);
  return freeFrom > 0 && days >= freeFrom ? 0 : money(row["Oneway Fee"]);
}
export function available(v: Vehicle, s: Search, rows: Occupancy[], now = Date.now()) {
  const {start,end}=validateSearch(s,now);
  if (v.status !== "clear") return false;
  const own = rows.filter(o => o.vehicle_id===v.id && o.active);
  if (own.some(o => Date.parse(o.starts_at)<end+7200000 && Date.parse(o.ends_at)>start-7200000)) return false;
  const previous = own.filter(o => Date.parse(o.ends_at)<=start-7200000).sort((a,b)=>Date.parse(b.ends_at)-Date.parse(a.ends_at))[0];
  const next = own.filter(o=>Date.parse(o.starts_at)>=end).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at))[0];
  if ((previous?.dropoff_branch || v.branch)!==s.branch || (next && next.pickup_branch!==returnBranch(s))) return false;
  if ((AIRPORTS.includes(s.branch) || AIRPORTS.includes(returnBranch(s))) && COMMERCIAL.includes(v.vehicle_type)) return false;
  return true;
}
/** A unit of this branch's fleet, ignoring our own holds and blocks: RCM alone decides availability, our records only pick the unit. */
export function servable(v: Vehicle, s: Search, rows: Occupancy[]) {
  if (/do not rent/i.test(v.category) || /do not rent/i.test(v.vehicle_type)) return false;
  if (s.group && s.group !== "All" && v.vehicle_type !== s.group) return false;
  if ((AIRPORTS.includes(s.branch) || AIRPORTS.includes(returnBranch(s))) && COMMERCIAL.includes(v.vehicle_type)) return false;
  return v.branch === s.branch || rows.some(o => o.active && o.vehicle_id === v.id && o.dropoff_branch === s.branch);
}
/** Priced categories with every unit RCM may let us book: units our records show free come first (`free` counts them), blocked units last. */
export function rcmCandidates(vehicles: Vehicle[], s: Search, rows: Occupancy[], source: Source, now = Date.now()) {
  const groups = new Map<string, { quote: ReturnType<typeof quote>; ids: string[]; free: number }>(), messages = new Set<string>(), blocked = new Map<string, number>();
  for (const v of vehicles) {
    if (!servable(v, s, rows)) continue;
    let g = groups.get(v.category);
    if (!g) {
      try { g = { quote: quote(v, s, source, now), ids: [], free: 0 }; groups.set(v.category, g); }
      catch (e) { messages.add(e instanceof Error ? e.message : "Staff verification required."); continue; }
    }
    if (available(v, s, rows, now)) g.ids.splice(g.free++, 0, v.id); else if (v.status === "clear") g.ids.splice(g.ids.length - (blocked.get(v.category) || 0), 0, v.id); else { g.ids.push(v.id); blocked.set(v.category, (blocked.get(v.category) || 0) + 1); }
  }
  return { groups, messages };
}
const decode = (s: string) => s.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">");
function ageMatches(range: string, age: number) {
  if (!range) return true;
  const bounds=range.match(/^(\d+)(?:-(\d+)|\+)?$/);
  if (!bounds) return false;
  return age>=Number(bounds[1]) && age<=Number(bounds[2] || (range.endsWith("+") ? 99 : bounds[1]));
}
export function quote(v: Vehicle, s: Search, source: Source, now=Date.now()) {
  const {days}=validateSearch(s,now);
  checkOpen(source.hours,s.branch,s.pickup,s.dropoff,returnBranch(s));
  const one_way_fee=oneWayFee(source.oneway,v,s,days);
  const branch=BRANCHES.find(b=>b.code===s.branch);
  if (!branch) throw new Error("Unknown branch.");
  const passenger = ["Car","People Mover"].includes(v.vehicle_type);
  const band=days===1?0:days===2?1:days<=6?2:days<=14?3:days<=21?4:5;
  const relevant=source.rates.filter(r=>r.category===v.category && r.location===branch.rateLocation);
  const selected:number[]=[];
  for (let t=timestamp(s.pickup); t<timestamp(s.dropoff); t+=86400000) {
    const d=new Date(t+13*3600000).toISOString().slice(0,10);
    const rates=covering(relevant,d);
    if (rates.length!==1 || !(rates[0].bands[band]>0)) throw new Error("Rate coverage needs staff verification for these dates.");
    const holidayFloor = passenger && days>=21 && band===5 && d>="2026-11-01" && d<="2027-01-05" ? rates[0].bands[4] : null;
    if (holidayFloor!==null && !(holidayFloor>0)) throw new Error("Rate coverage needs staff verification for these dates.");
    selected.push(Math.max(rates[0].bands[band],holidayFloor ?? 0));
  }
  // Every calendar date touched must be covered, including the final partial day.
  const lastDay=s.dropoff.slice(0,10);
  if (s.dropoff.slice(11)>s.pickup.slice(11)) {
    const last=covering(relevant,lastDay);
    if (last.length!==1) throw new Error("Rate coverage needs staff verification.");
    selected.push(last[0].bands[band]);
  }
  // Across seasons each day is charged at its own season's rate (band from the whole hire), like RCM.
  const charged=selected.slice(0,days);
  if (charged.length!==days) throw new Error("Rate coverage needs staff verification.");
  const rental=round(charged.reduce((a,b)=>a+b,0));
  const exact=source.insurance.filter(r=>r.Category===v.category && ageMatches(r["Age of Drive"],s.age));
  const insuranceRows=(exact.length?exact:source.insurance.filter(r=>!r.Category && r["Category Type"]===v.vehicle_type && ageMatches(r["Age of Drive"],s.age)))
    .filter(r=>r.Type==="Daily" && !r["Rental days"] && !r["Max Price"])
    .filter(r=>{const named=r["Insurance Description"].match(/\$([\d,]+)\s*excess/i);return !named || money(named[1])===money(r["Excess Fee"]);});
  if (!insuranceRows.length) throw new Error("Insurance details need staff verification for this category and age.");
  let bond:number|undefined;
  if (v.vehicle_type==="Car" || v.vehicle_type==="TRAILER" || v.category==="Standard Cargo Van") bond=200;
  else if (/10 Seat|12 Seat|High Roof|Jumbo/.test(v.category) || v.vehicle_type==="Truck") bond=300;
  else {
    const row=source.extras.find(r=>r["Extra Fee"]==="Security Bond" && r["Category Type"]===v.vehicle_type && !r.Category);
    if(row) bond=money(row.Fees);
  }
  if (!bond) throw new Error("Pickup bond needs staff verification for this category.");
  const mileageRow=source.mileage.find(r=>r.Category===v.category) || source.mileage.find(r=>r.Category==="-");
  if(!mileageRow) throw new Error("Kilometre charges need staff verification.");
  const mileage={allowance:mileageRow["Kms/ Mile Allowance"],per_km:money(mileageRow["Additional charge per Kms / Miles"])};
  return {category:v.category,vehicle_type:v.vehicle_type,days,daily_rate:round(rental/days),rental,bond,mileage,class2:/19m³-20m³/.test(v.category),extras:extraOptions(source.extras,v,days),after_hours:afterHours(source.hours,s.branch,s.pickup,s.dropoff,returnBranch(s)),one_way_fee,dropoff_branch:returnBranch(s),insurance:insuranceRows.map(r=>({id:r["#"],name:decode(r["Insurance Description"]),daily:money(r.Rate),total:round(money(r.Rate)*days),excess:money(r["Excess Fee"]),default:r["Display as Default"]==="Yes"})),pricing_note:"Rental and selected insurance include GST. Pickup bond and usage charges are separate. Licence and rental eligibility are checked at pickup."};
}
/** Moves a local "YYYY-MM-DDTHH:mm" value by whole days, keeping the clock time. */
export const shiftDays = (local: string, offset: number) => new Date(Date.parse(`${local}:00Z`) + offset*86400000).toISOString().slice(0,16);
// Public display only: reservation allocation continues to use available() and quote().
export function displaySearchResults(vehicles: Vehicle[], s: Search, rows: Occupancy[], source: Source, now=Date.now()) {
  const { days } = validateSearch(s, now);
  const grouped = new Map<string, Vehicle[]>();
  for (const v of vehicles) {
    // Test/virtual categories are never for hire and must not appear to customers.
    if (/do not rent/i.test(v.category) || /do not rent/i.test(v.vehicle_type)) continue;
    if (s.group && s.group !== "All" && v.vehicle_type !== s.group) continue;
    if (["AAP","CAP","WLGAP"].includes(s.branch) && ["Truck","Standard Van","Jumbo Van","UTE"].includes(v.vehicle_type)) continue;
    if (v.branch !== s.branch && !rows.some(o => o.active && o.vehicle_id === v.id && o.dropoff_branch === s.branch)) continue;
    grouped.set(v.category, [...(grouped.get(v.category) || []), v]);
  }
  return [...grouped.values()].map(units => {
    const v = units[0];
    let current: ReturnType<typeof quote> | undefined;
    let message = "";
    try { current = quote(v, s, source, now); } catch (e) { message = e instanceof Error ? e.message : "Please contact us for a quote."; }
    const count = current ? units.filter(unit => available(unit, s, rows, now)).length : 0;
    // Units RCM may let us book even when our own records hold them.
    const stock = current ? units.filter(unit => servable(unit, s, rows)).length : 0;
    // Every later start we can price and open for; RCM alone confirms one before it is shown.
    const next_available_offsets: number[] = [];
    for (let offset=1; offset<=35; offset++) {
      const next = {...s, pickup:shiftDays(s.pickup, offset), dropoff:shiftDays(s.dropoff, offset)};
      if (next.dropoff.slice(0,10) > "2027-01-31") break;
      try {
        validateSearch(next, now);
        if (units.some(unit => servable(unit, next, rows))) {
          quote(v, next, source, now);
          next_available_offsets.push(offset);
        }
      } catch { /* Closed dates and unverified prices are not bookable dates. */ }
    }
    return {...(current || {category:v.category,vehicle_type:v.vehicle_type,days,daily_rate:0,rental:0,bond:0,mileage:{allowance:"",per_km:0},extras:[],after_hours:{pickup:false,dropoff:false,fee:0,total:0},class2:/19m³-20m³/.test(v.category),insurance:[],pricing_note:""}),count,stock,available:count>0,next_available_offsets,unavailable_message:message || undefined};
  });
}
