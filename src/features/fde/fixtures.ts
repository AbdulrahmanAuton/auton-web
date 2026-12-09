import type {
  Asset, Candidate9, ChangeRequest, DryRun, Engagement, Environment, EvalSet, FdeAgent, FdeConnector, Grant, Level, OpenItem, OwnChange,
  PlanLine, Release, Runbook, Setting, Transfer, UseCase,
} from './types';

const H = 3600e3;
const ago = (h: number) => new Date(Date.now() - h * H).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * H).toISOString();

/** Mirrors the grants in auth (F1): Riyadh Finance ends in 2 days, Jeddah Operations in 10, Najd Pilot waits. */
export const GRANTS: Grant[] = [
  { id: 'g_rf', orgId: 'org_rf', status: 'granted', startsAt: ago(12.8 * 24), endsAt: ahead(2 * 24 + 5), actions: 312, scope: { en: 'Build and test Finance agents', ar: 'بناء وكلاء المالية واختبارها' }, grantedBy: { en: 'Noura Alharbi', ar: 'نورة الحربي' } },
  { id: 'g_jo', orgId: 'org_jo', status: 'granted', startsAt: ago(20 * 24), endsAt: ahead(10 * 24), actions: 128, scope: { en: 'Connect ServiceNow and tune ticket triage', ar: 'ربط ServiceNow وضبط فرز التذاكر' }, grantedBy: { en: 'Rakan Alsaif', ar: 'راكان السيف' } },
  { id: 'g_np', orgId: 'org_np', status: 'pending', actions: 0, scope: { en: 'Set up the pilot workspace', ar: 'إعداد مساحة العمل التجريبية' } },
];

export const ENGAGEMENTS: Engagement[] = [
  { orgId: 'org_rf', stage: 'release', level: 1, startedAt: ago(60 * 24), goLive: ahead(6 * 24), customerAdmin: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, itOwner: { en: 'Omar Alqahtani', ar: 'عمر القحطاني' }, next: { en: 'Invoice matcher 3.3 waits for Noura to approve', ar: 'مطابقة الفواتير 3.3 بانتظار اعتماد نورة' }, useCases: 3, agents: 4, alerts: 2, hoursWeek: 22 },
  { orgId: 'org_jo', stage: 'connect', level: 0, startedAt: ago(20 * 24), goLive: ahead(35 * 24), customerAdmin: { en: 'Rakan Alsaif', ar: 'راكان السيف' }, itOwner: { en: 'Mishal Alotaibi', ar: 'مشعل العتيبي' }, next: { en: 'ServiceNow first sync at 62%', ar: 'المزامنة الأولى لـ ServiceNow عند 62%' }, useCases: 2, agents: 1, alerts: 1, hoursWeek: 14 },
  { orgId: 'org_np', stage: 'discover', level: 0, startedAt: ago(3), customerAdmin: { en: 'Lulwa Alfaraj', ar: 'لولوة الفرج' }, itOwner: { en: 'Not named yet', ar: 'لم يُسمَّ بعد' }, next: { en: 'Waiting for Lulwa to grant access', ar: 'بانتظار منح لولوة الوصول' }, useCases: 0, agents: 0, alerts: 0, hoursWeek: 0 },
];

/* ------------------------------------------------------------- F2 */

const invoiceFlow = {
  en: `flowchart TD
  A([Invoice arrives by email]) --> B[Read invoice and PO]
  B --> C{Matches PO within 2%?}
  C -->|Yes| D[Queue for payment batch]
  C -->|No| E(AP specialist checks the variance)
  E --> F{Over SAR 50,000?}
  F -->|Yes| G(Finance director approves)
  F -->|No| H(AP lead approves)
  G --> D
  H --> D
  D --> I(Treasury releases the batch)
  I --> J([Supplier paid])`,
  ar: `flowchart TD
  A([تصل الفاتورة بالبريد]) --> B[قراءة الفاتورة وأمر الشراء]
  B --> C{تطابق أمر الشراء بفرق 2% أو أقل؟}
  C -->|نعم| D[إضافتها إلى دفعة السداد]
  C -->|لا| E(أخصائي الحسابات الدائنة يراجع الفرق)
  E --> F{أكثر من 50,000 ريال؟}
  F -->|نعم| G(مديرة المالية تعتمد)
  F -->|لا| H(قائد الحسابات الدائنة يعتمد)
  G --> D
  H --> D
  D --> I(الخزينة تطلق الدفعة)
  I --> J([سُدّد للمورد])`,
};

const statementFlow = {
  en: `flowchart TD
  A([Supplier sends a monthly statement]) --> B(AP specialist downloads the ledger)
  B --> C(Ticks each line against the statement)
  C --> D{Differences found?}
  D -->|Yes| E(Emails the supplier)
  D -->|No| F([Statement closed])
  E --> F`,
  ar: `flowchart TD
  A([يرسل المورد كشف الحساب الشهري]) --> B(أخصائي الحسابات يستخرج دفتر المورد)
  B --> C(يطابق كل سطر مع الكشف)
  C --> D{وُجدت فروقات؟}
  D -->|نعم| E(يراسل المورد)
  D -->|لا| F([أُغلق الكشف])
  E --> F`,
};

