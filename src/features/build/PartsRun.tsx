import { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  Button, CodeBlock, Dialog, Field, IdText, InlineAlert, Input, ListRow, Menu, NumberInput, Radio, RelativeTime, Select, Slider,
  StatusText, Switch, Textarea, TextButton, ToggleGroup,
} from '@auton/ui';
import { CONNECTORS } from '../../api/fixtures/org';
import { AGENTS } from '../../api/fixtures/agents';
import { useBi, useLang, useT } from '../../lib/i18n';
import { decideUserProposal, editMemory, requestIdentity } from './api';
import type { Guardrail, MemoryEntry, Trigger, TriggerKind } from './types';
import { PartHeader, PartIssues, useDraft } from './Editor';
import { Section, useAct, useNames, useWords } from './ui';

// ---------- B8 memory (D13, D37 stand-ins) ----------
export function MemoryPart() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const act = useAct();
  const { a, set, canEdit, isOwner, me } = useDraft();
  const [off, setOff] = useState(false);
  const [edit, setEdit] = useState<MemoryEntry | null>(null);
  const [del, setDel] = useState<MemoryEntry | null>(null);
  const [text, setText] = useState('');
  const mayReview = isOwner || a.builderId === me;
  return (
    <>
      <PartHeader title={t('Memory', 'الذاكرة')} />
      <PartIssues section="memory" />
      {a.memory.policyNote && <InlineAlert tone="warning" locale={lang} message={bi(a.memory.policyNote)} />}
      <Switch label={t('Remember between runs', 'التذكر بين عمليات التشغيل')} hint={t('Off unless you turn it on', 'متوقفة ما لم تفعّلها')} checked={a.memory.on} disabled={!canEdit}
        onCheckedChange={(c) => (c ? set({ memory: { ...a.memory, on: true } }) : setOff(true))} />
      {a.memory.on && (
        <div className="grid gap-s5 min-[720px]:grid-cols-[2fr_1fr]">
          <Field as="group" label={t('Remember for', 'التذكر على مستوى')} locale={lang} hint={t('Existing entries stay at their scope.', 'تبقى المدخلات الحالية على مستواها.')}>
            <Radio value={a.memory.scope} disabled={!canEdit} onValueChange={(v) => set({ memory: { ...a.memory, scope: v as 'person' | 'team' | 'agent' } })} options={[
              { value: 'person', label: t('Each person', 'كل شخص'), hint: t('Only what one person told it', 'ما قاله الشخص نفسه فقط') },
              { value: 'team', label: t('The team', 'الفريق') },
              { value: 'agent', label: t('The whole agent', 'الوكيل كله') },
            ]} />
          </Field>
          <Field label={t('Keep for', 'مدة الاحتفاظ')} locale={lang}>
            <Select value={String(a.memory.retentionDays)} width="full" disabled={!canEdit} onChange={(e) => set({ memory: { ...a.memory, retentionDays: Number(e.target.value) } })}>
              {[30, 90, 180].map((d) => <option key={d} value={d}>{t(`${d} days`, `${d} يومًا`)}</option>)}
            </Select>
          </Field>
        </div>
      )}
      <Section title={t('Entries', 'المدخلات')} id="entries" count={a.memoryEntries.length}>
        {a.memoryEntries.length === 0
          ? <p className="m-0 text-body-sm text-fg-secondary">{t('Nothing remembered yet.', 'لا شيء محفوظ بعد.')}</p>
          : (
            <ul className="m-0 flex list-none flex-col p-0">
              {a.memoryEntries.map((m) => (
                <ListRow key={m.id} locale={lang} title={<bdi dir="auto">{bi(m.text)}</bdi>}
                  meta={[m.about, <IdText key="r" value={m.runId} locale={lang} />, <RelativeTime key="t" date={m.at} locale={lang} tone="inherit" />]}
                  actions={mayReview && <span className="flex gap-s3"><TextButton onClick={() => { setText(bi(m.text)); setEdit(m); }}>{t('Edit', 'تعديل')}</TextButton><TextButton onClick={() => setDel(m)}>{t('Delete', 'حذف')}</TextButton></span>} />
              ))}
            </ul>
          )}
        <p className="m-0 text-caption text-fg-tertiary">{t('Edits and deletions are recorded without the deleted text. People see and delete what it remembers about them.', 'تُسجَّل التعديلات والحذف دون النص المحذوف، ويرى كل شخص ما يتذكره الوكيل عنه ويمكنه حذفه.')}</p>
      </Section>

      <Dialog open={off} onOpenChange={setOff} locale={lang} title={t('Turn memory off?', 'إيقاف الذاكرة؟')}
        description={t(`${a.memoryEntries.length} entries are kept read only until their ${a.memory.retentionDays} day retention ends, as your admin's policy sets.`, `تبقى ${a.memoryEntries.length} مدخلات للقراءة فقط حتى تنتهي مدة احتفاظها البالغة ${a.memory.retentionDays} يومًا، وفق سياسة المسؤول.`)}
        confirmLabel={t('Turn memory off', 'إيقاف الذاكرة')} onConfirm={() => set({ memory: { ...a.memory, on: false } })}>
        <Radio value="keep" options={[
          { value: 'keep', label: t('Keep read only until retention ends', 'إبقاؤها للقراءة فقط حتى تنتهي المدة') },
          { value: 'delete', label: t('Delete at once', 'حذفها فورًا'), hint: t('Off for finance agents by policy', 'غير متاح لوكلاء المالية وفق السياسة'), disabled: true },
        ]} />
      </Dialog>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} locale={lang} title={t('Edit entry', 'تعديل المدخلة')} confirmLabel={t('Save entry', 'حفظ المدخلة')} confirmDisabled={!text.trim()}
        onConfirm={() => act(() => editMemory(a.id, edit!.id, text), t('Entry saved.', 'حُفظت المدخلة.'))}>
        <Field label={t('What it remembers', 'ما يتذكره')} locale={lang}><Textarea value={text} onChange={(e) => setText(e.target.value)} dir="auto" autoGrow /></Field>
      </Dialog>
      <Dialog open={!!del} onOpenChange={(o) => !o && setDel(null)} tone="danger" locale={lang} title={t('Delete this entry?', 'حذف هذه المدخلة؟')}
        description={t('The agent stops using it at once. This cannot be undone.', 'يتوقف الوكيل عن استخدامها فورًا، ولا يمكن التراجع.')}
        confirmLabel={t('Delete entry', 'حذف المدخلة')} onConfirm={() => act(() => editMemory(a.id, del!.id, null), t('Entry deleted.', 'حُذفت المدخلة.'))} />
    </>
  );
}

