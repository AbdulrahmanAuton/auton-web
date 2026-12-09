import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Dialog, Field, ImpactSummary, InlineAlert, ListRow, RelativeTime, Select, StatusText } from '@auton/ui';
import { useSession } from '../../app/session';
import { useBi, useLang, useT } from '../../lib/i18n';
import { deleteAgent, setReviewBy, setStatus } from './api';
import { PartHeader, useDraft } from './Editor';
import { H, Section, useAct, useWords } from './ui';

/** Archive, delete and review (B17, D15 stand-in: hard delete only after archive, type the name). */
export function LifecyclePage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const nav = useNavigate();
  const act = useAct();
  const { has } = useSession();
  const { a, canEdit, isOwner } = useDraft();
  const [dlg, setDlg] = useState<'pause' | 'archive' | 'delete' | null>(null);
  const may = canEdit || isOwner || has('admin');
  const due = a.reviewBy ? (+new Date(a.reviewBy) - Date.now()) / (24 * H) : null;
  const kinds = { workflow: t('workflow', 'سير عمل'), agent: t('agent', 'وكيل'), channel: t('channel', 'قناة'), schedule: t('schedule', 'جدولة') };
  return (
    <>
      <PartHeader title={t('Lifecycle', 'دورة الحياة')}>
        <p className="m-0 text-body-sm text-fg-secondary">{w.status[a.status][0]}{a.archivedAt && <> · {t('archived', 'أُرشف')} <RelativeTime date={a.archivedAt} locale={lang} tone="inherit" /></>}</p>
      </PartHeader>

      <Section title={t('Review date', 'تاريخ المراجعة')} id="review" first>
        {due != null && due < 14 && <InlineAlert tone="warning" locale={lang} message={<>{t('Review due', 'تستحق المراجعة')} <RelativeTime date={a.reviewBy!} locale={lang} tone="inherit" tense="future" />{t('. Confirm it is still needed, or archive it.', '. أكّد أنه ما زال مطلوبًا أو أرشفه.')}</>}
          action={may ? { label: t('Still needed', 'ما زال مطلوبًا'), onSelect: () => act(() => setReviewBy(a.id, new Date(Date.now() + 180 * 24 * H).toISOString()), t('Next review in 6 months.', 'المراجعة التالية بعد 6 أشهر.')) } : undefined} />}
        <Field label={t('Review every', 'المراجعة كل')} locale={lang}>
          <Select value="180" disabled={!may} onChange={(e) => act(() => setReviewBy(a.id, new Date(Date.now() + Number(e.target.value) * 24 * H).toISOString()), t('Review date saved.', 'حُفظ تاريخ المراجعة.'))}>
            <option value="90">{t('3 months', '3 أشهر')}</option><option value="180">{t('6 months', '6 أشهر')}</option><option value="365">{t('12 months', '12 شهرًا')}</option>
          </Select>
        </Field>
      </Section>

      <Section title={t('What depends on it', 'ما يعتمد عليه')} id="deps" count={a.dependants.length}>
        {a.dependants.length ? (
          <>
            <ImpactSummary locale={lang} density="inline" items={[{ kind: 'agents', direction: 'stop', count: a.dependants.length, severity: 'warning' }]} />
            <ul className="m-0 flex list-none flex-col p-0">
              {a.dependants.map((d) => <ListRow key={d.id} locale={lang} title={bi(d.name)} meta={[kinds[d.kind]]} href={d.href} />)}
            </ul>
          </>
        ) : <p className="m-0 text-body-sm text-fg-secondary">{t('Nothing depends on it.', 'لا شيء يعتمد عليه.')}</p>}
      </Section>

      <Section title={t('Stop or remove', 'الإيقاف أو الإزالة')} id="stop">
        {a.status === 'archived' ? (
          <div className="flex flex-wrap items-center gap-s4">
            <Button variant="primary" disabled={!may} onClick={() => act(() => setStatus(a.id, 'published'), (x) => (x.status === 'paused' ? t('Restored paused: some tools or libraries are no longer available.', 'استُعيد موقوفًا: بعض الأدوات أو المكتبات لم تعد متاحة.') : t('Restored and live.', 'استُعيد ويعمل.')))}>{t('Restore', 'استعادة')}</Button>
            <Button variant="danger" disabled={!may} onClick={() => setDlg('delete')}>{t('Delete for good', 'حذف نهائي')}</Button>
          </div>
        ) : (
          <div className="flex flex-col gap-s3">
            <div className="flex flex-wrap items-center gap-s4">
              {a.status === 'paused'
                ? <Button variant="secondary" disabled={!may} onClick={() => act(() => setStatus(a.id, 'published'), t('Resumed.', 'استُؤنف.'))}>{t('Resume', 'استئناف')}</Button>
                : a.liveVersion && <Button variant="secondary" disabled={!may} onClick={() => setDlg('pause')}>{t('Pause', 'إيقاف مؤقت')}</Button>}
              <Button variant="secondary" disabled={!may} onClick={() => setDlg('archive')} data-open="archive">{t('Archive', 'أرشفة')}</Button>
            </div>
            <StatusText tone="muted">{t('Delete is open after archiving.', 'يتاح الحذف بعد الأرشفة.')}</StatusText>
          </div>
        )}
      </Section>

      <Dialog open={dlg === 'pause'} onOpenChange={(o) => !o && setDlg(null)} locale={lang} title={t(`Pause ${bi(a.name)}?`, `إيقاف ${bi(a.name)} مؤقتًا؟`)}
        description={t('Runs in progress finish. Schedules and events wait. People see it as paused.', 'تكتمل العمليات الجارية، وتنتظر الجدولة والأحداث، ويراه الآخرون متوقفًا.')}
        confirmLabel={t('Pause', 'إيقاف مؤقت')} onConfirm={() => act(() => setStatus(a.id, 'paused'), t('Paused.', 'أُوقف مؤقتًا.'))} />
      <Dialog open={dlg === 'archive'} onOpenChange={(o) => !o && setDlg(null)} locale={lang} title={t(`Archive ${bi(a.name)}?`, `أرشفة ${bi(a.name)}؟`)}
        description={t(`It stops for everyone. ${a.dependants.length} things that depend on it stop too. History, versions and decisions are kept, and you can restore it.`, `يتوقف للجميع، ويتوقف معه ${a.dependants.length} مما يعتمد عليه. يُحتفظ بالسجل والإصدارات والقرارات، ويمكنك استعادته.`)}
        confirmLabel={t('Archive', 'أرشفة')} onConfirm={() => act(() => setStatus(a.id, 'archived'), t('Archived.', 'أُرشف.'))} />
      <Dialog open={dlg === 'delete'} onOpenChange={(o) => !o && setDlg(null)} tone="danger" locale={lang} title={t(`Delete ${bi(a.name)} for good?`, `حذف ${bi(a.name)} نهائيًا؟`)}
        description={t('Drafts, versions and eval sets are removed. The audit ledger keeps its entries. This cannot be undone.', 'تُحذف المسودات والإصدارات ومجموعات الاختبار، ويحتفظ سجل التدقيق بقيوده. لا يمكن التراجع.')}
        confirmText={bi(a.name)} confirmLabel={t('Delete agent', 'حذف الوكيل')}
        onConfirm={() => act(() => deleteAgent(a.id), t('Deleted.', 'حُذف.')).then(() => nav('/build'))} />
    </>
  );
}
