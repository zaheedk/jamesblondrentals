import invoiceLogo from '@/assets/jb-invoice-logo.png.asset.json';
import { companyFromSettings, invoiceDate, invoiceHtml, money, type DocumentKind, type InvoiceData, type InvoiceLine, type InvoicePayment } from '@/lib/booking-invoice';
import { Fragment, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SelectControl } from './ReservationFormFields';
import ReservationSavedCards from './ReservationSavedCards';
import { useSystemParams } from '@/lib/system-parameters';
import ReservationCardPayments from './ReservationCardPayments';
import { agentCollectLabels, AGENT_COLLECTS } from '@/lib/agencies';
import { addedExtraFees, agentCollectedAmount, defaultUnitPrice, actualBalance, actualFeeLines, actualPayments, calculateDraftPrice, isInsuranceLine, isMileageLine, nzd, type DraftPriceContext, type RcmFinancial } from '@/lib/reservation-pricing';
import type { ReservationFormData, DeskCategory, DeskLocation } from '@/lib/reservation-desk';
import type { SetupConfigRecord } from '@/lib/booking-system-setup';

type CommonProps = { financial: RcmFinancial | null; formData: ReservationFormData; onChange: (value: ReservationFormData) => void; readOnly: boolean; pickup: string; end: string; pickupLocationId: string; returnLocationId: string; categoryId: string; driverAge: number | null; locations: DeskLocation[]; categories: DeskCategory[]; customerEmail?: string; pricingSave?: { id: string; revision: number } };

function useSetup(enabled: boolean) {
  return useQuery({ queryKey: ['reservation-pricing-setup'], enabled, queryFn: async () => {
    const records: SetupConfigRecord[] = [];
    const kinds = ['season','rate_band','rate','extra_fee','mileage','rate_discount','insurance'];
    for (let offset = 0; ; offset += 1000) {
      const result = await supabase.from('booking_system_setup').select('*').in('kind', kinds).order('kind').order('id').range(offset, offset + 999);
      if (result.error) throw result.error;
      records.push(...result.data.map(row => ({ ...row, data: row.data && typeof row.data === 'object' && !Array.isArray(row.data) ? row.data as Record<string, unknown> : {} })));
      if (result.data.length < 1000) break;
    }
    const settings = await supabase.from('booking_category_settings').select('category_id,type_id');
    if (settings.error) throw settings.error;
    return { records, categoryTypes: settings.data };
  } });
}

function useContext(props: CommonProps, categoryTypes: { category_id: string; type_id: string }[]) {
  const pickup = props.locations.find(location => location.id === props.pickupLocationId);
  const dropoff = props.locations.find(location => location.id === props.returnLocationId);
  const wellington = props.locations.find(location => location.code === 'WLG');
  return {
    pickup: props.pickup, end: props.end, pickupLocationId: props.pickupLocationId, returnLocationId: props.returnLocationId,
    rateLocationId: pickup?.code === 'WLGAP' ? wellington?.id || '' : props.pickupLocationId,
    categoryId: props.categoryId, categoryTypeId: categoryTypes.find(setting => setting.category_id === props.categoryId)?.type_id || null,
    driverAge: props.driverAge, pickupCode: pickup?.code || '', returnCode: dropoff?.code || '',
    categoryName: props.categories.find(category => category.id === props.categoryId)?.name || '',
    kmsDriven: props.formData.kms_in != null && props.formData.kms_out != null && props.formData.kms_in >= props.formData.kms_out ? props.formData.kms_in - props.formData.kms_out : null,
  } satisfies DraftPriceContext;
}


