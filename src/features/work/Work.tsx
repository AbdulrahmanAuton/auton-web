import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ActivityIndicator, AgentChat, AgentRuns, Avatar, Button, Dialog, IdText, InlineAlert, Link, ListRow, Message, Money, PageHeader, ProgressMeter,
  RelativeTime, RunTimeline, SecureInput, SegmentedControl, StatusText, Tabs, TabsPanel, TextButton, ToolCall, useToast, type MessageListItem,
} from '@auton/ui';
import { agent as agentById } from '../../api/fixtures/agents';
import { forcedState } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { connectRun, getRun, keepPartial, listRuns, retryRun, stopRun, undoRunAction } from './api';
import { isActive, Page, useMe, useNames, useRefresh, useRunState } from './shared';
import type { WorkRun } from './types';

/** M6: runs the person started, with step, next step and cost so far. */
export function WorkScreen() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const names = useNames();
  const runState = useRunState();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') ?? 'active';
  const q = useApi(['runs', me], () => listRuns(me));
  return (
    <Page title={t('Work in progress', 'الأعمال الجارية')} width="wide">
      <PageHeader title={t('Work in progress', 'الأعمال الجارية')} actions={<Button variant="primary" onClick={() => nav('/ask')}>{t('Ask an agent', 'اطلب من وكيل')}</Button>} />
      <div className="mt-s6 flex flex-col gap-s4">
        <SegmentedControl label={t('Runs', 'عمليات التشغيل')} value={view} onValueChange={(v) => setParams(v === 'active' ? {} : { view: v }, { replace: true })}
          options={[{ value: 'active', label: t('In progress', 'قيد التنفيذ'), count: q.data?.filter(isActive).length }, { value: 'ended', label: t('Ended', 'منتهية') }]} />
        {forcedState() === 'partial' && <InlineAlert tone="warning" locale={lang} message={t('Runs from ZATCA e-invoice check could not load. Last updated 10:42.', 'تعذّر تحميل عمليات فحص الفوترة الإلكترونية. آخر تحديث 10:42.')} action={{ label: t('Retry', 'إعادة المحاولة'), onSelect: () => q.refetch() }} />}
        <Async q={q} what={{ en: 'runs', ar: 'عمليات التشغيل' }} isEmpty={(d) => d.filter((r) => (view === 'active' ? isActive(r) : !isActive(r))).length === 0}
          empty={{ kind: view === 'active' ? 'none-today' : 'first-use', title: view === 'active' ? t('No runs in progress', 'لا توجد عمليات قيد التشغيل') : t('No ended runs yet', 'لا عمليات منتهية بعد'), action: { label: t('Ask an agent', 'اطلب من وكيل'), onSelect: () => nav('/ask'), variant: 'secondary' } }}>
          {(runs) => (
            <ul className="m-0 flex list-none flex-col gap-s1 p-0">
              {runs.filter((r) => (view === 'active' ? isActive(r) : !isActive(r))).map((r) => {
                const s = runState(r);
                const meta = [
                  names.agent(r.agentId),
                  r.state === 'running' && r.activity ? <ActivityIndicator key="a" size="sm" activity={r.activity} label={r.current ? bi(r.current) : undefined} live={false} locale={lang} />
                    : r.waitingOn ? <span key="w">{bi(r.waitingOn.text)}, <RelativeTime date={r.waitingOn.since} locale={lang} tone="inherit" /></span>
                      : r.current ? t(`Now: ${bi(r.current)}`, `الآن: ${bi(r.current)}`) : <RelativeTime key="t" date={r.endedAt ?? r.startedAt} locale={lang} tone="inherit" />,
                  ...(r.next && isActive(r) ? [t(`Next: ${bi(r.next)}`, `التالي: ${bi(r.next)}`)] : []),
                ];
                return (
                  <ListRow key={r.id} locale={lang} href={`/work/${r.id}`}
                    leading={<Avatar kind="agent" agentId={r.agentId} name={names.agent(r.agentId)} busy={r.state === 'running'} decorative />}
                    title={bi(r.title)} meta={meta}
                    trailing={<span className="flex flex-col items-end gap-s1 max-[719px]:items-start"><StatusText tone={s.tone} pulse={s.pulse}>{r.stateText && isActive(r) ? runStateShort(r, t) : s.label}</StatusText><span className="text-caption text-fg-secondary tabular-nums"><Money amount={r.cost} locale={lang} /></span></span>}
                  />
                );
              })}
            </ul>
          )}
        </Async>
      </div>
    </Page>
  );
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const runStateShort = (r: WorkRun, t: (en: string, ar: string) => string) => (r.state === 'queued' ? t('Queued', 'في الانتظار') : t('In progress', 'قيد التنفيذ'));