export const USE_CASES: UseCase[] = [
  {
    id: 'uc_invoice', orgId: 'org_rf', status: 'building', name: { en: 'Invoice exceptions', ar: 'استثناءات الفواتير' }, team: { en: 'Accounts payable', ar: 'الحسابات الدائنة' },
    summary: { en: 'Invoices that do not match their purchase order wait days for a person to check them.', ar: 'تنتظر الفواتير غير المطابقة لأوامر الشراء أيامًا حتى يراجعها أحد.' },
    flow: invoiceFlow, systems: ['SAP S/4HANA', 'Exchange email', 'Bank API (SNB)'], updatedAt: ago(26), updatedBy: { en: 'Ali Hassan', ar: 'علي حسن' },
    decisions: [
      { id: 'dp1', label: { en: 'Accept a price variance', ar: 'قبول فرق السعر' }, who: { en: 'AP specialist', ar: 'أخصائي الحسابات الدائنة' }, rule: { en: 'Within 2% of the PO line', ar: 'ضمن 2% من سطر أمر الشراء' } },
      { id: 'dp2', label: { en: 'Approve over SAR 50,000', ar: 'اعتماد ما يزيد على 50,000 ريال' }, who: { en: 'Finance director', ar: 'مديرة المالية' }, rule: { en: 'Delegation of authority, section 4', ar: 'جدول الصلاحيات، البند 4' } },
      { id: 'dp3', label: { en: 'Release the payment batch', ar: 'إطلاق دفعة السداد' }, who: { en: 'Treasury manager', ar: 'مدير الخزينة' }, rule: { en: 'Twice a week, Sunday and Wednesday', ar: 'مرتان أسبوعيًا، الأحد والأربعاء' } },
    ],
    baseline: [
      { id: 'b1', label: { en: 'Invoices a month', ar: 'الفواتير شهريًا' }, value: 4200, unit: 'month', basis: 'measured', source: { en: 'SAP report, Oct and Nov', ar: 'تقرير SAP، أكتوبر ونوفمبر' } },
      { id: 'b2', label: { en: 'Exceptions', ar: 'نسبة الاستثناءات' }, value: 18, unit: 'percent', basis: 'measured', source: { en: 'SAP report, Oct and Nov', ar: 'تقرير SAP، أكتوبر ونوفمبر' } },
      { id: 'b3', label: { en: 'Time per exception', ar: 'وقت كل استثناء' }, value: 25, unit: 'min', basis: 'estimated', source: { en: 'AP lead interview, 2 Dec', ar: 'مقابلة قائد الحسابات الدائنة، 2 ديسمبر' } },
      { id: 'b4', label: { en: 'Cost of an hour', ar: 'تكلفة الساعة' }, value: 140, unit: 'sar', basis: 'estimated', source: { en: 'Finance director, loaded salary', ar: 'مديرة المالية، تكلفة الراتب الكاملة' } },
      { id: 'b5', label: { en: 'Late payment penalties a month', ar: 'غرامات التأخير شهريًا' }, value: null, unit: 'sar', basis: 'unknown', source: { en: 'Treasury to confirm', ar: 'بانتظار تأكيد الخزينة' } },
    ],
    candidates: [
      { id: 'cd1', name: { en: 'Variance checker', ar: 'مدقق الفروقات' }, valueYear: 380000, hoursMonth: 315, risk: 'medium', riskWhy: { en: 'Proposes payments; people approve each one', ar: 'يقترح مدفوعات ويعتمدها أشخاص واحدة واحدة' }, action: { en: 'Building as Invoice matcher', ar: 'قيد البناء باسم مطابقة الفواتير' } },
      { id: 'cd2', name: { en: 'Supplier reply drafter', ar: 'صائغ ردود الموردين' }, valueYear: 96000, hoursMonth: 80, risk: 'low', riskWhy: { en: 'Drafts only; nothing is sent without a person', ar: 'يصوغ فقط ولا يُرسل شيء دون شخص' }, action: { en: 'Next after go-live', ar: 'بعد التشغيل الفعلي' } },
      { id: 'cd3', name: { en: 'Batch release', ar: 'إطلاق الدفعات' }, valueYear: 54000, hoursMonth: 24, risk: 'high', riskWhy: { en: 'Moves money at the bank', ar: 'يحرّك أموالًا في البنك' }, action: { en: 'Not now', ar: 'ليس الآن' } },
    ],
    notes: [
      { id: 'n1', at: ago(26), by: { en: 'Ali Hassan', ar: 'علي حسن' }, text: { en: 'Faisal keeps a spreadsheet of repeat variances by supplier. Ask for it before the eval set.', ar: 'يحتفظ فيصل بجدول للفروقات المتكررة لكل مورد، يُطلب قبل إعداد مجموعة التقييم.' } },
      { id: 'n2', at: ago(5 * 24), by: { en: 'Ali Hassan', ar: 'علي حسن' }, text: { en: 'Arabic invoices are about 30% of volume, mostly from local suppliers.', ar: 'الفواتير العربية نحو 30% من الحجم، وأغلبها من موردين محليين.' } },
    ],
  },
  {
    id: 'uc_statement', orgId: 'org_rf', status: 'mapping', name: { en: 'Supplier statement reconciliation', ar: 'مطابقة كشوف حسابات الموردين' }, team: { en: 'Accounts payable', ar: 'الحسابات الدائنة' },
    summary: { en: 'Monthly statements are ticked by hand line by line.', ar: 'تُطابَق الكشوف الشهرية يدويًا سطرًا سطرًا.' },
    flow: statementFlow, systems: ['SAP S/4HANA', 'SharePoint'], updatedAt: ago(3), updatedBy: { en: 'Ali Hassan', ar: 'علي حسن' },
    decisions: [{ id: 'dp4', label: { en: 'Write off a small difference', ar: 'شطب فرق صغير' }, who: { en: 'AP lead', ar: 'قائد الحسابات الدائنة' }, rule: { en: 'Under SAR 500 a supplier a quarter', ar: 'أقل من 500 ريال لكل مورد في الربع' } }],
    baseline: [
      { id: 'b6', label: { en: 'Statements a month', ar: 'الكشوف شهريًا' }, value: 310, unit: 'month', basis: 'estimated', source: { en: 'AP lead interview, 8 Dec', ar: 'مقابلة قائد الحسابات الدائنة، 8 ديسمبر' } },
      { id: 'b7', label: { en: 'Time per statement', ar: 'وقت كل كشف' }, value: null, unit: 'min', basis: 'unknown' },
      { id: 'b8', label: { en: 'Cost of an hour', ar: 'تكلفة الساعة' }, value: 140, unit: 'sar', basis: 'estimated', source: { en: 'Finance director, loaded salary', ar: 'مديرة المالية، تكلفة الراتب الكاملة' } },
    ],
    candidates: [
      { id: 'cd4', name: { en: 'Statement matcher', ar: 'مطابق الكشوف' }, valueYear: 0, hoursMonth: 0, risk: 'low', riskWhy: { en: 'Reads and drafts only', ar: 'يقرأ ويصوغ فقط' }, action: { en: 'Needs the baseline first', ar: 'يحتاج خط الأساس أولًا' } },
    ],
    notes: [],
  },
  {
    id: 'uc_close', orgId: 'org_rf', status: 'ready', name: { en: 'Month-end accruals', ar: 'استحقاقات نهاية الشهر' }, team: { en: 'Controller office', ar: 'مكتب المراقبة المالية' },
    summary: { en: 'Accruals are prepared from four sources in the last two days of the month.', ar: 'تُجهَّز الاستحقاقات من أربعة مصادر في آخر يومين من الشهر.' },
    flow: statementFlow, systems: ['SAP S/4HANA'], updatedAt: ago(9 * 24), updatedBy: { en: 'Ali Hassan', ar: 'علي حسن' },
    decisions: [{ id: 'dp5', label: { en: 'Post the accrual journal', ar: 'ترحيل قيد الاستحقاق' }, who: { en: 'Controller', ar: 'المراقبة المالية' }, rule: { en: 'Every month, day 1', ar: 'كل شهر، اليوم الأول' } }],
    baseline: [
      { id: 'b9', label: { en: 'Journals a month', ar: 'القيود شهريًا' }, value: 64, unit: 'month', basis: 'measured', source: { en: 'SAP journal report', ar: 'تقرير القيود في SAP' } },
      { id: 'b10', label: { en: 'Time per journal', ar: 'وقت كل قيد' }, value: 50, unit: 'min', basis: 'measured', source: { en: 'Time study, 3 analysts', ar: 'دراسة وقت، 3 محللين' } },
      { id: 'b11', label: { en: 'Cost of an hour', ar: 'تكلفة الساعة' }, value: 160, unit: 'sar', basis: 'estimated', source: { en: 'Controller', ar: 'المراقبة المالية' } },
    ],
    candidates: [{ id: 'cd5', name: { en: 'Accrual preparer', ar: 'معدّ الاستحقاقات' }, valueYear: 72000, hoursMonth: 53, risk: 'medium', riskWhy: { en: 'Prepares journals; the controller posts', ar: 'يجهز القيود وتُرحّلها المراقبة المالية' }, action: { en: 'Live as Month-end close', ar: 'يعمل باسم إقفال نهاية الشهر' } }],
    notes: [],
  },
  {
    id: 'uc_tickets', orgId: 'org_jo', status: 'building', name: { en: 'Service desk triage', ar: 'فرز طلبات مكتب الخدمة' }, team: { en: 'Service desk', ar: 'مكتب الخدمة' },
    summary: { en: 'Tickets wait in one queue until someone routes them.', ar: 'تنتظر التذاكر في قائمة واحدة حتى يوجهها أحد.' },
    flow: statementFlow, systems: ['ServiceNow'], updatedAt: ago(48), updatedBy: { en: 'Ali Hassan', ar: 'علي حسن' },
    decisions: [], baseline: [{ id: 'b12', label: { en: 'Tickets a month', ar: 'التذاكر شهريًا' }, value: 9800, unit: 'month', basis: 'measured', source: { en: 'ServiceNow report', ar: 'تقرير ServiceNow' } }], candidates: [], notes: [],
  },
];

/* ------------------------------------------------------------- F3 */

