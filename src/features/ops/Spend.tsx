import { useMemo, useState } from 'react';
import { Wallet } from 'lucide-react';
import {
  BarChart, Button, formatMoney, Sparkline, DataTable, Dialog, EmptyState, Field, InlineAlert, Money, NumberInput, PageHeader, ProgressMeter, Radio,
  RelativeTime, SegmentedControl, Select, Stat, StatusText, StackedBars, Textarea, type DataTableColumn, useMediaQuery, PHONE, type StackedBarsSeries, type StackedBarsView,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { AGENTS, agent } from '../../api/fixtures/agents';
import { PEOPLE } from '../../api/fixtures/people';
import { TEAMS } from '../../api/fixtures/org';
import { getSpend, raiseBudget, saveBudget } from './api';
import { MODELS } from './fixtures';
import type { Budget, BudgetScope, CostRow } from './types';
import { AgentName, Section, forced, minutesSince, useAct, useNames, agentsAr, agentsEn } from './ui';

const TEAM_TOKEN: Record<string, StackedBarsSeries['color']> = { t_fin: 'value', t_ops: 'agent', t_ppl: 'human', t_it: 'neutral' };

const budgetState = (b: Budget): 'within' | 'alert' | 'stopped' => {
  const cap = b.amount + (b.increase?.state === 'active' ? b.increase.amount : 0);
  return b.spent >= cap && b.limit === 'stop' ? 'stopped' : b.spent >= cap * (b.alertPct / 100) ? 'alert' : 'within';
};

function useScopeName() {
  const n = useNames();
  return (b: { scope: BudgetScope; refId: string }) => (b.scope === 'team' ? n.team(b.refId) : b.scope === 'agent' ? n.agent(b.refId) : n.person(b.refId));
}

export function BudgetDialog({ open, onOpenChange, initial }: { open: boolean; onOpenChange: (o: boolean) => void; initial?: Budget }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const act = useAct();
  const [scope, setScope] = useState<BudgetScope>(initial?.scope ?? 'team');
  const [ref, setRef] = useState(initial?.refId ?? '');
  const [amount, setAmount] = useState<number | null>(initial?.amount ?? null);
  const [alertPct, setAlertPct] = useState<number | null>(initial?.alertPct ?? 80);
  const [limit, setLimit] = useState<Budget['limit']>(initial?.limit ?? 'stop');
  const targets = scope === 'team' ? TEAMS.map((x) => ({ id: x.id, name: bi(x.name) })) : scope === 'agent' ? AGENTS.map((a) => ({ id: a.id, name: bi(a.name) })) : PEOPLE.filter((p) => p.status === 'active').map((p) => ({ id: p.id, name: bi(p.name) }));
  const affected = scope === 'team' ? AGENTS.filter((a) => a.teamId === ref).length : scope === 'agent' ? 1 : AGENTS.filter((a) => a.ownerId === ref).length;
  const pctErr = alertPct != null && (alertPct < 10 || alertPct > 100) ? t('Use a value from 10 to 100.', 'استخدم قيمة من 10 إلى 100.') : undefined;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={initial ? t('Edit budget', 'تعديل الميزانية') : t('Set budget', 'تحديد ميزانية')}
      confirmLabel={t('Save budget', 'حفظ الميزانية')} pendingLabel={t('Saving', 'جارٍ الحفظ')} confirmDisabled={!ref || !amount || !!pctErr}
      onConfirm={() => act(() => saveBudget({ id: initial?.id, scope, refId: ref, amount: amount!, alertPct: alertPct ?? 80, limit }), t('Budget saved.', 'حُفظت الميزانية.'))}>
      <div className="flex flex-col gap-s5">
        <div className="grid gap-s4 min-[720px]:grid-cols-2">
          <Field label={t('Applies to', 'ينطبق على')}>
            <Select value={scope} onChange={(e) => { setScope(e.target.value as BudgetScope); setRef(''); }} width="full" disabled={!!initial}>
              <option value="team">{t('Team', 'فريق')}</option><option value="agent">{t('Agent', 'وكيل')}</option><option value="owner">{t('Person', 'شخص')}</option>
            </Select>
          </Field>
          <Field label={scope === 'team' ? t('Team', 'الفريق') : scope === 'agent' ? t('Agent', 'الوكيل') : t('Person', 'الشخص')}>
            <Select value={ref} onChange={(e) => setRef(e.target.value)} placeholder={t('Choose', 'اختر')} width="full" disabled={!!initial}>
              {targets.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="grid gap-s4 min-[720px]:grid-cols-2">
          <Field label={t('Monthly budget', 'الميزانية الشهرية')}><NumberInput value={amount} onValueChange={setAmount} format="money" min={0} locale={lang} /></Field>
          <Field label={t('Alert at', 'تنبيه عند')} error={pctErr}><NumberInput value={alertPct} onValueChange={setAlertPct} unit="%" unitSpoken={t('percent', 'بالمئة')} min={10} max={100} locale={lang} /></Field>
        </div>
        <Field as="group" label={t('At the limit', 'عند بلوغ الحد')}>
          <Radio value={limit} onValueChange={(v) => setLimit(v as Budget['limit'])} options={[
            { value: 'stop', label: t('Stop new runs and pause runs in progress', 'إيقاف عمليات التشغيل الجديدة وتعليق الجارية') },
            { value: 'alert', label: t('Alert only', 'تنبيه فقط') },
          ]} />
        </Field>
        {ref && <p className="m-0 text-body-sm text-fg-secondary">{t(`Applies to ${agentsEn(affected)}. Owner and team admin are told at the alert level and at the limit.`, `ينطبق على ${agentsAr(affected)}، ويُبلَّغ المالك ومسؤول الفريق عند مستوى التنبيه وعند الحد.`)}</p>}
      </div>
    </Dialog>
  );
}

function RaiseDialog({ b, open, onOpenChange }: { b: Budget; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const act = useAct();
  const name = useScopeName()(b);
  const [kind, setKind] = useState<'once' | 'raise'>('once');
  const [amount, setAmount] = useState<number | null>(Math.round(b.amount * 0.1));
  const [reason, setReason] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t(`Raise budget for ${name}?`, `رفع ميزانية ${name}؟`)}
      description={b.pausedRuns ? t(`${b.pausedRuns} paused runs resume from where they stopped.`, `تُستأنف ${b.pausedRuns} عمليات تشغيل معلّقة من حيث توقفت.`) : undefined}
      confirmLabel={kind === 'once' ? t('Give increase', 'منح الزيادة') : t('Raise budget', 'رفع الميزانية')} pendingLabel={t('Saving', 'جارٍ الحفظ')} confirmDisabled={!amount || !reason.trim()}
      onConfirm={() => act(() => raiseBudget(b.id, amount!, kind === 'once', reason), (r) => r.resumed ? t(`Budget raised. ${r.resumed} runs resumed.`, `رُفعت الميزانية واستُؤنفت ${r.resumed} عمليات تشغيل.`) : t('Budget raised.', 'رُفعت الميزانية.'))}>
      <div className="flex flex-col gap-s5">
        <Field as="group" label={t('Kind', 'النوع')}>
          <Radio value={kind} onValueChange={(v) => setKind(v as 'once' | 'raise')} options={[
            { value: 'once', label: t('One-time increase', 'زيادة لمرة واحدة'), hint: t('Ends with this month.', 'تنتهي بنهاية هذا الشهر.') },
            { value: 'raise', label: t('Raise the monthly budget', 'رفع الميزانية الشهرية') },
          ]} />
        </Field>
        <Field label={t('Amount', 'المبلغ')} hint={amount ? <>{t('New limit', 'الحد الجديد')} <Money amount={b.amount + amount} locale={lang} /></> : undefined}>
          <NumberInput value={amount} onValueChange={setAmount} format="money" min={0} locale={lang} />
        </Field>
        <Field label={t('Reason', 'السبب')} hint={t('Recorded in the ledger.', 'يُسجَّل في السجل.')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow /></Field>
      </div>
    </Dialog>
  );
}

export function SpendPage() {
  const t = useT();
  const lang = useLang();
  const n = useNames();
  const scopeName = useScopeName();
  const q = useApi(['ops', 'spend'], getSpend);
  const [setOpen, setSetOpen] = useState(false);
  const [edit, setEdit] = useState<Budget | null>(null);
  const [raise, setRaise] = useState<Budget | null>(null);
  const [by, setBy] = useState<'agent' | 'team'>('agent');

  return (
    <Shell title={t('Spend', 'الإنفاق')} breadcrumbs={[{ label: t('Overview', 'نظرة عامة'), href: '/admin' }, { label: t('Spend', 'الإنفاق') }]}>
      <Async q={q} what={{ en: 'spend', ar: 'الإنفاق' }} isEmpty={(d) => d.budgets.length === 0}
        empty={{ kind: 'first-use', icon: Wallet, title: t('No budgets yet', 'لا ميزانيات بعد'), description: t('Agents cannot publish without one.', 'لا يُنشر وكيل دون ميزانية.'), action: { label: t('Set budget', 'تحديد ميزانية'), variant: 'primary', onSelect: () => setSetOpen(true) } }}>
        {(d) => <SpendBody d={d} onSet={() => setSetOpen(true)} onEdit={setEdit} onRaise={setRaise} by={by} setBy={setBy} scopeName={scopeName} n={n} lang={lang} t={t} />}
      </Async>
      <BudgetDialog open={setOpen} onOpenChange={setSetOpen} />
      {edit && <BudgetDialog open initial={edit} onOpenChange={(o) => !o && setEdit(null)} />}
      {raise && <RaiseDialog b={raise} open onOpenChange={(o) => !o && setRaise(null)} />}
    </Shell>
  );
}

type SpendData = Awaited<ReturnType<typeof getSpend>>;

function SpendBody({ d, onSet, onEdit, onRaise, by, setBy, scopeName, n, lang, t }: {
  d: SpendData; onSet: () => void; onEdit: (b: Budget) => void; onRaise: (b: Budget) => void; by: 'agent' | 'team'; setBy: (v: 'agent' | 'team') => void;
  scopeName: (b: { scope: BudgetScope; refId: string }) => string; n: ReturnType<typeof useNames>; lang: 'en' | 'ar'; t: ReturnType<typeof useT>;
}) {
  const bi = useBi();
  const phone = useMediaQuery(PHONE);
  const teamBudgets = d.budgets.filter((b) => b.scope === 'team');
  const spent = teamBudgets.reduce((s, b) => s + b.spent, 0);
  const budgetTotal = teamBudgets.reduce((s, b) => s + b.amount, 0);
  const verified = d.costs.filter((c) => c.kind === 'team').reduce((s, c) => s + c.verified, 0);
  const stopped = d.budgets.filter((b) => budgetState(b) === 'stopped');
  const atAlert = d.budgets.filter((b) => budgetState(b) === 'alert');
  // Team spend so far this month as stacked daily bars (A7.1); the rest of the month is the forecast Stat, not drawn.
  const series: StackedBarsSeries[] = useMemo(() => d.daily.map((s) => ({ key: s.team, label: n.team(s.team), color: TEAM_TOKEN[s.team] ?? 'neutral' })), [d.daily, n]);
  const bars = useMemo(() => (d.daily[0]?.points ?? []).filter((p) => !p.estimated).map((p, i) => ({
    x: p.x, parts: Object.fromEntries(d.daily.map((s) => [s.team, s.points[i]?.y ?? 0])),
  })), [d.daily]);
  const [view, setView] = useState<StackedBarsView>('day');
  const forecast = d.daily.reduce((s, x) => s + x.points.reduce((a, p) => a + (p.y ?? 0), 0), 0);
  const stale = forced('stale') ? new Date(Date.now() - 3 * 3600e3) : new Date(d.updatedAt);
  const isStale = minutesSince(stale.toISOString()) > 60;

  const budgetCols: DataTableColumn<Budget>[] = [
    { id: 'scope', header: t('Budget', 'الميزانية'), width: 210, sortValue: (b) => scopeName(b), list: 'title',
      cell: (b) => <span className="flex min-w-0 flex-col">{b.scope === 'agent' ? <AgentName id={b.refId} /> : <bdi dir="auto" className="truncate">{scopeName(b)}</bdi>}<span className="text-caption text-fg-tertiary">{b.scope === 'team' ? t('Team', 'فريق') : b.scope === 'agent' ? t('Agent', 'وكيل') : t('Personal cap', 'حد شخصي')}</span></span> },
    { id: 'use', header: t('Spent this month', 'المُنفق هذا الشهر'), width: 310, sortValue: (b) => b.spent / b.amount, list: 'meta',
      cell: (b) => { const cap = b.amount + (b.increase?.state === 'active' ? b.increase.amount : 0); const st = budgetState(b);
        // Under 720px the row is a list and meta is a line of text: amounts in words, no meter inside it.
        if (phone) return <span><Money amount={b.spent} locale={lang} /> {t('of', 'من')} <Money amount={cap} locale={lang} /></span>;
        return (
        <ProgressMeter size="sm" measure="money" locale={lang} label={scopeName(b)} total={cap} thresholds={{ alert: cap * b.alertPct / 100, limit: cap }}
          parts={[{ key: 's', label: t('Spent', 'المُنفق'), count: Math.min(b.spent, cap), tone: st === 'stopped' ? 'danger' : st === 'alert' ? 'warning' : 'success' }]} />); } },
    { id: 'state', header: t('State', 'الحالة'), width: 210, sortValue: (b) => ['stopped', 'alert', 'within'].indexOf(budgetState(b)), list: 'trailing',
      cell: (b) => { const st = budgetState(b); return st === 'stopped' ? <StatusText tone="danger" detail={t(`${b.pausedRuns} runs paused`, `${b.pausedRuns} عمليات معلّقة`)}>{t('Stopped at limit', 'توقف عند الحد')}</StatusText>
        : st === 'alert' ? <StatusText tone="warning">{t('At alert level', 'عند مستوى التنبيه')}</StatusText>
        : b.increase?.state === 'active' ? <StatusText tone="neutral" detail={<>+<Money amount={b.increase.amount} locale={lang} /></>}>{t('Increase active', 'زيادة سارية')}</StatusText>
        : <StatusText tone="success">{t('Within budget', 'ضمن الميزانية')}</StatusText>; } },
    { id: 'trend', header: t('Daily, 14 days', 'يوميًا، 14 يومًا'), width: 100, priority: 'low', list: 'none',
      cell: (b) => <Sparkline data={b.trend} measure="money" locale={lang} accent={budgetState(b) === 'within' ? 'neutral' : 'waiting'} tooltip summary={t(`${scopeName(b)} daily spend, 14 days`, `الإنفاق اليومي لـ ${scopeName(b)}، 14 يومًا`)} /> },
    { id: 'alert', header: t('Alert at', 'تنبيه عند'), width: 90, align: 'end', priority: 'low', sortValue: (b) => b.alertPct, list: 'none', cell: (b) => <span className="tabular-nums">{b.alertPct}%</span> },
    { id: 'limit', header: t('At the limit', 'عند الحد'), width: 130, priority: 'low', sortValue: (b) => b.limit, list: 'none', cell: (b) => (b.limit === 'stop' ? t('Stop and pause', 'إيقاف وتعليق') : t('Alert only', 'تنبيه فقط')) },
  ];
  const costRows = d.costs.filter((c) => c.kind === by);
  const costCols: DataTableColumn<CostRow>[] = [
    { id: 'name', header: by === 'agent' ? t('Agent', 'الوكيل') : t('Team', 'الفريق'), width: 220, sortValue: (c) => (by === 'agent' ? n.agent(c.refId) : n.team(c.refId)), list: 'title',
      cell: (c) => (by === 'agent' ? <span className="flex flex-col"><AgentName id={c.refId} />{agent(c.refId)?.kind === 'external' && <span className="text-caption text-fg-tertiary">{t('Reported by vendor', 'بحسب تقرير المورّد')}</span>}</span> : n.team(c.refId)) },
    { id: 'cpd', header: t('Per verified decision', 'لكل قرار موثّق'), width: 180, align: 'end', sortValue: (c) => c.spend / Math.max(1, c.verified), list: 'trailing', cell: (c) => <Money amount={c.spend / Math.max(1, c.verified)} locale={lang} /> },
    { id: 'delta', header: t('Last month', 'الشهر الماضي'), width: 150, align: 'end', sortValue: (c) => c.prev, list: 'none',
      cell: (c) => { const now = c.spend / Math.max(1, c.verified); const pct = Math.round(((now - c.prev) / c.prev) * 100); return <span className="flex items-center justify-end gap-s2"><Money amount={c.prev} locale={lang} />{Math.abs(pct) >= 5 && <StatusText tone={pct > 0 ? 'warning' : 'neutral'} dot={false}>{pct > 0 ? `+${pct}%` : `${pct}%`}</StatusText>}</span>; } },
    { id: 'verified', header: t('Verified decisions', 'القرارات الموثّقة'), width: 160, align: 'end', sortValue: (c) => c.verified, list: 'meta', cell: (c) => <span className="tabular-nums">{c.verified.toLocaleString('en')}</span> },
    { id: 'spend', header: t('Spend', 'الإنفاق'), width: 160, align: 'end', sortValue: (c) => c.spend, list: 'none', cell: (c) => <Money amount={c.spend} locale={lang} /> },
  ];

  return (
    <div className="flex flex-col gap-s7">
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Spend', 'الإنفاق')}
        facts={[
          { label: t('Period', 'الفترة'), value: new Date().toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { month: 'long', year: 'numeric' }) },
          { label: t('Updated', 'آخر تحديث'), value: isStale ? <StatusText tone="warning"><RelativeTime date={stale} locale={lang} tone="inherit" /></StatusText> : <RelativeTime date={stale} locale={lang} tone="inherit" /> },
          { label: t('Runs charge', 'يُحمَّل التشغيل على'), value: t('Team, then personal cap', 'الفريق ثم الحد الشخصي') },
        ]}
        actions={<Button variant="primary" onClick={onSet}>{t('Set budget', 'تحديد ميزانية')}</Button>} />

      {stopped.map((b) => <InlineAlert key={b.id} tone="danger" locale={lang} action={{ label: t('Raise budget', 'رفع الميزانية'), onSelect: () => onRaise(b) }}
        message={t(`${scopeName(b)} stopped at its limit. ${b.pausedRuns} runs paused. ${n.person(agent(b.refId)?.ownerId)} and the team admin were told.`, `توقف ${scopeName(b)} عند حده، وعُلّقت ${b.pausedRuns} عمليات تشغيل. أُبلغ ${n.person(agent(b.refId)?.ownerId)} ومسؤول الفريق.`)} />)}
      {forced('partial') && <InlineAlert tone="warning" locale={lang} message={t('Costs from 1 provider are delayed. Totals may rise.', 'تكاليف مزوّد واحد متأخرة، وقد ترتفع المجاميع.')} />}

      <div className="grid grid-cols-2 gap-x-s6 gap-y-s5 min-[1100px]:grid-cols-4">
        <Stat size="hero" label={t('Spend this month', 'الإنفاق هذا الشهر')} value={spent} format="money" locale={lang} delta={{ value: 22, period: t('last month', 'الشهر الماضي'), good: 'down' }} state={isStale ? 'stale' : 'ready'} />
        <Stat label={t('Forecast for the month', 'المتوقع للشهر')} value={Math.round(forecast)} format="money" locale={lang} note={forecast > budgetTotal ? t(`Above the team budgets of ${formatMoney(budgetTotal, { locale: 'en' })}`, `أعلى من ميزانيات الفرق البالغة ${formatMoney(budgetTotal, { locale: 'ar' })}`) : undefined} />
        <Stat label={t('Cost per verified decision', 'التكلفة لكل قرار موثّق')} value={Math.round((spent / verified) * 100) / 100} format="money" locale={lang} delta={{ value: -8, period: t('last month', 'الشهر الماضي'), good: 'down' }} />
        <Stat label={t('Budgets needing action', 'ميزانيات تحتاج إجراء')} value={stopped.length + atAlert.length} locale={lang} emptyText={t('All within budget', 'كلها ضمن الميزانية')} />
      </div>

      <StackedBars className="w-full" measure="money" locale={lang} label={t('Spend by team', 'الإنفاق حسب الفريق')} series={series} data={bars} hero={false}
        view={view} onViewChange={setView} views={['day', 'week']} updatedAt={stale} />

      <Section first title={t('Budgets', 'الميزانيات')} id="budgets" count={d.budgets.length}>
        <DataTable label={t('Budgets', 'الميزانيات')} locale={lang} columns={budgetCols} rows={d.budgets} getRowId={(b) => b.id} rowLabel={(b) => scopeName(b)} paging="none" defaultSort={{ id: 'state', direction: 'asc' }}
          rowActions={(b) => [{ label: t('Edit budget', 'تعديل الميزانية'), onSelect: () => onEdit(b) }, { label: t('Raise or give one-time increase', 'رفع أو زيادة لمرة واحدة'), onSelect: () => onRaise(b) }]} />
      </Section>

      <Section title={t('Cost per verified decision', 'التكلفة لكل قرار موثّق')} id="cpd"
        actions={<SegmentedControl size="sm" label={t('Group by', 'التجميع حسب')} value={by} onValueChange={(v) => setBy(v as 'agent' | 'team')} options={[{ value: 'agent', label: t('Agents', 'الوكلاء') }, { value: 'team', label: t('Teams', 'الفرق') }]} />}>
        <DataTable label={t('Cost per verified decision', 'التكلفة لكل قرار موثّق')} locale={lang} columns={costCols} rows={costRows} getRowId={(c) => c.id} rowLabel={(c) => (by === 'agent' ? n.agent(c.refId) : n.team(c.refId))} paging="none" defaultSort={{ id: 'cpd', direction: 'desc' }}
          empty={<EmptyState kind="none-today" size="sm" locale={lang} title={t('No verified decisions this month', 'لا قرارات موثّقة هذا الشهر')} />} />
      </Section>

      <Section title={t('By model', 'حسب النموذج')} id="models">
        <BarChart className="w-full" label={t('Spend this month by model', 'الإنفاق هذا الشهر حسب النموذج')} measure="money" accent="value" highlight="max" size="sm" hero={false} locale={lang}
          data={d.models.map((m) => { const mm = MODELS.find((x) => x.id === m.modelId); return { x: mm ? `${mm.name} · ${bi(mm.regionName)}` : m.modelId, y: m.spend }; })} />
      </Section>
    </div>
  );
}
