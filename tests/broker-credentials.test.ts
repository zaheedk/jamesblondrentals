import { describe, expect, it } from 'vitest';
import { brokerCredential, brokerKeyMatches } from '../supabase/functions/_shared/broker-credentials';

// Deliberately synthetic fixtures, never deployed broker credentials.
const read = (name: string) => ({ ECR_JB_API_KEY: 'fixture-ecr-key', ECR_JB_SHARED_SECRET: 'fixture-ecr-signature' } as Record<string, string>)[name];
describe('Economy Car Rentals dedicated credentials', () => {
  it('matches only ECR’s configured key without treating a secret reference as a key', () => {
    expect(brokerKeyMatches('fixture-ecr-key', 'env:ECR_JB_API_KEY', read)).toBe(true);
    expect(brokerKeyMatches('env:ECR_JB_API_KEY', 'env:ECR_JB_API_KEY', read)).toBe(false);
    expect(brokerKeyMatches('fixture-zuzuche-key', 'env:ECR_JB_API_KEY', read)).toBe(false);
  });
  it('resolves the ECR signing secret from encrypted settings, not the broker record', () => {
    expect(brokerCredential('env:ECR_JB_SHARED_SECRET', read)).toBe('fixture-ecr-signature');
    expect(brokerCredential('env:MISSING_SECRET', read)).toBeNull();
  });
  it('preserves existing broker credentials without changing their key or signature', () => {
    expect(brokerKeyMatches('fixture-zuzuche-key', 'fixture-zuzuche-key', read)).toBe(true);
    expect(brokerCredential('fixture-zuzuche-signature', read)).toBe('fixture-zuzuche-signature');
  });
  it('rejects wrong case, empty keys and invalid secret references', () => {
    expect(brokerKeyMatches('FIXTURE-ECR-KEY', 'env:ECR_JB_API_KEY', read)).toBe(false);
    expect(brokerKeyMatches('', 'env:ECR_JB_API_KEY', read)).toBe(false);
    expect(brokerCredential('env:invalid.name', read)).toBeNull();
  });
});