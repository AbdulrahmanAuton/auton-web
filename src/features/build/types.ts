import type { Bi } from '../../lib/i18n';
import type { ISODate, RiskLevel } from '../../api/types';

/** Builder area types (B1 to B17, S13, S14). Shapes follow the requirements; the real API replaces the fixtures. */

/** D11 stand-in: three types; background is a trigger setting, never a fourth type. */
export type AgentType = 'assistant' | 'task' | 'workflow';

/** Editor parts in the order a builder meets them. */
export type Part = 'type' | 'identity' | 'behaviour' | 'steps' | 'tools' | 'knowledge' | 'model' | 'memory' | 'triggers' | 'guardrails';
/** Pages beside the parts in the same rail. */
export type Page = 'test' | 'publish' | 'versions' | 'share' | 'channels' | 'monitor' | 'lifecycle';
export type Section = Part | Page;

export type Issue = { section: Section; tone: 'warning' | 'danger'; text: Bi; blocker?: boolean };

export type ApprovalLevel = 'log' | 'notify' | 'approve';
export const LEVELS: ApprovalLevel[] = ['log', 'notify', 'approve'];

export type CatalogTool = {
  id: string; key: string; name: Bi; system: string; effect: 'read' | 'change'; risk: RiskLevel; costPerCall: number;
  ops: { id: string; label: Bi }[];
  /** Admin minimum approval level for change actions (B5.4). */
  minLevel: ApprovalLevel;
  inScope: boolean; blocked?: boolean; requestedAt?: ISODate;
  connection: 'ok' | 'down' | 'expired';
  /** B5.8: revoked, withdrawn or a new version since it was added. */
  change?: { kind: 'withdrawn' | 'revoked' | 'new_version'; replacementId?: string; at: ISODate };
};

export type ToolUse = {
  toolId: string; ops: string[]; fixed: string; level: ApprovalLevel;
  retries: number; timeoutS: number; ratePerMin: number; costLimitRun: number;
};

export type Skill = { id: string; name: Bi; versions: { v: string; at: ISODate; notes: Bi; changes: Record<string, string> }[] };
export type SkillUse = { skillId: string; version: string };

export type Library = {
  id: string; name: Bi; ownerId: string; docs: number;
  sync: 'synced' | 'syncing' | 'failed' | 'stale'; lastSync: ISODate; freshnessH: number; error?: Bi;
  /** People the agent is shared with who cannot open it (B6.5). */
  lacking: number;
  inScope: boolean;
  state?: 'removed' | 'quarantined' | 'no_access';
};

export type Upload = {
  id: string; name: string; ownerId: string; sizeMb: number; expiresAt: ISODate;
  status: 'ready' | 'processing' | 'failed'; error?: Bi;
};

export type Model = {
  id: string; name: string; route: Bi; region: Bi; arabic: number; costPer1k: number; contextK: number;
  caps: ('tools' | 'vision' | 'long_context' | 'json')[];
  allowed: boolean; isDefault?: boolean;
  retiresAt?: ISODate; replacementId?: string;
};

export type TaskDef = { id: string; objective: Bi; tools: string[]; modelId: string | null };

export type TriggerKind = 'request' | 'schedule' | 'event' | 'api' | 'agent' | 'channel';
export type Trigger = {
  id: string; kind: TriggerKind; on: boolean;
  schedule?: { freq: 'daily' | 'weekly' | 'monthly'; days: string[]; times: string[]; tz: string };
  event?: { system: string; event: string; condition: string; tested?: 'match' | 'no_match' };
  channel?: string; fromAgent?: string;
  maxPerHour?: number;
  /** B9.8: the source stopped sending events. */
  silentSince?: ISODate;
};

export type ServiceIdentity = { state: 'none' | 'requested' | 'granted' | 'ending' | 'ended'; name?: string; endsAt?: ISODate; requestedAt?: ISODate; approverId?: string };

export type Guardrail = {
  id: string; name: Bi; on: boolean; level: 'low' | 'medium' | 'high';
  min: 'off' | 'low' | 'medium' | 'high';
  /** B10.4: admin raised the minimum above this agent's setting. */
  raisedAt?: ISODate;
};

export type MemoryEntry = { id: string; text: Bi; about: string; runId: string; at: ISODate; scope: 'person' | 'team' | 'agent' };

export type Owner = {
  ownerId: string;
  state: 'accepted' | 'pending' | 'declined' | 'expired' | 'left';
  proposedAt?: ISODate; reason?: Bi;
};

export type EvalCase = {
  id: string; input: Bi; expected: Bi; lang: 'en' | 'ar';
  source: 'manual' | 'generated' | 'correction' | 'declined';
  sourceBy?: string;
  result: 'pass' | 'fail' | 'none';
  answer?: Bi; previousAnswer?: Bi;
  proposed?: boolean;
};

export type EvalRun = {
  at: ISODate; passRate: number; done: number; total: number; failed: number; cost: number;
  state: 'done' | 'running' | 'stopped';
  stopReason?: Bi;
  /** B11.9: what changed after the run. */
  outOfDate?: Bi;
};

export type Approval = {
  id: string; draftVersion: string; state: 'pending' | 'approved' | 'declined' | 'withdrawn' | 'out_of_date';
  approverId: string; since: ISODate; escalatesAt: ISODate; reach: Reach; reason?: Bi; note?: Bi;
};

export type Reach = 'me' | 'team' | 'groups' | 'org';

