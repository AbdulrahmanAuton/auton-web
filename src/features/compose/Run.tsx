import { useState } from 'react';
import { useParams } from 'react-router';
import {
  AgentRuns, Button, CodeBlock, DataTable, Dialog, Field, IdText, InlineAlert, LedgerTimeline, Link, ListRow, Money, NumberInput, PageHeader, ProgressMeter,
  RelativeTime, RunTimeline, SegmentedControl, StatusText, Textarea, TextButton, Trace, WorkflowCanvas,
  type AgentRun, type DataTableColumn, type LedgerEntry, type RunStep, type TraceNode, type WorkflowRunOverlay,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { agent } from '../../api/fixtures/agents';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getRun, runAction, type RunAct } from './api';
import type { MultiRun, RunNode, Workflow } from './types';
import { AgentName, Facts, HandoffCard, Section, useAct, useNames } from './ui';
import { usePhone } from './Composite';
import { useCanvasGraph } from './canvas';

const flat = (nodes: RunNode[], out: RunNode[] = []) => { nodes.forEach((x) => { out.push(x); if (x.children) flat(x.children, out); }); return out; };
const mins = (ms?: number) => (ms == null ? undefined : ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60000)} min`);

const CANVAS: Record<RunNode['state'], WorkflowRunOverlay[string]['state']> = {
  done: 'done', current: 'running', next: 'pending', waiting: 'waiting', failed: 'failed', unknown: 'waiting', undoing: 'running', skipped: 'skipped',
};
const TRACE: Record<RunNode['state'], NonNullable<TraceNode['state']>> = {
  done: 'done', current: 'running', next: 'queued', waiting: 'waiting', failed: 'failed', unknown: 'unknown', undoing: 'running', skipped: 'skipped',
};
const AGENT_RUN: Record<RunNode['state'], AgentRun['status']> = {
  done: 'done', current: 'running', next: 'queued', waiting: 'running', failed: 'failed', unknown: 'running', undoing: 'running', skipped: 'stopped',
};

function RunGraph({ wf, run }: { wf: Workflow; run: MultiRun }) {
  const lang = useLang();
  const bi = useBi();
  const phone = usePhone();
  const graph = useCanvasGraph(wf);
  const overlay: WorkflowRunOverlay = {};
  flat(run.nodes).forEach((x) => { overlay[x.id] = { state: CANVAS[x.state], label: x.status ? bi(x.status) : undefined }; });
  return <WorkflowCanvas key={`${lang}-${phone}`} title={bi(wf.name)} locale={lang} defaultGraph={graph} mode="run" run={overlay} defaultView={phone ? 'list' : 'canvas'} height={phone ? 'auto' : 420} />;
}

function SkipDialog({ run, onClose }: { run: MultiRun; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  const [reason, setReason] = useState('');
  const f = run.failure!;
  const branch = flat(run.nodes).find((x) => x.id === f.branchId)!;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} locale={lang} title={t(`Skip ${bi(branch.name)}?`, `تخطي ${bi(branch.name)}؟`)}
      description={t(`The run continues without its result once ${n.person(f.skipNeedsApproval)} approves. Downstream steps see it as skipped.`, `يستمر التشغيل دون نتيجته بعد موافقة ${n.person(f.skipNeedsApproval)}، وتراه الخطوات التالية متخطّى.`)}
      confirmLabel={t('Ask to skip', 'طلب التخطي')} pendingLabel={t('Sending', 'جارٍ الإرسال')} confirmDisabled={!reason.trim()}
      onConfirm={async () => { await act(() => runAction(run.id, { kind: 'skip_branch', nodeId: f.branchId, approverId: f.skipNeedsApproval!, reason }), t(`Sent to ${n.person(f.skipNeedsApproval)}.`, `أُرسل إلى ${n.person(f.skipNeedsApproval)}.`)); onClose(); }}>
      <Field label={t('Reason', 'السبب')}><Textarea autoGrow value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Dialog>
  );
}

function StopDialog({ run, onClose }: { run: MultiRun; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const act = useAct();
  const [reason, setReason] = useState('');
  const open = flat(run.nodes).filter((x) => x.agentId && x.agentId !== run.agentId && (x.state === 'current' || x.state === 'waiting')).length;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} tone="danger" locale={lang} title={t('Stop this run?', 'إيقاف هذا التشغيل؟')}
      description={open ? t(`${open} linked calls are cancelled too. Results that arrive later are discarded. Done steps stay done.`, `تُلغى أيضًا ${open} طلبات مرتبطة، وتُهمل النتائج المتأخرة، وتبقى الخطوات المنجزة كما هي.`) : t('Done steps stay done.', 'تبقى الخطوات المنجزة كما هي.')}
      confirmLabel={t('Stop run', 'إيقاف التشغيل')} pendingLabel={t('Stopping', 'جارٍ الإيقاف')} confirmDisabled={!reason.trim()}
      onConfirm={async () => { await act(() => runAction(run.id, { kind: 'stop', reason }), t('Run stopped.', 'أُوقف التشغيل.')); onClose(); }}>
      <Field label={t('Reason', 'السبب')}><Textarea autoGrow value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Dialog>
  );
}

function ExtendDialog({ run, onClose }: { run: MultiRun; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const act = useAct();
  const [amount, setAmount] = useState<number | null>(10);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} locale={lang} title={t('Extend the budget for this run', 'تمديد ميزانية هذا التشغيل')}
      confirmLabel={t('Extend', 'تمديد')} pendingLabel={t('Extending', 'جارٍ التمديد')} confirmDisabled={!amount}
      onConfirm={async () => { await act(() => runAction(run.id, { kind: 'extend', amount: amount! }), t('Budget extended.', 'مُدّدت الميزانية.')); onClose(); }}>
      <Field label={t('Add', 'إضافة')} hint={t('Up to SAR 20.00 within your scope.', 'حتى 20.00 ريال ضمن نطاقك.')}>
        <NumberInput value={amount} onValueChange={setAmount} min={1} max={20} format="money" decimals={2} unit="SAR" locale={lang} />
      </Field>
    </Dialog>
  );
}

function CompensateDialog({ run, onClose }: { run: MultiRun; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const act = useAct();
  const undoable = run.done.filter((d) => d.state === 'done');
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} tone="danger" locale={lang} title={t('Undo what this run did?', 'التراجع عمّا نفّذه هذا التشغيل؟')}
      description={t('Undo steps run in reverse order, then the run stops.', 'تُنفَّذ خطوات التراجع بترتيب عكسي، ثم يتوقف التشغيل.')}
      confirmLabel={t('Undo and stop', 'التراجع والإيقاف')} pendingLabel={t('Undoing', 'جارٍ التراجع')}
      onConfirm={async () => { await act(() => runAction(run.id, { kind: 'compensate' }), t('Undone in reverse order.', 'نُفّذ التراجع بترتيب عكسي.')); onClose(); }}>
      <ol className="m-0 flex list-decimal flex-col gap-s2 ps-s5 text-body-sm text-fg-primary">
        {[...undoable].reverse().map((d) => <li key={d.id}>{bi(d.text)}</li>)}
      </ol>
      {run.done.some((d) => d.state === 'cannot_undo' || d.state === 'unknown') && <p className="m-0 mt-s4 text-body-sm text-fg-secondary">{t('Steps that cannot be undone or are unconfirmed stay as they are.', 'تبقى الخطوات غير القابلة للتراجع أو غير المؤكدة كما هي.')}</p>}
    </Dialog>
  );
}

export function RunPage() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const q = useApi(['compose', 'run', id], () => getRun(id));
  const title = q.data ? bi(q.data.run.title) : t('Run', 'التشغيل');
  return (
    <Shell title={title} breadcrumbs={q.data?.workflow
      ? [{ label: t('Workflows', 'سير العمل'), href: '/build/workflows' }, { label: bi(q.data.workflow.name), href: `/build/workflows/${q.data.workflow.id}/runs` }, { label: title }]
      : [{ label: t('Work in progress', 'الأعمال الجارية'), href: '/work' }, { label: title }]}>
      <Async q={q} what={{ en: 'this run', ar: 'هذا التشغيل' }}>
        {({ run, workflow }) => <RunView run={run} wf={workflow} />}
      </Async>
    </Shell>
  );
}

function RunView({ run, wf }: { run: MultiRun; wf: Workflow | null }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  const { user, has } = useSession();
  const [view, setView] = useState<'graph' | 'steps' | 'trace'>(wf ? 'graph' : 'steps');
  const [dialog, setDialog] = useState<'' | 'stop' | 'skip' | 'extend' | 'undo'>('');
  const me = user?.id ?? '';
  const isOwner = wf?.ownerId === me;
  const canAct = run.startedBy === me || isOwner || wf?.builderId === me || has('admin', 'fde');
  const live = run.state === 'running' || run.state.startsWith('waiting') || run.state === 'paused';
  const all = flat(run.nodes);
  const linked = all.filter((x) => x.linkId);
  const f = run.failure;
  const failedNode = f ? all.find((x) => x.id === f.branchId) : undefined;
  const unknown = all.find((x) => x.state === 'unknown');
  const near = live && run.cost / run.budget >= 0.8;
  const go = (a: RunAct, ok: string) => act(() => runAction(run.id, a), ok);
  const actor = (id: string) => (id.startsWith('a_') ? { name: n.agent(id), kind: 'agent' as const } : { name: n.person(id), kind: 'person' as const });

  const steps = (nodes: RunNode[]): RunStep[] => nodes.map((x) => ({
    id: x.id, name: bi(x.name), state: x.state,
    tool: x.agentId && x.agentId !== run.agentId ? n.agent(x.agentId) : x.tool, cost: x.cost, durationText: mins(x.durationMs),
    statusText: x.status ? bi(x.status) : undefined, takenOverBy: x.takenOverBy ? t(`Taken over by ${n.person(x.takenOverBy)}`, `تولّاها ${n.person(x.takenOverBy)}`) : undefined,
    branch: x.children ? { label: t(`${x.children.length} branches at once, read only`, `${x.children.length} فروع معًا، للقراءة فقط`), steps: steps(x.children) } : undefined,
  }));
  const trace = (nodes: RunNode[]): TraceNode[] => nodes.map((x) => {
    const other = x.agentId && x.agentId !== run.agentId;
    const waitingHere = x.state === 'waiting' && run.waitingOn;
    return {
      id: x.id, kind: waitingHere ? 'handoff' : other ? 'agent' : x.children ? 'plan' : 'tool', title: bi(x.name), state: TRACE[x.state],
      cost: x.cost, durationMs: x.durationMs, tokens: x.tokens, tool: x.tool, write: x.write,
      owner: other ? t(`${n.agent(x.agentId)} ${x.release ?? ''} · owner ${n.person(agent(x.agentId)?.ownerId)}`, `${n.agent(x.agentId)} ${x.release ?? ''} · المالك ${n.person(agent(x.agentId)?.ownerId)}`) : undefined,
      args: x.external ? `A2A task ${x.external.taskId}\nstate: ${x.external.state}` : undefined,
      error: x.state === 'failed' || x.state === 'unknown' ? (x.status ? bi(x.status) : undefined) : undefined,
      handoff: waitingHere ? { person: n.person(run.waitingOn!.who), reason: bi(run.waitingOn!.what), since: run.waitingOn!.since } : undefined,
      children: x.children ? trace(x.children) : undefined,
    };
  });
  const agentRuns: AgentRun[] = linked.map((x) => ({
    id: x.id, name: n.agent(x.agentId), status: AGENT_RUN[x.state], step: x.status ? bi(x.status) : bi(x.name),
    error: x.state === 'failed' && x.status ? bi(x.status) : undefined,
    startedAt: new Date(run.startedAt).getTime(), endedAt: x.durationMs && x.state !== 'current' && x.state !== 'waiting' ? new Date(run.startedAt).getTime() + x.durationMs : undefined,
    details: x.external ? <span className="text-body-sm">{t('External task', 'مهمة خارجية')} <IdText value={x.external.taskId} locale={lang} /> · {x.external.state}</span> : undefined,
  }));
  const ledger: LedgerEntry[] = run.ledger.map((e) => ({ id: e.id, at: e.at, actor: actor(e.actor), sentence: bi(e.text), context: e.context ? bi(e.context) : undefined }));
  const rollCols: DataTableColumn<RunNode>[] = [
    { id: 'agent', header: t('Linked agent', 'الوكيل المرتبط'), cell: (x) => <AgentName id={x.agentId!} meta={x.release ? `v${x.release}` : undefined} />, list: 'title', width: 240 },
    { id: 'state', header: t('Status', 'الحالة'), cell: (x) => <StatusText tone={x.state === 'failed' ? 'danger' : x.state === 'done' ? 'success' : x.state === 'waiting' ? 'warning' : 'neutral'}>{x.state === 'failed' ? t('Failed', 'تعثّر') : x.state === 'done' ? t('Done', 'منجز') : x.state === 'waiting' ? t('Waiting', 'بالانتظار') : x.state === 'skipped' ? t('Skipped', 'متخطّى') : t('Running', 'قيد التشغيل')}</StatusText>, list: 'trailing' },
    { id: 'cost', header: t('Cost', 'التكلفة'), align: 'end', cell: (x) => <Money amount={x.cost ?? 0} locale={lang} />, sortValue: (x) => x.cost ?? 0, list: 'meta' },
    { id: 'tokens', header: t('Tokens', 'الرموز'), align: 'end', cell: (x) => <span className="tabular-nums">{x.tokens ? (x.tokens.input + x.tokens.output).toLocaleString('en-US') : '0'}</span>, sortValue: (x) => (x.tokens ? x.tokens.input + x.tokens.output : 0), priority: 'low', list: 'none' },
    { id: 'calls', header: t('Tool calls', 'استدعاءات الأدوات'), align: 'end', cell: (x) => <span className="tabular-nums">{x.toolCalls ?? 0}</span>, priority: 'low', list: 'none' },
    { id: 'time', header: t('Time', 'المدة'), align: 'end', cell: (x) => <span className="tabular-nums">{mins(x.durationMs) ?? ''}</span>, sortValue: (x) => x.durationMs ?? 0, list: 'meta' },
  ];
  const primary = f && canAct && f.canRetry
    ? <Button variant="primary" onClick={() => go({ kind: 'retry_branch', nodeId: f.branchId }, t('Retrying the branch.', 'تُعاد محاولة الفرع.'))}>{t('Retry branch', 'إعادة محاولة الفرع')}</Button>
    : undefined;

  return (
    <div className="flex flex-col gap-s6">
      <div className="flex flex-col gap-s5">
        <PageHeader title={bi(run.title)}
          facts={[
            { label: t('Started by', 'بدأه'), value: n.person(run.startedBy) },
            { label: t('Acting for', 'نيابة عن'), value: n.person(run.actingFor) },
            { label: t('Version', 'الإصدار'), value: run.version, numeric: true },
            { label: t('Cost', 'التكلفة'), value: <span className="tabular-nums"><Money amount={run.cost} locale={lang} /> / <Money amount={run.budget} locale={lang} /></span> },
            { label: t('Started', 'البدء'), value: <RelativeTime date={run.startedAt} locale={lang} /> },
          ]}
          actions={canAct ? <>
            {primary}
            {live && run.state !== 'paused' && <Button variant="secondary" onClick={() => go({ kind: 'pause' }, t('Paused.', 'أُوقف مؤقتًا.'))}>{t('Pause', 'إيقاف مؤقت')}</Button>}
            {run.state === 'paused' && <Button variant="secondary" onClick={() => go({ kind: 'resume' }, t('Resumed.', 'استُؤنف.'))}>{t('Resume', 'استئناف')}</Button>}
            {(live || run.state === 'failed') && <Button variant="danger" onClick={() => setDialog('stop')}>{t('Stop run', 'إيقاف التشغيل')}</Button>}
          </> : undefined} />

        {(near || run.waitingOn || (run.stateText && !f && !run.waitingOn)) && (
          <div className="flex flex-col gap-s3">
            {near && <InlineAlert tone="warning" locale={lang} message={t(`Used ${Math.round((run.cost / run.budget) * 100)}% of the run budget. It stops at the limit.`, `استُخدم ${Math.round((run.cost / run.budget) * 100)}% من ميزانية التشغيل، ويتوقف عند الحد.`)}
              action={isOwner || has('admin') ? { label: t('Extend', 'تمديد'), onSelect: () => setDialog('extend') } : undefined} />}
            {run.waitingOn && (
              <InlineAlert tone="warning" locale={lang} message={run.waitingOn.who === me ? t(`Waiting on you: ${run.waitingOn.what.en}.`, `بانتظارك: ${run.waitingOn.what.ar}.`) : t(`Waiting on ${n.person(run.waitingOn.who)}: ${run.waitingOn.what.en}.`, `بانتظار ${n.person(run.waitingOn.who)}: ${run.waitingOn.what.ar}.`)}
                action={run.waitingOn.who === me ? { label: t('Answer', 'الرد'), href: '/inbox' } : undefined} />
            )}
            {run.stateText && !f && !run.waitingOn && <StatusText tone={run.state === 'cancelled' ? 'muted' : run.state === 'completed' ? 'success' : 'neutral'} emphasis>{bi(run.stateText)}</StatusText>}
          </div>
        )}
      </div>

      {f && failedNode && (
        <Section first title={f.label ? bi(f.label) : t('A branch failed', 'تعثّر فرع')} id="failure">
          <Facts rows={[
            [t('What happened', 'ما حدث'), bi(f.what)],
            [t('What it means', 'ما يعنيه'), bi(f.means)],
            [t('Branch', 'الفرع'), <AgentName key="a" id={failedNode.agentId!} meta={bi(failedNode.name)} />],
          ]} />
          {!f.canRetry && f.retryBlocked && <StatusText tone="muted">{bi(f.retryBlocked)}</StatusText>}
          {canAct && (
            <div className="flex flex-wrap gap-s5">
              {f.skipNeedsApproval && <TextButton onClick={() => setDialog('skip')}>{t('Skip with approval', 'التخطي بموافقة')}</TextButton>}
              {run.done.some((d) => d.state === 'done') && <TextButton onClick={() => setDialog('undo')}>{t('Undo done steps', 'التراجع عن الخطوات المنجزة')}</TextButton>}
              <TextButton tone="muted" onClick={() => go({ kind: 'cancel_branch', nodeId: f.branchId }, t('Branch cancelled.', 'أُلغي الفرع.'))}>{t('Cancel branch', 'إلغاء الفرع')}</TextButton>
            </div>
          )}
        </Section>
      )}

      {unknown && (
        <Section first={!f} title={t('Result not known', 'نتيجة غير معروفة')} id="unknown">
          <p className="m-0 text-body-sm text-fg-secondary">{bi(unknown.status ?? unknown.name)}</p>
          {run.takeover && run.takeover.by !== me
            ? <StatusText tone="neutral">{t(`${n.person(run.takeover.by)} has taken this step over.`, `تولّى ${n.person(run.takeover.by)} هذه الخطوة.`)}</StatusText>
            : canAct && (
              <div className="flex flex-wrap gap-s5">
                {!run.takeover && <TextButton onClick={() => go({ kind: 'take_over', nodeId: unknown.id }, t('You have this step.', 'تولّيت هذه الخطوة.'))}>{t('Take over', 'تولّي الخطوة')}</TextButton>}
                {run.takeover?.by === me && <TextButton tone="muted" onClick={() => go({ kind: 'release', nodeId: unknown.id }, t('Handed back.', 'أُعيدت.'))}>{t('Hand back', 'إعادة للوكيل')}</TextButton>}
              </div>
            )}
          {(run.takeover?.by === me || isOwner) && run.done.filter((d) => d.state === 'unknown').map((d) => (
            <div key={d.id} className="flex flex-wrap items-center gap-s5">
              <span className="text-body-sm">{t('Checked in SAP?', 'تحققت في SAP؟')}</span>
              <TextButton onClick={() => go({ kind: 'resolve_unknown', actionId: d.id, happened: true }, t('Recorded as applied.', 'سُجّل أنه طُبّق.'))}>{t('It was applied', 'طُبّق')}</TextButton>
              <TextButton onClick={() => go({ kind: 'resolve_unknown', actionId: d.id, happened: false }, t('Recorded as not applied.', 'سُجّل أنه لم يُطبّق.'))}>{t('It was not applied', 'لم يُطبّق')}</TextButton>
            </div>
          ))}
        </Section>
      )}

      {run.wide && (
        <Section first={!f && !unknown} title={t('Branches', 'الفروع')} id="wide">
          <ProgressMeter label={t(`${run.wide.total} branches`, `${run.wide.total} فرعًا`)} total={run.wide.total} locale={lang} live={live}
            parts={[{ key: 'd', label: t('Done', 'منجز'), count: run.wide.done, tone: 'success' }, { key: 'f', label: t('Failed', 'متعثّر'), count: run.wide.failed, tone: 'danger' }, { key: 'r', label: t('Running', 'قيد التشغيل'), count: run.wide.running, tone: 'neutral' }]} />
          <Facts rows={[
            [t('Slowest', 'الأبطأ'), `${bi(run.wide.slowest.name)} · ${run.wide.slowest.minutes} min`],
            [t('Costliest', 'الأعلى تكلفة'), <span key="c">{bi(run.wide.costliest.name)} · <Money amount={run.wide.costliest.cost} locale={lang} /></span>],
            ...(run.wide.failedOne ? [[t('Failed', 'متعثّر'), `${bi(run.wide.failedOne.name)}: ${bi(run.wide.failedOne.why)}`] as [string, string]] : []),
          ]} />
        </Section>
      )}

      {agentRuns.length > 0 && <AgentRuns runs={agentRuns} locale={lang} />}

      <section aria-label={t('Run detail', 'تفاصيل التشغيل')} className="flex flex-col gap-s4">
        <SegmentedControl label={t('View', 'العرض')} value={view} onValueChange={(v) => setView(v as typeof view)}
          options={[...(wf ? [{ value: 'graph', label: t('Graph', 'المخطط') }] : []), { value: 'steps', label: t('Steps', 'الخطوات') }, { value: 'trace', label: t('Trace', 'التتبع') }]} />
        {view === 'graph' && wf && <RunGraph wf={wf} run={run} />}
        {view === 'steps' && (
          <RunTimeline locale={lang} audience={isOwner || has('admin') ? 'owner' : 'requester'} live={live} branchView="nested"
            run={{ id: run.id, title: bi(run.title), agent: { name: n.agent(run.agentId) }, startedBy: { name: n.person(run.startedBy) }, startedAt: run.startedAt, state: run.state,
              stateText: run.stateText ? bi(run.stateText) : undefined, cost: run.cost, budget: run.budget, currency: 'SAR', minutes: run.minutes, steps: steps(run.nodes),
              branchesSummary: run.wide ? { total: run.wide.total, done: run.wide.done, running: run.wide.running, failed: run.wide.failed, cost: run.cost } : undefined }} />
        )}
        {view === 'trace' && <Trace locale={lang} runId={run.id} nodes={trace(run.nodes)} headingLevel={3} defaultExpanded={f ? [f.branchId] : undefined} />}
      </section>

      {wf && run.nodes.some((x) => x.linkId || x.children?.some((c) => c.linkId)) && (
        <Section title={t('Handoffs in this run', 'التسليمات في هذا التشغيل')} id="handoffs" count={linked.length}>
          <ul className="m-0 flex list-none flex-col gap-s6 p-0">
            {linked.map((x) => { const l = wf.links.find((k) => k.id === x.linkId); return l ? <li key={x.id}><HandoffCard wf={wf} l={l} actingFor={run.actingFor} compact /></li> : null; })}
          </ul>
        </Section>
      )}

      {run.done.length > 0 && (
        <Section title={t('Already done', 'ما نُفّذ')} id="done" count={run.done.length}>
          <ul className="m-0 flex list-none flex-col p-0">
            {run.done.map((d) => (
              <ListRow key={d.id} locale={lang} title={bi(d.text)} meta={[...(d.undoUntil && d.state === 'done' ? [<span key="u">{t('Undo possible until', 'التراجع ممكن حتى')} <RelativeTime date={d.undoUntil} locale={lang} tone="inherit" mode="absolute" /></span>] : []), ...(d.key ? [<IdText key="k" value={d.key} locale={lang} />] : [])]}
                trailing={<StatusText tone={d.state === 'done' ? 'success' : d.state === 'undone' ? 'muted' : 'warning'}>{d.state === 'done' ? t('Done', 'منجز') : d.state === 'undone' ? t('Undone', 'تُرُوجع عنه') : d.state === 'cannot_undo' ? t("Can't be undone", 'لا يمكن التراجع') : t('Not confirmed', 'غير مؤكد')}</StatusText>} />
            ))}
          </ul>
        </Section>
      )}

      {run.partial && <Section title={t('Partial result', 'نتيجة جزئية')} id="partial"><p className="m-0 text-body text-fg-primary">{bi(run.partial)}</p></Section>}

      {run.kept.length > 0 && (
        <Section title={t('Kept for retry', 'محفوظ لإعادة المحاولة')} id="kept" count={run.kept.length}>
          <ul className="m-0 flex list-none flex-col gap-s5 p-0">
            {run.kept.map((k) => (
              <li key={k.id} className="flex flex-col gap-s3">
                <div className="flex flex-wrap items-center justify-between gap-s3">
                  <span className="text-label text-fg-primary">{bi(k.name)}</span>
                  {canAct && <span className="inline-flex gap-s4"><TextButton onClick={() => go({ kind: 'retry_kept', keptId: k.id }, t('Retrying.', 'تُعاد المحاولة.'))}>{t('Retry', 'إعادة المحاولة')}</TextButton><TextButton tone="muted" onClick={() => go({ kind: 'discard_kept', keptId: k.id }, t('Discarded.', 'أُهمل.'))}>{t('Discard', 'إهمال')}</TextButton></span>}
                </div>
                <StatusText tone="danger">{bi(k.error)}</StatusText>
                <CodeBlock code={k.input} language="json" title={t('Input', 'المدخل')} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {run.contributors.length > 0 && (
        <Section title={t('Who contributed', 'من أسهم')} id="contributors" actions={run.decisionId ? <Link href={`/decisions/${run.decisionId}`}>{t('Open the decision', 'فتح القرار')}</Link> : undefined}>
          <ul className="m-0 flex list-none flex-col p-0">
            {run.contributors.map((c) => <ListRow key={c.agentId} locale={lang} leading={undefined} title={<AgentName id={c.agentId} meta={bi(c.role)} />} meta={[c.withheld ? bi(c.withheld) : bi(c.findings)]}
              trailing={c.withheld ? <StatusText tone="muted">{t('Withheld', 'محجوب')}</StatusText> : undefined} />)}
          </ul>
        </Section>
      )}

      {linked.length > 0 && (
        <Section title={t('Cost by linked agent', 'التكلفة حسب الوكيل المرتبط')} id="rollup">
          <DataTable label={t('Cost by linked agent', 'التكلفة حسب الوكيل المرتبط')} locale={lang} columns={rollCols} rows={linked} getRowId={(x) => x.id} rowLabel={(x) => n.agent(x.agentId)} paging="none" density="compact" defaultSort={{ id: 'cost', direction: 'desc' }} />
        </Section>
      )}

      <LedgerTimeline heading={t('Run ledger', 'سجل التشغيل')} scope="run" order="oldest" density="compact" entries={ledger} locale={lang} />

      {dialog === 'stop' && <StopDialog run={run} onClose={() => setDialog('')} />}
      {dialog === 'skip' && f && <SkipDialog run={run} onClose={() => setDialog('')} />}
      {dialog === 'extend' && <ExtendDialog run={run} onClose={() => setDialog('')} />}
      {dialog === 'undo' && <CompensateDialog run={run} onClose={() => setDialog('')} />}
    </div>
  );
}
