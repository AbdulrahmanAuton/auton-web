import { ApiError, forcedState, mock, mutate, newId } from '../../api/mock';
import { AGENTS, agent } from '../../api/fixtures/agents';
import type { Bi } from '../../lib/i18n';
import {
  ACCESS_REQUESTS, ALERTS, BLUEPRINTS, CALLER_REQUESTS, CALLERS, EXTERNAL, OWNERSHIP_ASKS, REGISTRATIONS, RUNS, SCOPE_ASKS, WORKFLOWS,
} from './fixtures';
import { publishChecks } from './logic';
import type {
  AgentLink, AutonomyLevel, Contract, GraphLink, MultiRun, Reach, Registration, ScopeAsk, Step, Workflow,
} from './types';

/** Composite data. Every function resolves fixtures through mock() today and the API later. */

function me() {
  try { return JSON.parse(localStorage.getItem('auton-session') || '{}').personId || 'p_noura'; } catch { return 'p_noura'; }
}
const now = () => new Date().toISOString();
const same = (v: string): Bi => ({ en: v, ar: v });
const wfOf = (id: string) => { const w = WORKFLOWS.find((x) => x.id === id); if (!w) throw new ApiError('not_found'); return w; };

// ---------- workflows (B18, B20) ----------
export const listWorkflows = () => mock(() => WORKFLOWS.filter((w) => w.status !== 'archived'), { empty: [] });
export const getWorkflow = (id: string) => mock(() => {
  const wf = wfOf(id);
  return { wf, all: WORKFLOWS, asks: SCOPE_ASKS.filter((a) => a.workflowId === id), requests: ACCESS_REQUESTS.filter((r) => r.agentId === wf.agentId) };
});

export const saveGraph = (id: string, steps: Step[], graph: GraphLink[]) => mutate(() => { const w = wfOf(id); w.steps = steps; w.graph = graph; w.updatedAt = now(); return w; }, 250);
export const saveStep = (id: string, step: Step) => mutate(() => {
  const w = wfOf(id);
  const i = w.steps.findIndex((s) => s.id === step.id);
  if (i < 0) w.steps.push(step); else w.steps[i] = step;
  // Keep the canvas exits in step with the branch, wait and approval settings.
  const exits: [string, string | null | undefined][] = [];
  if (step.kind === 'branch') exits.push(['yes', step.branches?.[0]?.to], ['otherwise', step.defaultTo]);
  if (step.kind === 'wait') exits.push(['otherwise', step.wait?.timeoutTo]);
  if (step.kind === 'approval') exits.push(['expired', step.approvalLapseTo]);
  for (const [handle, to] of exits) {
    w.graph = w.graph.filter((l) => !(l.source === step.id && l.handle === handle));
    if (to) w.graph.push({ id: newId('g'), source: step.id, target: to, handle });
  }
  w.updatedAt = now();
  return step;
}, 300);
export const removeStep = (id: string, stepId: string) => mutate(() => {
  const w = wfOf(id);
  w.steps = w.steps.filter((s) => s.id !== stepId);
  w.graph = w.graph.filter((l) => l.source !== stepId && l.target !== stepId);
  return w;
}, 250);
export const setVarType = (id: string, name: string, type: Workflow['vars'][string]) => mutate(() => { wfOf(id).vars[name] = type; return true; }, 200);

