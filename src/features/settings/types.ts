import type { ChangeState } from '@auton/ui';
import type { Id, ISODate } from '../../api/types';
import type { Bi } from '../../lib/i18n';

/** Every settings page is an area. Change control, FDE rights and policy locks are keyed by area. */
export type AreaId =
  | 'organisation' | 'residency' | 'language' | 'channels' | 'environments' | 'models' | 'routes' | 'quotas' | 'guardrails'
  | 'sync' | 'features' | 'api_keys' | 'tracing' | 'fde_rights' | 'builder_defaults' | 'change_rules';

export type FdeRight = 'direct' | 'approval' | 'never';

/** A value shown in a diff: plain text (numbers, ids) or bilingual words. */
export type Val = string | number | boolean | Bi | null;
export type Values = Record<string, Val>;

export type FieldDef = { key: string; label: Bi; secret?: boolean };

export type ImpactDef = {
  kind: 'people' | 'groups' | 'agents' | 'runs' | 'decisions' | 'connections';
  direction: 'gain' | 'lose' | 'affected' | 'stop' | 'pause';
  count: number;
  severity?: 'none' | 'warning' | 'danger';
  names?: { id: string; name: Bi; context?: Bi }[];
};

export type ChangeOrigin = 'console' | 'repository' | 'import' | 'fde';
export type Environment = 'draft' | 'test' | 'production';

/** One configuration change: the unit of change control (P12, S23). */
export type ChangeRecord = {
  id: Id;
  area: AreaId;
  title: Bi;
  authorId: Id;
  at: ISODate;
  origin: ChangeOrigin;
  environment: Environment | 'all';
  state: ChangeState;
  /** Version this change was made from (S23.7). */
  baseVersion: number;
  /** Version it became when applied. */
  version?: number;
  before: Values;
  after: Values;
  fields: FieldDef[];
  theirs?: Values;
  reason?: Bi;
  impact: ImpactDef[];
  simulation?: Bi;
  /** One line beside the state: "Waiting for Omar Alqahtani". */
  stateNote?: Bi;
  /** Alert for skipped, failed, out of date, closed, drift, conflict. */
  alert?: Bi;
  scheduledFor?: ISODate;
  approverId?: Id;
  decidedById?: Id;
  decidedAt?: ISODate;
  declineReason?: Bi;
  /** Evidence for FDE requests (F10.2). */
  evidence?: { label: Bi; href: string }[];
};

export type PolicyLock = {
  id: Id;
  area: AreaId;
  setting: Bi;
  value: Bi;
  policy: Bi;
  appliesTo: Bi;
  since: ISODate;
};

export type ServiceState = { id: Id; name: Bi; region: Bi; version: number; state: 'in_force' | 'applying' | 'failed'; at: ISODate };

export type SetupStep = { id: string; title: Bi; done: boolean; href: string };

// ---------------- Organisation, residency, language, channels

export type OrgProfile = {
  nameEn: string; nameAr: string; domain: string; domainVerified: boolean; plan: 'pilot' | 'enterprise';
  cardName: string; supportEmail: string;
};

export type ResidencyRegion = 'sa' | 'ae' | 'eu';
export type Residency = {
  region: ResidencyRegion;
  stored: { id: string; detail: Bi }[];
  models: { id: string; detail: Bi }[];
  blocked: { id: string; detail: Bi }[];
  storedTb: number;
};

export type LanguageSettings = {
  defaultLanguage: 'en' | 'ar';
  timeZone: string;
  calendar: 'gregorian' | 'gregorian_hijri';
  weekStart: 'sunday' | 'monday';
  timeFormat: '12h' | '24h';
  cardLanguage: 'person' | 'org';
};

export type Channel = {
  id: 'teams' | 'slack' | 'email';
  name: string;
  status: 'connected' | 'not_connected' | 'failing';
  detail?: Bi;
  connectedAt?: ISODate;
  deliveries7d: number;
  failed7d: number;
};

export type FailedDelivery = {
  id: Id; at: ISODate; personId: Id; item: Bi; channel: 'teams' | 'slack'; reason: Bi; deliveredVia: ('auton' | 'email')[];
};

// ---------------- Environments

