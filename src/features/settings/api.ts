import { ApiError, forcedState, mock, mutate, newId } from '../../api/mock';
import { PEOPLE } from '../../api/fixtures/people';
import type { Bi } from '../../lib/i18n';
import * as F from './fixtures';
import type {
  AgentRelease, AreaId, ChangeOrigin, ChangeRecord, Environment, FdeRight, FieldDef, ImpactDef, PlatformRelease, SetupStep, Values,
} from './types';

/** Settings data: typed functions over an in-memory store that stands in for the configuration API (S23.5). */

const clone = <T,>(v: T): T => structuredClone(v);
const now = () => new Date().toISOString();

export type StoreKey = 'profile' | 'residency' | 'language' | 'channels' | 'stages' | 'providers' | 'routes' | 'quotas' | 'guardrails' | 'pii'
  | 'sync' | 'lanes' | 'features' | 'keys' | 'webhooks' | 'tracing' | 'fde' | 'builder' | 'models' | 'rules' | 'perEnvironment';

const db = {
  version: F.CONFIG_VERSION,
  profile: clone(F.PROFILE),
  residency: clone(F.RESIDENCY),
  language: clone(F.LANGUAGE),
  channels: clone(F.CHANNELS),
  failed: clone(F.FAILED_DELIVERIES),
  stages: clone(F.STAGES),
  providers: clone(F.PROVIDERS),
  routes: clone(F.ROUTES),
  quotas: clone(F.QUOTAS),
  guardrails: clone(F.GUARDRAILS),
  pii: clone(F.PII_RULES),
  sync: clone(F.SYNC),
  lanes: clone(F.SYNC_LANES),
  features: clone(F.FEATURES),
  keys: clone(F.API_KEYS),
  webhooks: clone(F.WEBHOOKS),
  tracing: clone(F.TRACING),
  fde: clone(F.FDE_AREAS),
  builder: clone(F.BUILDER_DEFAULTS),
  changes: clone(F.CHANGES),
  rules: clone(F.CHANGE_RULES),
  services: clone(F.SERVICES),
  releases: clone(F.RELEASES),
  platform: clone(F.PLATFORM_RELEASES),
  perEnvironment: ['routes.timeout', 'channels.teams_channel', 'sync.schedule', 'environments.testScope'] as string[],
  slackAttempts: 0,
  /** Value each applied version replaced, so a rollback restores real values (P12.3). */
  history: [] as { version: number; key: StoreKey; prev: unknown }[],
  /** P12.9 demo: Omar changed quotas after the page opened. Cleared once seen. */
  conflicts: { quotas: { byId: 'p_omar', at: new Date(Date.now() - 18 * 60e3).toISOString(), theirs: { tokens: '320,000,000', runs: '40,000' } as Values } } as Partial<Record<AreaId, { byId: string; at: string; theirs: Values }>>,
  /** Values waiting in requests and schedules, applied when approved or due. */
  staged: {} as Record<string, { key: StoreKey; value: unknown }>,
};


const read = <K extends keyof typeof db>(k: K) => () => clone(db[k]);

// ---------------------------------------------------------------- reads

export const getVersion = () => mock(() => ({ version: db.version, services: clone(db.services) }));
export const getProfile = () => mock(() => ({ profile: clone(db.profile), residency: clone(db.residency), version: db.version }));
export const getLanguage = () => mock(() => ({ language: clone(db.language), version: db.version }));
export const getChannels = () => mock(() => ({ channels: clone(db.channels), failed: clone(db.failed), version: db.version }), { empty: { channels: [], failed: [], version: db.version } });
export const getStages = () => mock(() => ({ stages: clone(db.stages), scopes: F.SCOPES, blocked: F.BLOCKED_PROMOTIONS, version: db.version }));
export const getModels = () => mock(() => ({ providers: clone(db.providers), routes: clone(db.routes), version: db.version }), { empty: { providers: [], routes: [], version: db.version } });
export const getQuotas = () => mock(() => ({ quotas: clone(db.quotas), baseline: F.QUOTA_BASELINE, version: db.version }));
export const getGuardrails = () => mock(() => ({ checks: clone(db.guardrails), pii: clone(db.pii), version: db.version }));
export const getSync = () => mock(() => ({ sync: clone(db.sync), lanes: clone(db.lanes), version: db.version }));
export const getFeatures = () => mock(read('features'));
export const getKeys = () => mock(() => ({ keys: clone(db.keys), webhooks: clone(db.webhooks) }), { empty: { keys: [], webhooks: [] } });
export const getTracing = () => mock(() => ({ tracing: clone(db.tracing), floor: F.RETENTION_FLOOR, version: db.version }));
export const getFde = () => mock(() => ({ areas: clone(db.fde), grants: F.FDE_GRANTS, version: db.version }));
export const getBuilder = () => mock(() => ({ defaults: clone(db.builder), evals: F.AGENT_EVALS, blueprints: F.BLUEPRINTS, version: db.version }));
export const getRules = () => mock(() => ({ rules: clone(db.rules), version: db.version }));
export const getLocks = () => mock(() => F.POLICY_LOCKS);
export const getPerEnvironment = () => mock(() => clone(db.perEnvironment));

