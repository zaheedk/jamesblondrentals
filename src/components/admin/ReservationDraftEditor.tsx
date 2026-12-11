import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Loader2, Save, X, User, Car, ShieldCheck, CircleDollarSign, CreditCard, FileText, Mail, Printer, Image, Users, StickyNote, Camera } from 'lucide-react';
import { toast } from 'sonner';
import CustomerLookupInput, { type CustomerMatch } from './CustomerLookupInput';
import AddressLookupInput from './AddressLookupInput';
import ReservationAdditionalDrivers from './ReservationAdditionalDrivers';
import { BookingFeesPanel, BookingInsurancePanel, BookingPaymentsPanel, useInvoiceActions } from './ReservationPricingPanels';
import type { RcmFinancial } from '@/lib/reservation-pricing';
import { CheckboxControl, DateTimeControl, FormRow, SelectControl, TextControl, YesNoControl } from './ReservationFormFields';
import { draftSchema, instant, localTime, draftVehicles, notifyDeskChanged, savedFormData, savedAdditionalDrivers, licenceClasses, fuelLevels, vehicleCurrentLocation, vehicleOdometer, type AdditionalDriver, type DeskReservation, type DeskVehicle, type DeskLocation, type DeskCategory } from '@/lib/reservation-desk';
import type { Json, Tables } from '@/integrations/supabase/types';
import { reservationNumberDigits } from '@/lib/reservation-search';
import { findAgency, useAgencies } from '@/lib/agencies';
import { closedMaintenance, maintenanceDetails } from '../../../supabase/functions/_shared/booking-maintenance-policy';

type Props = { entry: Partial<DeskReservation> | null; kind: 'reservation' | 'quotation'; locations: DeskLocation[]; categories: DeskCategory[]; vehicles: DeskVehicle[]; reservations: DeskReservation[]; settings: Tables<'booking_location_settings'>[]; countries: string[]; financial: RcmFinancial | null; onClose: () => void; onSaved: (id: string) => void };

/** Driver age on the pickup date from the primary driver's date of birth. */
const ageAt = (dob: string | null | undefined, on: string) => { if (!dob || !on) return null; const [y, m, d] = dob.split('-').map(Number), [py, pm, pd] = on.slice(0, 10).split('-').map(Number); const age = py - y - (pm < m || (pm === m && pd < d) ? 1 : 0); return Number.isFinite(age) && age > 0 ? age : null; };

