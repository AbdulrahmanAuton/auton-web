import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ellipsis } from 'lucide-react';
import {
  Button, DataTable, Dialog, EmptyState, Field, IconButton, InlineAlert, Input, ListRow, Menu, PageHeader, PersonPicker, ProgressMeter,
  Radio, RelativeTime, Resizable, Select, Sheet, StatusText, Tabs, TabsPanel, Textarea, TreeView, useMediaQuery, PHONE, useToast, type DataTableColumn, type TreeNode,
} from '@auton/ui';
import { ApiError, forcedState } from '../../api/mock';
import { Shell } from '../../app/Shell';
import { Async, ListSkeleton, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import {
  addMembers, bulkAdd, createGroup, deleteGroup, getGroup, getSync, listGroups, nestGroup, NestingError, removeMembers, renameGroup, setGroupOwners,
} from './api';
import { NESTING_LIMIT } from './logic';
import type { BulkResult, GroupDetail, GroupRow } from './types';
import { LIST, PersonName, Section, TEAM_NAMES, useDirectory, useJoin, useNum, useViewer, useWords } from './ui';

/** P2: groups as a nested tree (D25 stand-in: depth 3), synced groups read-only, group detail with members (direct and
 *  nested), owners and everything assigned; create, rename, nest, add one by one or from a file, delete with references. */
export function Groups() {
  const { id } = useParams();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const phone = useMediaQuery(PHONE);
  const v = useViewer();
  const num = useNum();
  const [params, setParams] = useSearchParams();
  const q = useApi(['people', 'groups'], listGroups);
  const sync = useApi(['people', 'sync'], getSync);
  const [syncOpen, setSyncOpen] = useState(false);
  const rows = q.data ?? [];
  const sel = rows.find((g) => g.id === id);
  const state = forcedState();
  const lost = rows.filter((g) => g.syncLost);

  const tree = useMemo(() => {
    const node = (g: GroupRow): TreeNode => {
      const kids = rows.filter((x) => x.parentId === g.id);
      return { id: g.id, label: bi(g.name), count: g.direct + g.nested, children: kids.length ? kids.map(node) : undefined };
    };
    return rows.filter((g) => !g.parentId || !rows.some((x) => x.id === g.parentId)).map(node);
  }, [rows, bi]);
  const expanded = useMemo(() => rows.filter((g) => g.children.length).map((g) => g.id), [rows]);

  const canCreate = v.isAdmin || v.isTeamAdmin;
  const header = (
    <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Groups', 'المجموعات')} loading={q.isLoading}
      actions={canCreate ? <Button variant={id ? 'secondary' : 'primary'} onClick={() => setParams((s) => { s.set('new', '1'); return s; })}>{t('New group', 'مجموعة جديدة')}</Button> : undefined}
      facts={[
        { label: t('Groups', 'المجموعات'), value: num(rows.length), numeric: true },
        { label: t('Synced from Entra ID', 'متزامنة من Entra ID'), value: num(rows.filter((g) => g.source === 'idp').length), numeric: true },
        { label: t('Directory', 'الدليل'), value: sync.data ? (state === 'stale'
          ? <StatusText tone="danger">{t('Sync failing', 'المزامنة متعثرة')}</StatusText>
          : <button type="button" className="text-start text-fg-primary underline decoration-line-strong underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus" onClick={() => setSyncOpen(true)}>
            {t('Synced ', 'آخر مزامنة ')}<RelativeTime date={sync.data.lastSuccess} locale={lang} tone="inherit" />
          </button>) : null },
      ]} />
  );

  const alerts = (
    <>
      {state === 'stale' && <InlineAlert tone="danger" live="assertive" locale={lang} message={t('Directory sync failing for 1 h 20 min. Last success 07:40. Group grants use that membership until 14:00.', 'المزامنة مع الدليل متعثرة منذ ساعة و20 دقيقة. آخر نجاح 07:40. تُستخدم العضوية حتى 14:00.')} action={{ label: t('See errors', 'عرض الأخطاء'), onSelect: () => setSyncOpen(true) }} />}
      {lost.map((g) => (
        <InlineAlert key={g.id} tone="warning" locale={lang}
          message={t(`${g.name.en} was removed in Entra ID. Its ${g.assigned} assignment is off and kept for review.`, `حُذفت ${g.name.ar} في Entra ID. أُوقف تعيينها (${g.assigned}) وحُفظ للمراجعة.`)}
          action={{ label: t('Review', 'مراجعة'), onSelect: () => nav(`/admin/groups/${g.id}?tab=assigned`) }} />
      ))}
    </>
  );

  const treeEl = (
    <div className="flex h-full flex-col gap-s3 py-s3 pe-s3">
      <TreeView label={t('Groups', 'المجموعات')} items={tree} toolbar selectedId={id ?? null} onSelect={(gid) => nav(`/admin/groups/${gid}`)}
        defaultExpandedIds={expanded} state={q.isLoading ? 'loading' : q.error ? 'error' : 'ready'} onRetry={() => q.refetch()}
        searchPlaceholder={t('Filter groups', 'تصفية المجموعات')} emptyText={t('No groups yet', 'لا مجموعات بعد')} locale={lang} />
    </div>
  );

  const detail = id
    ? <GroupPanel id={id} key={id} />
    : <div className="flex h-full items-center justify-center"><EmptyState kind="none-today" title={t('Choose a group.', 'اختر مجموعة.')} headingLevel={2} locale={lang} /></div>;

  return (
    <Shell title={sel ? bi(sel.name) : t('Groups', 'المجموعات')} width="full"
      breadcrumbs={id ? [{ label: t('Groups', 'المجموعات'), href: '/admin/groups' }, { label: sel ? bi(sel.name) : undefined, loading: !sel }] : undefined}>
      {!id || !phone ? header : null}
      {(state === 'stale' || lost.length > 0) && <div className="mt-s5 flex flex-col gap-s3">{alerts}</div>}
      <Async q={q} what={{ en: 'groups', ar: 'المجموعات' }}
        empty={{ kind: 'first-use', title: t('No groups yet.', 'لا مجموعات بعد.'), description: t('Groups from Entra ID appear after the first sync.', 'تظهر مجموعات Entra ID بعد أول مزامنة.'), action: canCreate ? { label: t('New group', 'مجموعة جديدة'), onSelect: () => setParams((s) => { s.set('new', '1'); return s; }), variant: 'primary' } : undefined }}
        isEmpty={(d) => d.length === 0}>
        {() => phone
          ? <div className="mt-s6">{id ? detail : treeEl}</div>
          : (
            <div className="mt-s6 h-[calc(100dvh-260px)] min-h-[520px] overflow-hidden border-t border-default">
              <Resizable defaultSize={300} min={240} max={440} collapsible storageKey="auton-groups-tree" handleLabel={t('Resize group tree', 'تغيير عرض شجرة المجموعات')} locale={lang}
                panel={<div className="h-full overflow-auto">{treeEl}</div>} contentClassName="overflow-auto">
                <div className="h-full px-s5 py-s3">{detail}</div>
              </Resizable>
            </div>
          )}
      </Async>
      <SyncSheet open={syncOpen} onOpenChange={setSyncOpen} />
      <NewGroupDialog open={params.has('new')} onClose={() => setParams((s) => { s.delete('new'); return s; })} groups={rows} />
    </Shell>
  );
}

/** P2.11: last success, errors and the alert threshold. */
function SyncSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const num = useNum();
  const q = useApi(['people', 'sync'], getSync, { enabled: open });
  const s = q.data;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t('Directory sync', 'مزامنة الدليل')} mode="modal" locale={lang} loading={q.isLoading}
      status={s ? <StatusText tone={s.status === 'ok' ? 'success' : 'danger'}>{s.status === 'ok' ? t('Working', 'تعمل') : t('Failing', 'متعثرة')}</StatusText> : undefined}
      meta={s ? <>{s.provider} · {s.protocol}</> : undefined}>
      {s && (
        <div className="flex flex-col gap-s5">
          <dl className="m-0 grid grid-cols-2 gap-s4">
            {[[t('Last success', 'آخر نجاح'), <RelativeTime key="a" date={s.lastSuccess} locale={lang} />], [t('People', 'الأشخاص'), num(s.people)], [t('Groups', 'المجموعات'), num(s.groups)], [t('Alert admins after', 'تنبيه المسؤولين بعد'), t(`${s.alertAfterMin} min failing`, `${s.alertAfterMin} دقيقة من التعثر`)]].map(([k, v], i) => (
              <div key={i} className="flex flex-col gap-s1"><dt className="text-caption text-fg-tertiary">{k}</dt><dd className="m-0 text-body-sm text-fg-primary tabular-nums">{v}</dd></div>
            ))}
          </dl>
          <Section title={t('Recent events', 'أحداث حديثة')} count={s.errors.length}>
            <ul className={LIST}>
              {s.errors.map((e) => <ListRow key={e.id} title={bi(e.message)} meta={[<RelativeTime key="t" date={e.at} locale={lang} tone="inherit" />]} locale={lang} />)}
            </ul>
          </Section>
        </div>
      )}
    </Sheet>
  );
}

