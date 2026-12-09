import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Button, Dialog, InlineAlert, Link, ListRow, ListRowSkeleton, PageHeader, RelativeTime, SegmentedControl, StatusText, TextButton, useToast,
} from '@auton/ui';
import { Globe2, Monitor, Smartphone, MessagesSquare } from 'lucide-react';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { TEAMS } from '../../api/fixtures/org';
import type { Role } from '../../api/types';
import { Async, useApi } from '../../lib/query';
import { setLang, setTheme, useBi, useLang, useT, useTheme } from '../../lib/i18n';
import { endOtherSessions, endSession, idpDown, listSessions, providerLabel } from './api';
import type { SessionDevice } from './types';
import { Row, SectionTitle } from './ui';

export function useRoleWord() {
  const t = useT();
  return (r: Role | 'member') => ({
    member: t('Business user', 'مستخدم أعمال'), builder: t('Builder', 'باني وكلاء'), team_admin: t('Team admin', 'مسؤول فريق'),
    admin: t('Admin', 'مسؤول'), auditor: t('Auditor', 'مدقق'), fde: t('Auton FDE', 'مهندس Auton الميداني'),
  }[r]);
}

/** /me: profile from the identity provider, language and theme (M1.5), sessions, sign out (M1.4). */
export function MePage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const theme = useTheme();
  const nav = useNavigate();
  const role = useRoleWord();
  const { user, org, has } = useSession();
  const sessions = useApi(['sessions'], listSessions);
  if (!user) return null;
  const team = TEAMS.find((x) => x.id === user.teamId);
  const provider = has('fde') ? 'Auton' : providerLabel(org.id);
  const roles = [role('member'), ...user.roles.map(role)].join(', ');

  return (
    <Shell title={t('Profile', 'الملف الشخصي')} width="reading">
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')}
        title={bi(user.name)}
        description={bi(user.title)}
        facts={[
          { label: t('Email', 'البريد'), value: <bdi dir="ltr">{user.email}</bdi> },
          { label: t('Team', 'الفريق'), value: team ? bi(team.name) : t('None', 'لا يوجد') },
          { label: t('Roles', 'الأدوار'), value: roles },
        ]}
        actions={<Button variant="secondary" onClick={() => nav('/signed-out')}>{t('Sign out', 'تسجيل الخروج')}</Button>}
      />

      <SectionTitle>{t('Display', 'العرض')}</SectionTitle>
      <div>
        <Row label={t('Language', 'اللغة')}>
          <SegmentedControl tone="neutral" label={t('Language', 'اللغة')} value={lang} onValueChange={(v) => setLang(v as 'en' | 'ar')}
            options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} />
        </Row>
        <Row label={t('Theme', 'المظهر')}>
          <SegmentedControl tone="neutral" label={t('Theme', 'المظهر')} value={theme} onValueChange={(v) => setTheme(v as 'light' | 'dark')}
            options={[{ value: 'light', label: t('Light', 'فاتح') }, { value: 'dark', label: t('Dark', 'داكن') }]} />
        </Row>
      </div>

      <SectionTitle>{t('Account', 'الحساب')}</SectionTitle>
      <div>
        <Row label={t('Name, email and team', 'الاسم والبريد والفريق')}>
          <span className="text-fg-secondary">{t('Managed in ', 'تُدار في ')}<bdi dir="ltr">{provider}</bdi></span>
        </Row>
        <Row label={t('Sessions', 'الجلسات')}>
          {sessions.isLoading ? <span className="text-fg-tertiary">{t('Loading', 'جارٍ التحميل')}</span>
            : sessions.data ? <span className="tabular-nums">{t(`${sessions.data.length} signed in`, `${sessions.data.length} جلسات نشطة`)}</span> : null}
          <Link standalone href="/me/sessions" onClick={(e) => { e.preventDefault(); nav('/me/sessions'); }}>{t('Manage sessions', 'إدارة الجلسات')}</Link>
        </Row>
        <Row label={t('Deputy', 'النائب')}>
          {user.deputyId ? <span className="text-fg-secondary">{t('Named', 'معيَّن')}</span> : <span className="text-fg-tertiary">{t('None', 'لا يوجد')}</span>}
          <Link standalone href="/me/deputy" onClick={(e) => { e.preventDefault(); nav('/me/deputy'); }}>{t('Set deputy', 'تعيين نائب')}</Link>
        </Row>
      </div>
    </Shell>
  );
}

const icon = (d: SessionDevice) => (d.kind === 'phone' ? Smartphone : d.kind === 'teams' ? MessagesSquare : Monitor);

