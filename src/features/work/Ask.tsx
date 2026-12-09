import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  AgentPlan, AgentQuestion, Attachment, Avatar, Button, Checkbox, Dialog, Divider, Field, InlineAlert, Input, ListRow, Message, Money, PageHeader,
  PromptInput, Reasoning, Sheet, StatusText, TextButton, useToast, type AgentQuestionAnswer,
} from '@auton/ui';
import { agent as agentById } from '../../api/fixtures/agents';
import { useApi, Async } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import { buildBrief, getAskAgent, listAskAgents, startRun } from './api';
import { BRIEF } from './fixtures';
import { Page, useMe, useNames } from './shared';
import type { AskAgent, Brief } from './types';

/** M5: the agents this person may brief. */
export function AskScreen() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const names = useNames();
  const q = useApi(['ask-agents'], listAskAgents);
  return (
    <Page title={t('Ask', 'اطلب')} width="reading">
      <PageHeader title={t('Ask an agent', 'اطلب من وكيل')} description={t('Agents work with your access. You approve what they change.', 'يعمل الوكلاء بصلاحياتك، وتعتمد أنت ما يغيّرونه.')} />
      <div className="mt-s6">
        <Async q={q} what={{ en: 'agents', ar: 'الوكلاء' }} isEmpty={(d) => d.length === 0}
          empty={{ kind: 'first-use', title: t('No agents shared with you yet', 'لا وكلاء متاحون لك بعد'), description: t('Ask your team admin to share one.', 'اطلب من مسؤول فريقك مشاركة وكيل معك.') }}>
          {(list) => (
            <ul className="m-0 flex list-none flex-col gap-s1 p-0">
              {list.map((a) => {
                const ag = agentById(a.agentId);
                if (!ag) return null;
                const trailing = a.access === 'paused' ? <StatusText tone="warning">{t('Paused by its owner', 'أوقفه مالكه مؤقتًا')}</StatusText>
                  : a.access === 'not-shared' ? <StatusText tone="muted">{t('Not shared with you', 'غير متاح لك')}</StatusText>
                    : a.access === 'archived' ? <StatusText tone="muted">{t('Archived', 'مؤرشف')}</StatusText> : undefined;
                return (
                  <ListRow
                    key={a.agentId} locale={lang}
                    leading={<Avatar kind="agent" agentId={ag.id} name={bi(ag.name)} decorative />}
                    title={bi(ag.name)}
                    meta={[bi(ag.purpose), t(`Owner ${names.person(ag.ownerId)}`, `المالك ${names.person(ag.ownerId)}`)]}
                    trailing={trailing}
                    href={a.access === 'not-shared' ? undefined : `/ask/${a.agentId}`}
                    actions={a.access === 'not-shared' ? <TextButton tone="muted">{t('Request access', 'طلب الوصول')}</TextButton> : undefined}
                  />
                );
              })}
            </ul>
          )}
        </Async>
      </div>
    </Page>
  );
}

type Att = { id: string; name: string; meta: string; state: 'ready' | 'refused' | 'checking'; reason?: Bi };
const START_ATT: Att[] = [
  { id: 'f1', name: 'PO-8812.pdf', meta: 'PDF · 1.2 MB', state: 'ready' },
  { id: 'f2', name: 'gulf-steel-statement-nov.xlsx', meta: 'XLSX · 84 KB', state: 'ready' },
  { id: 'f3', name: 'supplier-id-scan.jpg', meta: 'JPG · 2.1 MB', state: 'refused', reason: { en: 'Blocked by a guardrail: contains a national ID', ar: 'حجبته الضوابط: يحتوي رقم هوية وطنية' } },
];

