import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Avatar, Button, Checkbox, ContextMeter, Dialog, DiffView, FactsRow, Field, IconButton, InlineAlert, Input, ListRow, PersonPicker, Radio,
  Select, Sheet, StatusText, StepBuilder, Textarea, TextButton, ToggleGroup, RelativeTime, useToast, type BuilderStep, type OrbVariant,
} from '@auton/ui';
import { TEAMS } from '../../api/fixtures/org';
import { AGENTS } from '../../api/fixtures/agents';
import { person } from '../../api/fixtures/people';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import { proposeOwner } from './api';
import { BUILD, POLICY_RULES } from './fixtures';
import type { AgentType, BuildAgent, TaskDef } from './types';
import { PartHeader, PartIssues, useDraft } from './Editor';
import { Section, contextUse, useAct, useDirectory, useNames, useWords } from './ui';

export const ORBS: OrbVariant[] = ['S2', 'B3', 'C1', 'G2', 'M1', 'S4', 'B5', 'C4', 'G4', 'M3'];

/** Text of a bilingual field in the language being edited. */
function useBiField() {
  const lang = useLang();
  const { a, set } = useDraft();
  return (key: keyof BuildAgent) => ({
    value: (a[key] as Bi)[lang],
    onChange: (e: { target: { value: string } }) => set({ [key]: { ...(a[key] as Bi), [lang]: e.target.value } } as Partial<BuildAgent>),
  });
}

// ---------- B2 type ----------
export function TypePart() {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const toast = useToast();
  const { a, set, canEdit } = useDraft();
  const [next, setNext] = useState<AgentType | null>(null);
  const opts = (['assistant', 'task', 'workflow'] as AgentType[]).map((k) => ({ value: k, label: w.type[k].name, hint: `${w.type[k].line}. ${w.type[k].example}` }));
  const changes = (from: AgentType, to: AgentType): [Record<string, string>, Record<string, string>] => {
    const desc: Record<AgentType, Record<string, string>> = {
      assistant: { structure: t('Free conversation', 'محادثة حرة'), starters: t(`${a.starters.length} starters`, `${a.starters.length} بدايات محادثة`), tasks: t('None', 'لا يوجد'), approvals: t('Per tool', 'لكل أداة') },
      task: { structure: t('Tasks with their own tools and model', 'مهام لكل منها أدواتها ونموذجها'), starters: t('Dropped', 'تُحذف'), tasks: t(`${Math.max(a.tasks.length, 1)} tasks from the instructions`, `${Math.max(a.tasks.length, 1)} مهام من التعليمات`), approvals: t('Per tool', 'لكل أداة') },
      workflow: { structure: t('Fixed steps with branches', 'خطوات ثابتة مع مسارات'), starters: t('Dropped', 'تُحذف'), tasks: t('Become steps', 'تصبح خطوات'), approvals: t('Decision points from policy', 'نقاط قرار من السياسة') },
    };
    return [desc[from], desc[to]];
  };
  const [before, after] = next ? changes(a.type, next) : [{}, {}];
  return (
    <>
      <PartHeader title={t('Type', 'النوع')}>
        {a.suggestedType && <StatusText tone="neutral">{t(`Suggested from your description: ${w.type[a.suggestedType].name}`, `مقترح من وصفك: ${w.type[a.suggestedType].name}`)}</StatusText>}
      </PartHeader>
      <Field as="group" label={t('Agent type', 'نوع الوكيل')} hint={t('Runs in the background? That is a trigger, not a type.', 'يعمل في الخلفية؟ هذا مشغّل وليس نوعًا.')} disabled={!canEdit}>
        <Radio value={a.type} options={opts} onValueChange={(v) => v !== a.type && setNext(v as AgentType)} disabled={!canEdit} />
      </Field>
      <Dialog open={!!next} onOpenChange={(o) => !o && setNext(null)} size="lg" locale={lang}
        title={next ? t(`Change to ${w.type[next].name}?`, `التحويل إلى ${w.type[next].name}؟`) : ''}
        description={a.liveVersion ? t(`The live version ${a.liveVersion} keeps its type until you publish.`, `يبقى الإصدار المنشور ${a.liveVersion} على نوعه حتى تنشر.`) : t('You can undo this while it is a draft.', 'يمكنك التراجع ما دامت مسودة.')}
        confirmLabel={t('Change type', 'تغيير النوع')}
        onConfirm={() => {
          const prev = a.type;
          set({ type: next! });
          toast.show({ tone: 'success', message: t('Type changed. Configuration kept.', 'تغيّر النوع وبقي الإعداد.'), undo: { onUndo: () => set({ type: prev }) } });
        }}>
        <DiffView locale={lang} before={before} after={after} labels={{ before: next ? w.type[a.type].name : '', after: next ? w.type[next].name : '' }}
          fields={[{ key: 'structure', label: t('Structure', 'البنية') }, { key: 'starters', label: t('Conversation starters', 'بدايات المحادثة') }, { key: 'tasks', label: t('Tasks', 'المهام') }, { key: 'approvals', label: t('Approvals', 'الاعتمادات') }]} />
      </Dialog>
    </>
  );
}

