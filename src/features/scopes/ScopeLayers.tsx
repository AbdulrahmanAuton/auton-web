import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  Button, DataTable, Dialog, EmptyState, Field, PageHeader, PersonPicker, Radio, RelativeTime, Select, StatusText, Textarea, useToast,
  type DataTableColumn,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { AGENTS } from '../../api/fixtures/agents';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { endException, extendException, getDurations, grantException, KEY, listExceptions, listScopes, parentsOf } from './api';
import { daysUntil, Section, SubNav, useDirectory, useName, useRefresh, useWords, Who } from './parts';
import type { Scope, ScopeEntry, ScopeException } from './types';
import { AUTONOMY_ORDER } from './types';

/** P5: how the organisation, department and team layers combine for one team, and the exceptions that widen one holder. */
export function ScopeLayers() {
  const t = useT();
  const { has } = useSession();
  const scopes = useApi([KEY, 'scopes'], listScopes);
  const exceptions = useApi([KEY, 'exceptions'], listExceptions);
  const [grant, setGrant] = useState(false);
  return (
    <Shell title={t('Layers and exceptions', 'الطبقات والاستثناءات')} breadcrumbs={[{ label: t('Access', 'الوصول') }, { label: t('Scopes', 'النطاقات'), href: '/access/scopes' }, { label: t('Layers and exceptions', 'الطبقات والاستثناءات') }]}>
      <PageHeader title={t('Scopes', 'النطاقات')}
        actions={has('admin') ? <Button variant="primary" iconStart={Plus} data-open="grant" onClick={() => setGrant(true)}>{t('Grant exception', 'منح استثناء')}</Button> : undefined} />
      <SubNav label={t('Scopes views', 'عروض النطاقات')} value="layers" items={[
        { value: 'list', label: t('All scopes', 'كل النطاقات'), href: '/access/scopes' },
        { value: 'layers', label: t('Layers and exceptions', 'الطبقات والاستثناءات'), href: '/access/layers' },
      ]} />
      <div className="mt-s5 flex flex-col gap-s7">
        <Async q={scopes} what={{ en: 'scope layers', ar: 'طبقات النطاق' }}>{(all) => <LayerTable all={all} />}</Async>
        <Async q={exceptions} what={{ en: 'exceptions', ar: 'الاستثناءات' }}>
          {(ex) => <Exceptions ex={ex} all={scopes.data ?? []} />}
        </Async>
      </div>
      {scopes.data && <GrantDialog open={grant} onOpenChange={setGrant} all={scopes.data} />}
    </Shell>
  );
}

type Row = { id: string; name: string; group: string; cells: (string | null)[]; locked: (boolean)[]; effective: string; by: string };

