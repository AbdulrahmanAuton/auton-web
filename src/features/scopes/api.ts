import { formatMoney } from '@auton/ui';
import { ApiError, mock, mutate, newId } from '../../api/mock';
import { AGENTS, agent as agentById } from '../../api/fixtures/agents';
import { GROUPS } from '../../api/fixtures/org';
import { PEOPLE, person as personById } from '../../api/fixtures/people';
import type { Bi } from '../../lib/i18n';
import {
  ACTIONS, CHAINS, CLEANUP, DIRECTORY, DURATIONS, ENTRY_POOL, EXCEPTIONS, EXPIRY, PENDING_CHANGES, PERSON_PAY_LIMIT, REQUESTS, REVIEWERS,
  REVIEW_ITEMS, REVIEWS, REVOKES, SCOPES, TEMPLATE_ENTRIES, VERSIONS,
} from './fixtures';
import type {
  AccessCheck, AccessReview, Autonomy, CheckInput, LayerResult, NoResponse, PendingChange, ReviewItem, Revoke, Scope, ScopeEntry,
  ScopeException, ScopeRequest, ScopeTemplate, ScopeVersion,
} from './types';
import { AUTONOMY_ORDER } from './types';

/** Scopes API. Typed functions over in-memory fixtures today; the real backend later. Every key starts with 'access'. */

const db = {
  scopes: SCOPES, versions: VERSIONS, exceptions: EXCEPTIONS, requests: REQUESTS, durations: { ...DURATIONS }, reviews: REVIEWS, items: REVIEW_ITEMS,
  reviewers: REVIEWERS, cleanup: CLEANUP, revokes: REVOKES, changes: PENDING_CHANGES, expiry: EXPIRY, directory: DIRECTORY,
};
const now = () => new Date().toISOString();
const bi = (en: string, ar: string): Bi => ({ en, ar });
const money = (n: number): Bi => ({ en: formatMoney(n, { locale: 'en' }), ar: formatMoney(n, { locale: 'ar' }) });
const nm = (b: Bi | undefined) => b ?? bi('', '');

export const KEY = 'access';

/* ---------- Scopes (P4, P5) ---------- */
export const listScopes = () => mock(() => db.scopes, { empty: db.scopes.filter((s) => s.layer === 'baseline').map((s) => ({ ...s, entries: [] })) });
export const getScope = (id: string) => mock(() => {
  const s = db.scopes.find((x) => x.id === id);
  if (!s) throw new ApiError('not_found');
  return s;
});
/** Parent chain from the scope up to the baseline, nearest first. */
export function parentsOf(s: Scope, all: Scope[]): Scope[] {
  const out: Scope[] = [];
  let p = all.find((x) => x.id === s.parentId);
  while (p) { out.push(p); p = all.find((x) => x.id === p!.parentId); }
  return out;
}
export const childrenOf = (id: string, all: Scope[]) => all.filter((x) => x.parentId === id);
export const listVersions = (scopeId: string) => mock(() => db.versions.filter((v) => v.scopeId === scopeId).sort((a, b) => b.version - a.version), { empty: [] });
export const entryPool = () => ENTRY_POOL;
export const templateEntries = (id: ScopeTemplate['id']) => ENTRY_POOL.filter((e) => TEMPLATE_ENTRIES[id].includes(e.id)).map((e) => ({ ...e, source: 'added' as const, lockedBy: undefined }));

export type ScopeDraft = Pick<Scope, 'name' | 'description' | 'entries' | 'audience' | 'audienceGroupIds' | 'limits' | 'serviceIdentity' | 'locks' | 'ownerId'> & { parentId?: string };

