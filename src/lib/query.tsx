import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { EmptyState, ErrorState, Skeleton, type EmptyStateProps } from '@auton/ui';
import { ApiError, forcedState } from '../api/mock';
import { useLang, useT } from './i18n';

/** useApi(['people'], listPeople): React Query with the forced-state key, so ?state= changes refetch. */
export function useApi<T>(key: unknown[], fn: () => Promise<T>, opts: Omit<UseQueryOptions<T>, 'queryKey' | 'queryFn'> = {}) {
  return useQuery<T>({ queryKey: [...key, forcedState()], queryFn: fn, retry: false, ...opts });
}

/** Renders loading, error, permission and empty states the same way everywhere, then the content. */
export function Async<T>({ q, empty, isEmpty, skeleton, children, what }: {
  q: { data?: T; isLoading: boolean; error: unknown; refetch: () => unknown; isRefetching?: boolean };
  /** Shown when isEmpty(data); omit to render children anyway. */
  empty?: Omit<EmptyStateProps, 'locale'>;
  isEmpty?: (d: T) => boolean;
  skeleton?: ReactNode;
  /** Object name for the error title: "people", "agents". */
  what: { en: string; ar: string };
  children: (data: T) => ReactNode;
}) {
  const lang = useLang();
  const t = useT();
  if (q.isLoading) return <>{skeleton ?? <ListSkeleton />}</>;
  if (q.error) {
    const kind = q.error instanceof ApiError ? q.error.kind : 'error';
    if (kind === 'denied') return <ErrorState kind="permission" locale={lang} contact={{ name: t('your Auton admin', 'مسؤول أوتون لديك') }} />;
    if (kind === 'offline') return <ErrorState kind="offline" locale={lang} retry={() => q.refetch()} lastUpdated={new Date(Date.now() - 18 * 60e3)} />;
    return <ErrorState kind="failed" locale={lang} title={t(`Couldn't load ${what.en}`, `تعذر تحميل ${what.ar}`)} retry={() => q.refetch()} retrying={q.isRefetching} errorId="req_7f3a91" />;
  }
  if (q.data === undefined) return null;
  if (empty && isEmpty?.(q.data)) return <EmptyState locale={lang} {...empty} />;
  return <>{children(q.data)}</>;
}

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-s4 py-s4" aria-hidden>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} width={`${90 - (i % 3) * 18}%`} />)}
    </div>
  );
}
