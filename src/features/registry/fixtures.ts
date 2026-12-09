import { AGENTS } from '../../api/fixtures/agents';
import type { Agent } from '../../api/types';
import type {
  ActionLimit, AgentLink, AgentRun, AgentVersion, ApprovalRule, EngineStatus, ExternalAgent, LedgerItem, LinkMetrics, LinkSettings,
  OwnerLimit, PolicyChange, PublishRequest, RegAgent, RegStatus, SodSetting,
} from './types';

const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * 3600e3).toISOString();
const D = 24;

const GATEWAYS = [
  { en: 'Riyadh 1', ar: 'الرياض 1' }, { en: 'Riyadh 2', ar: 'الرياض 2' }, { en: 'Jeddah', ar: 'جدة' }, { en: 'Dammam', ar: 'الدمام' },
  { en: 'Teams relay', ar: 'مرحّل Teams' }, { en: 'Email relay', ar: 'مرحّل البريد' },
];
const gw = (confirmed: number) => GATEWAYS.map((name, i) => ({ id: `gw_${i}`, name, confirmed: i < confirmed }));

/** A wave of daily spend, oldest first, that sums close to the 30 day figure / 2. */
const trend = (spend30d: number, seed: number) =>
  Array.from({ length: 14 }, (_, i) => Math.max(0, Math.round((spend30d / 30) * (0.7 + 0.5 * Math.abs(Math.sin(seed + i * 0.9))) * 100) / 100));

const statusOf = (a: Agent): RegStatus =>
  a.status === 'published' ? 'live' : a.status === 'testing' ? 'testing' : a.status === 'draft' ? 'draft' : a.status === 'paused' ? 'paused' : 'archived';

/** Governance layer over the shared agents: vendor, reviewer, deputy, budget, callable, lifecycle dates. */
const EXTRA: Record<string, Partial<RegAgent>> = {
  a_invoice: { reviewerId: 'p_hind', deputyId: 'p_yousef', budget: 25000, callable: 'team', sharedWith: ['g_fin_ap'], publishedAt: ago(40 * D), reviewDue: ahead(6 * D), createdAt: ago(210 * D) },
  a_close: { reviewerId: 'p_sara', deputyId: 'p_yousef', budget: 8000, callable: 'none', sharedWith: ['g_fin_all'], publishedAt: ago(70 * D), reviewDue: ago(3 * D), createdAt: ago(160 * D) },
  a_vendor: { reviewerId: 'p_hind', budget: 2000, callable: 'team', sharedWith: [], createdAt: ago(48 * D) },
  a_expense: { reviewerId: 'p_sara', deputyId: 'p_faisal', budget: 4000, callable: 'none', sharedWith: ['g_fin_all'], publishedAt: ago(95 * D), reviewDue: ahead(30 * D), createdAt: ago(300 * D),
    versionExpires: { at: ahead(12 * D), why: { en: 'Model route gpt-4.1 retires on this date', ar: 'يتوقف مسار النموذج gpt-4.1 في هذا التاريخ' } } },
  a_tickets: { reviewerId: 'p_khalid', deputyId: 'p_turki', budget: 12000, callable: 'everyone', sharedWith: ['g_ops_all', 'g_it_all'], publishedAt: ago(12 * D), reviewDue: ahead(80 * D), createdAt: ago(400 * D) },
  a_fleet: { reviewerId: 'p_khalid', budget: 1500, callable: 'none', sharedWith: ['g_ops_all'], publishedAt: ago(150 * D), createdAt: ago(200 * D),
    statusBy: 'p_khalid', since: ago(70), reason: { en: 'Telematics feed replaced, waiting for new connection', ar: 'استُبدلت تغذية التتبع، وبانتظار الاتصال الجديد' } },
  a_leave: { reviewerId: 'p_reem', deputyId: 'p_dana', budget: 2000, callable: 'none', sharedWith: ['g_ppl_all'], publishedAt: ago(60 * D), reviewDue: ahead(14 * D), createdAt: ago(240 * D) },
  a_payroll: { reviewerId: 'p_reem', budget: 1000, callable: 'none', sharedWith: ['g_ppl_all'], publishedAt: ago(20 * D), createdAt: ago(90 * D),
    status: 'stopped', statusBy: 'p_noura', since: ago(26), reason: { en: 'Payroll export sent to the wrong cost centre. Under review.', ar: 'أُرسل ملف الرواتب إلى مركز تكلفة خاطئ، وهو قيد المراجعة.' },
    held: { runs: 2, decisions: 3, actionsTaken: 14 }, gateways: gw(5) },
  a_access: { reviewerId: 'p_noura', budget: 1500, callable: 'groups', callableGroups: ['g_it_all'], sharedWith: ['g_it_all'], publishedAt: ago(110 * D), createdAt: ago(130 * D), reviewDue: ago(9 * D) },
  a_contract: { budget: 1000, callable: 'none', sharedWith: [], createdAt: ago(75 * D) },
  a_p2p: { reviewerId: 'p_hind', deputyId: 'p_yousef', budget: 12000, callable: 'none', sharedWith: ['g_fin_ap'], publishedAt: ago(18 * D), reviewDue: ahead(70 * D), createdAt: ago(35 * D) },
  a_ext_tax: { vendor: 'Fatoora Labs', address: 'https://agents.fatooralabs.sa/.well-known/agent-card.json', reviewerId: 'p_sara', budget: 3000, callable: 'team', sharedWith: ['g_fin_ap'],
    publishedAt: ago(30 * D), createdAt: ago(60 * D), status: 'unreachable', since: ago(2.4) },
};

