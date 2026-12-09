import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  DecisionInbox, DecisionPacket, FilterBar, InlineAlert, Resizable, SearchField, SegmentedControl, useToast, type FilterValue,
} from '@auton/ui';
import { forcedState } from '../../api/mock';
import { useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { countWaiting, decideMany, listInbox, liveArrive } from './api';
import { DecisionView } from './DecisionView';
import { Page, useMe, useNames, useRefresh, useToInbox, useWide } from './shared';
import type { Decision } from './types';

const WAITING = ['waiting', 'stale', 'blocked', 'escalated', 'asked'];

/** Nav count: decisions waiting for the signed-in person. */
export function useInboxCount() {
  const me = useMe();
  const q = useApi(['count', me], () => countWaiting(me), { staleTime: 10_000 });
  return q.data != null ? { count: q.data, label: { en: `${q.data} decisions waiting`, ar: `${q.data} قرارات بانتظارك` } } : undefined;
}

/** List width that keeps rows on one line (the inbox goes one-line from 720px) while leaving the packet about 440px. */
const listSize = () => Math.min(820, Math.max(520, window.innerWidth - 676));

/** M2 inbox beside the open M3 packet. Wide screens: Resizable list and packet. Phones: list, then the packet as a page. */
export function InboxScreen() {
  const { id } = useParams();
  const wide = useWide();
  const t = useT();
  const nav = useNavigate();
  const me = useMe();
  const lang = useLang();

  if (!wide && id) {
    return (
      <Page title={t('Decision', 'قرار')} breadcrumbs={[{ label: t('Inbox', 'الوارد'), href: '/inbox' }, { label: t('Decision', 'قرار') }]}>
        <DecisionView id={id} layout="page" />
      </Page>
    );
  }

  return (
    <Page title={t('Inbox', 'الوارد')} width="full">
      {wide ? (
        <div className="-mx-s5 -mb-s8 -mt-s7 h-[calc(100dvh-3.25rem)] min-h-0">
          <Resizable
            defaultSize={listSize()} min={480} max={900} storageKey={`auton-inbox-split2-${me}`} handleLabel={t('Resize decision list', 'تغيير عرض قائمة القرارات')}
            panel={<div className="h-full overflow-y-auto px-s4 pb-s7 pt-s6"><InboxList split activeId={id} onOpen={(x) => nav(`/inbox/${x}`)} /></div>}
            contentClassName="overflow-y-auto"
          >
            {id ? (
              <div className="mx-auto max-w-[760px] px-s5 pb-s7 pt-s6"><DecisionView key={id} id={id} layout="sheet" /></div>
            ) : (
              <div className="grid h-full place-items-center px-s5 text-center"><DecisionPacket status="empty" onDecide={() => {}} locale={lang} /></div>
            )}
          </Resizable>
        </div>
      ) : (
        <InboxList onOpen={(x) => nav(`/inbox/${x}`)} />
      )}
    </Page>
  );
}

function InboxList({ activeId, onOpen, split }: { activeId?: string; onOpen: (id: string) => void; split?: boolean }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const names = useNames();
  const toInbox = useToInbox();
  const refresh = useRefresh();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') ?? 'waiting';
  const sort = params.get('sort') ?? 'received';
  const query = params.get('q') ?? '';
  const filters: FilterValue = useMemo(() => {
    const f: FilterValue = {};
    for (const k of ['agent', 'risk', 'due', 'deputy']) { const v = params.get(k); if (v) f[k] = v.split(','); }
    return f;
  }, [params]);
  const set = (k: string, v?: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };

  const q = useApi(['inbox', me], () => listInbox(me));
  const [announce, setAnnounce] = useState('');
  const [bulkNote, setBulkNote] = useState<string | null>(null);

  // Live updates without reload (M2.7): a new item arrives a few seconds after opening.
  useEffect(() => {
    if (forcedState()) return;
    const tm = setTimeout(async () => {
      const n = liveArrive(me);
      if (n) { await refresh('inbox', 'count'); setAnnounce(t(`New decision from ${names.agent(n.agentId)}`, `قرار جديد من ${names.agent(n.agentId)}`)); }
    }, 15000);
    return () => clearTimeout(tm);
  }, [me]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = q.data;
  const all = data?.items ?? [];
  const agents = [...new Set(all.map((d) => d.agentId))];
  const hasDeputy = all.some((d) => d.deputyFor);

  const byView = (d: Decision) => (view === 'waiting' ? WAITING.includes(d.status) : !WAITING.includes(d.status));
  const match = (d: Decision) => {
    if (query && !`${bi(d.title)} ${names.agent(d.agentId)} ${d.summary ? bi(d.summary) : ''}`.toLowerCase().includes(query.toLowerCase())) return false;
    if (filters.agent?.length && !filters.agent.includes(d.agentId)) return false;
    if (filters.risk?.length && !filters.risk.includes(d.risk)) return false;
    if (filters.deputy?.length && !(filters.deputy.includes('deputy') ? !!d.deputyFor : !d.deputyFor)) return false;
    if (filters.due?.length) {
      const ms = new Date(d.dueAt).getTime() - Date.now();
      const bucket = ms < 0 ? 'overdue' : ms < 24 * 3600e3 ? 'today' : 'later';
      if (!filters.due.includes(bucket)) return false;
    }
    return true;
  };
  const inView = all.filter(byView);
  const shown = view === 'digest' ? (data?.digest ?? []).filter(match) : inView.filter(match);
  const filtered = Object.keys(filters).length > 0 || !!query;

  const st = forcedState();
  const status = q.isLoading ? 'loading' : q.error ? ((q.error as { kind?: string }).kind === 'denied' ? 'denied' : (q.error as { kind?: string }).kind === 'offline' ? 'offline' : 'error') : 'ready';

  const toolbar = (
    <div className="flex flex-col gap-s3">
      <SegmentedControl
        label={t('Inbox view', 'عرض الوارد')} value={view} onValueChange={(v) => set('view', v === 'waiting' ? undefined : v)}
        options={[
          { value: 'waiting', label: t('Waiting', 'بانتظارك'), count: all.filter((d) => ['waiting', 'stale', 'escalated'].includes(d.status)).length },
          { value: 'decided', label: t('Decided', 'تم البت') },
          { value: 'digest', label: t('Digest', 'الملخص'), count: data?.digest.length },
        ]}
      />
      <FilterBar
        label={t('Filter decisions', 'تصفية القرارات')} locale={lang} density="compact" collapse={split ? 'always' : 'auto'}
        search={<SearchField placeholder={t('Search decisions', 'ابحث في القرارات')} value={query} onValueChange={(v) => set('q', v || undefined)} shortcut size="sm" locale={lang} />}
        filters={[
          { id: 'agent', label: t('Agent', 'الوكيل'), multiple: true, options: agents.map((a) => ({ value: a, label: names.agent(a) })) },
          { id: 'risk', label: t('Risk', 'المخاطر'), multiple: true, options: [{ value: 'high', label: t('High', 'عالية') }, { value: 'medium', label: t('Medium', 'متوسطة') }, { value: 'low', label: t('Low', 'منخفضة') }] },
          { id: 'due', label: t('Due', 'الاستحقاق'), multiple: true, options: [{ value: 'overdue', label: t('Overdue', 'متأخر') }, { value: 'today', label: t('Next 24 hours', 'خلال 24 ساعة') }, { value: 'later', label: t('Later', 'لاحقًا') }] },
          ...(hasDeputy ? [{ id: 'deputy', label: t('Received', 'الاستلام'), options: [{ value: 'deputy', label: t('As deputy', 'بالنيابة') }, { value: 'mine', label: t('My own', 'الخاصة بي') }] }] : []),
        ]}
        value={filters}
        onValueChange={(v) => { const p = new URLSearchParams(params); for (const k of ['agent', 'risk', 'due', 'deputy']) { if (v[k]?.length) p.set(k, v[k].join(',')); else p.delete(k); } setParams(p, { replace: true }); }}
        sort={{ label: t('Sort', 'الترتيب'), value: sort, onValueChange: (v) => set('sort', v === 'received' ? undefined : v), options: [{ value: 'received', label: t('Newest', 'الأحدث') }, { value: 'due', label: t('Due soonest', 'الأقرب استحقاقًا') }] }}
        count={shown.length} total={filtered ? (view === 'digest' ? data?.digest.length : inView.length) : undefined}
        noun={{ one: t('decision', 'قرار'), other: t('decisions', 'قرارات') }}
        stale={data?.stale ? { label: t('Not live. Updated 4 min ago', 'غير مباشر. آخر تحديث قبل 4 دقائق'), onRefresh: () => q.refetch() } : undefined}
      />
    </div>
  );

  return (
    <DecisionInbox
      heading={t('Inbox', 'الوارد')}
      items={shown.map((d) => { const i = toInbox(d); return split ? { ...i, impact: undefined } : i; })}
      groupBy={view === 'digest' ? 'agent' : sort === 'due' ? 'due' : 'received'}
      density="compact"
      selection={view === 'waiting' ? 'bulk' : 'none'}
      activeId={activeId}
      onOpen={(i) => onOpen(i.id)}
      onBulkDecide={async (action, ids, payload) => {
        await decideMany(ids, action === 'decline' ? 'decline' : 'approve', me, payload?.reason);
        await refresh('inbox', 'count', 'decision');
        setBulkNote(action === 'decline' ? t(`${ids.length} declined. Each is recorded as its own decision.`, `رُفض ${ids.length}، وسُجّل كل منها قرارًا مستقلًا.`) : t(`${ids.length} approved. Each is recorded as its own decision.`, `اعتُمد ${ids.length}، وسُجّل كل منها قرارًا مستقلًا.`));
        toast.show({ tone: 'success', message: t(`${ids.length} decisions recorded.`, `سُجّلت ${ids.length} قرارات.`) });
      }}
      alert={bulkNote ? <InlineAlert tone="neutral" message={bulkNote} dismissible onDismiss={() => setBulkNote(null)} locale={lang} /> : undefined}
      failedSources={data?.failedSources.map((s) => ({ id: s.id, name: bi(s.name), lastUpdated: s.lastUpdated }))}
      onRetrySource={() => q.refetch()}
      toolbar={toolbar}
      status={status}
      emptyKind={filtered ? 'filtered' : st === 'first_use' ? 'first-use' : 'cleared'}
      onClearFilters={() => setParams(new URLSearchParams(view === 'waiting' ? {} : { view }), { replace: true })}
      pastHref="/history"
      helpHref="/ask"
      onRetry={() => q.refetch()}
      loadedAt={data?.loadedAt}
      onRefresh={() => q.refetch()}
      digest={view === 'waiting' && data?.digest.length ? { count: data.digest.length, onOpen: () => set('view', 'digest') } : undefined}
      announce={announce}
      locale={lang}
    />
  );
}

/** Full page packet for deep links from channels and notifications (M1.2, S6.1). */
export function DecisionPage() {
  const { id = '' } = useParams();
  const t = useT();
  return (
    <Page title={t('Decision', 'قرار')} breadcrumbs={[{ label: t('Inbox', 'الوارد'), href: '/inbox' }, { label: t('Decision', 'قرار') }]} width="reading">
      <DecisionView id={id} layout="page" />
    </Page>
  );
}
