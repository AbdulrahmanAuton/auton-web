import { ApiError, mock, mutate, newId } from '../../api/mock';
import { person } from '../../api/fixtures/people';
import {
  BUDGETS, CALLS, CONNECTIONS, COSTS, DEPENDENCIES, DOCS, EXPORTS, HOLDS, INCIDENTS, INTEGRITY, LEDGER, LIBRARIES, LIMITS, LOOPS,
  MODEL_CHANGES, MODEL_SPEND, MODELS, ORG_STOP, REJECTS, RETENTION, ROUTES, SIGNALS, STOPPED, TOOLS, dailySpend,
} from './fixtures';
import type {
  Budget, BudgetScope, Connection, ExportJob, Incident, LedgerRow, LegalHold, Library, Model, RunLimit, Signal, StopMode, Tool,
} from './types';

/** Operations data. Every function resolves fixtures through mock() today and the API later. */

/** The signed-in person, read from the mock session so ledger entries name who acted. */
function who() {
  let id = 'p_noura';
  try { id = JSON.parse(localStorage.getItem('auton-session') || '{}').personId || id; } catch { /* private mode */ }
  const p = person(id);
  return { id, en: p?.name.en ?? id, ar: p?.name.ar ?? id };
}
const me = () => ({ id: who().id, kind: 'person' as const });
const now = () => new Date().toISOString();
const hash = () => Array.from({ length: 4 }, () => Math.random().toString(16).slice(2, 10).padEnd(8, '0')).join('');

/** Appends to the ledger (S5.1). Every admin action and every ledger search and export goes through here (A8.5). */
export function record(row: Omit<LedgerRow, 'id' | 'hash' | 'prev' | 'at'>) {
  LEDGER.unshift({ ...row, id: `le_${88300 + LEDGER.length}`, at: now(), hash: hash(), prev: LEDGER[0]?.hash ?? '' });
}

// ---------- overview ----------
export const getOverview = () => mock(() => ({
  signals: SIGNALS, incidents: INCIDENTS, connections: CONNECTIONS, libraries: LIBRARIES, budgets: BUDGETS,
  ledger: LEDGER.filter((r) => ['policy', 'access', 'setting', 'release', 'incident'].includes(r.type)).slice(0, 6),
  integrity: INTEGRITY, stopped: STOPPED, orgStop: ORG_STOP, dependencies: DEPENDENCIES, exports: EXPORTS, changes: MODEL_CHANGES,
}), { empty: undefined });

// ---------- A5 ----------
export const listConnections = () => mock(() => CONNECTIONS, { empty: [] });
export const getConnection = (id: string) => mock(() => {
  const c = CONNECTIONS.find((x) => x.id === id);
  if (!c) throw new ApiError('not_found');
  return { connection: c, libraries: LIBRARIES.filter((l) => l.connectionId === id) };
});
export const reconnect = (id: string) => mutate(() => {
  const c = CONNECTIONS.find((x) => x.id === id)!;
  Object.assign(c, { health: 'healthy', lastSync: now(), errors: [], perm: { status: 'in_sync', lastOk: now() } });
  if (c.credential.expiresAt < now()) c.credential = { ...c.credential, expiresAt: new Date(Date.now() + 365 * 864e5).toISOString(), rotatedAt: now() };
  record({ type: 'setting', actor: me(), sentence: { en: `${who().en} reconnected ${c.name}`, ar: `أعادت ${who().ar} ربط ${c.name}` }, object: { label: { en: c.name, ar: c.name }, href: `/admin/connections/${id}` } });
  return c;
}, 900);
export const rotateCredential = (id: string, reason: string) => mutate(() => {
  const c = CONNECTIONS.find((x) => x.id === id)!;
  c.credential = { ...c.credential, rotatedAt: now(), expiresAt: new Date(Date.now() + 365 * 864e5).toISOString() };
  record({ type: 'setting', actor: me(), reason, sentence: { en: `${who().en} rotated the ${c.name} credential`, ar: `جدّدت ${who().ar} بيانات اعتماد ${c.name}` }, object: { label: { en: c.name, ar: c.name }, href: `/admin/connections/${id}` } });
  return c;
}, 900);
export const syncNow = (id: string) => mutate(() => {
  const c = CONNECTIONS.find((x) => x.id === id)!;
  c.lastSync = now();
  if (c.health === 'behind') c.health = 'healthy';
  return c;
}, 700);
export const setHoldAfter = (id: string, min: number) => mutate(() => { const c = CONNECTIONS.find((x) => x.id === id)!; c.holdAfterMin = min; return c; });

