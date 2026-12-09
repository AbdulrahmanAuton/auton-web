import { useState } from 'react';
import { Boxes, Wrench } from 'lucide-react';
import {
  DataTable, Dialog, EmptyState, FactsRow, Field, FilterBar, IdText, ImpactSummary, InlineAlert, ListRow, Money, PageHeader,
  PersonPicker, ProgressMeter, RelativeTime, SearchField, Select, Sheet, StatusText, Tabs, Textarea, TextButton, type DataTableColumn,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { approveTool, listModels, listTools, pinTool, removalBlock, setModelAllowed, setToolState } from './api';
import { useDirectory } from './Knowledge';
import type { Model, ModelChange, Route, Tool } from './types';
import { AgentName, PersonName, Section, forced, useAct, useNames, useWords, agentsAr, agentsEn } from './ui';

function AreaTabs({ value }: { value: 'tools' | 'models' }) {
  const t = useT();
  return <Tabs as="nav" label={t('Tools and models', 'الأدوات والنماذج')} value={value} items={[
    { value: 'tools', label: t('Tools', 'الأدوات'), href: '/admin/tools' },
    { value: 'models', label: t('Models', 'النماذج'), href: '/admin/tools/models' },
  ]} />;
}

const versions = (latest: string) => {
  const [a, b, c] = latest.split('.').map(Number);
  return [latest, `${a}.${b}.${Math.max(0, c - 1)}`, `${a}.${Math.max(0, b - 1)}.0`].filter((v, i, s) => s.indexOf(v) === i);
};

function ApproveDialog({ tool, open, onOpenChange }: { tool: Tool; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const act = useAct();
  const dir = useDirectory();
  const [owner, setOwner] = useState<string | null>(tool.ownerId);
  const [version, setVersion] = useState(tool.pinned ?? tool.latest);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t(`Approve ${tool.name}?`, `اعتماد ${tool.name}؟`)}
      description={t('Agents can call only this version. A newer version needs approval again.', 'لا يستدعي الوكلاء إلا هذا الإصدار، ويحتاج أي إصدار أحدث إلى اعتماد جديد.')}
      confirmLabel={t('Approve tool', 'اعتماد الأداة')} pendingLabel={t('Approving', 'جارٍ الاعتماد')} confirmDisabled={!owner}
      onConfirm={() => act(() => approveTool(tool.id, owner!, version), t(`${tool.name} ${version} approved.`, `اعتُمدت ${tool.name} ${version}.`))}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Owner', 'المالك')} hint={t('Answers for the tool and its failures.', 'مسؤول عن الأداة وأعطالها.')}>
          <PersonPicker entries={dir} value={owner} onValueChange={(v) => setOwner(v as string | null)} locale={lang} />
        </Field>
        <Field label={t('Fixed version', 'الإصدار المثبّت')}>
          <Select value={version} onChange={(e) => setVersion(e.target.value)} width="full">
            {versions(tool.latest).map((v) => <option key={v} value={v}>{v}{v === tool.latest ? t(' (latest)', ' (الأحدث)') : ''}</option>)}
          </Select>
        </Field>
        {tool.access === 'write' && <InlineAlert tone="warning" locale={lang} message={t('This tool writes to a customer system. Policies still set the approval level for each action.', 'تكتب هذه الأداة في نظام لدى العميل، وتبقى السياسات هي التي تحدد مستوى الاعتماد لكل إجراء.')} />}
      </div>
    </Dialog>
  );
}

