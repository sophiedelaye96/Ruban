import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (count, err) => count < 2 && !/JWT|permission|introuvable/i.test(String((err as Error)?.message)),
      refetchOnWindowFocus: true,
    },
  },
});
