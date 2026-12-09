import { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router';
import {
  Avatar, Button, DataTable, Dialog, Field, ImpactSummary, InlineAlert, Link, ListRow, Money, NetworkGraph, NumberInput, PageHeader, PersonPicker, Select, Stat,
  StatusText, Switch, Tabs, TabsPanel, useToast, type DataTableColumn, type NetworkEdge, type NetworkNode,
  formatMoney,
} from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getLinking, removeLink, saveLimits, saveLinkSettings, setCallable, setPattern } from './api';
import { Page, useCanAct, useDirectory, useNames, useNum, useRefresh, useTeamName, useWords } from './shared';
import type { AgentLink, LinkType, RegAgent, RunLimitKey } from './types';

type Data = Awaited<ReturnType<typeof getLinking>>;

/** A15 Govern linking: who may link, allowed patterns, organisation run limits, who may call each agent, map of calls, multi-agent metrics. */
export function LinkingScreen() {
  const t = useT();
  const q = useApi(['registry-linking'], getLinking);
  return (
    <Page title={t('Linking', 'ربط الوكلاء')}>
      <Async q={q} what={{ en: 'linking settings', ar: 'إعدادات الربط' }}>{(d) => <Body d={d} />}</Async>
    </Page>
  );
}

function Body({ d }: { d: Data }) {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'map';
  const crossTeam = d.links.filter((l) => {
    const a = d.agents.find((x) => x.id === l.callerId); const b = d.agents.find((x) => x.id === l.calledId);
    return a && b && a.teamId !== b.teamId;
  }).length;
  return (
    <>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Linking', 'ربط الوكلاء')} facts={[
        { label: t('Links', 'الروابط'), value: d.links.length, numeric: true },
        { label: t('Across teams', 'بين الفرق'), value: crossTeam, numeric: true },
        { label: t('Broken', 'معطّلة'), value: d.links.filter((l) => l.status === 'broken').length, numeric: true },
        { label: t('External calls', 'استدعاءات خارجية'), value: <Link href="/admin/external">{d.external.filter((x) => x.status === 'allowed').length} {t('allowed', 'مسموح')}</Link> },
      ]} />
      <div className="mt-s6">
        <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })} label={t('Linking sections', 'أقسام الربط')} items={[
          { value: 'map', label: t('Map', 'الخريطة'), count: d.links.length },
          { value: 'callers', label: t('Who may call', 'من يستدعي'), count: d.agents.length },
          { value: 'rules', label: t('Rules and limits', 'القواعد والحدود') },
          { value: 'metrics', label: t('Multi-agent runs', 'التشغيلات متعددة الوكلاء') },
        ]}>
          <TabsPanel value="map"><MapTab d={d} /></TabsPanel>
          <TabsPanel value="callers"><CallersTab d={d} /></TabsPanel>
          <TabsPanel value="rules"><RulesTab d={d} /></TabsPanel>
          <TabsPanel value="metrics"><MetricsTab d={d} /></TabsPanel>
        </Tabs>
      </div>
    </>
  );
}

