import type { Bi } from '../../lib/i18n';
import type { AgentStatus, Id, ISODate, RiskLevel } from '../../api/types';

/** Composite agents: workflows that link agents (B18 to B26, S18 to S20). Shapes follow the requirements so the
 *  real API can replace the fixtures without touching screens. */

/** B20.1 step kinds plus approval (B20.4), wait (B20.5), loop (B20.3), and the read-only parallel fan out (B19.4). */
export type StepKind = 'trigger' | 'agent' | 'prompt' | 'search' | 'action' | 'respond' | 'branch' | 'approval' | 'wait' | 'loop' | 'parallel';

/** B19: the short menu of named ways to combine agents. */
export type LinkType = 'step' | 'sequence' | 'parallel' | 'review' | 'router' | 'handoff' | 'orchestrator';

export type VarType = 'text' | 'number' | 'money' | 'list' | 'record' | 'yes_no';

export type ErrorPath = {
  retries: number;
  /** S18.3: writes are never retried unless marked safe to repeat. */
  safeToRepeat: boolean;
  fallbackStepId?: string;
  /** S18.5: the path always ends with the composite owner. */
  escalate: boolean;
};

export type Step = {
  id: Id;
  kind: StepKind;
  label: Bi;
  detail?: Bi;
  /** agent steps: the linked agent, and the link that carries its contract. */
  agentId?: Id;
  linkId?: Id;
  /** action and search steps. */
  tool?: string;
  write?: boolean;
  /** approval: the policy rule that resolves the approver (B2.4), never a typed name. */
  approverRule?: Bi;
  /** B20.9: where an approval goes when its item is withdrawn or undecided after escalation. */
  approvalLapseTo?: Id | null;
  /** B20.3: list or condition, and the mandatory maximum. */
  loop?: { over: Bi; max: number | null };
  /** B20.5, B20.8 */
  wait?: { on: 'time' | 'event' | 'task'; what: Bi; maxMinutes: number | null; timeoutTo: Id | null };
  /** B20.2: conditions on outputs or variables, with a default path. */
  branches?: { when: Bi; to: Id }[];
  defaultTo?: Id | null;
  /** B20.10: what a branch does when a variable it reads is missing. */
  missingVar?: 'default' | 'stop' | null;
  errorPath?: ErrorPath;
  /** B20.11: the step that reverses this action. */
  undo?: Bi | null;
  sets?: string[];
  reads?: string[];
};

export type GraphLink = { id: Id; source: Id; target: Id; handle?: string };

export type Contract = {
  objective: Bi | null;
  output: Bi | null;
  tools: Bi | null;
  boundaries: Bi | null;
  /** SAR, cannot exceed the caller's run budget (B21.4). */
  budget: number | null;
  done: Bi | null;
};

export type LinkStatus = 'active' | 'pending' | 'broken' | 'refused';

export type AgentLink = {
  id: Id;
  type: LinkType;
  fromAgentId: Id;
  toAgentId: Id;
  stepId?: Id;
  /** Pinned release of the linked agent (B24.1). */
  release: string;
  status: LinkStatus;
  /** B19.9 */
  context: 'full' | 'task';
  /** Effective scope granted on this hop (S16.1). */
  scope: Bi[];
  writes: boolean;
  contract: Contract;
  /** B21.5 */
  contractStale?: Bi;
  /** B22.4 */
  pendingSince?: ISODate;
  deputyAt?: ISODate;
  deputyId?: Id;
  /** B19.10, B22.5 */
  brokenReason?: Bi;
  /** review loop (B19.5) */
  maxRounds?: number;
  /** router (B19.6) */
  routes?: { when: Bi; toAgentId: Id }[];
  /** parallel (B19.4): read-only subtasks and the one agent that merges. */
  subtasks?: Bi[];
  mergerId?: Id;
};

export type PinnedRelease = { agentId: Id; release: string; latest: string; withdrawn?: boolean; outputChanged?: boolean; notCallable?: boolean };

export type EvalCase = { id: Id; name: Bi; before: 'pass' | 'fail'; after: 'pass' | 'fail' | null; note?: Bi };

