import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useParams, useNavigate } from 'react-router';
import { MoreHorizontal } from 'lucide-react';
import {
  Button, Checkbox, DataTable, Dialog, Field, IconButton, IdText, InlineAlert, Input, Link, ListRow, Menu, Money, NumberInput, PageHeader,
  Radio, RelativeTime, Select, Sheet, StatusText, Textarea, WorkflowCanvas,
  type DataTableColumn, type WorkflowGraph, type WorkflowNodeKind,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { agent } from '../../api/fixtures/agents';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import { getWorkflow, releaseComposite, removeStep, saveGraph, saveStep, setVarType } from './api';
import { publishChecks, stepIssues, variableUse } from './logic';
import type { AccessRequest, ScopeAsk, Step, StepKind, VarType, Workflow } from './types';
import { AgentName, Facts, HandoffCard, PersonName, Section, WorkflowTabs, forced, useAct, useNames, useWords } from './ui';
import { WfStatus } from './Workflows';
import { FROM_CANVAS, useCanvasGraph } from './canvas';
import { LinksTab } from './Links';
import { VersionsTab } from './Versions';
import { ReachTab, RunsTab, ScopeTab } from './ScopeReach';

export type Tab = '' | 'links' | 'versions' | 'scope' | 'reach' | 'runs';
export type TabProps = { wf: Workflow; all: Workflow[]; canEdit: boolean; asks: ScopeAsk[]; requests: AccessRequest[] };

export function usePhone() {
  const q = '(max-width: 719px)';
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => { const mq = window.matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  return m;
}

/** Who may change the composite: its builder and editors while they hold the builder role, admins and FDEs (B25.4, B25.7). */
export function useCanEdit(wf?: Workflow) {
  const { user, has } = useSession();
  const lost = new URLSearchParams(location.search).get('role') === 'removed';
  if (!wf || !user || lost) return { canEdit: false, lost: lost || (!!wf && (wf.builderId === user?.id || wf.editors.includes(user?.id ?? '')) && !has('builder')) };
  const mine = wf.builderId === user.id || wf.editors.includes(user.id);
  return { canEdit: (mine && has('builder')) || has('admin', 'fde'), lost: mine && !has('builder', 'admin', 'fde') };
}

// ---------- release (B22.1, B24.1, B24.5, B21.1, S17.5) ----------
function ReleaseDialog({ wf, open, onOpenChange }: { wf: Workflow; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const act = useAct();
  const nav = useNavigate();
  const w = useWords();
  const [note, setNote] = useState('');
  const checks = publishChecks(wf);
  const blocking = checks.filter((c) => c.tone === 'danger');
  const warn = checks.filter((c) => c.tone === 'warning');
  const complete = wf.links.filter((l) => !checks.some((c) => c.linkId === l.id && c.id.startsWith('c_'))).length;
  const go = (tab: string) => { onOpenChange(false); nav(`/build/workflows/${wf.id}${tab ? `/${tab}` : ''}`); };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} size="lg"
      title={t(`Release ${bi(wf.name)} ${wf.draft}?`, `إصدار ${bi(wf.name)} ${wf.draft}؟`)}
      description={blocking.length ? t('Fix these first. Nothing is released until every one is done.', 'أصلح هذه أولًا، فلا يصدر شيء حتى تكتمل كلها.') : t('The flow, contracts, limits and pinned releases ship as one bundle.', 'يصدر التدفق والعقود والحدود والإصدارات المثبتة حزمةً واحدة.')}
      confirmLabel={blocking.length ? undefined : t(`Release ${wf.draft}`, `إصدار ${wf.draft}`)} pendingLabel={t('Releasing', 'جارٍ الإصدار')}
      onConfirm={blocking.length ? undefined : () => act(() => releaseComposite(wf.id, note || t('Release', 'إصدار')), t(`${bi(wf.name)} ${wf.draft} released.`, `صدر ${bi(wf.name)} ${wf.draft}.`))}>
      <div className="flex flex-col gap-s5">
        {blocking.length > 0 && (
          <ul aria-label={t('Blocking', 'ما يمنع الإصدار')} className="m-0 flex list-none flex-col p-0">
            {blocking.map((c) => <ListRow key={c.id} locale={lang} title={bi(c.text)} meta={[c.stepId ? bi(wf.steps.find((s) => s.id === c.stepId)?.label ?? { en: '', ar: '' }) : c.linkId ? (agent(c.linkId) ? bi(agent(c.linkId)!.name) : bi(agent(wf.links.find((l) => l.id === c.linkId)?.toAgentId)?.name ?? { en: '', ar: '' })) : '']}
              trailing={<Link href="#" onClick={(e) => { e.preventDefault(); go(c.tab); }}>{t('Fix', 'إصلاح')}</Link>} />)}
          </ul>
        )}
        {!blocking.length && (
          <Facts rows={[
            [t('Flow', 'التدفق'), t(`${wf.steps.length} steps`, `${wf.steps.length} خطوة`)],
            [t('Contracts', 'العقود'), t(`${complete} of ${wf.links.length} complete`, `${complete} من ${wf.links.length} مكتملة`)],
            [t('Limits', 'الحدود'), t(`Depth ${wf.limits.depth}, ${wf.limits.branches} branches, ${wf.limits.rounds} loop rounds, ${wf.limits.minutes} min`, `عمق ${wf.limits.depth}، و${wf.limits.branches} فروع، و${wf.limits.rounds} جولات، و${wf.limits.minutes} دقيقة`)],
            [t('Run budget', 'ميزانية التشغيل'), <Money key="m" amount={wf.runBudget} locale={lang} />],
            [t('Pinned', 'المثبّت'), wf.pinned.map((p) => `${bi(agent(p.agentId)?.name ?? { en: p.agentId, ar: p.agentId })} ${p.release}`).join(', ')],
            [t('Reach', 'الوصول'), w.reach[wf.reach]],
          ]} />
        )}
        {warn.length > 0 && <InlineAlert tone="warning" locale={lang} message={t(`${warn.length} warnings: ${warn.map((c) => c.text.en).join('; ')}.`, `${warn.length} تنبيهات: ${warn.map((c) => c.text.ar).join('؛ ')}.`)} />}
        {!blocking.length && <Field label={t('What changed', 'ما الذي تغيّر')} optional><Textarea value={note} onChange={(e) => setNote(e.target.value)} autoGrow /></Field>}
      </div>
    </Dialog>
  );
}

/** Frame shared by every composite view: header, facts, tabs, then the view. */
export function CompositePage({ tab }: { tab: Tab }) {
  const { id = '' } = useParams();
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const q = useApi(['compose', 'workflow', id], () => getWorkflow(id));
  const { canEdit, lost } = useCanEdit(q.data?.wf);
  const [release, setRelease] = useState(false);
  const title = q.data ? bi(q.data.wf.name) : t('Workflow', 'سير العمل');
  return (
    <Shell title={title} breadcrumbs={[{ label: t('Workflows', 'سير العمل'), href: '/build/workflows' }, { label: title }]}>
      <Async q={q} what={{ en: 'this workflow', ar: 'سير العمل هذا' }}>
        {({ wf, all, asks, requests }) => {
          const blocking = publishChecks(wf).filter((c) => c.tone === 'danger').length;
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader kind={{ label: t('Workflows', 'سير العمل'), href: '/build/workflows' }} title={bi(wf.name)} description={bi(wf.purpose)}
                facts={[
                  { label: t('Owner', 'المالك'), value: <span className="inline-flex flex-wrap items-center gap-s2"><PersonName id={wf.ownerId} />{wf.ownerId && !wf.ownerAccepted && <StatusText tone="warning">{t('Not accepted', 'لم يقبل')}</StatusText>}</span> },
                  { label: t('Status', 'الحالة'), value: <WfStatus wf={wf} /> },
                  { label: t('Builder', 'المنشئ'), value: n.person(wf.builderId) },
                  { label: t('Run budget', 'ميزانية التشغيل'), value: <Money amount={wf.runBudget} locale={lang} />, numeric: true },
                  { label: t('Updated', 'آخر تعديل'), value: <RelativeTime date={wf.updatedAt} locale={lang} /> },
                ]}
                actions={canEdit ? <>
                  <Button variant="primary" onClick={() => setRelease(true)}>{t(`Release ${wf.draft}`, `إصدار ${wf.draft}`)}</Button>
                  <Menu align="end" trigger={<IconButton icon={MoreHorizontal} size="sm" label={t(`More actions for ${bi(wf.name)}`, `إجراءات أخرى لـ ${bi(wf.name)}`)} />} items={[
                    { label: t('Simulate', 'محاكاة'), href: `/build/workflows/${wf.id}/versions#simulate` },
                    { label: t('Save as blueprint', 'الحفظ كنموذج'), href: '/build/workflows/blueprints' },
                  ]} />
                </> : undefined} />
              {lost && <InlineAlert tone="warning" locale={lang} message={t(`Your builder role was removed, so you can no longer edit. Drafts stay with ${n.person(wf.ownerId)}.`, `أُزيل دور البناء عنك فلم يعد بإمكانك التعديل، وتبقى المسودات لدى ${n.person(wf.ownerId)}.`)} />}
              {!lost && !canEdit && <InlineAlert tone="neutral" locale={lang} message={t(`View only. ${n.person(wf.builderId)} and the editors can change it.`, `للعرض فقط. يعدّله ${n.person(wf.builderId)} والمحررون.`)} />}
              {canEdit && blocking > 0 && tab === '' && <InlineAlert tone="warning" locale={lang} message={t(`${blocking} things to fix before release.`, `${blocking} أمور يلزم إصلاحها قبل الإصدار.`)} action={{ label: t('Show', 'عرض'), onSelect: () => setRelease(true) }} />}
              <WorkflowTabs id={wf.id} value={tab} counts={{ links: wf.links.length, scope: wf.outside.length || undefined }} />
              {tab === '' && <FlowTab wf={wf} all={all} canEdit={canEdit} asks={asks} requests={requests} />}
              {tab === 'links' && <LinksTab wf={wf} all={all} canEdit={canEdit} asks={asks} requests={requests} />}
              {tab === 'versions' && <VersionsTab wf={wf} all={all} canEdit={canEdit} asks={asks} requests={requests} />}
              {tab === 'scope' && <ScopeTab wf={wf} all={all} canEdit={canEdit} asks={asks} requests={requests} />}
              {tab === 'reach' && <ReachTab wf={wf} all={all} canEdit={canEdit} asks={asks} requests={requests} />}
              {tab === 'runs' && <RunsTab wf={wf} all={all} canEdit={canEdit} asks={asks} requests={requests} />}
              {release && <ReleaseDialog wf={wf} open onOpenChange={setRelease} />}
            </div>
          );
        }}
      </Async>
    </Shell>
  );
}

