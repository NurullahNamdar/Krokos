import type {
  Locale,
  OrderListQuery,
  OrderQuoteRequest,
  ReservationListQuery,
} from '@krokos/shared';
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminApi, publicApi } from './api';
import { ApiRequestError } from './api-client';

/** Central query keys: invalidation always targets the same arrays. */
export const queryKeys = {
  menu: (locale: Locale) => ['menu', locale] as const,
  availability: (date: string, partySize: number) => ['availability', date, partySize] as const,
  quote: (request: OrderQuoteRequest, locale: Locale) => ['quote', locale, request] as const,
  admin: {
    all: ['admin'] as const,
    categories: ['admin', 'categories'] as const,
    items: (includeArchived: boolean) => ['admin', 'items', includeArchived] as const,
    reservations: (query: Partial<ReservationListQuery>) =>
      ['admin', 'reservations', query] as const,
    orders: (query: Partial<OrderListQuery>) => ['admin', 'orders', query] as const,
    staff: ['admin', 'staff'] as const,
  },
};

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Client errors (4xx) will not fix themselves; retry only network/5xx.
        retry: (failureCount, error) =>
          failureCount < 2 &&
          !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500),
      },
      mutations: { retry: false },
    },
  });
}

export function useMenu(locale: Locale) {
  return useQuery({
    queryKey: queryKeys.menu(locale),
    queryFn: ({ signal }) => publicApi.menu(locale, signal),
    staleTime: 5 * 60_000,
  });
}

export function useAvailability(date: string | null, partySize: number) {
  return useQuery({
    queryKey: queryKeys.availability(date ?? '', partySize),
    queryFn: () => publicApi.availability(date ?? '', partySize),
    enabled: date !== null,
    staleTime: 15_000,
  });
}

export function useQuote(request: OrderQuoteRequest | null, locale: Locale) {
  return useQuery({
    queryKey: request ? queryKeys.quote(request, locale) : ['quote', 'empty'],
    queryFn: () =>
      request ? publicApi.quote(request, locale) : Promise.reject(new Error('empty')),
    enabled: request !== null && request.items.length > 0,
    staleTime: 10_000,
    placeholderData: (previous) => previous,
  });
}

/* ---------------------------------------------------------------- admin */

export function useAdminCategories() {
  return useQuery({ queryKey: queryKeys.admin.categories, queryFn: adminApi.categories });
}

export function useAdminItems(includeArchived: boolean) {
  return useQuery({
    queryKey: queryKeys.admin.items(includeArchived),
    queryFn: () => adminApi.items(includeArchived),
  });
}

export function useAdminReservations(query: Partial<ReservationListQuery>) {
  return useQuery({
    queryKey: queryKeys.admin.reservations(query),
    queryFn: () => adminApi.reservations(query),
    placeholderData: (previous) => previous,
    refetchInterval: 60_000,
  });
}

export function useAdminOrders(query: Partial<OrderListQuery>) {
  return useQuery({
    queryKey: queryKeys.admin.orders(query),
    queryFn: () => adminApi.orders(query),
    placeholderData: (previous) => previous,
    // The kitchen screen stays current without manual reloads.
    refetchInterval: 20_000,
  });
}

export function useAdminStaff() {
  return useQuery({ queryKey: queryKeys.admin.staff, queryFn: adminApi.staff });
}

/** Mutation that refreshes every admin list (and the public menu) when it succeeds. */
export function useAdminMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.admin.all }),
        queryClient.invalidateQueries({ queryKey: ['menu'] }),
      ]);
    },
  });
}
