import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Boxes, OctagonX, Plus } from 'lucide-react';
import {
  Avatar, Button, DataTable, EmptyState, FilterBar, IdText, InlineAlert, Money, PageHeader, RelativeTime, Resizable, SearchField, Sparkline, StatusText, TreeView,
  useToast, type DataTableColumn, type FilterValue, type MenuEntry, type TreeNode,
  useMediaQuery, WIDE,
} from '@auton/ui';
import { forcedState } from '../../api/mock';
import { TEAMS } from '../../api/fixtures/org';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { listAgents, pauseAgent } from './api';
import { AgentActionDialog, StopAllDialog, type AgentAction } from './AgentDialogs';
import { Page, inactive, riskOrder, statusTone, useCanAct, useRefresh, useNames, useNum, useTeamName, useWords } from './shared';
import type { RegAgent } from './types';

/** A3 Agent registry: every agent from every vendor with an owner, filterable, with stop, quarantine and the emergency stop. */
export function RegistryScreen() {
  const t = useT();
  const q = useApi(['registry'], listAgents);
  return (
    <Page title={t('Registry', 'سجل الوكلاء')}>
      <Async q={q} what={{ en: 'agents', ar: 'الوكلاء' }} isEmpty={(d) => d.length === 0}
        empty={{
          kind: 'first-use', title: t('No agents yet', 'لا يوجد وكلاء بعد'), icon: Boxes,
          description: t('Agents built in Auton appear here when created. Register agents from other vendors.', 'تظهر هنا الوكلاء المبنية في أوتون عند إنشائها، وسجّل وكلاء الموردين الآخرين.'),
          action: { label: t('Register agent', 'تسجيل وكيل'), href: '/admin/agents/new', variant: 'link' },
        }}>
        {(agents) => <RegistryBody agents={agents} />}
      </Async>
    </Page>
  );
}

