import type { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function FormRow({ id, label, children, className = '' }: { id: string; label: string; children: ReactNode; className?: string }) {
  return <div className={`reservation-field-row ${className}`}><Label htmlFor={id}>{label}</Label><div className="reservation-field-control">{children}</div></div>;
}

export function TextControl({ id, label, value, onChange, disabled = false, type = 'text', maxLength = 200, min, max, placeholder }: {
  id: string; label: string; value: string | number | null; onChange: (value: string) => void; disabled?: boolean; type?: string; maxLength?: number; min?: number; max?: number; placeholder?: string;
}) {
  return <FormRow id={id} label={label}><Input id={id} type={type} disabled={disabled} maxLength={type === 'number' || type === 'date' ? undefined : maxLength} min={min} max={max} placeholder={placeholder} value={value ?? ''} onChange={event => onChange(event.target.value)} /></FormRow>;
}

export function SelectControl({ id, label, value, options, onChange, disabled = false, placeholder = 'Please select…', optionLabels = {} }: {
  id: string; label: string; value: string | null; options: string[]; onChange: (value: string) => void; disabled?: boolean; placeholder?: string; optionLabels?: Record<string, string>;
}) {
  const choices = value && !options.includes(value) ? [value, ...options] : options;
  return <FormRow id={id} label={label}><select id={id} className="management-native-select" disabled={disabled} value={value || ''} onChange={event => onChange(event.target.value)}><option value="">{placeholder}</option>{choices.map(option => <option key={option} value={option}>{optionLabels[option] || option}</option>)}</select></FormRow>;
}

export function YesNoControl({ id, label, value, onChange, disabled = false }: { id: string; label: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return <FormRow id={id} label={label}><div className="reservation-inline-radios" role="group" aria-labelledby={`${id}-label`}><span id={`${id}-label`} className="sr-only">{label}</span>{[true, false].map(option => <label key={String(option)}><input type="radio" name={id} checked={value === option} disabled={disabled} onChange={() => onChange(option)} />{option ? 'Yes' : 'No'}</label>)}</div></FormRow>;
}

export function CheckboxControl({ id, label, checked, onChange, disabled = false }: { id: string; label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return <label className="reservation-check" htmlFor={id}><input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />{label}</label>;
}

const QUARTER_HOURS = Array.from({ length: 96 }, (_, index) => `${String(Math.floor(index / 4)).padStart(2, '0')}:${String((index % 4) * 15).padStart(2, '0')}`);
const timeLabel = (time: string) => { const [h, m] = time.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };

/** Separate date and time pickers that read and write one local "YYYY-MM-DDTHH:mm" value. */
export function DateTimeControl({ id, label, value, onChange, disabled = false, defaultTime = '09:00', hint }: { id: string; label: string; value: string; onChange: (value: string) => void; disabled?: boolean; defaultTime?: string; hint?: string }) {
  const [date = '', rawTime = ''] = value ? value.split('T') : [];
  const time = rawTime.slice(0, 5);
  const times = time && !QUARTER_HOURS.includes(time) ? [time, ...QUARTER_HOURS].sort() : QUARTER_HOURS;
  return <FormRow id={id} label={label}><div className="reservation-datetime">
    <Input id={id} type="date" aria-label={`${label.replace(/[:*\s]+$/g, '')} date`} disabled={disabled} value={date} onChange={event => onChange(event.target.value ? `${event.target.value}T${time || defaultTime}` : '')} />
    <select aria-label={`${label.replace(/[:*\s]+$/g, '')} time`} className="management-native-select" disabled={disabled || !date} value={time} onChange={event => onChange(`${date}T${event.target.value}`)}>{!time && <option value="">Time…</option>}{times.map(option => <option key={option} value={option}>{timeLabel(option)}</option>)}</select>
    {hint && <span className="reservation-datetime-hint">{hint}</span>}
  </div></FormRow>;
}