export type ReleaseEntry = { version: string; at: ISODate; by: Id; note: Bi; reach: Reach; current?: boolean };

export type Reach = 'own' | 'team' | 'org';

export type AccessRow = { id: Id; kind: 'person' | 'group'; via: Bi; since: ISODate };

export type AccessRequest = {
  id: Id; agentId: Id; personId: Id; at: ISODate; reason: Bi;
  status: 'open' | 'approved' | 'declined';
  /** B26.7: unanswered requests go to the deputy. */
  deputyAt?: ISODate;
  decidedBy?: Id;
};

export type ScopeAsk = {
  id: Id; workflowId: Id; item: Bi; itemType: 'tool' | 'library' | 'model' | 'channel';
  reason: Bi; days: number | null; by: Id; at: ISODate;
  status: 'open' | 'granted' | 'narrowed' | 'declined' | 'withdrawn';
  outcome?: Bi;
  /** Temporary grant ending: what the agent loses (B25.6). */
  endsAt?: ISODate;
  loses?: Bi;
};

export type AutonomyLevel = 'suggest' | 'ask' | 'act_notify' | 'act';

export type ActionAutonomy = { id: Id; action: Bi; tool: string; setting: AutonomyLevel; ownerChoice: AutonomyLevel; ceiling: AutonomyLevel };

export type Workflow = {
  id: Id;
  /** Registered agent id once the composite exists in the registry. */
  agentId?: Id;
  name: Bi;
  purpose: Bi;
  ownerId: Id | null;
  /** B26.6: the named owner accepts before it leaves draft. */
  ownerAccepted: boolean;
  teamId: Id;
  builderId: Id;
  editors: Id[];
  status: AgentStatus;
  risk: RiskLevel;
  /** Published version and the draft being edited. */
  version: string | null;
  draft: string;
  updatedAt: ISODate;
  runBudget: number;
  limits: { depth: number; branches: number; steps: number; rounds: number; minutes: number };
  steps: Step[];
  graph: GraphLink[];
  vars: Record<string, VarType>;
  links: AgentLink[];
  pinned: PinnedRelease[];
  releases: ReleaseEntry[];
  evals: { set: Bi; cases: EvalCase[]; lastRunAt: ISODate | null };
  reach: Reach;
  reachRequest?: { reach: Reach; at: ISODate; status: 'pending' | 'declined'; reason?: Bi };
  access: AccessRow[];
  autonomy: ActionAutonomy[];
  /** Items in the draft outside the builder's current scope (B25.8). */
  outside: { id: Id; item: Bi; itemType: ScopeAsk['itemType']; why: Bi; usedBy: Bi }[];
  /** B26.5 */
  plannedChange?: { at: ISODate; what: Bi; loses: Bi[] };
  fromBlueprint?: Id;
  runs7d: number;
};

export type Blueprint = {
  id: Id; name: Bi; purpose: Bi; tools: string[]; sample: Bi; teams: number; byTeam: Id; by: Id; updatedAt: ISODate;
  withdrawn?: { reason: Bi; at: ISODate };
};

/** B22.2: a request from a new caller to an agent the viewer owns. */
export type CallerRequest = {
  id: Id; calledId: Id; callerAgentId?: Id; workflowId: Id; type: LinkType; requestedBy: Id; at: ISODate;
  objective: Bi; deputyAt: ISODate; status: 'open' | 'approved' | 'refused';
};

export type CallerRow = { id: Id; calledId: Id; workflowId: Id; type: LinkType; calls30d: number; since: ISODate; status: 'active' | 'withdrawn' };

export type OwnershipAsk = { id: Id; workflowId: Id; askedBy: Id; at: ISODate; status: 'open' | 'accepted' | 'declined' };

export type AlertKind = 'release' | 'paused' | 'retired' | 'owner' | 'card' | 'signature' | 'withdrawn_release' | 'blueprint' | 'withdrawn_right';
export type ComposeAlert = {
  id: Id; kind: AlertKind; agentId: Id; workflowIds: Id[]; at: ISODate; text: Bi; detail?: Bi; read?: boolean;
  /** Where to act on it. */
  href?: string; actionLabel?: Bi;
};

