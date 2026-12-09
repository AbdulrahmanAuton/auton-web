import { createElement } from 'react';
import { ClipboardCheck, Inbox, Layers, ShieldAlert, ShieldQuestion } from 'lucide-react';
import type { Feature } from '../../app/feature';
import { REQUESTS } from './fixtures';
import { ScopesList } from './ScopesList';
import { ScopeDetail } from './ScopeDetail';
import { NewScope } from './NewScope';
import { ScopeLayers } from './ScopeLayers';
import { CheckAccess } from './CheckAccess';
import { Requests } from './Requests';
import { Reviews } from './Reviews';
import { ReviewDetail } from './ReviewDetail';
import { Changes } from './Changes';
import { RevokeStatus } from './RevokeStatus';

const GOVERN = ['admin', 'team_admin', 'auditor'] as const;
const el = createElement;

/** Scopes area: P4 scopes, P5 layers, P6 check access, P7 requests, P8 reviews, P9 change and revoke, S16 chains, S22 expiry. */
export const feature: Feature = {
  id: 'scopes',
  segment: 'access',
  nav: [
    { id: 'scopes', section: 'access', label: { en: 'Scopes', ar: 'النطاقات' }, icon: Layers, path: '/access/scopes', order: 340, roles: [...GOVERN] },
    { id: 'check', section: 'access', label: { en: 'Check access', ar: 'تحقّق من الصلاحية' }, icon: ShieldQuestion, path: '/access/check', order: 345, roles: [...GOVERN] },
    {
      id: 'requests', section: 'access', label: { en: 'Scope requests', ar: 'طلبات النطاق' }, icon: Inbox, path: '/access/requests', order: 350, roles: ['admin', 'team_admin'],
      useCount: () => ({ count: REQUESTS.filter((r) => r.state === 'waiting' || r.state === 'escalated').length, label: { en: 'waiting', ar: 'بانتظار القرار' } }),
    },
    { id: 'reviews', section: 'access', label: { en: 'Access reviews', ar: 'مراجعات الوصول' }, icon: ClipboardCheck, path: '/access/reviews', order: 360, roles: [...GOVERN] },
    { id: 'changes', section: 'access', label: { en: 'Changes and revokes', ar: 'التغييرات والإلغاء' }, icon: ShieldAlert, path: '/access/changes', order: 370, roles: [...GOVERN] },
  ],
  routes: [
    { path: '/access', element: el(ScopesList), roles: [...GOVERN] },
    { path: '/access/scopes', element: el(ScopesList), roles: [...GOVERN] },
    { path: '/access/scopes/new', element: el(NewScope), roles: ['admin', 'team_admin'] },
    { path: '/access/scopes/:id', element: el(ScopeDetail), roles: [...GOVERN] },
    { path: '/access/layers', element: el(ScopeLayers), roles: [...GOVERN] },
    { path: '/access/check', element: el(CheckAccess), roles: [...GOVERN] },
    { path: '/access/requests', element: el(Requests), roles: ['admin', 'team_admin'] },
    { path: '/access/requests/:id', element: el(Requests), roles: ['admin', 'team_admin'] },
    { path: '/access/reviews', element: el(Reviews), roles: [...GOVERN] },
    { path: '/access/reviews/:id', element: el(ReviewDetail), roles: [...GOVERN] },
    { path: '/access/changes', element: el(Changes), roles: [...GOVERN] },
    { path: '/access/changes/revokes/:id', element: el(RevokeStatus), roles: [...GOVERN] },
  ],
  screens: [
    // P4 Scopes
    { flow: 'P4', order: 1, title: { en: 'Scopes', ar: 'النطاقات' }, path: '/access/scopes', states: ['first_use', 'loading', 'error', 'partial', 'stale'] },
    { flow: 'P4', order: 2, title: { en: 'New scope from a template', ar: 'نطاق جديد من قالب' }, path: '/access/scopes/new' },
    { flow: 'P4', order: 3, title: { en: 'Scope detail', ar: 'تفاصيل النطاق' }, path: '/access/scopes/s_fin_ap' },
    { flow: 'P4', order: 4, title: { en: 'Scope autonomy', ar: 'استقلالية النطاق' }, path: '/access/scopes/s_fin_ap?tab=autonomy' },
    { flow: 'P4', order: 5, title: { en: 'Reach and limits', ar: 'النطاق والحدود' }, path: '/access/scopes/s_fin_ap?tab=reach' },
    { flow: 'P4', order: 6, title: { en: 'Versions', ar: 'الإصدارات' }, path: '/access/scopes/s_fin_ap?tab=versions' },
    { flow: 'P4', order: 7, title: { en: 'Item missing at source', ar: 'عنصر مفقود من مصدره' }, path: '/access/scopes/s_ppl' },
    { flow: 'P4', order: 8, title: { en: 'Editing a scope', ar: 'تعديل نطاق' }, path: '/access/scopes/s_fin_ap?edit=1' },
    { flow: 'P4', order: 9, title: { en: 'Delete blocked, retire instead', ar: 'الحذف ممنوع، والإيقاف بديلًا' }, path: '/access/scopes/s_fin_ctrl', click: '[data-open="more"]' },
    { flow: 'P4', order: 10, title: { en: 'Scope as auditor', ar: 'النطاق بصفة مدقق' }, path: '/access/scopes/s_fin_ap', as: 'p_huda' },
    // P5 Layers
    { flow: 'P5', order: 1, title: { en: 'How layers combine', ar: 'كيف تجتمع الطبقات' }, path: '/access/layers', states: ['empty', 'error'] },
    { flow: 'P5', order: 2, title: { en: 'Grant an exception', ar: 'منح استثناء' }, path: '/access/layers', click: '[data-open="grant"]' },
    { flow: 'P5', order: 3, title: { en: 'Baseline with locks', ar: 'النطاق الأساسي والأقفال' }, path: '/access/scopes/s_org?tab=reach' },
    { flow: 'P5', order: 4, title: { en: 'Team admin edits a team scope', ar: 'مسؤول فريق يعدّل نطاق فريقه' }, path: '/access/scopes/s_fin_ap?edit=1&tab=autonomy', as: 'p_sara' },
    { flow: 'P5', order: 5, title: { en: 'Team admin outside their teams', ar: 'مسؤول فريق خارج فرقه' }, path: '/access/scopes/s_ops_desk', as: 'p_sara' },
    // P6 Check access
    { flow: 'P6', order: 1, title: { en: 'Check one action', ar: 'التحقق من إجراء' }, path: '/access/check', states: ['loading', 'error', 'stale'] },
    { flow: 'P6', order: 2, title: { en: 'Allowed with approval', ar: 'مسموح بموافقة' }, path: '/access/check?person=p_yousef&agent=a_invoice&action=act_pay&amount=80000' },
    { flow: 'P6', order: 3, title: { en: 'Who can edit, use, share, approve', ar: 'من يعدّل ويستخدم ويشارك ويعتمد' }, path: '/access/check?mode=rights&agent=a_invoice' },
    { flow: 'P6', order: 4, title: { en: 'Compare two scopes', ar: 'مقارنة نطاقين' }, path: '/access/check?mode=compare&a=s_fin_ap&b=s_fin_ctrl' },
    // P7 Requests
    { flow: 'P7', order: 1, title: { en: 'Scope requests', ar: 'طلبات النطاق' }, path: '/access/requests/rq_1', states: ['empty', 'error'] },
    { flow: 'P7', order: 2, title: { en: 'Request raised by an agent', ar: 'طلب رفعه وكيل' }, path: '/access/requests/rq_2' },
    { flow: 'P7', order: 3, title: { en: 'Approve less', ar: 'موافقة بنطاق أضيق' }, path: '/access/requests/rq_1', click: '[data-open="narrow"]' },
    { flow: 'P7', order: 4, title: { en: 'Decline with a reason', ar: 'الرفض مع السبب' }, path: '/access/requests/rq_3', click: '[data-open="decline"]' },
    { flow: 'P7', order: 5, title: { en: 'Own request', ar: 'طلبك أنت' }, path: '/access/requests/rq_5' },
    { flow: 'P7', order: 6, title: { en: 'Ending soon', ar: 'ينتهي قريبًا' }, path: '/access/requests?tab=ending' },
    { flow: 'P7', order: 7, title: { en: 'Decided and closed', ar: 'المحسومة والمغلقة' }, path: '/access/requests/rq_8?tab=decided' },
    // P8 Reviews
    { flow: 'P8', order: 1, title: { en: 'Access reviews', ar: 'مراجعات الوصول' }, path: '/access/reviews', states: ['empty'] },
    { flow: 'P8', order: 2, title: { en: 'New review', ar: 'مراجعة جديدة' }, path: '/access/reviews', click: '[data-open="new-review"]' },
    { flow: 'P8', order: 3, title: { en: 'My items to review', ar: 'عناصري للمراجعة' }, path: '/access/reviews/rv_q4' },
    { flow: 'P8', order: 4, title: { en: 'Reviewers and overdue', ar: 'المراجعون والمتأخرون' }, path: '/access/reviews/rv_q4?tab=reviewers' },
    { flow: 'P8', order: 5, title: { en: 'Clean-up', ar: 'التنظيف' }, path: '/access/reviews/rv_q4?tab=cleanup' },
    { flow: 'P8', order: 6, title: { en: 'Completed review evidence', ar: 'أدلة مراجعة مكتملة' }, path: '/access/reviews/rv_pay' },
    // P9 Change and revoke
    { flow: 'P9', order: 1, title: { en: 'Changes waiting for a second admin', ar: 'تغييرات بانتظار مسؤول ثانٍ' }, path: '/access/changes' },
    { flow: 'P9', order: 2, title: { en: 'Revoke everywhere', ar: 'إلغاء في كل مكان' }, path: '/access/changes?tab=revokes', click: '[data-open="revoke"]' },
    { flow: 'P9', order: 3, title: { en: 'Revoke in force at gateways', ar: 'سريان الإلغاء في البوابات' }, path: '/access/changes/revokes/rvk_2' },
    { flow: 'P9', order: 4, title: { en: 'Revokes', ar: 'عمليات الإلغاء' }, path: '/access/changes?tab=revokes' },
    { flow: 'P9', order: 5, title: { en: 'Suspend a person\'s rights', ar: 'إيقاف صلاحيات شخص' }, path: '/access/changes?tab=revokes', click: '[data-open="suspend"]' },
    // S16 Chains
    { flow: 'S16', segment: 'system', order: 1, title: { en: 'Scope through a chain', ar: 'النطاق عبر سلسلة' }, path: '/access/check?mode=chain' },
    // S22 Expiry and orphans
    { flow: 'S22', segment: 'system', order: 1, title: { en: 'Expiring and orphaned access', ar: 'وصول ينتهي ووكلاء بلا مالك' }, path: '/access/changes?tab=expiry', states: ['stale'] },
    { flow: 'S22', segment: 'system', order: 2, title: { en: 'Access ledger', ar: 'سجل الوصول' }, path: '/access/changes?tab=ledger' },
  ],
};
