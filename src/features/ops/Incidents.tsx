import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { MoreHorizontal, ShieldAlert } from 'lucide-react';
import {
  Button, Checkbox, DataTable, Dialog, DotHeatmap, EmptyState, Field, FilterBar, IconButton, IdText, ImpactSummary, InlineAlert, Input, LedgerTimeline,
  Link, ListRow, Menu, PageHeader, PersonPicker, ProgressMeter, Radio, RelativeTime, Select, StatusText, Tabs, Textarea, TextButton,
  type DataTableColumn, type DirectoryEntry,
} from '@auton/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { AGENTS, agent } from '../../api/fixtures/agents';
import { TEAMS } from '../../api/fixtures/org';
import {
  closeIncident, confirmGateways, getIncident, getIncidents, openIncident, resumeAgent, resumeAll, reviewSignal, saveReview, setIncidentState, stopAgents, stopAll,
} from './api';
import { useDirectory } from './Knowledge';
import type { Incident, OrgStop, Severity, Signal, StopMode, StoppedAgent } from './types';
import { AgentName, PersonName, Section, Tone, forced, useAct, useNames, useWords, agentsAr, agentsEn, useText } from './ui';

type Tab = 'signals' | 'incidents' | 'stopped';
const incId = (id: string) => id.replace('inc_', 'INC-');

function useAgentEntries(): DirectoryEntry[] {
  const bi = useBi();
  const n = useNames();
  return AGENTS.filter((a) => a.status !== 'archived').map((a) => ({ id: a.id, type: 'agent' as const, name: bi(a.name), team: n.team(a.teamId) }));
}

// ---------- dialogs ----------
export function OpenIncidentDialog({ open, onOpenChange, signals }: { open: boolean; onOpenChange: (o: boolean) => void; signals: Signal[] }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const nav = useNavigate();
  const act = useAct();
  const entries = useAgentEntries();
  const first = signals[0];
  const [title, setTitle] = useState(first ? bi(first.reason) : '');
  const [sev, setSev] = useState<Severity>(signals.some((s) => s.severity === 'high') ? 'high' : 'medium');
  const [agents, setAgents] = useState<string[]>([...new Set(signals.map((s) => s.agentId))]);
  const [pause, setPause] = useState(true);
  const [reason, setReason] = useState('');
  const owners = [...new Set(agents.map((a) => agent(a)?.ownerId).filter(Boolean))] as string[];
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} size="lg" title={t('Open incident', 'فتح حادثة')}
      confirmLabel={pause && agents.length ? t('Open and pause agents', 'فتح وإيقاف الوكلاء') : t('Open incident', 'فتح حادثة')} pendingLabel={t('Opening', 'جارٍ الفتح')}
      confirmDisabled={!title.trim() || (pause && !reason.trim())}
      onConfirm={async () => { const inc = await act(() => openIncident({ title: { en: title, ar: title }, severity: sev, signalIds: signals.map((s) => s.id), agentIds: agents, pause, reason: reason || title }), t('Incident opened.', 'فُتحت الحادثة.')); if (inc) nav(`/admin/incidents/${inc.id}`); }}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Title', 'العنوان')}><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field as="group" label={t('Severity', 'الخطورة')}>
          <Radio orientation="horizontal" value={sev} onValueChange={(v) => setSev(v as Severity)} options={(['high', 'medium', 'low'] as const).map((s) => ({ value: s, label: w.severity[s][0] }))} />
        </Field>
        {signals.length > 0 && (
          <div className="flex flex-col gap-s2">
            <span className="text-label text-fg-primary">{t(`Signals included, ${signals.length}`, `المؤشرات المشمولة، ${signals.length}`)}</span>
            <ul className="m-0 flex list-none flex-col p-0">{signals.slice(0, 4).map((s) => <ListRow key={s.id} locale={lang} title={bi(s.reason)} meta={[w.signal[s.type], n.agent(s.agentId)]} trailing={<RelativeTime date={s.at} locale={lang} />} />)}</ul>
          </div>
        )}
        <Field label={t('Agents involved', 'الوكلاء المعنيون')}>
          <PersonPicker kind="any" multiple entries={entries} value={agents} onValueChange={(v) => setAgents((v as string[]) ?? [])} locale={lang} />
        </Field>
        <Checkbox checked={pause} onCheckedChange={(v) => setPause(v === true)} label={t('Pause the agents involved now', 'إيقاف الوكلاء المعنيين الآن')}
          hint={t('Runs stop with their state. Waiting decisions are held.', 'تتوقف عمليات التشغيل مع حفظ حالتها، وتُعلَّق القرارات المنتظرة.')} />
        {pause && <Field label={t('Reason for the pause', 'سبب الإيقاف')} hint={t('Owners see it.', 'يراه المالكون.')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow /></Field>}
        <p className="m-0 text-body-sm text-fg-secondary">{t(`Admins and ${owners.length ? owners.map((o) => n.person(o)).join(', ') : 'the agent owners'} are notified.`, `يُبلَّغ المسؤولون و${owners.length ? owners.map((o) => n.person(o)).join('، ') : 'مالكو الوكلاء'}.`)}</p>
      </div>
    </Dialog>
  );
}

