import type { Bi } from '../../lib/i18n';
import type { Id, ISODate } from '../../api/types';

/** Operations area: connections, knowledge, tools, models, spend, ledger, incidents, gateway and limits. */

/** Text a person typed: bilingual in fixtures, as typed when entered in the console. */
export type Text = string | Bi;

// ---------- A5 connections and knowledge ----------
export type ConnHealth = 'healthy' | 'behind' | 'degraded' | 'failing' | 'disconnected';
export type PermSync = 'in_sync' | 'failing' | 'stopped';

export type Connection = {
  id: Id; name: string; system: Bi; ownerId: Id;
  health: ConnHealth;
  lastSync: ISODate | null;
  /** Freshness target in minutes. */
  freshnessMin: number;
  perm: { status: PermSync; lastOk: ISODate; failingSince?: ISODate };
  /** Minutes of failed permission sync before the source stops being used (A5.6, D39 stand-in). */
  holdAfterMin: number;
  credential: { kind: 'oauth' | 'key' | 'certificate'; expiresAt: ISODate; rotatedAt: ISODate };
  scopesUsed: string[]; scopesGranted: string[];
  agentIds: Id[];
  errors: { at: ISODate; message: Bi }[];
  calls24h: number;
};

export type LibraryState = 'synced' | 'syncing' | 'behind' | 'failed' | 'perm_failed' | 'quarantined';
export type Library = {
  id: Id; name: Bi; connectionId: Id; ownerId: Id | null;
  /** Hours. null means not set. */
  freshnessH: number | null;
  lastSync: ISODate | null;
  docs: number; failedDocs: number;
  state: LibraryState;
  permMirrored: boolean;
  agentIds: Id[];
};

export type DocState = 'available' | 'quarantined' | 'failed';
export type LibDoc = {
  id: Id; libraryId: Id; title: Bi; path: string; updated: ISODate; state: DocState;
  runs: number; decisions: number; quarantinedBy?: Id; quarantinedAt?: ISODate; reason?: Text;
};

// ---------- A6 tools and models ----------
export type ToolState = 'approved' | 'pending' | 'blocked';
export type Tool = {
  id: Id; name: string; server: string; purpose: Bi;
  ownerId: Id | null; pinned: string | null; latest: string;
  access: 'read' | 'write';
  state: ToolState; health: 'ok' | 'failing';
  agentIds: Id[]; calls7d: number;
};

export type Residency = 'in_country' | 'gcc' | 'outside';
export type Model = {
  id: Id; name: string; provider: string; region: string; regionName: Bi; residency: Residency;
  allowed: boolean; builderDefault: boolean; onlyRouteFor: string[];
  costIn: number; costOut: number; health: 'ok' | 'degraded' | 'down';
  agentIds: Id[]; runs7d: number;
};
export type ModelChange = {
  id: Id; modelId: Id; change: Bi; at: ISODate;
  tests: { passed: number; failed: number; total: number }; agents: number;
  state: 'scheduled' | 'testing' | 'blocked';
};

// ---------- A7 spend ----------
export type BudgetScope = 'team' | 'agent' | 'owner';
export type BudgetState = 'within' | 'alert' | 'stopped';
export type Budget = {
  id: Id; scope: BudgetScope; refId: Id; amount: number; spent: number;
  alertPct: number; limit: 'stop' | 'alert';
  pausedRuns: number;
  increase?: { amount: number; by: Id; reason: Text; until: ISODate; state: 'active' | 'pending' };
  trend: number[];
};
export type CostRow = { id: Id; kind: 'agent' | 'team'; refId: Id; spend: number; verified: number; prev: number };
export type ModelSpend = { modelId: Id; spend: number; share: number };