const base: RegAgent[] = AGENTS.map((a, i) => ({
  id: a.id, name: a.name, purpose: a.purpose, kind: a.kind, ownerId: a.ownerId, builderId: a.builderId, teamId: a.teamId,
  vendor: 'Auton', status: statusOf(a), risk: a.risk, version: a.version, connectorIds: a.connectorIds,
  lastRun: a.lastRun, runs7d: a.runs7d, spend30d: a.spend30d, budget: 2000, spendTrend: trend(a.spend30d, i),
  callable: 'none', createdAt: ago(100 * D), sharedWith: [],
  ...EXTRA[a.id],
}));

/** Registry-only records: an in-house script registered from another platform and archived agents (A14.2). */
const extra: RegAgent[] = [
  { id: 'a_hr_faq', name: { en: 'HR policy assistant', ar: 'مساعد سياسات الموارد البشرية' }, purpose: { en: 'Answers policy questions in Teams', ar: 'يجيب عن أسئلة السياسات في Teams' },
    kind: 'assistant', ownerId: 'p_reem', builderId: 'p_nasser', teamId: 't_ppl', vendor: 'Copilot Studio', address: 'copilotstudio.microsoft.com/environments/rf-prod/bots/hr-policy',
    status: 'live', risk: 'low', version: '7', connectorIds: ['c_sp', 'c_teams'], lastRun: ago(0.3), runs7d: 640, spend30d: 0, budget: 0, spendTrend: Array(14).fill(0),
    callable: 'none', createdAt: ago(500 * D), publishedAt: ago(200 * D), reviewDue: ago(40 * D), sharedWith: ['g_ppl_all', 'g_fin_all', 'g_ops_all', 'g_it_all'] },
  { id: 'a_survey', name: { en: 'Supplier survey', ar: 'استبيان الموردين' }, purpose: { en: 'Sent yearly supplier satisfaction surveys', ar: 'كان يرسل استبيان رضا الموردين السنوي' },
    kind: 'worker', ownerId: 'p_yousef', builderId: 'p_lama', teamId: 't_fin', vendor: 'Auton', status: 'archived', risk: 'low', version: '1.3', connectorIds: ['c_mail'],
    lastRun: ago(190 * D), runs7d: 0, spend30d: 0, budget: 0, spendTrend: Array(14).fill(0), callable: 'none', createdAt: ago(600 * D), archivedAt: ago(34 * D), archivedBy: 'p_noura', sharedWith: [] },
  { id: 'a_travel', name: { en: 'Travel booking', ar: 'حجز السفر' }, purpose: { en: 'Booked business travel within policy', ar: 'كان يحجز سفر العمل ضمن السياسة' },
    kind: 'worker', ownerId: 'p_maha', builderId: 'p_turki', teamId: 't_ops', vendor: 'Auton', status: 'archived', risk: 'medium', version: '2.0', connectorIds: ['c_sap'],
    lastRun: ago(140 * D), runs7d: 0, spend30d: 0, budget: 0, spendTrend: Array(14).fill(0), callable: 'none', createdAt: ago(400 * D), archivedAt: ago(110 * D), archivedBy: 'p_khalid', sharedWith: [] },
  { id: 'a_onboard', name: { en: 'New joiner checklist', ar: 'قائمة الموظف الجديد' }, purpose: { en: 'Prepares first week tasks for new staff', ar: 'يجهز مهام الأسبوع الأول للموظفين الجدد' },
    kind: 'worker', ownerId: 'p_reem', builderId: 'p_nasser', teamId: 't_ppl', vendor: 'Auton', status: 'draft', risk: 'low', version: '0.2', connectorIds: ['c_wd'],
    runs7d: 0, spend30d: 0, budget: 500, spendTrend: Array(14).fill(0), callable: 'none', createdAt: ago(130 * D), sharedWith: [] },
];