export function StopDialog({ open, onOpenChange, preset }: { open: boolean; onOpenChange: (o: boolean) => void; preset?: string[] }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  const entries = useAgentEntries();
  const [scope, setScope] = useState<'agents' | 'team' | 'all'>('agents');
  const [ids, setIds] = useState<string[]>(preset ?? []);
  const [team, setTeam] = useState('');
  const [mode, setMode] = useState<StopMode>('stop');
  const [reason, setReason] = useState('');
  const live = AGENTS.filter((a) => a.status === 'published' || a.status === 'testing');
  const targets = scope === 'all' ? live.map((a) => a.id) : scope === 'team' ? live.filter((a) => a.teamId === team).map((a) => a.id) : ids;
  const runs = targets.reduce((s, a) => s + Math.ceil((agent(a)?.runs7d ?? 0) / 60), 0);
  const phrase = t('STOP ALL', 'إيقاف الكل');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} tone="danger" locale={lang} size="lg"
      title={scope === 'all' ? t('Stop all agents?', 'إيقاف كل الوكلاء؟') : t('Stop agents?', 'إيقاف الوكلاء؟')}
      description={t('Applies at every gateway within seconds. Runs stop with their state. Waiting decisions are held so no one can approve them.', 'يُطبَّق في كل البوابات خلال ثوانٍ. تتوقف عمليات التشغيل مع حفظ حالتها، وتُعلَّق القرارات المنتظرة فلا يعتمدها أحد.')}
      confirmLabel={scope === 'all' ? t('Stop all agents', 'إيقاف كل الوكلاء') : mode === 'quarantine' ? t('Quarantine', 'عزل') : t('Stop agents', 'إيقاف الوكلاء')}
      pendingLabel={t('Stopping', 'جارٍ الإيقاف')} confirmText={scope === 'all' ? phrase : undefined} confirmDisabled={!targets.length || !reason.trim()}
      onConfirm={() => scope === 'all'
        ? act(() => stopAll(reason), t('Stop sent to every gateway.', 'أُرسل الإيقاف إلى كل البوابات.'))
        : act(() => stopAgents({ agentIds: targets, mode, reason }), t(`${agentsEn(targets.length)} stopped at all 12 gateways.`, `أُوقف ${agentsAr(targets.length)} في البوابات الـ12 كلها.`))}>
      <div className="flex flex-col gap-s5">
        <Field as="group" label={t('What to stop', 'ما يُوقف')}>
          <Radio value={scope} onValueChange={(v) => setScope(v as typeof scope)} options={[
            { value: 'agents', label: t('Chosen agents', 'وكلاء محددون') },
            { value: 'team', label: t("A team's agents", 'وكلاء فريق') },
            { value: 'all', label: t('Every agent in the organisation', 'كل وكلاء المنظمة') },
          ]} />
        </Field>
        {scope === 'agents' && <Field label={t('Agents', 'الوكلاء')}><PersonPicker kind="any" multiple entries={entries} value={ids} onValueChange={(v) => setIds((v as string[]) ?? [])} locale={lang} /></Field>}
        {scope === 'team' && <Field label={t('Team', 'الفريق')}><Select value={team} onChange={(e) => setTeam(e.target.value)} placeholder={t('Choose a team', 'اختر فريقًا')} width="full">{TEAMS.map((x) => <option key={x.id} value={x.id}>{bi(x.name)}</option>)}</Select></Field>}
        {scope !== 'all' && (
          <Field as="group" label={t('How', 'الطريقة')}>
            <Radio value={mode} onValueChange={(v) => setMode(v as StopMode)} options={[
              { value: 'stop', label: t('Stop', 'إيقاف') },
              { value: 'quarantine', label: t('Quarantine for inspection', 'عزل للفحص'), hint: t('Kept as is. Only admins can run or edit it.', 'يبقى كما هو، ولا يشغّله أو يعدّله إلا المسؤولون.') },
            ]} />
          </Field>
        )}
        <ImpactSummary heading={false} density="full" locale={lang} items={[
          { kind: 'agents', direction: 'stop', count: targets.length, severity: scope === 'all' ? 'danger' : 'warning', load: async () => targets.map((a) => ({ id: a, name: n.agent(a), agentId: a, kind: 'agent' as const, context: n.person(agent(a)?.ownerId) })) },
          { kind: 'runs', direction: 'pause', count: runs },
          { kind: 'decisions', direction: 'pause', count: Math.ceil(runs / 3) },
        ]} />
        <Field label={t('Reason', 'السبب')} hint={t('Owners and the ledger see it.', 'يراه المالكون ويُسجَّل في السجل.')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow /></Field>
      </div>
    </Dialog>
  );
}