export const listChanges = () => mock(() => clone(db.changes), { empty: [] });
export const getChange = (id: string) => mock(() => {
  const c = db.changes.find((x) => x.id === id);
  if (!c) throw new ApiError('not_found');
  return clone(c);
});

export function getEnforcement() {
  return mock(() => ({
    version: db.version,
    services: clone(db.services),
    locks: F.POLICY_LOCKS,
    tenancy: F.TENANCY,
    lastFailed: db.changes.find((c) => c.state === 'failed') ?? null,
    refused30d: { residency: 2, quota: 3, older: 1, secrets: 0, floor: 1 },
  }));
}

/** A11.5: what remains before agents can run. A new organisation (first_use) shows the list. */
export function getSetup() {
  return mock((): SetupStep[] => {
    const fresh = forcedState() === 'first_use';
    const admins = PEOPLE.filter((p) => p.roles.includes('admin') && p.status === 'active').length;
    return [
      { id: 'sso', title: { en: 'Test single sign-on', ar: 'اختبار الدخول الموحّد' }, done: true, href: '/admin/sso' },
      { id: 'admin', title: { en: 'Add a second admin', ar: 'إضافة مسؤول ثانٍ' }, done: !fresh && admins > 1, href: '/admin/people' },
      { id: 'scope', title: { en: 'Set a baseline scope', ar: 'تحديد صلاحية أساسية' }, done: !fresh, href: '/access/scopes' },
      { id: 'provider', title: { en: 'Connect a model provider', ar: 'ربط مزوّد نماذج' }, done: !fresh && db.providers.some((p) => p.enabled), href: '/settings/models' },
      { id: 'channel', title: { en: 'Connect a notification channel', ar: 'ربط قناة إشعارات' }, done: db.channels.some((c) => c.status === 'connected') && !fresh, href: '/settings/channels' },
    ];
  });
}

// ---------------------------------------------------------------- change control

export type SubmitInput = {
  area: AreaId;
  key: StoreKey;
  value: unknown;
  title: Bi;
  before: Values;
  after: Values;
  fields: FieldDef[];
  impact: ImpactDef[];
  simulation?: Bi;
  baseVersion: number;
  authorId: string;
  origin?: ChangeOrigin;
  environment?: Environment | 'all';
  mode: 'apply' | 'request' | 'schedule';
  at?: string;
  approverId?: string;
  reason?: string;
  /** Reapply after a conflict was shown. */
  force?: boolean;
};

export type SubmitResult =
  | { kind: 'applied'; change: ChangeRecord }
  | { kind: 'failed'; change: ChangeRecord }
  | { kind: 'requested'; change: ChangeRecord }
  | { kind: 'scheduled'; change: ChangeRecord }
  | { kind: 'conflict'; byId: string; at: string; theirs: Values }
  | { kind: 'refused'; message: Bi };

