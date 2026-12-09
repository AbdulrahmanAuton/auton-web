import { AGENTS } from '../../api/fixtures/agents';
import { TEAMS } from '../../api/fixtures/org';
import { ApiError, mock, mutate, newId } from '../../api/mock';
import type { Role } from '../../api/types';
import type { Bi } from '../../lib/i18n';
import { ACTION_LEVEL, AGENT_SCOPE, CATALOG, CHECK_ACTIONS, POLICY, TEAM_BUDGET, TEAM_SCOPE, db } from './fixtures';
import {
  activeAdmins, checkNesting, depthOf, groupById, groupsOf, itemById, managedTeams, membersOf, personById, resolve, rolesOf,
} from './logic';
import type {
  AccessCheck, AccessLayer, Assignment, AssignmentKind, BuildingRights, BulkResult, ChangeRecord, GroupDetail, GroupRow, Holding,
  PeopleGroup, PersonDetail, PersonRecord, PersonRow, RoleGrant, TeamAdminRow,
} from './types';

/** Typed functions for the people area. They call mock()/mutate() today and the real API later. */

const team = (id: string) => TEAMS.find((t) => t.id === id);
const now = () => new Date().toISOString();

function row(p: PersonRecord): PersonRow {
  return { ...p, roles: rolesOf(p), groupNames: groupsOf(p).filter((g) => g.direct).map((g) => g.group.name), teamName: team(p.teamId)?.name ?? { en: '', ar: '' } };
}

/** Admins and auditors see everyone; team admins see their teams (P1.2). */
function visible(viewerId: string) {
  const v = personById(viewerId);
  if (!v) return [];
  const r = rolesOf(v);
  if (r.includes('admin') || r.includes('auditor')) return db.people;
  const teams = managedTeams(viewerId);
  return db.people.filter((p) => teams.includes(p.teamId));
}

export const listPeople = (viewerId: string) => mock(() => visible(viewerId).map(row), { empty: [] as PersonRow[] });

export function getPerson(id: string) {
  return mock(() => {
    const p = personById(id);
    if (!p) throw new ApiError('not_found');
    const detail: PersonDetail = {
      person: row(p),
      groups: groupsOf(p),
      access: CATALOG.filter((i) => i.type !== 'role').map((i) => resolve(p, i)).filter((a) => a.contributions.length || a.outcome === 'blocked' && a.source === 'block'),
      holdings: db.holdings.filter((h) => h.holderId === id && !h.movedFrom),
      moved: db.holdings.filter((h) => h.movedFrom === id),
      manager: personById(p.managerId),
      deputy: personById(p.deputyId),
      history: db.history.filter((c) => c.subjects.some((s) => s.type === 'person' && s.id === id) || c.by === id).slice(0, 6),
      names: {},
    };
    const ids = [...p.grants.map((g) => g.groupId), ...detail.history.map((c) => c.by), ...detail.moved.map((h) => h.holderId)];
    for (const x of ids) { const n = groupById(x ?? '')?.name ?? personById(x)?.name; if (x && n) detail.names[x] = n; }
    return detail;
  });
}

function groupRow(g: PeopleGroup): GroupRow {
  const m = membersOf(g);
  return {
    ...g, direct: m.filter((x) => x.direct).length, nested: m.filter((x) => !x.direct).length, depth: depthOf(g),
    assigned: db.assignments.filter((a) => a.subject.type === 'group' && a.subject.id === g.id).length,
    children: db.groups.filter((x) => x.parentId === g.id).map((x) => x.id),
  };
}

export const listGroups = () => mock(() => db.groups.map(groupRow), { empty: [] as GroupRow[] });

