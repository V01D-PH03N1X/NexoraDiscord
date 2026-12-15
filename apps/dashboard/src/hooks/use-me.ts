'use client';
import type { MeDTO } from '@nexora/shared';
import { useQuery } from '@tanstack/react-query';
import { api, setCsrfToken } from '@/lib/api';

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const me = await api<MeDTO>('/me');
      setCsrfToken(me.csrfToken);
      return me;
    },
    staleTime: 5 * 60_000,
  });
}
