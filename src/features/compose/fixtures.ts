import type {
  AccessRequest, AgentLink, Blueprint, CallerRequest, CallerRow, ComposeAlert, Contract, ExternalAgent, MultiRun, OwnershipAsk,
  Registration, ScopeAsk, Step, Workflow,
} from './types';

/** Composite fixtures. Ids reuse the shared ones (a_p2p, a_invoice, a_ext_tax, p_sara, p_omar) so areas link. */

const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * 3600e3).toISOString();
const b = (en: string, ar: string) => ({ en, ar });
const D = 24;

const full = (objective: [string, string], output: [string, string], tools: [string, string], boundaries: [string, string], budget: number, done: [string, string]): Contract => ({
  objective: b(...objective), output: b(...output), tools: b(...tools), boundaries: b(...boundaries), budget, done: b(...done),
});

// ---------- Procure to pay (a_p2p) ----------
const P2P_STEPS: Step[] = [
  { id: 'trigger', kind: 'trigger', label: b('Due invoices, every weekday at 07:00', 'الفواتير المستحقة، كل يوم عمل الساعة 07:00'), detail: b('Schedule', 'جدول زمني'), sets: ['invoices'] },
  { id: 'vendor', kind: 'agent', agentId: 'a_vendor', linkId: 'lk_v', label: b('Check new suppliers', 'التحقق من الموردين الجدد'), reads: ['invoices'], sets: ['suppliers_ok'],
    errorPath: { retries: 2, safeToRepeat: true, escalate: true } },
  { id: 'checked', kind: 'branch', label: b('All suppliers checked?', 'هل اكتمل التحقق من كل الموردين؟'), reads: ['suppliers_ok'],
    branches: [{ when: b('suppliers_ok is yes', 'suppliers_ok تساوي نعم'), to: 'fan' }], defaultTo: 'hold', missingVar: 'default' },
  { id: 'fan', kind: 'parallel', label: b('Match and validate at once', 'المطابقة والتحقق معًا'), detail: b('Read only branches', 'فروع للقراءة فقط') },
  { id: 'match', kind: 'agent', agentId: 'a_invoice', linkId: 'lk_i', label: b('Match invoices to purchase orders', 'مطابقة الفواتير مع أوامر الشراء'), reads: ['invoices'], sets: ['matched', 'batch_total'],
    errorPath: { retries: 2, safeToRepeat: true, escalate: true } },
  { id: 'zatca', kind: 'agent', agentId: 'a_ext_tax', linkId: 'lk_z', label: b('Validate e-invoices', 'التحقق من الفواتير الإلكترونية'), reads: ['invoices'], sets: ['einvoice_ok'],
    errorPath: { retries: 1, safeToRepeat: true, escalate: true } },
  { id: 'wait', kind: 'wait', label: b('Wait for ZATCA results', 'انتظار نتائج هيئة الزكاة'), wait: { on: 'task', what: b('ZATCA e-invoice check task', 'مهمة فحص الفوترة الإلكترونية'), maxMinutes: 30, timeoutTo: 'hold' } },
  { id: 'notes', kind: 'loop', label: b('Draft a note for each exception', 'صياغة ملاحظة لكل استثناء'), loop: { over: b('exceptions', 'exceptions'), max: null }, reads: ['exceptions'] },
  { id: 'expense', kind: 'agent', agentId: 'a_expense', linkId: 'lk_e', label: b('Flag expense coded invoices', 'رصد الفواتير المصنفة مصروفات'), reads: ['matched'],
    errorPath: { retries: 1, safeToRepeat: true, escalate: true } },
  { id: 'approve', kind: 'approval', label: b('Approve payment batch', 'اعتماد دفعة السداد'), approverRule: b('Payment approvers, over SAR 50,000.00', 'معتمدو المدفوعات، فوق 50,000.00 ريال'), reads: ['batch_total'], approvalLapseTo: null },
  { id: 'release', kind: 'action', tool: 'bank.payments.release', write: true, label: b('Release payments through SNB', 'إطلاق الدفعات عبر البنك الأهلي'), reads: ['matched'],
    errorPath: { retries: 0, safeToRepeat: false, escalate: true }, undo: b('Recall payments not yet sent', 'استرجاع الدفعات التي لم تُرسل بعد') },
  { id: 'post', kind: 'action', tool: 'sap.payment.post', write: true, label: b('Post payments in SAP', 'ترحيل الدفعات في SAP'), reads: ['matched'],
    errorPath: { retries: 0, safeToRepeat: false, escalate: true }, undo: b('Reverse the journal entry', 'عكس القيد المحاسبي') },
  { id: 'reply', kind: 'respond', label: b('Send remittance summary', 'إرسال ملخص السداد'), reads: ['batch_total'] },
  { id: 'hold', kind: 'respond', label: b('Hold the batch and tell AP', 'تعليق الدفعة وإبلاغ الحسابات الدائنة') },
  { id: 'declined', kind: 'respond', label: b('Return to requester', 'إعادة إلى مقدّم الطلب') },
];
const P2P_GRAPH = [
  ['trigger', 'vendor'], ['vendor', 'checked'], ['checked', 'fan', 'yes'], ['checked', 'hold', 'otherwise'], ['fan', 'match'], ['fan', 'zatca'],
  ['match', 'wait'], ['zatca', 'wait'], ['wait', 'notes', 'yes'], ['wait', 'hold', 'otherwise'], ['notes', 'expense'], ['expense', 'approve'],
  ['approve', 'release', 'approved'], ['approve', 'release', 'edited'], ['approve', 'declined', 'declined'], ['release', 'post'], ['post', 'reply'],
].map(([source, target, handle], i) => ({ id: `g${i}`, source, target, handle }));

const P2P_LINKS: AgentLink[] = [
  { id: 'lk_v', type: 'sequence', fromAgentId: 'a_p2p', toAgentId: 'a_vendor', stepId: 'vendor', release: '0.4', status: 'active', context: 'task', writes: false,
    scope: [b('SAP S/4HANA, vendor master, read', 'SAP S/4HANA، بيانات الموردين، قراءة'), b('SharePoint, Supplier files, read', 'SharePoint، ملفات الموردين، قراءة')],
    contract: full(['Check every new supplier in the batch', 'التحقق من كل مورد جديد في الدفعة'], ['One row per supplier: ID, checks passed, missing documents', 'صف لكل مورد: المعرّف، والفحوص الناجحة، والمستندات الناقصة'],
      ['SAP vendor master, Supplier files library', 'بيانات الموردين في SAP، ومكتبة ملفات الموردين'], ['Read only. No new vendor records.', 'للقراءة فقط، ولا سجلات موردين جديدة.'], 4, ['Every supplier in the batch has a result', 'لكل مورد في الدفعة نتيجة'])
  },
  { id: 'lk_i', type: 'step', fromAgentId: 'a_p2p', toAgentId: 'a_invoice', stepId: 'match', release: '3.2', status: 'active', context: 'task', writes: false,
    scope: [b('SAP S/4HANA, invoices and purchase orders, read', 'SAP S/4HANA، الفواتير وأوامر الشراء، قراءة')],
    contractStale: b('Invoice matcher 3.3 changed its output format', 'غيّر مطابق الفواتير 3.3 صيغة مخرجاته'),
    contract: full(['Match each due invoice to its purchase order and goods receipt', 'مطابقة كل فاتورة مستحقة مع أمر الشراء وإيصال الاستلام'], ['Matched list with exceptions and the batch total', 'قائمة المطابقات مع الاستثناءات وإجمالي الدفعة'],
      ['SAP invoices, purchase orders, goods receipts', 'الفواتير وأوامر الشراء وإيصالات الاستلام في SAP'], ['Read only. Never changes an invoice.', 'للقراءة فقط، ولا يغيّر أي فاتورة.'], 12, ['Every invoice is matched or listed as an exception', 'كل فاتورة مطابَقة أو مدرجة استثناءً'])
  },
  { id: 'lk_z', type: 'step', fromAgentId: 'a_p2p', toAgentId: 'a_ext_tax', stepId: 'zatca', release: '2026.11', status: 'active', context: 'task', writes: false,
    scope: [b('E-invoice files from this run, read', 'ملفات الفواتير الإلكترونية من هذا التشغيل، قراءة')],
    contract: { ...full(['Validate each e-invoice file against ZATCA rules', 'التحقق من كل ملف فاتورة إلكترونية وفق قواعد هيئة الزكاة'], ['Pass or fail per file with the rule that failed', 'نجاح أو إخفاق لكل ملف مع القاعدة المخالفة'],
      ['E-invoice files passed by Procure to pay', 'ملفات الفواتير التي يمررها وكيل الشراء إلى السداد'], ['No submission to ZATCA. No data kept by the vendor.', 'لا إرسال إلى الهيئة، ولا يحتفظ المورد بأي بيانات.'], 3, ['', '']), done: null },
  },
  { id: 'lk_e', type: 'step', fromAgentId: 'a_p2p', toAgentId: 'a_expense', stepId: 'expense', release: '1.4', status: 'pending', context: 'task', writes: false,
    pendingSince: ago(26), deputyAt: ahead(22), deputyId: 'p_yousef',
    scope: [b('SAP S/4HANA, cost centres, read', 'SAP S/4HANA، مراكز التكلفة، قراءة')],
    contract: full(['Flag invoices coded to expense accounts', 'رصد الفواتير المرحّلة على حسابات المصروفات'], ['List of flagged invoices with the account and reason', 'قائمة الفواتير المرصودة مع الحساب والسبب'],
      ['SAP cost centres', 'مراكز التكلفة في SAP'], ['Read only', 'للقراءة فقط'], 2, ['Every matched invoice is checked once', 'فُحصت كل فاتورة مطابَقة مرة واحدة']),
  },
];