// ---------- links and contracts (B19, B21, B22) ----------
export const addLink = (id: string, link: Omit<AgentLink, 'id' | 'status' | 'release'>, ownerApproves: boolean) => mutate(() => {
  const w = wfOf(id);
  const a = agent(link.toAgentId);
  const l: AgentLink = { ...link, id: newId('lk'), release: a?.version ?? '1.0', status: ownerApproves ? 'pending' : 'active', ...(ownerApproves ? { pendingSince: now(), deputyAt: new Date(Date.now() + 48 * 3600e3).toISOString(), deputyId: 'p_yousef' } : {}) };
  w.links.push(l);
  if (!w.pinned.some((p) => p.agentId === l.toAgentId)) w.pinned.push({ agentId: l.toAgentId, release: l.release, latest: l.release });
  const stepId = newId('s');
  w.steps.push({ id: stepId, kind: 'agent', agentId: l.toAgentId, linkId: l.id, label: a?.name ?? same(l.toAgentId), errorPath: { retries: 1, safeToRepeat: true, escalate: true } });
  l.stepId = stepId;
  if (ownerApproves && a) CALLER_REQUESTS.unshift({ id: newId('cr'), calledId: a.id, workflowId: id, type: l.type, requestedBy: me(), at: now(), objective: l.contract.objective ?? same(''), deputyAt: l.deputyAt!, status: 'open' });
  return l;
}, 500);
export const saveContract = (id: string, linkId: string, contract: Contract, context: AgentLink['context'], extra: Partial<AgentLink> = {}) => mutate(() => {
  const w = wfOf(id);
  if ((contract.budget ?? 0) > w.runBudget) throw new ApiError('conflict', 'budget');
  const l = w.links.find((x) => x.id === linkId)!;
  Object.assign(l, { contract, context, ...extra });
  delete l.contractStale;
  return l;
}, 400);
export const removeLink = (id: string, linkId: string) => mutate(() => {
  const w = wfOf(id);
  const l = w.links.find((x) => x.id === linkId);
  w.links = w.links.filter((x) => x.id !== linkId);
  if (l?.stepId) { w.steps = w.steps.filter((s) => s.id !== l.stepId); w.graph = w.graph.filter((g) => g.source !== l.stepId && g.target !== l.stepId); }
  if (l && !w.links.some((x) => x.toAgentId === l.toAgentId)) w.pinned = w.pinned.filter((p) => p.agentId !== l.toAgentId);
  return true;
});

// ---------- versions and tests (B24) ----------
export const pinRelease = (id: string, agentId: string, release: string) => mutate(() => {
  const w = wfOf(id);
  const p = w.pinned.find((x) => x.agentId === agentId)!;
  Object.assign(p, { release, withdrawn: false, outputChanged: false });
  w.links.filter((l) => l.toAgentId === agentId).forEach((l) => { l.release = release; });
  return p;
});
export const testUpdate = (id: string, agentId: string) => mutate(() => {
  const w = wfOf(id);
  const p = w.pinned.find((x) => x.agentId === agentId)!;
  return { passed: w.evals.cases.length ? w.evals.cases.length - 1 : 6, total: w.evals.cases.length || 6, release: p.latest };
}, 1400);
export const acceptUpdate = (id: string, agentId: string) => mutate(() => {
  const w = wfOf(id);
  const p = w.pinned.find((x) => x.agentId === agentId)!;
  Object.assign(p, { release: p.latest, outputChanged: false, withdrawn: false });
  w.links.filter((l) => l.toAgentId === agentId).forEach((l) => { l.release = p.latest; delete l.contractStale; });
  return p;
});
export const runEvals = (id: string) => mutate(() => {
  const w = wfOf(id);
  w.evals.lastRunAt = now();
  w.evals.cases = w.evals.cases.map((c, i) => ({ ...c, after: c.after ?? (i % 5 === 4 ? 'fail' : 'pass') }));
  return w.evals;
}, 1600);
export type SimOutcome = { steps: { id: string; name: Bi; source: 'recorded' | 'stub' | 'sim'; ok: boolean; note?: Bi }[]; cost: number };
export const simulate = (id: string, sources: Record<string, 'recorded' | 'stub'>) => mutate((): SimOutcome => {
  const w = wfOf(id);
  return {
    cost: 0,
    steps: w.steps.filter((s) => w.graph.some((l) => l.target === s.id) || s.kind === 'trigger').map((s) => ({
      id: s.id, name: s.label,
      source: s.agentId ? sources[s.agentId] ?? 'stub' : 'sim',
      ok: !(s.kind === 'loop' && !s.loop?.max),
      note: s.write ? { en: 'Not sent: simulation has no real effects', ar: 'لم يُرسل: المحاكاة بلا آثار فعلية' } : undefined,
    })),
  };
}, 1500);
export const releaseComposite = (id: string, note: string) => mutate(() => {
  const w = wfOf(id);
  if (publishChecks(w).some((c) => c.tone === 'danger')) throw new ApiError('conflict', 'blocked');
  w.releases.forEach((r) => { r.current = false; });
  w.releases.unshift({ version: w.draft, at: now(), by: me(), note: same(note), reach: w.reach, current: true });
  w.version = w.draft;
  w.status = 'published';
  const [maj, min] = w.draft.split('.').map(Number);
  w.draft = `${maj}.${min + 1}`;
  return w;
}, 700);

