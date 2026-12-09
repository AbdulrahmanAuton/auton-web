import type { Id, ISODate } from '../../api/types';
import type { Bi } from '../../lib/i18n';

/** FDE engagement domain (F2 to F10). Customer staff outside the shared directory are named with Bi only. */

export type Stage = 'discover' | 'connect' | 'build' | 'evaluate' | 'dry_run' | 'release' | 'handover';
export const STAGES: Stage[] = ['discover', 'connect', 'build', 'evaluate', 'dry_run', 'release', 'handover'];

export type GrantState = 'granted' | 'pending' | 'expired' | 'revoked' | 'declined';

export type Grant = { id: Id; orgId: Id; status: GrantState; endsAt?: ISODate; startsAt?: ISODate; actions: number; scope: Bi; grantedBy?: Bi };

export type Engagement = {
  orgId: Id; stage: Stage; level: 0 | 1 | 2 | 3 | 4; startedAt: ISODate; goLive?: ISODate;
  customerAdmin: Bi; itOwner: Bi; next: Bi; useCases: number; agents: number; alerts: number;
  /** Hours the FDE spent this week; falls as the customer runs alone. */
  hoursWeek: number;
};

/* ------------------------------------------------------------- discover (F2) */

export type Basis = 'measured' | 'estimated' | 'unknown';
export type Figure = { id: Id; label: Bi; value: number | null; unit: 'min' | 'month' | 'sar' | 'percent' | 'hours'; basis: Basis; source?: Bi };
export type DecisionPoint = { id: Id; label: Bi; who: Bi; rule: Bi };
export type Candidate = { id: Id; name: Bi; valueYear: number; hoursMonth: number; risk: 'low' | 'medium' | 'high'; riskWhy: Bi; action: Bi };
export type Note = { id: Id; at: ISODate; by: Bi; text: Bi };
export type UseCase = {
  id: Id; orgId: Id; name: Bi; team: Bi; status: 'mapping' | 'ready' | 'building';
  flow: Bi; summary: Bi; systems: string[]; decisions: DecisionPoint[]; baseline: Figure[];
  candidates: Candidate[]; notes: Note[]; updatedAt: ISODate; updatedBy: Bi;
};

/* ------------------------------------------------------------- build (F3) */

export type Gap = { id: Id; kind: 'tool' | 'connector' | 'model'; name: string; status: 'not_approved' | 'requested' | 'replaced'; replacement?: string; requestedAt?: ISODate };
export type ApprovalRule = { id: Id; action: Bi; level: 'none' | 'one' | 'two'; policyMin: 'none' | 'one' | 'two'; policy: Bi };
export type BuildStep = { id: Id; name: Bi; model: string; trigger: 'manual' | 'schedule' | 'event' | 'api' | 'agent'; triggerDetail: Bi };
export type FdeAgent = {
  id: Id; orgId: Id; name: Bi; purpose: Bi; version: string; status: 'draft' | 'testing' | 'published';
  from: { kind: 'blueprint' | 'scratch'; blueprintId?: Id; name?: Bi };
  ownerId?: Id; reviewerId?: Id; deputyId?: Id;
  steps: BuildStep[]; tools: string[]; knowledge: Bi[]; approvals: ApprovalRule[]; gaps: Gap[];
  /** F3.6: someone else saved the draft since the FDE opened it. */
  concurrent?: { by: Bi; at: ISODate; before: Record<string, string>; theirs: Record<string, string>; yours: Record<string, string> };
  updatedAt: ISODate;
};

/* ------------------------------------------------------------- connect (F4) */

export type CheckState = 'done' | 'current' | 'upcoming' | 'error' | 'blocked';
export type ConnHealth = 'healthy' | 'syncing' | 'behind' | 'failing' | 'expired' | 'setup';
export type Unmatched = { id: Id; source: string; kind: 'user' | 'group'; items: number; suggestion?: Bi; matched?: boolean };
export type FdeConnector = {
  id: Id; orgId: Id; name: string; system: Bi; privateNetwork: boolean; itOwner: Bi; health: ConnHealth;
  relay?: { host: string; status: 'connected' | 'preflight_failed' | 'not_installed'; checks: { id: Id; label: Bi; ok: boolean | null; detail?: Bi }[] };
  steps: { id: Id; label: Bi; state: CheckState; who: 'fde' | 'it'; detail?: Bi }[];
  permSync: boolean; freshnessMin: number; lastSync?: ISODate;
  firstSync?: { done: number; failed: number; total: number; etaMin: number; failures: { item: string; reason: Bi }[] };
  unmatched: Unmatched[];
  credentialExpires?: ISODate;
  alert?: Bi;
};

/* ------------------------------------------------------------- evaluate (F5) */

