import type { Id, ISODate, RiskLevel } from '../../api/types';
import type { Bi } from '../../lib/i18n';

/** Work area: the business user's console. Decisions (M2, M3), asks (M5), runs (M6), owned agents (M7),
 *  history (M8), notifications (M9), cover and passing (M4). Shapes follow the backend contract. */

export type Channel = 'auton' | 'email' | 'teams' | 'slack';

export type DecisionStatus =
  | 'waiting' | 'decided' | 'withdrawn' | 'expired' | 'held' | 'escalated' | 'blocked' | 'stale' | 'failed' | 'asked';

export type EvidenceItem = {
  id: string;
  source: Bi;
  passage?: Bi;
  syncedAt?: ISODate;
  /** Past the source's freshness target (S7.3). */
  stale?: boolean;
  status?: 'ok' | 'failed' | 'no-access' | 'deleted';
  /** Masked personal data in the passage (S8.2). */
  masked?: boolean;
};

export type EditableField = { key: string; label: Bi; kind: 'money' | 'text' | 'date'; value: number | string };

export type ApprovalStep = { personId: Id; state: 'approved' | 'waiting' | 'you' };

export type Decision = {
  id: Id;
  /** The approver whose inbox holds it. */
  approverId: Id;
  /** Who asked for the work (separation of duties, M3.7). */
  requesterId?: Id;
  agentId: Id;
  /** Deduplication key: same run and same action shows once (M2.8). */
  runId: string;
  actionKey: string;
  title: Bi;
  summary?: Bi;
  risk: RiskLevel;
  dueAt: ISODate;
  receivedAt: ISODate;
  unread?: boolean;
  impact?: number;
  cost: number;
  deputyFor?: Id;
  status: DecisionStatus;
  stateText?: Bi;
  otherApproverId?: Id;
  changes: Bi[];
  diff?: { title: Bi; fields: { key: string; label: Bi }[]; before: Record<string, string>; after: Record<string, string> };
  why: Bi;
  evidence: EvidenceItem[];
  uncertainty: Bi[];
  confidence: { level: 'high' | 'medium' | 'low'; basis: Bi };
  /** Verifier step before the packet reached a person (S4.2). */
  verifier?: { findings: number; text: Bi };
  runAsId: Id;
  model: Bi;
  undo: { available: boolean; text: Bi; window?: Bi };
  policy: { rule: Bi; level: Bi; steps?: ApprovalStep[] };
  impactLines: { kind: 'money' | 'connections' | 'runs' | 'people'; count: number; amount?: number; text?: Bi; direction?: 'affected' | 'gain' | 'lose' | 'stop' }[];
  editable?: EditableField[];
  /** Highest-risk items: own estimate first (M3.9). */
  ownEstimate?: Bi;
  /** Where the item was sent (S6.1, S6.3). */
  delivery: { channel: Channel; state: 'delivered' | 'failed' | 'fallback' | 'not-sent'; at?: ISODate }[];
  /** Demo switches for edge cases that happen on submit. */
  onSubmit?: 'conflict' | 'policy-changed' | 'partly-done';
  /** After a failed or partly done action (M3.15). */
  outcome?: { done: Bi[]; undone: Bi[]; notUndone: Bi[] };
  decidedBy?: Id;
  decidedAt?: ISODate;
  decidedVia?: Channel;
  /** Low-risk logged work that needs no decision (M2.5). */
  digest?: boolean;
  /** Item reached them because a colleague passed it back (M4.7). */
  returnedBy?: { personId: Id; reason: Bi };
};

export type RunState =
  | 'queued' | 'running' | 'waiting-approval' | 'waiting-connector' | 'paused' | 'failed' | 'timed-out' | 'cancelled' | 'completed' | 'limit-reached';

export type RunStepRec = {
  id: string; name: Bi; state: 'done' | 'current' | 'next' | 'waiting' | 'failed' | 'unknown' | 'skipped';
  tool?: string; durationText?: Bi; cost?: number; statusText?: Bi;
};

export type RunAction = { id: string; text: Bi; state: 'done' | 'undone' | 'cannot-undo' | 'unknown'; undoable?: boolean };