export function getGroup(id: string) {
  return mock(() => {
    const g = groupById(id);
    if (!g) throw new ApiError('not_found');
    const assignments = db.assignments.filter((a) => a.subject.type === 'group' && a.subject.id === id);
    const references: GroupDetail['references'] = [
      ...assignments.map((a) => ({ id: a.id, kind: 'assignment' as const, name: itemById(a.itemId)!.name, detail: kindWords(a.kind) })),
      ...(id === 'g_fin_approvers' ? [{ id: 'rf_rule', kind: 'approval_rule' as const, name: { en: 'Payments over SAR 50,000.00', ar: 'المدفوعات فوق 50,000.00 ر.س' }, detail: { en: 'Approvers come from this group', ar: 'المعتمدون من هذه المجموعة' } }] : []),
      ...(id === 'g_treasury' ? [{ id: 'rf_share', kind: 'share' as const, name: { en: 'Procure to pay', ar: 'من الشراء إلى السداد' }, detail: { en: 'Shared with this group', ar: 'مشارك مع هذه المجموعة' } }] : []),
      ...(id === 'g_fin_all' ? [{ id: 'rf_budget', kind: 'budget' as const, name: { en: 'Finance team budget', ar: 'ميزانية فريق المالية' }, detail: { en: 'Alerts go to this group', ar: 'تصل التنبيهات إلى هذه المجموعة' } }, { id: 'rf_scope', kind: 'scope' as const, name: { en: 'Finance team scope', ar: 'نطاق فريق المالية' }, detail: { en: 'Assigned to this group', ar: 'معيّن لهذه المجموعة' } }] : []),
      ...(id === 'g_builders' ? [{ id: 'rf_build', kind: 'building' as const, name: { en: 'Building rights', ar: 'صلاحيات البناء' }, detail: { en: 'Build, share and publish', ar: 'البناء والمشاركة والنشر' } }] : []),
    ];
    const detail: GroupDetail = {
      group: groupRow(g),
      members: membersOf(g),
      owners: g.ownerIds.map((o) => personById(o)).filter((x): x is PersonRecord => !!x),
      parents: g.parentId ? [groupById(g.parentId)!].filter(Boolean) : [],
      children: db.groups.filter((x) => x.parentId === id),
      assignments,
      references,
    };
    return detail;
  });
}

const kindWords = (k: AssignmentKind): Bi =>
  k === 'grant' ? { en: 'Grant', ar: 'منح' } : k === 'block' ? { en: 'Block', ar: 'حظر' } : { en: 'Override', ar: 'استثناء' };

export const getSync = () => mock(() => db.sync);

export const listTeamAdmins = () => mock((): TeamAdminRow[] => db.teams.map((t) => {
  const ppl = db.people.filter((p) => p.teamId === t.id);
  return {
    teamId: t.id, name: t.name, adminIds: db.people.filter((p) => managedTeams(p.id).includes(t.id) && p.status === 'active').map((p) => p.id),
    people: ppl.length, groups: db.groups.filter((g) => g.teamId === t.id).length, builders: ppl.filter((p) => rolesOf(p).includes('builder')).length,
  };
}));

export type OrphanRow = Holding & { former?: { id: string; name: Bi; leftAt?: string }; interim?: Bi };
export const listOrphans = () => mock((): OrphanRow[] => db.holdings.filter((h) => h.holderId === null).map((h) => {
  const f = personById(h.formerId);
  return { ...h, former: f ? { id: f.id, name: f.name, leftAt: f.deactivatedAt } : undefined, interim: personById(h.interimId)?.name };
}), { empty: [] as OrphanRow[] });

export const listDirectory = () => mock(() => ({
  people: db.people.filter((p) => p.status === 'active'),
  groups: db.groups.map((g) => ({ id: g.id, name: g.name, teamId: g.teamId, members: membersOf(g).length, source: g.source })),
}), { ms: 150 });

export type HistoryRow = ChangeRecord & { byName: Bi; later?: { id: string; byName: Bi; at: string } };
export const listHistory = () => mock((): HistoryRow[] => db.history.map((c) => {
  const later = db.history.find((x) => x.id === c.supersededBy);
  const nm = (id: string): Bi => (id === 'system' ? { en: 'Entra ID sync', ar: 'مزامنة Entra ID' } : personById(id)?.name ?? { en: id, ar: id });
  return { ...c, byName: nm(c.by), later: later ? { id: later.id, byName: nm(later.by), at: later.at } : undefined };
}), { empty: [] as HistoryRow[] });
export const listCatalog = () => mock(() => CATALOG);
export const getBuilding = () => mock(() => db.building);
export const listCheckActions = () => mock(() => CHECK_ACTIONS);