function RegistryBody({ agents: all }: { agents: RegAgent[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const name = useNames();
  const team = useTeamName();
  const w = useWords();
  const num = useNum();
  const wide = useMediaQuery(WIDE);
  const { canAct, me } = useCanAct();
  const toast = useToast();
  const refresh = useRefresh();
  const { has, user } = useSession();
  const [params, setParams] = useSearchParams();

  /** Team admins see their own teams (pattern: registry lens). */
  const scoped = has('admin', 'auditor') ? all : all.filter((a) => TEAMS.find((x) => x.id === a.teamId)?.adminIds.includes(user?.id ?? ''));
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [filters, setFilters] = useState<FilterValue>(() => {
    const v: FilterValue = {};
    for (const k of ['status', 'risk', 'vendor', 'team', 'view']) { const x = params.get(k); if (x) v[k] = x.split(','); }
    return v;
  });
  const [sel, setSel] = useState<string[]>([]);
  const [dialog, setDialog] = useState<{ action: AgentAction; agent: RegAgent } | null>(null);
  const [stopAll, setStopAll] = useState(false);

  const applyFilters = (v: FilterValue) => {
    setFilters(v);
    const next = new URLSearchParams(params);
    for (const k of ['status', 'risk', 'vendor', 'team', 'view']) { if (v[k]?.length) next.set(k, v[k].join(',')); else next.delete(k); }
    setParams(next, { replace: true });
  };
  const noOwner = (a: RegAgent) => inactive(a.ownerId);
  const rows = useMemo(() => scoped.filter((a) => {
    const s = query.trim().toLowerCase();
    if (s && !`${a.name.en} ${a.name.ar} ${a.vendor} ${name(a.ownerId)}`.toLowerCase().includes(s)) return false;
    if (filters.status?.length && !filters.status.includes(a.status)) return false;
    if (filters.risk?.length && !filters.risk.includes(a.risk)) return false;
    if (filters.team?.length && !filters.team.includes(a.teamId)) return false;
    if (filters.vendor?.length && !filters.vendor.includes(a.vendor === 'Auton' ? 'auton' : 'other')) return false;
    if (filters.view?.includes('no_owner') && !noOwner(a)) return false;
    if (filters.view?.includes('attention') && !['stopped', 'quarantined', 'unreachable'].includes(a.status)) return false;
    if (filters.view?.includes('pending') && !a.pendingOwnerId) return false;
    return true;
  }), [scoped, query, filters, name]);

  const live = scoped.filter((a) => a.status === 'live' || a.status === 'unreachable' || a.status === 'testing').length;
  const halted = scoped.filter((a) => a.status === 'stopped' || a.status === 'quarantined').length;
  const unreachable = scoped.filter((a) => a.status === 'unreachable');
  const spend = scoped.reduce((s, a) => s + a.spend30d, 0);

  const actions = (a: RegAgent): MenuEntry[] | undefined => {
    if (!canAct) return [{ label: t('Open', 'فتح'), href: `/admin/agents/${a.id}` }];
    const halted = a.status === 'stopped' || a.status === 'quarantined';
    const open = (action: AgentAction) => () => setDialog({ action, agent: a });
    return [
      { label: t('Open', 'فتح'), href: `/admin/agents/${a.id}` },
      ...(halted || a.status === 'paused'
        ? [{ label: t('Resume', 'استئناف'), onSelect: open('resume') }]
        : a.status !== 'draft' ? [{ label: t('Pause', 'إيقاف مؤقت'), onSelect: open('pause') }] : []),
      { label: t('Transfer ownership', 'نقل الملكية'), onSelect: open('transfer') },
      { type: 'separator' },
      ...(!halted ? [
        { label: t('Quarantine', 'عزل للفحص'), tone: 'danger' as const, onSelect: open('quarantine') },
        { label: t('Stop agent', 'إيقاف الوكيل'), tone: 'danger' as const, onSelect: open('stop') },
      ] : []),
      { label: t('Archive', 'أرشفة'), tone: 'danger', onSelect: open('archive') },
    ];
  };

  const columns: DataTableColumn<RegAgent>[] = [
    { id: 'name', header: t('Agent', 'الوكيل'), width: 210, list: 'title', sortValue: (a) => bi(a.name),
      cell: (a) => (
        <span className="flex min-w-0 items-center gap-s3">
          <Avatar kind="agent" size="sm" name={bi(a.name)} agentId={a.id} decorative />
          <span className="flex min-w-0 flex-col">
            <bdi dir="auto" className="truncate">{bi(a.name)}</bdi>
            {a.vendor !== 'Auton' && <span className="truncate text-caption text-fg-tertiary">{t('Built elsewhere', 'مبني خارج أوتون')}: <bdi dir="ltr">{a.vendor}</bdi></span>}
          </span>
        </span>
      ) },
    { id: 'owner', header: t('Owner', 'المالك'), width: 150, list: 'meta', sortValue: (a) => name(a.ownerId),
      cell: (a) => noOwner(a)
        ? <StatusText tone="danger">{t('No owner', 'بلا مالك')}</StatusText>
        : <span className="flex min-w-0 flex-col"><span className="truncate">{name(a.ownerId)}</span>
          {a.pendingOwnerId && <span className="truncate text-caption text-fg-tertiary">{t('Pending', 'بانتظار')}: {name(a.pendingOwnerId)}</span>}</span> },
    { id: 'team', header: t('Team', 'الفريق'), width: 130, priority: 'low', list: 'none', sortValue: (a) => team(a.teamId), cell: (a) => team(a.teamId) },
    { id: 'status', header: t('Status', 'الحالة'), width: 160, list: 'trailing', sortValue: (a) => a.status,
      cell: (a) => (
        <StatusText tone={statusTone(a.status)}
          detail={a.since && ['stopped', 'quarantined', 'unreachable', 'paused'].includes(a.status) ? <RelativeTime date={a.since} locale={lang} tone="inherit" /> : undefined}>
          {w.status[a.status]}
        </StatusText>
      ) },
    { id: 'risk', header: t('Risk', 'المخاطر'), width: 80, list: 'meta', sortValue: (a) => riskOrder[a.risk], cell: (a) => w.risk[a.risk] },
    { id: 'version', header: t('Version', 'الإصدار'), width: 100, priority: 'low', list: 'none', cell: (a) => <IdText value={`v${a.version}`} copyable={false} /> },
    { id: 'runs', header: t('Runs, 7 days', 'التشغيلات، 7 أيام'), width: 130, align: 'end', list: 'none', sortValue: (a) => a.runs7d, cell: (a) => <span className="tabular-nums">{num(a.runs7d)}</span> },
    { id: 'spend', header: t('Spend, 30 days', 'الإنفاق، 30 يومًا'), width: 180, align: 'end', list: 'none', sortValue: (a) => a.spend30d,
      cell: (a) => (a.vendor !== 'Auton' && a.spend30d === 0 ? <span className="text-fg-tertiary">{t('Billed by vendor', 'يُفوتر من المورد')}</span> : (
        <span className="inline-flex items-center justify-end gap-s3">
          {wide && a.spend30d > 0 && <Sparkline data={a.spendTrend} size="sm" measure="money" locale={lang} summary={t(`Daily spend, 14 days`, 'الإنفاق اليومي، 14 يومًا')} />}
          <Money amount={a.spend30d} locale={lang} />
        </span>
      )) },
    { id: 'last', header: t('Last run', 'آخر تشغيل'), width: 130, priority: 'low', list: 'none', sortValue: (a) => a.lastRun ?? '',
      cell: (a) => (a.lastRun ? <RelativeTime date={a.lastRun} locale={lang} tone="inherit" /> : <span className="text-fg-tertiary">{t('Never', 'لم يعمل')}</span>) },
  ];

  const filterDefs = [
    { id: 'status', label: t('Status', 'الحالة'), multiple: true, options: (Object.keys(w.status) as (keyof typeof w.status)[]).filter((s) => s !== 'archived').map((s) => ({ value: s, label: w.status[s] })) },
    { id: 'risk', label: t('Risk', 'المخاطر'), multiple: true, options: (['high', 'medium', 'low'] as const).map((r) => ({ value: r, label: w.risk[r] })) },
    { id: 'vendor', label: t('Vendor', 'المورد'), options: [{ value: 'auton', label: t('Built in Auton', 'مبني في أوتون') }, { value: 'other', label: t('Other vendors', 'موردون آخرون') }] },
    ...(wide ? [] : [{ id: 'team', label: t('Team', 'الفريق'), multiple: true, options: TEAMS.map((x) => ({ value: x.id, label: bi(x.name) })) }]),
    { id: 'view', label: t('Needs attention', 'يحتاج انتباهًا'), options: [
      { value: 'attention', label: t('Stopped or not reachable', 'موقوف أو تعذّر الوصول') },
      { value: 'no_owner', label: t('No owner', 'بلا مالك') },
      { value: 'pending', label: t('Pending owner', 'بانتظار المالك') },
    ] },
  ];

  const st = forcedState();
  const toolbar = (
    <FilterBar label={t('Filter agents', 'تصفية الوكلاء')}
      search={<SearchField placeholder={t('Search agents', 'البحث في الوكلاء')} value={query} onValueChange={setQuery} shortcut urlParam="q" locale={lang} />}
      filters={filterDefs} value={filters} onValueChange={applyFilters} count={rows.length} total={scoped.length}
      noun={{ one: t('agent', 'وكيل'), other: t('agents', 'وكلاء') }}
      stale={st === 'stale' ? { label: t('Cost updated 3 h ago', 'حُدّثت التكلفة قبل 3 ساعات'), onRefresh: () => window.location.reload() } : undefined}
      locale={lang} />
  );

  const alert = unreachable.length ? (
    <InlineAlert tone="warning" locale={lang}
      message={t(
        `${unreachable.map((a) => a.vendor).join(', ')} did not answer. ${unreachable.length === 1 ? 'Its row shows' : 'Rows show'} the last known state.`,
        `لم يستجب ${unreachable.map((a) => a.vendor).join('، ')}، ويظهر آخر وضع معروف.`)}
      action={{ label: t('Open agent', 'فتح الوكيل'), href: `/admin/agents/${unreachable[0].id}` }} />
  ) : undefined;

  const table = (
    <DataTable label={t('Agents', 'الوكلاء')} columns={columns} rows={rows} getRowId={(a) => a.id} rowLabel={(a) => bi(a.name)}
      onNavigate={nav} rowHref={(a) => `/admin/agents/${a.id}`} defaultHiddenColumns={['team', 'version', 'runs', 'last']} rowActions={actions} toolbar={toolbar} alert={alert}
      selectable={canAct} selected={sel} onSelectedChange={setSel}
      bulkActions={[
        { id: 'pause', label: t(`Pause ${sel.length} agents`, `إيقاف ${sel.length} وكلاء مؤقتًا`), run: async () => {
          const ids = sel.filter((id) => scoped.find((a) => a.id === id)?.status === 'live');
          await Promise.all(ids.map((id) => pauseAgent(id, { decisions: 'keep', reason: t('Paused from the registry', 'أُوقف مؤقتًا من السجل') }, me)));
          toast.show({ tone: 'success', message: t(`${ids.length} agents paused. Waiting decisions stay decidable.`, `أُوقف ${ids.length} وكلاء مؤقتًا، وتبقى القرارات المنتظرة قابلة للقرار.`) });
          setSel([]); void refresh('registry');
        } },
        { id: 'archive', label: t(`Archive ${sel.length} agents`, `أرشفة ${sel.length} وكلاء`), run: () => nav(`/admin/lifecycle?select=${sel.join(',')}`) },
      ]}
      defaultSort={{ id: 'risk', direction: 'asc' }} pageSize={25} locale={lang}
      empty={<EmptyState kind="no-results" title={t('No agents match these filters', 'لا وكلاء تطابق عوامل التصفية')} locale={lang}
        action={{ label: t('Clear filters', 'مسح عوامل التصفية'), variant: 'text', onSelect: () => { setQuery(''); applyFilters({}); } }} />} />
  );

  const treeItems: TreeNode[] = [
    { id: 'all', label: t('All agents', 'كل الوكلاء'), count: scoped.length },
    ...TEAMS.filter((x) => scoped.some((a) => a.teamId === x.id)).map((x) => ({
      id: `team:${x.id}`, label: bi(x.name), count: scoped.filter((a) => a.teamId === x.id).length,
      children: scoped.filter((a) => a.teamId === x.id).map((a) => ({ id: a.id, label: bi(a.name) })),
    })),
  ];
  const selectedTree = filters.team?.length === 1 ? `team:${filters.team[0]}` : 'all';

  return (
    <>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Agents', 'الوكلاء')}
        facts={[
          { label: t('Agents', 'الوكلاء'), value: num(scoped.length), numeric: true },
          { label: t('Live', 'تعمل'), value: num(live), numeric: true },
          { label: t('Stopped or quarantined', 'موقوفة أو معزولة'), value: halted ? <StatusText tone="danger">{num(halted)}</StatusText> : num(0), numeric: true },
          { label: t('No owner', 'بلا مالك'), value: num(scoped.filter(noOwner).length), numeric: true },
          { label: t('Spend, 30 days', 'الإنفاق، 30 يومًا'), value: <Money amount={spend} locale={lang} />, numeric: true },
        ]}
        actions={canAct ? (
          <>
            <Button variant="danger" iconStart={OctagonX} onClick={() => setStopAll(true)} data-open="stop-all">{t('Stop all agents', 'إيقاف كل الوكلاء')}</Button>
            <Button variant="primary" iconStart={Plus} asChild><a href="/admin/agents/new">{t('Register agent', 'تسجيل وكيل')}</a></Button>
          </>
        ) : undefined} />

      <div className="mt-s6">
        {wide ? (
          <Resizable defaultSize={240} min={200} max={360} collapsible storageKey="registry-tree" handleLabel={t('Resize team list', 'تغيير عرض قائمة الفرق')} locale={lang}
            panel={(
              <div className="pe-s4">
                <TreeView label={t('Agents by team', 'الوكلاء حسب الفريق')} items={treeItems} toolbar selectedId={selectedTree}
                  defaultExpandedIds={filters.team?.map((x) => `team:${x}`) ?? []} searchPlaceholder={t('Find an agent', 'ابحث عن وكيل')}
                  onSelect={(id) => {
                    if (id === 'all') applyFilters({ ...filters, team: [] });
                    else if (id.startsWith('team:')) applyFilters({ ...filters, team: [id.slice(5)] });
                    else nav(`/admin/agents/${id}`);
                  }} locale={lang} />
              </div>
            )}>
            <div className="min-w-0 ps-s4">{table}</div>
          </Resizable>
        ) : table}
      </div>

      <AgentActionDialog action={dialog?.action ?? null} agent={dialog?.agent ?? null} onClose={() => setDialog(null)} />
      <StopAllDialog open={stopAll} onOpenChange={setStopAll} live={live} />
    </>
  );
}