export type EvalCase = { id: Id; lang: 'en' | 'ar'; input: Bi; expected: Bi; got?: Bi; result: 'pass' | 'fail' | 'not_run'; reason?: Bi; expert: Bi; agreed: boolean };
export type Metric = { key: string; label: Bi; score: number; threshold: number };
export type EvalRun = {
  id: Id; at: ISODate; by: Bi; cost: number; budget: number; total: number; passed: number; failed: number; notRun: number;
  notRunReason?: Bi; metrics: Metric[]; agentVersion: string; setVersion: number; model: string;
};
export type EvalSet = {
  id: Id; orgId: Id; agentId: Id; name: Bi; version: number; experts: Bi[]; cases: EvalCase[];
  runs: EvalRun[]; staleBecause?: Bi; estimate: number; budget: number;
};

/* ------------------------------------------------------------- dry run (F6) */

export type Packet = {
  id: Id; title: Bi; reviewer: Bi; status: 'unreviewed' | 'correct' | 'wrong'; proposal: Bi; peopleDid: Bi; match: boolean;
  amount?: number; confidence: number; sentAt: ISODate; remindedAt?: ISODate;
};
export type BlockedStep = { id: Id; at: ISODate; tool: string; action: Bi; packetId: Id; inputs: Record<string, unknown> };
export type DryRun = {
  id: Id; orgId: Id; agentId: Id; agentVersion: string; startedAt: ISODate; endsAt: ISODate; status: 'running' | 'finished';
  source: Bi; cost: number; packets: Packet[]; blocked: BlockedStep[];
};

/* ------------------------------------------------------------- release (F7) */

export type ReleaseStatus = 'draft' | 'pending' | 'approved' | 'voided' | 'live' | 'refused' | 'rolled_back' | 'emergency';
export type Release = {
  id: Id; orgId: Id; agentId: Id; version: string; base: string; live: string; status: ReleaseStatus;
  bundle: Record<string, string>; previous: Record<string, string>; evalRunId?: Id; evalPassed?: string;
  requestedAt?: ISODate; approver: Bi; approval?: { by: Bi; at: ISODate; note?: Bi };
  voidedBecause?: Bi; refusedBecause?: Bi; feedback?: Bi;
  rollbackChecks: { id: Id; label: Bi; ok: boolean; detail?: Bi }[];
  emergency?: { at: ISODate; reason: Bi; confirmedAt?: ISODate };
};

/* ------------------------------------------------------------- handover (F8) */

export type Level = { level: 0 | 1 | 2 | 3 | 4; name: Bi; gate: Bi; items: { id: Id; label: Bi; done: boolean; by?: Bi }[] };
export type Transfer = { agentId: Id; to?: Id; status: 'not_started' | 'pending' | 'accepted' | 'declined'; reason?: Bi; at?: ISODate };
export type OpenItem = { id: Id; kind: 'draft' | 'change' | 'scope' | 'schedule' | 'agent'; title: Bi; status: 'open' | 'handed' | 'closed'; to?: Id; at: ISODate };
export type Runbook = { sections: { id: Id; title: Bi; done: boolean }[]; sharedWith?: Bi; sharedAt?: ISODate; updatedAt: ISODate };

/* ------------------------------------------------------------- reuse (F9) */

export type AssetKind = 'blueprint' | 'skill' | 'connector';
export type Asset = {
  id: Id; kind: AssetKind; name: Bi; summary: Bi; version: string; from: Bi; uses: number; status: 'published' | 'withdrawn';
  updatedAt: ISODate; needs: string[]; withdrawnBecause?: Bi; mine: boolean;
};
export type Finding = { id: Id; field: string; sample: string; kind: 'name' | 'iban' | 'email' | 'vendor' | 'amount'; removed: boolean };
export type Candidate9 = {
  id: Id; orgId: Id; kind: AssetKind; name: Bi; fromAgentId: Id; findings: Finding[];
  approval: 'not_requested' | 'pending' | 'approved' | 'declined'; declinedBecause?: Bi; similar: Id[]; publishedAs?: Id;
};

/* ------------------------------------------------------------- settings (F10) */

export type Env = 'draft' | 'test' | 'production';
export type Right = 'direct' | 'approval' | 'never';
export type Setting = {
  id: Id; group: Bi; name: Bi; security: boolean; right: Right; values: Record<Env, string>;
  /** Value order for security settings, tightest first, so a change can be read as tighten or loosen. */
  scale?: string[]; options?: string[]; unit?: Bi;
};
export type RequestState = 'pending' | 'applied' | 'declined' | 'out_of_date' | 'conflict' | 'withdrawn' | 'revised';
export type ChangeRequest = {
  id: Id; orgId: Id; settingId: Id; env: Env; before: string; after: string; reason: Bi; evidence: Bi;
  state: RequestState; at: ISODate; decidedBy?: Bi; decidedAt?: ISODate; declinedBecause?: Bi; liveNow?: string; revisionOf?: Id;
};
export type OwnChange = { id: Id; settingId: Id; env: Env; before: string; after: string; at: ISODate; kind: 'direct' | 'tightened'; rolledBack?: boolean };
export type PlanLine = { settingId: Id; env: Env; live: string; repo: string; last?: string; action: 'apply' | 'request' | 'blocked' | 'drift' | 'none' };
export type Environment = { env: Env; state: 'ready' | 'pending' | 'not_set'; approvedBy?: Bi; at?: ISODate; scope: Bi };