/* Effective permission (S21.1): every layer must allow it; the first blocking layer decides. */
export function checkAccess(personId: string, agentId: string, actionId: string) {
  return mock((): AccessCheck => {
    const p = personById(personId);
    const action = CHECK_ACTIONS.find((a) => a.id === actionId && a.agentId === agentId);
    const agent = AGENTS.find((a) => a.id === agentId);
    if (!p || !action || !agent) throw new ApiError('not_found');
    const item = itemById(action.itemId)!;
    const need = ACTION_LEVEL[action.id] ?? 0;
    const lvl = (i: number) => item.levels[Math.max(0, i)] ?? item.levels[0];
    const access = resolve(p, item);
    const teamCeil = TEAM_SCOPE[agent.teamId]?.[item.id] ?? item.ceiling;
    const agentCeil = AGENT_SCOPE[agent.id]?.[item.id] ?? -1;
    const teamName = team(agent.teamId)?.name ?? { en: '', ar: '' };
    const allows = (ceil: number) => ceil >= need;
    const layers: AccessLayer[] = [
      { id: 'baseline', name: { en: 'Organisation baseline', ar: 'النطاق الأساسي للمؤسسة' }, outcome: allows(item.ceiling) ? 'allowed' : 'blocked', version: 'v12',
        detail: item.ceiling < 0 ? { en: `${item.name.en} is not allowed`, ar: `${item.name.ar} غير مسموح` } : { en: `Up to ${lvl(item.ceiling).en}`, ar: `حتى ${lvl(item.ceiling).ar}` } },
      { id: 'team', name: { en: `${teamName.en} team scope`, ar: `نطاق فريق ${teamName.ar}` }, outcome: allows(teamCeil) ? 'allowed' : 'blocked', version: 'v7',
        detail: teamCeil < 0 ? { en: `${item.name.en} removed for this team`, ar: `أُزيل ${item.name.ar} لهذا الفريق` } : { en: `Up to ${lvl(teamCeil).en}`, ar: `حتى ${lvl(teamCeil).ar}` } },
      { id: 'agent', name: { en: `${agent.name.en} scope`, ar: `نطاق ${agent.name.ar}` }, outcome: allows(agentCeil) ? 'allowed' : 'blocked', version: `v${agent.version}`,
        detail: agentCeil < 0 ? { en: `Not in the agent's scope`, ar: 'ليس ضمن نطاق الوكيل' } : { en: `Up to ${lvl(agentCeil).en}`, ar: `حتى ${lvl(agentCeil).ar}` } },
      { id: 'person', name: { en: `${p.name.en}'s own access`, ar: `صلاحية ${p.name.ar}` }, outcome: access.level != null && access.level >= need ? 'allowed' : 'blocked', version: 'v31',
        detail: access.level == null
          ? (access.outcome === 'blocked' ? { en: `Blocked: ${access.from.en}`, ar: `محظور: ${access.from.ar}` } : { en: 'No grant from any group', ar: 'لا منح من أي مجموعة' })
          : { en: `${lvl(access.level).en}, from ${access.from.en}`, ar: `${lvl(access.level).ar}، من ${access.from.ar}` } },
      { id: 'policy', name: { en: 'Policy', ar: 'السياسة' }, outcome: POLICY[action.id] ? 'approval' : 'allowed', version: 'v5',
        detail: POLICY[action.id] ?? { en: 'No policy applies', ar: 'لا تنطبق أي سياسة' } },
    ];
    const blocker = layers.find((l) => l.outcome === 'blocked');
    const held = layers.find((l) => l.outcome === 'approval');
    const capLevel = resolve(p, itemById('b_cap')!).level;
    const caps = [500, 2000, 5000, 20000];
    const tb = TEAM_BUDGET[agent.teamId];
    return {
      personId, agentId, action, layers, personAccess: access, checkedAt: now(),
      outcome: blocker ? 'blocked' : held ? 'approval' : 'allowed', decidedBy: (blocker ?? held)?.id,
      autonomy: agent.teamId === 't_fin'
        ? { value: { en: 'Ask a person', ar: 'يطلب موافقة شخص' }, from: { en: 'Finance team scope', ar: 'نطاق فريق المالية' } }
        : { value: { en: 'Act and notify', ar: 'ينفّذ ثم يُبلغ' }, from: { en: 'Organisation baseline', ar: 'النطاق الأساسي للمؤسسة' } },
      budget: { pool: tb.name, poolLeft: tb.left, personalCap: capLevel == null ? 0 : caps[capLevel], personalLeft: capLevel == null ? 0 : Math.round(caps[capLevel] * 0.62) },
      scopeVersions: layers.map((l) => ({ name: l.name, version: l.version })),
      builderGap: (() => {
        const b = personById(agent.builderId);
        if (!b || agentCeil < 0) return undefined;
        const bl = resolve(b, item).level;
        return bl == null || bl < agentCeil ? { builder: b.name, builderLevel: bl == null ? null : lvl(bl), agentLevel: lvl(agentCeil) } : undefined;
      })(),
      names: { person: p.name, agent: agent.name, owner: personById(agent.ownerId)?.name ?? { en: '', ar: '' } },
    };
  });
}

