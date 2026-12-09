import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { PEOPLE } from '../api/fixtures/people';
import { ORGS } from '../api/fixtures/org';
import type { Org, Person, Role } from '../api/types';

/** Mock session. The real one comes from the identity provider (S1); screens only use this hook. */
type Session = {
  user: Person | null;
  org: Org;
  orgs: Org[];
  /** Effective roles of the signed-in person (everyone is also a business user). */
  roles: Role[];
  has: (...r: Role[]) => boolean;
  signIn: (personId?: string, next?: string, orgId?: string) => void;
  signOut: () => void;
  /** Demo only: view the console as another person. */
  switchPerson: (personId: string) => void;
  switchOrg: (orgId: string) => void;
};

const Ctx = createContext<Session | null>(null);
const KEY = 'auton-session';

function load(): { personId: string | null; orgId: string } {
  try { return { personId: null, orgId: 'org_rf', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { personId: null, orgId: 'org_rf' }; }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(load);
  const save = useCallback((s: typeof state) => { setState(s); localStorage.setItem(KEY, JSON.stringify(s)); }, []);
  const value = useMemo<Session>(() => {
    const user = PEOPLE.find((p) => p.id === state.personId) ?? null;
    const roles = user?.roles ?? [];
    return {
      user, roles, orgs: ORGS,
      org: ORGS.find((o) => o.id === state.orgId) ?? ORGS[0],
      has: (...r) => r.some((x) => roles.includes(x)),
      signIn: (personId = 'p_noura', next, orgId) => { save({ ...state, personId, orgId: orgId ?? state.orgId }); if (next) window.history.replaceState(null, '', next); },
      signOut: () => save({ ...state, personId: null }),
      switchPerson: (personId) => save({ ...state, personId }),
      switchOrg: (orgId) => save({ ...state, orgId }),
    };
  }, [state, save]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
}
