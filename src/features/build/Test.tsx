import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Button, DataTable, DecisionPacket, DiffView, EmptyState, Field, FilterBar, InlineAlert, ListRow, Money, ProgressMeter, RelativeTime, Select,
  Sheet, Stat, StatusText, Tabs, TabsPanel, Textarea, TextButton, Trace, useToast, type DataTableColumn, type Packet, type TraceNode,
} from '@auton/ui';
import { useBi, useLang, useT } from '../../lib/i18n';
import { acceptCase, addCase, finishEvals, generateCases, runEvals } from './api';
import type { DryRun, EvalCase } from './types';
import { PartHeader, useDraft } from './Editor';
import { Section, casesAr, forced, useAct, useNames, useWords } from './ui';

/** Test (B11, B10.3, B5.9, B7.2, B16.3): warnings, eval sets, dry runs with Trace and the decision packet, version comparison. */
export function TestPage() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'evals';
  const { issues } = useDraft();
  return (
    <>
      <PartHeader title={t('Test', 'الاختبار')} />
      <Tabs value={tab} onValueChange={(v) => setParams((p) => { p.set('tab', v); return p; }, { replace: true })} label={t('Test views', 'عروض الاختبار')} items={[
        { value: 'evals', label: t('Evals', 'الاختبارات') },
        { value: 'dry', label: t('Dry runs', 'التشغيل التجريبي') },
        { value: 'compare', label: t('Compare', 'المقارنة') },
        { value: 'warnings', label: t('Warnings', 'التنبيهات'), count: issues.filter((i) => i.section !== 'test').length + 2 },
      ]}>
        <TabsPanel value="evals"><Evals /></TabsPanel>
        <TabsPanel value="dry"><DryRuns /></TabsPanel>
        <TabsPanel value="compare"><Compare /></TabsPanel>
        <TabsPanel value="warnings"><Warnings /></TabsPanel>
      </Tabs>
    </>
  );
}

// ---------- B11.7 ----------
function Warnings() {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const nav = useNavigate();
  const { a, issues } = useDraft();
  const auto = [
    { section: 'behaviour' as const, text: { en: 'Instructions conflict: line 2 allows a 2% difference, line 5 holds any difference', ar: 'تعارض في التعليمات: السطر 2 يسمح بفرق 2%، والسطر 5 يعلّق أي فرق' } },
    { section: 'knowledge' as const, text: { en: 'Payment calendar Q1.pdf was not used in the last 50 preview answers', ar: 'لم يُستخدم ملف Payment calendar Q1.pdf في آخر 50 إجابة معاينة' } },
  ];
  const list = [...auto.map((x) => ({ ...x, tone: 'warning' as const })), ...issues.filter((i) => i.section !== 'test')];
  if (!list.length) return <EmptyState kind="cleared" locale={lang} title={t('No warnings on this draft', 'لا تنبيهات على هذه المسودة')} />;
  return (
    <ul className="m-0 mt-s5 flex list-none flex-col p-0">
      {list.map((i, k) => (
        <ListRow key={k} locale={lang} title={i.text[lang]} meta={[w.section[i.section]]} trailing={<StatusText tone={i.tone}>{i.tone === 'danger' ? t('Blocks publishing', 'يمنع النشر') : t('Warning', 'تنبيه')}</StatusText>}
          actions={<TextButton onClick={() => nav(`/build/agents/${a.id}/${i.section}`)}>{t('Fix', 'إصلاح')}</TextButton>} />
      ))}
    </ul>
  );
}