/* Assignment (P3) */
export type AssignDraft = {
  itemId: string;
  subjects: { type: 'person' | 'group'; id: string }[];
  kind: AssignmentKind;
  level: number;
  start?: string;
  end?: string;
  reason?: string;
};

export type AssignPreview = {
  gain: PersonRecord[];
  lose: PersonRecord[];
  unchanged: number;
  agents: { id: string; name: Bi; owner: Bi }[];
  runs: number;
  decisions: number;
  blockers: Bi[];
  capped: boolean;
};

function peopleIn(subjects: AssignDraft['subjects']) {
  const ids = new Set<string>();
  for (const s of subjects) {
    if (s.type === 'person') ids.add(s.id);
    else { const g = groupById(s.id); if (g) membersOf(g).forEach((m) => ids.add(m.person.id)); }
  }
  return [...ids].map((i) => personById(i)!).filter(Boolean);
}

function toAssignments(d: AssignDraft, by: string): Assignment[] {
  return d.subjects.map((s) => ({ id: newId('as'), itemId: d.itemId, subject: s, kind: d.kind, level: d.level, start: d.start, end: d.end, reason: d.reason ? { en: d.reason, ar: d.reason } : undefined, by, at: now() }));
}

function blockersFor(d: AssignDraft, viewerId: string): Bi[] {
  const item = itemById(d.itemId);
  const out: Bi[] = [];
  if (!item) return [{ en: 'Item not found', ar: 'العنصر غير موجود' }];
  if (item.ceiling < 0) out.push({ en: `${item.name.en} is not allowed in the organisation baseline`, ar: `${item.name.ar} غير مسموح في النطاق الأساسي للمؤسسة` });
  if (d.kind === 'override' && d.level > item.ceiling) out.push({ en: `Above the baseline ceiling: ${item.levels[item.ceiling]?.en}`, ar: `أعلى من سقف النطاق الأساسي: ${item.levels[item.ceiling]?.ar}` });
  const teams = managedTeams(viewerId);
  const isAdmin = rolesOf(personById(viewerId)!).includes('admin');
  for (const s of d.subjects) {
    if (s.type === 'group') {
      const g = groupById(s.id);
      if (g?.syncLost) out.push({ en: `${g.name.en} was removed from Entra ID`, ar: `حُذفت ${g.name.ar} من Entra ID` });
      if (g && !isAdmin && (!g.teamId || !teams.includes(g.teamId))) out.push({ en: `${g.name.en} is outside your teams`, ar: `${g.name.ar} خارج فرقك` });
    } else {
      const p = personById(s.id);
      if (p && (p.status === 'deprovisioned' || p.status === 'suspended')) out.push({ en: `${p.name.en} is deactivated`, ar: `حساب ${p.name.ar} موقوف` });
      if (p && !isAdmin && !teams.includes(p.teamId)) out.push({ en: `${p.name.en} is outside your teams`, ar: `${p.name.ar} خارج فرقك` });
    }
  }
  if (!isAdmin && !item.teamAssignable) out.push({ en: `${item.name.en} is assigned by admins only`, ar: `يعيّن مسؤولو النظام فقط ${item.name.ar}` });
  return out;
}

