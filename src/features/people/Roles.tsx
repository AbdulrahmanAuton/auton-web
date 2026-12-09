import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  ChangeReview, DataTable, Dialog, EmptyState, InlineAlert, PageHeader, PersonPicker, RoleMatrix, SegmentedControl, StatusText, useToast,
  type DataTableColumn, type MatrixCells, type MatrixItem, type MatrixSubject,
} from '@auton/ui';
import type { Role } from '../../api/types';
import { Shell } from '../../app/Shell';
import { ApiError, forcedState } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getPerson, listPeople, listTeamAdmins, saveRoleBatch, saveRoles } from './api';
import type { PersonRow, TeamAdminRow } from './types';
import { PersonName, TEAM_NAMES, useDirectory, useJoin, useNum, useViewer, useWords } from './ui';

const ROLE_COLS: Role[] = ['builder', 'team_admin', 'admin', 'auditor'];

/** P1, A2.2: the four roles and what each can do, who holds them and from where (P1.7), team admins and what they
 *  manage (P1.2, P1.8). Team admins only grant or remove builder in their teams (P1.3). */
export function Roles() {
  const t = useT();
  const v = useViewer();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') ?? (v.isTeamAdmin ? 'holders' : 'capabilities');
  const setView = (x: string) => setParams((s) => { s.set('view', x); return s; }, { replace: true });
  return (
    <Shell title={t('Roles', 'الأدوار')}>
      <PageHeader title={t('Roles', 'الأدوار')} description={t('Four roles. Everyone signed in is a business user. Approver, owner, reviewer and deputy are links to an item, not roles.', 'أربعة أدوار، وكل من يسجّل الدخول مستخدم أعمال. المعتمِد والمالك والمراجِع والنائب روابط بعنصر وليست أدوارًا.')} />
      <div className="mt-s5 flex flex-col gap-s5">
        <SegmentedControl label={t('View', 'العرض')} value={view} onValueChange={setView} options={[
          { value: 'capabilities', label: t('What each role can do', 'ما يتيحه كل دور') },
          { value: 'holders', label: t('Who holds them', 'من يحملها') },
          { value: 'teams', label: t('Team admins', 'مسؤولو الفرق') },
        ]} />
        {view === 'capabilities' && <Capabilities />}
        {view === 'holders' && <Holders />}
        {view === 'teams' && <TeamAdmins />}
      </div>
    </Shell>
  );
}