/** What a change does before it is saved (P6.1, P5.7). Long previews run in the background (P6.5). */
export type Impact = { agents: number; people: number; runs: number; decisions: number; children: { scopeId: string; name: Bi; loses: Bi[] }[]; removed: Bi[]; added: Bi[] };
export function computeImpact(s: Scope, draft: ScopeDraft): Impact {
  const removed = s.entries.filter((e) => !draft.entries.some((d) => d.id === e.id));
  const added = draft.entries.filter((d) => !s.entries.some((e) => e.id === d.id));
  const lowered = draft.entries.filter((d) => { const o = s.entries.find((e) => e.id === d.id); return o?.autonomy && d.autonomy && AUTONOMY_ORDER.indexOf(d.autonomy) > AUTONOMY_ORDER.indexOf(o.autonomy); });
  const narrowing = removed.length + lowered.length > 0;
  const kids = narrowing ? descendants(s.id) : [];
  const children = kids.map((c) => ({
    scopeId: c.id, name: c.name,
    loses: [...removed.filter((r) => c.entries.some((e) => e.id === r.id)).map((r) => r.name),
      ...lowered.filter((l) => c.entries.some((e) => e.id === l.id && e.autonomy && AUTONOMY_ORDER.indexOf(e.autonomy) < AUTONOMY_ORDER.indexOf(l.autonomy!))).map((l) => l.name)],
  })).filter((c) => c.loses.length);
  const agents = new Set([...s.agentIds, ...kids.flatMap((k) => k.agentIds)]).size;
  const people = s.assignments.reduce((n, a) => n + (a.kind === 'group' ? GROUPS.find((g) => g.id === a.id)?.memberIds.length ?? 0 : 1), 0);
  const touched = removed.length + added.length + lowered.length;
  return { agents: touched ? agents : 0, people: touched ? people : 0, runs: removed.length ? 2 : 0, decisions: removed.length ? 1 : 0, children, removed: removed.map((r) => r.name), added: added.map((a) => a.name) };
}
function descendants(id: string): Scope[] {
  const kids = db.scopes.filter((x) => x.parentId === id);
  return kids.flatMap((k) => [k, ...descendants(k.id)]);
}

/** Save a scope as a new version. Narrowing a parent narrows every child in the same change (P5.7). */
export const saveScope = (id: string, draft: ScopeDraft, reason: Bi) => mutate(() => {
  const s = db.scopes.find((x) => x.id === id);
  if (!s) throw new ApiError('not_found');
  const removed = s.entries.filter((e) => !draft.entries.some((d) => d.id === e.id)).map((e) => e.id);
  for (const k of descendants(id)) {
    k.entries = k.entries.filter((e) => !removed.includes(e.id)).map((e) => {
      const p = draft.entries.find((d) => d.id === e.id);
      if (p?.autonomy && e.autonomy && AUTONOMY_ORDER.indexOf(e.autonomy) < AUTONOMY_ORDER.indexOf(p.autonomy)) return { ...e, autonomy: p.autonomy };
      return e;
    });
  }
  const before: Record<string, string> = { items: String(s.entries.length), audience: s.audience };
  Object.assign(s, draft, { version: s.version + 1, changedAt: now(), changedById: 'p_noura' });
  db.versions.unshift({ scopeId: id, version: s.version, at: now(), byId: 'p_noura', reason, summary: bi('Saved from the console', 'حُفظ من وحدة التحكم'), before, after: { items: String(s.entries.length), audience: s.audience } });
  return s;
});

export const createScope = (draft: ScopeDraft & { layer: Scope['layer'] }, reason: Bi) => mutate(() => {
  const s: Scope = {
    ...draft, id: newId('s'), status: 'active', version: 1, changedAt: now(), changedById: 'p_noura', assignments: [], agentIds: [],
  } as Scope;
  db.scopes.push(s);
  db.versions.unshift({ scopeId: s.id, version: 1, at: now(), byId: 'p_noura', reason, summary: bi('Created', 'أُنشئ'), before: {}, after: { items: String(s.entries.length) } });
  return s;
});

/** Retire: no new assignments, existing ones stay (P4.9). */
export const retireScope = (id: string, retired = true) => mutate(() => {
  const s = db.scopes.find((x) => x.id === id)!;
  s.status = retired ? 'retired' : 'active';
  return s;
});
/** Delete only when nothing uses the scope (P4.9). */
export const deleteScope = (id: string) => mutate(() => {
  const s = db.scopes.find((x) => x.id === id)!;
  if (s.assignments.length || s.agentIds.length) throw new ApiError('conflict', 'In use');
  db.scopes = db.scopes.filter((x) => x.id !== id);
  return true;
});
export const removeEntry = (scopeId: string, entryId: string) => mutate(() => {
  const s = db.scopes.find((x) => x.id === scopeId)!;
  s.entries = s.entries.filter((e) => e.id !== entryId);
  s.version += 1; s.changedAt = now();
  return s;
});
export const addAssignment = (scopeId: string, ids: string[]) => mutate(() => {
  const s = db.scopes.find((x) => x.id === scopeId)!;
  if (s.status === 'retired') throw new ApiError('conflict', 'Retired');
  for (const id of ids) {
    if (s.assignments.some((a) => a.id === id)) continue;
    const kind = id.startsWith('g_') ? 'group' : PEOPLE.find((p) => p.id === id)?.roles.includes('builder') ? 'builder' : 'person';
    s.assignments.push({ kind, id, addedAt: now(), addedById: 'p_noura' });
  }
  return s;
});
export const removeAssignment = (scopeId: string, id: string) => mutate(() => {
  const s = db.scopes.find((x) => x.id === scopeId)!;
  s.assignments = s.assignments.filter((a) => a.id !== id);
  return s;
});