// ---------- Month-end close composite (draft by Lama, owner not accepted yet) ----------
const CLOSE_STEPS: Step[] = [
  { id: 'trigger', kind: 'trigger', label: b('Last working day of the month, 18:00', 'آخر يوم عمل في الشهر، الساعة 18:00'), sets: ['period'] },
  { id: 'unpaid', kind: 'agent', agentId: 'a_invoice', linkId: 'lk_c2', label: b('List unpaid invoices', 'حصر الفواتير غير المسددة'), reads: ['period'], sets: ['unpaid'], errorPath: { retries: 1, safeToRepeat: true, escalate: true } },
  { id: 'accrue', kind: 'agent', agentId: 'a_close', linkId: 'lk_c1', label: b('Prepare accruals', 'إعداد الاستحقاقات'), reads: ['unpaid'], sets: ['accruals'], errorPath: { retries: 1, safeToRepeat: true, escalate: true } },
  { id: 'claims', kind: 'agent', agentId: 'a_expense', linkId: 'lk_c3', label: b('Add open expense claims', 'إضافة مطالبات المصروفات المفتوحة'), reads: ['period'], sets: ['claims'], errorPath: { retries: 1, safeToRepeat: true, escalate: true } },
  { id: 'approve', kind: 'approval', label: b('Controller approves journal', 'اعتماد القيد من المراقب المالي'), approverRule: b('Controller approvals', 'موافقات المراقب المالي'), approvalLapseTo: 'reply' },
  { id: 'post', kind: 'action', tool: 'sap.journal.post', write: true, label: b('Post accrual journal in SAP', 'ترحيل قيد الاستحقاقات في SAP'), reads: ['accruals'], errorPath: { retries: 0, safeToRepeat: false, escalate: true }, undo: b('Reverse the journal on day 1', 'عكس القيد في اليوم الأول') },
  { id: 'reply', kind: 'respond', label: b('Send close pack to the controller', 'إرسال ملف الإقفال إلى المراقب المالي'), reads: ['accruals'] },
];
const CLOSE_GRAPH = [['trigger', 'unpaid'], ['unpaid', 'accrue'], ['accrue', 'claims'], ['claims', 'approve'], ['approve', 'post', 'approved'], ['approve', 'post', 'edited'], ['approve', 'reply', 'declined'], ['approve', 'reply', 'expired'], ['post', 'reply']]
  .map(([source, target, handle], i) => ({ id: `c${i}`, source, target, handle }));

const CLOSE_LINKS: AgentLink[] = [
  { id: 'lk_c1', type: 'sequence', fromAgentId: 'a_close_wf', toAgentId: 'a_close', stepId: 'accrue', release: '2.0', status: 'active', context: 'task', writes: false,
    scope: [b('SAP S/4HANA, general ledger, read', 'SAP S/4HANA، دفتر الأستاذ، قراءة')],
    contract: full(['Prepare accruals for the period', 'إعداد استحقاقات الفترة'], ['Draft journal lines with evidence', 'مسودة بنود القيد مع الأدلة'], ['SAP general ledger', 'دفتر الأستاذ في SAP'], ['Draft only. Posting is a separate approved step.', 'مسودة فقط، والترحيل خطوة معتمدة مستقلة.'], 5, ['Every unpaid invoice has a line or a reason', 'لكل فاتورة غير مسددة بند أو سبب']) },
  { id: 'lk_c2', type: 'step', fromAgentId: 'a_close_wf', toAgentId: 'a_invoice', stepId: 'unpaid', release: '3.2', status: 'pending', context: 'task', writes: false, pendingSince: ago(5), deputyAt: ahead(43), deputyId: 'p_yousef',
    scope: [b('SAP S/4HANA, invoices, read', 'SAP S/4HANA، الفواتير، قراءة')],
    contract: full(['List invoices received but not paid in the period', 'حصر الفواتير المستلمة غير المسددة خلال الفترة'], ['Invoice ID, supplier, amount, due date', 'رقم الفاتورة والمورد والمبلغ وتاريخ الاستحقاق'], ['SAP invoices', 'الفواتير في SAP'], ['Read only', 'للقراءة فقط'], 3, ['All open invoices for the period are listed', 'أُدرجت كل الفواتير المفتوحة للفترة']) },
  { id: 'lk_c3', type: 'step', fromAgentId: 'a_close_wf', toAgentId: 'a_expense', stepId: 'claims', release: '1.3', status: 'active', context: 'task', writes: false,
    scope: [b('SAP S/4HANA, expense claims, read', 'SAP S/4HANA، مطالبات المصروفات، قراءة')],
    contract: { objective: b('List open expense claims for the period', 'حصر مطالبات المصروفات المفتوحة للفترة'), output: null, tools: b('SAP expense claims', 'مطالبات المصروفات في SAP'), boundaries: b('Read only', 'للقراءة فقط'), budget: 2, done: b('All open claims are listed', 'أُدرجت كل المطالبات المفتوحة') } },
];

// ---------- Ticket escalation (Operations, published) ----------
const TICKET_STEPS: Step[] = [
  { id: 'trigger', kind: 'trigger', label: b('New priority 1 ticket in ServiceNow', 'تذكرة جديدة بأولوية 1 في ServiceNow'), sets: ['ticket'] },
  { id: 'route', kind: 'branch', label: b('Which team owns it?', 'أي فريق يتولاها؟'), reads: ['ticket'], branches: [{ when: b('Category is vehicle', 'الفئة مركبات'), to: 'fleet' }], defaultTo: 'triage', missingVar: 'default' },
  { id: 'fleet', kind: 'agent', agentId: 'a_fleet', linkId: 'lk_t2', label: b('Book vehicle maintenance', 'حجز صيانة المركبة'), reads: ['ticket'], errorPath: { retries: 1, safeToRepeat: true, fallbackStepId: 'triage', escalate: true } },
  { id: 'triage', kind: 'agent', agentId: 'a_tickets', linkId: 'lk_t1', label: b('Draft reply and route', 'صياغة الرد والتوجيه'), reads: ['ticket'], sets: ['reply'], errorPath: { retries: 2, safeToRepeat: true, escalate: true } },
  { id: 'reply', kind: 'respond', label: b('Reply on the ticket', 'الرد على التذكرة'), reads: ['reply'] },
];
const TICKET_GRAPH = [['trigger', 'route'], ['route', 'fleet', 'yes'], ['route', 'triage', 'otherwise'], ['fleet', 'reply'], ['triage', 'reply']].map(([source, target, handle], i) => ({ id: `t${i}`, source, target, handle }));
const TICKET_LINKS: AgentLink[] = [
  { id: 'lk_t1', type: 'router', fromAgentId: 'a_ticket_wf', toAgentId: 'a_tickets', stepId: 'triage', release: '4.1', status: 'active', context: 'full', writes: false,
    routes: [{ when: b('Anything else', 'أي طلب آخر'), toAgentId: 'a_tickets' }, { when: b('Category is vehicle', 'الفئة مركبات'), toAgentId: 'a_fleet' }],
    scope: [b('ServiceNow, tickets, read', 'ServiceNow، التذاكر، قراءة')],
    contract: full(['Draft a reply and pick the queue', 'صياغة رد واختيار قائمة الانتظار'], ['Reply text and queue name', 'نص الرد واسم القائمة'], ['ServiceNow tickets, IT knowledge base', 'تذاكر ServiceNow وقاعدة معرفة تقنية المعلومات'], ['No ticket closed without a person', 'لا تُغلق تذكرة دون شخص'], 1, ['The ticket has a reply draft and a queue', 'للتذكرة مسودة رد وقائمة انتظار']) },
  { id: 'lk_t2', type: 'router', fromAgentId: 'a_ticket_wf', toAgentId: 'a_fleet', stepId: 'fleet', release: '1.1', status: 'broken', context: 'task', writes: false,
    brokenReason: b('Khalid Almutairi stopped calls from Ticket escalation', 'أوقف خالد المطيري الطلبات من تصعيد التذاكر'),
    scope: [b('Telematics alerts, read', 'تنبيهات التتبع، قراءة')],
    contract: full(['Book a maintenance slot for the vehicle', 'حجز موعد صيانة للمركبة'], ['Booking reference and date', 'مرجع الحجز والتاريخ'], ['Fleet calendar', 'تقويم الأسطول'], ['One booking per ticket', 'حجز واحد لكل تذكرة'], 1, ['A slot is booked or the reason it could not be', 'حُجز موعد أو ذُكر سبب التعذر']) },
];

