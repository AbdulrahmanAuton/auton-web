import { ApiError, forcedState, mock, mutate, newId } from '../../api/mock';
import { ORGS } from '../../api/fixtures/org';
import type { Id } from '../../api/types';
import type { Bi } from '../../lib/i18n';
import {
  ASSETS, CONNECTORS, DRY_RUNS, ENGAGEMENTS, ENVIRONMENTS, EVAL_SETS, FDE_AGENTS, GRANTS, LADDER, OPEN_ITEMS, OWN_CHANGES, PLAN,
  RELEASES, REQUESTS, REUSE, RUNBOOK, SETTINGS, TRANSFERS, USE_CASES,
} from './fixtures';
import type {
  ApprovalRule, Asset, ChangeRequest, Env, Figure, FdeAgent, OpenItem, OwnChange, Release, Setting, Transfer,
} from './types';

/** Typed access to FDE engagement data (F2 to F10). Mock today; the engagement service later.
 *  Every mutation returns the ledger entry id it wrote under the FDE's grant. */

const H = 3600e3;
const now = () => new Date().toISOString();
const ledgerId = () => `LED-20261209-${String(Math.floor(1000 + Math.random() * 8999))}`;
const notFound = () => new ApiError('not_found');
const ALI: Bi = { en: 'Ali Hassan', ar: 'علي حسن' };

const grants = structuredClone(GRANTS);
const useCases = structuredClone(USE_CASES);
let agents = structuredClone(FDE_AGENTS);
const connectors = structuredClone(CONNECTORS);
const evalSets = structuredClone(EVAL_SETS);
const dryRuns = structuredClone(DRY_RUNS);
const releases = structuredClone(RELEASES);
const ladder = structuredClone(LADDER);
const transfers = structuredClone(TRANSFERS);
const openItems = structuredClone(OPEN_ITEMS);
const runbook = structuredClone(RUNBOOK);
let assets = structuredClone(ASSETS);
const reuse = structuredClone(REUSE);
const settings = structuredClone(SETTINGS);
let requests = structuredClone(REQUESTS);
let ownChanges = structuredClone(OWN_CHANGES);
const plan = structuredClone(PLAN);
const environments = structuredClone(ENVIRONMENTS);

export const orgName = (orgId: Id): Bi => ORGS.find((o) => o.id === orgId)?.name ?? { en: orgId, ar: orgId };
const param = (k: string) => new URLSearchParams(window.location.search).get(k);

/* ------------------------------------------------------------- grant and engagements */

/** The FDE's grant in this customer. ?access=revoked or ?access=expired simulates F1.6 mid-session. */
export function grantFor(orgId: Id) {
  const g = grants.find((x) => x.orgId === orgId);
  const a = param('access');
  if (g && (a === 'revoked' || a === 'expired')) return { ...g, status: a, endsAt: new Date(Date.now() - 0.2 * H).toISOString() } as typeof g;
  return g;
}

export async function listEngagements() {
  return mock(() => ENGAGEMENTS.map((e) => ({ ...e, grant: grantFor(e.orgId), issues: connectors.filter((c) => c.orgId === e.orgId && c.alert).map((c) => ({ id: c.id, name: c.name, alert: c.alert!, tone: c.health === 'behind' ? 'warning' as const : 'danger' as const })) })), { empty: [] });
}

export async function getOverview(orgId: Id) {
  return mock(() => {
    const e = ENGAGEMENTS.find((x) => x.orgId === orgId);
    if (!e) throw notFound();
    return {
      engagement: e, grant: grantFor(orgId),
      connectors: connectors.filter((c) => c.orgId === orgId),
      agents: agents.filter((a) => a.orgId === orgId),
      evals: evalSets.filter((s) => s.orgId === orgId),
      dryRuns: dryRuns.filter((d) => d.orgId === orgId),
      releases: releases.filter((r) => r.orgId === orgId),
      ladder, openItems, transfers,
    };
  });
}

/* ------------------------------------------------------------- F2 discover */

