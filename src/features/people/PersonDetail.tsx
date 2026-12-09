import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ellipsis, Users } from 'lucide-react';
import {
  Avatar, Button, Checkbox, Dialog, EmptyState, Field, IconButton, InlineAlert, Input, ListRow, Menu, PageHeader, RelativeTime, Sheet,
  StatusText, TextButton, useToast,
} from '@auton/ui';
import { AGENTS } from '../../api/fixtures/agents';
import { TEAMS } from '../../api/fixtures/org';
import type { Role } from '../../api/types';
import { Shell } from '../../app/Shell';
import { Async, ListSkeleton, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { ApiError } from '../../api/mock';
import { EffectiveTable } from './AccessParts';
import { getPerson, reactivatePerson, saveRoles } from './api';
import type { Holding, HoldingKind, PersonDetail as Detail, RoleGrant } from './types';
import { LIST, PersonName, PersonStatus, Section, useJoin, useViewer, useWords } from './ui';

const HOLD_ORDER: HoldingKind[] = ['agent', 'decision', 'scope_request', 'share', 'schedule', 'approval', 'connector', 'library', 'tool', 'scope', 'group', 'api_key'];

/** P1.6, A2.1, P3.7, S21: one page with a person's roles and where each comes from, groups, effective access with the
 *  reason, everything they own or hold, deputy and recent changes. */
export function PersonDetail() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const q = useApi(['people', 'person', id], () => getPerson(id));
  const name = q.data ? bi(q.data.person.name) : '';
  return (
    <Shell title={name || t('Person', 'شخص')} breadcrumbs={[{ label: t('People', 'الأشخاص'), href: '/admin/people' }, { label: name || undefined, loading: q.isLoading }]}>
      <Async q={q} what={{ en: 'this person', ar: 'بيانات هذا الشخص' }} skeleton={<><PageHeader title="" loading facts={[{ label: '', value: '' }, { label: '', value: '' }, { label: '', value: '' }]} /><ListSkeleton /></>}>
        {(d) => <PersonBody d={d} />}
      </Async>
    </Shell>
  );
}