const p2pCases = [
  ['Clean batch of 20 invoices', 'دفعة سليمة من 20 فاتورة', 'pass', 'pass'],
  ['New supplier missing CR certificate', 'مورد جديد دون شهادة السجل التجاري', 'pass', 'pass'],
  ['Invoice above PO by 4%', 'فاتورة تتجاوز أمر الشراء بنسبة 4%', 'pass', 'pass'],
  ['Duplicate invoice number', 'رقم فاتورة مكرر', 'pass', 'pass'],
  ['E-invoice with wrong QR code', 'فاتورة إلكترونية برمز QR خاطئ', 'pass', 'pass'],
  ['ZATCA check times out', 'انتهاء مهلة فحص هيئة الزكاة', 'pass', 'fail'],
  ['Batch over SAR 50,000.00 needs approval', 'دفعة تتجاوز 50,000.00 ريال تحتاج اعتمادًا', 'pass', 'pass'],
  ['Supplier bank details changed this week', 'تغيّر الحساب البنكي للمورد هذا الأسبوع', 'fail', 'pass'],
  ['Expense coded invoice', 'فاتورة مصنفة مصروفات', 'fail', 'pass'],
  ['Arabic supplier name with English PO', 'اسم مورد عربي مع أمر شراء إنجليزي', 'pass', 'pass'],
  ['Credit note in the batch', 'إشعار دائن ضمن الدفعة', 'pass', 'fail'],
  ['Declined batch returns to requester', 'الدفعة المرفوضة تعود إلى مقدّم الطلب', 'pass', 'pass'],
] as const;

export const WORKFLOWS: Workflow[] = [
  {
    id: 'wf_p2p', agentId: 'a_p2p', name: b('Procure to pay', 'من الشراء إلى السداد'), purpose: b('Links vendor onboarding, invoice matching and payment release', 'يربط تسجيل الموردين ومطابقة الفواتير وإطلاق الدفعات'),
    ownerId: 'p_sara', ownerAccepted: true, teamId: 't_fin', builderId: 'p_omar', editors: ['p_lama'], status: 'published', risk: 'high', version: '1.0', draft: '1.1', updatedAt: ago(1.5),
    runBudget: 40, limits: { depth: 3, branches: 8, steps: 60, rounds: 5, minutes: 90 },
    steps: P2P_STEPS, graph: P2P_GRAPH, links: P2P_LINKS,
    vars: { invoices: 'list', suppliers_ok: 'yes_no', matched: 'list', batch_total: 'money', einvoice_ok: 'yes_no', exceptions: 'list' },
    pinned: [
      { agentId: 'a_vendor', release: '0.4', latest: '0.4' },
      { agentId: 'a_invoice', release: '3.2', latest: '3.3', outputChanged: true },
      { agentId: 'a_ext_tax', release: '2026.11', latest: '2026.11' },
      { agentId: 'a_expense', release: '1.4', latest: '1.4' },
    ],
    releases: [
      { version: '1.0', at: ago(18 * D), by: 'p_omar', note: b('Payment release through SNB with batch approval', 'إطلاق الدفعات عبر البنك الأهلي مع اعتماد الدفعة'), reach: 'team', current: true },
      { version: '0.9', at: ago(31 * D), by: 'p_omar', note: b('Added ZATCA e-invoice check', 'إضافة فحص الفوترة الإلكترونية'), reach: 'own' },
      { version: '0.8', at: ago(35 * D), by: 'p_omar', note: b('First version for Omar only', 'النسخة الأولى لعمر فقط'), reach: 'own' },
    ],
    evals: { set: b('Procure to pay regression, 12 cases', 'اختبارات الانحدار للشراء إلى السداد، 12 حالة'), lastRunAt: ago(3),
      cases: p2pCases.map(([en, ar, x, y], i) => ({ id: `ec_${i}`, name: b(en, ar), before: x, after: y,
        note: i === 5 ? b('Timeout path went to Hold instead of Return to requester', 'اتجه مسار انتهاء المهلة إلى التعليق بدلًا من الإعادة إلى مقدّم الطلب') : i === 10 ? b('Invoice matcher 3.2 output lacks credit note lines', 'مخرجات مطابق الفواتير 3.2 تخلو من بنود الإشعارات الدائنة') : undefined })) },
    reach: 'team',
    access: [
      { id: 'g_fin_ap', kind: 'group', via: b('Shared with Accounts payable', 'مشاركة مع الحسابات الدائنة'), since: ago(18 * D) },
      { id: 'p_faisal', kind: 'person', via: b('Member of Accounts payable', 'عضو في الحسابات الدائنة'), since: ago(18 * D) },
      { id: 'p_lama', kind: 'person', via: b('Member of Accounts payable', 'عضوة في الحسابات الدائنة'), since: ago(18 * D) },
      { id: 'p_yousef', kind: 'person', via: b('Added by Sara Alotaibi', 'أضافته سارة العتيبي'), since: ago(9 * D) },
      { id: 'p_hind', kind: 'person', via: b('Added by Sara Alotaibi', 'أضافتها سارة العتيبي'), since: ago(4 * D) },
    ],
    autonomy: [
      { id: 'au_1', action: b('Release payments through SNB', 'إطلاق الدفعات عبر البنك الأهلي'), tool: 'bank.payments.release', setting: 'ask', ownerChoice: 'ask', ceiling: 'ask' },
      { id: 'au_2', action: b('Post payments in SAP', 'ترحيل الدفعات في SAP'), tool: 'sap.payment.post', setting: 'act_notify', ownerChoice: 'act_notify', ceiling: 'act' },
      { id: 'au_3', action: b('Send remittance summary', 'إرسال ملخص السداد'), tool: 'mail.send', setting: 'act', ownerChoice: 'act', ceiling: 'act' },
    ],
    outside: [],
    plannedChange: { at: ahead(6 * D), what: b('Finance operations scope removes the Exchange email channel', 'نطاق عمليات المالية يزيل قناة البريد Exchange'),
      loses: [b('Send remittance summary by email', 'إرسال ملخص السداد بالبريد'), b('Email replies from suppliers as a trigger', 'ردود الموردين بالبريد بوصفها مشغِّلًا')] },
    runs7d: 58,
  },
  {
    id: 'wf_close', name: b('Month-end close pack', 'ملف إقفال نهاية الشهر'), purpose: b('Builds accruals from unpaid invoices and open expense claims for the controller', 'يبني الاستحقاقات من الفواتير غير المسددة ومطالبات المصروفات المفتوحة للمراقب المالي'),
    ownerId: 'p_hind', ownerAccepted: false, teamId: 't_fin', builderId: 'p_lama', editors: [], status: 'draft', risk: 'medium', version: null, draft: '0.3', updatedAt: ago(5),
    runBudget: 15, limits: { depth: 3, branches: 8, steps: 40, rounds: 5, minutes: 60 },
    steps: CLOSE_STEPS, graph: CLOSE_GRAPH, links: CLOSE_LINKS,
    vars: { period: 'text', unpaid: 'list', accruals: 'list', claims: 'list' },
    pinned: [
      { agentId: 'a_close', release: '2.0', latest: '2.0' },
      { agentId: 'a_invoice', release: '3.2', latest: '3.3', outputChanged: true },
      { agentId: 'a_expense', release: '1.3', latest: '1.4', withdrawn: true },
    ],
    releases: [],
    evals: { set: b('Close pack checks, 6 cases', 'فحوص ملف الإقفال، 6 حالات'), lastRunAt: null, cases: [] },
    reach: 'own',
    access: [{ id: 'p_lama', kind: 'person', via: b('Builder', 'المنشئة'), since: ago(9 * D) }],
    autonomy: [
      { id: 'au_c1', action: b('Post accrual journal in SAP', 'ترحيل قيد الاستحقاقات في SAP'), tool: 'sap.journal.post', setting: 'ask', ownerChoice: 'ask', ceiling: 'suggest' },
    ],
    outside: [
      { id: 'out_1', item: b('SAP journal posting, write', 'ترحيل القيود في SAP، كتابة'), itemType: 'tool', why: b('Your Finance analysts scope allows read only', 'نطاق محللي المالية لديك يتيح القراءة فقط'), usedBy: b('Post accrual journal in SAP', 'ترحيل قيد الاستحقاقات في SAP') },
      { id: 'out_2', item: b('Payroll variance library', 'مكتبة فروقات الرواتب'), itemType: 'library', why: b('Held by People team scopes only', 'متاحة لنطاقات فريق الموارد البشرية فقط'), usedBy: b('Prepare accruals', 'إعداد الاستحقاقات') },
    ],
    fromBlueprint: 'bp_5',
    runs7d: 0,
  },
  {
    id: 'wf_tickets', name: b('Ticket escalation', 'تصعيد التذاكر'), purpose: b('Routes priority tickets to the right agent and drafts the reply', 'يوجّه التذاكر ذات الأولوية إلى الوكيل المناسب ويصوغ الرد'),
    ownerId: 'p_maha', ownerAccepted: true, teamId: 't_ops', builderId: 'p_turki', editors: [], status: 'published', risk: 'low', version: '1.2', draft: '1.3', updatedAt: ago(2 * D),
    runBudget: 6, limits: { depth: 2, branches: 4, steps: 20, rounds: 3, minutes: 20 },
    steps: TICKET_STEPS, graph: TICKET_GRAPH, links: TICKET_LINKS, vars: { ticket: 'record', reply: 'text' },
    pinned: [{ agentId: 'a_tickets', release: '4.1', latest: '4.1' }, { agentId: 'a_fleet', release: '1.1', latest: '1.1', notCallable: true }],
    releases: [{ version: '1.2', at: ago(12 * D), by: 'p_turki', note: b('Vehicle tickets go to Fleet maintenance', 'تذاكر المركبات تذهب إلى صيانة الأسطول'), reach: 'team', current: true }],
    evals: { set: b('Priority tickets, 20 cases', 'التذاكر ذات الأولوية، 20 حالة'), lastRunAt: ago(12 * D), cases: [] },
    reach: 'team', access: [{ id: 'g_ops_all', kind: 'group', via: b('Shared with Operations', 'مشاركة مع العمليات'), since: ago(12 * D) }],
    autonomy: [], outside: [], runs7d: 312,
  },
];

