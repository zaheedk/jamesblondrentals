import { useEffect, useState } from 'react';
import { Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { additionalDriverSchema, additionalDriverFromCustomer, emptyAdditionalDriver, licenceClasses, type AdditionalDriver } from '@/lib/reservation-desk';
import { CheckboxControl, FormRow, SelectControl, TextControl, YesNoControl } from './ReservationFormFields';
import CustomerLookupInput, { type CustomerMatch } from './CustomerLookupInput';

export default function ReservationAdditionalDrivers({ drivers, onChange, countries, readOnly, newDriverSignal, onFormOpenChange }: {
  drivers: AdditionalDriver[]; onChange: (drivers: AdditionalDriver[]) => void; countries: string[]; readOnly: boolean; newDriverSignal: number; onFormOpenChange: (open: boolean) => void;
}) {
  const [draft, setDraft] = useState<AdditionalDriver | null>(null);
  const [error, setError] = useState('');
  const open = draft !== null;
  const setOpen = (value: boolean) => { setDraft(value ? emptyAdditionalDriver() : null); setError(''); onFormOpenChange(value); };
  useEffect(() => { if (newDriverSignal > 0 && !readOnly) { setDraft(emptyAdditionalDriver()); setError(''); onFormOpenChange(true); } }, [newDriverSignal, readOnly]);
  const set = (key: keyof AdditionalDriver, value: unknown) => { setError(''); setDraft(current => current ? { ...current, [key]: value } : current); };
  const save = () => {
    if (!draft) return;
    const parsed = additionalDriverSchema.safeParse({ ...draft, email: draft.email.trim().toLowerCase() });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message || 'Check the additional driver'); return; }
    const exists = drivers.some(driver => driver.id === parsed.data.id);
    onChange(exists ? drivers.map(driver => driver.id === parsed.data.id ? parsed.data : driver) : [...drivers, parsed.data]);
    setOpen(false);
  };
  const text = (key: keyof AdditionalDriver, label: string, type = 'text', maxLength = 200) => <TextControl id={`additional-${key}`} label={label} type={type} maxLength={maxLength} disabled={readOnly} value={draft?.[key] as string | null || ''} onChange={value => set(key, value)} />;
  const pickCustomer = (customer: CustomerMatch) => { setError(''); setDraft(current => current ? additionalDriverFromCustomer(current, customer) : current); };
  const lookup = (key: 'last_name' | 'email' | 'mobile', label: string, type = 'text') => <FormRow id={`additional-${key}`} label={label}><CustomerLookupInput id={`additional-${key}`} type={type} maxLength={key === 'email' ? 254 : key === 'mobile' ? 30 : 80} disabled={readOnly} value={draft?.[key] || ''} onChange={value => set(key, value)} onPick={pickCustomer} /></FormRow>;
  return <section className="reservation-additional-drivers">
    <div className="reservation-section-bar"><h3>Additional Drivers</h3>{!readOnly && <Button type="button" variant="ghost" size="icon" aria-label={open ? 'Close additional driver form' : 'Add additional driver'} title={open ? 'Close additional driver form' : 'Add additional driver'} disabled={!open && drivers.length >= 8} onClick={() => setOpen(!open)}>{open ? <Minus /> : <Plus />}</Button>}</div>
    {!open && drivers.length > 0 && <ul className="reservation-driver-list">{drivers.map((driver, index) => <li key={driver.id}><div><strong>{[driver.first_name, driver.last_name].filter(Boolean).join(' ')}</strong><span>{[driver.licence_number, driver.mobile || driver.phone].filter(Boolean).join(' · ') || 'No licence or phone recorded'}</span></div>{!readOnly && <div><Button type="button" variant="ghost" size="icon" aria-label={`Edit additional driver ${index + 1}`} onClick={() => { setDraft(driver); onFormOpenChange(true); }}><Pencil /></Button><Button type="button" variant="ghost" size="icon" aria-label={`Remove additional driver ${index + 1}`} onClick={() => onChange(drivers.filter(item => item.id !== driver.id))}><Trash2 /></Button></div>}</li>)}</ul>}
    {open && draft && <div className="reservation-additional-form"><div className="reservation-driver-grid"><div className="reservation-driver-column">
      {lookup('last_name', 'Last Name: *')}{text('first_name', 'First Name:', 'text', 80)}{lookup('email', 'Email:', 'email')}{text('dob', 'DOB:', 'date')}{text('licence_number', 'License No:', 'text', 40)}{text('licence_issued_in', 'Issued In:', 'text', 60)}{text('licence_expiry', 'Expiry Date:', 'date')}
      <div className="reservation-subfield"><CheckboxControl id="additional-licence-lifetime" label="Life Time" checked={draft.licence_lifetime} disabled={readOnly} onChange={value => { set('licence_lifetime', value); if (value) set('licence_expiry', null); }} /></div>
      <SelectControl id="additional-licence-class" label="License Class:" value={draft.licence_class} options={licenceClasses} disabled={readOnly} onChange={value => set('licence_class', value)} />{text('local_address', 'Local Address:')}
    </div><div className="reservation-driver-column">
      {text('address', 'Address:')}{text('city', 'City:', 'text', 80)}{text('state', 'State:', 'text', 80)}{text('postcode', 'Postcode:', 'text', 12)}
      <SelectControl id="additional-country" label="Country of Residence:" value={draft.country} options={countries} disabled={readOnly} onChange={value => set('country', value)} />
      {text('phone', 'Phone:', 'tel', 30)}{lookup('mobile', 'Mobile:', 'tel')}{text('fax', 'Fax:', 'text', 30)}{text('occupation', 'Occupation:', 'text', 80)}
      <YesNoControl id="additional-mailing-list" label="Mailing List:" value={draft.mailing_list} disabled={readOnly} onChange={value => set('mailing_list', value)} />
    </div></div>{error && <p role="alert" className="reservation-inline-error">{error}</p>}<div className="reservation-additional-actions"><Button type="button" onClick={save}>Save Driver</Button><Button type="button" variant="destructive" onClick={() => setOpen(false)}>Cancel</Button></div></div>}
  </section>;
}
