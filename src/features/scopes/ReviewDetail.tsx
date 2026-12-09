import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { Download } from 'lucide-react';
import {
  Button, DataTable, Dialog, EmptyState, ImpactSummary, InlineAlert, PageHeader, ProgressBar, ProgressMeter, RelativeTime, StatusText, Tabs, TextButton, useToast,
  type DataTableColumn,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { decideItems, exportEvidence, getReview, KEY, listCleanup, listReviewers, listReviewItems, remindReviewer, removeCleanup, undoItems } from './api';
import { reviewParts, useReviewWords } from './Reviews';
import { Section, useName, useRefresh, Who } from './parts';
import type { AccessReview, CleanupItem, ReviewItem } from './types';

type Tab = 'mine' | 'all' | 'reviewers' | 'cleanup';

/** P8: one review campaign; reviewers keep or remove each grant, admins watch progress and clean up. */
export function ReviewDetail() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const { id = '' } = useParams();
  const { has } = useSession();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'mine';
  const q = useApi([KEY, 'review', id], () => getReview(id));
  const { show: toast } = useToast();
  const [exporting, setExporting] = useState(false);
  const rw = useReviewWords();
  return (
    <Shell title={t('Access review', 'مراجعة الوصول')} breadcrumbs={[{ label: t('Access', 'الوصول') }, { label: t('Access reviews', 'مراجعات الوصول'), href: '/access/reviews' }, { label: q.data ? bi(q.data.name) : '' }]}>
      <Async q={q} what={{ en: 'the access review', ar: 'مراجعة الوصول' }}>
        {(r) => (
          <div className="flex flex-col gap-s6">
            <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={bi(r.name)}
              facts={[
                { label: r.state === 'completed' ? t('Completed', 'اكتملت') : t('Due', 'تستحق'), value: <RelativeTime date={r.state === 'completed' ? r.completedAt! : r.dueAt} locale={lang} tense={r.state === 'completed' ? undefined : 'future'} /> },
                { label: t('Reviewers', 'المراجعون'), value: rw.reviewers[r.reviewers] },
                { label: t('If no answer', 'إن لم يُرد'), value: rw.noResponse[r.noResponse] },
              ]}
              actions={r.state === 'completed' && has('admin', 'auditor') ? (
                <Button variant="primary" iconStart={Download} loading={exporting} onClick={async () => {
                  setExporting(true);
                  try { const f = await exportEvidence(r.id); toast({ message: t(`Evidence exported: ${f.file}`, `صُدّرت الأدلة: ${f.file}`), tone: 'success' }); } finally { setExporting(false); }
                }}>{t('Export evidence', 'تصدير الأدلة')}</Button>
              ) : undefined} />
            {r.state !== 'scheduled' && (
              <ProgressMeter label={t('Decided', 'حُسم')} total={r.total} parts={reviewParts(r, t)} locale={lang}
                meta={r.state === 'active' ? t(`Unanswered items: ${rw.noResponse[r.noResponse]} on the due date`, `العناصر دون رد: ${rw.noResponse[r.noResponse]} عند الموعد`) : undefined} />
            )}
            {r.state === 'scheduled' ? <EmptyState kind="none-today" locale={lang} headingLevel={2} title={t('This review has not started.', 'لم تبدأ هذه المراجعة بعد.')} /> : (
              <>
                <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })} label={t('Review views', 'عروض المراجعة')} items={[
                  { value: 'mine', label: t('My items', 'عناصري') },
                  { value: 'all', label: t('All items', 'كل العناصر') },
                  ...(has('admin', 'auditor') ? [{ value: 'reviewers', label: t('Reviewers', 'المراجعون') }, { value: 'cleanup', label: t('Clean-up', 'التنظيف') }] : []),
                ]} />
                {(tab === 'mine' || tab === 'all') && <Items review={r} mine={tab === 'mine'} />}
                {tab === 'reviewers' && <Reviewers />}
                {tab === 'cleanup' && <Cleanup />}
              </>
            )}
          </div>
        )}
      </Async>
    </Shell>
  );
}