/** M5: brief an agent, read its restated brief and plan, then start. */
export function AskAgentScreen() {
  const { agentId = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const names = useNames();
  const q = useApi(['ask-agent', agentId], () => getAskAgent(agentId));
  const ag = agentById(agentId);
  const name = ag ? bi(ag.name) : t('Agent', 'وكيل');
  return (
    <Page title={name} breadcrumbs={[{ label: t('Ask', 'اطلب'), href: '/ask' }, { label: name }]} width="reading">
      <Async q={q} what={{ en: 'this agent', ar: 'هذا الوكيل' }}>
        {(a) => <Composer a={a} name={name} owner={names.person(ag?.ownerId)} />}
      </Async>
    </Page>
  );
}

function Composer({ a, name, owner }: { a: AskAgent; name: string; owner: string }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const nav = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const step = params.get('step') === 'brief' ? 'brief' : 'compose';
  const paused = a.access === 'paused' || a.access === 'archived';
  const [text, setText] = useState(paused ? t('Check the documents for Al Faisaliah Supplies and prepare the vendor record.', 'تحقق من مستندات مؤسسة الفيصلية للتوريدات وجهّز سجل المورد.') : t('Which Gulf Steel invoices from November do not match their orders? Draft credit notes for the late deliveries.', 'ما فواتير شركة الخليج للحديد لشهر نوفمبر التي لا تطابق أوامر الشراء؟ أعدّ إشعارات دائنة للتسليمات المتأخرة.'));
  const [atts, setAtts] = useState<Att[]>(START_ATT);
  const [libs, setLibs] = useState<string[]>(a.libraries.filter((l) => !l.noAccess).slice(0, 2).map((l) => l.id));
  const [reach, setReach] = useState(false);
  const [brief, setBrief] = useState<Brief | null>(step === 'brief' ? structuredClone(BRIEF) : null);
  const [building, setBuilding] = useState(false);

  const goBrief = async () => {
    setBuilding(true);
    const b = await buildBrief(a.agentId, text);
    setBrief(b);
    setBuilding(false);
    const p = new URLSearchParams(params); p.set('step', 'brief'); setParams(p);
  };

  return (
    <div className="flex flex-col gap-s6">
      <header className="flex flex-col gap-s3">
        <div className="flex items-center gap-s3">
          <Avatar kind="agent" size="lg" agentId={a.agentId} name={name} decorative />
          <div className="flex min-w-0 flex-col">
            <h1 className="m-0 font-display text-title-3 text-fg-primary">{name}</h1>
            <span className="text-body-sm text-fg-secondary">{t(`Owner ${owner}`, `المالك ${owner}`)}</span>
          </div>
        </div>
        <p className="m-0 flex flex-wrap items-center gap-s3 text-body-sm text-fg-secondary">
          {t('Runs with your access', 'يعمل بصلاحياتك')}
          <TextButton tone="muted" onClick={() => setReach(true)}>{t('What it can reach', 'ما يمكنه الوصول إليه')}</TextButton>
        </p>
      </header>

      {paused && (
        <InlineAlert tone="warning" message={t(`${name} is paused by its owner. Your request is saved as a draft.`, `أوقف المالك ${name} مؤقتًا، وحُفظ طلبك مسودة.`)} locale={lang} />
      )}

      {step === 'compose' || !brief ? (
        <div className="flex flex-col gap-s5">
          <PromptInput
            to={name} value={text} onValueChange={setText} placeholder={bi(a.placeholder)} locale={lang}
            disabled={paused}
            blockedReason={building ? t('Reading your request', 'جارٍ قراءة طلبك') : undefined}
            onAttach={(files) => setAtts((x) => [...x, ...files.map((f, i) => {
              const bad = !/\.(pdf|xlsx|csv|docx|png|jpg)$/i.test(f.name);
              return { id: `u${Date.now()}${i}`, name: f.name, meta: `${Math.max(1, Math.round(f.size / 1024))} KB`, state: bad ? 'refused' as const : 'ready' as const, reason: bad ? { en: 'Type not supported', ar: 'نوع الملف غير مدعوم' } : undefined };
            })])}
            attachments={atts.length ? (
              <div className="flex flex-col gap-s1">
                {atts.map((f) => (
                  <Attachment key={f.id} name={f.name} meta={f.meta} state={f.state} reason={f.reason ? `${bi(f.reason)}. ${t('Continuing without it.', 'سنكمل دونه.')}` : undefined} locale={lang}
                    onRemove={() => setAtts((x) => x.filter((y) => y.id !== f.id))} />
                ))}
              </div>
            ) : undefined}
            onSend={() => { void goBrief(); }}
          />
          {a.libraries.length > 0 && (
            <Field as="group" label={t('Libraries it may use', 'المكتبات المسموح بها')} locale={lang}>
              <div className="flex flex-col gap-s2">
                {a.libraries.map((l) => (
                  <Checkbox
                    key={l.id} label={bi(l.name)} disabled={l.noAccess || paused}
                    hint={l.noAccess ? t('Not available to you', 'غير متاحة لك') : l.stale ? bi(l.stale) : undefined}
                    checked={libs.includes(l.id)} onCheckedChange={(c) => setLibs((x) => (c ? [...x, l.id] : x.filter((y) => y !== l.id)))}
                  />
                ))}
              </div>
            </Field>
          )}
          {paused && <div><Button variant="secondary" onClick={() => nav('/ask')}>{t('Choose another agent', 'اختر وكيلًا آخر')}</Button></div>}
        </div>
      ) : (
        <BriefView a={a} name={name} text={text} brief={brief} setBrief={setBrief} libsCount={libs.length}
          onEdit={() => { const p = new URLSearchParams(params); p.delete('step'); p.delete('over'); setParams(p); }}
          onCancel={() => nav('/ask')}
          onStart={async () => {
            const r = await startRun(a.agentId, me, text.slice(0, 60));
            toast.show({ tone: 'success', message: t('Run started.', 'بدأ التشغيل.') });
            nav(`/work/${r.id}`);
          }}
          over={params.get('over') === '1'}
        />
      )}

      <Sheet open={reach} onOpenChange={setReach} title={t('What it can reach', 'ما يمكنه الوصول إليه')} meta={t('With your access', 'بصلاحياتك')} locale={lang}>
        <ul className="m-0 flex list-none flex-col p-0">
          {a.libraries.map((l) => <ListRow key={l.id} density="compact" title={bi(l.name)} meta={[l.noAccess ? t('Not available to you', 'غير متاحة لك') : t('Read', 'قراءة')]} locale={lang} />)}
          <ListRow density="compact" title="SAP S/4HANA" meta={[t('Read invoices and orders. Writes need your approval.', 'قراءة الفواتير والطلبات، والكتابة تحتاج اعتمادك.')]} locale={lang} />
        </ul>
      </Sheet>
    </div>
  );
}

function BriefView({ a, name, text, brief, setBrief, libsCount, onEdit, onCancel, onStart, over }: {
  a: AskAgent; name: string; text: string; brief: Brief; setBrief: (b: Brief) => void; libsCount: number; onEdit: () => void; onCancel: () => void; onStart: () => Promise<void>; over: boolean;
}) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [answer, setAnswer] = useState<AgentQuestionAnswer | null>(null);
  const [similar, setSimilar] = useState(false);
  const [starting, setStarting] = useState(false);
  const remaining = over ? 4.5 : brief.remainingCap;
  const tooMuch = brief.budget.max > remaining;
  void libsCount;

  const rows: { key: keyof Brief; label: string; value?: Bi }[] = [
    { key: 'goal', label: t('Goal', 'الهدف'), value: brief.goal },
    { key: 'output', label: t('Output', 'الناتج'), value: brief.output },
    { key: 'sources', label: t('Sources', 'المصادر'), value: brief.sources },
    { key: 'limits', label: t('Limits', 'الحدود'), value: brief.limits },
  ];
  const deadline = answer ? answer.label : brief.deadline ? bi(brief.deadline) : null;

  const start = async () => { setStarting(true); await onStart(); setStarting(false); };

  return (
    <div className="flex flex-col gap-s6">
      <Message author={{ kind: 'person', name: t('You', 'أنت'), you: true }} locale={lang}><p className="m-0" dir="auto">{text}</p></Message>
      <Reasoning status="done" duration={4} summary={t('Read your request, checked 2 libraries and the SAP scope you hold.', 'قرأ طلبك، وراجع مكتبتين ونطاق SAP المتاح لك.')} locale={lang} />

      <section aria-labelledby="brief-h" className="flex flex-col gap-s3">
        <h2 id="brief-h" className="m-0 font-display text-heading text-fg-primary">{t(`${name} restated your request`, `أعاد ${name} صياغة طلبك`)}</h2>
        <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-s5 gap-y-s3 text-body-sm max-[719px]:grid-cols-1 max-[719px]:gap-y-s1">
          {rows.map((r) => (
            <div key={r.key} className="contents">
              <dt className="text-fg-tertiary max-[719px]:mt-s3">{r.label}</dt>
              <dd className="m-0 flex flex-wrap items-baseline gap-s3">
                {editing === r.key ? (
                  <form className="flex w-full flex-wrap items-end gap-s3" onSubmit={(e) => { e.preventDefault(); setBrief({ ...brief, [r.key]: { en: draft, ar: draft } }); setEditing(null); }}>
                    <Input aria-label={r.label} autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} wrapperClassName="flex-1 min-w-[200px]" />
                    <Button type="submit" size="sm">{t('Save', 'حفظ')}</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>{t('Cancel', 'إلغاء')}</Button>
                  </form>
                ) : (
                  <>
                    <span dir="auto">{r.value ? bi(r.value) : ''}</span>
                    {r.key === 'sources' && a.libraries.some((l) => l.stale) && <StatusText tone="warning">{t('Vendor contracts synced 3 days ago', 'آخر مزامنة لعقود الموردين قبل 3 أيام')}</StatusText>}
                    <TextButton tone="muted" onClick={() => { setDraft(r.value ? bi(r.value) : ''); setEditing(r.key); }} aria-label={t(`Edit ${r.label}`, `تعديل ${r.label}`)}>{t('Edit', 'تعديل')}</TextButton>
                  </>
                )}
              </dd>
            </div>
          ))}
          <dt className="text-fg-tertiary max-[719px]:mt-s3">{t('Budget', 'الميزانية')}</dt>
          <dd className="m-0 tabular-nums"><Money amount={brief.budget.min} estimate locale={lang} /> {t('to', 'إلى')} <Money amount={brief.budget.max} locale={lang} /></dd>
          <dt className="text-fg-tertiary max-[719px]:mt-s3">{t('Deadline', 'الموعد النهائي')}</dt>
          <dd className="m-0">{deadline ?? <StatusText tone="warning">{t('Missing', 'غير محدد')}</StatusText>}</dd>
        </dl>
        {!deadline && (
          <AgentQuestion className="mt-s3"
            question={t('When do you need it?', 'متى تحتاجه؟')}
            options={[{ value: 'today', label: t('Today 17:00 Riyadh', 'اليوم 17:00 بتوقيت الرياض') }, { value: 'tomorrow', label: t('Tomorrow 12:00 Riyadh', 'غدًا 12:00 بتوقيت الرياض') }, { value: 'week', label: t('Thursday 17:00 Riyadh', 'الخميس 17:00 بتوقيت الرياض') }]}
            onSubmit={setAnswer} locale={lang}
          />
        )}
      </section>

      <Divider spacing="none" />
      <AgentPlan static steps={brief.plan.map((p) => ({ id: p.id, title: bi(p.title), status: 'pending' as const, detail: p.asks ? t('Asks you', 'يطلب موافقتك') : undefined }))} locale={lang} />

      <p className="m-0 text-body-sm text-fg-secondary">
        {t('Estimated', 'التقدير')} <Money amount={brief.budget.min} locale={lang} /> {t('to', 'إلى')} <Money amount={brief.budget.max} locale={lang} />, {t(`about ${brief.estimateMinutes} min`, `نحو ${brief.estimateMinutes} دقائق`)}
      </p>
      {tooMuch && (
        <InlineAlert tone="warning" locale={lang}
          message={<>{t('Above your cap.', 'أعلى من سقفك.')} {t('You have', 'المتبقي لك')} <Money amount={remaining} locale={lang} /> {t('left this month.', 'هذا الشهر.')}</>}
          action={{ label: t('Narrow the request', 'تضييق الطلب'), onSelect: onEdit }} />
      )}

      <div className="flex flex-wrap items-center gap-s3 max-[719px]:sticky max-[719px]:bottom-0 max-[719px]:glass max-[719px]:border-t max-[719px]:border-default max-[719px]:py-s3">
        <Button variant="primary" disabled={tooMuch || !deadline} loading={starting} onClick={() => (brief.similarRunId ? setSimilar(true) : void start())} className="max-[719px]:w-full">{t('Start', 'ابدأ')}</Button>
        <Button variant="secondary" onClick={onEdit}>{t('Edit request', 'تعديل الطلب')}</Button>
        <Button variant="ghost" onClick={onCancel}>{t('Cancel', 'إلغاء')}</Button>
        {!deadline && !tooMuch && <span className="text-caption text-fg-secondary">{t('Answer the deadline question to start.', 'أجب عن سؤال الموعد للبدء.')}</span>}
      </div>

      <Dialog
        open={similar} onOpenChange={setSimilar} locale={lang}
        title={t('You have a similar run in progress', 'لديك تشغيل مشابه قيد التنفيذ')}
        description={t('Match December invoices for Gulf Steel started 24 min ago.', 'بدأت مطابقة فواتير ديسمبر لشركة الخليج للحديد قبل 24 دقيقة.')}
        footer={<>
          <Button variant="secondary" onClick={() => nav(`/work/${brief.similarRunId}`)}>{t('Open that run', 'فتح ذلك التشغيل')}</Button>
          <Button variant="ghost" onClick={() => { setSimilar(false); void start(); }}>{t('Start anyway', 'البدء على أي حال')}</Button>
        </>}
      />
    </div>
  );
}