function PersonBody({ d }: { d: Detail }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const v = useViewer();
  const w = useWords();
  const join = useJoin();
  const [params, setParams] = useSearchParams();
  const p = d.person;
  const editable = v.canEditPerson(p) && p.status !== 'deprovisioned';
  const inactive = p.status === 'suspended' || p.status === 'deprovisioned';
  const open = (k: string) => setParams((s) => { s.set(k, '1'); return s; }, { replace: true });
  const close = (k: string) => setParams((s) => { s.delete(k); return s; }, { replace: true });

  const more = [
    ...(editable ? [{ label: t('Change roles', 'تغيير الأدوار'), onSelect: () => open('roles') }] : []),
    { label: t('Check an action', 'التحقق من إجراء'), href: `/admin/people/check?person=${p.id}` },
    ...(v.isAdmin && !inactive ? [{ type: 'separator' as const }, { label: t('Deactivate and reassign', 'إيقاف الحساب ونقل العناصر'), tone: 'danger' as const, onSelect: () => nav(`/admin/people/${p.id}/deactivate`) }] : []),
  ];

  const byKind = HOLD_ORDER.map((k) => [k, d.holdings.filter((h) => h.kind === k)] as const).filter(([, xs]) => xs.length);
  const nm = (x?: string | null) => (x && d.names[x]) || { en: '', ar: '' };

  return (
    <div className="flex flex-col gap-s6">
      <PageHeader
        kind={{ label: t('People', 'الأشخاص'), icon: Users, href: '/admin/people' }}
        title={<span className="flex items-center gap-s3"><Avatar name={bi(p.name)} size="lg" decorative /><bdi>{bi(p.name)}</bdi></span>}
        description={<>{bi(p.title)}{p.title.en && ' · '}<bdi dir="ltr">{p.email}</bdi></>}
        actions={<>
          {inactive && v.isAdmin
            ? <Button variant="primary" onClick={() => open('reactivate')}>{t('Reactivate', 'إعادة تفعيل')}</Button>
            : editable ? <Button variant="primary" onClick={() => nav(`/admin/people/assign?people=${p.id}`)}>{t('Assign access', 'تعيين صلاحية')}</Button> : null}
          {!v.readOnly && <Menu align="end" trigger={<IconButton icon={Ellipsis} label={t(`More actions for ${p.name.en}`, `إجراءات أخرى لـ${p.name.ar}`)} />} items={more} />}
        </>}
        facts={[
          { label: t('Status', 'الحالة'), value: <PersonStatus p={p} /> },
          { label: t('Team', 'الفريق'), value: bi(p.teamName) },
          { label: t('Source', 'المصدر'), value: w.source[p.source] },
          { label: t('Last active', 'آخر نشاط'), value: p.lastSeen ? <RelativeTime date={p.lastSeen} locale={lang} /> : null },
          { label: t('Deputy', 'النائب'), value: d.deputy ? <PersonName p={d.deputy} /> : null },
        ]}
        factsEmptyText={t('Not set', 'غير محدد')}
      />

      {p.status === 'deprovisioned' && (
        <InlineAlert tone="warning" locale={lang} message={<>
          {t('Removed in Entra ID ', 'حُذف من Entra ID ')}<RelativeTime date={p.deactivatedAt} locale={lang} tone="inherit" />.{' '}
          {d.moved.length ? t(`${d.moved.length} waiting decisions moved at once to the next approver.`, `نُقلت ${d.moved.length} قرارات بانتظار الاعتماد فورًا إلى المعتمِد التالي.`) : t('Nothing was waiting on them.', 'لم يكن لديه ما ينتظر.')}
        </>} />
      )}
      {p.status === 'suspended' && (
        <InlineAlert tone="neutral" locale={lang} message={<>{t('Deactivated ', 'أُوقف الحساب ')}<RelativeTime date={p.deactivatedAt} locale={lang} tone="inherit" />. {t('Items reassigned then stay with their new owners if they come back.', 'تبقى العناصر المنقولة مع ملّاكها الجدد إذا عاد.')}</>} />
      )}

      <Section title={t('Roles', 'الأدوار')} divider={false} end={editable ? <TextButton onClick={() => open('roles')}>{t('Change roles', 'تغيير الأدوار')}</TextButton> : undefined}>
        <RoleList grants={p.grants} names={d.names} />
      </Section>

      {d.moved.length > 0 && (
        <Section title={t('Moved when removed in Entra ID', 'نُقل عند الحذف من Entra ID')} count={d.moved.length}>
          <ul className={LIST}>
            {d.moved.map((h) => (
              <ListRow key={h.id} title={bi(h.name)} href={`/decisions/${h.id}`}
                meta={[t(`Now with ${nm(h.holderId).en}`, `الآن لدى ${nm(h.holderId).ar}`), <RelativeTime key="m" date={h.movedAt} locale={lang} tone="inherit" />]}
                trailing={h.due && Date.parse(h.due) < Date.now() ? <StatusText tone="danger">{t('Overdue', 'متأخر')}</StatusText> : <StatusText tone="warning">{t('Waiting', 'بانتظار الاعتماد')}</StatusText>} locale={lang} />
            ))}
          </ul>
        </Section>
      )}

      <Section title={t('Groups', 'المجموعات')} count={d.groups.length}>
        {d.groups.length ? (
          <ul className={LIST}>
            {d.groups.map(({ group, direct, path }) => (
              <ListRow key={group.id} href={`/admin/groups/${group.id}`} title={bi(group.name)} locale={lang}
                meta={[direct ? t('Direct member', 'عضو مباشر') : t(`Through ${path.slice(0, -1).map(bi).join(', ')}`, `عبر ${path.slice(0, -1).map(bi).join('، ')}`), group.source === 'idp' ? 'Entra ID' : t('Auton group', 'مجموعة أوتون')]}
                trailing={group.syncLost ? <StatusText tone="warning">{t('Removed in Entra ID', 'حُذفت من Entra ID')}</StatusText> : undefined} />
            ))}
          </ul>
        ) : <EmptyState kind="none-today" title={t('Not in any group.', 'ليس ضمن أي مجموعة.')} locale={lang} />}
      </Section>

      <Section title={t('Effective access', 'الصلاحيات الفعلية')} count={d.access.length}
        end={<TextButton onClick={() => nav(`/admin/people/check?person=${p.id}`)}>{t('Check an action', 'التحقق من إجراء')}</TextButton>}>
        <EffectiveTable access={d.access} empty={<EmptyState kind="none-today" title={t('No access granted yet.', 'لم تُمنح أي صلاحية بعد.')} locale={lang} />} />
      </Section>

      <Section title={t('Owns and holds', 'يملك ويتولى')} count={d.holdings.length}
        end={v.isAdmin && !inactive && d.holdings.length ? <TextButton onClick={() => nav(`/admin/people/${p.id}/deactivate`)}>{t('Reassign', 'نقل الملكية')}</TextButton> : undefined}>
        {byKind.length ? (
          <div className="flex flex-col gap-s5">
            {byKind.map(([k, xs]) => (
              <div key={k} className="flex flex-col gap-s2">
                <h3 className="m-0 text-label text-fg-secondary">{w.holding[k][1]} <span className="tabular-nums text-fg-tertiary">{xs.length}</span></h3>
                <ul className={LIST}>{xs.map((h) => <HoldingRow key={h.id} h={h} />)}</ul>
              </div>
            ))}
          </div>
        ) : <EmptyState kind="none-today" title={t('Owns nothing and holds nothing.', 'لا يملك شيئًا ولا يتولى شيئًا.')} locale={lang} />}
      </Section>

      <Section title={t('Recent changes', 'آخر التغييرات')} count={d.history.length}
        end={<TextButton onClick={() => nav('/admin/people/history')}>{t('All changes', 'كل التغييرات')}</TextButton>}>
        {d.history.length ? (
          <ul className={LIST}>
            {d.history.map((c) => (
              <ListRow key={c.id} title={bi(c.title)} locale={lang} density="compact"
                meta={[c.by === 'system' ? 'Entra ID' : bi(nm(c.by)), <RelativeTime key="t" date={c.at} locale={lang} tone="inherit" />]} />
            ))}
          </ul>
        ) : <EmptyState kind="none-today" title={t('No changes yet.', 'لا تغييرات بعد.')} locale={lang} />}
      </Section>

      <RolesSheet d={d} open={params.has('roles')} onClose={() => close('roles')} />
      <ReactivateDialog d={d} open={params.has('reactivate') && v.isAdmin} onClose={() => close('reactivate')} join={join} />
    </div>
  );
}