export const BLUEPRINTS: Blueprint[] = [
  { id: 'bp_1', name: b('Invoice matching', 'مطابقة الفواتير'), purpose: b('Matches supplier invoices to purchase orders and goods receipts', 'يطابق فواتير الموردين مع أوامر الشراء وإيصالات الاستلام'), tools: ['SAP S/4HANA', 'Bank API (SNB)'],
    sample: b('118 invoices: 112 matched, 4 price differences, 2 missing receipts', '118 فاتورة: طوبقت 112، و4 بفروق أسعار، و2 دون إيصال استلام'), teams: 4, byTeam: 't_fin', by: 'p_lama', updatedAt: ago(6 * D) },
  { id: 'bp_2', name: b('Vendor onboarding checks', 'فحوص تسجيل الموردين'), purpose: b('Checks commercial registration, VAT and bank letter before a vendor is created', 'يتحقق من السجل التجاري والرقم الضريبي وخطاب البنك قبل إنشاء المورد'), tools: ['SAP S/4HANA', 'SharePoint'],
    sample: b('Gulf Steel Co.: CR valid to 2027, VAT matches, bank letter missing', 'شركة الخليج للحديد: السجل ساري حتى 2027، والرقم الضريبي مطابق، وخطاب البنك ناقص'), teams: 2, byTeam: 't_fin', by: 'p_omar', updatedAt: ago(12 * D) },
  { id: 'bp_3', name: b('Ticket triage', 'فرز التذاكر'), purpose: b('Routes service desk tickets and drafts the first reply', 'يوجّه تذاكر مكتب الخدمة ويصوغ الرد الأول'), tools: ['ServiceNow', 'Microsoft Teams'],
    sample: b('INC-20418 routed to Network, reply drafted in Arabic', 'وُجّهت INC-20418 إلى فريق الشبكات وصيغ الرد بالعربية'), teams: 3, byTeam: 't_ops', by: 'p_turki', updatedAt: ago(20 * D) },
  { id: 'bp_4', name: b('Leave balance checks', 'فحص أرصدة الإجازات'), purpose: b('Checks leave balance and policy before a manager approves', 'يتحقق من رصيد الإجازة والسياسة قبل اعتماد المدير'), tools: ['Workday', 'Microsoft Teams'],
    sample: b('12 days requested, 9 available, 3 need unpaid leave approval', '12 يومًا مطلوبة، و9 متاحة، و3 تحتاج اعتماد إجازة بدون راتب'), teams: 1, byTeam: 't_ppl', by: 'p_nasser', updatedAt: ago(40 * D) },
  { id: 'bp_5', name: b('Supplier statement reconciliation', 'تسوية كشوف الموردين'), purpose: b('Reconciles supplier statements with the ledger each quarter', 'يسوّي كشوف الموردين مع دفتر الأستاذ كل ربع'), tools: ['SAP S/4HANA'],
    sample: b('Al Noor Trading: 3 differences, SAR 4,210.00', 'مؤسسة النور التجارية: 3 فروق بمبلغ 4,210.00 ريال'), teams: 2, byTeam: 't_fin', by: 'p_lama', updatedAt: ago(60 * D),
    withdrawn: { reason: b('Relied on an SAP report retired on 1 Dec', 'اعتمد على تقرير في SAP أُوقف في 1 ديسمبر'), at: ago(3 * D) } },
];

export const CALLER_REQUESTS: CallerRequest[] = [
  { id: 'cr_1', calledId: 'a_invoice', workflowId: 'wf_close', type: 'step', requestedBy: 'p_lama', at: ago(5), objective: b('List invoices received but not paid in the period', 'حصر الفواتير المستلمة غير المسددة خلال الفترة'), deputyAt: ahead(43), status: 'open' },
  { id: 'cr_2', calledId: 'a_expense', workflowId: 'wf_p2p', type: 'step', requestedBy: 'p_omar', at: ago(26), objective: b('Flag invoices coded to expense accounts', 'رصد الفواتير المرحّلة على حسابات المصروفات'), deputyAt: ahead(22), status: 'open' },
];

export const CALLERS: CallerRow[] = [
  { id: 'cl_1', calledId: 'a_invoice', workflowId: 'wf_p2p', type: 'step', calls30d: 241, since: ago(30 * D), status: 'active' },
  { id: 'cl_2', calledId: 'a_vendor', workflowId: 'wf_p2p', type: 'sequence', calls30d: 58, since: ago(30 * D), status: 'active' },
  { id: 'cl_3', calledId: 'a_ext_tax', workflowId: 'wf_p2p', type: 'step', calls30d: 233, since: ago(31 * D), status: 'active' },
  { id: 'cl_4', calledId: 'a_close', workflowId: 'wf_close', type: 'sequence', calls30d: 0, since: ago(9 * D), status: 'active' },
  { id: 'cl_5', calledId: 'a_expense', workflowId: 'wf_close', type: 'step', calls30d: 0, since: ago(9 * D), status: 'active' },
  { id: 'cl_6', calledId: 'a_tickets', workflowId: 'wf_tickets', type: 'router', calls30d: 1290, since: ago(12 * D), status: 'active' },
  { id: 'cl_7', calledId: 'a_fleet', workflowId: 'wf_tickets', type: 'router', calls30d: 22, since: ago(12 * D), status: 'withdrawn' },
];

