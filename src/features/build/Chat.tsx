import { useState } from 'react';
import { ListRow, Message, MessageList, PromptInput, StatusText, TextButton, type MessageListItem } from '@auton/ui';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import type { BuildAgent } from './types';
import { useDraft } from './Editor';
import { Assistant } from './ui';

/** The builder assistant beside the fields (B1.7, B1.8). Accepting a suggestion writes the field, so chat and fields stay in sync. */

type Suggestion = { id: string; label: Bi; patch: (a: BuildAgent) => Partial<BuildAgent>; state: 'open' | 'accepted' | 'dismissed'; unavailable?: boolean };
type Turn = { id: string; who: 'me' | 'assistant'; text: Bi; at: string; suggestions?: Suggestion[] };

const store = new Map<string, Turn[]>();
const now = () => new Date().toISOString();

function seed(a: BuildAgent): Turn[] {
  return [{
    id: 'w1', who: 'assistant', at: new Date(Date.now() - 4 * 60e3).toISOString(),
    text: { en: 'I read the draft. Three things I would change:', ar: 'قرأت المسودة، وهذه ثلاثة أمور أقترح تغييرها:' },
    suggestions: [
      { id: 's1', state: 'open', label: { en: 'Never: pay a supplier on the sanctions watch list', ar: 'لا يفعل أبدًا: الدفع لمورد على قائمة مراقبة العقوبات' },
        patch: (x: BuildAgent) => ({ never: { en: `${x.never.en}\nPay a supplier on the sanctions watch list`.trim(), ar: `${x.never.ar}\nالدفع لمورد على قائمة مراقبة العقوبات`.trim() } }) },
      { id: 's2', state: 'open', label: { en: 'Ask when unsure instead of guessing', ar: 'السؤال عند عدم التأكد بدل التخمين' }, patch: () => ({ clarify: 'unsure' }) },
      { id: 's3', state: 'open', unavailable: true, label: { en: 'Add tool: Release payment (Bank API). Not available to you', ar: 'إضافة أداة: إطلاق الدفعة (Bank API). غير متاحة لك' }, patch: () => ({}) },
    ],
  }].map((x) => ({ ...x, suggestions: a.status === 'archived' ? [] : x.suggestions })) as Turn[];
}

export function BuilderChat() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const { a, set, cat, canEdit } = useDraft();
  const [turns, setTurns] = useState<Turn[]>(() => store.get(a.id) ?? seed(a));
  const [busy, setBusy] = useState(false);
  const save = (next: Turn[]) => { store.set(a.id, next); setTurns(next); };

  const decide = (tid: string, sid: string, state: 'accepted' | 'dismissed') => {
    const s = turns.find((x) => x.id === tid)!.suggestions!.find((x) => x.id === sid)!;
    if (state === 'accepted') set(s.patch(a));
    save(turns.map((x) => (x.id !== tid ? x : { ...x, suggestions: x.suggestions!.map((y) => (y.id === sid ? { ...y, state } : y)) })));
  };

  const send = ({ text }: { text: string }) => {
    const mine: Turn = { id: `m${Date.now()}`, who: 'me', at: now(), text: { en: text, ar: text } };
    const next = [...turns, mine];
    save(next);
    setBusy(true);
    window.setTimeout(() => {
      const asksScope = /what can|which tools|open to me|ماذا|ما الأدوات|المتاح/i.test(text);
      const reply: Turn = asksScope
        ? { id: `r${Date.now()}`, who: 'assistant', at: now(), text: {
          en: `I can draft and change any part of this agent. Open to you: ${cat.tools.filter((x) => x.inScope && !x.change).length} tools (SAP, SharePoint, Teams, ZATCA) and ${cat.libraries.filter((l) => l.inScope && !l.state).length} libraries. Release payment and Workday are not.`,
          ar: `أستطيع إعداد أي جزء من هذا الوكيل وتعديله. المتاح لك: ${cat.tools.filter((x) => x.inScope && !x.change).length} أدوات (SAP وSharePoint وTeams وهيئة الزكاة) و${cat.libraries.filter((l) => l.inScope && !l.state).length} مكتبات. أما إطلاق الدفعات وWorkday فغير متاحة.`,
        } }
        : { id: `r${Date.now()}`, who: 'assistant', at: now(), text: { en: 'Here is the change. It applies when you accept it.', ar: 'هذا هو التعديل، ويُطبَّق عند قبوله.' },
          suggestions: [{ id: `s${Date.now()}`, state: 'open', label: { en: `Instructions: add "${text}"`, ar: `التعليمات: إضافة «${text}»` },
            patch: (x) => ({ instructions: { en: `${x.instructions.en}\n${text}`, ar: `${x.instructions.ar}\n${text}` } }) }] };
      save([...next, reply]);
      setBusy(false);
    }, 900);
  };

  const items: MessageListItem[] = turns.map((x) => ({
    id: x.id, date: x.at,
    content: (
      <Message author={x.who === 'me' ? { kind: 'person', name: t('You', 'أنت'), you: true } : { kind: 'agent', name: t('Builder assistant', 'مساعد البناء') }} time={x.at} locale={lang} copyText={bi(x.text)}
        attachments={x.suggestions?.length ? (
          <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Suggestions', 'الاقتراحات')}>
            {x.suggestions.map((s) => (
              <ListRow key={s.id} locale={lang} title={bi(s.label)} density="compact"
                trailing={s.state === 'accepted' ? <StatusText tone="success">{t('Accepted', 'مقبول')}</StatusText> : s.state === 'dismissed' ? <StatusText tone="muted">{t('Dismissed', 'متجاهَل')}</StatusText> : undefined}
                actions={s.state === 'open' && canEdit && (s.unavailable
                  ? <span className="flex gap-s3"><TextButton onClick={() => decide(x.id, s.id, 'dismissed')}>{t('Request', 'اطلبها')}</TextButton><TextButton tone="muted" onClick={() => decide(x.id, s.id, 'dismissed')}>{t('Dismiss', 'تجاهل')}</TextButton></span>
                  : <span className="flex gap-s3">
                    <TextButton onClick={() => decide(x.id, s.id, 'accepted')}>{t('Accept', 'قبول')}</TextButton>
                    <TextButton tone="muted" onClick={() => decide(x.id, s.id, 'dismissed')}>{t('Dismiss', 'تجاهل')}</TextButton>
                  </span>)} />
            ))}
          </ul>
        ) : undefined}>
        <p className="m-0" dir="auto">{bi(x.text)}</p>
      </Message>
    ),
  }));

  return (
    <div className="flex h-[min(720px,calc(100dvh-220px))] flex-col gap-s3">
      <div className="flex items-center gap-s2"><Assistant busy={busy} /><span className="text-label text-fg-primary">{t('Builder assistant', 'مساعد البناء')}</span></div>
      <MessageList items={items} streaming={busy} locale={lang} label={t('Conversation with the builder assistant', 'المحادثة مع مساعد البناء')} pinKey={turns.length} className="min-h-0 flex-1" />
      <PromptInput to={t('Builder assistant', 'مساعد البناء')} onSend={send} streaming={busy} emphasis="secondary" locale={lang} disabled={!canEdit}
        placeholder={t('Ask for a change, or what you can use', 'اطلب تعديلًا، أو اسأل عما يمكنك استخدامه')} />
    </div>
  );
}