type FeeSelection = { id: string; quantity: number; unit_price?: number };
function EditableFeeTable({ options, lines, selection, readOnly, days, base, onChange, empty, skipped = [], onSkip }: { options: SetupConfigRecord[]; lines: { id: string; unitPrice: number; total: number }[]; selection: FeeSelection[]; readOnly: boolean; days: number; base: number; onChange: (next: FeeSelection[]) => void; empty: string; skipped?: string[]; onSkip?: (next: string[]) => void }) {
  const chosen = new Map(selection.map(fee => [fee.id, fee]));
  const update = (id: string, next: FeeSelection | null) => { const map = new Map(chosen); if (next) map.set(id, next); else map.delete(id); onChange(Array.from(map.values())); };
  return <div className="reservation-fee-table unit-price"><div><strong>Name</strong><strong>Select</strong><strong>Qty</strong><strong>Unit price</strong><strong>Total</strong></div>{options.map(fee => {
    const mandatory = fee.data.mandatory === true;
    const item = chosen.get(fee.id);
    // Security bonds are optional: staff may untick them; other mandatory fees stay locked.
    const optionalBond = mandatory && fee.data.bond === true && !!onSkip;
    const on = !!item || (mandatory && !skipped.includes(fee.id));
    const line = lines.find(entry => entry.id === fee.id);
    const unit = item?.unit_price ?? line?.unitPrice ?? defaultUnitPrice(fee, days, base);
    const quantity = item?.quantity || 1;
    return <div key={fee.id}><span>{fee.name}<small>{String(fee.data.fee_type)} · {nzd(Number(fee.data.rate || 0))}{fee.data.bond ? ' · Bond' : ''}</small></span>
      <span><input type="checkbox" aria-label={`Select ${fee.name}`} checked={on} disabled={readOnly || (mandatory && !optionalBond)} onChange={event => { if (optionalBond) { onSkip!(event.target.checked ? skipped.filter(id => id !== fee.id) : [...skipped, fee.id]); if (!event.target.checked) update(fee.id, null); return; } update(fee.id, event.target.checked ? { id: fee.id, quantity: 1 } : null); }} /></span>
      <span>{on && !readOnly ? <Input aria-label={`${fee.name} quantity`} type="number" min={1} max={99} value={quantity} onChange={event => update(fee.id, { ...(item || { id: fee.id }), quantity: Math.max(1, Math.min(99, Math.trunc(Number(event.target.value)) || 1)) })} /> : quantity}</span>
      <span><Input aria-label={`${fee.name} unit price`} type="number" step="0.01" min={-100000} max={100000} disabled={readOnly} value={unit} onChange={event => { const value = Math.round(Number(event.target.value) * 100) / 100; if (Number.isFinite(value) && Math.abs(value) <= 100000) update(fee.id, { id: fee.id, quantity, unit_price: value }); }} /></span>
      <span>{on ? nzd(Math.round(unit * quantity * 100) / 100) : '—'}</span></div>;
  })}{!options.length && <p>{empty}</p>}</div>;
}

function ActualFees(props: CommonProps & { financial: RcmFinancial }) {
  const { financial } = props;
  const fees = actualFeeLines(financial.extra_fees);
  const insurance = fees.filter(isInsuranceLine);
  const mileage = fees.filter(isMileageLine);
  return <>
    <div className="reservation-total-band"><strong>Total: {nzd(financial.total_rates)}</strong><strong>Extras: {nzd(financial.extras_total)}</strong><strong>Grand Total: {nzd(financial.booking_total)}</strong></div>
    <section className="reservation-form-section"><h3>Fees and Extras:</h3>
      <div className="reservation-rate-grid"><strong>Season:</strong><strong>Quantity:</strong><strong>Rates:</strong><strong>Total:</strong><span>RCM saved rate</span><span>{financial.days ?? '—'} {financial.days === 1 ? 'Day' : 'Days'}</span><span>{nzd(financial.daily_rates)}</span><span>{nzd(financial.total_rates)}</span></div>
      <SelectControl id="actual-discounts" label="Discounts:" value={fees.find(fee => fee.amount < 0 && !/bond refund/i.test(fee.name))?.name || ''} options={fees.filter(fee => fee.amount < 0 && !/bond refund/i.test(fee.name)).map(fee => fee.name)} disabled onChange={() => undefined} placeholder="None recorded" />
      <SelectControl id="actual-insurance" label="Insurance:" value={insurance[0]?.name || ''} options={insurance.map(fee => fee.name)} disabled onChange={() => undefined} placeholder={insurance.length ? `${insurance.length} recorded · ${nzd(financial.insurance_total)}` : 'No insurance charged'} />
      <SelectControl id="actual-kms" label="Kms Options:" value={mileage[0]?.name || ''} options={mileage.map(fee => fee.name)} disabled onChange={() => undefined} placeholder={mileage.length ? `${mileage.length} recorded` : 'No kilometre option charged'} />
      <div className="reservation-fee-table"><div><strong>Name</strong><strong>Select</strong><strong>Qty</strong><strong>Total</strong></div>{fees.map((fee, index) => <div key={`${fee.name}-${index}`}><span>{fee.name}</span><span><input type="checkbox" checked disabled aria-label={`${fee.name} selected`} /></span><span>1</span><span>{nzd(fee.amount)}</span></div>)}{!fees.length && <p>No extra fee lines were supplied for this booking.</p>}</div>
      <p className="reservation-price-source">Exact charges from {financial.source_file}. Saved RCM charges are not recalculated.</p>
    </section>
    <AddExtraFees {...props} />
  </>;
}

