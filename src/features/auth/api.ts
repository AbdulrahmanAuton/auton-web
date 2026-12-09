import { ApiError, forcedState, mock, mutate, newId } from '../../api/mock';
import { PEOPLE } from '../../api/fixtures/people';
import { ORGS } from '../../api/fixtures/org';
import type { Id, Role } from '../../api/types';
import type { Bi } from '../../lib/i18n';
import {
  AUTON_DOMAIN, CONTACTS, DEVICES, DOMAINS, GRANTS, INVITES, LINKS, RUN_IDENTITY, SSO, SSO_HISTORY,
} from './fixtures';
import type {
  AccessGrant, Discovery, LinkCheck, RoleMapping, SessionDevice, SessionPolicy, SignInOutcome, SsoConnection, SsoTestStep,
} from './types';

/** Typed access to identity, sessions, SSO and FDE grants. Mock today; the identity service later. */

const H = 3600e3;
const param = (k: string) => new URLSearchParams(window.location.search).get(k);
/** QA: ?idp=down makes the identity provider unreachable; ?case=failing|expired|last_admin|not_set picks an SSO state. */
export const idpDown = () => param('idp') === 'down';
export const ssoCase = () => param('case');

let sso: SsoConnection[] = structuredClone(SSO);
let grants: AccessGrant[] = structuredClone(GRANTS);
let devices: SessionDevice[] = structuredClone(DEVICES);
const history = structuredClone(SSO_HISTORY);

export const providerLabel = (orgId: Id) => sso.find((s) => s.orgId === orgId)?.providerName ?? 'Auton';
export const orgName = (orgId: Id): Bi => ORGS.find((o) => o.id === orgId)?.name ?? { en: orgId, ar: orgId };
export const contactFor = (orgId: Id) => CONTACTS.find((c) => c.orgId === orgId) ?? CONTACTS[0];

/* ---------------------------------------------------------------- sign in */

export async function discover(email: string): Promise<Discovery> {
  return mock<Discovery>(() => {
    const domain = email.trim().toLowerCase().split('@')[1] ?? '';
    if (domain === AUTON_DOMAIN) return { kind: 'auton', providerName: 'Auton' };
    const orgId = DOMAINS[domain];
    const org = ORGS.find((o) => o.id === orgId);
    const conn = sso.find((s) => s.orgId === orgId);
    if (!org || !conn) return { kind: 'unknown', domain };
    return { kind: 'org', orgId: org.id, orgName: org.name, provider: conn.provider, providerName: conn.providerName, protocol: conn.protocol };
  }, { ms: 350 });
}

/** The round trip to the identity provider and back (mock of redirect plus callback). */
export async function signInWithIdp(email: string, orgId: Id | 'auton', linkOrg?: string | null): Promise<SignInOutcome> {
  await new Promise((r) => setTimeout(r, 900));
  const st = forcedState();
  if (st === 'offline') throw new ApiError('offline');
  const conn = sso.find((s) => s.orgId === orgId);
  if (orgId !== 'auton' && (idpDown() || st === 'error' || conn?.health === 'down')) return { kind: 'idp_unreachable', orgId };
  const person = PEOPLE.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
  const home = orgId === 'auton' ? 'org_rf' : orgId;
  if (!person) return { kind: 'no_access', reason: 'not_provisioned', orgId: home };
  if (person.status === 'suspended') return { kind: 'no_access', reason: 'suspended', orgId: home };
  if (person.status === 'deprovisioned') return { kind: 'no_access', reason: 'deprovisioned', orgId: home };
  if (linkOrg && orgId !== 'auton' && linkOrg !== orgId) return { kind: 'wrong_org', signedInOrgId: orgId, linkOrgId: linkOrg, personId: person.id };
  return { kind: 'ok', personId: person.id, firstSignIn: person.status === 'invited' };
}

/** After sign-in: does the linked item still exist and can this person see it (M1.2, M1.8)? */
export async function checkLink(next: string): Promise<LinkCheck> {
  return mock<LinkCheck>(() => LINKS[next.split('?')[0]] ?? { kind: 'ok', path: next }, { ms: 300 });
}

