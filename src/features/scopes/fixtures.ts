import type {
  AccessReview, CatalogAction, Chain, CleanupItem, DirectoryStatus, ExpiryItem, Gateway, GrantDurations, PendingChange, ReviewItem,
  ReviewerProgress, Revoke, Scope, ScopeEntry, ScopeException, ScopeRequest, ScopeTemplate, ScopeVersion,
} from './types';

/** Scopes fixtures. People, groups, agents and connectors come from src/api/fixtures by id. */

const H = 3600e3;
const ago = (h: number) => new Date(Date.now() - h * H).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * H).toISOString();
const D = 24;

type E = Omit<ScopeEntry, 'source'> & { source?: ScopeEntry['source'] };
const e = (x: E): ScopeEntry => ({ source: 'inherited', ...x });

/* Items in the organisation baseline: the ceiling for every scope (P5.1). */
const C = {
  sap: e({ id: 'i_sap', kind: 'connector', refId: 'c_sap', name: { en: 'SAP S/4HANA', ar: 'SAP S/4HANA' }, detail: { en: 'Read and write', ar: 'قراءة وكتابة' }, lastUsed: ago(0.1) }),
  sf: e({ id: 'i_sf', kind: 'connector', refId: 'c_sf', name: { en: 'Salesforce', ar: 'Salesforce' }, detail: { en: 'Read', ar: 'قراءة' }, lastUsed: ago(40) }),
  sn: e({ id: 'i_sn', kind: 'connector', refId: 'c_sn', name: { en: 'ServiceNow', ar: 'ServiceNow' }, detail: { en: 'Read and write', ar: 'قراءة وكتابة' }, lastUsed: ago(0.05) }),
  wd: e({ id: 'i_wd', kind: 'connector', refId: 'c_wd', name: { en: 'Workday', ar: 'Workday' }, detail: { en: 'Read', ar: 'قراءة' }, lastUsed: ago(0.6) }),
  sp: e({ id: 'i_sp', kind: 'connector', refId: 'c_sp', name: { en: 'SharePoint', ar: 'SharePoint' }, detail: { en: 'Read', ar: 'قراءة' }, lastUsed: ago(3) }),
  bank: e({ id: 'i_bank', kind: 'connector', refId: 'c_bank', name: { en: 'Bank API (SNB)', ar: 'واجهة البنك (SNB)' }, detail: { en: 'Payments', ar: 'المدفوعات' }, lastUsed: ago(0.3) }),
  libFin: e({ id: 'i_lib_fin', kind: 'library', name: { en: 'Finance policies', ar: 'سياسات المالية' }, detail: { en: 'SharePoint', ar: 'SharePoint' }, lastUsed: ago(2) }),
  libVen: e({ id: 'i_lib_ven', kind: 'library', name: { en: 'Vendor contracts', ar: 'عقود الموردين' }, detail: { en: 'SharePoint', ar: 'SharePoint' }, lastUsed: ago(20) }),
  libHr: e({ id: 'i_lib_hr', kind: 'library', name: { en: 'HR handbook', ar: 'دليل الموارد البشرية' }, detail: { en: 'SharePoint', ar: 'SharePoint' }, lastUsed: ago(1) }),
  libKb: e({ id: 'i_lib_kb', kind: 'library', name: { en: 'Service desk answers', ar: 'إجابات مكتب الخدمة' }, detail: { en: 'ServiceNow', ar: 'ServiceNow' }, lastUsed: ago(0.05) }),
  libArch: e({ id: 'i_lib_arch', kind: 'library', name: { en: 'Payroll archive 2019', ar: 'أرشيف الرواتب 2019' }, detail: { en: 'SharePoint', ar: 'SharePoint' }, lastUsed: null, missing: { en: 'Library deleted in SharePoint on 4 Dec', ar: 'حُذفت المكتبة من SharePoint في 4 ديسمبر' } }),
  read: e({ id: 'act_read', kind: 'action', name: { en: 'Read records', ar: 'قراءة السجلات' }, autonomy: 'alone', lastUsed: ago(0.05) }),
  draft: e({ id: 'act_draft', kind: 'action', name: { en: 'Create drafts', ar: 'إنشاء المسودات' }, autonomy: 'alone', lastUsed: ago(0.2) }),
  post: e({ id: 'act_post', kind: 'action', refId: 'c_sap', name: { en: 'Post invoices to SAP', ar: 'ترحيل الفواتير إلى SAP' }, autonomy: 'notify', lastUsed: ago(0.2) }),
  pay: e({ id: 'act_pay', kind: 'action', refId: 'c_bank', name: { en: 'Send payment', ar: 'إرسال دفعة' }, autonomy: 'ask', amountLimit: 250000, source: 'locked', lockedBy: 's_org', lastUsed: ago(0.3) }),
  email: e({ id: 'act_email', kind: 'action', name: { en: 'Send external email', ar: 'إرسال بريد خارجي' }, autonomy: 'ask', lastUsed: ago(5) }),
  ticket: e({ id: 'act_ticket', kind: 'action', refId: 'c_sn', name: { en: 'Update tickets', ar: 'تحديث التذاكر' }, autonomy: 'alone', lastUsed: ago(0.05) }),
  payroll: e({ id: 'act_payroll', kind: 'action', refId: 'c_wd', name: { en: 'Change payroll', ar: 'تعديل الرواتب' }, autonomy: 'ask', lastUsed: ago(30) }),
  vendor: e({ id: 'act_vendor', kind: 'action', refId: 'c_sap', name: { en: 'Create vendor record', ar: 'إنشاء سجل مورد' }, autonomy: 'ask', lastUsed: ago(20) }),
  sonnet: e({ id: 'm_sonnet', kind: 'model', name: { en: 'Claude Sonnet', ar: 'Claude Sonnet' }, detail: { en: 'Riyadh region', ar: 'منطقة الرياض' }, lastUsed: ago(0.05) }),
  haiku: e({ id: 'm_haiku', kind: 'model', name: { en: 'Claude Haiku', ar: 'Claude Haiku' }, detail: { en: 'Riyadh region', ar: 'منطقة الرياض' }, lastUsed: ago(0.1) }),
  gpt: e({ id: 'm_gpt', kind: 'model', name: { en: 'GPT-4.1', ar: 'GPT-4.1' }, detail: { en: 'Jeddah region', ar: 'منطقة جدة' }, lastUsed: ago(2) }),
  internal: e({ id: 'd_internal', kind: 'data', name: { en: 'Internal', ar: 'داخلية' }, lastUsed: ago(0.05) }),
  conf: e({ id: 'd_conf', kind: 'data', name: { en: 'Confidential', ar: 'سرية' }, lastUsed: ago(0.2) }),
  restricted: e({ id: 'd_restricted', kind: 'data', name: { en: 'Restricted', ar: 'مقيدة' }, detail: { en: 'Payroll and health', ar: 'الرواتب والصحة' }, source: 'locked', lockedBy: 's_org', lastUsed: ago(30) }),
  teams: e({ id: 'ch_teams', kind: 'channel', refId: 'c_teams', name: { en: 'Microsoft Teams', ar: 'Microsoft Teams' }, lastUsed: ago(0.05) }),
  mail: e({ id: 'ch_mail', kind: 'channel', refId: 'c_mail', name: { en: 'Exchange email', ar: 'بريد Exchange' }, lastUsed: ago(50) }),
  zatca: e({ id: 'x_zatca', kind: 'external', refId: 'a_ext_tax', name: { en: 'ZATCA e-invoice check', ar: 'فحص الفوترة الإلكترونية' }, detail: { en: 'External vendor agent', ar: 'وكيل خارجي من مورد' }, lastUsed: ago(2) }),
};

const added = (x: ScopeEntry): ScopeEntry => ({ ...x, source: 'added', lockedBy: undefined });
const pick = (x: ScopeEntry, o: Partial<ScopeEntry> = {}): ScopeEntry => ({ ...x, ...o });

