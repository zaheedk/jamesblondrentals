import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectControl } from './ReservationFormFields';
import ReservationSavedCards from './ReservationSavedCards';
import ReservationCardPayments from './ReservationCardPayments';
import { agentCollectLabels, AGENT_COLLECTS } from '@/lib/agencies';
import { addedExtraFees, agentCollectedAmount, actualBalance, actualFeeLines, actualPayments, calculateDraftPrice, isInsuranceLine, isMileageLine, nzd, type DraftPriceContext, type RcmFinancial } from '@/lib/reservation-pricing';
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
  } satisfies DraftPriceContext;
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
  const quantities = new Map(selection.extra_fees.map(fee => [fee.id, fee.quantity]));
  const setFee = (id: string, on: boolean, quantity = 1) => {
    const next = new Map(quantities);
    if (on) next.set(id, Math.max(1, Math.min(99, quantity))); else next.delete(id);
    change({ extra_fees: Array.from(next, ([id, quantity]) => ({ id, quantity })) });
  };
  const change = (next: Partial<typeof selection>) => { setDirty(true); props.onChange({ ...props.formData, pricing_selection: { ...selection, ...next } }); };
  const addedTotal = added.total + price.insuranceTotal + price.mileageTotal;
  return <section className="reservation-form-section"><h3>Add Extra Fees:</h3>
    <SelectControl id="added-insurance" label="Add Insurance:" value={selection.insurance_id} options={price.insuranceOptions.map(record => record.id)} optionLabels={Object.fromEntries(price.insuranceOptions.map(record => [record.id, `${record.name} · ${nzd(Number(record.data.rate || 0))}${record.data.fee_type === 'Daily' ? '/day' : ''}`]))} disabled={props.readOnly} onChange={value => change({ insurance_id: value || null })} placeholder="No insurance added" />
    <SelectControl id="added-kms" label="Add Kms Option:" value={selection.mileage_id} options={price.mileageOptions.map(record => record.id)} optionLabels={Object.fromEntries(price.mileageOptions.map(record => [record.id, record.name]))} disabled={props.readOnly} onChange={value => change({ mileage_id: value || null })} placeholder="No kilometre option added" />
    <div className="reservation-fee-table"><div><strong>Name</strong><strong>Select</strong><strong>Qty</strong><strong>Total</strong></div>{added.options.map(fee => {
      const on = quantities.has(fee.id);
      const line = added.lines.find(item => item.id === fee.id);
      return <div key={fee.id}><span>{fee.name}<small>{String(fee.data.fee_type)} · {nzd(Number(fee.data.rate || 0))}{fee.data.bond ? ' · Bond' : ''}</small></span><span><input type="checkbox" aria-label={`Select ${fee.name}`} checked={on} disabled={props.readOnly} onChange={event => setFee(fee.id, event.target.checked)} /></span><span>{on && !props.readOnly ? <Input aria-label={`${fee.name} quantity`} type="number" min={1} max={99} value={quantities.get(fee.id) || 1} onChange={event => setFee(fee.id, true, Number(event.target.value))} /> : 1}</span><span>{nzd(line?.total)}</span></div>;
    })}{!added.options.length && <p>No supplied extra fees match this booking's location and vehicle.</p>}</div>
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
  const feeQuantity = new Map(selection.extra_fees.map(fee => [fee.id, fee.quantity]));
  const setFee = (id: string, selected: boolean, quantity = 1) => {
    const next = new Map(feeQuantity);
    if (selected) next.set(id, Math.max(1, Math.min(99, quantity))); else next.delete(id);
    change({ extra_fees: Array.from(next, ([id, quantity]) => ({ id, quantity })) });
  };
  return <>
    <div className="reservation-total-band"><strong>Total: {nzd(price.rental?.total)}</strong><strong>Extras: {nzd(price.extrasTotal)}</strong><strong>Grand Total: {nzd(price.grandTotal)}</strong></div>
    <section className="reservation-form-section"><h3>Fees and Extras:</h3>
      <div className="reservation-rate-grid"><strong>Season:</strong><strong>Quantity:</strong><strong>Rates:</strong><strong>Total:</strong><span>{price.rental?.season.name || 'Not available'}</span><span>{price.days || '—'} {price.days === 1 ? 'Day' : 'Days'}</span><span>{nzd(price.rental?.dailyRate)}</span><span>{nzd(price.rental?.total)}</span></div>
      {price.rentalError && <p role="alert" className="reservation-price-warning">{price.rentalError}</p>}
      <SelectControl id="draft-discounts" label="Discounts:" value={selection.discount_id} options={price.discounts.map(record => record.id)} optionLabels={Object.fromEntries(price.discounts.map(record => [record.id, `${record.name} · ${Number(record.data.rate || 0)}%`]))} disabled={props.readOnly} onChange={value => change({ discount_id: value || null })} placeholder="No discount" />
      {price.discount && <p className="reservation-price-source">{price.discount.name} · −{nzd(price.discountTotal)}</p>}
      <SelectControl id="draft-insurance" label="Insurance:" value={selection.insurance_id} options={price.insuranceOptions.map(record => record.id)} optionLabels={Object.fromEntries(price.insuranceOptions.map(record => [record.id, `${record.name} · ${nzd(Number(record.data.rate || 0))}${record.data.fee_type === 'Daily' ? '/day' : ''}`]))} disabled={props.readOnly} onChange={value => change({ insurance_id: value || null })} placeholder="No insurance selected" />
      {price.insurance && <p className="reservation-price-source">{price.insurance.name} · {nzd(price.insuranceTotal)}</p>}
      <SelectControl id="draft-kms" label="Kms Options:" value={selection.mileage_id} options={price.mileageOptions.map(record => record.id)} optionLabels={Object.fromEntries(price.mileageOptions.map(record => [record.id, record.name]))} disabled={props.readOnly} onChange={value => change({ mileage_id: value || null })} placeholder="No kilometre option selected" />
      {price.mileage && <p className="reservation-price-source">{price.mileage.data.unlimited ? 'Unlimited kilometres' : `${price.mileage.data.included_km} km/day`} · excess {nzd(Number(price.mileage.data.additional_per_km || 0))}/km · usage charged later</p>}
      <div className="reservation-fee-table"><div><strong>Name</strong><strong>Select</strong><strong>Qty</strong><strong>Total</strong></div>{price.feeOptions.map(fee => {
        const selected = feeQuantity.has(fee.id) || fee.data.mandatory === true;
        const calculated = price.fees.find(line => line.id === fee.id);
        return <div key={fee.id}><span>{fee.name}<small>{String(fee.data.fee_type)} · {nzd(Number(fee.data.rate || 0))}{fee.data.bond ? ' · Bond' : ''}</small></span><span><input type="checkbox" aria-label={`Select ${fee.name}`} checked={selected} disabled={props.readOnly || fee.data.mandatory === true} onChange={event => setFee(fee.id, event.target.checked)} /></span><span>{selected && !props.readOnly && fee.data.mandatory !== true ? <Input aria-label={`${fee.name} quantity`} type="number" min={1} max={99} value={feeQuantity.get(fee.id) || 1} onChange={event => setFee(fee.id, true, Number(event.target.value))} /> : 1}</span><span>{nzd(calculated?.total)}</span></div>;
      })}{!price.feeOptions.length && <p>No supplied extra fees match this booking scope.</p>}</div>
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
  const setup = useSetup(!financial);
  const context = useContext(props, setup.data?.categoryTypes || []);
  const draft = useMemo(() => !financial && setup.data ? calculateDraftPrice(setup.data.records, context, props.formData.pricing_selection) : null, [financial, setup.data, context.pickup, context.end, context.pickupLocationId, context.returnLocationId, context.categoryId, context.driverAge, props.formData.pricing_selection]);
  const agentPaid = draft ? agentCollectedAmount(draft, props.formData.pricing_selection.agent_collects || []) : 0;
  const total = financial ? actualBalance(financial) : draft?.grandTotal != null ? Math.round((draft.grandTotal - agentPaid) * 100) / 100 : null;
  return <section className="reservation-payment-summary"><div className="reservation-payment-renter"><span>Renter’s name</span><strong>{props.renterName}</strong><span>Email</span><strong>{props.customerEmail || '—'}</strong><span>Vehicle</span><strong>{props.vehicleDescription}</strong><span>Pickup Date</span><strong>{props.pickup ? `${props.pickup.replace('T', ' ')} · ${props.locationName(props.pickupLocationId)}` : '—'}</strong><span>Dropoff Date</span><strong>{props.end ? `${props.end.replace('T', ' ')} · ${props.locationName(props.returnLocationId)}` : '—'}</strong></div>
    <div className="reservation-rate-lines"><div><strong>Rate and Fees</strong><strong>Days / Nights</strong><strong>Qty</strong><strong>Rates</strong><strong>Total</strong></div>{financial ? <>
      <div><span>Rental rate · RCM saved</span><span>{financial.days ?? '—'}</span><span>1</span><span>{nzd(financial.daily_rates)}</span><span>{nzd(financial.total_rates)}</span></div>
      {fees.map((fee, index) => <div key={`${fee.name}-${index}`}><span>{fee.name}</span><span>—</span><span>1</span><span>{nzd(fee.amount)}</span><span>{nzd(fee.amount)}</span></div>)}
    </> : <p>Choose a rate and fees on the Booking Fees tab. Office-draft estimates do not accept or record payments.</p>}
      <div className="reservation-total-cost"><strong>TOTAL COST</strong><span>{nzd(financial?.booking_total)}</span><small>{financial ? `Saved RCM total · sales tax included ${nzd(financial.sales_tax)}` : 'No payment or saved RCM total'}</small></div></div>
    <div className="reservation-payment-table"><div><strong>Update</strong><strong>Type</strong><strong>Date</strong><strong>Reference</strong><strong>Amount</strong><strong>Merchant Fee</strong><strong>Paid amount</strong></div>{payments.map((payment, index) => <div key={`${payment.reference}-${index}`}><span>—</span><span>{payment.type || '—'}</span><span>{payment.date || '—'}</span><span>{payment.reference || '—'}</span><span>{nzd(payment.amount)}</span><span>{nzd(payment.merchant_fee)}</span><span>{nzd(payment.amount + payment.merchant_fee)}</span></div>)}{!payments.length && <p>{financial ? 'No payment records were supplied for this RCM booking.' : 'No payment records. This draft does not accept or record payments.'}</p>}</div>
    <div className="reservation-balance"><strong>BALANCE DUE</strong><strong>{financial ? nzd(actualBalance(financial)) : total != null ? `${nzd(total)} estimate` : '—'}</strong></div>
    {!financial && agentPaid > 0 && <p className="reservation-price-source">Paid by agent {props.formData.agency}: {nzd(agentPaid)} of {nzd(draft?.grandTotal)}. The balance shows what is left for the customer (zero when the agent collected everything).</p>}
    <ReservationCardPayments reservationId={props.reservationId} total={total} cards={cards} disabled={props.bookingStatus === 'cancelled'} />
    <ReservationSavedCards reservationId={props.reservationId} reservationNumber={props.reservationNumber} customerEmail={props.customerEmail} disabled={props.bookingStatus === 'cancelled'} onCards={setCards} />
  </section>;
}
