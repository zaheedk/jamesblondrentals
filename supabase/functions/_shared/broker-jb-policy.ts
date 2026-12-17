export type RecordValue = Record<string, unknown>;
export const record = (v: unknown): RecordValue => v && typeof v === 'object' && !Array.isArray(v) ? v as RecordValue : {};
export const records = (v: unknown): RecordValue[] => Array.isArray(v) ? v.map(record) : [];
export const roundMoney = (n: number) => Math.round(n * 100) / 100;
export const normalizedName = (v: unknown) => String(v ?? '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');

export function localDate(date: unknown, time: unknown): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(date));
  if (!match || !/^\d{2}:\d{2}$/.test(String(time))) throw new Error('Invalid pickup or dropoff date/time');
  const value = `${match[3]}-${match[2]}-${match[1]}T${time}`;
  const parsed = new Date(`${value}:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,16) !== value) throw new Error('Invalid pickup or dropoff date/time');
  return value;
}

export function brokerSearch(body: RecordValue, setup: RecordValue) {
  const pickup = records(setup.locations).find(x => String(x.id) === String(body.pickuplocationid));
  const dropoff = records(setup.locations).find(x => String(x.id) === String(body.dropofflocationid));
  if (!pickup || !dropoff) throw new Error('Invalid location');
  const branches: Record<string,string> = { 'West Auckland - Kelston':'AKL', 'Auckland Airport':'AAP', 'Christchurch Airport':'CAP', 'Christchurch Central':'CHC', 'Hamilton':'HML', 'Wellington CBD':'WLG', 'Wellington Airport':'WLGAP' };
  const branch = branches[String(pickup.location)], dropoffBranch = branches[String(dropoff.location)];
  if (!branch || !dropoffBranch) throw new Error('Location is not available in our booking system');
  const age = records(setup.driverages).find(x => String(x.id) === String(body.ageid));
  if (!age) throw new Error('Invalid driver age ID');
  const type = records(setup.categorytypes).find(x => String(x.id) === String(body.vehiclecategorytypeid));
  if (Number(body.vehiclecategorytypeid || 0) !== 0 && !type) throw new Error('Invalid vehicle category type');
  return { branch, ...(dropoffBranch !== branch ? { dropoff_branch: dropoffBranch } : {}), pickup: localDate(body.pickupdate, body.pickuptime), dropoff: localDate(body.dropoffdate, body.dropofftime ?? body.dropoffTime), age: Number(age.driverage), ...(type ? {group:String(type.vehiclecategorytype)} : {}) };
}

export function collectedBalance(body: RecordValue, rental: number, insurance: number, extras: number, afterHours: number, oneWay = 0, authenticatedAgentCode = '') {
  // One-way fees are payable at the counter, except for brokers the owner confirmed prepay them (Zuzuche/QEEQ).
  const total = roundMoney(rental + insurance + extras + afterHours + oneWay);
  // The authenticated per-booking instruction, not the agency's usual terms, determines collection.
  const flag = body.agentcollected;
  if (flag !== undefined && ![true,false,0,1,'0','1'].includes(flag as never)) throw new Error('Invalid agentcollected flag: use 1 for agent-collected or 0 for not collected; do not send a payment amount');
  const collected = flag === true || flag === 1 || flag === '1';
  const feeCollection = body.agentcollectedfees;
  if (feeCollection !== undefined && !Array.isArray(feeCollection)) throw new Error('Invalid agentcollectedfees');
  const kinds = Array.isArray(feeCollection) ? feeCollection : [];
  if (kinds.some(x => !['extras','after_hours'].includes(String(x)))) throw new Error('Invalid agent-collected fee type');
  // Owner-confirmed ECR terms: James Blond collects everything. Never use a caller-supplied agent code here.
  const agent = normalizedName(authenticatedAgentCode);
  const amount = agent !== 'ecr' && collected ? roundMoney(rental + insurance + (agent === 'zuzuche' ? oneWay : 0) + (kinds.includes('extras') ? extras : 0) + (kinds.includes('after_hours') ? afterHours : 0)) : 0;
  return { total, collected: amount, balance: roundMoney(total - amount) };
}

export function brokerReference(body: RecordValue): string {
  return String(body.refno ?? body.agentreference ?? body.agentrefno ?? '').trim();
}

export function selectBrokerExtras(options: RecordValue[], picked: unknown) {
  if (picked === undefined) return {selected: [], total:0};
  if (!Array.isArray(picked) || picked.length > 20) throw new Error('Invalid optionalfees');
  const seen = new Set<string>();
  const selected = picked.map(value => {
    const p = record(value), id = String(p.id), qty = Number(p.qty);
    const option = options.find(x => String(x.id) === id);
    if (!option || seen.has(id) || !Number.isInteger(qty) || qty < 1 || qty > Number(option.maxquantity || 1)) throw new Error('Invalid optional fee or quantity');
    seen.add(id);
    return {...option, qty, total:roundMoney(Number(option.totalfeeamount) * qty)};
  });
  return {selected, total:roundMoney(selected.reduce((sum, x) => sum + x.total, 0))};
}

export function backendFor(path: string, configured: string) {
  if (!/^\/(?:agent-api\/)?agent\/booking\/v3\.2\/?$/.test(path)) {
    throw new Error('Use the shared broker endpoint /agent/booking/v3.2/');
  }
  if (configured !== 'jb' && configured !== 'rcm') throw new Error('Agent configuration error');
  return configured;
}

export function bookingResults(saved: RecordValue) {
  const p = record(saved.payload), c = record(p.customer), q = record(saved.quote);
  const number = String(saved.booking_number ?? '');
  if (!/^\d{5,9}$/.test(number)) throw new Error('Booking number missing');
  // RCM-created bookings answer with RCM's own reference; older own-system bookings repeat the number.
  const ref = String(saved.reservationref || number);
  const cancelled = saved.status === 'cancelled';
  return {
    reservationref:ref, reservationno:Number(number),
    bookinginfo:[{reservationref:ref,reservationno:Number(number),bookingstatus:cancelled?'Cancelled':'Reservation',pickuplocationid:Number(p.pickuplocationid),dropofflocationid:Number(p.dropofflocationid),pickupdate:p.pickupdate,dropoffdate:p.dropoffdate,pickuptime:p.pickuptime,dropofftime:p.dropofftime ?? p.dropoffTime,vehiclecategoryid:Number(p.vehiclecategoryid),vehiclecategorytypeid:Number(q.vehiclecategorytypeid),vehiclecategory:q.category,numberofdays:Number(q.days),totalcost:Number(q.estimated_total),totalrateafterdiscount:Number(q.rental),totalinsuranceamount:Number(record(q.selected_insurance).total),agentcollected:Number(saved.agent_collected_amount)>0?1:0,totalpayments:Number(saved.agent_collected_amount),balanceowing:roundMoney(Number(q.estimated_total)-Number(saved.agent_collected_amount)),refno:saved.agent_reference}],
    customerinfo:[{firstname:c.firstname,lastname:c.lastname,email:c.email,mobile:c.mobile,phone:c.phone}],
    paymentinfo:[],
  };
}
/** What a repeated broker booking reference may do: only an identical, finished request is replayed. */
export function brokerRepeat(prior: RecordValue, requestHash: string): 'replay' | 'conflict' | 'in_progress' {
  if (prior.status === 'pending' || prior.status === 'unclear') return 'in_progress';
  return prior.request_hash === requestHash && String(prior.rcm_reservationno ?? '') ? 'replay' : 'conflict';
}

/** Broker replies carry RCM's booking number and reference, never a number generated by our system. */
export function rcmBrokerBooking(row: RecordValue): RecordValue {
  return { ...row, booking_number: String(row.rcm_reservationno ?? ''), reservationref: String(row.rcm_reservationref ?? '') };
}

/**
 * A broker's booking choices checked against RCM's own step3 reply (owner rule, 18 Dec 2026): insurance, kilometre
 * options, extras and fees are RCM's ids and RCM's amounts; only the hire rate in `results` is ours.
 */
export function brokerRcmSelection(results: RecordValue, body: RecordValue) {
  const car = records(results.availablecars).find(x => String(x.vehiclecategoryid) === String(body.vehiclecategoryid));
  // 2 = RCM takes the booking for staff approval (after hours).
  if (!car || ![1, 2].includes(Number(car.available))) throw new Error('Vehicle category is not available for these dates');
  const ins = records(results.insuranceoptions).find(i => String(i.id) === String(body.insuranceid));
  if (!ins) throw new Error('Invalid insuranceid');
  const kmId = String(body.extrakmsid ?? '0'), km = kmId === '0' || kmId === '' ? null : records(results.kmcharges).find(k => String(k.id) === kmId);
  if (km === undefined) throw new Error('Invalid extrakmsid');
  const options = records(results.optionalfees).map(o => ({ ...o, maxquantity: o.qtyapply === true ? Number(o.maxquantity) || 99 : 1 }));
  const extras = selectBrokerExtras(options, body.optionalfees);
  const mandatory = records(results.mandatoryfees), sum = (rows: RecordValue[]) => roundMoney(rows.reduce((a, r) => a + Number(r.totalfeeamount || 0), 0));
  const bond = mandatory.filter(f => /bond/i.test(String(f.name))), oneWay = mandatory.filter(f => /one[\s-]*way/i.test(String(f.name)));
  return {
    car, days: Number(car.numberofdays) || 0, rental: Number(car.totalrateafterdiscount) || 0, rentalBeforeDiscount: Number(car.totalratebeforediscount) || 0,
    insurance: { id: Number(ins.id), name: String(ins.name ?? ''), total: Number(ins.totalinsuranceamount) || 0 },
    km: km ? { id: Number(km.id), name: String(km.description ?? km.mileagedesc ?? ''), total: Number(km.totalamount) || 0 } : null,
    extras, bond: sum(bond), oneWay: sum(oneWay), counterFees: sum(mandatory.filter(f => !bond.includes(f) && !oneWay.includes(f))),
  };
}