export type StageSettings = {
  privateDrafts: boolean;
  draftEffects: 'test_data' | 'no_effects';
  draftScope: string; testScope: string; productionScope: string;
  testToProduction: 'approved_release';
  draftToTest: 'builder' | 'team_admin';
};

export type BlockedPromotion = { agentId: Id; version: string; missing: Bi[]; releaseId: Id };

// ---------------- System settings

export type Provider = {
  id: Id; name: string; service: Bi; region: string; inResidency: boolean; enabled: boolean;
  keyId: string; keyExpires: ISODate; status: 'working' | 'key_rejected' | 'expiring' | 'off';
  models: string[]; routes: number; agents: number;
};

export type Route = {
  id: Id; task: Bi; models: string[]; rateLimit: number; timeoutS: number; held?: number;
};

export type Quota = {
  id: Id; scope: 'organisation' | 'group' | 'agent' | 'person'; targetId?: Id; name: Bi;
  requests: number; tokens: number; runs: number; usedTokens: number; reached?: boolean;
};

export type GuardrailCheck = { id: Id; name: Bi; action: 'block' | 'hold' | 'log'; threshold: number; floor?: number };
export type PiiRule = { id: Id; dataClass: Bi; rule: 'mask' | 'block_external' | 'allow'; lockedBy?: Bi };

export type SyncSetting = { connectorId: Id; schedule: '15m' | '1h' | '6h' | 'daily'; freshness: '1h' | '6h' | '24h'; lastSync: ISODate; behind?: boolean };

export type FeatureFlag = { id: Id; name: Bi; appliesTo: 'org' | 'test' | 'group' | 'off'; groupId?: Id };

export type ApiKey = {
  id: Id; name: string; ownerId: Id; scope: Bi; createdAt: ISODate; endsAt: ISODate; lastUsed?: ISODate;
  status: 'active' | 'expiring' | 'revoked' | 'expired'; prefix: string;
};
export type Webhook = { id: Id; url: string; events: Bi; ownerId: Id; endsAt: ISODate; status: 'working' | 'failing'; failures?: number };

export type TracingSettings = {
  capture: 'all' | 'metadata' | 'errors'; promptCapture: boolean; sampleRate: number; retentionDays: number;
  destination: 'none' | 'splunk' | 'azure_monitor' | 'otel' | 's3_region'; format: 'otlp' | 'jsonl' | 'cef';
};

export type FdeArea = { id: AreaId | 'sso' | 'kill_switch' | 'customer_keys' | 'retention'; name: Bi; right: FdeRight; locked?: boolean };
export type FdeGrant = { personId: Id; endsAt: ISODate; openRequests: number };

// ---------------- Builder defaults

export type MemoryRule = { risk: 'low' | 'medium' | 'high'; mode: 'off' | 'read' | 'read_write'; scopes: ('person' | 'team' | 'agent')[]; retentionDays: number };
export type BuilderDefaults = {
  checks: string[];
  minPassRate: number;
  models: Record<string, string>;
  guardrails: string[];
  memory: MemoryRule[];
  budgetPerRun: number;
  budgetMonthly: number;
  blueprints: Record<string, string>;
};
export type AgentEval = { agentId: Id; passRate: number };

// ---------------- Releases (A10) and platform releases

export type ReleaseState = 'waiting' | 'approval_cancelled' | 'staged' | 'live' | 'declined' | 'rolled_back';
export type AgentRelease = {
  id: Id; agentId: Id; from: string; to: string; requestedById: Id; requestedAt: ISODate; state: ReleaseState;
  passRate: number; tests: { passed: number; failed: number; skipped: number };
  changes: { before: Values; after: Values; fields: FieldDef[] };
  missingInProduction?: Bi[];
  stagedGroupId?: Id; stagedAt?: ISODate;
  remindedAt?: ISODate;
  approvedById?: Id; bundleChangedAt?: ISODate;
  rollbackBlockers?: Bi[];
  runsInProgress: number;
  cost7d: number;
};

export type PlatformRelease = {
  id: Id; version: string; title: Bi; changes: Bi[]; scheduledFor: ISODate;
  state: 'scheduled' | 'early' | 'live' | 'rollback_open' | 'done';
  earlyOptIn: boolean; rollbackUntil?: ISODate; breaking?: Bi;
};
