import { useId, type ReactNode } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { Avatar, Divider, StatusText, Tabs, type DirectoryEntry, type StatusTone } from '@auton/ui';
import { useApi } from '../../lib/query';
import { listDirectory } from './api';
import type { Person, Role } from '../../api/types';
import { useSession } from '../../app/session';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import { managedTeams } from './logic';
import type { HoldingKind, ItemType, PersonRecord } from './types';

/** Small shared pieces for the people screens. Compositions of @auton/ui only. */

/** Who is looking and what they may change. Admins: everything; team admins: their teams (P1.2, P1.3, P3.9); auditors read. */
export function useViewer() {
  const { user, has } = useSession();
  const id = user?.id ?? '';
  const isAdmin = has('admin');
  const teams = isAdmin ? [] : managedTeams(id);
  const isTeamAdmin = !isAdmin && teams.length > 0;
  return {
    id, isAdmin, isTeamAdmin, teams, readOnly: !isAdmin && !isTeamAdmin,
    canEditPerson: (p: Pick<Person, 'teamId'>) => isAdmin || teams.includes(p.teamId),
    canEditGroup: (g: { teamId?: string; source: string }) => g.source === 'auton' && (isAdmin || (!!g.teamId && teams.includes(g.teamId))),
  };
}

export function useWords() {
  const t = useT();
  const role: Record<Role, string> = {
    builder: t('Builder', 'مُنشئ الوكلاء'), team_admin: t('Team admin', 'مسؤول الفريق'), admin: t('Admin', 'مسؤول النظام'),
    auditor: t('Auditor', 'المدقّق'), fde: t('Auton FDE', 'مهندس أوتون الميداني'),
  };
  const status: Record<Person['status'], [string, StatusTone]> = {
    active: [t('Active', 'نشط'), 'success'], invited: [t('Invited', 'مدعو'), 'neutral'],
    suspended: [t('Deactivated', 'موقوف'), 'muted'], deprovisioned: [t('Removed in Entra ID', 'محذوف من Entra ID'), 'warning'],
  };
  const source: Record<Person['source'], string> = { idp: 'Entra ID', manual: t('Added in Auton', 'أُضيف في أوتون') };
  const holding: Record<HoldingKind, [string, string]> = {
    agent: [t('Agent', 'وكيل'), t('Agents', 'الوكلاء')], decision: [t('Waiting decision', 'قرار بانتظار الاعتماد'), t('Waiting decisions', 'قرارات بانتظار الاعتماد')],
    scope_request: [t('Scope request', 'طلب توسيع النطاق'), t('Scope requests', 'طلبات توسيع النطاق')], share: [t('Share', 'مشاركة'), t('Shares', 'المشاركات')],
    schedule: [t('Schedule', 'جدول'), t('Schedules', 'الجداول')], approval: [t('Approver link', 'رابط اعتماد'), t('Approver links', 'روابط الاعتماد')],
    connector: [t('Connector', 'موصل'), t('Connectors', 'الموصلات')], library: [t('Library', 'مكتبة'), t('Libraries', 'المكتبات')],
    tool: [t('Tool', 'أداة'), t('Tools', 'الأدوات')], scope: [t('Scope', 'نطاق'), t('Scopes', 'النطاقات')],
    group: [t('Group', 'مجموعة'), t('Groups', 'المجموعات')], api_key: [t('API key', 'مفتاح API'), t('API keys', 'مفاتيح API')],
  };
  const itemType: Record<ItemType, string> = {
    role: t('Role', 'الدور'), model: t('Model', 'النموذج'), connector: t('Connector', 'الموصل'), tool: t('Tool', 'الأداة'), library: t('Library', 'المكتبة'),
    agent_type: t('Agent type', 'نوع الوكيل'), autonomy: t('Autonomy ceiling', 'الحد الأعلى للاستقلالية'), budget: t('Budget', 'الميزانية'),
    channel: t('Channel', 'القناة'), external: t('External agent', 'وكيل خارجي'), right: t('Building right', 'صلاحية البناء'),
  };
  return { role, status, source, holding, itemType };
}

export function PersonStatus({ p }: { p: Pick<Person, 'status'> }) {
  const { status } = useWords();
  const [w, tone] = status[p.status];
  return <StatusText tone={tone}>{w}</StatusText>;
}

/** Avatar and name, linked to the person page. */
export function PersonName({ p, href = true, meta }: { p: Pick<PersonRecord, 'id' | 'name'>; href?: boolean; meta?: ReactNode }) {
  const bi = useBi();
  const name = bi(p.name);
  const label = <bdi className="truncate">{name}</bdi>;
  return (
    <span className="flex min-w-0 items-center gap-s2">
      <Avatar name={name} size="sm" decorative />
      <span className="flex min-w-0 flex-col">
        {href ? <RouterLink to={`/admin/people/${p.id}`} className="truncate text-fg-primary underline-offset-4 hover-fine:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus">{label}</RouterLink> : label}
        {meta && <span className="truncate text-caption text-fg-tertiary">{meta}</span>}
      </span>
    </span>
  );
}