function AddExtraFees(props: CommonProps & { financial: RcmFinancial }) {
  const query = useSetup(true);
  const context = useContext(props, query.data?.categoryTypes || []);
  const selection = props.formData.pricing_selection;
  const added = useMemo(() => query.data ? addedExtraFees(query.data.records, context, selection, props.financial.days || 1, Number(props.financial.total_rates || 0)) : null, [query.data, context.pickupLocationId, context.categoryId, context.categoryTypeId, selection, props.financial]);
  const price = useMemo(() => query.data ? calculateDraftPrice(query.data.records, context, { ...selection, discount_id: null, extra_fees: [] }) : null, [query.data, context.pickup, context.end, context.pickupLocationId, context.categoryId, context.categoryTypeId, context.driverAge, selection]);
  const [revision, setRevision] = useState(props.pricingSave?.revision ?? 0);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const saveSelection = async () => {
    if (!props.pricingSave) return;
    setSaving(true);
    const result = await supabase.rpc('booking_reservation_save_pricing', { _id: props.pricingSave.id, _revision: revision, _selection: selection as never });
    setSaving(false);
    if (result.error) { toast.error(result.error.message); return; }
    setRevision(Number(result.data)); setDirty(false); toast.success('Added fees saved');
  };
  if (query.isLoading) return <div className="p-4"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (query.error || !added || !price) return <p role="alert" className="text-destructive p-5">The extra fee list could not be loaded. {query.error?.message}</p>;
  const change = (next: Partial<typeof selection>) => { setDirty(true); props.onChange({ ...props.formData, pricing_selection: { ...selection, ...next } }); };
  const addedTotal = added.total;
  return <section className="reservation-form-section"><h3>Add Extra Fees:</h3>
    <EditableFeeTable options={added.options} lines={added.lines} selection={selection.extra_fees} readOnly={props.readOnly} days={props.financial.days || 1} base={Number(props.financial.total_rates || 0)} onChange={extra_fees => change({ extra_fees })} skipped={selection.skipped_fees || []} onSkip={skipped_fees => change({ skipped_fees })} empty="No extra fees are set up." />
    <p className="reservation-price-source">Added: {nzd(addedTotal)} · estimate on top of the saved RCM total ({nzd(Number(props.financial.booking_total || 0) + addedTotal)}). Saved RCM charges stay unchanged; no charge or payment is made.</p>
    {props.pricingSave && !props.readOnly && <Button type="button" size="sm" disabled={saving || !dirty} onClick={saveSelection}>{saving ? <Loader2 className="animate-spin" /> : <Save />}Save added fees</Button>}
  </section>;
}