/** Roles with every source (P1.7), teams for team admins (P1.2), FDE engagement and end date (P1.4). */
function RoleList({ grants, names }: { grants: RoleGrant[]; names: Detail['names'] }) {
  const gname = (id?: string) => (id && names[id]) || { en: '', ar: '' };
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const join = useJoin();
  const roles = [...new Set(grants.map((g) => g.role))];
  if (!roles.length) return <p className="m-0 text-body-sm text-fg-secondary">{t('Business user. Can ask agents for work and decide what they prepare.', 'مستخدم أعمال: يطلب العمل من الوكلاء ويقرر فيما يجهزونه.')}</p>;
  return (
    <ul className={LIST}>
      {roles.map((r) => {
        const gs = grants.filter((g) => g.role === r);
        const src = gs.map((g) => (g.source === 'direct' ? t('Direct', 'مباشر') : t(`Through ${bi(gname(g.groupId))}${g.source === 'idp_group' ? ' (Entra ID)' : ''}`, `عبر ${bi(gname(g.groupId))}${g.source === 'idp_group' ? ' (Entra ID)' : ''}`)));
        const teams = gs.flatMap((g) => g.teamIds ?? []).map((id) => TEAMS.find((x) => x.id === id)?.name).filter(Boolean) as { en: string; ar: string }[];
        const eng = gs.find((g) => g.engagement);
        const meta = [
          join(src),
          ...(teams.length ? [t(`Manages ${join(teams)}`, `يدير ${join(teams)}`)] : []),
          ...(eng?.engagement ? [bi(eng.engagement)] : []),
          ...(eng?.endsAt ? [<span key="e">{t('Ends ', 'ينتهي ')}<RelativeTime date={eng.endsAt} locale={lang} tone="inherit" /></span>] : []),
        ];
        return (
          <ListRow key={r} title={w.role[r]} meta={meta} locale={lang}
            trailing={gs.length > 1 ? <StatusText tone="neutral">{t('Kept until both are removed', 'يبقى حتى إزالة المصدرين')}</StatusText>
              : r === 'fde' || eng ? <StatusText tone="neutral">{t('No approval rights', 'دون صلاحية اعتماد')}</StatusText> : undefined} />
        );
      })}
    </ul>
  );
}

