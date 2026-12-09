import { useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router';
import { Ellipsis } from 'lucide-react';
import {
  Avatar, Button, DataTable, EmptyState, FactsRow, IconButton, IdText, InlineAlert, LedgerTimeline, Link, ListRow, Menu, Money, PageHeader, ProgressMeter,
  RelativeTime, Stat, StatusText, Tabs, TabsPanel, TextButton, type DataTableColumn, type LedgerEntry,
} from '@auton/ui';
import { CONNECTORS, GROUPS } from '../../api/fixtures/org';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { cancelTransfer, getAgent, listAgents, retryGateways } from './api';
import { AgentActionDialog, type AgentAction } from './AgentDialogs';
import { Page, inactive, statusTone, useCanAct, useNames, useRefresh, useTeamName, useWords } from './shared';
import type { AgentLink, AgentRun, AgentVersion, RegAgent } from './types';

type Detail = Awaited<ReturnType<typeof getAgent>>;

/** Admin agent detail (A3, S15): facts, access, connections, versions, runs, spend, linked agents, history; pause, stop, quarantine, transfer. */
export function AgentDetailScreen() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const q = useApi(['registry-agent', id], () => getAgent(id));
  const title = q.data ? bi(q.data.agent.name) : t('Agent', 'وكيل');
  return (
    <Page title={title} breadcrumbs={[{ label: t('Registry', 'سجل الوكلاء'), href: '/admin/agents' }, { label: title, loading: q.isLoading }]}>
      <Async q={q} what={{ en: 'this agent', ar: 'هذا الوكيل' }}>{(d) => <DetailBody d={d} />}</Async>
    </Page>
  );
}

