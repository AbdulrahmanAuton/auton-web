import { createElement } from 'react';
import { Boxes, GitFork, Globe2, Hourglass, ShieldCheck, Stamp } from 'lucide-react';
import type { Feature, Screen } from '../../app/feature';
import type { Role } from '../../api/types';
import { useApi } from '../../lib/query';
import { AgentDetailScreen } from './AgentDetail';
import { listPublish } from './api';
import { ExternalDetailScreen, ExternalNewScreen, ExternalScreen } from './External';
import { LifecycleScreen } from './Lifecycle';
import { LinkingScreen } from './Linking';
import { PoliciesScreen } from './Policies';
import { PolicyChangeScreen } from './PolicyChange';
import { PublishApprovalsScreen } from './PublishApprovals';
import { RegisterAgentScreen } from './RegisterAgent';
import { RegistryScreen } from './Registry';
import { RuleEditorScreen } from './RuleEditor';

const govern: Role[] = ['admin', 'auditor'];
const el = createElement;

function usePublishCount() {
  const q = useApi(['registry-publish'], listPublish);
  const n = q.data?.filter((p) => p.status === 'waiting').length;
  return n ? { count: n, label: { en: `${n} waiting`, ar: `${n} بانتظار القرار` } } : undefined;
}

const s = (flow: string, order: number, en: string, ar: string, path: string, extra: Partial<Screen> = {}): Screen =>
  ({ flow, order, title: { en, ar }, path, ...extra });