export default function ReservationDraftEditor({ entry, kind, locations, categories, vehicles, reservations, settings, countries, financial, onClose, onSaved }: Props) {
  const zone = (id: string) => settings.find(setting => setting.location_id === id)?.timezone || 'Pacific/Auckland';
  const [values, setValues] = useState({ status: entry?.status || kind, pickup_location_id: entry?.pickup_location_id || '', return_location_id: entry?.return_location_id || '', category_id: entry?.category_id || '', vehicle_id: entry?.vehicle_id || null,
    customer_first_name: entry?.customer_first_name || '', customer_last_name: entry?.customer_last_name || '', customer_email: entry?.customer_email || '', customer_phone: entry?.customer_phone || '', driver_age: entry?.driver_age ?? null,
    customer_id: entry?.customer_id || null, customer_mobile: entry?.customer_mobile || '', customer_dob: entry?.customer_dob || null, customer_address: entry?.customer_address || '', customer_city: entry?.customer_city || '', customer_state: entry?.customer_state || '', customer_postcode: entry?.customer_postcode || '', customer_country: entry?.customer_country || 'New Zealand', licence_number: entry?.licence_number || '', licence_issued_in: entry?.licence_issued_in || '', licence_expiry: entry?.licence_expiry || null,
    agent_name: entry?.agent_name || '', agent_reference: entry?.agent_reference || '', flight_number: entry?.flight_number || '', notes: entry?.notes || '', cancel_reason: entry?.cancel_reason || '', request_id: entry?.request_id || crypto.randomUUID(), revision: entry?.revision || 1 });
  const [formData, setFormData] = useState(() => savedFormData(entry?.form_data));
  const agencies = useAgencies();
  const [additionalDrivers, setAdditionalDrivers] = useState<AdditionalDriver[]>(() => savedAdditionalDrivers(entry?.additional_drivers));
  const [pickup, setPickup] = useState(entry?.pickup_at ? localTime(entry.pickup_at, zone(entry.pickup_location_id || '')) : '');
  const [end, setEnd] = useState(entry?.return_at ? localTime(entry.return_at, zone(entry.return_location_id || '')) : '');
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get('tab') || 'driver');
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => { contentRef.current?.scrollTo({ top: 0 }); window.scrollTo({ top: 0 }); }, [tab]);
  const [locationSearch, setLocationSearch] = useState('');
  const [newDriverSignal, setNewDriverSignal] = useState(0);
  const [additionalEditorOpen, setAdditionalEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const readOnly = closedMaintenance(entry?.status);
  const rcmCopy = entry?.source?.startsWith('rcm-import-') === true;
  const maintained = !!entry?.id;
  const bookingLocked = readOnly;
  const countryOptions = Array.from(new Set(['New Zealand', ...countries, values.customer_country].filter(Boolean))).sort((a, b) => a.localeCompare(b));
  const set = (key: string, value: unknown) => { setError(''); setValues(current => ({ ...current, [key]: value })); };
  const setDetail = (key: keyof typeof formData, value: unknown) => { setError(''); setFormData(current => ({ ...current, [key]: value })); };
  const available = useMemo(() => {
    const category = categories.find(item => item.id === values.category_id); const location = locations.find(item => item.id === values.pickup_location_id);
    if (!category || !location || !pickup || !end || !values.return_location_id) return [];
    try { return draftVehicles(vehicles, reservations, category, location, values.return_location_id, instant(pickup, zone(location.id)), instant(end, zone(values.return_location_id)), entry?.id, Math.max(0, ...settings.map(setting => setting.turnaround_hours || 0))); } catch { return []; }
  }, [values.category_id, values.pickup_location_id, values.return_location_id, pickup, end, vehicles, reservations, settings, entry?.id]);
  const vehicleChoices = vehicles.filter(vehicle => vehicle.id === values.vehicle_id || available.some(item => item.id === vehicle.id));
  // A vehicle chosen before the form opened (sheet click) gets the same location/kms fill as a manual pick.
  useEffect(() => {
    if (readOnly || !values.vehicle_id) return;
    const chosen = vehicles.find(v => v.id === values.vehicle_id); if (!chosen) return;
    if (!formData.current_location_id) { let at: string | null = null; try { at = pickup ? instant(pickup, zone(values.pickup_location_id)) : null; } catch { at = null; } const loc = vehicleCurrentLocation(chosen, reservations, locations, at, entry?.id); if (loc) setFormData(c => ({ ...c, current_location_id: loc })); }
    if (formData.kms_out == null) { const km = vehicleOdometer(chosen); if (km != null) setFormData(c => ({ ...c, kms_out: km })); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values.vehicle_id, vehicles, reservations.length]);
  const locationName = (id: string) => locations.find(location => location.id === id)?.name || '—';
  const categoryName = categories.find(category => category.id === values.category_id)?.name || '—';
  const vehicleName = vehicles.find(vehicle => vehicle.id === values.vehicle_id);
  const renterName = [values.customer_first_name, values.customer_last_name].filter(Boolean).join(' ') || '—';
  const title = entry?.reservation_no ? `Update booking #${reservationNumberDigits(entry.reservation_no)}` : kind === 'quotation' ? 'New quotation' : 'New reservation';
  const statusLabel = values.status === 'on_hire' ? 'Hired' : values.status === 'returned' ? 'Returned' : values.status === 'cancelled' ? 'Cancelled' : values.status === 'quotation' ? 'Quotation' : 'Reservation';

  const save = async (stayOnTab?: string) => {
    setError('');
    try {
      const parsed = draftSchema.parse({ ...values, status: values.status, form_data: formData, additional_drivers: additionalDrivers, pickup_at: instant(pickup, zone(values.pickup_location_id)), return_at: instant(end, zone(values.return_location_id)) });
      setSaving(true);
      const response = maintained && entry?.id
        ? await supabase.functions.invoke('booking-maintenance', { body: { action: 'save', id: entry.id, revision: entry.revision, details: maintenanceDetails(parsed) } })
        : await supabase.rpc('booking_reservation_save', { _id: entry?.id || null, _data: parsed as Json });
      if (response.error) throw response.error;
      if (response.data && typeof response.data === 'object' && 'error' in response.data) throw new Error(String(response.data.error));
      const savedId = maintained ? entry?.id : String(response.data);
      if (!savedId) throw new Error('Booking identity missing');
      const read = maintained ? await supabase.from('booking_reservations').select('id,revision,form_data,additional_drivers').eq('id', savedId).single() : await supabase.rpc('booking_staff_created_read', { _id: savedId });
      const proof = read.data as { revision: number; form_data: unknown; additional_drivers: unknown } | null;
      if (read.error || !proof || proof.revision !== (entry?.revision || 0) + 1 || JSON.stringify(savedFormData(proof.form_data)) !== JSON.stringify(parsed.form_data) || JSON.stringify(savedAdditionalDrivers(proof.additional_drivers)) !== JSON.stringify(parsed.additional_drivers)) {
        setError('Save returned, but the booking could not be verified. Reopen it before trying again.');
        return;
      }
      notifyDeskChanged();
      toast.success('Booking saved'); onSaved(savedId); setSaved(true);
      if (stayOnTab) { const url = new URL(window.location.href); url.searchParams.set('desk-form', savedId); ['vehicle','category','location','pickup','kind'].forEach(k => url.searchParams.delete(k)); url.searchParams.set('tab', stayOnTab); window.location.replace(url.toString()); return; }
      window.setTimeout(() => window.close(), 800);
    } catch (caught) {
      const message = caught && typeof caught === 'object' && 'issues' in caught ? (caught as { issues: { message: string }[] }).issues[0]?.message : caught && typeof caught === 'object' && 'message' in caught ? String(caught.message) : 'Unable to save booking draft';
      setError(message || 'Check the booking details');
    } finally { setSaving(false); }
  };

  const input = (key: keyof typeof values, label: string, type = 'text', maxLength = 80) => <TextControl id={`draft-${key}`} label={label} type={type} maxLength={maxLength} disabled={readOnly} value={values[key] as string | number | null} onChange={value => set(key, key === 'driver_age' ? (value ? Number(value) : null) : value)} />;
  const detailInput = (key: keyof typeof formData, label: string, type = 'text', maxLength = 200) => <TextControl id={`draft-${key}`} label={label} type={type} maxLength={maxLength} disabled={readOnly} value={formData[key] as string | number | null} onChange={value => setDetail(key, ['travellers', 'kms_out', 'kms_in'].includes(key) ? (value ? Number(value) : null) : value)} />;
  const detailSelect = (key: keyof typeof formData, label: string, options: string[], placeholder?: string) => <SelectControl id={`draft-${key}`} label={label} disabled={readOnly} value={formData[key] as string | null} options={options} placeholder={placeholder} onChange={value => setDetail(key, value)} />;
  const lookup = (key: 'customer_last_name' | 'customer_email' | 'customer_mobile', label: string, type = 'text') => <FormRow id={`draft-${key}`} label={label}><CustomerLookupInput id={`draft-${key}`} type={type} disabled={readOnly} maxLength={key === 'customer_email' ? 254 : key === 'customer_mobile' ? 30 : 80} value={values[key]} onChange={value => set(key, value)} onPick={pickCustomer} /></FormRow>;
  const pickCustomer = (customer: CustomerMatch) => { setError(''); setValues(current => ({ ...current, customer_id: customer.id, customer_last_name: customer.last_name || '', customer_first_name: customer.first_name || '', customer_email: customer.email || '', customer_phone: customer.phone || '', customer_mobile: customer.mobile || '', customer_dob: customer.dob || null, customer_address: customer.address || '', customer_city: customer.city || customer.suburb || '', customer_state: customer.state_province || '', customer_postcode: customer.postcode || '', customer_country: customer.country || 'New Zealand', licence_number: customer.license_number || '', licence_issued_in: customer.license_country || '', licence_expiry: customer.license_expiry || null })); toast.success(`Loaded ${customer.first_name || ''} ${customer.last_name}`.trim()); };
  const locationSelect = (key: 'pickup_location_id' | 'return_location_id', label: string) => <FormRow id={`draft-${key}`} label={label}><select id={`draft-${key}`} className="management-native-select" disabled={bookingLocked} value={values[key]} onChange={event => { set(key, event.target.value); }}><option value="">Please select…</option>{locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}</select></FormRow>;
  const searchLocation = (value: string) => {
    setLocationSearch(value);
    const location = locations.find(item => item.name.toLowerCase() === value.trim().toLowerCase() || item.code.toLowerCase() === value.trim().toLowerCase());
    if (location && !bookingLocked) { set('pickup_location_id', location.id); if (!values.return_location_id) set('return_location_id', location.id); set('vehicle_id', null); setTab('booking'); }
  };
  const openNotes = () => { setTab('booking'); window.setTimeout(() => document.getElementById('draft-notes')?.focus(), 0); };
  const documentButton = (label: string, icon: ReactNode, onClick?: () => void, disabled = true) => <Button type="button" variant="secondary" disabled={disabled} title={disabled ? 'Available after the relevant document, email, payment or counter connection is reviewed' : undefined} onClick={onClick}>{icon}{label}</Button>;
  const pricingProps = { financial, formData, onChange: setFormData, readOnly, pickup, end, pickupLocationId: values.pickup_location_id, returnLocationId: values.return_location_id, categoryId: values.category_id, driverAge: values.driver_age ?? ageAt(values.customer_dob, pickup), locations, categories, customerEmail: values.customer_email };

  const vehicleDescription = vehicleName ? [categoryName, vehicleName.make, vehicleName.model, vehicleName.rego ? `Rego.: ${vehicleName.rego}` : ''].filter(Boolean).join(' ') : categoryName;
  const invoice = useInvoiceActions({ ...pricingProps, reservationId: entry?.id, reservationNumber: entry?.reservation_no || undefined, renterName, address: [values.customer_address, values.customer_city].filter(Boolean).join(', '), vehicleDescription, locationName, kmsOut: formData.kms_out, kmsIn: formData.kms_in, fuelOut: formData.fuel_out, fuelIn: formData.fuel_in, notes: values.notes, agentReference: values.agent_reference, billTo: formData.customer_company || renterName });

  const hireLength = (() => { if (!pickup || !end) return undefined; const ms = Date.parse(`${end}:00Z`) - Date.parse(`${pickup}:00Z`); if (!(ms > 0)) return ms <= 0 ? 'Before pickup' : undefined; const days = Math.floor(ms / 864e5), hours = Math.round((ms % 864e5) / 36e5); return [days && `${days} day${days > 1 ? 's' : ''}`, hours && `${hours} hr${hours > 1 ? 's' : ''}`].filter(Boolean).join(' ') || undefined; })();
  return <section className="management-theme management-panel reservation-form-page bg-card flex flex-col">
    <header className="reservation-command-header">
      <div className="reservation-command-title"><h2>{title}{entry?.id && <span> - {renterName}</span>}<small>(Youngest Driver: {values.driver_age ?? '—'})</small></h2>{entry?.id && <p>Internal reference: {entry.id}</p>}</div>
      <div className="reservation-command-actions"><input list="reservation-locations" aria-label="Search for location" placeholder="Search for location…" value={locationSearch} disabled={bookingLocked} onChange={event => searchLocation(event.target.value)} /><datalist id="reservation-locations">{locations.map(location => <option key={location.id} value={location.name}>{location.code}</option>)}</datalist><span>{saved ? 'Saved' : entry?.id ? 'Saved booking' : 'Unsaved'}</span>{!readOnly && <Button type="button" size="sm" disabled={saving || saved} onClick={() => void save()}>{saving ? <Loader2 className="animate-spin" /> : <Save />}Submit</Button>}<Button type="button" size="sm" variant="destructive" disabled={saving} onClick={onClose}>Cancel</Button><Button type="button" variant="ghost" size="icon" aria-label="Close booking window" disabled={saving} onClick={onClose}><X /></Button></div>
    </header>
    <Tabs value={tab} onValueChange={next => { if (next === 'payments' && !entry?.id && !readOnly && !saving) { setTab(next); void save('payments'); return; } setTab(next); }} className="flex flex-col flex-1 min-h-0">
      <div className="reservation-tab-wrap"><TabsList className="management-editor-tabs rounded-none h-auto justify-start shrink-0"><TabsTrigger value="driver"><User />Drivers Details</TabsTrigger><TabsTrigger value="booking"><Car />Booking Details</TabsTrigger><TabsTrigger value="insurance"><ShieldCheck />Insurance</TabsTrigger><TabsTrigger value="fees"><CircleDollarSign />Booking Fees</TabsTrigger><TabsTrigger value="payments"><CreditCard />Booking Payments</TabsTrigger><TabsTrigger value="documents"><FileText />Booking Documents</TabsTrigger></TabsList><Badge variant="outline">{statusLabel}</Badge></div>
      <div ref={contentRef} className="reservation-form-content min-h-0 flex-1">
        <TabsContent value="driver" className="reservation-driver">
          <section className="reservation-primary-driver"><div className="reservation-section-bar"><h3>Primary Driver</h3>{values.customer_id && <button type="button" className="reservation-text-button" onClick={() => set('customer_id', null)}>Unlink customer</button>}</div>
            {!additionalEditorOpen && <div className="reservation-driver-grid"><div className="reservation-driver-column">
              {lookup('customer_last_name', 'Last Name *:')}{input('customer_first_name', 'First Name:')}{lookup('customer_email', 'Email:', 'email')}{input('customer_dob', 'DOB:', 'date')}{input('customer_phone', 'Phone:', 'tel', 30)}{lookup('customer_mobile', 'Mobile:', 'tel')}{detailInput('customer_fax', 'Fax:', 'text', 30)}{input('licence_number', 'License No:', 'text', 40)}{input('licence_issued_in', 'Issued In:', 'text', 60)}{input('licence_expiry', 'Expiry Date:', 'date')}
              <div className="reservation-subfield"><CheckboxControl id="draft-licence-lifetime" label="Life Time" checked={formData.licence_lifetime} disabled={readOnly} onChange={value => { setDetail('licence_lifetime', value); if (value) set('licence_expiry', null); }} /></div>
              {detailSelect('licence_class', 'License Class:', licenceClasses)}
            </div><div className="reservation-driver-column">
              {detailInput('customer_company', 'Company:', 'text', 120)}<FormRow id="draft-customer_address" label="Address:"><AddressLookupInput id="draft-customer_address" disabled={readOnly} value={values.customer_address} onChange={value => set('customer_address', value)} onPick={address => setValues(current => ({ ...current, customer_address: address.address || current.customer_address, customer_city: address.city || address.suburb || current.customer_city, customer_state: address.state || '', customer_postcode: address.postcode || '', customer_country: address.country || current.customer_country }))} /></FormRow>
              {input('customer_city', 'City:')}{input('customer_state', 'State:')}{input('customer_postcode', 'Postcode:', 'text', 12)}<SelectControl id="draft-customer-country" label="Country of Residence:" value={values.customer_country} options={countryOptions} disabled={readOnly} onChange={value => set('customer_country', value)} />{detailInput('customer_local_address', 'Local Address:')}{detailInput('customer_occupation', 'Occupation:', 'text', 80)}
              <YesNoControl id="draft-mailing-list" label="Mailing List:" value={formData.customer_mailing_list} disabled={readOnly} onChange={value => setDetail('customer_mailing_list', value)} />{detailInput('payment_type', 'Payment Type:', 'text', 60)}{detailInput('invoicing_method', 'Invoicing Method:', 'text', 60)}
            </div></div>}
          </section>
          <ReservationAdditionalDrivers drivers={additionalDrivers} onChange={setAdditionalDrivers} countries={countryOptions} readOnly={readOnly} newDriverSignal={newDriverSignal} onFormOpenChange={setAdditionalEditorOpen} />
        </TabsContent>

        <TabsContent value="booking" className="reservation-booking-tab">
          <section className="reservation-form-section"><h3>Vehicle Selection:</h3><FormRow id="draft-vehicle" label="Vehicle:"><select id="draft-vehicle" className="management-native-select" disabled={bookingLocked || values.status === 'quotation'} value={values.vehicle_id || ''} onChange={event => { const id = event.target.value || null; const chosen = vehicles.find(v => v.id === id); set('vehicle_id', id); setDetail('current_location_id', vehicleCurrentLocation(chosen, reservations, locations, (() => { try { return pickup ? instant(pickup, zone(values.pickup_location_id)) : null; } catch { return null; } })(), entry?.id)); if (chosen && formData.kms_out == null) setDetail('kms_out', vehicleOdometer(chosen)); }}><option value="">Unallocated</option>{vehicleChoices.map(vehicle => <option key={vehicle.id} value={vehicle.id}>{[categoryName, vehicle.make, vehicle.model, vehicle.rego].filter(Boolean).join(' - ')}</option>)}</select></FormRow>
            <FormRow id="draft-current-location" label="Current location:"><select id="draft-current-location" className="management-native-select" disabled={readOnly} value={formData.current_location_id || ''} onChange={event => setDetail('current_location_id', event.target.value || null)}><option value="">Please select…</option>{locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}</select></FormRow>
            <div className="reservation-two-pairs"><div>{detailInput('kms_out', 'Kms Out:', 'number')}{detailSelect('fuel_out', 'Fuel Out', fuelLevels)}</div><div>{detailInput('kms_in', 'Kms in:', 'number')}{detailSelect('fuel_in', 'Fuel In', fuelLevels)}</div></div>
          </section>
          <section className="reservation-form-section"><h3>Booking Details:</h3><div className="reservation-driver-grid"><div className="reservation-driver-column">
            <FormRow id="draft-type" label="Type:"><div className="reservation-type-control"><select id="draft-type" className="management-native-select" disabled={bookingLocked} value={values.status} onChange={event => { set('status', event.target.value); if (event.target.value === 'quotation') set('vehicle_id', null); }}><option value="reservation">Reservation</option><option value="quotation">Quotation</option><option value="cancelled">Cancelled</option><option value="on_hire">Hired</option><option value="returned">Returned</option><option value="maintenance">Maintenance</option></select><CheckboxControl id="draft-do-not-move" label="Do Not Move!" checked={formData.do_not_move} disabled={readOnly} onChange={value => setDetail('do_not_move', value)} /></div></FormRow>
            <FormRow id="draft-category" label="Vehicle Category: *"><select id="draft-category" className="management-native-select" disabled={bookingLocked} value={values.category_id} onChange={event => { set('category_id', event.target.value); set('vehicle_id', null); }}><option value="">Please select…</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></FormRow>
            {locationSelect('pickup_location_id', 'Pickup Location: *')}<DateTimeControl id="draft-pickup" label="Pickup Date & Time: *" disabled={bookingLocked} value={pickup} onChange={next => { setPickup(next); if (next && (!end || end <= next)) { const d = new Date(`${next.slice(0, 10)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); setEnd(`${d.toISOString().slice(0, 10)}T${next.slice(11, 16)}`); } }} />
            {locationSelect('return_location_id', 'Dropoff Location: *')}<DateTimeControl id="draft-return" label="Dropoff Date & Time: *" disabled={bookingLocked} value={end} defaultTime={pickup.slice(11, 16) || '09:00'} hint={hireLength} onChange={setEnd} />
            {detailSelect('rental_source', 'Source:', ['Online Booking', 'Office', 'Phone', 'Agent API'])}{input('driver_age', 'Youngest Driver:', 'number')}{detailSelect('transmission', 'Transmission:', ['No Preference', 'Automatic', 'Manual'])}{detailInput('travellers', 'Travellers:', 'number')}
          </div><div className="reservation-driver-column">
            <YesNoControl id="draft-reverse-booking" label="Rev. Booking:" value={formData.reverse_booking} disabled={readOnly} onChange={value => setDetail('reverse_booking', value)} />{detailSelect('brand', 'Brand:', ['James Blond Rentals'])}{input('flight_number', 'Arrival:', 'text', 20)}{detailInput('collection_point', 'Collection Point:')}{detailInput('departure_flight_number', 'Departure:', 'text', 20)}{detailInput('return_point', 'Return Point:')}{detailInput('campaign_code', 'Campaign Code:', 'text', 60)}<SelectControl id="draft-agency" label="Agency:" disabled={readOnly} value={formData.agency || null} options={[...new Set([...(agencies.data || []).filter(a => !a.inactive).map(a => a.name), ...(formData.agency ? [formData.agency] : [])])]} placeholder="No agency" onChange={value => { const agency = findAgency(agencies.data || [], value || ''); setFormData(current => ({ ...current, agency: value || '', pricing_selection: { ...current.pricing_selection, agent_collects: agency ? [...agency.collects] : [] } })); }} />{input('agent_name', 'Agent:', 'text', 120)}{detailInput('agent_email', 'Agent Email:', 'email', 254)}{input('agent_reference', 'Reference No:', 'text', 60)}
          </div></div></section>
          <section className="reservation-notes-section"><Label htmlFor="draft-notes"><strong>Notes:</strong> (these notes may appear on customer-facing documents, depending on your system parameters)</Label><Textarea id="draft-notes" disabled={readOnly} maxLength={4000} value={values.notes} onChange={event => set('notes', event.target.value)} />{entry?.id && !bookingLocked && <div className="reservation-cancel-controls"><Label htmlFor="draft-cancel-reason">Cancellation reason</Label><Textarea id="draft-cancel-reason" maxLength={500} value={values.cancel_reason} onChange={event => set('cancel_reason', event.target.value)} /><Button type="button" variant={values.status === 'cancelled' ? 'destructive' : 'outline'} disabled={!values.cancel_reason.trim()} onClick={() => set('status', values.status === 'cancelled' ? entry.status : 'cancelled')}>{values.status === 'cancelled' ? 'Marked for cancellation' : 'Mark draft for cancellation'}</Button></div>}</section>
        </TabsContent>

        <TabsContent value="insurance"><BookingInsurancePanel {...pricingProps} /></TabsContent>
        <TabsContent value="fees" className="reservation-fees-tab"><BookingFeesPanel {...pricingProps} /></TabsContent>

        <TabsContent value="payments" className="reservation-payments-tab"><BookingPaymentsPanel {...pricingProps} reservationId={entry?.id} reservationNumber={entry?.reservation_no} bookingStatus={values.status} renterName={renterName} vehicleDescription={vehicleName ? [vehicleName.make, vehicleName.model, vehicleName.rego].filter(Boolean).join(' ') : categoryName} locationName={locationName} /></TabsContent>

        <TabsContent value="documents" className="reservation-documents-tab"><div className="reservation-document-panel"><div><h3>Documents</h3>{documentButton('Summary', <FileText />)}{documentButton('Rental Agreement', <FileText />, () => window.open(`/admin/rental-agreement?desk=${entry?.id}&paper=1`, '_blank', 'noopener'), !entry?.id)}{documentButton('Print Invoice', <Printer />, () => invoice.print('invoice'), !invoice.ready)}{documentButton('Print Receipt', <FileText />, () => invoice.print('receipt'), !invoice.ready)}{documentButton('Print Confirmation', <Printer />, () => invoice.print('confirmation'), !invoice.ready)}{documentButton('Images/Uploads', <Image />)}{documentButton('Pickup Sign', <FileText />)}</div><div><h3>Email</h3>{documentButton(invoice.sending === 'receipt' ? 'Sending…' : 'Email Receipt', <Mail />, () => invoice.email('receipt'), !invoice.ready || !!invoice.sending)}{documentButton(invoice.sending === 'invoice' ? 'Sending…' : 'Email Invoice', <Mail />, () => invoice.email('invoice'), !invoice.ready || !!invoice.sending)}{documentButton(invoice.sending === 'confirmation' ? 'Sending…' : 'Email Confirmation', <Mail />, () => invoice.email('confirmation'), !invoice.ready || !!invoice.sending)}{documentButton(invoice.sending === 'card' ? 'Sending…' : 'Credit Card Link', <Mail />, invoice.cardLink, !invoice.ready || !!invoice.sending)}{documentButton('Email Customer', <Mail />)}</div><div><h3>Other</h3>{documentButton('Additional Drivers', <Users />, () => { setTab('driver'); setNewDriverSignal(signal => signal + 1); }, readOnly || additionalDrivers.length >= 8)}{documentButton('Notes', <StickyNote />, openNotes, false)}{documentButton('Vehicle Details', <Car />, () => setTab('booking'), false)}{documentButton('Vehicle Photos', <Camera />)}{documentButton('Add Damage Record', <Car />)}{documentButton('Vehicle Damage List', <Car />)}</div></div>{invoice.dialog}</TabsContent>
      </div>
    </Tabs>
    {rcmCopy && <p className="reservation-readonly-note">RCM import · changes are saved in James Blond only, not RCM. Original recorded charges are retained.</p>}
    {entry?.interim_id && <p className="reservation-readonly-note">James Blond booking · changes update the vehicle hold. Original recorded charges are retained.</p>}
    {error && <p role="alert" className="reservation-form-error">{error}</p>}
  </section>;
}