/** A titled region with no box: heading, optional end action, content, and a hairline before the next. */
export function Section({ title, count, end, children, divider = true, id }: { title: string; count?: number; end?: ReactNode; children: ReactNode; divider?: boolean; id?: string }) {
  const hid = useId();
  return (
    <>
    {divider && <Divider spacing="none" />}
    <section aria-labelledby={hid} id={id} className="flex flex-col gap-s4">
      <div className="flex min-h-control-sm flex-wrap items-center gap-s3">
        <h2 id={hid} className="m-0 font-display text-heading text-fg-primary">
          {title}{count != null && <span className="ms-s2 text-label font-normal tabular-nums text-fg-tertiary">{count}</span>}
        </h2>
        {end && <div className="ms-auto flex items-center gap-s2">{end}</div>}
      </div>
      {children}
    </section>
    </>
  );
}

/** Second-level navigation for the People item: list, owners needed, history, check access. */
export function PeopleTabs() {
  const t = useT();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const items = [
    { value: '/admin/people', label: t('People', 'الأشخاص'), href: '/admin/people' },
    { value: '/admin/people/orphaned', label: t('Owner needed', 'بحاجة إلى مالك'), href: '/admin/people/orphaned' },
    { value: '/admin/people/history', label: t('Changes', 'التغييرات'), href: '/admin/people/history' },
    { value: '/admin/people/check', label: t('Check access', 'تحقّق من الصلاحية'), href: '/admin/people/check' },
  ];
  return (
    <Tabs as="nav" className="mt-s6" label={t('People views', 'عروض الأشخاص')} items={items} value={pathname} height="md"
      onNavigate={(value, e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); nav(value); }} />
  );
}

/** "Finance" scope line for team admins. */
export function useScopeFact(): { label: string; value: string } | null {
  const t = useT();
  const bi = useBi();
  const v = useViewer();
  const lang = useLang();
  if (!v.isTeamAdmin) return null;
  const names = v.teams.map((id) => bi(TEAM_NAMES[id] ?? { en: id, ar: id }));
  return { label: t('You manage', 'تدير'), value: new Intl.ListFormat(lang === 'ar' ? 'ar' : 'en', { type: 'conjunction' }).format(names) };
}

export const TEAM_NAMES: Record<string, Bi> = {
  t_fin: { en: 'Finance', ar: 'المالية' }, t_ops: { en: 'Operations', ar: 'العمليات' }, t_ppl: { en: 'People', ar: 'الموارد البشرية' },
  t_it: { en: 'IT', ar: 'تقنية المعلومات' }, t_legal: { en: 'Legal', ar: 'الشؤون القانونية' },
};

/** Joins bilingual names with the locale's list format. */
export function useJoin() {
  const lang = useLang();
  const bi = useBi();
  return (xs: (Bi | string)[]) => new Intl.ListFormat(lang === 'ar' ? 'ar' : 'en', { type: 'conjunction' }).format(xs.map(bi));
}

/** Numbers with Western digits in both languages. */
export function useNum() {
  return (n: number) => new Intl.NumberFormat('en-US').format(n);
}

/** ListRow container: hairlines inset under each row (no boxes). */
/** Static rows with no hover tint: text on the content edge, full-width hairlines. */
export const LIST_FLAT = "m-0 w-full list-none p-0 [&>li]:relative [&>li:not(:last-child)]:after:pointer-events-none [&>li:not(:last-child)]:after:absolute [&>li:not(:last-child)]:after:inset-x-0 [&>li:not(:last-child)]:after:bottom-0 [&>li:not(:last-child)]:after:h-px [&>li:not(:last-child)]:after:bg-line-default [&>li:not(:last-child)]:after:content-['']";

export const LIST = "m-0 w-full list-none p-0 [&>li]:relative [&>li:not(:last-child)]:after:pointer-events-none [&>li:not(:last-child)]:after:absolute [&>li:not(:last-child)]:after:inset-x-s4 [&>li:not(:last-child)]:after:bottom-0 [&>li:not(:last-child)]:after:h-px [&>li:not(:last-child)]:after:bg-line-default [&>li:not(:last-child)]:after:content-['']";

/** Directory entries for PersonPicker: active people and groups. */
export function useDirectory() {
  const bi = useBi();
  const q = useApi(['people', 'directory'], listDirectory);
  const people: DirectoryEntry[] = (q.data?.people ?? []).map((p) => ({ id: p.id, type: 'person', name: bi(p.name), email: p.email, team: bi(TEAM_NAMES[p.teamId] ?? { en: '', ar: '' }) }));
  const groups: DirectoryEntry[] = (q.data?.groups ?? []).map((g) => ({ id: g.id, type: 'group', name: bi(g.name), members: g.members, team: g.teamId ? bi(TEAM_NAMES[g.teamId]) : undefined }));
  return { people, groups, all: [...people, ...groups], status: (q.isLoading ? 'loading' : q.error ? 'error' : 'idle') as 'loading' | 'error' | 'idle', retry: () => q.refetch() };
}
