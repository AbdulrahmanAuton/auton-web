import { createElement as h } from 'react';
import { Boxes, Briefcase, Cable, FlaskConical, Handshake, LayoutDashboard, Library, ListChecks, Map, Rocket, SlidersHorizontal } from 'lucide-react';
import type { Feature } from '../../app/feature';
import { EngagementsPage, OverviewPage } from './Home';
import { DiscoverPage, UseCasePage } from './Discover';
import { AgentBuildPage, BuildPage } from './Build';
import { ConnectPage, ConnectorPage } from './Connect';
import { EvalSetPage, EvalsPage } from './Evaluate';
import { DryRunPage, DryRunsPage } from './DryRun';
import { ReleasePage, ReleasesPage } from './Release';
import { HandoverPage } from './Handover';
import { LibraryPage, PublishAssetPage } from './Library';
import { FdeCodePage, FdeEnvironmentsPage, FdeRequestsPage, FdeSettingsPage } from './Settings';

const fde = ['fde'] as const;
const as = 'p_fde_ali';

/** FDE console: engagements (F1 home), discovery (F2), build (F3), connect (F4), evaluate (F5), dry run (F6),
 *  release (F7), handover (F8), reuse (F9) and FDE settings (F10). Access grants (F1) live in auth at /fde/access. */
