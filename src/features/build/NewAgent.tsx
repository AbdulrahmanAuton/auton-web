import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  AgentPlan, Button, Field, InlineAlert, Input, ListRow, Popover, ProgressBar, Questionnaire, Radio, StatusText, Textarea, TextButton,
  type QuestionnaireQuestion,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useBi, useLang, useT } from '../../lib/i18n';
import { Async, useApi } from '../../lib/query';
import { createDraft, draftBrief, getCatalog, listBlueprints, listMine } from './api';
import { BUILD } from './fixtures';
import type { AgentType, Blueprint, Brief } from './types';
import { Assistant, useAct, useNames, useWords } from './ui';

type Way = 'describe' | 'blueprint' | 'blank' | 'duplicate';

/** Start an agent (B1, B2): describe it and let the assistant draft it, a blueprint, blank, or a copy. */
export function NewAgentPage() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const way = params.get('way') as Way | null;
  const go = (p: Record<string, string | null>) => setParams((x) => { Object.entries(p).forEach(([k, v]) => (v == null ? x.delete(k) : x.set(k, v))); return x; });
  const title = t('New agent', 'وكيل جديد');
  return (
    <Shell title={title} width="reading" breadcrumbs={[{ label: t('Build', 'البناء'), href: '/build' }, { label: title }]}>
      <div className="flex flex-col gap-s6">
        <h1 className="m-0 text-title-1 text-fg-primary">{title}</h1>
        {!way && <Start onPick={(w) => go({ way: w })} />}
        {way === 'describe' && <Describe />}
        {way === 'blueprint' && <FromBlueprint />}
        {way === 'blank' && <Blank />}
        {way === 'duplicate' && <Duplicate />}
      </div>
    </Shell>
  );
}

function Start({ onPick }: { onPick: (w: Way) => void }) {
  const t = useT();
  const lang = useLang();
  const [w, setW] = useState<Way>('describe');
  return (
    <>
      <Field as="group" label={t('How do you want to start?', 'كيف تريد أن تبدأ؟')} locale={lang}>
        <Radio value={w} onValueChange={(v) => setW(v as Way)} options={[
          { value: 'describe', label: t('Describe it', 'صِفه'), hint: t('The builder assistant drafts it for you to review', 'يعدّه مساعد البناء لتراجعه') },
          { value: 'blueprint', label: t('From a blueprint', 'من مخطط جاهز') },
          { value: 'blank', label: t('Blank', 'فارغ') },
        ]} />
      </Field>
      <div><Button variant="primary" onClick={() => onPick(w)}>{t('Continue', 'متابعة')}</Button></div>
    </>
  );
}