function MapTab({ d }: { d: Data }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const w = useWords();
  const team = useTeamName();
  const toast = useToast();
  const refresh = useRefresh();
  const { canAct } = useCanAct();
  const [remove, setRemove] = useState<AgentLink | null>(null);
  const agentName = (id: string) => { const a = d.agents.find((x) => x.id === id); return a ? bi(a.name) : id; };
  const ids = new Set(d.links.flatMap((l) => [l.callerId, l.calledId]));
  const nodes: NetworkNode[] = d.agents.filter((a) => ids.has(a.id)).map((a) => ({
    id: a.id, kind: 'agent', label: bi(a.name),
    detail: a.vendor === 'Auton' ? t(`Owner ${name(a.ownerId)} · ${team(a.teamId)}`, `المالك ${name(a.ownerId)} · ${team(a.teamId)}`) : t(`External · ${a.vendor}`, `خارجي · ${a.vendor}`),
  }));
  /** Read-only link types read; anything that passes work on carries write. */
  const edges: NetworkEdge[] = d.links.map((l) => ({ source: l.callerId, target: l.calledId, permission: l.type === 'parallel' || l.type === 'review' ? 'read' : 'write' }));
  const cols: DataTableColumn<AgentLink>[] = [
    { id: 'caller', header: t('Caller', 'المستدعي'), width: 220, list: 'title', sortValue: (l) => agentName(l.callerId),
      cell: (l) => <span className="flex min-w-0 items-center gap-s2"><Avatar kind="agent" size="sm" name={agentName(l.callerId)} agentId={l.callerId} decorative /><bdi dir="auto" className="truncate">{agentName(l.callerId)}</bdi></span> },
    { id: 'called', header: t('Calls', 'يستدعي'), width: 220, list: 'meta', sortValue: (l) => agentName(l.calledId),
      cell: (l) => <span className="flex min-w-0 items-center gap-s2"><Avatar kind="agent" size="sm" name={agentName(l.calledId)} agentId={l.calledId} decorative /><bdi dir="auto" className="truncate">{agentName(l.calledId)}</bdi></span> },
    { id: 'type', header: t('Link', 'الربط'), width: 170, list: 'meta', cell: (l) => w.link[l.type] },
    { id: 'calls', header: t('Calls, 30 days', 'الاستدعاءات، 30 يومًا'), width: 140, align: 'end', list: 'none', sortValue: (l) => l.calls30d, cell: (l) => <span className="tabular-nums">{l.calls30d}</span> },
    { id: 'status', header: t('Status', 'الحالة'), width: 200, list: 'trailing', sortValue: (l) => l.status,
      cell: (l) => <StatusText tone={l.status === 'active' ? 'success' : l.status === 'broken' ? 'danger' : 'neutral'}>
        {l.status === 'active' ? t('Active', 'نشط') : l.status === 'broken' ? t('Broken: called agent stopped', 'معطّل: الوكيل المستدعى متوقف') : t('Pending owner approval', 'بانتظار موافقة المالك')}
      </StatusText> },
  ];
  const caller = remove ? d.agents.find((a) => a.id === remove.callerId) : undefined;
  return (
    <div className="flex flex-col gap-s6">
      <NetworkGraph className="w-full" nodes={nodes} edges={edges} height={420} locale={lang}
        state={nodes.length ? 'ready' : 'empty'}
        summary={t(`${d.links.length} links between ${nodes.length} agents, including ${d.agents.filter((a) => a.kind === 'external' && ids.has(a.id)).length} from another vendor.`,
          `${d.links.length} روابط بين ${nodes.length} وكلاء، منها ${d.agents.filter((a) => a.kind === 'external' && ids.has(a.id)).length} من مورد آخر.`)} />
      <DataTable label={t('Links', 'الروابط')} columns={cols} rows={d.links} getRowId={(l) => l.id} rowLabel={(l) => `${agentName(l.callerId)} ${agentName(l.calledId)}`} paging="none" locale={lang}
        rowActions={canAct ? (l) => [{ label: t('Open caller', 'فتح المستدعي'), href: `/admin/agents/${l.callerId}?tab=linked` }, { type: 'separator' }, { label: t('Remove link', 'إزالة الربط'), tone: 'danger', onSelect: () => setRemove(l) }] : undefined} />
      <Dialog open={!!remove} onOpenChange={(o) => { if (!o) setRemove(null); }} tone="danger" locale={lang}
        title={remove ? t(`Remove the link from ${agentName(remove.callerId)} to ${agentName(remove.calledId)}?`, `إزالة الربط من ${agentName(remove.callerId)} إلى ${agentName(remove.calledId)}؟`) : ''}
        description={caller ? t(`${name(caller.ownerId)} is told. ${agentName(remove!.callerId)} fails at this step until it is rebuilt.`, `يُبلَّغ ${name(caller.ownerId)}، ويفشل ${agentName(remove!.callerId)} عند هذه الخطوة حتى يُعاد بناؤه.`) : undefined}
        confirmLabel={t('Remove link', 'إزالة الربط')}
        onConfirm={() => { if (!remove) return; const x = remove; return removeLink(x.id).then(async () => { await refresh('registry-linking', 'registry-agent'); toast.show({ tone: 'success', message: t('Link removed. Owner told.', 'أُزيل الربط وأُبلغ المالك.') }); }); }}>
        {remove && <ImpactSummary density="inline" heading={false} locale={lang} items={[
          { kind: 'agents', direction: 'affected', count: 1 + d.links.filter((l) => l.calledId === remove.callerId).length, severity: 'warning', text: t('composites break at this step', 'وكلاء مركبون يتعطلون عند هذه الخطوة') },
          { kind: 'runs', direction: 'affected', count: Math.round(remove.calls30d / 30), text: t('scheduled runs a day use it', 'تشغيلات مجدولة يوميًا تستخدمه') },
        ]} />}
      </Dialog>
    </div>
  );
}