// ---------- scope (B25) ----------
export const requestScope = (id: string, ask: Pick<ScopeAsk, 'item' | 'itemType' | 'reason' | 'days'>) => mutate(() => {
  const open = SCOPE_ASKS.find((a) => a.workflowId === id && a.item.en === ask.item.en && a.status === 'open');
  if (open) return open;
  const a: ScopeAsk = { ...ask, id: newId('sa'), workflowId: id, by: me(), at: now(), status: 'open' };
  SCOPE_ASKS.unshift(a);
  return a;
});
export const withdrawScopeAsk = (askId: string) => mutate(() => { const a = SCOPE_ASKS.find((x) => x.id === askId)!; a.status = 'withdrawn'; return a; });
export const removeOutside = (id: string, outId: string) => mutate(() => { const w = wfOf(id); w.outside = w.outside.filter((o) => o.id !== outId); return w; });
export const setEditors = (id: string, editors: string[]) => mutate(() => { wfOf(id).editors = editors; return editors; }, 300);
export const setAutonomy = (id: string, actionId: string, level: AutonomyLevel) => mutate(() => {
  const a = wfOf(id).autonomy.find((x) => x.id === actionId)!;
  const rank: AutonomyLevel[] = ['suggest', 'ask', 'act_notify', 'act'];
  if (rank.indexOf(level) > Math.min(rank.indexOf(a.ceiling), rank.indexOf(a.ownerChoice))) throw new ApiError('conflict', 'ceiling');
  a.setting = level;
  return a;
}, 300);

// ---------- reach and access (B26) ----------
export const setReach = (id: string, reach: Reach) => mutate(() => {
  const w = wfOf(id);
  if (reach === 'own') { w.reach = 'own'; delete w.reachRequest; } else w.reachRequest = { reach, at: now(), status: 'pending' };
  return w;
});
export const removeAccess = (id: string, rowId: string) => mutate(() => { const w = wfOf(id); w.access = w.access.filter((a) => a.id !== rowId); return w; });
export const decideAccess = (reqId: string, approve: boolean) => mutate(() => {
  const r = ACCESS_REQUESTS.find((x) => x.id === reqId)!;
  r.status = approve ? 'approved' : 'declined';
  r.decidedBy = me();
  const w = WORKFLOWS.find((x) => x.agentId === r.agentId);
  if (approve && w) w.access.push({ id: r.personId, kind: 'person', via: { en: 'Access request approved', ar: 'طلب وصول معتمد' }, since: now() });
  return r;
});
export const nameOwner = (id: string, ownerId: string) => mutate(() => {
  const w = wfOf(id);
  w.ownerId = ownerId; w.ownerAccepted = ownerId === me();
  if (!w.ownerAccepted) OWNERSHIP_ASKS.unshift({ id: newId('oa'), workflowId: id, askedBy: me(), at: now(), status: 'open' });
  return w;
});

// ---------- blueprints (B18) ----------
export const listBlueprints = () => mock(() => BLUEPRINTS, { empty: [] });
export const useBlueprint = (bpId: string, f: { name: string; ownerId: string; teamId: string }) => mutate(() => {
  const bp = BLUEPRINTS.find((x) => x.id === bpId)!;
  const id = newId('wf');
  const wf: Workflow = {
    id, name: same(f.name), purpose: bp.purpose, ownerId: f.ownerId, ownerAccepted: f.ownerId === me(), teamId: f.teamId, builderId: me(), editors: [], status: 'draft', risk: 'medium',
    version: null, draft: '0.1', updatedAt: now(), runBudget: 10, limits: { depth: 3, branches: 8, steps: 40, rounds: 5, minutes: 60 },
    steps: [
      { id: 'trigger', kind: 'trigger', label: { en: 'When a request arrives', ar: 'عند وصول طلب' } },
      { id: 'work', kind: 'prompt', label: bp.name, detail: bp.purpose },
      { id: 'reply', kind: 'respond', label: { en: 'Send the result', ar: 'إرسال النتيجة' } },
    ],
    graph: [{ id: 'g0', source: 'trigger', target: 'work' }, { id: 'g1', source: 'work', target: 'reply' }],
    vars: {}, links: [], pinned: [], releases: [], evals: { set: { en: `${bp.name.en} checks`, ar: `فحوص ${bp.name.ar}` }, cases: [], lastRunAt: null },
    reach: 'own', access: [], autonomy: [], outside: [], fromBlueprint: bpId, runs7d: 0,
  };
  WORKFLOWS.unshift(wf);
  if (!wf.ownerAccepted) OWNERSHIP_ASKS.unshift({ id: newId('oa'), workflowId: id, askedBy: me(), at: now(), status: 'open' });
  return wf;
}, 600);
export const saveAsBlueprint = (id: string, name: string) => mutate(() => {
  const w = wfOf(id);
  const bp = { id: newId('bp'), name: same(name), purpose: w.purpose, tools: ['SAP S/4HANA'], sample: { en: 'No sample yet', ar: 'لا عينة بعد' }, teams: 1, byTeam: w.teamId, by: me(), updatedAt: now() };
  BLUEPRINTS.unshift(bp);
  return bp;
}, 600);