// ---------- B11.4, B11.5, B11.8, B11.9, B11.11 ----------
function Evals() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  const [params] = useSearchParams();
  const { a, cat, canEdit } = useDraft();
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [adding, setAdding] = useState(false);
  const [gen, setGen] = useState(false);
  const r = a.evalRun;
  const running = r?.state === 'running' || forced('partial');
  const [progress, setProgress] = useState(r?.done ?? 0);
  const estimate = Math.max(a.cases.length, 120) * 0.35;
  const overBudget = estimate > a.testBudget;
  const swapModel = cat.models.find((m) => m.id === params.get('model'));
  useEffect(() => {
    if (r?.state !== 'running') return;
    setProgress(r.done);
    const iv = window.setInterval(() => setProgress((p) => {
      const next = Math.min(r.total, p + 9);
      if (next >= r.total) { window.clearInterval(iv); void act(() => finishEvals(a.id), t('Eval run finished. 91% passed.', 'اكتمل تشغيل الاختبارات. نجح 91%.')); }
      return next;
    }), 400);
    return () => window.clearInterval(iv);
  }, [r?.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const src = (c: EvalCase) => (c.source === 'correction' ? t(`From ${n.person(c.sourceBy)}'s correction`, `من تصحيح ${n.person(c.sourceBy)}`)
    : c.source === 'declined' ? t(`From a decision ${n.person(c.sourceBy)} declined`, `من قرار رفضه ${n.person(c.sourceBy)}`)
    : c.source === 'generated' ? t('Generated from instructions', 'مولّدة من التعليمات') : t('Written by hand', 'مكتوبة يدويًا'));
  const rows = a.cases.filter((c) => (!filters.lang?.length || filters.lang.includes(c.lang)) && (!filters.result?.length || filters.result.includes(c.result)))
    .sort((x, y) => Number(!!y.proposed) - Number(!!x.proposed) || ['fail', 'none', 'pass'].indexOf(x.result) - ['fail', 'none', 'pass'].indexOf(y.result));
  const cols: DataTableColumn<EvalCase>[] = [
    { id: 'input', header: t('Input', 'المدخل'), width: 300, list: 'title', cell: (c) => <bdi dir="auto" className="line-clamp-2">{bi(c.input)}</bdi> },
    { id: 'expected', header: t('Expected', 'المتوقع'), width: 240, list: 'meta', cell: (c) => <bdi dir="auto" className="line-clamp-2 text-fg-secondary">{bi(c.expected)}</bdi> },
    { id: 'lang', header: t('Language', 'اللغة'), width: 100, list: 'none', sortValue: (c) => c.lang, cell: (c) => (c.lang === 'ar' ? t('Arabic', 'العربية') : t('English', 'الإنجليزية')) },
    { id: 'source', header: t('Source', 'المصدر'), width: 200, priority: 'low', list: 'meta', cell: src },
    { id: 'result', header: t('Last result', 'آخر نتيجة'), width: 120, list: 'trailing', sortValue: (c) => c.result,
      cell: (c) => (c.proposed ? <StatusText tone="neutral">{t('Suggested', 'مقترحة')}</StatusText> : c.result === 'pass' ? <StatusText tone="success">{t('Passed', 'نجحت')}</StatusText> : c.result === 'fail' ? <StatusText tone="danger">{t('Failed', 'فشلت')}</StatusText> : <StatusText tone="muted">{t('Not run', 'لم تُشغَّل')}</StatusText>) },
  ];
  const ar = a.cases.filter((c) => c.lang === 'ar').length;
  return (
    <div className="flex flex-col gap-s6 pt-s5">
      {swapModel && <InlineAlert tone="neutral" locale={lang} message={t(`This run uses ${swapModel.name} to check the replacement. The draft keeps its model.`, `يستخدم هذا التشغيل ${swapModel.name} لفحص البديل، وتحتفظ المسودة بنموذجها.`)} />}
      <div className="grid grid-cols-2 gap-s5 min-[720px]:grid-cols-4">
        <Stat label={t('Pass rate', 'نسبة النجاح')} value={r && r.state !== 'running' ? r.passRate : null} format="percent" locale={lang}
          state={r?.outOfDate ? 'stale' : 'ready'} note={r ? t(`Minimum ${a.evalMin}%`, `الحد الأدنى ${a.evalMin}%`) : undefined} emptyText={t('Not run yet', 'لم يُشغَّل بعد')} />
        <Stat label={t('Cases in last run', 'حالات آخر تشغيل')} value={r?.total ?? null} locale={lang} emptyText={t('Not run yet', 'لم يُشغَّل بعد')} />
        <Stat label={t('Arabic cases', 'الحالات العربية')} value={ar} locale={lang} note={ar === 0 ? t('Add Arabic cases', 'أضف حالات عربية') : undefined} />
        <Stat label={t('Last run cost', 'تكلفة آخر تشغيل')} value={r?.cost ?? null} format="money" locale={lang} updatedAt={r?.at} />
      </div>
      {r?.outOfDate && <StatusText tone="warning">{t(`Out of date: ${r.outOfDate.en.toLowerCase()}. Not counted for publishing.`, `قديمة: ${r.outOfDate.ar}. لا تُحتسب للنشر.`)}</StatusText>}
      {r?.state === 'stopped' && (
        <InlineAlert tone="warning" locale={lang} message={t(`${bi(r.stopReason!)}. ${r.done} of ${r.total} cases done, ${r.failed} failed, ${r.total - r.done} left.`, `${bi(r.stopReason!)}. اكتملت ${r.done} من ${r.total} حالة، وفشلت ${r.failed}، وبقيت ${r.total - r.done}.`)}
          action={{ label: t(`Rerun ${r.total - r.done} unfinished cases`, `أعد تشغيل ${casesAr(r.total - r.done)} لم تكتمل`), onSelect: () => act(() => runEvals(a.id, 'unfinished'), null) }} />
      )}
      {running && r && (
        <ProgressMeter label={t('Eval run', 'تشغيل الاختبارات')} total={r.total} live locale={lang} parts={[
          { key: 'pass', label: t('Passed', 'نجحت'), count: Math.max(0, progress - Math.round(progress * 0.09)), tone: 'success' },
          { key: 'fail', label: t('Failed', 'فشلت'), count: Math.round(progress * 0.09), tone: 'danger' },
          { key: 'left', label: t('Left', 'متبقية'), count: r.total - progress, tone: 'neutral' },
        ]} meta={t('You can leave this page. You will be told when it ends.', 'يمكنك مغادرة الصفحة، وستُبلَّغ عند الانتهاء.')} />
      )}
      <div className="flex flex-wrap items-center gap-s4">
        <Button variant="primary" disabled={running || overBudget || !canEdit} onClick={() => act(() => runEvals(a.id), null)}>{t('Run evals', 'تشغيل الاختبارات')}</Button>
        <span className="text-body-sm text-fg-secondary tabular-nums">
          <Money amount={estimate} estimate locale={lang} />{t(', 6 min · test budget ', '، 6 دقائق · ميزانية الاختبار ')}<Money amount={a.testBudget} locale={lang} />
        </span>
        {overBudget && <StatusText tone="danger">{t('Above the test budget. Narrow the set or ask the owner.', 'أعلى من ميزانية الاختبار. ضيّق المجموعة أو اطلب من المالك.')}</StatusText>}
      </div>

      <Section title={t('Eval set', 'مجموعة الاختبار')} id="cases" count={a.cases.length}
        actions={canEdit && <><TextButton onClick={() => setAdding(true)}>{t('Add case', 'إضافة حالة')}</TextButton><Button variant="secondary" loading={gen} onClick={async () => { setGen(true); try { await act(() => generateCases(a.id), (k) => t(`${k} cases suggested from the instructions.`, `اقتُرحت ${casesAr(k)} من التعليمات.`)); } finally { setGen(false); } }}>{t('Generate cases', 'توليد حالات')}</Button></>}>
        <DataTable label={t('Eval cases', 'حالات الاختبار')} locale={lang} columns={cols} rows={rows} getRowId={(c) => c.id} rowLabel={(c) => bi(c.input)} paging="none"
          rowActions={(c) => (c.proposed && canEdit ? [
            { label: t('Keep case', 'إبقاء الحالة'), onSelect: () => act(() => acceptCase(a.id, c.id, true), t('Case kept.', 'أُبقيت الحالة.')) },
            { label: t('Remove case', 'حذف الحالة'), tone: 'danger', onSelect: () => act(() => acceptCase(a.id, c.id, false), t('Case removed.', 'حُذفت الحالة.')) },
          ] : undefined)}
          toolbar={<FilterBar label={t('Filter cases', 'تصفية الحالات')} locale={lang} count={rows.length} total={a.cases.length} noun={{ one: t('case', 'حالة'), other: t('cases', 'حالات') }}
            value={filters} onValueChange={setFilters} filters={[
              { id: 'result', label: t('Result', 'النتيجة'), multiple: true, options: [{ value: 'fail', label: t('Failed', 'فشلت') }, { value: 'pass', label: t('Passed', 'نجحت') }, { value: 'none', label: t('Not run', 'لم تُشغَّل') }] },
              { id: 'lang', label: t('Language', 'اللغة'), multiple: true, options: [{ value: 'en', label: t('English', 'الإنجليزية') }, { value: 'ar', label: t('Arabic', 'العربية') }] },
            ]} />}
          empty={<EmptyState kind={a.cases.length ? 'no-results' : 'first-use'} locale={lang} title={a.cases.length ? t('No cases match.', 'لا حالات مطابقة.') : t('No eval set yet', 'لا توجد مجموعة اختبار بعد')}
            description={a.cases.length ? undefined : t('Add cases from corrections or write your own.', 'أضف حالات من التصحيحات أو اكتب حالاتك.')}
            action={a.cases.length ? { label: t('Clear filters', 'مسح عوامل التصفية'), variant: 'text', onSelect: () => setFilters({}) } : { label: t('Add case', 'إضافة حالة'), onSelect: () => setAdding(true) }} />} />
      </Section>
      {adding && <AddCase onClose={() => setAdding(false)} onAdd={(c) => act(() => addCase(a.id, c), t('Case added. Results are out of date.', 'أُضيفت الحالة، وأصبحت النتائج قديمة.')).then(() => setAdding(false))} />}
    </div>
  );
}

function AddCase({ onClose, onAdd }: { onClose: () => void; onAdd: (c: Omit<EvalCase, 'id' | 'result'>) => void }) {
  const t = useT();
  const lang = useLang();
  const [input, setInput] = useState('');
  const [expected, setExpected] = useState('');
  const [cl, setCl] = useState<'en' | 'ar'>(lang);
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} locale={lang} title={t('New case', 'حالة جديدة')}
      footer={<><Button variant="ghost" onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button variant="primary" disabled={!input.trim() || !expected.trim()} onClick={() => onAdd({ input: { en: input, ar: input }, expected: { en: expected, ar: expected }, lang: cl, source: 'manual' })}>{t('Add case', 'إضافة حالة')}</Button></>}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Language', 'اللغة')} locale={lang}><Select value={cl} onChange={(e) => setCl(e.target.value as 'en' | 'ar')} width="full"><option value="en">{t('English', 'الإنجليزية')}</option><option value="ar">{t('Arabic', 'العربية')}</option></Select></Field>
        <Field label={t('What the person asks or sends', 'ما يطلبه الشخص أو يرسله')} locale={lang}><Textarea value={input} onChange={(e) => setInput(e.target.value)} dir="auto" autoGrow /></Field>
        <Field label={t('Expected answer or rubric', 'الإجابة المتوقعة أو معيار التقييم')} locale={lang}><Textarea value={expected} onChange={(e) => setExpected(e.target.value)} dir="auto" autoGrow /></Field>
      </div>
    </Sheet>
  );
}

