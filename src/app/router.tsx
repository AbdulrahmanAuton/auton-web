import { createBrowserRouter, Navigate, useLocation, type RouteObject } from 'react-router';
import type { ReactNode } from 'react';
import { ErrorState } from '@auton/ui';
import type { FeatureRoute } from './feature';
import { FEATURES } from './registry';
import { useSession } from './session';
import { Shell } from './Shell';
import { useLang, useT } from '../lib/i18n';

/** Signed out: send to sign in and come back to the same place (M1: lands where they meant to go). */
function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const loc = useLocation();
  if (!user) return <Navigate to={`/sign-in?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <>{children}</>;
}

function Denied() {
  const lang = useLang();
  const t = useT();
  return (
    <Shell title={t('No access', 'لا توجد صلاحية')}>
      <h1 className="sr-only">{t('No access', 'لا توجد صلاحية')}</h1>
      <ErrorState kind="permission" locale={lang} contact={{ name: t('your Auton admin', 'مسؤول أوتون لديك') }} />
    </Shell>
  );
}

function Guard({ r }: { r: FeatureRoute }) {
  const { has } = useSession();
  if (r.roles && !has(...r.roles)) return <Denied />;
  return <>{r.element}</>;
}

function NotFound() {
  const lang = useLang();
  const t = useT();
  return (
    <Shell title={t('Not found', 'غير موجود')}>
      <h1 className="sr-only">{t('Not found', 'غير موجود')}</h1>
      <ErrorState kind="not-found" locale={lang} link={{ label: t('Go to inbox', 'الذهاب إلى الوارد'), href: '/inbox' }} />
    </Shell>
  );
}

function Home() {
  const { has } = useSession();
  return <Navigate to={has('admin') ? '/admin' : has('fde') ? '/fde' : has('builder') ? '/build' : has('auditor') ? '/audit' : '/inbox'} replace />;
}

/** Review tooling: scripts/capture.mjs reads the screen list from here. */
function ScreenList() {
  const list = FEATURES.flatMap((f) => f.screens.map((s) => ({ ...s, segment: s.segment ?? f.segment, feature: f.id })));
  (window as unknown as { __SCREENS: unknown }).__SCREENS = list;
  return <pre data-screens>{JSON.stringify(list, null, 1)}</pre>;
}

const routes: RouteObject[] = [
  { path: '/__screens', element: <ScreenList /> },
  ...FEATURES.flatMap((f) => f.routes).map((r): RouteObject => ({
    path: r.path,
    element: r.public ? r.element : <RequireAuth><Guard r={r} /></RequireAuth>,
  })),
  { path: '/', element: <RequireAuth><Home /></RequireAuth> },
  { path: '*', element: <RequireAuth><NotFound /></RequireAuth> },
];

export const router = createBrowserRouter(routes);