// ---------- B2.4, B2.5, B2.7 steps and tasks ----------
export function vendorSteps(t: (en: string, ar: string) => string, approver = true): BuilderStep[] {
  const back = (id: string): BuilderStep => ({ id, kind: 'end', label: t('Returned to requester', 'أُعيد إلى مقدّم الطلب') });
  return [
    { id: 'trigger', kind: 'trigger', label: t('New vendor request arrives', 'وصول طلب مورد جديد'), detail: t('SharePoint, vendor intake folder', 'SharePoint، مجلد طلبات الموردين') },
    { id: 'read', kind: 'agent', label: t('Read documents and extract details', 'قراءة المستندات واستخراج البيانات'), detail: t('Vendor onboarding', 'تسجيل الموردين') },
    { id: 'iban', kind: 'tool', label: t('Check the IBAN letter', 'التحقق من خطاب الآيبان'), detail: 'sharepoint.files.read' },
    { id: 'valid', kind: 'condition', label: t('All documents valid?', 'هل كل المستندات صالحة؟'), paths: [
      { exit: 'yes', steps: [{ id: 'prep', kind: 'agent', label: t('Prepare vendor record', 'تجهيز سجل المورد'), detail: t('Vendor onboarding', 'تسجيل الموردين') }] },
      { exit: 'otherwise', steps: [back('back1')] },
    ] },
    { id: 'approve', kind: 'approval', label: t('Approve vendor with bank details', 'اعتماد المورد مع بياناته البنكية'), approver: approver ? t('Treasury over SAR 1M', 'الخزينة فوق مليون ريال') : undefined,
      detail: t('Max 3 days, then Expired path', '3 أيام كحد أقصى، ثم مسار انتهاء المهلة'), paths: [
        { exit: 'approved', steps: [] }, { exit: 'edited', steps: [] }, { exit: 'declined', steps: [back('back2')] }, { exit: 'expired', steps: [back('back3')] },
      ] },
    { id: 'create', kind: 'tool', label: t('Create vendor in SAP', 'إنشاء المورد في SAP'), detail: 'sap.vendor.create' },
    { id: 'done', kind: 'end', label: t('Vendor ready', 'المورد جاهز') },
  ];
}