export const OWNERSHIP_ASKS: OwnershipAsk[] = [
  { id: 'oa_1', workflowId: 'wf_close', askedBy: 'p_lama', at: ago(20), status: 'open' },
];

export const ACCESS_REQUESTS: AccessRequest[] = [
  { id: 'ar_1', agentId: 'a_p2p', personId: 'p_khalid', at: ago(3 * D), reason: b('Pay fleet suppliers from the Operations budget', 'سداد موردي الأسطول من ميزانية العمليات'), status: 'open', deputyAt: ago(D) },
  { id: 'ar_2', agentId: 'a_p2p', personId: 'p_bader', at: ago(2), reason: b('Pay the data centre lease invoices', 'سداد فواتير إيجار مركز البيانات'), status: 'open', deputyAt: ahead(46) },
  { id: 'ar_3', agentId: 'a_invoice', personId: 'p_turki', at: ago(6 * D), reason: b('Match workshop invoices', 'مطابقة فواتير الورشة'), status: 'declined', decidedBy: 'p_sara' },
];

export const SCOPE_ASKS: ScopeAsk[] = [
  { id: 'sa_1', workflowId: 'wf_close', item: b('SAP journal posting, write', 'ترحيل القيود في SAP، كتابة'), itemType: 'tool', reason: b('Post the approved accrual journal', 'ترحيل قيد الاستحقاقات المعتمد'), days: 90, by: 'p_lama', at: ago(2 * D), status: 'open' },
  { id: 'sa_2', workflowId: 'wf_close', item: b('Bank statements library', 'مكتبة كشوف الحسابات البنكية'), itemType: 'library', reason: b('Reconcile bank lines before close', 'تسوية بنود البنك قبل الإقفال'), days: 14, by: 'p_lama', at: ago(11 * D), status: 'granted',
    outcome: b('Granted by Sara Alotaibi for 14 days', 'منحتها سارة العتيبي لمدة 14 يومًا'), endsAt: ahead(3 * D), loses: b('Reconcile bank lines step stops working', 'تتوقف خطوة تسوية بنود البنك') },
  { id: 'sa_3', workflowId: 'wf_p2p', item: b('Bank API (SNB), payments over SAR 500,000.00', 'واجهة البنك الأهلي، دفعات فوق 500,000.00 ريال'), itemType: 'tool', reason: b('Quarter-end supplier runs', 'دفعات الموردين في نهاية الربع'), days: 30, by: 'p_omar', at: ago(9 * D), status: 'narrowed',
    outcome: b('Narrowed by Noura Alharbi: up to SAR 250,000.00, with approval', 'ضيّقته نورة الحربي: حتى 250,000.00 ريال وبموافقة') },
  { id: 'sa_4', workflowId: 'wf_p2p', item: b('Claude Opus 5 model route', 'مسار نموذج Claude Opus 5'), itemType: 'model', reason: b('Longer supplier contracts', 'عقود موردين أطول'), days: null, by: 'p_omar', at: ago(20 * D), status: 'declined',
    outcome: b('Declined by Noura Alharbi: not hosted in the Kingdom yet', 'رفضته نورة الحربي: غير مستضاف داخل المملكة بعد') },
];

export const ALERTS: ComposeAlert[] = [
  { id: 'al_1', kind: 'release', agentId: 'a_invoice', workflowIds: ['wf_p2p', 'wf_close'], at: ago(4), text: b('Invoice matcher 3.3 is out and changes its output format', 'صدر مطابق الفواتير 3.3 بصيغة مخرجات جديدة'),
    detail: b('Contracts on 2 composites are out of date. Run their tests before you accept it.', 'العقود في وكيلين مركبين لم تعد محدّثة. شغّل اختباراتهما قبل القبول.'), href: '/build/workflows/wf_p2p/versions', actionLabel: b('Test and review', 'الاختبار والمراجعة') },
  { id: 'al_2', kind: 'card', agentId: 'a_ext_tax', workflowIds: ['wf_p2p'], at: ago(2), text: b('ZATCA e-invoice check changed its agent card', 'غيّر فحص الفوترة الإلكترونية بطاقة الوكيل'),
    detail: b('New skill: Submit to ZATCA. 3 new calls held until the card is checked.', 'مهارة جديدة: الإرسال إلى الهيئة. عُلّقت 3 طلبات جديدة حتى تُفحص البطاقة.'), href: '/build/linked/external/a_ext_tax', actionLabel: b('Check the card', 'فحص البطاقة') },
  { id: 'al_3', kind: 'withdrawn_release', agentId: 'a_expense', workflowIds: ['wf_close'], at: ago(30), text: b('Expense review 1.3 was withdrawn', 'سُحب الإصدار 1.3 من مراجعة المصروفات'),
    detail: b('Month-end close pack pins 1.3. Runs are blocked and it cannot be released until you pin 1.4.', 'يثبّت ملف إقفال نهاية الشهر الإصدار 1.3، فالتشغيلات متوقفة ولا يمكن إصداره حتى تثبّت 1.4.'), href: '/build/workflows/wf_close/versions', actionLabel: b('Pin 1.4', 'تثبيت 1.4') },
  { id: 'al_4', kind: 'withdrawn_right', agentId: 'a_fleet', workflowIds: ['wf_tickets'], at: ago(28), text: b('Khalid Almutairi stopped Ticket escalation calling Fleet maintenance', 'أوقف خالد المطيري استدعاء تصعيد التذاكر لصيانة الأسطول'),
    detail: b('The link is broken. Vehicle tickets take the error path to Ticket triage.', 'الربط معطّل، وتذهب تذاكر المركبات عبر مسار الخطأ إلى فرز التذاكر.'), href: '/build/workflows/wf_tickets/links', actionLabel: b('Fix the link', 'إصلاح الربط') },
  { id: 'al_5', kind: 'paused', agentId: 'a_fleet', workflowIds: ['wf_tickets'], at: ago(70), text: b('Fleet maintenance was paused by its owner', 'أوقف المالك صيانة الأسطول مؤقتًا'), read: true },
  { id: 'al_6', kind: 'owner', agentId: 'a_vendor', workflowIds: ['wf_p2p'], at: ago(9), text: b('Vendor onboarding moves from Yousef Alghamdi to Hind Alzahrani on 12 Dec', 'تنتقل ملكية تسجيل الموردين من يوسف الغامدي إلى هند الزهراني في 12 ديسمبر') },
  { id: 'al_7', kind: 'signature', agentId: 'a_ext_tax', workflowIds: ['wf_p2p'], at: ago(1), text: b('The ZATCA e-invoice check card signature expires in 18 days', 'ينتهي توقيع بطاقة فحص الفوترة الإلكترونية خلال 18 يومًا'),
    detail: b('New calls are held when it expires until Fatoora Labs signs it again.', 'تُعلّق الطلبات الجديدة عند انتهائه حتى توقّعها فاتورة لابز من جديد.') },
  { id: 'al_8', kind: 'blueprint', agentId: 'a_close', workflowIds: ['wf_close'], at: ago(3 * D), text: b('The Supplier statement reconciliation blueprint was withdrawn', 'سُحب نموذج تسوية كشوف الموردين'),
    detail: b('Relied on an SAP report retired on 1 Dec. Month-end close pack is unchanged.', 'اعتمد على تقرير في SAP أُوقف في 1 ديسمبر، وملف إقفال نهاية الشهر لم يتغير.'), read: true },
];

