import { useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Button, DataTable, Dialog, Field, FilterBar, IdText, InlineAlert, ListRow, Money, NumberInput, RelativeTime, RunTimeline, Sheet, Stat, StatusText,
  TextButton, Trace, type DataTableColumn, type Run, type TraceNode,
} from '@auton/ui';
import { useBi, useLang, useT } from '../../lib/i18n';
import { decideProposal, feedbackToCase, retryRun, setAlerts } from './api';
import type { BuildRun, RunState } from './types';
import { PartHeader, useDraft } from './Editor';
import { Section, useAct, useNames, useWords } from './ui';

const RUN_UI: Record<RunState, Run['state']> = {
  queued: 'queued', running: 'running', waiting: 'waiting-approval', paused: 'paused', completed: 'completed', failed: 'failed', timed_out: 'timed-out', cancelled: 'cancelled', stopped: 'limit-reached',
};

/** Monitor and improve (B16, S14.2, S14.4): runs, failure reasons, feedback from decisions, proposals, usage, alerts. */
export function MonitorPage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const n = useNames();
  const act = useAct();
  const [params, setParams] = useSearchParams();
  const { a, canEdit, isOwner } = useDraft();
  const [filters, setFilters] = useState<Record<string, string[]>>(() => (params.get('failed') ? { state: ['failed', 'timed_out', 'stopped'] } : ({} as Record<string, string[]>)));
  const [alerts, setA] = useState(false);
  const [fail, setFail] = useState(a.alerts.failRate);
  const [cost, setCost] = useState(a.alerts.costPerRun);
  const open = a.runs.find((r) => r.id === params.get('run'));
  const setOpen = (id: string | null) => setParams((p) => { if (id) p.set('run', id); else p.delete('run'); return p; }, { replace: true });
  if (!a.liveVersion && !a.runs.length) return (
    <>
      <PartHeader title={t('Monitor', 'المتابعة')} />
      <p className="m-0 text-body-sm text-fg-secondary">{t('Runs show here after the first publish.', 'تظهر عمليات التشغيل هنا بعد النشر الأول.')}</p>
    </>
  );
  const done = a.runs.filter((r) => ['completed', 'failed', 'timed_out', 'stopped'].includes(r.state));
  const failed = done.filter((r) => r.state !== 'completed').length;
  const failRate = done.length ? Math.round((failed / done.length) * 100) : 0;
  const rows = a.runs.filter((r) => (!filters.state?.length || filters.state.includes(r.state)) && (!filters.trigger?.length || filters.trigger.includes(r.trigger)));
  const cols: DataTableColumn<BuildRun>[] = [
    { id: 'id', header: t('Run', 'التشغيل'), width: 120, list: 'title', cell: (r) => <IdText value={r.id} locale={lang} /> },
    { id: 'state', header: t('State', 'الحالة'), width: 150, list: 'trailing', sortValue: (r) => r.state, cell: (r) => <StatusText tone={w.run[r.state][1]} pulse={r.state === 'running'}>{w.run[r.state][0]}</StatusText> },
    { id: 'why', header: t('Why it started', 'سبب البدء'), width: 260, list: 'meta', cell: (r) => <span className="line-clamp-1">{w.trigger[r.trigger]} · {bi(r.why)}</span> },
    { id: 'reason', header: t('Reason', 'السبب'), width: 240, priority: 'low', list: 'meta', cell: (r) => (r.reason ? <span className="line-clamp-1 text-fg-secondary">{bi(r.reason)}</span> : r.waitingOn ? <span className="line-clamp-1 text-fg-secondary">{bi(r.waitingOn)}</span> : null) },
    { id: 'at', header: t('Started', 'البدء'), width: 120, sortValue: (r) => r.at, list: 'meta', cell: (r) => <RelativeTime date={r.at} locale={lang} /> },
    { id: 'version', header: t('Version', 'الإصدار'), width: 80, list: 'none', cell: (r) => <span className="tabular-nums">{r.version}</span> },
    { id: 'cost', header: t('Cost', 'التكلفة'), width: 100, align: 'end', sortValue: (r) => r.cost, list: 'none', cell: (r) => <Money amount={r.cost} locale={lang} /> },
  ];
  return (
    <>
      <PartHeader title={t('Monitor', 'المتابعة')} actions={(canEdit || isOwner) && <TextButton onClick={() => setA(true)}>{t('Alerts', 'التنبيهات')}</TextButton>} />
      <div className="grid grid-cols-2 gap-s5 min-[720px]:grid-cols-4">
        <Stat label={t('Runs, 7 days', 'التشغيل، 7 أيام')} value={a.runs7d} locale={lang} delta={{ value: 12, period: t('last week', 'الأسبوع الماضي'), good: 'up' }} />
        <Stat label={t('Failure rate', 'نسبة الفشل')} value={failRate} format="percent" locale={lang} note={t(`Alert above ${a.alerts.failRate}%`, `تنبيه فوق ${a.alerts.failRate}%`)} />
        <Stat label={t('Spend, 30 days', 'الإنفاق، 30 يومًا')} value={a.spend30d} format="money" locale={lang} note={t(`${Math.round((a.spend30d / a.budgetMonth) * 100)}% of monthly budget`, `${Math.round((a.spend30d / a.budgetMonth) * 100)}% من الميزانية الشهرية`)} />
        <Stat label={t('Accepted decisions', 'القرارات المقبولة')} value={Math.round((a.usage.reduce((s, u) => s + u.accepted, 0) / Math.max(1, a.usage.reduce((s, u) => s + u.runs, 0))) * 100)} format="percent" locale={lang} />
      </div>
      {failRate > a.alerts.failRate && <InlineAlert tone="warning" locale={lang} message={t(`Failure rate ${failRate}% is above your ${a.alerts.failRate}% alert. Most failures: SharePoint credentials expired.`, `نسبة الفشل ${failRate}% أعلى من حد التنبيه ${a.alerts.failRate}%. أغلب الأعطال: انتهاء بيانات اعتماد SharePoint.`)}
        action={{ label: t('Show failed runs', 'عرض العمليات الفاشلة'), onSelect: () => setFilters({ state: ['failed', 'timed_out', 'stopped'] }) }} />}

      <Section title={t('Runs', 'عمليات التشغيل')} id="runs" count={a.runs.length}>
        <DataTable label={t('Runs', 'عمليات التشغيل')} locale={lang} columns={cols} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => r.id} paging="none"
          rowHref={(r) => `?run=${r.id}`} onNavigate={(href) => setOpen(new URLSearchParams(href.split('?')[1]).get('run'))} defaultSort={{ id: 'at', direction: 'desc' }}
          toolbar={<FilterBar label={t('Filter runs', 'تصفية العمليات')} locale={lang} value={filters} onValueChange={setFilters} count={rows.length} total={a.runs.length} noun={{ one: t('run', 'تشغيل'), other: t('runs', 'عمليات') }}
            filters={[
              { id: 'state', label: t('State', 'الحالة'), multiple: true, options: (Object.keys(w.run) as RunState[]).map((s) => ({ value: s, label: w.run[s][0] })) },
              { id: 'trigger', label: t('Started by', 'بدأه'), multiple: true, options: (['request', 'schedule', 'event', 'channel', 'api', 'agent'] as const).map((k) => ({ value: k, label: w.trigger[k] })) },
            ]} />} />
      </Section>

      <Section title={t('Feedback from decisions', 'ملاحظات من القرارات')} id="feedback" count={a.feedback.length}>
        <ul className="m-0 flex list-none flex-col p-0">
          {a.feedback.map((f) => (
            <ListRow key={f.id} locale={lang} title={<bdi dir="auto">{bi(f.text)}</bdi>}
              meta={[n.person(f.by), f.kind === 'correction' ? t('Correction', 'تصحيح') : t('Declined', 'رفض'), <RelativeTime key="t" date={f.at} locale={lang} tone="inherit" />]}
              trailing={f.added ? <StatusText tone="success">{t('In eval set', 'في مجموعة الاختبار')}</StatusText> : undefined}
              actions={!f.added && canEdit && <TextButton onClick={() => act(() => feedbackToCase(a.id, f.id), t('Added to the eval set.', 'أُضيفت إلى مجموعة الاختبار.'))}>{t('Add as eval case', 'إضافة كحالة اختبار')}</TextButton>} />
          ))}
        </ul>
      </Section>

      <Section title={t('Proposed by the agent', 'مقترحات الوكيل')} id="proposals" count={a.proposals.filter((p) => p.state === 'open').length}>
        <ul className="m-0 flex list-none flex-col p-0">
          {a.proposals.map((p) => (
            <ListRow key={p.id} locale={lang} title={bi(p.text)}
              meta={[p.kind === 'skill' ? t('Skill', 'مهارة') : t('Memory', 'ذاكرة'), <IdText key="r" value={p.from} locale={lang} />,
                p.state === 'open' ? <span key="e">{t('Expires', 'ينتهي')} <RelativeTime date={p.expiresAt} locale={lang} tone="inherit" tense="future" /></span> : <RelativeTime key="e" date={p.at} locale={lang} tone="inherit" />]}
              trailing={p.state === 'open' ? undefined : <StatusText tone={p.state === 'approved' ? 'success' : 'muted'}>{p.state === 'approved' ? t('Approved', 'معتمد') : p.state === 'rejected' ? t('Rejected', 'مرفوض') : t('Expired unused', 'انتهى دون استخدام')}</StatusText>}
              actions={p.state === 'open' && (canEdit || isOwner) && <span className="flex gap-s3">
                <TextButton onClick={() => act(() => decideProposal(a.id, p.id, true), t('Approved. It applies from the next draft.', 'اعتُمد ويُطبَّق من المسودة التالية.'))}>{t('Approve', 'اعتماد')}</TextButton>
                <TextButton tone="muted" onClick={() => act(() => decideProposal(a.id, p.id, false), t('Rejected.', 'رُفض.'))}>{t('Reject', 'رفض')}</TextButton>
              </span>} />
          ))}
        </ul>
      </Section>

      <Section title={t('Who uses it', 'من يستخدمه')} id="usage" count={a.usage.length}>
        <ul className="m-0 flex list-none flex-col p-0">
          {a.usage.map((u) => (
            <ListRow key={u.personId} locale={lang} title={n.person(u.personId)} meta={[t(`${u.runs} runs`, `${u.runs} تشغيل`)]}
              trailing={<span className="text-caption tabular-nums text-fg-secondary">{t(`${Math.round((u.accepted / u.runs) * 100)}% accepted`, `قُبل ${Math.round((u.accepted / u.runs) * 100)}%`)}</span>} />
          ))}
        </ul>
      </Section>

      {open && <RunSheet r={open} onClose={() => setOpen(null)} onRetry={() => act(() => retryRun(a.id, open.id), (x) => t(`Retry started as ${x.id}.`, `بدأت إعادة المحاولة باسم ${x.id}.`)).then((x) => x && setOpen(x.id))} />}
      <Dialog open={alerts} onOpenChange={setA} locale={lang} title={t('Alert the owner when', 'تنبيه المالك عندما')} confirmLabel={t('Save alerts', 'حفظ التنبيهات')}
        onConfirm={() => act(() => setAlerts(a.id, { failRate: fail, costPerRun: cost }), t('Alerts saved.', 'حُفظت التنبيهات.'))}>
        <div className="flex flex-col gap-s4">
          <Field label={t('Failure rate is above', 'نسبة الفشل أعلى من')} locale={lang}><NumberInput value={fail} onValueChange={(v) => setFail(v ?? 0)} min={1} max={100} unit="%" locale={lang} /></Field>
          <Field label={t('Cost per run is above', 'تكلفة التشغيل أعلى من')} locale={lang}><NumberInput value={cost} onValueChange={(v) => setCost(v ?? 0)} format="money" min={0} locale={lang} /></Field>
        </div>
      </Dialog>
    </>
  );
}