// ---------- B1.1 to B1.4, B1.9, B1.10 ----------
function Describe() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const step = params.get('step') ?? 'describe';
  const setStep = (s: string) => setParams((x) => { x.set('step', s); return x; });
  const cat = useApi(['build', 'catalog'], getCatalog);
  const [text, setText] = useState(() => (step === 'describe' ? '' : 'Check supplier contracts against our legal playbook before signing. Flag clauses that differ and suggest wording.'));
  const [brief, setBrief] = useState<Brief | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [sug, setSug] = useState<Record<string, 'open' | 'accepted' | 'dismissed'>>({ s1: 'open', s2: 'open', s3: 'open', s4: 'open' });

  const ask = async () => {
    setBusy(true); setErr(null);
    try { setBrief(await draftBrief(text)); setStep('brief'); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const b = brief ?? (step !== 'describe' ? {
    objective: { en: 'Check supplier contracts against the legal playbook before signing', ar: 'مراجعة عقود الموردين مقابل دليل الشؤون القانونية قبل التوقيع' },
    output: { en: 'A table of clauses that differ, each with the playbook rule and a suggested wording', ar: 'جدول بالبنود المختلفة، لكل بند قاعدة الدليل وصياغة مقترحة' },
    tools: { en: 'Read documents (SharePoint), Legal playbook, Supplier contracts', ar: 'قراءة المستندات (SharePoint)، دليل الشؤون القانونية، عقود الموردين' },
    limits: { en: 'Never sends anything to the supplier. Never edits the contract.', ar: 'لا يرسل شيئًا إلى المورد، ولا يعدّل العقد.' },
    owner: 'p_lama', budget: null, deputy: null, done: { en: 'Every differing clause quoted with its playbook rule', ar: 'اقتباس كل بند مختلف مع قاعدة الدليل الخاصة به' },
  } as Brief : null);
  const build = () => {
    setStep('drafting'); setPct(0);
    const iv = window.setInterval(() => setPct((p) => {
      if (p >= 100) { window.clearInterval(iv); setStep('review'); return 100; }
      return p + 20;
    }), 350);
  };
  const create = () => createDraft({ name: { en: 'Contract reviewer', ar: 'مراجع العقود' }, type: 'assistant', way: 'describe', brief: b! }).then((a) => nav(`/build/agents/${a.id}/behaviour`));

  const gaps: QuestionnaireQuestion[] = [
    { name: 'budget', kind: 'single', prompt: t('Monthly budget', 'الميزانية الشهرية'), choices: [{ value: '500', label: t('SAR 500', '500 ر.س') }, { value: '1500', label: t('SAR 1,500', '1,500 ر.س') }], other: { label: t('Another amount', 'مبلغ آخر'), placeholder: t('Amount in SAR', 'المبلغ بالريال') } },
    { name: 'deputy', kind: 'single', prompt: t('Who covers when the owner is away?', 'من ينوب عن المالك في غيابه؟'), choices: [{ value: 'p_omar', label: n.person('p_omar') }, { value: 'p_hind', label: n.person('p_hind') }] },
  ];
  const rows: [string, string][] = b ? [
    [t('Objective', 'الهدف'), bi(b.objective)], [t('Output', 'المخرج'), bi(b.output)], [t('Tools and sources', 'الأدوات والمصادر'), bi(b.tools)],
    [t('Limits', 'الحدود'), bi(b.limits)], [t('Owner', 'المالك'), n.person(b.owner)], [t('Done when', 'يكتمل عندما'), bi(b.done)],
  ] : [];

  if (step === 'describe') return (
    <div className="flex flex-col gap-s5">
      {err && <InlineAlert tone="danger" locale={lang} focusOnMount message={err} action={{ label: t('Try again', 'إعادة المحاولة'), onSelect: ask }} />}
      {err && <TextButton onClick={() => nav('/build/agents/new?way=blank')}>{t('Continue by hand', 'المتابعة يدويًا')}</TextButton>}
      <Field label={t('What should it do?', 'ماذا يجب أن يفعل؟')} locale={lang}>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} autoGrow dir="auto"
          placeholder={t('Example: Check supplier contracts against our playbook before signing', 'مثال: راجع عقود الموردين مقابل دليلنا قبل التوقيع')} />
      </Field>
      <div className="flex flex-wrap items-center gap-s4">
        <Button variant="primary" loading={busy} disabled={text.trim().length < 12} onClick={ask}>{t('Draft a brief', 'إعداد ملخص')}</Button>
        <Popover title={t('Open to you', 'المتاح لك')} trigger={<TextButton tone="muted">{t('What can I use?', 'ما الذي يمكنني استخدامه؟')}</TextButton>}>
          {cat.data && (
            <ul className="m-0 flex list-none flex-col gap-s2 p-0 text-body-sm">
              {cat.data.tools.filter((x) => x.inScope && !x.change).map((x) => <li key={x.id}>{bi(x.name)}</li>)}
              {cat.data.libraries.filter((l) => l.inScope && !l.state).map((l) => <li key={l.id}>{bi(l.name)}</li>)}
            </ul>
          )}
        </Popover>
      </div>
    </div>
  );

  if (step === 'brief' && b) return (
    <div className="flex flex-col gap-s6">
      <div className="flex items-center gap-s2"><Assistant /><span className="text-label">{t('Brief from the builder assistant', 'ملخص من مساعد البناء')}</span></div>
      <dl className="m-0 grid grid-cols-1 gap-x-s5 gap-y-s3 min-[720px]:grid-cols-[180px_1fr]">
        {rows.map(([k, v]) => (<div key={k} className="contents"><dt className="text-body-sm text-fg-secondary">{k}</dt><dd className="m-0 text-body" dir="auto">{v}</dd></div>))}
      </dl>
      <Questionnaire questions={gaps} context={t('Two things the brief is missing', 'أمران ناقصان في الملخص')} onSubmit={() => setStep('plan')} onCancel={() => setStep('describe')} locale={lang} />
    </div>
  );

  if (step === 'plan') return (
    <div className="flex flex-col gap-s5">
      <AgentPlan static locale={lang} title={t('Build plan', 'خطة البناء')} steps={[
        { id: '1', title: t('Type: assistant', 'النوع: مساعد'), status: 'pending', detail: t('People ask it questions about a contract', 'يسأله الأشخاص عن العقود') },
        { id: '2', title: t('Instructions and limits from the brief', 'التعليمات والحدود من الملخص'), status: 'pending' },
        { id: '3', title: t('Attach Legal playbook and Supplier contracts', 'إرفاق دليل الشؤون القانونية وعقود الموردين'), status: 'pending' },
        { id: '4', title: t('Add Read documents (SharePoint)', 'إضافة قراءة المستندات (SharePoint)'), status: 'pending' },
        { id: '5', title: t('Write 12 eval cases, 6 in Arabic', 'كتابة 12 حالة اختبار، منها 6 بالعربية'), status: 'pending' },
      ]} />
      <div className="flex flex-wrap gap-s3">
        <Button variant="primary" onClick={build}>{t('Build draft', 'إعداد المسودة')}</Button>
        <Button variant="secondary" onClick={() => setStep('brief')}>{t('Edit brief', 'تعديل الملخص')}</Button>
        <Button variant="ghost" onClick={() => nav('/build')}>{t('Cancel', 'إلغاء')}</Button>
      </div>
    </div>
  );

  if (step === 'drafting') return <ProgressBar value={pct} max={100} label={t('Drafting the agent', 'إعداد الوكيل')} showCount />;

  const items = [
    { id: 's1', text: t('Instructions: quote the playbook rule for each clause', 'التعليمات: اقتباس قاعدة الدليل لكل بند'), ok: true },
    { id: 's2', text: t('Knowledge: Legal playbook, Supplier contracts', 'المعرفة: دليل الشؤون القانونية، عقود الموردين'), ok: true },
    { id: 's3', text: t('Tool: Read documents (SharePoint)', 'الأداة: قراءة المستندات (SharePoint)'), ok: true },
    { id: 's4', text: t('Tool: Send email (Exchange)', 'الأداة: إرسال بريد (Exchange)'), ok: false },
  ];
  return (
    <div className="flex flex-col gap-s5">
      <p className="m-0 text-body">{t('Review what the assistant drafted. Nothing applies until you accept it.', 'راجع ما أعدّه المساعد، ولا يُطبَّق شيء قبل قبولك.')}</p>
      <ul className="m-0 flex list-none flex-col p-0">
        {items.map((s) => (
          <ListRow key={s.id} locale={lang} title={s.text} meta={s.ok ? undefined : [t('Not available to you', 'غير متاحة لك')]}
            trailing={sug[s.id] === 'accepted' ? <StatusText tone="success">{t('Accepted', 'مقبول')}</StatusText> : sug[s.id] === 'dismissed' ? <StatusText tone="muted">{t('Dismissed', 'متجاهَل')}</StatusText> : undefined}
            actions={sug[s.id] === 'open' && <span className="flex gap-s3">
              {s.ok ? <TextButton onClick={() => setSug({ ...sug, [s.id]: 'accepted' })}>{t('Accept', 'قبول')}</TextButton> : <TextButton onClick={() => setSug({ ...sug, [s.id]: 'dismissed' })}>{t('Request', 'اطلبها')}</TextButton>}
              <TextButton tone="muted" onClick={() => setSug({ ...sug, [s.id]: 'dismissed' })}>{t('Dismiss', 'تجاهل')}</TextButton>
            </span>} />
        ))}
      </ul>
      <div><Button variant="primary" onClick={create}>{t('Open draft', 'فتح المسودة')}</Button></div>
    </div>
  );
}

