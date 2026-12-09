import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { DataTable, Dialog, EmptyState, IdText, PageHeader, RelativeTime, StatusText, useToast, type DataTableColumn } from '@auton/ui';
import { Shell } from '../../app/Shell';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { listHistory, undoChange, type HistoryRow } from './api';
import { PeopleTabs, useNum, useViewer } from './ui';

/** P3.8, P3.11: assignment, role and membership changes with undo; undo is refused when a later change touched the same items. */
export function History() {
  const t = useT();
  const num = useNum();
  const q = useApi(['people', 'history'], listHistory);
  const rows = q.data ?? [];
  return (
    <Shell title={t('Changes', 'التغييرات')}>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('People', 'الأشخاص')} loading={q.isLoading}
        facts={[
          { label: t('Changes', 'التغييرات'), value: num(rows.length), numeric: true },
          { label: t('Last 7 days', 'آخر 7 أيام'), value: num(rows.filter((r) => Date.now() - Date.parse(r.at) < 7 * 864e5).length), numeric: true },
        ]} />
      <PeopleTabs />
      <div className="mt-s5">
        <Async q={q} what={{ en: 'changes', ar: 'التغييرات' }} empty={{ kind: 'first-use', title: t('No changes yet.', 'لا تغييرات بعد.') }} isEmpty={(d) => d.length === 0}>
          {(d) => <HistoryTable rows={d} />}
        </Async>
      </div>
    </Shell>
  );
}

function HistoryTable({ rows }: { rows: HistoryRow[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const v = useViewer();
  const qc = useQueryClient();
  const toast = useToast();
  const [undo, setUndo] = useState<HistoryRow | null>(null);
  const [refused, setRefused] = useState(false);
  const words = (r: HistoryRow) => {
    const parts = [r.gains ? t(`${r.gains} gained`, `حصل ${r.gains}`) : '', r.losses ? t(`${r.losses} lost`, `فقد ${r.losses}`) : ''].filter(Boolean);
    return parts.length ? parts.join(lang === 'ar' ? '، ' : ', ') : t('No one gained or lost', 'لم يحصل أحد أو يفقد');
  };
  const columns: DataTableColumn<HistoryRow>[] = [
    { id: 'title', header: t('Change', 'التغيير'), width: 380, list: 'title', cell: (r) => <bdi className="truncate">{bi(r.title)}</bdi> },
    { id: 'id', header: t('ID', 'المعرّف'), width: 110, priority: 'low', list: 'none', cell: (r) => <IdText value={r.id} locale={lang} /> },
    { id: 'by', header: t('By', 'بواسطة'), width: 170, list: 'meta', sortValue: (r) => bi(r.byName), cell: (r) => <bdi>{bi(r.byName)}</bdi> },
    { id: 'effect', header: t('Effect', 'الأثر'), width: 170, priority: 'low', list: 'none', cell: words },
    { id: 'at', header: t('When', 'متى'), width: 120, list: 'meta', sortValue: (r) => Date.parse(r.at), cell: (r) => <RelativeTime date={r.at} locale={lang} tone="inherit" /> },
    { id: 'state', header: t('State', 'الحالة'), width: 170, list: 'trailing',
      cell: (r) => (r.undone ? <StatusText tone="muted">{t('Undone', 'تم التراجع')}</StatusText> : r.later ? <StatusText tone="neutral">{t(`Changed by ${r.later.id}`, `غيّره ${r.later.id}`)}</StatusText> : <StatusText tone="success">{t('In force', 'ساري')}</StatusText>) },
  ];
  return (
    <>
      <DataTable label={t('Changes', 'التغييرات')} columns={columns} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => bi(r.title)} locale={lang} pageSize={25}
        defaultSort={{ id: 'at', direction: 'desc' }}
        rowActions={(r) => (!v.isAdmin || r.undone || r.by === 'system' ? undefined : [{ label: t('Undo change', 'التراجع عن التغيير'), onSelect: () => { setRefused(!!r.later); setUndo(r); } }])}
        empty={<EmptyState kind="no-results" title={t('No changes match.', 'لا تغييرات مطابقة.')} locale={lang} />} />
      <Dialog open={!!undo} onOpenChange={(o) => { if (!o) setUndo(null); }} locale={lang}
        title={undo ? t(`Undo ${undo.id}?`, `التراجع عن ${undo.id}؟`) : ''}
        description={undo ? bi(undo.title) : undefined}
        confirmLabel={refused ? undefined : t('Undo change', 'التراجع عن التغيير')} pendingLabel={t('Undoing', 'جارٍ التراجع')}
        alert={refused && undo?.later ? { tone: 'warning', message: t(`Can't undo. ${undo.later.id} by ${undo.later.byName.en} changed the same items later.`, `لا يمكن التراجع. غيّر ${undo.later.id} من ${undo.later.byName.ar} العناصر نفسها لاحقًا.`) } : undefined}
        onConfirm={async () => {
          try {
            await undoChange(undo!.id);
            qc.invalidateQueries({ queryKey: ['people'] });
            toast.show({ tone: 'success', message: t('Change undone.', 'تم التراجع عن التغيير.') });
          } catch (e) {
            if (e instanceof ApiError && e.kind === 'conflict') { setRefused(true); throw new Error(t('A later change touched the same items.', 'غيّر تغيير لاحق العناصر نفسها.')); }
            throw e;
          }
        }}>
        {undo && !refused && <p className="m-0 text-body-sm text-fg-secondary">{words(undo)}. {t('Undo reverses it for everyone it reached.', 'يلغي التراجع أثره لكل من وصل إليه.')}</p>}
      </Dialog>
    </>
  );
}