export async function listUseCases(orgId: Id) {
  return mock(() => useCases.filter((u) => u.orgId === orgId), { empty: [] });
}
export async function getUseCase(id: Id) {
  return mock(() => { const u = useCases.find((x) => x.id === id); if (!u) throw notFound(); return u; });
}
export async function saveBaseline(id: Id, baseline: Figure[]) {
  return mutate(() => {
    const u = useCases.find((x) => x.id === id)!;
    u.baseline = baseline; u.updatedAt = now(); u.updatedBy = ALI;
    const missing = baseline.filter((f) => f.basis === 'unknown' || f.value == null).length;
    if (!missing && u.status === 'mapping') u.status = 'ready';
    return { ledger: ledgerId(), missing };
  });
}
export async function addNote(id: Id, text: string) {
  return mutate(() => {
    const u = useCases.find((x) => x.id === id)!;
    u.notes = [{ id: newId('n'), at: now(), by: ALI, text: { en: text, ar: text } }, ...u.notes];
    return u.notes;
  });
}
export async function newUseCase(orgId: Id, name: string, team: string) {
  return mutate(() => {
    const id = newId('uc');
    useCases.push({ id, orgId, name: { en: name, ar: name }, team: { en: team, ar: team }, status: 'mapping', summary: { en: '', ar: '' },
      flow: { en: 'flowchart TD\n  A([Work starts]) --> B(Person does the work)\n  B --> C([Work done])', ar: 'flowchart TD\n  A([يبدأ العمل]) --> B(ينجز شخص العمل)\n  B --> C([اكتمل العمل])' },
      systems: [], decisions: [], baseline: [], candidates: [], notes: [], updatedAt: now(), updatedBy: ALI });
    return id;
  });
}

/* ------------------------------------------------------------- F3 build */

export async function listAgents(orgId: Id) {
  return mock(() => agents.filter((a) => a.orgId === orgId), { empty: [] });
}
export async function getAgent(id: Id) {
  return mock(() => {
    const a = agents.find((x) => x.id === id);
    if (!a) throw notFound();
    if (param('case') === 'clean') return { ...a, concurrent: undefined };
    return a;
  });
}
export async function listBlueprints() {
  return mock(() => assets.filter((a) => a.kind === 'blueprint' && a.status === 'published'), { empty: [] });
}
export async function startAgent(orgId: Id, input: { name: string; blueprintId?: Id }) {
  return mutate(() => {
    const bp = input.blueprintId ? assets.find((a) => a.id === input.blueprintId) : undefined;
    const id = newId('a');
    const gaps = (bp?.needs ?? []).filter((n) => !n.includes('ERP')).map((n) => ({ id: newId('gp'), kind: (n.includes('.') ? 'tool' : n.includes('reader') ? 'model' : 'connector') as 'tool' | 'model' | 'connector', name: n, status: 'not_approved' as const }));
    agents = [...agents, {
      id, orgId, name: { en: input.name, ar: input.name }, purpose: bp?.summary ?? { en: '', ar: '' }, version: '0.1', status: 'draft',
      from: bp ? { kind: 'blueprint', blueprintId: bp.id, name: bp.name } : { kind: 'scratch' },
      steps: [], tools: [], knowledge: [], approvals: [], gaps, updatedAt: now(),
    }];
    return id;
  });
}
export async function resolveGap(agentId: Id, gapId: Id, how: { request: true } | { replacement: string }) {
  return mutate(() => {
    const a = agents.find((x) => x.id === agentId)!;
    a.gaps = a.gaps.map((g) => (g.id !== gapId ? g : 'request' in how ? { ...g, status: 'requested', requestedAt: now() } : { ...g, status: 'replaced', replacement: how.replacement }));
    return { ledger: ledgerId() };
  });
}
export async function setApproval(agentId: Id, ruleId: Id, level: ApprovalRule['level']) {
  return mutate(() => {
    const a = agents.find((x) => x.id === agentId)!;
    const rule = a.approvals.find((r) => r.id === ruleId)!;
    const rank = { none: 0, one: 1, two: 2 };
    if (rank[level] < rank[rule.policyMin]) throw new ApiError('conflict', 'policy');
    rule.level = level;
    return { ledger: ledgerId() };
  });
}
export async function setPeople(agentId: Id, p: { ownerId?: Id; reviewerId?: Id; deputyId?: Id }) {
  return mutate(() => { const a = agents.find((x) => x.id === agentId)!; Object.assign(a, p); return a; });
}
export const missingPeople = (a: Pick<FdeAgent, 'ownerId' | 'reviewerId' | 'deputyId'>) =>
  (['ownerId', 'reviewerId', 'deputyId'] as const).filter((k) => !a[k]);