// ---------- B1.5, B2 ----------
function FromBlueprint() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const nav = useNavigate();
  const act = useAct();
  const [params, setParams] = useSearchParams();
  const q = useApi(['build', 'blueprints'], listBlueprints);
  const [vals, setVals] = useState<Record<string, string>>({});
  return (
    <Async q={q} what={{ en: 'blueprints', ar: 'المخططات' }} isEmpty={(d) => !d.length} empty={{ kind: 'first-use', title: t('No blueprints yet', 'لا مخططات بعد') }}>
      {(list) => {
        const bp = list.find((x) => x.id === params.get('bp'));
        if (!bp) return (
          <ul className="m-0 flex list-none flex-col p-0">
            {list.map((b) => (
              <ListRow key={b.id} locale={lang} title={bi(b.name)} meta={[w.type[b.type].name, bi(b.purpose)]} disabled={b.state === 'withdrawn'}
                href={b.state === 'withdrawn' ? undefined : `?way=blueprint&bp=${b.id}`} onClick={(e) => { e.preventDefault(); if (b.state !== 'withdrawn') setParams((x) => { x.set('bp', b.id); return x; }); }}
                trailing={b.state === 'withdrawn' ? <StatusText tone="muted">{t('Withdrawn', 'مسحوب')}</StatusText> : b.state === 'partly' ? <StatusText tone="warning">{t('Partly available', 'متاح جزئيًا')}</StatusText> : undefined} />
            ))}
          </ul>
        );
        return <BlueprintForm bp={bp} vals={vals} setVals={setVals} onCreate={() => act(() => createDraft({ name: bp.name, type: bp.type, way: 'blueprint' }), null).then((a) => a && nav(`/build/agents/${a.id}/identity`))} />;
      }}
    </Async>
  );
}

