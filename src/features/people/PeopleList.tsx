import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Button, DataTable, Dialog, EmptyState, Field, FilterBar, InlineAlert, PageHeader, RelativeTime, SearchField, Select, StatusText, Textarea, useToast,
  type DataTableColumn, type FilterValue,
} from '@auton/ui';
import { TEAMS } from '../../api/fixtures/org';
import { forcedState } from '../../api/mock';
import { ROLES, type Role } from '../../api/types';
import { Shell } from '../../app/Shell';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { invitePeople, listGroups, listPeople, saveRoleBatch, addMembers, getSync } from './api';
import type { PersonRow } from './types';
import { PeopleTabs, PersonName, PersonStatus, useNum, useScopeFact, useViewer, useWords } from './ui';

/** A2.1, P2.1, P2.12: everyone with role, team, groups, source, status and last active; filters and bulk actions. */
export function PeopleList() {
  const t = useT();
  const lang = useLang();
  const v = useViewer();
  const q = useApi(['people', 'list', v.id], () => listPeople(v.id));
  const sync = useApi(['people', 'sync'], getSync);
  const scope = useScopeFact();
  const num = useNum();
  const [invite, setInvite] = useState(() => new URLSearchParams(location.search).get('invite') === '1');
  const state = forcedState();
  const rows = q.data ?? [];

  return (
    <Shell title={t('People', 'الأشخاص')}>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')}
        title={t('People', 'الأشخاص')}
        actions={v.isAdmin ? <Button variant="primary" onClick={() => setInvite(true)}>{t('Invite people', 'دعوة أشخاص')}</Button> : undefined}
        loading={q.isLoading}
        facts={[
          { label: t('People', 'الأشخاص'), value: num(rows.length), numeric: true },
          { label: t('Active', 'النشطون'), value: num(rows.filter((r) => r.status === 'active').length), numeric: true },
          ...(scope ? [scope] : []),
          { label: t('Directory', 'الدليل'), value: sync.data ? <span>Entra ID · <RelativeTime date={sync.data.lastSuccess} locale={lang} /></span> : null },
        ]}
      />
      <PeopleTabs />
      <div className="mt-s5">
        <Async q={q} what={{ en: 'people', ar: 'الأشخاص' }}
          empty={{ kind: 'first-use', title: t('No people yet.', 'لا أشخاص بعد.'), description: t('People appear here after the first directory sync.', 'يظهر الأشخاص هنا بعد أول مزامنة للدليل.'), action: v.isAdmin ? { label: t('Invite people', 'دعوة أشخاص'), onSelect: () => setInvite(true), variant: 'primary' } : undefined }}
          isEmpty={(d) => d.length === 0}>
          {(data) => (
            <PeopleTable rows={data} alert={
              state === 'stale' ? <InlineAlert tone="warning" message={t('Directory last synced 3 h ago. Membership may have changed since.', 'آخر مزامنة للدليل قبل 3 ساعات. ربما تغيّرت العضوية بعدها.')} action={{ label: t('Sync now', 'زامن الآن'), onSelect: () => q.refetch() }} locale={lang} />
                : state === 'partial' ? <InlineAlert tone="warning" message={t("Couldn't load last active from Microsoft Teams. Other columns are current.", 'تعذّر تحميل آخر نشاط من Microsoft Teams. بقية الأعمدة محدّثة.')} action={{ label: t('Retry', 'إعادة المحاولة'), onSelect: () => q.refetch() }} locale={lang} />
                  : undefined} partial={state === 'partial'} />
          )}
        </Async>
      </div>
      <InviteDialog open={invite} onOpenChange={setInvite} />
    </Shell>
  );
}