export function submitChange(input: SubmitInput) {
  return mutate((): SubmitResult => {
    const conflict = db.conflicts[input.area];
    if (conflict && !input.force) return { kind: 'conflict', ...conflict };
    if (conflict && input.force) delete db.conflicts[input.area];
    if (!input.force && input.baseVersion < db.version) {
      return { kind: 'refused', message: { en: `Settings moved to version ${db.version} after you opened this page. Reload to see what changed.`, ar: `انتقلت الإعدادات إلى الإصدار ${db.version} بعد فتحك الصفحة. أعد التحميل لترى ما تغيّر.` } };
    }
    const base: ChangeRecord = {
      id: `CH-${3130 + db.changes.length}`, area: input.area, title: input.title, authorId: input.authorId, at: now(),
      origin: input.origin ?? 'console', environment: input.environment ?? 'all', state: 'applied', baseVersion: db.version,
      before: input.before, after: input.after, fields: input.fields, impact: input.impact, simulation: input.simulation,
      reason: input.reason ? { en: input.reason, ar: input.reason } : undefined, approverId: input.approverId,
    };
    if (input.mode === 'request') {
      const c: ChangeRecord = { ...base, state: 'pending-approval', stateNote: input.origin === 'fde' ? { en: 'Waiting for customer admin', ar: 'بانتظار مسؤول العميل' } : { en: 'Waiting for a second admin', ar: 'بانتظار مسؤول ثانٍ' } };
      db.changes.unshift(c);
      db.staged[c.id] = { key: input.key, value: input.value };
      return { kind: 'requested', change: clone(c) };
    }
    if (input.mode === 'schedule') {
      const c: ChangeRecord = { ...base, state: 'scheduled', scheduledFor: input.at, stateNote: { en: `Scheduled for ${input.at ?? ''} Riyadh time`, ar: `مجدول في ${input.at ?? ''} بتوقيت الرياض` } };
      db.changes.unshift(c);
      db.staged[c.id] = { key: input.key, value: input.value };
      return { kind: 'scheduled', change: clone(c) };
    }
    // P12.10: all services or none. Splunk is unreachable from Gateway Jeddah in this demo.
    if (input.area === 'tracing' && (input.value as { destination?: string })?.destination === 'splunk') {
      const c: ChangeRecord = { ...base, state: 'failed', alert: { en: `Not applied. Gateway Jeddah could not reach Splunk, so every service was restored to version ${db.version}.`, ar: `لم يُطبق. تعذّر على بوابة جدة الوصول إلى Splunk، فأُعيدت كل الخدمات إلى الإصدار ${db.version}.` } };
      db.changes.unshift(c);
      return { kind: 'failed', change: clone(c) };
    }
    const c = applyNow(base, input.key, input.value);
    return { kind: 'applied', change: clone(c) };
  }, 600);
}

/** Some pages save more than one list at once. */
function getKey(key: StoreKey): unknown {
  if (key === 'models') return { providers: db.providers, routes: db.routes };
  if (key === 'guardrails') return { checks: db.guardrails, pii: db.pii };
  if (key === 'sync') return { sync: db.sync, lanes: db.lanes };
  return (db as unknown as Record<string, unknown>)[key];
}
function setKey(key: StoreKey, value: unknown) {
  const v = clone(value) as Record<string, never>;
  if (key === 'models') { db.providers = v.providers; db.routes = v.routes; return; }
  if (key === 'guardrails') { db.guardrails = v.checks; db.pii = v.pii; return; }
  if (key === 'sync') { db.sync = v.sync; db.lanes = v.lanes; return; }
  (db as unknown as Record<string, unknown>)[key] = v;
}

function applyNow(c: ChangeRecord, key: StoreKey, value: unknown) {
  db.history.push({ version: db.version + 1, key, prev: clone(getKey(key)) });
  setKey(key, value);
  db.version += 1;
  c.version = db.version;
  c.state = 'applied';
  db.services = db.services.map((s) => ({ ...s, version: db.version, state: 'in_force', at: now() }));
  if (!db.changes.includes(c)) db.changes.unshift(c);
  return c;
}

export function approveChange(id: string, approverId: string) {
  return mutate(() => {
    const c = db.changes.find((x) => x.id === id);
    if (!c) throw new ApiError('not_found');
    if (c.authorId === approverId) throw new ApiError('denied', 'own change');
    if (c.state !== 'pending-approval') throw new ApiError('conflict');
    const staged = db.staged[id];
    c.decidedById = approverId; c.decidedAt = now(); c.stateNote = undefined;
    if (staged) applyNow(c, staged.key, staged.value);
    else { db.version += 1; c.version = db.version; c.state = 'applied'; }
    return clone(c);
  });
}

