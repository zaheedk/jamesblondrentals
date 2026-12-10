import { describe, expect, it } from 'vitest';
import { brokerAction } from '../supabase/functions/interim-bookings/broker';
import type { Source } from '../supabase/functions/interim-bookings/engine';

const source = {} as Source; // step1 does not use fleet/pricing source data.
function database(active: boolean, backend: string) {
  return { from: (table: string) => table === 'agent_brokers'
    ? { select: () => ({ eq: () => ({ single: async () => ({ data: { id: 'ecr-fixture', name: 'Economy Car Rentals', rcm_credential_ref: 'ECR', active, api_backend: backend }, error: null }) }) }) }
    : { select: async () => ({ data: [
      { method: 'step1', response: { results: { locations: [{ id: 17, location: 'Hamilton' }] } } },
      { method: 'step2', response: { agentinfo: [{ agentcode: 'Zuzuche', agency: 'Zuzuche', agentid: 3 }] } },
      { method: 'step3', response: {} },
    ], error: null }) } };
}
describe('Own-system broker authorisation', () => {
  it('allows active ECR assigned to our system without requiring a Zuzuche-only test flag', async () => {
    const response = await brokerAction(database(true, 'jb'), { broker_id: 'ecr-fixture', payload: { method: 'step1' } }, source);
    expect(response.status).toBe('OK');
    expect(response.results).toEqual({ locations: [{ id: 17, location: 'Hamilton' }] });
  });
  it('does not return Zuzuche’s identity to ECR', async () => {
    const response = await brokerAction(database(true, 'jb'), { broker_id: 'ecr-fixture', payload: { method: 'step1' } }, source);
    expect(response.agentinfo).toEqual([]);
  });
  it('rejects brokers assigned to RCM from the own-system handler', async () => {
    await expect(brokerAction(database(true, 'rcm'), { broker_id: 'ecr-fixture', payload: { method: 'step1' } }, source)).rejects.toThrow('Own-system booking is not enabled');
  });
  it('rejects inactive ECR even with own-system routing', async () => {
    await expect(brokerAction(database(false, 'jb'), { broker_id: 'ecr-fixture', payload: { method: 'step1' } }, source)).rejects.toThrow('Own-system booking is not enabled');
  });
});