export async function publishAgent(agentId: Id) {
  return mutate(() => {
    const a = agents.find((x) => x.id === agentId)!;
    if (missingPeople(a).length) throw new ApiError('conflict', 'people');
    if (a.gaps.some((g) => g.status === 'not_approved')) throw new ApiError('conflict', 'gaps');
    a.status = 'testing';
    return { ledger: ledgerId() };
  });
}
export async function resolveConcurrent(agentId: Id, keep: 'theirs' | 'both') {
  return mutate(() => { const a = agents.find((x) => x.id === agentId)!; a.concurrent = undefined; a.updatedAt = now(); return { keep, ledger: ledgerId() }; });
}

/* ------------------------------------------------------------- F4 connect */

export async function listConnectors(orgId: Id) {
  return mock(() => connectors.filter((c) => c.orgId === orgId), { empty: [] });
}
export async function getConnector(id: Id) {
  return mock(() => { const c = connectors.find((x) => x.id === id); if (!c) throw notFound(); return c; });
}
export async function runPreflight(id: Id) {
  return mutate(() => {
    const c = connectors.find((x) => x.id === id)!;
    const fixed = param('fix') === '1';
    if (c.relay) {
      c.relay.checks = c.relay.checks.map((k) => ({ ...k, ok: fixed ? true : k.ok }));
      if (fixed) { c.relay.status = 'connected'; c.steps = c.steps.map((s) => (s.id === 'st8' ? { ...s, state: 'done' } : s.id === 'st9' ? { ...s, state: 'current' } : s)); }
    }
    return { passed: fixed };
  }, 1400);
}
export async function matchSource(id: Id, unmatchedId: Id) {
  return mutate(() => {
    const c = connectors.find((x) => x.id === id)!;
    c.unmatched = c.unmatched.map((u) => (u.id === unmatchedId ? { ...u, matched: true } : u));
    return { ledger: ledgerId() };
  });
}
export async function setFreshness(id: Id, min: number) {
  return mutate(() => { const c = connectors.find((x) => x.id === id)!; c.freshnessMin = min; return { ledger: ledgerId() }; });
}
export async function retryFailed(id: Id) {
  return mutate(() => { const c = connectors.find((x) => x.id === id)!; if (c.firstSync) c.firstSync = { ...c.firstSync, failed: 0, failures: [] }; return { ledger: ledgerId() }; });
}
export async function addConnector(orgId: Id, input: { name: string; privateNetwork: boolean; itOwner: string }) {
  return mutate(() => {
    const id = newId('c');
    const s = (k: string, en: string, ar: string, who: 'fde' | 'it', state: 'current' | 'upcoming') => ({ id: newId(k), label: { en, ar }, who, state });
    connectors.push({
      id, orgId, name: input.name, system: { en: 'New system', ar: 'نظام جديد' }, privateNetwork: input.privateNetwork, itOwner: { en: input.itOwner, ar: input.itOwner }, health: 'setup',
      relay: input.privateNetwork ? { host: 'Not installed', status: 'not_installed', checks: [] } : undefined,
      steps: [
        ...(input.privateNetwork ? [s('st', 'Install the relay on a server inside the network', 'تثبيت المرحّل على خادم داخل الشبكة', 'it', 'current')] : []),
        s('st', 'Create a read-only service account', 'إنشاء حساب خدمة للقراءة فقط', 'it', input.privateNetwork ? 'upcoming' : 'current'),
        s('st', 'Turn on permission sync', 'تشغيل مزامنة الصلاحيات', 'fde', 'upcoming'),
        s('st', 'Set a freshness target', 'تحديد هدف الحداثة', 'fde', 'upcoming'),
        s('st', 'Run the first sync', 'تشغيل المزامنة الأولى', 'fde', 'upcoming'),
      ],
      permSync: true, freshnessMin: 60, unmatched: [],
    });
    return id;
  });
}