export const listLibraries = () => mock(() => LIBRARIES, { empty: [] });
export const getLibrary = (id: string) => mock(() => {
  const l = LIBRARIES.find((x) => x.id === id);
  if (!l) throw new ApiError('not_found');
  return { library: l, docs: DOCS.filter((d) => d.libraryId === id), connection: CONNECTIONS.find((c) => c.id === l.connectionId)! };
});
export const setLibraryOwner = (id: string, ownerId: string | null, freshnessH: number | null) => mutate(() => {
  const l = LIBRARIES.find((x) => x.id === id)!;
  l.ownerId = ownerId; l.freshnessH = freshnessH;
  record({ type: 'setting', actor: me(), sentence: { en: `${who().en} set the owner and freshness target of ${l.name.en}`, ar: `حدّدت ${who().ar} مالك مكتبة ${l.name.ar} وهدف حداثتها` }, object: { label: l.name, href: `/admin/knowledge/${id}` } });
  return l;
});
export const quarantineDoc = (docId: string, reason: string) => mutate(() => {
  const d = DOCS.find((x) => x.id === docId)!;
  Object.assign(d, { state: 'quarantined', quarantinedBy: who().id, quarantinedAt: now(), reason });
  record({ type: 'setting', actor: me(), reason, sentence: { en: `${who().en} quarantined the document ${d.title.en}`, ar: `عزلت ${who().ar} المستند ${d.title.ar}` }, object: { label: d.title, href: `/admin/knowledge/${d.libraryId}` } });
  return d;
});
export const releaseDoc = (docId: string) => mutate(() => { const d = DOCS.find((x) => x.id === docId)!; d.state = 'available'; delete d.quarantinedAt; return d; });
export const quarantineLibrary = (id: string, reason: string, on: boolean) => mutate(() => {
  const l = LIBRARIES.find((x) => x.id === id)!;
  l.state = on ? 'quarantined' : 'synced';
  record({ type: 'setting', actor: me(), reason, sentence: on ? { en: `${who().en} quarantined the library ${l.name.en}`, ar: `عزلت ${who().ar} مكتبة ${l.name.ar}` } : { en: `${who().en} released the library ${l.name.en}`, ar: `أعادت ${who().ar} تفعيل مكتبة ${l.name.ar}` }, object: { label: l.name, href: `/admin/knowledge/${id}` } });
  return l;
});

// ---------- A6 ----------
export const listTools = () => mock(() => TOOLS, { empty: [] });
export const approveTool = (id: string, ownerId: string, version: string) => mutate(() => {
  const t = TOOLS.find((x) => x.id === id)!;
  Object.assign(t, { ownerId, pinned: version, state: 'approved' });
  record({ type: 'policy', actor: me(), sentence: { en: `${who().en} approved ${t.name} ${version} for agents`, ar: `اعتمدت ${who().ar} ${t.name} ${version} للوكلاء` }, object: { label: { en: t.name, ar: t.name }, href: '/admin/tools' } });
  return t;
});
export const setToolState = (id: string, state: Tool['state'], reason: string) => mutate(() => {
  const t = TOOLS.find((x) => x.id === id)!; t.state = state;
  record({ type: 'policy', actor: me(), reason, sentence: { en: `${who().en} ${state === 'blocked' ? 'blocked' : 'allowed'} ${t.name}`, ar: `${state === 'blocked' ? 'حظرت' : 'سمحت'} ${who().ar} ${t.name}` }, object: { label: { en: t.name, ar: t.name }, href: '/admin/tools' } });
  return t;
});
export const pinTool = (id: string, version: string) => mutate(() => { const t = TOOLS.find((x) => x.id === id)!; t.pinned = version; return t; });

