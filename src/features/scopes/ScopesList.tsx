import { useMemo, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import {
  Button, DataTable, EmptyState, FilterBar, InlineAlert, PageHeader, RelativeTime, SearchField, StatusText, type DataTableColumn, type FilterValue,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { KEY, listScopes } from './api';
import { isForced, SubNav, useWords, Who } from './parts';
import type { Scope } from './types';

/** P4, P5: every scope as a tree from the organisation baseline down, with its owner, reach and state. */
export function ScopesList() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const { has } = useSession();
  const w = useWords();
  const q = useApi([KEY, 'scopes'], listScopes);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<FilterValue>({});
  const canCreate = has('admin', 'team_admin');

  return (
    <Shell title={t('Scopes', 'النطاقات')} breadcrumbs={[{ label: t('Access', 'الوصول') }, { label: t('Scopes', 'النطاقات') }]}>
      <PageHeader
        title={t('Scopes', 'النطاقات')}
        actions={canCreate ? <Button variant="primary" iconStart={Plus} onClick={() => nav('/access/scopes/new')}>{t('New scope', 'نطاق جديد')}</Button> : undefined}
      />
      <SubNav label={t('Scopes views', 'عروض النطاقات')} value="list" items={[
        { value: 'list', label: t('All scopes', 'كل النطاقات'), href: '/access/scopes' },
        { value: 'layers', label: t('Layers and exceptions', 'الطبقات والاستثناءات'), href: '/access/layers' },
      ]} />
      <div className="mt-s5 flex flex-col gap-s4">
        {isForced('stale') && <InlineAlert tone="warning" message={t('Group membership last synced 3 hours ago. Assigned counts may change.', 'آخر مزامنة لعضوية المجموعات قبل 3 ساعات، وقد تتغير أعداد الإسناد.')} locale={lang} />}
        <Async q={q} what={{ en: 'scopes', ar: 'النطاقات' }}>
          {(scopes) => {
            const baseline = scopes.find((s) => s.layer === 'baseline');
            if (scopes.length === 1 && baseline && baseline.entries.length === 0) {
              return (
                <EmptyState kind="first-use" locale={lang}
                  title={t('Baseline allows nothing yet.', 'النطاق الأساسي لا يسمح بشيء بعد.')}
                  description={t('Add the first models and tools. Agents can run once it does.', 'أضف أول النماذج والأدوات، وستعمل الوكلاء بعدها.')}
                  action={has('admin') ? { label: t('Edit baseline', 'تعديل النطاق الأساسي'), onSelect: () => nav(`/access/scopes/${baseline.id}?edit=1`), variant: 'primary' } : undefined} />
              );
            }
            return <ScopeTable scopes={scopes} query={query} setQuery={setQuery} filters={filters} setFilters={setFilters} bi={bi} w={w} />;
          }}
        </Async>
      </div>
    </Shell>
  );
}

function ScopeTable({ scopes, query, setQuery, filters, setFilters, bi, w }: {
  scopes: Scope[]; query: string; setQuery: (s: string) => void; filters: FilterValue; setFilters: (f: FilterValue) => void;
  bi: ReturnType<typeof useBi>; w: ReturnType<typeof useWords>;
}) {
  const nav = useNavigate();
  const t = useT();
  const lang = useLang();
  // Tree order: baseline, then each department followed by its teams.
  const ordered = useMemo(() => {
    const out: { s: Scope; depth: number }[] = [];
    const walk = (parent: string | undefined, depth: number) => {
      scopes.filter((s) => s.parentId === parent).sort((a, b) => (a.status === b.status ? 0 : a.status === 'retired' ? 1 : -1)).forEach((s) => { out.push({ s, depth }); walk(s.id, depth + 1); });
    };
    walk(undefined, 0);
    return out;
  }, [scopes]);
  const rows = ordered.filter(({ s }) =>
    (!query || bi(s.name).toLowerCase().includes(query.toLowerCase())) &&
    (!filters.layer?.length || filters.layer.includes(s.layer)) &&
    (!filters.status?.length || filters.status.includes(s.status === 'retired' ? 'retired' : s.entries.some((e) => e.missing) ? 'missing' : 'active')));
  const filtered = !!query || Object.values(filters).some((v) => v.length);

  const status = (s: Scope) => s.status === 'retired' ? <StatusText tone="muted">{t('Retired', 'موقوف')}</StatusText>
    : s.entries.some((e) => e.missing) ? <StatusText tone="warning">{t('Item missing', 'عنصر مفقود')}</StatusText>
      : s.pendingChangeId ? <StatusText>{t('Change waiting', 'تغيير بانتظار الاعتماد')}</StatusText>
        : <StatusText tone="success">{t('Active', 'نشط')}</StatusText>;

  type R = { s: Scope; depth: number };
  const columns: DataTableColumn<R>[] = [
    { id: 'name', header: t('Scope', 'النطاق'), width: 300, list: 'title', sortValue: (r) => bi(r.s.name),
      cell: ({ s, depth }) => (
        <span className="flex min-w-0 flex-col min-[720px]:ps-[calc(var(--depth)*var(--space-4))]" style={{ '--depth': depth } as CSSProperties}>
          <bdi dir="auto" className="truncate text-fg-primary">{bi(s.name)}</bdi>
          {s.layer === 'baseline' && <span className="text-caption text-fg-tertiary">{t('Ceiling for every scope', 'الحد الأعلى لكل النطاقات')}</span>}
        </span>
      ) },
    { id: 'layer', header: t('Layer', 'الطبقة'), width: 120, list: 'meta', sortValue: (r) => r.s.layer, cell: (r) => w.layer[r.s.layer] },
    { id: 'owner', header: t('Owner', 'المالك'), width: 200, list: 'meta', cell: (r) => <Who id={r.s.ownerId} /> },
    { id: 'assigned', header: t('Assigned to', 'مُسند إلى'), width: 120, align: 'end', priority: 'low', list: 'none', sortValue: (r) => r.s.assignments.length, cell: (r) => <span className="tabular-nums">{r.s.assignments.length}</span> },
    { id: 'agents', header: t('Agents', 'الوكلاء'), width: 100, align: 'end', priority: 'low', list: 'none', sortValue: (r) => r.s.agentIds.length, cell: (r) => <span className="tabular-nums">{r.s.agentIds.length}</span> },
    { id: 'changed', header: t('Changed', 'آخر تغيير'), width: 130, priority: 'low', list: 'none', sortValue: (r) => r.s.changedAt, cell: (r) => <RelativeTime date={r.s.changedAt} locale={lang} tone="inherit" /> },
    { id: 'status', header: t('Status', 'الحالة'), width: 190, list: 'trailing', cell: (r) => status(r.s) },
  ];

  return (
    <DataTable<R>
      label={t('Scopes', 'النطاقات')} columns={columns} rows={rows} getRowId={(r) => r.s.id} rowLabel={(r) => bi(r.s.name)} locale={lang}
      onNavigate={nav} rowHref={(r) => `/access/scopes/${r.s.id}`} paging="none"
      toolbar={
        <FilterBar
          label={t('Filter scopes', 'تصفية النطاقات')} locale={lang}
          search={<SearchField placeholder={t('Search scopes', 'البحث في النطاقات')} value={query} onValueChange={setQuery} locale={lang} />}
          filters={[
            { id: 'layer', label: t('Layer', 'الطبقة'), multiple: true, options: (['baseline', 'department', 'team'] as const).map((l) => ({ value: l, label: w.layer[l] })) },
            { id: 'status', label: t('Status', 'الحالة'), multiple: true, options: [{ value: 'active', label: t('Active', 'نشط') }, { value: 'missing', label: t('Item missing', 'عنصر مفقود') }, { value: 'retired', label: t('Retired', 'موقوف') }] },
          ]}
          value={filters} onValueChange={setFilters}
          count={rows.length} total={scopes.length} noun={{ one: t('scope', 'نطاق'), other: t('scopes', 'نطاقات') }}
          partial={isForced('partial') ? { label: t('Agent counts unavailable', 'أعداد الوكلاء غير متاحة'), detail: t('The registry did not answer. Showing scopes only.', 'لم يستجب السجل، وتظهر النطاقات فقط.') } : undefined}
        />
      }
      empty={filtered ? <EmptyState kind="no-results" locale={lang} title={t('No scopes match.', 'لا توجد نطاقات مطابقة.')} action={{ label: t('Clear filters', 'مسح عوامل التصفية'), onSelect: () => { setQuery(''); setFilters({}); }, variant: 'text' }} /> : undefined}
    />
  );
}
