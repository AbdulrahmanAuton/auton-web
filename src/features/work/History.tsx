import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Button, DataTable, Dialog, FilterBar, InlineAlert, LedgerTimeline, ListRow, Money, PageHeader, RelativeTime, SearchField, StatusText, useToast,
  type FilterValue, type StatusTone,
} from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { exportPack, getHistory, listHistory } from './api';
import { Page, useMe, useNames } from './shared';
import type { HistoryRec } from './types';

function useOutcome() {
  const t = useT();
  return (o: HistoryRec['outcome']): { label: string; tone: StatusTone } => ({
    approved: { label: t('Approved', 'معتمد'), tone: 'success' as StatusTone },
    edited: { label: t('Edited', 'معدّل'), tone: 'success' as StatusTone },
    declined: { label: t('Declined', 'مرفوض'), tone: 'neutral' as StatusTone },
    'taken-over': { label: t('Taken over', 'تولاه شخص'), tone: 'neutral' as StatusTone },
    expired: { label: t('Expired', 'منتهي'), tone: 'muted' as StatusTone },
  })[o];
}

function useDecider() {
  const names = useNames();
  const t = useT();
  return (h: HistoryRec) => (h.via === 'deputy' ? t(`${names.first(h.decidedBy)} for ${names.first(h.onBehalfOf)}`, `${names.first(h.decidedBy)} نيابةً عن ${names.first(h.onBehalfOf)}`)
    : h.via === 'passed' ? t(`${names.first(h.decidedBy)}, passed by ${names.first(h.onBehalfOf)}`, `${names.first(h.decidedBy)}، بإحالة من ${names.first(h.onBehalfOf)}`)
      : names.person(h.decidedBy));
}

/** M8: decisions they made and decisions on agents they own, searchable. */
export function HistoryScreen() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const names = useNames();
  const outcome = useOutcome();
  const decider = useDecider();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState<FilterValue>({});
  const query = params.get('q') ?? '';
  const q = useApi(['history', me], () => listHistory(me));
  const rows = useMemo(() => (q.data ?? []).filter((h) => {
    if (query && !`${bi(h.decisionTitle)} ${names.agent(h.agentId)}`.toLowerCase().includes(query.toLowerCase())) return false;
    if (filters.agent?.length && !filters.agent.includes(h.agentId)) return false;
    if (filters.outcome?.length && !filters.outcome.includes(h.outcome)) return false;
    if (filters.by?.length && !filters.by.includes(h.via)) return false;
    return true;
  }), [q.data, query, filters, bi, names]);

  return (
    <Page title={t('History', 'السجل')} width="wide">
      <PageHeader title={t('History', 'السجل')} />
      <div className="mt-s5 flex flex-col gap-s3">
        <FilterBar
          label={t('Filter history', 'تصفية السجل')} locale={lang}
          search={<SearchField placeholder={t('Search decisions', 'ابحث في القرارات')} value={query} onValueChange={(v) => setParams(v ? { q: v } : {}, { replace: true })} shortcut locale={lang} />}
          filters={[
            { id: 'agent', label: t('Agent', 'الوكيل'), multiple: true, options: [...new Set((q.data ?? []).map((h) => h.agentId))].map((a) => ({ value: a, label: names.agent(a) })) },
            { id: 'outcome', label: t('Outcome', 'النتيجة'), multiple: true, options: (['approved', 'edited', 'declined', 'taken-over', 'expired'] as const).map((o) => ({ value: o, label: outcome(o).label })) },
            { id: 'by', label: t('Decided by', 'صاحب القرار'), multiple: true, options: [{ value: 'self', label: t('Me', 'أنا') }, { value: 'deputy', label: t('A deputy', 'نائب') }, { value: 'passed', label: t('A colleague I passed it to', 'زميل أحلته إليه') }] },
          ]}
          value={filters} onValueChange={setFilters}
          count={rows.length} total={q.data?.length} noun={{ one: t('decision', 'قرار'), other: t('decisions', 'قرارات') }} divider
        />
        <Async q={q} what={{ en: 'history', ar: 'السجل' }} isEmpty={(d) => d.length === 0}
          empty={{ kind: 'first-use', title: t('No decisions yet', 'لا قرارات بعد'), description: t('Decisions you make appear here.', 'تظهر هنا القرارات التي تتخذها.') }}>
          {() => (
            <DataTable<HistoryRec>
              label={t('Decisions', 'القرارات')} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => bi(r.decisionTitle)} rowHref={(r) => `/history/${r.id}`} onNavigate={nav}
              defaultSort={{ id: 'at', direction: 'desc' }} density="compact"
              columns={[
                { id: 'item', header: t('Item', 'الطلب'), cell: (r) => bi(r.decisionTitle), sortValue: (r) => bi(r.decisionTitle), list: 'title', width: 340 },
                { id: 'agent', header: t('Agent', 'الوكيل'), cell: (r) => names.agent(r.agentId), sortValue: (r) => names.agent(r.agentId), list: 'meta' },
                { id: 'outcome', header: t('Outcome', 'النتيجة'), cell: (r) => { const o = outcome(r.outcome); return <StatusText tone={o.tone}>{o.label}</StatusText>; }, list: 'trailing' },
                { id: 'by', header: t('Decided by', 'صاحب القرار'), cell: decider, list: 'meta' },
                { id: 'amount', header: t('Amount', 'المبلغ'), align: 'end', cell: (r) => (r.amount != null ? <Money amount={r.amount} locale={lang} /> : null), sortValue: (r) => r.amount ?? 0, priority: 'low', list: 'none' },
                { id: 'at', header: t('Date', 'التاريخ'), cell: (r) => <RelativeTime date={r.at} locale={lang} />, sortValue: (r) => new Date(r.at), list: 'none' },
              ]}
            />
          )}
        </Async>
      </div>
    </Page>
  );
}