/** /me/sessions: devices, sign out one or all others (S1.4 idle end, S1.5 outage keeps sessions to their normal end). */
export function SessionsPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const { show: toast } = useToast();
  const { org } = useSession();
  const q = useApi(['sessions'], listSessions);
  const [confirm, setConfirm] = useState(false);
  const [ending, setEnding] = useState<string>();

  const others = q.data?.filter((d) => !d.current) ?? [];
  const end = async (d: SessionDevice) => {
    setEnding(d.id);
    try { await endSession(d.id); await q.refetch(); toast({ message: t(`Signed out ${d.browser} on ${d.os}.`, `تم تسجيل الخروج من ${d.browser} على ${d.os}.`) }); }
    catch { toast({ tone: 'danger', message: t('Could not sign out that session. Try again.', 'تعذّر إنهاء الجلسة. حاول مرة أخرى.') }); }
    finally { setEnding(undefined); }
  };

  return (
    <Shell title={t('Sessions', 'الجلسات')} width="reading" breadcrumbs={[{ label: t('Profile', 'الملف الشخصي'), href: '/me' }, { label: t('Sessions', 'الجلسات') }]}>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')}
        title={t('Sessions', 'الجلسات')}
        facts={[
          { label: t('Idle sign-out', 'الخروج عند الخمول'), value: t('After 30 minutes', 'بعد 30 دقيقة') },
          { label: t('Longest session', 'أطول جلسة'), value: t('12 hours', '12 ساعة') },
          { label: t('Set by', 'يحددها'), value: bi(org.name) },
        ]}
        actions={others.length > 0 && <Button variant="primary" onClick={() => setConfirm(true)}>{t('Sign out other sessions', 'إنهاء الجلسات الأخرى')}</Button>}
      />
      {idpDown() && (
        <div className="mt-s6">
          <InlineAlert tone="warning" message={t(`${providerLabel(org.id)} is unreachable. Your session ends at its normal time and cannot be extended.`, `يتعذّر الوصول إلى ${providerLabel(org.id)}. تنتهي جلستك في موعدها ولا يمكن تمديدها.`)} />
        </div>
      )}
      <Async q={q} what={{ en: 'sessions', ar: 'الجلسات' }} skeleton={<ul className="m-0 mt-s5 list-none p-0">{[0, 1, 2].map((i) => <ListRowSkeleton key={i} leading />)}</ul>}>
        {(rows) => (
          <>
            <ul className="m-0 mt-s5 list-none p-0" aria-label={t('Signed-in devices', 'الأجهزة المسجّلة')}>
              {rows.map((d) => {
                const Icon = icon(d);
                return (
                  <ListRow key={d.id} locale={lang}
                    leading={<Icon className="size-icon-md text-fg-secondary" strokeWidth={1.5} absoluteStrokeWidth aria-hidden />}
                    title={<><bdi dir="ltr">{d.browser}</bdi>{t(' on ', ' على ')}<bdi dir="ltr">{d.os}</bdi></>}
                    meta={[
                      bi(d.city),
                      <>{t('Active', 'آخر نشاط')} <span className="lowercase"><RelativeTime date={d.lastActiveAt} locale={lang} tone="inherit" /></span></>,
                      <>{t('Ends', 'تنتهي')} <span className="lowercase"><RelativeTime date={d.endsAt} locale={lang} tone="inherit" tense="future" /></span></>,
                    ]}
                    trailing={d.current ? <StatusText tone="success">{t('This device', 'هذا الجهاز')}</StatusText> : undefined}
                    actions={!d.current ? <TextButton tone="muted" loading={ending === d.id} onClick={() => end(d)} aria-label={t(`Sign out ${d.browser} on ${d.os}`, `إنهاء جلسة ${d.browser} على ${d.os}`)}>{t('Sign out', 'إنهاء')}</TextButton> : undefined}
                  />
                );
              })}
            </ul>
            {rows.length === 1 && <p className="mt-s4 text-body-sm text-fg-secondary">{t('No other sessions.', 'لا جلسات أخرى.')}</p>}
          </>
        )}
      </Async>
      <p className="mt-s6 flex items-center gap-s2 text-caption text-fg-tertiary"><Globe2 className="size-icon-sm" strokeWidth={1.5} absoluteStrokeWidth aria-hidden />{t('Locations come from the network address and can be approximate.', 'تُستنتج المواقع من عنوان الشبكة وقد تكون تقريبية.')}</p>

      <Dialog open={confirm} onOpenChange={setConfirm} size="sm" locale={lang}
        title={t(`Sign out ${others.length} other sessions?`, `إنهاء ${others.length} جلسات أخرى؟`)}
        description={t('Those devices need to sign in again. This device stays signed in.', 'سيلزم تسجيل الدخول مجددًا على تلك الأجهزة، ويبقى هذا الجهاز متصلًا.')}
        confirmLabel={t('Sign out other sessions', 'إنهاء الجلسات الأخرى')} pendingLabel={t('Signing out', 'جارٍ الإنهاء')}
        onConfirm={async () => { const n = await endOtherSessions(); await q.refetch(); toast({ tone: 'success', message: t(`Signed out ${n} sessions.`, `تم إنهاء ${n} جلسات.`) }); }}
      />
    </Shell>
  );
}