export function StepsPart() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const { a, set, cat, canEdit, setWorkflowIssues } = useDraft();
  const [edit, setEdit] = useState<TaskDef | null>(null);
  if (a.type === 'workflow') {
    return (
      <>
        <PartHeader title={t('Steps', 'الخطوات')} />
        <PartIssues section="steps" />
        <InlineAlert tone="danger" locale={lang} message={t('Treasury over SAR 1M has no members under current policy. Publishing stays blocked until it has one.', 'لا أعضاء في قاعدة «الخزينة فوق مليون ريال» وفق السياسة الحالية، ويبقى النشر محظورًا حتى يُضاف عضو.')}
          action={{ label: t('Open policy', 'فتح السياسة'), href: '/admin/policies' }} />
        <div className="max-w-[36rem]">
          <StepBuilder title={bi(a.name)} defaultSteps={vendorSteps(t)} mode={canEdit ? 'edit' : 'read'} locale={lang}
            approverOptions={POLICY_RULES.map(bi)} onIssuesChange={(i) => setWorkflowIssues(i.filter((x) => x.tone === 'danger').length)} />
        </div>
        <p className="m-0 text-caption text-fg-tertiary">{t('Approvers come from policy rules, never a typed name.', 'يُحدَّد المعتمِد من قواعد السياسة، لا باسم يُكتب.')}</p>
      </>
    );
  }
  const model = (id: string | null) => cat.models.find((m) => m.id === id)?.name ?? t('Organisation default', 'الافتراضي للمنظمة');
  const save = (task: TaskDef) => set({ tasks: a.tasks.some((x) => x.id === task.id) ? a.tasks.map((x) => (x.id === task.id ? task : x)) : [...a.tasks, task] });
  return (
    <>
      <PartHeader title={t('Tasks', 'المهام')} actions={canEdit && <Button variant="secondary" iconStart={Plus} onClick={() => setEdit({ id: `task_${Date.now()}`, objective: { en: '', ar: '' }, tools: [], modelId: null })}>{t('Add task', 'إضافة مهمة')}</Button>} />
      {a.tasks.length === 0
        ? <p className="m-0 text-body-sm text-fg-secondary">{t('One task for now: the whole job.', 'مهمة واحدة حاليًا: العمل كله.')}</p>
        : (
          <ul className="m-0 flex list-none flex-col p-0">
            {a.tasks.map((k, i) => (
              <ListRow key={k.id} locale={lang} title={`${i + 1}. ${bi(k.objective)}`}
                meta={[k.tools.map((x) => bi(cat.tools.find((c) => c.id === x)?.name ?? { en: x, ar: x })).join(t(', ', '، ')) || t('No tools', 'بلا أدوات'), model(k.modelId)]}
                actions={canEdit && <TextButton onClick={() => setEdit(k)}>{t('Edit', 'تعديل')}</TextButton>} />
            ))}
          </ul>
        )}
      {edit && <TaskSheet task={edit} onClose={() => setEdit(null)} onSave={(x) => { save(x); setEdit(null); }} />}
    </>
  );
}

function TaskSheet({ task, onClose, onSave }: { task: TaskDef; onClose: () => void; onSave: (t: TaskDef) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const { a, cat } = useDraft();
  const [x, setX] = useState(task);
  const mayPick = a.modelMode === 'per_step';
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} locale={lang} title={bi(x.objective) || t('New task', 'مهمة جديدة')}
      footer={<><Button variant="ghost" onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button variant="primary" disabled={!x.objective[lang].trim()} onClick={() => onSave(x)}>{t('Save task', 'حفظ المهمة')}</Button></>}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Objective', 'الهدف')} locale={lang}><Input value={x.objective[lang]} onChange={(e) => setX({ ...x, objective: { ...x.objective, [lang]: e.target.value } })} dir="auto" /></Field>
        <Field as="group" label={t('Tools for this task', 'أدوات هذه المهمة')} locale={lang}>
          <div className="flex flex-col gap-s2">
            {a.tools.map((u) => { const tool = cat.tools.find((c) => c.id === u.toolId)!; return (
              <Checkbox key={u.toolId} label={bi(tool.name)} hint={tool.key} checked={x.tools.includes(u.toolId)}
                onCheckedChange={(c) => setX({ ...x, tools: c ? [...x.tools, u.toolId] : x.tools.filter((y) => y !== u.toolId) })} />
            ); })}
          </div>
        </Field>
        <Field label={t('Model', 'النموذج')} locale={lang} disabled={!mayPick} hint={mayPick ? undefined : t('Your admin sets the model for every task.', 'يحدد المسؤول النموذج لكل المهام.')}>
          <Select value={x.modelId ?? ''} onChange={(e) => setX({ ...x, modelId: e.target.value || null })} disabled={!mayPick} width="full">
            <option value="">{t('Organisation default', 'الافتراضي للمنظمة')}</option>
            {cat.models.filter((m) => m.allowed).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>
      </div>
    </Sheet>
  );
}