function ResumeDialog({ s, open, onOpenChange }: { s?: StoppedAgent; open: boolean; onOpenChange: (o: boolean) => void }) {
  const tx = useText();
  const t = useT();
  const lang = useLang();
  const n = useNames();
  const act = useAct();
  const dir = useDirectory();
  const { user } = useSession();
  const [approver, setApprover] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [held, setHeld] = useState<'keep' | 'cancel'>('keep');
  const all = !s;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang}
      title={all ? t('Resume all agents?', 'استئناف كل الوكلاء؟') : t(`Resume ${n.agent(s!.agentId)}?`, `استئناف ${n.agent(s!.agentId)}؟`)}
      description={all ? undefined : t(`Stopped by ${n.person(s!.by)}: "${tx(s!.reason)}"`, `أوقفه ${n.person(s!.by)}: «${tx(s!.reason)}»`)}
      confirmLabel={t('Resume', 'استئناف')} pendingLabel={t('Resuming', 'جارٍ الاستئناف')} confirmDisabled={!approver || !reason.trim()}
      onConfirm={() => all ? act(() => resumeAll(reason, approver!), t('Agents resumed at all gateways.', 'استُؤنف عمل الوكلاء في كل البوابات.'))
        : act(() => resumeAgent(s!.agentId, approver!, reason, held), t(`${n.agent(s!.agentId)} resumed.`, `استُؤنف ${n.agent(s!.agentId)}.`))}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Who approves the resume', 'من يوافق على الاستئناف')} hint={t('A second admin. Not the person who stopped it.', 'مسؤول ثانٍ غير من أوقفه.')}>
          <PersonPicker entries={dir} value={approver} onValueChange={(v) => setApprover(v as string | null)} exclude={[user?.id ?? '', s?.by ?? ''].filter(Boolean)} locale={lang} />
        </Field>
        {!all && (
          <Field as="group" label={t('Held decisions', 'القرارات المعلّقة')}>
            <Radio value={held} onValueChange={(v) => setHeld(v as 'keep' | 'cancel')} options={[
              { value: 'keep', label: t(`Keep ${s!.decisionsHeld} decidable`, `إبقاء ${s!.decisionsHeld} قابلة للبت`) },
              { value: 'cancel', label: t('Cancel them', 'إلغاؤها') },
            ]} />
          </Field>
        )}
        <Field label={t('Reason', 'السبب')} hint={t('Recorded in the ledger.', 'يُسجَّل في السجل.')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow /></Field>
      </div>
    </Dialog>
  );
}