function BlockDialog({ tool, open, onOpenChange }: { tool: Tool; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const act = useAct();
  const n = useNames();
  const [reason, setReason] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} tone="danger" locale={lang} title={t(`Block ${tool.name}?`, `حظر ${tool.name}؟`)}
      description={t('Calls are refused at the gateway within seconds. Runs that need it take their error path.', 'تُرفض الطلبات في البوابة خلال ثوانٍ، وتسلك عمليات التشغيل التي تحتاجها مسار الخطأ.')}
      confirmLabel={t('Block tool', 'حظر الأداة')} pendingLabel={t('Blocking', 'جارٍ الحظر')} confirmDisabled={!reason.trim()}
      onConfirm={() => act(() => setToolState(tool.id, 'blocked', reason), t(`${tool.name} blocked.`, `حُظرت ${tool.name}.`), { undo: () => setToolState(tool.id, 'approved', 'Undo') })}>
      <div className="flex flex-col gap-s5">
        <ImpactSummary heading={false} density="inline" locale={lang} items={[
          { kind: 'agents', direction: 'affected', count: tool.agentIds.length, load: async () => tool.agentIds.map((a) => ({ id: a, name: n.agent(a), agentId: a, kind: 'agent' as const })) },
          { kind: 'runs', direction: 'affected', count: Math.round(tool.calls7d / 700) },
        ]} />
        <Field label={t('Reason', 'السبب')} hint={t('Recorded in the ledger.', 'يُسجَّل في السجل.')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow /></Field>
      </div>
    </Dialog>
  );
}