export const SCOPES: Scope[] = [
  {
    id: 's_org', layer: 'baseline', ownerId: 'p_noura', status: 'active', version: 14, changedAt: ago(6 * D), changedById: 'p_noura',
    name: { en: 'Organisation baseline', ar: 'النطاق الأساسي للمؤسسة' },
    description: { en: 'Everything any agent in Riyadh Finance may touch. Every other scope is narrower.', ar: 'كل ما يحق لأي وكيل في مالية الرياض الوصول إليه، وكل نطاق آخر أضيق منه.' },
    entries: [C.sap, C.sf, C.sn, C.wd, C.sp, C.bank, C.libFin, C.libVen, C.libHr, C.libKb, C.read, C.draft, C.post, C.pay, C.email, C.ticket, C.payroll, C.vendor, C.sonnet, C.haiku, C.gpt, C.internal, C.conf, C.restricted, C.teams, C.mail, C.zatca].map(added),
    audience: 'org', limits: { steps: 200, minutes: 30, costPerRun: 200, parallel: 8, depth: 3 },
    serviceIdentity: { allowed: true, approverId: 'p_noura' }, locks: ['data'],
    assignments: [{ kind: 'group', id: 'g_builders', addedAt: ago(90 * D), addedById: 'p_noura' }],
    agentIds: ['a_invoice', 'a_close', 'a_vendor', 'a_expense', 'a_tickets', 'a_fleet', 'a_leave', 'a_payroll', 'a_access', 'a_contract', 'a_p2p', 'a_ext_tax'],
  },
  {
    id: 's_fin', layer: 'department', parentId: 's_org', teamId: 't_fin', ownerId: 'p_sara', status: 'active', version: 9, changedAt: ago(11 * D), changedById: 'p_sara',
    name: { en: 'Finance', ar: 'المالية' },
    description: { en: 'Finance systems, payments with a person deciding, finance libraries.', ar: 'أنظمة المالية والمدفوعات بقرار من شخص ومكتبات المالية.' },
    entries: [C.sap, C.sp, C.bank, C.libFin, C.libVen, C.read, C.draft, C.post, C.pay, C.email, C.vendor, C.sonnet, C.haiku, C.internal, C.conf, C.teams, C.mail, C.zatca],
    audience: 'groups', audienceGroupIds: ['g_fin_all'], limits: { steps: 150, minutes: 20, costPerRun: 150, parallel: 6, depth: 3 },
    serviceIdentity: { allowed: true, approverId: 'p_sara' }, locks: ['limits'],
    assignments: [{ kind: 'group', id: 'g_fin_all', addedAt: ago(80 * D), addedById: 'p_noura' }],
    agentIds: ['a_invoice', 'a_close', 'a_vendor', 'a_expense', 'a_p2p', 'a_ext_tax'],
  },
  {
    id: 's_fin_ap', layer: 'team', parentId: 's_fin', teamId: 't_fin', ownerId: 'p_sara', status: 'active', version: 6, changedAt: ago(2 * D), changedById: 'p_sara',
    name: { en: 'Accounts payable agents', ar: 'وكلاء الحسابات الدائنة' },
    description: { en: 'Match invoices, post them to SAP and prepare payments for a person to release.', ar: 'مطابقة الفواتير وترحيلها إلى SAP وتجهيز الدفعات ليطلقها شخص.' },
    entries: [C.sap, C.bank, C.libFin, C.libVen, C.read, C.draft, C.post, pick(C.pay, { amountLimit: 100000 }), C.vendor, C.sonnet, C.internal, C.conf, C.teams, C.zatca],
    audience: 'team', limits: { steps: 100, minutes: 15, costPerRun: 120, parallel: 4, depth: 2 },
    serviceIdentity: { allowed: false }, locks: [],
    assignments: [
      { kind: 'group', id: 'g_fin_ap', addedAt: ago(60 * D), addedById: 'p_sara' },
      { kind: 'builder', id: 'p_lama', addedAt: ago(45 * D), addedById: 'p_sara' },
      { kind: 'person', id: 'p_hind', addedAt: ago(9 * D), addedById: 'p_sara' },
    ],
    agentIds: ['a_invoice', 'a_p2p', 'a_vendor', 'a_ext_tax'], pendingChangeId: 'chg_1',
  },
  {
    id: 's_fin_ctrl', layer: 'team', parentId: 's_fin', teamId: 't_fin', ownerId: 'p_hind', status: 'active', version: 4, changedAt: ago(20 * D), changedById: 'p_hind',
    name: { en: 'Controller agents', ar: 'وكلاء المراقبة المالية' },
    description: { en: 'Accruals, reconciliations and expense checks. No payments.', ar: 'الاستحقاقات والتسويات وفحص المصروفات، دون مدفوعات.' },
    entries: [C.sap, C.libFin, C.read, C.draft, pick(C.post, { autonomy: 'ask' }), C.sonnet, C.haiku, C.internal, C.conf, C.teams],
    audience: 'team', limits: { steps: 120, minutes: 20, costPerRun: 80, parallel: 4, depth: 2 },
    serviceIdentity: { allowed: true, approverId: 'p_sara' }, locks: [],
    assignments: [{ kind: 'person', id: 'p_hind', addedAt: ago(70 * D), addedById: 'p_sara' }, { kind: 'builder', id: 'p_lama', addedAt: ago(70 * D), addedById: 'p_sara' }],
    agentIds: ['a_close', 'a_expense'],
  },
  {
    id: 's_ops', layer: 'department', parentId: 's_org', teamId: 't_ops', ownerId: 'p_khalid', status: 'active', version: 5, changedAt: ago(30 * D), changedById: 'p_khalid',
    name: { en: 'Operations', ar: 'العمليات' },
    description: { en: 'Service desk and fleet systems.', ar: 'أنظمة مكتب الخدمة والأسطول.' },
    entries: [C.sn, C.sp, C.libKb, C.read, C.draft, C.ticket, C.email, C.sonnet, C.haiku, C.gpt, C.internal, C.teams, C.mail],
    audience: 'groups', audienceGroupIds: ['g_ops_all'], limits: { steps: 150, minutes: 20, costPerRun: 60, parallel: 8, depth: 2 },
    serviceIdentity: { allowed: true, approverId: 'p_khalid' }, locks: [],
    assignments: [{ kind: 'group', id: 'g_ops_all', addedAt: ago(85 * D), addedById: 'p_noura' }],
    agentIds: ['a_tickets', 'a_fleet'],
  },
  {
    id: 's_ops_desk', layer: 'team', parentId: 's_ops', teamId: 't_ops', ownerId: 'p_maha', status: 'active', version: 7, changedAt: ago(1 * D), changedById: 'p_khalid',
    name: { en: 'Service desk agents', ar: 'وكلاء مكتب الخدمة' },
    description: { en: 'Route tickets and draft replies.', ar: 'توجيه التذاكر وصياغة الردود.' },
    entries: [C.sn, C.libKb, C.read, C.draft, pick(C.ticket, { autonomy: 'notify' }), C.haiku, C.internal, C.teams],
    audience: 'team', limits: { steps: 60, minutes: 10, costPerRun: 20, parallel: 8, depth: 1 },
    serviceIdentity: { allowed: true, approverId: 'p_khalid' }, locks: [],
    assignments: [{ kind: 'group', id: 'g_ops_all', addedAt: ago(60 * D), addedById: 'p_khalid' }, { kind: 'builder', id: 'p_turki', addedAt: ago(60 * D), addedById: 'p_khalid' }],
    agentIds: ['a_tickets'],
  },
  {
    id: 's_ops_fleet', layer: 'team', parentId: 's_ops', teamId: 't_ops', ownerId: 'p_khalid', status: 'active', version: 2, changedAt: ago(40 * D), changedById: 'p_khalid',
    name: { en: 'Fleet agents', ar: 'وكلاء الأسطول' },
    description: { en: 'Maintenance scheduling from telematics.', ar: 'جدولة الصيانة من بيانات التتبع.' },
    entries: [C.sn, C.read, C.draft, pick(C.ticket, { autonomy: 'ask' }), C.haiku, C.internal, C.teams],
    audience: 'team', limits: { steps: 60, minutes: 10, costPerRun: 20, parallel: 2, depth: 1 },
    serviceIdentity: { allowed: false }, locks: [],
    assignments: [{ kind: 'builder', id: 'p_turki', addedAt: ago(50 * D), addedById: 'p_khalid' }],
    agentIds: ['a_fleet'],
  },
  {
    id: 's_ppl', layer: 'department', parentId: 's_org', teamId: 't_ppl', ownerId: 'p_reem', status: 'active', version: 6, changedAt: ago(9 * D), changedById: 'p_reem',
    name: { en: 'People', ar: 'الموارد البشرية' },
    description: { en: 'Leave and payroll, restricted data with a person deciding.', ar: 'الإجازات والرواتب، والبيانات المقيدة بقرار من شخص.' },
    entries: [C.wd, C.sp, C.libHr, C.libArch, C.read, C.draft, C.payroll, C.sonnet, C.internal, C.conf, C.restricted, C.teams],
    audience: 'groups', audienceGroupIds: ['g_ppl_all'], limits: { steps: 100, minutes: 15, costPerRun: 50, parallel: 4, depth: 2 },
    serviceIdentity: { allowed: false }, locks: [],
    assignments: [{ kind: 'group', id: 'g_ppl_all', addedAt: ago(85 * D), addedById: 'p_noura' }, { kind: 'builder', id: 'p_nasser', addedAt: ago(85 * D), addedById: 'p_reem' }],
    agentIds: ['a_leave', 'a_payroll'],
  },
  {
    id: 's_it', layer: 'department', parentId: 's_org', teamId: 't_it', ownerId: 'p_omar', status: 'active', version: 3, changedAt: ago(15 * D), changedById: 'p_omar',
    name: { en: 'IT governance', ar: 'حوكمة تقنية المعلومات' },
    description: { en: 'Access reviews across finance systems, read only.', ar: 'مراجعات الوصول في أنظمة المالية، للقراءة فقط.' },
    entries: [C.sf, C.sap, C.read, C.draft, C.sonnet, C.internal, C.conf, C.teams],
    audience: 'groups', audienceGroupIds: ['g_it_all'], limits: { steps: 200, minutes: 30, costPerRun: 100, parallel: 4, depth: 1 },
    serviceIdentity: { allowed: true, approverId: 'p_noura' }, locks: [],
    assignments: [{ kind: 'group', id: 'g_it_all', addedAt: ago(70 * D), addedById: 'p_noura' }],
    agentIds: ['a_access'],
  },
  {
    id: 's_legal', layer: 'department', parentId: 's_org', teamId: 't_legal', ownerId: 'p_mansour', status: 'retired', version: 2, changedAt: ago(35 * D), changedById: 'p_noura',
    name: { en: 'Legal drafting', ar: 'الصياغة القانونية' },
    description: { en: 'Contract comparison against the legal playbook.', ar: 'مقارنة العقود بدليل الشؤون القانونية.' },
    entries: [C.sp, C.libVen, C.read, C.draft, C.sonnet, C.internal, C.conf],
    audience: 'builder', limits: { steps: 80, minutes: 15, costPerRun: 40, parallel: 2, depth: 1 },
    serviceIdentity: { allowed: false }, locks: [],
    assignments: [{ kind: 'builder', id: 'p_omar', addedAt: ago(100 * D), addedById: 'p_noura' }],
    agentIds: ['a_contract'],
  },
  {
    id: 's_sandbox', layer: 'department', parentId: 's_org', ownerId: 'p_omar', status: 'active', version: 1, changedAt: ago(60 * D), changedById: 'p_omar',
    name: { en: 'Pilot sandbox', ar: 'بيئة التجربة' },
    description: { en: 'Read-only research for pilots.', ar: 'بحث للقراءة فقط في التجارب.' },
    entries: [C.sp, C.read, C.haiku, C.internal],
    audience: 'builder', limits: { steps: 50, minutes: 10, costPerRun: 10, parallel: 1, depth: 1 },
    serviceIdentity: { allowed: false }, locks: [], assignments: [], agentIds: [],
  },
];