function HoldingRow({ h }: { h: Holding }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const agent = AGENTS.find((a) => a.id === h.agentId);
  if (h.kind === 'agent' && agent) {
    return (
      <ListRow href={`/agents/${agent.id}`} leading={<Avatar kind="agent" agentId={agent.id} name={bi(agent.name)} size="sm" decorative />} title={bi(agent.name)} locale={lang}
        meta={[t(`Version ${agent.version}`, `الإصدار ${agent.version}`), agent.lastRun ? <span key="r">{t('Last run ', 'آخر تشغيل ')}<RelativeTime date={agent.lastRun} locale={lang} tone="inherit" /></span> : t('Not run yet', 'لم يعمل بعد')]}
        trailing={h.pendingAcceptBy ? <StatusText tone="warning">{t('Waiting to accept', 'بانتظار القبول')}</StatusText> : <StatusText tone={agent.status === 'paused' ? 'warning' : agent.status === 'draft' ? 'muted' : 'success'}>{statusWord(agent.status, t)}</StatusText>} />
    );
  }
  return (
    <ListRow title={bi(h.name)} locale={lang} href={h.kind === 'decision' ? `/decisions/${h.id}` : undefined}
      meta={[...(agent ? [bi(agent.name)] : []), ...(h.detail ? [bi(h.detail)] : [])]}
      trailing={h.due ? <span className="text-caption text-fg-secondary">{Date.parse(h.due) < Date.now() ? t('Overdue ', 'متأخر ') : t('Due ', 'يستحق ')}<RelativeTime date={h.due} locale={lang} tone="inherit" /></span> : undefined} />
  );
}

const statusWord = (s: string, t: (en: string, ar: string) => string) =>
  ({ draft: t('Draft', 'مسودة'), testing: t('Testing', 'قيد الاختبار'), published: t('Live', 'يعمل'), paused: t('Paused', 'متوقف مؤقتًا'), archived: t('Archived', 'مؤرشف') } as Record<string, string>)[s] ?? s;

