import { createElement as h } from 'react';
import { Link2, Workflow } from 'lucide-react';
import type { Feature } from '../../app/feature';
import { ALERTS, CALLER_REQUESTS } from './fixtures';
import { BlueprintsPage, WorkflowsPage } from './Workflows';
import { CompositePage } from './Composite';
import { LinkedPage } from './Linked';
import { ExternalPage } from './External';
import { RunPage } from './Run';

const build = ['builder', 'admin', 'fde'] as const;
const btn = (en: string, ar: string) => ({ en: `main button:visible:has-text("${en}")`, ar: `main button:visible:has-text("${ar}")` });

/** Compose: blueprints and external agents (B18), links (B19), workflow builder (B20), handoff card (B21), owners of linked agents (B22),
 *  multi-agent runs (B23), versions and tests (B24), building within scope (B25), reach and access (B26),
 *  durable orchestration (S18), external agents over A2A (S19), multi-agent ledger and tracing (S20). */
export const feature: Feature = {
  id: 'compose',
  segment: 'builder',
  nav: [
    { id: 'compose-workflows', section: 'build', label: { en: 'Workflows', ar: 'سير العمل' }, icon: Workflow, path: '/build/workflows', order: 460, roles: [...build] },
    { id: 'compose-linked', section: 'build', label: { en: 'Linked agents', ar: 'الوكلاء المرتبطون' }, icon: Link2, path: '/build/linked', order: 470,
      useCount: () => { const c = CALLER_REQUESTS.filter((r) => r.status === 'open').length + ALERTS.filter((a) => !a.read).length; return c ? { count: c, label: { en: `${c} requests and alerts`, ar: `${c} طلبات وتنبيهات` } } : undefined; } },
  ],
  routes: [
    { path: '/build/workflows', element: h(WorkflowsPage), roles: [...build] },
    { path: '/build/workflows/blueprints', element: h(BlueprintsPage), roles: [...build] },
    { path: '/build/workflows/:id', element: h(CompositePage, { tab: '' }) },
    { path: '/build/workflows/:id/links', element: h(CompositePage, { tab: 'links' }) },
    { path: '/build/workflows/:id/versions', element: h(CompositePage, { tab: 'versions' }) },
    { path: '/build/workflows/:id/scope', element: h(CompositePage, { tab: 'scope' }) },
    { path: '/build/workflows/:id/reach', element: h(CompositePage, { tab: 'reach' }) },
    { path: '/build/workflows/:id/runs', element: h(CompositePage, { tab: 'runs' }) },
    { path: '/build/linked', element: h(LinkedPage, { tab: '' }) },
    { path: '/build/linked/catalogue', element: h(LinkedPage, { tab: 'catalogue' }) },
    { path: '/build/linked/external', element: h(LinkedPage, { tab: 'external' }) },
    { path: '/build/linked/external/:id', element: h(ExternalPage) },
    { path: '/build/linked/alerts', element: h(LinkedPage, { tab: 'alerts' }) },
    { path: '/runs/:id', element: h(RunPage) },
  ],
  screens: [
    // B18
    { flow: 'B18', order: 1, title: { en: 'Workflows', ar: 'سير العمل' }, path: '/build/workflows', as: 'p_omar', states: ['empty', 'loading', 'error'] },
    { flow: 'B18', order: 2, title: { en: 'New workflow from a blueprint', ar: 'سير عمل جديد من نموذج' }, path: '/build/workflows', as: 'p_omar', click: btn('New workflow', 'سير عمل جديد') },
    { flow: 'B18', order: 3, title: { en: 'Blueprints', ar: 'النماذج' }, path: '/build/workflows/blueprints', as: 'p_omar' },
    { flow: 'B18', order: 4, title: { en: 'Withdrawn blueprint', ar: 'نموذج مسحوب' }, path: '/build/workflows/blueprints', as: 'p_lama', click: btn('Supplier statement', 'تسوية كشوف') },
    { flow: 'B18', order: 5, title: { en: 'Save as blueprint', ar: 'الحفظ كنموذج' }, path: '/build/workflows/blueprints', as: 'p_omar', click: btn('Save as blueprint', 'الحفظ كنموذج') },
    { flow: 'B18', order: 6, title: { en: 'Catalogue with agents built elsewhere', ar: 'الدليل مع وكلاء مبنيين خارج أوتون' }, path: '/build/linked/catalogue', as: 'p_faisal' },
    { flow: 'B18', order: 7, title: { en: 'What an agent uses and what you can reach', ar: 'ما يستخدمه الوكيل وما تصل إليه' }, path: '/build/linked/catalogue', as: 'p_faisal', click: btn('Access reviews', 'مراجعات الوصول') },
    // B19
    { flow: 'B19', order: 1, title: { en: 'Linked agents of Procure to pay', ar: 'الوكلاء المرتبطون بالشراء إلى السداد' }, path: '/build/workflows/wf_p2p/links', as: 'p_omar' },
    { flow: 'B19', order: 2, title: { en: 'Add linked agent', ar: 'ربط وكيل' }, path: '/build/workflows/wf_p2p/links?add=1', as: 'p_omar' },
    { flow: 'B19', order: 3, title: { en: 'Pending owner approval', ar: 'بانتظار موافقة المالك' }, path: '/build/workflows/wf_p2p/links?link=lk_e', as: 'p_omar' },
    { flow: 'B19', order: 4, title: { en: 'Broken link', ar: 'ربط معطّل' }, path: '/build/workflows/wf_tickets/links?link=lk_t2', as: 'p_turki' },
    // B20
    { flow: 'B20', order: 1, title: { en: 'Workflow builder', ar: 'أداة بناء سير العمل' }, path: '/build/workflows/wf_p2p', as: 'p_omar', states: ['loading', 'error'] },
    { flow: 'B20', order: 2, title: { en: 'Step with no loop maximum', ar: 'خطوة تكرار بلا حد أقصى' }, path: '/build/workflows/wf_p2p', as: 'p_omar', click: btn('Draft a note for each exception', 'صياغة ملاحظة لكل استثناء') },
    { flow: 'B20', order: 3, title: { en: 'Release checks', ar: 'فحوص الإصدار' }, path: '/build/workflows/wf_p2p', as: 'p_omar', click: btn('Release 1.1', 'إصدار 1.1') },
    { flow: 'B20', order: 4, title: { en: 'Read only for business users', ar: 'للعرض فقط لمستخدمي الأعمال' }, path: '/build/workflows/wf_p2p', as: 'p_faisal' },
    // B21
    { flow: 'B21', order: 1, title: { en: 'Handoff card', ar: 'بطاقة التسليم' }, path: '/build/workflows/wf_p2p/links?link=lk_i', as: 'p_omar' },
    { flow: 'B21', order: 2, title: { en: 'Incomplete contract', ar: 'عقد غير مكتمل' }, path: '/build/workflows/wf_p2p/links?link=lk_z', as: 'p_omar' },
    // B22
    { flow: 'B22', order: 1, title: { en: 'Callers of agents you own', ar: 'مستدعو وكلائك' }, path: '/build/linked', as: 'p_sara', states: ['empty'] },
    { flow: 'B22', order: 2, title: { en: 'Asked to own a composite', ar: 'طلب تولّي ملكية وكيل مركب' }, path: '/build/linked', as: 'p_hind' },
    { flow: 'B22', order: 3, title: { en: 'Withdraw a caller right', ar: 'سحب حق الاستدعاء' }, path: '/build/linked', as: 'p_sara', click: btn('Withdraw right', 'سحب الحق') },
    { flow: 'B22', order: 4, title: { en: 'Alerts from linked agents', ar: 'تنبيهات الوكلاء المرتبطين' }, path: '/build/linked/alerts', as: 'p_omar' },
    // B23
    { flow: 'B23', order: 1, title: { en: 'Multi-agent run waiting on a person', ar: 'تشغيل متعدد الوكلاء بانتظار شخص' }, path: '/runs/run_p2p4811', as: 'p_faisal', states: ['loading', 'error'] },
    { flow: 'B23', order: 2, title: { en: 'Failed branch with recovery', ar: 'فرع متعثّر مع خيارات الاستعادة' }, path: '/runs/run_9104', as: 'p_sara' },
    { flow: 'B23', order: 3, title: { en: 'Skip with approval', ar: 'التخطي بموافقة' }, path: '/runs/run_9104', as: 'p_sara', click: btn('Skip with approval', 'التخطي بموافقة') },
    { flow: 'B23', order: 4, title: { en: 'Run steps', ar: 'خطوات التشغيل' }, path: '/runs/run_p2p4811', as: 'p_faisal', click: { en: 'main [role="radiogroup"] >> text=Steps', ar: 'main [role="radiogroup"] >> text=الخطوات' } },
    // B24
    { flow: 'B24', order: 1, title: { en: 'Versions and tests', ar: 'الإصدارات والاختبارات' }, path: '/build/workflows/wf_p2p/versions', as: 'p_omar' },
    { flow: 'B24', order: 2, title: { en: 'Withdrawn pinned release', ar: 'إصدار مثبّت مسحوب' }, path: '/build/workflows/wf_close/versions', as: 'p_lama' },
    { flow: 'B24', order: 3, title: { en: 'Simulate', ar: 'المحاكاة' }, path: '/build/workflows/wf_p2p/versions', as: 'p_omar', click: btn('Simulate', 'محاكاة') },
    // B25
    { flow: 'B25', order: 1, title: { en: 'Build within scope', ar: 'البناء ضمن النطاق' }, path: '/build/workflows/wf_close/scope', as: 'p_lama' },
    { flow: 'B25', order: 2, title: { en: 'Request access', ar: 'طلب الوصول' }, path: '/build/workflows/wf_close/scope', as: 'p_lama', click: btn('Request access', 'طلب الوصول') },
    { flow: 'B25', order: 3, title: { en: 'Builder role removed', ar: 'أُزيل دور البناء' }, path: '/build/workflows/wf_close/scope?role=removed', as: 'p_lama' },
    { flow: 'B25', order: 4, title: { en: 'Requests and temporary grants', ar: 'الطلبات والمنح المؤقتة' }, path: '/build/workflows/wf_p2p/scope', as: 'p_omar' },
    // B26
    { flow: 'B26', order: 1, title: { en: 'Reach and access', ar: 'الوصول والاستخدام' }, path: '/build/workflows/wf_p2p/reach', as: 'p_sara' },
    { flow: 'B26', order: 2, title: { en: 'No accepted owner', ar: 'لا مالك مقبول' }, path: '/build/workflows/wf_close/reach', as: 'p_lama' },
    // S18
    { flow: 'S18', order: 1, segment: 'system', title: { en: 'Unknown write and takeover', ar: 'كتابة غير مؤكدة وتولّي الخطوة' }, path: '/runs/run_9104', as: 'p_omar' },
    { flow: 'S18', order: 2, segment: 'system', title: { en: 'Loop stopped, partly undone', ar: 'تكرار متوقف مع تراجع جزئي' }, path: '/runs/r_87660', as: 'p_sara' },
    { flow: 'S18', order: 3, segment: 'system', title: { en: 'Undo in reverse order', ar: 'التراجع بترتيب عكسي' }, path: '/runs/run_9104', as: 'p_sara', click: btn('Undo done steps', 'التراجع عن الخطوات المنجزة') },
    { flow: 'S18', order: 4, segment: 'system', title: { en: 'Wide run, 40 branches', ar: 'تشغيل واسع، 40 فرعًا' }, path: '/runs/run_wide40', as: 'p_sara' },
    // S19
    { flow: 'S19', order: 1, segment: 'system', title: { en: 'External agent and signed card', ar: 'وكيل خارجي وبطاقته الموقّعة' }, path: '/build/linked/external/a_ext_tax', as: 'p_hind', states: ['error'] },
    { flow: 'S19', order: 2, segment: 'system', title: { en: 'Check the changed card', ar: 'فحص البطاقة المتغيرة' }, path: '/build/linked/external/a_ext_tax', as: 'p_hind', click: btn('Check the card', 'فحص البطاقة') },
    { flow: 'S19', order: 3, segment: 'system', title: { en: 'External agents and registrations', ar: 'الوكلاء الخارجيون وطلبات التسجيل' }, path: '/build/linked/external', as: 'p_hind' },
    { flow: 'S19', order: 4, segment: 'system', title: { en: 'Register external agent', ar: 'تسجيل وكيل خارجي' }, path: '/build/linked/external', as: 'p_hind', click: btn('Register external agent', 'تسجيل وكيل خارجي') },
    // S20
    { flow: 'S20', order: 1, segment: 'system', title: { en: 'Multi-agent trace', ar: 'تتبع متعدد الوكلاء' }, path: '/runs/run_9104', as: 'p_sara', click: { en: 'main [role="radiogroup"] >> text=Trace', ar: 'main [role="radiogroup"] >> text=التتبع' } },
    { flow: 'S20', order: 2, segment: 'system', title: { en: 'Completed run ledger', ar: 'سجل تشغيل مكتمل' }, path: '/runs/r_88213', as: 'p_faisal' },
  ],
};