function PeopleTable({ rows, alert, partial }: { rows: PersonRow[]; alert?: React.ReactNode; partial: boolean }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const v = useViewer();
  const w = useWords();
  const qc = useQueryClient();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<FilterValue>({});
  const [sel, setSel] = useState<string[]>([]);
  const [groupDialog, setGroupDialog] = useState(false);
  const [builderDialog, setBuilderDialog] = useState(false);

  const filtered = useMemo(() => rows.filter((r) => {
    const s = query.trim().toLowerCase();
    if (s && !(`${r.name.en} ${r.name.ar} ${r.email} ${r.id}`.toLowerCase().includes(s))) return false;
    if (filters.role?.length && !filters.role.some((x) => (x === 'none' ? r.roles.length === 0 : r.roles.includes(x as Role)))) return false;
    if (filters.team?.length && !filters.team.includes(r.teamId)) return false;
    if (filters.status?.length && !filters.status.includes(r.status)) return false;
    if (filters.source?.length && !filters.source.includes(r.source)) return false;
    return true;
  }), [rows, query, filters]);

  const roleText = (r: PersonRow) => (r.roles.length ? r.roles.map((x) => w.role[x]).join(', ') : t('Business user', 'مستخدم أعمال'));
  const columns: DataTableColumn<PersonRow>[] = [
    { id: 'name', header: t('Name', 'الاسم'), width: 240, sortValue: (r) => bi(r.name), list: 'title', hideable: false,
      cell: (r) => <PersonName p={r} href={false} meta={<bdi dir="ltr">{r.email}</bdi>} /> },
    { id: 'role', header: t('Role', 'الدور'), width: 150, sortValue: roleText, list: 'meta',
      cell: (r) => (r.roles.length ? roleText(r) : <span className="text-fg-tertiary">{roleText(r)}</span>) },
    { id: 'team', header: t('Team', 'الفريق'), width: 120, sortValue: (r) => bi(r.teamName), cell: (r) => bi(r.teamName), list: 'meta' },
    { id: 'groups', header: t('Groups', 'المجموعات'), width: 180, priority: 'low', list: 'none',
      cell: (r) => (r.groupNames.length ? <span className="truncate">{r.groupNames.slice(0, 2).map(bi).join(lang === 'ar' ? '، ' : ', ')}{r.groupNames.length > 2 && <span className="text-fg-tertiary tabular-nums"> +{r.groupNames.length - 2}</span>}</span> : <span className="text-fg-tertiary">{t('None', 'لا توجد')}</span>) },
    { id: 'source', header: t('Source', 'المصدر'), width: 110, priority: 'low', sortValue: (r) => r.source, cell: (r) => w.source[r.source], list: 'none' },
    { id: 'status', header: t('Status', 'الحالة'), width: 130, sortValue: (r) => r.status, cell: (r) => <PersonStatus p={r} />, list: 'trailing' },
    { id: 'last', header: t('Last active', 'آخر نشاط'), width: 120, sortValue: (r) => (r.lastSeen ? Date.parse(r.lastSeen) : 0), restricted: partial,
      cell: (r) => (r.lastSeen ? <RelativeTime date={r.lastSeen} locale={lang} tone="inherit" /> : <span className="text-fg-tertiary">{t('Never', 'لم يسجّل الدخول')}</span>), list: 'none' },
  ];

  const editable = (r: PersonRow) => v.canEditPerson(r) && r.status !== 'deprovisioned';
  const rowActions = (r: PersonRow) => {
    if (v.readOnly) return [{ label: t('Open', 'فتح'), href: `/admin/people/${r.id}` }];
    const items = [
      { label: t('Open', 'فتح'), href: `/admin/people/${r.id}` },
      ...(editable(r) ? [{ label: t('Assign access', 'تعيين صلاحية'), onSelect: () => nav(`/admin/people/assign?people=${r.id}`) }] : []),
      ...(editable(r) ? [{ label: t('Change roles', 'تغيير الأدوار'), onSelect: () => nav(`/admin/people/${r.id}?roles=1`) }] : []),
    ];
    if (!v.isAdmin) return items;
    return [
      ...items,
      { type: 'separator' as const },
      r.status === 'active' || r.status === 'invited'
        ? { label: t('Deactivate and reassign', 'إيقاف الحساب ونقل العناصر'), tone: 'danger' as const, onSelect: () => nav(`/admin/people/${r.id}/deactivate`) }
        : { label: t('Reactivate', 'إعادة تفعيل'), onSelect: () => nav(`/admin/people/${r.id}?reactivate=1`) },
    ];
  };

  const n = sel.length;
  const bulk = v.readOnly ? undefined : [
    { id: 'assign', label: t('Assign access', 'تعيين صلاحية'), run: () => nav(`/admin/people/assign?people=${sel.join(',')}`) },
    { id: 'group', label: t('Add to group', 'إضافة إلى مجموعة'), run: () => setGroupDialog(true) },
    { id: 'builder', label: t(`Make ${n} builders`, `منح ${n} دور منشئ الوكلاء`), run: () => setBuilderDialog(true) },
  ];
  const teamOpts = TEAMS.filter((x) => v.isAdmin || v.teams.includes(x.id)).map((x) => ({ value: x.id, label: bi(x.name) }));

  const toolbar = (
    <FilterBar
      label={t('Filter people', 'تصفية الأشخاص')}
      search={<SearchField placeholder={t('Search name, email or ID', 'ابحث بالاسم أو البريد أو المعرّف')} value={query} onValueChange={setQuery} shortcut urlParam="q" locale={lang} />}
      filters={[
        { id: 'role', label: t('Role', 'الدور'), multiple: true, options: [...ROLES.map((r) => ({ value: r, label: w.role[r] })), { value: 'none', label: t('Business user only', 'مستخدم أعمال فقط') }] },
        ...(teamOpts.length > 1 ? [{ id: 'team', label: t('Team', 'الفريق'), multiple: true, options: teamOpts }] : []),
        { id: 'status', label: t('Status', 'الحالة'), multiple: true, options: (['active', 'invited', 'suspended', 'deprovisioned'] as const).map((s) => ({ value: s, label: w.status[s][0] })) },
        { id: 'source', label: t('Source', 'المصدر'), multiple: true, options: [{ value: 'idp', label: 'Entra ID' }, { value: 'manual', label: w.source.manual }] },
      ]}
      value={filters} onValueChange={setFilters}
      count={filtered.length} total={rows.length}
      noun={{ one: t('person', 'شخص'), other: t('people', 'أشخاص') }}
      locale={lang}
    />
  );

  return (
    <>
      <DataTable
        label={t('People', 'الأشخاص')} columns={columns} rows={filtered} getRowId={(r) => r.id} rowLabel={(r) => bi(r.name)} locale={lang}
        selectable={!v.readOnly} isRowSelectable={editable} selected={sel} onSelectedChange={setSel} bulkActions={bulk}
        toolbar={toolbar} alert={alert} onNavigate={nav} rowHref={(r) => `/admin/people/${r.id}`} rowActions={rowActions} pageSize={25}
        defaultSort={{ id: 'name', direction: 'asc' }} stickyColumn
        empty={<EmptyState kind="no-results" title={t('No one matches these filters.', 'لا أحد يطابق عوامل التصفية.')} action={{ label: t('Clear filters', 'مسح عوامل التصفية'), onSelect: () => { setQuery(''); setFilters({}); }, variant: 'text' }} locale={lang} />}
      />
      <AddToGroupDialog open={groupDialog} onOpenChange={setGroupDialog} ids={sel} onDone={(name) => { setSel([]); qc.invalidateQueries({ queryKey: ['people'] }); toast.show({ tone: 'success', message: t(`Added ${n} to ${name}.`, `أُضيف ${n} إلى ${name}.`) }); }} />
      <Dialog open={builderDialog} onOpenChange={setBuilderDialog}
        title={t(`Make ${n} people builders?`, `منح ${n} أشخاص دور منشئ الوكلاء؟`)}
        description={t('They can build and test agents within their scopes. Publishing follows building rights.', 'يمكنهم بناء الوكلاء واختبارها ضمن نطاقاتهم، ويتبع النشر صلاحيات البناء.')}
        confirmLabel={t('Make builders', 'منح الدور')} pendingLabel={t('Saving', 'جارٍ الحفظ')}
        onConfirm={async () => {
          await saveRoleBatch(Object.fromEntries(sel.map((id) => [id, { builder: true }])));
          qc.invalidateQueries({ queryKey: ['people'] });
          toast.show({ tone: 'success', message: t(`${n} people are now builders.`, `أصبح ${n} أشخاص منشئي وكلاء.`), undo: { onUndo: async () => { await saveRoleBatch(Object.fromEntries(sel.map((id) => [id, { builder: null }]))); qc.invalidateQueries({ queryKey: ['people'] }); } } });
          setSel([]);
        }} locale={lang} />
    </>
  );
}