export function ToolsPage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  const q = useApi(['ops', 'tools'], listTools);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [approve, setApprove] = useState<Tool | null>(null);
  const [block, setBlock] = useState<Tool | null>(null);
  const stateWord: Record<Tool['state'], [string, 'success' | 'warning' | 'danger']> = {
    approved: [t('Approved', 'معتمدة'), 'success'], pending: [t('Waiting for approval', 'بانتظار الاعتماد'), 'warning'], blocked: [t('Blocked', 'محظورة'), 'danger'],
  };
  const columns: DataTableColumn<Tool>[] = [
    { id: 'name', header: t('Tool', 'الأداة'), width: 220, sortValue: (x) => x.name, list: 'title',
      cell: (x) => <span className="flex min-w-0 flex-col"><bdi dir="ltr" className="truncate font-mono text-label">{x.name}</bdi><span className="truncate text-caption text-fg-tertiary">{bi(x.purpose)}</span></span> },
    { id: 'state', header: t('State', 'الحالة'), width: 160, sortValue: (x) => x.state, list: 'trailing',
      cell: (x) => x.health === 'failing' && x.state === 'approved' ? <StatusText tone="danger">{t('Failing', 'متعطلة')}</StatusText> : <StatusText tone={stateWord[x.state][1]}>{stateWord[x.state][0]}</StatusText> },
    { id: 'version', header: t('Version', 'الإصدار'), width: 140, sortValue: (x) => x.pinned, list: 'meta',
      cell: (x) => x.pinned ? <span className="flex flex-col"><IdText value={x.pinned} copyable={false} locale={lang} />{x.latest !== x.pinned && <span className="text-caption text-fg-tertiary">{t(`${x.latest} available`, `${x.latest} متاح`)}</span>}</span> : <span className="text-fg-tertiary">{t('Not pinned', 'غير مثبّت')}</span> },
    { id: 'owner', header: t('Owner', 'المالك'), width: 140, sortValue: (x) => n.person(x.ownerId), list: 'meta', cell: (x) => <PersonName id={x.ownerId} /> },
    { id: 'access', header: t('Access', 'الوصول'), width: 80, sortValue: (x) => x.access, list: 'none', cell: (x) => (x.access === 'write' ? t('Writes', 'كتابة') : t('Reads', 'قراءة')) },
    { id: 'server', header: t('Server', 'الخادم'), width: 120, priority: 'low', sortValue: (x) => x.server, list: 'none', cell: (x) => <bdi dir="ltr" className="font-mono text-caption">{x.server}</bdi> },
    { id: 'agents', header: t('Agents', 'الوكلاء'), width: 70, align: 'end', sortValue: (x) => x.agentIds.length, list: 'none', cell: (x) => <span className="tabular-nums">{x.agentIds.length}</span> },
    { id: 'calls', header: t('Calls, 7 days', 'الطلبات، 7 أيام'), width: 110, align: 'end', priority: 'low', sortValue: (x) => x.calls7d, list: 'none', cell: (x) => <span className="tabular-nums">{x.calls7d.toLocaleString('en')}</span> },
  ];
  return (
    <Shell title={t('Tools', 'الأدوات')} breadcrumbs={[{ label: t('Overview', 'نظرة عامة'), href: '/admin' }, { label: t('Tools and models', 'الأدوات والنماذج') }]}>
      <div className="flex flex-col gap-s6">
        <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Tools and models', 'الأدوات والنماذج')} />
        <AreaTabs value="tools" />
        <Async q={q} what={{ en: 'tools', ar: 'الأدوات' }} isEmpty={(d) => d.length === 0}
          empty={{ kind: 'first-use', icon: Wrench, title: t('No tools registered yet', 'لا أدوات مسجلة بعد'), description: t('Tools appear when a connection offers them.', 'تظهر الأدوات حين يوفرها اتصال.') }}>
          {(list) => {
            const rows = list.filter((x) => (!query || `${x.name} ${bi(x.purpose)}`.toLowerCase().includes(query.toLowerCase())) && (!filters.state?.length || filters.state.includes(x.state)));
            const failing = list.find((x) => x.health === 'failing' && x.state === 'approved');
            return (
              <div className="flex flex-col gap-s6">
                <FactsRow facts={[
                  { label: t('Approved', 'معتمدة'), value: list.filter((x) => x.state === 'approved').length, numeric: true },
                  { label: t('Waiting for approval', 'بانتظار الاعتماد'), value: list.filter((x) => x.state === 'pending').length, numeric: true },
                  { label: t('Blocked', 'محظورة'), value: list.filter((x) => x.state === 'blocked').length, numeric: true },
                  { label: t('Newer version available', 'يتوفر إصدار أحدث'), value: list.filter((x) => x.pinned && x.pinned !== x.latest).length, numeric: true },
                ]} />
                {failing && <InlineAlert tone="danger" locale={lang} action={{ label: t('See affected runs', 'عرض التشغيلات المتأثرة'), href: '/admin/gateway/health' }}
                  message={t(`${failing.name} is failing. ${failing.agentIds.length} agent and 14 runs affected.`, `الأداة ${failing.name} متعطلة، وتأثر بها ${failing.agentIds.length} وكيل و14 عملية تشغيل.`)} />}
                <DataTable label={t('Tools', 'الأدوات')} locale={lang} columns={columns} rows={rows} getRowId={(x) => x.id} rowLabel={(x) => x.name} paging="none" defaultSort={{ id: 'state', direction: 'desc' }}
                  rowActions={(x) => x.state === 'pending' ? [{ label: t('Approve tool', 'اعتماد الأداة'), onSelect: () => setApprove(x) }, { type: 'separator' }, { label: t('Block tool', 'حظر الأداة'), tone: 'danger', onSelect: () => setBlock(x) }]
                    : x.state === 'blocked' ? [{ label: t('Approve tool', 'اعتماد الأداة'), onSelect: () => setApprove(x) }]
                    : [
                      ...(x.pinned !== x.latest ? [{ label: t(`Pin ${x.latest}`, `تثبيت ${x.latest}`), onSelect: () => act(() => pinTool(x.id, x.latest), t(`${x.name} pinned to ${x.latest}.`, `ثُبّتت ${x.name} على ${x.latest}.`)) }] : []),
                      { label: t('Change owner', 'تغيير المالك'), onSelect: () => setApprove(x) },
                      { type: 'separator' as const }, { label: t('Block tool', 'حظر الأداة'), tone: 'danger' as const, onSelect: () => setBlock(x) },
                    ]}
                  toolbar={<FilterBar label={t('Filter tools', 'تصفية الأدوات')} locale={lang} count={rows.length} total={list.length} noun={{ one: t('tool', 'أداة'), other: t('tools', 'أدوات') }}
                    search={<SearchField placeholder={t('Search tools', 'البحث في الأدوات')} value={query} onValueChange={setQuery} locale={lang} size="sm" />}
                    filters={[{ id: 'state', label: t('State', 'الحالة'), multiple: true, options: (['approved', 'pending', 'blocked'] as const).map((s) => ({ value: s, label: stateWord[s][0] })) }]}
                    value={filters} onValueChange={setFilters} stale={forced('stale') ? { label: t('Updated 30 min ago', 'آخر تحديث قبل 30 دقيقة'), onRefresh: () => q.refetch() } : undefined} />}
                  empty={<EmptyState kind="no-results" locale={lang} title={t('No tools match these filters.', 'لا أدوات تطابق عوامل التصفية.')} action={{ label: t('Clear filters', 'مسح عوامل التصفية'), variant: 'text', onSelect: () => { setQuery(''); setFilters({}); } }} />} />
                {approve && <ApproveDialog tool={approve} open onOpenChange={(o) => !o && setApprove(null)} />}
                {block && <BlockDialog tool={block} open onOpenChange={(o) => !o && setBlock(null)} />}
              </div>
            );
          }}
        </Async>
      </div>
    </Shell>
  );
}