export type WorkRun = {
  id: Id;
  agentId: Id;
  startedBy: Id;
  title: Bi;
  state: RunState;
  stateText?: Bi;
  startedAt: ISODate;
  endedAt?: ISODate;
  cost: number;
  budget: number;
  version: string;
  /** Why it started (S14.3). */
  trigger: Bi;
  steps: RunStepRec[];
  current?: Bi;
  next?: Bi;
  activity?: 'thinking' | 'writing' | 'searching' | 'reading' | 'waiting' | 'building';
  progress?: { done: number; total: number; failed?: number; noun: Bi };
  /** Waiting on what, since when (M6.5). */
  waitingOn?: { kind: 'approval' | 'connector' | 'provider'; text: Bi; since: ISODate; connector?: string };
  /** Paused because something changed (M6.6). */
  pausedBy?: { text: Bi; next: Bi; nextKind: 'request-access' | 'reconnect' | 'ask-owner' };
  failure?: { where: Bi; means: Bi; label?: Bi; retryHelps: boolean };
  actions?: RunAction[];
  partial?: Bi;
  output?: Bi;
  stamp?: Bi;
  retryOf?: Id;
  retriedBy?: Id;
  branches?: { id: string; name: Bi; status: 'queued' | 'running' | 'done' | 'failed' | 'stopped'; step?: Bi; startedMinsAgo?: number; endedMinsAgo?: number }[];
  /** Guardrail checks on this run (S8). */
  guardrail?: { text: Bi; masked?: Bi };
  /** Sandbox facts (S9). */
  sandbox?: { caps: Bi; ended?: Bi };
  /** Duplicate source events ignored (S14.7). */
  dedupe?: Bi;
  /** Linked decision withdrawn when the run was cancelled (S14.6). */
  withdrawnDecisions?: number;
  decisionId?: Id;
};

export type AskAgent = {
  agentId: Id;
  access: 'shared' | 'paused' | 'archived' | 'not-shared';
  placeholder: Bi;
  libraries: { id: string; name: Bi; stale?: Bi; noAccess?: boolean }[];
};

export type Brief = {
  goal: Bi; output: Bi; sources: Bi; limits: Bi; budget: { min: number; max: number }; deadline?: Bi;
  plan: { id: string; title: Bi; asks?: boolean }[];
  estimateMinutes: number;
  remainingCap: number;
  similarRunId?: Id;
};

export type Notice = {
  id: Id;
  personId: Id;
  at: ISODate;
  unread: boolean;
  kind: 'decision' | 'reminder' | 'escalated' | 'run-done' | 'run-failed' | 'run-input' | 'cover' | 'delivery' | 'owner';
  title: Bi;
  detail?: Bi;
  href: string;
  /** Repeats grouped (M9.7). */
  grouped?: number;
  heldQuietHours?: boolean;
  channels: Channel[];
};

export type Prefs = {
  channels: Record<Channel, { on: boolean; available: boolean; reason?: Bi; account?: string }>;
  events: Record<'decision' | 'reminder' | 'escalated' | 'runDone' | 'runFailed' | 'cover' | 'ownerAlerts', boolean>;
  reminderLead: '1h' | '4h' | '1d';
  lowRisk: 'digest' | 'each';
  repeatWindow: '30m' | '1h' | '4h';
  quiet: { on: boolean; from: string; to: string; days: 'weekdays' | 'every'; zone: string };
};

export type Cover = {
  id: Id;
  ownerId: Id;
  deputyId: Id;
  from: ISODate;
  to: ISODate;
  scope: 'all' | 'agents' | 'amount';
  agentIds?: Id[];
  maxAmount?: number;
  moveWaiting: boolean;
  state: 'scheduled' | 'active' | 'ended';
  outOfOffice?: boolean;
};

export type PassedItem = { id: Id; decisionId: Id; title: Bi; toId: Id; at: ISODate; state: 'with' | 'decided' | 'returned'; note?: Bi };

export type OwnedAgent = {
  agentId: Id;
  reviewerId?: Id;
  deputyId?: Id;
  /** Reviewer or deputy left or lost access (M7.9). */
  staffAlert?: { role: 'reviewer' | 'deputy'; personId: Id; text: Bi };
  release: string;
  status: 'active' | 'paused' | 'stopped-by-admin';
  stoppedBy?: { personId: Id; at: ISODate; reason: Bi };
  pausedAt?: ISODate;
  quality: number;
  qualityTrend: number[];
  corrections: number;
  decisions30d: number;
  approvedShare: number;
  spend: number;
  budget: number;
  spendTrend: number[];
  scopes: Bi[];
  actions: { id: string; label: Bi; mode: 'log' | 'notify' | 'approve'; adminMin: 'log' | 'notify' | 'approve' }[];
  changes: { id: string; text: Bi; at: ISODate; reviewed: boolean }[];
  handover?: { toId: Id; sentAt: ISODate; expiresAt: ISODate; state: 'pending' | 'declined' | 'expired'; reason?: Bi };
};

export type HistoryRec = {
  id: Id;
  decisionTitle: Bi;
  agentId: Id;
  outcome: 'approved' | 'edited' | 'declined' | 'taken-over' | 'expired';
  decidedBy: Id;
  /** Deputy or passed-to colleague: both names (M8.6). */
  onBehalfOf?: Id;
  via: 'deputy' | 'passed' | 'self';
  at: ISODate;
  reason?: Bi;
  amount?: number;
  cost: number;
  model: Bi;
  version: string;
  runAsId: Id;
  evidence: { id: string; source: Bi; ref: Bi; state: 'available' | 'removed-source' | 'removed-retention' | 'no-access'; removedAt?: ISODate }[];
  ledger: { id: string; at: ISODate; actor: { id: Id; kind: 'person' | 'agent' }; sentence: Bi; reason?: Bi }[];
  large?: boolean;
};