function Items({ review, mine }: { review: AccessReview; mine: boolean }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const refresh = useRefresh();
  const { user } = useSession();
  const { show: toast } = useToast();
  const q = useApi([KEY, 'review-items', review.id], () => listReviewItems(review.id));
  const [selected, setSelected] = useState<string[]>([]);
  const done = review.state === 'completed';
  const kind = { assignment: t('Scope assignment', 'إسناد نطاق'), exception: t('Exception', 'استثناء'), share: t('Share', 'مشاركة') };
  const decide = async (ids: string[], d: 'keep' | 'remove') => {
    await decideItems(ids, d);
    refresh();
    setSelected([]);
    toast({
      message: d === 'keep' ? t(`Kept ${ids.length}`, `أُبقي ${ids.length}`) : t(`Removed ${ids.length}. Takes effect when the review closes.`, `أُزيل ${ids.length}، ويسري عند إغلاق المراجعة.`),
      undo: { onUndo: async () => { await undoItems(ids); refresh(); } },
    });
  };
  const columns: DataTableColumn<ReviewItem>[] = [
    { id: 'holder', header: t('Who', 'صاحب الوصول'), width: 220, list: 'title', sortValue: (r) => name(r.holder.id), cell: (r) => <Who id={r.holder.id} kind={r.holder.kind} /> },
    { id: 'item', header: t('Access', 'الوصول'), width: 260, list: 'meta', cell: (r) => (
      <span className="flex min-w-0 flex-col"><bdi dir="auto">{bi(r.item)}</bdi><span className="text-caption text-fg-tertiary">{kind[r.kind]}</span>
        {r.routedFrom && <span className="text-caption text-fg-secondary">{r.routedFrom.why === 'left' ? t(`Sent to you: ${name(r.routedFrom.id)} left`, `أُرسل إليك: غادر ${name(r.routedFrom.id)}`) : t(`Sent to you: ${name(r.routedFrom.id)} can't review their own access`, `أُرسل إليك: لا يراجع ${name(r.routedFrom.id)} وصوله بنفسه`)}</span>}
      </span>) },
    { id: 'by', header: t('Granted by', 'منحه'), width: 160, priority: 'low', list: 'none', cell: (r) => name(r.grantedById) },
    { id: 'used', header: t('Last used', 'آخر استخدام'), width: 150, list: 'meta', sortValue: (r) => r.lastUsed ?? '', cell: (r) => r.lastUsed ? <RelativeTime date={r.lastUsed} locale={lang} /> : <StatusText tone="warning">{t('Never used', 'لم يُستخدم')}</StatusText> },
    ...(!mine ? [{ id: 'rev', header: t('Reviewer', 'المراجع'), width: 160, priority: 'low' as const, list: 'none' as const, cell: (r: ReviewItem) => name(r.reviewerId) }] : []),
    { id: 'decision', header: t('Decision', 'القرار'), width: 190, list: 'trailing', cell: (r) => r.decision
      ? <span className="flex items-center gap-s3"><StatusText tone={r.decision === 'keep' ? 'success' : 'danger'}>{r.decision === 'keep' ? t('Kept', 'أُبقي') : t('Removed', 'أُزيل')}</StatusText>{!done && <TextButton tone="muted" onClick={async () => { await undoItems([r.id]); refresh(); }}>{t('Change', 'تغيير')}</TextButton>}</span>
      : done ? <StatusText tone="muted">{t('No answer', 'دون رد')}</StatusText>
        : <span className="flex items-center gap-s2"><Button size="sm" variant="secondary" onClick={() => decide([r.id], 'keep')}>{t('Keep', 'إبقاء')}</Button><Button size="sm" variant="ghost" onClick={() => decide([r.id], 'remove')}>{t('Remove', 'إزالة')}</Button></span> },
  ];
  return (
    <Async q={q} what={{ en: 'review items', ar: 'عناصر المراجعة' }}>
      {(items) => {
        const rows = (mine ? items.filter((i) => i.reviewerId === user?.id) : items)
          .slice().sort((a, b) => Number(!!a.decision) - Number(!!b.decision) || Number(!!a.lastUsed) - Number(!!b.lastUsed));
        const open = rows.filter((r) => !r.decision).length;
        if (!rows.length) return <EmptyState kind="cleared" locale={lang} headingLevel={2} title={mine ? t('Nothing for you to review.', 'لا شيء لتراجعه.') : t('No items.', 'لا توجد عناصر.')} />;
        return (
          <div className="flex flex-col gap-s3">
            {mine && !done && <p className="m-0 text-body-sm text-fg-secondary">{open ? t(`${open} left. Never used comes first.`, `بقي ${open}، ويظهر غير المستخدم أولًا.`) : t('All decided. Thank you.', 'حُسمت كلها، شكرًا لك.')}</p>}
            <DataTable<ReviewItem> label={t('Review items', 'عناصر المراجعة')} columns={columns} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => `${name(r.holder.id)}, ${bi(r.item)}`} paging="none" locale={lang}
              selectable={!done} selected={selected} onSelectedChange={setSelected}
              bulkActions={done ? undefined : [
                { id: 'keep', label: t('Keep', 'إبقاء'), variant: 'secondary', run: () => decide(selected, 'keep') },
                { id: 'remove', label: t('Remove', 'إزالة'), variant: 'danger', run: () => decide(selected, 'remove') },
              ]} />
          </div>
        );
      }}
    </Async>
  );
}

