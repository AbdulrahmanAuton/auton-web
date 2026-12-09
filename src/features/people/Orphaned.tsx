import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Avatar, DataTable, Dialog, EmptyState, PageHeader, PersonPicker, RelativeTime, StatusText, useToast, type DataTableColumn,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { assignOwner, listOrphans, setInterim, type OrphanRow } from './api';
import { PeopleTabs, useDirectory, useNum, useViewer, useWords } from './ui';

/** A2.4, A2.6, A2.9: agents and other items whose owner left, and naming a new owner or an interim one. */
export function Orphaned() {
  const t = useT();
  const num = useNum();
  const q = useApi(['people', 'orphans'], listOrphans);
  const rows = q.data ?? [];
  return (
    <Shell title={t('Owner needed', 'بحاجة إلى مالك')}>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('People', 'الأشخاص')} loading={q.isLoading}
        facts={[
          { label: t('Agents without an owner', 'وكلاء دون مالك'), value: num(rows.filter((r) => r.kind === 'agent').length), numeric: true },
          { label: t('Other items', 'عناصر أخرى'), value: num(rows.filter((r) => r.kind !== 'agent').length), numeric: true },
        ]} />
      <PeopleTabs />
      <div className="mt-s5">
        <Async q={q} what={{ en: 'items without an owner', ar: 'العناصر دون مالك' }}
          empty={{ kind: 'cleared', title: t('Every agent and item has an owner.', 'لكل وكيل وعنصر مالك.') }} isEmpty={(d) => d.length === 0}>
          {(d) => <OrphanTable rows={d} />}
        </Async>
      </div>
    </Shell>
  );
}

function OrphanTable({ rows }: { rows: OrphanRow[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const v = useViewer();
  const qc = useQueryClient();
  const toast = useToast();
  const dir = useDirectory();
  const [sel, setSel] = useState<string[]>([]);
  const [dialog, setDialog] = useState<{ ids: string[]; interim: boolean } | null>(null);
  const [who, setWho] = useState<string | null>(null);

  const state = (r: OrphanRow) => {
    if (r.kind !== 'agent') return <StatusText tone="warning">{t('No owner', 'دون مالك')}</StatusText>;
    if (r.interim) return <StatusText tone="neutral">{t(`Interim: ${r.interim.en}`, `مؤقتًا: ${r.interim.ar}`)}</StatusText>;
    return <StatusText tone="danger">{t('Paused until an owner is named', 'متوقف حتى تعيين مالك')}</StatusText>;
  };
  const columns: DataTableColumn<OrphanRow>[] = [
    { id: 'name', header: t('Item', 'العنصر'), width: 280, list: 'title', sortValue: (r) => bi(r.name),
      cell: (r) => <span className="flex min-w-0 items-center gap-s2">{r.kind === 'agent' && <Avatar kind="agent" agentId={r.agentId} name={bi(r.name)} size="sm" decorative />}<bdi className="truncate">{bi(r.name)}</bdi></span> },
    { id: 'kind', header: t('Kind', 'النوع'), width: 140, list: 'meta', sortValue: (r) => r.kind, cell: (r) => w.holding[r.kind][0] },
    { id: 'former', header: t('Former owner', 'المالك السابق'), width: 190, list: 'meta', cell: (r) => (r.former ? <bdi>{bi(r.former.name)}</bdi> : null) },
    { id: 'left', header: t('Since', 'منذ'), width: 120, priority: 'low', list: 'none', sortValue: (r) => r.former?.leftAt ?? '', cell: (r) => (r.former?.leftAt ? <RelativeTime date={r.former.leftAt} locale={lang} tone="inherit" /> : null) },
    { id: 'state', header: t('State', 'الحالة'), width: 240, list: 'trailing', cell: state },
  ];
  const ids = dialog?.ids ?? [];
  const n = ids.length;
  const name = (id: string) => bi(rows.find((r) => r.id === id)?.name ?? { en: '', ar: '' });

  return (
    <>
      <DataTable label={t('Items without an owner', 'عناصر دون مالك')} columns={columns} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => bi(r.name)} locale={lang}
        selectable={v.isAdmin} selected={sel} onSelectedChange={setSel} paging="none" defaultSort={{ id: 'kind', direction: 'asc' }}
        bulkActions={v.isAdmin ? [{ id: 'owner', label: t(`Name an owner for ${sel.length}`, `تعيين مالك لـ${sel.length}`), run: () => setDialog({ ids: sel, interim: false }) }] : undefined}
        rowActions={(r) => (v.isAdmin ? [
          { label: t('Name a new owner', 'تعيين مالك جديد'), onSelect: () => setDialog({ ids: [r.id], interim: false }) },
          ...(r.kind === 'agent' ? [{ label: t('Name an interim owner', 'تعيين مالك مؤقت'), onSelect: () => setDialog({ ids: [r.id], interim: true }) }] : []),
          ...(r.former ? [{ label: t('Open former owner', 'فتح المالك السابق'), href: `/admin/people/${r.former.id}` }] : []),
        ] : undefined)}
        empty={<EmptyState kind="cleared" title={t('Every agent and item has an owner.', 'لكل وكيل وعنصر مالك.')} locale={lang} />} />
      <Dialog open={!!dialog} onOpenChange={(o) => { if (!o) { setDialog(null); setWho(null); } }} locale={lang}
        title={dialog?.interim ? t(`Interim owner for ${n === 1 ? name(ids[0]) : n}`, `مالك مؤقت لـ${n === 1 ? name(ids[0]) : n}`) : n === 1 ? t(`New owner for ${name(ids[0])}`, `مالك جديد لـ${name(ids[0])}`) : t(`New owner for ${n} items`, `مالك جديد لـ${n} عناصر`)}
        description={dialog?.interim ? t('The agent runs again under them until a permanent owner is named.', 'يعود الوكيل للعمل تحت إشرافه حتى يُعيَّن مالك دائم.') : t('Agents wait for the new owner to accept, then run again.', 'ينتظر الوكيل قبول المالك الجديد ثم يعود للعمل.')}
        confirmLabel={dialog?.interim ? t('Name interim owner', 'تعيين المالك المؤقت') : t('Name owner', 'تعيين المالك')} confirmDisabled={!who} pendingLabel={t('Saving', 'جارٍ الحفظ')}
        onConfirm={async () => {
          if (!who) return;
          if (dialog?.interim) await setInterim(ids, who); else await assignOwner(ids, who);
          qc.invalidateQueries({ queryKey: ['people'] });
          setSel([]);
          toast.show({ tone: 'success', message: dialog?.interim ? t('Interim owner named.', 'عُيّن المالك المؤقت.') : t(`Owner named for ${n}.`, `عُيّن مالك لـ${n}.`) });
          setWho(null);
        }}>
        <PersonPicker label={t('Owner', 'المالك')} entries={dir.people} value={who} onValueChange={(x) => setWho(x as string | null)} status={dir.status} onRetry={dir.retry}
          hint={t('One person owns each agent.', 'لكل وكيل مالك واحد.')} locale={lang} />
      </Dialog>
    </>
  );
}
