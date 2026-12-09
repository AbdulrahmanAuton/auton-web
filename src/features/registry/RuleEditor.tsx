import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Trash2 } from 'lucide-react';
import {
  Button, Dialog, Field, IconButton, ImpactSummary, InlineAlert, Input, ListRow, Money, NumberInput, PageHeader, PersonPicker, ProgressMeter,
  Select, StatusText, StepBuilder, TextButton, useToast, type BuilderStep,
  formatMoney,
} from '@auton/ui';
import { AGENTS } from '../../api/fixtures/agents';
import { GROUPS, TEAMS } from '../../api/fixtures/org';
import { PEOPLE } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getPolicies, getRule, saveRule, simulateRule } from './api';
import { Page, inactive, useCanAct, useDirectory, useNames, useNum, useRefresh, useWords } from './shared';
import type { ActionLimit, ApprovalRule } from './types';

const blank = (): ApprovalRule => ({
  id: 'new', name: { en: '', ar: '' }, actionId: 'pay_create', amountOver: undefined, risk: 'any', teamId: 'any', levels: [''], dueHours: 8, escalateTo: '',
  status: 'draft', changedBy: '', changedAt: new Date().toISOString(), waiting: 0,
});

/** A4.2 to A4.11 rule editor: when, who approves at each level, due time, escalation; test on a sample action; simulate on past runs; send to a second admin. */
export function RuleEditorScreen() {
  const { id = 'new' } = useParams();
  const t = useT();
  const bi = useBi();
  const rule = useApi(['registry-rule', id], () => getRule(id));
  const pol = useApi(['registry-policies'], getPolicies);
  const title = id === 'new' ? t('New rule', 'قاعدة جديدة') : rule.data ? bi(rule.data.name) : t('Rule', 'قاعدة');
  const q = { ...rule, isLoading: rule.isLoading || pol.isLoading, error: rule.error ?? pol.error, data: rule.data !== undefined && pol.data ? { rule: rule.data, pol: pol.data } : undefined };
  return (
    <Page title={title} width="reading" breadcrumbs={[{ label: t('Policies', 'السياسات'), href: '/admin/policies' }, { label: title, loading: rule.isLoading }]}>
      <Async q={q} what={{ en: 'this rule', ar: 'هذه القاعدة' }}>{(d) => <Editor initial={d.rule ?? blank()} actions={d.pol.actions} second={!!d.pol.sod.find((s) => s.id === 'second')?.on} />}</Async>
    </Page>
  );
}