export const listModels = () => mock(() => ({ models: MODELS, changes: MODEL_CHANGES, routes: ROUTES }), { empty: { models: [], changes: [], routes: [] } });
/** A6.5: refuse removal while a model is a builder default or the only model in a route. */
export function removalBlock(m: Model): 'default' | 'route' | null {
  if (m.builderDefault) return 'default';
  if (ROUTES.some((r) => r.chain.length === 1 && r.chain[0].modelId === m.id)) return 'route';
  return null;
}
export const setModelAllowed = (id: string, allowed: boolean, replacement?: string) => mutate(() => {
  const m = MODELS.find((x) => x.id === id)!;
  if (!allowed && removalBlock(m) && !replacement) throw new ApiError('conflict', 'Choose a replacement first.');
  if (!allowed && replacement) {
    if (m.builderDefault) { m.builderDefault = false; MODELS.find((x) => x.id === replacement)!.builderDefault = true; }
    ROUTES.forEach((r) => r.chain.forEach((c) => { if (c.modelId === id) c.modelId = replacement; }));
    m.onlyRouteFor = [];
  }
  m.allowed = allowed;
  record({ type: 'policy', actor: me(), sentence: { en: `${who().en} ${allowed ? 'allowed' : 'removed'} ${m.name} in ${m.regionName.en}`, ar: `${allowed ? 'سمحت' : 'أزالت'} ${who().ar} ${m.name} في ${m.regionName.ar}` }, object: { label: { en: m.name, ar: m.name }, href: '/admin/models' } });
  return m;
});

// ---------- A7 ----------
export const getSpend = () => mock(() => ({ budgets: BUDGETS, costs: COSTS, models: MODEL_SPEND, daily: dailySpend(), updatedAt: new Date(Date.now() - 4 * 60e3).toISOString() }),
  { empty: { budgets: [], costs: [], models: [], daily: [], updatedAt: now() } });
export const saveBudget = (b: { id?: string; scope: BudgetScope; refId: string; amount: number; alertPct: number; limit: Budget['limit'] }) => mutate(() => {
  const ex = BUDGETS.find((x) => x.id === b.id || (x.scope === b.scope && x.refId === b.refId));
  if (ex) Object.assign(ex, b);
  else BUDGETS.push({ ...b, id: newId('b'), spent: 0, pausedRuns: 0, trend: Array(14).fill(0) });
  record({ type: 'setting', actor: me(), sentence: { en: `${who().en} set a budget of SAR ${b.amount.toLocaleString('en', { minimumFractionDigits: 2 })}`, ar: `حدّدت ${who().ar} ميزانية ${b.amount.toLocaleString('en', { minimumFractionDigits: 2 })} ر.س` }, object: { label: { en: 'Spend', ar: 'الإنفاق' }, href: '/admin/spend' } });
  return ex;
});
export const raiseBudget = (id: string, amount: number, oneTime: boolean, reason: string) => mutate(() => {
  const b = BUDGETS.find((x) => x.id === id)!;
  const resumed = b.pausedRuns;
  if (oneTime) b.increase = { amount, by: who().id, reason, until: new Date(Date.now() + 22 * 864e5).toISOString(), state: 'active' };
  else b.amount += amount;
  b.pausedRuns = 0;
  record({ type: 'setting', actor: me(), reason, sentence: { en: `${who().en} gave a ${oneTime ? 'one-time increase' : 'budget raise'} of SAR ${amount.toLocaleString('en', { minimumFractionDigits: 2 })}. ${resumed} runs resumed.`, ar: `منحت ${who().ar} ${oneTime ? 'زيادة لمرة واحدة' : 'رفعًا للميزانية'} بمبلغ ${amount.toLocaleString('en', { minimumFractionDigits: 2 })} ر.س، واستُؤنفت ${resumed} عمليات تشغيل.` }, object: { label: { en: 'Spend', ar: 'الإنفاق' }, href: '/admin/spend' } });
  return { budget: b, resumed };
});