/** Break-glass sign-in (D3 stand-in): an emergency account, a second factor and a reason, all recorded. */
export type EmergencyResult =
  | { kind: 'ok'; ledgerId: string; notified: Bi[]; endsAt: string }
  | { kind: 'sso_up' }
  | { kind: 'bad_code'; triesLeft: number }
  | { kind: 'locked' }
  | { kind: 'unknown_account' };
let emergencyTries = 3;
export async function emergencySignIn(input: { account: string; secret: string; code: string; reason: string }): Promise<EmergencyResult> {
  return mutate<EmergencyResult>(() => {
    if (!idpDown()) return { kind: 'sso_up' };
    const acct = sso[0].breakGlass.find((b) => b.account === input.account.trim().toLowerCase());
    if (!acct) return { kind: 'unknown_account' };
    if (emergencyTries <= 0) return { kind: 'locked' };
    if (input.code === '111111' || input.secret.length < 8) {
      emergencyTries -= 1;
      return emergencyTries <= 0 ? { kind: 'locked' } : { kind: 'bad_code', triesLeft: emergencyTries };
    }
    history.unshift({ id: newId('l'), at: new Date().toISOString(), actor: acct.holder, actorKind: 'person', sentence: { en: `${acct.holder.en} signed in with the emergency route.`, ar: `دخلت ${acct.holder.ar} عبر مسار الطوارئ.` }, reason: { en: input.reason, ar: input.reason } });
    return { kind: 'ok', ledgerId: 'LED-20261209-0412', notified: [{ en: 'Omar Alqahtani', ar: 'عمر القحطاني' }], endsAt: new Date(Date.now() + H).toISOString() };
  }, 1100);
}

/* ---------------------------------------------------------------- invites */

export async function getInvite(token: string) {
  return mock(() => {
    const inv = INVITES.find((i) => i.token === token);
    if (!inv) throw new ApiError('not_found');
    return inv;
  });
}

/* ---------------------------------------------------------------- sessions */

export async function listSessions(): Promise<SessionDevice[]> {
  return mock(() => devices, { empty: devices.filter((d) => d.current) });
}
export async function endSession(id: Id) {
  return mutate(() => { devices = devices.filter((d) => d.id !== id); return devices; });
}
export async function endOtherSessions() {
  return mutate(() => { const n = devices.filter((d) => !d.current).length; devices = devices.filter((d) => d.current); return n; });
}
export const lastSignInAgoMs = () => 2.1 * H;

/* ---------------------------------------------------------------- SSO */

export async function getSso(orgId: Id): Promise<SsoConnection | null> {
  const c = ssoCase();
  return mock<SsoConnection | null>(() => {
    const conn = sso.find((s) => s.orgId === orgId);
    if (!conn || c === 'not_set') return null;
    const out = structuredClone(conn);
    if (c === 'failing') {
      out.health = 'down'; out.healthSince = new Date(Date.now() - 0.7 * H).toISOString();
      out.certificate.expiresAt = new Date(Date.now() - 7 * 24 * H).toISOString();
      out.lastTest = { ...out.lastTest, at: new Date(Date.now() - 0.6 * H).toISOString(), passed: false };
    }
    if (c === 'last_admin') out.mappings = out.mappings.map((m) => (m.id === 'm_1' ? { ...m, members: 1 } : m));
    return out;
  }, { empty: null });
}

export function testSteps(failing: boolean): SsoTestStep[] {
  return [
    { id: 'reach', title: { en: 'Reach the identity provider', ar: 'الوصول إلى مزوّد الهوية' }, state: 'done' },
    { id: 'cert', title: { en: 'Check the signing certificate', ar: 'التحقق من شهادة التوقيع' }, state: failing ? 'error' : 'done', detail: failing ? { en: 'Certificate expired 2 Dec. Upload the new certificate from the identity provider.', ar: 'انتهت الشهادة في 2 ديسمبر. ارفع الشهادة الجديدة من مزوّد الهوية.' } : undefined },
    { id: 'signin', title: { en: 'Sign in a test account', ar: 'دخول حساب اختباري' }, state: failing ? 'upcoming' : 'done' },
    { id: 'claims', title: { en: 'Receive email, name and groups', ar: 'استلام البريد والاسم والمجموعات' }, state: failing ? 'upcoming' : 'done', detail: failing ? undefined : { en: '3 groups matched a role mapping', ar: 'طابقت 3 مجموعات ربطًا بدور' } },
    { id: 'roles', title: { en: 'Grant roles from mappings', ar: 'منح الأدوار من الربط' }, state: failing ? 'upcoming' : 'done' },
  ];
}

