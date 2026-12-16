// Full RCM agent v3.2 search shapes for own-system broker replies: brokers parse prices from the same
// arrays RCM returns (seasonalrates, insuranceoptions, locationfees…), not only availablecars.
import { record, records, normalizedName, type RecordValue } from "./broker-jb-policy.ts";

export interface PricedCar { category: string; rcmId: number; typeId: number; days: number; daily: number; rental: number; oneWayFee: number; insurance: { id: string | number; name: string; daily: number; total: number; excess: number; default: boolean }[] }

const CAR_DEFAULTS: RecordValue = { categorybrandid: 0, categorybrandname: null, categoryfriendlydescription: "", discountname: "", discounttype: "", freedays: 0, freedaysamount: 0, hourlyrate: 0, imageurl: "", maximumage: 90, minimumage: 21, minimumbookingday: 0, numberofadults: 0, numberofchildren: 0, numberoflargecases: 0, numberofsmallcases: 0, offerdescription: null, sippcode: "", vehicledescription1: "", vehicledescription2: "", vehicledescription3: "", vehicledescriptionurl: "", vehiclesbookedpercent: 0 };
// Descriptive fields only; anything about price, days or availability always comes from our own quote.
const DESCRIPTIVE = Object.keys(CAR_DEFAULTS).filter(k => !["discountname", "discounttype", "freedays", "freedaysamount", "hourlyrate", "offerdescription", "vehiclesbookedpercent", "minimumbookingday"].includes(k));