/** Read-only RoleMatrix; P1.5 separation of duties and P1.4 FDE limits are rows. */
function Capabilities() {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const scope = [t('Own teams', 'فرقه فقط'), t('Organisation', 'المؤسسة كلها')];
  const subjects: MatrixSubject[] = [
    { id: 'user', kind: 'role', name: t('Business user', 'مستخدم أعمال') },
    ...ROLE_COLS.map((r) => ({ id: r, kind: 'role' as const, name: w.role[r] })),
    { id: 'fde', kind: 'role', name: w.role.fde },
  ];
  const items: MatrixItem[] = [
    { id: 'ask', kind: t('Work', 'العمل'), name: t('Ask agents and decide what they prepare', 'الطلب من الوكلاء والقرار فيما يجهزونه'), valueType: 'boolean' },
    { id: 'build', kind: t('Build', 'البناء'), name: t('Build and test agents', 'بناء الوكلاء واختبارها'), valueType: 'level', levels: [t('In scope', 'ضمن النطاق')] },
    { id: 'publish', kind: t('Build', 'البناء'), name: t('Publish agents', 'نشر الوكلاء'), valueType: 'level', levels: [t('Approval', 'باعتماد')] },
    { id: 'release', kind: t('Govern', 'الحوكمة'), name: t('Approve releases', 'اعتماد الإصدارات'), valueType: 'level', levels: scope },
    { id: 'people', kind: t('Govern', 'الحوكمة'), name: t('Manage people and groups', 'إدارة الأشخاص والمجموعات'), valueType: 'level', levels: scope },
    { id: 'builderRole', kind: t('Govern', 'الحوكمة'), name: t('Grant the builder role', 'منح دور منشئ الوكلاء'), valueType: 'level', levels: scope },
    { id: 'assign', kind: t('Govern', 'الحوكمة'), name: t('Assign scopes and items', 'تعيين النطاقات والعناصر'), valueType: 'level', levels: scope },
    { id: 'own', kind: t('Govern', 'الحوكمة'), name: t('Approve own requests, releases or policies', 'اعتماد طلباته أو إصداراته أو سياساته'), valueType: 'boolean' },
    { id: 'decide', kind: t('Govern', 'الحوكمة'), name: t('Decide beyond own access', 'القرار خارج صلاحياته'), valueType: 'boolean' },
    { id: 'settings', kind: t('Govern', 'الحوكمة'), name: t('Change organisation settings', 'تغيير إعدادات المؤسسة'), valueType: 'boolean' },
    { id: 'ledger', kind: t('Audit', 'التدقيق'), name: t('Read the ledger and export evidence', 'قراءة السجل وتصدير الأدلة'), valueType: 'level', levels: scope },
  ];
  const c = (value: boolean | string | null, text?: string, source: 'role' | 'temporary' | 'block' = 'role') => ({ value, source, sourceText: text });
  const no = c(null);
  const sod = c(null, t('Separation of duties: never their own', 'فصل المهام: لا يعتمد ما يخصه أبدًا'), 'block');
  const cells: MatrixCells = {
    user: { ask: c(true), build: no, publish: no, release: no, people: no, builderRole: no, assign: no, own: sod, decide: no, settings: no, ledger: c(scope[0], t('Their own history only', 'سجله فقط')) },
    builder: { ask: c(true), build: c(t('In scope', 'ضمن النطاق')), publish: c(t('Approval', 'باعتماد'), t('Publishing needs approval when the rules say so', 'يحتاج النشر اعتمادًا حين تقتضي القواعد')), release: no, people: no, builderRole: no, assign: no, own: sod, decide: no, settings: no, ledger: c(scope[0]) },
    team_admin: { ask: c(true), build: no, publish: no, release: c(scope[0]), people: c(scope[0]), builderRole: c(scope[0]), assign: c(scope[0], t('Within their teams\' scopes', 'ضمن نطاقات فرقه')), own: sod, decide: no, settings: no, ledger: c(scope[0]) },
    admin: { ask: c(true), build: no, publish: no, release: c(scope[1]), people: c(scope[1]), builderRole: c(scope[1]), assign: c(scope[1]), own: sod, decide: c(null, t('D28 stand-in: admins decide only within their own access', 'بديل D28: يقرر المسؤول ضمن صلاحياته فقط')), settings: c(true), ledger: c(scope[1]) },
    auditor: { ask: c(true), build: no, publish: no, release: no, people: no, builderRole: no, assign: no, own: sod, decide: no, settings: no, ledger: c(scope[1], t('Read only', 'للقراءة فقط')) },
    fde: { ask: no, build: c(t('In scope', 'ضمن النطاق'), t('One engagement scope, until its end date', 'نطاق مهمة واحدة حتى تاريخ انتهائها'), 'temporary'), publish: c(t('Approval', 'باعتماد')), release: c(null, t('Never approves releases, decisions or scope requests', 'لا يعتمد الإصدارات أو القرارات أو طلبات النطاق'), 'block'), people: no, builderRole: no, assign: no, own: sod, decide: no, settings: no, ledger: no },
  };
  return <RoleMatrix subjects={subjects} items={items} cells={cells} status={forcedState() === 'error' ? 'error' : forcedState() === 'loading' ? 'loading' : 'ready'} onRetry={() => location.reload()} locale={lang} />;
}

/** Editable people × roles. Pending edits are reviewed as one change; the last active admin stays (A2.7). */
function Holders() {
  const t = useT();
  const v = useViewer();
  const q = useApi(['people', 'list', v.id], () => listPeople(v.id));
  return (
    <Async q={q} what={{ en: 'roles', ar: 'الأدوار' }}>
      {(rows) => <HoldersMatrix rows={rows} />}
    </Async>
  );
  void t;
}

