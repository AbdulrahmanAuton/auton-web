import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  Citation, IconButton, Message, MessageList, Money, Popover, PromptInput, SegmentedControl, Sheet, StatusText, TextButton, type MessageListItem,
} from '@auton/ui';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import { useDraft } from './Editor';

/** Preview chat beside the editor (B11.1, B11.2, B4.3, B10.3, B5.9): the draft as autosaved, in English or Arabic,
 *  with what is behind each answer, re-run to see variation, and reset. */

type Answer = { text: Bi; variant?: Bi; tools: string[]; sources: { name: string; location: Bi; state: 'verified' | 'stale' }[]; masked?: Bi; cost: number; failed?: Bi };
type Turn = { id: string; q: Bi; a: Answer; runs: number };

const FIRST: Turn = {
  id: 'p1', runs: 1,
  q: { en: 'Can we pay INV-2304 from Al Rabie Co. this Thursday?', ar: 'هل يمكن سداد الفاتورة INV-2304 من شركة الربيع يوم الخميس؟' },
  a: {
    text: { en: 'Not yet. The invoice bills 120 units, but goods receipt GR-7790 shows 100. I held it and noted line 3 for the buyer. Supplier contact ID 1••••••••4 was masked.', ar: 'ليس بعد. تطالب الفاتورة بـ120 وحدة، بينما يُظهر إشعار الاستلام GR-7790 مئة وحدة فقط. علّقتها وحدّدت البند 3 للمشتري. أُخفي رقم هوية مسؤول المورد 1••••••••4.' },
    variant: { en: 'No. Line 3 is 20 units over goods receipt GR-7790. It stays on hold until the buyer confirms.', ar: 'لا. البند 3 يزيد 20 وحدة على إشعار الاستلام GR-7790، وتبقى معلّقة حتى يؤكد المشتري.' },
    tools: ['sap.invoice.read.v3', 'sap.po.read'],
    sources: [{ name: 'SAP', location: { en: 'Goods receipt GR-7790', ar: 'إشعار الاستلام GR-7790' }, state: 'verified' }, { name: 'AP policy.pdf', location: { en: 'p. 6, section 4.2', ar: 'ص 6، القسم 4.2' }, state: 'verified' }],
    masked: { en: 'Masked: national ID (personal data rule)', ar: 'إخفاء: رقم الهوية الوطنية (قاعدة البيانات الشخصية)' }, cost: 0.08,
  },
};