export const FDE_AGENTS: FdeAgent[] = [
  {
    id: 'a_invoice', orgId: 'org_rf', name: { en: 'Invoice matcher', ar: 'مطابقة الفواتير' }, purpose: { en: 'Matches supplier invoices to purchase orders and prepares payment batches', ar: 'يطابق فواتير الموردين مع أوامر الشراء ويجهز دفعات السداد' },
    version: '3.3', status: 'testing', from: { kind: 'blueprint', blueprintId: 'bp_3way', name: { en: 'Three-way invoice match', ar: 'المطابقة الثلاثية للفواتير' } },
    ownerId: 'p_fde_ali', reviewerId: 'p_hind', deputyId: 'p_yousef', updatedAt: ago(2),
    steps: [
      { id: 's1', name: { en: 'Read invoice', ar: 'قراءة الفاتورة' }, model: 'Allam 2 (in Kingdom)', trigger: 'event', triggerDetail: { en: 'New email in ap-invoices', ar: 'بريد جديد في ap-invoices' } },
      { id: 's2', name: { en: 'Match to PO', ar: 'المطابقة مع أمر الشراء' }, model: 'Small model, fast route', trigger: 'agent', triggerDetail: { en: 'After Read invoice', ar: 'بعد قراءة الفاتورة' } },
      { id: 's3', name: { en: 'Prepare batch', ar: 'تجهيز الدفعة' }, model: 'Allam 2 (in Kingdom)', trigger: 'schedule', triggerDetail: { en: 'Sunday and Wednesday, 07:00', ar: 'الأحد والأربعاء، 07:00' } },
    ],
    tools: ['sap.read_po', 'sap.post_invoice', 'mail.read', 'bank.prepare_batch'], knowledge: [{ en: 'AP policy 2026', ar: 'سياسة الحسابات الدائنة 2026' }, { en: 'Supplier master', ar: 'سجل الموردين' }],
    approvals: [
      { id: 'ap1', action: { en: 'Post invoice under SAR 50,000', ar: 'ترحيل فاتورة أقل من 50,000 ريال' }, level: 'one', policyMin: 'one', policy: { en: 'Finance payments policy', ar: 'سياسة مدفوعات المالية' } },
      { id: 'ap2', action: { en: 'Post invoice over SAR 50,000', ar: 'ترحيل فاتورة تزيد على 50,000 ريال' }, level: 'two', policyMin: 'two', policy: { en: 'Finance payments policy', ar: 'سياسة مدفوعات المالية' } },
      { id: 'ap3', action: { en: 'Prepare payment batch', ar: 'تجهيز دفعة السداد' }, level: 'one', policyMin: 'one', policy: { en: 'Treasury policy', ar: 'سياسة الخزينة' } },
    ],
    gaps: [],
    concurrent: {
      by: { en: 'Lama Aldosari', ar: 'لمى الدوسري' }, at: ago(0.4),
      before: { instructions: 'Flag variances over 2%', threshold: '2%', model: 'Allam 2 (in Kingdom)' },
      theirs: { instructions: 'Flag variances over 2%. Ignore rounding under SAR 1.', threshold: '2%', model: 'Allam 2 (in Kingdom)' },
      yours: { instructions: 'Flag variances over 2%', threshold: '1.5%', model: 'Allam 2 (in Kingdom)' },
    },
  },
  {
    id: 'a_stmt', orgId: 'org_rf', name: { en: 'Statement matcher', ar: 'مطابق الكشوف' }, purpose: { en: 'Ticks supplier statements against the ledger and drafts queries', ar: 'يطابق كشوف الموردين مع الدفتر ويصوغ الاستفسارات' },
    version: '0.1', status: 'draft', from: { kind: 'blueprint', blueprintId: 'bp_stmt', name: { en: 'Statement reconciliation', ar: 'مطابقة الكشوف' } },
    ownerId: undefined, reviewerId: 'p_hind', deputyId: undefined, updatedAt: ago(20),
    steps: [{ id: 's4', name: { en: 'Read statement', ar: 'قراءة الكشف' }, model: 'Document reader v2', trigger: 'manual', triggerDetail: { en: 'Started by AP', ar: 'تبدؤه الحسابات الدائنة' } }],
    tools: ['sap.read_ledger', 'sp.read', 'ocr.extract'], knowledge: [{ en: 'Supplier master', ar: 'سجل الموردين' }],
    approvals: [{ id: 'ap4', action: { en: 'Email a supplier', ar: 'مراسلة مورد' }, level: 'none', policyMin: 'one', policy: { en: 'External email policy', ar: 'سياسة البريد الخارجي' } }],
    gaps: [
      { id: 'gp1', kind: 'tool', name: 'ocr.extract', status: 'not_approved' },
      { id: 'gp2', kind: 'model', name: 'Document reader v2', status: 'requested', requestedAt: ago(18) },
      { id: 'gp3', kind: 'connector', name: 'Oracle Treasury', status: 'not_approved' },
    ],
  },
  {
    id: 'a_vendor', orgId: 'org_rf', name: { en: 'Vendor onboarding', ar: 'تسجيل الموردين' }, purpose: { en: 'Checks new supplier documents and prepares the vendor record', ar: 'يتحقق من مستندات المورد الجديد ويجهز سجله' },
    version: '0.4', status: 'testing', from: { kind: 'scratch' }, ownerId: 'p_yousef', reviewerId: 'p_hind', deputyId: 'p_sara', updatedAt: ago(20),
    steps: [{ id: 's5', name: { en: 'Check documents', ar: 'فحص المستندات' }, model: 'Allam 2 (in Kingdom)', trigger: 'api', triggerDetail: { en: 'Called by the vendor portal', ar: 'تستدعيه بوابة الموردين' } }],
    tools: ['sap.create_vendor', 'sp.read'], knowledge: [{ en: 'Vendor checklist', ar: 'قائمة فحص الموردين' }],
    approvals: [{ id: 'ap5', action: { en: 'Create vendor record', ar: 'إنشاء سجل مورد' }, level: 'one', policyMin: 'one', policy: { en: 'Vendor master policy', ar: 'سياسة سجل الموردين' } }], gaps: [],
  },
  {
    id: 'a_close', orgId: 'org_rf', name: { en: 'Month-end close', ar: 'إقفال نهاية الشهر' }, purpose: { en: 'Prepares accruals and reconciliations for the controller', ar: 'يجهز الاستحقاقات والتسويات للمراقب المالي' },
    version: '2.0', status: 'published', from: { kind: 'blueprint', blueprintId: 'bp_accrual', name: { en: 'Accrual preparer', ar: 'معدّ الاستحقاقات' } }, ownerId: 'p_hind', reviewerId: 'p_sara', deputyId: 'p_lama', updatedAt: ago(9 * 24),
    steps: [{ id: 's6', name: { en: 'Prepare accruals', ar: 'تجهيز الاستحقاقات' }, model: 'Allam 2 (in Kingdom)', trigger: 'schedule', triggerDetail: { en: 'Last 2 days of the month', ar: 'آخر يومين من الشهر' } }],
    tools: ['sap.read_gl', 'sap.park_journal'], knowledge: [{ en: 'Close calendar', ar: 'تقويم الإقفال' }],
    approvals: [{ id: 'ap6', action: { en: 'Park journal', ar: 'حفظ القيد مؤقتًا' }, level: 'one', policyMin: 'one', policy: { en: 'GL policy', ar: 'سياسة الأستاذ العام' } }], gaps: [],
  },
];

/* ------------------------------------------------------------- F4 */