function CallersTab({ d }: { d: Data }) {
  const nav = useNavigate();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const w = useWords();
  const team = useTeamName();
  const toast = useToast();
  const refresh = useRefresh();
  const { canAct } = useCanAct();
  const [ask, setAsk] = useState<{ a: RegAgent; to: RegAgent['callable']; breaks: AgentLink[] } | null>(null);
  const rank = { none: 0, team: 1, groups: 2, everyone: 3 };
  const change = (a: RegAgent, to: RegAgent['callable']) => {
    const callers = d.links.filter((l) => l.calledId === a.id);
    const breaks = rank[to] < rank[a.callable] ? callers.filter((l) => to === 'none' || d.agents.find((x) => x.id === l.callerId)?.teamId !== a.teamId) : [];
    if (breaks.length) { setAsk({ a, to, breaks }); return; }
    void setCallable(a.id, to).then(() => refresh('registry-linking'));
  };
  const cols: DataTableColumn<RegAgent>[] = [
    { id: 'name', header: t('Agent', 'الوكيل'), width: 260, list: 'title', sortValue: (a) => bi(a.name),
      cell: (a) => <span className="flex min-w-0 items-center gap-s2"><Avatar kind="agent" size="sm" name={bi(a.name)} agentId={a.id} decorative /><bdi dir="auto" className="truncate">{bi(a.name)}</bdi></span> },
    { id: 'owner', header: t('Owner', 'المالك'), width: 170, list: 'meta', cell: (a) => name(a.ownerId) },
    { id: 'team', header: t('Team', 'الفريق'), width: 130, list: 'meta', cell: (a) => team(a.teamId) },
    { id: 'callers', header: t('Called by', 'يستدعيه'), width: 110, align: 'end', list: 'none', sortValue: (a) => d.links.filter((l) => l.calledId === a.id).length, cell: (a) => <span className="tabular-nums">{d.links.filter((l) => l.calledId === a.id).length}</span> },
    { id: 'callable', header: t('Who may call it', 'من يستدعيه'), width: 220, list: 'trailing',
      cell: (a) => (canAct ? (
        <Select aria-label={t(`Who may call ${bi(a.name)}`, `من يستدعي ${bi(a.name)}`)} value={a.callable} onChange={(e) => change(a, e.target.value as RegAgent['callable'])}>
          {(Object.keys(w.callable) as RegAgent['callable'][]).map((k) => <option key={k} value={k}>{w.callable[k]}{k === 'groups' && a.callableGroups?.length ? `: ${a.callableGroups.map(name).join(', ')}` : ''}</option>)}
        </Select>
      ) : w.callable[a.callable]) },
  ];
  return (
    <>
      <DataTable label={t('Who may call each agent', 'من يستدعي كل وكيل')} columns={cols} rows={d.agents} getRowId={(a) => a.id} rowLabel={(a) => bi(a.name)} onNavigate={nav} rowHref={(a) => `/admin/agents/${a.id}?tab=linked`}
        paging="none" locale={lang} alert={<InlineAlert tone="neutral" locale={lang} message={t('New agents start callable by no one.', 'تبدأ الوكلاء الجديدة غير قابلة للاستدعاء من أحد.')} />} />
      <Dialog open={!!ask} onOpenChange={(o) => { if (!o) setAsk(null); }} tone="danger" locale={lang}
        title={ask ? t(`Make ${bi(ask.a.name)} callable by ${w.callable[ask.to].toLowerCase()}?`, `جعل ${bi(ask.a.name)} قابلًا للاستدعاء من: ${w.callable[ask.to]}؟`) : ''}
        description={t('These callers break and their owners are told.', 'يتعطل هؤلاء المستدعون ويُبلَّغ مالكوهم.')}
        confirmLabel={t('Change and break links', 'تغيير وتعطيل الروابط')}
        onConfirm={() => { if (!ask) return; const x = ask; return setCallable(x.a.id, x.to).then(async () => { await refresh('registry-linking'); toast.show({ tone: 'success', message: t(`${x.breaks.length} owners told.`, `أُبلغ ${x.breaks.length} مالكين.`) }); }); }}>
        <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
          {ask?.breaks.map((l) => { const c = d.agents.find((x) => x.id === l.callerId); return c && <ListRow key={l.id} title={bi(c.name)} meta={[name(c.ownerId), w.link[l.type]]} locale={lang} />; })}
        </ul>
      </Dialog>
    </>
  );
}