// ---------- B3 identity ----------
export function IdentityPart() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const act = useAct();
  const field = useBiField();
  const dir = useDirectory();
  const { a, set, canEdit, cat } = useDraft();
  const [passport, setPassport] = useState(false);
  const clash = useMemo(() => [...AGENTS, ...BUILD].find((x) => x.id !== a.id && (x.name.en.trim().toLowerCase() === a.name.en.trim().toLowerCase() || x.name.ar.trim() === a.name.ar.trim())), [a.id, a.name]);
  const suggested = a.type === 'task' ? t('Reconciliation agent', 'وكيل المطابقة') : a.type === 'workflow' ? t('Onboarding workflow', 'سير عمل التسجيل') : t('Contracts assistant', 'مساعد العقود');
  const o = a.owner;
  const ownerLine = (() => {
    if (o.state === 'accepted') return <StatusText tone="success">{t('Accepted', 'قَبِل')}</StatusText>;
    if (o.state === 'pending') return <StatusText tone="neutral" detail={<RelativeTime date={o.proposedAt} locale={lang} tone="inherit" />}>{t(`Pending owner: ${n.person(o.ownerId)}. Publishing waits until accepted`, `المالك المقترح: ${n.person(o.ownerId)}. ينتظر النشر حتى القبول`)}</StatusText>;
    if (o.state === 'declined') return <StatusText tone="danger">{t(`${n.person(o.ownerId)} declined: ${o.reason?.en ?? ''}. Propose someone else`, `رفض ${n.person(o.ownerId)}: ${o.reason?.ar ?? ''}. اقترح غيره`)}</StatusText>;
    if (o.state === 'expired') return <StatusText tone="warning">{t(`${n.person(o.ownerId)} did not answer in 5 days. Propose someone else`, `لم يرد ${n.person(o.ownerId)} خلال 5 أيام. اقترح غيره`)}</StatusText>;
    return <StatusText tone="danger">{t(`${n.person(o.ownerId)} left the organisation. Propose someone else`, `غادر ${n.person(o.ownerId)} المنظمة. اقترح غيره`)}</StatusText>;
  })();
  const eligible = (e: { id: string }) => {
    const p = person(e.id);
    if (!p || p.status !== 'active') return { allowed: false, reason: t('Not active', 'غير نشط') };
    return { allowed: true };
  };
  return (
    <>
      <PartHeader title={t('Identity', 'الهوية')} actions={<TextButton onClick={() => setPassport(true)} data-open="passport">{t('View passport', 'عرض الجواز')}</TextButton>} />
      <PartIssues section="identity" />
      <div className="grid gap-s5 min-[720px]:grid-cols-2">
        <Field label={t('Name in English', 'الاسم بالإنجليزية')} locale={lang} disabled={!canEdit}
          hint={clash ? t(`Another agent is called ${bi(clash.name)} in this catalogue`, `يوجد وكيل آخر باسم ${bi(clash.name)} في هذا الفهرس`) : a.name.en ? undefined : t(`Suggested: ${suggested}`, `المقترح: ${suggested}`)}
          hintTone={clash ? 'warning' : 'neutral'} hintAction={!a.name.en ? { label: t('Use it', 'استخدامه'), onSelect: () => set({ name: { ...a.name, en: 'Reconciliation agent' } }) } : undefined}>
          <Input value={a.name.en} dir="ltr" onChange={(e) => set({ name: { ...a.name, en: e.target.value } })} disabled={!canEdit} />
        </Field>
        <Field label={t('Name in Arabic', 'الاسم بالعربية')} locale={lang} disabled={!canEdit}>
          <Input value={a.name.ar} dir="rtl" onChange={(e) => set({ name: { ...a.name, ar: e.target.value } })} disabled={!canEdit} />
        </Field>
      </div>
      <Field label={t('Purpose', 'الغرض')} locale={lang} count={{ value: a.description[lang].length, max: 160 }} disabled={!canEdit}>
        <Textarea {...field('description')} dir="auto" autoGrow maxLength={160} disabled={!canEdit} />
      </Field>
      <Field as="group" label={t('Icon', 'الأيقونة')} locale={lang} disabled={!canEdit}>
        <ToggleGroup type="single" required label={t('Orb pattern', 'نمط الأيقونة')} value={String(a.orb)} onValueChange={(v) => set({ orb: Number(v) })}
          options={ORBS.map((v, i) => ({ value: String(i), label: t(`Pattern ${i + 1}`, `النمط ${i + 1}`), iconOnly: true, icon: () => <Avatar kind="agent" size="sm" name={bi(a.name)} orbVariant={v} decorative /> }))} />
      </Field>
      <div className="grid gap-s5 min-[720px]:grid-cols-3">
        <Field label={t('Department', 'الإدارة')} locale={lang}>
          <Select value={a.teamId} onChange={(e) => set({ teamId: e.target.value })} width="full" disabled={!canEdit}>
            {TEAMS.map((x) => <option key={x.id} value={x.id}>{bi(x.name)}</option>)}
          </Select>
        </Field>
        <Field label={t('Risk', 'المخاطر')} locale={lang} hint={a.risk === 'high' ? t('High risk needs admin approval to publish', 'المخاطر العالية تحتاج موافقة المسؤول للنشر') : undefined}>
          <Select value={a.risk} onChange={(e) => set({ risk: e.target.value as BuildAgent['risk'] })} width="full" disabled={!canEdit}>
            {(['low', 'medium', 'high'] as const).map((r) => <option key={r} value={r}>{w.risk[r]}</option>)}
          </Select>
        </Field>
        <Field label={t('Tags', 'الوسوم')} locale={lang} optional hint={t('Separate with commas', 'افصل بينها بفواصل')}>
          <Input value={a.tags} onChange={(e) => set({ tags: e.target.value })} dir="auto" disabled={!canEdit} />
        </Field>
      </div>

      <Section title={t('Accountability', 'المسؤولية')} id="acc">
        <Field label={t('Owner', 'المالك')} locale={lang} hint={ownerLine}>
          <PersonPicker kind="person" value={o.ownerId} entries={dir} eligibility={eligible} locale={lang} disabled={!canEdit}
            ineligibleSelected={(e) => (person(e.id)?.status !== 'active' ? t('Left the organisation', 'غادر المنظمة') : undefined)}
            onValueChange={(v) => typeof v === 'string' && v !== o.ownerId && act(() => proposeOwner(a.id, v), v === a.builderId ? t('You are the owner.', 'أصبحت المالك.') : t(`Ownership proposed to ${n.person(v)}.`, `اقتُرحت الملكية على ${n.person(v)}.`))} />
        </Field>
        <div className="grid gap-s5 min-[720px]:grid-cols-2">
          <Field label={t('Reviewer', 'المراجع')} locale={lang} error={a.reviewerLeft ? t(`${n.person(a.reviewerId)} lost access. Name another reviewer.`, `فقد ${n.person(a.reviewerId)} صلاحيته. حدّد مراجعًا آخر.`) : undefined}>
            <PersonPicker kind="person" value={a.reviewerId} entries={dir} eligibility={eligible} exclude={[o.ownerId]} locale={lang} disabled={!canEdit}
              onValueChange={(v) => set({ reviewerId: (v as string) ?? null, reviewerLeft: false })} />
          </Field>
          <Field label={t('Deputy', 'النائب')} locale={lang} hint={t('Covers when the owner is away', 'ينوب عن المالك في غيابه')}>
            <PersonPicker kind="person" value={a.deputyId} entries={dir} eligibility={eligible} exclude={[o.ownerId]} locale={lang} disabled={!canEdit}
              onValueChange={(v) => set({ deputyId: (v as string) ?? null })} />
          </Field>
        </div>
      </Section>

      <Sheet open={passport} onOpenChange={setPassport} locale={lang} title={bi(a.name)} meta={t('Agent passport', 'جواز الوكيل')}>
        <FactsRow layout="stack" emptyText={t('Not set', 'غير محدد')} facts={[
          { label: t('Owner', 'المالك'), value: <span>{n.person(o.ownerId)} {o.state !== 'accepted' && <StatusText tone="warning">{t('Not accepted', 'لم يقبل')}</StatusText>}</span> },
          { label: t('Reviewer', 'المراجع'), value: a.reviewerId ? n.person(a.reviewerId) : null },
          { label: t('Deputy', 'النائب'), value: a.deputyId ? n.person(a.deputyId) : null },
          { label: t('Type', 'النوع'), value: w.type[a.type].name },
          { label: t('Risk', 'المخاطر'), value: w.risk[a.risk] },
          { label: t('Scopes', 'النطاقات'), value: a.tools.map((u) => cat.tools.find((x) => x.id === u.toolId)?.key).join(', ') || null },
          { label: t('Knowledge', 'المعرفة'), value: a.libraries.map((l) => bi(cat.libraries.find((x) => x.id === l)?.name ?? { en: l, ar: l })).join(t(', ', '، ')) || null },
          { label: t('Model route', 'مسار النموذج'), value: a.modelMode === 'default' ? t('Organisation default: Claude Sonnet 5 via Finance KSA, Riyadh', 'الافتراضي للمنظمة: Claude Sonnet 5 عبر المالية السعودية، الرياض') : Object.values(a.stepModels).map((m) => cat.models.find((x) => x.id === m)?.name).join(', ') },
          { label: t('Version', 'الإصدار'), value: a.liveVersion ? t(`${a.liveVersion} live, ${a.draftVersion} draft`, `${a.liveVersion} منشور، ${a.draftVersion} مسودة`) : t(`${a.draftVersion} draft`, `${a.draftVersion} مسودة`), numeric: true },
          { label: t('Status', 'الحالة'), value: <StatusText tone={w.status[a.status][1]}>{w.status[a.status][0]}</StatusText> },
        ]} />
      </Sheet>
    </>
  );
}