export const DB = {
  agents: [...base, ...extra],
  versions: {} as Record<string, AgentVersion[]>,
  runs: {} as Record<string, AgentRun[]>,
  ledger: {} as Record<string, LedgerItem[]>,
};

/** A14.1: two agents nobody has run for weeks. */
for (const [id, days] of [['a_fleet', 41], ['a_hr_faq', 52]] as const) {
  const a = DB.agents.find((x) => x.id === id);
  if (a) { a.lastRun = ago(days * D); a.runs7d = 0; }
}

/** Versions, runs and history per agent, generated once from the agent so every agent page has content. */
for (const a of DB.agents) {
  const [maj, min = '0'] = a.version.split('.');
  const n = Math.max(1, Math.min(4, Number(min) + 1));
  DB.versions[a.id] = Array.from({ length: n }, (_, i) => {
    const v = a.status === 'draft' && i === 0 ? a.version : `${maj}.${Math.max(0, Number(min) - i)}`;
    return {
      version: v, publishedAt: ago((i * 21 + 3) * D), publishedBy: a.builderId, approvedBy: a.risk === 'high' ? 'p_noura' : undefined,
      reach: (a.sharedWith.length > 1 ? 'org' : a.sharedWith.length ? 'team' : 'self') as AgentVersion['reach'],
      note: [
        { en: 'Tighter matching on partial deliveries', ar: 'مطابقة أدق للتسليمات الجزئية' },
        { en: 'New approval step for amounts over the limit', ar: 'خطوة موافقة جديدة للمبالغ فوق الحد' },
        { en: 'Arabic replies and template fixes', ar: 'ردود عربية وإصلاح القوالب' },
        { en: 'First release', ar: 'الإصدار الأول' },
      ][i % 4],
      current: i === 0,
    };
  });
  const titles = [
    { en: 'Batch for SNB payment run', ar: 'دفعة مسير سداد البنك الأهلي' },
    { en: 'Supplier INV-48213 against PO 7741', ar: 'الفاتورة INV-48213 مقابل أمر الشراء 7741' },
    { en: 'Weekly reconciliation', ar: 'التسوية الأسبوعية' },
    { en: 'Request from Faisal', ar: 'طلب من فيصل' },
    { en: 'Scheduled check', ar: 'فحص مجدول' },
  ];
  const statuses: AgentRun['status'][] = a.status === 'stopped' ? ['held', 'held', 'completed', 'completed', 'failed'] : ['running', 'completed', 'waiting', 'completed', 'failed'];
  DB.runs[a.id] = a.runs7d === 0 && !a.lastRun ? [] : statuses.map((s, i) => ({
    id: `run_${a.id.slice(2, 6)}${4810 + i}`, startedAt: ago(i * 3 + 0.2), by: i % 2 ? a.ownerId : 'p_faisal', status: s,
    cost: Math.round((a.spend30d / Math.max(1, a.runs7d * 4)) * (1 + i * 0.3) * 100) / 100, title: titles[i],
  }));
  DB.ledger[a.id] = [
    { id: `${a.id}_l1`, at: a.createdAt, actorId: a.builderId, sentence: { en: 'created the agent', ar: 'أنشأ الوكيل' } },
    ...(a.publishedAt ? [{ id: `${a.id}_l2`, at: a.publishedAt, actorId: a.builderId, sentence: { en: `published version ${a.version}`, ar: `نشر الإصدار ${a.version}` } }] : []),
    ...(a.status === 'stopped' && a.since ? [{ id: `${a.id}_l3`, at: a.since, actorId: a.statusBy!, sentence: { en: 'stopped the agent', ar: 'أوقف الوكيل' }, reason: a.reason }] : []),
    ...(a.status === 'paused' && a.since ? [{ id: `${a.id}_l4`, at: a.since, actorId: a.statusBy!, sentence: { en: 'paused the agent', ar: 'أوقف الوكيل مؤقتًا' }, reason: a.reason }] : []),
    ...(a.archivedAt ? [{ id: `${a.id}_l5`, at: a.archivedAt, actorId: a.archivedBy!, sentence: { en: 'archived the agent', ar: 'أرشف الوكيل' } }] : []),
  ];
}

