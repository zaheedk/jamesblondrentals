import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const AGENT_COLLECTS = ['rental', 'insurance', 'after_hours', 'extras'] as const;
export type AgentCollect = typeof AGENT_COLLECTS[number];
export const agentCollectLabels: Record<AgentCollect, string> = { rental: 'Rental', insurance: 'Insurance', after_hours: 'After-hours fees', extras: 'Extra items (child seats etc.)' };
export type Agency = { id: string; code: string; name: string; inactive: boolean; commission_type: 'percent' | 'amount'; commission_rate: number; rate_type: string; discount_name: string; discount_rate: number | null; wholesale: boolean; api_bookings: string; collects: AgentCollect[]; api_backend: 'rcm' | 'jb' };

export function useAgencies(enabled = true) {
  return useQuery({ queryKey: ['booking-agencies'], enabled, queryFn: async () => {
    const result = await supabase.from('booking_agencies' as never).select('*').order('code');
    if (result.error) throw result.error;
    return (result.data || []) as unknown as Agency[];
  } });
}
/** Matches the agency saved on a booking by code or name (RCM imports store the name). */
export const findAgency = (agencies: Agency[], value: string) => {
  const v = value.trim().toLowerCase();
  return v ? agencies.find(a => a.code.toLowerCase() === v || a.name.toLowerCase() === v) || null : null;
};