export function previewAssignment(d: AssignDraft, viewerId: string) {
  return mock((): AssignPreview => {
    const item = itemById(d.itemId)!;
    const extra = toAssignments(d, viewerId);
    const gain: PersonRecord[] = [], lose: PersonRecord[] = [];
    let unchanged = 0;
    for (const p of peopleIn(d.subjects)) {
      const before = resolve(p, item).level ?? -1;
      const after = resolve(p, item, extra).level ?? -1;
      if (after > before) gain.push(p); else if (after < before) lose.push(p); else unchanged++;
    }
    const changed = new Set([...gain, ...lose].map((p) => p.id));
    const agents = AGENTS.filter((a) => changed.has(a.ownerId) || changed.has(a.builderId)).map((a) => ({ id: a.id, name: a.name, owner: personById(a.ownerId)?.name ?? { en: '', ar: '' } }));
    return {
      gain, lose, unchanged, agents,
      runs: AGENTS.filter((a) => agents.some((x) => x.id === a.id) && a.lastRun && Date.now() - Date.parse(a.lastRun) < 3600e3).length,
      decisions: db.holdings.filter((h) => h.kind === 'decision' && h.holderId && lose.some((p) => p.id === h.holderId)).length,
      blockers: blockersFor(d, viewerId),
      capped: d.kind === 'grant' && d.level > item.ceiling,
    };
  }, { ms: 700 });
}

/** All or nothing (P3.10). */
export function applyAssignment(d: AssignDraft, viewerId: string, title: Bi, gains: number, losses: number) {
  return mutate(() => {
    const blockers = blockersFor(d, viewerId);
    if (blockers.length) throw new ApiError('conflict', blockers.map((b) => b.en).join('. '));
    const added = toAssignments(d, viewerId);
    db.assignments.push(...added);
    const rec: ChangeRecord = { id: `CH-${4110 + db.history.length}`, title, by: viewerId, at: now(), itemIds: [d.itemId], subjects: d.subjects, kind: 'assignment', gains, losses };
    for (const h of db.history) if (!h.undone && !h.supersededBy && h.itemIds.includes(d.itemId)) h.supersededBy = rec.id;
    db.history.unshift(rec);
    (rec as ChangeRecord & { added?: string[] }).added = added.map((a) => a.id);
    return rec;
  });
}

/** Undo from history (P3.8); refused when a later change touched the same items (P3.11). */
export function undoChange(id: string) {
  return mutate(() => {
    const c = db.history.find((x) => x.id === id);
    if (!c) throw new ApiError('not_found');
    if (c.supersededBy) throw new ApiError('conflict', c.supersededBy);
    const added = (c as ChangeRecord & { added?: string[] }).added ?? [];
    db.assignments = db.assignments.filter((a) => !added.includes(a.id));
    c.undone = now();
    return c;
  });
}

/* Roles (A2.2, P1) */
export class LastAdminError extends ApiError { constructor() { super('conflict', 'last_admin'); } }

export function saveRoles(personId: string, grants: RoleGrant[]) {
  return mutate(() => {
    const p = personById(personId)!;
    const wasAdmin = rolesOf(p).includes('admin');
    const willBeAdmin = grants.some((g) => g.role === 'admin');
    if (wasAdmin && !willBeAdmin && activeAdmins([personId]).length === 0) throw new LastAdminError();
    p.grants = grants;
    db.history.unshift({ id: `CH-${4110 + db.history.length}`, title: { en: `Changed roles of ${p.name.en}`, ar: `تغيير أدوار ${p.name.ar}` }, by: 'p_noura', at: now(), itemIds: [], subjects: [{ type: 'person', id: personId }], kind: 'role', gains: 1, losses: 0 });
    return row(p);
  });
}