// ---------- B11.3, B11.10, B11.11, B5.9, F6 test packets ----------
function DryRuns() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const { a, canEdit } = useDraft();
  const [input, setInput] = useState('week');
  const [running, setRunning] = useState(false);
  const open = a.dryRuns.find((d) => d.id === params.get('run'));
  if (open) return <DryRunDetail d={open} onBack={() => setParams((p) => { p.delete('run'); return p; }, { replace: true })} />;
  return (
    <div className="flex flex-col gap-s6 pt-s5">
      <div className="flex flex-wrap items-end gap-s4">
        <Field label={t('Real inputs', 'مدخلات حقيقية')} locale={lang}>
          <Select value={input} onChange={(e) => setInput(e.target.value)}>
            <option value="week">{t("Last week's 40 invoices", 'فواتير الأسبوع الماضي الأربعون')}</option>
            <option value="one">{t('One invoice: INV-2304', 'فاتورة واحدة: INV-2304')}</option>
            <option value="file">{t('Upload a file', 'رفع ملف')}</option>
          </Select>
        </Field>
        <Button variant="primary" loading={running} disabled={!canEdit} onClick={() => { setRunning(true); window.setTimeout(() => { setRunning(false); toast.show({ tone: 'success', message: t('Dry run finished. 2 packets in the test inbox.', 'اكتمل التشغيل التجريبي، وفي صندوق الاختبار قراران.') }); setParams((p) => { p.set('run', 'dr_1'); return p; }); }, 1400); }}>
          {t('Start dry run', 'بدء تشغيل تجريبي')}
        </Button>
        <span className="pb-s2 text-body-sm text-fg-secondary"><Money amount={input === 'one' ? 0.2 : 3.2} estimate locale={lang} />{t(' · stops at the test budget', ' · يتوقف عند ميزانية الاختبار')}</span>
      </div>
      <p className="m-0 text-caption text-fg-tertiary">{t('Changes are simulated. Anything that cannot be simulated is skipped and listed, never done for real.', 'تُحاكى التغييرات، وما لا يمكن محاكاته يُتخطى ويُذكر ولا يُنفَّذ فعليًا.')}</p>
      <Section title={t('Dry runs', 'عمليات التشغيل التجريبي')} id="dry" count={a.dryRuns.length}>
        {a.dryRuns.length === 0 ? <EmptyState kind="first-use" locale={lang} title={t('No dry runs yet', 'لا عمليات تشغيل تجريبية بعد')} /> : (
          <ul className="m-0 flex list-none flex-col p-0">
            {a.dryRuns.map((d) => (
              <ListRow key={d.id} locale={lang} title={bi(d.input)} href={`?tab=dry&run=${d.id}`}
                onClick={(e) => { e.preventDefault(); setParams((p) => { p.set('run', d.id); return p; }); }}
                meta={[<RelativeTime key="t" date={d.at} locale={lang} tone="inherit" />, <Money key="m" amount={d.cost} locale={lang} />, t(`${d.durationS} s`, `${d.durationS} ث`)]}
                trailing={d.result === 'passed' ? <StatusText tone="success">{t('Passed', 'نجح')}</StatusText> : <StatusText tone="danger">{t('Failed', 'فشل')}</StatusText>} />
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function DryRunDetail({ d, onBack }: { d: DryRun; onBack: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const toast = useToast();
  const { a } = useDraft();
  const ok = d.result === 'passed';
  const nodes: TraceNode[] = ok ? [
    { id: 'plan', kind: 'plan', title: t('Plan the match', 'تخطيط المطابقة'), state: 'done', durationMs: 1900, cost: 0.03, plan: [
      { text: t('Read 40 invoices for Al Noor Trading', 'قراءة 40 فاتورة لمؤسسة النور التجارية'), done: true },
      { text: t('Match each to its order and receipt', 'مطابقة كل فاتورة بأمرها واستلامها'), done: true },
      { text: t('Prepare the Thursday batch for approval', 'تجهيز دفعة الخميس للاعتماد'), done: true },
    ] },
    { id: 'r1', kind: 'tool', title: t('Read 40 invoices in SAP', 'قراءة 40 فاتورة في SAP'), state: 'done', durationMs: 2100, tool: 'sap.invoice.read.v3', args: '{ "supplier": "Al Noor Trading", "period": "2026-W49" }', result: '{ "count": 40 }' },
    { id: 'm1', kind: 'model', title: t('Call Finance KSA model', 'استدعاء نموذج المالية السعودية'), state: 'done', durationMs: 48000, cost: 2.4, model: 'claude-sonnet-5', route: t('Finance KSA, Riyadh', 'المالية السعودية، الرياض'), tokens: { input: 182000, output: 9100, cached: 120000 } },
    { id: 'k1', kind: 'retrieval', title: t('Search Accounts payable policy', 'البحث في سياسة الحسابات الدائنة'), state: 'done', durationMs: 640, tool: 'library.search', result: '2 passages, top: AP policy.pdf p. 6' },
    { id: 'w1', kind: 'tool', title: t('Prepare payment batch PB-0412 (simulated)', 'تجهيز دفعة السداد PB-0412 (محاكاة)'), state: 'done', durationMs: 300, tool: 'sap.payment.prepare', write: true, approval: t('Finance approvals', 'موافقات المالية') },
    { id: 's1', kind: 'tool', title: t('Validate 40 e-invoices at ZATCA (skipped)', 'التحقق من 40 فاتورة إلكترونية لدى هيئة الزكاة (متخطاة)'), state: 'skipped', tool: 'zatca.einvoice.validate' },
  ] : [
    { id: 'plan', kind: 'plan', title: t('Plan the match', 'تخطيط المطابقة'), state: 'done', durationMs: 1200, cost: 0.02 },
    { id: 'r1', kind: 'tool', title: t('Read INV-2304 in SAP', 'قراءة الفاتورة INV-2304 في SAP'), state: 'done', durationMs: 900, tool: 'sap.invoice.read.v3' },
    { id: 'f1', kind: 'tool', title: t('Read delivery note in SharePoint', 'قراءة إشعار التسليم في SharePoint'), state: 'failed', durationMs: 400, tool: 'sharepoint.files.read', error: bi(d.error!) },
  ];
  const packet: Packet = {
    id: 'pk_test_0412', title: t('Approve payment batch PB-0412 for Al Noor Trading', 'اعتماد دفعة السداد PB-0412 لمؤسسة النور التجارية'),
    agent: { name: bi(a.name), owner: t('Sara Alotaibi', 'سارة العتيبي') }, risk: 'high', dueAt: new Date(Date.now() + 26 * 3600e3),
    changes: [t('Pays SAR 412,880.00 for 38 invoices to Al Noor Trading on Thursday', 'يدفع 412,880.00 ر.س عن 38 فاتورة لمؤسسة النور التجارية يوم الخميس'), t('Holds 2 invoices: quantity differs from goods receipt', 'يعلّق فاتورتين: الكمية تختلف عن إشعار الاستلام')],
    why: t("Dry run on last week's invoices", 'تشغيل تجريبي على فواتير الأسبوع الماضي'),
    evidence: [{ id: 'e1', source: t('SAP, goods receipts GR-7701 to GR-7739', 'SAP، إشعارات الاستلام GR-7701 إلى GR-7739'), syncedAt: new Date(), status: 'ok' }, { id: 'e2', source: t('AP policy.pdf, p. 6, section 4.2', 'AP policy.pdf، ص 6، القسم 4.2'), status: 'ok' }],
    uncertainty: [t('INV-2291 price is 1.8% above the order, inside the 2% tolerance', 'سعر الفاتورة INV-2291 أعلى من أمر الشراء بنسبة 1.8%، ضمن هامش 2%')],
    runAs: { name: 'svc-ap-matcher' }, model: t('Claude Sonnet 5, Riyadh region', 'Claude Sonnet 5، منطقة الرياض'), cost: d.cost, runId: 'run_dry_0412',
    undo: { available: true, text: t('Cancel the batch before 14:00 Thursday', 'إلغاء الدفعة قبل الساعة 14:00 يوم الخميس'), window: t('Until release', 'حتى الإطلاق') },
  };
  return (
    <div className="flex flex-col gap-s6 pt-s5">
      <div className="flex flex-wrap items-center justify-between gap-s3">
        <TextButton onClick={onBack}>{t('All dry runs', 'كل عمليات التشغيل التجريبي')}</TextButton>
        {ok ? <StatusText tone="success">{t('Passed', 'نجح')}</StatusText> : <StatusText tone="danger">{t('Failed', 'فشل')}</StatusText>}
      </div>
      <h2 className="m-0 text-title-3 text-fg-primary">{bi(d.input)}</h2>
      {!ok && <InlineAlert tone="danger" locale={lang} message={bi(d.error!)} action={{ label: t('Open connection', 'فتح الاتصال'), href: '/admin/connections/c_sp' }} />}
      <Trace nodes={nodes} title={t('What the agent did', 'ما فعله الوكيل')} runId={ok ? 'run_dry_0412' : 'run_dry_0419'} durationMs={d.durationS * 1000} locale={lang} headingLevel={3} defaultExpanded={ok ? ['plan'] : ['f1']} />
      {ok && (
        <>
          <Section title={t('Not done for real', 'لم يُنفَّذ فعليًا')} id="simulated" level={3}>
            <ul className="m-0 flex list-none flex-col gap-s2 p-0">
              {d.simulated.map((s, i) => <li key={i}><StatusText tone="neutral">{bi(s)}</StatusText></li>)}
              {d.skipped.map((s, i) => <li key={`k${i}`}><StatusText tone="warning">{bi(s)}</StatusText></li>)}
            </ul>
          </Section>
          <Section title={t('Decision it would send', 'القرار الذي كان سيرسله')} id="packet" level={3}>
            <StatusText tone="neutral">{t('Test. No real effect. Feedback only.', 'تجربة بلا أثر فعلي. للملاحظات فقط.')}</StatusText>
            <DecisionPacket layout="sheet" packet={packet} state="waiting" locale={lang}
              onDecide={(action) => { toast.show({ tone: 'neutral', message: action === 'approve' ? t('Recorded as feedback: looks right.', 'سُجّل كملاحظة: يبدو صحيحًا.') : t('Recorded as feedback for the builder.', 'سُجّل كملاحظة للباني.') }); }} />
          </Section>
        </>
      )}
    </div>
  );
}

// ---------- B11.6 ----------
function Compare() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const { a } = useDraft();
  const versions = [a.draftVersion, ...a.versions.map((v) => v.v)];
  const [left, setLeft] = useState(a.versions[0]?.v ?? '');
  const [right, setRight] = useState(a.draftVersion);
  const [open, setOpen] = useState<EvalCase | null>(null);
  if (!a.versions.length) return <div className="pt-s5"><EmptyState kind="first-use" locale={lang} title={t('Nothing to compare yet', 'لا شيء للمقارنة بعد')} description={t('Compare appears after the first publish.', 'تظهر المقارنة بعد النشر الأول.')} /></div>;
  const changed = a.cases.filter((c) => c.answer && c.previousAnswer || c.result === 'fail');
  const lv = a.versions.find((v) => v.v === left);
  return (
    <div className="flex flex-col gap-s6 pt-s5">
      <div className="flex flex-wrap gap-s4">
        <Field label={t('Version', 'الإصدار')} locale={lang}><Select value={left} onChange={(e) => setLeft(e.target.value)}>{versions.map((v) => <option key={v} value={v}>{v === a.draftVersion ? t(`${v} draft`, `${v} مسودة`) : v}</option>)}</Select></Field>
        <Field label={t('Against', 'مقابل')} locale={lang}><Select value={right} onChange={(e) => setRight(e.target.value)}>{versions.map((v) => <option key={v} value={v}>{v === a.draftVersion ? t(`${v} draft`, `${v} مسودة`) : v}</option>)}</Select></Field>
      </div>
      <div className="grid grid-cols-1 gap-s5 min-[720px]:grid-cols-3">
        <Stat label={t(`Pass rate, ${right}`, `نسبة النجاح، ${right}`)} value={a.evalRun?.passRate ?? null} format="percent" locale={lang} delta={lv?.evalPass ? { value: Math.round(((a.evalRun?.passRate ?? 0) - lv.evalPass) / lv.evalPass * 100), period: left, good: 'up' } : undefined} />
        <Stat label={t('Cost per run', 'التكلفة للتشغيل')} value={0.34} format="money" locale={lang} delta={{ value: 6, period: left, good: 'down' }} />
        <Stat label={t('Median time', 'الوقت الوسيط')} value={71} unit={t('s', 'ث')} locale={lang} delta={{ value: -12, period: left, good: 'down' }} />
      </div>
      <Section title={t('Cases that changed result', 'الحالات التي تغيّرت نتيجتها')} id="changed" count={changed.length} level={3}>
        <ul className="m-0 flex list-none flex-col p-0">
          {changed.map((c) => (
            <ListRow key={c.id} locale={lang} title={<bdi dir="auto">{bi(c.input)}</bdi>} meta={[c.lang === 'ar' ? t('Arabic', 'العربية') : t('English', 'الإنجليزية')]}
              trailing={c.result === 'fail' ? <StatusText tone="danger">{t(`Passed in ${left}, failed in ${right}`, `نجحت في ${left} وفشلت في ${right}`)}</StatusText> : <StatusText tone="success">{t('Now passes', 'تنجح الآن')}</StatusText>}
              actions={<TextButton onClick={() => setOpen(c)}>{t('See answers', 'عرض الإجابات')}</TextButton>} />
          ))}
        </ul>
      </Section>
      {open && (
        <Sheet open onOpenChange={(o) => !o && setOpen(null)} locale={lang} size="lg" title={bi(open.input)}>
          <DiffView locale={lang} before={bi(open.previousAnswer ?? open.expected)} after={bi(open.answer ?? open.expected)} labels={{ before: left, after: right }} view="raw" />
        </Sheet>
      )}
    </div>
  );
}
