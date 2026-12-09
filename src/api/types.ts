import type { Bi } from '../lib/i18n';

/** Shared domain types. Features add their own types in src/features/<area>/types.ts; only types used by
 *  more than one area live here. Shapes follow the requirements (D5: four roles; everyone signed in is a
 *  business user; approver, owner, reviewer and deputy are links to an item, not roles). */

export type Role = 'builder' | 'team_admin' | 'admin' | 'auditor' | 'fde';
export const ROLES: Role[] = ['builder', 'team_admin', 'admin', 'auditor', 'fde'];

export type Id = string;
export type ISODate = string;

export type Org = {
  id: Id; name: Bi; domain: string;
  region: 'me-central-1' | 'me-central-2' | 'eu-west-1';
  plan: 'pilot' | 'enterprise';
  idp: { provider: 'entra' | 'okta' | 'google' | 'none'; protocol: 'oidc' | 'saml'; scim: boolean; status: 'connected' | 'degraded' | 'down' | 'not_set' };
};

export type Person = {
  id: Id; name: Bi; email: string; title: Bi; teamId: Id;
  roles: Role[]; status: 'active' | 'invited' | 'suspended' | 'deprovisioned';
  source: 'idp' | 'manual';
  managerId?: Id; deputyId?: Id; lastSeen?: ISODate;
};

export type Team = { id: Id; name: Bi; adminIds: Id[] };

export type Group = {
  id: Id; name: Bi; description?: Bi; source: 'idp' | 'auton';
  memberIds: Id[]; parentId?: Id; ownerId: Id;
};

export type AgentStatus = 'draft' | 'testing' | 'published' | 'paused' | 'archived';
export type RiskLevel = 'low' | 'medium' | 'high';

export type Agent = {
  id: Id; name: Bi; purpose: Bi; ownerId: Id; teamId: Id; builderId: Id;
  status: AgentStatus; risk: RiskLevel; version: string;
  kind: 'assistant' | 'worker' | 'composite' | 'external';
  connectorIds: Id[]; lastRun?: ISODate; runs7d: number; spend30d: number;
};

export type Connector = { id: Id; name: string; system: string; status: 'connected' | 'degraded' | 'disconnected'; ownerId: Id };

/** A forced UI state for QA: add ?state=<name> to any URL. */
export type ForcedState = 'loading' | 'empty' | 'error' | 'denied' | 'stale' | 'partial' | 'offline' | 'first_use';
