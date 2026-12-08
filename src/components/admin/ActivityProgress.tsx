import { activityProgress, type ActivityKind, type OverviewReservation } from '@/lib/booking-management-overview';

export default function ActivityProgress({ rows, kind, from, to = from }: { rows: OverviewReservation[]; kind: ActivityKind; from: string; to?: string }) {
  const progress = activityProgress(rows, kind, from, to);
  const label = kind === 'pickups' ? 'Hired' : 'Returned';
  return <div className="management-activity-progress">
    <div className="flex flex-wrap justify-between gap-2 text-xs"><span><strong>{progress.completed.length}</strong> {label.toLowerCase()}</span><span><strong>{progress.remaining.length}</strong> remaining / {progress.total} total</span></div>
    <div className="management-activity-progress-track" role="progressbar" aria-label={`${label} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.percent)} aria-valuetext={`${progress.completed.length} ${label.toLowerCase()}, ${progress.remaining.length} remaining`}><span style={{ width: `${progress.percent}%` }} /></div>
  </div>;
}