export async function runSsoTest(orgId: Id): Promise<{ passed: boolean; steps: SsoTestStep[]; at: string }> {
  return mutate(() => {
    const failing = ssoCase() === 'failing';
    const conn = sso.find((s) => s.orgId === orgId);
    const at = new Date().toISOString();
    if (conn) conn.lastTest = { at, by: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, passed: !failing };
    return { passed: !failing, steps: testSteps(failing), at };
  }, 1600);
}

/** Active admins after a mapping change. A2.7: refuse anything that leaves none. */
export function adminsAfter(mappings: RoleMapping[]): number {
  const direct = PEOPLE.filter((p) => p.status === 'active' && p.roles.includes('admin') && p.source === 'manual').length;
  return direct + mappings.filter((m) => m.role === 'admin' && m.status === 'ok').reduce((n, m) => n + m.members, 0);
}

export async function saveMapping(orgId: Id, mapping: RoleMapping | { id?: undefined; group: string; role: Role }) {
  return mutate(() => {
    const conn = sso.find((s) => s.orgId === orgId)!;
    const next = mapping.id
      ? conn.mappings.map((m) => (m.id === mapping.id ? { ...m, ...mapping } as RoleMapping : m))
      : [...conn.mappings, { id: newId('m'), group: mapping.group, groupId: newId('grp'), role: mapping.role, members: 0, status: 'ok' as const, syncedAt: new Date().toISOString() }];
    if (adminsAfter(next) === 0) throw new ApiError('conflict', 'last_admin');
    conn.mappings = next;
    return next;
  });
}

export async function deleteMapping(orgId: Id, id: Id) {
  return mutate(() => {
    const conn = sso.find((s) => s.orgId === orgId)!;
    const next = conn.mappings.filter((m) => m.id !== id);
    if (adminsAfter(next) === 0) throw new ApiError('conflict', 'last_admin');
    conn.mappings = next;
    return next;
  });
}

export async function confirmRename(orgId: Id, id: Id) {
  return mutate(() => {
    const conn = sso.find((s) => s.orgId === orgId)!;
    conn.mappings = conn.mappings.map((m) => (m.id === id && m.renamedTo ? { ...m, group: m.renamedTo, renamedTo: undefined, status: 'ok' } : m));
    return conn.mappings;
  });
}

export async function checkDomain(orgId: Id, domain: string) {
  return mutate(() => {
    const d = sso.find((s) => s.orgId === orgId)!.domains.find((x) => x.domain === domain)!;
    return d.status === 'verified' ? 'verified' as const : 'not_found' as const;
  }, 1200);
}

export async function addDomain(orgId: Id, domain: string) {
  return mutate(() => {
    const conn = sso.find((s) => s.orgId === orgId)!;
    if (conn.domains.some((d) => d.domain === domain)) throw new ApiError('conflict', 'exists');
    conn.domains.push({ domain, status: 'pending', txt: `auton-verify=rf-${Math.random().toString(16).slice(2, 12)}`, addedBy: { en: 'Noura Alharbi', ar: 'نورة الحربي' } });
    return conn.domains;
  });
}

export async function rotateScimToken(orgId: Id) {
  return mutate(() => {
    const conn = sso.find((s) => s.orgId === orgId)!;
    conn.scim.tokenId = `scim_tok_${Math.random().toString(16).slice(2, 6)}…${Math.random().toString(16).slice(2, 6)}`;
    conn.scim.tokenCreatedAt = new Date().toISOString();
    return conn.scim;
  });
}

export async function saveSettings(orgId: Id, patch: { policy?: SessionPolicy; provisioning?: 'scim' | 'first_sign_in' }) {
  return mutate(() => {
    const conn = sso.find((s) => s.orgId === orgId)!;
    if (patch.policy) conn.policy = patch.policy;
    if (patch.provisioning) conn.provisioning = patch.provisioning;
    return conn;
  }, 900);
}