function DetailBody({ d }: { d: Detail }) {
  const { agent: a } = d;
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const team = useTeamName();
  const w = useWords();
  const { canAct, me } = useCanAct();
  const refresh = useRefresh();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'access';
  const [dialog, setDialog] = useState<AgentAction | null>(null);
  const [retrying, setRetrying] = useState(false);
  const halted = a.status === 'stopped' || a.status === 'quarantined';
  const ownerGone = inactive(a.ownerId);
  const gwDone = a.gateways?.filter((g) => g.confirmed).length ?? 0;
  const gwTotal = a.gateways?.length ?? 0;
  const gwMissing = a.gateways?.filter((g) => !g.confirmed) ?? [];

  const primary = canAct && (halted || a.status === 'paused')
    ? <Button variant="primary" onClick={() => setDialog('resume')} data-open="resume">{t('Resume', 'استئناف')}</Button>
    : null;
  const headerActions = canAct ? (
    <>
      {!halted && a.status !== 'archived' && <Button variant="danger" onClick={() => setDialog('stop')} data-open="stop">{t('Stop agent', 'إيقاف الوكيل')}</Button>}
      <Button variant="secondary" onClick={() => setDialog('transfer')} data-open="transfer">{t('Transfer ownership', 'نقل الملكية')}</Button>
      {primary}
      <Menu align="end" trigger={<IconButton icon={Ellipsis} label={t(`More actions for ${bi(a.name)}`, `إجراءات أخرى لـ ${bi(a.name)}`)} />}
        items={[
          ...(a.status === 'live' || a.status === 'unreachable' ? [{ label: t('Pause', 'إيقاف مؤقت'), onSelect: () => setDialog('pause') }] : []),
          ...(!halted ? [{ label: t('Quarantine for inspection', 'عزل للفحص'), tone: 'danger' as const, onSelect: () => setDialog('quarantine') }] : []),
          { label: t('Archive', 'أرشفة'), tone: 'danger', onSelect: () => setDialog('archive') },
        ]} />
    </>
  ) : undefined;

  /** One alert per view, in order of what blocks most. */
  let alert = null;
  if (halted) {
    alert = (
      <InlineAlert tone="danger" locale={lang}
        message={t(
          `${a.status === 'stopped' ? 'Stopped' : 'Quarantined'} by ${name(a.statusBy)}: ${a.reason ? bi(a.reason) : ''} ${a.held ? `${a.held.runs} runs and ${a.held.decisions} waiting decisions are held. ${a.held.actionsTaken} actions were already taken.` : ''}`,
          `${a.status === 'stopped' ? 'أوقفه' : 'عزله'} ${name(a.statusBy)}: ${a.reason ? bi(a.reason) : ''} ${a.held ? `عُلّق ${a.held.runs} تشغيل و${a.held.decisions} قرارات منتظرة، ونُفّذ ${a.held.actionsTaken} إجراءً قبل الإيقاف.` : ''}`)}
        action={a.held ? { label: t('Show held runs', 'عرض التشغيلات المعلّقة'), onSelect: () => setParams({ tab: 'runs' }, { replace: true }) } : undefined} />
    );
  } else if (ownerGone) {
    alert = (
      <InlineAlert tone="danger" locale={lang}
        message={t(`${name(a.ownerId)} left. Its actions ask a person until someone owns it.`, `غادر ${name(a.ownerId)}، وتطلب إجراءاته موافقة شخص حتى يتولاه مالك جديد.`)}
        action={canAct ? { label: t('Transfer ownership', 'نقل الملكية'), onSelect: () => setDialog('transfer') } : undefined} />
    );
  } else if (a.status === 'unreachable') {
    alert = (
      <InlineAlert tone="warning" locale={lang}
        message={<>{t(`${a.vendor} has not answered since`, `لم يستجب ${a.vendor} منذ`)} <RelativeTime date={a.since} locale={lang} mode="absolute" tone="inherit" />. {t('New calls are held.', 'الطلبات الجديدة معلّقة.')}</>} />
    );
  } else if (a.pendingOwnerId) {
    alert = (
      <InlineAlert tone="neutral" locale={lang}
        message={t(`Waiting for ${name(a.pendingOwnerId)} to accept ownership. ${name(a.ownerId)} stays owner until then.`, `بانتظار قبول ${name(a.pendingOwnerId)} للملكية، ويبقى ${name(a.ownerId)} مالكًا حتى ذلك.`)}
        action={canAct ? { label: t('Cancel transfer', 'إلغاء النقل'), onSelect: () => { void cancelTransfer(a.id, me).then(() => refresh('registry-agent', 'registry')); } } : undefined} />
    );
  } else if (a.status === 'paused') {
    alert = <InlineAlert tone="neutral" locale={lang} message={t(`Paused by ${name(a.statusBy)}${a.reason ? `: ${bi(a.reason)}` : ''}`, `أوقفه مؤقتًا ${name(a.statusBy)}${a.reason ? `: ${bi(a.reason)}` : ''}`)} />;
  }

  const tabs = [
    { value: 'access', label: t('Access', 'الوصول') },
    { value: 'connections', label: t('Connections', 'الاتصالات'), count: a.connectorIds.length },
    { value: 'versions', label: t('Versions', 'الإصدارات'), count: d.versions.length },
    { value: 'runs', label: t('Runs', 'التشغيلات'), count: d.runs.length },
    { value: 'spend', label: t('Spend', 'الإنفاق') },
    { value: 'linked', label: t('Linked agents', 'الوكلاء المرتبطون'), count: d.calls.length + d.calledBy.length },
    { value: 'history', label: t('History', 'السجل') },
  ];

  return (
    <>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={<span className="inline-flex items-center gap-s3"><Avatar kind="agent" size="lg" name={bi(a.name)} agentId={a.id} decorative /><bdi dir="auto">{bi(a.name)}</bdi></span>}
        description={<bdi dir="auto">{bi(a.purpose)}</bdi>}
        facts={[
          { label: t('Owner', 'المالك'), value: ownerGone ? <StatusText tone="danger">{t('No owner', 'بلا مالك')}</StatusText> : <Link href={`/admin/people/${a.ownerId}`}>{name(a.ownerId)}</Link> },
          { label: t('Builder', 'الباني'), value: name(a.builderId) },
          { label: t('Version', 'الإصدار'), value: <IdText value={`v${a.version}`} copyable={false} />, numeric: true },
          { label: t('Status', 'الحالة'), value: <StatusText tone={statusTone(a.status)}>{w.status[a.status]}</StatusText> },
          { label: t('Risk', 'المخاطر'), value: w.risk[a.risk] },
          { label: t('Vendor', 'المورد'), value: a.vendor === 'Auton' ? t('Built in Auton', 'مبني في أوتون') : <bdi dir="ltr">{a.vendor}</bdi> },
        ]}
        actions={headerActions} />

      {(alert || (halted && gwTotal > 0)) && (
        <div className="mt-s5 flex flex-col gap-s4">
          {alert}
          {halted && gwTotal > 0 && (
            <ProgressMeter label={gwDone === gwTotal ? t('Stopped at every gateway', 'توقف في كل البوابات') : t('Stop confirmed at gateways', 'تأكيد الإيقاف في البوابات')}
              total={gwTotal} live locale={lang} size="md"
              parts={[{ key: 'ok', label: t('Confirmed', 'مؤكد'), count: gwDone, tone: 'success' }]}
              meta={gwMissing.length ? t(`Not confirmed: ${gwMissing.map((g) => g.name.en).join(', ')}`, `غير مؤكد: ${gwMissing.map((g) => g.name.ar).join('، ')}`) : undefined}
              action={gwMissing.length && canAct ? (
                <TextButton loading={retrying} onClick={() => { setRetrying(true); void retryGateways(a.id).then(() => refresh('registry-agent')).finally(() => setRetrying(false)); }}>
                  {retrying ? t('Retrying', 'جارٍ إعادة المحاولة') : t('Retry', 'إعادة المحاولة')}
                </TextButton>
              ) : undefined} />
          )}
        </div>
      )}

      <div className="mt-s6">
        <Tabs items={tabs} value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })} label={t('Agent sections', 'أقسام الوكيل')}>
          <TabsPanel value="access"><AccessTab a={a} team={team(a.teamId)} /></TabsPanel>
          <TabsPanel value="connections"><ConnectionsTab a={a} /></TabsPanel>
          <TabsPanel value="versions"><VersionsTab a={a} versions={d.versions} /></TabsPanel>
          <TabsPanel value="runs"><RunsTab runs={d.runs} halted={halted} /></TabsPanel>
          <TabsPanel value="spend"><SpendTab a={a} /></TabsPanel>
          <TabsPanel value="linked"><LinkedTab calls={d.calls} calledBy={d.calledBy} /></TabsPanel>
          <TabsPanel value="history"><HistoryTab d={d} /></TabsPanel>
        </Tabs>
      </div>

      <AgentActionDialog action={dialog} agent={a} onClose={() => { setDialog(null); void refresh('registry-agent'); }} />
    </>
  );
}