/** S19: a registered external agent and its signed card. */
export type ExternalAgent = {
  id: Id; agentId: Id; vendor: string; cardUrl: string; issuer: string;
  signature: 'verified' | 'self_asserted' | 'expired';
  keyId: string; signedAt: ISODate; expiresAt: ISODate;
  skills: { id: string; name: Bi; allowed: boolean; isNew?: boolean }[];
  mandate: { commitments: Bi; writes: Bi; data: Bi; spendPerTask: number };
  inbound: boolean;
  timeoutMinutes: number;
  /** B18.6: card changed, new calls held until checked. */
  cardChange?: { at: ISODate; before: Record<string, unknown>; after: Record<string, unknown>; held: number };
  tasks: { id: Id; taskId: string; skill: Bi; state: 'submitted' | 'working' | 'input-required' | 'auth-required' | 'completed' | 'failed' | 'canceled'; runId: Id; at: ISODate; note?: Bi }[];
  ownerId: Id; reviewerId: Id; deputyId: Id;
};

export type Registration = {
  id: Id; name: string; vendor: string; cardUrl: string; requestedBy: Id; at: ISODate; purpose: Bi;
  ownerId: Id; reviewerId: Id; deputyId: Id; mayAsk: Bi;
  signature: 'verified' | 'self_asserted';
  status: 'pending' | 'approved' | 'declined';
  decidedBy?: Id; decidedAt?: ISODate; reason?: Bi;
};

// ---------- runs (B23, S18, S19, S20) ----------
export type RunStepState = 'done' | 'current' | 'next' | 'waiting' | 'failed' | 'unknown' | 'undoing' | 'skipped';
export type RunNode = {
  id: Id;
  name: Bi;
  state: RunStepState;
  agentId?: Id;
  linkId?: Id;
  tool?: string;
  cost?: number;
  durationMs?: number;
  tokens?: { input: number; output: number };
  toolCalls?: number;
  release?: string;
  status?: Bi;
  external?: { taskId: string; state: string };
  write?: boolean;
  takenOverBy?: Id;
  children?: RunNode[];
};

export type DoneAction = { id: Id; text: Bi; state: 'done' | 'undone' | 'cannot_undo' | 'unknown'; undoUntil?: ISODate; key?: string };

export type RunFailure = {
  branchId: Id;
  what: Bi;
  means: Bi;
  label?: Bi;
  canRetry: boolean;
  retryBlocked?: Bi;
  skipNeedsApproval?: Id;
};

export type MultiRun = {
  id: Id;
  workflowId: Id;
  agentId: Id;
  title: Bi;
  startedBy: Id;
  actingFor: Id;
  ownerId: Id;
  startedAt: ISODate;
  endedAt?: ISODate;
  state: 'running' | 'waiting-approval' | 'waiting-connector' | 'paused' | 'failed' | 'completed' | 'limit-reached' | 'cancelled';
  stateText?: Bi;
  cost: number;
  budget: number;
  minutes: { used: number; limit: number };
  version: string;
  nodes: RunNode[];
  waitingOn?: { who: Id | string; what: Bi; since: ISODate };
  failure?: RunFailure;
  done: DoneAction[];
  partial?: Bi;
  /** S18.9: kept after retries, with inputs and last error. */
  kept: { id: Id; name: Bi; input: string; error: string; at: ISODate }[];
  /** B21.3, B21.6: agents that contributed to the decision packet. */
  contributors: { agentId: Id; role: Bi; findings: Bi; withheld?: Bi }[];
  decisionId?: Id;
  ledger: { id: Id; at: ISODate; actor: Id; kind: 'call' | 'handoff' | 'branch' | 'return' | 'external' | 'approval' | 'stop'; text: Bi; context?: Bi }[];
  wide?: { total: number; done: number; running: number; failed: number; slowest: { name: Bi; minutes: number }; costliest: { name: Bi; cost: number }; failedOne?: { name: Bi; why: Bi } };
  takeover?: { stepId: Id; by: Id; since: ISODate };
};