function AddToGroupDialog({ open, onOpenChange, ids, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; ids: string[]; onDone: (name: string) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const v = useViewer();
  const groups = useApi(['people', 'groups'], listGroups, { enabled: open });
  const options = (groups.data ?? []).filter((g) => v.canEditGroup(g) && !g.syncLost);
  const [gid, setGid] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} size="sm" title={t(`Add ${ids.length} to a group`, `إضافة ${ids.length} إلى مجموعة`)}
      confirmLabel={t('Add to group', 'إضافة إلى المجموعة')} confirmDisabled={!gid} loading={groups.isLoading} locale={lang}
      onConfirm={async () => { await addMembers(gid, ids); onDone(bi(options.find((g) => g.id === gid)!.name)); }}>
      <Field label={t('Group', 'المجموعة')} hint={t('Groups synced from Entra ID are changed there.', 'تُعدَّل المجموعات المتزامنة من Entra ID هناك.')}>
        <Select value={gid} onChange={(e) => setGid(e.target.value)} placeholder={t('Choose a group', 'اختر مجموعة')} width="full">
          {options.map((g) => <option key={g.id} value={g.id}>{bi(g.name)}</option>)}
        </Select>
      </Field>
    </Dialog>
  );
}

/** Invite people who are not in the directory (manual source). Results say which addresses failed. */
function InviteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const qc = useQueryClient();
  const toast = useToast();
  const [emails, setEmails] = useState('');
  const [team, setTeam] = useState('t_fin');
  const [role, setRole] = useState<Role | 'none'>('none');
  const [result, setResult] = useState<{ email: string; ok: boolean; reason?: { en: string; ar: string } }[] | null>(null);
  const list = emails.split(/[\s,;]+/).filter(Boolean);
  const failed = result?.filter((r) => !r.ok) ?? [];
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setResult(null); setEmails(''); } }}
      title={t('Invite people', 'دعوة أشخاص')} closeOnConfirm={false} locale={lang}
      confirmLabel={result ? undefined : t(list.length > 1 ? `Invite ${list.length} people` : 'Invite', list.length > 1 ? `دعوة ${list.length} أشخاص` : 'دعوة')}
      pendingLabel={t('Inviting', 'جارٍ الإرسال')} confirmDisabled={!list.length}
      onConfirm={async () => {
        const r = await invitePeople(list, team, role, []);
        qc.invalidateQueries({ queryKey: ['people'] });
        const ok = r.filter((x) => x.ok).length;
        if (r.every((x) => x.ok)) { onOpenChange(false); setEmails(''); toast.show({ tone: 'success', message: t(`Invited ${ok}.`, `أُرسلت ${ok} دعوات.`) }); }
        else { setResult(r); setEmails(r.filter((x) => !x.ok).map((x) => x.email).join('\n')); }
      }}>
      {result ? (
        <div className="flex flex-col gap-s4">
          <InlineAlert tone="warning" message={t(`Invited ${result.length - failed.length} of ${result.length}. Fix the addresses below and invite them again.`, `أُرسلت ${result.length - failed.length} من ${result.length} دعوات. صحّح العناوين أدناه وأعد دعوتها.`)} locale={lang} />
          <ul className="m-0 flex list-none flex-col gap-s2 p-0">
            {failed.map((f) => <li key={f.email} className="flex justify-between gap-s4 text-body-sm"><bdi dir="ltr" className="text-fg-primary">{f.email}</bdi><StatusText tone="warning">{f.reason ? bi(f.reason) : ''}</StatusText></li>)}
          </ul>
          <Button variant="secondary" onClick={() => setResult(null)}>{t('Edit and retry', 'تعديل وإعادة المحاولة')}</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-s4">
          <Field label={t('Email addresses', 'عناوين البريد الإلكتروني')} hint={t('One per line. People in Entra ID arrive by sync.', 'عنوان في كل سطر. يصل أشخاص Entra ID بالمزامنة.')}>
            <Textarea dir="ltr" value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="name@riyadhfinance.sa" autoGrow rows={3} />
          </Field>
          <Field label={t('Team', 'الفريق')}>
            <Select value={team} onChange={(e) => setTeam(e.target.value)} width="full">{TEAMS.map((x) => <option key={x.id} value={x.id}>{bi(x.name)}</option>)}</Select>
          </Field>
          <Field label={t('Role', 'الدور')}>
            <Select value={role} onChange={(e) => setRole(e.target.value as Role | 'none')} width="full">
              <option value="none">{t('Business user', 'مستخدم أعمال')}</option>
              {(['builder', 'auditor'] as Role[]).map((r) => <option key={r} value={r}>{w.role[r]}</option>)}
            </Select>
          </Field>
        </div>
      )}
    </Dialog>
  );
}
