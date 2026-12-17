import type { QueryClient } from '@tanstack/react-query';

/** True only when a known account is replaced; the first session found on page load is not a change. */
export function identityChanged(previous: string | null | undefined, next: string | null | undefined) {
  return previous !== undefined && previous !== (next ?? null);
}

/**
 * Drops the previous account's cached data. Queries a page is still showing are reset and
 * loaded again rather than deleted: deleting them mid-load leaves that page waiting forever.
 */
export function resetPersonalQueries(queryClient: QueryClient) {
  queryClient.removeQueries({ type: 'inactive' });
  void queryClient.resetQueries();
}