export const EXTERNAL: ExternalAgent[] = [
  {
    id: 'x_tax', agentId: 'a_ext_tax', vendor: 'Fatoora Labs', cardUrl: 'https://agents.fatooralabs.sa/.well-known/agent-card.json', issuer: 'agents.fatooralabs.sa',
    signature: 'verified', keyId: 'fl-2026-07', signedAt: ago(40 * D), expiresAt: ahead(18 * D),
    skills: [
      { id: 'validate_xml', name: b('Validate e-invoice XML', 'التحقق من ملف الفاتورة'), allowed: true },
      { id: 'check_qr', name: b('Check QR code', 'فحص رمز QR'), allowed: true },
      { id: 'submit', name: b('Submit to ZATCA', 'الإرسال إلى الهيئة'), allowed: false, isNew: true },
    ],
    mandate: { commitments: b('None. Any commitment to an outside party is held for a person.', 'لا شيء. أي التزام تجاه طرف خارجي يُعلّق حتى يقرره شخص.'), writes: b('None. Read only in every run.', 'لا شيء. للقراءة فقط في كل تشغيل.'),
      data: b('Invoice files from the calling run only', 'ملفات الفواتير من التشغيل المستدعي فقط'), spendPerTask: 0.5 },
    inbound: false, timeoutMinutes: 30,
    cardChange: { at: ago(2), held: 3,
      before: { version: '2026.11', skills: 'Validate e-invoice XML, Check QR code', endpoint: 'https://agents.fatooralabs.sa/a2a', key: 'fl-2026-07' },
      after: { version: '2026.12', skills: 'Validate e-invoice XML, Check QR code, Submit to ZATCA', endpoint: 'https://agents.fatooralabs.sa/a2a', key: 'fl-2026-07' } },
    tasks: [
      { id: 'tk_9101', taskId: 'a2a-tsk-7f31c', skill: b('Validate e-invoice XML', 'التحقق من ملف الفاتورة'), state: 'input-required', runId: 'run_p2p4811', at: ago(0.6), note: b('Needs the buyer VAT number for INV-4402. Sent to Faisal Alshehri as an inbox item.', 'يحتاج الرقم الضريبي للمشتري في INV-4402، وأُرسل إلى فيصل الشهري في الوارد.') },
      { id: 'tk_9099', taskId: 'a2a-tsk-7f2e0', skill: b('Validate e-invoice XML', 'التحقق من ملف الفاتورة'), state: 'failed', runId: 'run_9104', at: ago(5), note: b('Output did not match the contract: invoice status missing', 'لم تطابق المخرجات العقد: حالة الفاتورة مفقودة') },
      { id: 'tk_9090', taskId: 'a2a-tsk-7e98a', skill: b('Check QR code', 'فحص رمز QR'), state: 'canceled', runId: 'r_87660', at: ago(20), note: b('No update in 30 min. Cancelled at Fatoora Labs and took the error path.', 'لا تحديث خلال 30 دقيقة، فأُلغيت لدى فاتورة لابز واتُّخذ مسار الخطأ.') },
      { id: 'tk_9088', taskId: 'a2a-tsk-7e90b', skill: b('Validate e-invoice XML', 'التحقق من ملف الفاتورة'), state: 'completed', runId: 'r_88213', at: ago(6) },
    ],
    ownerId: 'p_hind', reviewerId: 'p_sara', deputyId: 'p_yousef',
  },
];

export const REGISTRATIONS: Registration[] = [
  { id: 'rg_1', name: 'DHL shipment tracker', vendor: 'DHL', cardUrl: 'https://agents.dhl.com/.well-known/agent-card.json', requestedBy: 'p_faisal', at: ago(20), purpose: b('Track inbound shipments before goods receipt', 'تتبع الشحنات الواردة قبل إيصال الاستلام'),
    ownerId: 'p_faisal', reviewerId: 'p_sara', deputyId: 'p_yousef', mayAsk: b('Nothing. Read only tracking.', 'لا شيء، تتبع للقراءة فقط.'), signature: 'verified', status: 'pending' },
  { id: 'rg_2', name: 'Contract redliner', vendor: 'LexAI', cardUrl: 'https://lexai.example/agent.json', requestedBy: 'p_hind', at: ago(6 * D), purpose: b('Mark up supplier contracts against our playbook', 'تعليم عقود الموردين وفق دليلنا'),
    ownerId: 'p_hind', reviewerId: 'p_sara', deputyId: 'p_yousef', mayAsk: b('Approve sending a redline to the supplier', 'اعتماد إرسال التعديلات إلى المورد'), signature: 'self_asserted', status: 'declined',
    decidedBy: 'p_noura', decidedAt: ago(4 * D), reason: b('The agent card is self-asserted and policy requires a signed card.', 'بطاقة الوكيل غير موثّقة، والسياسة تشترط بطاقة موقّعة.') },
  { id: 'rg_3', name: 'SNB statement reader', vendor: 'Saudi National Bank', cardUrl: 'https://agents.alahli.com/.well-known/agent-card.json', requestedBy: 'p_yousef', at: ago(5 * D), purpose: b('Read daily bank statements for cash position', 'قراءة الكشوف البنكية اليومية لمعرفة السيولة'),
    ownerId: 'p_yousef', reviewerId: 'p_sara', deputyId: 'p_hind', mayAsk: b('Nothing', 'لا شيء'), signature: 'verified', status: 'approved', decidedBy: 'p_noura', decidedAt: ago(26) },
];

// ---------- runs ----------
const n = (id: string, en: string, ar: string, state: MultiRun['nodes'][number]['state'], o: Partial<MultiRun['nodes'][number]> = {}) => ({ id, name: b(en, ar), state, ...o });

