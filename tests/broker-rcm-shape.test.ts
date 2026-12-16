import { describe, expect, it } from 'vitest';
import { carTemplates, insuranceTemplates, rcmStep2Results, rcmCar } from '../supabase/functions/_shared/broker-rcm-shape';

const setup = { locations: [{ id: 17, location: 'Hamilton' }], driverages: [{ id: 8, driverage: 25 }], categorytypes: [{ id: 1, vehiclecategorytype: 'Car' }], holidays: [], officetimes: [] };
const template = { results: { availablecars: [{ vehiclecategory: 'Standard Hybrid', vehiclecategoryid: 12, imageurl: '//img/hybrid.png', sippcode: 'CDAH', numberofadults: 5, avgrate: 999, totalrateafterdiscount: 2997, available: 0, numbervehiclesavailable: 9 }], insuranceoptions: [{ id: 255, feedescription: 'Care Free - $ 500 Excess', feedescription1: '<ul></ul>', fees: 1 }] } };
const car = { category: 'Standard Hybrid', rcmId: 12, typeId: 1, days: 3, daily: 139, rental: 417, oneWayFee: 0, count: 2, insurance: [{ id: '255', name: 'Care Free', daily: 24, total: 72, excess: 500, default: true }] };
const body = { pickuplocationid: '17', dropofflocationid: '17' };
const build = (c = car) => rcmStep2Results([c], body, setup, '2026-12-28T11:00', '2026-12-31T11:00', carTemplates(template), insuranceTemplates(template), new Date('2026-12-16T19:00:00Z'));

describe('own-system broker search in the full RCM step2 shape', () => {
  it('returns every RCM step2 section so brokers can parse prices', () => {
    expect(Object.keys(build()).sort()).toEqual(['availablecars', 'availablecars_altrates', 'availablecars_p', 'categorytypes', 'driverages', 'holidays', 'insuranceoptions', 'insuranceoptions_p', 'kmcharges', 'kmcharges_p', 'locationfees', 'locations', 'mandatoryfees', 'mandatoryfees_altrates', 'mandatoryfees_p', 'officetimes', 'optionalfees', 'seasonalrates', 'statetax', 'taxinclusive', 'taxrate'].sort());
  });
  it('prices each category from our quote in seasonalrates and insuranceoptions', () => {
    const r = build();
    expect(r.seasonalrates).toEqual([expect.objectContaining({ vehiclecategoryid: 12, dailyrateafterdiscount: 139, dailyratebeforediscount: 139, numberofdays: 3, ratesubtotal: 417, rateperiod: 'day' })]);
    expect(r.insuranceoptions).toEqual([expect.objectContaining({ id: 255, vehiclecategoryid: 12, fees: 24, totalinsuranceamount: 72, excessamount: 500, isdefault: true, feedescription1: '<ul></ul>' })]);
  });
  it('takes only descriptions from the RCM template, never its price or availability', () => {
    const c = rcmCar(car, carTemplates(template), 2);
    expect(c).toMatchObject({ imageurl: '//img/hybrid.png', sippcode: 'CDAH', numberofadults: 5, available: 1, avgrate: 139, totalrateafterdiscount: 417, numbervehiclesavailable: 2 });
  });
  it('describes the pickup and return in RCM locationfees format', () => {
    expect(build().locationfees).toEqual([
      expect.objectContaining({ loctype: 'pickup', loctypeid: 1, locationid: 17, location: 'Hamilton', locdate: '28 Dec 2026', loctime: '11:00', dayofweekname: 'Monday', locationdatetimenow: '17-Dec-2026 08:00', vehiclecategorytypeid: 1 }),
      expect.objectContaining({ loctype: 'dropoff', loctypeid: 2, locdate: '31 Dec 2026', dayofweekname: 'Thursday' }),
    ]);
  });
  it('lists a one-way fee as a mandatory fee for its category', () => {
    expect(build({ ...car, oneWayFee: 1600 }).mandatoryfees).toEqual([expect.objectContaining({ vehiclecategoryid: 12, fees: 1600, totalfeeamount: 1600, isoptional: false })]);
    expect(build().mandatoryfees).toEqual([]);
  });
});
