import { useMemo, useState, type FormEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Textarea } from "@/components/ui/textarea";
import { interimApi } from "@/lib/interim-booking";
import { compareBookingCategories } from "@/lib/booking-category-order";
import { dayDifference, isoToNzDateTimeLocal, nzDateKey, nzDateTimeToIso, nzTodayKey, shiftDateKey } from "@/lib/nz-date-time";
import { PLANNER_DAY_COUNT, PLANNER_FUTURE_DAYS, PLANNER_PAST_DAYS, plannerStartKey } from "@/lib/planner-window";

const DAY_WIDTH = 76;
const VEHICLE_WIDTH = 190;
const BRANCHES = [
  ["AKL", "West Auckland"], ["AAP", "Auckland Airport"],
  ["CAP", "Christchurch Airport"], ["CHC", "Christchurch Central"],
  ["WLG", "Wellington CBD"], ["WLGAP", "Wellington Airport"], ["HML", "Hamilton"],
] as const;

export interface PlannerVehicle { id: string; registration: string; category: string; model?: string; branch: string; status: string }
export interface PlannerOccupancy {
  id: string; vehicle_id: string; source_key: string | null; booking_reference: string | null;
  starts_at: string; ends_at: string; pickup_branch: string; dropoff_branch: string;
  kind: string; active: boolean; staff_note: string;
  customer_name?: string; customer_email?: string; customer_phone?: string;
}
interface PlannerForm {
  id: string | null; request_id: string; reference: string; vehicle_id: string;
  pickup_branch: string; dropoff_branch: string; starts_at: string; ends_at: string; note: string;
  customer_name: string; customer_email: string; customer_phone: string;
  customer_optional?: boolean;
}

const emptyForm = (start: string): PlannerForm => ({
  id: null, request_id: crypto.randomUUID(), reference: "", vehicle_id: "",
  pickup_branch: "AKL", dropoff_branch: "AKL",
  starts_at: `${start}T10:00`, ends_at: `${shiftDateKey(start, 1)}T10:00`, note: "",
  customer_name: "", customer_email: "", customer_phone: "",
});

function occupancyLabel(o: PlannerOccupancy): string {
  if (o.booking_reference) return o.customer_name ? `${o.booking_reference}: ${o.customer_name}` : o.booking_reference;
  if (o.kind === "temporary") return "Website booking";
  return o.source_key || o.kind;
}