function Editor({ initial, actions, second }: { initial: ApprovalRule; actions: ActionLimit[]; second: boolean }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const toast = useToast();
  const refresh = useRefresh();
  const name = useNames();
  const num = useNum();
  const w = useWords();
  const dir = useDirectory('both');
  const people = useDirectory('person');
  const { canAct, me } = useCanAct();
  const [r, setR] = useState<ApprovalRule>(initial);
  const [tried, setTried] = useState(false);
  const [period, setPeriod] = useState(30);
  const [sim, setSim] = useState<{ at: number; result: Awaited<ReturnType<typeof simulateRule>> } | null>(null);
  const [simming, setSimming] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [edits, setEdits] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [approver, setApprover] = useState<string | null>(null);
  const isNew = initial.id === 'new';
  const set = (patch: Partial<ApprovalRule>) => { setR((x) => ({ ...x, ...patch })); setEdits((n) => n + 1); };
  const act = actions.find((a) => a.id === r.actionId);
  const money = r.actionId.startsWith('pay') || r.actionId === 'journal_post';

  const errors = {
    name: !r.name.en.trim() ? t('Name the rule.', 'اكتب اسم القاعدة.') : undefined,
    levels: r.levels.some((l) => !l) ? t('Pick who approves at every level.', 'حدد من يوافق في كل مستوى.')
      : r.levels.some(inactive) ? t(`${name(r.levels.find(inactive))} is not active. Pick someone else.`, `${name(r.levels.find(inactive))} غير نشط، فاختر غيره.`) : undefined,
    due: !r.dueHours || r.dueHours <= 0 ? t('Set a due time above 0 hours.', 'حدد مهلة أكبر من صفر.') : undefined,
    escalate: !r.escalateTo ? t('Pick who gets it when the due time passes.', 'حدد من يتسلمه عند انقضاء المهلة.')
      : r.levels.includes(r.escalateTo) ? t('Escalation loops back to an approver. Pick someone else.', 'التصعيد يعود إلى معتمِد سابق، فاختر غيره.')
        : inactive(r.escalateTo) ? t('This person is not active.', 'هذا الشخص غير نشط.') : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const err = (k: keyof typeof errors) => (tried || !isNew ? errors[k] : undefined);
  const stale = sim && edits > sim.at;

  const run = async () => {
    setSimming(true); setSimError(null);
    try { setSim({ at: edits, result: await simulateRule(r, period) }); } catch { setSimError(t('Simulation failed. Try a shorter period.', 'فشلت المحاكاة، جرّب مدة أقصر.')); } finally { setSimming(false); }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); void run(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const steps: BuilderStep[] = useMemo(() => [
    { id: 'when', kind: 'trigger', label: act ? bi(act.action) : '', detail: r.amountOver ? t(`Over ${formatMoney(r.amountOver, { locale: 'en' })}`, `فوق ${formatMoney(r.amountOver, { locale: 'ar' })}`) : undefined },
    ...r.levels.map((l, i): BuilderStep => ({ id: `l${i}`, kind: 'approval', label: t(`Level ${i + 1}`, `المستوى ${i + 1}`), approver: l ? name(l) : t('Not set', 'غير محدد'), detail: t(`Due in ${r.dueHours} h`, `خلال ${r.dueHours} ساعة`) })),
    { id: 'esc', kind: 'approval', label: t('If the due time passes', 'إن انقضت المهلة'), approver: r.escalateTo ? name(r.escalateTo) : t('Not set', 'غير محدد') },
    { id: 'end', kind: 'end', label: t('Still undecided: back to the requester', 'دون قرار: يعود إلى مقدّم الطلب') },
  ], [r, act, bi, name, num, t]);

  const save = async (send: boolean) => {
    setTried(true);
    if (!valid) return;
    if (send) { setConfirm(true); return; }
    await saveRule(r, false, me);
    await refresh('registry-policies', 'registry-rule');
    toast.show({ tone: 'success', message: t('Draft saved.', 'حُفظت المسودة.') });
  };

  return (
    <>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={isNew ? t('New rule', 'قاعدة جديدة') : bi(initial.name)}
        facts={isNew ? undefined : [
          { label: t('Last changed', 'آخر تغيير'), value: name(initial.changedBy) },
          { label: t('Waiting items', 'عناصر منتظرة'), value: initial.waiting, numeric: true },
        ]} />
      {!isNew && (initial.status === 'broken' || initial.levels.some(inactive)) && (
        <div className="mt-s5"><InlineAlert tone="danger" locale={lang} message={t(`Broken: ${initial.brokenReason ? bi(initial.brokenReason) : ''}. ${initial.waiting} waiting items go to ${name(initial.escalateTo)} until it is fixed.`, `معطّلة: ${initial.brokenReason ? bi(initial.brokenReason) : ''}. يذهب ${initial.waiting} عناصر منتظرة إلى ${name(initial.escalateTo)} حتى تُصلح.`)} /></div>
      )}
      {!isNew && initial.status === 'pending' && (
        <div className="mt-s5"><InlineAlert tone="neutral" locale={lang} message={t('A change to this rule is waiting for a second admin. Editing sends it back to you.', 'تغيير هذه القاعدة بانتظار مسؤول ثانٍ، والتعديل يعيده إليك.')} action={{ label: t('Open change', 'فتح التغيير'), href: '/admin/policies/changes/pc_31' }} /></div>
      )}

      <form className="mt-s6 flex flex-col gap-s6" onSubmit={(e) => { e.preventDefault(); void save(second); }} noValidate>
        <Field label={t('Rule name', 'اسم القاعدة')} error={err('name')} locale={lang}>
          <Input value={lang === 'ar' ? r.name.ar || r.name.en : r.name.en} onChange={(e) => set({ name: { en: e.target.value, ar: e.target.value } })} dir="auto" disabled={!canAct} />
        </Field>

        <section className="flex flex-col gap-s4" aria-labelledby="when-h">
        <h2 id="when-h" className="text-heading font-display">{t('When', 'عندما')}</h2>
        <div className="grid gap-s5 min-[720px]:grid-cols-2">
          <Field label={t('Action', 'الإجراء')} locale={lang}>
            <Select value={r.actionId} onChange={(e) => set({ actionId: e.target.value })} width="full" disabled={!canAct}>
              {actions.filter((a) => a.ceiling !== 'blocked').map((a) => <option key={a.id} value={a.id}>{bi(a.action)} · {a.system}</option>)}
            </Select>
          </Field>
          {money && (
            <Field label={t('Amount over', 'المبلغ فوق')} optional locale={lang}>
              <NumberInput format="money" value={r.amountOver ?? null} onValueChange={(v) => set({ amountOver: v ?? undefined })} min={0} locale={lang} disabled={!canAct} />
            </Field>
          )}
          <Field label={t('Agent risk', 'مخاطر الوكيل')} locale={lang}>
            <Select value={r.risk ?? 'any'} onChange={(e) => set({ risk: e.target.value as ApprovalRule['risk'] })} width="full" disabled={!canAct}>
              <option value="any">{t('Any risk', 'أي مستوى')}</option>
              {(['high', 'medium', 'low'] as const).map((k) => <option key={k} value={k}>{w.risk[k]}</option>)}
            </Select>
          </Field>
          <Field label={t('Agents from', 'وكلاء من')} locale={lang}>
            <Select value={r.teamId ?? 'any'} onChange={(e) => set({ teamId: e.target.value })} width="full" disabled={!canAct}>
              <option value="any">{t('Any team', 'أي فريق')}</option>
              {TEAMS.map((x) => <option key={x.id} value={x.id}>{bi(x.name)}</option>)}
            </Select>
          </Field>
        </div>

        </section>

        <section className="flex flex-col gap-s4" aria-labelledby="who-h">
        <h2 id="who-h" className="text-heading font-display">{t('Who approves', 'من يوافق')}</h2>
        <div className="flex flex-col gap-s4">
          {r.levels.map((l, i) => (
            <div key={i} className="flex items-end gap-s3">
              <Field className="min-w-0 flex-1" label={t(`Level ${i + 1}`, `المستوى ${i + 1}`)} error={i === r.levels.findIndex((x) => !x || inactive(x)) ? err('levels') : undefined}
                hint={i === 0 ? t("The requester is skipped in any group they belong to.", 'يُستثنى مقدّم الطلب من أي مجموعة ينتمي إليها.') : undefined} locale={lang}>
                <PersonPicker kind="both" entries={dir} value={l || null} disabled={!canAct}
                  onValueChange={(v) => set({ levels: r.levels.map((x, j) => (j === i ? ((v as string) ?? '') : x)) })}
                  ineligibleSelected={(e) => (inactive(e.id) ? t('Not active', 'غير نشط') : undefined)} locale={lang} />
              </Field>
              {r.levels.length > 1 && canAct && <IconButton icon={Trash2} label={t(`Remove level ${i + 1}`, `حذف المستوى ${i + 1}`)} onClick={() => set({ levels: r.levels.filter((_, j) => j !== i) })} />}
            </div>
          ))}
          {r.levels.length < 3 && canAct && <TextButton className="self-start" onClick={() => set({ levels: [...r.levels, ''] })}>{t('Add a level', 'إضافة مستوى')}</TextButton>}
        </div>
        <div className="grid gap-s5 min-[720px]:grid-cols-2">
          <Field label={t('Due in, hours', 'المهلة بالساعات')} error={err('due')} locale={lang}>
            <NumberInput format="integer" value={r.dueHours} onValueChange={(v) => set({ dueHours: v ?? 0 })} min={1} max={168} unit={t('h', 'س')} locale={lang} disabled={!canAct} />
          </Field>
          <Field label={t('Escalate to', 'يُصعَّد إلى')} error={err('escalate')} locale={lang}>
            <PersonPicker entries={people} value={r.escalateTo || null} onValueChange={(v) => set({ escalateTo: (v as string) ?? '' })} disabled={!canAct} locale={lang} />
          </Field>
        </div>
        <p className="text-body-sm text-fg-secondary">{t('If still undecided: back to the requester. Never approved on timeout.', 'إن بقي دون قرار: يعود إلى مقدّم الطلب، ولا تتم الموافقة تلقائيًا.')}</p>

        <section aria-label={t('Route', 'المسار')}>
          <StepBuilder key={JSON.stringify(steps)} title={t('Approval route', 'مسار الموافقة')} mode="read" defaultSteps={steps} locale={lang} />
        </section>
        </section>

        <SampleTest rule={r} actions={actions} />

        <section className="flex flex-col gap-s4" aria-labelledby="sim-h">
          <h2 id="sim-h" className="text-heading font-display">{t('Simulate on past runs', 'محاكاة على التشغيلات السابقة')}</h2>
          <div className="flex flex-wrap items-end gap-s3">
            <Field label={t('Period', 'المدة')} locale={lang}>
              <Select value={String(period)} onChange={(e) => setPeriod(Number(e.target.value))}>
                <option value="7">{t('Last 7 days', 'آخر 7 أيام')}</option>
                <option value="30">{t('Last 30 days', 'آخر 30 يومًا')}</option>
                <option value="90">{t('Last 90 days', 'آخر 90 يومًا')}</option>
              </Select>
            </Field>
            <Button variant="secondary" loading={simming} onClick={() => void run()} data-open="simulate">{simming ? t('Simulating', 'جارٍ المحاكاة') : t('Simulate', 'محاكاة')}</Button>
          </div>
          {simming && <ProgressMeter label={t('Simulating', 'جارٍ المحاكاة')} total={100} parts={[{ key: 'd', label: t('Checked', 'فُحص'), count: 40, tone: 'neutral' }]} locale={lang} size="sm" />}
          {simError && <InlineAlert tone="danger" locale={lang} message={simError} action={{ label: t('Try again', 'إعادة المحاولة'), onSelect: () => void run() }} />}
          {sim && !simming && (
            <div className="flex flex-col gap-s3" aria-live="polite">
              {stale && <StatusText tone="warning">{t('Out of date. Simulate again.', 'قديمة، أعد المحاكاة.')}</StatusText>}
              {sim.result.coveredDays < period && <InlineAlert tone="warning" locale={lang} message={t(`Simulated ${sim.result.coveredDays} of ${period} days. Older runs are past retention.`, `جرت محاكاة ${sim.result.coveredDays} من ${period} يومًا، فالتشغيلات الأقدم تجاوزت مدة الاحتفاظ.`)} />}
              <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
                <ListRow title={t('Past actions matched', 'إجراءات سابقة مطابقة')} trailing={<span className="tabular-nums">{num(sim.result.seen)}</span>} locale={lang} />
                <ListRow title={t('Would go to a person', 'كانت ستذهب إلى شخص')} trailing={<span className="tabular-nums">{num(sim.result.toPerson)}</span>} locale={lang} />
                <ListRow title={t('Different approver than today', 'معتمِد مختلف عن اليوم')} trailing={<span className="tabular-nums">{num(sim.result.changedApprover)}</span>} locale={lang} />
                <ListRow title={t('Would have escalated', 'كانت ستُصعَّد')} trailing={<span className="tabular-nums">{num(sim.result.escalated)}</span>} locale={lang} />
              </ul>
            </div>
          )}
        </section>

        {canAct && (
          <div className="sticky bottom-0 z-sticky flex flex-wrap items-center gap-s3 border-t border-default py-s3 glass">
            <Button type="submit" variant="primary">{second ? t('Send for approval', 'إرسال للموافقة') : t('Publish rule', 'نشر القاعدة')}</Button>
            <Button variant="secondary" onClick={() => void save(false)}>{t('Save draft', 'حفظ مسودة')}</Button>
            {!sim && <span className="text-caption text-fg-tertiary">{t('Not simulated yet', 'لم تجرِ المحاكاة بعد')}</span>}
          </div>
        )}
      </form>

      <Dialog open={confirm} onOpenChange={setConfirm} locale={lang}
        title={second ? t('Send to a second admin?', 'إرسال إلى مسؤول ثانٍ؟') : t('Publish this rule?', 'نشر هذه القاعدة؟')}
        description={t('Waiting decisions move to the new approver and the first approver is told.', 'تنتقل القرارات المنتظرة إلى المعتمِد الجديد ويُبلَّغ المعتمِد الأول.')}
        confirmLabel={second ? t('Send for approval', 'إرسال للموافقة') : t('Publish rule', 'نشر القاعدة')}
        confirmDisabled={second && !approver}
        onConfirm={() => saveRule(r, second, me).then(async () => {
          await refresh('registry-policies', 'registry-rule');
          toast.show({ tone: 'success', message: second ? t(`Sent to ${name(approver ?? '')}.`, `أُرسل إلى ${name(approver ?? '')}.`) : t(`Published. ${r.waiting} waiting items moved.`, `نُشرت، ونُقل ${r.waiting} عناصر منتظرة.`) });
          nav('/admin/policies');
        })}>
        <div className="flex flex-col gap-s5">
          <ImpactSummary density="inline" heading={false} locale={lang} items={[{ kind: 'decisions', direction: 'affected', count: r.waiting, text: t('waiting decisions move to the new route', 'قرارات منتظرة تنتقل إلى المسار الجديد') }]} />
          {second && (
            <Field label={t('Second admin', 'المسؤول الثاني')} hint={t("You can't approve your own change.", 'لا يمكنك الموافقة على تغييرك.')} locale={lang}>
              <PersonPicker entries={people.filter((p) => PEOPLE.find((x) => x.id === p.id)?.roles.includes('admin'))} value={approver} onValueChange={(v) => setApprover(v as string | null)} exclude={[me]} locale={lang} />
            </Field>
          )}
        </div>
      </Dialog>
    </>
  );
}

/** A4: test the rule against one sample action, with separation of duties applied. */
function SampleTest({ rule, actions }: { rule: ApprovalRule; actions: ActionLimit[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const people = useDirectory('person');
  const w = useWords();
  const [amount, setAmount] = useState<number | null>(64000);
  const [agentId, setAgentId] = useState('a_invoice');
  const [requester, setRequester] = useState<string | null>('p_yousef');
  const agent = AGENTS.find((a) => a.id === agentId)!;
  const act = actions.find((a) => a.id === rule.actionId);
  const matches = (rule.teamId === 'any' || rule.teamId === agent.teamId) && (rule.risk === 'any' || rule.risk === agent.risk) && (!rule.amountOver || (amount ?? 0) > rule.amountOver);
  /** Resolve a level to a person, skipping the requester (separation of duties). */
  const resolve = (id: string) => {
    if (id === 'owner') return agent.ownerId === requester ? { who: name('deputy'), skipped: true } : { who: name(agent.ownerId), skipped: false };
    const g = GROUPS.find((x) => x.id === id);
    if (g) {
      const pick = g.memberIds.find((m) => m !== requester && !inactive(m));
      return { who: pick ? `${bi(g.name)}: ${name(pick)}` : bi(g.name), skipped: g.memberIds.includes(requester ?? '') };
    }
    return id === requester ? { who: name(rule.escalateTo), skipped: true } : { who: name(id), skipped: false };
  };
  return (
    <section className="flex flex-col gap-s4" aria-labelledby="test-h">
      <h2 id="test-h" className="text-heading font-display">{t('Test with a sample action', 'اختبار بإجراء تجريبي')}</h2>
      <div className="grid gap-s5 min-[720px]:grid-cols-3">
        <Field label={t('Agent', 'الوكيل')} locale={lang}>
          <Select value={agentId} onChange={(e) => setAgentId(e.target.value)} width="full">
            {AGENTS.filter((a) => a.kind !== 'external').map((a) => <option key={a.id} value={a.id}>{bi(a.name)}</option>)}
          </Select>
        </Field>
        <Field label={t('Amount', 'المبلغ')} locale={lang}>
          <NumberInput format="money" value={amount} onValueChange={setAmount} min={0} locale={lang} />
        </Field>
        <Field label={t('Requested by', 'مقدّم الطلب')} locale={lang}>
          <PersonPicker entries={people} value={requester} onValueChange={(v) => setRequester(v as string | null)} locale={lang} />
        </Field>
      </div>
      <div aria-live="polite">
        {!matches ? (
          <p className="text-body-sm text-fg-secondary">
            {t('This rule does not apply.', 'لا تنطبق هذه القاعدة.')} {act && t(`Its limit applies: ${w.autonomy[act.ceiling]}.`, `ينطبق حدّه: ${w.autonomy[act.ceiling]}.`)}
          </p>
        ) : (
          <ol className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
            {rule.levels.filter(Boolean).map((l, i) => {
              const r = resolve(l);
              return <ListRow as="li" key={i} title={t(`Level ${i + 1}: ${r.who}`, `المستوى ${i + 1}: ${r.who}`)} locale={lang}
                meta={r.skipped ? [t(`${name(requester ?? '')} skipped: requested it`, `استُثني ${name(requester ?? '')}: هو مقدّم الطلب`)] : undefined}
                trailing={<span className="text-body-sm">{t(`Due in ${rule.dueHours} h`, `خلال ${rule.dueHours} ساعة`)}</span>} />;
            })}
            <ListRow as="li" title={t(`Then ${name(rule.escalateTo)}`, `ثم ${name(rule.escalateTo)}`)} meta={[t('If the due time passes', 'إن انقضت المهلة')]} locale={lang} />
            {amount ? <ListRow as="li" title={<Money amount={amount} locale={lang} />} meta={[t('Held until decided. The run keeps its progress.', 'معلّق حتى القرار، ويحتفظ التشغيل بتقدمه.')]} locale={lang} /> : null}
          </ol>
        )}
      </div>
    </section>
  );
}
