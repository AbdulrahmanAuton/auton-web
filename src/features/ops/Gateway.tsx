import { useState } from 'react';
import { useLocation } from 'react-router';
import {
  BarChart, DataTable, Dialog, EmptyState, FactsRow, Field, FilterBar, IdText, InlineAlert, Link, ListRow, Money, NumberInput, PageHeader, RelativeTime,
  StatusText, Tabs, TextButton, type DataTableColumn,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getGateway, setLimit } from './api';
import type { CallResult, Dependency, GatewayCall, LoopStop, RunLimit } from './types';
import { AgentName, PersonName, Section, forced, useAct, useNames, agentsAr, agentsEn } from './ui';

/** Internal dependency names by meaning; vendor and product names stay as they are. */
const DEP_AR: Record<string, string> = { 'Policy engine': 'محرك السياسات', 'Key store': 'مخزن المفاتيح', Ledger: 'سجل التدقيق', 'Exchange email': 'بريد Exchange', 'Directory sync (SCIM)': 'مزامنة الدليل (SCIM)', 'Tracing store': 'مخزن التتبع' };

type Tab = 'traffic' | 'limits' | 'health';

function useLimitWords() {
  const t = useT();
  const words: Record<RunLimit['id'], { label: string; unit: string; money?: boolean }> = {
    depth: { label: t('Link depth', 'عمق الربط'), unit: t('levels', 'مستويات') },
    branches: { label: t('Parallel branches', 'الفروع المتوازية'), unit: t('branches', 'فروع') },
    steps: { label: t('Steps per run', 'الخطوات لكل تشغيل'), unit: t('steps', 'خطوات') },
    rounds: { label: t('Loop rounds', 'جولات الحلقة'), unit: t('rounds', 'جولات') },
    time: { label: t('Run time', 'مدة التشغيل'), unit: t('min', 'دقيقة') },
    budget: { label: t('Budget per run', 'الميزانية لكل تشغيل'), unit: 'SAR', money: true },
  };
  return words;
}

function LimitDialog({ l, open, onOpenChange }: { l: RunLimit; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const act = useAct();
  const words = useLimitWords();
  const [v, setV] = useState<number | null>(l.value);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t(`Change ${words[l.id].label.toLowerCase()}`, `تغيير ${words[l.id].label}`)}
      description={t('Applies to runs that start after you save. Agents with a lower limit keep theirs.', 'يسري على عمليات التشغيل التي تبدأ بعد الحفظ، ويحتفظ الوكلاء ذوو الحد الأدنى بحدهم.')}
      confirmLabel={t('Save limit', 'حفظ الحد')} pendingLabel={t('Saving', 'جارٍ الحفظ')} confirmDisabled={!v || v === l.value}
      onConfirm={() => act(() => setLimit(l.id, v!), t('Limit saved.', 'حُفظ الحد.'))}>
      <Field label={words[l.id].label}>
        <NumberInput value={v} onValueChange={setV} min={1} format={words[l.id].money ? 'money' : undefined} unit={words[l.id].money ? undefined : words[l.id].unit} locale={lang} />
      </Field>
    </Dialog>
  );
}