export default function RcmVehiclePlanner({ vehicles, occupancies, onSaved }: {
  vehicles: PlannerVehicle[]; occupancies: PlannerOccupancy[]; onSaved: () => Promise<void>;
}) {
  const [rangeStart, setRangeStart] = useState(() => plannerStartKey(nzTodayKey()));
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState<PlannerForm>(() => emptyForm(nzTodayKey()));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const days = Array.from({ length: PLANNER_DAY_COUNT }, (_, index) => shiftDateKey(rangeStart, index));
  const today = nzTodayKey();
  const gridColumns = `${VEHICLE_WIDTH}px repeat(${PLANNER_DAY_COUNT}, ${DAY_WIDTH}px)`;

  const grouped = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const matching = vehicles.filter((v) => `${v.registration} ${v.category} ${v.model || ""} ${v.branch}`.toLowerCase().includes(needle));
    const groups = new Map<string, PlannerVehicle[]>();
    for (const vehicle of matching) {
      const group = groups.get(vehicle.category) || [];
      group.push(vehicle);
      groups.set(vehicle.category, group);
    }
    return [...groups.entries()].sort(([a], [b]) => compareBookingCategories(a, b));
  }, [vehicles, filter]);

  function newAt(vehicle: PlannerVehicle, day: string) {
    const branch = BRANCHES.some(([code]) => code === vehicle.branch) ? vehicle.branch : "AKL";
    setForm({ ...emptyForm(day), vehicle_id: vehicle.id, pickup_branch: branch, dropoff_branch: branch });
    setOpen(true);
  }

  function edit(o: PlannerOccupancy) {
    setForm({
      id: o.id, request_id: crypto.randomUUID(), reference: o.booking_reference || (o.source_key || "").replace(/^rcm-#?/i, "").replace(/[^A-Za-z0-9/_-]/g, "").slice(0, 60),
      customer_optional: !o.customer_name && !o.customer_email, vehicle_id: o.vehicle_id,
      pickup_branch: o.pickup_branch, dropoff_branch: o.dropoff_branch,
      starts_at: isoToNzDateTimeLocal(o.starts_at), ends_at: isoToNzDateTimeLocal(o.ends_at), note: o.staff_note || "",
      customer_name: o.customer_name || "", customer_email: o.customer_email || "", customer_phone: o.customer_phone || "",
    });
    setOpen(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await interimApi({
        action: "rcm_booking_save", id: form.id, request_id: form.request_id,
        reference: form.reference.trim(), vehicle_id: form.vehicle_id,
        pickup_branch: form.pickup_branch, dropoff_branch: form.dropoff_branch,
        starts_at: nzDateTimeToIso(form.starts_at), ends_at: nzDateTimeToIso(form.ends_at), note: form.note,
        customer_name: form.customer_name.trim(), customer_email: form.customer_email.trim(), customer_phone: form.customer_phone.trim(),
      });
      toast.success(form.id ? "RCM booking hold updated" : "Vehicle blocked for the RCM booking");
      setOpen(false);
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the RCM booking hold");
    } finally { setBusy(false); }
  }

  async function cancel() {
    if (!form.id || !window.confirm("Remove this RCM booking hold from the website calendar? This will not cancel the booking in RCM.")) return;
    setBusy(true);
    try {
      await interimApi({ action: "rcm_booking_cancel", id: form.id });
      toast.success("RCM booking hold removed from website availability");
      setOpen(false);
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove the booking hold");
    } finally { setBusy(false); }
  }

  return <section className="space-y-4 border-t pt-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-2xl">RCM vehicle booking sheet</h2><p className="text-sm text-muted-foreground">Block vehicles for bookings already made in RCM. This sheet never creates or edits an RCM reservation.</p></div>
      <Button onClick={() => { setForm(emptyForm(today)); setOpen(true); }}><Plus className="mr-2 h-4 w-4" />Add RCM booking</Button>
    </div>
    <div className="flex flex-wrap items-end gap-2">
      <Button variant="outline" size="icon" aria-label="Earlier dates" onClick={() => setRangeStart(shiftDateKey(rangeStart, -PLANNER_DAY_COUNT))}><ChevronLeft className="h-4 w-4" /></Button>
      <Button variant="outline" onClick={() => setRangeStart(plannerStartKey(today))}>Today</Button>
      <Button variant="outline" size="icon" aria-label="Later dates" onClick={() => setRangeStart(shiftDateKey(rangeStart, PLANNER_DAY_COUNT))}><ChevronRight className="h-4 w-4" /></Button>
      <div><Label htmlFor="planner-start" className="text-xs">Start date</Label><Input id="planner-start" type="date" className="w-40" value={rangeStart} onChange={(e) => e.target.value && setRangeStart(e.target.value)} /></div>
      <p className="self-center text-xs text-muted-foreground">Past {PLANNER_PAST_DAYS} days · next {PLANNER_FUTURE_DAYS} days</p>
      <Input className="max-w-xs" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter registration, model or category" aria-label="Filter planner vehicles" />
    </div>
    <div className="flex flex-wrap gap-2 text-xs"><Badge>Staff-entered RCM</Badge><Badge variant="secondary">Imported RCM</Badge><Badge variant="outline">Website hold</Badge><span className="self-center text-muted-foreground">Select a staff-entered bar to edit or remove it.</span></div>
    <div className="max-h-[70vh] overflow-auto rounded-md border bg-card" aria-label="Vehicle booking calendar">
      <div className="min-w-max">
        <div className="sticky top-0 z-30 grid border-b bg-muted" style={{ gridTemplateColumns: gridColumns }}>
          <div className="sticky left-0 z-40 border-r bg-muted p-2 text-sm font-medium">Vehicle / registration</div>
          {days.map((day) => <div key={day} className={`border-r p-2 text-center text-xs ${day === today ? "bg-accent text-accent-foreground" : day < today ? "bg-muted/70 text-muted-foreground" : ""}`}><div>{new Date(`${day}T00:00:00Z`).toLocaleDateString("en-NZ", { weekday: "short", timeZone: "UTC" })}</div><div className="font-medium">{new Date(`${day}T00:00:00Z`).toLocaleDateString("en-NZ", { day: "2-digit", month: "short", timeZone: "UTC" })}</div></div>)}
        </div>
        {grouped.map(([category, rows]) => <div key={category}>
          <div className="sticky left-0 z-20 border-y bg-secondary px-3 py-2 text-sm font-semibold text-secondary-foreground">{category} <span className="font-normal">({rows.length})</span></div>
          {rows.sort((a, b) => a.registration.localeCompare(b.registration)).map((vehicle) => {
            const bars = occupancies.filter((o) => o.vehicle_id === vehicle.id && o.active).map((o) => {
              const rawStart = dayDifference(nzDateKey(o.starts_at), rangeStart);
              const rawEnd = Math.max(rawStart + 1, dayDifference(nzDateKey(o.ends_at), rangeStart));
              const start = Math.max(0, rawStart), end = Math.min(PLANNER_DAY_COUNT, rawEnd);
              return { o, start, end };
            }).filter((bar) => bar.end > 0 && bar.start < PLANNER_DAY_COUNT && bar.end > bar.start);
            return <div key={vehicle.id} className="relative grid h-11 border-b" style={{ gridTemplateColumns: gridColumns }}>
              <div className="sticky left-0 z-10 flex items-center justify-between gap-2 border-r bg-card px-3 text-xs"><span className="truncate"><strong>{vehicle.registration}</strong> · {vehicle.model || vehicle.category}</span><span className="text-muted-foreground">{vehicle.branch}</span></div>
              {days.map((day, index) => <button key={day} type="button" aria-label={`Add booking for ${vehicle.registration} on ${day}`} title="Click to add an RCM booking" onClick={() => newAt(vehicle, day)} className={`border-r hover:bg-primary/10 cursor-pointer ${day === today ? "bg-accent/30" : day < today ? "bg-muted/40" : ""}`} style={{ gridColumn: index + 2, gridRow: 1 }} />)}
              {bars.map(({ o, start, end }) => {
                const label = occupancyLabel(o);
                const style = { gridColumn: `${start + 2} / ${end + 2}`, gridRow: 1 };
                const className = `z-[5] m-1 flex h-7 min-w-0 items-center justify-between gap-1 overflow-hidden rounded px-2 text-left text-xs ${o.kind === "rcm_manual" ? "bg-primary text-primary-foreground" : o.kind === "temporary" ? "bg-accent text-accent-foreground" : "bg-secondary text-secondary-foreground"}`;
                const fmt = (iso: string) => isoToNzDateTimeLocal(iso).replace("T", " ");
                const editable = o.kind === "rcm_manual" || o.kind === "imported";
                const bar = editable ? <button type="button" style={style} className={className} onDoubleClick={() => edit(o)}><span className="truncate">{label}</span><Pencil className="h-3 w-3 shrink-0" /></button> : <div style={style} className={className}><span className="truncate">{label}</span></div>;
                return <Tooltip key={o.id} delayDuration={100}><TooltipTrigger asChild>{bar}</TooltipTrigger><TooltipContent className="text-xs space-y-0.5">
                  <p><strong>Booking ref:</strong> {o.booking_reference || (o.kind === "temporary" ? "Website booking" : o.source_key || "—")}</p>
                  {o.customer_name && <p><strong>Customer:</strong> {o.customer_name}</p>}
                  <p><strong>Start:</strong> {fmt(o.starts_at)} NZ</p>
                  <p><strong>End:</strong> {fmt(o.ends_at)} NZ</p>
                  <p className="text-muted-foreground">{o.pickup_branch} → {o.dropoff_branch}{editable ? " · Double-click to edit" : ""}</p>
                </TooltipContent></Tooltip>;
              })}
            </div>;
          })}
        </div>)}
        {grouped.length === 0 && <p className="p-6 text-sm text-muted-foreground">No vehicles match this filter.</p>}
      </div>
    </div>

    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>{form.id ? "Edit RCM booking hold" : "Add RCM booking"}</DialogTitle><DialogDescription>Record a booking already made in RCM and block this vehicle on the website. No RCM reservation is created or changed.</DialogDescription></DialogHeader>
        <form id="rcm-booking-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label htmlFor="rcm-reference">RCM reservation number</Label><Input id="rcm-reference" required maxLength={60} pattern="[A-Za-z0-9][A-Za-z0-9/_-]{0,59}" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="e.g. 34579" /></div>
          <div className="sm:col-span-2"><Label htmlFor="rcm-customer-name">Customer name</Label><Input id="rcm-customer-name" required={!form.customer_optional} minLength={2} maxLength={120} value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} /></div>
          <div><Label htmlFor="rcm-customer-email">Customer email</Label><Input id="rcm-customer-email" type="email" required={!form.customer_optional} maxLength={254} value={form.customer_email} onChange={(e) => setForm({ ...form, customer_email: e.target.value })} /></div>
          <div><Label htmlFor="rcm-customer-phone">Customer phone</Label><Input id="rcm-customer-phone" type="tel" required={!form.customer_optional} pattern="\+?[0-9 ()\-]{8,25}" value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label>Vehicle</Label><Select required value={form.vehicle_id} onValueChange={(vehicle_id) => setForm({ ...form, vehicle_id })}><SelectTrigger aria-label="RCM booking vehicle"><SelectValue placeholder="Choose a registration" /></SelectTrigger><SelectContent className="max-h-72">{vehicles.map((v) => <SelectItem key={v.id} value={v.id}>{v.registration} — {v.model || v.category} · {v.branch}</SelectItem>)}</SelectContent></Select></div>
          <div><Label>Pickup branch</Label><Select value={form.pickup_branch} onValueChange={(pickup_branch) => setForm({ ...form, pickup_branch })}><SelectTrigger aria-label="RCM pickup branch"><SelectValue /></SelectTrigger><SelectContent>{BRANCHES.map(([code, name]) => <SelectItem key={code} value={code}>{name}</SelectItem>)}</SelectContent></Select></div>
          <div><Label>Return branch</Label><Select value={form.dropoff_branch} onValueChange={(dropoff_branch) => setForm({ ...form, dropoff_branch })}><SelectTrigger aria-label="RCM return branch"><SelectValue /></SelectTrigger><SelectContent>{BRANCHES.map(([code, name]) => <SelectItem key={code} value={code}>{name}</SelectItem>)}</SelectContent></Select></div>
          <div><Label htmlFor="rcm-pickup">Pickup (NZ time)</Label><Input id="rcm-pickup" type="datetime-local" required value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} /></div>
          <div><Label htmlFor="rcm-return">Return (NZ time)</Label><Input id="rcm-return" type="datetime-local" required value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label htmlFor="rcm-note">Staff note (optional)</Label><Textarea id="rcm-note" maxLength={2000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="One-way instructions, vehicle notes or reconciliation details" /></div>
        </form>
        <DialogFooter className="gap-2">
          {form.id && <Button type="button" variant="destructive" className="mr-auto" disabled={busy} onClick={cancel}><X className="mr-2 h-4 w-4" />Remove website hold</Button>}
          <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Close</Button>
          <Button type="submit" form="rcm-booking-form" disabled={busy}><CalendarDays className="mr-2 h-4 w-4" />{busy ? "Saving…" : form.id ? "Save booking hold" : "Block vehicle"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}