/** M6 run page: timeline, waiting and paused states, stop, failure and recovery, result stamp. S9, S14. */
export function RunScreen() {
  const { id = '' } = useParams();
  const t = useT();
  const q = useApi(['run', id], () => getRun(id));
  return (
    <Page title={t('Run', 'تشغيل')} breadcrumbs={[{ label: t('Work in progress', 'الأعمال الجارية'), href: '/work' }, { label: t('Run', 'تشغيل') }]} width="reading">
      <Async q={q} what={{ en: 'this run', ar: 'هذا التشغيل' }}>{(d) => <RunBody run={d.run} retry={d.retry} original={d.original} />}</Async>
    </Page>
  );
}

function RunBody({ run, retry, original }: { run: WorkRun; retry?: WorkRun; original?: WorkRun }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const names = useNames();
  const nav = useNavigate();
  const toast = useToast();
  const refresh = useRefresh();
  const [stopOpen, setStopOpen] = useState(false);
  const [tab, setTab] = useState('details');
  const [kept, setKept] = useState(false);
  const [signin, setSignin] = useState<'idle' | 'submitting'>('idle');
  const reload = () => refresh('run', 'runs');
  const ag = agentById(run.agentId);
  const owner = names.person(ag?.ownerId);
  const active = isActive(run);
  const mine = run.startedBy === me || ag?.ownerId === me;

  const actions = (() => {
    if (active && mine) return <Button variant="secondary" data-stop-run onClick={() => setStopOpen(true)}>{t('Stop', 'إيقاف')}</Button>;
    if (run.failure && run.failure.retryHelps && !retry) return <>
      <Button variant="primary" onClick={async () => { const n = await retryRun(run.id); await reload(); toast.show({ tone: 'success', message: t('Retry started as a new run.', 'بدأت إعادة المحاولة كتشغيل جديد.') }); nav(`/work/${n.id}`); }}>{t('Retry', 'إعادة المحاولة')}</Button>
      <TextButton tone="muted" onClick={() => toast.show({ message: t(`Message sent to ${owner} with the run link.`, `أُرسلت رسالة إلى ${owner} مع رابط التشغيل.`) })}>{t('Ask the owner', 'اسأل المالك')}</TextButton>
    </>;
    if (run.failure) return <Button variant="primary" onClick={() => toast.show({ message: t(`Message sent to ${owner} with the run link.`, `أُرسلت رسالة إلى ${owner} مع رابط التشغيل.`) })}>{t('Ask the owner', 'اسأل المالك')}</Button>;
    return undefined;
  })();

  const footer = (
    <div className="flex flex-col gap-s5">
      {run.failure && (
        <section className="flex flex-col gap-s1">
          <p className="m-0 text-body text-fg-primary">{bi(run.failure.where)}</p>
          <p className="m-0 text-body-sm text-fg-secondary">{bi(run.failure.means)}</p>
          {run.failure.label && <StatusText tone="danger">{bi(run.failure.label)}</StatusText>}
          {!run.failure.retryHelps && <p className="m-0 text-caption text-fg-secondary">{t('Retrying would stop at the same limit. Ask the owner to raise it or split the work.', 'ستتوقف إعادة المحاولة عند الحد نفسه. اطلب من المالك رفعه أو قسّم العمل.')}</p>}
        </section>
      )}
      {run.actions && (
        <section aria-labelledby="done-h" className="flex flex-col gap-s2">
          <h2 id="done-h" className="m-0 font-display text-heading">{t('Already done', 'ما تم تنفيذه')}</h2>
          <ul className="m-0 flex list-none flex-col p-0">
            {run.actions.map((a) => (
              <ListRow key={a.id} density="compact" locale={lang} title={bi(a.text)}
                trailing={<StatusText tone={a.state === 'cannot-undo' ? 'warning' : a.state === 'undone' ? 'muted' : 'neutral'}>{a.state === 'done' ? t('Done', 'تم') : a.state === 'undone' ? t('Undone', 'تم التراجع') : a.state === 'cannot-undo' ? t("Can't be undone", 'لا يمكن التراجع') : t('Unknown', 'غير معروف')}</StatusText>}
                actions={a.undoable ? <TextButton onClick={async () => { await undoRunAction(run.id, a.id); await reload(); toast.show({ message: t('Action undone.', 'تم التراجع عن الإجراء.') }); }}>{t('Undo', 'تراجع')}</TextButton> : undefined}
              />
            ))}
          </ul>
          {!!run.withdrawnDecisions && <p className="m-0 text-caption text-fg-secondary">{t('1 waiting decision was withdrawn. No new actions started.', 'سُحب قرار واحد كان بالانتظار، ولم تبدأ أي إجراءات جديدة.')}</p>}
        </section>
      )}
      {run.partial && (
        <section aria-labelledby="partial-h" className="flex flex-col gap-s2">
          <h2 id="partial-h" className="m-0 font-display text-heading">{t('Partial result', 'نتيجة جزئية')}</h2>
          <p className="m-0 text-body-sm">{bi(run.partial)}</p>
          {kept ? <StatusText tone="success">{t('Kept in your files', 'حُفظت في ملفاتك')}</StatusText>
            : <TextButton className="self-start" onClick={async () => { await keepPartial(run.id); setKept(true); }}>{t('Keep partial result', 'احتفظ بالنتيجة الجزئية')}</TextButton>}
        </section>
      )}
      {run.output && (
        <section aria-labelledby="out-h" className="flex flex-col gap-s2">
          <h2 id="out-h" className="m-0 font-display text-heading">{t('Result', 'النتيجة')}</h2>
          <p className="m-0 text-body">{bi(run.output)}</p>
        </section>
      )}
    </div>
  );

  const chat: MessageListItem[] = [
    { id: 'u1', date: run.startedAt, content: <Message author={{ kind: 'person', name: names.person(run.startedBy), you: run.startedBy === me }} time={run.startedAt} locale={lang}><p className="m-0" dir="auto">{bi(run.title)}</p></Message> },
    {
      id: 'a1', date: run.startedAt, content: (
        <Message author={{ kind: 'agent', name: names.agent(run.agentId) }} time={run.startedAt} run={{ id: run.id, href: `/work/${run.id}` }} locale={lang}
          details={<>{run.steps.slice(0, 3).map((s) => <ToolCall key={s.id} audience="requester" title={bi(s.name)} kind={/post|send|write|ترحيل/i.test(s.name.en) ? 'write' : 'read'} state={s.state === 'done' ? 'done' : s.state === 'failed' ? 'failed' : s.state === 'current' ? 'running' : s.state === 'waiting' ? 'waiting' : 'queued'} locale={lang} />)}
            {run.guardrail && <ToolCall audience="requester" title={t('Check output with guardrails', 'فحص الناتج بالضوابط')} kind="action" state="done" error={bi(run.guardrail.text)} locale={lang} />}</>}
        >
          <p className="m-0">{run.current ? bi(run.current) : run.output ? bi(run.output) : run.failure ? bi(run.failure.where) : t('Working on it.', 'أعمل على ذلك.')}</p>
        </Message>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-s6">
      {run.waitingOn?.kind === 'approval' && (
        <InlineAlert tone="warning" locale={lang} message={<>{bi(run.waitingOn.text)}, {t('since', 'منذ')} <RelativeTime date={run.waitingOn.since} locale={lang} tone="inherit" /></>} />
      )}
      {run.waitingOn?.kind === 'connector' && (
        <SecureInput kind="signin" connector={run.waitingOn.connector ?? 'SAP'} reason={t('The run posts journal entries with your access.', 'يرحّل التشغيل القيود بصلاحياتك.')} status={signin} locale={lang}
          onSignIn={async () => { setSignin('submitting'); await connectRun(run.id); await reload(); setSignin('idle'); toast.show({ tone: 'success', message: t('Signed in. The run continues.', 'تم تسجيل الدخول، ويستمر التشغيل.') }); }} />
      )}
      {run.pausedBy && (
        <InlineAlert tone="warning" locale={lang} message={bi(run.pausedBy.text)}
          action={{ label: bi(run.pausedBy.next), onSelect: () => toast.show({ tone: 'success', message: t('Access request sent to Sara Alotaibi.', 'أُرسل طلب الوصول إلى سارة العتيبي.') }) }} />
      )}
      {original && <p className="m-0 text-body-sm text-fg-secondary">{t('Retry of', 'إعادة محاولة للتشغيل')} <Link href={`/work/${original.id}`}>{original.id}</Link>. {t('The original stays final.', 'يبقى التشغيل الأصلي منتهيًا.')}</p>}
      {retry && <p className="m-0 text-body-sm text-fg-secondary">{t('Retried as', 'أُعيدت محاولته في')} <Link href={`/work/${retry.id}`}>{retry.id}</Link></p>}

      <RunTimeline
        run={{
          id: run.id, title: bi(run.title), agent: { name: names.agent(run.agentId) }, startedBy: { name: names.person(run.startedBy) }, startedAt: run.startedAt,
          state: run.state, stateText: run.stateText ? bi(run.stateText) : undefined, cost: run.cost, budget: run.budget, stamp: run.stamp ? bi(run.stamp) : undefined,
          steps: run.steps.map((s) => ({ id: s.id, name: bi(s.name), state: s.state, tool: s.tool, durationText: s.durationText ? bi(s.durationText) : undefined, cost: s.cost, statusText: s.statusText ? bi(s.statusText) : undefined })),
        }}
        audience="requester" live={run.state === 'running'} actions={actions} footer={footer} locale={lang}
      />

      {run.progress && (
        <ProgressMeter label={t(`${cap(bi(run.progress.noun))} matched`, `${bi(run.progress.noun)} مطابقة`)} total={run.progress.total} live locale={lang}
          parts={[{ key: 'done', label: t('Matched', 'مطابقة'), count: run.progress.done, tone: 'success' }, { key: 'failed', label: t('Exceptions', 'استثناءات'), count: run.progress.failed ?? 0, tone: 'warning' }]} />
      )}

      {run.branches && (
        <AgentRuns locale={lang} runs={run.branches.map((b) => ({ id: b.id, name: bi(b.name), status: b.status, step: b.step ? bi(b.step) : undefined, startedAt: b.startedMinsAgo != null ? Date.now() - b.startedMinsAgo * 60e3 : undefined, endedAt: b.endedMinsAgo != null ? Date.now() - b.endedMinsAgo * 60e3 : undefined }))} />
      )}

      <div className="flex flex-col">
        <Tabs label={t('Run sections', 'أقسام التشغيل')} value={tab} onValueChange={setTab} items={[{ value: 'details', label: t('Details', 'التفاصيل') }, { value: 'conversation', label: t('Conversation', 'المحادثة') }]}>
          <TabsPanel value="details" className="pt-s5">
            <dl className="m-0 grid grid-cols-[max-content_1fr] items-baseline gap-x-s5 gap-y-s3 text-body-sm max-[719px]:grid-cols-1 max-[719px]:gap-y-s1 max-[719px]:[&>dt:not(:first-child)]:mt-s3">
              <dt className="text-fg-tertiary">{t('Run', 'التشغيل')}</dt><dd className="m-0"><IdText value={run.id} copyable locale={lang} /></dd>
              <dt className="text-fg-tertiary">{t('Why it started', 'سبب البدء')}</dt><dd className="m-0">{bi(run.trigger)}</dd>
              <dt className="text-fg-tertiary">{t('Version', 'الإصدار')}</dt><dd className="m-0">{run.version}{ag && ag.version !== run.version && active ? t(`. Finishes on this version; new runs use ${ag.version}.`, `. يكتمل على هذا الإصدار، وتستخدم التشغيلات الجديدة ${ag.version}.`) : ''}</dd>
              <dt className="text-fg-tertiary">{t('Owner', 'المالك')}</dt><dd className="m-0">{owner}</dd>
              <dt className="text-fg-tertiary">{t('Runs with', 'يعمل بصلاحية')}</dt><dd className="m-0">{names.person(run.startedBy)}</dd>
              <dt className="text-fg-tertiary">{t('Cost', 'التكلفة')}</dt><dd className="m-0 tabular-nums"><Money amount={run.cost} locale={lang} /> {t('of', 'من')} <Money amount={run.budget} locale={lang} /></dd>
              {run.sandbox && <><dt className="text-fg-tertiary">{t('Sandbox', 'البيئة المعزولة')}</dt><dd className="m-0">{bi(run.sandbox.caps)}{run.sandbox.ended ? ` ${bi(run.sandbox.ended)}` : ''}</dd></>}
              {run.guardrail && <><dt className="text-fg-tertiary">{t('Guardrails', 'الضوابط')}</dt><dd className="m-0">{bi(run.guardrail.text)}{run.guardrail.masked && <span className="block text-fg-secondary" dir="auto">{bi(run.guardrail.masked)}</span>}</dd></>}
              {run.dedupe && <><dt className="text-fg-tertiary">{t('Events', 'الأحداث')}</dt><dd className="m-0">{bi(run.dedupe)}</dd></>}
            </dl>
          </TabsPanel>
          <TabsPanel value="conversation" className="pt-s5">
            <AgentChat className="h-[560px]" agent={{ name: names.agent(run.agentId), owner, status: <StatusText>{t('Published', 'منشور')}</StatusText>, href: run.agentId === 'a_invoice' ? `/agents/${run.agentId}` : undefined }}
              items={chat} state={active ? 'ready' : 'ready'} onSend={() => {}} locale={lang} />
          </TabsPanel>
        </Tabs>
      </div>

      <Dialog
        open={stopOpen} onOpenChange={setStopOpen} tone="danger" locale={lang}
        title={t('Stop this run?', 'إيقاف هذا التشغيل؟')}
        description={run.decisionId ? t('No new actions start. Linked agents are cancelled and 1 waiting decision is withdrawn.', 'لن تبدأ إجراءات جديدة، وستُلغى الوكلاء المرتبطة ويُسحب قرار واحد بالانتظار.') : t('No new actions start. What it already did is listed after it stops, with undo where possible.', 'لن تبدأ إجراءات جديدة، وتظهر بعد الإيقاف الإجراءات المنفذة مع التراجع حيث أمكن.')}
        confirmLabel={t('Stop run', 'إيقاف التشغيل')} cancelLabel={t('Keep running', 'متابعة التشغيل')}
        onConfirm={async () => { await stopRun(run.id); await reload(); toast.show({ message: t('Run stopped.', 'أُوقف التشغيل.') }); }}
      >
        <ul className="m-0 flex list-none flex-col p-0">
          {run.steps.filter((s) => s.state === 'done').map((s) => <ListRow key={s.id} density="compact" title={bi(s.name)} trailing={<StatusText>{t('Done', 'تم')}</StatusText>} locale={lang} />)}
        </ul>
      </Dialog>
    </div>
  );
}