function GroupPanel({ id }: { id: string }) {
  const q = useApi(['people', 'group', id], () => getGroup(id));
  return (
    <Async q={q} what={{ en: 'this group', ar: 'هذه المجموعة' }} skeleton={<><PageHeader title="" loading facts={[{ label: '\u200b', value: '' }, { label: '\u200b\u200b', value: '' }]} /><ListSkeleton /></>}>
      {(d) => <GroupBody d={d} />}
    </Async>
  );
}

function GroupBody({ d }: { d: GroupDetail }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const v = useViewer();
  const w = useWords();
  const num = useNum();
  const join = useJoin();
  const qc = useQueryClient();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const g = d.group;
  const editable = v.canEditGroup(g) && !g.syncLost;
  const canAssign = v.isAdmin || (!!g.teamId && v.teams.includes(g.teamId));
  const tab = params.get('tab') ?? 'members';
  const dialog = params.get('dialog');
  const openDialog = (k: string | null) => setParams((s) => { if (k) s.set('dialog', k); else s.delete('dialog'); return s; }, { replace: true });
  const refresh = () => qc.invalidateQueries({ queryKey: ['people'] });
  const [memberSel, setMemberSel] = useState<string[]>([]);

  const readOnlyReason = g.source === 'idp' ? t('Synced from Entra ID. Change membership there.', 'متزامنة من Entra ID. غيّر العضوية هناك.')
    : !editable ? t(`Only admins${g.teamId ? ` and ${TEAM_NAMES[g.teamId].en} team admins` : ''} change this group.`, `يغيّر هذه المجموعة مسؤولو النظام${g.teamId ? ` ومسؤولو فريق ${TEAM_NAMES[g.teamId].ar}` : ''} فقط.`) : null;

  const menu = [
    ...(editable ? [
      { label: t('Add from a file', 'إضافة من ملف'), onSelect: () => openDialog('file') },
      { label: t('Rename', 'إعادة التسمية'), onSelect: () => openDialog('rename') },
      { label: t('Move under another group', 'نقل تحت مجموعة أخرى'), onSelect: () => openDialog('move') },
      { label: t('Change owners', 'تغيير المالكين'), onSelect: () => openDialog('owners') },
    ] : []),
    ...(canAssign && !g.syncLost ? [{ label: t('Assign access', 'تعيين صلاحية'), onSelect: () => nav(`/admin/people/assign?groups=${g.id}`) }] : []),
    { label: t('Check a member\'s access', 'التحقق من صلاحية عضو'), href: '/admin/people/check' },
    ...((editable || (v.isAdmin && g.syncLost)) ? [{ type: 'separator' as const }, { label: t('Delete group', 'حذف المجموعة'), tone: 'danger' as const, onSelect: () => openDialog('delete') }] : []),
  ];

  const memberCols: DataTableColumn<GroupDetail['members'][number]>[] = [
    { id: 'name', header: t('Name', 'الاسم'), width: 260, list: 'title', sortValue: (m) => bi(m.person.name), cell: (m) => <PersonName p={m.person} href={false} meta={<bdi dir="ltr">{m.person.email}</bdi>} /> },
    { id: 'how', header: t('Membership', 'العضوية'), width: 240, list: 'meta', sortValue: (m) => (m.direct ? 0 : 1),
      cell: (m) => (m.direct ? t('Direct', 'مباشرة') : <span className="truncate text-fg-secondary">{t(`Through ${m.via!.map(bi).join(' in ')}`, `عبر ${m.via!.map(bi).join(' ضمن ')}`)}</span>) },
    { id: 'team', header: t('Team', 'الفريق'), width: 140, priority: 'low', list: 'none', cell: (m) => bi(TEAM_NAMES[m.person.teamId] ?? { en: '', ar: '' }) },
    { id: 'status', header: t('Status', 'الحالة'), width: 150, list: 'trailing', cell: (m) => <StatusText tone={w.status[m.person.status][1]}>{w.status[m.person.status][0]}</StatusText> },
  ];
  const kindWord = (k: string) => ({ grant: t('Grant', 'منح'), block: t('Block', 'حظر'), override: t('Override', 'استثناء') } as Record<string, string>)[k];

  return (
    <div className="flex flex-col gap-s5">
      <PageHeader
        title={bi(g.name)} description={g.description ? bi(g.description) : undefined} animateKey={g.id}
        actions={<>
          {editable && <Button variant="primary" onClick={() => openDialog('add')}>{t('Add people', 'إضافة أشخاص')}</Button>}
          {!v.readOnly && <Menu align="end" trigger={<IconButton icon={Ellipsis} label={t(`More actions for ${g.name.en}`, `إجراءات أخرى لـ${g.name.ar}`)} />} items={menu} />}
        </>}
        facts={[
          { label: t('Source', 'المصدر'), value: g.syncLost ? <StatusText tone="warning">{t('Removed in Entra ID', 'حُذفت من Entra ID')}</StatusText> : g.source === 'idp' ? t('Entra ID, read only', 'Entra ID، للقراءة فقط') : t('Auton', 'أوتون') },
          { label: t('Members', 'الأعضاء'), value: <span className="tabular-nums">{num(g.direct)}{g.nested > 0 && <span className="text-fg-tertiary"> {t(`+ ${num(g.nested)} nested`, `+ ${num(g.nested)} ضمنية`)}</span>}</span> },
          { label: t('Owners', 'المالكون'), value: d.owners.length ? join(d.owners.map((o) => o.name)) : null },
          { label: t('Level', 'المستوى'), value: t(`${g.depth} of ${NESTING_LIMIT}`, `${g.depth} من ${NESTING_LIMIT}`), numeric: true },
        ]}
        factsEmptyText={t('No owner', 'دون مالك')}
      />
      {g.syncLost && <InlineAlert tone="warning" locale={lang} message={<>{t('Removed in Entra ID ', 'حُذفت في Entra ID ')}<RelativeTime date={g.syncLost} locale={lang} tone="inherit" />. {t('Its assignments are off and kept here for review: move them to another group or delete the group.', 'أُوقفت تعييناتها وحُفظت هنا للمراجعة: انقلها إلى مجموعة أخرى أو احذف المجموعة.')}</>} action={v.isAdmin ? { label: t('Delete group', 'حذف المجموعة'), onSelect: () => openDialog('delete') } : undefined} />}
      {!g.syncLost && readOnlyReason && <p className="m-0 text-caption text-fg-tertiary">{readOnlyReason}</p>}
      {!d.owners.length && !g.syncLost && <InlineAlert tone="warning" locale={lang} message={t('This group has no owner. Its owner left the organisation.', 'لا مالك لهذه المجموعة؛ غادر مالكها المؤسسة.')} action={v.isAdmin ? { label: t('Name an owner', 'تعيين مالك'), onSelect: () => openDialog('owners') } : undefined} />}

      <Tabs className="mt-s4" value={tab} onValueChange={(x) => setParams((s) => { s.set('tab', x); return s; }, { replace: true })} label={t('Group views', 'عروض المجموعة')}
        items={[
          { value: 'members', label: t('Members', 'الأعضاء'), count: d.members.length },
          { value: 'assigned', label: t('Assigned', 'المعيّن لها'), count: d.references.length },
          { value: 'nesting', label: t('Nesting', 'التداخل'), count: d.parents.length + d.children.length },
        ]}>
        <TabsPanel value="members">
          <DataTable label={t('Members', 'الأعضاء')} columns={memberCols} rows={d.members} getRowId={(m) => m.person.id} rowLabel={(m) => bi(m.person.name)} locale={lang}
            density="compact" pageSize={25} onNavigate={nav} rowHref={(m) => `/admin/people/${m.person.id}`} defaultSort={{ id: 'how', direction: 'asc' }}
            selectable={editable} isRowSelectable={(m) => m.direct} selected={memberSel} onSelectedChange={setMemberSel}
            bulkActions={editable ? [{ id: 'remove', label: t(`Remove ${memberSel.length} from group`, `إزالة ${memberSel.length} من المجموعة`), variant: 'danger', run: async () => {
              const ids = memberSel; await removeMembers(g.id, ids); setMemberSel([]); refresh();
              toast.show({ tone: 'success', message: t(`Removed ${ids.length}.`, `أُزيل ${ids.length}.`), undo: { onUndo: async () => { await addMembers(g.id, ids); refresh(); } } });
            } }] : undefined}
            empty={<EmptyState kind="first-use" title={t('No members yet.', 'لا أعضاء بعد.')} action={editable ? { label: t('Add people', 'إضافة أشخاص'), onSelect: () => openDialog('add'), variant: 'secondary' } : undefined} locale={lang} />} />
        </TabsPanel>
        <TabsPanel value="assigned">
          {d.references.length ? (
            <ul className={LIST}>
              {d.references.map((r) => {
                const a = d.assignments.find((x) => x.id === r.id);
                return (
                  <ListRow key={r.id} title={bi(r.name)} locale={lang}
                    meta={[a ? kindWord(a.kind) : refKind(r.kind, t), bi(r.detail), ...(a?.end ? [<span key="e">{t('Ends ', 'ينتهي ')}<RelativeTime date={a.end} locale={lang} tone="inherit" /></span>] : [])]}
                    trailing={a?.off ? <StatusText tone="warning">{t('Off for review', 'موقوف للمراجعة')}</StatusText> : a?.kind === 'block' ? <StatusText tone="danger">{t('Blocked', 'محظور')}</StatusText> : <StatusText tone="success">{t('In force', 'ساري')}</StatusText>} />
                );
              })}
            </ul>
          ) : <EmptyState kind="first-use" title={t('Nothing is assigned to this group.', 'لم يُعيَّن شيء لهذه المجموعة.')} action={canAssign ? { label: t('Assign access', 'تعيين صلاحية'), onSelect: () => nav(`/admin/people/assign?groups=${g.id}`), variant: 'secondary' } : undefined} locale={lang} />}
        </TabsPanel>
        <TabsPanel value="nesting">
          <div className="flex flex-col gap-s6">
            <Section title={t('Inside', 'ضمن')} divider={false} end={editable ? <Button size="sm" variant="ghost" onClick={() => openDialog('move')}>{t('Move', 'نقل')}</Button> : undefined}>
              {d.parents.length ? <ul className={LIST}>{d.parents.map((p) => <ListRow key={p.id} href={`/admin/groups/${p.id}`} title={bi(p.name)} meta={[p.source === 'idp' ? 'Entra ID' : t('Auton', 'أوتون')]} locale={lang} />)}</ul>
                : <p className="m-0 text-body-sm text-fg-secondary">{t('Top level.', 'في المستوى الأعلى.')}</p>}
            </Section>
            <Section title={t('Contains', 'تحتوي')}>
              {d.children.length ? <ul className={LIST}>{d.children.map((c) => <ListRow key={c.id} href={`/admin/groups/${c.id}`} title={bi(c.name)} meta={[c.source === 'idp' ? 'Entra ID' : t('Auton', 'أوتون')]} locale={lang} />)}</ul>
                : <p className="m-0 text-body-sm text-fg-secondary">{t('No groups inside.', 'لا مجموعات ضمنها.')}</p>}
            </Section>
          </div>
        </TabsPanel>
      </Tabs>

      <AddPeopleDialog open={dialog === 'add'} onClose={() => openDialog(null)} g={g} members={d.members.map((m) => m.person.id)} />
      <BulkAddDialog open={dialog === 'file'} onClose={() => openDialog(null)} g={g} />
      <RenameDialog open={dialog === 'rename'} onClose={() => openDialog(null)} g={g} />
      <MoveDialog open={dialog === 'move'} onClose={() => openDialog(null)} g={g} />
      <OwnersDialog open={dialog === 'owners'} onClose={() => openDialog(null)} g={g} owners={d.owners.map((o) => o.id)} />
      <DeleteDialog open={dialog === 'delete'} onClose={() => openDialog(null)} d={d} />
    </div>
  );
}