function DraftFees(props: CommonProps) {
  const query = useSetup(true);
  const context = useContext(props, query.data?.categoryTypes || []);
  const price = useMemo(() => query.data ? calculateDraftPrice(query.data.records, context, props.formData.pricing_selection) : null, [query.data, context.pickup, context.end, context.pickupLocationId, context.returnLocationId, context.categoryId, context.driverAge, props.formData.pricing_selection]);
  if (query.isLoading) return <div className="p-8"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (query.error || !query.data || !price) return <p role="alert" className="text-destructive p-5">The supplied pricing setup could not be loaded. {query.error?.message}</p>;
  const selection = props.formData.pricing_selection;
  const change = (next: Partial<typeof selection>) => props.onChange({ ...props.formData, pricing_selection: { ...selection, ...next } });
  return <>
    <div className="reservation-total-band"><strong>Total: {nzd(price.rental?.total)}</strong><strong>Extras: {nzd(price.extrasTotal)}</strong><strong>Grand Total: {nzd(price.grandTotal)}</strong></div>
    <section className="reservation-form-section"><h3>Fees and Extras:</h3>
      <div className="reservation-rate-grid"><strong>Season:</strong><strong>Quantity:</strong><strong>Rates:</strong><strong>Total:</strong>{price.rental ? price.rental.segments.map(segment => <Fragment key={segment.season.id}><span>{segment.season.name}</span><span>{segment.days} {segment.days === 1 ? 'Day' : 'Days'}</span><span>{nzd(segment.dailyRate)}</span><span>{nzd(segment.total)}</span></Fragment>) : <><span>Not available</span><span>{price.days || '—'} {price.days === 1 ? 'Day' : 'Days'}</span><span>—</span><span>—</span></>}</div>
      {price.rentalError && <p role="alert" className="reservation-price-warning">{price.rentalError}</p>}
      <SelectControl id="draft-discounts" label="Discounts:" value={selection.discount_id} options={price.discounts.map(record => record.id)} optionLabels={Object.fromEntries(price.discounts.map(record => [record.id, `${record.name} · ${Number(record.data.rate || 0)}%`]))} disabled={props.readOnly} onChange={value => change({ discount_id: value || null })} placeholder="No discount" />
      {price.discount && <p className="reservation-price-source">{price.discount.name} · −{nzd(price.discountTotal)}</p>}
      <SelectControl id="draft-insurance" label="Insurance:" value={selection.insurance_id} options={price.insuranceOptions.map(record => record.id)} optionLabels={Object.fromEntries(price.insuranceOptions.map(record => [record.id, `${record.name} · ${nzd(Number(record.data.rate || 0))}${record.data.fee_type === 'Daily' ? '/day' : ''}`]))} disabled={props.readOnly} onChange={value => change({ insurance_id: value || null })} placeholder="No insurance selected" />
      {price.insurance && <p className="reservation-price-source">{price.insurance.name} · {nzd(price.insuranceTotal)}</p>}
      <SelectControl id="draft-kms" label="Kms Options:" value={price.mileage?.id || ''} options={price.mileageOptions.map(record => record.id)} optionLabels={Object.fromEntries(price.mileageOptions.map(record => [record.id, record.name]))} disabled={props.readOnly} onChange={value => change({ mileage_id: value || null })} placeholder="No kilometre option selected" />
      {price.mileage && <p className="reservation-price-source">{price.mileage.data.unlimited ? 'Unlimited kilometres' : `${Number(price.mileage.data.included_km) ? `${price.mileage.data.included_km} km/day free` : 'No free kms'} · ${nzd(Number(price.mileage.data.additional_per_km || 0))}/km`} · {price.excessKm ? `${price.excessKm.driven} km driven, ${price.excessKm.excess} km charged = ${nzd(price.excessKm.total)}` : price.mileage.data.unlimited ? 'no km charge' : 'charged when Kms In is recorded'}</p>}
      <EditableFeeTable options={price.feeOptions} lines={price.fees} selection={selection.extra_fees} readOnly={props.readOnly} days={price.days || 1} base={(price.rental?.total || 0) - price.discountTotal} onChange={extra_fees => change({ extra_fees })} empty="No extra fees are set up." />
      {props.formData.agency && <fieldset className="reservation-agent-collects"><legend>Collected by agent ({props.formData.agency}):</legend>{AGENT_COLLECTS.map(item => <label key={item}><input type="checkbox" checked={(selection.agent_collects || []).includes(item)} disabled={props.readOnly} onChange={event => change({ agent_collects: event.target.checked ? [...(selection.agent_collects || []), item] : (selection.agent_collects || []).filter(value => value !== item) })} />{agentCollectLabels[item]}</label>)}<span>Paid by agent: <strong>{nzd(agentCollectedAmount(price, selection.agent_collects || []))}</strong> · security bond is always collected at the desk</span></fieldset>}
      <p className="reservation-price-source">Staff estimate from supplied GST-inclusive RCM setup. Selection IDs and quantities are saved with the office draft; this is not an RCM charge or payment.</p>
    </section>
  </>;
}