/* ------------------------------------------------------------- F5 evaluate */

export async function listEvalSets(orgId: Id) {
  return mock(() => evalSets.filter((s) => s.orgId === orgId), { empty: [] });
}
export async function getEvalSet(id: Id) {
  return mock(() => {
    const s = evalSets.find((x) => x.id === id);
    if (!s) throw notFound();
    if (forcedState() === 'stale') return s;
    if (param('case') === 'fresh') return { ...s, staleBecause: undefined };
    return s;
  });
}
export async function runEval(id: Id, only: 'all' | 'not_run') {
  return mutate(() => {
    const s = evalSets.find((x) => x.id === id)!;
    const last = s.runs[0];
    if (only === 'not_run' && last) {
      const run = { ...last, id: newId('run'), at: now(), cost: 1.1, passed: last.passed + last.notRun - 1, failed: last.failed + 1, notRun: 0, notRunReason: undefined, agentVersion: '3.3' };
      s.cases = s.cases.map((c) => (c.result === 'not_run' ? { ...c, result: c.id === 'cs5' ? 'pass' : 'fail', got: c.id === 'cs5' ? c.expected : { en: 'Matched to PO 7710', ar: 'طابقها مع أمر الشراء 7710' } } : c));
      s.runs = [run, ...s.runs]; s.staleBecause = undefined;
      return run;
    }
    const run = { ...(last ?? { metrics: [], total: s.cases.length, model: 'Allam 2 (in Kingdom)', setVersion: s.version, budget: s.budget, by: ALI }), id: newId('run'), at: now(), cost: s.estimate, passed: Math.max(0, (last?.total ?? s.cases.length) - 9), failed: 9, notRun: 0, agentVersion: '3.3', notRunReason: undefined } as typeof s.runs[number];
    s.runs = [run, ...s.runs]; s.staleBecause = undefined;
    return run;
  }, 1600);
}
export async function agreeCase(setId: Id, caseId: Id) {
  return mutate(() => { const s = evalSets.find((x) => x.id === setId)!; s.cases = s.cases.map((c) => (c.id === caseId ? { ...c, agreed: true } : c)); return { ledger: ledgerId() }; });
}
export async function addCase(setId: Id, c: { lang: 'en' | 'ar'; input: string; expected: string }) {
  return mutate(() => {
    const s = evalSets.find((x) => x.id === setId)!;
    s.cases = [...s.cases, { id: newId('cs'), lang: c.lang, input: { en: c.input, ar: c.input }, expected: { en: c.expected, ar: c.expected }, result: 'not_run', expert: s.experts[0], agreed: false }];
    s.version += 1; s.staleBecause = { en: 'Eval set changed after the last run', ar: 'تغيّرت مجموعة التقييم بعد آخر تشغيل' };
    return s;
  });
}

/* ------------------------------------------------------------- F6 dry run */

export async function listDryRuns(orgId: Id) {
  return mock(() => dryRuns.filter((d) => d.orgId === orgId), { empty: [] });
}
export async function getDryRun(id: Id) {
  return mock(() => { const d = dryRuns.find((x) => x.id === id); if (!d) throw notFound(); return d; });
}
export async function remindReviewers(runId: Id, packetIds: Id[]) {
  return mutate(() => {
    const d = dryRuns.find((x) => x.id === runId)!;
    d.packets = d.packets.map((p) => (packetIds.includes(p.id) ? { ...p, remindedAt: now() } : p));
    return { count: packetIds.length };
  });
}
export async function reassignPacket(runId: Id, packetId: Id, to: Bi) {
  return mutate(() => { const d = dryRuns.find((x) => x.id === runId)!; d.packets = d.packets.map((p) => (p.id === packetId ? { ...p, reviewer: to, remindedAt: undefined, sentAt: now() } : p)); return { ledger: ledgerId() }; });
}
export async function startDryRun(orgId: Id, agentId: Id, hours: number) {
  return mutate(() => ({ id: 'dr_invoice_3', orgId, agentId, hours }));
}