export function carTemplates(...contracts: RecordValue[]) {
  const map = new Map<string, RecordValue>();
  for (const c of contracts) for (const x of records(record(c.results).availablecars)) { const k = normalizedName(x.vehiclecategory); if (!map.has(k)) map.set(k, x); }
  return map;
}
export function insuranceTemplates(...contracts: RecordValue[]) {
  const map = new Map<string, RecordValue>();
  for (const c of contracts) for (const x of records(record(c.results).insuranceoptions)) if (!map.has(String(x.id))) map.set(String(x.id), x);
  return map;
}
export function rcmCar(c: PricedCar, templates: Map<string, RecordValue>, count = 1) {
  const t = templates.get(normalizedName(c.category)) || {};
  const described = Object.fromEntries(DESCRIPTIVE.filter(k => t[k] !== undefined).map(k => [k, t[k]]));
  return { ...CAR_DEFAULTS, ...described, available: 1, availablemessage: "Available", avgrate: c.daily, discounteddailyrate: c.daily, discountrate: 0, totaldiscountamount: 0, totalratebeforediscount: c.rental, totalrateafterdiscount: c.rental, numberofdays: c.days, numberofhours: 0, numbervehiclesavailable: count, rateperiod_typeid: 0, rateperiod_typename: "day", rateperiod_numberofrateperiods: 0, rateperiod_rateforperiod: 0, rateperiod_numberofremainingdays: 0, rateperiod_rateforremainingdays: 0, vehiclecategory: c.category, vehiclecategoryid: c.rcmId, vehiclecategorytypeid: c.typeId, agencypaymenttype: 2, agentcommissionrate: 0, errorcode: 0 };
}
export const rcmSeason = (c: PricedCar) => ({ dailyrateafterdiscount: c.daily, dailyratebeforediscount: c.daily, discountname: "", discountrate: 0, discounttype: "", numberofdays: c.days, numberofhours: 0, rateperiod: "day", rateperiod_dailyrateafterdiscountforremainingdays: 0, rateperiod_number: 0, rateperiod_rateafterdiscount: 0, rateperiod_remainingnumberofdays: 0, ratesubtotal: c.rental, season: "", vehiclecategoryid: c.rcmId, vehiclecategorytypeid: c.typeId });
export function rcmInsurance(c: PricedCar, templates: Map<string, RecordValue>, perCategory: boolean) {
  return c.insurance.map(i => {
    const t = templates.get(String(i.id)) || {};
    return { feedescription: t.feedescription ?? i.name, feedescription1: t.feedescription1 ?? "", feedescription2: t.feedescription2 ?? "", feedescription3: t.feedescription3 ?? "", id: Number(i.id), name: i.name, fees: i.daily, totalinsuranceamount: i.total, excessamount: i.excess, isdefault: i.default, type: "Daily", gst: true, stampduty: true, ispercentageontotalcost: false, maximumprice: 0, payagency: false, numberofdays: c.days, vehiclecategoryid: perCategory ? c.rcmId : 0, vehiclecategorytypeid: c.typeId };
  });
}
export const rcmOneWay = (c: PricedCar, perCategory: boolean) => c.oneWayFee > 0 ? [{ id: 900001, name: "One Way Fee", feedescription: "One Way Fee", feedescription1: "", feedescription2: "", feedescription3: "", fees: c.oneWayFee, totalfeeamount: c.oneWayFee, isoptional: false, type: "Fixed", gst: true, stampduty: true, ispercentageontotalcost: false, maximumprice: 0, merchantfee: false, payagency: false, qtyapply: false, numberofdays: c.days, locationid: 0, vehiclecategoryid: perCategory ? c.rcmId : 0, vehiclecategorytypeid: c.typeId }] : [];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const p2 = (n: number) => String(n).padStart(2, "0");
export function rcmLocationFees(body: RecordValue, setup: RecordValue, pickup: string, dropoff: string, typeIds: number[], now = new Date()) {
  const nz = new Date(now.toLocaleString("en-US", { timeZone: "Pacific/Auckland" }));
  const stamp = `${p2(nz.getDate())}-${MONTHS[nz.getMonth()]}-${nz.getFullYear()} ${p2(nz.getHours())}:${p2(nz.getMinutes())}`;
  const row = (kind: "pickup" | "dropoff", id: unknown, local: string, typeId: number) => {
    const d = new Date(`${local}:00Z`), loc = records(setup.locations).find(x => String(x.id) === String(id));
    return { availablemessage: "", currencyname: "NZD", currencysymbol: "$", dayofweekname: DAYS[d.getUTCDay()], errorcode: 0, flightnumberrequired: false, isavailable: true, location: String(loc?.location ?? ""), locationdatetimenow: stamp, locationid: Number(id), locdate: `${p2(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`, loctime: local.slice(11, 16), loctype: kind, loctypeid: kind === "pickup" ? 1 : 2, vehiclecategorytypeid: typeId };
  };
  return [...new Set(typeIds)].flatMap(t => [row("pickup", body.pickuplocationid, pickup, t), row("dropoff", body.dropofflocationid, dropoff, t)]);
}
export function rcmStep2Results(cars: (PricedCar & { count?: number })[], body: RecordValue, setup: RecordValue, pickup: string, dropoff: string, carT: Map<string, RecordValue>, insT: Map<string, RecordValue>, now = new Date()) {
  return {
    availablecars: cars.map(c => rcmCar(c, carT, c.count)), availablecars_altrates: [], availablecars_p: [],
    categorytypes: setup.categorytypes ?? [], driverages: setup.driverages ?? [], holidays: setup.holidays ?? [],
    insuranceoptions: cars.flatMap(c => rcmInsurance(c, insT, true)), insuranceoptions_p: [], kmcharges: [], kmcharges_p: [],
    locationfees: rcmLocationFees(body, setup, pickup, dropoff, cars.map(c => c.typeId), now), locations: setup.locations ?? [],
    mandatoryfees: cars.flatMap(c => rcmOneWay(c, true)), mandatoryfees_altrates: [], mandatoryfees_p: [],
    officetimes: setup.officetimes ?? [], optionalfees: [], seasonalrates: cars.map(rcmSeason), statetax: 0, taxinclusive: true, taxrate: 0.15,
  };
}