function AccessTab({ a, team }: { a: RegAgent; team: string }) {
  const t = useT();
  const bi = useBi();
  const name = useNames();
  const w = useWords();
  const lang = useLang();
  const groups = GROUPS.filter((g) => a.sharedWith.includes(g.id));
  return (
    <div className="flex flex-col gap-s6">
      <FactsRow layout="stack" facts={[
        { label: t('Team', 'الفريق'), value: team },
        { label: t('Reviewer', 'المراجع'), value: a.reviewerId ? name(a.reviewerId) : null },
        { label: t('Deputy', 'النائب'), value: a.deputyId ? (inactive(a.deputyId) ? <StatusText tone="warning">{t(`${name(a.deputyId)}, not active`, `${name(a.deputyId)}، غير نشط`)}</StatusText> : name(a.deputyId)) : null },
        { label: t('Callable by other agents', 'يستدعيه وكلاء آخرون'), value: <Link href="/admin/linking?tab=callers">{w.callable[a.callable]}{a.callableGroups?.length ? `: ${a.callableGroups.map(name).join(', ')}` : ''}</Link> },
        { label: t('Shown on its messages as', 'يظهر في رسائله باسم'), value: <span>{bi(a.name)} · {t('Owner', 'المالك')} {name(a.ownerId)}</span> },
      ]} emptyText={t('Not set', 'غير محدد')} />
      <section className="flex flex-col gap-s3">
        <h2 className="text-heading font-display">{t('Shared with', 'متاح لـ')}</h2>
        {groups.length ? (
          <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
            {groups.map((g) => (
              <ListRow key={g.id} title={bi(g.name)} href={`/admin/groups/${g.id}`} locale={lang}
                meta={[t(`${g.memberIds.length} people`, `${g.memberIds.length} أشخاص`), g.source === 'idp' ? t('From the directory', 'من الدليل') : t('Auton group', 'مجموعة أوتون')]} />
            ))}
          </ul>
        ) : <p className="text-body-sm text-fg-secondary">{t('Only the owner can run it.', 'لا يشغّله إلا مالكه.')}</p>}
      </section>
    </div>
  );
}

