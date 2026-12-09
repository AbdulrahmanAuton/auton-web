import type { Role } from '../../api/types';
import type { Bi } from '../../lib/i18n';
import { CATALOG, db } from './fixtures';
import type { Assignment, CatalogItem, Contribution, EffectiveAccess, PeopleGroup, PersonRecord } from './types';

/** Pure rules shared by the api and the screens. The backend owns them later; the UI shows their result. */

export const NESTING_LIMIT = 3; // D25 stand-in

export const groupById = (id?: string) => db.groups.find((g) => g.id === id);
export const personById = (id?: string | null) => db.people.find((p) => p.id === id);
export const itemById = (id?: string) => CATALOG.find((i) => i.id === id);

/** Roles a person holds: a role stays while any grant remains (P1.7); ended grants do not count. */
export function rolesOf(p: PersonRecord): Role[] {
  const now = Date.now();
  return [...new Set(p.grants.filter((g) => !g.endsAt || Date.parse(g.endsAt) > now).map((g) => g.role))];
}

/** Ancestors of a group from the nearest parent up. */
export function ancestors(g: PeopleGroup): PeopleGroup[] {
  const out: PeopleGroup[] = [];
  let cur = groupById(g.parentId);
  while (cur && !out.includes(cur)) { out.push(cur); cur = groupById(cur.parentId); }
  return out;
}
export const depthOf = (g: PeopleGroup) => ancestors(g).length + 1;
export function descendants(g: PeopleGroup): PeopleGroup[] {
  const kids = db.groups.filter((x) => x.parentId === g.id);
  return kids.flatMap((k) => [k, ...descendants(k)]);
}
/** Height of the subtree under g, counting g (1 for a leaf). */
export function height(g: PeopleGroup): number {
  const kids = db.groups.filter((x) => x.parentId === g.id);
  return 1 + (kids.length ? Math.max(...kids.map(height)) : 0);
}

/** Nesting check (P2.5): refuses cycles and anything deeper than the limit. */
export function checkNesting(child: PeopleGroup, parent: PeopleGroup | undefined): { ok: true } | { ok: false; reason: 'cycle' | 'depth'; path: Bi[] } {
  if (!parent) return { ok: true };
  const anc = ancestors(parent);
  const at = anc.findIndex((a) => a.id === child.id);
  if (parent.id === child.id || at >= 0) {
    const between = parent.id === child.id ? [] : anc.slice(0, at).reverse();
    return { ok: false, reason: 'cycle', path: [child.name, ...between.map((x) => x.name), ...(parent.id === child.id ? [] : [parent.name]), child.name] };
  }
  const depth = depthOf(parent) + height(child);
  if (depth > NESTING_LIMIT) return { ok: false, reason: 'depth', path: [...ancestors(parent).reverse().map((a) => a.name), parent.name, child.name] };
  return { ok: true };
}

/** Every group a person belongs to, directly or through a nested group, with the path that brings them in. */
export function groupsOf(p: PersonRecord): { group: PeopleGroup; direct: boolean; path: Bi[] }[] {
  const out = new Map<string, { group: PeopleGroup; direct: boolean; path: Bi[] }>();
  for (const id of p.groupIds) {
    const g = groupById(id);
    if (!g) continue;
    out.set(g.id, { group: g, direct: true, path: [g.name] });
    let path: Bi[] = [g.name];
    for (const a of ancestors(g)) {
      path = [...path, a.name];
      if (!out.has(a.id)) out.set(a.id, { group: a, direct: false, path });
    }
  }
  return [...out.values()];
}

/** People in a group: direct members and those who come in through nested groups (P2.6). */
export function membersOf(g: PeopleGroup): { person: PersonRecord; direct: boolean; via?: Bi[] }[] {
  const out = new Map<string, { person: PersonRecord; direct: boolean; via?: Bi[] }>();
  for (const id of g.memberIds) { const p = personById(id); if (p) out.set(p.id, { person: p, direct: true }); }
  const walk = (parent: PeopleGroup, via: Bi[]) => {
    for (const child of db.groups.filter((x) => x.parentId === parent.id)) {
      const path = [...via, child.name];
      for (const id of child.memberIds) { const p = personById(id); if (p && !out.has(p.id)) out.set(p.id, { person: p, direct: false, via: path }); }
      walk(child, path);
    }
  };
  walk(g, []);
  return [...out.values()];
}