// ---------- A8 / S5 ledger ----------
export type EntryType = 'run' | 'decision' | 'release' | 'policy' | 'access' | 'setting' | 'export' | 'search' | 'incident' | 'gap';
export type LedgerRow = {
  id: string; at: ISODate; type: EntryType;
  actor?: { id: Id; kind: 'person' | 'agent' | 'system' };
  /** Person an agent acted for. */
  forId?: Id;
  sentence: Bi;
  reason?: Text;
  object?: { label: Bi; href: string };
  hash: string; prev: string;
  links?: string[];
  diff?: { before: Record<string, unknown>; after: Record<string, unknown> };
  gap?: { from: ISODate; to: ISODate; foundAt: ISODate };
};
export type ExportJob = {
  id: Id; by: Id; at: ISODate; purpose: 'pdpl' | 'nca' | 'internal'; format: 'pdf' | 'jsonl';
  entries: number; done: number; state: 'building' | 'ready' | 'expired' | 'failed'; expiresAt?: ISODate; leftOut: number;
};
export type RetentionClass = { id: Id; name: Bi; years: number; legalMin: number; records: number };
export type LegalHold = { id: Id; name: Bi; scope: Bi; by: Id; since: ISODate; reason: Text; records: number };
export type Integrity = { checkedAt: ISODate; ok: boolean; breakAt?: string; lastRestoreTest: ISODate; gaps: number };

// ---------- A9 incidents ----------
export type SignalType = 'blocked' | 'denial' | 'guardrail' | 'failed' | 'degraded' | 'revoke';
export type Severity = 'high' | 'medium' | 'low';
export type Signal = {
  id: Id; at: ISODate; type: SignalType; agentId: Id; step: Bi; reason: Bi; severity: Severity;
  runId: string; incidentId?: Id; reviewed?: boolean;
  /** High severity not yet opened: next admin alerted at. */
  escalateAt?: ISODate; escalateTo?: Id;
};
export type IncidentState = 'open' | 'monitoring' | 'closed';
export type Incident = {
  id: Id; title: Bi; severity: Severity; state: IncidentState;
  ownerId: Id; openedBy: Id; openedAt: ISODate;
  signalIds: Id[]; agentIds: Id[];
  runsHeld: number; decisionsHeld: number;
  notified: { id: Id; at: ISODate; seen?: ISODate }[];
  outcome?: string; closedAt?: ISODate; closedBy?: Id; releasedAgents?: Id[];
  review?: { cause: Text; change: Text; followUp: Text; at: ISODate; by: Id };
  log: { at: ISODate; by: Id; text: Bi }[];
};
export type StopMode = 'stop' | 'quarantine';
export type StoppedAgent = {
  agentId: Id; by: Id; at: ISODate; reason: Text; mode: StopMode; runsHeld: number; decisionsHeld: number; incidentId?: Id;
  resume?: { approverId: Id; state: 'pending' | 'declined'; reason?: Text };
};
export type GatewayNode = { id: Id; name: string; city: Bi; confirmed: boolean; at?: ISODate };
export type OrgStop = { active: boolean; by?: Id; at?: ISODate; reason?: Text; gateways: GatewayNode[] };

// ---------- S2 / S11 / S17 gateway, health, limits ----------
export type CallResult = 'blocked' | 'held' | 'retried' | 'rerouted' | 'refused' | 'stored_ref';
export type GatewayCall = {
  id: string; at: ISODate; agentId: Id; target: string; kind: 'model' | 'tool' | 'agent';
  reason: Bi; result: CallResult; runId: string;
};
export type Route = { id: Id; name: Bi; residency: Residency; chain: { modelId: Id; state: 'ok' | 'degraded' | 'down' }[] };
export type Dependency = {
  id: Id; name: string; kind: 'model' | 'connector' | 'directory' | 'idp' | 'tracing' | 'ledger' | 'policy' | 'keys';
  state: 'ok' | 'degraded' | 'down'; since?: ISODate; agents: number; runs: number; note?: Bi;
};
export type RunLimit = { id: 'depth' | 'branches' | 'steps' | 'rounds' | 'time' | 'budget'; value: number; hits7d: number };
export type LoopStop = {
  id: Id; at: ISODate; runId: string; agentIds: Id[]; kind: 'handoff' | 'repeat' | 'limit' | 'breaker';
  detail: Bi; ownerId: Id; notified: boolean; limit?: RunLimit['id'];
};
export type PublishReject = { id: Id; at: ISODate; agentId: Id; reason: Bi; by: Id };