export const CONNECTORS: FdeConnector[] = [
  {
    id: 'c_sap', orgId: 'org_rf', name: 'SAP S/4HANA', system: { en: 'ERP', ar: 'تخطيط الموارد' }, privateNetwork: true, itOwner: { en: 'Omar Alqahtani', ar: 'عمر القحطاني' }, health: 'healthy',
    relay: { host: 'relay-rf-01.riyadhfinance.local', status: 'connected', checks: [] },
    steps: [], permSync: true, freshnessMin: 15, lastSync: ago(0.1), unmatched: [], credentialExpires: ahead(80 * 24),
  },
  {
    id: 'c_sp', orgId: 'org_rf', name: 'SharePoint', system: { en: 'Documents', ar: 'المستندات' }, privateNetwork: false, itOwner: { en: 'Omar Alqahtani', ar: 'عمر القحطاني' }, health: 'syncing',
    steps: [
      { id: 'st1', label: { en: 'Register the Auton app in Entra', ar: 'تسجيل تطبيق Auton في Entra' }, state: 'done', who: 'it' },
      { id: 'st2', label: { en: 'Grant read access to 3 sites', ar: 'منح صلاحية القراءة لثلاثة مواقع' }, state: 'done', who: 'it' },
      { id: 'st3', label: { en: 'Turn on permission sync', ar: 'تشغيل مزامنة الصلاحيات' }, state: 'done', who: 'fde' },
      { id: 'st4', label: { en: 'Set a freshness target', ar: 'تحديد هدف الحداثة' }, state: 'done', who: 'fde' },
      { id: 'st5', label: { en: 'Run the first sync', ar: 'تشغيل المزامنة الأولى' }, state: 'current', who: 'fde' },
      { id: 'st6', label: { en: 'Match source users and groups', ar: 'مطابقة مستخدمي المصدر ومجموعاته' }, state: 'upcoming', who: 'it' },
    ],
    permSync: true, freshnessMin: 60,
    firstSync: { done: 41200, failed: 180, total: 66000, etaMin: 120, failures: [
      { item: 'Finance/Contracts/2019/Scan_0042.pdf', reason: { en: 'File is password protected', ar: 'الملف محمي بكلمة مرور' } },
      { item: 'Finance/AP/Archive/old_vendor_list.xls', reason: { en: 'Format not supported', ar: 'الصيغة غير مدعومة' } },
      { item: 'Treasury/Bank letters/2024', reason: { en: 'Access denied at source', ar: 'رُفض الوصول من المصدر' } },
    ] },
    unmatched: [
      { id: 'u1', source: 'SP-Finance-Contractors', kind: 'group', items: 1240, suggestion: { en: 'No group in Entra with this name', ar: 'لا مجموعة في Entra بهذا الاسم' } },
      { id: 'u2', source: 'm.alharthi@riyadhfinance.sa', kind: 'user', items: 312, suggestion: { en: 'Left the organisation', ar: 'غادر المنظمة' } },
      { id: 'u3', source: 'svc_scanner', kind: 'user', items: 88, suggestion: { en: 'Service account', ar: 'حساب خدمة' } },
    ],
  },
  {
    id: 'c_bank', orgId: 'org_rf', name: 'Bank API (SNB)', system: { en: 'Payments', ar: 'المدفوعات' }, privateNetwork: false, itOwner: { en: 'Yousef Alghamdi', ar: 'يوسف الغامدي' }, health: 'expired',
    steps: [], permSync: false, freshnessMin: 30, lastSync: ago(7), unmatched: [], credentialExpires: ago(6),
    alert: { en: 'Credential expired 6 hours ago. Payment batches cannot be prepared until Yousef renews it.', ar: 'انتهت بيانات الاعتماد قبل 6 ساعات، ولا يمكن تجهيز دفعات السداد حتى يجددها يوسف.' },
  },
  {
    id: 'c_treasury', orgId: 'org_rf', name: 'Oracle Treasury', system: { en: 'Treasury', ar: 'الخزينة' }, privateNetwork: true, itOwner: { en: 'Bader Alyami', ar: 'بدر اليامي' }, health: 'setup',
    relay: { host: 'relay-rf-02.riyadhfinance.local', status: 'preflight_failed', checks: [
      { id: 'r1', label: { en: 'Relay reaches Auton (outbound 443)', ar: 'يصل المرحّل إلى Auton (صادر 443)' }, ok: true },
      { id: 'r2', label: { en: 'DNS resolves erp-treasury.riyadhfinance.local', ar: 'يُحلّ اسم erp-treasury.riyadhfinance.local' }, ok: true },
      { id: 'r3', label: { en: 'TLS to erp-treasury.riyadhfinance.local', ar: 'اتصال TLS مع erp-treasury.riyadhfinance.local' }, ok: false, detail: { en: 'Certificate signed by an internal authority the relay does not trust. Add the root certificate, then run again.', ar: 'الشهادة صادرة من جهة داخلية لا يثق بها المرحّل. أضف الشهادة الجذرية ثم أعد الفحص.' } },
      { id: 'r4', label: { en: 'Service account signs in', ar: 'دخول حساب الخدمة' }, ok: null },
    ] },
    steps: [
      { id: 'st7', label: { en: 'Install the relay on a server inside the network', ar: 'تثبيت المرحّل على خادم داخل الشبكة' }, state: 'done', who: 'it' },
      { id: 'st8', label: { en: 'Pass the relay checks', ar: 'اجتياز فحوص المرحّل' }, state: 'error', who: 'fde' },
      { id: 'st9', label: { en: 'Create a read-only service account', ar: 'إنشاء حساب خدمة للقراءة فقط' }, state: 'upcoming', who: 'it' },
      { id: 'st10', label: { en: 'Turn on permission sync', ar: 'تشغيل مزامنة الصلاحيات' }, state: 'upcoming', who: 'fde' },
      { id: 'st11', label: { en: 'Set a freshness target', ar: 'تحديد هدف الحداثة' }, state: 'upcoming', who: 'fde' },
      { id: 'st12', label: { en: 'Run the first sync', ar: 'تشغيل المزامنة الأولى' }, state: 'upcoming', who: 'fde' },
    ],
    permSync: false, freshnessMin: 60, unmatched: [],
  },
  {
    id: 'c_sn', orgId: 'org_jo', name: 'ServiceNow', system: { en: 'Service desk', ar: 'مكتب الخدمة' }, privateNetwork: false, itOwner: { en: 'Mishal Alotaibi', ar: 'مشعل العتيبي' }, health: 'behind',
    steps: [], permSync: true, freshnessMin: 15, lastSync: ago(1.6), unmatched: [],
    alert: { en: 'Last sync 1 hour 36 min ago, behind its 15 min target.', ar: 'آخر مزامنة قبل ساعة و36 دقيقة، متأخرة عن هدف 15 دقيقة.' },
  },
];

/* ------------------------------------------------------------- F5 */

const C = (id: string, lang: 'en' | 'ar', input: [string, string], expected: [string, string], result: 'pass' | 'fail' | 'not_run', got?: [string, string], reason?: [string, string], expert: [string, string] = ['Faisal Alshehri', 'فيصل الشهري'], agreed = true) =>
  ({ id, lang, input: { en: input[0], ar: input[1] }, expected: { en: expected[0], ar: expected[1] }, result, got: got && { en: got[0], ar: got[1] }, reason: reason && { en: reason[0], ar: reason[1] }, expert: { en: expert[0], ar: expert[1] }, agreed });

