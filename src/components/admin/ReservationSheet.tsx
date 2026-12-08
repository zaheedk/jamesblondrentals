import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Json } from '@/integrations/supabase/types';
import { localTime, deskDate, draftConflict, categoryMatches, isReadOnlyReservation, notifyDeskChanged, type DeskReservation, type DeskVehicle, type DeskCategory, type DeskLocation } from '@/lib/reservation-desk';

// RCM-style sheet colours, kept as one palette so every bar reads the same as RCM.
export const sheetLegend = [
  { key: 'reservation', label: 'Reservation', bg: 'hsl(var(--management-reservation))', fg: 'hsl(var(--management-status-foreground))' },
  { key: 'oneway', label: 'One-Way', bg: 'hsl(var(--management-oneway))', fg: 'hsl(var(--management-status-foreground))' },
  { key: 'on_hire', label: 'Hired', bg: 'hsl(var(--management-on-hire))', fg: 'hsl(var(--management-status-foreground))' },
  { key: 'returned', label: 'Returned', bg: 'hsl(var(--management-returned))', fg: 'hsl(var(--management-status-foreground))' },
  { key: 'maintenance', label: 'Maintenance', bg: 'hsl(var(--management-maintenance))', fg: 'hsl(var(--management-status-dark-foreground))' },
] as const;
type LegendKey = typeof sheetLegend[number]['key'];
export function sheetKind(r: DeskReservation): LegendKey {
  if (r.status === 'on_hire') return 'on_hire';
  if (r.status === 'returned' || r.status === 'closed') return 'returned';
  if (r.status === 'maintenance') return 'maintenance';
  return r.pickup_location_id !== r.return_location_id ? 'oneway' : 'reservation';
}
const DAY_W = 54; const ROW_H = 22; const LEFT_W = 250; const DAY = 86400000;

type Props = { rows: DeskReservation[]; vehicles: DeskVehicle[]; categories: DeskCategory[]; locations: DeskLocation[]; days: string[]; turnaround: number; onEdit: (r: DeskReservation) => void; onCreate: (v: DeskVehicle, day: string) => void; userId: string };

