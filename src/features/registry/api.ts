import { ApiError, forcedState, mock, mutate, newId } from '../../api/mock';
import type { Id, RiskLevel } from '../../api/types';
import type { Bi } from '../../lib/i18n';
import {
  A2A, ACTIONS, CHANGES, DB, ENGINE, EXTERNAL, LINKS, LINK_METRICS, LINK_SETTINGS, OWNER_LIMITS, POLICY_LEDGER, POLICY_SETTINGS, PUBLISH, RULES, SOD,
} from './fixtures';
import type {
  ActionLimit, ApprovalRule, Autonomy, DataClass, ExternalAgent, LinkSettings, LinkType, RegAgent, RunLimitKey,
} from './types';

/** Registry area API. Every function resolves fixtures through mock() today; the shapes follow the backend contract. */
const now = () => new Date().toISOString();
const find = (id: string) => {
  const a = DB.agents.find((x) => x.id === id);
  if (!a) throw new ApiError('not_found');
  return a;
};
const log = (agentId: string, actorId: Id, sentence: Bi, reason?: Bi) =>
  DB.ledger[agentId]?.unshift({ id: newId('l'), at: now(), actorId, sentence, reason });

/* Registry (A3) */
export const listAgents = () => mock(() => DB.agents.filter((a) => a.status !== 'archived'), { empty: [] });
export const getAgent = (id: string) => mock(() => {
  const a = find(id);
  return {
    agent: a,
    versions: DB.versions[id] ?? [],
    runs: DB.runs[id] ?? [],
    ledger: DB.ledger[id] ?? [],
    calls: LINKS.filter((l) => l.callerId === id),
    calledBy: LINKS.filter((l) => l.calledId === id),
  };
});