// ---------- owners of linked agents (B22, B26.6, B26.7) ----------
export const getLinked = () => mock(() => {
  const mine = AGENTS.filter((a) => a.ownerId === me()).map((a) => a.id);
  return {
    mine,
    requests: CALLER_REQUESTS.filter((r) => mine.includes(r.calledId) || forcedState() === 'partial'),
    callers: CALLERS.filter((c) => mine.includes(c.calledId)),
    ownership: OWNERSHIP_ASKS.filter((o) => WORKFLOWS.find((w) => w.id === o.workflowId)?.ownerId === me()),
    access: ACCESS_REQUESTS.filter((r) => mine.includes(r.agentId)),
    alerts: ALERTS.filter((al) => al.workflowIds.some((id) => { const w = WORKFLOWS.find((x) => x.id === id); return w && (w.ownerId === me() || w.builderId === me() || w.editors.includes(me())); }) || AGENTS.find((a) => a.id === al.agentId)?.ownerId === me()),
    workflows: WORKFLOWS,
  };
}, { empty: { mine: [], requests: [], callers: [], ownership: [], access: [], alerts: [], workflows: WORKFLOWS } });
export const decideCaller = (id: string, approve: boolean) => mutate(() => {
  const r = CALLER_REQUESTS.find((x) => x.id === id)!;
  r.status = approve ? 'approved' : 'refused';
  const w = WORKFLOWS.find((x) => x.id === r.workflowId);
  w?.links.filter((l) => l.toAgentId === r.calledId && l.status === 'pending').forEach((l) => { l.status = approve ? 'active' : 'refused'; });
  if (approve) CALLERS.unshift({ id: newId('cl'), calledId: r.calledId, workflowId: r.workflowId, type: r.type, calls30d: 0, since: now(), status: 'active' });
  return r;
});
export const withdrawRight = (callerId: string, reason: string) => mutate(() => {
  const c = CALLERS.find((x) => x.id === callerId)!;
  c.status = 'withdrawn';
  const w = WORKFLOWS.find((x) => x.id === c.workflowId);
  w?.links.filter((l) => l.toAgentId === c.calledId).forEach((l) => { l.status = 'broken'; l.brokenReason = same(reason); });
  w?.pinned.filter((p) => p.agentId === c.calledId).forEach((p) => { p.notCallable = true; });
  return c;
});
export const decideOwnership = (id: string, accept: boolean) => mutate(() => {
  const o = OWNERSHIP_ASKS.find((x) => x.id === id)!;
  o.status = accept ? 'accepted' : 'declined';
  const w = WORKFLOWS.find((x) => x.id === o.workflowId)!;
  if (accept) w.ownerAccepted = true; else { w.ownerId = null; w.ownerAccepted = false; }
  return o;
});
export const markAlertRead = (id: string) => mutate(() => { const a = ALERTS.find((x) => x.id === id)!; a.read = true; return a; }, 150);