export const RUNS: MultiRun[] = [
  {
    id: 'run_p2p4811', workflowId: 'wf_p2p', agentId: 'a_p2p', title: b('Prepare payment batch PB-122', 'إعداد دفعة السداد PB-122'), startedBy: 'p_faisal', actingFor: 'p_faisal', ownerId: 'p_faisal',
    startedAt: ago(0.7), state: 'running', cost: 33.6, budget: 40, minutes: { used: 41, limit: 90 }, version: '1.0',
    waitingOn: { who: 'p_faisal', what: b('Buyer VAT number for INV-4402, asked by ZATCA e-invoice check', 'الرقم الضريبي للمشتري في INV-4402، طلبه فحص الفوترة الإلكترونية'), since: ago(0.6) },
    nodes: [
      n('trigger', 'Collect 34 due invoices', 'جمع 34 فاتورة مستحقة', 'done', { agentId: 'a_p2p', tool: 'SAP S/4HANA', cost: 0.4, durationMs: 9000, tokens: { input: 2100, output: 180 }, toolCalls: 1, release: '1.0' }),
      n('vendor', 'Check new suppliers', 'التحقق من الموردين الجدد', 'done', { agentId: 'a_vendor', linkId: 'lk_v', release: '0.4', cost: 4.1, durationMs: 412000, tokens: { input: 38200, output: 2900 }, toolCalls: 9, status: b('3 suppliers checked, all passed', 'فُحص 3 موردين ونجحوا جميعًا'),
        children: [n('v1', 'Read supplier files in SharePoint', 'قراءة ملفات الموردين في SharePoint', 'done', { tool: 'SharePoint', durationMs: 4000 }), n('v2', 'Check bank letters against SAP', 'مطابقة خطابات البنوك مع SAP', 'done', { tool: 'SAP S/4HANA', durationMs: 6000 })] }),
      n('fan', 'Match and validate at once', 'المطابقة والتحقق معًا', 'current', { agentId: 'a_p2p',
        children: [
          n('match', 'Match invoices to purchase orders', 'مطابقة الفواتير مع أوامر الشراء', 'done', { agentId: 'a_invoice', linkId: 'lk_i', release: '3.2', cost: 21.3, durationMs: 1380000, tokens: { input: 241000, output: 18400 }, toolCalls: 36, status: b('31 matched, 3 exceptions', 'طوبقت 31 و3 استثناءات') }),
          n('zatca', 'Validate e-invoices', 'التحقق من الفواتير الإلكترونية', 'waiting', { agentId: 'a_ext_tax', linkId: 'lk_z', release: '2026.11', cost: 1.5, durationMs: 840000, toolCalls: 3, external: { taskId: 'a2a-tsk-7f31c', state: 'input-required' },
            status: b('Waiting on Faisal Alshehri: buyer VAT number for INV-4402', 'بانتظار فيصل الشهري: الرقم الضريبي للمشتري في INV-4402') }),
        ] }),
      n('approve', 'Approve payment batch', 'اعتماد دفعة السداد', 'next', { agentId: 'a_p2p' }),
      n('release', 'Release payments through SNB', 'إطلاق الدفعات عبر البنك الأهلي', 'next', { agentId: 'a_p2p', write: true }),
      n('post', 'Post payments in SAP', 'ترحيل الدفعات في SAP', 'next', { agentId: 'a_p2p', write: true }),
    ],
    done: [], kept: [],
    contributors: [
      { agentId: 'a_vendor', role: b('Checked suppliers', 'تحقق من الموردين'), findings: b('3 new suppliers, all documents valid', '3 موردين جدد، وكل المستندات سارية') },
      { agentId: 'a_invoice', role: b('Prepared matches', 'أعدّ المطابقات'), findings: b('31 of 34 matched. 3 price differences under 2%.', 'طوبقت 31 من 34، و3 فروق أسعار أقل من 2%.') },
      { agentId: 'a_ext_tax', role: b('Checking e-invoices, external', 'يفحص الفواتير الإلكترونية، وكيل خارجي'), findings: b('33 of 34 files valid so far', 'صحّ 33 من 34 ملفًا حتى الآن') },
    ],
    ledger: [
      { id: 'l1', at: ago(0.7), actor: 'p_faisal', kind: 'call', text: b('Faisal Alshehri started Procure to pay 1.0', 'بدأ فيصل الشهري الشراء إلى السداد 1.0') },
      { id: 'l2', at: ago(0.68), actor: 'a_p2p', kind: 'call', text: b('Procure to pay called Vendor onboarding 0.4 under contract lk_v', 'استدعى الشراء إلى السداد تسجيل الموردين 0.4 بموجب العقد lk_v'), context: b('Acting for Faisal Alshehri, read only', 'نيابة عن فيصل الشهري، للقراءة فقط') },
      { id: 'l3', at: ago(0.62), actor: 'a_vendor', kind: 'return', text: b('Vendor onboarding returned 3 supplier results', 'أعاد تسجيل الموردين نتائج 3 موردين') },
      { id: 'l4', at: ago(0.61), actor: 'a_p2p', kind: 'branch', text: b('Procure to pay opened 2 read only branches', 'فتح الشراء إلى السداد فرعين للقراءة فقط') },
      { id: 'l5', at: ago(0.6), actor: 'a_ext_tax', kind: 'external', text: b('Task a2a-tsk-7f31c at Fatoora Labs moved to input required', 'انتقلت المهمة a2a-tsk-7f31c لدى فاتورة لابز إلى طلب مدخلات'), context: b('External, through the main gateway', 'خارجي، عبر البوابة الرئيسية') },
      { id: 'l6', at: ago(0.3), actor: 'a_invoice', kind: 'return', text: b('Invoice matcher 3.2 returned 31 matches and 3 exceptions', 'أعاد مطابق الفواتير 3.2 إحدى وثلاثين مطابقة و3 استثناءات') },
    ],
  },
  {
    id: 'run_9104', workflowId: 'wf_p2p', agentId: 'a_p2p', title: b('Pay 14 approved invoices', 'سداد 14 فاتورة معتمدة'), startedBy: 'p_faisal', actingFor: 'p_faisal', ownerId: 'p_faisal',
    startedAt: ago(5.2), state: 'failed', stateText: b('Branch failed: ZATCA e-invoice check', 'تعثّر فرع: فحص الفوترة الإلكترونية'), cost: 19.8, budget: 40, minutes: { used: 36, limit: 90 }, version: '1.0',
    failure: { branchId: 'zatca', what: b('Validate e-invoices failed: the output did not match the contract, 3 times.', 'تعثّر التحقق من الفواتير الإلكترونية: لم تطابق المخرجات العقد 3 مرات.'),
      means: b('No payment was released. Matches are kept.', 'لم تُطلق أي دفعة، وحُفظت المطابقات.'), label: b('Unverified result', 'نتيجة غير موثّقة'), canRetry: true, skipNeedsApproval: 'p_sara' },
    takeover: { stepId: 'hold', by: 'p_omar', since: ago(0.4) },
    nodes: [
      n('trigger', 'Collect 14 approved invoices', 'جمع 14 فاتورة معتمدة', 'done', { agentId: 'a_p2p', tool: 'SAP S/4HANA', cost: 0.3, durationMs: 7000, toolCalls: 1, release: '1.0' }),
      n('vendor', 'Check new suppliers', 'التحقق من الموردين الجدد', 'done', { agentId: 'a_vendor', linkId: 'lk_v', release: '0.4', cost: 2.2, durationMs: 210000, tokens: { input: 19000, output: 1400 }, toolCalls: 5 }),
      n('fan', 'Match and validate at once', 'المطابقة والتحقق معًا', 'failed', { agentId: 'a_p2p', children: [
        n('match', 'Match invoices to purchase orders', 'مطابقة الفواتير مع أوامر الشراء', 'done', { agentId: 'a_invoice', linkId: 'lk_i', release: '3.2', cost: 12.1, durationMs: 640000, tokens: { input: 118000, output: 9100 }, toolCalls: 18, status: b('14 matched', 'طوبقت 14') }),
        n('zatca', 'Validate e-invoices', 'التحقق من الفواتير الإلكترونية', 'failed', { agentId: 'a_ext_tax', linkId: 'lk_z', release: '2026.11', cost: 1.5, durationMs: 300000, toolCalls: 3, external: { taskId: 'a2a-tsk-7f2e0', state: 'failed' },
          status: b('Failed: output did not match the contract, invoice status missing', 'تعثّر: لم تطابق المخرجات العقد، وحالة الفاتورة مفقودة') }),
      ] }),
      n('hold', 'Set payment block on 3 invoices in SAP', 'وضع حظر سداد على 3 فواتير في SAP', 'unknown', { agentId: 'a_p2p', write: true, tool: 'SAP S/4HANA', takenOverBy: 'p_omar',
        status: b("SAP didn't answer in 30 s. Not known whether the blocks were set.", 'لم يرد SAP خلال 30 ثانية، ولا نعلم إن وُضع الحظر.') }),
      n('approve', 'Approve payment batch', 'اعتماد دفعة السداد', 'next', { agentId: 'a_p2p' }),
      n('release', 'Release payments through SNB', 'إطلاق الدفعات عبر البنك الأهلي', 'next', { agentId: 'a_p2p', write: true }),
    ],
    done: [
      { id: 'd1', text: b('Created vendor record V-30418 in SAP', 'أنشأ سجل المورد V-30418 في SAP'), state: 'done', undoUntil: ahead(19), key: 'run_9104:vendor:1' },
      { id: 'd2', text: b('Set payment block on INV-4398', 'وضع حظر سداد على INV-4398'), state: 'done', undoUntil: ahead(19), key: 'run_9104:hold:1' },
      { id: 'd3', text: b('Set payment block on INV-4399, INV-4401 and INV-4402', 'وضع حظر سداد على INV-4399 وINV-4401 وINV-4402'), state: 'unknown', key: 'run_9104:hold:2' },
    ],
    partial: b('14 of 14 invoices matched. 11 e-invoice files validated before the failure.', 'طوبقت 14 من 14 فاتورة، وصحّ 11 ملفًا إلكترونيًا قبل التعثر.'),
    kept: [
      { id: 'k1', name: b('Validate INV-4399', 'التحقق من INV-4399'), input: '{\n  "invoice": "INV-4399",\n  "supplier": "Gulf Steel Co.",\n  "file": "inv-4399.xml"\n}', error: b('Contract check failed: invoice_status is missing from the output', 'فشل فحص العقد: الحقل invoice_status غير موجود في المخرجات'), at: ago(4.9) },
      { id: 'k2', name: b('Validate INV-4401', 'التحقق من INV-4401'), input: '{\n  "invoice": "INV-4401",\n  "supplier": "Najd Paper",\n  "file": "inv-4401.xml"\n}', error: b('Contract check failed: invoice_status is missing from the output', 'فشل فحص العقد: الحقل invoice_status غير موجود في المخرجات'), at: ago(4.9) },
    ],
    contributors: [
      { agentId: 'a_invoice', role: b('Prepared matches', 'أعدّ المطابقات'), findings: b('14 of 14 matched to purchase orders', 'طوبقت 14 من 14 مع أوامر الشراء') },
      { agentId: 'a_vendor', role: b('Checked suppliers', 'تحقق من الموردين'), findings: b('1 new supplier, bank letter verified', 'مورد جديد واحد، وخطاب البنك موثّق') },
      { agentId: 'a_ext_tax', role: b('Checked e-invoices, external', 'فحص الفواتير الإلكترونية، وكيل خارجي'), findings: b('11 of 14 files valid, 3 unverified', 'صحّ 11 من 14 ملفًا، و3 غير موثّقة') },
      { agentId: 'a_payroll', role: b('Checked staff supplier conflicts', 'فحص تعارض الموظفين مع الموردين'), findings: b('No conflict found', 'لا تعارض'), withheld: b('Withheld: you cannot open the Payroll library', 'محجوب: لا تملك صلاحية فتح مكتبة الرواتب') },
    ],
    decisionId: 'd_pb118',
    ledger: [
      { id: 'l1', at: ago(5.2), actor: 'p_faisal', kind: 'call', text: b('Faisal Alshehri started Procure to pay 1.0', 'بدأ فيصل الشهري الشراء إلى السداد 1.0') },
      { id: 'l2', at: ago(5.1), actor: 'a_p2p', kind: 'call', text: b('Procure to pay called Invoice matcher 3.2 under contract lk_i', 'استدعى الشراء إلى السداد مطابق الفواتير 3.2 بموجب العقد lk_i') },
      { id: 'l3', at: ago(5.0), actor: 'a_ext_tax', kind: 'external', text: b('Task a2a-tsk-7f2e0 returned an artifact that failed the contract check, 3 times', 'أعادت المهمة a2a-tsk-7f2e0 ناتجًا أخفق في فحص العقد 3 مرات') },
      { id: 'l4', at: ago(4.9), actor: 'a_p2p', kind: 'stop', text: b('Procure to pay took the error path and escalated to Sara Alotaibi', 'اتخذ الشراء إلى السداد مسار الخطأ وصعّد إلى سارة العتيبي') },
      { id: 'l5', at: ago(0.4), actor: 'p_omar', kind: 'handoff', text: b('Omar Alqahtani took over Set payment block on 3 invoices', 'تولّى عمر القحطاني خطوة وضع حظر السداد على 3 فواتير'), context: b('Ownership of the step moved to a person', 'انتقلت ملكية الخطوة إلى شخص') },
    ],
  },
  {
    id: 'r_87660', workflowId: 'wf_p2p', agentId: 'a_p2p', title: b('Onboard Al Noor Trading and pay first invoice', 'تسجيل مؤسسة النور التجارية وسداد أول فاتورة'), startedBy: 'p_lama', actingFor: 'p_lama', ownerId: 'p_lama',
    startedAt: ago(20.5), endedAt: ago(20), state: 'failed', stateText: b('Stopped: same step repeated with the same inputs', 'توقف: تكررت الخطوة بالمدخلات نفسها'), cost: 11.2, budget: 40, minutes: { used: 28, limit: 90 }, version: '1.0',
    failure: { branchId: 'loop', what: b('Vendor onboarding and Invoice matcher handed the same supplier back and forth 6 times.', 'تبادل تسجيل الموردين ومطابق الفواتير المورد نفسه 6 مرات.'),
      means: b('No payment was made. One change could not be undone.', 'لم تُدفع أي دفعة، وتعذّر التراجع عن تغيير واحد.'), label: b('Step repetition', 'تكرار الخطوة'), canRetry: false,
      retryBlocked: b('Retry would repeat the loop. The owner needs to fix the flow first.', 'إعادة المحاولة ستكرر الحلقة، ويلزم المالك إصلاح التدفق أولًا.') },
    nodes: [
      n('trigger', 'Read the onboarding request', 'قراءة طلب التسجيل', 'done', { agentId: 'a_p2p', cost: 0.2, durationMs: 5000, release: '1.0' }),
      n('loop', 'Check supplier and match invoice', 'التحقق من المورد ومطابقة الفاتورة', 'failed', { agentId: 'a_p2p', status: b('Stopped after 6 handoffs', 'توقف بعد 6 تسليمات'), children: [
        n('h1', 'Vendor onboarding: bank letter unclear', 'تسجيل الموردين: خطاب البنك غير واضح', 'done', { agentId: 'a_vendor', release: '0.4', cost: 1.6 }),
        n('h2', 'Invoice matcher: supplier not active', 'مطابق الفواتير: المورد غير مفعّل', 'done', { agentId: 'a_invoice', release: '3.2', cost: 1.9 }),
        n('h3', 'Vendor onboarding: bank letter unclear', 'تسجيل الموردين: خطاب البنك غير واضح', 'done', { agentId: 'a_vendor', release: '0.4', cost: 1.6 }),
        n('h4', 'Invoice matcher: supplier not active', 'مطابق الفواتير: المورد غير مفعّل', 'failed', { agentId: 'a_invoice', release: '3.2', cost: 1.9, status: b('Stopped: same inputs as round 2', 'توقف: المدخلات نفسها في الجولة 2') }),
      ] }),
    ],
    done: [
      { id: 'd1', text: b('Created vendor record V-30402 in SAP', 'أنشأ سجل المورد V-30402 في SAP'), state: 'undone' },
      { id: 'd2', text: b('Updated bank details for Al Noor Trading', 'حدّث البيانات البنكية لمؤسسة النور التجارية'), state: 'cannot_undo' },
    ],
    kept: [], contributors: [],
    ledger: [
      { id: 'l1', at: ago(20.5), actor: 'p_lama', kind: 'call', text: b('Lama Aldosari started Procure to pay 1.0', 'بدأت لمى الدوسري الشراء إلى السداد 1.0') },
      { id: 'l2', at: ago(20.1), actor: 'a_p2p', kind: 'handoff', text: b('6 handoffs between Vendor onboarding and Invoice matcher', '6 تسليمات بين تسجيل الموردين ومطابق الفواتير') },
      { id: 'l3', at: ago(20), actor: 'a_p2p', kind: 'stop', text: b('Loop detection stopped the run and ran 2 undo steps in reverse order', 'أوقف كشف الحلقات التشغيل ونفّذ خطوتي تراجع بترتيب عكسي'), context: b('1 change could not be undone', 'تعذّر التراجع عن تغيير واحد') },
    ],
  },
  {
    id: 'run_wide40', workflowId: 'wf_p2p', agentId: 'a_p2p', title: b('Refresh documents for 40 suppliers', 'تحديث مستندات 40 موردًا'), startedBy: 'p_omar', actingFor: 'p_omar', ownerId: 'p_omar',
    startedAt: ago(0.5), state: 'running', cost: 18.4, budget: 40, minutes: { used: 30, limit: 90 }, version: '1.0',
    wide: { total: 40, done: 31, running: 6, failed: 3, slowest: { name: b('Gulf Steel Co.', 'شركة الخليج للحديد'), minutes: 14 }, costliest: { name: b('Al Noor Trading', 'مؤسسة النور التجارية'), cost: 1.2 },
      failedOne: { name: b('Najd Paper', 'ورق نجد'), why: b('SharePoint folder not found', 'لم يُعثر على مجلد SharePoint') } },
    nodes: [
      n('trigger', 'List suppliers due for review', 'حصر الموردين المستحقة مراجعتهم', 'done', { agentId: 'a_p2p', cost: 0.3 }),
      n('fan', 'Check each supplier', 'فحص كل مورد', 'current', { agentId: 'a_vendor', release: '0.4', cost: 18.1 }),
    ],
    done: [], kept: [], contributors: [], ledger: [
      { id: 'l1', at: ago(0.5), actor: 'p_omar', kind: 'call', text: b('Omar Alqahtani started 40 read only branches', 'بدأ عمر القحطاني 40 فرعًا للقراءة فقط') },
    ],
  },
  {
    id: 'r_88213', workflowId: '', agentId: 'a_invoice', title: b('Prepare payment batch PB-2291', 'إعداد دفعة السداد PB-2291'), startedBy: 'p_faisal', actingFor: 'p_faisal', ownerId: 'p_faisal',
    startedAt: ago(0.4), endedAt: ago(0.1), state: 'completed', stateText: b('Completed · 2 agents · SAR 3.40', 'اكتمل · وكيلان · 3.40 ريال'), cost: 3.4, budget: 10, minutes: { used: 18, limit: 30 }, version: '3.2',
    nodes: [
      n('read', 'Read 118 invoices in SAP', 'قراءة 118 فاتورة في SAP', 'done', { agentId: 'a_invoice', tool: 'SAP S/4HANA', cost: 0.6, toolCalls: 4, release: '3.2' }),
      n('match', 'Match to purchase orders', 'المطابقة مع أوامر الشراء', 'done', { agentId: 'a_invoice', cost: 1.9, toolCalls: 12 }),
      n('review', 'Review loop with ZATCA e-invoice check, 2 rounds', 'حلقة مراجعة مع فحص الفوترة الإلكترونية، جولتان', 'done', { agentId: 'a_ext_tax', release: '2026.11', cost: 0.9, external: { taskId: 'a2a-tsk-7e90b', state: 'completed' } }),
    ],
    done: [], kept: [], contributors: [], ledger: [
      { id: 'l1', at: ago(0.4), actor: 'p_faisal', kind: 'call', text: b('Faisal Alshehri started Invoice matcher 3.2', 'بدأ فيصل الشهري مطابق الفواتير 3.2') },
      { id: 'l2', at: ago(0.2), actor: 'a_ext_tax', kind: 'external', text: b('Task a2a-tsk-7e90b completed with 2 artifacts', 'اكتملت المهمة a2a-tsk-7e90b بناتجين') },
    ],
  },
];