export const feature: Feature = {
  id: 'fde',
  segment: 'fde',
  nav: [
    { id: 'fde-engagements', section: 'customer', label: { en: 'Engagements', ar: 'مشاريع التطبيق' }, icon: Briefcase, path: '/fde', order: 500, roles: [...fde] },
    { id: 'fde-overview', section: 'customer', label: { en: 'Customer overview', ar: 'نظرة على العميل' }, icon: LayoutDashboard, path: '/fde/overview', order: 502, roles: [...fde] },
    { id: 'fde-discover', section: 'customer', label: { en: 'Workflow maps', ar: 'خرائط سير العمل' }, icon: Map, path: '/fde/discover', order: 504, roles: [...fde] },
    { id: 'fde-connect', section: 'customer', label: { en: 'Connectors', ar: 'الموصّلات' }, icon: Cable, path: '/fde/connect', order: 506, roles: [...fde] },
    { id: 'fde-build', section: 'customer', label: { en: 'Agents', ar: 'الوكلاء' }, icon: Boxes, path: '/fde/build', order: 508, roles: [...fde] },
    { id: 'fde-evals', section: 'customer', label: { en: 'Evals', ar: 'التقييم' }, icon: ListChecks, path: '/fde/evals', order: 510, roles: [...fde] },
    { id: 'fde-dry-runs', section: 'customer', label: { en: 'Dry runs', ar: 'التشغيل التجريبي' }, icon: FlaskConical, path: '/fde/dry-runs', order: 512, roles: [...fde] },
    { id: 'fde-releases', section: 'customer', label: { en: 'Releases', ar: 'الإصدارات' }, icon: Rocket, path: '/fde/releases', order: 514, roles: [...fde] },
    { id: 'fde-handover', section: 'customer', label: { en: 'Handover', ar: 'التسليم' }, icon: Handshake, path: '/fde/handover', order: 516, roles: [...fde] },
    { id: 'fde-library', section: 'customer', label: { en: 'Library', ar: 'المكتبة' }, icon: Library, path: '/fde/library', order: 518, roles: [...fde] },
    { id: 'fde-settings', section: 'customer', label: { en: 'Customer settings', ar: 'إعدادات العميل' }, icon: SlidersHorizontal, path: '/fde/settings', order: 520, roles: [...fde] },
  ],
  routes: [
    { path: '/fde', element: h(EngagementsPage), roles: [...fde] },
    { path: '/fde/overview', element: h(OverviewPage), roles: [...fde] },
    { path: '/fde/discover', element: h(DiscoverPage), roles: [...fde] },
    { path: '/fde/discover/:id', element: h(UseCasePage), roles: [...fde] },
    { path: '/fde/build', element: h(BuildPage), roles: [...fde] },
    { path: '/fde/build/:id', element: h(AgentBuildPage), roles: [...fde] },
    { path: '/fde/connect', element: h(ConnectPage), roles: [...fde] },
    { path: '/fde/connect/:id', element: h(ConnectorPage), roles: [...fde] },
    { path: '/fde/evals', element: h(EvalsPage), roles: [...fde] },
    { path: '/fde/evals/:id', element: h(EvalSetPage), roles: [...fde] },
    { path: '/fde/dry-runs', element: h(DryRunsPage), roles: [...fde] },
    { path: '/fde/dry-runs/:id', element: h(DryRunPage), roles: [...fde] },
    { path: '/fde/releases', element: h(ReleasesPage), roles: [...fde] },
    { path: '/fde/releases/:id', element: h(ReleasePage), roles: [...fde] },
    { path: '/fde/handover', element: h(HandoverPage), roles: [...fde] },
    { path: '/fde/library', element: h(LibraryPage), roles: [...fde] },
    { path: '/fde/library/publish/:id', element: h(PublishAssetPage), roles: [...fde] },
    { path: '/fde/settings', element: h(FdeSettingsPage), roles: [...fde] },
    { path: '/fde/settings/requests', element: h(FdeRequestsPage), roles: [...fde] },
    { path: '/fde/settings/code', element: h(FdeCodePage), roles: [...fde] },
    { path: '/fde/settings/environments', element: h(FdeEnvironmentsPage), roles: [...fde] },
  ],
  screens: [
    // Home (engagement pattern) and access states shared by every flow
    { flow: 'F2', order: 0, as, title: { en: 'Engagements', ar: 'مشاريع التطبيق' }, path: '/fde', states: ['loading', 'empty', 'error'] },
    { flow: 'F2', order: 1, as, title: { en: 'Customer overview', ar: 'نظرة على العميل' }, path: '/fde/overview', states: ['denied'] },
    { flow: 'F2', order: 2, as, title: { en: 'Access revoked while working', ar: 'سُحب الوصول أثناء العمل' }, path: '/fde/overview?access=revoked' },
    { flow: 'F2', order: 3, as, title: { en: 'Access expired', ar: 'انتهى الوصول' }, path: '/fde/discover?access=expired' },
    // F2 Discover
    { flow: 'F2', order: 4, as, title: { en: 'Workflow maps', ar: 'خرائط سير العمل' }, path: '/fde/discover', states: ['empty'] },
    { flow: 'F2', order: 5, as, title: { en: 'Workflow map with ranked agents', ar: 'خريطة سير العمل والوكلاء المرتبون' }, path: '/fde/discover/uc_invoice' },
    { flow: 'F2', order: 6, as, title: { en: 'Map with missing figures', ar: 'خريطة بأرقام ناقصة' }, path: '/fde/discover/uc_statement' },
    // F3 Build
    { flow: 'F3', order: 1, as, title: { en: 'Agents for this customer', ar: 'وكلاء هذا العميل' }, path: '/fde/build', states: ['empty'] },
    { flow: 'F3', order: 2, as, title: { en: 'New agent from blueprint', ar: 'وكيل جديد من مخطط جاهز' }, path: '/fde/build?new=1' },
    { flow: 'F3', order: 3, as, title: { en: 'Agent edited by someone else', ar: 'وكيل عدّله شخص آخر' }, path: '/fde/build/a_invoice' },
    { flow: 'F3', order: 4, as, title: { en: 'Draft with gaps and missing people', ar: 'مسودة بثغرات وأشخاص ناقصين' }, path: '/fde/build/a_stmt' },
    // F4 Connect
    { flow: 'F4', order: 1, as, title: { en: 'Connectors', ar: 'الموصّلات' }, path: '/fde/connect', states: ['empty', 'error'] },
    { flow: 'F4', order: 2, as, title: { en: 'First sync with unmatched identities', ar: 'المزامنة الأولى بهويات غير مطابقة' }, path: '/fde/connect/c_sp' },
    { flow: 'F4', order: 3, as, title: { en: 'Relay check failed', ar: 'فشل فحص المرحّل' }, path: '/fde/connect/c_treasury' },
    { flow: 'F4', order: 4, as, title: { en: 'Credential expired', ar: 'انتهت صلاحية بيانات الاعتماد' }, path: '/fde/connect/c_bank' },
    // F5 Evaluate
    { flow: 'F5', order: 1, as, title: { en: 'Eval sets', ar: 'مجموعات التقييم' }, path: '/fde/evals', states: ['empty'] },
    { flow: 'F5', order: 2, as, title: { en: 'Stale and unfinished run', ar: 'تشغيل قديم وغير مكتمل' }, path: '/fde/evals/ev_invoice' },
    { flow: 'F5', order: 3, as, title: { en: 'Run with cost estimate', ar: 'التشغيل مع تقدير التكلفة' }, path: '/fde/evals/ev_invoice', click: { en: 'main button:has-text("Run evals")', ar: 'main button:has-text("تشغيل التقييم")' } },
    // F6 Dry run
    { flow: 'F6', order: 1, as, title: { en: 'Dry runs', ar: 'التشغيل التجريبي' }, path: '/fde/dry-runs', states: ['empty'] },
    { flow: 'F6', order: 2, as, title: { en: 'Dry run compared with people', ar: 'تشغيل تجريبي مقارنة بالناس' }, path: '/fde/dry-runs/dr_invoice_3' },
    // F7 Release
    { flow: 'F7', order: 1, as, title: { en: 'Releases', ar: 'الإصدارات' }, path: '/fde/releases', states: ['empty'] },
    { flow: 'F7', order: 2, as, title: { en: 'Waiting for approval', ar: 'بانتظار الاعتماد' }, path: '/fde/releases/rel_inv_33' },
    { flow: 'F7', order: 3, as, title: { en: 'Approval voided', ar: 'أُلغي الاعتماد' }, path: '/fde/releases/rel_close_21' },
    { flow: 'F7', order: 4, as, title: { en: 'Refused, older base', ar: 'مرفوض، أساس أقدم' }, path: '/fde/releases/rel_vendor_05' },
    { flow: 'F7', order: 5, as, title: { en: 'Emergency rollback', ar: 'رجوع الطوارئ' }, path: '/fde/releases/rel_inv_32', click: { en: 'main button:has-text("Roll back")', ar: 'main button:has-text("الرجوع")' } },
    // F8 Handover
    { flow: 'F8', order: 1, as, title: { en: 'Handover ladder and owners', ar: 'سُلّم التسليم والمالكون' }, path: '/fde/handover', states: ['loading', 'error'] },
    // F9 Reuse
    { flow: 'F9', order: 1, as, title: { en: 'Library', ar: 'المكتبة' }, path: '/fde/library', states: ['empty'] },
    { flow: 'F9', order: 2, as, title: { en: 'Publish with customer data found', ar: 'النشر مع بيانات عميل مكتشفة' }, path: '/fde/library/publish/rc_inv' },
    { flow: 'F9', order: 3, as, title: { en: 'Ready to publish', ar: 'جاهز للنشر' }, path: '/fde/library/publish/rc_vat?approved=1' },
    // F10 Settings
    { flow: 'F10', order: 1, as, title: { en: 'Settings by environment', ar: 'الإعدادات حسب البيئة' }, path: '/fde/settings', states: ['error'] },
    { flow: 'F10', order: 2, as, title: { en: 'Production change request', ar: 'طلب تغيير في الإنتاج' }, path: '/fde/settings', click: { en: 'main button:has-text("Propose production change")', ar: 'main button:has-text("اقتراح تغيير في الإنتاج")' } },
    { flow: 'F10', order: 3, as, title: { en: 'Change requests', ar: 'طلبات التغيير' }, path: '/fde/settings/requests' },
    { flow: 'F10', order: 4, as, title: { en: 'Out of date after approval', ar: 'قديم بعد الاعتماد' }, path: '/fde/settings/requests?open=CR-2284' },
    { flow: 'F10', order: 5, as, title: { en: 'Plan with drift', ar: 'خطة بانحراف' }, path: '/fde/settings/code' },
    { flow: 'F10', order: 6, as, title: { en: 'Environments', ar: 'البيئات' }, path: '/fde/settings/environments' },
  ],
};