export const TEMPLATES: ScopeTemplate[] = [
  { id: 'research', name: { en: 'Read-only research', ar: 'بحث للقراءة فقط' }, detail: { en: 'Libraries and read actions, no writes', ar: 'مكتبات وإجراءات قراءة، دون كتابة' } },
  { id: 'drafting', name: { en: 'Drafting', ar: 'صياغة' }, detail: { en: 'Read and create drafts for a person to send', ar: 'قراءة وإنشاء مسودات يرسلها شخص' } },
  { id: 'finance', name: { en: 'Finance actions', ar: 'إجراءات مالية' }, detail: { en: 'Post and pay, every payment asks a person', ar: 'ترحيل ودفع، وكل دفعة بقرار من شخص' } },
  { id: 'blank', name: { en: 'Blank', ar: 'فارغ' }, detail: { en: 'Start with nothing', ar: 'البدء دون عناصر' } },
];

export const TEMPLATE_ENTRIES: Record<ScopeTemplate['id'], string[]> = {
  research: ['i_sp', 'i_lib_fin', 'act_read', 'm_haiku', 'd_internal'],
  drafting: ['i_sp', 'i_lib_fin', 'act_read', 'act_draft', 'm_sonnet', 'd_internal', 'ch_teams'],
  finance: ['i_sap', 'i_bank', 'i_lib_fin', 'act_read', 'act_draft', 'act_post', 'act_pay', 'm_sonnet', 'd_internal', 'd_conf', 'ch_teams'],
  blank: [],
};

export const VERSIONS: ScopeVersion[] = [
  { scopeId: 's_fin_ap', version: 6, at: ago(2 * D), byId: 'p_sara', reason: { en: 'Quarter close needs payments up to SAR 100,000.00 prepared', ar: 'يتطلب إقفال الربع تجهيز دفعات حتى 100,000.00 ر.س' }, summary: { en: 'Payment limit raised', ar: 'رُفع حد الدفعة' }, before: { pay: { en: 'SAR 50,000.00', ar: '50,000.00 ر.س' } }, after: { pay: { en: 'SAR 100,000.00', ar: '100,000.00 ر.س' } } },
  { scopeId: 's_fin_ap', version: 5, at: ago(14 * D), byId: 'p_sara', reason: { en: 'Vendor onboarding moved into this team', ar: 'انتقل تسجيل الموردين إلى هذا الفريق' }, summary: { en: 'Added Create vendor record', ar: 'أُضيف إنشاء سجل مورد' }, before: { vendor: { en: 'Not included', ar: 'غير مُضمَّن' } }, after: { vendor: { en: 'Ask a person', ar: 'يطلب موافقة شخص' } } },
  { scopeId: 's_fin_ap', version: 4, at: ago(33 * D), byId: 'p_noura', reason: { en: 'GPT-4.1 runs outside the Riyadh region', ar: 'يعمل GPT-4.1 خارج منطقة الرياض' }, summary: { en: 'Removed GPT-4.1', ar: 'أُزيل GPT-4.1' }, before: { models: 'Claude Sonnet, GPT-4.1' }, after: { models: 'Claude Sonnet' } },
  { scopeId: 's_fin_ap', version: 3, at: ago(51 * D), byId: 'p_sara', reason: { en: 'E-invoices must pass the ZATCA check', ar: 'يجب أن تجتاز الفواتير الإلكترونية فحص الهيئة' }, summary: { en: 'Added ZATCA e-invoice check', ar: 'أُضيف فحص الفوترة الإلكترونية' }, before: { external: { en: 'None', ar: 'لا يوجد' } }, after: { external: { en: 'ZATCA e-invoice check', ar: 'فحص الفوترة الإلكترونية من الهيئة' } } },
  { scopeId: 's_fin_ap', version: 2, at: ago(58 * D), byId: 'p_sara', reason: { en: 'Pilot feedback', ar: 'ملاحظات التجربة' }, summary: { en: 'Post invoices set to Act and notify', ar: 'ضُبط ترحيل الفواتير على ينفّذ ثم يُبلغ' }, before: { post: { en: 'Ask a person', ar: 'يطلب موافقة شخص' } }, after: { post: { en: 'Act and notify', ar: 'ينفّذ ثم يُبلغ' } } },
  { scopeId: 's_fin_ap', version: 1, at: ago(60 * D), byId: 'p_sara', reason: { en: 'New team scope', ar: 'نطاق فريق جديد' }, summary: { en: 'Created from Finance actions template', ar: 'أُنشئ من قالب الإجراءات المالية' }, before: {}, after: { template: { en: 'Finance actions', ar: 'الإجراءات المالية' } } },
  { scopeId: 's_org', version: 14, at: ago(6 * D), byId: 'p_noura', reason: { en: 'Restricted data needs a person on every action', ar: 'البيانات المقيدة تتطلب شخصًا في كل إجراء' }, summary: { en: 'Locked Restricted data for every scope', ar: 'قُفلت البيانات المقيدة لكل النطاقات' }, before: { restricted: { en: 'Unlocked', ar: 'غير مقفلة' } }, after: { restricted: { en: 'Locked', ar: 'مقفلة' } } },
  { scopeId: 's_org', version: 13, at: ago(40 * D), byId: 'p_noura', reason: { en: 'ZATCA integration live', ar: 'تشغيل التكامل مع الهيئة' }, summary: { en: 'Added ZATCA e-invoice check', ar: 'أُضيف فحص الفوترة الإلكترونية' }, before: { external: { en: 'None', ar: 'لا يوجد' } }, after: { external: { en: 'ZATCA e-invoice check', ar: 'فحص الفوترة الإلكترونية من الهيئة' } } },
];

