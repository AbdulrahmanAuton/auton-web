import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Languages, Moon, Sun, Users } from 'lucide-react';
import {
  AppShell, Dialog, Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarMenu,
  SidebarMenuButton, SidebarMenuItem, SidebarRail, UserMenu, WorkspaceSwitcher, type BreadcrumbItem,
} from '@auton/ui';
import { NAV_SECTIONS, type NavItem } from './feature';
import { FEATURES } from './registry';
import { useSession } from './session';
import { setLang, setTheme, useBi, useLang, useT, useTheme } from '../lib/i18n';
import { PEOPLE } from '../api/fixtures/people';

const allNav = (): NavItem[] => FEATURES.flatMap((f) => f.nav ?? []).sort((a, b) => a.order - b.order);

/** Count hooks run unconditionally per item so hook order is stable. */
function NavButton({ item, active, onGo }: { item: NavItem; active: boolean; onGo: (path: string) => void }) {
  const bi = useBi();
  const c = item.useCount?.();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        icon={item.icon} href={item.path} isActive={active} count={c?.count} countLabel={c?.label ? bi(c.label) : undefined}
        onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onGo(item.path); }}
      >
        {bi(item.label)}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** The console frame for every signed-in screen: sidebar from the feature registry, workspace, user menu. */
export function Shell({ title, breadcrumbs, barEnd, width = 'wide', children }: {
  title: string; breadcrumbs?: BreadcrumbItem[]; barEnd?: ReactNode; width?: 'reading' | 'wide' | 'full'; children: ReactNode;
}) {
  const { user, org, orgs, has, signOut, switchOrg, switchPerson } = useSession();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const lang = useLang();
  const theme = useTheme();
  const t = useT();
  const bi = useBi();
  useEffect(() => { document.title = `${title} · Auton`; }, [title]);
  useIdleTimeout();
  useInAppLinks();
  // F1.3: an FDE switching customer confirms first; every action after it is recorded under the new grant.
  const [pendingOrg, setPendingOrg] = useState<string | null>(null);
  const requestOrg = (id: string) => { if (id === org.id) return; if (has('fde')) setPendingOrg(id); else switchOrg(id); };
  const pending = orgs.find((o) => o.id === pendingOrg);

  const visible = allNav().filter((i) => !i.roles || has(...i.roles));
  const activeId = [...visible].sort((a, b) => b.path.length - a.path.length).find((i) => pathname === i.path || pathname.startsWith(i.path + '/'))?.id;

  const sidebar = (
    <Sidebar collapsible="icon" label={t('Main navigation', 'التنقل الرئيسي')}>
      <SidebarHeader>
        <WorkspaceSwitcher
          locale={lang} label={t('Organisation', 'المنظمة')}
          workspaces={orgs.filter((o) => has('fde') || o.id === org.id).map((o) => ({ id: o.id, name: bi(o.name), detail: o.plan === 'pilot' ? t('Pilot', 'تجريبي') : o.domain }))}
          value={org.id} onValueChange={requestOrg}
          onManage={has('admin') ? () => nav('/settings/organisation') : undefined}
        />
      </SidebarHeader>
      <SidebarContent>
        {NAV_SECTIONS.map((s) => {
          const items = visible.filter((i) => i.section === s.id);
          if (!items.length) return null;
          return (
            <SidebarGroup key={s.id}>
              {s.id !== 'work' && <SidebarGroupLabel>{bi(s.label)}</SidebarGroupLabel>}
              <SidebarMenu>{items.map((i) => <NavButton key={i.id} item={i} active={i.id === activeId} onGo={nav} />)}</SidebarMenu>
            </SidebarGroup>
          );
        })}
      </SidebarContent>
      <SidebarFooter>
        {user && (
          <UserMenu
            locale={lang} name={bi(user.name)} detail={user.email}
            onProfile={() => nav('/me')} onDeputy={() => nav('/me/deputy')}
            onSignOut={() => { signOut(); nav('/signed-out'); }}
            items={[
              { id: 'theme', label: theme === 'dark' ? t('Light theme', 'المظهر الفاتح') : t('Dark theme', 'المظهر الداكن'), icon: theme === 'dark' ? Sun : Moon, onSelect: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
              { id: 'lang', label: lang === 'ar' ? 'English' : 'العربية', icon: Languages, onSelect: () => setLang(lang === 'ar' ? 'en' : 'ar') },
              ...(import.meta.env.DEV || new URLSearchParams(location.search).has('demo') ? PEOPLE.filter((p) => p.status === 'active').slice(0, 8).map((p) => ({
                id: `as_${p.id}`, label: `${t('View as', 'العرض باسم')} ${bi(p.name)}`, icon: Users, onSelect: () => switchPerson(p.id),
              })) : []),
            ]}
          />
        )}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );

  return (
    <AppShell title={title} locale={lang} sidebar={sidebar} breadcrumbs={breadcrumbs} barEnd={barEnd} width={width} contentKey={pathname}>
      {children}
      <Dialog
        open={!!pending} onOpenChange={(o) => { if (!o) setPendingOrg(null); }}
        title={pending ? t(`Switch to ${pending.name.en}?`, `الانتقال إلى ${pending.name.ar}؟`) : ''}
        description={t('Open pages close. What you do next is recorded under your access grant for this customer.', 'تُغلق الصفحات المفتوحة، ويُسجَّل ما تفعله بعدها ضمن صلاحية الوصول الممنوحة لك لدى هذا العميل.')}
        confirmLabel={t('Switch customer', 'تبديل العميل')} cancelLabel={t('Cancel', 'إلغاء')}
        onConfirm={() => { if (pendingOrg) { switchOrg(pendingOrg); nav('/fde'); } }}
      />
    </AppShell>
  );
}

/** S1.4 and M1.7: after 30 minutes without input, send the person to session expired and keep their place.
 *  ?idle=<seconds> shortens it for review. */
/** Plain same-origin links (breadcrumbs, list rows, empty state actions) navigate in the app instead of reloading the page. */
function useInAppLinks() {
  const nav = useNavigate();
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith('/__')) return;
      if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
      e.preventDefault();
      nav(url.pathname + url.search + url.hash);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [nav]);
}

function useIdleTimeout() {
  const nav = useNavigate();
  const { pathname, search } = useLocation();
  useEffect(() => {
    const q = Number(new URLSearchParams(search).get('idle'));
    const ms = q > 0 ? q * 1000 : 30 * 60e3;
    let timer = window.setTimeout(fire, ms);
    function fire() { nav(`/session-expired?why=idle&draft=1&next=${encodeURIComponent(pathname + search)}`); }
    const reset = () => { window.clearTimeout(timer); timer = window.setTimeout(fire, ms); };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => { window.clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [nav, pathname, search]);
}