/** Per-gateway confirmation after an organisation stop (S2.4, P9.4). */
function KillSwitchStatus({ stop, canAct }: { stop: OrgStop; canAct: boolean }) {
  const tx = useText();
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const qc = useQueryClient();
  const [state, setState] = useState(stop);
  const [retried, setRetried] = useState<string[]>([]);
  const [resume, setResume] = useState(false);
  useEffect(() => {
    let step = state.gateways.filter((g) => g.confirmed).length;
    const id = window.setInterval(() => {
      step += 1;
      setState(confirmGateways(step, retried));
      if (step >= 12) { window.clearInterval(id); qc.invalidateQueries({ queryKey: ['ops'] }); }
    }, 220);
    return () => window.clearInterval(id);
  }, [retried]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = state.gateways.filter((g) => g.confirmed).length;
  const missing = state.gateways.filter((g) => !g.confirmed);
  return (
    <section aria-labelledby="ks" className="flex flex-col gap-s4">
      <InlineAlert tone="danger" locale={lang} live="assertive"
        message={t(`All agents stopped by ${n.person(stop.by)}: "${tx(stop.reason)}". Everyone sees "Agents are paused by your admins".`, `أوقف ${n.person(stop.by)} كل الوكلاء: «${tx(stop.reason)}». يرى الجميع «أوقف المسؤولون الوكلاء مؤقتًا».`)}
        action={canAct ? { label: t('Resume all', 'استئناف الكل'), onSelect: () => setResume(true) } : undefined} />
      <h2 id="ks" className="sr-only">{t('Kill switch status', 'حالة مفتاح الإيقاف')}</h2>
      <ProgressMeter live locale={lang} label={t('Stop in force at gateways', 'سريان الإيقاف في البوابات')} total={12}
        parts={[{ key: 'c', label: t('In force', 'سارٍ'), count: done, tone: done === 12 ? 'success' : 'neutral' }]}
        meta={done === 12 ? <StatusText tone="success" emphasis>{t('Stopped at all 12 gateways.', 'توقّف في جميع البوابات الـ12.')}</StatusText> : undefined} />
      {missing.length > 0 && missing.length < 12 && (
        <ul aria-live="polite" className="m-0 flex list-none flex-col p-0">
          {missing.map((g) => <ListRow key={g.id} locale={lang} title={<bdi dir="ltr">{g.name}</bdi>} meta={[bi(g.city)]} trailing={<span className="flex items-center gap-s4"><StatusText tone="warning">{t('Not confirmed', 'لم يتأكد')}</StatusText>
              {canAct && <TextButton onClick={() => setRetried([...retried, g.id])}>{t(`Retry ${g.name}`, `إعادة المحاولة مع ${g.name}`)}</TextButton>}</span>} />)}
        </ul>
      )}
      {resume && <ResumeDialog open onOpenChange={(o) => !o && setResume(false)} />}
    </section>
  );
}

// ---------- list page ----------
export function IncidentsPage({ tab = 'signals' }: { tab?: Tab }) {
  const tx = useText();
  const nav = useNavigate();
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const act = useAct();
  const { has } = useSession();
  const admin = has('admin');
  const q = useApi(['ops', 'incidents'], getIncidents);
  const [sel, setSel] = useState<string[]>([]);
  const [openInc, setOpenInc] = useState<Signal[] | null>(null);
  const [stop, setStop] = useState(false);
  const [resume, setResume] = useState<StoppedAgent | null>(null);
  const [filters, setFilters] = useState<Record<string, string[]>>({});

  return (
    <Shell title={t('Incidents', 'الحوادث')} breadcrumbs={[{ label: t('Overview', 'نظرة عامة'), href: '/admin' }, { label: t('Incidents', 'الحوادث') }]}>
      <Async q={q} what={{ en: 'incidents', ar: 'الحوادث' }}>
        {(d) => {
          const openIncs = d.incidents.filter((i) => i.state !== 'closed');
          const unopened = d.signals.filter((s) => s.severity === 'high' && !s.incidentId && !s.reviewed);
          const signals = forced('empty') ? [] : d.signals.filter((s) => (!filters.type?.length || filters.type.includes(s.type)) && (!filters.severity?.length || filters.severity.includes(s.severity)));
          const heat = heatOf(d.signals);
          const sigCols: DataTableColumn<Signal>[] = [
            { id: 'at', header: t('Time', 'الوقت'), width: 110, sortValue: (s) => s.at, list: 'meta', cell: (s) => <RelativeTime date={s.at} locale={lang} tone="inherit" /> },
            { id: 'type', header: t('Type', 'النوع'), width: 110, sortValue: (s) => s.type, list: 'none', cell: (s) => w.signal[s.type] },
            { id: 'agent', header: t('Agent', 'الوكيل'), width: 170, sortValue: (s) => n.agent(s.agentId), list: 'meta',
              cell: (s) => <span className="flex min-w-0 flex-col"><AgentName id={s.agentId} /><span className="truncate text-caption text-fg-tertiary">{t(`Owner ${n.person(agent(s.agentId)?.ownerId)}`, `المالك ${n.person(agent(s.agentId)?.ownerId)}`)}</span></span> },
            { id: 'reason', header: t('What happened', 'ما حدث'), width: 220, list: 'title', cell: (s) => <span className="flex min-w-0 flex-col"><bdi dir="auto" className="truncate">{bi(s.reason)}</bdi><span className="truncate text-caption text-fg-tertiary">{bi(s.step)}</span></span> },
            { id: 'sev', header: t('Severity', 'الخطورة'), width: 100, sortValue: (s) => ['high', 'medium', 'low'].indexOf(s.severity), list: 'none', cell: (s) => <Tone v={w.severity[s.severity]} /> },
            { id: 'status', header: t('Status', 'الحالة'), width: 200, list: 'trailing',
              cell: (s) => s.incidentId ? <Link href={`/admin/incidents/${s.incidentId}`}>{incId(s.incidentId)}</Link>
                : s.reviewed ? <StatusText tone="muted">{t('Reviewed', 'رُوجع')}</StatusText>
                : s.escalateAt ? <StatusText tone="warning" detail={<>{t(`alerting ${n.person(s.escalateTo)}`, `يُنبَّه ${n.person(s.escalateTo)}`)} <RelativeTime date={s.escalateAt} locale={lang} tone="inherit" tense="future" /></>}>{t('Not opened', 'لم يُفتح')}</StatusText>
                : <StatusText tone="neutral">{t('New', 'جديد')}</StatusText> },
            { id: 'run', header: t('Run', 'التشغيل'), width: 100, priority: 'low', list: 'none', cell: (s) => <IdText value={s.runId} copyable={false} locale={lang} /> },
          ];
          const incCols: DataTableColumn<Incident>[] = [
            { id: 'title', header: t('Incident', 'الحادثة'), width: 300, sortValue: (i) => bi(i.title), list: 'title', cell: (i) => <span className="flex min-w-0 flex-col"><bdi dir="auto" className="truncate">{bi(i.title)}</bdi><span className="font-mono text-caption text-fg-tertiary">{incId(i.id)}</span></span> },
            { id: 'state', header: t('State', 'الحالة'), width: 130, sortValue: (i) => ['open', 'monitoring', 'closed'].indexOf(i.state), list: 'trailing', cell: (i) => <IncState i={i} /> },
            { id: 'sev', header: t('Severity', 'الخطورة'), width: 110, sortValue: (i) => ['high', 'medium', 'low'].indexOf(i.severity), list: 'meta', cell: (i) => <Tone v={w.severity[i.severity]} /> },
            { id: 'owner', header: t('Owner', 'المسؤول'), width: 180, sortValue: (i) => n.person(i.ownerId), list: 'meta', cell: (i) => <PersonName id={i.ownerId} /> },
            { id: 'opened', header: t('Opened', 'فُتحت'), width: 130, sortValue: (i) => i.openedAt, list: 'none', cell: (i) => <RelativeTime date={i.openedAt} locale={lang} tone="inherit" /> },
            { id: 'held', header: t('Runs held', 'تشغيل معلّق'), width: 110, align: 'end', priority: 'low', sortValue: (i) => i.runsHeld, list: 'none', cell: (i) => <span className="tabular-nums">{i.state === 'closed' ? 0 : i.runsHeld}</span> },
          ];
          const stopCols: DataTableColumn<StoppedAgent>[] = [
            { id: 'agent', header: t('Agent', 'الوكيل'), width: 200, sortValue: (s) => n.agent(s.agentId), list: 'title', cell: (s) => <AgentName id={s.agentId} /> },
            { id: 'mode', header: t('State', 'الحالة'), width: 200, list: 'trailing', cell: (s) => <span className="flex flex-col">{s.mode === 'quarantine' ? <StatusText tone="danger">{t('Quarantined', 'معزول')}</StatusText> : <StatusText tone="danger">{t('Stopped by admin', 'أوقفه مسؤول')}</StatusText>}
              {s.resume?.state === 'declined' && <span className="text-caption text-status-danger-text">{t(`Resume declined: ${tx(s.resume.reason)}`, `رُفض الاستئناف: ${tx(s.resume.reason)}`)}</span>}</span> },
            { id: 'by', header: t('Stopped by', 'أوقفه'), width: 180, sortValue: (s) => n.person(s.by), list: 'meta', cell: (s) => <span className="flex flex-col"><PersonName id={s.by} /><RelativeTime date={s.at} locale={lang} /></span> },
            { id: 'reason', header: t('Reason', 'السبب'), width: 260, list: 'none', cell: (s) => <bdi dir="auto" className="line-clamp-2">{tx(s.reason)}</bdi> },
            { id: 'runs', header: t('Runs held', 'تشغيل معلّق'), width: 100, align: 'end', sortValue: (s) => s.runsHeld, list: 'meta', cell: (s) => <span className="tabular-nums">{s.runsHeld}</span> },
            { id: 'dec', header: t('Decisions held', 'قرارات معلّقة'), width: 120, align: 'end', priority: 'low', sortValue: (s) => s.decisionsHeld, list: 'none', cell: (s) => <span className="tabular-nums">{s.decisionsHeld}</span> },
          ];
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Incidents', 'الحوادث')}
                facts={[
                  { label: t('Open incidents', 'حوادث مفتوحة'), value: openIncs.length, numeric: true },
                  { label: t('High severity not opened', 'عالية الخطورة لم تُفتح'), value: unopened.length ? <StatusText tone="danger">{unopened.length}</StatusText> : 0, numeric: true },
                  { label: t('Agents stopped', 'وكلاء متوقفون'), value: d.stopped.length, numeric: true },
                  { label: t('Kill switch', 'مفتاح الإيقاف'), value: d.orgStop.active ? <StatusText tone="danger">{t('All agents stopped', 'كل الوكلاء متوقفون')}</StatusText> : t('Not in use', 'غير مستخدم') },
                ]}
                actions={admin ? <>
                  <Button variant="primary" onClick={() => setOpenInc(d.signals.filter((s) => sel.includes(s.id)))}>{t('Open incident', 'فتح حادثة')}</Button>
                  <Button variant="danger" onClick={() => setStop(true)} disabled={d.orgStop.active}>{t('Stop agents', 'إيقاف الوكلاء')}</Button>
                </> : undefined} />
              {!admin && <InlineAlert tone="neutral" locale={lang} message={t('Read only. Only customer admins can stop all agents.', 'للقراءة فقط، ولا يوقف كل الوكلاء إلا مسؤولو العميل.')} />}
              {d.orgStop.active && <KillSwitchStatus stop={d.orgStop} canAct={admin} />}
              {unopened.map((s) => <InlineAlert key={s.id} tone="danger" locale={lang} action={admin ? { label: t('Open incident', 'فتح حادثة'), onSelect: () => setOpenInc([s]) } : undefined}
                message={t(`${w.signal[s.type]} on ${n.agent(s.agentId)}, a high-risk agent: ${bi(s.reason)}. Not opened yet. ${n.person(s.escalateTo)} is alerted next.`, `${w.signal[s.type]} على ${n.agent(s.agentId)}، وهو وكيل عالي المخاطر: ${bi(s.reason)}. لم يُفتح بعد، ويُنبَّه ${n.person(s.escalateTo)} تاليًا.`)} />)}
              <Tabs as="nav" label={t('Incident views', 'عروض الحوادث')} value={tab} items={[
                { value: 'signals', label: t('Signals', 'المؤشرات'), href: '/admin/incidents', count: d.signals.filter((s) => !s.reviewed && !s.incidentId).length },
                { value: 'incidents', label: t('Incidents', 'الحوادث'), href: '/admin/incidents/list', count: openIncs.length },
                { value: 'stopped', label: t('Stopped agents', 'الوكلاء المتوقفون'), href: '/admin/incidents/stopped', count: d.stopped.length },
              ]} />
              {tab === 'signals' && (
                <div className="flex flex-col gap-s6">
                  <DotHeatmap label={t('Blocks, denials and failures per day', 'الحظر والرفض والإخفاقات يوميًا')} unit={t('signals', 'مؤشرات')} hue="value" weeks={12} region="SA" data={heat} locale={lang} hero={false}
                    updatedAt={forced('stale') ? new Date(Date.now() - 6 * 60e3) : new Date()} />
                  <DataTable label={t('Signals', 'المؤشرات')} locale={lang} columns={sigCols} rows={signals} getRowId={(s) => s.id} rowLabel={(s) => bi(s.reason)} paging="none"
                    selectable={admin} selected={sel} onSelectedChange={setSel} isRowSelectable={(s) => !s.incidentId}
                    bulkActions={[
                      { id: 'open', label: t(`Open incident with ${sel.length}`, `فتح حادثة بـ ${sel.length}`), variant: 'primary', run: () => setOpenInc(d.signals.filter((s) => sel.includes(s.id))) },
                      { id: 'rev', label: t('Mark reviewed', 'تعليم كمراجَع'), run: () => { sel.forEach((id) => act(() => reviewSignal(id), t('Marked reviewed.', 'عُلّم كمراجَع.'))); setSel([]); } },
                    ]}
                    rowActions={admin ? (s) => s.incidentId ? [{ label: t('Open incident', 'فتح الحادثة'), href: `/admin/incidents/${s.incidentId}` }] : [
                      { label: t('Open incident', 'فتح حادثة'), onSelect: () => setOpenInc([s]) },
                      { label: t('Mark reviewed', 'تعليم كمراجَع'), onSelect: () => act(() => reviewSignal(s.id), t('Marked reviewed.', 'عُلّم كمراجَع.')) },
                      { label: t('Open run', 'فتح التشغيل'), href: `/runs/${s.runId}` },
                    ] : undefined}
                    toolbar={<SignalFilters filters={filters} setFilters={setFilters} count={signals.length} total={d.signals.length} />}
                    empty={<EmptyState kind="none-today" locale={lang} icon={ShieldAlert} title={t('No blocks or failures in the last 7 days.', 'لا حظر ولا إخفاقات خلال آخر 7 أيام.')} />} />
                </div>
              )}
              {tab === 'incidents' && (
                <DataTable label={t('Incidents', 'الحوادث')} locale={lang} columns={incCols} rows={d.incidents} getRowId={(i) => i.id} rowLabel={(i) => bi(i.title)} paging="none"
                  onNavigate={nav} rowHref={(i) => `/admin/incidents/${i.id}`} defaultSort={{ id: 'state', direction: 'asc' }}
                  empty={<EmptyState kind="none-today" locale={lang} title={t('No incidents', 'لا حوادث')} description={t('Open one from a signal when something needs a response.', 'افتح حادثة من مؤشر حين يستدعي أمر استجابة.')} />} />
              )}
              {tab === 'stopped' && (
                <DataTable label={t('Stopped agents', 'الوكلاء المتوقفون')} locale={lang} columns={stopCols} rows={d.stopped} getRowId={(s) => s.agentId} rowLabel={(s) => n.agent(s.agentId)} paging="none"
                  rowActions={admin ? (s) => [{ label: t('Resume', 'استئناف'), onSelect: () => setResume(s) }, ...(s.incidentId ? [{ label: t('Open incident', 'فتح الحادثة'), href: `/admin/incidents/${s.incidentId}` }] : [])] : undefined}
                  empty={<EmptyState kind="none-today" locale={lang} title={t('No agents stopped', 'لا وكلاء متوقفون')} />} />
              )}
              {openInc && <OpenIncidentDialog open signals={openInc} onOpenChange={(o) => { if (!o) { setOpenInc(null); setSel([]); } }} />}
              <StopDialog open={stop} onOpenChange={setStop} />
              {resume && <ResumeDialog s={resume} open onOpenChange={(o) => !o && setResume(null)} />}
            </div>
          );
        }}
      </Async>
    </Shell>
  );
}