/** Change roles. Team admins only grant or remove builder for their teams (P1.3). The last active admin cannot be removed (A2.7). */
function RolesSheet({ d, open, onClose }: { d: Detail; open: boolean; onClose: () => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const v = useViewer();
  const w = useWords();
  const qc = useQueryClient();
  const toast = useToast();
  const p = d.person;
  const direct = (r: Role) => p.grants.find((g) => g.role === r && g.source === 'direct');
  const [roles, setRoles] = useState<Record<string, boolean>>({});
  const [teams, setTeams] = useState<string[]>([]);
  const [end, setEnd] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setRoles(Object.fromEntries((['builder', 'team_admin', 'admin', 'auditor'] as Role[]).map((r) => [r, !!direct(r)])));
    setTeams(direct('team_admin')?.teamIds ?? []);
    setEnd(direct('builder')?.endsAt?.slice(0, 10) ?? '');
    setError(null);
  }, [open]);
  const isFde = p.grants.some((g) => g.role === 'fde');
  const gname = (id?: string) => (id && d.names[id]) || { en: '', ar: '' };
  const groupGrants = (r: Role) => p.grants.filter((g) => g.role === r && g.source !== 'direct');
  const allowed = (r: Role) => v.isAdmin || r === 'builder';

  const save = async () => {
    setSaving(true); setError(null);
    const next: RoleGrant[] = [
      ...p.grants.filter((g) => g.source !== 'direct' || g.role === 'fde'),
      ...(Object.entries(roles).filter(([, on]) => on).map(([r]) => ({
        role: r as Role, source: 'direct' as const,
        ...(r === 'team_admin' ? { teamIds: teams } : {}),
        ...(r === 'builder' && isFde ? { engagement: direct('builder')?.engagement ?? { en: 'Engagement', ar: 'مهمة' }, endsAt: end ? new Date(end).toISOString() : undefined } : {}),
      }))),
    ];
    try {
      await saveRoles(p.id, next);
      qc.invalidateQueries({ queryKey: ['people'] });
      toast.show({ tone: 'success', message: t('Roles saved.', 'حُفظت الأدوار.') });
      onClose();
    } catch (e) {
      setError(e instanceof ApiError && e.message === 'last_admin'
        ? t(`You can't remove the last active admin. Make someone else admin first.`, 'لا يمكن إزالة آخر مسؤول نشط. عيّن مسؤولًا آخر أولًا.')
        : t('Could not save. Nothing changed. Try again.', 'تعذّر الحفظ ولم يتغير شيء. أعد المحاولة.'));
    } finally { setSaving(false); }
  };

  const teamAdminInvalid = roles.team_admin && !teams.length;
  const fdeInvalid = isFde && roles.builder && !end;
  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }} title={t(`Roles of ${p.name.en}`, `أدوار ${p.name.ar}`)} locale={lang} mode="modal"
      meta={t('Everyone signed in is a business user.', 'كل من يسجّل الدخول مستخدم أعمال.')}
      footer={<><Button variant="primary" onClick={save} loading={saving} disabled={!!teamAdminInvalid || !!fdeInvalid}>{t('Save roles', 'حفظ الأدوار')}</Button><Button variant="ghost" onClick={onClose}>{t('Cancel', 'إلغاء')}</Button></>}>
      <div className="flex flex-col gap-s5">
        {error && <InlineAlert tone="danger" message={error} live="assertive" focusOnMount locale={lang} />}
        {(['builder', 'team_admin', 'admin', 'auditor'] as Role[]).map((r) => {
          const gg = groupGrants(r);
          return (
            <div key={r} className="flex flex-col gap-s3">
              <Checkbox label={w.role[r]} checked={!!roles[r]} disabled={!allowed(r)} onCheckedChange={(c) => setRoles((s) => ({ ...s, [r]: c === true }))}
                hint={!allowed(r) ? t('Only admins change this role.', 'يغيّر هذا الدور مسؤولو النظام فقط.')
                  : gg.length ? t(`Also held through ${gg.map((g) => bi(gname(g.groupId))).join(', ')}. Stays until removed there too.`, `يحمله أيضًا عبر ${gg.map((g) => bi(gname(g.groupId))).join('، ')}، ويبقى حتى يُزال هناك أيضًا.`) : undefined} />
              {r === 'team_admin' && roles.team_admin && (
                <Field as="group" label={t('Teams they manage', 'الفرق التي يديرها')} error={teamAdminInvalid ? t('Choose at least one team.', 'اختر فريقًا واحدًا على الأقل.') : undefined} className="ps-s6">
                  <div className="flex flex-col gap-s2">
                    {TEAMS.map((x) => <Checkbox key={x.id} label={bi(x.name)} checked={teams.includes(x.id)} onCheckedChange={(c) => setTeams((s) => (c ? [...s, x.id] : s.filter((y) => y !== x.id)))} />)}
                  </div>
                </Field>
              )}
              {r === 'builder' && isFde && roles.builder && (
                <Field label={t('Engagement ends on', 'تنتهي المهمة في')} hint={t('Builder for this engagement only. No approval rights.', 'منشئ وكلاء لهذه المهمة فقط، دون صلاحية اعتماد.')} error={fdeInvalid ? t('Set an end date.', 'حدد تاريخ الانتهاء.') : undefined} className="ps-s6">
                  <Input type="text" inputMode="numeric" placeholder="2026-12-31" value={end} onChange={(e) => setEnd(e.target.value)} dir="ltr" />
                </Field>
              )}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

/** A2.10: reactivate without returning what was given away. */
function ReactivateDialog({ d, open, onClose }: { d: Detail; open: boolean; onClose: () => void; join: (x: string[]) => string }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const qc = useQueryClient();
  const toast = useToast();
  const p = d.person;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }} locale={lang}
      title={t(`Reactivate ${p.name.en}?`, `إعادة تفعيل ${p.name.ar}؟`)}
      description={p.source === 'idp' && p.status === 'deprovisioned'
        ? t('They are removed in Entra ID too. Restore them there, or they lose access again at the next sync.', 'حسابه محذوف في Entra ID أيضًا. أعِده هناك وإلا فقد الوصول في المزامنة التالية.')
        : t('They sign in again with their roles and groups.', 'يعود لتسجيل الدخول بأدواره ومجموعاته.')}
      confirmLabel={t('Reactivate', 'إعادة تفعيل')} pendingLabel={t('Reactivating', 'جارٍ التفعيل')}
      onConfirm={async () => { await reactivatePerson(p.id); qc.invalidateQueries({ queryKey: ['people'] }); toast.show({ tone: 'success', message: t(`${p.name.en} is active.`, `أصبح حساب ${p.name.ar} نشطًا.`) }); onClose(); }}>
      <p className="m-0 text-body-sm text-fg-secondary">
        {p.reassignedAt
          ? <>{t('Items reassigned ', 'تبقى العناصر المنقولة ')}<RelativeTime date={p.reassignedAt} locale={lang} tone="inherit" />{t(' stay with their new owners.', ' مع ملّاكها الجدد.')}</>
          : t('Nothing was reassigned when they left.', 'لم يُنقل شيء عند مغادرته.')}
      </p>
      <span className="sr-only">{bi(p.name)}</span>
    </Dialog>
  );
}
