import type { Id, ISODate } from '../../api/types';
import type { Bi } from '../../lib/i18n';

/** Scopes area types (P4 to P9, S16, S22). Shapes follow the requirements; ids reuse the shared fixtures. */

/** Highest autonomy an action may have in a scope (P4.2). Ordered from most to least autonomy. */
export type Autonomy = 'alone' | 'notify' | 'ask' | 'blocked';
export const AUTONOMY_ORDER: Autonomy[] = ['alone', 'notify', 'ask', 'blocked'];

/** What a scope bundles (P4.1). */
export type ItemKind = 'library' | 'connector' | 'action' | 'model' | 'data' | 'channel' | 'external';
export const ITEM_KINDS: ItemKind[] = ['library', 'connector', 'action', 'model', 'data', 'channel', 'external'];

export type ScopeEntry = {
  id: Id;
  kind: ItemKind;
  name: Bi;
  /** Shared fixture id when the item is a connector, agent or person (c_bank, a_ext_tax). */
  refId?: Id;
  /** Extra line: region, operations, limit. */
  detail?: Bi;
  /** Actions only: highest autonomy allowed (P4.2). */
  autonomy?: Autonomy;
  /** Actions with money: the most one action may move. */
  amountLimit?: number;
  /** Where the entry comes from in this scope (P5.3). */
  source: 'inherited' | 'added' | 'locked';
  /** Scope that locked it, when source is locked. */
  lockedBy?: Id;
  /** The item no longer exists at its source (P4.10). */
  missing?: Bi;
  /** Last time any agent used it through this scope (P8.3). */
  lastUsed?: ISODate | null;
};

export type Audience = 'builder' | 'team' | 'groups' | 'org';
export type Layer = 'baseline' | 'department' | 'team';

export type RunLimits = { steps: number; minutes: number; costPerRun: number; parallel: number; depth: number };

export type Scope = {
  id: Id;
  name: Bi;
  description: Bi;
  layer: Layer;
  parentId?: Id;
  teamId?: Id;
  ownerId: Id;
  status: 'active' | 'retired';
  version: number;
  changedAt: ISODate;
  changedById: Id;
  entries: ScopeEntry[];
  audience: Audience;
  audienceGroupIds?: Id[];
  limits: RunLimits;
  serviceIdentity: { allowed: boolean; approverId?: Id };
  /** Settings this scope locks for every scope below it (P5.3). */
  locks: ('audience' | 'limits' | 'serviceIdentity' | 'data')[];
  assignments: Assignment[];
  agentIds: Id[];
  /** Change waiting for a second admin (A4.6). */
  pendingChangeId?: Id;
};

export type Assignment = { kind: 'person' | 'group' | 'builder'; id: Id; addedAt: ISODate; addedById: Id };

export type ScopeVersion = {
  scopeId: Id; version: number; at: ISODate; byId: Id; reason: Bi; summary: Bi;
  before: DiffRec; after: DiffRec;
};

export type ScopeTemplate = { id: 'research' | 'drafting' | 'finance' | 'blank'; name: Bi; detail: Bi };

/** An exception widens one person's or agent's scope within the parent ceiling (P5.5). */
export type ScopeException = {
  id: Id;
  holder: { kind: 'person' | 'agent' | 'fde'; id: Id };
  item: Bi;
  parentScopeId: Id;
  reason: Bi;
  grantedById: Id;
  grantedAt: ISODate;
  endsAt: ISODate;
  /** From an approved scope request (P7). */
  requestId?: Id;
  status: 'active' | 'ended';
  notifiedAt?: ISODate;
};

export type RequestState = 'waiting' | 'escalated' | 'approved' | 'narrowed' | 'declined' | 'withdrawn';
export type ScopeRequest = {
  id: Id;
  requester: { kind: 'person' | 'agent'; id: Id };
  agentId: Id;
  item: Bi;
  itemKind: ItemKind;
  /** Owner of the item asked for, who reviews first (P7.3). */
  itemOwnerId?: Id;
  reason: Bi;
  risk: 'low' | 'medium' | 'high';
  days: number;
  createdAt: ISODate;
  state: RequestState;
  /** Who it waits on now. */
  reviewerId?: Id;
  reviewerRole?: 'item_owner' | 'team_admin' | 'admin';
  escalatedAt?: ISODate;
  /** Requests merged into this one (P7.9). */
  mergedCount?: number;
  decidedById?: Id;
  decidedAt?: ISODate;
  decisionNote?: Bi;
  grantedDays?: number;
  closedReason?: Bi;
  /** Agent-raised requests: evidence and uncertainty (people decide). */
  evidence?: { runs: Id[]; blocked: number; confidence: Bi; cost: number };
  /** Agent scope before and after the grant, for the diff. */
  before: DiffRec;
  after: DiffRec;
  impact: { people: number; runs: number; decisions: number };
};

export type GrantDurations = { defaultDays: number; maxDays: number };