// ---------- A8 / S5 ----------
export const listLedger = () => mock(() => ({ rows: LEDGER, integrity: INTEGRITY }), { empty: { rows: [], integrity: INTEGRITY } });
export const recordSearch = (by: string, name: { en: string; ar: string }, q: string) => {
  if (!q.trim()) return;
  record({ type: 'search', actor: { id: by, kind: 'person' }, sentence: { en: `${name.en} searched the ledger for "${q}"`, ar: `بحث ${name.ar} في السجل عن «${q}»` } });
};
export const listExports = () => mock(() => EXPORTS, { empty: [] });
export const startExport = (by: string, name: { en: string; ar: string }, opts: { purpose: ExportJob['purpose']; format: ExportJob['format']; entries: number }) => mutate(() => {
  const big = opts.entries > 500;
  const job: ExportJob = { id: newId('ex'), by, at: now(), ...opts, done: big ? 0 : opts.entries, state: big ? 'building' : 'ready', expiresAt: new Date(Date.now() + 72 * 3600e3).toISOString(), leftOut: by === 'p_huda' ? 0 : 0 };
  EXPORTS.unshift(job);
  record({ type: 'export', actor: { id: by, kind: 'person' }, sentence: { en: `${name.en} exported ${opts.entries.toLocaleString('en')} entries for ${opts.purpose === 'pdpl' ? 'a PDPL review' : opts.purpose === 'nca' ? 'an NCA review' : 'an internal review'}`, ar: `صدّر ${name.ar} ${opts.entries.toLocaleString('en')} قيدًا ${opts.purpose === 'pdpl' ? 'لمراجعة نظام حماية البيانات الشخصية' : opts.purpose === 'nca' ? 'لمراجعة الهيئة الوطنية للأمن السيبراني' : 'لمراجعة داخلية'}` } });
  return job;
});
/** Background build progress for large exports (A8.4). */
export const tickExport = (id: string) => {
  const j = EXPORTS.find((x) => x.id === id);
  if (!j || j.state !== 'building') return j;
  j.done = Math.min(j.entries, j.done + Math.ceil(j.entries / 6));
  if (j.done >= j.entries) j.state = 'ready';
  return { ...j };
};
export const listRetention = () => mock(() => ({ classes: RETENTION, holds: HOLDS }), { empty: { classes: [], holds: [] } });
export const setRetention = (id: string, years: number) => mutate(() => {
  const c = RETENTION.find((x) => x.id === id)!;
  if (years < c.legalMin) throw new ApiError('conflict', 'Below legal minimum');
  const before = c.years; c.years = years;
  record({ type: 'setting', actor: me(), sentence: { en: `${who().en} set ${c.name.en} to be kept for ${years} years`, ar: `ضبطت ${who().ar} مدة حفظ ${c.name.ar} على ${years} سنوات` }, object: { label: { en: 'Retention', ar: 'مدة الحفظ' }, href: '/audit/retention' }, diff: { before: { years: before }, after: { years } } });
  return c;
});
export const placeHold = (h: Omit<LegalHold, 'id' | 'since' | 'records' | 'by'>) => mutate(() => {
  const hold: LegalHold = { ...h, id: newId('lh'), since: now(), by: who().id, records: 140 + Math.round(Math.random() * 400) };
  HOLDS.unshift(hold);
  record({ type: 'setting', actor: me(), reason: h.reason, sentence: { en: `${who().en} placed the legal hold ${h.name.en}`, ar: `وضعت ${who().ar} تعليق الحذف ${h.name.ar}` }, object: { label: { en: 'Retention', ar: 'مدة الحفظ' }, href: '/audit/retention' } });
  return hold;
});
export const releaseHold = (id: string) => mutate(() => { const i = HOLDS.findIndex((h) => h.id === id); HOLDS.splice(i, 1); return id; });

// ---------- A9 ----------
export const getIncidents = () => mock(() => ({ signals: SIGNALS, incidents: INCIDENTS, stopped: STOPPED, orgStop: ORG_STOP }),
  { empty: { signals: [], incidents: [], stopped: [], orgStop: ORG_STOP } });