export const LINKS: AgentLink[] = [
  { id: 'lk_1', callerId: 'a_p2p', calledId: 'a_vendor', type: 'sequence', calls30d: 58, status: 'active', createdBy: 'p_omar' },
  { id: 'lk_2', callerId: 'a_p2p', calledId: 'a_invoice', type: 'sequence', calls30d: 241, status: 'active', createdBy: 'p_omar' },
  { id: 'lk_3', callerId: 'a_p2p', calledId: 'a_ext_tax', type: 'step', calls30d: 233, status: 'active', createdBy: 'p_omar' },
  { id: 'lk_4', callerId: 'a_invoice', calledId: 'a_ext_tax', type: 'review', calls30d: 380, status: 'active', createdBy: 'p_lama' },
  { id: 'lk_5', callerId: 'a_close', calledId: 'a_expense', type: 'step', calls30d: 31, status: 'active', createdBy: 'p_lama' },
  { id: 'lk_6', callerId: 'a_tickets', calledId: 'a_access', type: 'router', calls30d: 96, status: 'pending', createdBy: 'p_turki' },
  { id: 'lk_7', callerId: 'a_leave', calledId: 'a_payroll', type: 'step', calls30d: 12, status: 'broken', createdBy: 'p_nasser' },
];

/* Policies (A4) */
export const ACTIONS: ActionLimit[] = [
  { id: 'pay_create', action: { en: 'Create payment', ar: 'إنشاء دفعة' }, system: 'Bank API (SNB)', risk: 'high', ceiling: 'ask', agentsUsing: 2 },
  { id: 'pay_batch', action: { en: 'Release payment batch', ar: 'إطلاق دفعة سداد' }, system: 'SAP S/4HANA', risk: 'high', ceiling: 'ask', agentsUsing: 2 },
  { id: 'vendor_create', action: { en: 'Create vendor record', ar: 'إنشاء سجل مورد' }, system: 'SAP S/4HANA', risk: 'medium', ceiling: 'ask', agentsUsing: 1 },
  { id: 'journal_post', action: { en: 'Post journal entry', ar: 'ترحيل قيد يومية' }, system: 'SAP S/4HANA', risk: 'high', ceiling: 'ask', agentsUsing: 1 },
  { id: 'record_update', action: { en: 'Update record', ar: 'تحديث سجل' }, system: 'SAP S/4HANA', risk: 'medium', ceiling: 'notify', agentsUsing: 4 },
  { id: 'record_delete', action: { en: 'Delete record', ar: 'حذف سجل' }, system: 'SAP S/4HANA', risk: 'high', ceiling: 'blocked', agentsUsing: 0 },
  { id: 'hr_update', action: { en: 'Change employee record', ar: 'تعديل سجل موظف' }, system: 'Workday', risk: 'high', ceiling: 'ask', agentsUsing: 2 },
  { id: 'ticket_reply', action: { en: 'Reply to ticket', ar: 'الرد على تذكرة' }, system: 'ServiceNow', risk: 'low', ceiling: 'notify', agentsUsing: 1 },
  { id: 'ticket_close', action: { en: 'Close ticket', ar: 'إغلاق تذكرة' }, system: 'ServiceNow', risk: 'low', ceiling: 'alone', agentsUsing: 1 },
  { id: 'mail_external', action: { en: 'Send email outside the company', ar: 'إرسال بريد خارج الشركة' }, system: 'Exchange email', risk: 'medium', ceiling: 'ask', agentsUsing: 3 },
  { id: 'teams_post', action: { en: 'Post to a channel', ar: 'النشر في قناة' }, system: 'Microsoft Teams', risk: 'low', ceiling: 'alone', agentsUsing: 5 },
  { id: 'doc_share', action: { en: 'Share a document', ar: 'مشاركة مستند' }, system: 'SharePoint', risk: 'medium', ceiling: 'notify', agentsUsing: 2 },
];