/** Signals per day for the last 12 weeks: fixtures for recent days plus a quiet history (missing days stay gaps). */
function heatOf(signals: Signal[]) {
  {
    const out: { date: Date; value: number | null }[] = [];
    for (let i = 83; i >= 0; i--) {
      const d = new Date(Date.now() - i * 864e5);
      const recent = signals.filter((s) => Math.floor((Date.now() - +new Date(s.at)) / 864e5) === i).length;
      out.push({ date: d, value: i === 40 || i === 41 ? null : recent + ((i * 7) % 5 === 0 ? 3 : (i * 3) % 4) });
    }
    return out;
  }
}

function SignalFilters({ filters, setFilters, count, total }: { filters: Record<string, string[]>; setFilters: (v: Record<string, string[]>) => void; count: number; total: number }) {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  return (
    <FilterBar label={t('Filter signals', 'تصفية المؤشرات')} locale={lang} count={count} total={total} noun={{ one: t('signal', 'مؤشر'), other: t('signals', 'مؤشرات') }}
      filters={[
        { id: 'type', label: t('Type', 'النوع'), multiple: true, options: (Object.keys(w.signal) as Signal['type'][]).map((x) => ({ value: x, label: w.signal[x] })) },
        { id: 'severity', label: t('Severity', 'الخطورة'), multiple: true, options: (['high', 'medium', 'low'] as const).map((x) => ({ value: x, label: w.severity[x][0] })) },
      ]}
      value={filters} onValueChange={setFilters} stale={forced('stale') ? { label: t('Signals updated 6 min ago', 'آخر تحديث للمؤشرات قبل 6 دقائق'), onRefresh: () => location.reload() } : undefined} />
  );
}