function LayerTable({ all }: { all: Scope[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const teams = all.filter((s) => s.layer === 'team');
  const [teamId, setTeamId] = useState(teams.find((s) => s.id === 's_fin_ap')?.id ?? teams[0]?.id ?? all[0]?.id);
  const leaf = all.find((s) => s.id === teamId) ?? all[0];
  const path = leaf ? [...parentsOf(leaf, all).reverse(), leaf] : [];
  const rows: Row[] = useMemo(() => {
    if (!path.length) return [];
    const base = path[0];
    const value = (e: ScopeEntry | undefined) => !e ? null : e.kind === 'action'
      ? `${w.autonomy[e.autonomy ?? 'alone']}${e.amountLimit != null ? `, ${t('up to', 'حتى')} ${e.amountLimit.toLocaleString('en-US')}` : ''}` : t('Included', 'مُضمَّن');
    const out: Row[] = base.entries.map((be) => {
      const es = path.map((s) => s.entries.find((e) => e.id === be.id));
      const firstMissing = es.findIndex((e) => !e);
      let eff: ScopeEntry | undefined = es[es.length - 1];
      let byIdx = path.length - 1;
      if (firstMissing >= 0) { eff = undefined; byIdx = firstMissing; }
      else if (be.kind === 'action') {
        // Autonomy and limits take the strictest value across layers.
        byIdx = es.reduce((m, e, i) => (AUTONOMY_ORDER.indexOf(e!.autonomy ?? 'alone') > AUTONOMY_ORDER.indexOf(es[m]!.autonomy ?? 'alone') || (e!.amountLimit ?? Infinity) < (es[m]!.amountLimit ?? Infinity) ? i : m), 0);
        eff = es[byIdx];
      }
      return { id: be.id, name: bi(be.name), group: w.kindOne[be.kind], cells: es.map(value), locked: es.map((e) => e?.source === 'locked'), effective: value(eff) ?? t('Not included', 'غير مُضمَّن'), by: bi(path[byIdx].name) };
    });
    const lim = (k: keyof Scope['limits'], label: string) => {
      const vs = path.map((s) => s.limits[k]);
      const min = Math.min(...vs);
      out.push({ id: `l_${k}`, name: label, group: t('Run limits', 'حدود التشغيل'), cells: vs.map((v) => v.toLocaleString('en-US')), locked: path.map((s, i) => i > 0 && path.slice(0, i).some((p) => p.locks.includes('limits'))), effective: min.toLocaleString('en-US'), by: bi(path[vs.indexOf(min)].name) });
    };
    lim('costPerRun', t('Cost per run, SAR', 'التكلفة لكل تشغيل، ر.س'));
    lim('steps', t('Steps per run', 'الخطوات لكل تشغيل'));
    lim('depth', t('Depth of agent calls', 'عمق الاستدعاء'));
    const order = ['builder', 'team', 'groups', 'org'];
    const auds = path.map((s) => s.audience);
    const narrow = auds.reduce((m, a, i) => (order.indexOf(a) < order.indexOf(auds[m]) ? i : m), 0);
    out.push({ id: 'aud', name: t('Widest audience', 'أوسع جمهور'), group: t('Reach', 'الوصول'), cells: auds.map((a) => w.audience[a]), locked: path.map(() => false), effective: w.audience[auds[narrow]], by: bi(path[narrow].name) });
    return out;
  }, [path.map((p) => p.id + p.version).join(), lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const columns: DataTableColumn<Row>[] = [
    { id: 'name', header: t('Item', 'العنصر'), width: 220, list: 'title', cell: (r) => <span className="flex min-w-0 flex-col"><bdi dir="auto" className="truncate">{r.name}</bdi><span className="text-caption text-fg-tertiary">{r.group}</span></span> },
    ...path.map((s, i): DataTableColumn<Row> => ({
      id: s.id, header: bi(s.name), width: 190, priority: i === 0 || i === path.length - 1 ? 'high' : 'low', list: 'none',
      cell: (r) => r.cells[i] == null ? <span className="text-fg-tertiary">{t('Not included', 'غير مُضمَّن')}</span>
        : <span className="text-fg-secondary">{r.cells[i]}{r.locked[i] ? <span className="text-fg-tertiary">{t(', locked', '، مقفل')}</span> : null}</span>,
    })),
    { id: 'eff', header: t('Agents get', 'ما تحصل عليه الوكلاء'), width: 230, list: 'meta', cell: (r) => <span className="flex min-w-0 flex-col"><span className="text-fg-primary">{r.effective}</span><span className="text-caption text-fg-tertiary">{t(`Set by ${r.by}`, `يحدده ${r.by}`)}</span></span> },
  ];
  return (
    <Section id="layers" title={t('How layers combine', 'كيف تجتمع الطبقات')}
      end={teams.length > 0 ? (
        <Field label={t('Team scope', 'نطاق الفريق')} layout="inline" locale={lang}>
          <Select value={teamId} onChange={(e) => setTeamId(e.target.value)}>{teams.map((s) => <option key={s.id} value={s.id}>{bi(s.name)}</option>)}</Select>
        </Field>
      ) : undefined}>
      <p className="m-0 max-w-[68ch] text-body-sm text-fg-secondary">{t('Each layer can only narrow the one before it. The strictest value wins.', 'كل طبقة لا تملك إلا تضييق ما قبلها، والقيمة الأشد هي التي تسري.')}</p>
      <DataTable<Row> label={t('Scope layers', 'طبقات النطاق')} columns={columns} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => r.name} density="compact" paging="none" locale={lang} stickyColumn />
    </Section>
  );
}

function Exceptions({ ex, all }: { ex: ScopeException[]; all: Scope[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const { has } = useSession();
  const name = useName();
  const rows = [...ex].sort((a, b) => (a.status === b.status ? new Date(a.endsAt).getTime() - new Date(b.endsAt).getTime() : a.status === 'active' ? -1 : 1));
  const holderWord = { person: t('Person', 'شخص'), agent: t('Agent', 'وكيل'), fde: t('FDE', 'مهندس ميداني') };
  const columns: DataTableColumn<ScopeException>[] = [
    { id: 'holder', header: t('Holder', 'صاحب الاستثناء'), width: 210, list: 'title', cell: (r) => <Who id={r.holder.id} kind={r.holder.kind === 'agent' ? 'agent' : 'person'} detail={holderWord[r.holder.kind]} /> },
    { id: 'item', header: t('Widens to', 'يوسّع إلى'), width: 240, list: 'meta', cell: (r) => <bdi dir="auto">{bi(r.item)}</bdi> },
    { id: 'within', header: t('Within', 'ضمن'), width: 170, priority: 'low', list: 'none', cell: (r) => bi(all.find((s) => s.id === r.parentScopeId)?.name ?? { en: '', ar: '' }) },
    { id: 'reason', header: t('Reason', 'السبب'), width: 220, priority: 'low', list: 'none', cell: (r) => <span className="line-clamp-2 text-fg-secondary">{bi(r.reason)}</span> },
    { id: 'by', header: t('Granted by', 'منحه'), width: 150, priority: 'low', list: 'none', cell: (r) => name(r.grantedById) },
    { id: 'ends', header: t('Ends', 'ينتهي'), width: 170, list: 'trailing', sortValue: (r) => r.endsAt,
      cell: (r) => r.status === 'ended' ? <StatusText tone="muted" detail={<RelativeTime date={r.endsAt} locale={lang} tone="inherit" />}>{t('Ended', 'انتهى')}</StatusText>
        : <StatusText tone={daysUntil(r.endsAt) <= 7 ? 'warning' : 'neutral'} detail={<RelativeTime date={r.endsAt} locale={lang} tone="inherit" tense="future" />}>{t('Active', 'نشط')}</StatusText> },
  ];
  return (
    <Section id="ex" title={t('Exceptions', 'الاستثناءات')} count={ex.filter((x) => x.status === 'active').length}>
      {ex.length === 0 ? <EmptyState kind="none-today" locale={lang} title={t('No exceptions. Every agent runs within its scopes.', 'لا استثناءات، وكل الوكلاء تعمل ضمن نطاقاتها.')} /> : (
        <DataTable<ScopeException> label={t('Exceptions', 'الاستثناءات')} columns={columns} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => bi(r.item)} paging="none" locale={lang}
          rowActions={(r) => (r.status === 'active' && has('admin', 'team_admin') ? [
            { label: t('Extend 30 days', 'تمديد 30 يومًا'), onSelect: async () => { await extendException(r.id, 30); refresh(); toast({ message: t('Extended by 30 days', 'مُدد 30 يومًا') }); } },
            { type: 'separator' as const },
            { label: t('End now', 'إنهاء الآن'), tone: 'danger' as const, onSelect: async () => { await endException(r.id); refresh(); toast({ message: t('Exception ended. Runs finish their current step.', 'انتهى الاستثناء، وتكمل التشغيلات خطوتها الحالية.') }); } },
          ] : undefined)} />
      )}
    </Section>
  );
}

/** Grant an exception within the parent ceiling, with a reason and an end date (P5.5); refused above the ceiling. */
function GrantDialog({ open, onOpenChange, all }: { open: boolean; onOpenChange: (o: boolean) => void; all: Scope[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const dir = useDirectory();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const durations = useApi([KEY, 'durations'], getDurations);
  const [kind, setKind] = useState<'person' | 'agent'>('person');
  const [holder, setHolder] = useState<string | null>('p_faisal');
  const [scopeId, setScopeId] = useState('s_fin_ap');
  const [entryId, setEntryId] = useState('i_sp');
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(30);
  const [tried, setTried] = useState(false);
  const scope = all.find((s) => s.id === scopeId)!;
  const parent = scope ? parentsOf(scope, all)[0] ?? scope : undefined;
  const base = all.find((s) => s.layer === 'baseline');
  const inCeiling = !!parent?.entries.some((e) => e.id === entryId);
  const max = durations.data?.maxDays ?? 90;
  const choices = [7, 14, 30, 60, 90].filter((d) => d <= max);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t('Grant an exception', 'منح استثناء')}
      description={t('Widens one holder within the parent ceiling until an end date.', 'يوسّع لصاحبه وحده ضمن سقف النطاق الأعلى حتى تاريخ انتهاء.')}
      confirmLabel={t('Grant exception', 'منح الاستثناء')}
      confirmDisabled={!inCeiling}
      onConfirm={async () => {
        setTried(true);
        if (!reason.trim() || !holder) throw new Error('invalid');
        await grantException({ holder: { kind, id: holder }, entryId, parentScopeId: parent!.id, reason: { en: reason, ar: reason }, days });
        refresh();
        toast({ message: t(`Exception granted for ${days} days`, `مُنح الاستثناء لمدة ${w.days(days)}`), tone: 'success' });
      }}>
      <div className="flex flex-col gap-s4">
        <Field label={t('For', 'لصالح')} as="group" locale={lang}>
          <Radio orientation="horizontal" value={kind} onValueChange={(v) => { setKind(v as 'person' | 'agent'); setHolder(v === 'agent' ? 'a_invoice' : 'p_faisal'); }} options={[{ value: 'person', label: t('A person', 'شخص') }, { value: 'agent', label: t('An agent', 'وكيل') }]} />
        </Field>
        {kind === 'person'
          ? <PersonPicker kind="person" entries={dir.filter((d) => d.type === 'person' && !d.left)} value={holder} onValueChange={(v) => setHolder(v as string)} label={t('Person', 'الشخص')} invalid={tried && !holder} locale={lang} />
          : (
            <Field label={t('Agent', 'الوكيل')} locale={lang}>
              <Select width="full" value={holder ?? ''} onChange={(e) => setHolder(e.target.value)}>{AGENTS.map((a) => <option key={a.id} value={a.id}>{bi(a.name)}</option>)}</Select>
            </Field>
          )}
        <Field label={t('Scope it widens', 'النطاق الذي يوسّعه')} locale={lang}>
          <Select width="full" value={scopeId} onChange={(e) => setScopeId(e.target.value)}>{all.filter((s) => s.layer === 'team').map((s) => <option key={s.id} value={s.id}>{bi(s.name)}</option>)}</Select>
        </Field>
        <Field label={t('Item', 'العنصر')} locale={lang}
          error={!inCeiling && parent ? t(`Outside the ${bi(parent.name)} ceiling. Widen ${bi(parent.name)} first.`, `خارج سقف ${bi(parent.name)}. وسّع ${bi(parent.name)} أولًا.`) : undefined}
          hint={inCeiling && parent ? t(`Within ${bi(parent.name)}`, `ضمن ${bi(parent.name)}`) : undefined}>
          <Select width="full" value={entryId} onChange={(e) => setEntryId(e.target.value)}>
            {(base?.entries ?? []).filter((e) => !scope?.entries.some((x) => x.id === e.id)).map((e) => <option key={e.id} value={e.id}>{bi(e.name)} ({w.kindOne[e.kind]})</option>)}
          </Select>
        </Field>
        <Field label={t('Ends after', 'ينتهي بعد')} hint={t(`Longest allowed: ${max} days`, `أطول مدة مسموحة: ${w.days(max)}`)} locale={lang}>
          <Select value={String(days)} onChange={(e) => setDays(Number(e.target.value))}>{choices.map((d) => <option key={d} value={d}>{w.days(d)}</option>)}</Select>
        </Field>
        <Field label={t('Reason', 'السبب')} error={tried && !reason.trim() ? t('Give a reason. It goes in the ledger.', 'اكتب السبب، فهو يُحفظ في السجل.') : undefined} locale={lang}>
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}