// ---------- B9 triggers ----------
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const SAMPLE = '{\n  "event": "invoice.posted",\n  "company_code": "1000",\n  "invoice": "INV-2318",\n  "supplier": "Al Noor Trading",\n  "amount": 8950.00,\n  "currency": "SAR"\n}';

export function TriggersPart() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const n = useNames();
  const act = useAct();
  const { a, set, canEdit } = useDraft();
  const upd = (id: string, p: Partial<Trigger>) => set({ triggers: a.triggers.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  const add = (kind: TriggerKind) => set({ triggers: [...a.triggers, {
    id: `tr_${Date.now()}`, kind, on: true,
    ...(kind === 'schedule' ? { schedule: { freq: 'weekly' as const, days: ['sun', 'mon', 'tue', 'wed', 'thu'], times: ['09:00'], tz: 'Asia/Riyadh' } } : {}),
    ...(kind === 'event' ? { event: { system: 'SAP S/4HANA', event: 'Invoice posted', condition: '' }, maxPerHour: 60 } : {}),
  }] });
  const dayName = (d: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en', { weekday: 'short' }).format(new Date(2026, 10, 1 + DAYS.indexOf(d)));
  const id = a.identity;
  const needsId = a.triggers.some((x) => x.on && (x.kind === 'schedule' || x.kind === 'event'));
  const identityLine = id.state === 'granted' ? <StatusText tone="success">{t(`Runs as ${id.name}`, `يعمل بهوية ${id.name}`)}</StatusText>
    : id.state === 'ending' ? <StatusText tone="warning" detail={<RelativeTime date={id.endsAt} locale={lang} tone="inherit" tense="future" />}>{t(`${id.name} ends. Triggers pause then, never running as anyone else`, `تنتهي ${id.name}، وتتوقف المشغّلات عندها ولا تعمل بصلاحيات أحد آخر`)}</StatusText>
    : id.state === 'requested' ? <StatusText tone="neutral" detail={<RelativeTime date={id.requestedAt} locale={lang} tone="inherit" />}>{t(`Requested, waiting on ${n.person(id.approverId)}`, `مطلوبة، بانتظار ${n.person(id.approverId)}`)}</StatusText>
    : id.state === 'ended' ? <StatusText tone="danger">{t('Ended. Schedules and events are paused', 'انتهت، والجدولة والأحداث متوقفة')}</StatusText>
    : <StatusText tone="danger">{t('Needs a service identity', 'يحتاج هوية خدمة')}</StatusText>;

  return (
    <>
      <PartHeader title={t('Triggers', 'المشغّلات')} actions={canEdit && (
        <Menu align="end" trigger={<Button variant="secondary" iconStart={Plus}>{t('Add trigger', 'إضافة مشغّل')}</Button>}
          items={(['schedule', 'event', 'api', 'agent', 'channel'] as TriggerKind[]).map((k) => ({ label: w.trigger[k], onSelect: () => add(k) }))} />
      )} />
      <PartIssues section="triggers" />
      <p className="m-0 text-body-sm text-fg-secondary">{t('Background runs prepare only. Anything beyond what policy allows becomes a decision.', 'عمليات الخلفية تجهّز فقط، وما يتجاوز ما تسمح به السياسة يصبح قرارًا.')}</p>

      {needsId && (
        <Section title={t('Access for runs nobody starts', 'الصلاحيات لعمليات لا يبدؤها أحد')} id="identity">
          <div className="flex flex-wrap items-center justify-between gap-s3">
            {identityLine}
            {canEdit && (id.state === 'none' || id.state === 'ending' || id.state === 'ended') && (
              <Button variant="secondary" onClick={() => act(() => requestIdentity(a.id), t('Service identity requested.', 'طُلبت هوية الخدمة.'))}>
                {id.state === 'none' ? t('Request a service identity', 'طلب هوية خدمة') : t('Request renewal', 'طلب التجديد')}
              </Button>
            )}
          </div>
        </Section>
      )}

      {a.triggers.map((tr) => (
        <Section key={tr.id} title={w.trigger[tr.kind]} id={tr.id} level={2}
          actions={<Switch label={t('On', 'مفعّل')} checked={tr.on} disabled={!canEdit} onCheckedChange={(c) => upd(tr.id, { on: c })} />}>
          <p className="m-0 text-caption text-fg-secondary">
            {tr.kind === 'schedule' || tr.kind === 'event'
              ? (id.state === 'granted' || id.state === 'ending' ? t(`Runs with the access of ${id.name}`, `يعمل بصلاحيات ${id.name}`) : t('Needs a service identity', 'يحتاج هوية خدمة'))
              : t('Runs with the access of the person who starts it', 'يعمل بصلاحيات من يشغّله')}
          </p>
          {tr.schedule && (
            <div className="flex flex-col gap-s4">
              <div className="grid gap-s5 min-[720px]:grid-cols-3">
                <Field label={t('Repeats', 'التكرار')} locale={lang}>
                  <Select value={tr.schedule.freq} width="full" disabled={!canEdit} onChange={(e) => upd(tr.id, { schedule: { ...tr.schedule!, freq: e.target.value as 'daily' | 'weekly' | 'monthly' } })}>
                    <option value="daily">{t('Daily', 'يوميًا')}</option><option value="weekly">{t('Weekly', 'أسبوعيًا')}</option><option value="monthly">{t('Monthly', 'شهريًا')}</option>
                  </Select>
                </Field>
                <Field label={t('Times', 'الأوقات')} locale={lang} hint={t('Separate with commas', 'افصل بينها بفواصل')}>
                  <Input value={tr.schedule.times.join(', ')} dir="ltr" disabled={!canEdit} onChange={(e) => upd(tr.id, { schedule: { ...tr.schedule!, times: e.target.value.split(',').map((x) => x.trim()) } })} />
                </Field>
                <Field label={t('Time zone', 'المنطقة الزمنية')} locale={lang}>
                  <Select value={tr.schedule.tz} width="full" disabled={!canEdit} onChange={(e) => upd(tr.id, { schedule: { ...tr.schedule!, tz: e.target.value } })}>
                    <option value="Asia/Riyadh">{t('Riyadh', 'الرياض')}</option><option value="Asia/Dubai">{t('Dubai', 'دبي')}</option><option value="UTC">UTC</option>
                  </Select>
                </Field>
              </div>
              {tr.schedule.freq === 'weekly' && (
                <Field as="group" label={t('Days', 'الأيام')} locale={lang}>
                  <ToggleGroup type="multiple" label={t('Days', 'الأيام')} value={tr.schedule.days} disabled={!canEdit}
                    onValueChange={(v) => upd(tr.id, { schedule: { ...tr.schedule!, days: v } })} options={DAYS.map((d) => ({ value: d, label: dayName(d) }))} />
                </Field>
              )}
              <p className="m-0 text-caption text-fg-tertiary">{t('After an outage a missed run starts once. A run never starts while the last one is still running.', 'بعد أي انقطاع يبدأ التشغيل الفائت مرة واحدة، ولا يبدأ تشغيل قبل انتهاء السابق.')}</p>
            </div>
          )}
          {tr.event && <EventEditor tr={tr} upd={(p) => upd(tr.id, p)} />}
          {tr.kind === 'channel' && <p className="m-0 text-body-sm">{t('Messages to the agent in Microsoft Teams', 'الرسائل الموجهة للوكيل في Microsoft Teams')}</p>}
          {tr.kind === 'agent' && <p className="m-0 text-body-sm">{t(`When ${bi(AGENTS.find((x) => x.id === tr.fromAgent)?.name ?? { en: 'another agent', ar: 'وكيل آخر' })} hands it work`, `عندما يحيل إليه ${bi(AGENTS.find((x) => x.id === tr.fromAgent)?.name ?? { en: 'another agent', ar: 'وكيل آخر' })} عملًا`)}</p>}
          {tr.kind === 'api' && <p className="m-0 text-body-sm">{t('Address and input schema are under Channels, API.', 'العنوان ومخطط المدخلات في القنوات، API.')}</p>}
        </Section>
      ))}

      {a.userProposals.length > 0 && (
        <Section title={t('Requests from people', 'طلبات من الأشخاص')} id="asks" count={a.userProposals.filter((p) => p.state === 'open').length}>
          <ul className="m-0 flex list-none flex-col p-0">
            {a.userProposals.map((p) => (
              <ListRow key={p.id} locale={lang} title={bi(p.text)} meta={[n.person(p.by), <RelativeTime key="t" date={p.at} locale={lang} tone="inherit" />]}
                trailing={p.state === 'open' ? undefined : <StatusText tone={p.state === 'accepted' ? 'success' : 'neutral'}>{p.state === 'accepted' ? t('Accepted', 'مقبول') : t('Declined', 'مرفوض')}</StatusText>}
                actions={p.state === 'open' && canEdit && <span className="flex gap-s3">
                  <TextButton onClick={() => act(() => decideUserProposal(a.id, p.id, true), t('Added as a trigger condition.', 'أُضيف شرطًا للمشغّل.'))}>{t('Accept', 'قبول')}</TextButton>
                  <TextButton tone="muted" onClick={() => act(() => decideUserProposal(a.id, p.id, false), t('Declined. They were told.', 'رُفض وأُبلغ صاحبه.'))}>{t('Decline', 'رفض')}</TextButton>
                </span>} />
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function EventEditor({ tr, upd }: { tr: Trigger; upd: (p: Partial<Trigger>) => void }) {
  const t = useT();
  const lang = useLang();
  const { canEdit } = useDraft();
  const [testing, setTesting] = useState(false);
  const ev = tr.event!;
  const test = () => { setTesting(true); window.setTimeout(() => { setTesting(false); upd({ event: { ...ev, tested: /amount\s*>\s*0/.test(ev.condition) || !ev.condition ? 'match' : 'no_match' } }); }, 700); };
  return (
    <div className="flex flex-col gap-s4">
      {tr.silentSince && <InlineAlert tone="warning" locale={lang} message={t('SAP stopped sending events. The owner was told.', 'توقف SAP عن إرسال الأحداث، وأُبلغ المالك.')} />}
      <div className="grid gap-s5 min-[720px]:grid-cols-2">
        <Field label={t('System', 'النظام')} locale={lang}>
          <Select value={ev.system} width="full" disabled={!canEdit} onChange={(e) => upd({ event: { ...ev, system: e.target.value, tested: undefined } })}>
            {CONNECTORS.filter((c) => c.system !== 'Channel').map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label={t('Event', 'الحدث')} locale={lang}>
          <Select value={ev.event} width="full" disabled={!canEdit} onChange={(e) => upd({ event: { ...ev, event: e.target.value, tested: undefined } })}>
            <option value="Invoice posted">{t('Invoice posted', 'ترحيل فاتورة')}</option><option value="Vendor created">{t('Vendor created', 'إنشاء مورد')}</option><option value="Purchase order approved">{t('Purchase order approved', 'اعتماد أمر شراء')}</option>
          </Select>
        </Field>
      </div>
      <Field label={t('Condition', 'الشرط')} locale={lang} hint={ev.tested === 'match' ? <StatusText tone="success">{t('Matches the sample event', 'يطابق الحدث النموذجي')}</StatusText> : ev.tested === 'no_match' ? <StatusText tone="warning">{t('Does not match the sample event', 'لا يطابق الحدث النموذجي')}</StatusText> : t('Check it before saving', 'تحقق منه قبل الحفظ')}>
        <Input value={ev.condition} mono dir="ltr" disabled={!canEdit} onChange={(e) => upd({ event: { ...ev, condition: e.target.value, tested: undefined } })} />
      </Field>
      <div className="flex flex-wrap items-end gap-s5">
        <Button variant="secondary" loading={testing} onClick={test}>{t('Test on sample event', 'اختبار على حدث نموذجي')}</Button>
        <Field label={t('Most runs per hour', 'أقصى عدد تشغيل في الساعة')} locale={lang} hint={t('The owner is told when it is reached', 'يُبلَّغ المالك عند بلوغه')}>
          <NumberInput value={tr.maxPerHour ?? 60} onValueChange={(v) => upd({ maxPerHour: v ?? 1 })} min={1} max={1000} locale={lang} />
        </Field>
      </div>
      {ev.tested && <CodeBlock code={SAMPLE} language="json" title={t('Sample event', 'حدث نموذجي')} locale={lang} />}
      <p className="m-0 text-caption text-fg-tertiary">{t('One run per event, even when the source sends it twice.', 'تشغيل واحد لكل حدث، حتى لو أرسله المصدر مرتين.')}</p>
    </div>
  );
}

// ---------- B10 guardrails ----------
const ORDER: Guardrail['min'][] = ['off', 'low', 'medium', 'high'];
export function GuardrailsPart() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const { a, set, canEdit } = useDraft();
  const lvl = { off: t('Off', 'متوقف'), low: t('Low', 'منخفض'), medium: t('Medium', 'متوسط'), high: t('High', 'مرتفع') };
  const raised = a.guardrails.find((g) => g.raisedAt);
  const upd = (id: string, p: Partial<Guardrail>) => set({ guardrails: a.guardrails.map((g) => (g.id === id ? { ...g, ...p } : g)) });
  return (
    <>
      <PartHeader title={t('Guardrails', 'الضوابط')} />
      {raised && <InlineAlert tone="warning" locale={lang} message={<>{t(`Noura Alharbi raised the ${raised.name.en} minimum to ${lvl[raised.min]}`, `رفعت نورة الحربي الحد الأدنى لـ${raised.name.ar} إلى ${lvl[raised.min]}`)} <RelativeTime date={raised.raisedAt} locale={lang} tone="inherit" />{t('. It applies now.', '، ويُطبَّق الآن.')}</>} />}
      <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Guardrails', 'الضوابط')}>
        {a.guardrails.map((g) => {
          const locked = g.min !== 'off';
          const options = ORDER.slice(Math.max(1, ORDER.indexOf(g.min))) as Guardrail['level'][];
          return (
            <li key={g.id} className="flex flex-wrap items-center justify-between gap-s4 border-b border-default py-s4">
              <Switch label={bi(g.name)} hint={locked ? t(`Minimum set by admin: ${lvl[g.min]}`, `الحد الأدنى من المسؤول: ${lvl[g.min]}`) : undefined}
                checked={g.on} disabled={!canEdit || locked} onCheckedChange={(c) => upd(g.id, { on: c })} />
              {g.on && (
                <Select aria-label={t(`${g.name.en} threshold`, `حد ${g.name.ar}`)} value={g.level} disabled={!canEdit} onChange={(e) => upd(g.id, { level: e.target.value as Guardrail['level'] })}>
                  {options.map((o) => <option key={o} value={o}>{lvl[o]}</option>)}
                </Select>
              )}
            </li>
          );
        })}
      </ul>
      <Section title={t('When not to answer', 'متى لا يجيب')} id="floors">
        <Slider label={t('Grounding floor', 'حد الاستناد إلى المصادر')} hint={t('Minimum set by admin: 60%', 'الحد الأدنى من المسؤول: 60%')} min={60} max={100} step={5} value={[a.grounding]} disabled={!canEdit}
          onValueChange={(v) => set({ grounding: v[0] })} format={(v) => `${v}%`} locale={lang} />
        <Slider label={t('Relevance floor', 'حد الصلة بالسؤال')} hint={t('Minimum set by admin: 50%', 'الحد الأدنى من المسؤول: 50%')} min={50} max={100} step={5} value={[a.relevance]} disabled={!canEdit}
          onValueChange={(v) => set({ relevance: v[0] })} format={(v) => `${v}%`} locale={lang} />
        <p className="m-0 text-caption text-fg-tertiary">{t('Below these it says it cannot answer. Preview and test runs show which guardrail acted.', 'دون هذين الحدين يعتذر عن الإجابة، وتُظهر المعاينة والاختبارات أي ضابط تدخّل.')}</p>
      </Section>
    </>
  );
}