function ConnectionsTab({ a }: { a: RegAgent }) {
  const t = useT();
  const lang = useLang();
  const list = CONNECTORS.filter((c) => a.connectorIds.includes(c.id));
  if (!list.length) return <EmptyState kind="none-today" title={t('No connections', 'لا اتصالات')} description={t('It reads only what people give it in the request.', 'لا يقرأ إلا ما يقدمه الأشخاص في الطلب.')} locale={lang} />;
  const write = (id: string) => ['c_bank', 'c_sap', 'c_wd'].includes(id) && a.risk === 'high';
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
      {list.map((c) => (
        <ListRow key={c.id} title={<bdi dir="ltr">{c.name}</bdi>} href={`/admin/connections/${c.id}`} locale={lang}
          meta={[c.system, write(c.id) ? t('Read and write', 'قراءة وكتابة') : t('Read only', 'قراءة فقط')]}
          trailing={<StatusText tone={c.status === 'connected' ? 'success' : c.status === 'degraded' ? 'warning' : 'danger'}>
            {c.status === 'connected' ? t('Connected', 'متصل') : c.status === 'degraded' ? t('Degraded', 'متدهور') : t('Disconnected', 'غير متصل')}
          </StatusText>} />
      ))}
    </ul>
  );
}

function VersionsTab({ a, versions }: { a: RegAgent; versions: AgentVersion[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const reach = { self: t('Only the owner', 'المالك فقط'), team: t('Team', 'الفريق'), org: t('Organisation', 'المنظمة') };
  const cols: DataTableColumn<AgentVersion>[] = [
    { id: 'v', header: t('Version', 'الإصدار'), width: 110, list: 'title', cell: (v) => <IdText value={`v${v.version}`} copyable={false} /> },
    { id: 'note', header: t('Change', 'التغيير'), width: 300, list: 'meta', cell: (v) => <bdi dir="auto">{bi(v.note)}</bdi> },
    { id: 'reach', header: t('Reach', 'النطاق'), width: 130, list: 'none', cell: (v) => reach[v.reach] },
    { id: 'by', header: t('Published by', 'نشره'), width: 160, list: 'meta', cell: (v) => name(v.publishedBy) },
    { id: 'ok', header: t('Approved by', 'وافق عليه'), width: 160, priority: 'low', list: 'none', cell: (v) => (v.approvedBy ? name(v.approvedBy) : <span className="text-fg-tertiary">{t('Not needed', 'غير مطلوب')}</span>) },
    { id: 'at', header: t('Published', 'تاريخ النشر'), width: 140, list: 'none', sortValue: (v) => v.publishedAt, cell: (v) => <RelativeTime date={v.publishedAt} locale={lang} tone="inherit" /> },
    { id: 'cur', header: t('State', 'الحالة'), width: 120, list: 'trailing', cell: (v) => (v.current ? <StatusText tone="success">{t('Current', 'الحالي')}</StatusText> : <StatusText tone="muted">{t('Earlier', 'سابق')}</StatusText>) },
  ];
  return (
    <div className="flex flex-col gap-s4">
      {a.versionExpires && (
        <InlineAlert tone="warning" locale={lang}
          message={<>{t(`v${a.version} expires`, `ينتهي الإصدار v${a.version}`)} <RelativeTime date={a.versionExpires.at} locale={lang} tense="future" tone="inherit" />. {bi(a.versionExpires.why)}.</>} />
      )}
      <DataTable label={t('Versions', 'الإصدارات')} columns={cols} rows={versions} getRowId={(v) => v.version} rowLabel={(v) => `v${v.version}`} paging="none" locale={lang}
        empty={<EmptyState kind="first-use" title={t('Not published yet', 'لم يُنشر بعد')} locale={lang} />} />
    </div>
  );
}

function RunsTab({ runs, halted }: { runs: AgentRun[]; halted: boolean }) {
  const nav = useNavigate();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const word: Record<AgentRun['status'], [string, 'success' | 'warning' | 'danger' | 'neutral' | 'muted']> = {
    completed: [t('Completed', 'اكتمل'), 'success'], running: [t('Running', 'قيد التشغيل'), 'neutral'], waiting: [t('Waiting for a decision', 'بانتظار قرار'), 'neutral'],
    failed: [t('Failed', 'فشل'), 'danger'], held: [t('Held: agent stopped', 'معلّق: الوكيل متوقف'), 'warning'], cancelled: [t('Cancelled', 'أُلغي'), 'muted'],
  };
  const cols: DataTableColumn<AgentRun>[] = [
    { id: 'title', header: t('Run', 'التشغيل'), width: 300, list: 'title', cell: (r) => <bdi dir="auto">{bi(r.title)}</bdi> },
    { id: 'id', header: t('ID', 'المعرّف'), width: 150, priority: 'low', list: 'none', cell: (r) => <IdText value={r.id} /> },
    { id: 'by', header: t('Requested by', 'طلبه'), width: 160, list: 'meta', cell: (r) => name(r.by) },
    { id: 'at', header: t('Started', 'بدأ'), width: 130, list: 'meta', sortValue: (r) => r.startedAt, cell: (r) => <RelativeTime date={r.startedAt} locale={lang} tone="inherit" /> },
    { id: 'status', header: t('Status', 'الحالة'), width: 200, list: 'trailing', cell: (r) => <StatusText tone={word[r.status][1]} pulse={r.status === 'running'}>{word[r.status][0]}</StatusText> },
    { id: 'cost', header: t('Cost', 'التكلفة'), width: 110, align: 'end', list: 'none', sortValue: (r) => r.cost, cell: (r) => <Money amount={r.cost} locale={lang} /> },
  ];
  return (
    <DataTable label={t('Runs', 'التشغيلات')} columns={cols} rows={runs} getRowId={(r) => r.id} rowLabel={(r) => bi(r.title)} onNavigate={nav} rowHref={(r) => `/runs/${r.id}`} paging="none" locale={lang}
      alert={halted ? <InlineAlert tone="neutral" locale={lang} message={t('Held runs keep their state and continue only after a resume.', 'تحتفظ التشغيلات المعلّقة بحالتها ولا تكمل إلا بعد الاستئناف.')} /> : undefined}
      empty={<EmptyState kind="first-use" title={t('No runs yet', 'لا تشغيلات بعد')} locale={lang} />} />
  );
}

function SpendTab({ a }: { a: RegAgent }) {
  const t = useT();
  const lang = useLang();
  if (a.vendor !== 'Auton' && a.spend30d === 0) {
    return <EmptyState kind="none-today" title={t('Billed by the vendor', 'يُفوتر من المورد')} description={t(`${a.vendor} does not report cost to Auton.`, `لا يرسل ${a.vendor} التكلفة إلى أوتون.`)} locale={lang} />;
  }
  const prior = a.spendTrend.slice(0, 7).reduce((s, x) => s + x, 0);
  const recent = a.spendTrend.slice(7).reduce((s, x) => s + x, 0);
  return (
    <div className="flex flex-col gap-s6">
      <div className="grid gap-s6 min-[720px]:grid-cols-2">
        <Stat label={t('Spend, 30 days', 'الإنفاق، 30 يومًا')} value={a.spend30d} format="money" size="hero" trend={a.spendTrend} locale={lang}
          delta={prior ? { value: Math.round(((recent - prior) / prior) * 100), period: t('the week before', 'الأسبوع السابق'), good: 'down' } : undefined} />
        <Stat label={t('Runs, 7 days', 'التشغيلات، 7 أيام')} value={a.runs7d} unit={t('runs', 'تشغيل')} locale={lang} emptyText={t('No runs this week', 'لا تشغيلات هذا الأسبوع')} />
      </div>
      {a.budget > 0 ? (
        <ProgressMeter label={t('Monthly budget', 'الميزانية الشهرية')} total={a.budget} measure="money" locale={lang} thresholds={{ alert: a.budget * 0.8, limit: a.budget }}
          parts={[{ key: 'used', label: t('Spent', 'المنفق'), count: a.spend30d, tone: a.spend30d / a.budget >= 0.8 ? 'warning' : 'success' }]} />
      ) : <p className="text-body-sm text-fg-secondary">{t('No budget set.', 'لا ميزانية محددة.')} <Link href="/admin/spend">{t('Set in Spend', 'حددها في الإنفاق')}</Link></p>}
    </div>
  );
}

function LinkedTab({ calls, calledBy }: { calls: AgentLink[]; calledBy: AgentLink[] }) {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const q = useApi(['registry'], listAgents);
  const bi = useBi();
  const nameOf = (id: string) => { const x = q.data?.find((a) => a.id === id); return x ? bi(x.name) : id; };
  const status = (l: AgentLink) => <StatusText tone={l.status === 'active' ? 'success' : l.status === 'broken' ? 'danger' : 'neutral'}>
    {l.status === 'active' ? t('Active', 'نشط') : l.status === 'broken' ? t('Broken', 'معطّل') : t('Pending owner approval', 'بانتظار موافقة المالك')}
  </StatusText>;
  const row = (l: AgentLink, other: string) => (
    <ListRow key={l.id} leading={<Avatar kind="agent" name={nameOf(other)} agentId={other} decorative />} title={<bdi dir="auto">{nameOf(other)}</bdi>}
      href={`/admin/agents/${other}?tab=linked`} meta={[w.link[l.type], t(`${l.calls30d} calls in 30 days`, `${l.calls30d} استدعاء في 30 يومًا`)]} trailing={status(l)} locale={lang} />
  );
  if (!calls.length && !calledBy.length) {
    return <EmptyState kind="none-today" title={t('Not linked to other agents', 'غير مرتبط بوكلاء آخرين')} action={{ label: t('Open linking', 'فتح الربط'), href: '/admin/linking', variant: 'link' }} locale={lang} />;
  }
  return (
    <div className="flex flex-col gap-s6">
      {([[t('Calls', 'يستدعي'), calls, 'calledId'], [t('Called by', 'يستدعيه'), calledBy, 'callerId']] as const).map(([label, list, key]) => list.length > 0 && (
        <section key={label} className="flex flex-col gap-s3">
          <h2 className="text-heading font-display">{label}</h2>
          <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">{list.map((l) => row(l, l[key]))}</ul>
        </section>
      ))}
    </div>
  );
}

function HistoryTab({ d }: { d: Detail }) {
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const entries: LedgerEntry[] = d.ledger.map((e) => ({
    id: e.id, at: e.at, actor: { name: name(e.actorId), kind: e.actorKind ?? 'person' }, sentence: `${name(e.actorId)} ${bi(e.sentence)}`, reason: e.reason ? bi(e.reason) : undefined,
  }));
  return <LedgerTimeline entries={entries} scope="agent" heading={false} locale={lang} />;
}

