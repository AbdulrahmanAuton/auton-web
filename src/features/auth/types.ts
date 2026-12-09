import type { Id, ISODate, Role } from '../../api/types';
import type { Bi } from '../../lib/i18n';

/** Identity provider as configured for an organisation (D1 stand-in: provider-neutral, OIDC or SAML). */
export type IdpProvider = 'entra' | 'okta' | 'google' | 'oidc' | 'saml' | 'auton';
export type IdpHealth = 'connected' | 'degraded' | 'down' | 'not_set';

/** Result of email domain discovery on the sign-in page. */
export type Discovery =
  | { kind: 'org'; orgId: Id; orgName: Bi; provider: IdpProvider; providerName: string; protocol: 'oidc' | 'saml' }
  | { kind: 'auton'; providerName: string }
  | { kind: 'unknown'; domain: string };

/** What the identity provider round trip returns (mock of the callback). */
export type SignInOutcome =
  | { kind: 'ok'; personId: Id; firstSignIn?: boolean }
  | { kind: 'idp_unreachable'; orgId: Id }
  | { kind: 'no_access'; reason: NoAccessReason; orgId: Id }
  | { kind: 'wrong_org'; signedInOrgId: Id; linkOrgId: Id; personId: Id };

export type NoAccessReason = 'not_provisioned' | 'suspended' | 'deprovisioned';

export type OrgContact = { orgId: Id; name: Bi; title: Bi; email: string };

/** Where a deep link points after sign-in (M1.2, M1.8). */
export type LinkCheck =
  | { kind: 'ok'; path: string }
  | { kind: 'decided'; by: Bi; at: ISODate }
  | { kind: 'deleted'; at: ISODate }
  | { kind: 'hidden' };

export type Invite = {
  token: string; orgId: Id; email: string; name: Bi; invitedBy: Bi; at: ISODate; expiresAt: ISODate;
  status: 'valid' | 'expired' | 'used' | 'revoked'; personId?: Id;
};

export type SessionDevice = {
  id: Id; personId: Id; browser: string; os: string; city: Bi; kind: 'browser' | 'phone' | 'teams';
  signedInAt: ISODate; lastActiveAt: ISODate; endsAt: ISODate; current?: boolean; emergency?: boolean;
};

export type SessionPolicy = { idleMinutes: number; maxHours: number; reauthMinutes: number };

export type DomainRecord = { domain: string; status: 'verified' | 'pending' | 'failed'; verifiedAt?: ISODate; txt: string; addedBy: Bi };

export type RoleMapping = {
  id: Id; group: string; groupId: string; role: Role; members: number;
  status: 'ok' | 'deleted' | 'renamed'; renamedTo?: string; syncedAt: ISODate;
};

export type ProvisioningEvent = {
  id: Id; personName: Bi; email: string; change: 'created' | 'updated' | 'deactivated' | 'suspended' | 'first_sign_in' | 'failed';
  source: 'scim' | 'first_sign_in'; at: ISODate; detail?: Bi;
};

export type BreakGlassAccount = { id: Id; account: string; holder: Bi; factor: Bi; lastUsedAt?: ISODate; status: 'ready' | 'locked' };

export type SsoTestStep = { id: string; title: Bi; state: 'done' | 'error' | 'upcoming' | 'skipped'; detail?: Bi };

export type SsoConnection = {
  orgId: Id;
  provider: IdpProvider; providerName: string; protocol: 'oidc' | 'saml';
  health: IdpHealth; healthSince?: ISODate;
  issuer: string; clientId: string; redirectUri: string; metadataUrl?: string;
  certificate: { thumbprint: string; expiresAt: ISODate };
  secretExpiresAt: ISODate;
  lastTest: { at: ISODate; by: Bi; passed: boolean };
  domains: DomainRecord[];
  provisioning: 'scim' | 'first_sign_in';
  scim: { tokenId: string; tokenCreatedAt: ISODate; lastSyncAt: ISODate; people: number; groups: number; errors: number };
  policy: SessionPolicy;
  mappings: RoleMapping[];
  events: ProvisioningEvent[];
  breakGlass: BreakGlassAccount[];
};

export type RunIdentityException = {
  id: Id; agentId: Id; agentName: Bi; owner: Bi; access: Bi; scope: Bi; approvedAt: ISODate; expiresAt: ISODate;
};
export type RunIdentityRefusal = { id: Id; runId: string; agentName: Bi; actingFor: Bi; reason: Bi; at: ISODate };
export type RunIdentity = {
  lifeMinutes: number; issued24h: number; refused24h: number; checkedAt: ISODate;
  exceptions: RunIdentityException[]; refusals: RunIdentityRefusal[];
};

export type AuditEntry = { id: Id; at: ISODate; actor: Bi; actorKind: 'person' | 'agent'; sentence: Bi; reason?: Bi };

/** FDE access (D4 stand-in: Auton SSO plus a time-limited grant approved by the customer admin). */
export type GrantStatus = 'pending' | 'granted' | 'declined' | 'expired' | 'revoked' | 'ended';
export type AccessGrant = {
  id: Id; fdeId: Id; fdeName: Bi; orgId: Id; scope: Bi; reason: Bi; days: number;
  requestedAt: ISODate; status: GrantStatus;
  decidedBy?: Bi; decidedAt?: ISODate; adminReason?: Bi;
  startsAt?: ISODate; endsAt?: ISODate;
  extension?: { days: number; reason: Bi; requestedAt: ISODate; status: 'pending' | 'approved' | 'declined'; adminReason?: Bi };
  actions?: number;
  drafts?: { id: Id; title: Bi; kind: Bi; savedAt: ISODate }[];
};