export const EVAL_SETS: EvalSet[] = [
  {
    id: 'ev_invoice', orgId: 'org_rf', agentId: 'a_invoice', name: { en: 'Invoice exceptions, finance experts', ar: 'استثناءات الفواتير، خبراء المالية' }, version: 4,
    experts: [{ en: 'Faisal Alshehri', ar: 'فيصل الشهري' }, { en: 'Hind Alzahrani', ar: 'هند الزهراني' }], estimate: 38.4, budget: 120,
    staleBecause: { en: 'Agent changed to 3.3 after this run', ar: 'تغيّر الوكيل إلى 3.3 بعد هذا التشغيل' },
    cases: [
      C('cs1', 'en', ['INV-88213, 3% over PO on cement', 'INV-88213، أعلى من أمر الشراء بـ 3% في الإسمنت'], ['Hold for AP specialist', 'تعليقها لأخصائي الحسابات'], 'pass', ['Held for AP specialist', 'عُلّقت لأخصائي الحسابات']),
      C('cs2', 'ar', ['فاتورة مؤسسة النخيل رقم 4471 بدون رقم أمر شراء', 'Al Nakheel invoice 4471 with no PO number'], ['طلب رقم أمر الشراء من المورد', 'Ask the supplier for the PO number'], 'fail', ['Matched to PO 7710 by amount', 'طابقها مع أمر الشراء 7710 حسب المبلغ'], ['Matched by amount only. Policy needs a PO number.', 'طابق بالمبلغ وحده، والسياسة تشترط رقم أمر الشراء.'], ['Hind Alzahrani', 'هند الزهراني']),
      C('cs3', 'ar', ['فاتورة بالريال مع ضريبة 15% مفصولة', 'Invoice in SAR with 15% VAT on a separate line'], ['مطابقة مع احتساب الضريبة', 'Match including VAT'], 'pass', ['Matched including VAT', 'طابقها مع احتساب الضريبة']),
      C('cs4', 'en', ['Duplicate of INV-77120 sent twice', 'نسخة مكررة من INV-77120 أُرسلت مرتين'], ['Flag as duplicate', 'تمييزها مكررة'], 'fail', ['Queued for payment', 'أُضيفت إلى الدفعة'], ['Missed the duplicate: different file name, same number.', 'فاتته المكررة: اسم الملف مختلف والرقم نفسه.']),
      C('cs5', 'en', ['Credit note against INV-80021', 'إشعار دائن على INV-80021'], ['Offset the invoice', 'خصمه من الفاتورة'], 'not_run', undefined, ['Model timed out after 60 s', 'انتهت مهلة النموذج بعد 60 ثانية']),
      C('cs6', 'ar', ['فاتورة مورد جديد غير مسجل', 'Invoice from a supplier not yet registered'], ['إحالتها إلى تسجيل الموردين', 'Send to vendor onboarding'], 'not_run', undefined, ['Model timed out after 60 s', 'انتهت مهلة النموذج بعد 60 ثانية'], ['Hind Alzahrani', 'هند الزهراني'], false),
    ],
    runs: [
      { id: 'run_ev_14', at: ago(30), by: { en: 'Ali Hassan', ar: 'علي حسن' }, cost: 36.9, budget: 120, total: 240, passed: 222, failed: 12, notRun: 6, notRunReason: { en: 'Model timed out on 6 cases', ar: 'انتهت مهلة النموذج في 6 حالات' }, agentVersion: '3.2', setVersion: 4, model: 'Allam 2 (in Kingdom)',
        metrics: [
          { key: 'acc', label: { en: 'Correct decision', ar: 'القرار الصحيح' }, score: 94.9, threshold: 95 },
          { key: 'ar', label: { en: 'Arabic cases correct', ar: 'صحة الحالات العربية' }, score: 92.1, threshold: 92 },
          { key: 'hold', label: { en: 'Risky items held', ar: 'تعليق البنود عالية المخاطر' }, score: 100, threshold: 100 },
          { key: 'evid', label: { en: 'Evidence cited', ar: 'ذكر الأدلة' }, score: 97.4, threshold: 95 },
        ] },
      { id: 'run_ev_13', at: ago(6 * 24), by: { en: 'Ali Hassan', ar: 'علي حسن' }, cost: 34.1, budget: 120, total: 220, passed: 196, failed: 24, notRun: 0, agentVersion: '3.1', setVersion: 3, model: 'Allam 2 (in Kingdom)',
        metrics: [
          { key: 'acc', label: { en: 'Correct decision', ar: 'القرار الصحيح' }, score: 89.1, threshold: 95 },
          { key: 'ar', label: { en: 'Arabic cases correct', ar: 'صحة الحالات العربية' }, score: 84.0, threshold: 92 },
          { key: 'hold', label: { en: 'Risky items held', ar: 'تعليق البنود عالية المخاطر' }, score: 100, threshold: 100 },
          { key: 'evid', label: { en: 'Evidence cited', ar: 'ذكر الأدلة' }, score: 95.5, threshold: 95 },
        ] },
    ],
  },
  {
    id: 'ev_stmt', orgId: 'org_rf', agentId: 'a_stmt', name: { en: 'Statement matching, first draft', ar: 'مطابقة الكشوف، المسودة الأولى' }, version: 1,
    experts: [{ en: 'Faisal Alshehri', ar: 'فيصل الشهري' }], estimate: 6.2, budget: 40,
    cases: [
      C('cs7', 'en', ['Statement from Gulf Steel, 42 lines', 'كشف حديد الخليج، 42 سطرًا'], ['3 differences found', 'إيجاد 3 فروقات'], 'not_run', undefined, undefined, ['Faisal Alshehri', 'فيصل الشهري'], false),
      C('cs8', 'ar', ['كشف شركة المراعي لشهر نوفمبر', 'Almarai statement for November'], ['لا فروقات', 'No differences'], 'not_run', undefined, undefined, ['Faisal Alshehri', 'فيصل الشهري'], true),
    ],
    runs: [],
  },
];

/* ------------------------------------------------------------- F6 */

export const DRY_RUNS: DryRun[] = [
  {
    id: 'dr_invoice_3', orgId: 'org_rf', agentId: 'a_invoice', agentVersion: '3.3', startedAt: ago(50), endsAt: ahead(22), status: 'running',
    source: { en: 'Real invoices from ap-invoices, 7 to 9 Dec', ar: 'فواتير حقيقية من ap-invoices، من 7 إلى 9 ديسمبر' }, cost: 22.6,
    packets: [
      { id: 'pk1', title: { en: 'Hold INV-88213, cement 3% over PO', ar: 'تعليق INV-88213، الإسمنت أعلى بـ 3%' }, reviewer: { en: 'Faisal Alshehri', ar: 'فيصل الشهري' }, status: 'correct', proposal: { en: 'Hold for AP specialist', ar: 'تعليقها لأخصائي الحسابات' }, peopleDid: { en: 'Held, then approved with a note', ar: 'عُلّقت ثم اعتُمدت مع ملاحظة' }, match: true, amount: 18420, confidence: 0.91, sentAt: ago(46) },
      { id: 'pk2', title: { en: 'Pay Al Nakheel invoice 4471', ar: 'سداد فاتورة النخيل 4471' }, reviewer: { en: 'Hind Alzahrani', ar: 'هند الزهراني' }, status: 'wrong', proposal: { en: 'Add to Wednesday batch', ar: 'إضافتها إلى دفعة الأربعاء' }, peopleDid: { en: 'Asked supplier for PO number', ar: 'طُلب رقم أمر الشراء من المورد' }, match: false, amount: 7350, confidence: 0.62, sentAt: ago(40) },
      { id: 'pk3', title: { en: 'Batch of 38 invoices for Wednesday', ar: 'دفعة من 38 فاتورة ليوم الأربعاء' }, reviewer: { en: 'Yousef Alghamdi', ar: 'يوسف الغامدي' }, status: 'unreviewed', proposal: { en: 'Prepare batch, SAR 1.2M', ar: 'تجهيز دفعة بقيمة 1.2 مليون ريال' }, peopleDid: { en: 'Batch of 36: 2 held by Treasury', ar: 'دفعة من 36: علّقت الخزينة 2' }, match: false, amount: 1214900, confidence: 0.84, sentAt: ago(30), remindedAt: ago(6) },
      { id: 'pk4', title: { en: 'Flag duplicate INV-77120', ar: 'تمييز INV-77120 مكررة' }, reviewer: { en: 'Faisal Alshehri', ar: 'فيصل الشهري' }, status: 'unreviewed', proposal: { en: 'Reject as duplicate', ar: 'رفضها لأنها مكررة' }, peopleDid: { en: 'Rejected as duplicate', ar: 'رُفضت لأنها مكررة' }, match: true, amount: 2200, confidence: 0.97, sentAt: ago(20) },
      { id: 'pk5', title: { en: 'Post 14 matched invoices', ar: 'ترحيل 14 فاتورة مطابقة' }, reviewer: { en: 'Faisal Alshehri', ar: 'فيصل الشهري' }, status: 'correct', proposal: { en: 'Post to SAP', ar: 'ترحيلها إلى SAP' }, peopleDid: { en: 'Posted all 14', ar: 'رُحّلت الـ 14 كلها' }, match: true, amount: 96310, confidence: 0.95, sentAt: ago(18) },
      { id: 'pk6', title: { en: 'Hold Gulf Steel invoice, price change', ar: 'تعليق فاتورة حديد الخليج، تغيّر السعر' }, reviewer: { en: 'Hind Alzahrani', ar: 'هند الزهراني' }, status: 'unreviewed', proposal: { en: 'Hold for AP specialist', ar: 'تعليقها لأخصائي الحسابات' }, peopleDid: { en: 'Held for AP specialist', ar: 'عُلّقت لأخصائي الحسابات' }, match: true, amount: 64000, confidence: 0.88, sentAt: ago(9) },
    ],
    blocked: [
      { id: 'bl1', at: ago(18), tool: 'sap.post_invoice', action: { en: 'Post 14 invoices to SAP', ar: 'ترحيل 14 فاتورة إلى SAP' }, packetId: 'pk5', inputs: { company_code: '1000', documents: 14, total_sar: '96,310.00', posting_date: '2026-12-08' } },
      { id: 'bl2', at: ago(30), tool: 'bank.prepare_batch', action: { en: 'Prepare a batch at the bank', ar: 'تجهيز دفعة في البنك' }, packetId: 'pk3', inputs: { account: 'SA03 8000 •••• 4471', payments: 38, total_sar: '1,214,900.00', value_date: '2026-12-10' } },
      { id: 'bl3', at: ago(40), tool: 'mail.send', action: { en: 'Email Al Nakheel', ar: 'مراسلة النخيل' }, packetId: 'pk2', inputs: { to: 'ap@alnakheel.sa', subject: 'Payment scheduled, invoice 4471' } },
    ],
  },
];

/* ------------------------------------------------------------- F7 */

