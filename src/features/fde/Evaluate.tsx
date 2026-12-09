import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ListChecks } from 'lucide-react';
import {
  Button, DataTable, Dialog, Field, FilterBar, InlineAlert, Link, ListRow, Money, PageHeader, ProgressMeter, Radio, RelativeTime, Sheet,
  StatusText, Textarea, type DataTableColumn,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { addCase, agreeCase, getEvalSet, listEvalSets, runEval } from './api';
import type { EvalCase, EvalSet, Metric } from './types';
import { AgentName, FdeShell, GrantNote, Section, pct, useAct } from './ui';

function useResult() {
  const t = useT();
  return (r: EvalCase['result']) => ({
    pass: <StatusText tone="success">{t('Passed', 'نجح')}</StatusText>,
    fail: <StatusText tone="danger">{t('Failed', 'فشل')}</StatusText>,
    not_run: <StatusText tone="warning">{t('Not run', 'لم يكتمل')}</StatusText>,
  }[r]);
}

/** /fde/evals: eval sets built with the customer's experts, and their last results (F5). */
export function EvalsPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const { org } = useSession();
  const q = useApi(['fde', 'evals', org.id], () => listEvalSets(org.id));
  const cols: DataTableColumn<EvalSet>[] = [
    { id: 'name', header: t('Eval set', 'مجموعة التقييم'), width: 280, list: 'title', cell: (s) => bi(s.name) },
    { id: 'agent', header: t('Agent', 'الوكيل'), width: 200, list: 'meta', cell: (s) => <AgentName id={s.agentId} /> },
    { id: 'cases', header: t('Cases', 'الحالات'), width: 140, list: 'none', cell: (s) => <span className="tabular-nums">{t(`${s.cases.length} · ${s.cases.filter((c) => c.lang === 'ar').length} Arabic`, `${s.cases.length} · ${s.cases.filter((c) => c.lang === 'ar').length} بالعربية`)}</span> },
    { id: 'agreed', header: t('Experts agree', 'موافقة الخبراء'), width: 140, list: 'none', cell: (s) => { const n = s.cases.filter((c) => c.agreed).length; return n === s.cases.length ? <StatusText tone="success">{t('All', 'الكل')}</StatusText> : <StatusText tone="warning">{t(`${n} of ${s.cases.length}`, `${n} من ${s.cases.length}`)}</StatusText>; } },
    { id: 'last', header: t('Last run', 'آخر تشغيل'), width: 220, list: 'trailing', sortValue: (s) => s.runs[0]?.at ?? '',
      cell: (s) => { const r = s.runs[0]; if (!r) return <StatusText tone="muted">{t('Never run', 'لم يُشغَّل')}</StatusText>; return s.staleBecause ? <StatusText tone="warning" detail={pct((r.passed / r.total) * 100)}>{t('Out of date', 'قديمة')}</StatusText> : <StatusText tone="neutral" detail={<RelativeTime date={r.at} locale={lang} tone="inherit" />}>{pct((r.passed / r.total) * 100)}</StatusText>; } },
  ];
  return (
    <FdeShell title={t('Evals', 'التقييم')}>
      <PageHeader title={t('Eval sets', 'مجموعات التقييم')} actions={<Button variant="primary" onClick={() => nav('/fde/evals/ev_invoice')}>{t('Run evals', 'تشغيل التقييم')}</Button>} />
      <GrantNote />
      <div className="mt-s5">
        <Async q={q} what={{ en: 'eval sets', ar: 'مجموعات التقييم' }} isEmpty={(d) => d.length === 0}
          empty={{ kind: 'first-use', icon: ListChecks, title: t('No eval sets yet', 'لا مجموعات تقييم بعد'), description: t('Write cases with the customer experts, including Arabic ones.', 'اكتب الحالات مع خبراء العميل، ومنها حالات بالعربية.') }}>
          {(sets) => <DataTable label={t('Eval sets', 'مجموعات التقييم')} locale={lang} columns={cols} rows={sets} getRowId={(s) => s.id} rowLabel={(s) => bi(s.name)} rowHref={(s) => `/fde/evals/${s.id}`} paging="none" />}
        </Async>
      </div>
    </FdeShell>
  );
}