/** M8 decision record: outcome, decider, evidence with its current state, ledger, export pack. */
export function HistoryRecordScreen() {
  const { id = '' } = useParams();
  const t = useT();
  const q = useApi(['history-rec', id], () => getHistory(id));
  return (
    <Page title={t('Decision record', 'سجل القرار')} breadcrumbs={[{ label: t('History', 'السجل'), href: '/history' }, { label: t('Decision record', 'سجل القرار') }]} width="reading">
      <Async q={q} what={{ en: 'this decision', ar: 'هذا القرار' }}>{(h) => <Record h={h} />}</Async>
    </Page>
  );
}

function Record({ h }: { h: HistoryRec }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const names = useNames();
  const toast = useToast();
  const outcome = useOutcome()(h.outcome);
  const decider = useDecider()(h);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | undefined>();
  const available = h.evidence.filter((e) => e.state === 'available');
  const left = h.evidence.length - available.length;

  const evState = (e: HistoryRec['evidence'][number]) => e.state === 'available' ? <StatusText>{t('Available', 'متاح')}</StatusText>
    : e.state === 'no-access' ? <StatusText tone="muted">{t('Not available to you', 'غير متاح لك')}</StatusText>
      : <StatusText tone="warning">{e.state === 'removed-source' ? t('Removed at source', 'حُذف من المصدر') : t('Removed by retention', 'حُذف بانتهاء مدة الحفظ')}</StatusText>;

  return (
    <div className="flex flex-col gap-s6">
      <PageHeader
        title={bi(h.decisionTitle)}
        actions={<Button variant="primary" data-export onClick={() => setOpen(true)}>{t('Export', 'تصدير')}</Button>}
        facts={[
          { label: t('Outcome', 'النتيجة'), value: <StatusText tone={outcome.tone}>{outcome.label}</StatusText> },
          { label: t('Decided by', 'صاحب القرار'), value: decider },
          { label: t('Agent', 'الوكيل'), value: names.agent(h.agentId) },
          { label: t('Date', 'التاريخ'), value: <RelativeTime date={h.at} mode="absolute" locale={lang} /> },
        ]}
      />
      {note && <InlineAlert tone={left ? 'warning' : 'neutral'} message={note} dismissible={!left} onDismiss={() => setNote(null)} locale={lang} />}
      {h.reason && <p className="m-0 text-body"><span className="text-fg-tertiary">{t('Reason', 'السبب')} </span><span dir="auto">{bi(h.reason)}</span></p>}

      <section aria-labelledby="ev-h" className="flex flex-col gap-s2">
        <h2 id="ev-h" className="m-0 font-display text-heading">{t('Evidence', 'الأدلة')}</h2>
        {h.evidence.length === 0 ? <p className="m-0 text-body-sm text-fg-secondary">{t('No sources cited', 'لا مصادر مستشهد بها')}</p> : (
          <ul className="m-0 flex list-none flex-col p-0">
            {h.evidence.map((e) => (
              <ListRow key={e.id} density="compact" locale={lang} title={bi(e.source)}
                meta={[bi(e.ref), ...(e.removedAt ? [<span key="r">{t('What was cited is kept.', 'حُفظ ما استُشهد به.')} <RelativeTime date={e.removedAt} locale={lang} tone="inherit" /></span>] : [])]}
                trailing={evState(e)} />
            ))}
          </ul>
        )}
      </section>

      <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-s5 gap-y-s3 text-body-sm max-[719px]:grid-cols-1 max-[719px]:gap-y-s1">
        <dt className="text-fg-tertiary">{t('Ran with', 'نُفّذ بصلاحية')}</dt><dd className="m-0">{names.person(h.runAsId)}</dd>
        <dt className="text-fg-tertiary">{t('Model and region', 'النموذج والمنطقة')}</dt><dd className="m-0">{bi(h.model)}</dd>
        <dt className="text-fg-tertiary">{t('Agent version', 'إصدار الوكيل')}</dt><dd className="m-0">{h.version}</dd>
        <dt className="text-fg-tertiary">{t('Cost', 'التكلفة')}</dt><dd className="m-0"><Money amount={h.cost} locale={lang} /></dd>
        {h.amount != null && <><dt className="text-fg-tertiary">{t('Amount', 'المبلغ')}</dt><dd className="m-0"><Money amount={h.amount} locale={lang} /></dd></>}
      </dl>

      <LedgerTimeline
        heading={t('What happened', 'ما جرى')} scope="assignment" density="compact" locale={lang} exportProgress={progress}
        entries={h.ledger.map((l) => ({ id: l.id, at: l.at, actor: { name: l.actor.kind === 'agent' ? names.agent(l.actor.id) : names.person(l.actor.id), kind: l.actor.kind }, sentence: bi(l.sentence), reason: l.reason ? bi(l.reason) : undefined }))}
      />

      <Dialog
        open={open} onOpenChange={setOpen} locale={lang}
        title={t('Export this decision?', 'تصدير هذا القرار؟')}
        description={t('The pack holds the decision, its ledger and the sources you can open now.', 'تضم الحزمة القرار وسجله والمصادر التي يمكنك فتحها الآن.')}
        alert={left ? { tone: 'warning', message: t(`${left} sources left out: not available to you now.`, `استُبعد ${left} من المصادر: غير متاحة لك الآن.`) } : undefined}
        confirmLabel={t('Export', 'تصدير')} pendingLabel={t('Exporting', 'جارٍ التصدير')}
        onConfirm={async () => {
          const r = await exportPack(h, me);
          if (r.large) {
            setProgress(40);
            toast.show({ message: t('Preparing export. We will notify you when the link is ready.', 'جارٍ تجهيز التصدير، وسنبلغك عند جاهزية الرابط.'), progress: { value: 40, max: 100, label: t('Preparing, 40%', 'جارٍ التجهيز، 40%') } });
            setTimeout(() => { setProgress(undefined); setNote(t('Export ready. The link opens for you only and expires in 72 hours.', 'التصدير جاهز. الرابط لك وحدك وتنتهي صلاحيته بعد 72 ساعة.')); }, 2500);
          } else {
            setNote(r.left ? t(`Exported with ${r.included} sources. ${r.left} left out: not available to you. Recorded in the ledger.`, `صُدّر مع ${r.included} مصادر، واستُبعد ${r.left} لأنها غير متاحة لك. سُجّل ذلك في السجل.`) : t('Exported. Recorded in the ledger.', 'تم التصدير، وسُجّل ذلك في السجل.'));
            toast.show({ tone: 'success', message: t('Export downloaded.', 'نُزّل التصدير.') });
          }
        }}
      >
        <ul className="m-0 flex list-none flex-col p-0">
          {h.evidence.map((e) => <ListRow key={e.id} density="compact" title={bi(e.source)} trailing={e.state === 'available' ? <StatusText>{t('Included', 'مضمّن')}</StatusText> : <StatusText tone="muted">{t('Left out', 'مستبعد')}</StatusText>} locale={lang} />)}
        </ul>
      </Dialog>
    </div>
  );
}
