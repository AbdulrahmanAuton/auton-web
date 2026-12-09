import { useEffect, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Languages, Moon, Sun, Users } from 'lucide-react';
import {
  AppShell, Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarMenu,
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

  const visible = allNav().filter((i) => !i.roles || has(...i.roles));
  const activeId = [...visible].sort((a, b) => b.path.length - a.path.length).find((i) => pathname === i.path || pathname.startsWith(i.path + '/'))?.id;

  const sidebar = (
    <Sidebar collapsible="icon" label={t('Main navigation', 'التنقل الرئيسي')}>
      <SidebarHeader>
        <WorkspaceSwitcher
          locale={lang} label={t('Organisation', 'المنظمة')}
          workspaces={orgs.filter((o) => has('fde') || o.id === org.id).map((o) => ({ id: o.id, name: bi(o.name), detail: o.plan === 'pilot' ? t('Pilot', 'تجريبي') : o.domain }))}
          value={org.id} onValueChange={switchOrg}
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
    </AppShell>
  );
}
