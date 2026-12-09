import type { Id, ISODate, RiskLevel } from '../../api/types';
import type { Bi } from '../../lib/i18n';

/** Registry status as admins see it. Builds on the shared Agent status and adds the governance states (A3). */
export type RegStatus = 'live' | 'testing' | 'draft' | 'paused' | 'stopped' | 'quarantined' | 'unreachable' | 'archived';

export type Gateway = { id: string; name: { en: string; ar: string }; confirmed: boolean };

export type RegAgent = {
  id: Id; name: Bi; purpose: Bi; kind: 'assistant' | 'worker' | 'composite' | 'external';
  ownerId: Id; builderId: Id; reviewerId?: Id; deputyId?: Id; teamId: Id;
  /** "Auton" for agents built here, the vendor name for registered ones. */
  vendor: string;
  /** Agent card or endpoint for registered agents (A3.2, A3.8). */
  address?: string;
  status: RegStatus; risk: RiskLevel; version: string;
  connectorIds: Id[];
  lastRun?: ISODate; runs7d: number; spend30d: number; budget: number;
  /** Spend per day for the last 14 days, oldest first. */
  spendTrend: number[];
  /** Who changed the status, when, why. */
  statusBy?: Id; since?: ISODate; reason?: Bi;
  /** A3.7: what a stop holds. */
  held?: { runs: number; decisions: number; actionsTaken: number };
  /** P9.4: per gateway confirmation after a stop. */
  gateways?: Gateway[];
  /** S15.1: a transfer waits for the new owner to accept. */
  pendingOwnerId?: Id;
  /** A15.2, D17 stand-in: callable by no one unless set. */
  callable: 'none' | 'team' | 'groups' | 'everyone';
  callableGroups?: Id[];
  createdAt: ISODate; publishedAt?: ISODate; reviewDue?: ISODate; versionExpires?: { at: ISODate; why: Bi };
  archivedAt?: ISODate; archivedBy?: Id;
  /** Shared with: groups who can run it (S15.5 tells them on pause, archive or replace). */
  sharedWith: Id[];
};

export type AgentVersion = { version: string; publishedAt: ISODate; publishedBy: Id; approvedBy?: Id; note: Bi; current?: boolean; reach: 'self' | 'team' | 'org' };
export type AgentRun = { id: string; startedAt: ISODate; by: Id; status: 'completed' | 'running' | 'waiting' | 'failed' | 'held' | 'cancelled'; cost: number; title: Bi };
export type AgentLink = { id: string; callerId: Id; calledId: Id; type: LinkType; calls30d: number; status: 'active' | 'pending' | 'broken'; createdBy: Id };

export type LedgerItem = { id: string; at: ISODate; actorId: Id; actorKind?: 'person' | 'agent'; sentence: Bi; reason?: Bi; diff?: { before: Record<string, unknown>; after: Record<string, unknown> } };

/* Policies (A4, S3) */
export type Autonomy = 'alone' | 'notify' | 'ask' | 'blocked';
export type ActionLimit = { id: string; action: Bi; system: string; risk: RiskLevel; ceiling: Autonomy; agentsUsing: number };

export type RuleStatus = 'active' | 'draft' | 'pending' | 'broken' | 'returned' | 'declined' | 'withdrawn';
export type ApprovalRule = {
  id: string; name: Bi;
  /** When: action type id from ActionLimit, optional amount floor, risk, system, team. */
  actionId: string; amountOver?: number; risk?: RiskLevel | 'any'; system?: string; teamId?: Id | 'any';
  /** Approval levels in order; each level is a person or group id. */
  levels: Id[];
  dueHours: number; escalateTo: Id;
  status: RuleStatus; changedBy: Id; changedAt: ISODate;
  brokenReason?: Bi; waiting: number;
};

export type PolicyChange = {
  id: string; ruleId: string; title: Bi; authorId: Id; approverId?: Id; at: ISODate;
  state: 'pending' | 'returned' | 'withdrawn' | 'approved' | 'declined';
  before: Record<string, unknown>; after: Record<string, unknown>;
  moves: number; simulation: Bi; reason?: Bi;
};

export type SodSetting = { id: string; label: Bi; on: boolean; locked?: boolean };

export type PublishReason = 'org_reach' | 'external_channel' | 'risky_tools' | 'service_identity';
export type PublishRequest = {
  id: string; agentId: Id; version: string; builderId: Id; requestedAt: ISODate;
  reach: 'team' | 'org'; channels: string[]; reasons: PublishReason[];
  evalPass: number; evalMin: number; changes: Bi;
  status: 'waiting' | 'approved' | 'declined'; decidedBy?: Id; decidedAt?: ISODate; reason?: Bi;
};

export type EngineStatus = {
  up: boolean; checkedToday: number; heldForApproval: number; heldEngineDown: number;
  returnedOnRecheck: number; lateDecisionsRefused: number; escalated: number; autoApproved: 0;
};

/* Linking (A15) */
export type LinkType = 'step' | 'sequence' | 'parallel' | 'review' | 'router' | 'handoff' | 'orchestrator';
export type RunLimitKey = 'depth' | 'branches' | 'steps' | 'loops' | 'minutes' | 'budget';
export type LinkSettings = {
  linkerIds: Id[];
  patterns: Record<LinkType, boolean>;
  limits: Record<RunLimitKey, number>;
  crossTeamApproval: boolean;
};
export type OwnerLimit = { agentId: Id; key: RunLimitKey; value: number };
export type LinkMetrics = { multiCostPerRun: number; singleCostPerRun: number; loopsStopped: number; limitsHit: number; blockedWrites: number; runs: number };

/* External agents (A16) */
export type DataClass = 'public' | 'internal' | 'confidential' | 'personal' | 'financial' | 'payment';
export type ExternalAgent = {
  id: string; name: Bi; vendor: string; domain: string; cardUrl: string;
  signature: 'verified' | 'self' | 'expired';
  status: 'allowed' | 'suspended' | 'revoked' | 'review';
  statusReason?: Bi;
  skills: { id: string; name: Bi; allowed: boolean }[];
  dataClasses: DataClass[];
  mandate: { perTask: number; callsPerDay: number };
  ownerId?: Id; approvedBy?: Id; approvedAt?: ISODate;
  timeoutMin: number;
  /** A16.4: the registry agent that wraps it. */
  registryId?: Id; linkable: boolean;
  openTasks: { id: string; startedAt: ISODate; runId: string; forId: Id; skill: Bi }[];
  /** A16.5: what changed on the card. */
  cardChange?: { field: Bi; before: string; after: string; at: ISODate };
  calls30d: number; lastCall?: ISODate;
};