/* ---------- Exceptions (P5.5) ---------- */
export const listExceptions = () => mock(() => db.exceptions, { empty: [] });
export type ExceptionInput = { holder: ScopeException['holder']; entryId: string; parentScopeId: string; reason: Bi; days: number };
/** Refused when the item is outside the parent ceiling. */
export const grantException = (x: ExceptionInput) => mutate(() => {
  const parent = db.scopes.find((s) => s.id === x.parentScopeId)!;
  const entry = parent.entries.find((e) => e.id === x.entryId);
  if (!entry) throw new ApiError('conflict', 'Outside the parent ceiling');
  const ex: ScopeException = { id: newId('ex'), holder: x.holder, item: entry.name, parentScopeId: x.parentScopeId, reason: x.reason, grantedById: 'p_noura', grantedAt: now(), endsAt: new Date(Date.now() + x.days * 864e5).toISOString(), status: 'active' };
  db.exceptions.unshift(ex);
  return ex;
});
export const endException = (id: string) => mutate(() => { const x = db.exceptions.find((e) => e.id === id)!; x.status = 'ended'; x.endsAt = now(); return x; });
export const extendException = (id: string, days: number) => mutate(() => { const x = db.exceptions.find((e) => e.id === id)!; x.endsAt = new Date(new Date(x.endsAt).getTime() + days * 864e5).toISOString(); return x; });

/* ---------- Check access (P6.2) ---------- */
export const listActions = () => ACTIONS;
const strictest = (a: Autonomy[]) => a.reduce<Autonomy>((m, x) => (AUTONOMY_ORDER.indexOf(x) > AUTONOMY_ORDER.indexOf(m) ? x : m), 'alone');
const autonomyBi: Record<Autonomy, Bi> = { alone: bi('Act alone', 'ينفّذ وحده'), notify: bi('Act and notify', 'ينفّذ ثم يُبلغ'), ask: bi('Ask a person', 'يطلب موافقة شخص'), blocked: bi('Blocked', 'محظور') };