const refKind = (k: string, t: (en: string, ar: string) => string) => ({
  scope: t('Scope', 'نطاق'), assignment: t('Assignment', 'تعيين'), approval_rule: t('Approval rule', 'قاعدة اعتماد'), share: t('Share', 'مشاركة'), budget: t('Budget', 'ميزانية'), building: t('Building rights', 'صلاحيات البناء'),
} as Record<string, string>)[k];

function AddPeopleDialog({ open, onClose, g, members }: { open: boolean; onClose: () => void; g: GroupRow; members: string[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const dir = useDirectory();
  const qc = useQueryClient();
  const toast = useToast();
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => { if (open) setIds([]); }, [open]);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={t(`Add people to ${g.name.en}`, `إضافة أشخاص إلى ${g.name.ar}`)} locale={lang}
      confirmLabel={ids.length > 1 ? t(`Add ${ids.length} people`, `إضافة ${ids.length} أشخاص`) : t('Add', 'إضافة')} confirmDisabled={!ids.length} pendingLabel={t('Adding', 'جارٍ الإضافة')}
      onConfirm={async () => { await addMembers(g.id, ids); qc.invalidateQueries({ queryKey: ['people'] }); toast.show({ tone: 'success', message: t(`Added ${ids.length} to ${g.name.en}.`, `أُضيف ${ids.length} إلى ${g.name.ar}.`) }); onClose(); }}>
      <PersonPicker label={t('People', 'الأشخاص')} multiple entries={dir.people} value={ids} onValueChange={(x) => setIds((x as string[]) ?? [])} status={dir.status} onRetry={dir.retry}
        eligibility={(e) => (members.includes(e.id) ? { allowed: false, reason: t('Already a member', 'عضو بالفعل') } : { allowed: true })}
        hint={t(`Many? Use Add from a file.`, 'لعدد كبير استخدم الإضافة من ملف.')} locale={lang} />
    </Dialog>
  );
}

