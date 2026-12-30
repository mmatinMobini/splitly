import { QueryClient } from '@tanstack/react-query';
import { isAppError } from '../data/errors';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: true,
        retry: (failureCount, error) => {
          // Only transient network failures are retried once. Permission, validation,
          // conflict, and not-found errors are deterministic and should surface immediately.
          const transient = !isAppError(error) || error.code === 'NETWORK';
          return transient && failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}
