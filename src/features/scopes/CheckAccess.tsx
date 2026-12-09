import { useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Avatar, DataTable, DiffView, Divider, Field, FlowDiagram, InlineAlert, Link, ListRow, NumberInput, PageHeader, PersonPicker, RelativeTime, RoleMatrix,
  SegmentedControl, Select, Skeleton, StatusText, type DataTableColumn, type MatrixCells, type MatrixItem, type MatrixSubject,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { AGENTS } from '../../api/fixtures/agents';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { agentRights, checkAccess, getChain, KEY, listActions, listScopes, listVersions } from './api';
import { AGENT, isForced, Section, useDirectory, useName, useWords, Who, useDiffWords } from './parts';
import type { AccessCheck, Chain, LayerKey, Scope, ScopeVersion } from './types';
import { ITEM_KINDS } from './types';

type Mode = 'action' | 'rights' | 'compare' | 'chain';

/** P6: check one action, see who can do what with an agent, compare scopes; S16: scope through a chain of agents. */
export function CheckAccess() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const mode = (params.get('mode') as Mode) || 'action';
  const set = (patch: Record<string, string | null>) => setParams((p) => { for (const [k, v] of Object.entries(patch)) { if (v == null) p.delete(k); else p.set(k, v); } return p; }, { replace: true });
  return (
    <Shell title={t('Check access', 'تحقّق من الصلاحية')} breadcrumbs={[{ label: t('Access', 'الوصول') }, { label: t('Check access', 'تحقّق من الصلاحية') }]}>
      <PageHeader title={t('Check access', 'تحقّق من الصلاحية')} />
      <div className="mt-s6 flex flex-col gap-s6">
        <div className="overflow-x-auto">
        <SegmentedControl className="max-w-none" tone="neutral" label={t('What to check', 'ما الذي تتحقق منه')} value={mode} onValueChange={(v) => setParams(new URLSearchParams({ mode: v }), { replace: true })}
          options={[
            { value: 'action', label: t('One action', 'إجراء واحد') },
            { value: 'rights', label: t('Agent rights', 'صلاحيات الوكيل') },
            { value: 'compare', label: t('Compare', 'مقارنة') },
            { value: 'chain', label: t('Agent chain', 'سلسلة الوكلاء') },
          ]} />
        </div>
        {isForced('stale') && <InlineAlert tone="warning" message={t('Group membership last synced 3 hours ago. Results may change.', 'آخر مزامنة لعضوية المجموعات قبل 3 ساعات، وقد تتغير النتائج.')} />}
        {mode === 'action' && <ActionCheck params={params} set={set} />}
        {mode === 'rights' && <Rights agentId={params.get('agent') ?? 'a_invoice'} onAgent={(a) => set({ agent: a })} />}
        {mode === 'compare' && <Compare a={params.get('a') ?? 's_fin_ap'} b={params.get('b') ?? 's_fin_ctrl'} set={set} />}
        {mode === 'chain' && <ChainView />}
      </div>
    </Shell>
  );
}