/** P2.3, P2.10: add from a list or CSV; the result names every failure and retries only those. */
function BulkAddDialog({ open, onClose, g }: { open: boolean; onClose: () => void; g: GroupRow }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [result, setResult] = useState<BulkResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setResult(null); setErr(null);
      setText(['hind@riyadhfinance.sa', 'yousef@riyadhfinance.sa', 'faisal@riyadhfinance.sa', 'dana@riyadhfinance.sa', 'majed.ghamdi@riyadhfinance.sa', 'r.alomari@riyadhfinance.sa', 'p_fin_012', 'p_fin_019', 'p_fin_027', 'ahmed@gulfcables.com', 'p_fin_033'].join('\n'));
    }
  }, [open]);
  const lines = text.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
  const reason = (r: BulkResult['failed'][number]['reason']) => ({
    not_found: t('Not found in the directory', 'غير موجود في الدليل'), disabled: t('Deactivated', 'موقوف'), already: t('Already a member', 'عضو بالفعل'),
    synced: t('Synced group is read only', 'المجموعة المتزامنة للقراءة فقط'), other_org: t('Outside your organisation', 'خارج مؤسستك'),
  })[r];
  const run = async (input: string[]) => {
    setBusy(true); setErr(null);
    try { const r = await bulkAdd(g.id, input); setResult(r); qc.invalidateQueries({ queryKey: ['people'] }); } catch { setErr(t('Could not add. Nothing changed. Try again.', 'تعذّرت الإضافة ولم يتغير شيء. أعد المحاولة.')); } finally { setBusy(false); }
  };
  const retryable = result?.failed.filter((f) => f.reason === 'not_found' || f.reason === 'disabled') ?? [];
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} size="lg" title={t(`Add to ${g.name.en} from a file`, `إضافة إلى ${g.name.ar} من ملف`)} locale={lang}
      alert={err ? { tone: 'danger', message: err } : undefined}
      footer={result ? (
        <div className="flex flex-wrap justify-end gap-s3">
          <Button variant="ghost" onClick={onClose}>{t('Done', 'تم')}</Button>
          {retryable.length > 0 && <Button variant="primary" loading={busy} onClick={() => { setText(retryable.map((f) => f.line).join('\n')); setResult(null); }}>{t(`Fix and retry failed (${retryable.length})`, `تصحيح المتعذّر وإعادة المحاولة (${retryable.length})`)}</Button>}
        </div>
      ) : (
        <div className="flex flex-wrap justify-end gap-s3">
          <Button variant="ghost" onClick={onClose}>{t('Cancel', 'إلغاء')}</Button>
          <Button variant="primary" loading={busy} disabled={!lines.length} onClick={() => run(lines)}>{t(`Add ${lines.length}`, `إضافة ${lines.length}`)}</Button>
        </div>
      )}>
      {result ? (
        <div className="flex flex-col gap-s4">
          <ProgressMeter label={t('Added', 'أُضيف')} total={result.total} locale={lang}
            parts={[{ key: 'added', label: t('Added', 'أُضيف'), count: result.added.length, tone: 'success' }, { key: 'failed', label: t('Failed', 'تعذّر'), count: result.failed.length, tone: 'danger' }]} />
          {result.failed.length > 0 && (
            <table className="w-full border-collapse text-body-sm">
              <caption className="pb-s2 text-start text-label text-fg-secondary">{t(`${result.failed.length} not added`, `لم يُضف ${result.failed.length}`)}</caption>
              <thead><tr className="border-b border-default text-caption text-fg-tertiary"><th className="py-s2 text-start font-normal">{t('Line', 'السطر')}</th><th className="py-s2 text-start font-normal">{t('Reason', 'السبب')}</th></tr></thead>
              <tbody>{result.failed.map((f) => <tr key={f.line} className="border-b border-default"><td className="py-s2"><bdi dir="ltr">{f.line}</bdi></td><td className="py-s2"><StatusText tone={f.reason === 'already' ? 'muted' : 'warning'}>{reason(f.reason)}</StatusText></td></tr>)}</tbody>
            </table>
          )}
          {result.added.length > 0 && <p className="m-0 text-caption text-fg-tertiary">{t('Added: ', 'أُضيف: ')}{result.added.slice(0, 6).map(bi).join(lang === 'ar' ? '، ' : ', ')}{result.added.length > 6 && t(` and ${result.added.length - 6} more`, ` و${result.added.length - 6} آخرون`)}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-s4">
          <Field label={t('Emails or employee IDs', 'البريد الإلكتروني أو أرقام الموظفين')} hint={t('One per line, or paste a CSV column.', 'واحد في كل سطر، أو الصق عمودًا من ملف CSV.')} count={{ value: lines.length, max: 5000 }}>
            <Textarea dir="ltr" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <Field label={t('Or choose a CSV file', 'أو اختر ملف CSV')} optional>
            <Input type="text" readOnly value="" placeholder="finance-close-team.csv" onClick={(e) => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv,text/csv'; i.onchange = async () => { const f = i.files?.[0]; if (f) setText((await f.text()).split(/\r?\n/).map((l) => l.split(',')[0]).join('\n')); }; i.click(); (e.target as HTMLInputElement).blur(); }} />
          </Field>
        </div>
      )}
    </Dialog>
  );
}