export function evaluate(input: CheckInput): AccessCheck {
  const ag = agentById(input.agentId)!;
  const pe = personById(input.personId)!;
  const action = ACTIONS.find((a) => a.id === input.actionId)!;
  const amount = action.money ? input.amount ?? 0 : null;
  const layers: LayerResult[] = [];
  const autos: Autonomy[] = [];
  const scopeLayer = (key: LayerResult['key'], s: Scope | undefined) => {
    if (!s) { layers.push({ key, name: key === 'department' ? bi('Department', 'الإدارة') : bi('Team scope', 'نطاق الفريق'), verdict: 'none', detail: bi('No scope at this layer', 'لا يوجد نطاق في هذه الطبقة') }); return; }
    const e = s.entries.find((x) => x.id === action.id);
    const conn = s.entries.some((x) => x.refId === action.connectorId && (x.kind === 'connector' || x.kind === 'channel'));
    const data = action.dataClass === 'internal' ? 'd_internal' : action.dataClass === 'confidential' ? 'd_conf' : 'd_restricted';
    const hasData = s.entries.some((x) => x.id === data);
    if (!conn) return layers.push({ key, name: s.name, verdict: 'blocked', scopeId: s.id, version: s.version, detail: bi(`${connName(action.connectorId).en} is not in this scope`, `${connName(action.connectorId).ar} ليس ضمن هذا النطاق`) });
    if (!e) return layers.push({ key, name: s.name, verdict: 'blocked', scopeId: s.id, version: s.version, detail: bi(`${action.name.en} is not in this scope`, `${action.name.ar} ليس ضمن هذا النطاق`) });
    if (!hasData) return layers.push({ key, name: s.name, verdict: 'blocked', scopeId: s.id, version: s.version, detail: bi(`${dataName(action.dataClass).en} data is not allowed`, `البيانات ${dataName(action.dataClass).ar} غير مسموحة`) });
    if (e.autonomy === 'blocked') return layers.push({ key, name: s.name, verdict: 'blocked', scopeId: s.id, version: s.version, detail: bi('Set to Blocked', 'مضبوط على محظور') });
    if (amount != null && e.amountLimit != null && amount > e.amountLimit) return layers.push({ key, name: s.name, verdict: 'blocked', scopeId: s.id, version: s.version, detail: bi(`Up to ${money(e.amountLimit).en}`, `حتى ${money(e.amountLimit).ar}`) });
    autos.push(e.autonomy ?? 'alone');
    const lim = amount != null && e.amountLimit != null ? money(e.amountLimit) : null;
    const lockBit = e.source === 'locked' ? bi(', locked', '، مقفل') : bi('', '');
    layers.push({ key, name: s.name, verdict: 'allowed', scopeId: s.id, version: s.version, detail: bi(`${autonomyBi[e.autonomy ?? 'alone'].en}${lim ? `, up to ${lim.en}` : ''}${lockBit.en}`, `${autonomyBi[e.autonomy ?? 'alone'].ar}${lim ? `، حتى ${lim.ar}` : ''}${lockBit.ar}`) });
  };
  const org = db.scopes.find((s) => s.layer === 'baseline');
  scopeLayer('baseline', org);
  scopeLayer('department', db.scopes.find((s) => s.layer === 'department' && s.teamId === ag.teamId && s.status === 'active'));
  scopeLayer('team', db.scopes.find((s) => s.layer === 'team' && s.agentIds.includes(ag.id)));

  // The agent's own release scope.
  if (!ag.connectorIds.includes(action.connectorId)) layers.push({ key: 'agent', name: bi(`${ag.name.en} release ${ag.version}`, `${ag.name.ar} الإصدار ${ag.version}`), verdict: 'blocked', detail: bi(`Does not use ${connName(action.connectorId).en}`, `لا يستخدم ${connName(action.connectorId).ar}`) });
  else if (ag.status === 'paused' || ag.status === 'archived') layers.push({ key: 'agent', name: bi(`${ag.name.en} release ${ag.version}`, `${ag.name.ar} الإصدار ${ag.version}`), verdict: 'blocked', detail: bi('Agent is paused', 'الوكيل متوقف مؤقتًا') });
  else layers.push({ key: 'agent', name: bi(`${ag.name.en} release ${ag.version}`, `${ag.name.ar} الإصدار ${ag.version}`), verdict: 'allowed', detail: bi(`Uses ${connName(action.connectorId).en}`, `يستخدم ${connName(action.connectorId).ar}`) });

  // The person the agent acts for: run as invoker.
  const pName = pe.name;
  const exc = db.exceptions.find((x) => x.status === 'active' && x.holder.kind === 'person' && x.holder.id === pe.id && action.money);
  if (pe.status !== 'active') layers.push({ key: 'person', name: pName, verdict: 'blocked', detail: bi('Account is not active', 'الحساب غير نشط') });
  else if (action.money) {
    const limit = Math.max(0, ...GROUPS.filter((g) => g.memberIds.includes(pe.id)).map((g) => PERSON_PAY_LIMIT[g.id] ?? 0), exc ? 250000 : 0);
    if (!limit) layers.push({ key: 'person', name: pName, verdict: 'blocked', detail: bi('Has no payment rights', 'لا يملك صلاحية المدفوعات') });
    else if (amount! > limit) layers.push({ key: 'person', name: pName, verdict: 'blocked', detail: bi(`Own payment limit ${money(limit).en}`, `حد الدفع الخاص ${money(limit).ar}`) });
    else layers.push({ key: 'person', name: pName, verdict: 'allowed', detail: bi(`Own payment limit ${money(limit).en}`, `حد الدفع الخاص ${money(limit).ar}`) });
  } else if (action.dataClass === 'restricted' && pe.teamId !== 't_ppl') layers.push({ key: 'person', name: pName, verdict: 'blocked', detail: bi('No access to Restricted data', 'لا وصول إلى البيانات المقيدة') });
  else layers.push({ key: 'person', name: pName, verdict: 'allowed', detail: bi(`Has ${connName(action.connectorId).en} access`, `يملك وصولًا إلى ${connName(action.connectorId).ar}`) });

  // Policy layer: approval rules on top of autonomy.
  if (action.money && amount! > 50000) { layers.push({ key: 'policy', name: bi('Payments over SAR 50,000.00', 'المدفوعات فوق 50,000.00 ر.س'), verdict: 'approval', detail: bi('Two approvers from Payment approvers', 'معتمدان من معتمدي المدفوعات') }); autos.push('ask'); }
  else layers.push({ key: 'policy', name: bi('Approval policies', 'سياسات الموافقة'), verdict: 'none', detail: bi('No rule applies', 'لا تنطبق أي قاعدة') });

  const agentExc = db.exceptions.find((x) => x.status === 'active' && x.holder.kind === 'agent' && x.holder.id === ag.id);
  if (exc) layers.push({ key: 'exception', name: exc.item, verdict: 'allowed', detail: bi(`For ${pe.name.en} until ${shortDate(exc.endsAt, 'en')}`, `لـ${pe.name.ar} حتى ${shortDate(exc.endsAt, 'ar')}`) });
  else if (agentExc) layers.push({ key: 'exception', name: agentExc.item, verdict: 'none', detail: bi('Held by the agent, does not cover this action', 'يملكه الوكيل ولا يشمل هذا الإجراء') });
  else layers.push({ key: 'exception', name: bi('Exceptions', 'الاستثناءات'), verdict: 'none', detail: bi('None', 'لا يوجد') });

  const block = layers.find((l) => l.verdict === 'blocked');
  if (block) {
    const fixes: Bi[] = [];
    if (block.key === 'person' && action.money) fixes.push(bi('A payment approver such as Sara Alotaibi or Yousef Alghamdi starts the run', 'يبدأ التشغيل معتمِد مدفوعات مثل سارة العتيبي أو يوسف الغامدي'), bi(`Grant ${pe.name.en} an exception with an end date`, `منح ${pe.name.ar} استثناءً بتاريخ انتهاء`));
    if (block.key === 'team' || block.key === 'department') fixes.push(bi('Request the item for this agent', 'طلب العنصر لهذا الوكيل'));
    if (block.key === 'agent') fixes.push(bi('The builder adds the connector in a new release', 'يضيف المطوّر الموصل في إصدار جديد'));
    if (block.key === 'baseline') fixes.push(bi('An admin adds it to the organisation baseline', 'يضيفه مسؤول إلى النطاق الأساسي للمؤسسة'));
    return { allowed: false, decidedBy: block.key, layers, fixes, summary: bi(`Blocked by ${block.name.en}: ${block.detail.en.charAt(0).toLowerCase()}${block.detail.en.slice(1)}.`, `محظور في ${block.name.ar}: ${block.detail.ar}.`) };
  }
  const auto = strictest(autos);
  const decider = [...layers].reverse().find((l) => l.verdict === 'approval') ?? layers.filter((l) => l.verdict === 'allowed' && l.key !== 'agent' && l.key !== 'person' && l.key !== 'exception').pop()!;
  return { allowed: true, autonomy: auto, decidedBy: decider.key, layers, fixes: [], summary: bi(`Allowed: ${autonomyBi[auto].en}. Set by ${decider.name.en}.`, `مسموح: ${autonomyBi[auto].ar}، وفق ${decider.name.ar}.`) };
}
export const checkAccess = (input: CheckInput) => mock(() => evaluate(input), { ms: 500 });
const connName = (id: string): Bi => { const e = ENTRY_POOL.find((x) => x.refId === id); return e ? nm(e.name) : bi(id, id); };
const dataName = (c: string): Bi => (c === 'internal' ? bi('Internal', 'الداخلية') : c === 'confidential' ? bi('Confidential', 'السرية') : bi('Restricted', 'المقيدة'));
const shortDate = (iso: string, l: 'en' | 'ar') => new Intl.DateTimeFormat(l === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: l === 'ar' ? 'long' : 'short' }).format(new Date(iso));