export type ReviewState = 'active' | 'scheduled' | 'completed';
export type NoResponse = 'keep' | 'flag' | 'remove';
export type AccessReview = {
  id: Id;
  name: Bi;
  state: ReviewState;
  startsAt: ISODate;
  dueAt: ISODate;
  covers: ('assignments' | 'exceptions' | 'shares')[];
  reviewers: 'team_admins' | 'owners' | 'both';
  noResponse: NoResponse;
  total: number;
  kept: number;
  removed: number;
  ownerId: Id;
  completedAt?: ISODate;
};

export type ReviewItem = {
  id: Id;
  reviewId: Id;
  holder: { kind: 'person' | 'group' | 'agent'; id: Id };
  item: Bi;
  kind: 'assignment' | 'exception' | 'share';
  grantedById: Id;
  lastUsed: ISODate | null;
  reviewerId: Id;
  /** Routed up because the first reviewer left or would review their own access (P8.5). */
  routedFrom?: { id: Id; why: 'left' | 'self' };
  decision?: 'keep' | 'remove';
  decidedAt?: ISODate;
  note?: Bi;
};

export type ReviewerProgress = { reviewerId: Id; total: number; decided: number; overdue: boolean; remindedAt?: ISODate };

export type CleanupItem = {
  id: Id;
  section: 'unused' | 'over' | 'orphaned';
  holder: { kind: 'person' | 'group' | 'agent'; id: Id };
  item: Bi;
  detail: Bi;
  lastUsed: ISODate | null;
  /** People who lose access if it goes (preview). */
  losers: number;
};

export type GatewayState = 'in_force' | 'pending' | 'failed';
export type Gateway = { id: Id; name: Bi; region: string; state: GatewayState; at?: ISODate };

export type Revoke = {
  id: Id;
  item: Bi;
  itemKind: ItemKind;
  refId?: Id;
  byId: Id;
  at: ISODate;
  reason: Bi;
  effect: 'keep' | 'pause';
  scopeIds: Id[];
  agents: number;
  runs: number;
  decisionsReturned: number;
  tokensCut: number;
  notified: Id[];
  gateways: Gateway[];
  restoredAt?: ISODate;
  restoredById?: Id;
  /** Mock only: the gateway that does not confirm until retried. */
  failAt?: Id;
};

/** A change that waits for a second admin (scope change with removal, baseline widening). */
export type PendingChange = {
  id: Id;
  scopeId: Id;
  title: Bi;
  authorId: Id;
  at: ISODate;
  reason: Bi;
  effect: 'keep' | 'pause';
  before: DiffRec;
  after: DiffRec;
  impact: { agents: number; people: number; runs: number; decisions: number };
  state: 'pending' | 'applied' | 'declined';
};

export type ExpiryKind = 'grant' | 'exception' | 'fde' | 'orphan' | 'degraded' | 'paused' | 'returned' | 'held' | 'release';
export type ExpiryItem = {
  id: Id;
  kind: ExpiryKind;
  agentId?: Id;
  personId?: Id;
  item: Bi;
  detail: Bi;
  at: ISODate;
  notified?: Id[];
};

export type DirectoryStatus = { reachable: boolean; lastSync: ISODate; cutoffAt?: ISODate; lastChangeAppliedAt: ISODate };

/** Access check (P6.2): one layer of the decision path. */
export type LayerKey = 'baseline' | 'department' | 'team' | 'agent' | 'person' | 'policy' | 'exception';
export type LayerVerdict = 'allowed' | 'blocked' | 'approval' | 'none';
export type LayerResult = { key: LayerKey; name: Bi; verdict: LayerVerdict; detail: Bi; scopeId?: Id; version?: number };
export type AccessCheck = { allowed: boolean; autonomy?: Autonomy; decidedBy: LayerKey; summary: Bi; layers: LayerResult[]; fixes: Bi[] };
export type CheckInput = { personId: Id; agentId: Id; actionId: Id; amount: number | null };

export type CatalogAction = { id: Id; name: Bi; connectorId: Id; money?: boolean; write: boolean; dataClass: 'internal' | 'confidential' | 'restricted' };

/** Linked agent chain (S16). */
export type ChainHop = {
  agentId: Id;
  calledById?: Id;
  /** Policy check that this caller may call this agent (S16.4). */
  callAllowed: boolean;
  callRule: Bi;
  writes: boolean;
  writeNote: Bi;
  /** Elevation the agent holds that is not passed down (S16.3). */
  elevation?: Bi;
  approvalNote?: Bi;
  context: Bi[];
};
export type ChainItem = { id: Id; name: Bi; levels: Record<Id, { own: Bi; effective: Bi; narrowedBy?: 'caller' | 'own' | 'invoker' | 'write' }> };
export type Chain = { id: Id; rootAgentId: Id; invokerId: Id; runId: Id; at: ISODate; hops: ChainHop[]; items: ChainItem[] };

/** Diff values: plain text for names and IDs, { en, ar } for words. Keys are labelled by useDiffWords in parts.tsx. */
export type DiffRec = Record<string, string | Bi>;