function RenameDialog({ open, onClose, g }: { open: boolean; onClose: () => void; g: GroupRow }) {
  const t = useT();
  const lang = useLang();
  const qc = useQueryClient();
  const [en, setEn] = useState(g.name.en);
  const [ar, setAr] = useState(g.name.ar);
  useEffect(() => { if (open) { setEn(g.name.en); setAr(g.name.ar); } }, [open, g]);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} size="sm" title={t('Rename group', 'إعادة تسمية المجموعة')} locale={lang}
      confirmLabel={t('Rename', 'إعادة التسمية')} confirmDisabled={!en.trim() || !ar.trim()}
      onConfirm={async () => { await renameGroup(g.id, { en: en.trim(), ar: ar.trim() }); qc.invalidateQueries({ queryKey: ['people'] }); onClose(); }}>
      <div className="flex flex-col gap-s4">
        <Field label={t('Name in English', 'الاسم بالإنجليزية')}><Input dir="ltr" value={en} onChange={(e) => setEn(e.target.value)} /></Field>
        <Field label={t('Name in Arabic', 'الاسم بالعربية')}><Input dir="rtl" value={ar} onChange={(e) => setAr(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

/** P2.5: refuses a cycle or a depth beyond the limit and shows the path. */
function MoveDialog({ open, onClose, g }: { open: boolean; onClose: () => void; g: GroupRow }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const qc = useQueryClient();
  const groups = useApi(['people', 'groups'], listGroups, { enabled: open });
  const [parent, setParent] = useState(g.parentId ?? '');
  const [refusal, setRefusal] = useState<{ reason: 'cycle' | 'depth'; path: Bi[] } | null>(null);
  useEffect(() => { if (open) { setParent(g.parentId ?? ''); setRefusal(null); } }, [open, g]);
  const pathText = (p: Bi[]) => p.map(bi).join(lang === 'ar' ? ' ← ' : ' → ');
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} size="sm" title={t(`Move ${g.name.en}`, `نقل ${g.name.ar}`)} locale={lang} loading={groups.isLoading}
      confirmLabel={t('Move', 'نقل')} closeOnConfirm={false}
      alert={refusal ? { tone: 'danger', message: refusal.reason === 'cycle'
        ? t(`Can't nest: it would loop. ${pathText(refusal.path)}`, `لا يمكن التداخل لأنه يصنع حلقة: ${pathText(refusal.path)}`)
        : t(`Can't nest deeper than ${NESTING_LIMIT} levels: ${pathText(refusal.path)}`, `لا يمكن التداخل لأكثر من ${NESTING_LIMIT} مستويات: ${pathText(refusal.path)}`) } : undefined}
      onConfirm={async () => {
        try { await nestGroup(g.id, parent || null); qc.invalidateQueries({ queryKey: ['people'] }); onClose(); }
        catch (e) { if (e instanceof NestingError && !e.detail.ok) { setRefusal({ reason: e.detail.reason, path: e.detail.path }); return; } throw e; }
      }}>
      <Field label={t('Inside', 'ضمن')} hint={t(`Groups nest up to ${NESTING_LIMIT} levels.`, `تتداخل المجموعات حتى ${NESTING_LIMIT} مستويات.`)}>
        <Select value={parent} onChange={(e) => { setParent(e.target.value); setRefusal(null); }} width="full">
          <option value="">{t('Top level', 'المستوى الأعلى')}</option>
          {(groups.data ?? []).filter((x) => x.id !== g.id).map((x) => <option key={x.id} value={x.id}>{bi(x.name)}</option>)}
        </Select>
      </Field>
    </Dialog>
  );
}

