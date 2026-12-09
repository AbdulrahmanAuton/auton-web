import { createElement as h } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import type { Feature } from '../../app/feature';
import { ContinuePage, NoAccessPage, SignInPage, SignInUnavailablePage, WrongOrgPage } from './SignIn';
import { EmergencySignInPage, InvitePage, SessionExpiredPage, SignedOutPage } from './PublicPages';
import { MePage, SessionsPage } from './Me';
import { AdminSsoPage } from './AdminSso';
import { SsoSetupPage } from './SsoSetup';
import { AccessEndedPage, FdeAccessPage } from './FdeAccess';

const pub = { public: true, bare: true };

/** auth: sign in (M1, A1, F1.1), identity and sessions (S1), SSO settings (A1), FDE access grants (F1). */
export const feature: Feature = {
  id: 'auth',
  segment: 'admin',
  nav: [
    { id: 'sso', section: 'settings', label: { en: 'Sign-in and SSO', ar: 'الدخول الموحّد' }, icon: ShieldCheck, path: '/admin/sso', order: 900, roles: ['admin', 'auditor'] },
    { id: 'fde-access', section: 'settings', label: { en: 'FDE access', ar: 'وصول المهندسين' }, icon: KeyRound, path: '/fde/access', order: 901, roles: ['admin', 'fde'] },
  ],
  routes: [
    { path: '/sign-in', element: h(SignInPage), ...pub },
    { path: '/sign-in/unavailable', element: h(SignInUnavailablePage), ...pub },
    { path: '/sign-in/no-access', element: h(NoAccessPage), ...pub },
    { path: '/sign-in/wrong-org', element: h(WrongOrgPage), ...pub },
    { path: '/sign-in/emergency', element: h(EmergencySignInPage), ...pub },
    { path: '/sign-in/continue', element: h(ContinuePage) },
    { path: '/signed-out', element: h(SignedOutPage), ...pub },
    { path: '/session-expired', element: h(SessionExpiredPage), ...pub },
    { path: '/invite/:token', element: h(InvitePage), ...pub },
    { path: '/me', element: h(MePage) },
    { path: '/me/sessions', element: h(SessionsPage) },
    { path: '/admin/sso', element: h(AdminSsoPage), roles: ['admin', 'auditor', 'fde'] },
    { path: '/admin/sso/setup', element: h(SsoSetupPage), roles: ['admin'] },
    { path: '/fde/access', element: h(FdeAccessPage), roles: ['fde', 'admin'] },
    { path: '/fde/access/ended', element: h(AccessEndedPage), roles: ['fde'] },
  ],
  screens: [
    // M1: business user signs in and lands where they meant to go.
    { flow: 'M1', segment: 'member', order: 1, title: { en: 'Sign in, email', ar: 'تسجيل الدخول، البريد' }, path: '/sign-in?next=%2Fdecisions%2Fd_4471', as: 'signed-out' },
    { flow: 'M1', segment: 'member', order: 2, title: { en: 'Sign in, organisation found', ar: 'تسجيل الدخول، المنظمة' }, path: '/sign-in?email=faisal%40riyadhfinance.sa', as: 'signed-out', states: ['offline'] },
    { flow: 'M1', segment: 'member', order: 3, title: { en: 'Sign in, unknown domain', ar: 'تسجيل الدخول، نطاق غير معروف' }, path: '/sign-in?email=faisal%40gmail.com', as: 'signed-out' },
    { flow: 'M1', segment: 'member', order: 4, title: { en: 'Identity provider unreachable', ar: 'تعذّر الوصول إلى مزوّد الهوية' }, path: '/sign-in/unavailable?org=org_rf&email=faisal%40riyadhfinance.sa', as: 'signed-out' },
    { flow: 'M1', segment: 'member', order: 5, title: { en: 'Account not set up', ar: 'الحساب غير مُجهّز' }, path: '/sign-in/no-access?reason=not_provisioned&org=org_rf&email=yara.almalki%40riyadhfinance.sa', as: 'signed-out' },
    { flow: 'M1', segment: 'member', order: 6, title: { en: 'Account suspended', ar: 'الحساب موقوف' }, path: '/sign-in/no-access?reason=suspended&org=org_rf&email=dana%40riyadhfinance.sa', as: 'signed-out' },
    { flow: 'M1', segment: 'member', order: 7, title: { en: 'Link for another organisation', ar: 'رابط لمنظمة أخرى' }, path: '/sign-in/wrong-org?org=org_rf&link_org=org_jo&email=faisal%40riyadhfinance.sa&pid=p_faisal', as: 'signed-out' },
    { flow: 'M1', segment: 'member', order: 8, title: { en: 'Linked item already decided', ar: 'العنصر المرتبط تقرر' }, path: '/sign-in/continue?next=%2Fdecisions%2Fd_4471', as: 'p_faisal' },
    { flow: 'M1', segment: 'member', order: 9, title: { en: 'Linked item deleted', ar: 'العنصر المرتبط محذوف' }, path: '/sign-in/continue?next=%2Fdecisions%2Fd_4402', as: 'p_faisal' },
    { flow: 'M1', segment: 'member', order: 10, title: { en: 'Linked item no longer visible', ar: 'العنصر المرتبط لم يعد مرئيًا' }, path: '/sign-in/continue?next=%2Fagents%2Fa_payroll', as: 'p_faisal' },
    { flow: 'M1', segment: 'member', order: 11, title: { en: 'Invite', ar: 'الدعوة' }, path: '/invite/inv_7Hq2', as: 'signed-out' },
    { flow: 'M1', segment: 'member', order: 12, title: { en: 'Invite expired', ar: 'انتهت الدعوة' }, path: '/invite/inv_X81k', as: 'signed-out' },
    { flow: 'M1', segment: 'member', order: 13, title: { en: 'Invite for another account', ar: 'دعوة لحساب آخر' }, path: '/invite/inv_7Hq2', as: 'p_faisal' },
    { flow: 'M1', segment: 'member', order: 14, title: { en: 'Profile, language and theme', ar: 'الملف الشخصي واللغة والمظهر' }, path: '/me', as: 'p_faisal' },
    { flow: 'M1', segment: 'member', order: 15, title: { en: 'Session ended', ar: 'انتهت الجلسة' }, path: '/session-expired?why=idle&draft=1&next=%2Fdecisions%2Fd_4490', as: 'signed-out' },
    { flow: 'M1', segment: 'member', order: 16, title: { en: 'Signed out', ar: 'تم تسجيل الخروج' }, path: '/signed-out', as: 'signed-out' },

    // A1: admin SSO.
    { flow: 'A1', order: 1, title: { en: 'Sign-in and SSO, connection', ar: 'الدخول الموحّد، الاتصال' }, path: '/admin/sso', as: 'p_noura', states: ['loading', 'error', 'first_use', 'stale'] },
    { flow: 'A1', order: 2, title: { en: 'Connection test', ar: 'اختبار الاتصال' }, path: '/admin/sso', as: 'p_noura', click: 'main header button' },
    { flow: 'A1', order: 3, title: { en: 'Connection failing', ar: 'تعطّل الاتصال' }, path: '/admin/sso?case=failing', as: 'p_noura' },
    { flow: 'A1', order: 4, title: { en: 'Role mappings, broken groups', ar: 'ربط الأدوار، مجموعات معطّلة' }, path: '/admin/sso?tab=roles', as: 'p_noura' },
    { flow: 'A1', order: 5, title: { en: 'Role mappings, last admin', ar: 'ربط الأدوار، آخر مسؤول' }, path: '/admin/sso?tab=roles&case=last_admin', as: 'p_noura' },
    { flow: 'A1', order: 6, title: { en: 'Domains', ar: 'النطاقات' }, path: '/admin/sso?tab=domains', as: 'p_noura' },
    { flow: 'A1', order: 7, title: { en: 'Provisioning', ar: 'تجهيز الحسابات' }, path: '/admin/sso?tab=users', as: 'p_noura', states: ['partial'] },
    { flow: 'A1', order: 8, title: { en: 'Sessions and emergency route', ar: 'الجلسات ومسار الطوارئ' }, path: '/admin/sso?tab=sessions', as: 'p_noura' },
    { flow: 'A1', order: 9, title: { en: 'Sign-in history', ar: 'سجل الدخول' }, path: '/admin/sso?tab=history', as: 'p_noura', states: ['empty'] },
    { flow: 'A1', order: 10, title: { en: 'Set up SSO wizard', ar: 'معالج إعداد الدخول الموحّد' }, path: '/admin/sso/setup', as: 'p_noura' },
    { flow: 'A1', order: 11, title: { en: 'Emergency sign-in', ar: 'دخول الطوارئ' }, path: '/sign-in/emergency?idp=down', as: 'signed-out' },
    { flow: 'A1', order: 12, title: { en: 'Emergency sign-in while SSO works', ar: 'دخول الطوارئ والدخول الموحّد يعمل' }, path: '/sign-in/emergency', as: 'signed-out' },
    { flow: 'A1', order: 13, title: { en: 'Read only for an auditor', ar: 'للقراءة فقط للمدقق' }, path: '/admin/sso', as: 'p_huda' },

    // S1: identity and sessions.
    { flow: 'S1', segment: 'system', order: 1, title: { en: 'Sessions', ar: 'الجلسات' }, path: '/me/sessions', as: 'p_faisal', states: ['loading', 'error', 'empty'] },
    { flow: 'S1', segment: 'system', order: 2, title: { en: 'Sessions while the provider is down', ar: 'الجلسات أثناء تعطّل المزوّد' }, path: '/me/sessions?idp=down', as: 'p_faisal' },
    { flow: 'S1', segment: 'system', order: 3, title: { en: 'Run identity', ar: 'هوية التشغيل' }, path: '/admin/sso?tab=runs', as: 'p_noura', states: ['error'] },

    // F1: FDE access to a customer.
    { flow: 'F1', segment: 'fde', order: 1, title: { en: 'Sign in with Auton', ar: 'الدخول عبر Auton' }, path: '/sign-in?email=ali%40auton.ai', as: 'signed-out' },
    { flow: 'F1', segment: 'fde', order: 2, title: { en: 'Customer access', ar: 'الوصول إلى العملاء' }, path: '/fde/access', as: 'p_fde_ali', states: ['empty', 'error'] },
    { flow: 'F1', segment: 'fde', order: 3, title: { en: 'Request access', ar: 'طلب الوصول' }, path: '/fde/access?request=org_np', as: 'p_fde_ali' },
    { flow: 'F1', segment: 'fde', order: 4, title: { en: 'Access revoked mid-session', ar: 'سحب الوصول أثناء الجلسة' }, path: '/fde/access?case=revoked', as: 'p_fde_ali' },
    { flow: 'F1', segment: 'fde', order: 5, title: { en: 'Access ended, drafts kept', ar: 'انتهى الوصول وحُفظت المسودات' }, path: '/fde/access/ended?grant=g_np_old', as: 'p_fde_ali' },
    { flow: 'F1', segment: 'fde', order: 6, title: { en: 'Customer admin grants access', ar: 'مسؤول العميل يمنح الوصول' }, path: '/fde/access', as: 'p_noura', states: ['empty'] },
  ],
};