/* ------------------------------------------------------------- F7 release */

export async function listReleases(orgId: Id) {
  return mock(() => releases.filter((r) => r.orgId === orgId), { empty: [] });
}
export async function getRelease(id: Id) {
  return mock(() => { const r = releases.find((x) => x.id === id); if (!r) throw notFound(); return r; });
}
export async function packageRelease(orgId: Id, agentId: Id) {
  return mutate(() => {
    const a = agents.find((x) => x.id === agentId)!;
    const set = evalSets.find((x) => x.agentId === agentId && x.runs.length);
    if (!set) throw new ApiError('conflict', 'evals');
    const live = releases.find((r) => r.agentId === agentId && r.status === 'live');
    const r: Release = {
      id: newId('rel'), orgId, agentId, version: a.version, base: live?.version ?? '0.0', live: live?.version ?? '0.0', status: 'draft', approver: { en: 'Noura Alharbi', ar: 'نورة الحربي' },
      evalRunId: set.runs[0].id, evalPassed: `${set.runs[0].passed} of ${set.runs[0].total}`,
      previous: live?.bundle ?? {}, bundle: { instructions: 'current draft', tools: a.tools.join(', '), model: a.steps[0]?.model ?? '', evals: `${set.runs[0].passed} of ${set.runs[0].total}` },
      rollbackChecks: [],
    };
    releases.unshift(r);
    return r.id;
  });
}
export async function requestReleaseApproval(id: Id) {
  return mutate(() => {
    const r = releases.find((x) => x.id === id)!;
    if (r.base !== r.live) throw new ApiError('conflict', 'base');
    if (!r.evalRunId) throw new ApiError('conflict', 'evals');
    r.status = 'pending'; r.requestedAt = now(); r.approval = undefined; r.voidedBecause = undefined;
    return { ledger: ledgerId() };
  });
}
export async function withdrawRelease(id: Id) {
  return mutate(() => { const r = releases.find((x) => x.id === id)!; r.status = 'draft'; r.requestedAt = undefined; return { ledger: ledgerId() }; });
}
export async function rebaseRelease(id: Id) {
  return mutate(() => { const r = releases.find((x) => x.id === id)!; r.base = r.live; r.status = 'draft'; r.refusedBecause = undefined; return { ledger: ledgerId() }; });
}
export async function rollBack(id: Id, opts: { emergency: boolean; reason: string }): Promise<{ ledger: string; release: Release }> {
  return mutate(() => {
    const r = releases.find((x) => x.id === id)!;
    if (r.rollbackChecks.some((c) => !c.ok) && !opts.emergency) throw new ApiError('conflict', 'checks');
    r.status = opts.emergency ? 'emergency' : 'rolled_back';
    if (opts.emergency) r.emergency = { at: now(), reason: { en: opts.reason, ar: opts.reason } };
    return { ledger: ledgerId(), release: r };
  }, 900);
}

/* ------------------------------------------------------------- F8 handover */