/** P2.7: owners manage membership without being admins. */
function OwnersDialog({ open, onClose, g, owners }: { open: boolean; onClose: () => void; g: GroupRow; owners: string[] }) {
  const t = useT();
  const lang = useLang();
  const dir = useDirectory();
  const qc = useQueryClient();
  const [ids, setIds] = useState<string[]>(owners);
  useEffect(() => { if (open) setIds(owners); }, [open]); // owners are stable while open
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={t(`Owners of ${g.name.en}`, `مالكو ${g.name.ar}`)} locale={lang}
      description={t('Owners add and remove members. They do not need to be admins.', 'يضيف المالكون الأعضاء ويزيلونهم دون أن يكونوا مسؤولين.')}
      confirmLabel={t('Save owners', 'حفظ المالكين')} confirmDisabled={!ids.length}
      onConfirm={async () => { await setGroupOwners(g.id, ids); qc.invalidateQueries({ queryKey: ['people'] }); onClose(); }}>
      <PersonPicker label={t('Owners', 'المالكون')} multiple max={5} entries={dir.people} value={ids} onValueChange={(x) => setIds((x as string[]) ?? [])} status={dir.status} locale={lang} />
    </Dialog>
  );
}

/** P2.8: every reference is moved or removed before the group goes. */
function DeleteDialog({ open, onClose, d }: { open: boolean; onClose: () => void; d: GroupDetail }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const groups = useApi(['people', 'groups'], listGroups, { enabled: open });
  const g = d.group;
  const [moves, setMoves] = useState<Record<string, string>>({});
  useEffect(() => { if (open) setMoves({}); }, [open]);
  const refs = d.references;
  const resolved = refs.every((r) => moves[r.id]);
  const targets = (groups.data ?? []).filter((x) => x.id !== g.id && !x.syncLost);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} tone="danger" size="lg" locale={lang} loading={groups.isLoading}
      title={t(`Delete ${g.name.en}?`, `حذف ${g.name.ar}؟`)}
      description={refs.length ? t(`${refs.length} things refer to this group. Move or remove each one first.`, `يشير ${refs.length} عناصر إلى هذه المجموعة. انقل كل عنصر أو أزله أولًا.`) : t(`Its ${g.direct} members stay in Auton. This can't be undone.`, `يبقى أعضاؤها (${g.direct}) في أوتون. لا يمكن التراجع عن ذلك.`)}
      confirmLabel={t('Delete group', 'حذف المجموعة')} confirmDisabled={!resolved} confirmText={bi(g.name)} pendingLabel={t('Deleting', 'جارٍ الحذف')}
      onConfirm={async () => { await deleteGroup(g.id, moves); qc.invalidateQueries({ queryKey: ['people'] }); toast.show({ tone: 'success', message: t('Group deleted.', 'حُذفت المجموعة.') }); nav('/admin/groups'); }}>
      {refs.length > 0 && (
        <ul className={LIST}>
          {refs.map((r) => (
            <li key={r.id} className="flex flex-col gap-s2 px-s4 py-s3 min-[720px]:flex-row min-[720px]:items-center">
              <div className="flex min-w-0 flex-1 flex-col"><span className="truncate text-body-sm text-fg-primary">{bi(r.name)}</span><span className="text-caption text-fg-tertiary">{refKind(r.kind, t)} · {bi(r.detail)}</span></div>
              <Select aria-label={t(`What happens to ${r.name.en}`, `مصير ${r.name.ar}`)} value={moves[r.id] ?? ''} onChange={(e) => setMoves((s) => ({ ...s, [r.id]: e.target.value }))} placeholder={t('Choose', 'اختر')} wrapperClassName="min-[720px]:w-[240px]" width="full">
                <option value="remove">{t('Remove', 'إزالة')}</option>
                <optgroup label={t('Move to', 'نقل إلى')}>{targets.map((x) => <option key={x.id} value={x.id}>{bi(x.name)}</option>)}</optgroup>
              </Select>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

/** P2.2, P2.5, P2.7: name, kind, parent within the depth limit, owners. Team admins create inside their teams. */
function NewGroupDialog({ open, onClose, groups }: { open: boolean; onClose: () => void; groups: GroupRow[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const v = useViewer();
  const dir = useDirectory();
  const qc = useQueryClient();
  const [en, setEn] = useState('');
  const [ar, setAr] = useState('');
  const [kind, setKind] = useState<'department' | 'custom'>('custom');
  const [parent, setParent] = useState('');
  const [team, setTeam] = useState(v.teams[0] ?? '');
  const [owners, setOwners] = useState<string[]>([v.id]);
  const [touched, setTouched] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  useEffect(() => { if (open) { setEn(''); setAr(''); setParent(''); setOwners([v.id]); setTouched(false); setRefusal(null); } }, [open, v.id]);
  const parents = groups.filter((g) => !g.syncLost && g.depth < 3 && (v.isAdmin || (g.teamId && v.teams.includes(g.teamId))));
  const missing = !en.trim() || !ar.trim() || (!v.isAdmin && !team);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={t('New group', 'مجموعة جديدة')} locale={lang} closeOnConfirm={false}
      confirmLabel={t('Create group', 'إنشاء المجموعة')} pendingLabel={t('Creating', 'جارٍ الإنشاء')}
      alert={refusal ? { tone: 'danger', message: refusal } : undefined}
      onConfirm={async () => {
        setTouched(true);
        if (missing) return;
        try {
          const g = await createGroup({ name: { en: en.trim(), ar: ar.trim() }, kind, parentId: parent || undefined, ownerIds: owners, teamId: team || groups.find((x) => x.id === parent)?.teamId });
          qc.invalidateQueries({ queryKey: ['people'] }); onClose(); nav(`/admin/groups/${g.id}?dialog=add`);
        } catch (e) {
          if (e instanceof NestingError) setRefusal(t(`Can't nest deeper than ${NESTING_LIMIT} levels.`, `لا يمكن التداخل لأكثر من ${NESTING_LIMIT} مستويات.`));
          else if (e instanceof ApiError) throw e;
        }
      }}>
      <div className="flex flex-col gap-s4">
        <Field label={t('Name in English', 'الاسم بالإنجليزية')} error={touched && !en.trim() ? t('Enter a name.', 'أدخل اسمًا.') : undefined}><Input dir="ltr" value={en} onChange={(e) => setEn(e.target.value)} placeholder="Treasury approvers" /></Field>
        <Field label={t('Name in Arabic', 'الاسم بالعربية')} error={touched && !ar.trim() ? t('Enter a name.', 'أدخل اسمًا.') : undefined}><Input dir="rtl" value={ar} onChange={(e) => setAr(e.target.value)} placeholder="معتمدو الخزينة" /></Field>
        <Field as="group" label={t('Kind', 'النوع')}>
          <Radio value={kind} onValueChange={(x) => setKind(x as 'department' | 'custom')} orientation="horizontal" options={[{ value: 'department', label: t('Department', 'إدارة') }, { value: 'custom', label: t('Custom', 'مخصصة') }]} />
        </Field>
        {!v.isAdmin && (
          <Field label={t('Team', 'الفريق')} error={touched && !team ? t('Choose a team.', 'اختر فريقًا.') : undefined}>
            <Select value={team} onChange={(e) => setTeam(e.target.value)} width="full">{v.teams.map((x) => <option key={x} value={x}>{bi(TEAM_NAMES[x])}</option>)}</Select>
          </Field>
        )}
        <Field label={t('Inside', 'ضمن')} optional hint={t(`Up to ${NESTING_LIMIT} levels.`, `حتى ${NESTING_LIMIT} مستويات.`)}>
          <Select value={parent} onChange={(e) => setParent(e.target.value)} width="full">
            <option value="">{t('Top level', 'المستوى الأعلى')}</option>
            {parents.map((x) => <option key={x.id} value={x.id}>{bi(x.name)}</option>)}
          </Select>
        </Field>
        <PersonPicker label={t('Owners', 'المالكون')} multiple max={5} entries={dir.people} value={owners} onValueChange={(x) => setOwners((x as string[]) ?? [])} status={dir.status}
          hint={t('Owners manage membership.', 'يدير المالكون العضوية.')} locale={lang} />
      </div>
    </Dialog>
  );
}