export const RULES: ApprovalRule[] = [
  { id: 'r_pay_large', name: { en: 'Large supplier payments', ar: 'مدفوعات الموردين الكبيرة' }, actionId: 'pay_create', amountOver: 50000, risk: 'any', teamId: 't_fin',
    levels: ['g_fin_approvers', 'p_sara'], dueHours: 4, escalateTo: 'p_sara', status: 'active', changedBy: 'p_noura', changedAt: ago(12 * D), waiting: 4 },
  { id: 'r_pay_std', name: { en: 'Supplier payments', ar: 'مدفوعات الموردين' }, actionId: 'pay_create', amountOver: 0, risk: 'any', teamId: 't_fin',
    levels: ['g_fin_approvers'], dueHours: 8, escalateTo: 'p_yousef', status: 'pending', changedBy: 'p_omar', changedAt: ago(5), waiting: 11 },
  { id: 'r_batch', name: { en: 'Payment batches', ar: 'دفعات السداد' }, actionId: 'pay_batch', amountOver: 0, risk: 'any', teamId: 'any',
    levels: ['p_yousef', 'p_sara'], dueHours: 24, escalateTo: 'p_sara', status: 'active', changedBy: 'p_noura', changedAt: ago(40 * D), waiting: 1 },
  { id: 'r_vendor', name: { en: 'New vendors', ar: 'الموردون الجدد' }, actionId: 'vendor_create', risk: 'any', teamId: 'any',
    levels: ['g_fin_ap'], dueHours: 24, escalateTo: 'p_hind', status: 'active', changedBy: 'p_omar', changedAt: ago(60 * D), waiting: 2 },
  { id: 'r_payroll', name: { en: 'Payroll changes', ar: 'تغييرات الرواتب' }, actionId: 'hr_update', risk: 'high', teamId: 't_ppl',
    levels: ['p_dana'], dueHours: 8, escalateTo: 'p_reem', status: 'broken', changedBy: 'p_noura', changedAt: ago(90 * D), waiting: 3,
    brokenReason: { en: 'Dana Aljuhani is suspended', ar: 'حساب دانة الجهني موقوف' } },
  { id: 'r_mail', name: { en: 'External email', ar: 'البريد الخارجي' }, actionId: 'mail_external', risk: 'any', teamId: 'any',
    levels: ['owner'], dueHours: 2, escalateTo: 'deputy', status: 'active', changedBy: 'p_noura', changedAt: ago(100 * D), waiting: 0 },
  { id: 'r_journal', name: { en: 'Journal entries', ar: 'قيود اليومية' }, actionId: 'journal_post', amountOver: 100000, risk: 'any', teamId: 't_fin',
    levels: ['p_hind'], dueHours: 24, escalateTo: 'p_sara', status: 'draft', changedBy: 'p_noura', changedAt: ago(1), waiting: 0 },
];