export function GatewayPage({ tab = 'traffic' }: { tab?: Tab }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const { has } = useSession();
  const admin = has('admin');
  const words = useLimitWords();
  const failClosed = new URLSearchParams(useLocation().search).get('gateway') === 'failclosed';
  const q = useApi(['ops', 'gateway'], getGateway);
  const [edit, setEdit] = useState<RunLimit | null>(null);
  const [filters, setFilters] = useState<Record<string, string[]>>({});

  const result: Record<CallResult, [string, 'danger' | 'warning' | 'neutral' | 'success']> = {
    blocked: [t('Blocked', 'محظور'), 'danger'], refused: [t('Refused', 'مرفوض'), 'danger'], held: [t('Held', 'معلّق'), 'warning'],
    retried: [t('Retried', 'أُعيدت المحاولة'), 'neutral'], rerouted: [t('Rerouted in the Kingdom', 'حُوّل داخل المملكة'), 'neutral'], stored_ref: [t('Passed by reference', 'مُرّر بمرجع'), 'neutral'],
  };
  const depState = (d: Dependency) => d.state === 'ok' ? <StatusText tone="success">{t('Up', 'يعمل')}</StatusText>
    : <StatusText tone={d.state === 'down' ? 'danger' : 'warning'} detail={d.since ? <RelativeTime date={d.since} locale={lang} tone="inherit" /> : undefined}>{d.state === 'down' ? t('Down', 'متوقف') : t('Degraded', 'متراجع')}</StatusText>;
  const kind: Record<LoopStop['kind'], string> = { handoff: t('Handoff loop', 'حلقة تسليم'), repeat: t('Repeated step', 'خطوة متكررة'), limit: t('Limit reached', 'بلوغ الحد'), breaker: t('Failing linked agent', 'وكيل مرتبط متعطل') };

  return (
    <Shell title={t('Gateway', 'البوابة')} breadcrumbs={[{ label: t('Overview', 'نظرة عامة'), href: '/admin' }, { label: t('Gateway', 'البوابة') }]}>
      <Async q={q} what={{ en: 'gateway activity', ar: 'نشاط البوابة' }}>
        {(d) => {
          const calls = d.calls.filter((c) => !filters.result?.length || filters.result.includes(c.result));
          const callCols: DataTableColumn<GatewayCall>[] = [
            { id: 'at', header: t('Time', 'الوقت'), width: 110, sortValue: (c) => c.at, list: 'meta', cell: (c) => <RelativeTime date={c.at} locale={lang} tone="inherit" /> },
            { id: 'agent', header: t('Agent', 'الوكيل'), width: 180, sortValue: (c) => n.agent(c.agentId), list: 'meta', cell: (c) => <AgentName id={c.agentId} /> },
            { id: 'target', header: t('Call', 'الطلب'), width: 210, list: 'none', cell: (c) => <span className="flex flex-col"><bdi dir="ltr" className="truncate font-mono text-caption">{c.target}</bdi><span className="text-caption text-fg-tertiary">{c.kind === 'model' ? t('Model', 'نموذج') : c.kind === 'tool' ? t('Tool', 'أداة') : t('Agent', 'وكيل')}</span></span> },
            { id: 'reason', header: t('Reason', 'السبب'), width: 270, list: 'title', cell: (c) => <bdi dir="auto" className="line-clamp-2">{bi(c.reason)}</bdi> },
            { id: 'result', header: t('Result', 'النتيجة'), width: 190, sortValue: (c) => c.result, list: 'trailing', cell: (c) => <StatusText tone={result[c.result][1]}>{result[c.result][0]}</StatusText> },
            { id: 'run', header: t('Run', 'التشغيل'), width: 100, priority: 'low', list: 'none', cell: (c) => <IdText value={c.runId} copyable={false} locale={lang} /> },
          ];
          const loopCols: DataTableColumn<LoopStop>[] = [
            { id: 'at', header: t('Stopped', 'أُوقف'), width: 120, sortValue: (l) => l.at, list: 'meta', cell: (l) => <RelativeTime date={l.at} locale={lang} tone="inherit" /> },
            { id: 'kind', header: t('Why', 'السبب'), width: 170, sortValue: (l) => l.kind, list: 'trailing', cell: (l) => <StatusText tone={l.kind === 'limit' ? 'warning' : 'danger'}>{l.limit ? words[l.limit].label : kind[l.kind]}</StatusText> },
            { id: 'detail', header: t('What happened', 'ما حدث'), width: 360, list: 'title', cell: (l) => <span className="flex min-w-0 flex-col"><bdi dir="auto" className="line-clamp-2">{bi(l.detail)}</bdi><span className="flex flex-wrap gap-x-s3 text-caption text-fg-tertiary">{l.agentIds.map((a) => <span key={a}>{n.agent(a)}</span>)}</span></span> },
            { id: 'owner', header: t('Owner told', 'أُبلغ المالك'), width: 200, list: 'meta', cell: (l) => <span className="flex flex-col"><PersonName id={l.ownerId} />{!l.notified && <StatusText tone="warning">{t('Sending', 'جارٍ الإرسال')}</StatusText>}</span> },
            { id: 'run', header: t('Run', 'التشغيل'), width: 110, priority: 'low', list: 'none', cell: (l) => <Link href={`/runs/${l.runId}`}><IdText value={l.runId} copyable={false} locale={lang} /></Link> },
          ];
          const blockedDays = Array.from({ length: 14 }, (_, i) => ({ x: new Date(Date.now() - (13 - i) * 864e5), y: [12, 9, 14, 8, 6, 11, 31, 10, 7, 9, 13, 8, 12, 18][i], flag: i === 6 }));
          const held = d.calls.filter((c) => c.result === 'held').length;
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Gateway', 'البوابة')}
                facts={[
                  { label: t('State', 'الحالة'), value: failClosed ? <StatusText tone="danger">{t('Fail closed', 'مغلقة احترازيًا')}</StatusText> : <StatusText tone="success">{t('Enforcing', 'تُطبّق')}</StatusText> },
                  { label: t('Calls today', 'الطلبات اليوم'), value: '48,210', numeric: true },
                  { label: t('Blocked or refused today', 'محظورة أو مرفوضة اليوم'), value: d.calls.filter((c) => c.result === 'blocked' || c.result === 'refused').length, numeric: true },
                  { label: t('Held now', 'معلّقة الآن'), value: held, numeric: true },
                  { label: t('Keys', 'المفاتيح'), value: t('Injected per call', 'تُحقن لكل طلب') },
                ]} />
              {failClosed && <InlineAlert tone="danger" locale={lang} live="assertive" message={t('Policy engine unreachable. All agent calls held. Nothing leaves the sandbox until it returns.', 'محرك السياسات غير متاح، وكل طلبات الوكلاء معلّقة. لا يخرج شيء من البيئة المعزولة حتى يعود.')} action={{ label: t('Open health', 'فتح الحالة'), href: '/admin/gateway/health' }} />}
              <Tabs as="nav" label={t('Gateway views', 'عروض البوابة')} value={tab} items={[
                { value: 'traffic', label: t('Traffic', 'الحركة'), href: '/admin/gateway' },
                { value: 'limits', label: t('Limits and loops', 'الحدود والحلقات'), href: '/admin/gateway/limits', count: d.loops.length },
                { value: 'health', label: t('Health', 'الحالة'), href: '/admin/gateway/health', count: d.deps.filter((x) => x.state !== 'ok').length },
              ]} />

              {tab === 'traffic' && (
                <div className="flex flex-col gap-s7">
                  <BarChart className="w-full" label={t('Blocked and refused calls per day', 'الطلبات المحظورة والمرفوضة يوميًا')} unit={t('calls', 'طلبات')} accent="agent" highlight="latest" size="sm" locale={lang} data={blockedDays}
                    hero={false} updatedAt={new Date(Date.now() - 2 * 60e3)} />
                  <DataTable label={t('Calls stopped or changed by the gateway', 'الطلبات التي أوقفتها البوابة أو غيّرتها')} locale={lang} columns={callCols} rows={forced('empty') ? [] : calls} getRowId={(c) => c.id} rowLabel={(c) => c.target} paging="none"
                    toolbar={<FilterBar label={t('Filter calls', 'تصفية الطلبات')} locale={lang} count={calls.length} total={d.calls.length} noun={{ one: t('call', 'طلب'), other: t('calls', 'طلبات') }}
                      filters={[{ id: 'result', label: t('Result', 'النتيجة'), multiple: true, options: (Object.keys(result) as CallResult[]).map((r) => ({ value: r, label: result[r][0] })) }]} value={filters} onValueChange={setFilters} />}
                    empty={<EmptyState kind="none-today" locale={lang} title={t('No blocked or held calls today', 'لا طلبات محظورة أو معلّقة اليوم')} />} />
                  <Section title={t('Rules at the gateway', 'قواعد البوابة')} id="rules">
                    <FactsRow layout="stack" facts={[
                      { label: t('Residency', 'إقامة البيانات'), value: t('Routes stay in the Kingdom. No fallback across a border.', 'تبقى المسارات داخل المملكة، ولا تحويل عبر الحدود.') },
                      { label: t('Provider failure', 'تعطل المزوّد'), value: t('Retry with backoff, then the next route in the Kingdom, then hold the run until a route returns or the run time limit.', 'إعادة المحاولة بفواصل متزايدة، ثم المسار التالي داخل المملكة، ثم تعليق التشغيل حتى يعود مسار أو تنقضي مدة التشغيل.') },
                      { label: t('Tools', 'الأدوات'), value: <>{t('Pinned versions only.', 'الإصدارات المثبّتة فقط.')} <Link href="/admin/tools">{t('Tools', 'الأدوات')}</Link></> },
                      { label: t('Size limit', 'حد الحجم'), value: t(`${d.sizeLimitMb} MB per tool input or output. Larger outputs are stored outside the context and passed by reference.`, `${d.sizeLimitMb} ميغابايت لكل مدخل أو مخرج أداة، وتُخزَّن المخرجات الأكبر خارج السياق وتُمرَّر بمرجع.`) },
                      { label: t('Quota reached', 'بلوغ الحصة'), value: t('New runs refused with the reason. Runs in progress hold at their next call and keep completed steps.', 'تُرفض عمليات التشغيل الجديدة مع السبب، وتُعلَّق الجارية عند طلبها التالي مع حفظ خطواتها المكتملة.') },
                      { label: t('Policy or key store down', 'تعطل السياسات أو المفاتيح'), value: t('Fail closed: no call leaves the sandbox.', 'إغلاق احترازي: لا يخرج أي طلب من البيئة المعزولة.') },
                    ]} />
                  </Section>
                </div>
              )}

              {tab === 'limits' && (
                <div className="flex flex-col gap-s7">
                  <Section first title={t('Run limits', 'حدود التشغيل')} id="limits">
                    <ul className="m-0 flex list-none flex-col p-0">
                      {d.limits.map((l) => <ListRow key={l.id} locale={lang} title={words[l.id].label}
                        meta={[l.hits7d === 1 ? t('Reached once in 7 days', 'بُلغ مرة واحدة خلال 7 أيام') : l.hits7d ? t(`Reached ${l.hits7d} times in 7 days`, `بُلغ ${l.hits7d} مرات خلال 7 أيام`) : t('Not reached in 7 days', 'لم يُبلغ خلال 7 أيام')]}
                        trailing={<span className="text-label tabular-nums text-fg-primary">{words[l.id].money ? <Money amount={l.value} locale={lang} /> : `${l.value} ${words[l.id].unit}`}</span>}
                        actions={admin ? <TextButton tone="muted" onClick={() => setEdit(l)}>{t('Change', 'تغيير')}</TextButton> : undefined} />)}
                    </ul>
                    <p className="m-0 text-body-sm text-fg-secondary">{t('Retries, fallbacks and failed calls count toward these. All branches of a run share one budget.', 'تُحتسب المحاولات المعادة والتحويلات والطلبات الفاشلة ضمنها، وتتشارك فروع التشغيل الواحد ميزانية واحدة.')}</p>
                  </Section>
                  <Section title={t('Runs stopped by limits and loop detection', 'عمليات أوقفتها الحدود وكشف الحلقات')} id="loops" count={d.loops.length}>
                    <DataTable label={t('Stopped runs', 'عمليات التشغيل الموقوفة')} locale={lang} columns={loopCols} rows={d.loops} getRowId={(l) => l.id} rowLabel={(l) => l.runId} paging="none" defaultSort={{ id: 'at', direction: 'desc' }}
                      empty={<EmptyState kind="none-today" locale={lang} title={t('No runs stopped in the last 7 days', 'لم تتوقف عمليات تشغيل خلال آخر 7 أيام')} />} />
                  </Section>
                  <Section title={t('Composites refused at publish', 'مركّبات رُفض نشرها')} id="rejects" count={d.rejects.length}>
                    <ul className="m-0 flex list-none flex-col p-0">{d.rejects.map((r) => <ListRow key={r.id} locale={lang} href={`/admin/agents/${r.agentId}`} title={<AgentName id={r.agentId} />} meta={[bi(r.reason), n.person(r.by)]} trailing={<RelativeTime date={r.at} locale={lang} />} />)}</ul>
                  </Section>
                </div>
              )}

              {tab === 'health' && (
                <div className="flex flex-col gap-s7">
                  <Section first title={t('Dependencies', 'التبعيات')} id="deps">
                    <ul className="m-0 flex list-none flex-col p-0">
                      {[...d.deps].sort((a, b) => ['down', 'degraded', 'ok'].indexOf(a.state) - ['down', 'degraded', 'ok'].indexOf(b.state)).map((x) => (
                        <ListRow key={x.id} locale={lang} title={<bdi dir="auto">{lang === 'ar' ? DEP_AR[x.name] ?? x.name : x.name}</bdi>}
                          meta={[x.note ? bi(x.note) : undefined, x.agents || x.runs ? t(`${agentsEn(x.agents)}, ${x.runs} runs affected`, `تأثر ${agentsAr(x.agents)} و${x.runs} عملية تشغيل`) : undefined].filter(Boolean)}
                          trailing={depState(x)} href={x.kind === 'connector' ? `/admin/connections/${x.id === 'dp_sn' ? 'c_sn' : 'c_mail'}` : x.kind === 'model' ? '/admin/tools/models' : undefined} />
                      ))}
                    </ul>
                  </Section>
                  <Section title={t('Observability', 'المراقبة')} id="obs">
                    <FactsRow layout="stack" facts={[
                      { label: t('Tracing', 'التتبع'), value: t('Every run traced with its steps, latency and cost. While the store is slow, traces are buffered and runs continue.', 'يُتتبَّع كل تشغيل بخطواته وزمنه وتكلفته. حين يتباطأ المخزن تُحفظ التتبعات مؤقتًا ويستمر التشغيل.') },
                      { label: t('Sent to Auton', 'يُرسل إلى Auton'), value: t('Content-free metrics only: counts, latency, cost, errors.', 'مقاييس بلا محتوى فقط: أعداد وزمن وتكلفة وأخطاء.') },
                      { label: t('Ledger', 'السجل'), value: t('Accepting writes. 0 runs waiting for the ledger.', 'يقبل الكتابة، ولا تشغيل ينتظر السجل.') },
                    ]} />
                  </Section>
                </div>
              )}
              {edit && <LimitDialog l={edit} open onOpenChange={(o) => !o && setEdit(null)} />}
            </div>
          );
        }}
      </Async>
    </Shell>
  );
}