// ---------- flow (B20) ----------
function FlowTab({ wf, canEdit }: TabProps) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const act = useAct();
  const phone = usePhone();
  const graph = useCanvasGraph(wf);
  const [key, setKey] = useState(0);
  const [open, setOpen] = useState<Step | null>(null);
  const vars = variableUse(wf);
  const attention = wf.steps.map((s) => ({ s, issues: stepIssues(wf, s) })).filter((x) => x.issues.length);

  const onCanvasChange = (g: WorkflowGraph) => {
    const known = new Map(wf.steps.map((s) => [s.id, s]));
    const added = g.steps.filter((c) => !known.has(c.id)).map((c): Step => ({ id: c.id, kind: FROM_CANVAS[c.kind], label: { en: c.label, ar: c.label },
      ...(c.kind !== 'trigger' && c.kind !== 'end' ? { errorPath: { retries: c.kind === 'tool' ? 0 : 1, safeToRepeat: c.kind !== 'tool', escalate: true } } : {}) }));
    const steps: Step[] = g.steps.map((c) => known.get(c.id) ?? added.find((x) => x.id === c.id)!);
    void saveGraph(wf.id, steps, g.links.map((l) => ({ id: l.id, source: l.source, target: l.target, handle: l.sourceHandle ?? undefined })));
  };

  const varCols: DataTableColumn<(typeof vars)[number]>[] = [
    { id: 'name', header: t('Variable', 'المتغير'), cell: (v) => <bdi dir="ltr" className="font-mono text-label">{v.name}</bdi>, sortValue: (v) => v.name, list: 'title' },
    { id: 'type', header: t('Type', 'النوع'), cell: (v) => canEdit
      ? <Select aria-label={t(`Type of ${v.name}`, `نوع ${v.name}`)} value={v.type} onChange={(e) => act(() => setVarType(wf.id, v.name, e.target.value as VarType), '')}>{(Object.keys(w.varType) as VarType[]).map((k) => <option key={k} value={k}>{w.varType[k]}</option>)}</Select>
      : w.varType[v.type], list: 'meta' },
    { id: 'set', header: t('Set by', 'تحدده'), cell: (v) => v.setBy.length ? v.setBy.map((s) => bi(s.label)).join(', ') : <StatusText tone="warning">{t('No step sets it', 'لا تحدده أي خطوة')}</StatusText>, list: 'meta' },
    { id: 'read', header: t('Read by', 'تقرؤه'), cell: (v) => v.readBy.map((s) => bi(s.label)).join(', ') || <span className="text-fg-tertiary">{t('Not read', 'لا يُقرأ')}</span>, list: 'none' },
    { id: 'warn', header: t('Check', 'الفحص'), cell: (v) => v.early.length ? <StatusText tone="warning">{t('Read before it is set', 'يُقرأ قبل تحديده')}</StatusText> : <StatusText tone="success" dot={false}>{t('OK', 'سليم')}</StatusText>, list: 'trailing' },
  ];

  return (
    <div className="flex flex-col gap-s6">
      <section aria-labelledby="canvas" className="flex flex-col gap-s3">
        <div className="flex flex-wrap items-center justify-between gap-s3">
          <h2 id="canvas" className="m-0 text-title-3 text-fg-primary">{t('Flow', 'التدفق')}</h2>
        </div>
        <WorkflowCanvas key={`${key}-${lang}-${phone}`} title={bi(wf.name)} locale={lang} defaultGraph={graph}
          status={forced('loading') ? 'loading' : 'ready'}
          mode={canEdit && !phone ? 'edit' : 'read'} defaultView={phone ? 'list' : 'canvas'} height={phone ? 'auto' : 460}
          onChange={canEdit ? onCanvasChange : undefined}
          onOpenStep={(sid) => { const s = wf.steps.find((x) => x.id === sid); if (s) setOpen(s); }} />
        <p className="m-0 text-caption text-fg-tertiary">{t(`Limits: depth ${wf.limits.depth}, ${wf.limits.branches} parallel branches, ${wf.limits.steps} steps, ${wf.limits.rounds} loop rounds, ${wf.limits.minutes} min per run.`, `الحدود: عمق ${wf.limits.depth}، و${wf.limits.branches} فروع متوازية، و${wf.limits.steps} خطوة، و${wf.limits.rounds} جولات، و${wf.limits.minutes} دقيقة لكل تشغيل.`)}</p>
      </section>

      {attention.length > 0 && (
        <Section title={t('Needs attention', 'يحتاج إلى انتباه')} id="attention" count={attention.length}>
          <ul className="m-0 flex list-none flex-col p-0">
            {attention.map(({ s, issues }) => (
              <ListRow key={s.id} locale={lang} title={<button type="button" className="text-start" onClick={() => setOpen(s)}>{bi(s.label)}</button>}
                meta={[w.stepKind[s.kind], ...issues.slice(0, 2).map((i) => bi(i))]}
                trailing={<StatusText tone={issues.some((i) => !i.en.startsWith('Reads') && !i.en.startsWith('No undo')) ? 'danger' : 'warning'}>{issues.length === 1 ? t('1 issue', 'مشكلة واحدة') : t(`${issues.length} issues`, `${issues.length} مشكلات`)}</StatusText>} />
            ))}
          </ul>
        </Section>
      )}

      <Section title={t('Variables', 'المتغيرات')} id="vars" count={vars.length}>
        <DataTable label={t('Variables', 'المتغيرات')} locale={lang} columns={varCols} rows={vars} getRowId={(v) => v.name} rowLabel={(v) => v.name} paging="none" density="compact" />
      </Section>

      {open && <StepSheet wf={wf} step={open} canEdit={canEdit} onClose={(saved) => { setOpen(null); if (saved) setKey((k) => k + 1); }} />}
    </div>
  );
}