export const getIncident = (id: string) => mock(() => {
  const i = INCIDENTS.find((x) => x.id === id);
  if (!i) throw new ApiError('not_found');
  return { incident: i, signals: SIGNALS.filter((s) => i.signalIds.includes(s.id)), stopped: STOPPED, ledger: LEDGER.filter((r) => r.object?.href === `/admin/incidents/${id}`) };
});
export const reviewSignal = (id: string) => mutate(() => { const s = SIGNALS.find((x) => x.id === id)!; s.reviewed = true; delete s.escalateAt; return s; });
export const openIncident = (o: { title: { en: string; ar: string }; severity: Signal['severity']; signalIds: string[]; agentIds: string[]; pause: boolean; reason: string }) => mutate(() => {
  const id = `inc_${119 + INCIDENTS.length - 3}`;
  const inc: Incident = {
    id, title: o.title, severity: o.severity, state: 'open', ownerId: who().id, openedBy: who().id, openedAt: now(),
    signalIds: o.signalIds, agentIds: o.agentIds, runsHeld: o.pause ? o.agentIds.length * 4 : 0, decisionsHeld: o.pause ? o.agentIds.length : 0,
    notified: [{ id: 'p_omar', at: now() }], log: [{ at: now(), by: who().id, text: { en: `Opened from ${o.signalIds.length} signals`, ar: `فُتحت من ${o.signalIds.length} مؤشرات` } }],
  };
  INCIDENTS.unshift(inc);
  o.signalIds.forEach((s) => { const sg = SIGNALS.find((x) => x.id === s); if (sg) { sg.incidentId = id; delete sg.escalateAt; } });
  if (o.pause) o.agentIds.forEach((a) => { if (!STOPPED.some((x) => x.agentId === a)) STOPPED.unshift({ agentId: a, by: who().id, at: now(), reason: o.reason, mode: 'stop', runsHeld: 4, decisionsHeld: 1, incidentId: id }); });
  record({ type: 'incident', actor: me(), reason: o.reason, sentence: { en: `${who().en} opened incident ${id.replace('inc_', 'INC-')}`, ar: `فتحت ${who().ar} الحادثة ${id.replace('inc_', 'INC-')}` }, object: { label: { en: id.replace('inc_', 'INC-'), ar: id.replace('inc_', 'INC-') }, href: `/admin/incidents/${id}` } });
  return inc;
}, 700);
export const stopAgents = (o: { agentIds: string[]; mode: StopMode; reason: string; incidentId?: string }) => mutate(() => {
  o.agentIds.forEach((a) => { if (!STOPPED.some((x) => x.agentId === a)) STOPPED.unshift({ agentId: a, by: who().id, at: now(), reason: o.reason, mode: o.mode, runsHeld: 3, decisionsHeld: 1, incidentId: o.incidentId }); });
  record({ type: 'incident', actor: me(), reason: o.reason, sentence: { en: `${who().en} ${o.mode === 'quarantine' ? 'quarantined' : 'stopped'} ${o.agentIds.length} agents`, ar: `${o.mode === 'quarantine' ? 'عزلت' : 'أوقفت'} ${who().ar} ${o.agentIds.length} وكلاء` } });
  return o.agentIds;
}, 500);
export const stopAll = (reason: string) => mutate(() => {
  Object.assign(ORG_STOP, { active: true, by: who().id, at: now(), reason });
  ORG_STOP.gateways.forEach((g) => { g.confirmed = false; delete g.at; });
  record({ type: 'incident', actor: me(), reason, sentence: { en: `${who().en} stopped all agents`, ar: `أوقف ${who().ar} كل الوكلاء` } });
  return ORG_STOP;
}, 500);
/** Gateways confirm one by one; jed-c stays unconfirmed until retried (P9.4). */
export const confirmGateways = (step: number, retried: string[] = []) => {
  ORG_STOP.gateways.forEach((g, i) => { if (i < step && (g.id !== 'gw_jed_3' || retried.includes(g.id)) && !g.confirmed) { g.confirmed = true; g.at = now(); } });
  return structuredClone(ORG_STOP);
};
export const resumeAll = (reason: string, approverId: string) => mutate(() => {
  Object.assign(ORG_STOP, { active: false }); ORG_STOP.gateways.forEach((g) => { g.confirmed = false; });
  record({ type: 'incident', actor: me(), reason, sentence: { en: `${who().en} resumed all agents, approved by ${approverId === 'p_omar' ? 'Omar Alqahtani' : 'a second admin'}`, ar: `استأنف ${who().ar} عمل كل الوكلاء بموافقة مسؤول ثانٍ` } });
  return ORG_STOP;
});
export const resumeAgent = (agentId: string, approverId: string, reason: string, held: 'keep' | 'cancel') => mutate(() => {
  const i = STOPPED.findIndex((s) => s.agentId === agentId);
  if (i >= 0) STOPPED.splice(i, 1);
  record({ type: 'incident', actor: me(), reason, sentence: { en: `${who().en} resumed an agent. Held decisions ${held === 'keep' ? 'kept' : 'cancelled'}.`, ar: `استأنفت ${who().ar} عمل وكيل، و${held === 'keep' ? 'أُبقيت' : 'أُلغيت'} القرارات المعلّقة.` } });
  return { agentId, approverId };
});
export const closeIncident = (id: string, outcome: string, release: string[]) => mutate(() => {
  const i = INCIDENTS.find((x) => x.id === id)!;
  Object.assign(i, { state: 'closed', outcome, closedAt: now(), closedBy: who().id, releasedAgents: release });
  release.forEach((a) => { const k = STOPPED.findIndex((s) => s.agentId === a); if (k >= 0) STOPPED.splice(k, 1); });
  i.log.push({ at: now(), by: who().id, text: { en: `Closed. Released ${release.length} agents.`, ar: `أُغلقت وأُطلق ${release.length} وكلاء.` } });
  record({ type: 'incident', actor: me(), reason: outcome, sentence: { en: `${who().en} closed ${id.replace('inc_', 'INC-')} and released ${release.length} agents`, ar: `أغلقت ${who().ar} ${id.replace('inc_', 'INC-')} وأطلقت ${release.length} وكلاء` }, object: { label: { en: id.replace('inc_', 'INC-'), ar: id.replace('inc_', 'INC-') }, href: `/admin/incidents/${id}` } });
  return i;
});
export const setIncidentState = (id: string, state: Incident['state']) => mutate(() => {
  const i = INCIDENTS.find((x) => x.id === id)!; i.state = state;
  i.log.push({ at: now(), by: who().id, text: state === 'monitoring' ? { en: 'Moved to monitoring', ar: 'نُقلت إلى المتابعة' } : { en: 'Reopened', ar: 'أُعيد فتحها' } });
  return i;
});
export const saveReview = (id: string, r: { cause: string; change: string; followUp: string }) => mutate(() => {
  const i = INCIDENTS.find((x) => x.id === id)!; i.review = { ...r, at: now(), by: who().id }; return i;
});

// ---------- S2 / S11 / S17 ----------
export const getGateway = () => mock(() => ({ calls: CALLS, routes: ROUTES, deps: DEPENDENCIES, models: MODELS, limits: LIMITS, loops: LOOPS, rejects: REJECTS, sizeLimitMb: 8 }),
  { empty: { calls: [], routes: ROUTES, deps: DEPENDENCIES, models: MODELS, limits: LIMITS, loops: [], rejects: [], sizeLimitMb: 8 } });
export const setLimit = (id: RunLimit['id'], value: number) => mutate(() => {
  const l = LIMITS.find((x) => x.id === id)!; const before = l.value; l.value = value;
  record({ type: 'setting', actor: me(), sentence: { en: `${who().en} changed the run limit ${id} from ${before} to ${value}`, ar: `غيّرت ${who().ar} حد التشغيل ${id} من ${before} إلى ${value}` }, object: { label: { en: 'Run limits', ar: 'حدود التشغيل' }, href: '/admin/gateway/limits' } });
  return l;
});

export type { Connection, Library };