export const CHANGES: PolicyChange[] = [
  { id: 'pc_31', ruleId: 'r_pay_std', title: { en: 'Supplier payments: due in 8 hours, escalate to Yousef', ar: 'مدفوعات الموردين: مستحقة خلال 8 ساعات، والتصعيد إلى يوسف' },
    authorId: 'p_omar', approverId: 'p_noura', at: ago(5), state: 'pending',
    before: { approvers: { en: 'Payment approvers', ar: 'معتمدو المدفوعات' }, due: { en: '24 hours', ar: '24 ساعة' }, escalate: 'p_sara' }, after: { approvers: { en: 'Payment approvers', ar: 'معتمدو المدفوعات' }, due: { en: '8 hours', ar: '8 ساعات' }, escalate: 'p_yousef' },
    moves: 11, simulation: { en: 'Against the last 30 days: 214 payments, 0 change approver, 37 would have escalated sooner.', ar: 'على آخر 30 يومًا: 214 دفعة، لا تغيير في المعتمِد، و37 كانت ستُصعَّد أبكر.' } },
  { id: 'pc_29', ruleId: 'r_vendor', title: { en: 'New vendors: add Hind as second level', ar: 'الموردون الجدد: إضافة هند مستوى ثانيًا' },
    authorId: 'p_noura', approverId: 'p_omar', at: ago(30), state: 'returned',
    before: { approvers: { en: 'Accounts payable', ar: 'الحسابات الدائنة' }, due: { en: '24 hours', ar: '24 ساعة' } }, after: { approvers: { en: 'Accounts payable, then Hind Alzahrani', ar: 'الحسابات الدائنة، ثم هند الزهراني' }, due: { en: '24 hours', ar: '24 ساعة' } },
    moves: 2, simulation: { en: 'Against the last 30 days: 18 vendors, all 18 would add a second approval.', ar: 'على آخر 30 يومًا: 18 مورّدًا، وكلها كانت ستضيف موافقة ثانية.' },
    reason: { en: 'Returned: the rule changed since it was sent', ar: 'أُعيد: تغيّرت القاعدة بعد إرساله' } },
];

export const SOD: SodSetting[] = [
  { id: 'self', label: { en: "Requester can't approve their own item", ar: 'لا يوافق مقدّم الطلب على طلبه' }, on: true, locked: true },
  { id: 'builder', label: { en: "Builder can't approve releases of their agent", ar: 'لا يوافق باني الوكيل على إصداراته' }, on: true, locked: true },
  { id: 'author', label: { en: "Author can't approve their own policy change", ar: 'لا يوافق كاتب التغيير على تغييره' }, on: true, locked: true },
  { id: 'second', label: { en: 'Policy changes need a second admin', ar: 'تغييرات السياسات تحتاج مسؤولًا ثانيًا' }, on: true },
  { id: 'owner', label: { en: "Agent owner can't approve the agent's payments", ar: 'لا يوافق مالك الوكيل على مدفوعاته' }, on: false },
];

export const POLICY_SETTINGS = {
  /** A4.7, D32 stand-in: who approves second-person changes when no other admin can. */
  fallbackApprover: 'p_omar' as string,
  fallbackKind: 'deputy' as 'deputy' | 'team_admin' | 'support',
  /** D21 stand-in: what needs admin approval to publish. */
  publishNeeds: { org_reach: true, external_channel: true, risky_tools: true, service_identity: true },
  teamAdminsApproveTeamReach: true,
};

export const ENGINE: EngineStatus = { up: true, checkedToday: 18406, heldForApproval: 212, heldEngineDown: 0, returnedOnRecheck: 6, lateDecisionsRefused: 4, escalated: 9, autoApproved: 0 };

export const POLICY_LEDGER: LedgerItem[] = [
  { id: 'pl_1', at: ago(5), actorId: 'p_omar', sentence: { en: 'sent Supplier payments for second admin approval', ar: 'أرسل مدفوعات الموردين لموافقة مسؤول ثانٍ' } },
  { id: 'pl_2', at: ago(26), actorId: 'p_omar', sentence: { en: 'changed New vendors, which returned the waiting change to Noura', ar: 'عدّل الموردين الجدد، فأُعيد التغيير المنتظر إلى نورة' } },
  { id: 'pl_3', at: ago(12 * D), actorId: 'p_omar', sentence: { en: 'approved Large supplier payments. 4 waiting items moved to Payment approvers.', ar: 'وافق على مدفوعات الموردين الكبيرة. نُقل 4 عناصر منتظرة إلى معتمدي المدفوعات.' },
    diff: { before: { over: 'SAR 100,000.00', approvers: 'Sara Alotaibi' }, after: { over: 'SAR 50,000.00', approvers: 'Payment approvers, then Sara Alotaibi' } } },
  { id: 'pl_4', at: ago(20 * D), actorId: 'p_noura', sentence: { en: 'set Delete record to Blocked for every agent', ar: 'جعل حذف السجل محظورًا لكل الوكلاء' }, reason: { en: 'Audit finding 2026-14', ar: 'ملاحظة التدقيق 2026-14' } },
];