function RemoveModelDialog({ model, models, open, onOpenChange }: { model: Model; models: Model[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const act = useAct();
  const n = useNames();
  const block = removalBlock(model);
  const options = models.filter((m) => m.allowed && m.id !== model.id && m.residency === 'in_country');
  const [rep, setRep] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} tone="danger" locale={lang} title={t(`Remove ${model.name} in ${bi(model.regionName)}?`, `إزالة ${model.name} في ${bi(model.regionName)}؟`)}
      description={block === 'default' ? t('It is the builder default. Choose the model that replaces it.', 'هذا هو النموذج الافتراضي للبناة. اختر النموذج البديل.')
        : block === 'route' ? t('It is the only model in a gateway route. Choose the model that replaces it.', 'هذا هو النموذج الوحيد في مسار بالبوابة. اختر النموذج البديل.')
        : t('Agents that use it move to the next model in their route.', 'ينتقل الوكلاء المستخدمون له إلى النموذج التالي في مسارهم.')}
      confirmLabel={t('Remove model', 'إزالة النموذج')} pendingLabel={t('Removing', 'جارٍ الإزالة')} confirmDisabled={!!block && !rep}
      onConfirm={() => act(() => setModelAllowed(model.id, false, rep || undefined), t(`${model.name} removed from the allow list.`, `أُزيل ${model.name} من قائمة المسموح.`))}>
      <div className="flex flex-col gap-s5">
        <ImpactSummary heading={false} density="inline" locale={lang} items={[
          { kind: 'agents', direction: 'affected', count: model.agentIds.length, load: async () => model.agentIds.map((a) => ({ id: a, name: n.agent(a), agentId: a, kind: 'agent' as const })) },
          { kind: 'runs', direction: 'affected', count: Math.round(model.runs7d / 7) },
        ]} />
        {block && (
          <Field label={t('Replacement', 'البديل')}>
            <Select value={rep} onChange={(e) => setRep(e.target.value)} placeholder={t('Choose a model', 'اختر نموذجًا')} width="full">
              {options.map((m) => <option key={m.id} value={m.id}>{m.name} · {bi(m.regionName)}</option>)}
            </Select>
          </Field>
        )}
      </div>
    </Dialog>
  );
}