export function declineChange(id: string, approverId: string, reason: string) {
  return mutate(() => {
    const c = db.changes.find((x) => x.id === id);
    if (!c) throw new ApiError('not_found');
    c.state = 'declined'; c.decidedById = approverId; c.decidedAt = now(); c.declineReason = { en: reason, ar: reason }; c.stateNote = undefined;
    return clone(c);
  });
}

export function withdrawChange(id: string) {
  return mutate(() => {
    const c = db.changes.find((x) => x.id === id);
    if (c) { c.state = 'closed'; c.alert = { en: 'Withdrawn by the author.', ar: 'سحبه صاحبه.' }; c.stateNote = undefined; }
    return c ? clone(c) : null;
  });
}

export function cancelSchedule(id: string) {
  return mutate(() => {
    const c = db.changes.find((x) => x.id === id);
    if (c) { c.state = 'closed'; c.alert = { en: 'Schedule cancelled.', ar: 'أُلغيت الجدولة.' }; c.stateNote = undefined; }
    return c ? clone(c) : null;
  });
}

/** Keep live or keep code for a drift (P12.8). */
export function resolveDrift(id: string, keep: 'live' | 'code', byId: string) {
  return mutate(() => {
    const c = db.changes.find((x) => x.id === id);
    if (!c) throw new ApiError('not_found');
    c.decidedById = byId; c.decidedAt = now(); c.alert = undefined;
    if (keep === 'code') { db.version += 1; c.version = db.version; c.state = 'applied'; }
    else { c.state = 'closed'; c.stateNote = { en: 'Kept live settings. Repository asked to update.', ar: 'أُبقيت الإعدادات الحية، وطُلب تحديث المستودع.' }; }
    return clone(c);
  });
}

/** P12.3: a rollback is a new version, history stays. */
export function rollBackTo(version: number, authorId: string) {
  return mutate(() => {
    const target = db.changes.find((c) => c.version === version + 1) ?? db.changes.find((c) => c.version === version);
    for (const h of [...db.history].filter((x) => x.version > version).sort((a, b) => b.version - a.version)) setKey(h.key, h.prev);
    db.history = db.history.filter((x) => x.version <= version);
    db.version += 1;
    const c: ChangeRecord = {
      id: `CH-${3130 + db.changes.length}`, area: target?.area ?? 'organisation', title: { en: `Roll back to version ${version}`, ar: `الرجوع إلى الإصدار ${version}` },
      authorId, at: now(), origin: 'console', environment: 'all', state: 'applied', baseVersion: db.version - 1, version: db.version,
      before: target?.after ?? {}, after: target?.before ?? {}, fields: target?.fields ?? [], impact: target?.impact ?? [],
    };
    db.changes.unshift(c);
    db.services = db.services.map((s) => ({ ...s, version: db.version, at: now() }));
    return clone(c);
  });
}

/** S23.6: one action back to the last configuration that applied everywhere. */
export function restoreLastWorking(authorId: string) {
  return mutate(() => {
    const failed = db.changes.find((c) => c.state === 'failed');
    if (failed) { failed.state = 'rolled-back'; failed.alert = undefined; failed.stateNote = { en: `Version ${db.version} restored`, ar: `استُعيد الإصدار ${db.version}` }; failed.decidedById = authorId; }
    db.services = db.services.map((s) => ({ ...s, state: 'in_force', at: now() }));
    return db.version;
  });
}

export function saveRules(rules: typeof db.rules) {
  return mutate(() => { db.rules = clone(rules); return clone(db.rules); });
}

export function savePerEnvironment(keys: string[]) {
  return mutate(() => { db.perEnvironment = [...keys]; return keys; });
}

/** FDE right for an area (P11.10, D31 default: test direct, production by request). */
export function fdeRightFor(area: AreaId): FdeRight {
  const a = db.fde.find((x) => x.id === area || (area === 'routes' && x.id === 'models') || (area === 'organisation' && x.id === 'residency') || (area === 'language' && x.id === 'channels'));
  return a?.right ?? 'never';
}
export const needsSecondAdmin = (area: AreaId) => db.rules.secondApproval.includes(area);
export const deputyId = () => db.rules.singleAdminDeputyId;

