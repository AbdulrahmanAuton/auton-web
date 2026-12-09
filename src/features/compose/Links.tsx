import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import {
  Avatar, Button, Combobox, Dialog, EmptyState, Field, InlineAlert, ListRow, NumberInput, Radio, RelativeTime, Select, Sheet, StatusText, Stepper, Textarea,
} from '@auton/ui';
import { AGENTS, agent } from '../../api/fixtures/agents';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import { addLink, removeLink, saveContract } from './api';
import { CONTRACT_FIELDS, createsCycle, emptyContractFields, linkIssues } from './logic';
import type { AgentLink, Contract, LinkType, Workflow } from './types';
import type { TabProps } from './Composite';
import { Facts, HandoffCard, LinkStatus, Section, useAct, useNames, useWords } from './ui';

/** B19.8, D17: which agents accept calls from a composite, and whose owner approves new callers. */
const CALLABLE: Record<string, { reason?: Bi; ownerApproves?: boolean }> = {
  a_invoice: { ownerApproves: true }, a_close: { ownerApproves: true }, a_expense: { ownerApproves: true },
  a_vendor: {}, a_tickets: {}, a_ext_tax: {},
  a_fleet: { reason: { en: 'Paused', ar: 'متوقف مؤقتًا' } }, a_contract: { reason: { en: 'Draft, not callable', ar: 'مسودة، لا تقبل الطلبات' } },
  a_payroll: { reason: { en: "Doesn't accept calls", ar: 'لا يقبل الطلبات' } }, a_leave: { reason: { en: "Doesn't accept calls", ar: 'لا يقبل الطلبات' } },
  a_access: { reason: { en: 'Outside your scope', ar: 'خارج نطاقك' } },
};

const LAUNCH: LinkType[] = ['step', 'sequence', 'parallel', 'review', 'router'];
const LATER: LinkType[] = ['handoff', 'orchestrator'];

const blank = (): Contract => ({ objective: null, output: null, tools: null, boundaries: null, budget: null, done: null });
const bi2 = (v: string): Bi | null => (v.trim() ? { en: v, ar: v } : null);

/** B21.1, B21.4: the six contract fields; empty ones are flagged, the budget may not exceed the run budget. */
function ContractForm({ value, onChange, runBudget, readOnly }: { value: Contract; onChange: (c: Contract) => void; runBudget: number; readOnly?: boolean }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const empty = emptyContractFields(value);
  const req = t('Required to publish.', 'مطلوب للنشر.');
  const over = (value.budget ?? 0) > runBudget;
  return (
    <div className="flex flex-col gap-s5">
      {CONTRACT_FIELDS.filter((k) => k !== 'budget').map((k) => (
        <Field key={k} label={w.contract[k]} error={empty.includes(k) ? req : undefined} readOnly={readOnly}>
          <Textarea autoGrow value={value[k] ? bi(value[k] as Bi) : ''} readOnly={readOnly} onChange={(e) => onChange({ ...value, [k]: bi2(e.target.value) })} />
        </Field>
      ))}
      <Field label={w.contract.budget} readOnly={readOnly}
        error={over ? t(`Larger than the run budget of SAR ${runBudget.toFixed(2)}. Lower it.`, `أكبر من ميزانية التشغيل البالغة ${runBudget.toFixed(2)} ريال، فاخفضها.`) : empty.includes('budget') ? req : undefined}
        hint={t(`Up to the run budget, SAR ${runBudget.toFixed(2)}.`, `حتى ميزانية التشغيل، ${runBudget.toFixed(2)} ريال.`)}>
        <NumberInput value={value.budget} onValueChange={(v) => onChange({ ...value, budget: v })} format="money" decimals={2} min={0} unit="SAR" locale={lang} readOnly={readOnly} invalid={over} />
      </Field>
    </div>
  );
}

