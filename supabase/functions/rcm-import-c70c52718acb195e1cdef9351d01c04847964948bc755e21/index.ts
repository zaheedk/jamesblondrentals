import { createClient } from 'jsr:@supabase/supabase-js@2';

const hashes: Record<string, string> = {
  fleet: '13f531663c3c319716983b9c2bc7571f40ab95dca92d8cd0082d1bf0e1fd264d',
  bookings: '0afde7576f31b29a72f73454ab2f0fa65e12095beee2ca8596780396f45ac890',
};

async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function transmission(value: unknown) {
  const raw = String(value || '');
  if (raw === 'Auto') return 'Automatic';
  return ['', 'Automatic', 'Manual', 'Other'].includes(raw) ? raw : 'Other';
}

function fuel(value: unknown) {
  const raw = String(value || '');
  if (['', 'Petrol', 'Diesel', 'Hybrid', 'Electric', 'Other'].includes(raw)) return raw;
  if (raw.startsWith('Petrol')) return 'Petrol';
  if (raw.startsWith('Diesel')) return 'Diesel';
  if (raw.startsWith('Hybrid')) return 'Hybrid';
  if (raw.startsWith('Electric')) return 'Electric';
  return 'Other';
}

Deno.serve(async req => {
  if (req.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 });
  const kind = new URL(req.url).searchParams.get('kind') || '';
  const raw = await req.text();
  if (!hashes[kind] || await digest(raw) !== hashes[kind]) return Response.json({ error: 'Import payload rejected' }, { status: 403 });

  try {
    const rows = JSON.parse(raw) as Record<string, unknown>[];
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    const now = new Date().toISOString();

    if (kind === 'fleet') {
      assert(rows.length === 186, 'Unexpected fleet row count');
      const { data: vehicles, error } = await db.from('vehicles').select('id,rego');
      if (error) throw error;
      const byRego = new Map((vehicles || []).map(v => [v.rego, v.id]));
      const missing = rows.map(r => String(r.rego)).filter(rego => !byRego.has(rego));
      assert(missing.length === 0, `Fleet vehicles missing: ${missing.join(', ')}`);
      for (let i = 0; i < rows.length; i += 25) {
        const updates = await Promise.all(rows.slice(i, i + 25).map(r => db.from('vehicles').update({ year: r.year }).eq('rego', String(r.rego))));
        const failed = updates.find(r => r.error);
        if (failed?.error) throw failed.error;
      }
      const details = rows.map(r => ({
        vehicle_id: byRego.get(String(r.rego)), fleet_number: r.fleet_number || '', vin: r.vin || '',
        engine_number: r.engine_number || '', key_number: r.key_number || '', owning_branch: r.owning_branch || '',
        transmission: transmission(r.transmission), fuel_type: fuel(r.fuel_type), tank_capacity: r.tank_capacity,
        colour: r.colour || '', odometer: r.odometer, inspection_due: r.inspection_due,
        registration_due: r.registration_due, on_fleet_date: r.on_fleet_date, off_fleet_date: r.off_fleet_date,
        notes: [r.notes || '', fuel(r.fuel_type) !== String(r.fuel_type || '') ? `RCM fuel type: ${r.fuel_type}` : ''].filter(Boolean).join('\n'), updated_at: now,
      }));
      const saved = await db.from('fleet_vehicle_details').upsert(details, { onConflict: 'vehicle_id' });
      if (saved.error) throw saved.error;
      return Response.json({ ok: true, fleet_details: details.length, east_auckland_excluded: true });
    }

    assert(kind === 'bookings' && rows.length === 250, 'Unexpected booking row count');
    const existingPzz = await db.from('vehicles').select('id').eq('rego', 'PZZ969').maybeSingle();
    if (existingPzz.error) throw existingPzz.error;
    if (!existingPzz.data) {
      const pzz = await db.from('vehicles').insert([{ rego: 'PZZ969', model: 'Aqua Hybrid', category: 'Standard Midsize', branch: 'AKL', active: true, notes: 'Base vehicle record from RCM booking #34694; not present in Report_Fleet_List_3.xlsx' }]);
      if (pzz.error) throw pzz.error;
    }
    const [{ data: vehicles, error: ve }, { data: categories, error: ce }, { data: branches, error: be }] = await Promise.all([
      db.from('vehicles').select('id,rego'), db.from('vehicle_categories').select('id,code,name'), db.from('branches').select('id,code'),
    ]);
    if (ve) throw ve; if (ce) throw ce; if (be) throw be;
    const vehicleByRego = new Map((vehicles || []).map(v => [v.rego, v.id]));
    const categoryByName = new Map((categories || []).flatMap(c => [[c.name, c.id], [c.code, c.id]] as const));
    const branchByCode = new Map((branches || []).map(b => [b.code, b.id]));
    const customerIds = [...new Set(rows.map(r => String(r.customer_rcm_id || '')).filter(Boolean))];
    const customers = await db.from('customers').select('id,customer_id').in('customer_id', customerIds);
    if (customers.error) throw customers.error;
    const customerByRcm = new Map((customers.data || []).map(c => [c.customer_id, c.id]));
    const included = rows.filter(r => r.pickup_code !== 'QTAP' && r.return_code !== 'QTAP');
    assert(included.length === 249, 'Unexpected included booking count');
    for (const r of included) {
      assert(vehicleByRego.has(String(r.rego)), `Vehicle missing for #${r.res}: ${r.rego}`);
      assert(categoryByName.has(String(r.category)), `Category missing for #${r.res}: ${r.category}`);
      assert(branchByCode.has(String(r.pickup_code)) && branchByCode.has(String(r.return_code)), `Branch missing for #${r.res}`);
    }
    const records = included.map(r => ({
      request_id: r.request_id, reservation_no: `#${r.res}`, status: r.status,
      pickup_location_id: branchByCode.get(String(r.pickup_code)), return_location_id: branchByCode.get(String(r.return_code)),
      pickup_at: r.pickup_at, return_at: r.return_at, category_id: categoryByName.get(String(r.category)), vehicle_id: vehicleByRego.get(String(r.rego)),
      customer_first_name: r.first_name || '', customer_last_name: r.last_name, customer_email: r.email || '', customer_phone: r.phone || '',
      driver_age: r.driver_age, agent_name: r.agent_name || '', agent_reference: r.agent_reference || '', flight_number: '',
      source: 'rcm-import-2026-12-08', notes: r.notes || '', cancel_reason: '', created_by: null,
      created_at: r.booked_at || now, updated_at: now, revision: 1, pricing_status: 'unpriced',
      customer_id: customerByRcm.get(String(r.customer_rcm_id)) || null, customer_mobile: r.mobile || '', customer_dob: r.dob,
      customer_address: r.address || '', customer_city: r.city || '', customer_state: r.state || '', customer_postcode: r.postcode || '',
      customer_country: r.country || 'New Zealand', licence_number: r.licence_number || '', licence_issued_in: r.licence_issued_in || '', licence_expiry: r.licence_expiry,
    }));
    const inserted = await db.from('booking_reservations').upsert(records, { onConflict: 'reservation_no', ignoreDuplicates: true });
    if (inserted.error) throw inserted.error;
    const pzzVehicle = vehicleByRego.get('PZZ969');
    if (pzzVehicle) {
      const detail = await db.from('fleet_vehicle_details').upsert([{ vehicle_id: pzzVehicle, fleet_number: '', vin: '', engine_number: '', key_number: '', owning_branch: 'AKL', transmission: '', fuel_type: '', colour: '', notes: 'No fleet-detail row supplied in Report_Fleet_List_3.xlsx' }], { onConflict: 'vehicle_id', ignoreDuplicates: true });
      if (detail.error) throw detail.error;
    }
    const reservationNos = records.map(r => r.reservation_no);
    const saved = await db.from('booking_reservations').select('id,reservation_no').in('reservation_no', reservationNos);
    if (saved.error) throw saved.error;
    const savedIds = (saved.data || []).map(r => r.id);
    const history = await db.from('booking_reservation_history').select('reservation_id').in('reservation_id', savedIds).eq('action', 'imported');
    if (history.error) throw history.error;
    const hasHistory = new Set((history.data || []).map(h => h.reservation_id));
    const audit = (saved.data || []).filter(r => !hasHistory.has(r.id)).map(r => ({ reservation_id: r.id, changed_by: null, action: 'imported', detail: { source: 'Booking_Export_08-12-2026.xlsx', reservation_no: r.reservation_no } }));
    if (audit.length) {
      const audited = await db.from('booking_reservation_history').insert(audit);
      if (audited.error) throw audited.error;
    }
    return Response.json({ ok: true, bookings: saved.data?.length || 0, skipped_queenstown: 1, audit_added: audit.length, statuses: { reservation: records.filter(r => r.status === 'reservation').length, on_hire: records.filter(r => r.status === 'on_hire').length, returned: records.filter(r => r.status === 'returned').length } });
  } catch (error) {
    const message = error instanceof Error ? error.message : error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Import failed';
    return Response.json({ error: message }, { status: 500 });
  }
});