function Reviewers() {
  const t = useT();
  const lang = useLang();
  const name = useName();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const q = useApi([KEY, 'reviewers'], listReviewers);
  return (
    <Async q={q} what={{ en: 'reviewers', ar: 'المراجعين' }}>
      {(rows) => (
        <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Reviewers', 'المراجعون')}>
          {rows.slice().sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.decided / a.total - b.decided / b.total).map((r) => (
            <li key={r.reviewerId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-s5 gap-y-s2 border-b border-default py-s3h min-[720px]:grid-cols-[220px_minmax(0,1fr)_auto]">
              <Who id={r.reviewerId} detail={r.overdue ? <StatusText tone="warning">{t('Overdue', 'متأخر')}</StatusText> : undefined} />
              <div className="col-span-2 row-start-2 min-[720px]:col-span-1 min-[720px]:row-start-auto">
                <ProgressBar value={r.decided} max={r.total} tone={r.overdue ? 'warning' : 'neutral'} aria-label={t(`${name(r.reviewerId)}: ${r.decided} of ${r.total} decided`, `${name(r.reviewerId)}: حُسم ${r.decided} من ${r.total}`)} locale={lang} />
              </div>
              <span className="col-start-2 row-start-1 min-[720px]:col-start-auto min-[720px]:row-start-auto">
                {r.decided < r.total && (r.remindedAt
                  ? <span className="text-caption text-fg-tertiary">{t('Reminded', 'ذُكّر')} <RelativeTime date={r.remindedAt} locale={lang} tone="inherit" /></span>
                  : <TextButton onClick={async () => { await remindReviewer(r.reviewerId); refresh(); toast({ message: t(`Reminder sent to ${name(r.reviewerId)}`, `أُرسل تذكير إلى ${name(r.reviewerId)}`) }); }}>{t('Remind', 'تذكير')}</TextButton>)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Async>
  );
}

/** P8.3, P8.4: unused grants, grants wider than the builder's scope, orphaned access. */
function Cleanup() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const q = useApi([KEY, 'cleanup'], listCleanup);
  const [pick, setPick] = useState<Record<string, string[]>>({});
  const [confirm, setConfirm] = useState<CleanupItem[] | null>(null);
  const titles = {
    unused: t('Not used in 90 days', 'لم يُستخدم خلال 90 يومًا'),
    over: t('Wider than the builder\'s own scope', 'أوسع من نطاق المنشئ نفسه'),
    orphaned: t('Owner left', 'غادر المالك'),
  };
  const columns: DataTableColumn<CleanupItem>[] = [
    { id: 'holder', header: t('Who', 'صاحب الوصول'), width: 220, list: 'title', cell: (r) => <Who id={r.holder.id} kind={r.holder.kind} /> },
    { id: 'item', header: t('Access', 'الوصول'), width: 260, list: 'meta', cell: (r) => <span className="flex min-w-0 flex-col"><bdi dir="auto">{bi(r.item)}</bdi><span className="text-caption text-fg-tertiary">{bi(r.detail)}</span></span> },
    { id: 'used', header: t('Last used', 'آخر استخدام'), width: 150, list: 'trailing', cell: (r) => r.lastUsed ? <RelativeTime date={r.lastUsed} locale={lang} /> : <span className="text-fg-secondary">{t('Never', 'أبدًا')}</span> },
  ];
  return (
    <Async q={q} what={{ en: 'clean-up suggestions', ar: 'اقتراحات التنظيف' }} isEmpty={(d) => d.length === 0} empty={{ kind: 'cleared', title: t('Nothing to clean up.', 'لا شيء للتنظيف.') }}>
      {(all) => (
        <div className="flex flex-col gap-s7">
          {(['unused', 'over', 'orphaned'] as const).map((s) => {
            const rows = all.filter((c) => c.section === s);
            if (!rows.length) return null;
            return (
              <Section key={s} id={`cl-${s}`} title={titles[s]} count={rows.length}>
                <DataTable<CleanupItem> label={titles[s]} columns={columns} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => `${name(r.holder.id)}, ${bi(r.item)}`} paging="none" locale={lang}
                  selectable selected={pick[s] ?? []} onSelectedChange={(v) => setPick({ ...pick, [s]: v })}
                  bulkActions={[{ id: 'remove', label: t('Remove', 'إزالة'), variant: 'danger', run: () => setConfirm(rows.filter((r) => (pick[s] ?? []).includes(r.id))) }]} />
              </Section>
            );
          })}
          <InlineAlert message={t('Removed access ends at the next step of any running work. Owners are told.', 'ينتهي الوصول المُزال عند الخطوة التالية لأي عمل جارٍ، ويُبلَّغ المالكون.')} />
          <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} locale={lang} tone="danger"
            title={t(`Remove ${confirm?.length ?? 0} grants?`, `إزالة ${confirm?.length ?? 0} من الصلاحيات؟`)}
            confirmLabel={t('Remove', 'إزالة')}
            onConfirm={async () => {
              const ids = confirm!.map((c) => c.id);
              await removeCleanup(ids);
              setPick({}); refresh();
              toast({ message: t(`Removed ${ids.length}. Recorded in the ledger.`, `أُزيل ${ids.length} وسُجّل في السجل.`), tone: 'success' });
            }}>
            {confirm && (
              <ImpactSummary density="inline" heading={false} locale={lang} items={[
                { kind: 'people', direction: 'lose', count: confirm.reduce((n, c) => n + c.losers, 0) },
                { kind: 'agents', direction: 'affected', count: confirm.filter((c) => c.holder.kind === 'agent').length },
              ]} />
            )}
          </Dialog>
        </div>
      )}
    </Async>
  );
}