/** /fde/evals/:id: cases, expert agreement, scores against thresholds, failure review, stale and unfinished runs, cost before running (F5.1 to F5.5). */
export function EvalSetPage() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const act = useAct();
  const result = useResult();
  const q = useApi(['fde', 'evalset', id], () => getEvalSet(id));
  const [runAsk, setRunAsk] = useState<'all' | 'not_run' | null>(null);
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [open, setOpen] = useState<EvalCase | null>(null);
  const [adding, setAdding] = useState(false);
  const [nc, setNc] = useState<{ lang: 'en' | 'ar'; input: string; expected: string }>({ lang: 'ar', input: '', expected: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const name = q.data ? bi(q.data.name) : t('Eval set', 'مجموعة التقييم');

  return (
    <FdeShell title={name} breadcrumbs={[{ label: t('Eval sets', 'مجموعات التقييم'), href: '/fde/evals' }, { label: name }]}>
      <Async q={q} what={{ en: 'this eval set', ar: 'مجموعة التقييم' }}>
        {(s) => {
          const r = s.runs[0];
          const notAgreed = s.cases.filter((c) => !c.agreed);
          const rows = s.cases.filter((c) => (!filters.result?.length || filters.result.includes(c.result)) && (!filters.lang?.length || filters.lang.includes(c.lang)));
          const below = r?.metrics.filter((m) => m.score < m.threshold) ?? [];
          const mcols: DataTableColumn<Metric>[] = [
            { id: 'label', header: t('Measure', 'المقياس'), width: 240, list: 'title', cell: (m) => bi(m.label) },
            { id: 'score', header: t('Score', 'النتيجة'), width: 110, align: 'end', list: 'trailing', cell: (m) => <span className="tabular-nums">{pct(m.score)}</span> },
            { id: 'threshold', header: t('Needs', 'المطلوب'), width: 110, align: 'end', list: 'meta', cell: (m) => <span className="tabular-nums">{pct(m.threshold)}</span> },
            { id: 'ok', header: t('Result', 'الحكم'), width: 160, list: 'meta', cell: (m) => (m.score >= m.threshold ? <StatusText tone="success">{t('Meets', 'يحقق')}</StatusText> : <StatusText tone="danger" detail={t(`${(m.threshold - m.score).toFixed(1)} short`, `ينقصه ${(m.threshold - m.score).toFixed(1)}`)}>{t('Below', 'دون المطلوب')}</StatusText>) },
          ];
          const ccols: DataTableColumn<EvalCase>[] = [
            { id: 'input', header: t('Case', 'الحالة'), width: 320, list: 'title', cell: (c) => <bdi dir="auto" className="truncate">{bi(c.input)}</bdi> },
            { id: 'lang', header: t('Language', 'اللغة'), width: 100, list: 'none', sortValue: (c) => c.lang, cell: (c) => (c.lang === 'ar' ? t('Arabic', 'العربية') : t('English', 'الإنجليزية')) },
            { id: 'expected', header: t('Expected', 'المتوقع'), width: 220, list: 'meta', cell: (c) => <bdi dir="auto">{bi(c.expected)}</bdi> },
            { id: 'result', header: t('Result', 'النتيجة'), width: 120, list: 'trailing', sortValue: (c) => ['fail', 'not_run', 'pass'].indexOf(c.result), cell: (c) => result(c.result) },
            { id: 'expert', header: t('Expert', 'الخبير'), width: 200, list: 'meta', cell: (c) => (c.agreed ? <span>{bi(c.expert)}</span> : <StatusText tone="warning">{t(`Waiting for ${bi(c.expert)}`, `بانتظار ${bi(c.expert)}`)}</StatusText>) },
          ];
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader kind={{ label: t('Eval sets', 'مجموعات التقييم'), href: '/fde/evals' }} title={bi(s.name)}
                facts={[
                  { label: t('Agent', 'الوكيل'), value: <AgentName id={s.agentId} /> },
                  { label: t('Set version', 'إصدار المجموعة'), value: s.version, numeric: true },
                  { label: t('Cases', 'الحالات'), value: t(`${s.cases.length} shown, ${r?.total ?? s.cases.length} in run`, `${s.cases.length} معروضة، ${r?.total ?? s.cases.length} في التشغيل`) },
                  { label: t('Experts', 'الخبراء'), value: s.experts.map(bi).join(lang === 'ar' ? '، ' : ', ') },
                  { label: t('Last run', 'آخر تشغيل'), value: r ? <RelativeTime date={r.at} locale={lang} tone="inherit" /> : null },
                ]}
                factsEmptyText={t('Never', 'لم يحدث')}
                actions={<Button variant="primary" onClick={() => setRunAsk('all')}>{t('Run evals', 'تشغيل التقييم')}</Button>} />
              <GrantNote />

              {s.staleBecause && r && <InlineAlert tone="warning" locale={lang} message={t(`Out of date: ${bi(s.staleBecause).toLowerCase()}. Results below are from ${r.agentVersion}.`, `قديمة: ${bi(s.staleBecause)}. النتائج أدناه من الإصدار ${r.agentVersion}.`)} action={{ label: t('Run again', 'التشغيل مجددًا'), onSelect: () => setRunAsk('all') }} />}
              {r && r.notRun > 0 && <InlineAlert tone="warning" locale={lang} message={t(`${r.notRun} cases did not finish: ${bi(r.notRunReason!).toLowerCase()}.`, `لم تكتمل ${r.notRun} حالات: ${bi(r.notRunReason!)}.`)} action={{ label: t('Rerun only those', 'إعادة تشغيلها فقط'), onSelect: () => setRunAsk('not_run') }} />}
              {notAgreed.length > 0 && <InlineAlert tone="neutral" locale={lang} message={notAgreed.length === 1 ? t('1 case waits for expert agreement.', 'حالة واحدة بانتظار موافقة الخبير.') : t(`${notAgreed.length} cases wait for expert agreement.`, `${notAgreed.length} حالات بانتظار موافقة الخبراء.`)} />}

              {r ? (
                <Section first id="results" title={t('Results against thresholds', 'النتائج مقابل الحدود')} actions={below.length ? <StatusText tone="danger">{t(`${below.length} below. Not ready for release.`, `${below.length} دون المطلوب. غير جاهز للإصدار.`)}</StatusText> : <StatusText tone="success" emphasis>{t('All meet. Ready for release.', 'كلها تحقق المطلوب. جاهز للإصدار.')}</StatusText>}>
                  <ProgressMeter className="max-w-[40rem]" label={t(`Run of ${r.agentVersion}`, `تشغيل الإصدار ${r.agentVersion}`)} total={r.total} locale={lang} showZero
                    parts={[{ key: 'p', label: t('Passed', 'نجح'), count: r.passed, tone: 'success' }, { key: 'f', label: t('Failed', 'فشل'), count: r.failed, tone: 'danger' }, { key: 'n', label: t('Not run', 'لم يكتمل'), count: r.notRun, tone: 'neutral' }]}
                    meta={<span>{t('Cost', 'التكلفة')} <Money amount={r.cost} locale={lang} /> {t('of', 'من')} <Money amount={r.budget} locale={lang} /> · <bdi dir="auto">{r.model}</bdi></span>} />
                  <DataTable label={t('Measures', 'المقاييس')} locale={lang} columns={mcols} rows={r.metrics} getRowId={(m) => m.key} rowLabel={(m) => bi(m.label)} paging="none" />
                  {s.runs.length > 1 && (
                    <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Earlier runs', 'تشغيلات سابقة')}>
                      {s.runs.slice(1).map((x) => <ListRow key={x.id} locale={lang} title={t(`Run of ${x.agentVersion}`, `تشغيل الإصدار ${x.agentVersion}`)} meta={[<RelativeTime key="a" date={x.at} locale={lang} tone="inherit" />, <Money key="m" amount={x.cost} locale={lang} />]} trailing={<span className="tabular-nums text-body-sm">{pct((x.passed / x.total) * 100)}</span>} />)}
                    </ul>
                  )}
                </Section>
              ) : <p className="m-0 text-body-sm text-fg-tertiary">{t('Not run yet.', 'لم يُشغَّل بعد.')}</p>}

              <Section id="cases" title={t('Cases', 'الحالات')} count={s.cases.length} actions={<Button variant="secondary" size="sm" onClick={() => setAdding(true)}>{t('Add case', 'إضافة حالة')}</Button>}>
                <DataTable label={t('Cases', 'الحالات')} locale={lang} columns={ccols} rows={rows} getRowId={(c) => c.id} rowLabel={(c) => bi(c.input)} paging="none"
                  rowActions={(c) => [{ label: t('Review', 'مراجعة'), onSelect: () => setOpen(c) }, ...(c.agreed ? [] : [{ label: t('Mark agreed by expert', 'تسجيل موافقة الخبير'), onSelect: () => act(() => agreeCase(s.id, c.id), t('Expert agreement recorded.', 'سُجّلت موافقة الخبير.')) }])]}
                  toolbar={<FilterBar label={t('Filter cases', 'تصفية الحالات')} locale={lang} count={rows.length} total={s.cases.length} noun={{ one: t('case', 'حالة'), other: t('cases', 'حالات') }}
                    filters={[
                      { id: 'result', label: t('Result', 'النتيجة'), multiple: true, options: [{ value: 'fail', label: t('Failed', 'فشل') }, { value: 'not_run', label: t('Not run', 'لم يكتمل') }, { value: 'pass', label: t('Passed', 'نجح') }] },
                      { id: 'lang', label: t('Language', 'اللغة'), multiple: true, options: [{ value: 'ar', label: t('Arabic', 'العربية') }, { value: 'en', label: t('English', 'الإنجليزية') }] },
                    ]} value={filters} onValueChange={setFilters} />} />
              </Section>

              <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)} locale={lang} title={open ? <bdi dir="auto">{bi(open.input)}</bdi> : ''} status={open ? result(open.result) : undefined}
                meta={open ? t(`Expert ${bi(open.expert)}`, `الخبير ${bi(open.expert)}`) : undefined}
                footer={open?.result === 'fail' ? <Button variant="secondary" onClick={() => { window.location.href = `/build/agents/${s.agentId}?org=${s.orgId}`; }}>{t('Fix in builder', 'الإصلاح في أداة البناء')}</Button> : undefined}>
                {open && (
                  <dl className="m-0 flex flex-col gap-s4">
                    <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Expected', 'المتوقع')}</dt><dd className="m-0 text-body"><bdi dir="auto">{bi(open.expected)}</bdi></dd></div>
                    <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Agent did', 'ما فعله الوكيل')}</dt><dd className="m-0 text-body">{open.got ? <bdi dir="auto">{bi(open.got)}</bdi> : <span className="text-fg-tertiary">{t('Nothing, the case did not finish', 'لا شيء، لم تكتمل الحالة')}</span>}</dd></div>
                    {open.reason && <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Why', 'السبب')}</dt><dd className="m-0 text-body">{bi(open.reason)}</dd></div>}
                    <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Trace', 'التتبع')}</dt><dd className="m-0"><Link href={`/runs/${r?.id ?? ''}`}>{t('Open the run', 'فتح التشغيل')}</Link></dd></div>
                  </dl>
                )}
              </Sheet>

              <Dialog open={!!runAsk} onOpenChange={(o) => !o && setRunAsk(null)} locale={lang} size="sm"
                title={runAsk === 'not_run' ? t(`Rerun ${r?.notRun ?? 0} unfinished cases?`, `إعادة تشغيل ${r?.notRun ?? 0} حالات غير مكتملة؟`) : t(`Run ${r?.total ?? s.cases.length} cases?`, `تشغيل ${r?.total ?? s.cases.length} حالة؟`)}
                description={<span>{t('Estimated cost', 'التكلفة التقديرية')} <Money amount={runAsk === 'not_run' ? 1.1 : s.estimate} estimate locale={lang} />. {t('It stops at the testing budget of', 'يتوقف عند ميزانية الاختبار البالغة')} <Money amount={s.budget} locale={lang} />.</span>}
                confirmLabel={t('Run evals', 'تشغيل التقييم')} pendingLabel={t('Running', 'جارٍ التشغيل')}
                onConfirm={() => act(() => runEval(s.id, runAsk!), (x) => t(`Run finished: ${x.passed} of ${x.total} passed.`, `اكتمل التشغيل: نجحت ${x.passed} من ${x.total}.`))} />

              <Dialog open={adding} onOpenChange={(o) => { setAdding(o); setErrs({}); }} locale={lang} title={t('Add case', 'إضافة حالة')} confirmLabel={t('Add case', 'إضافة الحالة')}
                onConfirm={async () => {
                  const e: Record<string, string> = {};
                  if (!nc.input.trim()) e.input = t('Paste the real input.', 'الصق المدخل الحقيقي.');
                  if (!nc.expected.trim()) e.expected = t('Say what the expert expects.', 'اذكر ما يتوقعه الخبير.');
                  setErrs(e);
                  if (Object.keys(e).length) throw new ApiError('error', 'invalid');
                  await act(() => addCase(s.id, nc), t('Case added. It waits for expert agreement.', 'أُضيفت الحالة وتنتظر موافقة الخبير.'));
                  setNc({ lang: 'ar', input: '', expected: '' });
                }}>
                <div className="flex flex-col gap-s4">
                  <Field label={t('Language', 'اللغة')} as="group"><Radio value={nc.lang} onValueChange={(v) => setNc({ ...nc, lang: v as 'en' | 'ar' })} orientation="horizontal" options={[{ value: 'ar', label: t('Arabic', 'العربية') }, { value: 'en', label: t('English', 'الإنجليزية') }]} /></Field>
                  <Field label={t('Input', 'المدخل')} error={errs.input}><Textarea dir="auto" value={nc.input} onChange={(e) => setNc({ ...nc, input: e.target.value })} autoGrow /></Field>
                  <Field label={t('Expected', 'المتوقع')} error={errs.expected}><Textarea dir="auto" value={nc.expected} onChange={(e) => setNc({ ...nc, expected: e.target.value })} autoGrow /></Field>
                </div>
              </Dialog>
            </div>
          );
        }}
      </Async>
    </FdeShell>
  );
}