export function BookingFeesPanel(props: CommonProps) {
  return props.financial ? <ActualFees {...props} financial={props.financial} /> : <DraftFees {...props} />;
}

export function BookingInsurancePanel(props: CommonProps) {
  if (props.financial) {
    const lines = actualFeeLines(props.financial.extra_fees).filter(isInsuranceLine);
    return <div className="reservation-later-tab"><h3>Insurance</h3><p>RCM insurance recorded: <strong>{nzd(props.financial.insurance_total)}</strong></p>{lines.length ? <ul>{lines.map((line, index) => <li key={`${line.name}-${index}`}>{line.name} · {nzd(line.amount)}</li>)}</ul> : <p>No insurance fee line was supplied for this booking.</p>}</div>;
  }
  return <div className="reservation-later-tab"><h3>Insurance</h3><p>Choose from the supplied GST-inclusive RCM insurance rates on the Booking Fees tab. The selected option is saved with this office draft; no RCM booking is changed.</p></div>;
}

export function BookingPaymentsPanel(props: CommonProps & { renterName: string; vehicleDescription: string; locationName: (id: string) => string; reservationId?: string; reservationNumber?: string; bookingStatus?: string }) {
  const financial = props.financial;
  const fees = financial ? actualFeeLines(financial.extra_fees) : [];
  const payments = financial ? actualPayments(financial.payments) : [];
  const [cards, setCards] = useState<{ id: string; label: string }[]>([]);
  const setup = useSetup(true);
  const context = useContext(props, setup.data?.categoryTypes || []);
  const draft = useMemo(() => !financial && setup.data ? calculateDraftPrice(setup.data.records, context, props.formData.pricing_selection) : null, [financial, setup.data, context.pickup, context.end, context.pickupLocationId, context.returnLocationId, context.categoryId, context.driverAge, props.formData.pricing_selection]);
  const agentPaid = draft ? agentCollectedAmount(draft, props.formData.pricing_selection.agent_collects || []) : 0;
  const additions = financial && setup.data ? addedExtraFees(setup.data.records, context, props.formData.pricing_selection, financial.days || 1, Number(financial.total_rates || 0)) : null;
  const total = financial ? additions ? actualBalance(financial) + additions.total : null : draft?.grandTotal != null ? Math.round((draft.grandTotal - agentPaid) * 100) / 100 : null;
  const rcmSaved = financial?.source_file !== 'James Blond live booking';
  return <section className="reservation-payment-summary"><div className="reservation-payment-renter"><span>Renter’s name</span><strong>{props.renterName}</strong><span>Email</span><strong>{props.customerEmail || '—'}</strong><span>Vehicle</span><strong>{props.vehicleDescription}</strong><span>Pickup Date</span><strong>{props.pickup ? `${props.pickup.replace('T', ' ')} · ${props.locationName(props.pickupLocationId)}` : '—'}</strong><span>Dropoff Date</span><strong>{props.end ? `${props.end.replace('T', ' ')} · ${props.locationName(props.returnLocationId)}` : '—'}</strong></div>
    <div className="reservation-rate-lines"><div><strong>Rate and Fees</strong><strong>Days / Nights</strong><strong>Qty</strong><strong>Rates</strong><strong>Total</strong></div>{financial ? <>
      <div><span>{rcmSaved ? 'Rental rate · RCM saved' : 'Rental rate · saved'}</span><span>{financial.days ?? '—'}</span><span>1</span><span>{nzd(financial.daily_rates)}</span><span>{nzd(financial.total_rates)}</span></div>
      {fees.map((fee, index) => <div key={`${fee.name}-${index}`}><span>{fee.name}</span><span>—</span><span>1</span><span>{nzd(fee.amount)}</span><span>{nzd(fee.amount)}</span></div>)}
    </> : <p>Choose a rate and fees on the Booking Fees tab. Office-draft estimates do not accept or record payments.</p>}
      <div className="reservation-total-cost"><strong>TOTAL COST</strong><span>{nzd(financial?.booking_total)}</span><small>{financial ? `${rcmSaved ? 'Saved RCM total' : 'Saved booking total'} · sales tax included ${nzd(financial.sales_tax)}` : 'No payment or saved RCM total'}</small></div></div>
    <div className="reservation-payment-table"><div><strong>Update</strong><strong>Type</strong><strong>Date</strong><strong>Reference</strong><strong>Amount</strong><strong>Merchant Fee</strong><strong>Paid amount</strong></div>{payments.map((payment, index) => <div key={`${payment.reference}-${index}`}><span>—</span><span>{payment.type || '—'}</span><span>{payment.date || '—'}</span><span>{payment.reference || '—'}</span><span>{nzd(payment.amount)}</span><span>{nzd(payment.merchant_fee)}</span><span>{nzd(payment.amount + payment.merchant_fee)}</span></div>)}{!payments.length && <p>{financial ? 'No payment records were supplied for this RCM booking.' : 'No payment records. This draft does not accept or record payments.'}</p>}</div>
    <div className="reservation-balance"><strong>BALANCE DUE BEFORE DESK PAYMENTS</strong><strong>{total != null ? nzd(total) : '—'}</strong></div>
    {!financial && agentPaid > 0 && <p className="reservation-price-source">Paid by agent {props.formData.agency}: {nzd(agentPaid)} of {nzd(draft?.grandTotal)}. The balance shows what is left for the customer (zero when the agent collected everything).</p>}
    <ReservationCardPayments reservationId={props.reservationId} total={total} cards={cards} disabled={props.bookingStatus === 'cancelled'} />
    <ReservationSavedCards reservationId={props.reservationId} reservationNumber={props.reservationNumber} customerEmail={props.customerEmail} disabled={props.bookingStatus === 'cancelled'} onCards={setCards} />
  </section>;
}