// ---------- B4 behaviour ----------
const SECRET = /(sk-[a-z0-9]{8,}|AKIA[0-9A-Z]{12,}|password\s*[:=]|bearer\s+[a-z0-9._-]{12,}|client_secret)/i;

export function BehaviourPart() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const field = useBiField();
  const { a, set, cat, canEdit, openPreview } = useDraft();
  const [instr, setInstr] = useState(a.instructions[lang]);
  const secret = SECRET.test(instr);
  const ctx = contextUse(a, cat);
  const pct = Math.round((ctx.used / ctx.limit) * 100);
  const renamed = a.inputs.filter((i) => i.liveName && i.liveName !== i.name);
  const setInput = (i: number, p: Partial<BuildAgent['inputs'][number]>) => set({ inputs: a.inputs.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  return (
    <>
      <PartHeader title={t('Behaviour', 'السلوك')} actions={<Button variant="secondary" onClick={openPreview}>{t('Preview in Arabic and English', 'معاينة بالعربية والإنجليزية')}</Button>} />
      <PartIssues section="behaviour" />
      <Field label={t('Role', 'الدور')} locale={lang} disabled={!canEdit}><Input {...field('role')} dir="auto" disabled={!canEdit} /></Field>
      <Field label={t('Goal', 'الهدف')} locale={lang} disabled={!canEdit}><Textarea {...field('goal')} dir="auto" autoGrow disabled={!canEdit} /></Field>
      <Field label={t('Instructions', 'التعليمات')} locale={lang} disabled={!canEdit}
        error={secret ? t('This looks like a password or key. Remove it; connections hold credentials.', 'يبدو أن هذا كلمة مرور أو مفتاح. احذفه، فالاتصالات تحفظ بيانات الاعتماد.') : undefined}
        hint={t('Arabic or English. One rule per line.', 'بالعربية أو الإنجليزية، قاعدة في كل سطر.')}>
        <Textarea value={instr} dir="auto" autoGrow rows={6} disabled={!canEdit}
          onChange={(e) => { setInstr(e.target.value); if (!SECRET.test(e.target.value)) set({ instructions: { ...a.instructions, [lang]: e.target.value } }); }} />
      </Field>
      <div className="flex flex-wrap items-center gap-s3">
        <ContextMeter used={ctx.used} limit={ctx.limit} locale={lang} breakdown={[
          { label: t('Instructions and rules', 'التعليمات والقواعد'), tokens: ctx.parts.instr }, { label: t('Files', 'الملفات'), tokens: ctx.parts.uploads }, { label: t('Tools', 'الأدوات'), tokens: ctx.parts.tools },
        ]} />
        <span className="text-caption text-fg-tertiary tabular-nums">{t(`${ctx.used.toLocaleString('en')} of ${ctx.limit.toLocaleString('en')} tokens on ${ctx.model.name}`, `${ctx.used.toLocaleString('en')} من ${ctx.limit.toLocaleString('en')} رمز على ${ctx.model.name}`)}</span>
      </div>
      {pct > 90 && <InlineAlert tone="warning" locale={lang} message={t(`Instructions and fixed files use ${pct}% of ${ctx.model.name}. Shorten them or move files to a library.`, `تستهلك التعليمات والملفات الثابتة ${pct}% من سعة ${ctx.model.name}. اختصرها أو انقل الملفات إلى مكتبة.`)} />}

      <div className="grid gap-s5 min-[720px]:grid-cols-3">
        <Field label={t('Reply language', 'لغة الرد')} locale={lang}>
          <Select value={a.replyLang} onChange={(e) => set({ replyLang: e.target.value as BuildAgent['replyLang'] })} width="full" disabled={!canEdit}>
            <option value="match">{t('Match the person', 'بلغة الشخص')}</option><option value="ar">{t('Arabic', 'العربية')}</option><option value="en">{t('English', 'الإنجليزية')}</option>
          </Select>
        </Field>
        <Field label={t('Tone', 'النبرة')} locale={lang}>
          <Select value={a.tone} onChange={(e) => set({ tone: e.target.value as BuildAgent['tone'] })} width="full" disabled={!canEdit}>
            <option value="formal">{t('Formal', 'رسمية')}</option><option value="plain">{t('Plain', 'مباشرة')}</option><option value="friendly">{t('Friendly', 'ودية')}</option>
          </Select>
        </Field>
        <Field label={t('Output', 'المخرَج')} locale={lang}>
          <Select value={a.output} onChange={(e) => set({ output: e.target.value as BuildAgent['output'] })} width="full" disabled={!canEdit}>
            <option value="text">{t('Text', 'نص')}</option><option value="table">{t('Table', 'جدول')}</option><option value="template">{t('Document template', 'قالب مستند')}</option><option value="fields">{t('Structured fields', 'حقول منظّمة')}</option>
          </Select>
        </Field>
      </div>

      <Section title={t('Limits', 'الحدود')} id="limits">
        <Field label={t('Never do', 'لا يفعل أبدًا')} locale={lang} hint={t('One rule per line', 'قاعدة في كل سطر')}>
          <Textarea {...field('never')} dir="auto" autoGrow disabled={!canEdit} />
        </Field>
        <div className="flex flex-col gap-s3">
          <span className="text-label text-fg-secondary">{t('Hand these topics to a team', 'إحالة هذه الموضوعات إلى فريق')}</span>
          {a.handoffs.map((h, i) => (
            <div key={i} className="flex flex-wrap items-end gap-s3">
              <Input aria-label={t('Topic', 'الموضوع')} value={h.topic[lang]} dir="auto" wrapperClassName="min-w-0 flex-1" disabled={!canEdit}
                onChange={(e) => set({ handoffs: a.handoffs.map((x, k) => (k === i ? { ...x, topic: { ...x.topic, [lang]: e.target.value } } : x)) })} />
              <Select aria-label={t('Team', 'الفريق')} value={h.teamId} disabled={!canEdit} onChange={(e) => set({ handoffs: a.handoffs.map((x, k) => (k === i ? { ...x, teamId: e.target.value } : x)) })}>
                {TEAMS.map((x) => <option key={x.id} value={x.id}>{bi(x.name)}</option>)}
              </Select>
              {canEdit && <IconButton icon={Trash2} size="sm" label={t(`Remove ${bi(h.topic)}`, `إزالة ${bi(h.topic)}`)} onClick={() => set({ handoffs: a.handoffs.filter((_, k) => k !== i) })} />}
            </div>
          ))}
          {canEdit && <div><TextButton onClick={() => set({ handoffs: [...a.handoffs, { topic: { en: '', ar: '' }, teamId: a.teamId }] })}>{t('Add topic', 'إضافة موضوع')}</TextButton></div>}
        </div>
        <Field as="group" label={t('When unsure', 'عند عدم التأكد')} locale={lang}>
          <Radio value={a.clarify} onValueChange={(v) => set({ clarify: v as BuildAgent['clarify'] })} disabled={!canEdit} options={[
            { value: 'unsure', label: t('Ask when unsure', 'يسأل عند عدم التأكد') }, { value: 'missing', label: t('Ask only for missing inputs', 'يسأل فقط عن المدخلات الناقصة') },
          ]} />
        </Field>
      </Section>

      <Section title={t('Inputs', 'المدخلات')} id="inputs" count={a.inputs.length}
        actions={canEdit && <TextButton onClick={() => set({ inputs: [...a.inputs, { name: '', type: 'text', required: false }] })}>{t('Add input', 'إضافة مدخل')}</TextButton>}>
        {renamed.length > 0 && <InlineAlert tone="warning" locale={lang} message={(() => {
          const from = <bdi dir="ltr" className="font-mono">{renamed[0].liveName}</bdi>;
          const to = <bdi dir="ltr" className="font-mono">{renamed[0].name}</bdi>;
          return lang === 'ar'
            ? <>تغيير اسم {from} إلى {to} يعطّل مشغّل حدث فواتير SAP ووكيل الشراء إلى السداد. حدّثهما قبل النشر.</>
            : <>Renaming {from} to {to} breaks the SAP invoice event trigger and Procure to pay. Update them before publishing.</>;
        })()} />}
        <ul className="m-0 flex list-none flex-col gap-s3 p-0" aria-label={t('Inputs', 'المدخلات')}>
          {a.inputs.map((x, i) => (
            <li key={i} className="flex flex-wrap items-center gap-s3">
              <Input aria-label={t('Input name', 'اسم المدخل')} value={x.name} mono dir="ltr" wrapperClassName="min-w-0 flex-1" disabled={!canEdit} onChange={(e) => setInput(i, { name: e.target.value })} />
              <Select aria-label={t('Type', 'النوع')} value={x.type} disabled={!canEdit} onChange={(e) => setInput(i, { type: e.target.value as BuildAgent['inputs'][number]['type'] })}>
                <option value="text">{t('Text', 'نص')}</option><option value="number">{t('Number', 'رقم')}</option><option value="date">{t('Date', 'تاريخ')}</option><option value="file">{t('File', 'ملف')}</option><option value="record">{t('Record', 'سجل')}</option>
              </Select>
              <Checkbox label={t('Required', 'إلزامي')} checked={x.required} disabled={!canEdit} onCheckedChange={(c) => setInput(i, { required: !!c })} />
            </li>
          ))}
        </ul>
      </Section>

      {a.type === 'assistant' && (
        <Section title={t('Conversation', 'المحادثة')} id="conv">
          {a.starters.map((s, i) => (
            <Field key={i} label={t(`Starter ${i + 1}`, `بداية ${i + 1}`)} locale={lang} optional>
              <Input value={s[lang]} dir="auto" disabled={!canEdit} onChange={(e) => set({ starters: a.starters.map((x, k) => (k === i ? { ...x, [lang]: e.target.value } : x)) })} />
            </Field>
          ))}
          {canEdit && a.starters.length < 4 && <div><TextButton onClick={() => set({ starters: [...a.starters, { en: '', ar: '' }] })}>{t('Add starter', 'إضافة بداية')}</TextButton></div>}
          <Field label={t('Input placeholder', 'النص الإرشادي في الحقل')} locale={lang} optional><Input {...field('placeholder')} dir="auto" disabled={!canEdit} /></Field>
        </Section>
      )}
    </>
  );
}