/* ---------- Agent rights (P6.3) ---------- */
export type RightsRow = { id: string; kind: 'person' | 'group'; edit: string | null; use: string | null; share: string | null; approve: string | null; source: Record<string, Bi> };
export const agentRights = (agentId: string) => mock(() => {
  const ag = agentById(agentId)!;
  const scope = db.scopes.find((s) => s.layer === 'team' && s.agentIds.includes(agentId)) ?? db.scopes.find((s) => s.agentIds.includes(agentId) && s.layer !== 'baseline');
  const rows: RightsRow[] = [];
  const add = (r: RightsRow) => { const o = rows.find((x) => x.id === r.id); if (o) { for (const k of ['edit', 'use', 'share', 'approve'] as const) o[k] = o[k] ?? r[k]; Object.assign(o.source, r.source); } else rows.push(r); };
  add({ id: ag.ownerId, kind: 'person', edit: 'yes', use: 'yes', share: 'yes', approve: 'yes', source: { edit: bi('Owner', 'المالك'), share: bi('Owner', 'المالك'), approve: bi('Owner', 'المالك') } });
  add({ id: ag.builderId, kind: 'person', edit: 'yes', use: 'yes', share: null, approve: null, source: { edit: bi('Builder', 'المطوّر') } });
  const aud = scope?.audienceGroupIds ?? GROUPS.filter((g) => GROUPS.find((x) => x.id === 'g_fin_all') && g.memberIds.includes(ag.ownerId)).map((g) => g.id).slice(0, 1);
  for (const g of aud) add({ id: g, kind: 'group', edit: null, use: 'yes', share: null, approve: null, source: { use: bi('Shared with the group', 'مشترك مع المجموعة') } });
  if (ag.risk === 'high') add({ id: 'g_fin_approvers', kind: 'group', edit: null, use: 'yes', share: null, approve: 'yes', source: { approve: bi('Policy: payments over SAR 50,000.00', 'سياسة: المدفوعات فوق 50,000.00 ر.س') } });
  const deputy = personById(ag.ownerId)?.deputyId;
  if (deputy) add({ id: deputy, kind: 'person', edit: null, use: 'yes', share: null, approve: 'yes', source: { approve: bi('Owner\'s deputy', 'نائب المالك') } });
  add({ id: 'p_noura', kind: 'person', edit: null, use: null, share: null, approve: null, source: { edit: bi('Admin: govern only, cannot use or approve', 'مسؤول: حوكمة فقط ولا يستخدم أو يعتمد') } });
  return { agentId, scopeId: scope?.id, rows };
});