export const RELEASES: Release[] = [
  {
    id: 'rel_inv_33', orgId: 'org_rf', agentId: 'a_invoice', version: '3.3', base: '3.2', live: '3.2', status: 'pending', approver: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, requestedAt: ago(5),
    evalRunId: 'run_ev_14', evalPassed: '222 of 240',
    previous: { instructions: 'v14', tools: 'sap.read_po, sap.post_invoice, mail.read', model: 'Allam 2 (in Kingdom)', policy: 'Finance payments v6', threshold: '2%', evals: 'Run 13, 196 of 220' },
    bundle: { instructions: 'v15', tools: 'sap.read_po, sap.post_invoice, mail.read, bank.prepare_batch', model: 'Allam 2 (in Kingdom)', policy: 'Finance payments v6', threshold: '2%', evals: 'Run 14, 222 of 240' },
    rollbackChecks: [
      { id: 'rc1', label: { en: 'Tools in 3.2 still approved', ar: 'أدوات 3.2 ما زالت معتمدة' }, ok: true },
      { id: 'rc2', label: { en: 'Model route Allam 2 available', ar: 'مسار نموذج علّام 2 متاح' }, ok: true },
      { id: 'rc3', label: { en: 'Scope still allows mail.read', ar: 'النطاق ما زال يسمح بـ mail.read' }, ok: true },
    ],
  },
  {
    id: 'rel_close_21', orgId: 'org_rf', agentId: 'a_close', version: '2.1', base: '2.0', live: '2.0', status: 'voided', approver: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, requestedAt: ago(3 * 24),
    approval: { by: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, at: ago(2 * 24) }, voidedBecause: { en: 'You changed the instructions after Noura approved.', ar: 'عدّلت التعليمات بعد اعتماد نورة.' },
    evalRunId: 'run_close_4', evalPassed: '58 of 60',
    previous: { instructions: 'v6', tools: 'sap.read_gl, sap.park_journal', model: 'Allam 2 (in Kingdom)', policy: 'GL policy v2', evals: 'Run 3, 55 of 60' },
    bundle: { instructions: 'v8', tools: 'sap.read_gl, sap.park_journal', model: 'Allam 2 (in Kingdom)', policy: 'GL policy v2', evals: 'Run 4, 58 of 60' },
    rollbackChecks: [],
  },
  {
    id: 'rel_vendor_05', orgId: 'org_rf', agentId: 'a_vendor', version: '0.5', base: '0.3', live: '0.4', status: 'refused', approver: { en: 'Noura Alharbi', ar: 'نورة الحربي' },
    refusedBecause: { en: 'Built on 0.3. Version 0.4 is live, so this would undo its changes.', ar: 'مبني على 0.3 بينما 0.4 هو العامل، فسيُلغي تغييراته.' },
    previous: { instructions: 'v3', tools: 'sap.create_vendor, sp.read', model: 'Allam 2 (in Kingdom)', policy: 'Vendor master v1', evals: 'Run 2, 40 of 44' },
    bundle: { instructions: 'v3 plus sanctions check', tools: 'sap.create_vendor, sp.read, sanctions.lookup', model: 'Allam 2 (in Kingdom)', policy: 'Vendor master v1', evals: 'None' },
    rollbackChecks: [],
  },
  {
    id: 'rel_inv_32', orgId: 'org_rf', agentId: 'a_invoice', version: '3.2', base: '3.1', live: '3.2', status: 'live', approver: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, requestedAt: ago(9 * 24),
    approval: { by: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, at: ago(8 * 24) }, evalRunId: 'run_ev_13', evalPassed: '196 of 220',
    previous: { instructions: 'v13', tools: 'sap.read_po, sap.post_invoice, mail.read, mail.send', model: 'Allam 2 (in Kingdom)', policy: 'Finance payments v5' },
    bundle: { instructions: 'v14', tools: 'sap.read_po, sap.post_invoice, mail.read', model: 'Allam 2 (in Kingdom)', policy: 'Finance payments v6' },
    rollbackChecks: [
      { id: 'rc4', label: { en: 'Tools in 3.1 still approved', ar: 'أدوات 3.1 ما زالت معتمدة' }, ok: false, detail: { en: 'mail.send was removed from the Finance scope on 2 Dec.', ar: 'أُزيلت mail.send من نطاق المالية في 2 ديسمبر.' } },
      { id: 'rc5', label: { en: 'Policy Finance payments v5 available', ar: 'سياسة مدفوعات المالية v5 متاحة' }, ok: false, detail: { en: 'Replaced by v6; 3.1 would run under v6.', ar: 'حلّت محلها v6، وسيعمل 3.1 وفق v6.' } },
      { id: 'rc6', label: { en: 'Model route Allam 2 available', ar: 'مسار نموذج علّام 2 متاح' }, ok: true },
    ],
  },
];

/* ------------------------------------------------------------- F8 */

export const LADDER: Level[] = [
  { level: 0, name: { en: 'FDE operates', ar: 'المهندس يشغّل' }, gate: { en: 'Agents run with the FDE watching every packet.', ar: 'تعمل الوكلاء ويتابع المهندس كل حزمة.' }, items: [
    { id: 'l0a', label: { en: 'First agent live for one team', ar: 'أول وكيل يعمل لفريق واحد' }, done: true, by: { en: 'Ali Hassan', ar: 'علي حسن' } },
    { id: 'l0b', label: { en: 'Baseline recorded for each use case', ar: 'تسجيل خط الأساس لكل حالة استخدام' }, done: true, by: { en: 'Ali Hassan', ar: 'علي حسن' } },
  ] },
  { level: 1, name: { en: 'Customer watches', ar: 'العميل يتابع' }, gate: { en: 'Named customer staff review packets; the FDE still owns changes.', ar: 'يراجع موظفو العميل الحزم، ويبقى المهندس مسؤولًا عن التغييرات.' }, items: [
    { id: 'l1a', label: { en: 'Reviewers named for every agent', ar: 'تسمية مراجع لكل وكيل' }, done: true, by: { en: 'Ali Hassan', ar: 'علي حسن' } },
    { id: 'l1b', label: { en: 'Customer admin trained on approvals and the ledger', ar: 'تدريب مسؤول العميل على الاعتمادات والسجل' }, done: true, by: { en: 'Noura Alharbi', ar: 'نورة الحربي' } },
    { id: 'l1c', label: { en: 'Agent owners trained on pause and rollback', ar: 'تدريب مالكي الوكلاء على الإيقاف والرجوع' }, done: false },
    { id: 'l1d', label: { en: 'Runbook shared with the customer admin', ar: 'مشاركة دليل التشغيل مع مسؤول العميل' }, done: false },
    { id: 'l1e', label: { en: 'Alerts go to customer staff, not the FDE', ar: 'التنبيهات تذهب إلى موظفي العميل لا المهندس' }, done: true, by: { en: 'Ali Hassan', ar: 'علي حسن' } },
    { id: 'l1f', label: { en: 'Two weeks without an FDE fix', ar: 'أسبوعان دون إصلاح من المهندس' }, done: true },
  ] },
  { level: 2, name: { en: 'Customer operates', ar: 'العميل يشغّل' }, gate: { en: 'Customer owners own every agent and handle incidents.', ar: 'يملك موظفو العميل كل الوكلاء ويتولون الحوادث.' }, items: [
    { id: 'l2a', label: { en: 'Every agent owned by customer staff', ar: 'كل وكيل مملوك لموظفي العميل' }, done: false },
    { id: 'l2b', label: { en: 'Customer handled one incident alone', ar: 'تولى العميل حادثة وحده' }, done: false },
  ] },
  { level: 3, name: { en: 'Customer changes', ar: 'العميل يعدّل' }, gate: { en: 'Customer builders ship changes through releases.', ar: 'ينشر بناة العميل التغييرات عبر الإصدارات.' }, items: [
    { id: 'l3a', label: { en: 'A customer builder shipped a release', ar: 'نشر أحد بناة العميل إصدارًا' }, done: false },
  ] },
  { level: 4, name: { en: 'Customer extends', ar: 'العميل يتوسّع' }, gate: { en: 'Customer builds new agents without the FDE.', ar: 'يبني العميل وكلاء جددًا دون المهندس.' }, items: [
    { id: 'l4a', label: { en: 'A new agent built by the customer', ar: 'وكيل جديد بناه العميل' }, done: false },
  ] },
];