export async function getHandover(orgId: Id) {
  return mock(() => ({
    engagement: ENGAGEMENTS.find((e) => e.orgId === orgId)!,
    grant: grantFor(orgId),
    ladder, transfers, openItems, runbook,
    agents: agents.filter((a) => a.orgId === orgId),
  }));
}
export async function toggleItem(level: number, itemId: Id, done: boolean) {
  return mutate(() => {
    const l = ladder.find((x) => x.level === level)!;
    l.items = l.items.map((i) => (i.id === itemId ? { ...i, done, by: done ? ALI : undefined } : i));
    return { ledger: ledgerId() };
  });
}
export async function advanceLevel(orgId: Id) {
  return mutate(() => {
    const e = ENGAGEMENTS.find((x) => x.orgId === orgId)!;
    const cur = ladder.find((l) => l.level === e.level)!;
    if (cur.items.some((i) => !i.done)) throw new ApiError('conflict', 'checklist');
    if (e.level < 4) e.level = (e.level + 1) as typeof e.level;
    return { level: e.level, ledger: ledgerId() };
  });
}
export async function transferOwner(agentId: Id, to: Id) {
  return mutate(() => {
    const i = transfers.findIndex((x) => x.agentId === agentId);
    const t: Transfer = { agentId, to, status: 'pending', at: now() };
    if (i >= 0) transfers[i] = t; else transfers.push(t);
    return { ledger: ledgerId() };
  });
}
export async function settleItem(id: Id, how: { to: Id } | { close: true }) {
  return mutate(() => {
    const i = openItems.findIndex((x) => x.id === id);
    const it: OpenItem = openItems[i];
    openItems[i] = 'to' in how ? { ...it, status: 'handed', to: how.to } : { ...it, status: 'closed' };
    return { ledger: ledgerId() };
  });
}
export async function shareRunbook(to: Bi) {
  return mutate(() => { runbook.sharedWith = to; runbook.sharedAt = now(); return { ledger: ledgerId() }; });
}

/* ------------------------------------------------------------- F9 reuse */

export async function listAssets() {
  return mock(() => assets, { empty: [] });
}
export async function getReuse(orgId: Id) {
  return mock(() => reuse.filter((r) => r.orgId === orgId), { empty: [] });
}
export async function removeFinding(candId: Id, findingId: Id) {
  return mutate(() => { const c = reuse.find((x) => x.id === candId)!; c.findings = c.findings.map((f) => (f.id === findingId ? { ...f, removed: true } : f)); return c; });
}
export async function requestShareApproval(candId: Id) {
  return mutate(() => {
    const c = reuse.find((x) => x.id === candId)!;
    if (c.findings.some((f) => !f.removed)) throw new ApiError('conflict', 'data');
    c.approval = 'pending';
    return { ledger: ledgerId() };
  });
}
export async function publishAsset(candId: Id, asVersionOf?: Id) {
  return mutate(() => {
    const c = reuse.find((x) => x.id === candId)!;
    if (c.approval !== 'approved' && param('approved') !== '1') throw new ApiError('conflict', 'approval');
    if (asVersionOf) {
      assets = assets.map((a) => (a.id === asVersionOf ? { ...a, version: bump(a.version), updatedAt: now() } : a));
      c.publishedAs = asVersionOf;
    } else {
      const a: Asset = { id: newId('bp'), kind: c.kind, name: c.name, summary: { en: 'Published from an engagement', ar: 'نُشر من مشروع تطبيق' }, version: '1.0', from: { en: 'Finance company, Riyadh, 2026', ar: 'شركة مالية، الرياض، 2026' }, uses: 0, status: 'published', updatedAt: now(), needs: [], mine: true };
      assets = [a, ...assets]; c.publishedAs = a.id;
    }
    return { ledger: ledgerId() };
  });
}
const bump = (v: string) => { const [a, b] = v.split('.').map(Number); return `${a}.${(b ?? 0) + 1}`; };
export async function withdrawAsset(id: Id, reason: string) {
  return mutate(() => {
    const a = assets.find((x) => x.id === id)!;
    assets = assets.map((x) => (x.id === id ? { ...x, status: 'withdrawn', withdrawnBecause: { en: reason, ar: reason } } : x));
    return { told: a.uses };
  });
}

/* ------------------------------------------------------------- F10 settings */

export type ChangeKind = 'direct' | 'tighten' | 'request' | 'blocked' | 'same';
/** F10.1 to F10.5: what happens when the FDE changes one value in one environment. */
export function classify(s: Setting, env: Env, value: string): ChangeKind {
  if (s.right === 'never') return 'blocked';
  const from = s.values[env];
  if (from === value) return 'same';
  if (s.security && s.scale) {
    const a = s.scale.indexOf(from), b = s.scale.indexOf(value);
    if (b > a) return 'request';
    return 'tighten';
  }
  return env === 'production' ? 'request' : 'direct';
}