function ChangeSheet({ change, model, open, onOpenChange }: { change: ModelChange; model?: Model; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const failed = Array.from({ length: Math.min(change.tests.failed, 6) }, (_, i) => ({
    id: `case_${i}`, name: [t('Arabic invoice with mixed digits', 'فاتورة عربية بأرقام مختلطة'), t('Ticket in Gulf dialect', 'تذكرة باللهجة الخليجية'), t('Two-page purchase order', 'أمر شراء من صفحتين'), t('Leave request over balance', 'طلب إجازة يتجاوز الرصيد'), t('Duplicate vendor name', 'اسم مورد مكرر'), t('Hijri date in contract', 'تاريخ هجري في عقد')][i % 6],
    agent: model?.agentIds[i % Math.max(1, model.agentIds.length)] ?? '',
  }));
  return (
    <Sheet open={open} onOpenChange={onOpenChange} locale={lang} title={bi(change.change)} meta={<>{t('Applies', 'يُطبق')} <RelativeTime date={change.at} locale={lang} tone="inherit" tense="future" /></>}>
      <div className="flex flex-col gap-s6">
        <ProgressMeter label={t('Evaluation cases', 'حالات التقييم')} total={Math.max(1, change.tests.total)} locale={lang} showZero
          parts={[{ key: 'p', label: t('Passed', 'نجحت'), count: change.tests.passed, tone: 'success' }, { key: 'f', label: t('Failed', 'فشلت'), count: change.tests.failed, tone: 'danger' }, { key: 'w', label: t('Not run', 'لم تُشغّل'), count: change.tests.total - change.tests.passed - change.tests.failed, tone: 'neutral' }]} />
        {change.tests.total === 0 && <p className="m-0 text-body-sm text-fg-secondary">{t('Price change only. No behaviour change to test.', 'تغيير في السعر فقط، ولا تغيير في السلوك يستدعي الاختبار.')}</p>}
        {failed.length > 0 && (
          <Section first title={t('Failed cases', 'الحالات الفاشلة')} count={change.tests.failed}>
            <ul className="m-0 flex list-none flex-col p-0">{failed.map((f) => <ListRow key={f.id} locale={lang} title={f.name} meta={[<AgentName key="a" id={f.agent} />]} />)}</ul>
          </Section>
        )}
      </div>
    </Sheet>
  );
}

function RouteLine({ r, models }: { r: Route; models: Model[] }) {
  const t = useT();
  const bi = useBi();
  return (
    <li className="flex flex-col gap-s2 py-s3">
      <span className="text-body text-fg-primary">{bi(r.name)}</span>
      <ol className="m-0 flex list-none flex-wrap items-center gap-x-s3 gap-y-s1 p-0 text-body-sm text-fg-secondary">
        {r.chain.map((c, i) => {
          const m = models.find((x) => x.id === c.modelId);
          return (
            <li key={i} className="inline-flex items-center gap-s2">
              {i > 0 && <span aria-hidden className="text-fg-tertiary">{t('then', 'ثم')}</span>}
              <span>{m?.name} · {m ? bi(m.regionName) : ''}</span>
              {c.state !== 'ok' && <StatusText tone="warning">{t('Degraded', 'متراجع')}</StatusText>}
            </li>
          );
        })}
        <li className="text-fg-tertiary">{r.chain.length === 1 ? t('No fallback. Runs wait when it is down.', 'بلا بديل، وتنتظر عمليات التشغيل حين يتعطل.') : t('No fallback outside the Kingdom.', 'لا تحويل خارج المملكة.')}</li>
      </ol>
    </li>
  );
}

export function ModelsPage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const act = useAct();
  const q = useApi(['ops', 'models'], listModels);
  const [remove, setRemove] = useState<Model | null>(null);
  const [sheet, setSheet] = useState<ModelChange | null>(null);
  const columns: DataTableColumn<Model>[] = [
    { id: 'name', header: t('Model', 'النموذج'), width: 170, sortValue: (m) => m.name, list: 'title',
      cell: (m) => <span className="flex min-w-0 flex-col"><bdi dir="ltr" className="truncate">{m.name}</bdi><bdi dir="ltr" className="truncate text-caption text-fg-tertiary">{m.provider}</bdi></span> },
    { id: 'allowed', header: t('Allow list', 'قائمة المسموح'), width: 150, sortValue: (m) => Number(m.allowed), list: 'trailing',
      cell: (m) => m.allowed ? <StatusText tone="success" detail={m.builderDefault ? t('Default', 'افتراضي') : undefined}>{t('Allowed', 'مسموح')}</StatusText> : <StatusText tone="muted">{t('Not allowed', 'غير مسموح')}</StatusText> },
    { id: 'region', header: t('Runs in', 'يعمل في'), width: 130, sortValue: (m) => m.region, list: 'meta',
      cell: (m) => <span className="flex flex-col">{bi(m.regionName)}<bdi dir="ltr" className="font-mono text-caption text-fg-tertiary">{m.region}</bdi></span> },
    { id: 'res', header: t('Residency', 'إقامة البيانات'), width: 120, priority: 'low', sortValue: (m) => m.residency, list: 'meta',
      cell: (m) => m.residency === 'in_country' ? w.residency[m.residency] : <StatusText tone="warning" dot={false}>{w.residency[m.residency]}</StatusText> },
    { id: 'cost', header: t('Per 1M tokens, in and out', 'لكل مليون رمز، دخول وخروج'), width: 190, align: 'end', sortValue: (m) => m.costOut, list: 'none',
      cell: (m) => <span className="tabular-nums"><Money amount={m.costIn * 1000} locale={lang} /> · <Money amount={m.costOut * 1000} locale={lang} /></span> },
    { id: 'health', header: t('Health', 'الحالة'), width: 100, sortValue: (m) => m.health, list: 'none',
      cell: (m) => m.health === 'ok' ? <StatusText tone="success">{t('Up', 'يعمل')}</StatusText> : <StatusText tone={m.health === 'down' ? 'danger' : 'warning'}>{m.health === 'down' ? t('Down', 'متوقف') : t('Degraded', 'متراجع')}</StatusText> },
    { id: 'agents', header: t('Agents', 'الوكلاء'), width: 80, align: 'end', priority: 'low', sortValue: (m) => m.agentIds.length, list: 'none', cell: (m) => <span className="tabular-nums">{m.agentIds.length}</span> },
    { id: 'runs', header: t('Runs, 7 days', 'التشغيل، 7 أيام'), width: 100, align: 'end', priority: 'low', sortValue: (m) => m.runs7d, list: 'none', cell: (m) => <span className="tabular-nums">{m.runs7d.toLocaleString('en')}</span> },
  ];

  return (
    <Shell title={t('Models', 'النماذج')} breadcrumbs={[{ label: t('Overview', 'نظرة عامة'), href: '/admin' }, { label: t('Tools and models', 'الأدوات والنماذج') }]}>
      <div className="flex flex-col gap-s6">
        <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Tools and models', 'الأدوات والنماذج')} />
        <AreaTabs value="models" />
        <Async q={q} what={{ en: 'models', ar: 'النماذج' }} isEmpty={(d) => d.models.length === 0}
          empty={{ kind: 'first-use', icon: Boxes, title: t('No models available yet', 'لا نماذج متاحة بعد'), description: t('Your Auton FDE adds the models your contract covers.', 'يضيف مهندس Auton الميداني النماذج التي يشملها عقدك.') }}>
          {({ models, changes, routes }) => {
            const def = models.find((m) => m.builderDefault);
            const down = models.find((m) => m.allowed && m.health !== 'ok');
            return (
              <div className="flex flex-col gap-s6">
                <FactsRow facts={[
                  { label: t('Allowed', 'المسموحة'), value: t(`${models.filter((m) => m.allowed).length} of ${models.length}`, `${models.filter((m) => m.allowed).length} من ${models.length}`), numeric: true },
                  { label: t('Builder default', 'افتراضي البناة'), value: def ? `${def.name} · ${bi(def.regionName)}` : null },
                  { label: t('Data stays', 'تبقى البيانات'), value: t('In the Kingdom', 'داخل المملكة') },
                  { label: t('Model per step chosen by', 'يختار النموذج لكل خطوة'), value: t('Admins and FDEs', 'المسؤولون والمهندسون الميدانيون') },
                ]} />
                {down && <InlineAlert tone="warning" locale={lang} action={{ label: t('See affected runs', 'عرض التشغيلات المتأثرة'), href: '/admin/gateway/health' }}
                  message={t(`${down.name} in ${bi(down.regionName)} is degraded. Calls move to the next route in the Kingdom. ${agentsEn(down.agentIds.length)}, 31 runs affected.`, `${down.name} في ${bi(down.regionName)} متراجع، وتنتقل الطلبات إلى المسار التالي داخل المملكة. تأثر ${agentsAr(down.agentIds.length)} و31 عملية تشغيل.`)} />}
                <Section first title={t('Model catalog', 'دليل النماذج')} id="catalog" count={models.length}>
                  <DataTable label={t('Models', 'النماذج')} locale={lang} columns={columns} rows={models} getRowId={(m) => m.id} rowLabel={(m) => `${m.name} ${bi(m.regionName)}`} paging="none"
                    rowActions={(m) => m.allowed
                      ? [{ label: t('Remove from allow list', 'إزالة من قائمة المسموح'), tone: 'danger', onSelect: () => setRemove(m) }]
                      : [{ label: t('Allow model', 'السماح بالنموذج'), disabled: m.residency !== 'in_country', reason: t('Your residency setting keeps data in the Kingdom.', 'إعداد إقامة البيانات لديك يبقيها داخل المملكة.'),
                          onSelect: () => act(() => setModelAllowed(m.id, true), t(`${m.name} allowed.`, `سُمح بـ ${m.name}.`), { undo: () => setModelAllowed(m.id, false) }) }]} />
                </Section>
                <Section title={t('Upcoming model changes', 'تغييرات النماذج القادمة')} id="changes" count={changes.length}>
                  {changes.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('No changes announced by providers.', 'لم يعلن المزودون عن تغييرات.')}</p> : (
                    <ul className="m-0 flex list-none flex-col p-0">
                      {changes.map((c) => {
                        const tone = c.tests.total === 0 ? 'neutral' : c.tests.failed / c.tests.total > 0.1 ? 'danger' : c.tests.failed > 0 ? 'warning' : 'success';
                        return <ListRow key={c.id} locale={lang} title={bi(c.change)}
                          meta={[<RelativeTime key="d" date={c.at} locale={lang} tense="future" />, t(`${agentsEn(c.agents)}`, `${agentsAr(c.agents)}`)]}
                          trailing={<StatusText tone={tone}>{c.tests.total === 0 ? t('No tests needed', 'لا يلزم اختبار') : t(`${c.tests.passed} of ${c.tests.total} passed`, `نجح ${c.tests.passed} من ${c.tests.total}`)}</StatusText>}
                          actions={<TextButton tone="muted" onClick={() => setSheet(c)}>{t('Results', 'النتائج')}</TextButton>} />;
                      })}
                    </ul>
                  )}
                </Section>
                <Section title={t('Gateway routes', 'مسارات البوابة')} id="routes" count={routes.length}>
                  <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">{routes.map((r) => <RouteLine key={r.id} r={r} models={models} />)}</ul>
                </Section>
                {remove && <RemoveModelDialog model={remove} models={models} open onOpenChange={(o) => !o && setRemove(null)} />}
                {sheet && <ChangeSheet change={sheet} model={models.find((m) => m.id === sheet.modelId)} open onOpenChange={(o) => !o && setSheet(null)} />}
              </div>
            );
          }}
        </Async>
      </div>
    </Shell>
  );
}
