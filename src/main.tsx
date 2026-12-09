import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Direction } from 'radix-ui';
import { ToastProvider, TooltipProvider } from '@auton/ui';
import { SessionProvider } from './app/session';
import { router } from './app/router';
import { useLang } from './lib/i18n';
import './styles.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } } });

function Providers() {
  const lang = useLang();
  return (
    <Direction.Provider dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <TooltipProvider>
        <ToastProvider locale={lang}>
          <RouterProvider router={router} />
        </ToastProvider>
      </TooltipProvider>
    </Direction.Provider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <Providers />
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>,
);
