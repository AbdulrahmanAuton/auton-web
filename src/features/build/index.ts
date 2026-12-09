import { createElement as h } from 'react';
import { Hammer } from 'lucide-react';
import type { Feature, Screen } from '../../app/feature';
import { BuildHomePage } from './Home';
import { NewAgentPage } from './NewAgent';
import { AgentEditorPage } from './Editor';

const build = ['builder', 'fde', 'admin'] as const;
const A = '/build/agents';
const s = (flow: string, order: number, en: string, ar: string, path: string, more: Partial<Screen> = {}): Screen => ({ flow, order, title: { en, ar }, path, as: 'p_lama', ...more });

/** build: builder home and the agent builder (B1 to B17, S13 drafts and publish checks, S14 versions and runs). */
export const feature: Feature = {
  id: 'build',
  segment: 'builder',
  nav: [{ id: 'build-agents', section: 'build', label: { en: 'Agents', ar: 'الوكلاء' }, icon: Hammer, path: '/build', order: 400, roles: [...build] }],
  routes: [
    { path: '/build', element: h(BuildHomePage), roles: [...build] },
    { path: `${A}/new`, element: h(NewAgentPage), roles: [...build] },
    { path: `${A}/:id`, element: h(AgentEditorPage), roles: [...build] },
    { path: `${A}/:id/:section`, element: h(AgentEditorPage), roles: [...build] },
  ],
  screens: [
    // B1 start
    s('B1', 1, 'Builder home', 'الصفحة الرئيسية للبناء', '/build', { states: ['loading', 'empty', 'error', 'denied'] }),
    s('B1', 2, 'Start an agent', 'بدء وكيل', `${A}/new`),
    s('B1', 3, 'Describe it', 'وصف الوكيل', `${A}/new?way=describe`, { click: { en: 'button[aria-haspopup]', ar: 'button[aria-haspopup]' } }),
    s('B1', 4, 'Drafting failed', 'تعذّر الإعداد', `${A}/new?way=describe&fail=brief`),
    s('B1', 5, 'Brief with gaps', 'الملخص والنواقص', `${A}/new?way=describe&step=brief`),
    s('B1', 6, 'Build plan', 'خطة البناء', `${A}/new?way=describe&step=plan`),
    s('B1', 7, 'Review suggestions', 'مراجعة الاقتراحات', `${A}/new?way=describe&step=review`),
    s('B1', 8, 'Blueprints', 'المخططات الجاهزة', `${A}/new?way=blueprint`),
    s('B1', 9, 'Blueprint partly available', 'مخطط متاح جزئيًا', `${A}/new?way=blueprint&bp=bp_access`),
    s('B1', 10, 'Duplicate', 'إنشاء نسخة', `${A}/new?way=duplicate&from=a_invoice`),
    s('B1', 11, 'Builder assistant beside the fields', 'مساعد البناء بجانب الحقول', `${A}/a_invoice/behaviour?view=chat`),
    // B2 type
    s('B2', 1, 'Blank agent, type and name', 'وكيل فارغ، النوع والاسم', `${A}/new?way=blank`),
    s('B2', 2, 'Agent type', 'نوع الوكيل', `${A}/a_invoice/type`),
    // B3 identity
    s('B3', 1, 'Identity and accountability', 'الهوية والمسؤولية', `${A}/a_invoice/identity`, { states: ['loading', 'error', 'denied'] }),
    s('B3', 2, 'Owner left', 'غادر المالك', `${A}/a_contract/identity`, { as: 'p_omar' }),
    s('B3', 3, 'Reviewer left', 'غادر المراجع', `${A}/a_expense/identity`),
    // B4 behaviour
    s('B4', 1, 'Behaviour', 'السلوك', `${A}/a_invoice/behaviour`),
    s('B4', 2, 'Assistant conversation', 'محادثة المساعد', `${A}/a_contract/behaviour`, { as: 'p_omar' }),
    s('B4', 3, 'Preview', 'المعاينة', `${A}/a_invoice/behaviour?preview=open`),
    s('B4', 4, 'Workflow steps', 'خطوات سير العمل', `${A}/a_vendor/steps`),
    s('B4', 5, 'Task agent tasks', 'مهام الوكيل', `${A}/a_invoice/steps`),
    // B5 tools
    s('B5', 1, 'Tools and actions', 'الأدوات والإجراءات', `${A}/a_invoice/tools`),
    s('B5', 2, 'Add tools', 'إضافة أدوات', `${A}/a_invoice/tools`, { click: '[data-open="add-tools"]' }),
    // B6 knowledge
    s('B6', 1, 'Knowledge', 'المعرفة', `${A}/a_invoice/knowledge`),
    s('B6', 2, 'Library sync failed', 'فشل تزامن المكتبة', `${A}/a_contract/knowledge`, { as: 'p_omar' }),
    // B7 model
    s('B7', 1, 'Model per task', 'النموذج لكل مهمة', `${A}/a_invoice/model`, { as: 'p_omar' }),
    s('B7', 2, 'Model choice not allowed', 'اختيار النموذج غير مسموح', `${A}/a_vendor/model`),
    // B8 memory
    s('B8', 1, 'Memory', 'الذاكرة', `${A}/a_invoice/memory`),
    s('B8', 2, 'Memory off', 'الذاكرة متوقفة', `${A}/a_vendor/memory`),
    // B9 triggers
    s('B9', 1, 'Triggers', 'المشغّلات', `${A}/a_invoice/triggers`),
    s('B9', 2, 'Needs a service identity', 'يحتاج هوية خدمة', `${A}/a_close/triggers`),
    // B10 guardrails
    s('B10', 1, 'Guardrails', 'الضوابط', `${A}/a_invoice/guardrails`),
    // B11 test
    s('B11', 1, 'Evals', 'الاختبارات', `${A}/a_invoice/test`, { states: ['partial'] }),
    s('B11', 2, 'Evals stopped at budget', 'توقف الاختبار عند الميزانية', `${A}/a_vendor/test`),
    s('B11', 3, 'Dry runs', 'التشغيل التجريبي', `${A}/a_invoice/test?tab=dry`),
    s('B11', 4, 'Dry run with decision packet', 'تشغيل تجريبي مع حزمة القرار', `${A}/a_invoice/test?tab=dry&run=dr_1`),
    s('B11', 5, 'Dry run failed', 'فشل التشغيل التجريبي', `${A}/a_invoice/test?tab=dry&run=dr_2`),
    s('B11', 6, 'Compare versions', 'مقارنة الإصدارات', `${A}/a_invoice/test?tab=compare`),
    s('B11', 7, 'Warnings', 'التنبيهات', `${A}/a_invoice/test?tab=warnings`),
    // B12 publish
    s('B12', 1, 'Publish checks', 'فحوص النشر', `${A}/a_invoice/publish`),
    s('B12', 2, 'Waiting on approval', 'بانتظار الموافقة', `${A}/a_vendor/publish`),
    s('B12', 3, 'Approval declined', 'رُفضت الموافقة', `${A}/a_close/publish`),
    // B13 versions
    s('B13', 1, 'Versions', 'الإصدارات', `${A}/a_invoice/versions`),
    s('B13', 2, 'Review draft', 'مسودة المراجعة', `${A}/a_invoice/versions`, { click: '[data-open="review"]' }),
    // B14 share
    s('B14', 1, 'Sharing', 'المشاركة', `${A}/a_invoice/share`),
    s('B14', 2, 'Share with people', 'المشاركة مع الأشخاص', `${A}/a_invoice/share`, { click: '[data-open="share"]' }),
    // B15 channels
    s('B15', 1, 'Channels', 'القنوات', `${A}/a_invoice/channels`),
    // B16 monitor
    s('B16', 1, 'Monitor', 'المتابعة', `${A}/a_invoice/monitor`),
    s('B16', 2, 'Failed run', 'تشغيل فاشل', `${A}/a_invoice/monitor?run=run_9A30`),
    // B17 lifecycle
    s('B17', 1, 'Lifecycle', 'دورة الحياة', `${A}/a_invoice/lifecycle`),
    s('B17', 2, 'Archived', 'مؤرشف', `${A}/a_po_chase/lifecycle`),
    // S13 drafts and publish checks
    s('S13', 10, 'Save conflict', 'تعارض الحفظ', `${A}/a_vendor/behaviour?conflict=open`, { segment: 'system' }),
    s('S13', 11, 'Editor offline', 'المحرر دون اتصال', `${A}/a_invoice/behaviour`, { segment: 'system', states: ['offline'] }),
    // S14 versions and runs
    s('S14', 10, 'Runs across versions', 'العمليات عبر الإصدارات', `${A}/a_invoice/monitor?failed=1`, { segment: 'system' }),
  ],
};