/* ---------- One action (P6.2) ---------- */
function ActionCheck({ params, set }: { params: URLSearchParams; set: (p: Record<string, string | null>) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const dir = useDirectory();
  const personId = params.get('person') ?? 'p_faisal';
  const agentId = params.get('agent') ?? 'a_invoice';
  const actionId = params.get('action') ?? 'act_pay';
  const amount = params.has('amount') ? Number(params.get('amount')) : 80000;
  const action = listActions().find((a) => a.id === actionId)!;
  const q = useApi([KEY, 'check', personId, agentId, actionId, action.money ? amount : null], () => checkAccess({ personId, agentId, actionId, amount: action.money ? amount : null }));
  return (
    <div className="grid gap-s6 min-[1100px]:grid-cols-[320px_minmax(0,1fr)] min-[1100px]:gap-x-s7">
      <form className="flex flex-col gap-s4" aria-label={t('Access question', 'سؤال الصلاحية')} onSubmit={(e) => e.preventDefault()}>
        <PersonPicker kind="person" entries={dir.filter((d) => d.type === 'person')} value={personId} onValueChange={(v) => v && set({ person: v as string })} label={t('Person', 'الشخص')} hint={t('The agent acts for them', 'يعمل الوكيل نيابةً عنه')} locale={lang} />
        <Field label={t('Agent', 'الوكيل')} locale={lang}>
          <Select width="full" value={agentId} onChange={(e) => set({ agent: e.target.value })}>{AGENTS.map((a) => <option key={a.id} value={a.id}>{bi(a.name)}</option>)}</Select>
        </Field>
        <Field label={t('Action', 'الإجراء')} locale={lang}>
          <Select width="full" value={actionId} onChange={(e) => set({ action: e.target.value })}>{listActions().map((a) => <option key={a.id} value={a.id}>{bi(a.name)}</option>)}</Select>
        </Field>
        {action.money && (
          <Field label={t('Amount', 'المبلغ')} hint={t('From Bank API (SNB)', 'من واجهة البنك (SNB)')} locale={lang}>
            <NumberInput value={amount} onValueChange={(v) => set({ amount: String(v ?? 0) })} format="money" min={0} locale={lang} />
          </Field>
        )}
      </form>
      <section aria-labelledby="result" aria-live="polite" className="flex min-w-0 flex-col gap-s5">
        <Async q={q} what={{ en: 'the access check', ar: 'التحقق من الصلاحية' }} skeleton={<ResultSkeleton />}>
          {(r) => <Result r={r} personId={personId} agentId={agentId} />}
        </Async>
      </section>
    </div>
  );
}

function ResultSkeleton() {
  return <div className="flex flex-col gap-s4" aria-hidden><Skeleton typeToken="heading" width="55%" />{Array.from({ length: 7 }, (_, i) => <Skeleton key={i} width={`${80 - (i % 3) * 12}%`} />)}</div>;
}

function Result({ r, personId, agentId }: { r: AccessCheck; personId: string; agentId: string }) {
  const t = useT();
  const bi = useBi();
  const name = useName();
  const layerWord: Record<LayerKey, string> = {
    baseline: t('Organisation', 'المؤسسة'), department: t('Department', 'الإدارة'), team: t('Team scope', 'نطاق الفريق'), agent: t('Agent release', 'إصدار الوكيل'),
    person: t('Person\'s own access', 'صلاحية الشخص نفسه'), policy: t('Policy', 'السياسة'), exception: t('Exception', 'الاستثناء'),
  };
  const verdict = { allowed: t('Allowed', 'مسموح'), blocked: t('Blocked', 'محظور'), approval: t('Needs approval', 'يحتاج موافقة'), none: t('Not set', 'غير محدد') };
  const tone = { allowed: 'success', blocked: 'danger', approval: 'warning', none: 'muted' } as const;
  const decidingIdx = r.allowed ? r.layers.findIndex((l) => l.key === r.decidedBy) : r.layers.findIndex((l) => l.verdict === 'blocked');
  return (
    <>
      <div className="flex flex-col gap-s2">
        <h2 id="result" className="m-0 font-display text-title-3 text-fg-primary">
          {r.allowed ? t(`Yes, ${name(agentId)} may do this for ${name(personId)}`, `نعم، يحق لـ${name(agentId)} ذلك نيابةً عن ${name(personId)}`) : t(`No, ${name(agentId)} can't do this for ${name(personId)}`, `لا، لا يحق لـ${name(agentId)} ذلك نيابةً عن ${name(personId)}`)}
        </h2>
        <p className="m-0 text-body text-fg-secondary">{bi(r.summary)}</p>
      </div>
      <ol className="m-0 flex list-none flex-col p-0" aria-label={t('Decision path', 'مسار القرار')}>
        {r.layers.map((l, i) => (
          <li key={l.key + i} className={`grid grid-cols-[2rem_minmax(0,1fr)] gap-x-s3 border-b border-default py-s3h min-[720px]:grid-cols-[2rem_minmax(0,1fr)_auto]`}>
            <span className="text-label tabular-nums text-fg-tertiary">{i + 1}</span>
            <div className="flex min-w-0 flex-col gap-s1">
              <span className="text-caption text-fg-tertiary">{layerWord[l.key]}{i === decidingIdx ? <span className="font-medium text-fg-primary">{t(' · decided here', ' · هنا حُسم القرار')}</span> : null}</span>
              <span className="text-body text-fg-primary">{l.scopeId ? <Link href={`/access/scopes/${l.scopeId}?tab=versions`}>{bi(l.name)}</Link> : <bdi dir="auto">{bi(l.name)}</bdi>}{l.version != null && <span className="ms-s2 text-caption text-fg-tertiary">{t(`version ${l.version}`, `الإصدار ${l.version}`)}</span>}</span>
              <span className="text-body-sm text-fg-secondary">{bi(l.detail)}</span>
            </div>
            <span className="col-start-2 min-[720px]:col-start-auto"><StatusText tone={tone[l.verdict]} size="md">{verdict[l.verdict]}</StatusText></span>
          </li>
        ))}
      </ol>
      {r.fixes.length > 0 && (
        <Section id="fix" level={3} title={t('What would allow it', 'ما الذي يسمح به')}>
          <ul className="m-0 flex list-disc flex-col gap-s2 ps-s5 text-body-sm text-fg-secondary">
            {r.fixes.map((f, i) => <li key={i}>{bi(f)}</li>)}
          </ul>
          <div className="flex flex-wrap gap-s4">
            <Link href="/access/layers">{t('Grant an exception', 'منح استثناء')}</Link>
            <Link href="/access/requests">{t('Scope requests', 'طلبات النطاق')}</Link>
          </div>
        </Section>
      )}
      {r.allowed && r.autonomy === 'ask' && <p className="m-0 text-body-sm text-fg-secondary">{t('Each run waits for a person to approve before the action.', 'ينتظر كل تشغيل موافقة شخص قبل الإجراء.')}</p>}
    </>
  );
}

/* ---------- Agent rights (P6.3) ---------- */
function Rights({ agentId, onAgent }: { agentId: string; onAgent: (a: string) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const q = useApi([KEY, 'rights', agentId], () => agentRights(agentId));
  const ag = AGENT(agentId)!;
  const items: MatrixItem[] = [
    { id: 'edit', kind: t('Rights', 'الصلاحيات'), name: t('Edit', 'تعديل'), valueType: 'boolean' },
    { id: 'use', kind: t('Rights', 'الصلاحيات'), name: t('Use', 'استخدام'), valueType: 'boolean' },
    { id: 'share', kind: t('Rights', 'الصلاحيات'), name: t('Share', 'مشاركة'), valueType: 'boolean' },
    { id: 'approve', kind: t('Rights', 'الصلاحيات'), name: t('Approve its items', 'اعتماد عناصره'), valueType: 'boolean' },
  ];
  return (
    <div className="flex flex-col gap-s5">
      <div className="flex flex-wrap items-end gap-s5">
        <Field label={t('Agent', 'الوكيل')} locale={lang}>
          <Select value={agentId} onChange={(e) => onAgent(e.target.value)}>{AGENTS.map((a) => <option key={a.id} value={a.id}>{bi(a.name)}</option>)}</Select>
        </Field>
        <span className="inline-flex items-center gap-s2 text-body-sm text-fg-secondary">
          <Avatar kind="agent" agentId={ag.id} size="sm" name={bi(ag.name)} decorative />
          {t(`Owner ${name(ag.ownerId)}, release ${ag.version}`, `المالك ${name(ag.ownerId)}، الإصدار ${ag.version}`)}
        </span>
      </div>
      <Async q={q} what={{ en: 'agent rights', ar: 'صلاحيات الوكيل' }}>
        {(d) => {
          const subjects: MatrixSubject[] = d.rows.map((r) => ({ id: r.id, kind: r.kind === 'group' ? 'group' : 'person', name: name(r.id) }));
          const cells: MatrixCells = Object.fromEntries(d.rows.map((r) => [r.id, Object.fromEntries((['edit', 'use', 'share', 'approve'] as const).map((k) => [k, {
            value: r[k] === 'yes' ? true : null, source: r.kind === 'group' ? 'group' : 'role', sourceText: r.source[k] ? bi(r.source[k]) : undefined, inherited: r.kind === 'group',
          }]))]));
          return <RoleMatrix className="w-full" view="person" subjects={subjects} items={items} cells={cells} density="compact" locale={lang} />;
        }}
      </Async>
    </div>
  );
}

/* ---------- Compare (P6.4) ---------- */
function snapshot(s: Scope, words: ReturnType<typeof useWords>, bi: (v: { en: string; ar: string }) => string, sep: string) {
  const out: Record<string, string> = {};
  for (const k of ITEM_KINDS) out[k] = s.entries.filter((e) => e.kind === k).map((e) => bi(e.name)).join(sep) || '';
  for (const e of s.entries.filter((x) => x.kind === 'action')) out[`a_${e.id}`] = `${words.autonomy[e.autonomy ?? 'alone']}${e.amountLimit != null ? `${sep}${e.amountLimit.toLocaleString('en-US')}` : ''}`;
  out.audience = words.audience[s.audience];
  out.cost = s.limits.costPerRun.toFixed(2);
  out.steps = String(s.limits.steps);
  out.depth = String(s.limits.depth);
  return out;
}

function Compare({ a, b, set }: { a: string; b: string; set: (p: Record<string, string | null>) => void }) {
  const dw = useDiffWords();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const scopes = useApi([KEY, 'scopes'], listScopes);
  const [aId, aVer] = a.split('@');
  const versions = useApi([KEY, 'versions', aId], () => listVersions(aId));
  return (
    <Async q={scopes} what={{ en: 'scopes', ar: 'النطاقات' }}>
      {(all) => {
        const options = all.flatMap((s) => [{ value: s.id, label: bi(s.name) }]);
        const A = all.find((s) => s.id === aId);
        const B = all.find((s) => s.id === b);
        if (!A || !B) return <InlineAlert tone="warning" message={t('One of these scopes no longer exists.', 'أحد هذين النطاقين لم يعد موجودًا.')} />;
        const vs: ScopeVersion[] = versions.data ?? [];
        let before = snapshot(A, w, bi, t(', ', '، '));
        let beforeLabel = bi(A.name);
        if (aVer) {
          // Roll the current scope back through the recorded versions after the chosen one.
          const later = vs.filter((v) => v.version > Number(aVer)).sort((x, y) => x.version - y.version);
          before = { ...before };
          for (const v of [...later].reverse()) Object.assign(before, dw.values(v.before));
          beforeLabel = t(`${bi(A.name)}, version ${aVer}`, `${bi(A.name)}، الإصدار ${aVer}`);
        }
        const after = snapshot(B, w, bi, t(', ', '، '));
        const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
        const label = (k: string) => (ITEM_KINDS as string[]).includes(k) ? w.kind[k as keyof typeof w.kind]
          : k.startsWith('a_') ? bi(A.entries.find((e) => `a_${e.id}` === k)?.name ?? B.entries.find((e) => `a_${e.id}` === k)?.name ?? { en: k, ar: k })
            : ({ audience: t('Widest audience', 'أوسع جمهور'), cost: t('Cost per run, SAR', 'التكلفة لكل تشغيل، ر.س'), steps: t('Steps per run', 'الخطوات لكل تشغيل'), depth: t('Depth of agent calls', 'عمق الاستدعاء'), pay: t('Send payment', 'إرسال دفعة'), post: t('Post invoices', 'ترحيل الفواتير'), models: t('Models', 'النماذج'), external: t('External agents', 'الوكلاء الخارجيون'), vendor: t('Create vendor record', 'إنشاء سجل مورد'), template: t('Template', 'القالب'), restricted: t('Restricted data', 'البيانات المقيدة') } as Record<string, string>)[k] ?? k;
        return (
          <div className="flex flex-col gap-s5">
            <div className="flex flex-wrap items-end gap-s5">
              <Field label={t('From', 'من')} locale={lang}>
                <Select value={a} onChange={(e) => set({ a: e.target.value })}>
                  {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  {vs.filter((v) => v.version < A.version).map((v) => <option key={v.version} value={`${aId}@${v.version}`}>{t(`${bi(A.name)}, version ${v.version}`, `${bi(A.name)}، الإصدار ${v.version}`)}</option>)}
                </Select>
              </Field>
              <Field label={t('To', 'إلى')} locale={lang}>
                <Select value={b} onChange={(e) => set({ b: e.target.value })}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
              </Field>
            </div>
            <DiffView before={before} after={after} layout="split" collapseUnchanged locale={lang}
              labels={{ before: beforeLabel, after: aVer && aId === b ? t(`${bi(B.name)}, current`, `${bi(B.name)}، الحالي`) : bi(B.name) }}
              fields={keys.map((k) => ({ key: k, label: label(k) }))} />
          </div>
        );
      }}
    </Async>
  );
}

/* ---------- Chain (S16) ---------- */
function ChainView() {
  const q = useApi([KEY, 'chain'], () => getChain());
  return <Async q={q} what={{ en: 'the agent chain', ar: 'سلسلة الوكلاء' }}>{(c) => <ChainBody c={c} />}</Async>;
}

function ChainBody({ c }: { c: Chain }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const [sel, setSel] = useState(c.hops[2]?.agentId ?? c.hops[0].agentId);
  const source = `flowchart LR\n  P([${name(c.invokerId)}]):::human\n${c.hops.map((h, i) => `  N${i}[${name(h.agentId)}]:::agent`).join('\n')}\n${c.hops.map((h, i) => {
    const from = h.calledById ? `N${c.hops.findIndex((x) => x.agentId === h.calledById)}` : 'P';
    return `  ${from} -->|${h.calledById ? t('calls', 'يستدعي') : t('starts', 'يبدأ')}| N${i}`;
  }).join('\n')}`;
  const narrowWord = { caller: t('Narrowed by the calling agent', 'ضيّقه الوكيل المستدعي'), own: t('Its own scope', 'نطاقه الخاص'), invoker: t(`Narrowed by ${name(c.invokerId)}'s access`, `ضيّقته صلاحية ${name(c.invokerId)}`), write: t('Read only: not the run owner', 'للقراءة فقط: ليس مالك التشغيل') };
  type R = Chain['items'][number];
  const columns: DataTableColumn<R>[] = [
    { id: 'item', header: t('Item', 'العنصر'), width: 200, list: 'title', cell: (r) => bi(r.name) },
    ...c.hops.map((h): DataTableColumn<R> => ({
      id: h.agentId, header: name(h.agentId), width: 200, list: 'meta',
      cell: (r) => {
        const l = r.levels[h.agentId];
        const narrowed = l.narrowedBy && l.narrowedBy !== 'own' && l.own.en !== l.effective.en;
        return (
          <span className="flex min-w-0 flex-col">
            <span className={l.effective.en === 'None' ? 'text-fg-tertiary' : 'text-fg-primary'}>{bi(l.effective)}</span>
            {narrowed && <span className="text-caption text-fg-tertiary">{narrowWord[l.narrowedBy!]}</span>}
          </span>
        );
      },
    })),
  ];
  const hop = c.hops.find((h) => h.agentId === sel)!;
  const caller = hop.calledById;
  return (
    <div className="flex flex-col gap-s6">
      <p className="m-0 flex flex-wrap items-center gap-x-s3 gap-y-s1 text-body-sm text-fg-secondary">
        <span>{t(`Run started by ${name(c.invokerId)}`, `تشغيل بدأه ${name(c.invokerId)}`)}</span>
        <RelativeTime date={c.at} locale={lang} />
        <Link href={`/runs/${c.runId}`}><bdi dir="ltr">{c.runId}</bdi></Link>
      </p>
      <FlowDiagram className="w-full" flowId="S16" kinds="actor" source={source} locale={lang}
        title={t('Agents in this run', 'الوكلاء في هذا التشغيل')}
        summary={t(`${name(c.invokerId)} starts Procure to pay, which calls Vendor onboarding and Invoice matcher; Invoice matcher calls the ZATCA check.`, `يبدأ ${name(c.invokerId)} وكيل الشراء إلى السداد، فيستدعي تسجيل الموردين ومطابقة الفواتير، وتستدعي مطابقة الفواتير فحص الفوترة الإلكترونية.`)} />
      <Section id="eff" title={t('Each agent gets the narrowest scope', 'يحصل كل وكيل على أضيق نطاق')}>
        <p className="m-0 max-w-[68ch] text-body-sm text-fg-secondary">{t('A called agent gets no more than its caller, its own scopes and the person allow.', 'لا يحصل الوكيل المستدعى على أكثر مما يسمح به مستدعيه ونطاقاته والشخص.')}</p>
        <DataTable<R> label={t('Effective access per agent', 'الوصول الفعلي لكل وكيل')} columns={columns} rows={c.items} getRowId={(r) => r.id} rowLabel={(r) => bi(r.name)} density="compact" paging="none" stickyColumn locale={lang} />
      </Section>
      <Divider spacing="none" />
      <div className="grid gap-s6 min-[1100px]:grid-cols-[280px_minmax(0,1fr)]">
        <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Agents in the chain', 'الوكلاء في السلسلة')}>
          {c.hops.map((h) => (
            <ListRow key={h.agentId} selected={h.agentId === sel} onClick={() => setSel(h.agentId)} locale={lang} density="compact"
              leading={<Avatar kind="agent" agentId={h.agentId} size="sm" name={name(h.agentId)} decorative />}
              title={name(h.agentId)} meta={[h.calledById ? t(`Called by ${name(h.calledById)}`, `يستدعيه ${name(h.calledById)}`) : t('Owns the run', 'يملك التشغيل')]}
              tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(h.agentId); } }} aria-selected={h.agentId === sel} />
          ))}
        </ul>
        <section aria-labelledby="hop" className="flex min-w-0 flex-col gap-s4">
          <h3 id="hop" className="m-0 font-display text-heading text-fg-primary"><Who id={hop.agentId} kind="agent" size="md" /></h3>
          <dl className="m-0 grid grid-cols-1 gap-x-s6 gap-y-s4 min-[720px]:grid-cols-[180px_minmax(0,1fr)]">
            <dt className="text-caption text-fg-tertiary">{t('Identity on this hop', 'الهوية في هذه الخطوة')}</dt>
            <dd className="m-0 text-body-sm text-fg-primary">{t(`${name(hop.agentId)}, acting for ${name(c.invokerId)}, started by ${name(c.invokerId)}${caller ? `, called by ${name(caller)}` : ''}. Checked at the gateway.`, `${name(hop.agentId)}، نيابةً عن ${name(c.invokerId)}، بدأه ${name(c.invokerId)}${caller ? `، ويستدعيه ${name(caller)}` : ''}. تُفحص عند البوابة.`)}</dd>
            <dt className="text-caption text-fg-tertiary">{t('Call allowed', 'الاستدعاء مسموح')}</dt>
            <dd className="m-0"><StatusText tone={hop.callAllowed ? 'success' : 'danger'} size="md" detail={bi(hop.callRule)}>{hop.callAllowed ? t('Allowed by policy', 'مسموح بالسياسة') : t('Blocked by policy', 'محظور بالسياسة')}</StatusText></dd>
            <dt className="text-caption text-fg-tertiary">{t('Writes', 'الكتابة')}</dt>
            <dd className="m-0 text-body-sm text-fg-primary">{bi(hop.writeNote)}</dd>
            {hop.elevation && (<><dt className="text-caption text-fg-tertiary">{t('Elevation', 'الصلاحية المؤقتة')}</dt><dd className="m-0 text-body-sm text-fg-primary">{bi(hop.elevation)}</dd></>)}
            {hop.approvalNote && (<><dt className="text-caption text-fg-tertiary">{t('Approvals', 'الموافقات')}</dt><dd className="m-0 text-body-sm text-fg-primary">{bi(hop.approvalNote)}</dd></>)}
            <dt className="text-caption text-fg-tertiary">{t('In its context', 'في سياقه')}</dt>
            <dd className="m-0"><ul className="m-0 flex list-disc flex-col gap-s1 ps-s5 text-body-sm text-fg-secondary">{hop.context.map((x, i) => <li key={i}>{bi(x)}</li>)}</ul></dd>
          </dl>
        </section>
      </div>
    </div>
  );
}