function IncState({ i }: { i: Incident }) {
  const t = useT();
  return i.state === 'open' ? <StatusText tone="danger">{t('Open', 'مفتوحة')}</StatusText> : i.state === 'monitoring' ? <StatusText tone="warning">{t('Monitoring', 'قيد المتابعة')}</StatusText> : <StatusText tone="muted">{t('Closed', 'مغلقة')}</StatusText>;
}

// ---------- incident page ----------
function CloseDialog({ i, stopped, open, onOpenChange }: { i: Incident; stopped: StoppedAgent[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const n = useNames();
  const act = useAct();
  const paused = i.agentIds.filter((a) => stopped.some((s) => s.agentId === a));
  const [outcome, setOutcome] = useState('');
  const [release, setRelease] = useState<string[]>(paused);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t(`Close ${incId(i.id)}?`, `إغلاق ${incId(i.id)}؟`)}
      confirmLabel={t('Close incident', 'إغلاق الحادثة')} pendingLabel={t('Closing', 'جارٍ الإغلاق')} confirmDisabled={!outcome.trim()}
      onConfirm={() => act(() => closeIncident(i.id, outcome, release), t(`Incident closed. ${agentsEn(release.length)} released.`, `أُغلقت الحادثة وأُطلق ${agentsAr(release.length)}.`))}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Outcome', 'النتيجة')} hint={t('What happened and what was done.', 'ما حدث وما اتُّخذ.')}><Textarea value={outcome} onChange={(e) => setOutcome(e.target.value)} autoGrow /></Field>
        {paused.length > 0 && (
          <Field as="group" label={t('Release paused agents', 'إطلاق الوكلاء المتوقفين')} hint={t('Recorded with your name and the outcome as the reason.', 'يُسجَّل باسمك مع النتيجة سببًا.')}>
            <div className="flex flex-col gap-s2">{paused.map((a) => <Checkbox key={a} label={n.agent(a)} checked={release.includes(a)} onCheckedChange={(v) => setRelease(v ? [...release, a] : release.filter((x) => x !== a))} />)}</div>
          </Field>
        )}
      </div>
    </Dialog>
  );
}