export const EXCEPTIONS: ScopeException[] = [
  { id: 'ex_1', holder: { kind: 'agent', id: 'a_invoice' }, item: { en: 'SAP write: post credit notes', ar: 'الكتابة في SAP: ترحيل إشعارات الدائن' }, parentScopeId: 's_fin_ap', reason: { en: 'Year-end supplier credit notes', ar: 'إشعارات دائن الموردين لنهاية العام' }, grantedById: 'p_sara', grantedAt: ago(27 * D), endsAt: ahead(3 * D), requestId: 'rq_old', status: 'active', notifiedAt: ago(4) },
  { id: 'ex_2', holder: { kind: 'person', id: 'p_yousef' }, item: { en: 'Send payment up to SAR 250,000.00', ar: 'إرسال دفعة حتى 250,000.00 ر.س' }, parentScopeId: 's_fin', reason: { en: 'Quarter-end treasury runs', ar: 'تشغيلات الخزينة لنهاية الربع' }, grantedById: 'p_noura', grantedAt: ago(10 * D), endsAt: ahead(20 * D), status: 'active' },
  { id: 'ex_3', holder: { kind: 'fde', id: 'p_fde_ali' }, item: { en: 'Builder rights in Finance test workspace', ar: 'صلاحيات البناء في مساحة اختبار المالية' }, parentScopeId: 's_fin', reason: { en: 'Pilot set-up engagement', ar: 'مهمة إعداد التجربة' }, grantedById: 'p_noura', grantedAt: ago(25 * D), endsAt: ahead(5 * D), status: 'active', notifiedAt: ago(20) },
  { id: 'ex_4', holder: { kind: 'agent', id: 'a_tickets' }, item: { en: 'ServiceNow write: close incidents', ar: 'الكتابة في ServiceNow: إغلاق الحوادث' }, parentScopeId: 's_ops_desk', reason: { en: 'Backlog clean-up', ar: 'تنظيف المتراكم' }, grantedById: 'p_khalid', grantedAt: ago(38 * D), endsAt: ago(8 * D), status: 'ended' },
];

export const DURATIONS: GrantDurations = { defaultDays: 30, maxDays: 60 };