// ---------------------------------------------------------------- channels

export function testChannel(id: 'slack' | 'teams' | 'email', workspace: string) {
  return mutate(() => {
    if (id === 'slack') {
      db.slackAttempts += 1;
      if (db.slackAttempts === 1 || !/\.slack\.com$/.test(workspace.trim())) {
        throw new ApiError('error', 'slack');
      }
      const ch = db.channels.find((c) => c.id === 'slack')!;
      ch.status = 'connected'; ch.connectedAt = now(); ch.detail = { en: `Workspace ${workspace.trim()}`, ar: `مساحة العمل ${workspace.trim()}` };
    }
    return clone(db.channels);
  }, 900);
}

export function disconnectChannel(id: string) {
  return mutate(() => {
    const ch = db.channels.find((c) => c.id === id);
    if (ch) { ch.status = 'not_connected'; ch.detail = undefined; }
    return clone(db.channels);
  });
}

// ---------------------------------------------------------------- keys

export function createKey(input: { name: string; ownerId: string; scope: Bi; endsAt: string }) {
  return mutate(() => {
    const prefix = `atn_live_${Math.random().toString(16).slice(2, 6)}`;
    const k = { id: newId('key'), name: input.name, ownerId: input.ownerId, scope: input.scope, createdAt: now(), endsAt: input.endsAt, status: 'active' as const, prefix };
    db.keys.unshift(k);
    return { key: clone(k), secret: `${prefix}_${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 14)}` };
  });
}
export function rotateKey(id: string) {
  return mutate(() => {
    const k = db.keys.find((x) => x.id === id);
    if (!k) throw new ApiError('not_found');
    k.prefix = `atn_live_${Math.random().toString(16).slice(2, 6)}`;
    k.endsAt = new Date(Date.now() + 90 * 864e5).toISOString(); k.status = 'active';
    return { key: clone(k), secret: `${k.prefix}_${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 14)}` };
  });
}
export function revokeKey(id: string) {
  return mutate(() => { const k = db.keys.find((x) => x.id === id); if (k) k.status = 'revoked'; return clone(db.keys); });
}

// ---------------------------------------------------------------- releases (A10)

export const listReleases = () => mock(() => clone(db.releases), { empty: [] });
export const getRelease = (id: string) => mock(() => {
  const r = db.releases.find((x) => x.id === id);
  if (!r) throw new ApiError('not_found');
  return clone(r);
});

export function approveRelease(id: string, byId: string, groupId?: string) {
  return mutate((): AgentRelease => {
    const r = db.releases.find((x) => x.id === id)!;
    r.approvedById = byId;
    if (groupId) { r.state = 'staged'; r.stagedGroupId = groupId; r.stagedAt = now(); } else r.state = 'live';
    return clone(r);
  });
}
export function releaseToEveryone(id: string) {
  return mutate(() => { const r = db.releases.find((x) => x.id === id)!; r.state = 'live'; r.stagedGroupId = undefined; return clone(r); });
}
export function declineRelease(id: string) {
  return mutate(() => { const r = db.releases.find((x) => x.id === id)!; r.state = 'declined'; return clone(r); });
}
export function rollbackRelease(id: string, _runs: 'finish' | 'stop') {
  return mutate(() => {
    const r = db.releases.find((x) => x.id === id)!;
    if (r.rollbackBlockers?.length) throw new ApiError('conflict', 'blocked');
    r.state = 'rolled_back';
    return clone(r);
  });
}

export const listPlatformReleases = () => mock(() => clone(db.platform));
export function setEarlyAccess(id: string, on: boolean) {
  return mutate((): PlatformRelease => {
    const r = db.platform.find((x) => x.id === id)!;
    r.earlyOptIn = on;
    return clone(r);
  });
}
export function rollbackPlatform(id: string) {
  return mutate(() => { const r = db.platform.find((x) => x.id === id)!; r.state = 'done'; r.rollbackUntil = undefined; r.title = { en: `${r.title.en} (rolled back)`, ar: `${r.title.ar} (تم التراجع)` }; return clone(r); });
}