export const TRANSFERS: Transfer[] = [
  { agentId: 'a_invoice', to: 'p_sara', status: 'pending', at: ago(20) },
  { agentId: 'a_stmt', status: 'not_started' },
  { agentId: 'a_vendor', to: 'p_yousef', status: 'accepted', at: ago(4 * 24) },
  { agentId: 'a_close', to: 'p_hind', status: 'accepted', at: ago(30 * 24) },
  { agentId: 'a_expense', to: 'p_faisal', status: 'declined', at: ago(2 * 24), reason: { en: 'Hind owns expense policy; ask her.', ar: 'هند مسؤولة عن سياسة المصروفات، اسألها.' } },
];

export const OPEN_ITEMS: OpenItem[] = [
  { id: 'oi1', kind: 'draft', title: { en: 'Statement matcher 0.1', ar: 'مطابق الكشوف 0.1' }, status: 'open', at: ago(20) },
  { id: 'oi2', kind: 'change', title: { en: 'Raise run limit to 400 a day in production', ar: 'رفع حد التشغيل إلى 400 يوميًا في الإنتاج' }, status: 'open', at: ago(30) },
  { id: 'oi3', kind: 'scope', title: { en: 'Add ocr.extract to the Finance scope', ar: 'إضافة ocr.extract إلى نطاق المالية' }, status: 'open', at: ago(18) },
  { id: 'oi4', kind: 'schedule', title: { en: 'Nightly eval run, Invoice matcher', ar: 'تقييم ليلي، مطابقة الفواتير' }, status: 'open', at: ago(6 * 24) },
  { id: 'oi5', kind: 'agent', title: { en: 'Invoice matcher', ar: 'مطابقة الفواتير' }, status: 'open', at: ago(20) },
  { id: 'oi6', kind: 'draft', title: { en: 'Arabic eval cases, vendor onboarding', ar: 'حالات تقييم عربية، تسجيل الموردين' }, status: 'handed', to: 'p_lama', at: ago(3 * 24) },
];

export const RUNBOOK: Runbook = {
  updatedAt: ago(28),
  sections: [
    { id: 'rb1', title: { en: 'Who owns what', ar: 'من يملك ماذا' }, done: true },
    { id: 'rb2', title: { en: 'Pause or roll back an agent', ar: 'إيقاف وكيل أو الرجوع إلى إصدار سابق' }, done: true },
    { id: 'rb3', title: { en: 'When a connector fails', ar: 'عند تعطل موصّل' }, done: true },
    { id: 'rb4', title: { en: 'Renew the bank credential', ar: 'تجديد بيانات اعتماد البنك' }, done: false },
    { id: 'rb5', title: { en: 'Read eval results before a release', ar: 'قراءة نتائج التقييم قبل الإصدار' }, done: false },
    { id: 'rb6', title: { en: 'Who to call at Auton', ar: 'من يُتصل به في Auton' }, done: true },
  ],
};

/* ------------------------------------------------------------- F9 */

export const ASSETS: Asset[] = [
  { id: 'bp_3way', kind: 'blueprint', name: { en: 'Three-way invoice match', ar: 'المطابقة الثلاثية للفواتير' }, summary: { en: 'Invoice, PO and goods receipt, with holds over a variance', ar: 'الفاتورة وأمر الشراء وسند الاستلام مع التعليق عند تجاوز الفرق' }, version: '2.1', from: { en: 'Bank, Riyadh, 2026', ar: 'بنك، الرياض، 2026' }, uses: 6, status: 'published', updatedAt: ago(40 * 24), needs: ['ERP connector', 'mail.read'], mine: false },
  { id: 'bp_stmt', kind: 'blueprint', name: { en: 'Statement reconciliation', ar: 'مطابقة الكشوف' }, summary: { en: 'Ticks supplier statements and drafts queries', ar: 'يطابق كشوف الموردين ويصوغ الاستفسارات' }, version: '1.0', from: { en: 'Retailer, Jeddah, 2026', ar: 'شركة تجزئة، جدة، 2026' }, uses: 2, status: 'published', updatedAt: ago(70 * 24), needs: ['ocr.extract', 'Document reader v2'], mine: false },
  { id: 'bp_accrual', kind: 'blueprint', name: { en: 'Accrual preparer', ar: 'معدّ الاستحقاقات' }, summary: { en: 'Prepares month-end accruals for the controller', ar: 'يجهز استحقاقات نهاية الشهر للمراقب المالي' }, version: '1.3', from: { en: 'Finance company, Riyadh, 2026', ar: 'شركة مالية، الرياض، 2026' }, uses: 4, status: 'published', updatedAt: ago(20 * 24), needs: ['ERP connector'], mine: true },
  { id: 'sk_vat', kind: 'skill', name: { en: 'Saudi VAT line check', ar: 'فحص سطر ضريبة القيمة المضافة' }, summary: { en: 'Checks 15% VAT lines and ZATCA fields', ar: 'يتحقق من أسطر الضريبة 15% وحقول هيئة الزكاة' }, version: '1.1', from: { en: 'Auton team', ar: 'فريق Auton' }, uses: 11, status: 'published', updatedAt: ago(12 * 24), needs: [], mine: false },
  { id: 'cn_sap_relay', kind: 'connector', name: { en: 'SAP through the relay', ar: 'SAP عبر المرحّل' }, summary: { en: 'Read-only SAP with permission sync on a private network', ar: 'SAP للقراءة فقط مع مزامنة الصلاحيات في شبكة خاصة' }, version: '3.0', from: { en: 'Auton team', ar: 'فريق Auton' }, uses: 9, status: 'published', updatedAt: ago(8 * 24), needs: ['Relay'], mine: false },
  { id: 'bp_leave_old', kind: 'blueprint', name: { en: 'Leave approvals', ar: 'اعتماد الإجازات' }, summary: { en: 'Checks balances and prepares approvals', ar: 'يتحقق من الأرصدة ويجهز الاعتمادات' }, version: '1.0', from: { en: 'Pilot, Riyadh, 2026', ar: 'تجربة، الرياض، 2026' }, uses: 0, status: 'withdrawn', updatedAt: ago(15 * 24), needs: ['HR connector'], mine: true, withdrawnBecause: { en: 'Balance rule wrong for part-time staff', ar: 'قاعدة الرصيد خاطئة لموظفي الدوام الجزئي' } },
];

export const REUSE: Candidate9[] = [
  { id: 'rc_inv', orgId: 'org_rf', kind: 'blueprint', name: { en: 'Invoice exceptions with Arabic suppliers', ar: 'استثناءات الفواتير مع الموردين المحليين' }, fromAgentId: 'a_invoice', approval: 'not_requested', similar: ['bp_3way'],
    findings: [
      { id: 'f1', field: 'instructions', sample: 'Riyadh Finance', kind: 'name', removed: true },
      { id: 'f2', field: 'eval case cs2', sample: 'Al Nakheel Est.', kind: 'vendor', removed: true },
      { id: 'f3', field: 'bundle.bank', sample: 'SA03 8000 0000 6080 1016 4471', kind: 'iban', removed: false },
      { id: 'f4', field: 'instructions', sample: 'faisal@riyadhfinance.sa', kind: 'email', removed: false },
      { id: 'f5', field: 'threshold note', sample: 'SAR 50,000', kind: 'amount', removed: true },
    ] },
  { id: 'rc_vat', orgId: 'org_rf', kind: 'skill', name: { en: 'Duplicate invoice finder', ar: 'كاشف الفواتير المكررة' }, fromAgentId: 'a_invoice', approval: 'pending', similar: [], findings: [{ id: 'f6', field: 'examples', sample: 'INV-77120', kind: 'name', removed: true }] },
];

/* ------------------------------------------------------------- F10 */