export const PUBLISH: PublishRequest[] = [
  { id: 'pr_81', agentId: 'a_vendor', version: '0.5', builderId: 'p_lama', requestedAt: ago(3), reach: 'team', channels: ['Microsoft Teams'], reasons: ['risky_tools'], evalPass: 94, evalMin: 90,
    changes: { en: 'Creates vendor records in SAP after document checks', ar: 'ينشئ سجلات الموردين في SAP بعد فحص المستندات' }, status: 'waiting' },
  { id: 'pr_80', agentId: 'a_p2p', version: '1.1', builderId: 'p_omar', requestedAt: ago(7), reach: 'org', channels: ['Microsoft Teams', 'Email'], reasons: ['org_reach', 'risky_tools', 'service_identity'], evalPass: 91, evalMin: 90,
    changes: { en: 'Adds the e-invoice check before payment release', ar: 'يضيف فحص الفاتورة الإلكترونية قبل إطلاق الدفعة' }, status: 'waiting' },
  { id: 'pr_79', agentId: 'a_leave', version: '2.4', builderId: 'p_nasser', requestedAt: ago(28), reach: 'org', channels: ['Microsoft Teams', 'Email'], reasons: ['org_reach', 'external_channel'], evalPass: 86, evalMin: 90,
    changes: { en: 'Answers leave questions by email for staff without Teams', ar: 'يجيب عن أسئلة الإجازات بالبريد للموظفين بلا Teams' }, status: 'waiting' },
  { id: 'pr_77', agentId: 'a_tickets', version: '4.1', builderId: 'p_turki', requestedAt: ago(12 * D), reach: 'org', channels: ['Microsoft Teams'], reasons: ['org_reach'], evalPass: 97, evalMin: 90,
    changes: { en: 'Routes HR tickets to the People team', ar: 'يوجه تذاكر الموارد البشرية إلى فريقها' }, status: 'approved', decidedBy: 'p_noura', decidedAt: ago(12 * D - 2) },
];

/* Linking (A15) */
export const LINK_SETTINGS: LinkSettings = {
  linkerIds: ['g_builders'],
  patterns: { step: true, sequence: true, parallel: true, review: true, router: true, handoff: false, orchestrator: false },
  limits: { depth: 3, branches: 8, steps: 40, loops: 5, minutes: 30, budget: 50 },
  crossTeamApproval: true,
};
export const OWNER_LIMITS: OwnerLimit[] = [
  { agentId: 'a_p2p', key: 'budget', value: 40 },
  { agentId: 'a_invoice', key: 'loops', value: 3 },
  { agentId: 'a_close', key: 'minutes', value: 20 },
  { agentId: 'a_tickets', key: 'branches', value: 4 },
];
export const LINK_METRICS: LinkMetrics = { multiCostPerRun: 12.8, singleCostPerRun: 4.1, loopsStopped: 3, limitsHit: 11, blockedWrites: 2, runs: 391 };

