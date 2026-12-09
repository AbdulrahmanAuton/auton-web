import { createElement as h } from 'react';
import { Bell, Clock, History, Inbox, MessageSquarePlus, Bot } from 'lucide-react';
import type { Feature, Screen } from '../../app/feature';
import { DecisionPage, InboxScreen, useInboxCount } from './Inbox';
import { AskAgentScreen, AskScreen } from './Ask';
import { RunScreen, WorkScreen } from './Work';
import { HistoryRecordScreen, HistoryScreen } from './History';
import { NotificationsScreen } from './Notifications';
import { DeputyScreen } from './Deputy';
import { OwnedAgentScreen, OwnedListScreen } from './Owner';

const F = 'p_faisal';
const S = 'p_sara';
const s = (flow: string, order: number, en: string, ar: string, path: string, extra: Partial<Screen> = {}): Screen => ({ flow, order, title: { en, ar }, path, as: F, ...extra });

/** Work: the business user's console. Agents prepare. People decide. */
export const feature: Feature = {
  id: 'work',
  segment: 'member',
  nav: [
    { id: 'work-inbox', section: 'work', label: { en: 'Inbox', ar: 'الوارد' }, icon: Inbox, path: '/inbox', order: 100, useCount: useInboxCount },
    { id: 'work-ask', section: 'work', label: { en: 'Ask', ar: 'اطلب' }, icon: MessageSquarePlus, path: '/ask', order: 110 },
    { id: 'work-runs', section: 'work', label: { en: 'Work in progress', ar: 'الأعمال الجارية' }, icon: Clock, path: '/work', order: 120 },
    { id: 'work-history', section: 'work', label: { en: 'History', ar: 'السجل' }, icon: History, path: '/history', order: 130 },
    { id: 'work-notices', section: 'work', label: { en: 'Notifications', ar: 'الإشعارات' }, icon: Bell, path: '/notifications', order: 140 },
    { id: 'work-owned', section: 'work', label: { en: 'My agents', ar: 'وكلائي' }, icon: Bot, path: '/agents', order: 150 },
  ],
  routes: [
    { path: '/inbox', element: h(InboxScreen) },
    { path: '/inbox/:id', element: h(InboxScreen) },
    { path: '/decisions/:id', element: h(DecisionPage) },
    { path: '/ask', element: h(AskScreen) },
    { path: '/ask/:agentId', element: h(AskAgentScreen) },
    { path: '/work', element: h(WorkScreen) },
    { path: '/work/:id', element: h(RunScreen) },
    { path: '/history', element: h(HistoryScreen) },
    { path: '/history/:id', element: h(HistoryRecordScreen) },
    { path: '/notifications', element: h(NotificationsScreen) },
    { path: '/agents', element: h(OwnedListScreen) },
    { path: '/agents/:id', element: h(OwnedAgentScreen) },
    { path: '/me/deputy', element: h(DeputyScreen) },
  ],
  screens: [
    // M2 Inbox
    s('M2', 1, 'Inbox with the open decision', 'الوارد مع القرار المفتوح', '/inbox/d_4471', { states: ['partial', 'stale', 'loading', 'error'] }),
    s('M2', 2, 'Inbox, nothing waiting', 'الوارد، لا شيء بانتظارك', '/inbox', { states: ['empty', 'first_use'] }),
    s('M2', 3, 'Inbox, decided', 'الوارد، تم البت', '/inbox?view=decided'),
    s('M2', 4, 'Inbox, digest of low-risk work', 'الوارد، ملخص الأعمال منخفضة المخاطر', '/inbox?view=digest'),
    s('M2', 5, 'Inbox, filtered with no match', 'الوارد، تصفية دون نتائج', '/inbox?q=zzz'),
    s('M2', 6, 'Inbox as approver and deputy', 'الوارد للمعتمدة والنائبة', '/inbox/d_pb118', { as: S }),
    // M3 Review a decision
    s('M3', 1, 'Decision packet', 'طلب القرار', '/decisions/d_4471'),
    s('M3', 2, 'Decline with a reason', 'الرفض مع السبب', '/decisions/d_cn981', { click: 'button[aria-keyshortcuts="D"]' }),
    s('M3', 3, 'Edit then approve', 'تعديل ثم اعتماد', '/decisions/d_4471', { click: 'button[aria-keyshortcuts="E"]' }),
    s('M3', 4, 'Separation of duties', 'فصل المهام', '/decisions/d_pb118f'),
    s('M3', 5, 'Second approver', 'المعتمد الثاني', '/decisions/d_pb118', { as: S }),
    s('M3', 6, 'Own estimate first', 'التقدير المستقل أولًا', '/decisions/d_wo77', { as: S }),
    s('M3', 7, 'Data changed, refresh first', 'تغيرت البيانات، حدّث أولًا', '/decisions/d_8812'),
    s('M3', 8, 'Evidence you cannot open', 'أدلة لا يمكنك فتحها', '/decisions/d_4502'),
    s('M3', 9, 'Decided by someone else', 'بتّ فيه شخص آخر', '/decisions/d_cn975'),
    s('M3', 10, 'Action partly done', 'نُفذ الإجراء جزئيًا', '/decisions/d_pb112'),
    s('M3', 11, 'Held, agent stopped', 'معلّق، الوكيل موقوف', '/decisions/d_zatca'),
    s('M3', 12, 'Escalated, read only', 'مُصعّد، للاطلاع فقط', '/decisions/d_4433'),
    s('M3', 13, 'Expired and withdrawn', 'منتهي ومسحوب', '/decisions/d_4421'),
    s('M3', 14, 'Evidence at the source', 'الدليل في مصدره', '/decisions/d_4471?source=e1'),
    s('M3', 15, 'Decision cards in Teams, Slack and email', 'بطاقات القرار في Teams وSlack والبريد', '/notifications?tab=cards'),
    // M4 Delegate
    s('M4', 1, 'Cover and passed items', 'النيابة والطلبات المحالة', '/me/deputy', { states: ['empty', 'error'] }),
    s('M4', 2, 'Set cover', 'تعيين نائب', '/me/deputy?edit=new', { as: S }),
    s('M4', 3, 'Pass to a colleague', 'إحالة إلى زميل', '/inbox/d_4471?pass=1'),
    // M5 Ask
    s('M5', 1, 'Agents you can ask', 'الوكلاء المتاحون لك', '/ask', { states: ['empty'] }),
    s('M5', 2, 'Describe the request', 'صف الطلب', '/ask/a_invoice'),
    s('M5', 3, 'Brief and plan', 'الموجز والخطة', '/ask/a_invoice?step=brief'),
    s('M5', 4, 'Over budget', 'فوق الميزانية', '/ask/a_invoice?step=brief&over=1'),
    s('M5', 5, 'Agent paused, kept as draft', 'الوكيل موقوف، حُفظ مسودة', '/ask/a_vendor'),
    s('M5', 6, 'Agent not shared with you', 'الوكيل غير متاح لك', '/ask/a_payroll'),
    // M6 Work in progress
    s('M6', 1, 'Work in progress', 'الأعمال الجارية', '/work', { states: ['empty', 'loading'] }),
    s('M6', 2, 'Run, running', 'تشغيل قيد التنفيذ', '/work/r_7741'),
    s('M6', 3, 'Run, waiting for a sign-in', 'تشغيل بانتظار تسجيل الدخول', '/work/r_7690'),
    s('M6', 4, 'Run, paused by an access change', 'تشغيل متوقف بسبب تغير الصلاحية', '/work/r_7655'),
    s('M6', 5, 'Run, failed', 'تشغيل فاشل', '/work/r_7610'),
    s('M6', 6, 'Run, stopped by you', 'تشغيل أوقفته', '/work/r_7598'),
    s('M6', 7, 'Run, completed and stamped', 'تشغيل مكتمل وموثّق', '/work/r_7611'),
    s('M6', 8, 'Stop a run', 'إيقاف تشغيل', '/work/r_7741', { click: '[data-stop-run]' }),
    s('M6', 9, 'Run with linked agents', 'تشغيل بوكلاء مرتبطين', '/work/r_7702'),
    // M7 Own an agent
    s('M7', 1, 'Agents you own', 'الوكلاء الذين تملكهم', '/agents', { as: S, states: ['empty'] }),
    s('M7', 2, 'Owner view', 'عرض المالك', '/agents/a_invoice', { as: S }),
    s('M7', 3, 'Stopped by an admin', 'أوقفه المسؤول', '/agents/a_p2p', { as: S }),
    s('M7', 4, 'Pause an agent', 'إيقاف وكيل مؤقتًا', '/agents/a_invoice', { as: S, click: '[data-pause]' }),
    // M8 History
    s('M8', 1, 'History', 'السجل', '/history', { states: ['empty', 'error'] }),
    s('M8', 2, 'Decision record', 'سجل القرار', '/history/h_4402'),
    s('M8', 3, 'Export the pack', 'تصدير الحزمة', '/history/h_4402', { click: '[data-export]' }),
    s('M8', 4, 'Decided as deputy', 'قرار بالنيابة', '/history/h_acc11'),
    // M9 Notifications
    s('M9', 1, 'Notifications', 'الإشعارات', '/notifications', { states: ['empty'] }),
    s('M9', 2, 'Where and when you hear', 'أين ومتى تصلك الإشعارات', '/notifications?tab=settings'),
    // System flows shown where people meet them
    s('S4', 1, 'Packet with verifier findings and missing sources', 'طلب بملاحظات المدقق ومصادر مفقودة', '/decisions/d_4502', { segment: 'system' }),
    s('S6', 1, 'Delivery fallback and cards', 'بديل التوصيل والبطاقات', '/notifications?tab=cards', { segment: 'system' }),
    s('S6', 2, 'Channel delivery failed, sent by email', 'تعذّر التوصيل، فأُرسل بالبريد', '/notifications', { segment: 'system' }),
    s('S7', 1, 'Source past its freshness target', 'مصدر تجاوز هدف التحديث', '/decisions/d_8812', { segment: 'system' }),
    s('S7', 2, 'Vendor source did not load', 'تعذّر تحميل مصدر المورد', '/inbox', { segment: 'system', states: ['partial'] }),
    s('S8', 1, 'Attachment refused by a guardrail', 'مرفق رفضته الضوابط', '/ask/a_invoice', { segment: 'system' }),
    s('S8', 2, 'Personal data masked in a run', 'إخفاء البيانات الشخصية في تشغيل', '/work/r_7580', { segment: 'system' }),
    s('S9', 1, 'Step stopped at its sandbox cap', 'خطوة توقفت عند حد البيئة المعزولة', '/work/r_7580', { segment: 'system' }),
    s('S14', 1, 'Retry as a new linked run', 'إعادة المحاولة كتشغيل جديد مرتبط', '/work/r_7611', { segment: 'system' }),
    s('S14', 2, 'Cancelled run withdrew its decision', 'تشغيل ملغى سحب قراره', '/work/r_7598', { segment: 'system' }),
    s('S14', 3, 'Run state, version and trigger', 'حالة التشغيل والإصدار والمحفز', '/work/r_7741', { segment: 'system' }),
  ],
};
