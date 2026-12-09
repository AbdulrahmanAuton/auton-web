import type { Group, Id, ISODate, Person, Role } from '../../api/types';
import type { Bi } from '../../lib/i18n';

/** People area types: users and roles (A2), delegated admins (P1), groups (P2), assignment (P3),
 *  building rights (A12) and the effective permission explainer (S21). */

/** One way a person holds a role. A role stays while any grant remains (P1.7). */
export type RoleGrant = {
  role: Role;
  source: 'direct' | 'idp_group' | 'auton_group';
  groupId?: Id;
  /** Team admin: the teams they manage (P1.2). */
  teamIds?: Id[];
  /** FDE builder: one engagement with an end date and no approval rights (P1.4). */
  engagement?: Bi;
  endsAt?: ISODate;
};

export type PeopleGroup = Group & {
  teamId?: Id;
  kind: 'department' | 'custom';
  /** Synced group removed from the identity provider: assignments off, kept for review (P2.9). */
  syncLost?: ISODate;
  ownerIds: Id[];
  createdAt: ISODate;
};

export type PersonRecord = Person & {
  grants: RoleGrant[];
  /** Direct group membership. Nested parents count too (P2.6). */
  groupIds: Id[];
  deactivatedAt?: ISODate;
  deactivatedBy?: Id;
  /** Items handed over when they left: shown when reactivated (A2.10). */
  reassignedAt?: ISODate;
};

export type PersonRow = PersonRecord & { roles: Role[]; groupNames: Bi[]; teamName: Bi };

export type HoldingKind =
  | 'agent' | 'decision' | 'scope_request' | 'share' | 'schedule' | 'approval'
  | 'connector' | 'library' | 'tool' | 'scope' | 'group' | 'api_key';

/** Something a person owns or holds (A2.5, A2.9). */
export type Holding = {
  id: Id;
  kind: HoldingKind;
  name: Bi;
  detail?: Bi;
  holderId: Id | null;
  /** Former holder when orphaned. */
  formerId?: Id;
  agentId?: Id;
  due?: ISODate;
  /** Agents without an owner: interim owner or paused (A2.6). */
  interimId?: Id;
  paused?: boolean;
  /** Decisions moved at once when the provider disabled the holder (A2.8). */
  movedFrom?: Id;
  movedAt?: ISODate;
  /** Waiting for the new owner to accept. */
  pendingAcceptBy?: Id;
  declinedBy?: Id;
};

/** Catalogue of assignable items (P3.1) with the organisation baseline as ceiling (S21.2). */
export type ItemType = 'role' | 'model' | 'connector' | 'tool' | 'library' | 'agent_type' | 'autonomy' | 'budget' | 'channel' | 'external' | 'right';
export type CatalogItem = {
  id: Id;
  type: ItemType;
  name: Bi;
  /** Values from least to most permissive. Boolean items have one value. */
  levels: Bi[];
  /** Highest level index the baseline allows; -1 blocks it for everyone. */
  ceiling: number;
  /** Team admins may assign it inside their teams (P3.9). */
  teamAssignable?: boolean;
};

export type AssignmentKind = 'grant' | 'block' | 'override';
export type Assignment = {
  id: Id;
  itemId: Id;
  subject: { type: 'person' | 'group'; id: Id };
  kind: AssignmentKind;
  /** Level index; ignored for block. */
  level: number;
  start?: ISODate;
  end?: ISODate;
  reason?: Bi;
  by: Id;
  at: ISODate;
  /** Off because the synced group vanished (P2.9). */
  off?: boolean;
};

/** One contribution to a person's value for an item, in the order the rule reads them (S21.2). */
export type Contribution = {
  assignment: Assignment;
  via: { type: 'person' | 'group'; id: Id; name: Bi; path?: Bi[] };
  wins: boolean;
  capped?: boolean;
  expired?: boolean;
};