export const REQUESTS: ScopeRequest[] = [
  {
    id: 'rq_1', requester: { kind: 'person', id: 'p_lama' }, agentId: 'a_invoice', item: { en: 'SAP write: post supplier refunds', ar: 'الكتابة في SAP: ترحيل مبالغ مستردة للموردين' }, itemKind: 'action', itemOwnerId: 'p_omar',
    reason: { en: 'Refunds arrive with credit notes at year end and now wait for a person to key them.', ar: 'تصل المبالغ المستردة مع إشعارات الدائن نهاية العام وتنتظر الآن شخصًا لإدخالها.' },
    risk: 'high', days: 30, createdAt: ago(3), state: 'waiting', reviewerId: 'p_noura', reviewerRole: 'admin', mergedCount: 1,
    before: { 'SAP S/4HANA': { en: 'Read, post invoices', ar: 'القراءة وترحيل الفواتير' }, refunds: { en: 'Not included', ar: 'غير مُضمَّن' } }, after: { 'SAP S/4HANA': { en: 'Read, post invoices, post refunds', ar: 'القراءة وترحيل الفواتير والمبالغ المستردة' }, refunds: { en: 'Act and notify', ar: 'ينفّذ ثم يُبلغ' } },
    impact: { people: 2, runs: 3, decisions: 1 },
  },
  {
    id: 'rq_2', requester: { kind: 'agent', id: 'a_close' }, agentId: 'a_close', item: { en: 'Audit working papers 2026', ar: 'أوراق عمل التدقيق 2026' }, itemKind: 'library', itemOwnerId: 'p_huda',
    reason: { en: 'Four accrual runs stopped because the support schedules sit in this library.', ar: 'توقفت أربع عمليات استحقاق لأن جداول الإسناد محفوظة في هذه المكتبة.' },
    risk: 'medium', days: 7, createdAt: ago(5), state: 'waiting', reviewerId: 'p_noura', reviewerRole: 'admin',
    evidence: { runs: ['run_8812', 'run_8820', 'run_8833', 'run_8840'], blocked: 4, confidence: { en: 'Fairly sure. 3 of 4 stopped runs read the same 2 files.', ar: 'مرجّح. قرأت 3 من 4 عمليات متوقفة الملفين نفسيهما.' }, cost: 4.2 },
    before: { libraries: { en: 'Finance policies', ar: 'السياسات المالية' } }, after: { libraries: { en: 'Finance policies, Audit working papers 2026 (read)', ar: 'السياسات المالية، وأوراق عمل التدقيق 2026 (قراءة)' } },
    impact: { people: 1, runs: 0, decisions: 0 },
  },
  {
    id: 'rq_3', requester: { kind: 'person', id: 'p_turki' }, agentId: 'a_fleet', item: { en: 'ServiceNow write: create work orders', ar: 'الكتابة في ServiceNow: إنشاء أوامر العمل' }, itemKind: 'action',
    reason: { en: 'Maintenance alerts should open a work order without a person retyping it.', ar: 'يجب أن تفتح تنبيهات الصيانة أمر عمل دون أن يعيد شخص كتابته.' },
    risk: 'medium', days: 90, createdAt: ago(55), state: 'escalated', reviewerId: 'p_noura', reviewerRole: 'admin', escalatedAt: ago(7),
    before: { ServiceNow: { en: 'Read', ar: 'قراءة' } }, after: { ServiceNow: { en: 'Read, create work orders', ar: 'القراءة وإنشاء أوامر العمل' } }, impact: { people: 4, runs: 0, decisions: 0 },
  },
  {
    id: 'rq_4', requester: { kind: 'person', id: 'p_nasser' }, agentId: 'a_payroll', item: { en: 'Restricted data: salary history', ar: 'بيانات مقيدة: سجل الرواتب' }, itemKind: 'data', itemOwnerId: 'p_reem',
    reason: { en: 'Variance needs the last 12 months of salary lines.', ar: 'يحتاج شرح الفروقات بنود الرواتب لآخر 12 شهرًا.' },
    risk: 'high', days: 90, createdAt: ago(20), state: 'waiting', reviewerId: 'p_reem', reviewerRole: 'item_owner',
    before: { dataClasses: { en: 'Internal, Confidential', ar: 'داخلية، سرية' } }, after: { dataClasses: { en: 'Internal, Confidential, Restricted (salary history)', ar: 'داخلية، سرية، مقيدة (سجل الرواتب)' } }, impact: { people: 3, runs: 1, decisions: 2 },
  },
  {
    id: 'rq_5', requester: { kind: 'person', id: 'p_noura' }, agentId: 'a_access', item: { en: 'Workday read: worker records', ar: 'القراءة من Workday: سجلات الموظفين' }, itemKind: 'connector', itemOwnerId: 'p_reem',
    reason: { en: 'Reviews must check leavers against current access.', ar: 'يجب أن تطابق المراجعات المغادرين مع الوصول الحالي.' },
    risk: 'medium', days: 30, createdAt: ago(26), state: 'waiting', reviewerId: 'p_omar', reviewerRole: 'admin',
    before: { connectors: 'Salesforce, SAP S/4HANA' }, after: { connectors: { en: 'Salesforce, SAP S/4HANA, Workday (read)', ar: 'Salesforce، SAP S/4HANA، Workday (قراءة)' } }, impact: { people: 0, runs: 0, decisions: 0 },
  },
  {
    id: 'rq_6', requester: { kind: 'agent', id: 'a_vendor' }, agentId: 'a_vendor', item: { en: 'Salesforce read: supplier accounts', ar: 'القراءة من Salesforce: حسابات الموردين' }, itemKind: 'connector', itemOwnerId: 'p_omar',
    reason: { en: 'New suppliers already exist as Salesforce accounts; checking them avoids duplicates.', ar: 'الموردون الجدد موجودون كحسابات في Salesforce، والتحقق منها يمنع التكرار.' },
    risk: 'low', days: 30, createdAt: ago(1.5), state: 'waiting', reviewerId: 'p_omar', reviewerRole: 'item_owner',
    evidence: { runs: ['run_9021', 'run_9030'], blocked: 2, confidence: { en: 'Unsure. 2 runs found a likely duplicate by name only.', ar: 'غير مؤكد. وجدت عمليتان تكرارًا محتملًا بالاسم فقط.' }, cost: 1.1 },
    before: { connectors: 'SAP S/4HANA, SharePoint' }, after: { connectors: { en: 'SAP S/4HANA, SharePoint, Salesforce (read)', ar: 'SAP S/4HANA، SharePoint، Salesforce (قراءة)' } }, impact: { people: 0, runs: 0, decisions: 0 },
  },
  {
    id: 'rq_7', requester: { kind: 'person', id: 'p_mansour' }, agentId: 'a_contract', item: { en: 'Exchange email: send to suppliers', ar: 'بريد Exchange: الإرسال إلى الموردين' }, itemKind: 'channel',
    reason: { en: 'Send redlines back to suppliers.', ar: 'إرسال التعديلات إلى الموردين.' },
    risk: 'high', days: 30, createdAt: ago(9 * D), state: 'withdrawn', closedReason: { en: 'Closed: requester left the organisation', ar: 'أُغلق: غادر مقدّم الطلب المؤسسة' }, decidedAt: ago(6 * D),
    before: {}, after: {}, impact: { people: 0, runs: 0, decisions: 0 },
  },
  {
    id: 'rq_8', requester: { kind: 'person', id: 'p_lama' }, agentId: 'a_expense', item: { en: 'Bank API (SNB): read statements', ar: 'واجهة البنك (SNB): قراءة الكشوف' }, itemKind: 'connector', itemOwnerId: 'p_sara',
    reason: { en: 'Match card claims to statements.', ar: 'مطابقة مطالبات البطاقات بالكشوف.' },
    risk: 'medium', days: 90, createdAt: ago(4 * D), state: 'narrowed', decidedById: 'p_sara', decidedAt: ago(3 * D), grantedDays: 30,
    decisionNote: { en: 'Corporate card statements only, 30 days', ar: 'كشوف بطاقات الشركة فقط، 30 يومًا' },
    before: { bank: { en: 'Not included', ar: 'غير مُضمَّن' } }, after: { bank: { en: 'Read corporate card statements', ar: 'قراءة كشوف بطاقات الشركة' } }, impact: { people: 1, runs: 0, decisions: 0 },
  },
  {
    id: 'rq_9', requester: { kind: 'person', id: 'p_turki' }, agentId: 'a_tickets', item: { en: 'GPT-4.1 model', ar: 'نموذج GPT-4.1' }, itemKind: 'model',
    reason: { en: 'Better Arabic replies in tests.', ar: 'ردود عربية أفضل في الاختبارات.' },
    risk: 'medium', days: 30, createdAt: ago(6 * D), state: 'declined', decidedById: 'p_noura', decidedAt: ago(5 * D),
    decisionNote: { en: 'Runs outside the Riyadh region. Use Claude Sonnet, which passed the same tests.', ar: 'يعمل خارج منطقة الرياض. استخدم Claude Sonnet الذي اجتاز الاختبارات نفسها.' },
    before: {}, after: {}, impact: { people: 0, runs: 0, decisions: 0 },
  },
  {
    id: 'rq_10', requester: { kind: 'person', id: 'p_lama' }, agentId: 'a_close', item: { en: 'SAP write: post accruals', ar: 'الكتابة في SAP: ترحيل الاستحقاقات' }, itemKind: 'action', itemOwnerId: 'p_omar',
    reason: { en: 'Month-end close', ar: 'إقفال نهاية الشهر' },
    risk: 'high', days: 7, createdAt: ago(8 * D), state: 'approved', decidedById: 'p_sara', decidedAt: ago(7 * D), grantedDays: 7,
    before: {}, after: {}, impact: { people: 0, runs: 0, decisions: 0 },
  },
];

export const REVIEWS: AccessReview[] = [
  { id: 'rv_q4', name: { en: 'Q4 access review', ar: 'مراجعة الوصول للربع الرابع' }, state: 'active', startsAt: ago(8 * D), dueAt: ahead(6 * D), covers: ['assignments', 'exceptions', 'shares'], reviewers: 'both', noResponse: 'flag', total: 480, kept: 268, removed: 44, ownerId: 'p_noura' },
  { id: 'rv_q1', name: { en: 'Q1 2027 access review', ar: 'مراجعة الوصول للربع الأول 2027' }, state: 'scheduled', startsAt: ahead(24 * D), dueAt: ahead(38 * D), covers: ['assignments', 'exceptions', 'shares'], reviewers: 'both', noResponse: 'flag', total: 0, kept: 0, removed: 0, ownerId: 'p_noura' },
  { id: 'rv_pay', name: { en: 'Payments access, special review', ar: 'وصول المدفوعات، مراجعة خاصة' }, state: 'completed', startsAt: ago(40 * D), dueAt: ago(30 * D), covers: ['assignments', 'exceptions'], reviewers: 'team_admins', noResponse: 'remove', total: 36, kept: 31, removed: 5, ownerId: 'p_noura', completedAt: ago(30 * D) },
  { id: 'rv_q3', name: { en: 'Q3 access review', ar: 'مراجعة الوصول للربع الثالث' }, state: 'completed', startsAt: ago(100 * D), dueAt: ago(86 * D), covers: ['assignments', 'exceptions', 'shares'], reviewers: 'both', noResponse: 'flag', total: 452, kept: 401, removed: 51, ownerId: 'p_noura', completedAt: ago(87 * D) },
];

const ri = (id: string, holder: ReviewItem['holder'], en: string, ar: string, kind: ReviewItem['kind'], grantedById: string, lastUsed: string | null, reviewerId: string, o: Partial<ReviewItem> = {}): ReviewItem =>
  ({ id, reviewId: 'rv_q4', holder, item: { en, ar }, kind, grantedById, lastUsed, reviewerId, ...o });

