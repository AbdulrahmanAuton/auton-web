import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button, Dialog, DiffView, EmptyState, Field, InlineAlert, ListRow, RelativeTime, Select, Sheet, StatusText, Textarea, TextButton } from '@auton/ui';
import { useSession } from '../../app/session';
import { useBi, useLang, useT } from '../../lib/i18n';
import { mergeReview, rollback } from './api';
import type { ReviewDraft, Version } from './types';
import { PartHeader, useDraft } from './Editor';
import { Section, useAct, useNames } from './ui';

/** Versions (B13, S14.1, S14.3, D38 stand-in): history, compare, roll back with a reason, review drafts. */
export function VersionsPage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  const { has } = useSession();
  const [params, setParams] = useSearchParams();
  const { a, canEdit, isOwner } = useDraft();
  const [back, setBack] = useState<Version | null>(null);
  const [reason, setReason] = useState('');
  const [review, setReview] = useState<ReviewDraft | null>(null);
  const mayRollback = canEdit || isOwner || has('admin');
  const left = params.get('a') ?? a.versions[1]?.v ?? '';
  const right = params.get('b') ?? a.versions[0]?.v ?? '';
  const setCmp = (k: 'a' | 'b', v: string) => setParams((p) => { p.set(k, v); return p; }, { replace: true });
  const fields = [
    { key: 'instructions', label: t('Instructions', 'التعليمات') }, { key: 'tools', label: t('Tools', 'الأدوات') }, { key: 'knowledge', label: t('Knowledge', 'المعرفة') },
    { key: 'model', label: t('Model', 'النموذج') }, { key: 'triggers', label: t('Triggers', 'المشغّلات') }, { key: 'reach', label: t('Reach', 'النطاق') },
  ];
  if (!a.versions.length) return (
    <>
      <PartHeader title={t('Versions', 'الإصدارات')} />
      <EmptyState kind="first-use" locale={lang} title={t('No versions yet', 'لا إصدارات بعد')} description={t('Each publish adds a version here.', 'يضيف كل نشر إصدارًا هنا.')} />
    </>
  );
  const lv = a.versions.find((v) => v.v === left);
  const rv = a.versions.find((v) => v.v === right);
  const state = (v: Version) => (v.state === 'live' ? <StatusText tone="success">{t('Live', 'يعمل')}</StatusText>
    : v.state === 'withdrawn' ? <StatusText tone="danger">{t('Withdrawn', 'مسحوب')}</StatusText>
    : v.state === 'rollback' ? <StatusText tone="neutral">{t('Roll back', 'استرجاع')}</StatusText> : undefined);
  return (
    <>
      <PartHeader title={t('Versions', 'الإصدارات')}>
        {a.unpublished && <p className="m-0 text-body-sm text-fg-secondary">{t(`Draft ${a.draftVersion} has unpublished changes.`, `في المسودة ${a.draftVersion} تغييرات غير منشورة.`)}</p>}
      </PartHeader>
      <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Versions', 'الإصدارات')}>
        {a.versions.map((v) => (
          <ListRow key={v.v} locale={lang} title={<span className="flex items-baseline gap-s3"><bdi dir="ltr" className="tabular-nums">{v.v}</bdi><span className="font-normal text-fg-secondary">{bi(v.note)}</span></span>}
            meta={[n.person(v.by), <RelativeTime key="t" date={v.at} locale={lang} tone="inherit" />,
              v.evalPass != null ? t(`Evals ${v.evalPass}%`, `الاختبارات ${v.evalPass}%`) : t('No evals', 'بلا اختبارات'),
              ...(v.approverId ? [t(`Approved by ${n.person(v.approverId)}`, `اعتمده ${n.person(v.approverId)}`)] : []),
              t(`${v.decisions} decisions`, `${v.decisions} قرارًا`)]}
            trailing={state(v)}
            actions={v.state !== 'live' && v.state !== 'withdrawn' && mayRollback && <TextButton onClick={() => { setReason(''); setBack(v); }}>{t('Roll back', 'استرجاع')}</TextButton>} />
        ))}
      </ul>

      <Section title={t('Compare', 'المقارنة')} id="compare">
        <div className="flex flex-wrap gap-s4">
          <Field label={t('Version', 'الإصدار')} locale={lang}><Select value={left} onChange={(e) => setCmp('a', e.target.value)}>{a.versions.map((v) => <option key={v.v} value={v.v}>{v.v}</option>)}</Select></Field>
          <Field label={t('Against', 'مقابل')} locale={lang}><Select value={right} onChange={(e) => setCmp('b', e.target.value)}>{a.versions.map((v) => <option key={v.v} value={v.v}>{v.v}</option>)}</Select></Field>
        </div>
        {lv && rv && <DiffView locale={lang} before={lv.snapshot} after={rv.snapshot} fields={fields} labels={{ before: lv.v, after: rv.v }} collapseUnchanged />}
      </Section>

      {a.reviews.length > 0 && (
        <Section title={t('Review drafts', 'مسودات المراجعة')} id="reviews" count={a.reviews.length}>
          <ul className="m-0 flex list-none flex-col p-0">
            {a.reviews.map((r) => (
              <ListRow key={r.id} locale={lang} title={bi(r.title)} meta={[n.person(r.by), <RelativeTime key="t" date={r.at} locale={lang} tone="inherit" />, t(`${r.comments.length} comments`, `${r.comments.length} تعليقات`)]}
                trailing={r.conflicts.length ? <StatusText tone="warning">{t(`${r.conflicts.length} conflict`, `تعارض ${r.conflicts.length}`)}</StatusText> : undefined}
                actions={<TextButton onClick={() => setReview(r)} data-open="review">{t('Open', 'فتح')}</TextButton>} />
            ))}
          </ul>
        </Section>
      )}

      {back && (
        <Dialog open onOpenChange={(o) => !o && setBack(null)} locale={lang} title={t(`Roll back to ${back.v}?`, `الاسترجاع إلى ${back.v}؟`)}
          description={back.needsApproval
            ? t('Policy changed since it was approved, so it goes to an admin first. The live version keeps running until then.', 'تغيّرت السياسة منذ اعتماده، فيذهب إلى المسؤول أولًا ويستمر الإصدار الحالي حتى ذلك.')
            : t(`New runs use ${back.v} as a new version. Runs in progress finish on ${a.liveVersion}. Decisions already sent stay as they are.`, `تستخدم العمليات الجديدة ${back.v} كإصدار جديد، وتكتمل العمليات الجارية على ${a.liveVersion}، وتبقى القرارات المرسلة كما هي.`)}
          confirmLabel={back.needsApproval ? t('Request approval', 'طلب موافقة') : t(`Roll back to ${back.v}`, `الاسترجاع إلى ${back.v}`)}
          confirmDisabled={!reason.trim() || !!back.missing?.length}
          onConfirm={() => act(() => rollback(a.id, back.v, reason), (nv) => t(`${nv} is live, same as ${back.v}.`, `الإصدار ${nv} يعمل الآن، مطابقًا لـ${back.v}.`))}>
          <div className="flex flex-col gap-s4">
            {back.missing?.length ? <InlineAlert tone="danger" locale={lang} message={t(`It uses what no longer exists: ${back.missing.map((m) => m.en).join(', ')}. Fix it in a draft instead.`, `يستخدم ما لم يعد موجودًا: ${back.missing.map((m) => m.ar).join('، ')}. أصلحه في مسودة بدلًا من ذلك.`)} /> : null}
            <Field label={t('Reason', 'السبب')} locale={lang}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} dir="auto" autoGrow /></Field>
          </div>
        </Dialog>
      )}

      {review && (
        <Sheet open onOpenChange={(o) => !o && setReview(null)} size="lg" locale={lang} title={bi(review.title)} meta={n.person(review.by)}
          footer={<><Button variant="ghost" onClick={() => setReview(null)}>{t('Close', 'إغلاق')}</Button>
            {canEdit && <Button variant="primary" onClick={() => act(() => mergeReview(a.id, review.id), t('Merged into the draft. Evals are out of date.', 'دُمجت في المسودة، وأصبحت الاختبارات قديمة.')).then(() => setReview(null))}>{review.conflicts.length ? t('Merge, keep review side', 'دمج مع إبقاء نسخة المراجعة') : t('Merge into draft', 'دمج في المسودة')}</Button>}</>}>
          <div className="flex flex-col gap-s5">
            {review.conflicts.map((c) => (
              <DiffView key={c.key} locale={lang} mode="conflict" before={{ [c.key]: bi(c.main) }} after={{ [c.key]: bi(c.review) }} fields={[{ key: c.key, label: bi(c.label) }]} labels={{ before: t('Main draft', 'المسودة الرئيسية'), after: t('Review draft', 'مسودة المراجعة') }} />
            ))}
            <ul className="m-0 flex list-none flex-col gap-s4 p-0">
              {review.comments.map((c, i) => (
                <li key={i} className="flex flex-col gap-s1">
                  <span className="text-caption text-fg-secondary">{n.person(c.by)} · <RelativeTime date={c.at} locale={lang} tone="inherit" /></span>
                  <p className="m-0 text-body-sm" dir="auto">{bi(c.text)}</p>
                </li>
              ))}
            </ul>
          </div>
        </Sheet>
      )}
    </>
  );
}
