import { activityProgress, type ActivityKind, type OverviewReservation } from '@/lib/booking-management-overview';
import { Button } from '@/components/ui/button';

export default function ActivityProgress({ rows, kind, from, to = from, onOpen }: { rows: OverviewReservation[]; kind: ActivityKind; from: string; to?: string; onOpen?: () => void }) {
  const progress = activityProgress(rows, kind, from, to);
  const label = kind === 'pickups' ? 'Hired' : 'Returned';
  const content = <>
    <span className="flex flex-wrap justify-between gap-2 text-xs"><span><strong>{progress.completed.length}</strong> {label.toLowerCase()}</span><span><strong>{progress.remaining.length}</strong> remaining / {progress.total} total</span></span>
    <span className="management-activity-progress-track block" role="progressbar" aria-label={`${label} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.percent)} aria-valuetext={`${progress.completed.length} ${label.toLowerCase()}, ${progress.remaining.length} remaining`}><span style={{ width: `${progress.percent}%` }} /></span>
  </>;
  return <div className="management-activity-progress">{onOpen ? <Button variant="ghost" className="block h-auto w-full whitespace-normal p-0 text-left font-normal" aria-label={`View ${kind === 'pickups' ? 'pickup' : 'drop-off'} details`} onClick={onOpen}>{content}</Button> : content}</div>;
}