/** Role matrix batch: person -> role -> holds (direct grants only; group grants stay, P1.7). */
export function saveRoleBatch(pending: Record<string, Record<string, boolean | string | null>>) {
  return mutate(() => {
    const removingAdmin = Object.entries(pending).filter(([, r]) => r.admin === null || r.admin === false).map(([id]) => id);
    if (removingAdmin.length && activeAdmins(removingAdmin).length === 0) throw new LastAdminError();
    for (const [pid, r] of Object.entries(pending)) {
      const p = personById(pid);
      if (!p) continue;
      for (const [role, v] of Object.entries(r)) {
        const has = p.grants.some((g) => g.role === role && g.source === 'direct');
        if (v && !has) p.grants.push({ role: role as Role, source: 'direct', ...(role === 'team_admin' ? { teamIds: [p.teamId] } : {}) });
        if (!v && has) p.grants = p.grants.filter((g) => !(g.role === role && g.source === 'direct'));
      }
    }
    return true;
  });
}

/* Deactivate and reassign (A2.3, A2.5, A2.6, A2.7) */
export type Reassignment = Record<string, string | 'pause'>;
export function deactivatePerson(personId: string, plan: Reassignment, viewerId: string) {
  return mutate(() => {
    const p = personById(personId)!;
    if (rolesOf(p).includes('admin') && activeAdmins([personId]).length === 0) throw new LastAdminError();
    for (const h of db.holdings.filter((x) => x.holderId === personId)) {
      const to = plan[h.id];
      if (to === 'pause' || !to) { h.formerId = personId; h.holderId = null; h.paused = h.kind === 'agent'; }
      else { h.holderId = to; h.formerId = personId; if (h.kind === 'agent') h.pendingAcceptBy = to; }
    }
    p.status = 'suspended';
    p.deactivatedAt = now(); p.deactivatedBy = viewerId; p.reassignedAt = now();
    return row(p);
  }, 600);
}

/** A2.10: ownership given away stays with the new owners. */
export function reactivatePerson(personId: string) {
  return mutate(() => { const p = personById(personId)!; p.status = 'active'; p.deactivatedAt = undefined; return row(p); });
}

export function assignOwner(holdingIds: string[], ownerId: string) {
  return mutate(() => {
    for (const h of db.holdings.filter((x) => holdingIds.includes(x.id))) { h.holderId = ownerId; h.paused = false; h.interimId = undefined; if (h.kind === 'agent') h.pendingAcceptBy = ownerId; }
    return holdingIds.length;
  });
}

export function setInterim(holdingIds: string[], interimId: string) {
  return mutate(() => { for (const h of db.holdings.filter((x) => holdingIds.includes(x.id))) { h.interimId = interimId; h.paused = false; } return holdingIds.length; });
}

/* Groups (P2) */
export class NestingError extends ApiError { constructor(public detail: ReturnType<typeof checkNesting>) { super('conflict', 'nesting'); } }

export function createGroup(input: { name: Bi; kind: PeopleGroup['kind']; parentId?: string; ownerIds: string[]; teamId?: string }) {
  return mutate(() => {
    const draft: PeopleGroup = { id: newId('g'), name: input.name, source: 'auton', memberIds: [], ownerId: input.ownerIds[0] ?? 'p_noura', ownerIds: input.ownerIds, parentId: input.parentId, teamId: input.teamId, kind: input.kind, createdAt: now() };
    const check = checkNesting(draft, groupById(input.parentId));
    if (!check.ok) throw new NestingError(check);
    db.groups.push(draft);
    return draft;
  });
}

export function renameGroup(id: string, name: Bi) {
  return mutate(() => { const g = groupById(id)!; g.name = name; return g; });
}

export function nestGroup(id: string, parentId: string | null) {
  return mutate(() => {
    const g = groupById(id)!;
    const check = checkNesting(g, parentId ? groupById(parentId) : undefined);
    if (!check.ok) throw new NestingError(check);
    g.parentId = parentId ?? undefined;
    return g;
  });
}

