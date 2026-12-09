import { DataTable, RelativeTime, Select, StatusText, Switch, type DataTableColumn } from '@auton/ui';
import { CONNECTORS } from '../../api/fixtures/org';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { SyncSetting, Values } from './types';
import { Block, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useDraft } from './ui';

type S = { sync: SyncSetting[]; lanes: { deletionsFirst: boolean; permissionsFirst: boolean } };
const SCHEDULE: Record<SyncSetting['schedule'], Bi> = { '15m': { en: 'Every 15 minutes', ar: 'كل 15 دقيقة' }, '1h': { en: 'Every hour', ar: 'كل ساعة' }, '6h': { en: 'Every 6 hours', ar: 'كل 6 ساعات' }, daily: { en: 'Daily at 2:00 AM', ar: 'يوميًا 2:00 صباحًا' } };
const FRESH: Record<SyncSetting['freshness'], Bi> = { '1h': { en: '1 hour', ar: 'ساعة واحدة' }, '6h': { en: '6 hours', ar: '6 ساعات' }, '24h': { en: '24 hours', ar: '24 ساعة' } };

/** P11.5: sync schedules, priority lanes for deletions and permission changes, freshness targets per connector. */
export function SyncSettings() {
  const t = useT();
  const q = useApi(['settings', 'sync'], api.getSync);
  return (
    <SettingsPage id="sync" title={t('Data sync', 'مزامنة البيانات')} loading={q.isLoading}
      facts={q.data ? [
        { label: t('Connectors', 'الموصلات'), value: String(q.data.sync.length), numeric: true },
        { label: t('Behind target', 'متأخرة عن الهدف'), value: String(q.data.sync.filter((s) => s.behind).length), numeric: true },
      ] : undefined}
    >
      <Async q={q} what={{ en: 'sync settings', ar: 'إعدادات المزامنة' }}>
        {(d) => <Body saved={{ sync: d.sync, lanes: d.lanes }} version={d.version} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ saved, version }: { saved: S; version: number }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('sync');
  const { draft, update, reset } = useDraft(saved);
  if (!draft) return null;
  const ro = access.mode === 'read';
  const name = (id: string) => CONNECTORS.find((c) => c.id === id)?.name ?? id;
  const set = (id: string, patch: Partial<SyncSetting>) => update((d) => ({ ...d, sync: d.sync.map((x) => (x.connectorId === id ? { ...x, ...patch } : x)) }));
  const flat = (s: S): Values => ({
    deletionsFirst: s.lanes.deletionsFirst, permissionsFirst: s.lanes.permissionsFirst,
    ...Object.fromEntries(s.sync.map((x) => [x.connectorId, { en: `${SCHEDULE[x.schedule].en}, target ${FRESH[x.freshness].en}`, ar: `${SCHEDULE[x.schedule].ar}، الهدف ${FRESH[x.freshness].ar}` }])),
  });
  const cols: DataTableColumn<SyncSetting>[] = [
    { id: 'c', header: t('Connector', 'الموصل'), cell: (r) => name(r.connectorId), sortValue: (r) => name(r.connectorId), list: 'title' },
    { id: 's', header: t('Schedule', 'الجدول'), list: 'meta', cell: (r) => (
      <Select aria-label={t(`Schedule for ${name(r.connectorId)}`, `جدول ${name(r.connectorId)}`)} value={r.schedule} disabled={ro} onChange={(e) => set(r.connectorId, { schedule: e.target.value as SyncSetting['schedule'] })}>
        {(Object.keys(SCHEDULE) as SyncSetting['schedule'][]).map((k) => <option key={k} value={k}>{bi(SCHEDULE[k])}</option>)}
      </Select>) },
    { id: 'f', header: t('Freshness target', 'هدف الحداثة'), list: 'none', cell: (r) => (
      <Select aria-label={t(`Freshness target for ${name(r.connectorId)}`, `هدف حداثة ${name(r.connectorId)}`)} value={r.freshness} disabled={ro} onChange={(e) => set(r.connectorId, { freshness: e.target.value as SyncSetting['freshness'] })}>
        {(Object.keys(FRESH) as SyncSetting['freshness'][]).map((k) => <option key={k} value={k}>{bi(FRESH[k])}</option>)}
      </Select>) },
    { id: 'l', header: t('Last sync', 'آخر مزامنة'), cell: (r) => <RelativeTime date={r.lastSync} locale={lang} />, sortValue: (r) => r.lastSync, priority: 'low', list: 'none' },
    { id: 'h', header: t('Status', 'الحالة'), list: 'trailing', cell: (r) => r.behind ? <StatusText tone="warning">{t('Behind target', 'متأخر عن الهدف')}</StatusText> : <StatusText tone="success">{t('Within target', 'ضمن الهدف')}</StatusText> },
  ];
  return (
    <>
      <ReadOnlyNote access={access} />
      <Block first title={t('Priority lanes', 'المسارات ذات الأولوية')}>
        <div className="flex max-w-[760px] flex-col gap-s4">
          <Switch label={t('Deletions sync first', 'تُزامَن عمليات الحذف أولًا')} hint={t('Deleted documents stop being served at once.', 'تتوقف إتاحة المستندات المحذوفة فورًا.')} checked={draft.lanes.deletionsFirst} disabled={ro}
            onCheckedChange={(v) => update((d) => ({ ...d, lanes: { ...d.lanes, deletionsFirst: v } }))} />
          <Switch label={t('Permission changes sync first', 'تُزامَن تغييرات الصلاحيات أولًا')} checked={draft.lanes.permissionsFirst} disabled={ro}
            onCheckedChange={(v) => update((d) => ({ ...d, lanes: { ...d.lanes, permissionsFirst: v } }))} />
        </div>
      </Block>
      <Block title={t('Connectors', 'الموصلات')}>
        <DataTable label={t('Sync by connector', 'المزامنة حسب الموصل')} columns={cols} rows={draft.sync} getRowId={(r) => r.connectorId} rowLabel={(r) => name(r.connectorId)} locale={lang} />
      </Block>
      <SaveFlow
        area="sync" storeKey="sync" version={version} value={draft} access={access} onDiscard={reset}
        before={flat(saved)} after={flat(draft)}
        fields={[
          { key: 'deletionsFirst', label: { en: 'Deletions sync first', ar: 'تُزامَن عمليات الحذف أولًا' } },
          { key: 'permissionsFirst', label: { en: 'Permission changes sync first', ar: 'تُزامَن تغييرات الصلاحيات أولًا' } },
          ...saved.sync.map((x) => ({ key: x.connectorId, label: { en: name(x.connectorId), ar: name(x.connectorId) } })),
        ]}
        title={{ en: 'Update data sync', ar: 'تحديث مزامنة البيانات' }}
        impact={[{ kind: 'connections', direction: 'affected', count: draft.sync.length }]}
      />
    </>
  );
}