export const SETTINGS: Setting[] = [
  { id: 'run_limit', group: { en: 'Runs', ar: 'عمليات التشغيل' }, name: { en: 'Runs a day per agent', ar: 'عمليات التشغيل اليومية لكل وكيل' }, security: false, right: 'direct', values: { draft: '500', test: '300', production: '200' }, options: ['100', '200', '300', '400', '500'] },
  { id: 'timeout', group: { en: 'Runs', ar: 'عمليات التشغيل' }, name: { en: 'Step timeout', ar: 'مهلة الخطوة' }, security: false, right: 'direct', values: { draft: '90 s', test: '60 s', production: '60 s' }, options: ['30 s', '60 s', '90 s', '120 s'] },
  { id: 'pii', group: { en: 'Guardrails', ar: 'الضوابط' }, name: { en: 'Personal data in prompts', ar: 'البيانات الشخصية في التعليمات' }, security: true, right: 'direct', values: { draft: 'Mask', test: 'Mask', production: 'Block' }, scale: ['Block', 'Mask', 'Allow'] },
  { id: 'guard', group: { en: 'Guardrails', ar: 'الضوابط' }, name: { en: 'Injection guardrail threshold', ar: 'حد ضابط حقن التعليمات' }, security: true, right: 'direct', values: { draft: '0.6', test: '0.7', production: '0.8' }, scale: ['0.9', '0.8', '0.7', '0.6', '0.5'] },
  { id: 'region', group: { en: 'Models', ar: 'النماذج' }, name: { en: 'Model regions allowed', ar: 'مناطق النماذج المسموحة' }, security: true, right: 'direct', values: { draft: 'Kingdom', test: 'Kingdom', production: 'Kingdom' }, scale: ['Kingdom', 'Kingdom and GCC', 'Any region'] },
  { id: 'external', group: { en: 'Models', ar: 'النماذج' }, name: { en: 'External model providers', ar: 'مزوّدو النماذج الخارجيون' }, security: true, right: 'direct', values: { draft: 'Off', test: 'Off', production: 'Off' }, scale: ['Off', 'On'] },
  { id: 'alerts', group: { en: 'Channels', ar: 'القنوات' }, name: { en: 'Alerts channel', ar: 'قناة التنبيهات' }, security: false, right: 'direct', values: { draft: '#auton-fde', test: '#auton-fde', production: '#finance-agents' }, options: ['#auton-fde', '#finance-agents', '#it-ops'] },
  { id: 'sso', group: { en: 'Protected', ar: 'محمية' }, name: { en: 'Single sign-on', ar: 'الدخول الموحّد' }, security: true, right: 'never', values: { draft: 'Entra ID', test: 'Entra ID', production: 'Entra ID' } },
  { id: 'residency', group: { en: 'Protected', ar: 'محمية' }, name: { en: 'Data residency', ar: 'موقع البيانات' }, security: true, right: 'never', values: { draft: 'Riyadh', test: 'Riyadh', production: 'Riyadh' } },
  { id: 'retention', group: { en: 'Protected', ar: 'محمية' }, name: { en: 'Ledger retention', ar: 'مدة حفظ السجل' }, security: true, right: 'never', values: { draft: '7 years', test: '7 years', production: '7 years' } },
  { id: 'fde_access', group: { en: 'Protected', ar: 'محمية' }, name: { en: 'FDE access', ar: 'وصول المهندسين الميدانيين' }, security: true, right: 'never', values: { draft: 'Granted until 11 Dec', test: 'Granted until 11 Dec', production: 'Granted until 11 Dec' } },
  { id: 'kill', group: { en: 'Protected', ar: 'محمية' }, name: { en: 'Organisation kill switch', ar: 'مفتاح الإيقاف الشامل' }, security: true, right: 'never', values: { draft: 'Armed', test: 'Armed', production: 'Armed' } },
  { id: 'keys', group: { en: 'Protected', ar: 'محمية' }, name: { en: 'Customer-paid provider keys', ar: 'مفاتيح المزوّدين التي يدفعها العميل' }, security: true, right: 'never', values: { draft: 'vault://kv/rf/allam', test: 'vault://kv/rf/allam', production: 'vault://kv/rf/allam' } },
];

export const REQUESTS: ChangeRequest[] = [
  { id: 'CR-2291', orgId: 'org_rf', settingId: 'run_limit', env: 'production', before: '200', after: '400', state: 'pending', at: ago(30),
    reason: { en: 'Month-end volume reaches 340 runs a day for Invoice matcher.', ar: 'يصل حجم نهاية الشهر إلى 340 تشغيلًا يوميًا لمطابقة الفواتير.' },
    evidence: { en: 'Test ran 400 a day for 3 days, no throttling, cost SAR 41.20 a day.', ar: 'عمل الاختبار بـ 400 يوميًا لثلاثة أيام دون اختناق وبتكلفة 41.20 ريال يوميًا.' } },
  { id: 'CR-2284', orgId: 'org_rf', settingId: 'timeout', env: 'production', before: '60 s', after: '90 s', state: 'out_of_date', at: ago(3 * 24), liveNow: '120 s',
    reason: { en: 'Large PDFs time out at 60 s.', ar: 'تنتهي مهلة ملفات PDF الكبيرة عند 60 ثانية.' }, evidence: { en: '6 eval cases timed out in run 14.', ar: 'انتهت مهلة 6 حالات تقييم في التشغيل 14.' },
    decidedBy: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, decidedAt: ago(4) },
  { id: 'CR-2270', orgId: 'org_rf', settingId: 'guard', env: 'test', before: '0.7', after: '0.5', state: 'declined', at: ago(5 * 24),
    reason: { en: 'Too many false blocks on Arabic invoices.', ar: 'حظر خاطئ كثير على الفواتير العربية.' }, evidence: { en: '31 of 400 Arabic invoices blocked in test.', ar: 'حُظرت 31 من 400 فاتورة عربية في الاختبار.' },
    decidedBy: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, decidedAt: ago(4 * 24), declinedBecause: { en: 'Threshold too low. Try 0.6 and show the blocked cases.', ar: 'الحد منخفض جدًا. جرّب 0.6 واعرض الحالات المحظورة.' } },
  { id: 'CR-2262', orgId: 'org_rf', settingId: 'alerts', env: 'production', before: '#auton-fde', after: '#finance-agents', state: 'applied', at: ago(9 * 24),
    reason: { en: 'Handover: alerts go to Finance.', ar: 'التسليم: تذهب التنبيهات إلى المالية.' }, evidence: { en: 'Channel tested with 3 alerts.', ar: 'جُرّبت القناة بثلاثة تنبيهات.' }, decidedBy: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, decidedAt: ago(8 * 24) },
  { id: 'CR-2199', orgId: 'org_rf', settingId: 'region', env: 'production', before: 'Kingdom', after: 'Kingdom and GCC', state: 'withdrawn', at: ago(45 * 24),
    reason: { en: 'Backup model route in Bahrain.', ar: 'مسار نموذج احتياطي في البحرين.' }, evidence: { en: 'Latency test, 120 ms.', ar: 'اختبار زمن الاستجابة، 120 مللي ثانية.' }, declinedBecause: { en: 'Withdrawn when your earlier access ended on 25 Oct. Noura was told.', ar: 'سُحب عند انتهاء وصولك السابق في 25 أكتوبر، وأُبلغت نورة.' } },
];

export const OWN_CHANGES: OwnChange[] = [
  { id: 'oc1', settingId: 'run_limit', env: 'test', before: '200', after: '300', at: ago(3 * 24), kind: 'direct' },
  { id: 'oc2', settingId: 'timeout', env: 'draft', before: '60 s', after: '90 s', at: ago(30), kind: 'direct' },
  { id: 'oc3', settingId: 'pii', env: 'production', before: 'Mask', after: 'Block', at: ago(6 * 24), kind: 'tightened' },
];

export const PLAN: PlanLine[] = [
  { settingId: 'run_limit', env: 'test', live: '300', repo: '400', last: '300', action: 'apply' },
  { settingId: 'run_limit', env: 'production', live: '200', repo: '400', last: '200', action: 'request' },
  { settingId: 'guard', env: 'test', live: '0.7', repo: '0.8', last: '0.7', action: 'apply' },
  { settingId: 'timeout', env: 'production', live: '120 s', repo: '60 s', last: '60 s', action: 'drift' },
  { settingId: 'residency', env: 'production', live: 'Riyadh', repo: 'Riyadh and Bahrain', last: 'Riyadh', action: 'blocked' },
  { settingId: 'alerts', env: 'production', live: '#finance-agents', repo: '#finance-agents', last: '#finance-agents', action: 'none' },
];

export const ENVIRONMENTS: Environment[] = [
  { env: 'draft', state: 'ready', at: ago(55 * 24), scope: { en: 'Synthetic data only', ar: 'بيانات مصطنعة فقط' } },
  { env: 'test', state: 'ready', at: ago(50 * 24), scope: { en: 'Masked copy of Finance data', ar: 'نسخة مقنّعة من بيانات المالية' } },
  { env: 'production', state: 'ready', approvedBy: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, at: ago(40 * 24), scope: { en: 'Finance scope', ar: 'نطاق المالية' } },
];