export function setGroupOwners(id: string, ownerIds: string[]) {
  return mutate(() => { const g = groupById(id)!; g.ownerIds = ownerIds; g.ownerId = ownerIds[0] ?? g.ownerId; return g; });
}

/** Delete after each reference was moved or removed (P2.8). */
export function deleteGroup(id: string, moves: Record<string, string | 'remove'>) {
  return mutate(() => {
    for (const [refId, to] of Object.entries(moves)) {
      const a = db.assignments.find((x) => x.id === refId);
      if (a) { if (to === 'remove') db.assignments = db.assignments.filter((x) => x.id !== refId); else a.subject = { type: 'group', id: to }; }
    }
    db.groups = db.groups.filter((g) => g.id !== id).map((g) => (g.parentId === id ? { ...g, parentId: groupById(id)?.parentId } : g));
    db.people.forEach((p) => { p.groupIds = p.groupIds.filter((x) => x !== id); });
    return true;
  });
}

export function addMembers(groupId: string, ids: string[]) {
  return mutate(() => {
    const g = groupById(groupId)!;
    for (const id of ids) if (!g.memberIds.includes(id)) { g.memberIds.push(id); personById(id)?.groupIds.push(groupId); }
    return ids.length;
  });
}

export function removeMembers(groupId: string, ids: string[]) {
  return mutate(() => {
    const g = groupById(groupId)!;
    g.memberIds = g.memberIds.filter((x) => !ids.includes(x));
    ids.forEach((id) => { const p = personById(id); if (p) p.groupIds = p.groupIds.filter((x) => x !== groupId); });
    return ids.length;
  });
}

/** Bulk add from a list or file (P2.3); the result names every failure (P2.10). */
export function bulkAdd(groupId: string, lines: string[]) {
  return mutate((): BulkResult => {
    const g = groupById(groupId)!;
    const result: BulkResult = { groupId, total: lines.length, added: [], failed: [] };
    for (const raw of lines) {
      const line = raw.trim().toLowerCase();
      if (!line) continue;
      const p = db.people.find((x) => x.email.toLowerCase() === line || x.id === line);
      if (!p) { result.failed.push({ line: raw.trim(), reason: line.includes('@') && !line.endsWith('@riyadhfinance.sa') ? 'other_org' : 'not_found' }); continue; }
      if (p.status === 'deprovisioned' || p.status === 'suspended') { result.failed.push({ line: raw.trim(), reason: 'disabled' }); continue; }
      if (g.memberIds.includes(p.id)) { result.failed.push({ line: raw.trim(), reason: 'already' }); continue; }
      g.memberIds.push(p.id); p.groupIds.push(groupId); result.added.push(p.name);
    }
    result.total = result.added.length + result.failed.length;
    return result;
  }, 900);
}

/* Invite (manual source) */
export function invitePeople(emails: string[], teamId: string, role: Role | 'none', groupIds: string[]) {
  return mutate(() => {
    const out: { email: string; ok: boolean; reason?: Bi }[] = [];
    for (const e of emails) {
      const email = e.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) { out.push({ email, ok: false, reason: { en: 'Not an email address', ar: 'ليس عنوان بريد إلكتروني' } }); continue; }
      if (db.people.some((p) => p.email === email)) { out.push({ email, ok: false, reason: { en: 'Already in Auton', ar: 'موجود في أوتون' } }); continue; }
      const name = email.split('@')[0].replace(/[._]/g, ' ');
      db.people.push({ id: newId('p'), name: { en: name, ar: name }, email, title: { en: '', ar: '' }, teamId, roles: [], status: 'invited', source: 'manual', grants: role === 'none' ? [] : [{ role, source: 'direct' }], groupIds: groupIds.filter((g) => groupById(g)?.source === 'auton') });
      out.push({ email, ok: true });
    }
    return out;
  });
}

/* Building rights (A12) */
export function saveBuilding(values: BuildingRights['values'], rules: BuildingRights['approvalRules']) {
  return mutate(() => { db.building.values = values; db.building.approvalRules = rules; return db.building; });
}