function BlueprintForm({ bp, vals, setVals, onCreate }: { bp: Blueprint; vals: Record<string, string>; setVals: (v: Record<string, string>) => void; onCreate: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const ready = bp.fields.every((f) => vals[f.key]?.trim());
  return (
    <div className="flex flex-col gap-s5">
      <h2 className="m-0 text-title-3">{bi(bp.name)}</h2>
      <p className="m-0 text-body-sm text-fg-secondary">{bi(bp.purpose)}</p>
      {bp.state === 'partly' && <InlineAlert tone="warning" locale={lang} message={t(`Some parts are not available to you and are left out: ${bp.missing!.map((m) => m.en).join(', ')}.`, `بعض الأجزاء غير متاحة لك وستُستبعد: ${bp.missing!.map((m) => m.ar).join('، ')}.`)} />}
      {bp.fields.map((f) => (
        <Field key={f.key} label={bi(f.label)} hint={f.hint ? bi(f.hint) : undefined} locale={lang}>
          <Input value={vals[f.key] ?? ''} dir="auto" onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
        </Field>
      ))}
      <div><Button variant="primary" disabled={!ready} onClick={onCreate}>{t('Create draft', 'إنشاء المسودة')}</Button></div>
    </div>
  );
}

function Blank() {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const nav = useNavigate();
  const act = useAct();
  const [type, setType] = useState<AgentType>('task');
  const [en, setEn] = useState('');
  const [ar, setAr] = useState('');
  const taken = BUILD.some((a) => a.name.en.toLowerCase() === en.trim().toLowerCase());
  return (
    <div className="flex flex-col gap-s5">
      <Field as="group" label={t('Type', 'النوع')} locale={lang}>
        <Radio value={type} onValueChange={(v) => setType(v as AgentType)} options={(['assistant', 'task', 'workflow'] as AgentType[]).map((k) => ({ value: k, label: w.type[k].name, hint: w.type[k].line }))} />
      </Field>
      <Field label={t('Name in English', 'الاسم بالإنجليزية')} locale={lang} error={taken ? t('An agent in your organisation already has this name.', 'يوجد وكيل في منظمتك بهذا الاسم.') : undefined}>
        <Input value={en} dir="ltr" onChange={(e) => setEn(e.target.value)} />
      </Field>
      <Field label={t('Name in Arabic', 'الاسم بالعربية')} locale={lang}><Input value={ar} dir="rtl" onChange={(e) => setAr(e.target.value)} /></Field>
      <div><Button variant="primary" disabled={!en.trim() || !ar.trim() || taken} onClick={() => act(() => createDraft({ name: { en, ar }, type, way: 'blank' }), null).then((a) => a && nav(`/build/agents/${a.id}/identity`))}>{t('Create draft', 'إنشاء المسودة')}</Button></div>
    </div>
  );
}

// ---------- B1.6, B1.11 ----------
function Duplicate() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const nav = useNavigate();
  const act = useAct();
  const [params] = useSearchParams();
  const mine = useApi(['build', 'mine'], listMine);
  const cat = useApi(['build', 'catalog'], getCatalog);
  return (
    <Async q={mine} what={{ en: 'the agent', ar: 'الوكيل' }}>
      {(list) => {
        const src = list.find((a) => a.id === params.get('from'));
        if (!src || !cat.data) return null;
        const outTools = src.tools.filter((u) => !cat.data!.tools.find((x) => x.id === u.toolId)?.inScope).map((u) => bi(cat.data!.tools.find((x) => x.id === u.toolId)!.name));
        const outLibs = src.libraries.filter((l) => { const x = cat.data!.libraries.find((y) => y.id === l); return !x?.inScope || x?.state; }).map((l) => bi(cat.data!.libraries.find((y) => y.id === l)!.name));
        return (
          <div className="flex flex-col gap-s5">
            <p className="m-0 text-body">{t(`A copy of ${bi(src.name)} as a new draft.`, `نسخة من ${bi(src.name)} كمسودة جديدة.`)}</p>
            <Field label={t('Not copied', 'لا يُنسخ')} as="group" locale={lang}>
              <ul className="m-0 flex list-disc flex-col gap-s1 ps-s5 text-body-sm">
                <li>{t('Sharing, channels and triggers', 'المشاركة والقنوات والمشغّلات')}</li>
                <li>{t('Memory and run history', 'الذاكرة وسجل التشغيل')}</li>
                {[...outTools, ...outLibs].length > 0 && <li>{t(`Outside your scope: ${[...outTools, ...outLibs].join(', ')}`, `خارج نطاقك: ${[...outTools, ...outLibs].join('، ')}`)}</li>}
              </ul>
            </Field>
            <div><Button variant="primary" onClick={() => act(() => createDraft({ name: { en: `${src.name.en} copy`, ar: `نسخة ${src.name.ar}` }, type: src.type, way: 'duplicate', from: src.id }), null).then((a) => a && nav(`/build/agents/${a.id}/identity`))}>{t('Create copy', 'إنشاء النسخة')}</Button></div>
          </div>
        );
      }}
    </Async>
  );
}