export const REVIEW_ITEMS: ReviewItem[] = [
  ri('it_1', { kind: 'agent', id: 'a_contract' }, 'Legal drafting scope', 'نطاق الصياغة القانونية', 'assignment', 'p_noura', null, 'p_noura', { routedFrom: { id: 'p_mansour', why: 'left' } }),
  ri('it_2', { kind: 'person', id: 'p_omar' }, 'Builder in Accounts payable agents', 'مطوّر في وكلاء الحسابات الدائنة', 'assignment', 'p_sara', ago(150 * D), 'p_noura', { routedFrom: { id: 'p_omar', why: 'self' } }),
  ri('it_3', { kind: 'agent', id: 'a_invoice' }, 'SAP write: post credit notes', 'الكتابة في SAP: ترحيل إشعارات الدائن', 'exception', 'p_sara', ago(0.5), 'p_noura'),
  ri('it_4', { kind: 'group', id: 'g_builders' }, 'Organisation baseline', 'النطاق الأساسي للمؤسسة', 'assignment', 'p_noura', ago(0.1), 'p_noura'),
  ri('it_5', { kind: 'person', id: 'p_bader' }, 'Shared: Ticket triage', 'مشاركة: فرز التذاكر', 'share', 'p_maha', null, 'p_noura'),
  ri('it_6', { kind: 'person', id: 'p_yousef' }, 'Send payment up to SAR 250,000.00', 'إرسال دفعة حتى 250,000.00 ر.س', 'exception', 'p_noura', ago(26), 'p_noura', { decision: 'keep', decidedAt: ago(30) }),
  ri('it_7', { kind: 'agent', id: 'a_access' }, 'IT governance scope', 'نطاق حوكمة تقنية المعلومات', 'assignment', 'p_noura', ago(48), 'p_noura', { decision: 'keep', decidedAt: ago(31) }),
  ri('it_8', { kind: 'person', id: 'p_fde_ali' }, 'Builder rights in Finance test workspace', 'صلاحيات البناء في مساحة اختبار المالية', 'exception', 'p_noura', ago(3), 'p_noura'),
  ri('it_9', { kind: 'group', id: 'g_fin_ap' }, 'Accounts payable agents scope', 'نطاق وكلاء الحسابات الدائنة', 'assignment', 'p_sara', ago(0.2), 'p_sara'),
  ri('it_10', { kind: 'person', id: 'p_hind' }, 'Accounts payable agents scope', 'نطاق وكلاء الحسابات الدائنة', 'assignment', 'p_sara', null, 'p_sara'),
  ri('it_11', { kind: 'agent', id: 'a_p2p' }, 'Shared with Finance, everyone', 'مشاركة مع المالية، الجميع', 'share', 'p_sara', ago(3), 'p_sara', { decision: 'keep', decidedAt: ago(50) }),
  ri('it_12', { kind: 'person', id: 'p_turki' }, 'Builder in Fleet agents', 'مطوّر في وكلاء الأسطول', 'assignment', 'p_khalid', ago(70), 'p_khalid'),
  ri('it_13', { kind: 'agent', id: 'a_fleet' }, 'Fleet agents scope', 'نطاق وكلاء الأسطول', 'assignment', 'p_khalid', ago(70), 'p_khalid'),
  ri('it_14', { kind: 'person', id: 'p_dana' }, 'Shared: Payroll variance', 'مشاركة: فروقات الرواتب', 'share', 'p_reem', ago(400), 'p_reem', { decision: 'remove', decidedAt: ago(20), note: { en: 'Suspended', ar: 'موقوفة' } }),
];

export const REVIEWERS: ReviewerProgress[] = [
  { reviewerId: 'p_noura', total: 96, decided: 71, overdue: false },
  { reviewerId: 'p_sara', total: 142, decided: 118, overdue: false },
  { reviewerId: 'p_khalid', total: 88, decided: 12, overdue: true, remindedAt: ago(30) },
  { reviewerId: 'p_reem', total: 64, decided: 58, overdue: false },
  { reviewerId: 'p_omar', total: 54, decided: 40, overdue: false },
  { reviewerId: 'p_maha', total: 36, decided: 13, overdue: true },
];

export const CLEANUP: CleanupItem[] = [
  { id: 'cl_1', section: 'unused', holder: { kind: 'agent', id: 'a_tickets' }, item: { en: 'Exchange email channel', ar: 'قناة بريد Exchange' }, detail: { en: 'Service desk agents', ar: 'وكلاء مكتب الخدمة' }, lastUsed: ago(140 * D), losers: 0 },
  { id: 'cl_2', section: 'unused', holder: { kind: 'group', id: 'g_ops_all' }, item: { en: 'GPT-4.1 model', ar: 'نموذج GPT-4.1' }, detail: { en: 'Operations', ar: 'العمليات' }, lastUsed: ago(97 * D), losers: 4 },
  { id: 'cl_3', section: 'unused', holder: { kind: 'person', id: 'p_omar' }, item: { en: 'Builder in Accounts payable agents', ar: 'مطوّر في وكلاء الحسابات الدائنة' }, detail: { en: 'Assignment', ar: 'إسناد' }, lastUsed: ago(150 * D), losers: 1 },
  { id: 'cl_4', section: 'unused', holder: { kind: 'agent', id: 'a_leave' }, item: { en: 'Payroll archive 2019', ar: 'أرشيف الرواتب 2019' }, detail: { en: 'Library removed at source', ar: 'حُذفت المكتبة من مصدرها' }, lastUsed: null, losers: 0 },
  { id: 'cl_5', section: 'unused', holder: { kind: 'person', id: 'p_bader' }, item: { en: 'Shared: Ticket triage', ar: 'مشاركة: فرز التذاكر' }, detail: { en: 'Share', ar: 'مشاركة' }, lastUsed: null, losers: 1 },
  { id: 'cl_6', section: 'over', holder: { kind: 'agent', id: 'a_payroll' }, item: { en: 'Restricted data: salary history', ar: 'بيانات مقيدة: سجل الرواتب' }, detail: { en: 'Builder Nasser Albalawi lost Restricted data on 2 Dec', ar: 'فقد المطوّر ناصر البلوي البيانات المقيدة في 2 ديسمبر' }, lastUsed: ago(30), losers: 0 },
  { id: 'cl_7', section: 'over', holder: { kind: 'agent', id: 'a_vendor' }, item: { en: 'SAP write: create vendor record', ar: 'الكتابة في SAP: إنشاء سجل مورد' }, detail: { en: 'Owner Yousef Alghamdi holds SAP read only', ar: 'المالك يوسف الغامدي يملك القراءة فقط في SAP' }, lastUsed: ago(20), losers: 0 },
  { id: 'cl_8', section: 'orphaned', holder: { kind: 'agent', id: 'a_contract' }, item: { en: 'Contract review', ar: 'مراجعة العقود' }, detail: { en: 'Owner Mansour Alharthi left on 1 Dec', ar: 'غادر المالك منصور الحارثي في 1 ديسمبر' }, lastUsed: null, losers: 0 },
  { id: 'cl_9', section: 'orphaned', holder: { kind: 'person', id: 'p_mansour' }, item: { en: 'Legal drafting scope owner', ar: 'مالك نطاق الصياغة القانونية' }, detail: { en: 'Deprovisioned', ar: 'أُلغي حسابه' }, lastUsed: ago(900), losers: 0 },
];

const gw = (id: string, en: string, ar: string, region: string, state: Gateway['state'], at?: string): Gateway => ({ id, name: { en, ar }, region, state, at });
const allGateways = (at: string): Gateway[] => [
  gw('gw_r1', 'Gateway Riyadh A', 'بوابة الرياض أ', 'me-central-1', 'in_force', at),
  gw('gw_r2', 'Gateway Riyadh B', 'بوابة الرياض ب', 'me-central-1', 'in_force', at),
  gw('gw_r3', 'Gateway Riyadh C', 'بوابة الرياض ج', 'me-central-1', 'in_force', at),
  gw('gw_r4', 'Gateway Riyadh D', 'بوابة الرياض د', 'me-central-1', 'in_force', at),
  gw('gw_j1', 'Gateway Jeddah A', 'بوابة جدة أ', 'me-central-2', 'in_force', at),
  gw('gw_j2', 'Gateway Jeddah B', 'بوابة جدة ب', 'me-central-2', 'in_force', at),
  gw('gw_d1', 'Gateway Dammam', 'بوابة الدمام', 'me-central-1', 'in_force', at),
  gw('gw_mr', 'Model router Riyadh', 'موجّه النماذج في الرياض', 'me-central-1', 'in_force', at),
  gw('gw_mj', 'Model router Jeddah', 'موجّه النماذج في جدة', 'me-central-2', 'in_force', at),
  gw('gw_cr', 'Connector hub Riyadh', 'مركز الموصلات في الرياض', 'me-central-1', 'in_force', at),
  gw('gw_cj', 'Connector hub Jeddah', 'مركز الموصلات في جدة', 'me-central-2', 'in_force', at),
  gw('gw_ch', 'Channel relay', 'مرحّل القنوات', 'me-central-1', 'in_force', at),
];