function RunSheet({ r, onClose, onRetry }: { r: BuildRun; onClose: () => void; onRetry: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const n = useNames();
  const { a } = useDraft();
  const bad = ['failed', 'timed_out', 'stopped'].includes(r.state);
  const run: Run = {
    id: r.id, title: bi(r.why), agent: { name: bi(a.name) }, startedBy: { name: r.by.startsWith('p_') ? n.person(r.by) : a.identity.name ?? t('Service identity', 'هوية الخدمة') }, startedAt: new Date(r.at), state: RUN_UI[r.state],
    stateText: r.reason ? bi(r.reason) : r.waitingOn ? bi(r.waitingOn) : undefined, cost: r.cost, budget: 5,
    steps: [
      { id: 's1', name: t('Read invoices in SAP', 'قراءة الفواتير في SAP'), state: 'done', tool: 'sap.invoice.read.v3', durationText: t('2 s', '2 ث') },
      { id: 's2', name: t('Match to orders and receipts', 'المطابقة بأوامر الشراء والاستلام'), state: bad ? 'failed' : r.state === 'completed' ? 'done' : 'current', model: 'claude-sonnet-5', statusText: bad && r.reason ? bi(r.reason) : undefined },
      { id: 's3', name: t('Prepare payment batch', 'تجهيز دفعة السداد'), state: r.state === 'completed' ? 'done' : r.state === 'waiting' ? 'waiting' : r.state === 'cancelled' ? 'skipped' : 'next', tool: 'sap.payment.prepare' },
    ],
  };
  const nodes: TraceNode[] = [
    { id: 't1', kind: 'tool', title: t('Read invoices in SAP', 'قراءة الفواتير في SAP'), state: 'done', durationMs: 2100, tool: 'sap.invoice.read.v3' },
    { id: 't2', kind: 'model', title: t('Match lines', 'مطابقة البنود'), state: bad ? 'failed' : 'done', durationMs: 31000, cost: r.cost * 0.8, model: 'claude-sonnet-5', error: bad && r.reason ? bi(r.reason) : undefined },
  ];
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} size="lg" locale={lang} title={r.id} meta={<>{w.trigger[r.trigger]} · {w.channel[r.channel]} · {t('version', 'الإصدار')} {r.version}</>}
      status={<StatusText tone={w.run[r.state][1]}>{w.run[r.state][0]}</StatusText>}
      footer={bad ? <Button variant="primary" onClick={onRetry}>{t('Retry run', 'إعادة التشغيل')}</Button> : undefined}>
      <div className="flex flex-col gap-s5">
        {r.retryOf && <p className="m-0 text-body-sm text-fg-secondary">{t('Retry of', 'إعادة لـ')} <IdText value={r.retryOf} locale={lang} /></p>}
        {r.dupes ? <p className="m-0 text-body-sm text-fg-secondary">{t(`The source sent this event ${r.dupes + 1} times. It ran once.`, `أرسل المصدر هذا الحدث ${r.dupes + 1} مرات، وعمل مرة واحدة.`)}</p> : null}
        {r.state === 'cancelled' && <p className="m-0 text-body-sm text-fg-secondary">{t('Its open decisions were withdrawn and the approvers were told.', 'سُحبت قراراته المفتوحة وأُبلغ المعتمدون.')}</p>}
        {r.version !== a.liveVersion && <p className="m-0 text-body-sm text-fg-secondary">{t(`Started on ${r.version} and finished on it after ${a.liveVersion} went live.`, `بدأ على ${r.version} واكتمل عليه بعد نشر ${a.liveVersion}.`)}</p>}
        <RunTimeline run={run} audience="owner" locale={lang} />
        <Trace nodes={nodes} title={t('Trace', 'التتبع')} runId={r.id} durationMs={r.durationS * 1000} locale={lang} headingLevel={3} />
      </div>
    </Sheet>
  );
}