type InvoiceProps = CommonProps & { reservationId?: string; reservationNumber?: string; renterName: string; address: string; vehicleDescription: string; locationName: (id: string) => string; kmsOut: number | null; kmsIn: number | null; fuelOut: string; fuelIn: string; notes: string; agentReference: string; billTo: string };
/** Print Invoice / Email Invoice actions for the Booking Documents tab, built from the same charges and payments the booking shows. */
export function useInvoiceActions(props: InvoiceProps) {
  const financial = props.financial;
  const setup = useSetup(true);
  const context = useContext(props, setup.data?.categoryTypes || []);
  const desk = useQuery({ queryKey: ['desk-invoice-payments', props.reservationId], enabled: !!props.reservationId, queryFn: async () => {
    const result = await supabase.from('booking_payment_operations').select('kind,amount,status,created_at,provider_reference').eq('reservation_id', props.reservationId || '').eq('status', 'succeeded').order('created_at');
    if (result.error) throw result.error;
    return result.data;
  } });
  const company = useQuery({ queryKey: ['booking-company-settings-documents'], queryFn: async () => {
    const r = await supabase.from('booking_company_settings').select('*').eq('id', 'main').maybeSingle();
    if (r.error) throw r.error;
    return companyFromSettings(r.data);
  } });
  const params = useSystemParams();
  const [sending, setSending] = useState<DocumentKind | 'card' | null>(null);
  const build = (): InvoiceData | null => {
    if (!setup.data) return null;
    const selection = props.formData.pricing_selection;
    const lines: InvoiceLine[] = [];
    let total = 0;
    const payments: InvoicePayment[] = [];
    if (financial) {
      lines.push({ name: 'Rental rate', detail: `${financial.days ?? ''} day${financial.days === 1 ? '' : 's'} @ ${money(Number(financial.daily_rates || 0))} per day`, total: Number(financial.total_rates || 0) });
      actualFeeLines(financial.extra_fees).forEach(fee => lines.push({ name: fee.name, unit: fee.amount, total: fee.amount }));
      const added = addedExtraFees(setup.data.records, context, selection, financial.days || 1, Number(financial.total_rates || 0));
      added.lines.forEach(line => lines.push({ name: line.name, detail: `${line.quantity} × ${money(line.unitPrice)}`, total: line.total }));
      total = Number(financial.booking_total || 0) + added.total;
      actualPayments(financial.payments).forEach(p => payments.push({ label: `${p.type}${p.reference ? `, Ref #${p.reference}` : ''}`, date: invoiceDate(p.date), amount: p.amount }));
    } else {
      const price = calculateDraftPrice(setup.data.records, context, selection);
      if (price.grandTotal == null) return null;
      if (price.rental) for (const segment of price.rental.segments) lines.push({ name: segment.season.name || 'Rental rate', detail: `${segment.days} day${segment.days === 1 ? '' : 's'} @ ${money(segment.dailyRate)} per day`, total: segment.total });
      if (price.discount) lines.push({ name: price.discount.name, total: -price.discountTotal });
      if (price.insurance) lines.push({ name: price.insurance.name, total: price.insuranceTotal });
      if (price.mileage && price.mileageTotal) lines.push({ name: price.mileage.name.replace(' · kilometre option', ''), detail: price.excessKm ? `${price.excessKm.excess} km @ ${money(price.excessKm.rate)}` : undefined, total: price.mileageTotal });
      price.fees.forEach(line => lines.push({ name: line.name, detail: `${line.quantity} × ${money(line.unitPrice)}`, total: line.total }));
      total = price.grandTotal;
      const agentPaid = agentCollectedAmount(price, selection.agent_collects || []);
      if (agentPaid > 0) payments.push({ label: `Paid by agent ${props.formData.agency}`, date: '', amount: agentPaid });
    }
    (desk.data || []).forEach(p => payments.push({ label: p.kind === 'refund' ? 'Card, Ref #Windcave Refund' : 'Card, Ref #Windcave Payment', date: invoiceDate(p.created_at), amount: p.kind === 'refund' ? -Number(p.amount) : Number(p.amount) }));
    const paid = payments.reduce((sum, p) => sum + p.amount, 0);
    const today = new Date().toISOString().slice(0, 10);
    return { invoiceNo: props.reservationNumber || '', date: invoiceDate(today), to: props.billTo || props.renterName, reference: props.agentReference, renterName: props.renterName, address: props.address,
      pickup: `${invoiceDate(props.pickup)} ${props.locationName(props.pickupLocationId)}`, dropoff: `${invoiceDate(props.end)} ${props.locationName(props.returnLocationId)}`, vehicle: props.vehicleDescription,
      kmsOut: props.kmsOut, kmsIn: props.kmsIn, fuelOut: props.fuelOut, fuelIn: props.fuelIn, lines, total: Math.round(total * 100) / 100, payments, balance: Math.round((total - paid) * 100) / 100,
      logoUrl: new URL(invoiceLogo.url, window.location.origin).href };
  };
  const ready = !!props.reservationId && setup.isSuccess && company.isSuccess && params.isSuccess && (!props.reservationId || desk.isSuccess);
  const label = (kind: DocumentKind) => kind === 'invoice' ? 'invoice' : kind === 'receipt' ? 'receipt' : 'confirmation';
  /** Applies System parameters: invoice date, booking notes and pickup/dropoff times. */
  const docData = (kind: DocumentKind): InvoiceData | null => {
    const data = build();
    if (!data) return null;
    const p = params.data || {};
    const pick = p.invoice_date === 'Pickup Date' ? props.pickup : p.invoice_date === 'Dropoff Date' ? props.end : new Date().toISOString();
    const date = invoiceDate(String(pick || '').slice(0, 10));
    const showNotes = kind === 'confirmation' ? p.notes_on_confirmation === true : p.notes_on_invoice === true;
    const withTime = kind !== 'confirmation' || p.times_on_confirmation !== false;
    const when = (v: string) => invoiceDate(withTime ? v : String(v || '').slice(0, 10));
    return { ...data, date: kind === 'invoice' ? date : invoiceDate(new Date().toISOString().slice(0, 10)), notes: showNotes ? props.notes : undefined,
      pickup: `${when(props.pickup)} ${props.locationName(props.pickupLocationId)}`, dropoff: `${when(props.end)} ${props.locationName(props.returnLocationId)}` };
  };
  const print = (kind: DocumentKind = 'invoice') => {
    const data = docData(kind);
    if (!data) { toast.error(`Choose a rate and dates before printing the ${label(kind)}.`); return; }
    const win = window.open('', '_blank', 'width=900,height=1000');
    if (!win) { toast.error(`Allow pop-ups to print the ${label(kind)}.`); return; }
    win.document.write(invoiceHtml(data, company.data, kind)); win.document.close(); win.focus();
    win.onload = () => win.print();
  };
  const [compose, setCompose] = useState<{ kind: DocumentKind | 'card'; to: string; cc: string; message: string } | null>(null);
  const titleOf = (kind: DocumentKind | 'card') => kind === 'card' ? 'credit card link' : label(kind);
  const email = (kind: DocumentKind = 'invoice') => {
    if (!build()) { toast.error(`Choose a rate and dates before emailing the ${label(kind)}.`); return; }
    setCompose({ kind, to: props.customerEmail || '', cc: '', message: '' });
  };
  const cardLink = () => {
    if (!props.reservationId) { toast.error('Save the booking first.'); return; }
    setCompose({ kind: 'card', to: props.customerEmail || '', cc: '', message: '' });
  };
  const send = async () => {
    if (!compose) return;
    const valid = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
    const to = compose.to.trim();
    const cc = compose.cc.split(/[,;\s]+/).map(e => e.trim()).filter(Boolean);
    if (!valid(to)) { toast.error('Enter a valid email address.'); return; }
    const bad = cc.find(e => !valid(e));
    if (bad) { toast.error(`${bad} is not a valid CC email.`); return; }
    if (cc.length > 10) { toast.error('Add up to 10 CC emails.'); return; }
    const kind = compose.kind;
    setSending(kind);
    let result;
    if (kind === 'card') {
      const origin = window.location.hostname.endsWith('jamesblond.co.nz') || window.location.hostname === 'localhost' ? window.location.origin : 'https://www.jamesblond.co.nz';
      result = await supabase.functions.invoke('booking-save-card', { body: { action: 'send-link', reservationId: props.reservationId, origin, to, cc, message: compose.message } });
    } else {
      const data = docData(kind);
      if (!data) { setSending(null); return; }
      result = await supabase.functions.invoke('booking-invoice-email', { body: { reservationId: props.reservationId, html: invoiceHtml(data, company.data, kind), requestId: crypto.randomUUID(), kind, to, cc, message: compose.message } });
    }
    setSending(null);
    if (result.error || result.data?.error) { toast.error(typeof result.data?.error === 'string' ? result.data.error : `The ${titleOf(kind)} could not be emailed.`); return; }
    toast.success(`${titleOf(kind)[0].toUpperCase()}${titleOf(kind).slice(1)} emailed to ${result.data.to}`);
    setCompose(null);
  };
  const dialog = <Dialog open={!!compose} onOpenChange={open => { if (!open && !sending) setCompose(null); }}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>Email {compose ? titleOf(compose.kind) : ''}</DialogTitle></DialogHeader>
      {compose && <div className="space-y-3">
        <div className="space-y-1"><Label htmlFor="doc-email-to">To</Label><Input id="doc-email-to" type="email" value={compose.to} onChange={e => setCompose({ ...compose, to: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="doc-email-cc">CC</Label><Input id="doc-email-cc" placeholder="Separate several emails with commas" value={compose.cc} onChange={e => setCompose({ ...compose, cc: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="doc-email-message">Message (optional)</Label><Textarea id="doc-email-message" rows={4} maxLength={2000} value={compose.message} onChange={e => setCompose({ ...compose, message: e.target.value })} /></div>
      </div>}
      <DialogFooter><Button variant="outline" onClick={() => setCompose(null)} disabled={!!sending}>Cancel</Button><Button onClick={send} disabled={!!sending}>{sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Send</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
  return { print, email, cardLink, ready, sending, dialog };
}