// ---------- catalogue and external agents (B18.3 to B18.6, B26.3, B26.4, S19) ----------
export const getCatalogue = () => mock(() => ({ agents: AGENTS.filter((a) => a.status === 'published' || a.status === 'paused'), requests: ACCESS_REQUESTS, external: EXTERNAL, workflows: WORKFLOWS }), { empty: { agents: [], requests: [], external: [], workflows: [] } });
export const requestAccess = (agentId: string, reason: string) => mutate(() => {
  const open = ACCESS_REQUESTS.find((r) => r.agentId === agentId && r.personId === me() && r.status === 'open');
  if (open) return open;
  const r = { id: newId('ar'), agentId, personId: me(), at: now(), reason: same(reason), status: 'open' as const, deputyAt: new Date(Date.now() + 48 * 3600e3).toISOString() };
  ACCESS_REQUESTS.unshift(r);
  return r;
});
export const getExternal = (agentId: string) => mock(() => {
  const x = EXTERNAL.find((e) => e.agentId === agentId);
  if (!x) throw new ApiError('not_found');
  return x;
});
export const listRegistrations = () => mock(() => ({ registrations: REGISTRATIONS, external: EXTERNAL }), { empty: { registrations: [], external: [] } });
export const checkCard = (agentId: string, allowNew: boolean) => mutate(() => {
  const x = EXTERNAL.find((e) => e.agentId === agentId)!;
  x.skills.forEach((s) => { if (s.isNew) { s.allowed = allowNew; s.isNew = false; } });
  delete x.cardChange;
  const al = ALERTS.find((a) => a.agentId === agentId && a.kind === 'card'); if (al) al.read = true;
  return x;
}, 600);
export const requestRegistration = (r: Omit<Registration, 'id' | 'at' | 'requestedBy' | 'status' | 'signature'>) => mutate(() => {
  const reg: Registration = { ...r, id: newId('rg'), at: now(), requestedBy: me(), status: 'pending', signature: r.cardUrl.includes('.well-known') ? 'verified' : 'self_asserted' };
  REGISTRATIONS.unshift(reg);
  return reg;
}, 700);
/** The gateway reads the card before the request goes to an admin (S19.2). */
export const readCard = (url: string) => mutate(() => {
  if (!/^https:\/\//.test(url)) throw new ApiError('error', 'url');
  return { signed: url.includes('.well-known'), issuer: url.replace(/^https:\/\//, '').split('/')[0], skills: url.includes('dhl') ? ['Track shipment', 'Estimate delivery'] : ['Answer questions'] };
}, 900);

// ---------- runs (B23, S18, S19, S20) ----------
export const getRun = (id: string) => mock(() => {
  const r = RUNS.find((x) => x.id === id);
  if (!r) throw new ApiError('not_found');
  return { run: r, workflow: WORKFLOWS.find((w) => w.id === r.workflowId) ?? null, external: EXTERNAL };
});

export type RunAct =
  | { kind: 'pause' } | { kind: 'resume' } | { kind: 'stop'; reason: string } | { kind: 'extend'; amount: number }
  | { kind: 'cancel_branch'; nodeId: string } | { kind: 'retry_branch'; nodeId: string } | { kind: 'skip_branch'; nodeId: string; approverId: string; reason: string }
  | { kind: 'take_over'; nodeId: string } | { kind: 'release'; nodeId: string } | { kind: 'compensate' }
  | { kind: 'resolve_unknown'; actionId: string; happened: boolean } | { kind: 'retry_kept'; keptId: string } | { kind: 'discard_kept'; keptId: string };

function walk(nodes: MultiRun['nodes'], fn: (n: MultiRun['nodes'][number]) => void) { nodes.forEach((x) => { fn(x); if (x.children) walk(x.children, fn); }); }
const log = (r: MultiRun, text: Bi, kind: MultiRun['ledger'][number]['kind']) => r.ledger.push({ id: newId('l'), at: now(), actor: me(), kind, text });

export const runAction = (id: string, a: RunAct) => mutate(() => {
  const r = RUNS.find((x) => x.id === id)!;
  const node = (nid: string) => { let f: MultiRun['nodes'][number] | undefined; walk(r.nodes, (x) => { if (x.id === nid) f = x; }); return f; };
  switch (a.kind) {
    case 'pause': r.state = 'paused'; r.stateText = { en: 'Paused by you', ar: 'أوقفته مؤقتًا' }; log(r, { en: 'Run paused', ar: 'أُوقف التشغيل مؤقتًا' }, 'stop'); break;
    case 'resume': r.state = 'running'; delete r.stateText; log(r, { en: 'Run resumed', ar: 'استُؤنف التشغيل' }, 'call'); break;
    case 'stop':
      r.state = 'cancelled'; r.stateText = { en: 'Stopped by you. Linked calls cancelled; late results are discarded.', ar: 'أوقفته، وأُلغيت الطلبات المرتبطة، وستُهمل أي نتائج متأخرة.' };
      walk(r.nodes, (x) => { if (x.state === 'current' || x.state === 'waiting') x.state = 'skipped'; if (x.state === 'next') x.state = 'skipped'; });
      delete r.waitingOn;
      log(r, { en: `Run stopped: ${a.reason}`, ar: `أُوقف التشغيل: ${a.reason}` }, 'stop'); break;
    case 'extend': r.budget += a.amount; log(r, { en: `Budget extended by SAR ${a.amount.toFixed(2)}`, ar: `مُدّدت الميزانية ${a.amount.toFixed(2)} ريال` }, 'call'); break;
    case 'cancel_branch': { const x = node(a.nodeId)!; x.state = 'skipped'; x.status = { en: 'Cancelled by you', ar: 'ألغيته' }; log(r, { en: `Branch cancelled: ${x.name.en}`, ar: `أُلغي الفرع: ${x.name.ar}` }, 'stop'); break; }
    case 'retry_branch': {
      const x = node(a.nodeId)!; x.state = 'current'; x.status = { en: 'Retrying as attempt 4', ar: 'إعادة المحاولة الرابعة' };
      r.state = 'running'; delete r.failure; delete r.stateText;
      log(r, { en: `Branch retried: ${x.name.en}`, ar: `أُعيدت محاولة الفرع: ${x.name.ar}` }, 'call'); break;
    }
    case 'skip_branch': {
      const x = node(a.nodeId)!; x.state = 'skipped'; x.status = { en: 'Skip waiting for approval', ar: 'التخطي بانتظار الموافقة' };
      r.waitingOn = { who: a.approverId, what: { en: `Approve skipping ${x.name.en}`, ar: `الموافقة على تخطي ${x.name.ar}` }, since: now() };
      r.state = 'waiting-approval'; delete r.failure; r.stateText = { en: 'Waiting for approval to skip a branch', ar: 'بانتظار الموافقة على تخطي فرع' };
      log(r, { en: `Skip requested for ${x.name.en}: ${a.reason}`, ar: `طُلب تخطي ${x.name.ar}: ${a.reason}` }, 'approval'); break;
    }
    case 'take_over': {
      if (r.takeover && r.takeover.by !== me()) throw new ApiError('conflict', 'held');
      r.takeover = { stepId: a.nodeId, by: me(), since: now() };
      const x = node(a.nodeId); if (x) x.takenOverBy = me();
      log(r, { en: 'Step taken over by a person', ar: 'تولّى شخص هذه الخطوة' }, 'handoff'); break;
    }
    case 'release': { const x = node(a.nodeId); if (x) delete x.takenOverBy; delete r.takeover; log(r, { en: 'Step handed back to the agent', ar: 'أُعيدت الخطوة إلى الوكيل' }, 'handoff'); break; }
    case 'compensate':
      [...r.done].reverse().forEach((d) => { if (d.state === 'done') d.state = 'undone'; });
      r.state = 'cancelled'; r.stateText = { en: 'Undone in reverse order and stopped', ar: 'نُفّذ التراجع بترتيب عكسي وأُوقف' }; delete r.failure;
      log(r, { en: 'Undo steps ran in reverse order', ar: 'نُفّذت خطوات التراجع بترتيب عكسي' }, 'stop'); break;
    case 'resolve_unknown': {
      const d = r.done.find((x) => x.id === a.actionId)!; d.state = a.happened ? 'done' : 'undone';
      walk(r.nodes, (x) => { if (x.state === 'unknown') { x.state = a.happened ? 'done' : 'failed'; x.status = a.happened ? { en: 'Confirmed in SAP by a person', ar: 'أكده شخص في SAP' } : { en: 'Confirmed not applied', ar: 'تأكد أنه لم يُطبّق' }; } });
      log(r, { en: a.happened ? 'A person confirmed the write was applied' : 'A person confirmed the write was not applied', ar: a.happened ? 'أكد شخص تطبيق الكتابة' : 'أكد شخص عدم تطبيق الكتابة' }, 'approval'); break;
    }
    case 'retry_kept': r.kept = r.kept.filter((k) => k.id !== a.keptId); break;
    case 'discard_kept': r.kept = r.kept.filter((k) => k.id !== a.keptId); break;
  }
  return r;
}, 500);
