import { useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router';
import {
  Avatar, DataTable, Dialog, EmptyState, Field, IdText, ImpactSummary, InlineAlert, NumberInput, PageHeader, Radio, RelativeTime, StatusText, Tabs, TabsPanel,
  useToast, type DataTableColumn, type MenuEntry,
} from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { RETENTION_DAYS, archiveAgents, listLifecycle, restoreAgent } from './api';
import { Page, connectorName, daysAgo, inactive, statusTone, useCanAct, useNames, useRefresh, useWords } from './shared';
import type { RegAgent } from './types';

type TabId = 'unused' | 'drafts' | 'review' | 'expiring' | 'archived';

/** A14 Lifecycle oversight: unused agents, never published drafts, review due, expiring versions, archive in bulk with notice, restore in retention. */
export function LifecycleScreen() {
  const t = useT();
  const q = useApi(['registry-lifecycle'], listLifecycle);
  return (
    <Page title={t('Lifecycle', 'دورة الحياة')}>
      <Async q={q} what={{ en: 'agents', ar: 'الوكلاء' }} isEmpty={(d) => d.length === 0}
        empty={{ kind: 'first-use', title: t('No agents yet', 'لا يوجد وكلاء بعد'), description: t('Stale and unused agents show here once agents exist.', 'تظهر هنا الوكلاء غير المستخدمة بعد إنشاء وكلاء.') }}>
        {(d) => <Body all={d} />}
      </Async>
    </Page>
  );
}

function Body({ all }: { all: RegAgent[] }) {
  const nav = useNavigate();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const w = useWords();
  const toast = useToast();
  const refresh = useRefresh();
  const { canAct, me } = useCanAct();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') ?? 'unused') as TabId;
  const [days, setDays] = useState<number | null>(30);
  const [sel, setSel] = useState<string[]>(() => params.get('select')?.split(',') ?? []);
  const [archiveOpen, setArchiveOpen] = useState(() => !!params.get('select'));
  const [notice, setNotice] = useState('14');
  const [restore, setRestore] = useState<RegAgent | null>(null);
  const [restored, setRestored] = useState<{ agent: RegAgent; missing: string[] } | null>(null);
  const n = days ?? 30;

  const sets = useMemo(() => ({
    unused: all.filter((a) => (a.status === 'live' || a.status === 'paused' || a.status === 'unreachable') && daysAgo(a.lastRun) >= n),
    drafts: all.filter((a) => (a.status === 'draft' || a.status === 'testing') && !a.publishedAt && daysAgo(a.createdAt) >= 30),
    review: all.filter((a) => a.reviewDue && a.status !== 'archived' && daysAgo(a.reviewDue) > -14),
    expiring: all.filter((a) => a.versionExpires && a.status !== 'archived'),
    archived: all.filter((a) => a.status === 'archived'),
  }), [all, n]);
  const rows = sets[tab];

  const agentCell: DataTableColumn<RegAgent> = { id: 'name', header: t('Agent', 'الوكيل'), width: 260, list: 'title', sortValue: (a) => bi(a.name),
    cell: (a) => <span className="flex min-w-0 items-center gap-s3"><Avatar kind="agent" size="sm" name={bi(a.name)} agentId={a.id} decorative /><bdi dir="auto" className="truncate">{bi(a.name)}</bdi></span> };
  const owner: DataTableColumn<RegAgent> = { id: 'owner', header: t('Owner', 'المالك'), width: 170, list: 'meta', sortValue: (a) => name(a.ownerId),
    cell: (a) => (inactive(a.ownerId) ? <StatusText tone="danger">{t('No owner', 'بلا مالك')}</StatusText> : name(a.ownerId)) };
  const builder: DataTableColumn<RegAgent> = { id: 'builder', header: t('Builder', 'الباني'), width: 160, list: 'meta', sortValue: (a) => name(a.builderId), cell: (a) => name(a.builderId) };
  const status: DataTableColumn<RegAgent> = { id: 'status', header: t('Status', 'الحالة'), width: 150, list: 'trailing', cell: (a) => <StatusText tone={statusTone(a.status)}>{w.status[a.status]}</StatusText> };
  const time = (id: string, header: string, get: (a: RegAgent) => string | undefined, empty: string, tense?: 'future'): DataTableColumn<RegAgent> => ({
    id, header, width: 150, list: 'none', sortValue: (a) => get(a) ?? '', cell: (a) => (get(a) ? <RelativeTime date={get(a)} locale={lang} tense={tense ?? 'auto'} tone="inherit" /> : <span className="text-fg-tertiary">{empty}</span>),
  });
  const cols: Record<TabId, DataTableColumn<RegAgent>[]> = {
    unused: [agentCell, owner, builder, time('last', t('Last run', 'آخر تشغيل'), (a) => a.lastRun, t('Never', 'لم يعمل')), status],
    drafts: [agentCell, builder, owner, time('created', t('Created', 'أُنشئ'), (a) => a.createdAt, ''), { id: 'v', header: t('Version', 'الإصدار'), width: 100, list: 'none', cell: (a) => <IdText value={`v${a.version}`} copyable={false} /> }, status],
    review: [agentCell, owner, { id: 'rev', header: t('Reviewer', 'المراجع'), width: 160, list: 'meta', cell: (a) => (a.reviewerId ? name(a.reviewerId) : <StatusText tone="warning">{t('Not set', 'غير محدد')}</StatusText>) },
      { id: 'due', header: t('Review due', 'موعد المراجعة'), width: 170, list: 'trailing', sortValue: (a) => a.reviewDue ?? '',
        cell: (a) => (daysAgo(a.reviewDue) >= 0 ? <StatusText tone="warning" detail={<RelativeTime date={a.reviewDue} locale={lang} tone="inherit" />}>{t('Overdue', 'متأخرة')}</StatusText> : <RelativeTime date={a.reviewDue} locale={lang} tense="future" tone="inherit" />) }],
    expiring: [agentCell, owner, { id: 'v', header: t('Version', 'الإصدار'), width: 100, list: 'none', cell: (a) => <IdText value={`v${a.version}`} copyable={false} /> },
      { id: 'why', header: t('Why', 'السبب'), width: 280, list: 'meta', cell: (a) => (a.versionExpires ? bi(a.versionExpires.why) : '') },
      time('exp', t('Expires', 'ينتهي'), (a) => a.versionExpires?.at, '', 'future')],
    archived: [agentCell, owner, time('arch', t('Archived', 'أُرشف'), (a) => a.archivedAt, ''), { id: 'by', header: t('By', 'بواسطة'), width: 150, list: 'meta', cell: (a) => name(a.archivedBy) },
      { id: 'keep', header: t('Restore until', 'الاستعادة حتى'), width: 170, list: 'trailing', sortValue: (a) => daysAgo(a.archivedAt),
        cell: (a) => { const left = RETENTION_DAYS - daysAgo(a.archivedAt); return left > 0 ? <span className="tabular-nums">{t(`${left} days left`, `باقٍ ${left} يومًا`)}</span> : <StatusText tone="muted">{t('Past retention', 'تجاوز مدة الاحتفاظ')}</StatusText>; } }],
  };
  const actions = (a: RegAgent): MenuEntry[] | undefined => {
    if (!canAct) return undefined;
    if (tab === 'archived') {
      const ok = RETENTION_DAYS - daysAgo(a.archivedAt) > 0;
      return [{ label: t('Restore', 'استعادة'), disabled: !ok, reason: ok ? undefined : t(`Archived over ${RETENTION_DAYS} days ago`, `أُرشف قبل أكثر من ${RETENTION_DAYS} يومًا`), onSelect: () => setRestore(a) }];
    }
    return [{ label: t('Open', 'فتح'), href: `/admin/agents/${a.id}` }, { type: 'separator' }, { label: t('Archive after notice', 'أرشفة بعد إشعار'), tone: 'danger', onSelect: () => { setSel([a.id]); setArchiveOpen(true); } }];
  };

  const tabs = [
    { value: 'unused', label: t('Unused', 'غير مستخدمة'), count: sets.unused.length },
    { value: 'drafts', label: t('Never published', 'لم تُنشر'), count: sets.drafts.length },
    { value: 'review', label: t('Review due', 'مراجعة مستحقة'), count: sets.review.length },
    { value: 'expiring', label: t('Expiring versions', 'إصدارات تنتهي'), count: sets.expiring.length },
    { value: 'archived', label: t('Archived', 'المؤرشفة'), count: sets.archived.length },
  ];
  const selected = all.filter((a) => sel.includes(a.id));
  const empty: Record<TabId, string> = {
    unused: t(`Every agent ran in the last ${n} days`, `عملت كل الوكلاء خلال آخر ${n} يومًا`), drafts: t('No old drafts', 'لا مسودات قديمة'),
    review: t('No reviews due', 'لا مراجعات مستحقة'), expiring: t('No versions expiring', 'لا إصدارات تنتهي قريبًا'), archived: t('Nothing archived', 'لا شيء مؤرشف'),
  };

  return (
    <>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Lifecycle', 'دورة الحياة')} facts={[
        { label: t('Unused', 'غير مستخدمة'), value: sets.unused.length, numeric: true },
        { label: t('Never published', 'لم تُنشر'), value: sets.drafts.length, numeric: true },
        { label: t('Review due', 'مراجعة مستحقة'), value: sets.review.length, numeric: true },
        { label: t('Restore window', 'مدة الاستعادة'), value: t(`${RETENTION_DAYS} days`, `${RETENTION_DAYS} يومًا`) },
      ]} />
      <div className="mt-s6">
        <Tabs items={tabs} value={tab} onValueChange={(v) => { setSel([]); setParams({ tab: v }, { replace: true }); }} label={t('Lifecycle views', 'عروض دورة الحياة')}>
          {(Object.keys(sets) as TabId[]).map((id) => (
            <TabsPanel key={id} value={id}>
              {id === tab && (
                <DataTable label={tabs.find((x) => x.value === id)!.label} columns={cols[id]} rows={rows} getRowId={(a) => a.id} rowLabel={(a) => bi(a.name)}
                  onNavigate={nav} rowHref={id === 'archived' ? undefined : (a) => `/admin/agents/${a.id}`} rowActions={actions} paging="none" locale={lang}
                  selectable={canAct && id !== 'archived'} selected={sel} onSelectedChange={setSel}
                  bulkActions={[{ id: 'archive', label: t(`Archive ${sel.length} agents`, `أرشفة ${sel.length} وكلاء`), variant: 'danger', run: () => setArchiveOpen(true) }]}
                  toolbar={id === 'unused' ? (
                    <div className="flex items-end gap-s3 py-s3">
                      <Field label={t('Unused for at least', 'غير مستخدم منذ')} locale={lang}>
                        <NumberInput format="integer" value={days} onValueChange={setDays} min={7} max={365} unit={t('days', 'يومًا')} steppers
                          decreaseLabel={t('Fewer days', 'أيام أقل')} increaseLabel={t('More days', 'أيام أكثر')} step={7} locale={lang} />
                      </Field>
                    </div>
                  ) : undefined}
                  empty={<EmptyState kind="cleared" title={empty[id]} locale={lang} />} />
              )}
            </TabsPanel>
          ))}
        </Tabs>
      </div>

      <Dialog open={archiveOpen} onOpenChange={(o) => { setArchiveOpen(o); if (!o) { const p = new URLSearchParams(params); p.delete('select'); setParams(p, { replace: true }); } }}
        tone="danger" locale={lang}
        title={t(`Archive ${selected.length} agents?`, `أرشفة ${selected.length} وكلاء؟`)}
        description={t('Owners are told first. History and ledger stay.', 'يُبلَّغ المالكون أولًا، ويبقى السجل والتاريخ.')}
        confirmLabel={notice === '0' ? t('Archive now', 'أرشفة الآن') : t('Tell owners and schedule', 'إبلاغ المالكين وجدولة')}
        confirmDisabled={!selected.length}
        onConfirm={() => archiveAgents(sel, me, Number(notice)).then(async (count) => {
          await refresh('registry-lifecycle', 'registry');
          toast.show({ tone: 'success', message: notice === '0' ? t(`${count} agents archived.`, `أُرشف ${count} وكلاء.`) : t(`${count} owners told. Archive in ${notice} days.`, `أُبلغ ${count} مالكين، والأرشفة بعد ${notice} يومًا.`) });
          setSel([]);
        })}>
        <div className="flex flex-col gap-s5">
          <p className="text-body-sm">{selected.map((a) => bi(a.name)).join(t(', ', '، '))}</p>
          <ImpactSummary density="inline" heading={false} locale={lang} items={[
            { kind: 'agents', direction: 'stop', count: selected.length },
            { kind: 'people', direction: 'affected', count: new Set(selected.map((a) => a.ownerId)).size, text: t('owners told', 'مالكون يُبلَّغون') },
          ]} />
          <Field as="group" label={t('Notice period', 'مدة الإشعار')} locale={lang}>
            <Radio value={notice} onValueChange={setNotice} options={[
              { value: '14', label: t('14 days', '14 يومًا') }, { value: '30', label: t('30 days', '30 يومًا') },
              { value: '0', label: t('Archive now', 'أرشفة الآن'), hint: t('Only for agents with no owner', 'فقط للوكلاء بلا مالك'), disabled: !selected.every((a) => inactive(a.ownerId)) },
            ]} />
          </Field>
        </div>
      </Dialog>

      <Dialog open={!!restore} onOpenChange={(o) => { if (!o) setRestore(null); }} locale={lang}
        title={restore ? t(`Restore ${bi(restore.name)}?`, `استعادة ${bi(restore.name)}؟`) : ''}
        description={t('It comes back paused. Its scope is checked again and the owner must accept it.', 'يعود موقوفًا مؤقتًا، ويُفحص نطاقه مجددًا، ويجب أن يقبله المالك.')}
        confirmLabel={t('Restore agent', 'استعادة الوكيل')}
        onConfirm={() => { if (!restore) return; const x = restore; return restoreAgent(x.id, me).then(async (r) => { await refresh('registry-lifecycle', 'registry'); setRestored(r); }); }} />

      <Dialog open={!!restored} onOpenChange={(o) => { if (!o) setRestored(null); }} locale={lang} size="sm"
        title={restored ? t(`${bi(restored.agent.name)} restored, paused`, `استُعيد ${bi(restored.agent.name)} موقوفًا مؤقتًا`) : ''}
        description={restored ? t(`${name(restored.agent.ownerId)} is asked to accept it.`, `طُلب من ${name(restored.agent.ownerId)} قبوله.`) : undefined}>
        {restored && (restored.missing.length
          ? <InlineAlert tone="warning" locale={lang} message={t(`Missing from current scope: ${restored.missing.map(connectorName).join(', ')}. It can't use these until they are granted again.`, `غير متاح في النطاق الحالي: ${restored.missing.map(connectorName).join('، ')}، ولن يستخدمها حتى تُمنح مجددًا.`)} />
          : <p className="text-body-sm">{t('Scope matches current access.', 'نطاقه يطابق الصلاحيات الحالية.')}</p>)}
      </Dialog>
    </>
  );
}