/* ---------- Requests (P7) ---------- */
export const listRequests = () => mock(() => db.requests, { empty: [] });
export const getDurations = () => mock(() => db.durations);
export const setDurations = (d: { defaultDays: number; maxDays: number }) => mutate(() => { db.durations = d; return d; });
export type RequestDecision = { kind: 'approve'; days: number } | { kind: 'narrow'; days: number; note: Bi; keep: string[] } | { kind: 'decline'; note: Bi };
export const decideRequest = (id: string, d: RequestDecision, byId: string) => mutate(() => {
  const r = db.requests.find((x) => x.id === id)!;
  if (r.state !== 'waiting' && r.state !== 'escalated') throw new ApiError('conflict', 'Already decided');
  r.decidedById = byId; r.decidedAt = now();
  if (d.kind === 'decline') { r.state = 'declined'; r.decisionNote = d.note; return r; }
  r.state = d.kind === 'approve' ? 'approved' : 'narrowed';
  r.grantedDays = d.days;
  if (d.kind === 'narrow') r.decisionNote = d.note;
  db.exceptions.unshift({ id: newId('ex'), holder: { kind: 'agent', id: r.agentId }, item: r.item, parentScopeId: db.scopes.find((s) => s.agentIds.includes(r.agentId) && s.layer === 'team')?.id ?? 's_org', reason: r.reason, grantedById: byId, grantedAt: now(), endsAt: new Date(Date.now() + d.days * 864e5).toISOString(), requestId: r.id, status: 'active' });
  return r;
});