export async function getSettings(orgId: Id) {
  return mock(() => ({
    settings, requests: requests.filter((r) => r.orgId === orgId), own: ownChanges, plan, environments,
    grant: grantFor(orgId),
  }));
}
export async function changeSetting(id: Id, env: Env, value: string) {
  return mutate(() => {
    const s = settings.find((x) => x.id === id)!;
    const kind = classify(s, env, value);
    if (kind === 'blocked' || kind === 'request') throw new ApiError('conflict', kind);
    const ch: OwnChange = { id: newId('oc'), settingId: id, env, before: s.values[env], after: value, at: now(), kind: kind === 'tighten' ? 'tightened' : 'direct' };
    s.values = { ...s.values, [env]: value };
    ownChanges = [ch, ...ownChanges];
    return { kind, ledger: ledgerId(), change: ch };
  });
}
export async function submitRequest(input: { settingId: Id; env: Env; after: string; reason: string; evidence: string; revisionOf?: Id }) {
  return mutate(() => {
    const s = settings.find((x) => x.id === input.settingId)!;
    const r: ChangeRequest = {
      id: `CR-${2300 + requests.length}`, orgId: 'org_rf', settingId: s.id, env: input.env, before: s.values[input.env], after: input.after,
      reason: { en: input.reason, ar: input.reason }, evidence: { en: input.evidence, ar: input.evidence }, state: 'pending', at: now(), revisionOf: input.revisionOf,
    };
    if (input.revisionOf) requests = requests.map((x) => (x.id === input.revisionOf ? { ...x, state: 'revised' } : x));
    requests = [r, ...requests];
    return r;
  });
}
export async function withdrawRequest(id: Id) {
  return mutate(() => { requests = requests.map((x) => (x.id === id ? { ...x, state: 'withdrawn', declinedBecause: { en: 'Withdrawn by you.', ar: 'سحبته أنت.' } } : x)); return { ledger: ledgerId() }; });
}
export async function rollBackOwn(id: Id) {
  return mutate(() => {
    const c = ownChanges.find((x) => x.id === id)!;
    if (c.env === 'production') throw new ApiError('conflict', 'production');
    const s = settings.find((x) => x.id === c.settingId)!;
    s.values = { ...s.values, [c.env]: c.before };
    ownChanges = ownChanges.map((x) => (x.id === id ? { ...x, rolledBack: true } : x));
    return { ledger: ledgerId() };
  });
}
export async function applyPlan() {
  return mutate(() => {
    let applied = 0, requested = 0;
    for (const p of plan) {
      const s = settings.find((x) => x.id === p.settingId)!;
      if (p.action === 'apply') { s.values = { ...s.values, [p.env]: p.repo }; p.live = p.repo; p.action = 'none'; applied++; }
      if (p.action === 'request') { requests = [{ id: `CR-${2300 + requests.length}`, orgId: 'org_rf', settingId: s.id, env: p.env, before: p.live, after: p.repo, reason: { en: 'From configuration as code', ar: 'من الإعدادات بالشيفرة' }, evidence: { en: 'Plan run on main, commit 4f2a91c', ar: 'خطة على الفرع الرئيسي، الإيداع 4f2a91c' }, state: 'pending', at: now() }, ...requests]; p.action = 'none'; requested++; }
    }
    return { applied, requested, ledger: ledgerId() };
  }, 1200);
}
export async function setUpEnvironment(env: Env) {
  return mutate(() => { const e = environments.find((x) => x.env === env)!; e.state = env === 'production' ? 'pending' : 'ready'; e.at = now(); return e; });
}

export const EXPORT_YAML = `# Auton configuration bundle, Riyadh Finance engagement
# Secrets are never exported. Keys are vault references.
version: 42
environments: [draft, test, production]
runs:
  per_agent_per_day: { draft: 500, test: 300, production: 200 }
  step_timeout: { draft: 90s, test: 60s, production: 60s }
guardrails:
  pii_in_prompts: { draft: mask, test: mask, production: block }
  injection_threshold: { draft: 0.6, test: 0.7, production: 0.8 }
models:
  regions: [kingdom]
  external_providers: false
  provider_key: vault://kv/<customer>/allam
channels:
  alerts: <customer channel>`;