export const feature: Feature = {
  id: 'registry',
  segment: 'admin',
  nav: [
    { id: 'registry', section: 'govern', label: { en: 'Registry', ar: 'سجل الوكلاء' }, icon: Boxes, path: '/admin/agents', order: 200, roles: [...govern, 'team_admin'] },
    { id: 'policies', section: 'govern', label: { en: 'Policies', ar: 'السياسات' }, icon: ShieldCheck, path: '/admin/policies', order: 210, roles: govern },
    { id: 'publish', section: 'govern', label: { en: 'Publish requests', ar: 'طلبات النشر' }, icon: Stamp, path: '/admin/policies/publish', order: 215, roles: ['admin'], useCount: usePublishCount },
    { id: 'lifecycle', section: 'govern', label: { en: 'Lifecycle', ar: 'دورة الحياة' }, icon: Hourglass, path: '/admin/lifecycle', order: 220, roles: govern },
    { id: 'linking', section: 'govern', label: { en: 'Linking', ar: 'ربط الوكلاء' }, icon: GitFork, path: '/admin/linking', order: 230, roles: govern },
    { id: 'external', section: 'govern', label: { en: 'External agents', ar: 'الوكلاء الخارجيون' }, icon: Globe2, path: '/admin/external', order: 240, roles: govern },
  ],
  routes: [
    { path: '/admin/agents', element: el(RegistryScreen), roles: [...govern, 'team_admin'] },
    { path: '/admin/agents/new', element: el(RegisterAgentScreen), roles: ['admin'] },
    { path: '/admin/agents/:id', element: el(AgentDetailScreen), roles: [...govern, 'team_admin'] },
    { path: '/admin/policies', element: el(PoliciesScreen), roles: govern },
    { path: '/admin/policies/publish', element: el(PublishApprovalsScreen), roles: govern },
    { path: '/admin/policies/rules/:id', element: el(RuleEditorScreen), roles: govern },
    { path: '/admin/policies/changes/:id', element: el(PolicyChangeScreen), roles: govern },
    { path: '/admin/lifecycle', element: el(LifecycleScreen), roles: govern },
    { path: '/admin/linking', element: el(LinkingScreen), roles: govern },
    { path: '/admin/external', element: el(ExternalScreen), roles: govern },
    { path: '/admin/external/new', element: el(ExternalNewScreen), roles: ['admin'] },
    { path: '/admin/external/:id', element: el(ExternalDetailScreen), roles: govern },
  ],
  screens: [
    // A3 Agent registry
    s('A3', 1, 'Registry', 'سجل الوكلاء', '/admin/agents', { states: ['empty', 'error', 'stale', 'loading'] }),
    s('A3', 2, 'Stop all agents', 'إيقاف كل الوكلاء', '/admin/agents', { click: '[data-open="stop-all"]' }),
    s('A3', 3, 'Register agent', 'تسجيل وكيل', '/admin/agents/new'),
    s('A3', 4, 'Agent detail', 'تفاصيل الوكيل', '/admin/agents/a_invoice', { states: ['error', 'denied'] }),
    s('A3', 5, 'Stop or quarantine', 'إيقاف أو عزل', '/admin/agents/a_invoice', { click: '[data-open="stop"]' }),
    s('A3', 6, 'Stopped agent, gateways', 'وكيل موقوف والبوابات', '/admin/agents/a_payroll'),
    s('A3', 7, 'Resume with approver', 'الاستئناف بمعتمِد', '/admin/agents/a_payroll', { click: '[data-open="resume"]' }),
    s('A3', 8, 'Vendor agent not reachable', 'وكيل مورد يتعذّر الوصول إليه', '/admin/agents/a_ext_tax'),
    s('A3', 9, 'Agent with no owner', 'وكيل بلا مالك', '/admin/agents/a_contract'),
    s('A3', 10, 'Registry as team admin', 'السجل لمسؤول الفريق', '/admin/agents', { as: 'p_sara' }),
    s('A3', 11, 'Registry as auditor', 'السجل للمدقق', '/admin/agents', { as: 'p_huda' }),
    // A4 Policies and approvals
    s('A4', 1, 'Approval rules', 'قواعد الموافقة', '/admin/policies', { states: ['empty', 'error'] }),
    s('A4', 2, 'Autonomy limits', 'حدود الاستقلالية', '/admin/policies?tab=limits'),
    s('A4', 3, 'Rule editor', 'محرر القاعدة', '/admin/policies/rules/r_pay_large'),
    s('A4', 4, 'Simulate on past runs', 'المحاكاة على التشغيلات', '/admin/policies/rules/r_pay_large', { click: '[data-open="simulate"]', states: ['partial'] }),
    s('A4', 5, 'Broken rule', 'قاعدة معطّلة', '/admin/policies/rules/r_payroll'),
    s('A4', 6, 'New rule', 'قاعدة جديدة', '/admin/policies/rules/new'),
    s('A4', 7, 'Second admin review', 'مراجعة المسؤول الثاني', '/admin/policies/changes/pc_31'),
    s('A4', 8, 'Change returned to author', 'تغيير أُعيد إلى كاتبه', '/admin/policies/changes/pc_29'),
    s('A4', 9, 'Separation of duties', 'فصل المهام', '/admin/policies?tab=duties'),
    s('A4', 10, 'Publish approval rules', 'قواعد موافقة النشر', '/admin/policies?tab=publish'),
    s('A4', 11, 'Publish requests', 'طلبات النشر', '/admin/policies/publish', { states: ['empty'] }),
    s('A4', 12, 'Own publish request blocked', 'طلب نشر الباني نفسه', '/admin/policies/publish?id=pr_80', { as: 'p_omar' }),
    s('A4', 13, 'Policy history', 'سجل السياسات', '/admin/policies?tab=history'),
    // A14 Lifecycle oversight
    s('A14', 1, 'Unused agents', 'وكلاء غير مستخدمة', '/admin/lifecycle', { states: ['empty', 'error'] }),
    s('A14', 2, 'Never published drafts', 'مسودات لم تُنشر', '/admin/lifecycle?tab=drafts'),
    s('A14', 3, 'Review due', 'مراجعة مستحقة', '/admin/lifecycle?tab=review'),
    s('A14', 4, 'Expiring versions', 'إصدارات تنتهي', '/admin/lifecycle?tab=expiring'),
    s('A14', 5, 'Archive with notice', 'الأرشفة بعد إشعار', '/admin/lifecycle?select=a_fleet,a_access'),
    s('A14', 6, 'Archived, restore', 'المؤرشفة والاستعادة', '/admin/lifecycle?tab=archived'),
    // A15 Govern linking
    s('A15', 1, 'Map of agent calls', 'خريطة استدعاءات الوكلاء', '/admin/linking', { states: ['empty', 'error'] }),
    s('A15', 2, 'Who may call each agent', 'من يستدعي كل وكيل', '/admin/linking?tab=callers'),
    s('A15', 3, 'Rules and limits', 'القواعد والحدود', '/admin/linking?tab=rules'),
    s('A15', 4, 'Multi-agent runs', 'التشغيلات متعددة الوكلاء', '/admin/linking?tab=metrics'),
    // A16 External and vendor agents
    s('A16', 1, 'External agents', 'الوكلاء الخارجيون', '/admin/external', { states: ['empty', 'error'] }),
    s('A16', 2, 'Allowed agent', 'وكيل مسموح', '/admin/external/x_fatoora'),
    s('A16', 3, 'Suspend with open tasks', 'التعليق مع مهام مفتوحة', '/admin/external/x_fatoora', { click: '[data-open="suspend"]' }),
    s('A16', 4, 'Suspended: card changed', 'معلّق: تغيّرت البطاقة', '/admin/external/x_amanah'),
    s('A16', 5, 'Self-asserted card in review', 'بطاقة غير موثّقة قيد المراجعة', '/admin/external/x_safar'),
    s('A16', 6, 'Add external agent', 'إضافة وكيل خارجي', '/admin/external/new'),
    // S3 Policy and approvals engine
    s('S3', 1, 'Enforcement', 'التطبيق', '/admin/policies?tab=enforcement', { segment: 'system', states: ['stale'] }),
    s('S3', 2, 'Policy engine unreachable', 'محرك السياسات غير متاح', '/admin/policies?tab=enforcement', { segment: 'system', states: ['partial'] }),
    s('S3', 3, 'Held runs of a stopped agent', 'تشغيلات معلّقة لوكيل موقوف', '/admin/agents/a_payroll?tab=runs', { segment: 'system' }),
    // S15 Sharing and lifecycle
    s('S15', 1, 'Transfer waits for acceptance', 'النقل ينتظر القبول', '/admin/agents/a_close', { segment: 'system', click: '[data-open="transfer"]' }),
    s('S15', 2, 'Agent disclosure and sharing', 'إفصاح الوكيل ومشاركته', '/admin/agents/a_tickets?tab=access', { segment: 'system' }),
    s('S15', 3, 'Paused agent', 'وكيل موقوف مؤقتًا', '/admin/agents/a_fleet', { segment: 'system' }),
    s('S15', 4, 'Restore checks scope', 'الاستعادة تفحص النطاق', '/admin/lifecycle?tab=archived', { segment: 'system' }),
  ],
};