/* ---------- Access reviews (P8) ---------- */
export const listReviews = () => mock(() => db.reviews, { empty: [] });
export const getReview = (id: string) => mock(() => { const r = db.reviews.find((x) => x.id === id); if (!r) throw new ApiError('not_found'); return r; });
export const listReviewItems = (reviewId: string) => mock(() => db.items.filter((i) => i.reviewId === reviewId), { empty: [] });
export const listReviewers = () => mock(() => db.reviewers, { empty: [] });
export const listCleanup = () => mock(() => db.cleanup, { empty: [] });
export const decideItems = (ids: string[], decision: 'keep' | 'remove', note?: Bi) => mutate(() => {
  for (const id of ids) {
    const it = db.items.find((x) => x.id === id)!;
    const was = it.decision;
    it.decision = decision; it.decidedAt = now(); it.note = note;
    const rv = db.reviews.find((r) => r.id === it.reviewId)!;
    if (was === 'keep') rv.kept--; if (was === 'remove') rv.removed--;
    if (decision === 'keep') rv.kept++; else rv.removed++;
    const rp = db.reviewers.find((r) => r.reviewerId === it.reviewerId);
    if (rp && !was) rp.decided++;
  }
  return ids.length;
});
export const undoItems = (ids: string[]) => mutate(() => {
  for (const id of ids) {
    const it = db.items.find((x) => x.id === id)!;
    const rv = db.reviews.find((r) => r.id === it.reviewId)!;
    if (it.decision === 'keep') rv.kept--; if (it.decision === 'remove') rv.removed--;
    const rp = db.reviewers.find((r) => r.reviewerId === it.reviewerId);
    if (rp && it.decision) rp.decided--;
    it.decision = undefined; it.decidedAt = undefined;
  }
  return ids.length;
});
export const remindReviewer = (id: string) => mutate(() => { const r = db.reviewers.find((x) => x.reviewerId === id)!; r.remindedAt = now(); return r; });
export const removeCleanup = (ids: string[]) => mutate(() => { db.cleanup = db.cleanup.filter((c) => !ids.includes(c.id)); return ids.length; });
export type NewReview = { name: Bi; covers: AccessReview['covers']; reviewers: AccessReview['reviewers']; noResponse: NoResponse; days: number };
export const createReview = (x: NewReview) => mutate(() => {
  const r: AccessReview = { id: newId('rv'), name: x.name, state: 'scheduled', startsAt: new Date(Date.now() + 864e5).toISOString(), dueAt: new Date(Date.now() + (x.days + 1) * 864e5).toISOString(), covers: x.covers, reviewers: x.reviewers, noResponse: x.noResponse, total: 0, kept: 0, removed: 0, ownerId: 'p_noura' };
  db.reviews.unshift(r);
  return r;
});
export const exportEvidence = (id: string) => mutate(() => ({ id, file: `${id}-evidence.csv` }), 900);

