import { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  Button, Checkbox, Dialog, EmptyState, Field, Input, ListRow, PageHeader, ProgressMeter, Radio, RelativeTime, Select, StatusText, Tabs, useToast,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { createReview, KEY, listReviews } from './api';
import { useRefresh, useWords } from './parts';
import type { AccessReview, NoResponse } from './types';

export function useReviewWords() {
  const t = useT();
  return {
    noResponse: { keep: t('Keep', 'إبقاء'), flag: t('Flag for admins', 'تنبيه المسؤولين'), remove: t('Remove', 'إزالة') } as Record<NoResponse, string>,
    reviewers: { team_admins: t('Team admins', 'مسؤولو الفرق'), owners: t('Agent owners', 'مالكو الوكلاء'), both: t('Team admins and agent owners', 'مسؤولو الفرق ومالكو الوكلاء') },
    covers: { assignments: t('Scope assignments', 'إسناد النطاقات'), exceptions: t('Exceptions', 'الاستثناءات'), shares: t('Shares', 'المشاركات') },
  };
}

export function reviewParts(r: AccessReview, t: ReturnType<typeof useT>) {
  return [
    { key: 'keep', label: t('Kept', 'أُبقي'), count: r.kept, tone: 'success' as const },
    { key: 'remove', label: t('Removed', 'أُزيل'), count: r.removed, tone: 'danger' as const },
    { key: 'open', label: t('Not answered', 'دون رد'), count: Math.max(0, r.total - r.kept - r.removed), tone: 'neutral' as const },
  ];
}

/** P8: access review campaigns, active, scheduled and completed. */
export function Reviews() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const { has } = useSession();
  const rw = useReviewWords();
  const q = useApi([KEY, 'reviews'], listReviews);
  const [tab, setTab] = useState<AccessReview['state']>('active');
  const [open, setOpen] = useState(false);
  return (
    <Shell title={t('Access reviews', 'مراجعات الوصول')} breadcrumbs={[{ label: t('Access', 'الوصول') }, { label: t('Access reviews', 'مراجعات الوصول') }]}>
      <PageHeader title={t('Access reviews', 'مراجعات الوصول')}
        actions={has('admin') ? <Button variant="primary" iconStart={Plus} data-open="new-review" onClick={() => setOpen(true)}>{t('New review', 'مراجعة جديدة')}</Button> : undefined} />
      <Async q={q} what={{ en: 'access reviews', ar: 'مراجعات الوصول' }} isEmpty={(d) => d.length === 0}
        empty={{ kind: 'first-use', title: t('No access reviews yet.', 'لا توجد مراجعات وصول بعد.'), action: has('admin') ? { label: t('New review', 'مراجعة جديدة'), onSelect: () => setOpen(true), variant: 'primary' } : undefined }}>
        {(reviews) => {
          const rows = reviews.filter((r) => r.state === tab);
          return (
            <div className="mt-s6 flex flex-col gap-s5">
              <Tabs value={tab} onValueChange={(v) => setTab(v as AccessReview['state'])} label={t('Review states', 'حالات المراجعة')} items={[
                { value: 'active', label: t('Active', 'نشطة'), count: reviews.filter((r) => r.state === 'active').length },
                { value: 'scheduled', label: t('Scheduled', 'مجدولة'), count: reviews.filter((r) => r.state === 'scheduled').length },
                { value: 'completed', label: t('Completed', 'مكتملة'), count: reviews.filter((r) => r.state === 'completed').length },
              ]} />
              {rows.length === 0 ? <EmptyState kind="none-today" locale={lang} title={t('Nothing here.', 'لا شيء هنا.')} /> : (
                <ul className="m-0 flex list-none flex-col p-0">
                  {rows.map((r) => (
                    <ListRow key={r.id} href={`/access/reviews/${r.id}`} locale={lang}
                      title={bi(r.name)}
                      meta={[
                        r.state === 'completed' ? <span key="d">{t('Completed', 'اكتملت')} <RelativeTime date={r.completedAt!} locale={lang} tone="inherit" /></span>
                          : r.state === 'scheduled' ? <span key="d">{t('Starts', 'تبدأ')} <RelativeTime date={r.startsAt} locale={lang} tone="inherit" tense="future" /></span>
                            : <span key="d">{t('Due', 'تستحق')} <RelativeTime date={r.dueAt} locale={lang} tone="inherit" tense="future" /></span>,
                        rw.reviewers[r.reviewers],
                        t(`No answer: ${rw.noResponse[r.noResponse]}`, `دون رد: ${rw.noResponse[r.noResponse]}`),
                      ]}
                      trailing={r.state === 'scheduled' ? <StatusText>{t('Scheduled', 'مجدولة')}</StatusText>
                        : <ProgressMeter size="sm" className="w-[min(320px,40vw)]" label={t('Decided', 'حُسم')} total={r.total} parts={reviewParts(r, t)} locale={lang} />} />
                  ))}
                </ul>
              )}
            </div>
          );
        }}
      </Async>
      <NewReviewDialog open={open} onOpenChange={setOpen} />
    </Shell>
  );
}