export default function ReservationSheet({ rows, vehicles, categories, locations, days, turnaround, onEdit, onCreate, userId }: Props) {
  const client = useQueryClient();
  const [shown, setShown] = useState<Record<string, boolean>>(() => Object.fromEntries(sheetLegend.map(l => [l.key, true])));
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [drag, setDrag] = useState<{ r: DeskReservation; y0: number; dy: number; target?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const hold = useRef<number>(); const moved = useRef(false); const gridRef = useRef<HTMLDivElement>(null);
  const code = (id: string) => locations.find(l => l.id === id)?.code || '?';
  const startMs = (d: string) => { const local = localTime(d); return Date.parse(local.slice(0,10) + 'T00:00:00Z') + (Number(local.slice(11,13)) * 60 + Number(local.slice(14,16))) * 60000; };
  const originLocal = Date.parse(days[0] + 'T00:00:00Z');
  const todayIdx = days.indexOf(localTime(new Date().toISOString()).slice(0,10));

  const groups = useMemo(() => {
    const list = categories.map(c => ({ key: c.id, name: c.name, vehicles: vehicles.filter(v => categoryMatches(v, c)) }));
    const other = vehicles.filter(v => !categories.some(c => categoryMatches(v, c)));
    if (other.length) list.push({ key: 'other', name: 'Other vehicles', vehicles: other });
    return list.filter(g => g.vehicles.length);
  }, [categories, vehicles]);
  const layout = useMemo(() => { const out: { type: 'group' | 'vehicle'; key: string; group?: typeof groups[number]; v?: DeskVehicle }[] = []; groups.forEach(g => { out.push({ type: 'group', key: g.key, group: g }); if (!collapsed[g.key]) g.vehicles.forEach(v => out.push({ type: 'vehicle', key: v.id, v })); }); return out; }, [groups, collapsed]);

  const visible = rows.filter(r => r.vehicle_id && r.status !== 'quotation' && r.status !== 'cancelled' && shown[sheetKind(r)]);
  const rowAt = (clientY: number) => { const box = gridRef.current?.getBoundingClientRect(); if (!box) return; const i = Math.floor((clientY - box.top) / ROW_H); const row = layout[i]; return row?.type === 'vehicle' ? row.v : undefined; };

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => { const v = rowAt(e.clientY); setDrag(d => d && { ...d, dy: e.clientY - d.y0, target: v?.id }); };
    const up = async (e: PointerEvent) => {
      const d = drag; setDrag(null); const v = rowAt(e.clientY);
      if (!v || v.id === d.r.vehicle_id) return;
      if (draftConflict(v.id, d.r.pickup_at, d.r.return_at, rows, d.r.id, turnaround)) { toast.error(`${v.rego} already has an overlapping booking`); return; }
      const cat = categories.find(c => categoryMatches(v, c));
      setSaving(true);
      const payload = { status: d.r.status, pickup_location_id: d.r.pickup_location_id, return_location_id: d.r.return_location_id, category_id: cat?.id || d.r.category_id, vehicle_id: v.id, pickup_at: d.r.pickup_at, return_at: d.r.return_at, customer_first_name: d.r.customer_first_name, customer_last_name: d.r.customer_last_name, customer_email: d.r.customer_email, customer_phone: d.r.customer_phone, driver_age: d.r.driver_age, agent_name: d.r.agent_name, agent_reference: d.r.agent_reference, flight_number: d.r.flight_number, notes: d.r.notes, cancel_reason: d.r.cancel_reason, request_id: d.r.request_id || crypto.randomUUID(), revision: d.r.revision };
      const res = await supabase.rpc('booking_reservation_save', { _id: d.r.id, _data: payload as Json });
      setSaving(false);
      if (res.error) toast.error(res.error.message); else { toast.success(`${d.r.reservation_no} moved to ${v.rego}`); notifyDeskChanged(); }
      client.invalidateQueries({ queryKey: ['reservation-desk', userId] });
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up, { once: true });
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  });

  const press = (e: React.PointerEvent, r: DeskReservation) => {
    if (e.button !== 0 || saving || isReadOnlyReservation(r)) return; moved.current = false; const y0 = e.clientY;
    hold.current = window.setTimeout(() => { moved.current = true; setDrag({ r, y0, dy: 0, target: r.vehicle_id || undefined }); }, 300);
  };
  const release = (r: DeskReservation) => { window.clearTimeout(hold.current); if (!moved.current || isReadOnlyReservation(r)) onEdit(r); };
  const width = days.length * DAY_W;

  return <div className="space-y-3">
    <div className="management-commandbar">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {sheetLegend.map(l => <label key={l.key} className="flex items-center gap-2 cursor-pointer select-none"><input type="checkbox" checked={shown[l.key]} onChange={e => setShown(s => ({ ...s, [l.key]: e.target.checked }))} /><span className="px-2 py-0.5 rounded-sm text-[10px] font-semibold" style={{ background: l.bg, color: l.fg }}>{l.label}</span></label>)}
      </div>
      <span className="text-[11px] text-muted-foreground">Empty day: new booking · Booking: edit · Press and hold: change vehicle</span>
    </div>
    <div className="management-table-frame overflow-auto max-h-[75dvh] text-[11px] bg-card select-none" style={{ touchAction: drag ? 'none' : undefined }}>
      <div style={{ width: LEFT_W + width }} className="relative">
        <div className="management-sheet-header flex sticky top-0 z-30">
          <div className="management-sheet-header sticky left-0 z-40 flex items-center px-3 font-semibold" style={{ width: LEFT_W, minWidth: LEFT_W }}>Vehicle / registration</div>
          {days.map((d,i) => { const dt = new Date(d + 'T12:00Z'); const wk = [0,6].includes(dt.getUTCDay()); return <div key={d} className={`management-sheet-header-cell text-center leading-tight py-1 ${wk ? 'management-sheet-weekend-header' : ''} ${i === todayIdx ? 'management-sheet-today' : ''}`} style={{ width: DAY_W, minWidth: DAY_W }}>{new Intl.DateTimeFormat('en-NZ',{ month:'short', timeZone:'UTC' }).format(dt)}<br />{new Intl.DateTimeFormat('en-NZ',{ weekday:'short', timeZone:'UTC' }).format(dt)}-{d.slice(8)}</div>; })}
        </div>
        <div ref={gridRef} className="relative">
          {layout.map(row => row.type === 'group' ? <div key={'g'+row.key} className="management-sheet-header flex font-semibold" style={{ height: ROW_H }}>
              <button type="button" className="management-sheet-header sticky left-0 z-20 flex items-center gap-1 px-2 uppercase" style={{ width: LEFT_W, minWidth: LEFT_W }} onClick={() => setCollapsed(c => ({ ...c, [row.key]: !c[row.key] }))} aria-expanded={!collapsed[row.key]}>{collapsed[row.key] ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}{row.group!.name} <span className="font-normal opacity-80">({row.group!.vehicles.length})</span></button>
              <div style={{ width }} />
            </div> : <div key={row.key} className={`flex relative border-b border-border/60 ${drag?.target === row.v!.id && drag.target !== drag.r.vehicle_id ? 'management-sheet-target' : ''}`} style={{ height: ROW_H }}>
              <div className="management-sheet-vehicle sticky left-0 z-20 flex items-center gap-2 px-3 border-b border-border" style={{ width: LEFT_W, minWidth: LEFT_W }}><span className="truncate w-28">{row.v!.model || row.v!.make || '—'}</span><span className="text-primary font-semibold truncate">{row.v!.rego}, {row.v!.branch || '?'}</span>{!row.v!.active && <span className="text-[9px] uppercase text-muted-foreground">inactive</span>}</div>
              {days.map((d) => { const wk = [0,6].includes(new Date(d + 'T12:00Z').getUTCDay()); return <button type="button" key={d} aria-label={`New booking for ${row.v!.rego} on ${d}`} title="New booking" onClick={() => { if (!drag) onCreate(row.v!, d); }} className={`management-sheet-day hover:bg-secondary cursor-cell ${wk ? 'management-sheet-weekend' : ''}`} style={{ width: DAY_W, minWidth: DAY_W }} />; })}
              {visible.filter(r => r.vehicle_id === row.v!.id).map(r => {
                const a = (startMs(r.pickup_at) - originLocal) / DAY * DAY_W; const b = (startMs(r.return_at) - originLocal) / DAY * DAY_W;
                if (b < 0 || a > width) return null;
                const left = Math.max(0, a); const w = Math.max(14, Math.min(width, b) - left); const k = sheetLegend.find(l => l.key === sheetKind(r))!;
                const dragging = drag?.r.id === r.id;
                return <button type="button" key={r.id} title={`${r.reservation_no}: ${r.customer_first_name} ${r.customer_last_name}\n${code(r.pickup_location_id)} ${deskDate(r.pickup_at)} → ${code(r.return_location_id)} ${deskDate(r.return_at)}`}
                  className={`absolute top-[2px] rounded-sm px-1 text-left truncate font-medium shadow-sm cursor-pointer ${dragging ? 'opacity-80 ring-2 ring-primary z-30 cursor-grabbing' : 'z-10 hover:brightness-110'}`}
                  style={{ left: LEFT_W + left, width: w, height: ROW_H - 4, background: k.bg, color: k.fg, transform: dragging ? `translateY(${drag.dy}px)` : undefined }}
                  onPointerDown={e => press(e, r)} onPointerUp={() => release(r)} onPointerLeave={() => { if (!moved.current) window.clearTimeout(hold.current); }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onEdit(r); } }}>
                  {r.reservation_no}: {[r.customer_first_name, r.customer_last_name].filter(Boolean).join(' ') || '—'}, {code(r.pickup_location_id)}-{code(r.return_location_id)}
                </button>;
              })}
            </div>)}
          {todayIdx >= 0 && <div className="management-sheet-today absolute top-0 bottom-0 w-[2px] z-[15] pointer-events-none" style={{ left: LEFT_W + (startMs(new Date().toISOString()) - originLocal) / DAY * DAY_W }} />}
        </div>
        {!layout.length && <p className="p-10 text-center text-muted-foreground">No vehicles in the new register.</p>}
      </div>
    </div>
  </div>;
}