export const REVOKES: Revoke[] = [
  {
    id: 'rvk_2', item: { en: 'GPT-4.1 model', ar: 'نموذج GPT-4.1' }, itemKind: 'model', byId: 'p_noura', at: ago(0.3),
    reason: { en: 'Vendor notice: requests may be logged outside the region.', ar: 'إشعار من المورد: قد تُسجَّل الطلبات خارج المنطقة.' },
    effect: 'keep', scopeIds: ['s_org', 's_ops'], agents: 3, runs: 2, decisionsReturned: 1, tokensCut: 34, notified: ['p_khalid', 'p_maha', 'p_turki'],
    gateways: allGateways(ago(0.3)).map((g) => (g.id === 'gw_mj' ? { ...g, state: 'failed', at: undefined } : g)),
  },
  {
    id: 'rvk_1', item: { en: 'Exchange email channel', ar: 'قناة بريد Exchange' }, itemKind: 'channel', refId: 'c_mail', byId: 'p_omar', at: ago(2 * D),
    reason: { en: 'Connector credentials leaked in a ticket.', ar: 'تسرّبت بيانات اعتماد الموصل في تذكرة.' },
    effect: 'pause', scopeIds: ['s_org', 's_fin', 's_ops'], agents: 4, runs: 6, decisionsReturned: 3, tokensCut: 112, notified: ['p_sara', 'p_khalid', 'p_hind', 'p_maha'],
    gateways: allGateways(ago(2 * D)),
  },
  {
    id: 'rvk_0', item: { en: 'Salesforce connector', ar: 'موصل Salesforce' }, itemKind: 'connector', refId: 'c_sf', byId: 'p_noura', at: ago(21 * D),
    reason: { en: 'Suspicious bulk export from the connector account.', ar: 'تصدير جماعي مريب من حساب الموصل.' },
    effect: 'keep', scopeIds: ['s_org', 's_it'], agents: 1, runs: 0, decisionsReturned: 0, tokensCut: 8, notified: ['p_omar'],
    gateways: allGateways(ago(21 * D)), restoredAt: ago(20 * D), restoredById: 'p_omar',
  },
];

export const PENDING_CHANGES: PendingChange[] = [
  {
    id: 'chg_1', scopeId: 's_fin_ap', title: { en: 'Remove Send payment from Accounts payable agents', ar: 'إزالة إرسال الدفعات من وكلاء الحسابات الدائنة' },
    authorId: 'p_omar', at: ago(1.2), reason: { en: 'Payments move to the Procure to pay agent only after the January release.', ar: 'تنتقل المدفوعات إلى وكيل الشراء إلى السداد وحده بعد إصدار يناير.' },
    effect: 'keep', before: { pay: { en: 'Ask a person, up to SAR 100,000.00', ar: 'يطلب موافقة شخص، حتى 100,000.00 ر.س' }, bank: { en: 'Payments', ar: 'المدفوعات' } }, after: { pay: { en: 'Not included', ar: 'غير مُضمَّن' }, bank: { en: 'Read statements', ar: 'قراءة الكشوف' } },
    impact: { agents: 2, people: 2, runs: 1, decisions: 2 }, state: 'pending',
  },
  {
    id: 'chg_2', scopeId: 's_fin', title: { en: 'Lower cost per run in Finance to SAR 100.00', ar: 'خفض تكلفة التشغيل في المالية إلى 100.00 ر.س' },
    authorId: 'p_noura', at: ago(5), reason: { en: 'Model prices fell; keep runs under the new budget.', ar: 'انخفضت أسعار النماذج، والإبقاء على التشغيلات ضمن الميزانية الجديدة.' },
    effect: 'keep', before: { cost: { en: 'SAR 150.00', ar: '150.00 ر.س' } }, after: { cost: { en: 'SAR 100.00', ar: '100.00 ر.س' } }, impact: { agents: 6, people: 0, runs: 0, decisions: 0 }, state: 'pending',
  },
];

export const EXPIRY: ExpiryItem[] = [
  { id: 'xp_1', kind: 'grant', agentId: 'a_invoice', item: { en: 'SAP write: post credit notes', ar: 'الكتابة في SAP: ترحيل إشعارات الدائن' }, detail: { en: 'Granted by Sara Alotaibi', ar: 'منحتها سارة العتيبي' }, at: ahead(3 * D), notified: ['p_sara', 'p_lama'] },
  { id: 'xp_2', kind: 'fde', personId: 'p_fde_ali', item: { en: 'Builder rights in Finance test workspace', ar: 'صلاحيات البناء في مساحة اختبار المالية' }, detail: { en: 'FDE engagement access', ar: 'وصول مهمة المهندس الميداني' }, at: ahead(5 * D), notified: ['p_noura', 'p_fde_ali'] },
  { id: 'xp_3', kind: 'exception', personId: 'p_yousef', item: { en: 'Send payment up to SAR 250,000.00', ar: 'إرسال دفعة حتى 250,000.00 ر.س' }, detail: { en: 'Granted by Noura Alharbi', ar: 'منحتها نورة الحربي' }, at: ahead(20 * D) },
  { id: 'xp_4', kind: 'orphan', agentId: 'a_contract', item: { en: 'Owner Mansour Alharthi left', ar: 'غادر المالك منصور الحارثي' }, detail: { en: 'Actions now ask a person. Pauses unless someone accepts ownership.', ar: 'صارت الإجراءات تطلب موافقة شخص، ويتوقف الوكيل ما لم يقبل أحد ملكيته.' }, at: ahead(2 * D), notified: ['p_noura'] },
  { id: 'xp_5', kind: 'degraded', agentId: 'a_tickets', item: { en: 'Running without ServiceNow write', ar: 'يعمل دون الكتابة في ServiceNow' }, detail: { en: 'Exception ended 1 Dec. Owner told.', ar: 'انتهى الاستثناء في 1 ديسمبر، وأُبلغ المالك.' }, at: ago(8 * D), notified: ['p_maha'] },
  { id: 'xp_6', kind: 'paused', agentId: 'a_fleet', item: { en: 'Paused after Exchange email was revoked', ar: 'متوقف بعد إلغاء بريد Exchange' }, detail: { en: 'Waits for Khalid Almutairi to act', ar: 'بانتظار تصرّف خالد المطيري' }, at: ago(2 * D), notified: ['p_khalid'] },
  { id: 'xp_7', kind: 'returned', agentId: 'a_invoice', item: { en: '3 waiting decisions returned', ar: 'أُعيدت 3 قرارات معلّقة' }, detail: { en: 'They relied on Exchange email. Back with their requesters.', ar: 'كانت تعتمد على بريد Exchange، وعادت إلى مقدّميها.' }, at: ago(2 * D) },
  { id: 'xp_8', kind: 'held', agentId: 'a_p2p', personId: 'p_sara', item: { en: 'Step stopped: Bank API (SNB) credential revoked', ar: 'توقفت خطوة: أُلغيت بيانات اعتماد واجهة البنك (SNB)' }, detail: { en: 'Waits for Sara Alotaibi to reconnect. No retries until then.', ar: 'بانتظار أن تعيد سارة العتيبي الربط، ولا إعادة محاولة قبل ذلك.' }, at: ago(1) },
  { id: 'xp_9', kind: 'release', agentId: 'a_invoice', item: { en: 'Wider scope waits for the next release', ar: 'النطاق الأوسع ينتظر الإصدار القادم' }, detail: { en: 'Accounts payable agents version 6 raised the payment limit', ar: 'رفع الإصدار 6 من وكلاء الحسابات الدائنة حد الدفعة' }, at: ago(2 * D) },
];

export const DIRECTORY: DirectoryStatus = { reachable: true, lastSync: ago(4 / 60), lastChangeAppliedAt: ago(3 / 60) };