export async function getRunIdentity() {
  return mock(() => RUN_IDENTITY);
}

export async function getSsoHistory() {
  return mock(() => history, { empty: [] });
}

/** Wizard: turn on a new connection. Mock only stores the provider choice. */
export async function turnOnSso(orgId: Id, input: { provider: SsoConnection['provider']; providerName: string; protocol: 'oidc' | 'saml' }) {
  return mutate(() => {
    const conn = sso.find((s) => s.orgId === orgId);
    if (conn) Object.assign(conn, input, { health: 'connected' });
    return true;
  }, 1200);
}

/* ---------------------------------------------------------------- FDE access */

export async function listGrants(view: { fdeId?: Id; orgId?: Id }) {
  return mock(() => grants.filter((g) => (view.fdeId ? g.fdeId === view.fdeId : true) && (view.orgId ? g.orgId === view.orgId : true)), { empty: [] });
}

export async function getGrant(id: Id) {
  return mock(() => {
    const g = grants.find((x) => x.id === id);
    if (!g) throw new ApiError('not_found');
    return g;
  });
}

export async function requestAccess(input: { orgId: Id; scope: string; reason: string; days: number }) {
  return mutate(() => {
    if (grants.some((g) => g.fdeId === 'p_fde_ali' && g.orgId === input.orgId && (g.status === 'pending' || g.status === 'granted'))) throw new ApiError('conflict', 'open');
    const g: AccessGrant = {
      id: newId('g'), fdeId: 'p_fde_ali', fdeName: { en: 'Ali Hassan', ar: 'علي حسن' }, orgId: input.orgId, days: input.days,
      scope: { en: input.scope, ar: input.scope }, reason: { en: input.reason, ar: input.reason }, requestedAt: new Date().toISOString(), status: 'pending',
    };
    grants = [g, ...grants];
    return g;
  });
}

export async function requestExtension(id: Id, days: number, reason: string) {
  return mutate(() => {
    grants = grants.map((g) => (g.id === id ? { ...g, extension: { days, reason: { en: reason, ar: reason }, requestedAt: new Date().toISOString(), status: 'pending' } } : g));
    return grants.find((g) => g.id === id)!;
  });
}

export async function withdrawRequest(id: Id) {
  return mutate(() => { grants = grants.filter((g) => g.id !== id); return true; });
}

const ADMIN = { en: 'Noura Alharbi', ar: 'نورة الحربي' };
export async function decideGrant(id: Id, decision: 'grant' | 'decline', opts: { days?: number; reason?: string }) {
  return mutate(() => {
    const now = Date.now();
    grants = grants.map((g) => {
      if (g.id !== id) return g;
      if (decision === 'decline') return { ...g, status: 'declined', decidedBy: ADMIN, decidedAt: new Date(now).toISOString(), adminReason: { en: opts.reason ?? '', ar: opts.reason ?? '' } };
      const days = opts.days ?? g.days;
      return { ...g, status: 'granted', days, decidedBy: ADMIN, decidedAt: new Date(now).toISOString(), startsAt: new Date(now).toISOString(), endsAt: new Date(now + days * 24 * H).toISOString(), actions: 0 };
    });
    return grants.find((g) => g.id === id)!;
  });
}

export async function decideExtension(id: Id, approve: boolean, reason?: string) {
  return mutate(() => {
    grants = grants.map((g) => {
      if (g.id !== id || !g.extension) return g;
      if (!approve) return { ...g, extension: { ...g.extension, status: 'declined', adminReason: { en: reason ?? '', ar: reason ?? '' } } };
      return { ...g, endsAt: new Date(new Date(g.endsAt!).getTime() + g.extension.days * 24 * H).toISOString(), extension: { ...g.extension, status: 'approved' } };
    });
    return grants.find((g) => g.id === id)!;
  });
}

export async function revokeGrant(id: Id, reason: string) {
  return mutate(() => {
    grants = grants.map((g) => (g.id === id ? { ...g, status: 'revoked', endsAt: new Date().toISOString(), adminReason: { en: reason, ar: reason }, decidedBy: ADMIN } : g));
    return grants.find((g) => g.id === id)!;
  });
}
