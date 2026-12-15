'use client';
import { ToastProvider } from '@nexora/ui';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { useState } from 'react';
import type { Locale } from '@nexora/shared';
import { ApiRequestError } from '@/lib/api';
import { I18nProvider } from '@/lib/i18n';

export function Providers({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const [client] = useState(() => {
    const onAuthError = (e: unknown) => {
      if (e instanceof ApiRequestError && e.status === 401 && !location.pathname.startsWith('/login')) {
        location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
      }
    };
    return new QueryClient({
      queryCache: new QueryCache({ onError: onAuthError }),
      mutationCache: new MutationCache({ onError: onAuthError }),
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          refetchOnWindowFocus: false,
          retry: (count, e) => !(e instanceof ApiRequestError && e.status < 500) && count < 2,
        },
      },
    });
  });
  return (
    <I18nProvider locale={locale}>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
        <QueryClientProvider client={client}>
          <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