/* ---------- Revoke and changes (P9) ---------- */
export const listRevokes = () => mock(() => db.revokes.map(settle), { empty: [] });
export const getRevoke = (id: string) => mock(() => { const r = db.revokes.find((x) => x.id === id); if (!r) throw new ApiError('not_found'); return settle(r); }, { ms: 200 });
/** Gateways confirm one after another within seconds (S22.7); one may stay unconfirmed until retried (P9.4). */
function settle(r: Revoke): Revoke {
  const age = Date.now() - new Date(r.at).getTime();
  r.gateways = r.gateways.map((g, i) => (g.state === 'pending' && age > 600 + i * 350 ? { ...g, state: g.id === r.failAt ? 'failed' : 'in_force', at: g.id === r.failAt ? undefined : now() } : g));
  return r;
}
export type RevokeInput = { entryId: string; reason: Bi; effect: 'keep' | 'pause' };
export function revokeImpact(entryId: string) {
  const scopes = db.scopes.filter((s) => s.entries.some((e) => e.id === entryId));
  const agents = new Set(scopes.flatMap((s) => s.agentIds));
  const people = new Set(scopes.flatMap((s) => s.assignments.flatMap((a) => (a.kind === 'group' ? GROUPS.find((g) => g.id === a.id)?.memberIds ?? [] : [a.id]))));
  return { scopes: scopes.length, agents: agents.size, people: people.size, runs: Math.min(agents.size, 3), decisions: agents.size > 2 ? 2 : 0, agentIds: [...agents] };
}
export const revokeItem = (x: RevokeInput) => mutate(() => {
  const entry = ENTRY_POOL.find((e) => e.id === x.entryId)!;
  const imp = revokeImpact(x.entryId);
  const scopes = db.scopes.filter((s) => s.entries.some((e) => e.id === x.entryId));
  for (const s of scopes) s.entries = s.entries.filter((e) => e.id !== x.entryId);
  const owners = [...new Set(imp.agentIds.map((a) => agentById(a)?.ownerId).filter(Boolean) as string[])];
  const r: Revoke = {
    id: newId('rvk'), item: entry.name, itemKind: entry.kind, refId: entry.refId, byId: 'p_noura', at: now(), reason: x.reason, effect: x.effect,
    scopeIds: scopes.map((s) => s.id), agents: imp.agents, runs: imp.runs, decisionsReturned: imp.decisions, tokensCut: 12 + imp.agents * 7, notified: owners,
    gateways: REVOKES[1].gateways.map((g) => ({ ...g, state: 'pending' as const, at: undefined })), failAt: 'gw_j2',
  };
  db.revokes.unshift(r);
  return r;
}, 300);
export const retryGateway = (revokeId: string, gwId: string) => mutate(() => {
  const r = db.revokes.find((x) => x.id === revokeId)!;
  r.failAt = undefined;
  r.gateways = r.gateways.map((g) => (g.id === gwId ? { ...g, state: 'in_force', at: now() } : g));
  return r;
}, 900);
/** Restore to the scopes it was removed from, with a reason (P9.5). */
export const restoreRevoke = (id: string, reason: Bi) => mutate(() => {
  const r = db.revokes.find((x) => x.id === id)!;
  const entry = ENTRY_POOL.find((e) => (r.refId ? e.refId === r.refId && (e.kind === 'connector' || e.kind === 'channel') : e.name.en === r.item.en.replace(' model', '')));
  if (entry) for (const s of db.scopes.filter((x) => r.scopeIds.includes(x.id))) if (!s.entries.some((e) => e.id === entry.id)) s.entries.push(entry);
  r.restoredAt = now(); r.restoredById = 'p_noura';
  r.reason = { en: `${r.reason.en} Restored: ${reason.en}`, ar: `${r.reason.ar} استُعيد: ${reason.ar}` };
  return r;
});
export const listChanges = () => mock(() => db.changes, { empty: [] });
export const decideChange = (id: string, approve: boolean, note?: Bi) => mutate(() => {
  const c = db.changes.find((x) => x.id === id)!;
  c.state = approve ? 'applied' : 'declined';
  if (note) c.reason = { en: `${c.reason.en} Declined: ${note.en}`, ar: `${c.reason.ar} رُفض: ${note.ar}` };
  if (approve) { const s = db.scopes.find((x) => x.id === c.scopeId); if (s) { s.pendingChangeId = undefined; s.version += 1; s.changedAt = now(); } }
  return c;
});
export const proposeChange = (c: Omit<PendingChange, 'id' | 'at' | 'state'>) => mutate(() => {
  const x: PendingChange = { ...c, id: newId('chg'), at: now(), state: 'pending' };
  db.changes.unshift(x);
  const s = db.scopes.find((y) => y.id === c.scopeId); if (s) s.pendingChangeId = x.id;
  return x;
});
/** Suspend a person's builder, owner and share rights at once (P9.3). */
export const suspendRights = (personId: string, reason: Bi) => mutate(() => {
  const owned = AGENTS.filter((a) => a.ownerId === personId);
  for (const a of owned) db.expiry.unshift({ id: newId('xp'), kind: 'orphan', agentId: a.id, item: bi(`Owner ${personById(personId)!.name.en} suspended`, `أُوقفت صلاحيات المالك ${personById(personId)!.name.ar}`), detail: bi('Actions now ask a person. Pauses unless someone accepts ownership.', 'صارت الإجراءات تطلب موافقة شخص، ويتوقف الوكيل ما لم يقبل أحد ملكيته.'), at: new Date(Date.now() + 2 * 864e5).toISOString() });
  return { personId, owned: owned.length, reason };
});
export function ownedBy(personId: string) {
  return { agents: AGENTS.filter((a) => a.ownerId === personId), built: AGENTS.filter((a) => a.builderId === personId), scopes: db.scopes.filter((s) => s.ownerId === personId) };
}

/* ---------- Expiry and orphans (S22) ---------- */
export const listExpiry = () => mock(() => db.expiry, { empty: [] });
export const getDirectory = () => mock(() => db.directory);
export const endGrant = (id: string) => mutate(() => { db.expiry = db.expiry.filter((x) => x.id !== id); return true; });
export const extendGrant = (id: string, days: number) => mutate(() => { const x = db.expiry.find((y) => y.id === id)!; x.at = new Date(new Date(x.at).getTime() + days * 864e5).toISOString(); return x; });

/* ---------- Chains (S16) ---------- */
export const getChain = (id = 'chain_p2p') => mock(() => CHAINS.find((c) => c.id === id)!);

/* ---------- Helpers shared by screens ---------- */
export const allScopesSync = () => db.scopes;
export type { ScopeEntry, ScopeRequest, ScopeVersion, ReviewItem };