function HoldersMatrix({ rows }: { rows: PersonRow[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const v = useViewer();
  const w = useWords();
  const join = useJoin();
  const dir = useDirectory();
  const qc = useQueryClient();
  const toast = useToast();
  const [extra, setExtra] = useState<string[]>([]);
  const [pending, setPending] = useState<Record<string, Record<string, boolean | string | null>>>({});
  const [review, setReview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = rows.filter((p) => (p.roles.some((r) => r !== 'fde') || extra.includes(p.id)) && p.status !== 'deprovisioned');
  const subjects: MatrixSubject[] = shown.map((p) => ({ id: p.id, kind: 'person', name: bi(p.name), readOnlyReason: v.canEditPerson(p) ? undefined : t('Not in your teams', 'ليس ضمن فرقك') }));
  const items: MatrixItem[] = ROLE_COLS.map((r) => ({ id: r, kind: t('Roles', 'الأدوار'), name: w.role[r], valueType: 'boolean' }));
  const cells: MatrixCells = useMemo(() => Object.fromEntries(shown.map((p) => [p.id, Object.fromEntries(ROLE_COLS.map((r) => {
    const gs = p.grants.filter((g) => g.role === r);
    if (!gs.length) return [r, { value: null, source: 'role' as const }];
    const direct = gs.some((g) => g.source === 'direct');
    const temp = gs.find((g) => g.endsAt);
    const via = gs.filter((g) => g.source !== 'direct').map((g) => (g.groupId === 'g_it_admins' ? t('IT admins (Entra ID)', 'مسؤولو تقنية المعلومات (Entra ID)') : g.groupId === 'g_builders' ? t('Agent builders group', 'مجموعة بناة الوكلاء') : g.groupId === 'g_auditors' ? t('Internal audit group', 'مجموعة التدقيق الداخلي') : g.groupId ?? ''));
    const teams = gs.flatMap((g) => g.teamIds ?? []).map((x) => TEAM_NAMES[x]);
    const parts = [direct ? t('Direct', 'مباشر') : '', ...via.map((x) => t(`Through ${x}`, `عبر ${x}`)), teams.length ? t(`Manages ${join(teams)}`, `يدير ${join(teams)}`) : '', direct && via.length ? t('Kept until both are removed', 'يبقى حتى إزالة المصدرين') : ''].filter(Boolean);
    const source = temp ? 'temporary' as const : !direct ? (gs.some((g) => g.source === 'idp_group') ? 'idp' as const : 'group' as const) : 'role' as const;
    return [r, { value: true, source, inherited: !direct, sourceText: parts.join('. ') }];
  }))])), [shown, t, join]);

  const count = Object.values(pending).reduce((n, r) => n + Object.keys(r).length, 0);
  const validate = (s: string, i: string, val: boolean | string | null) => {
    if (!v.isAdmin && i !== 'builder') return t('Only admins change this role.', 'يغيّر هذا الدور مسؤولو النظام فقط.');
    if (i === 'admin' && !val) {
      const removing = new Set([s, ...Object.entries(pending).filter(([, r]) => r.admin === null || r.admin === false).map(([id]) => id)]);
      const left = rows.filter((p) => p.status === 'active' && p.roles.includes('admin') && !removing.has(p.id));
      if (!left.length) return t(`You can't remove the last active admin.`, 'لا يمكن إزالة آخر مسؤول نشط.');
      const p = rows.find((x) => x.id === s);
      if (p?.grants.some((g) => g.role === 'admin' && g.source !== 'direct')) return t('Also held through IT admins in Entra ID. Remove it there too.', 'يحمله أيضًا عبر مسؤولي تقنية المعلومات في Entra ID، فأزله هناك أيضًا.');
    }
    if (i === 'team_admin' && val) return undefined;
    return undefined;
  };
  const word = (x: boolean | string | null | undefined) => (x ? t('Holds', 'يحمله') : t('Does not hold', 'لا يحمله'));
  const fields = Object.entries(pending).flatMap(([s, r]) => Object.keys(r).map((i) => ({ key: `${s}.${i}`, label: `${subjects.find((x) => x.id === s)?.name}, ${w.role[i as Role]}` })));
  const before = Object.fromEntries(fields.map((f) => { const [s, i] = f.key.split('.'); return [f.key, word(cells[s]?.[i]?.value)]; }));
  const after = Object.fromEntries(fields.map((f) => { const [s, i] = f.key.split('.'); return [f.key, word(pending[s][i])]; }));
  const gains = Object.values(pending).flatMap((r) => Object.values(r)).filter(Boolean).length;
  const losses = count - gains;

  if (review) {
    return (
      <ChangeReview kind="assignment" state={error ? 'bulk-blocked' : 'previewed'} previewedAt={new Date()} highImpact={losses > 0} locale={lang} alertText={error ?? undefined}
        change={{ id: t('New change', 'تغيير جديد'), title: t(`${count} role changes`, `${count} تغييرات في الأدوار`), author: { name: t('You', 'أنت') }, at: new Date(), before, after, fields,
          impact: [{ kind: 'people', direction: 'gain', count: gains }, { kind: 'people', direction: 'lose', count: losses, severity: losses ? 'warning' : 'none' }] }}
        onEdit={() => { setReview(false); setError(null); }} onDiscard={() => { setPending({}); setReview(false); setError(null); }}
        onPrimary={async () => {
          try {
            await saveRoleBatch(pending);
            setPending({}); setReview(false); qc.invalidateQueries({ queryKey: ['people'] });
            toast.show({ tone: 'success', message: t('Roles saved.', 'حُفظت الأدوار.') });
          } catch (e) { setError(e instanceof ApiError && e.message === 'last_admin' ? t(`Nothing applied. You can't remove the last active admin.`, 'لم يُطبق شيء. لا يمكن إزالة آخر مسؤول نشط.') : t('Nothing applied. Try again.', 'لم يُطبق شيء. أعد المحاولة.')); }
        }} />
    );
  }

  return (
    <div className="flex flex-col gap-s4">
      {v.isTeamAdmin && <InlineAlert tone="neutral" locale={lang} message={t(`You can grant and remove the builder role for people in ${join(v.teams.map((x) => TEAM_NAMES[x]))}.`, `يمكنك منح دور منشئ الوكلاء وإزالته لأشخاص ${join(v.teams.map((x) => TEAM_NAMES[x]))}.`)} />}
      <RoleMatrix view="person" subjects={subjects} items={items} cells={cells} editable={!v.readOnly} pending={pending} validate={validate}
        onEdit={(s, i, val) => setPending((p) => ({ ...p, [s]: { ...p[s], [i]: val } }))} onReview={() => setReview(true)}
        status={forcedState() === 'partial' ? 'partial' : 'ready'} syncedAt="09:30"
        toolbar={!v.readOnly ? (
          <PersonPicker size="sm" label={t('Add a person to the matrix', 'إضافة شخص إلى الجدول')} className="min-w-[260px] [&_label]:sr-only"
            entries={dir.people.filter((e) => !shown.some((p) => p.id === e.id) && (v.isAdmin || rows.some((r) => r.id === e.id)))} value={null}
            onValueChange={(x) => { if (x) setExtra((s) => [...s, x as string]); }} status={dir.status} locale={lang} />
        ) : undefined}
        locale={lang} />
    </div>
  );
}

/** P1.2, P1.8: teams, their team admins and what they manage; a team without one is flagged. */
function TeamAdmins() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const num = useNum();
  const v = useViewer();
  const q = useApi(['people', 'team-admins'], listTeamAdmins);
  const people = useApi(['people', 'list', v.id], () => listPeople(v.id));
  const [nameFor, setNameFor] = useState<TeamAdminRow | null>(null);
  const nm = (id: string) => people.data?.find((p) => p.id === id);
  const columns: DataTableColumn<TeamAdminRow>[] = [
    { id: 'team', header: t('Team', 'الفريق'), width: 180, list: 'title', sortValue: (r) => bi(r.name), cell: (r) => bi(r.name) },
    { id: 'admins', header: t('Team admins', 'مسؤولو الفريق'), width: 260, list: 'meta',
      cell: (r) => (r.adminIds.length ? <span className="flex flex-col gap-s1">{r.adminIds.map((id) => { const p = nm(id); return p ? <PersonName key={id} p={p} /> : null; })}</span> : <StatusText tone="warning">{t('No team admin', 'دون مسؤول فريق')}</StatusText>) },
    { id: 'manage', header: t('They manage', 'يديرون'), width: 320, priority: 'low', list: 'none',
      cell: (r) => <span className="text-fg-secondary">{t(`${num(r.people)} people, ${num(r.groups)} groups, builder role, assignments in team scopes`, `${num(r.people)} أشخاص، ${num(r.groups)} مجموعات، دور منشئ الوكلاء، التعيينات ضمن نطاقات الفريق`)}</span> },
    { id: 'builders', header: t('Builders', 'منشئو الوكلاء'), width: 110, align: 'end', list: 'trailing', sortValue: (r) => r.builders, cell: (r) => <span className="tabular-nums">{num(r.builders)}</span> },
  ];
  return (
    <Async q={q} what={{ en: 'teams', ar: 'الفرق' }} empty={{ kind: 'first-use', title: t('No teams yet.', 'لا فرق بعد.') }} isEmpty={(d) => !d.length}>
      {(rows) => (
        <div className="flex flex-col gap-s4">
          {rows.filter((r) => !r.adminIds.length).map((r) => (
            <InlineAlert key={r.teamId} tone="warning" locale={lang} message={t(`${r.name.en} has no team admin. Its requests go to organisation admins.`, `لا مسؤول لفريق ${r.name.ar}، فتصل طلباته إلى مسؤولي المؤسسة.`)}
              action={v.isAdmin ? { label: t('Name a team admin', 'تعيين مسؤول فريق'), onSelect: () => setNameFor(r) } : undefined} />
          ))}
          <DataTable label={t('Team admins', 'مسؤولو الفرق')} columns={columns} rows={rows} getRowId={(r) => r.teamId} rowLabel={(r) => bi(r.name)} paging="none" locale={lang}
            rowActions={(r) => (v.isAdmin ? [{ label: t('Name a team admin', 'تعيين مسؤول فريق'), onSelect: () => setNameFor(r) }] : undefined)}
            empty={<EmptyState kind="no-results" title={t('No teams.', 'لا فرق.')} locale={lang} />} />
          <NameTeamAdmin team={nameFor} onClose={() => setNameFor(null)} />
        </div>
      )}
    </Async>
  );
}

function NameTeamAdmin({ team, onClose }: { team: TeamAdminRow | null; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const dir = useDirectory();
  const qc = useQueryClient();
  const toast = useToast();
  const [who, setWho] = useState<string | null>(null);
  return (
    <Dialog open={!!team} onOpenChange={(o) => { if (!o) { onClose(); setWho(null); } }} size="sm" locale={lang}
      title={team ? t(`Team admin for ${team.name.en}`, `مسؤول فريق ${team.name.ar}`) : ''}
      description={t('They manage this team\'s people, groups and builder role, within its scopes.', 'يدير أشخاص الفريق ومجموعاته ودور منشئ الوكلاء ضمن نطاقاته.')}
      confirmLabel={t('Make team admin', 'تعيين مسؤولًا للفريق')} confirmDisabled={!who} pendingLabel={t('Saving', 'جارٍ الحفظ')}
      onConfirm={async () => {
        const d = await getPerson(who!);
        const g = d.person.grants.find((x) => x.role === 'team_admin' && x.source === 'direct');
        const next = g ? d.person.grants.map((x) => (x === g ? { ...x, teamIds: [...new Set([...(x.teamIds ?? []), team!.teamId])] } : x)) : [...d.person.grants, { role: 'team_admin' as const, source: 'direct' as const, teamIds: [team!.teamId] }];
        await saveRoles(who!, next);
        qc.invalidateQueries({ queryKey: ['people'] });
        toast.show({ tone: 'success', message: t(`${d.person.name.en} is team admin for ${team!.name.en}.`, `أصبح ${d.person.name.ar} مسؤولًا لفريق ${team!.name.ar}.`) });
        setWho(null);
      }}>
      <PersonPicker label={t('Person', 'الشخص')} entries={dir.people} value={who} onValueChange={(x) => setWho(x as string | null)} status={dir.status} locale={lang} />
    </Dialog>
  );
}