function StepSheet({ wf, step, canEdit, onClose }: { wf: Workflow; step: Step; canEdit: boolean; onClose: (saved: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const act = useAct();
  const [s, setS] = useState<Step>(structuredClone(step));
  const [del, setDel] = useState(false);
  const isNew = !wf.steps.some((x) => x.id === step.id);
  const others = wf.steps.filter((x) => x.id !== s.id);
  const stepOpts = (none: string) => [<option key="" value="">{none}</option>, ...others.map((x) => <option key={x.id} value={x.id}>{bi(x.label)}</option>)];
  const link = wf.links.find((l) => l.id === s.linkId);
  const txt = (v?: Bi | null) => (v ? bi(v) : '');
  const setTxt = (v: string): Bi => ({ en: v, ar: v });
  const loopMissing = s.kind === 'loop' && !s.loop?.max;
  const waitMissing = s.kind === 'wait' && (!s.wait?.maxMinutes || !s.wait?.timeoutTo);
  const ro = !canEdit;
  const issues = stepIssues(wf, s);
  const write = s.kind === 'action' && s.write;

  const body: ReactNode[] = [];
  body.push(<Field key="label" label={t('Name', 'الاسم')} readOnly={ro}><Input value={txt(s.label)} onChange={(e) => setS({ ...s, label: setTxt(e.target.value) })} readOnly={ro} /></Field>);
  if (s.kind === 'agent' && link) body.push(<HandoffCard key="hc" wf={wf} l={link} compact />, <Link key="lk" href={`/build/workflows/${wf.id}/links?link=${link.id}`}>{t('Open the contract', 'فتح العقد')}</Link>);
  if (s.kind === 'agent' && !link) body.push(<InlineAlert key="nl" tone="warning" locale={lang} message={t('No linked agent yet. Add one from Linked agents.', 'لا وكيل مرتبط بعد. أضفه من الوكلاء المرتبطين.')} action={{ label: t('Linked agents', 'الوكلاء المرتبطون'), href: `/build/workflows/${wf.id}/links` }} />);
  if (s.kind === 'prompt') body.push(<Field key="p" label={t('Instructions', 'التعليمات')} readOnly={ro}><Textarea value={txt(s.detail)} onChange={(e) => setS({ ...s, detail: setTxt(e.target.value) })} autoGrow readOnly={ro} /></Field>);
  if (s.kind === 'search') body.push(<Field key="lib" label={t('Library', 'المكتبة')} readOnly={ro}><Select value={s.tool ?? ''} onChange={(e) => setS({ ...s, tool: e.target.value })} width="full" disabled={ro} placeholder={t('Choose a library', 'اختر مكتبة')}>
    {['Supplier files', 'Vendor contracts', 'Finance policies'].map((x) => <option key={x} value={x}>{x}</option>)}</Select></Field>);
  if (s.kind === 'action') body.push(
    <Field key="tool" label={t('Tool', 'الأداة')} readOnly={ro}><Input mono value={s.tool ?? ''} onChange={(e) => setS({ ...s, tool: e.target.value })} readOnly={ro} /></Field>,
    <Checkbox key="w" label={t('Changes a customer system', 'يغيّر نظامًا لدى العميل')} checked={!!s.write} disabled={ro} onCheckedChange={(v) => setS({ ...s, write: v === true })} />,
    <Field key="undo" label={t('Undo step', 'خطوة التراجع')} hint={t('Runs in reverse order when a later step fails.', 'تُنفَّذ بترتيب عكسي عند تعثّر خطوة لاحقة.')} optional readOnly={ro}>
      <Input value={txt(s.undo)} onChange={(e) => setS({ ...s, undo: e.target.value ? setTxt(e.target.value) : null })} readOnly={ro} /></Field>,
  );
  if (s.kind === 'branch') body.push(
    <Field key="c" label={t('Condition', 'الشرط')} hint={t('On a step output or a variable.', 'على مخرج خطوة أو متغير.')} readOnly={ro}><Input value={txt(s.branches?.[0]?.when)} readOnly={ro} onChange={(e) => setS({ ...s, branches: [{ when: setTxt(e.target.value), to: s.branches?.[0]?.to ?? '' }] })} /></Field>,
    <Field key="ct" label={t('Then go to', 'ثم انتقل إلى')} readOnly={ro}><Select width="full" disabled={ro} value={s.branches?.[0]?.to ?? ''} onChange={(e) => setS({ ...s, branches: [{ when: s.branches?.[0]?.when ?? setTxt(''), to: e.target.value }] })}>{stepOpts(t('Choose a step', 'اختر خطوة'))}</Select></Field>,
    <Field key="d" label={t('Otherwise', 'خلاف ذلك')} error={!s.defaultTo ? t('Set a default path.', 'حدّد مسارًا افتراضيًا.') : undefined} readOnly={ro}><Select width="full" disabled={ro} value={s.defaultTo ?? ''} onChange={(e) => setS({ ...s, defaultTo: e.target.value || null })}>{stepOpts(t('Choose a step', 'اختر خطوة'))}</Select></Field>,
    <Field key="m" as="group" label={t('If a variable is missing', 'إذا غاب متغير')} readOnly={ro}><Radio value={s.missingVar ?? 'default'} disabled={ro} onValueChange={(v) => setS({ ...s, missingVar: v as Step['missingVar'] })}
      options={[{ value: 'default', label: t('Take the default path', 'اتخاذ المسار الافتراضي') }, { value: 'stop', label: t('Stop and tell the owner', 'التوقف وإبلاغ المالك') }]} /></Field>,
  );
  if (s.kind === 'approval') {
    const exit = (h: string) => wf.graph.find((g) => g.source === s.id && g.handle === h)?.target;
    const name = (id?: string) => (id ? bi(wf.steps.find((x) => x.id === id)?.label ?? { en: id, ar: id }) : t('Not set', 'غير محدد'));
    body.push(
      <Facts key="ap" rows={[
        [t('Approver', 'المعتمِد'), s.approverRule ? t(`Approver from policy: ${s.approverRule.en}`, `المعتمِد حسب السياسة: ${s.approverRule.ar}`) : <StatusText tone="danger">{t('No approver under current policy', 'لا يوجد معتمِد بحسب السياسة الحالية')}</StatusText>],
        [t('Sends', 'يُرسل'), t('A decision packet to the approver inbox', 'حزمة قرار إلى وارد المعتمِد')],
        [t('Approved', 'معتمد'), name(exit('approved'))], [t('Edited', 'معدّل'), name(exit('edited'))], [t('Declined', 'مرفوض'), name(exit('declined'))],
      ]} />,
      <Field key="lapse" label={t('Withdrawn or undecided after escalation', 'مسحوب أو غير محسوم بعد التصعيد')} error={s.approvalLapseTo == null && !exit('expired') ? t('Set where it goes. Nothing approves on timeout.', 'حدّد وجهته، فلا شيء يُعتمد بانتهاء المهلة.') : undefined} readOnly={ro}>
        <Select width="full" disabled={ro} value={s.approvalLapseTo ?? exit('expired') ?? ''} onChange={(e) => setS({ ...s, approvalLapseTo: e.target.value || null })}>{stepOpts(t('Choose a step', 'اختر خطوة'))}</Select></Field>,
    );
  }
  if (s.kind === 'wait') body.push(
    <Field key="on" as="group" label={t('Wait until', 'الانتظار حتى')} readOnly={ro}><Radio orientation="horizontal" disabled={ro} value={s.wait?.on ?? 'time'} onValueChange={(v) => setS({ ...s, wait: { ...s.wait!, on: v as 'time' } })}
      options={[{ value: 'time', label: t('A time', 'وقت') }, { value: 'event', label: t('An event', 'حدث') }, { value: 'task', label: t('An external task', 'مهمة خارجية') }]} /></Field>,
    <Field key="what" label={t('What', 'ماذا')} readOnly={ro}><Input value={txt(s.wait?.what)} readOnly={ro} onChange={(e) => setS({ ...s, wait: { ...s.wait!, what: setTxt(e.target.value) } })} /></Field>,
    <Field key="max" label={t('Maximum wait', 'أقصى انتظار')} error={!s.wait?.maxMinutes ? t('Set a maximum wait.', 'حدّد أقصى انتظار.') : undefined} readOnly={ro}>
      <NumberInput value={s.wait?.maxMinutes ?? null} onValueChange={(v) => setS({ ...s, wait: { ...s.wait!, maxMinutes: v } })} min={1} unit={t('min', 'دقيقة')} locale={lang} readOnly={ro} /></Field>,
    <Field key="to" label={t('Timeout path', 'مسار انتهاء المهلة')} error={!s.wait?.timeoutTo ? t('Set where a timeout goes.', 'حدّد وجهة انتهاء المهلة.') : undefined} readOnly={ro}>
      <Select width="full" disabled={ro} value={s.wait?.timeoutTo ?? ''} onChange={(e) => setS({ ...s, wait: { ...s.wait!, timeoutTo: e.target.value || null } })}>{stepOpts(t('Choose a step', 'اختر خطوة'))}</Select></Field>,
  );
  if (s.kind === 'loop') body.push(
    <Field key="over" label={t('Repeat over', 'التكرار على')} hint={t('A list variable, or until a condition is met.', 'متغير قائمة، أو حتى يتحقق شرط.')} readOnly={ro}><Input value={txt(s.loop?.over)} readOnly={ro} onChange={(e) => setS({ ...s, loop: { max: s.loop?.max ?? null, over: setTxt(e.target.value) } })} /></Field>,
    <Field key="max" label={t('Maximum rounds', 'أقصى عدد للجولات')} error={loopMissing ? t('Required. Every loop needs a maximum.', 'مطلوب، فلكل تكرار حد أقصى.') : undefined} readOnly={ro}>
      <NumberInput value={s.loop?.max ?? null} onValueChange={(v) => setS({ ...s, loop: { over: s.loop?.over ?? setTxt(''), max: v } })} min={1} max={wf.limits.rounds * 40} locale={lang} readOnly={ro} /></Field>,
  );
  if (s.errorPath) body.push(
    <fieldset key="err" className="m-0 flex flex-col gap-s4 border-0 p-0">
      <legend className="mb-s3 p-0 text-label text-fg-primary">{t('If this step fails', 'إذا تعثّرت هذه الخطوة')}</legend>
      {write && <Checkbox label={t('Safe to repeat', 'آمنة للتكرار')} hint={t('Writes are never retried unless marked safe.', 'لا تُعاد محاولة الكتابة ما لم تُعلَّم آمنة.')} checked={s.errorPath.safeToRepeat} disabled={ro}
        onCheckedChange={(v) => setS({ ...s, errorPath: { ...s.errorPath!, safeToRepeat: v === true, retries: v === true ? s.errorPath!.retries : 0 } })} />}
      <Field label={t('Retries', 'إعادة المحاولة')} disabled={write && !s.errorPath.safeToRepeat} hint={write && !s.errorPath.safeToRepeat ? t('0 until marked safe to repeat.', 'صفر حتى تُعلَّم آمنة للتكرار.') : undefined} readOnly={ro}>
        <NumberInput value={s.errorPath.retries} onValueChange={(v) => setS({ ...s, errorPath: { ...s.errorPath!, retries: v ?? 0 } })} min={0} max={5} locale={lang} disabled={write && !s.errorPath.safeToRepeat} readOnly={ro} /></Field>
      <Field label={t('Fallback step', 'خطوة بديلة')} optional readOnly={ro}><Select width="full" disabled={ro} value={s.errorPath.fallbackStepId ?? ''} onChange={(e) => setS({ ...s, errorPath: { ...s.errorPath!, fallbackStepId: e.target.value || undefined } })}>{stepOpts(t('None', 'لا شيء'))}</Select></Field>
      <Checkbox label={t('Escalate to the owner when the path ends', 'التصعيد إلى المالك عند انتهاء المسار')} hint={t('Always on. A run never ends with no outcome.', 'مفعّل دائمًا، فلا ينتهي تشغيل دون نتيجة.')} checked disabled />
    </fieldset>,
  );
  if (s.kind !== 'trigger') body.push(
    <Field key="reads" label={t('Reads', 'يقرأ')} hint={t('Variable names, comma separated.', 'أسماء المتغيرات مفصولة بفواصل.')} optional readOnly={ro}><Input mono value={(s.reads ?? []).join(', ')} readOnly={ro} onChange={(e) => setS({ ...s, reads: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field>,
  );
  body.push(<Field key="sets" label={t('Sets', 'يحدد')} optional readOnly={ro}><Input mono value={(s.sets ?? []).join(', ')} readOnly={ro} onChange={(e) => setS({ ...s, sets: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field>);

  return (
    <>
      <Sheet open onOpenChange={(o) => !o && onClose(false)} locale={lang} title={bi(s.label) || w.stepKind[s.kind]} meta={w.stepKind[s.kind]}
        status={issues.length ? <StatusText tone="warning">{issues.length === 1 ? t('1 issue', 'مشكلة واحدة') : t(`${issues.length} issues`, `${issues.length} مشكلات`)}</StatusText> : undefined}
        footer={canEdit ? <>
          <Button variant="primary" disabled={loopMissing || waitMissing} onClick={async () => { await act(() => saveStep(wf.id, s), t('Step saved.', 'حُفظت الخطوة.')); onClose(true); }}>{isNew ? t('Add step', 'إضافة الخطوة') : t('Save step', 'حفظ الخطوة')}</Button>
          {!isNew && s.kind !== 'trigger' && <Button variant="danger" onClick={() => setDel(true)}>{t('Delete step', 'حذف الخطوة')}</Button>}
        </> : undefined}>
        <div className="flex flex-col gap-s5">
          {(loopMissing || waitMissing) && canEdit && <InlineAlert tone="danger" locale={lang} message={loopMissing ? t('Set the maximum rounds to save this loop.', 'حدّد أقصى عدد للجولات لحفظ هذا التكرار.') : t('Set the maximum wait and timeout path to save.', 'حدّد أقصى انتظار ومسار انتهاء المهلة للحفظ.')} />}
          {body}
        </div>
      </Sheet>
      <Dialog open={del} onOpenChange={setDel} tone="danger" locale={lang} title={t(`Delete ${bi(s.label)}?`, `حذف ${bi(s.label)}؟`)}
        description={t('Paths into and out of it are removed. Linked agents stay linked.', 'تُزال المسارات المؤدية إليها ومنها، وتبقى الوكلاء المرتبطة.')} confirmLabel={t('Delete step', 'حذف الخطوة')}
        onConfirm={async () => { await act(() => removeStep(wf.id, s.id), t('Step deleted.', 'حُذفت الخطوة.')); onClose(true); }} />
    </>
  );
}

