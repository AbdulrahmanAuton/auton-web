import { createElement as h } from 'react';
import { Gauge, LayoutDashboard, Library, Plug, ScrollText, ShieldAlert, Wallet, Wrench } from 'lucide-react';
import type { Feature } from '../../app/feature';
import { SIGNALS } from './fixtures';
import { OverviewPage } from './Overview';
import { ConnectionPage, ConnectionsPage } from './Connections';
import { KnowledgePage, LibraryPage } from './Knowledge';
import { ModelsPage, ToolsPage } from './ToolsModels';
import { SpendPage } from './Spend';
import { AuditPage } from './Audit';
import { IncidentPage, IncidentsPage } from './Incidents';
import { GatewayPage } from './Gateway';

const admin = ['admin'] as const;
const audit = ['admin', 'auditor'] as const;

/** Operations: overview, connections and knowledge (A5), tools and models (A6), spend (A7), ledger (A8, S5),
 *  incidents and kill switch (A9), gateway, observability and limits (S2, S11, S17). */
export const feature: Feature = {
  id: 'ops',
  segment: 'admin',
  nav: [
    { id: 'ops-overview', section: 'govern', label: { en: 'Overview', ar: 'نظرة عامة' }, icon: LayoutDashboard, path: '/admin', order: 250, roles: [...admin] },
    { id: 'ops-incidents', section: 'govern', label: { en: 'Incidents', ar: 'الحوادث' }, icon: ShieldAlert, path: '/admin/incidents', order: 252, roles: [...admin, 'fde'],
      useCount: () => { const c = SIGNALS.filter((s) => s.severity === 'high' && !s.incidentId && !s.reviewed).length; return c ? { count: c, label: { en: `${c} high-severity signals not opened`, ar: `${c} مؤشرات عالية الخطورة لم تُفتح` } } : undefined; } },
    { id: 'ops-connections', section: 'govern', label: { en: 'Connections', ar: 'الاتصالات' }, icon: Plug, path: '/admin/connections', order: 260, roles: [...admin] },
    { id: 'ops-knowledge', section: 'govern', label: { en: 'Knowledge', ar: 'المعرفة' }, icon: Library, path: '/admin/knowledge', order: 262, roles: [...admin] },
    { id: 'ops-tools', section: 'govern', label: { en: 'Tools and models', ar: 'الأدوات والنماذج' }, icon: Wrench, path: '/admin/tools', order: 264, roles: [...admin] },
    { id: 'ops-gateway', section: 'govern', label: { en: 'Gateway', ar: 'البوابة' }, icon: Gauge, path: '/admin/gateway', order: 266, roles: [...admin, 'fde'] },
    { id: 'ops-spend', section: 'govern', label: { en: 'Spend', ar: 'الإنفاق' }, icon: Wallet, path: '/admin/spend', order: 270, roles: [...admin] },
    { id: 'ops-ledger', section: 'govern', label: { en: 'Ledger', ar: 'سجل التدقيق' }, icon: ScrollText, path: '/audit', order: 280, roles: [...audit] },
  ],
  routes: [
    { path: '/admin', element: h(OverviewPage), roles: [...admin] },
    { path: '/admin/connections', element: h(ConnectionsPage), roles: [...admin] },
    { path: '/admin/connections/:id', element: h(ConnectionPage), roles: [...admin] },
    { path: '/admin/knowledge', element: h(KnowledgePage), roles: [...admin] },
    { path: '/admin/knowledge/:id', element: h(LibraryPage), roles: [...admin] },
    { path: '/admin/tools', element: h(ToolsPage), roles: [...admin] },
    { path: '/admin/tools/models', element: h(ModelsPage), roles: [...admin] },
    { path: '/admin/spend', element: h(SpendPage), roles: [...admin] },
    { path: '/admin/incidents', element: h(IncidentsPage, { tab: 'signals' }), roles: [...admin, 'fde'] },
    { path: '/admin/incidents/list', element: h(IncidentsPage, { tab: 'incidents' }), roles: [...admin, 'fde'] },
    { path: '/admin/incidents/stopped', element: h(IncidentsPage, { tab: 'stopped' }), roles: [...admin, 'fde'] },
    { path: '/admin/incidents/:id', element: h(IncidentPage), roles: [...admin, 'fde'] },
    { path: '/admin/gateway', element: h(GatewayPage, { tab: 'traffic' }), roles: [...admin, 'fde'] },
    { path: '/admin/gateway/limits', element: h(GatewayPage, { tab: 'limits' }), roles: [...admin, 'fde'] },
    { path: '/admin/gateway/health', element: h(GatewayPage, { tab: 'health' }), roles: [...admin, 'fde'] },
    { path: '/audit', element: h(AuditPage, { tab: 'entries' }), roles: [...audit] },
    { path: '/audit/exports', element: h(AuditPage, { tab: 'exports' }), roles: [...audit] },
    { path: '/audit/retention', element: h(AuditPage, { tab: 'retention' }), roles: [...audit] },
    { path: '/audit/:entryId', element: h(AuditPage, { tab: 'entries' }), roles: [...audit] },
  ],
  screens: [
    // Admin home
    { flow: 'A9', order: 0, title: { en: 'Admin overview', ar: 'نظرة المسؤول العامة' }, path: '/admin', states: ['loading', 'error'] },
    // A5
    { flow: 'A5', order: 1, title: { en: 'Connections', ar: 'الاتصالات' }, path: '/admin/connections', states: ['empty', 'stale', 'partial', 'error'] },
    { flow: 'A5', order: 2, title: { en: 'Connection with failing permission sync', ar: 'اتصال بمزامنة صلاحيات متعثرة' }, path: '/admin/connections/c_sn' },
    { flow: 'A5', order: 3, title: { en: 'Disconnected connection', ar: 'اتصال غير متصل' }, path: '/admin/connections/c_mail' },
    { flow: 'A5', order: 4, title: { en: 'Rotate credential', ar: 'تجديد بيانات الاعتماد' }, path: '/admin/connections/c_sf', click: 'main button:has-text("Rotate"), main button:has-text("تجديد")' },
    { flow: 'A5', order: 5, title: { en: 'Knowledge libraries', ar: 'مكتبات المعرفة' }, path: '/admin/knowledge', states: ['empty', 'stale'] },
    { flow: 'A5', order: 6, title: { en: 'Library documents and quarantine', ar: 'مستندات المكتبة والعزل' }, path: '/admin/knowledge/l_contracts' },
    { flow: 'A5', order: 7, title: { en: 'Library without owner', ar: 'مكتبة بلا مالك' }, path: '/admin/knowledge/l_hr', click: 'main button:has-text("Set owner and target"), main button:has-text("تعيين المالك والهدف")' },
    // A6
    { flow: 'A6', order: 1, title: { en: 'Tools', ar: 'الأدوات' }, path: '/admin/tools', states: ['empty', 'error'] },
    { flow: 'A6', order: 2, title: { en: 'Models, changes and routes', ar: 'النماذج والتغييرات والمسارات' }, path: '/admin/tools/models' },
    // A7
    { flow: 'A7', order: 1, title: { en: 'Spend and budgets', ar: 'الإنفاق والميزانيات' }, path: '/admin/spend', states: ['empty', 'stale', 'partial', 'loading'] },
    { flow: 'A7', order: 2, title: { en: 'Raise budget', ar: 'رفع الميزانية' }, path: '/admin/spend', click: 'main button:has-text("Raise budget"), main button:has-text("رفع الميزانية")' },
    { flow: 'A7', order: 3, title: { en: 'Set budget', ar: 'تحديد ميزانية' }, path: '/admin/spend', click: 'main button:has-text("Set budget"), main button:has-text("تحديد ميزانية")' },
    // A8 / S5
    { flow: 'A8', order: 1, title: { en: 'Ledger', ar: 'سجل التدقيق' }, path: '/audit', states: ['empty', 'stale', 'error'] },
    { flow: 'A8', order: 2, title: { en: 'Ledger entry with hash chain', ar: 'قيد السجل وسلسلة البصمات' }, path: `/audit/le_88299` },
    { flow: 'A8', order: 3, title: { en: 'Export evidence', ar: 'تصدير الأدلة' }, path: '/audit', click: 'main button:has-text("Export evidence"), main button:has-text("تصدير الأدلة")' },
    { flow: 'A8', order: 4, title: { en: 'Exports', ar: 'عمليات التصدير' }, path: '/audit/exports' },
    { flow: 'A8', order: 5, title: { en: 'Retention and legal holds', ar: 'مدد الحفظ وتعليق الحذف' }, path: '/audit/retention' },
    { flow: 'A8', order: 6, title: { en: 'Ledger as auditor', ar: 'السجل للمدقق' }, path: '/audit', as: 'p_huda', states: ['denied'] },
    { flow: 'A8', order: 7, title: { en: 'Retention, read only for auditor', ar: 'مدد الحفظ للقراءة لدى المدقق' }, path: '/audit/retention', as: 'p_huda' },
    { flow: 'S5', order: 1, title: { en: 'Integrity break', ar: 'خلل في السلامة' }, path: '/audit?integrity=break', segment: 'system' },
    { flow: 'S5', order: 2, title: { en: 'Ledger timeline with gap', ar: 'خط السجل الزمني مع فجوة' }, path: '/audit', click: 'main button:has-text("Timeline"), main button:has-text("خط زمني")', segment: 'system' },
    // A9
    { flow: 'A9', order: 1, title: { en: 'Signals', ar: 'المؤشرات' }, path: '/admin/incidents', states: ['empty', 'stale'] },
    { flow: 'A9', order: 2, title: { en: 'Open incident', ar: 'فتح حادثة' }, path: '/admin/incidents', click: 'main button:has-text("Open incident"), main button:has-text("فتح حادثة")' },
    { flow: 'A9', order: 3, title: { en: 'Stop agents', ar: 'إيقاف الوكلاء' }, path: '/admin/incidents', click: 'main button:has-text("Stop agents"), main button:has-text("إيقاف الوكلاء")' },
    { flow: 'A9', order: 4, title: { en: 'Incidents', ar: 'الحوادث' }, path: '/admin/incidents/list' },
    { flow: 'A9', order: 5, title: { en: 'Incident', ar: 'الحادثة' }, path: '/admin/incidents/inc_118' },
    { flow: 'A9', order: 6, title: { en: 'Close incident', ar: 'إغلاق الحادثة' }, path: '/admin/incidents/inc_118', click: 'main button:has-text("Close incident"), main button:has-text("إغلاق الحادثة")' },
    { flow: 'A9', order: 7, title: { en: 'Closed incident with review', ar: 'حادثة مغلقة مع مراجعة' }, path: '/admin/incidents/inc_112' },
    { flow: 'A9', order: 8, title: { en: 'Stopped agents', ar: 'الوكلاء المتوقفون' }, path: '/admin/incidents/stopped' },
    { flow: 'A9', order: 9, title: { en: 'Incidents, FDE read only', ar: 'الحوادث للمهندس الميداني' }, path: '/admin/incidents', as: 'p_fde_ali' },
    // S2 / S11 / S17
    { flow: 'S2', order: 1, title: { en: 'Gateway traffic', ar: 'حركة البوابة' }, path: '/admin/gateway', segment: 'system' },
    { flow: 'S2', order: 2, title: { en: 'Gateway fail closed', ar: 'البوابة مغلقة احترازيًا' }, path: '/admin/gateway?gateway=failclosed', segment: 'system' },
    { flow: 'S11', order: 1, title: { en: 'Health and observability', ar: 'الحالة والمراقبة' }, path: '/admin/gateway/health', segment: 'system' },
    { flow: 'S17', order: 1, title: { en: 'Limits and loops', ar: 'الحدود والحلقات' }, path: '/admin/gateway/limits', segment: 'system' },
  ],
};