/* External agents (A16) */
export const A2A = { outgoing: true, incoming: false };
export const EXTERNAL: ExternalAgent[] = [
  { id: 'x_fatoora', name: { en: 'ZATCA e-invoice check', ar: 'فحص الفوترة الإلكترونية' }, vendor: 'Fatoora Labs', domain: 'agents.fatooralabs.sa', cardUrl: 'https://agents.fatooralabs.sa/.well-known/agent-card.json',
    signature: 'verified', status: 'allowed',
    skills: [
      { id: 'validate', name: { en: 'Validate e-invoice XML', ar: 'التحقق من ملف الفاتورة' }, allowed: true },
      { id: 'qr', name: { en: 'Read invoice QR code', ar: 'قراءة رمز الفاتورة' }, allowed: true },
      { id: 'submit', name: { en: 'Submit invoice to ZATCA', ar: 'رفع الفاتورة إلى الهيئة' }, allowed: false },
    ],
    dataClasses: ['internal', 'financial'], mandate: { perTask: 2, callsPerDay: 800 }, ownerId: 'p_hind', approvedBy: 'p_noura', approvedAt: ago(60 * D), timeoutMin: 10,
    registryId: 'a_ext_tax', linkable: true, calls30d: 613, lastCall: ago(2.4),
    openTasks: [
      { id: 'tk_9101', startedAt: ago(2.5), runId: 'run_p2p4811', forId: 'p_faisal', skill: { en: 'Validate e-invoice XML', ar: 'التحقق من ملف الفاتورة' } },
      { id: 'tk_9102', startedAt: ago(2.45), runId: 'run_invo4810', forId: 'p_lama', skill: { en: 'Read invoice QR code', ar: 'قراءة رمز الفاتورة' } },
    ] },
  { id: 'x_amanah', name: { en: 'Sanctions screening', ar: 'فحص قوائم العقوبات' }, vendor: 'Amanah Screening', domain: 'a2a.amanahscreen.com', cardUrl: 'https://a2a.amanahscreen.com/agent-card.json',
    signature: 'verified', status: 'suspended', statusReason: { en: 'Agent card changed its signing key', ar: 'غيّرت بطاقة الوكيل مفتاح التوقيع' },
    skills: [
      { id: 'screen', name: { en: 'Screen a company name', ar: 'فحص اسم شركة' }, allowed: true },
      { id: 'monitor', name: { en: 'Monitor a vendor weekly', ar: 'مراقبة مورد أسبوعيًا' }, allowed: true },
    ],
    dataClasses: ['internal'], mandate: { perTask: 1.5, callsPerDay: 200 }, ownerId: 'p_yousef', approvedBy: 'p_noura', approvedAt: ago(120 * D), timeoutMin: 5, linkable: false, calls30d: 140, lastCall: ago(30),
    cardChange: { field: { en: 'Signing key', ar: 'مفتاح التوقيع' }, before: 'ed25519:7f3c…a91e', after: 'ed25519:c04b…11d2', at: ago(31) }, openTasks: [] },
  { id: 'x_safar', name: { en: 'Corporate travel desk', ar: 'مكتب سفر الشركات' }, vendor: 'Safar Travel', domain: 'agent.safartravel.sa', cardUrl: 'https://agent.safartravel.sa/.well-known/agent-card.json',
    signature: 'self', status: 'review',
    skills: [
      { id: 'quote', name: { en: 'Quote flights and hotels', ar: 'تسعير الرحلات والفنادق' }, allowed: false },
      { id: 'book', name: { en: 'Book and pay', ar: 'الحجز والدفع' }, allowed: false },
    ],
    dataClasses: [], mandate: { perTask: 0, callsPerDay: 0 }, timeoutMin: 15, linkable: false, calls30d: 0, openTasks: [] },
  { id: 'x_rimal', name: { en: 'Freight quotes', ar: 'عروض أسعار الشحن' }, vendor: 'Rimal Freight', domain: 'ai.rimalfreight.com', cardUrl: 'https://ai.rimalfreight.com/agent.json',
    signature: 'expired', status: 'revoked', statusReason: { en: 'Signature expired and vendor contract ended', ar: 'انتهى التوقيع وانتهى عقد المورد' },
    skills: [{ id: 'quote', name: { en: 'Quote a shipment', ar: 'تسعير شحنة' }, allowed: false }],
    dataClasses: [], mandate: { perTask: 0, callsPerDay: 0 }, ownerId: 'p_khalid', approvedBy: 'p_noura', approvedAt: ago(300 * D), timeoutMin: 10, linkable: false, calls30d: 0, lastCall: ago(80 * D), openTasks: [] },
];