export const ACTIONS: CatalogAction[] = [
  { id: 'act_pay', name: { en: 'Send payment', ar: 'إرسال دفعة' }, connectorId: 'c_bank', money: true, write: true, dataClass: 'confidential' },
  { id: 'act_post', name: { en: 'Post invoices to SAP', ar: 'ترحيل الفواتير إلى SAP' }, connectorId: 'c_sap', write: true, dataClass: 'confidential' },
  { id: 'act_read', name: { en: 'Read SAP records', ar: 'قراءة سجلات SAP' }, connectorId: 'c_sap', write: false, dataClass: 'internal' },
  { id: 'act_vendor', name: { en: 'Create vendor record', ar: 'إنشاء سجل مورد' }, connectorId: 'c_sap', write: true, dataClass: 'confidential' },
  { id: 'act_email', name: { en: 'Send external email', ar: 'إرسال بريد خارجي' }, connectorId: 'c_mail', write: true, dataClass: 'internal' },
  { id: 'act_payroll', name: { en: 'Change payroll', ar: 'تعديل الرواتب' }, connectorId: 'c_wd', write: true, dataClass: 'restricted' },
  { id: 'act_ticket', name: { en: 'Update tickets', ar: 'تحديث التذاكر' }, connectorId: 'c_sn', write: true, dataClass: 'internal' },
];

/** What each person may do themselves with payments (their own access caps the agent: run as invoker). */
export const PERSON_PAY_LIMIT: Record<string, number> = { g_fin_approvers: 250000, g_fin_ap: 50000 };

const lv = (en: string, ar: string) => ({ en, ar });
export const CHAINS: Chain[] = [
  {
    id: 'chain_p2p', rootAgentId: 'a_p2p', invokerId: 'p_faisal', runId: 'run_9104', at: ago(0.4),
    hops: [
      { agentId: 'a_p2p', callAllowed: true, callRule: lv('Started by Faisal Alshehri', 'بدأه فيصل الشهري'), writes: true, writeNote: lv('Owns the run, may write', 'يملك التشغيل ويحق له الكتابة'), context: [lv('Faisal\'s request: pay 14 approved invoices', 'طلب فيصل: سداد 14 فاتورة معتمدة'), lv('Tool definitions: SAP, Bank API (SNB)', 'تعريفات الأدوات: SAP وواجهة البنك (SNB)')] },
      { agentId: 'a_vendor', calledById: 'a_p2p', callAllowed: true, callRule: lv('Procure to pay may call Vendor onboarding', 'يحق لوكيل الشراء إلى السداد استدعاء تسجيل الموردين'), writes: false, writeNote: lv('Read only in this run', 'للقراءة فقط في هذا التشغيل'), context: [lv('Output of Procure to pay: 2 new suppliers', 'مخرجات الشراء إلى السداد: موردان جديدان'), lv('Tool definitions: SAP (read), SharePoint', 'تعريفات الأدوات: SAP (قراءة) وSharePoint')] },
      { agentId: 'a_invoice', calledById: 'a_p2p', callAllowed: true, callRule: lv('Procure to pay may call Invoice matcher', 'يحق لوكيل الشراء إلى السداد استدعاء مطابقة الفواتير'), writes: true, writeNote: lv('Write given for the step Post invoices', 'مُنح الكتابة لخطوة ترحيل الفواتير'), elevation: lv('Holds SAP write for credit notes until 12 Dec. Not passed down.', 'يملك الكتابة في SAP لإشعارات الدائن حتى 12 ديسمبر، ولا تنتقل إلى ما بعده.'), approvalNote: lv('Approval by Sara for batch 2291 covers this run and action only', 'موافقة سارة على الدفعة 2291 تخص هذا التشغيل وهذا الإجراء فقط'), context: [lv('Output of Vendor onboarding: supplier check passed', 'مخرجات تسجيل الموردين: نجح فحص المورد'), lv('Tool definitions: SAP, Bank API (SNB)', 'تعريفات الأدوات: SAP وواجهة البنك (SNB)')] },
      { agentId: 'a_ext_tax', calledById: 'a_invoice', callAllowed: true, callRule: lv('Invoice matcher may call ZATCA e-invoice check', 'يحق لمطابقة الفواتير استدعاء فحص الفوترة الإلكترونية'), writes: false, writeNote: lv('External agent, read only', 'وكيل خارجي، للقراءة فقط'), context: [lv('Output of Invoice matcher: 14 e-invoice files', 'مخرجات مطابقة الفواتير: 14 ملف فاتورة إلكترونية')] },
    ],
    items: [
      { id: 'sap_r', name: lv('SAP read', 'القراءة من SAP'), levels: {
        a_p2p: { own: lv('Read', 'قراءة'), effective: lv('Read', 'قراءة') },
        a_vendor: { own: lv('Read', 'قراءة'), effective: lv('Read', 'قراءة') },
        a_invoice: { own: lv('Read', 'قراءة'), effective: lv('Read', 'قراءة') },
        a_ext_tax: { own: lv('None', 'لا شيء'), effective: lv('None', 'لا شيء'), narrowedBy: 'own' } } },
      { id: 'sap_w', name: lv('SAP write', 'الكتابة في SAP'), levels: {
        a_p2p: { own: lv('Write', 'كتابة'), effective: lv('Write', 'كتابة') },
        a_vendor: { own: lv('Write', 'كتابة'), effective: lv('Read', 'قراءة'), narrowedBy: 'write' },
        a_invoice: { own: lv('Write', 'كتابة'), effective: lv('Write', 'كتابة') },
        a_ext_tax: { own: lv('None', 'لا شيء'), effective: lv('None', 'لا شيء'), narrowedBy: 'own' } } },
      { id: 'credit', name: lv('SAP credit notes', 'إشعارات الدائن في SAP'), levels: {
        a_p2p: { own: lv('None', 'لا شيء'), effective: lv('None', 'لا شيء'), narrowedBy: 'own' },
        a_vendor: { own: lv('None', 'لا شيء'), effective: lv('None', 'لا شيء'), narrowedBy: 'own' },
        a_invoice: { own: lv('Write until 12 Dec', 'كتابة حتى 12 ديسمبر'), effective: lv('None', 'لا شيء'), narrowedBy: 'caller' },
        a_ext_tax: { own: lv('None', 'لا شيء'), effective: lv('None', 'لا شيء'), narrowedBy: 'own' } } },
      { id: 'pay', name: lv('Send payment', 'إرسال دفعة'), levels: {
        a_p2p: { own: lv('Ask, up to SAR 100,000.00', 'بموافقة، حتى 100,000.00 ر.س'), effective: lv('Ask, up to SAR 50,000.00', 'بموافقة، حتى 50,000.00 ر.س'), narrowedBy: 'invoker' },
        a_vendor: { own: lv('None', 'لا شيء'), effective: lv('None', 'لا شيء'), narrowedBy: 'own' },
        a_invoice: { own: lv('Ask, up to SAR 100,000.00', 'بموافقة، حتى 100,000.00 ر.س'), effective: lv('Ask, up to SAR 50,000.00', 'بموافقة، حتى 50,000.00 ر.س'), narrowedBy: 'invoker' },
        a_ext_tax: { own: lv('None', 'لا شيء'), effective: lv('None', 'لا شيء'), narrowedBy: 'own' } } },
      { id: 'contracts', name: lv('Vendor contracts library', 'مكتبة عقود الموردين'), levels: {
        a_p2p: { own: lv('Read', 'قراءة'), effective: lv('Read', 'قراءة') },
        a_vendor: { own: lv('Read', 'قراءة'), effective: lv('Read', 'قراءة') },
        a_invoice: { own: lv('Read', 'قراءة'), effective: lv('Read', 'قراءة') },
        a_ext_tax: { own: lv('None', 'لا شيء'), effective: lv('None', 'لا شيء'), narrowedBy: 'own' } } },
      { id: 'einv', name: lv('E-invoice files', 'ملفات الفواتير الإلكترونية'), levels: {
        a_p2p: { own: lv('Read', 'قراءة'), effective: lv('Read', 'قراءة') },
        a_vendor: { own: lv('None', 'لا شيء'), effective: lv('None', 'لا شيء'), narrowedBy: 'own' },
        a_invoice: { own: lv('Read', 'قراءة'), effective: lv('Read', 'قراءة') },
        a_ext_tax: { own: lv('Read', 'قراءة'), effective: lv('Read, 14 files from this run', 'قراءة، 14 ملفًا من هذا التشغيل'), narrowedBy: 'caller' } } },
    ],
  },
];

export const ENTRY_POOL: ScopeEntry[] = Object.values(C);