const active = (a: Assignment, now: number) => !a.off && (!a.start || Date.parse(a.start) <= now) && (!a.end || Date.parse(a.end) > now);

/** The precedence rule (S21.2, D23 stand-in): a block wins; an individual override wins over groups; grants from
 *  several groups take the most permissive value; nothing goes above the organisation baseline. */
export function resolve(p: PersonRecord, item: CatalogItem, extra: Assignment[] = []): EffectiveAccess {
  const now = Date.now();
  const groups = groupsOf(p);
  const gIds = new Map(groups.map((x) => [x.group.id, x]));
  const all = [...db.assignments, ...extra].filter((a) => a.itemId === item.id && ((a.subject.type === 'person' && a.subject.id === p.id) || (a.subject.type === 'group' && gIds.has(a.subject.id))));
  const contributions: Contribution[] = all.map((a) => {
    const m = a.subject.type === 'group' ? gIds.get(a.subject.id)! : null;
    return {
      assignment: a,
      via: m ? { type: 'group' as const, id: m.group.id, name: m.group.name, path: m.direct ? undefined : m.path } : { type: 'person' as const, id: p.id, name: p.name },
      wins: false,
      expired: !active(a, now),
    };
  });
  const live = contributions.filter((c) => !c.expired);
  const done = (r: Omit<EffectiveAccess, 'item' | 'contributions'>): EffectiveAccess => ({ item, contributions: order(contributions), ...r });

  if (item.ceiling < 0) {
    return done({ level: null, outcome: 'blocked', source: 'baseline_cap', from: { en: 'Organisation baseline', ar: 'النطاق الأساسي للمؤسسة' } });
  }
  const block = live.find((c) => c.assignment.kind === 'block');
  if (block) {
    block.wins = true;
    return done({ level: null, outcome: 'blocked', source: 'block', from: block.via.type === 'person' ? { en: 'Block for this person', ar: 'حظر لهذا الشخص' } : block.via.name, end: block.assignment.end });
  }
  const override = live.find((c) => c.assignment.kind === 'override');
  if (override) {
    override.wins = true;
    const capped = override.assignment.level > item.ceiling;
    override.capped = capped;
    return done({ level: Math.min(override.assignment.level, item.ceiling), outcome: 'allowed', source: override.assignment.end ? 'temporary' : 'override', from: { en: 'Override for this person', ar: 'استثناء لهذا الشخص' }, end: override.assignment.end });
  }
  const grants = live.filter((c) => c.assignment.kind === 'grant');
  if (!grants.length) return done({ level: null, outcome: 'none', source: 'none', from: { en: 'No grant', ar: 'لا منح' } });
  const best = grants.reduce((a, b) => (b.assignment.level > a.assignment.level ? b : a));
  best.wins = true;
  const capped = best.assignment.level > item.ceiling;
  best.capped = capped;
  return done({
    level: Math.min(best.assignment.level, item.ceiling), outcome: 'allowed',
    source: capped ? 'baseline_cap' : best.assignment.end ? 'temporary' : best.via.type === 'person' ? 'override' : 'group',
    from: capped ? { en: 'Organisation baseline', ar: 'النطاق الأساسي للمؤسسة' } : best.via.type === 'person' ? { en: 'Grant for this person', ar: 'منح لهذا الشخص' } : best.via.name,
    end: best.assignment.end,
  });
}

/** Block first, then override, then grants by level, expired last: the order the rule reads them. */
function order(c: Contribution[]) {
  const rank = (x: Contribution) => (x.expired ? 9 : x.assignment.kind === 'block' ? 0 : x.assignment.kind === 'override' ? 1 : 2);
  return [...c].sort((a, b) => rank(a) - rank(b) || b.assignment.level - a.assignment.level);
}

/** Active admins after an optional change; A2.7 refuses anything that leaves zero. */
export function activeAdmins(exclude: string[] = []) {
  return db.people.filter((p) => p.status === 'active' && !exclude.includes(p.id) && rolesOf(p).includes('admin'));
}

/** Team admins: the teams a viewer manages. */
export function managedTeams(personId?: string): string[] {
  const p = personById(personId);
  if (!p) return [];
  return [...new Set(p.grants.filter((g) => g.role === 'team_admin').flatMap((g) => g.teamIds ?? []))];
}

export function levelLabel(item: CatalogItem, level: number | null): Bi | null {
  if (level == null) return null;
  return item.levels[level] ?? null;
}