function RulesTab({ d }: { d: Data }) {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const bi = useBi();
  const toast = useToast();
  const refresh = useRefresh();
  const dir = useDirectory('both');
  const { canAct } = useCanAct();
  const s = d.settings;
  const [limits, setLimits] = useState(s.limits);
  const [confirm, setConfirm] = useState(false);
  const lowered = d.ownerLimits.filter((o) => o.value > limits[o.key]);
  const dirty = (Object.keys(limits) as RunLimitKey[]).some((k) => limits[k] !== s.limits[k]);
  const later: LinkType[] = ['handoff', 'orchestrator'];
  const save = () => saveLimits(limits).then(async (n) => {
    await refresh('registry-linking');
    toast.show({ tone: 'success', message: n ? t(`Limits saved. ${n} owner settings capped.`, `حُفظت الحدود، وخُفّض ${n} من إعدادات المالكين.`) : t('Limits saved.', 'حُفظت الحدود.') });
  });
  return (
    <div className="flex max-w-[720px] flex-col gap-s7">
      <section className="flex flex-col gap-s4">
        <h2 className="text-heading font-display">{t('Who may link agents', 'من يربط الوكلاء')}</h2>
        <Field label={t('People and groups', 'الأشخاص والمجموعات')} hint={t('They can build composites and add links.', 'يمكنهم بناء وكلاء مركبين وإضافة روابط.')} locale={lang}>
          <PersonPicker kind="both" multiple entries={dir} value={s.linkerIds} disabled={!canAct}
            onValueChange={(v) => { void saveLinkSettings({ linkerIds: (v as string[]) ?? [] }).then(() => refresh('registry-linking')); }} locale={lang} />
        </Field>
        <Switch label={t('Calls across teams need the called owner to approve', 'الاستدعاء بين الفرق يحتاج موافقة مالك الوكيل المستدعى')} checked={s.crossTeamApproval} disabled={!canAct}
          onCheckedChange={(v) => { void saveLinkSettings({ crossTeamApproval: v }).then(() => refresh('registry-linking')); }} />
      </section>
      <section className="flex flex-col gap-s4">
        <h2 className="text-heading font-display">{t('Allowed link types', 'أنواع الربط المسموحة')}</h2>
        <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
          {(Object.keys(s.patterns) as LinkType[]).map((k) => (
            <li key={k} className="py-s3">
              <Switch label={w.link[k]} hint={later.includes(k) ? t('Not available at launch', 'غير متاح عند الإطلاق') : undefined} checked={s.patterns[k]} disabled={!canAct || later.includes(k)}
                onCheckedChange={(v) => { void setPattern(k, v).then(() => refresh('registry-linking')); }} />
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-s4">
        <h2 className="text-heading font-display">{t('Limits for every linked run', 'حدود كل تشغيل مرتبط')}</h2>
        <p className="text-body-sm text-fg-secondary">{t('Owners may lower these, never raise them.', 'يمكن للمالكين خفضها لا رفعها.')}</p>
        <div className="grid gap-s5 min-[720px]:grid-cols-2">
          {(Object.keys(limits) as RunLimitKey[]).map((k) => (
            <Field key={k} label={w.limit[k]} locale={lang}>
              <NumberInput format={k === 'budget' ? 'money' : 'integer'} value={limits[k]} min={1} disabled={!canAct} locale={lang}
                onValueChange={(v) => setLimits((x) => ({ ...x, [k]: v ?? 1 }))} />
            </Field>
          ))}
        </div>
        {canAct && (
          <div className="flex items-center gap-s3">
            <Button variant="primary" aria-disabled={!dirty || undefined} onClick={() => { if (!dirty) return; if (lowered.length) setConfirm(true); else void save(); }}>{t('Save limits', 'حفظ الحدود')}</Button>
            {dirty && <span className="text-caption text-fg-tertiary">{t('Not saved', 'غير محفوظ')}</span>}
          </div>
        )}
      </section>
      <Dialog open={confirm} onOpenChange={setConfirm} locale={lang} title={t('Lower the limits?', 'خفض الحدود؟')}
        description={t('Owner settings above the new limits are capped. Owners are told.', 'تُخفَّض إعدادات المالكين التي تتجاوز الحدود الجديدة، ويُبلَّغون.')}
        confirmLabel={t('Save and cap', 'حفظ وخفض')} onConfirm={save}>
        <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
          {lowered.map((o) => {
            const a = d.agents.find((x) => x.id === o.agentId);
            return <ListRow key={o.agentId + o.key} title={a ? bi(a.name) : o.agentId} meta={[w.limit[o.key]]} locale={lang}
              trailing={<span className="tabular-nums">{o.key === 'budget' ? <><Money amount={o.value} locale={lang} /> {t('to', 'إلى')} <Money amount={limits[o.key]} locale={lang} /></> : t(`${o.value} to ${limits[o.key]}`, `${o.value} إلى ${limits[o.key]}`)}</span>} />;
          })}
        </ul>
      </Dialog>
    </div>
  );
}

function MetricsTab({ d }: { d: Data }) {
  const t = useT();
  const lang = useLang();
  const num = useNum();
  const m = d.metrics;
  if (!m.runs) return <p className="text-body-sm text-fg-secondary">{t('No multi-agent runs in the last 30 days.', 'لا تشغيلات متعددة الوكلاء في آخر 30 يومًا.')}</p>;
  return (
    <div className="flex flex-col gap-s6">
      <p className="text-body-sm text-fg-secondary">{t(`${num(m.runs)} multi-agent runs in the last 30 days`, `${num(m.runs)} تشغيلًا متعدد الوكلاء في آخر 30 يومًا`)}</p>
      <div className="grid gap-x-s6 gap-y-s5 min-[720px]:grid-cols-2 min-[1100px]:grid-cols-4">
        <Stat label={t('Cost per multi-agent run', 'تكلفة التشغيل متعدد الوكلاء')} value={m.multiCostPerRun} format="money" size="hero" locale={lang}
          note={t(`${(m.multiCostPerRun / m.singleCostPerRun).toFixed(1)} times a single-agent run (${formatMoney(m.singleCostPerRun, { locale: 'en' })})`, `${(m.multiCostPerRun / m.singleCostPerRun).toFixed(1)} أضعاف التشغيل بوكيل واحد (${formatMoney(m.singleCostPerRun, { locale: 'ar' })})`)} />
        <Stat label={t('Loops stopped', 'حلقات أُوقفت')} value={m.loopsStopped} locale={lang} />
        <Stat label={t('Limits hit', 'حدود بُلغت')} value={m.limitsHit} locale={lang} />
        <Stat label={t('Blocked write attempts', 'محاولات كتابة محظورة')} value={m.blockedWrites} locale={lang} href="/admin/incidents" />
      </div>
    </div>
  );
}