export function PreviewSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const { a } = useDraft();
  const [pl, setPl] = useState<'en' | 'ar'>(lang);
  const [turns, setTurns] = useState<Turn[]>([FIRST]);
  const [busy, setBusy] = useState(false);
  const pick = (b: Bi) => b[pl];
  const send = ({ text }: { text: string }) => {
    setBusy(true);
    window.setTimeout(() => {
      const fail = /contract|عقد/i.test(text);
      setTurns((x) => [...x, { id: `p${Date.now()}`, runs: 1, q: { en: text, ar: text }, a: fail
        ? { text: { en: 'I could not open the contract.', ar: 'تعذّر فتح العقد.' }, tools: ['sharepoint.files.read'], sources: [], cost: 0.01, failed: { en: 'Read documents: SharePoint credentials expired. Ask Omar Alqahtani to reconnect.', ar: 'قراءة المستندات: انتهت بيانات اعتماد SharePoint. اطلب من عمر القحطاني إعادة الربط.' } }
        : { text: { en: 'Matched to PO 4500018 and goods receipt GR-7731 within the 2% tolerance. Ready for Thursday\'s batch.', ar: 'طابقت أمر الشراء 4500018 وإشعار الاستلام GR-7731 ضمن هامش 2%، وهي جاهزة لدفعة الخميس.' }, tools: ['sap.po.read'], sources: [{ name: 'SAP', location: { en: 'PO 4500018', ar: 'أمر الشراء 4500018' }, state: 'verified' }], cost: 0.05 } }]);
      setBusy(false);
    }, 900);
  };
  const behind = (x: Answer) => (
    <Popover title={t('Behind this answer', 'مصدر هذه الإجابة')} trigger={<TextButton tone="muted">{t('Behind this answer', 'مصدر هذه الإجابة')}</TextButton>}>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-s4 gap-y-s2 text-body-sm">
        <dt className="text-fg-secondary">{t('Model', 'النموذج')}</dt><dd className="m-0">{t('Claude Sonnet 5 via Finance KSA, Riyadh', 'Claude Sonnet 5 عبر المالية السعودية، الرياض')}</dd>
        <dt className="text-fg-secondary">{t('Tools', 'الأدوات')}</dt><dd className="m-0 font-mono text-caption" dir="ltr">{x.tools.join(', ')}</dd>
        <dt className="text-fg-secondary">{t('Sources', 'المصادر')}</dt><dd className="m-0">{x.sources.length ? x.sources.map((s) => `${s.name}, ${bi(s.location)}`).join(t('; ', '؛ ')) : t('None', 'لا يوجد')}</dd>
        <dt className="text-fg-secondary">{t('Guardrails', 'الضوابط')}</dt><dd className="m-0">{x.masked ? bi(x.masked) : t('None acted', 'لم يتدخل أي ضابط')}</dd>
        <dt className="text-fg-secondary">{t('Cost', 'التكلفة')}</dt><dd className="m-0"><Money amount={x.cost} locale={lang} /></dd>
      </dl>
    </Popover>
  );
  const items: MessageListItem[] = turns.flatMap((x) => [
    { id: `${x.id}q`, date: new Date(), content: <Message author={{ kind: 'person', name: t('You', 'أنت'), you: true }} locale={lang}><p className="m-0" dir="auto">{pick(x.q)}</p></Message> },
    { id: `${x.id}a`, date: new Date(), content: (
      <Message author={{ kind: 'agent', name: bi(a.name) }} locale={lang} state={x.a.failed ? 'error' : 'sent'} statusText={x.a.failed ? pick(x.a.failed) : undefined} copyText={pick(x.a.text)}
        attachments={(
          <div className="flex flex-col gap-s2">
            {x.a.masked && <StatusText tone="neutral">{pick(x.a.masked)}</StatusText>}
            {x.runs > 1 && x.a.variant && (
              <div className="flex flex-col gap-s1">
                <span className="text-caption text-fg-tertiary">{t('Run 2', 'التشغيل 2')}</span>
                <p className="m-0 text-body-sm" dir="auto">{pick(x.a.variant)}</p>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-s4">
              {behind(x.a)}
              {x.a.variant && x.runs === 1 && <TextButton tone="muted" onClick={() => setTurns((y) => y.map((z) => (z.id === x.id ? { ...z, runs: 2 } : z)))}>{t('Run again', 'أعد التشغيل')}</TextButton>}
            </div>
          </div>
        )}>
        <p className="m-0" dir={pl === 'ar' ? 'rtl' : 'ltr'}>
          {pick(x.a.text)}
          {x.a.sources.map((s, i) => <Citation key={i} index={i + 1} locale={lang} source={{ name: s.name, location: bi(s.location), state: s.state }} />)}
        </p>
      </Message>
    ) },
  ]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} size="lg" locale={lang} title={t(`Preview · draft ${a.draftVersion}`, `معاينة · مسودة ${a.draftVersion}`)}
      meta={t('Actions are simulated. Nothing changes in SAP.', 'الإجراءات محاكاة، ولا يتغير شيء في SAP.')}>
      <div className="flex h-full min-h-[60dvh] flex-col gap-s4">
        <div className="flex items-center justify-between gap-s3">
          <SegmentedControl value={pl} onValueChange={(v) => setPl(v as 'en' | 'ar')} label={t('Preview language', 'لغة المعاينة')} tone="neutral" size="sm"
            options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} />
          <IconButton icon={RotateCcw} size="sm" label={t('Reset preview', 'إعادة ضبط المعاينة')} onClick={() => setTurns([])} />
        </div>
        <MessageList items={items} streaming={busy} locale={lang} className="min-h-0 flex-1" pinKey={turns.length} label={t('Preview conversation', 'محادثة المعاينة')}
          state={turns.length ? 'ready' : 'empty'} placeholder={<p className="m-0 text-body-sm text-fg-secondary">{t('Ask what a requester would ask.', 'اسأل ما قد يسأله مقدّم الطلب.')}</p>} />
        <PromptInput to={bi(a.name)} onSend={send} streaming={busy} locale={lang} emphasis="secondary"
          placeholder={pl === 'ar' ? 'اكتب سؤالًا كما يكتبه المستخدم' : 'Type a question as a requester would'} />
      </div>
    </Sheet>
  );
}