export type Version = {
  v: string; at: ISODate; by: string; note: Bi; evalPass: number | null; approverId?: string;
  state: 'live' | 'previous' | 'withdrawn' | 'rollback';
  decisions: number;
  snapshot: Record<string, string>;
  /** B13.5: what this version uses that no longer exists. */
  missing?: Bi[];
  /** B13.6: policy or scope changed since its approval. */
  needsApproval?: boolean;
};

export type ReviewDraft = {
  id: string; title: Bi; by: string; at: ISODate; comments: { by: string; at: ISODate; text: Bi }[];
  changes: Record<string, string>;
  conflicts: { key: string; label: Bi; main: string; review: string }[];
};

export type Share = { id: string; kind: 'person' | 'group' | 'org'; role: 'user' | 'editor'; at: ISODate; runsInProgress: number };

export type ChannelId = 'auton' | 'teams' | 'slack' | 'email' | 'api';
export type Channel = {
  id: ChannelId; allowed: boolean; on: boolean; version?: string;
  rollout?: { version: string; groupId: string; people: number; of: number };
  health: 'ok' | 'disconnected' | 'failing';
  needsApproval?: boolean;
};

export type RunState = 'queued' | 'running' | 'waiting' | 'paused' | 'completed' | 'failed' | 'timed_out' | 'cancelled' | 'stopped';
export type BuildRun = {
  id: string; at: ISODate; state: RunState; trigger: TriggerKind; channel: ChannelId; why: Bi; by: string;
  durationS: number; cost: number; version: string; reason?: Bi; retryOf?: string; waitingOn?: Bi;
  dupes?: number;
};

export type Feedback = { id: string; kind: 'correction' | 'declined'; by: string; at: ISODate; text: Bi; runId: string; added?: boolean };
export type Proposal = { id: string; kind: 'skill' | 'memory'; text: Bi; from: string; at: ISODate; expiresAt: ISODate; state: 'open' | 'approved' | 'rejected' | 'expired' };
export type UserProposal = { id: string; by: string; at: ISODate; text: Bi; state: 'open' | 'accepted' | 'declined' };

export type Dependant = { id: string; kind: 'workflow' | 'agent' | 'channel' | 'schedule'; name: Bi; href?: string };

export type DryRun = {
  id: string; at: ISODate; input: Bi; result: 'passed' | 'failed'; cost: number; durationS: number;
  simulated: Bi[]; skipped: Bi[]; error?: Bi;
};

export type BuildAgent = {
  id: string; name: Bi; description: Bi; type: AgentType; orb: number; teamId: string; tags: string; risk: RiskLevel;
  builderId: string; editors: string[];
  owner: Owner; reviewerId: string | null; deputyId: string | null; reviewerLeft?: boolean;
  suggestedType?: AgentType;
  // behaviour (B4)
  role: Bi; goal: Bi; instructions: Bi; replyLang: 'ar' | 'en' | 'match'; tone: 'formal' | 'plain' | 'friendly';
  never: Bi; handoffs: { topic: Bi; teamId: string }[];
  inputs: { name: string; type: 'text' | 'number' | 'date' | 'file' | 'record'; required: boolean; liveName?: string }[];
  clarify: 'unsure' | 'missing'; output: 'text' | 'table' | 'template' | 'fields';
  starters: Bi[]; placeholder: Bi;
  tasks: TaskDef[];
  /** Workflow steps fixture key; StepBuilder owns edits after mount. */
  workflow: 'vendor' | null;
  // tools and knowledge (B5, B6)
  tools: ToolUse[]; skills: SkillUse[]; libraries: string[]; uploads: Upload[]; citations: boolean; noSource: 'say' | 'ask';
  // models (B7)
  modelMode: 'default' | 'per_step'; stepModels: Record<string, string>;
  // memory (B8)
  memory: { on: boolean; scope: 'person' | 'team' | 'agent'; retentionDays: number; policyNote?: Bi };
  memoryEntries: MemoryEntry[];
  // triggers (B9)
  triggers: Trigger[]; identity: ServiceIdentity; userProposals: UserProposal[];
  // guardrails (B10)
  guardrails: Guardrail[]; grounding: number; relevance: number;
  // lifecycle
  status: 'draft' | 'testing' | 'published' | 'paused' | 'archived';
  liveVersion: string | null; draftVersion: string; unpublished: boolean;
  savedAt: ISODate; editedBy: string;
  budgetMonth: number; testBudget: number; spend30d: number; runs7d: number;
  evalMin: number; evalRun: EvalRun | null; cases: EvalCase[]; dryRuns: DryRun[];
  approval: Approval | null; approvalHistory: Approval[];
  versions: Version[]; reviews: ReviewDraft[];
  reach: Reach; shares: Share[]; channels: Channel[];
  runs: BuildRun[]; feedback: Feedback[]; proposals: Proposal[];
  alerts: { failRate: number; costPerRun: number };
  usage: { personId: string; runs: number; accepted: number }[];
  dependants: Dependant[];
  reviewBy: ISODate | null;
  archivedAt?: ISODate;
  /** S13.6: someone saved a newer draft. */
  remote?: { by: string; at: ISODate; field: string; theirs: string };
};

export type Blueprint = {
  id: string; name: Bi; purpose: Bi; type: AgentType; tools: string[]; libraries: string[]; teams: number;
  fields: { key: string; label: Bi; hint?: Bi }[];
  state: 'ready' | 'withdrawn' | 'partly';
  missing?: Bi[];
};

export type Brief = {
  objective: Bi; output: Bi; tools: Bi; limits: Bi; owner: string; budget: number | null; done: Bi; deputy: string | null;
};