/** Start a review: what, who reviews, due date and the no-response rule (P8.1, P8.2; D27 stand-in quarterly and Flag). */
function NewReviewDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const rw = useReviewWords();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const [name, setName] = useState(t('Q1 2027 payments review', 'مراجعة المدفوعات للربع الأول 2027'));
  const [covers, setCovers] = useState<AccessReview['covers']>(['assignments', 'exceptions', 'shares']);
  const [reviewers, setReviewers] = useState<AccessReview['reviewers']>('both');
  const [noResponse, setNoResponse] = useState<NoResponse>('flag');
  const [cycle, setCycle] = useState('quarterly');
  const [days, setDays] = useState(14);
  const [tried, setTried] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t('New access review', 'مراجعة وصول جديدة')}
      confirmLabel={t('Schedule review', 'جدولة المراجعة')}
      onConfirm={async () => {
        setTried(true);
        if (!name.trim() || !covers.length) throw new Error('invalid');
        await createReview({ name: { en: name, ar: name }, covers, reviewers, noResponse, days });
        refresh();
        toast({ message: t('Review scheduled. Reviewers get one notice when it starts.', 'جُدولت المراجعة، ويصل المراجعين إشعار واحد عند بدئها.'), tone: 'success' });
      }}>
      <div className="flex flex-col gap-s4">
        <Field label={t('Name', 'الاسم')} error={tried && !name.trim() ? t('Add a name.', 'أضف اسمًا.') : undefined} locale={lang}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('What is reviewed', 'ما الذي يُراجَع')} as="group" error={tried && !covers.length ? t('Pick at least one.', 'اختر عنصرًا واحدًا على الأقل.') : undefined} locale={lang}>
          <div className="flex flex-col gap-s2">
            {(['assignments', 'exceptions', 'shares'] as const).map((c) => <Checkbox key={c} label={rw.covers[c]} checked={covers.includes(c)} onCheckedChange={(v) => setCovers(v ? [...covers, c] : covers.filter((x) => x !== c))} />)}
          </div>
        </Field>
        <Field label={t('Reviewers', 'المراجعون')} as="group" locale={lang}>
          <Radio value={reviewers} onValueChange={(v) => setReviewers(v as AccessReview['reviewers'])} options={(['team_admins', 'owners', 'both'] as const).map((r) => ({ value: r, label: rw.reviewers[r] }))} />
        </Field>
        <div className="grid gap-s4 min-[560px]:grid-cols-2">
          <Field label={t('Repeats', 'التكرار')} locale={lang}>
            <Select value={cycle} onChange={(e) => setCycle(e.target.value)}>
              <option value="once">{t('Once', 'مرة واحدة')}</option><option value="quarterly">{t('Every quarter', 'كل ربع سنة')}</option><option value="half">{t('Every 6 months', 'كل 6 أشهر')}</option>
            </Select>
          </Field>
          <Field label={t('Reviewers have', 'مهلة المراجعين')} locale={lang}>
            <Select value={String(days)} onChange={(e) => setDays(Number(e.target.value))}>{[7, 14, 21, 30].map((d) => <option key={d} value={d}>{w.days(d)}</option>)}</Select>
          </Field>
        </div>
        <Field label={t('If no answer by the due date', 'إن لم يصل رد حتى الموعد')} as="group" locale={lang}>
          <Radio orientation="horizontal" value={noResponse} onValueChange={(v) => setNoResponse(v as NoResponse)} options={(['keep', 'flag', 'remove'] as const).map((n) => ({ value: n, label: rw.noResponse[n] }))} />
        </Field>
      </div>
    </Dialog>
  );
}