export type EffectiveAccess = {
  item: CatalogItem;
  /** null: not allowed. */
  level: number | null;
  outcome: 'allowed' | 'blocked' | 'none';
  source: 'group' | 'override' | 'block' | 'temporary' | 'baseline_cap' | 'none';
  from: Bi;
  contributions: Contribution[];
  end?: ISODate;
};

export type ChangeRecord = {
  id: Id;
  title: Bi;
  by: Id;
  at: ISODate;
  itemIds: Id[];
  subjects: { type: 'person' | 'group'; id: Id }[];
  kind: 'assignment' | 'role' | 'membership' | 'ownership' | 'group' | 'building';
  gains: number;
  losses: number;
  undone?: ISODate;
  /** P3.11: a later change touched the same items. */
  supersededBy?: Id;
};

export type DirectorySync = {
  provider: string;
  protocol: string;
  lastSuccess: ISODate;
  lastAttempt: ISODate;
  status: 'ok' | 'failing';
  failingSince?: ISODate;
  alertAfterMin: number;
  errors: { id: Id; at: ISODate; message: Bi }[];
  people: number;
  groups: number;
};

export type BulkResult = {
  groupId: Id;
  total: number;
  added: Bi[];
  failed: { line: string; reason: 'not_found' | 'disabled' | 'already' | 'synced' | 'other_org' }[];
};

export type TeamAdminRow = {
  teamId: Id;
  name: Bi;
  adminIds: Id[];
  people: number;
  groups: number;
  builders: number;
};

export type AccessLayer = {
  id: 'baseline' | 'team' | 'agent' | 'person' | 'policy';
  name: Bi;
  outcome: 'allowed' | 'blocked' | 'approval';
  detail: Bi;
  version: string;
};

export type CheckAction = { id: Id; agentId: Id; name: Bi; itemId: Id };

export type AccessCheck = {
  personId: Id;
  agentId: Id;
  action: CheckAction;
  layers: AccessLayer[];
  outcome: 'allowed' | 'blocked' | 'approval';
  decidedBy?: AccessLayer['id'];
  autonomy: { value: Bi; from: Bi };
  budget: { pool: Bi; poolLeft: number; personalCap: number; personalLeft: number };
  personAccess: EffectiveAccess;
  checkedAt: ISODate;
  scopeVersions: { name: Bi; version: string }[];
  /** S21.7: the agent's scope is above its builder's own access, so its next release is refused. */
  builderGap?: { builder: Bi; builderLevel: Bi | null; agentLevel: Bi };
  names: { person: Bi; agent: Bi; owner: Bi };
};

export type BuildingRights = {
  subjects: { id: Id; type: 'group' | 'person'; name: Bi; members: number; teamId?: Id }[];
  /** subject -> item -> value (true, level string key, or null). */
  values: Record<Id, Record<Id, boolean | string | null>>;
  sources: Record<Id, Record<Id, { source: 'group' | 'override' | 'temporary' | 'block' | 'role'; text?: Bi }>>;
  approvalRules: { id: Id; name: Bi; on: boolean }[];
  /** A12.4: people who lost build or publish rights, with agents still live. */
  keptLive: { agentId: Id; personId: Id; since: ISODate }[];
};

export type PersonDetail = {
  person: PersonRow;
  groups: { group: PeopleGroup; direct: boolean; path: Bi[] }[];
  access: EffectiveAccess[];
  holdings: Holding[];
  moved: Holding[];
  manager?: PersonRecord;
  deputy?: PersonRecord;
  history: ChangeRecord[];
  /** Names of people and groups referenced on the page. */
  names: Record<Id, Bi>;
};

export type GroupRow = PeopleGroup & { direct: number; nested: number; assigned: number; depth: number; children: Id[] };

export type GroupDetail = {
  group: GroupRow;
  members: { person: PersonRecord; direct: boolean; via?: Bi[] }[];
  owners: PersonRecord[];
  parents: PeopleGroup[];
  children: PeopleGroup[];
  assignments: Assignment[];
  references: { id: Id; kind: 'scope' | 'assignment' | 'approval_rule' | 'share' | 'budget' | 'building'; name: Bi; detail: Bi }[];
};