function LinkSheet({ wf, l, canEdit, onClose }: { wf: Workflow; l: AgentLink; canEdit: boolean; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const act = useAct();
  const [edit, setEdit] = useState(false);
  const [c, setC] = useState<Contract>(structuredClone(l.contract));
  const [ctx, setCtx] = useState(l.context);
  const [rounds, setRounds] = useState<number | null>(l.maxRounds ?? 3);
  const [remove, setRemove] = useState(false);
  const to = agent(l.toAgentId);
  const over = (c.budget ?? 0) > wf.runBudget;
  return (
    <>
      <Sheet open onOpenChange={(o) => !o && onClose()} locale={lang} size="lg" title={n.agent(l.toAgentId)} meta={w.linkType[l.type].name} status={<LinkStatus l={l} />}
        footer={canEdit ? (edit
          ? <><Button variant="primary" disabled={over} onClick={async () => { await act(() => saveContract(wf.id, l.id, c, ctx, l.type === 'review' ? { maxRounds: rounds ?? 3 } : {}), t('Contract saved.', 'حُفظ العقد.')); setEdit(false); }}>{t('Save contract', 'حفظ العقد')}</Button>
            <Button variant="ghost" onClick={() => { setEdit(false); setC(structuredClone(l.contract)); }}>{t('Cancel', 'إلغاء')}</Button></>
          : <><Button variant="secondary" onClick={() => setEdit(true)}>{t('Edit contract', 'تعديل العقد')}</Button><Button variant="danger" onClick={() => setRemove(true)}>{t('Remove link', 'إزالة الربط')}</Button></>) : undefined}>
        <div className="flex flex-col gap-s6">
          {l.status === 'pending' && (
            <InlineAlert tone="neutral" locale={lang} message={t(
              `Waiting for ${n.person(to?.ownerId)} since ${new Date(l.pendingSince!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}. Goes to ${n.person(l.deputyId)}, the deputy, if not answered.`,
              `بانتظار ${n.person(to?.ownerId)} منذ ${new Date(l.pendingSince!).toLocaleDateString('ar-SA-u-nu-latn', { day: 'numeric', month: 'short' })}، ويذهب إلى ${n.person(l.deputyId)} نائبًا إن لم يُرد عليه.`)} />
          )}
          {l.status === 'broken' && <InlineAlert tone="danger" locale={lang} message={t(`${bi(l.brokenReason!)}. Remove the link or ask the owner to restore it.`, `${bi(l.brokenReason!)}. أزل الربط أو اطلب من المالك إعادته.`)} />}
          {edit ? (
            <div className="flex flex-col gap-s5">
              <ContractForm value={c} onChange={setC} runBudget={wf.runBudget} />
              <Field as="group" label={t('Context it receives', 'السياق الذي يتلقاه')}>
                <Radio value={ctx} onValueChange={(v) => setCtx(v as AgentLink['context'])} options={[{ value: 'task', label: t('Only the task', 'المهمة فقط') }, { value: 'full', label: t('The full conversation', 'المحادثة كاملة') }]} />
              </Field>
              {l.type === 'review' && <Field label={t('Maximum rounds', 'أقصى عدد للجولات')}><NumberInput value={rounds} onValueChange={setRounds} min={1} max={wf.limits.rounds} locale={lang} /></Field>}
            </div>
          ) : <HandoffCard wf={wf} l={l} />}
          {!edit && l.routes && (
            <Section title={t('Routes', 'المسارات')} id="routes" level={3}>
              <ul className="m-0 flex list-none flex-col p-0">{l.routes.map((r, i) => <ListRow key={i} locale={lang} title={bi(r.when)} trailing={n.agent(r.toAgentId)} />)}</ul>
            </Section>
          )}
        </div>
      </Sheet>
      <Dialog open={remove} onOpenChange={setRemove} tone="danger" locale={lang} title={t(`Remove ${n.agent(l.toAgentId)} from ${bi(wf.name)}?`, `إزالة ${n.agent(l.toAgentId)} من ${bi(wf.name)}؟`)}
        description={t('Its step and contract are removed from the draft. The published version keeps working until the next release.', 'تُزال خطوته وعقده من المسودة، ويستمر الإصدار المنشور حتى الإصدار التالي.')}
        confirmLabel={t('Remove link', 'إزالة الربط')} onConfirm={async () => { await act(() => removeLink(wf.id, l.id), t('Link removed.', 'أُزيل الربط.')); onClose(); }} />
    </>
  );
}

/** B19: add a link in three steps: the named pattern, a callable agent, the contract. */
function AddLinkSheet({ wf, all, onClose }: { wf: Workflow; all: Workflow[]; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const act = useAct();
  const [step, setStep] = useState(0);
  const [type, setType] = useState<LinkType>('step');
  const [to, setTo] = useState<string | null>(null);
  const [ctx, setCtx] = useState<AgentLink['context']>('task');
  const [c, setC] = useState<Contract>(blank());
  const [rounds, setRounds] = useState<number | null>(3);
  const [def, setDef] = useState('');
  const [merger, setMerger] = useState(wf.agentId ?? '');
  const self = wf.agentId;
  const options = AGENTS.filter((a) => a.id !== self && a.kind !== 'composite').map((a) => {
    const rule = CALLABLE[a.id] ?? {};
    return { value: a.id, label: bi(a.name), detail: `${n.person(a.ownerId)} · ${a.version}${a.kind === 'external' ? ` · ${t('Built elsewhere', 'مبني خارج أوتون')}` : ''}`, disabled: !!rule.reason, reason: rule.reason ? bi(rule.reason) : undefined,
      media: <Avatar kind="agent" size="sm" name={bi(a.name)} agentId={a.id} decorative /> };
  });
  const chosen = agent(to ?? undefined);
  const cycle = !!to && !!self && createsCycle(all, self, to);
  const approves = !!to && CALLABLE[to]?.ownerApproves;
  const risk = { low: t('Low', 'منخفض'), medium: t('Medium', 'متوسط'), high: t('High', 'مرتفع') };
  const steps = [t('Choose how', 'اختيار الطريقة'), t('Choose an agent', 'اختيار وكيل'), t('Write the contract', 'كتابة العقد')];
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} locale={lang} size="lg" title={t('Add linked agent', 'ربط وكيل')}
      footer={<>
        {step < 2 && <Button variant="primary" disabled={step === 1 && !to} onClick={() => setStep(step + 1)}>{t('Next', 'التالي')}</Button>}
        {step === 2 && <Button variant="primary" disabled={(c.budget ?? 0) > wf.runBudget} onClick={async () => {
          await act(() => addLink(wf.id, { type, fromAgentId: self ?? wf.id, toAgentId: to!, context: ctx, scope: [{ en: 'Read only, within your scope', ar: 'قراءة فقط، ضمن نطاقك' }], writes: false, contract: c,
            ...(type === 'review' ? { maxRounds: rounds ?? 3 } : {}), ...(type === 'router' ? { routes: [{ when: { en: 'Otherwise', ar: 'خلاف ذلك' }, toAgentId: def || to! }] } : {}), ...(type === 'parallel' ? { mergerId: merger } : {}) }, !!approves),
          approves ? t('Link added. Waiting for the owner to approve.', 'أُضيف الربط بانتظار موافقة المالك.') : t('Link added.', 'أُضيف الربط.'));
          onClose();
        }}>{t('Add link', 'إضافة الربط')}</Button>}
        {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>{t('Back', 'رجوع')}</Button>}
      </>}>
      <div className="flex flex-col gap-s6">
        <Stepper orientation="horizontal" locale={lang} label={t('Add link steps', 'خطوات الربط')} steps={steps.map((s, i) => ({ id: String(i), title: s, state: i < step ? 'done' : i === step ? 'current' : 'upcoming' }))} />
        {step === 0 && (
          <Field as="group" label={t('How it works with this agent', 'طريقة عمله مع هذا الوكيل')}>
            <Radio value={type} onValueChange={(v) => setType(v as LinkType)} options={[
              ...LAUNCH.map((k) => ({ value: k, label: w.linkType[k].name, hint: w.linkType[k].line })),
              ...LATER.map((k) => ({ value: k, label: w.linkType[k].name, hint: t('Not available yet', 'غير متاح بعد'), disabled: true })),
            ]} />
          </Field>
        )}
        {step === 1 && (
          <div className="flex flex-col gap-s5">
            <Field label={t('Agent', 'الوكيل')} hint={t('Only agents you may use and that accept calls.', 'الوكلاء المتاحون لك والذين يقبلون الطلبات فقط.')}>
              <Combobox locale={lang} options={options} value={to} onValueChange={setTo} optionLayout="two-line" emptyText={t('No agent matches', 'لا وكيل مطابق')} />
            </Field>
            {chosen && (
              <Facts rows={[
                [t('Does', 'يقوم بـ'), bi(chosen.purpose)],
                [t('Owner', 'المالك'), n.person(chosen.ownerId)],
                [t('Release', 'الإصدار'), chosen.version],
                [t('Risk', 'المخاطر'), <StatusText key="r" tone={chosen.risk === 'high' ? 'warning' : 'neutral'}>{risk[chosen.risk]}</StatusText>],
                ...(chosen.kind === 'external' ? [[t('Built', 'البناء'), t('Elsewhere. Behaviour is not editable in Auton.', 'خارج أوتون، وسلوكه غير قابل للتعديل فيها.')] as [string, string]] : []),
              ]} />
            )}
            {cycle && <InlineAlert tone="warning" locale={lang} message={t(`This link makes a loop between agents: ${n.agent(to!)} already calls ${n.from(wf)}.`, `هذا الربط يُنشئ حلقة بين الوكلاء: ${n.agent(to!)} يستدعي ${n.from(wf)} أصلًا.`)} />}
            {approves && <InlineAlert tone="neutral" locale={lang} message={t(`${n.person(chosen?.ownerId)} approves new callers. The link stays pending until then.`, `يوافق ${n.person(chosen?.ownerId)} على المستدعين الجدد، ويبقى الربط معلّقًا حتى ذلك.`)} />}
          </div>
        )}
        {step === 2 && (
          <div className="flex flex-col gap-s5">
            {type === 'review' && <Field label={t('Maximum rounds', 'أقصى عدد للجولات')} hint={t('The verifier only advises.', 'المدقق يقدّم المشورة فقط.')}><NumberInput value={rounds} onValueChange={setRounds} min={1} max={wf.limits.rounds} locale={lang} /></Field>}
            {type === 'router' && <Field label={t('Default path when nothing matches', 'المسار الافتراضي حين لا يطابق شيء')}><Select width="full" value={def} onChange={(e) => setDef(e.target.value)} placeholder={t('Choose an agent', 'اختر وكيلًا')}>{options.filter((o) => !o.disabled).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>}
            {type === 'parallel' && <Field label={t('Merged by', 'يدمج النتائج')} hint={t('Branches read only. One agent merges.', 'الفروع للقراءة فقط، ووكيل واحد يدمج.')}><Select width="full" value={merger} onChange={(e) => setMerger(e.target.value)}>{[self, to].filter(Boolean).map((id) => <option key={id} value={id!}>{id === self ? n.from(wf) : n.agent(id!)}</option>)}</Select></Field>}
            <ContractForm value={c} onChange={setC} runBudget={wf.runBudget} />
            <Field as="group" label={t('Context it receives', 'السياق الذي يتلقاه')}>
              <Radio value={ctx} onValueChange={(v) => setCtx(v as AgentLink['context'])} options={[{ value: 'task', label: t('Only the task', 'المهمة فقط') }, { value: 'full', label: t('The full conversation', 'المحادثة كاملة') }]} />
            </Field>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function LinksTab({ wf, all, canEdit }: TabProps) {
  const t = useT();
  const lang = useLang();
  const n = useNames();
  const w = useWords();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const openId = params.get('link');
  const open = wf.links.find((l) => l.id === openId) ?? null;
  useEffect(() => { if (params.get('add') === '1') setAdding(true); }, [params]);
  const setOpen = (id: string | null) => { const p = new URLSearchParams(params); if (id) p.set('link', id); else p.delete('link'); setParams(p, { replace: true }); };
  return (
    <div className="flex flex-col gap-s6">
      <Section first title={t('Linked agents', 'الوكلاء المرتبطون')} id="links" count={wf.links.length}
        actions={canEdit ? <Button variant="secondary" size="sm" iconStart={Plus} onClick={() => setAdding(true)}>{t('Add linked agent', 'ربط وكيل')}</Button> : undefined}>
        {wf.links.length === 0 ? (
          <EmptyState kind="first-use" locale={lang} title={t('No linked agents', 'لا وكلاء مرتبطون')} description={t('Add one when part of the job belongs to another agent.', 'أضف وكيلًا حين يكون جزء من العمل لوكيل آخر.')}
            action={canEdit ? { label: t('Add linked agent', 'ربط وكيل'), onSelect: () => setAdding(true), variant: 'secondary' } : undefined} />
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {wf.links.map((l) => {
              const issues = linkIssues(wf, l).filter((x) => x.tone === 'danger').length;
              return (
                <ListRow key={l.id} locale={lang} selected={open?.id === l.id}
                  leading={<Avatar kind="agent" size="md" name={n.agent(l.toAgentId)} agentId={l.toAgentId} decorative />}
                  title={<button type="button" className="text-start" onClick={() => setOpen(l.id)}>{n.agent(l.toAgentId)}</button>}
                  meta={[w.linkType[l.type].name, t(`Owner ${n.person(agent(l.toAgentId)?.ownerId)}`, `المالك ${n.person(agent(l.toAgentId)?.ownerId)}`), `v${l.release}`, ...(l.pendingSince ? [<RelativeTime key="p" date={l.pendingSince} locale={lang} tone="inherit" />] : [])].slice(0, 3)}
                  trailing={<span className="inline-flex items-center gap-s3"><LinkStatus l={l} />{issues > 1 && <span className="text-caption text-fg-tertiary tabular-nums">+{issues - 1}</span>}</span>} />
              );
            })}
          </ul>
        )}
      </Section>
      <Section title={t('Who owns each step', 'من يملك كل خطوة')} id="owners">
        <Facts rows={[
          [t('Composite', 'الوكيل المركب'), t(`${n.from(wf)} · ${n.person(wf.ownerId)}`, `${n.from(wf)} · ${n.person(wf.ownerId)}`)],
          ...wf.links.map((l) => [n.agent(l.toAgentId), n.person(agent(l.toAgentId)?.ownerId)] as [string, string]),
        ]} />
      </Section>
      {open && <LinkSheet key={open.id} wf={wf} l={open} canEdit={canEdit} onClose={() => setOpen(null)} />}
      {adding && <AddLinkSheet wf={wf} all={all} onClose={() => { setAdding(false); if (params.get('add')) { const p = new URLSearchParams(params); p.delete('add'); setParams(p, { replace: true }); } }} />}
    </div>
  );
}