function ReviewForm({ i }: { i: Incident }) {
  const t = useT();
  const act = useAct();
  const [r, setR] = useState({ cause: '', change: '', followUp: '' });
  return (
    <form className="flex max-w-[44rem] flex-col gap-s5" onSubmit={(e) => { e.preventDefault(); act(() => saveReview(i.id, r), t('Review saved.', 'حُفظت المراجعة.')); }}>
      <Field label={t('Cause', 'السبب الجذري')}><Textarea value={r.cause} onChange={(e) => setR({ ...r, cause: e.target.value })} autoGrow /></Field>
      <Field label={t('What changed', 'ما تغيّر')}><Textarea value={r.change} onChange={(e) => setR({ ...r, change: e.target.value })} autoGrow /></Field>
      <Field label={t('Follow up', 'المتابعة')} optional><Textarea value={r.followUp} onChange={(e) => setR({ ...r, followUp: e.target.value })} autoGrow /></Field>
      <div><Button type="submit" variant="secondary" disabled={!r.cause.trim() || !r.change.trim()}>{t('Save review', 'حفظ المراجعة')}</Button></div>
    </form>
  );
}

export function IncidentPage() {
  const tx = useText();
  const { id = '' } = useParams();
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const act = useAct();
  const { has } = useSession();
  const admin = has('admin');
  const q = useApi(['ops', 'incident', id], () => getIncident(id));
  const [close, setClose] = useState(false);
  const [stop, setStop] = useState(false);
  const title = q.data ? bi(q.data.incident.title) : incId(id);
  return (
    <Shell title={title} breadcrumbs={[{ label: t('Incidents', 'الحوادث'), href: '/admin/incidents/list' }, { label: incId(id) }]}>
      <Async q={q} what={{ en: 'this incident', ar: 'هذه الحادثة' }}>
        {({ incident: i, signals, stopped }) => (
          <div className="flex flex-col gap-s6">
            <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={bi(i.title)}
              facts={[
                { label: t('State', 'الحالة'), value: <IncState i={i} /> },
                { label: t('Severity', 'الخطورة'), value: <Tone v={w.severity[i.severity]} /> },
                { label: t('Owner', 'المسؤول'), value: <PersonName id={i.ownerId} /> },
                { label: t('Opened', 'فُتحت'), value: <span>{n.person(i.openedBy)} · <RelativeTime date={i.openedAt} locale={lang} tone="inherit" /></span> },
                { label: t('ID', 'المعرّف'), value: <IdText value={incId(i.id)} locale={lang} /> },
              ]}
              actions={admin && i.state !== 'closed' ? <>
                <Button variant="primary" onClick={() => setClose(true)}>{t('Close incident', 'إغلاق الحادثة')}</Button>
                <Menu align="end" trigger={<IconButton icon={MoreHorizontal} size="sm" label={t('More actions for this incident', 'إجراءات أخرى لهذه الحادثة')} />} items={[
                  i.state === 'open' ? { label: t('Move to monitoring', 'نقل إلى المتابعة'), onSelect: () => act(() => setIncidentState(i.id, 'monitoring'), t('Moved to monitoring.', 'نُقلت إلى المتابعة.')) }
                    : { label: t('Back to open', 'إعادة إلى مفتوحة'), onSelect: () => act(() => setIncidentState(i.id, 'open'), t('Reopened.', 'أُعيد فتحها.')) },
                  { type: 'separator' },
                  { label: t('Stop more agents', 'إيقاف وكلاء آخرين'), tone: 'danger', onSelect: () => setStop(true) },
                ]} />
              </> : undefined} />

            {i.state === 'closed' && <InlineAlert tone="neutral" locale={lang} message={t(`Closed by ${n.person(i.closedBy)}. ${agentsEn(i.releasedAgents?.length ?? 0)} released with this outcome: "${i.outcome}"`, `أغلقها ${n.person(i.closedBy)} وأطلق ${agentsAr(i.releasedAgents?.length ?? 0)} بهذه النتيجة: «${i.outcome}»`)} />}

            <Section first title={t('Agents involved', 'الوكلاء المعنيون')} id="agents" count={i.agentIds.length}>
              <ul className="m-0 flex list-none flex-col p-0">
                {i.agentIds.map((a) => { const s = stopped.find((x) => x.agentId === a); return (
                  <ListRow key={a} locale={lang} href={`/admin/agents/${a}`} title={<AgentName id={a} />} meta={[t(`Owner ${n.person(agent(a)?.ownerId)}`, `المالك ${n.person(agent(a)?.ownerId)}`)]}
                    trailing={s ? <StatusText tone="danger" detail={t(`${s.runsHeld} runs held`, `${s.runsHeld} تشغيل معلّق`)}>{s.mode === 'quarantine' ? t('Quarantined', 'معزول') : t('Paused', 'متوقف')}</StatusText>
                      : i.releasedAgents?.includes(a) ? <StatusText tone="success">{t('Released', 'أُطلق')}</StatusText> : <StatusText tone="neutral">{t('Running', 'يعمل')}</StatusText>} />); })}
              </ul>
            </Section>

            <Section title={t('Impact', 'الأثر')} id="impact">
              <ImpactSummary heading={false} locale={lang} readOnly={i.state === 'closed'} items={[
                { kind: 'agents', direction: 'pause', count: i.state === 'closed' ? 0 : i.agentIds.filter((a) => stopped.some((s) => s.agentId === a)).length },
                { kind: 'runs', direction: 'pause', count: i.state === 'closed' ? 0 : i.runsHeld },
                { kind: 'decisions', direction: 'pause', count: i.state === 'closed' ? 0 : i.decisionsHeld, severity: i.decisionsHeld && i.state !== 'closed' ? 'warning' : 'none' },
              ]} />
            </Section>

            <Section title={t('Signals', 'المؤشرات')} id="signals" count={signals.length}>
              <ul className="m-0 flex list-none flex-col p-0">{signals.map((s) => <ListRow key={s.id} locale={lang} href={`/runs/${s.runId}`} title={bi(s.reason)} meta={[w.signal[s.type], n.agent(s.agentId), s.runId]} trailing={<RelativeTime date={s.at} locale={lang} />} />)}</ul>
            </Section>

            <Section title={t('Notified', 'المُبلَّغون')} id="notified" count={i.notified.length}>
              <ul className="m-0 flex list-none flex-col p-0">
                {i.notified.map((p) => <ListRow key={p.id} locale={lang} title={<PersonName id={p.id} />} meta={[<span key="a">{t('Alerted', 'نُبّه')} <RelativeTime date={p.at} locale={lang} tone="inherit" /></span>]}
                  trailing={p.seen ? <StatusText tone="success" detail={<RelativeTime date={p.seen} locale={lang} tone="inherit" />}>{t('Seen', 'اطّلع')}</StatusText> : <StatusText tone="warning">{t('Not seen', 'لم يطّلع')}</StatusText>} />)}
              </ul>
            </Section>

            <Section title={t('Timeline', 'التسلسل الزمني')} id="timeline">
              <LedgerTimeline locale={lang} heading={false} density="compact" order="oldest" scope="workspace"
                entries={i.log.map((l, k) => ({ id: `${i.id}_${k}`, at: l.at, actor: { name: n.person(l.by), kind: 'person' as const }, sentence: bi(l.text) }))} />
            </Section>

            {i.state === 'closed' && (
              <Section title={t('Post-incident review', 'مراجعة ما بعد الحادثة')} id="review">
                {i.review ? (
                  <dl className="m-0 grid max-w-[60rem] gap-x-s6 gap-y-s4 min-[720px]:grid-cols-[12rem_minmax(0,1fr)]">
                    <dt className="text-label text-fg-secondary">{t('Cause', 'السبب الجذري')}</dt><dd className="m-0 text-body text-fg-primary">{tx(i.review.cause)}</dd>
                    <dt className="text-label text-fg-secondary">{t('What changed', 'ما تغيّر')}</dt><dd className="m-0 text-body text-fg-primary">{tx(i.review.change)}</dd>
                    <dt className="text-label text-fg-secondary">{t('Follow up', 'المتابعة')}</dt><dd className="m-0 text-body text-fg-primary">{tx(i.review.followUp) || '·'}</dd>
                    <dt className="text-label text-fg-secondary">{t('Written by', 'كتبها')}</dt><dd className="m-0 text-body text-fg-secondary">{n.person(i.review.by)} · <RelativeTime date={i.review.at} locale={lang} tone="inherit" /></dd>
                  </dl>
                ) : admin ? <ReviewForm i={i} /> : <p className="m-0 text-body-sm text-fg-tertiary">{t('No review written yet.', 'لم تُكتب مراجعة بعد.')}</p>}
              </Section>
            )}
            <CloseDialog i={i} stopped={stopped} open={close} onOpenChange={setClose} />
            <StopDialog open={stop} onOpenChange={setStop} />
          </div>
        )}
      </Async>
    </Shell>
  );
}