/** A3.8: same vendor and address already registered. */
export const findDuplicate = (vendor: string, address: string) =>
  DB.agents.find((a) => a.vendor.toLowerCase() === vendor.trim().toLowerCase() && !!a.address && a.address.toLowerCase().includes(address.trim().toLowerCase().replace(/^https?:\/\//, '')));

export type RegisterInput = {
  source: 'vendor' | 'inhouse'; name: string; vendor: string; address: string; ownerId: Id; teamId: Id; risk: RiskLevel; connectorIds: Id[]; purpose: string;
};
export const registerAgent = (input: RegisterInput, actorId: Id) => mutate(() => {
  const id = newId('a');
  const agent: RegAgent = {
    id, name: { en: input.name, ar: input.name }, purpose: { en: input.purpose, ar: input.purpose }, kind: input.source === 'vendor' ? 'external' : 'worker',
    ownerId: input.ownerId, builderId: actorId, teamId: input.teamId, vendor: input.source === 'vendor' ? input.vendor : 'In house', address: input.address,
    status: 'paused', risk: input.risk, version: '1', connectorIds: input.connectorIds, runs7d: 0, spend30d: 0, budget: 0, spendTrend: Array(14).fill(0),
    callable: 'none', createdAt: now(), sharedWith: [], pendingOwnerId: input.ownerId, statusBy: actorId, since: now(),
    reason: { en: 'Registered. Waiting for the owner to accept.', ar: 'سُجّل، وبانتظار قبول المالك.' },
  };
  DB.agents.unshift(agent);
  DB.versions[id] = []; DB.runs[id] = [];
  DB.ledger[id] = [{ id: newId('l'), at: now(), actorId, sentence: { en: 'registered the agent', ar: 'سجّل الوكيل' } }];
  return agent;
});

export type StopInput = { mode: 'stop' | 'quarantine'; reason: string };
export const stopAgent = (id: string, input: StopInput, actorId: Id) => mutate(() => {
  const a = find(id);
  const held = { runs: (DB.runs[id] ?? []).filter((r) => r.status === 'running' || r.status === 'waiting').length, decisions: Math.max(1, Math.round(a.runs7d / 90)), actionsTaken: Math.round(a.runs7d / 20) };
  Object.assign(a, {
    status: input.mode === 'stop' ? 'stopped' : 'quarantined', statusBy: actorId, since: now(), reason: { en: input.reason, ar: input.reason }, held,
    gateways: ['Riyadh 1', 'Riyadh 2', 'Jeddah', 'Dammam', 'Teams relay', 'Email relay'].map((name, i) => ({ id: `gw_${i}`, name, confirmed: i !== 3 })),
  });
  (DB.runs[id] ?? []).forEach((r) => { if (r.status === 'running' || r.status === 'waiting') r.status = 'held'; });
  log(id, actorId, input.mode === 'stop' ? { en: 'stopped the agent', ar: 'أوقف الوكيل' } : { en: 'quarantined the agent', ar: 'عزل الوكيل للفحص' }, { en: input.reason, ar: input.reason });
  return a;
});
export const retryGateways = (id: string) => mutate(() => {
  const a = find(id);
  a.gateways = a.gateways?.map((g) => ({ ...g, confirmed: true }));
  return a;
}, 900);

export type ResumeInput = { approverId: Id; reason: string; decisions: 'keep' | 'cancel' };
export const resumeAgent = (id: string, input: ResumeInput, actorId: Id) => mutate(() => {
  const a = find(id);
  Object.assign(a, { status: 'live', statusBy: undefined, since: undefined, reason: undefined, held: undefined, gateways: undefined });
  log(id, actorId, { en: 'resumed the agent', ar: 'استأنف الوكيل' }, { en: input.reason, ar: input.reason });
  return a;
});

export type PauseInput = { decisions: 'keep' | 'cancel'; reason: string };
export const pauseAgent = (id: string, input: PauseInput, actorId: Id) => mutate(() => {
  const a = find(id);
  Object.assign(a, { status: 'paused', statusBy: actorId, since: now(), reason: { en: input.reason, ar: input.reason } });
  (DB.runs[id] ?? []).forEach((r) => { if (r.status === 'running') r.status = 'held'; });
  log(id, actorId, { en: 'paused the agent', ar: 'أوقف الوكيل مؤقتًا' }, { en: input.reason, ar: input.reason });
  return a;
});

/** S15.1: ownership moves only when the new owner accepts. */
export const transferOwnership = (id: string, toId: Id, actorId: Id) => mutate(() => {
  const a = find(id);
  a.pendingOwnerId = toId;
  log(id, actorId, { en: 'asked a new owner to accept the agent', ar: 'طلب من مالك جديد قبول الوكيل' });
  return a;
});
export const cancelTransfer = (id: string, actorId: Id) => mutate(() => {
  const a = find(id);
  a.pendingOwnerId = undefined;
  log(id, actorId, { en: 'cancelled the ownership transfer', ar: 'ألغى نقل الملكية' });
  return a;
});

export const archiveAgents = (ids: string[], actorId: Id, noticeDays: number) => mutate(() => {
  ids.forEach((id) => {
    const a = find(id);
    if (noticeDays === 0) Object.assign(a, { status: 'archived', archivedAt: now(), archivedBy: actorId });
    else a.reason = { en: `Archives in ${noticeDays} days. Owner told.`, ar: `يُؤرشف بعد ${noticeDays} يومًا، وأُبلغ المالك.` };
    log(id, actorId, noticeDays === 0 ? { en: 'archived the agent', ar: 'أرشف الوكيل' } : { en: `scheduled archive after ${noticeDays} days notice`, ar: `جدول الأرشفة بعد إشعار ${noticeDays} يومًا` });
  });
  return ids.length;
});

export const stopAll = (reason: string, actorId: Id) => mutate(() => {
  let n = 0;
  DB.agents.forEach((a) => {
    if (a.status === 'live' || a.status === 'unreachable' || a.status === 'testing') {
      n++;
      Object.assign(a, { status: 'stopped', statusBy: actorId, since: now(), reason: { en: reason, ar: reason }, held: { runs: 0, decisions: 0, actionsTaken: 0 } });
    }
  });
  return n;
}, 900);

/* Lifecycle (A14) */
export const RETENTION_DAYS = 90;
export const listLifecycle = () => mock(() => DB.agents, { empty: [] });
export const restoreAgent = (id: string, actorId: Id) => mutate(() => {
  const a = find(id);
  /** A14.3: restored paused, scope checked, owner accepts again. */
  const missing = a.connectorIds.filter((c) => c === 'c_mail');
  Object.assign(a, {
    status: 'paused', archivedAt: undefined, archivedBy: undefined, statusBy: actorId, since: now(), pendingOwnerId: a.ownerId,
    reason: { en: 'Restored. Waiting for the owner to accept.', ar: 'استُعيد، وبانتظار قبول المالك.' },
  });
  log(id, actorId, { en: 'restored the agent, paused', ar: 'استعاد الوكيل موقوفًا مؤقتًا' });
  return { agent: a, missing };
});

/* Policies (A4, S3) */
export const getPolicies = () => mock(() => ({
  actions: ACTIONS, rules: RULES, changes: CHANGES, sod: SOD, settings: POLICY_SETTINGS, ledger: POLICY_LEDGER,
  engine: forcedState() === 'partial' ? { ...ENGINE, up: false, heldEngineDown: 42 } : ENGINE,
}), { empty: { actions: ACTIONS, rules: [], changes: [], sod: SOD, settings: POLICY_SETTINGS, ledger: [], engine: ENGINE } });

export const setCeiling = (id: string, ceiling: Autonomy) => mutate(() => {
  const a = ACTIONS.find((x) => x.id === id) as ActionLimit;
  a.ceiling = ceiling;
  return a;
});
export const setSod = (id: string, on: boolean) => mutate(() => {
  const s = SOD.find((x) => x.id === id)!;
  s.on = on;
  return s;
});
export const setPolicySettings = (patch: Partial<typeof POLICY_SETTINGS>) => mutate(() => Object.assign(POLICY_SETTINGS, patch));

export const getRule = (id: string) => mock(() => {
  if (id === 'new') return null;
  const r = RULES.find((x) => x.id === id);
  if (!r) throw new ApiError('not_found');
  return r;
});

/** A4.5: simulate a draft against past runs. Counts are derived from the rule so the result moves when the rule does. */
export const simulateRule = (rule: ApprovalRule, days: number) => mock(() => {
  const base = { pay_create: 214, pay_batch: 18, vendor_create: 18, journal_post: 64, hr_update: 22, mail_external: 96 }[rule.actionId as 'pay_create'] ?? 40;
  const seen = Math.round((base * days) / 30);
  const toPerson = rule.amountOver ? Math.round(seen * Math.max(0.08, 1 - rule.amountOver / 120000)) : seen;
  return {
    seen, toPerson, changedApprover: Math.round(toPerson * 0.06 * rule.levels.length), escalated: Math.round(toPerson * (rule.dueHours <= 4 ? 0.2 : 0.07)),
    coveredDays: forcedState() === 'partial' ? Math.min(days, 21) : days,
  };
}, { ms: 900 });

export const saveRule = (rule: ApprovalRule, send: boolean, actorId: Id) => mutate(() => {
  const i = RULES.findIndex((r) => r.id === rule.id);
  const next = { ...rule, status: send ? 'pending' : 'draft', changedBy: actorId, changedAt: now() } as ApprovalRule;
  if (i >= 0) RULES[i] = next; else RULES.unshift({ ...next, id: newId('r') });
  if (send) {
    CHANGES.unshift({
      id: newId('pc'), ruleId: next.id, title: next.name, authorId: actorId, at: now(), state: 'pending',
      before: {}, after: { approvers: next.levels.join(', '), due: `${next.dueHours} h` }, moves: next.waiting,
      simulation: { en: 'Simulated before sending.', ar: 'جرت المحاكاة قبل الإرسال.' },
    });
    POLICY_LEDGER.unshift({ id: newId('pl'), at: now(), actorId, sentence: { en: `sent ${next.name.en} for second admin approval`, ar: `أرسل ${next.name.ar} لموافقة مسؤول ثانٍ` } });
  }
  return next;
});

export const getChange = (id: string) => mock(() => {
  const c = CHANGES.find((x) => x.id === id);
  if (!c) throw new ApiError('not_found');
  return { change: c, rule: RULES.find((r) => r.id === c.ruleId)! };
});
export const decideChange = (id: string, decision: 'approve' | 'decline' | 'withdraw', actorId: Id) => mutate(() => {
  const c = CHANGES.find((x) => x.id === id)!;
  c.state = decision === 'approve' ? 'approved' : decision === 'decline' ? 'declined' : 'withdrawn';
  const r = RULES.find((x) => x.id === c.ruleId);
  if (r) r.status = decision === 'approve' ? 'active' : decision === 'decline' ? 'declined' : 'draft';
  POLICY_LEDGER.unshift({
    id: newId('pl'), at: now(), actorId,
    sentence: decision === 'approve'
      ? { en: `approved ${c.title.en}. ${c.moves} waiting items moved to the new approver.`, ar: `وافق على ${c.title.ar}. نُقل ${c.moves} عنصرًا منتظرًا إلى المعتمِد الجديد.` }
      : decision === 'decline' ? { en: `declined ${c.title.en}`, ar: `رفض ${c.title.ar}` } : { en: `withdrew ${c.title.en}`, ar: `سحب ${c.title.ar}` },
  });
  return c;
});

/* Publish approvals (B12.2, A12.3, D21) */
export const listPublish = () => mock(() => PUBLISH, { empty: [] });
export const decidePublish = (id: string, decision: 'approved' | 'declined', reason: string, actorId: Id) => mutate(() => {
  const p = PUBLISH.find((x) => x.id === id)!;
  Object.assign(p, { status: decision, decidedBy: actorId, decidedAt: now(), reason: reason ? { en: reason, ar: reason } : undefined });
  return p;
});

/* Linking (A15) */
export const getLinking = () => mock(() => ({ settings: LINK_SETTINGS, links: LINKS, agents: DB.agents.filter((a) => a.status !== 'archived'), ownerLimits: OWNER_LIMITS, metrics: LINK_METRICS, external: EXTERNAL }),
  { empty: { settings: LINK_SETTINGS, links: [], agents: [], ownerLimits: [], metrics: { ...LINK_METRICS, runs: 0 }, external: [] } });
export const saveLinkSettings = (patch: Partial<LinkSettings>) => mutate(() => Object.assign(LINK_SETTINGS, patch));
export const setPattern = (type: LinkType, on: boolean) => mutate(() => { LINK_SETTINGS.patterns[type] = on; return LINK_SETTINGS; });
/** A15.9: lowering a limit caps owner settings above it. */
export const saveLimits = (limits: Record<RunLimitKey, number>) => mutate(() => {
  const capped = OWNER_LIMITS.filter((o) => o.value > limits[o.key]);
  capped.forEach((o) => { o.value = limits[o.key]; });
  LINK_SETTINGS.limits = { ...limits };
  return capped.length;
});
export const setCallable = (id: string, callable: RegAgent['callable']) => mutate(() => { const a = find(id); a.callable = callable; return a; });
export const removeLink = (id: string) => mutate(() => { const i = LINKS.findIndex((l) => l.id === id); if (i >= 0) LINKS.splice(i, 1); return id; });

/* External (A16) */
export const getExternal = () => mock(() => ({ a2a: A2A, list: EXTERNAL }), { empty: { a2a: A2A, list: [] } });
export const getExternalAgent = (id: string) => mock(() => {
  const x = EXTERNAL.find((e) => e.id === id);
  if (!x) throw new ApiError('not_found');
  return x;
});
export const setA2A = (dir: 'outgoing' | 'incoming', on: boolean) => mutate(() => { A2A[dir] = on; return A2A; });
export const setExternalStatus = (id: string, status: ExternalAgent['status'], reason: string, actorId: Id) => mutate(() => {
  const x = EXTERNAL.find((e) => e.id === id)!;
  const cancelled = x.openTasks.length;
  Object.assign(x, { status, statusReason: reason ? { en: reason, ar: reason } : undefined, openTasks: status === 'allowed' ? x.openTasks : [] });
  if (status === 'allowed') Object.assign(x, { approvedBy: actorId, approvedAt: now(), cardChange: undefined });
  return { agent: x, cancelled };
});
export const saveExternal = (id: string, patch: Partial<ExternalAgent>) => mutate(() => Object.assign(EXTERNAL.find((e) => e.id === id)!, patch));

/** Fetches and checks an agent card by URL (mock: known domains resolve, unsigned ones read as self-asserted). */
export const fetchCard = (url: string) => mock(() => {
  const u = url.trim().toLowerCase();
  if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}/.test(u)) throw new ApiError('error', 'That address is not an https agent card.');
  const domain = u.replace(/^https:\/\//, '').split('/')[0];
  const known = EXTERNAL.find((e) => e.domain === domain);
  const signed = !domain.includes('demo') && !domain.includes('safartravel');
  return {
    known: known?.id, name: known ? known.name : { en: 'Customs tariff lookup', ar: 'استعلام التعرفة الجمركية' }, vendor: known?.vendor ?? 'Bayan Trade Data', domain,
    signature: signed ? 'verified' as const : 'self' as const, keyId: signed ? 'ed25519:5a1d…9c3f' : undefined,
    skills: known?.skills ?? [
      { id: 'hs', name: { en: 'Find the HS code for a product', ar: 'إيجاد رمز النظام المنسق لمنتج' }, allowed: false },
      { id: 'duty', name: { en: 'Estimate customs duty', ar: 'تقدير الرسوم الجمركية' }, allowed: false },
      { id: 'file', name: { en: 'File a customs declaration', ar: 'تقديم بيان جمركي' }, allowed: false },
    ],
  };
}, { ms: 800 });

export type AddExternalInput = { url: string; name: Bi; vendor: string; domain: string; signature: 'verified' | 'self'; skills: ExternalAgent['skills']; dataClasses: DataClass[]; perTask: number; callsPerDay: number; ownerId: Id; timeoutMin: number };
export const addExternal = (input: AddExternalInput, actorId: Id) => mutate(() => {
  const x: ExternalAgent = {
    id: newId('x'), name: input.name, vendor: input.vendor, domain: input.domain, cardUrl: input.url, signature: input.signature, status: 'allowed',
    skills: input.skills, dataClasses: input.dataClasses, mandate: { perTask: input.perTask, callsPerDay: input.callsPerDay }, ownerId: input.ownerId,
    approvedBy: actorId, approvedAt: now(), timeoutMin: input.timeoutMin, linkable: false, openTasks: [], calls30d: 0,
  };
  EXTERNAL.unshift(x);
  return x;
});

export const listLinks = () => mock(() => LINKS, { empty: [] });

/** A4.1 with A4.6: a change to an organisation limit goes to a second admin when that rule is on. */
export const proposeCeiling = (id: string, ceiling: Autonomy, title: Bi, actorId: Id) => mutate(() => {
  const a = ACTIONS.find((x) => x.id === id)!;
  const second = SOD.find((s) => s.id === 'second')?.on;
  if (!second) { a.ceiling = ceiling; return { pending: false }; }
  CHANGES.unshift({
    id: newId('pc'), ruleId: `limit:${id}`, title, authorId: actorId, at: now(), state: 'pending',
    before: { ceiling: a.ceiling }, after: { ceiling }, moves: 0,
    simulation: { en: `${a.agentsUsing} agents use this action.`, ar: `يستخدم ${a.agentsUsing} وكلاء هذا الإجراء.` },
  });
  return { pending: true };
});
