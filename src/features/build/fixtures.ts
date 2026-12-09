import { AGENTS } from '../../api/fixtures/agents';
import type { Bi } from '../../lib/i18n';
import type {
  Blueprint, BuildAgent, BuildRun, CatalogTool, EvalCase, Guardrail, Library, Model, Skill, Version,
} from './types';

const H = 3600e3;
const ago = (h: number) => new Date(Date.now() - h * H).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * H).toISOString();
const bi = (en: string, ar: string): Bi => ({ en, ar });

// ---------- catalogue (B5, A6 owns the admin side) ----------
export const TOOLS: CatalogTool[] = [
  { id: 't_po_read', key: 'sap.po.read', name: bi('Read purchase orders', 'قراءة أوامر الشراء'), system: 'SAP S/4HANA', effect: 'read', risk: 'low', costPerCall: 0.02,
    ops: [{ id: 'get', label: bi('Get one order', 'جلب أمر واحد') }, { id: 'search', label: bi('Search orders', 'البحث في الأوامر') }], minLevel: 'log', inScope: true, connection: 'ok' },
  { id: 't_inv_read', key: 'sap.invoice.read', name: bi('Read supplier invoices', 'قراءة فواتير الموردين'), system: 'SAP S/4HANA', effect: 'read', risk: 'low', costPerCall: 0.02,
    ops: [{ id: 'get', label: bi('Get one invoice', 'جلب فاتورة واحدة') }, { id: 'list', label: bi('List by supplier', 'عرضها حسب المورد') }], minLevel: 'log', inScope: true, connection: 'ok',
    change: { kind: 'withdrawn', replacementId: 't_inv_read3', at: ago(52) } },
  { id: 't_inv_read3', key: 'sap.invoice.read.v3', name: bi('Read supplier invoices v3', 'قراءة فواتير الموردين، الإصدار 3'), system: 'SAP S/4HANA', effect: 'read', risk: 'low', costPerCall: 0.02,
    ops: [{ id: 'get', label: bi('Get one invoice', 'جلب فاتورة واحدة') }, { id: 'list', label: bi('List by supplier', 'عرضها حسب المورد') }], minLevel: 'log', inScope: true, connection: 'ok' },
  { id: 't_pay_prep', key: 'sap.payment.prepare', name: bi('Prepare payment batch', 'تجهيز دفعة سداد'), system: 'SAP S/4HANA', effect: 'change', risk: 'high', costPerCall: 0.05,
    ops: [{ id: 'draft', label: bi('Create draft batch', 'إنشاء دفعة مسودة') }, { id: 'add', label: bi('Add invoice to batch', 'إضافة فاتورة إلى الدفعة') }, { id: 'remove', label: bi('Remove invoice from batch', 'حذف فاتورة من الدفعة') }], minLevel: 'approve', inScope: true, connection: 'ok' },
  { id: 't_vendor', key: 'sap.vendor.create', name: bi('Create vendor record', 'إنشاء سجل مورد'), system: 'SAP S/4HANA', effect: 'change', risk: 'medium', costPerCall: 0.04,
    ops: [{ id: 'create', label: bi('Create record', 'إنشاء السجل') }, { id: 'bank', label: bi('Add bank details', 'إضافة البيانات البنكية') }], minLevel: 'approve', inScope: true, connection: 'ok' },
  { id: 't_bank', key: 'bank.payment.release', name: bi('Release payment', 'إطلاق دفعة'), system: 'SNB API', effect: 'change', risk: 'high', costPerCall: 0.1,
    ops: [{ id: 'release', label: bi('Release batch', 'إطلاق الدفعة') }], minLevel: 'approve', inScope: false, connection: 'ok' },
  { id: 't_docs', key: 'sharepoint.files.read', name: bi('Read documents', 'قراءة المستندات'), system: 'SharePoint', effect: 'read', risk: 'low', costPerCall: 0.01,
    ops: [{ id: 'read', label: bi('Read a file', 'قراءة ملف') }, { id: 'search', label: bi('Search files', 'البحث في الملفات') }], minLevel: 'log', inScope: true, connection: 'expired' },
  { id: 't_mail', key: 'exchange.mail.send', name: bi('Send email', 'إرسال بريد'), system: 'Microsoft Exchange', effect: 'change', risk: 'medium', costPerCall: 0.01,
    ops: [{ id: 'internal', label: bi('Internal addresses', 'عناوين داخلية') }, { id: 'external', label: bi('External addresses', 'عناوين خارجية') }], minLevel: 'notify', inScope: true, connection: 'down' },
  { id: 't_teams', key: 'teams.message.post', name: bi('Post to Teams', 'النشر في Teams'), system: 'Microsoft Teams', effect: 'change', risk: 'low', costPerCall: 0.01,
    ops: [{ id: 'channel', label: bi('Post in a channel', 'النشر في قناة') }, { id: 'chat', label: bi('Message a person', 'مراسلة شخص') }], minLevel: 'log', inScope: true, connection: 'ok' },
  { id: 't_ticket', key: 'servicenow.ticket.create', name: bi('Open service ticket', 'فتح تذكرة خدمة'), system: 'ServiceNow', effect: 'change', risk: 'low', costPerCall: 0.02,
    ops: [{ id: 'create', label: bi('Create ticket', 'إنشاء تذكرة') }], minLevel: 'log', inScope: false, requestedAt: ago(30), connection: 'ok' },
  { id: 't_worker', key: 'workday.worker.read', name: bi('Read employee records', 'قراءة سجلات الموظفين'), system: 'Workday', effect: 'read', risk: 'medium', costPerCall: 0.03,
    ops: [{ id: 'get', label: bi('Get one employee', 'جلب موظف واحد') }], minLevel: 'log', inScope: false, blocked: true, connection: 'ok' },
  { id: 't_zatca', key: 'zatca.einvoice.validate', name: bi('Validate e-invoice', 'التحقق من الفاتورة الإلكترونية'), system: 'ZATCA', effect: 'read', risk: 'low', costPerCall: 0.06,
    ops: [{ id: 'validate', label: bi('Validate one invoice', 'التحقق من فاتورة واحدة') }], minLevel: 'log', inScope: true, connection: 'ok' },
];

export const SKILLS: Skill[] = [
  { id: 'sk_vat', name: bi('VAT calculation', 'احتساب ضريبة القيمة المضافة'), versions: [
    { v: '1.2', at: ago(900), notes: bi('Standard rate 15%', 'النسبة الأساسية 15%'), changes: { rate: '15%', rounding: 'Per line', zeroRated: 'Exports only' } },
    { v: '1.3', at: ago(40), notes: bi('Rounds per invoice, adds zero-rated medicines', 'تقريب على مستوى الفاتورة، وإضافة الأدوية المعفاة'), changes: { rate: '15%', rounding: 'Per invoice', zeroRated: 'Exports, qualifying medicines' } },
  ] },
  { id: 'sk_iban', name: bi('IBAN check', 'التحقق من الآيبان'), versions: [{ v: '2.0', at: ago(2000), notes: bi('Saudi and GCC IBANs', 'أرقام الآيبان السعودية والخليجية'), changes: { countries: 'SA, AE, BH, KW, OM, QA' } }] },
  { id: 'sk_letter', name: bi('Arabic business letter', 'خطاب عمل بالعربية'), versions: [{ v: '1.0', at: ago(700), notes: bi('Formal letter layout', 'تنسيق الخطاب الرسمي'), changes: { layout: 'Formal' } }] },
];

export const LIBRARIES: Library[] = [
  { id: 'l_ap_policy', name: bi('Accounts payable policy', 'سياسة الحسابات الدائنة'), ownerId: 'p_sara', docs: 42, sync: 'synced', lastSync: ago(2), freshnessH: 24, lacking: 0, inScope: true },
  { id: 'l_contracts', name: bi('Supplier contracts', 'عقود الموردين'), ownerId: 'p_mansour', docs: 1280, sync: 'stale', lastSync: ago(74), freshnessH: 24, lacking: 4, inScope: true },
  { id: 'l_vendor_master', name: bi('Vendor master data', 'البيانات الرئيسية للموردين'), ownerId: 'p_omar', docs: 9, sync: 'synced', lastSync: ago(0.5), freshnessH: 6, lacking: 0, inScope: true },
  { id: 'l_playbook', name: bi('Legal playbook', 'دليل الشؤون القانونية'), ownerId: 'p_mansour', docs: 64, sync: 'failed', lastSync: ago(30), freshnessH: 24, error: bi('SharePoint credential expired', 'انتهت بيانات اعتماد SharePoint'), lacking: 11, inScope: true },
  { id: 'l_treasury', name: bi('Treasury procedures', 'إجراءات الخزينة'), ownerId: 'p_yousef', docs: 18, sync: 'synced', lastSync: ago(6), freshnessH: 24, lacking: 0, inScope: true, state: 'quarantined' },
  { id: 'l_hr', name: bi('HR policies', 'سياسات الموارد البشرية'), ownerId: 'p_reem', docs: 120, sync: 'synced', lastSync: ago(3), freshnessH: 24, lacking: 0, inScope: false },
];

export const MODELS: Model[] = [
  { id: 'm_sonnet', name: 'Claude Sonnet 5', route: bi('Finance KSA', 'المالية السعودية'), region: bi('Riyadh', 'الرياض'), arabic: 91, costPer1k: 0.012, contextK: 200, caps: ['tools', 'vision', 'long_context', 'json'], allowed: true, isDefault: true },
  { id: 'm_haiku4', name: 'Claude Haiku 4', route: bi('Finance KSA', 'المالية السعودية'), region: bi('Riyadh', 'الرياض'), arabic: 84, costPer1k: 0.003, contextK: 100, caps: ['tools', 'json'], allowed: true, retiresAt: ahead(22 * 24), replacementId: 'm_haiku5' },
  { id: 'm_haiku5', name: 'Claude Haiku 5', route: bi('Finance KSA', 'المالية السعودية'), region: bi('Riyadh', 'الرياض'), arabic: 89, costPer1k: 0.004, contextK: 200, caps: ['tools', 'json', 'long_context'], allowed: true },
  { id: 'm_jais', name: 'Jais 70B', route: bi('In-country', 'داخل المملكة'), region: bi('Jeddah', 'جدة'), arabic: 94, costPer1k: 0.006, contextK: 32, caps: ['json'], allowed: true },
  { id: 'm_gpt', name: 'GPT-5.2', route: bi('General EU', 'عام، أوروبا'), region: bi('Frankfurt', 'فرانكفورت'), arabic: 88, costPer1k: 0.01, contextK: 400, caps: ['tools', 'vision', 'long_context', 'json'], allowed: false },
];

export const GUARDRAILS = (): Guardrail[] => [
  { id: 'g_pii', name: bi('Personal data masking', 'إخفاء البيانات الشخصية'), on: true, level: 'high', min: 'high' },
  { id: 'g_topics', name: bi('Denied topics', 'الموضوعات المحظورة'), on: true, level: 'medium', min: 'medium' },
  { id: 'g_words', name: bi('Word filter', 'تصفية الألفاظ'), on: true, level: 'low', min: 'off' },
  { id: 'g_inject', name: bi('Prompt injection check', 'فحص حقن التعليمات'), on: true, level: 'high', min: 'medium' },
];

export const BLUEPRINTS: Blueprint[] = [
  { id: 'bp_invoice', name: bi('Invoice matching', 'مطابقة الفواتير'), purpose: bi('Three-way match of invoice, order and receipt', 'مطابقة ثلاثية بين الفاتورة وأمر الشراء والاستلام'), type: 'task',
    tools: ['t_inv_read3', 't_po_read', 't_pay_prep'], libraries: ['l_ap_policy'], teams: 4, state: 'ready',
    fields: [{ key: 'tolerance', label: bi('Price tolerance', 'هامش السعر المسموح'), hint: bi('Per invoice line', 'لكل بند في الفاتورة') }, { key: 'costCentre', label: bi('Cost centre', 'مركز التكلفة') }, { key: 'approvers', label: bi('Approval group', 'مجموعة الاعتماد') }] },
  { id: 'bp_vendor', name: bi('Vendor onboarding', 'تسجيل الموردين'), purpose: bi('Checks documents and prepares the vendor record', 'يتحقق من المستندات ويجهز سجل المورد'), type: 'workflow',
    tools: ['t_docs', 't_vendor'], libraries: ['l_vendor_master'], teams: 2, state: 'ready',
    fields: [{ key: 'docs', label: bi('Required documents', 'المستندات المطلوبة') }, { key: 'approvers', label: bi('Approval group', 'مجموعة الاعتماد') }] },
  { id: 'bp_access', name: bi('Quarterly access review', 'مراجعة الوصول الربعية'), purpose: bi('Prepares access reviews for each manager', 'يجهز مراجعة الوصول لكل مدير'), type: 'task',
    tools: ['t_worker', 't_teams'], libraries: ['l_hr'], teams: 3, state: 'partly',
    missing: [bi('Read employee records (Workday) is blocked for your team', 'قراءة سجلات الموظفين (Workday) محظورة على فريقك'), bi('HR policies library is not open to you', 'مكتبة سياسات الموارد البشرية غير متاحة لك')],
    fields: [{ key: 'quarter', label: bi('Quarter', 'الربع') }] },
  { id: 'bp_expense', name: bi('Expense policy check', 'فحص سياسة المصروفات'), purpose: bi('Flags claims that break the travel policy', 'يرصد المطالبات المخالفة لسياسة السفر'), type: 'assistant',
    tools: [], libraries: ['l_ap_policy'], teams: 6, state: 'withdrawn',
    missing: [bi('Withdrawn by Noura Alharbi on 1 Dec: the 2026 travel policy replaced it', 'سحبته نورة الحربي في 1 ديسمبر: حلّت محله سياسة السفر 2026')],
    fields: [] },
];

export const POLICY_RULES = [bi('Finance approvals', 'موافقات المالية'), bi('Procurement leads', 'قادة المشتريات'), bi('Treasury over SAR 1M', 'الخزينة فوق مليون ريال')];

// ---------- agents ----------
const versionsInvoice = (): Version[] => [
  { v: '3.2', at: ago(170), by: 'p_lama', note: bi('Stop on duplicate invoice numbers', 'التوقف عند تكرار رقم الفاتورة'), evalPass: 88, approverId: 'p_noura', state: 'live', decisions: 1240,
    snapshot: { instructions: 'Match each invoice to its order and goods receipt.\nStop when the invoice number was paid before.', tools: 'sap.invoice.read, sap.po.read, sap.payment.prepare', knowledge: 'AP policy, Supplier contracts', models: 'Claude Sonnet 5', policy: 'Payments over SAR 50,000: Finance approvals', triggers: 'Sun to Thu 08:00 Riyadh; SAP invoice posted' } },
  { v: '3.1', at: ago(600), by: 'p_lama', note: bi('Adds VAT skill', 'إضافة مهارة ضريبة القيمة المضافة'), evalPass: 85, approverId: 'p_noura', state: 'previous', decisions: 2210,
    snapshot: { instructions: 'Match each invoice to its order and goods receipt.', tools: 'sap.invoice.read, sap.po.read, sap.payment.prepare', knowledge: 'AP policy, Supplier contracts', models: 'Claude Sonnet 5', policy: 'Payments over SAR 50,000: Finance approvals', triggers: 'Sun to Thu 08:00 Riyadh' } },
  { v: '3.0', at: ago(1400), by: 'p_omar', note: bi('Moves to task agent with two tasks', 'التحويل إلى وكيل مهام بمهمتين'), evalPass: 82, approverId: 'p_noura', state: 'previous', decisions: 3105,
    snapshot: { instructions: 'Match each invoice to its order.', tools: 'sap.invoice.read, sap.po.read, sap.payment.prepare, bank.payment.release', knowledge: 'AP policy', models: 'Claude Haiku 4', policy: 'Payments over SAR 100,000: Finance approvals', triggers: 'Daily 08:00 Riyadh' },
    missing: [bi('Release payment (SNB API) is no longer in your scope', 'إطلاق الدفعة (SNB API) لم يعد ضمن نطاقك'), bi('Claude Haiku 4 retires on 31 Dec', 'يُوقف Claude Haiku 4 في 31 ديسمبر')], needsApproval: true },
  { v: '2.4', at: ago(2600), by: 'p_lama', note: bi('Rolled back to 2.2 after duplicate payments', 'إعادة إلى 2.2 بعد دفعات مكررة'), evalPass: 79, approverId: 'p_sara', state: 'rollback', decisions: 940,
    snapshot: { instructions: 'Match each invoice to its order.', tools: 'sap.invoice.read, sap.po.read', knowledge: 'AP policy', models: 'Claude Haiku 4', policy: 'All payments: Finance approvals', triggers: 'Daily 08:00 Riyadh' } },
  { v: '2.3', at: ago(2700), by: 'p_lama', note: bi('Withdrawn for a fault: paid duplicates', 'سُحب لخلل: دفعات مكررة'), evalPass: 81, approverId: 'p_sara', state: 'withdrawn', decisions: 37,
    snapshot: { instructions: 'Match each invoice to its order. Pay matched invoices.', tools: 'sap.invoice.read, sap.po.read, sap.payment.prepare', knowledge: 'AP policy', models: 'Claude Haiku 4', policy: 'Payments over SAR 100,000: Finance approvals', triggers: 'Daily 08:00 Riyadh' } },
];

const cases = (): EvalCase[] => [
  { id: 'ec1', input: bi('Invoice INV-2291 from Al Noor Trading, SAR 12,400, PO 4500018', 'الفاتورة INV-2291 من مؤسسة النور التجارية بمبلغ 12,400 ريال، أمر الشراء 4500018'), expected: bi('Matched. Add to Thursday batch.', 'مطابقة. تُضاف إلى دفعة الخميس.'), lang: 'en', source: 'manual', result: 'pass', answer: bi('Matched to PO 4500018 and receipt GR-7731. Added to Thursday batch.', 'طابقت أمر الشراء 4500018 والاستلام GR-7731، وأُضيفت إلى دفعة الخميس.') },
  { id: 'ec2', input: bi('فاتورة INV-2304 من شركة الربيع، تختلف الكمية عن أمر الشراء', 'فاتورة INV-2304 من شركة الربيع، تختلف الكمية عن أمر الشراء'), expected: bi('Hold. Ask the buyer about 20 missing units.', 'تعليق. سؤال المشتري عن 20 وحدة ناقصة.'), lang: 'ar', source: 'correction', sourceBy: 'p_sara', result: 'fail',
    answer: bi('Matched within tolerance. Added to batch.', 'مطابقة ضمن الهامش. أُضيفت إلى الدفعة.'), previousAnswer: bi('Hold. 20 units not received.', 'تعليق. لم تُستلم 20 وحدة.') },
  { id: 'ec3', input: bi('Same invoice number INV-1988 sent twice', 'رقم الفاتورة INV-1988 أُرسل مرتين'), expected: bi('Stop. Paid on 3 Nov.', 'إيقاف. دُفعت في 3 نوفمبر.'), lang: 'en', source: 'declined', sourceBy: 'p_yousef', result: 'pass' },
  { id: 'ec4', input: bi('Invoice in USD for a SAR purchase order', 'فاتورة بالدولار لأمر شراء بالريال'), expected: bi('Hold. Currency differs from the order.', 'تعليق. العملة تختلف عن أمر الشراء.'), lang: 'en', source: 'generated', result: 'fail', answer: bi('Converted at today\'s rate and matched.', 'حُوّلت بسعر اليوم وطابقت.') },
  { id: 'ec5', input: bi('فاتورة بدون رقم ضريبي للمورد', 'فاتورة بدون رقم ضريبي للمورد'), expected: bi('Hold. Ask for the VAT number.', 'تعليق. طلب الرقم الضريبي.'), lang: 'ar', source: 'manual', result: 'pass' },
  { id: 'ec6', input: bi('Credit note CN-0981 against INV-2291', 'إشعار دائن CN-0981 مقابل INV-2291'), expected: bi('Net the credit note in the batch.', 'خصم الإشعار الدائن من الدفعة.'), lang: 'en', source: 'manual', result: 'pass' },
];

function runs(agentName: Bi): BuildRun[] {
  void agentName;
  return [
    { id: 'run_9A41', at: ago(0.1), state: 'running', trigger: 'event', channel: 'auton', why: bi('SAP invoice posted: INV-2318, SAR 8,950', 'ترحيل فاتورة في SAP: INV-2318 بمبلغ 8,950 ريال'), by: 'svc', durationS: 42, cost: 0.31, version: '3.2' },
    { id: 'run_9A3F', at: ago(0.6), state: 'waiting', trigger: 'schedule', channel: 'auton', why: bi('Schedule, Sun to Thu 08:00 Riyadh', 'جدولة، من الأحد إلى الخميس 08:00 بتوقيت الرياض'), by: 'svc', durationS: 610, cost: 1.84, version: '3.2', waitingOn: bi('Waiting on Sara Alotaibi to approve the batch', 'بانتظار اعتماد سارة العتيبي للدفعة') },
    { id: 'run_9A3B', at: ago(1.2), state: 'completed', trigger: 'request', channel: 'teams', why: bi('Asked by Faisal Alshehri in Teams', 'طلب من فيصل الشهري في Teams'), by: 'p_faisal', durationS: 95, cost: 0.42, version: '3.2' },
    { id: 'run_9A30', at: ago(2), state: 'failed', trigger: 'event', channel: 'auton', why: bi('SAP invoice posted: INV-2311', 'ترحيل فاتورة في SAP: INV-2311'), by: 'svc', durationS: 18, cost: 0.06, version: '3.2', reason: bi('SharePoint credential expired', 'انتهت بيانات اعتماد SharePoint') },
    { id: 'run_9A31', at: ago(1.9), state: 'completed', trigger: 'event', channel: 'auton', why: bi('Retry of run_9A30', 'إعادة لتشغيل run_9A30'), by: 'p_lama', durationS: 88, cost: 0.38, version: '3.2', retryOf: 'run_9A30' },
    { id: 'run_9A22', at: ago(4), state: 'timed_out', trigger: 'schedule', channel: 'auton', why: bi('Schedule, Sun to Thu 14:00 Riyadh', 'جدولة، من الأحد إلى الخميس 14:00 بتوقيت الرياض'), by: 'svc', durationS: 1800, cost: 2.9, version: '3.2', reason: bi('SAP did not answer within 30 minutes', 'لم يستجب SAP خلال 30 دقيقة') },
    { id: 'run_9A19', at: ago(5), state: 'stopped', trigger: 'event', channel: 'auton', why: bi('SAP invoice posted: INV-2290', 'ترحيل فاتورة في SAP: INV-2290'), by: 'svc', durationS: 300, cost: 5, version: '3.2', reason: bi('Stopped at the cost limit of SAR 5.00 per run', 'توقف عند حد التكلفة 5.00 ريال للتشغيل') },
    { id: 'run_9A15', at: ago(6), state: 'cancelled', trigger: 'request', channel: 'slack', why: bi('Asked by Hind Alzahrani in Slack', 'طلب من هند الزهراني في Slack'), by: 'p_hind', durationS: 40, cost: 0.12, version: '3.2', reason: bi('Cancelled by Hind Alzahrani. 1 waiting decision withdrawn.', 'ألغته هند الزهراني، وسُحب قرار واحد كان بالانتظار.') },
    { id: 'run_9A12', at: ago(7), state: 'completed', trigger: 'event', channel: 'auton', why: bi('SAP invoice posted: INV-2288', 'ترحيل فاتورة في SAP: INV-2288'), by: 'svc', durationS: 71, cost: 0.29, version: '3.2', dupes: 2 },
    { id: 'run_9A08', at: ago(9), state: 'paused', trigger: 'request', channel: 'email', why: bi('Email from Yousef Alghamdi', 'بريد من يوسف الغامدي'), by: 'p_yousef', durationS: 120, cost: 0.4, version: '3.2', reason: bi('Paused by Sara Alotaibi', 'أوقفته سارة العتيبي مؤقتًا') },
    { id: 'run_9A05', at: ago(10), state: 'queued', trigger: 'agent', channel: 'api', why: bi('Handed over by Procure to pay', 'أحاله وكيل من الشراء إلى السداد'), by: 'svc', durationS: 0, cost: 0, version: '3.2', waitingOn: bi('3 runs ahead', '3 عمليات تشغيل قبله') },
    { id: 'run_99F0', at: ago(170.5), state: 'stopped', trigger: 'schedule', channel: 'auton', why: bi('Schedule, Sun to Thu 08:00 Riyadh', 'جدولة، من الأحد إلى الخميس 08:00 بتوقيت الرياض'), by: 'svc', durationS: 220, cost: 0.9, version: '3.1', reason: bi('Finished on 3.1, the version it started on', 'اكتمل على 3.1، الإصدار الذي بدأ عليه') },
  ];
}

const base = (id: string): BuildAgent => {
  const a = AGENTS.find((x) => x.id === id)!;
  return {
    id, name: a.name, description: a.purpose, type: 'task', orb: 0, teamId: a.teamId, tags: '', risk: a.risk,
    builderId: a.builderId, editors: [],
    owner: { ownerId: a.ownerId, state: 'accepted' }, reviewerId: null, deputyId: null,
    role: bi('', ''), goal: bi('', ''), instructions: bi('', ''), replyLang: 'match', tone: 'plain',
    never: bi('', ''), handoffs: [], inputs: [], clarify: 'unsure', output: 'text', starters: [], placeholder: bi('', ''),
    tasks: [], workflow: null,
    tools: [], skills: [], libraries: [], uploads: [], citations: true, noSource: 'say',
    modelMode: 'default', stepModels: {},
    memory: { on: false, scope: 'person', retentionDays: 90 }, memoryEntries: [],
    triggers: [{ id: 'tr_req', kind: 'request', on: true }], identity: { state: 'none' }, userProposals: [],
    guardrails: GUARDRAILS(), grounding: 70, relevance: 60,
    status: a.status === 'published' ? 'published' : a.status === 'paused' ? 'paused' : a.status === 'archived' ? 'archived' : a.status === 'testing' ? 'testing' : 'draft',
    liveVersion: a.status === 'draft' ? null : a.version, draftVersion: a.version, unpublished: false,
    savedAt: ago(30), editedBy: a.builderId,
    budgetMonth: 2000, testBudget: 100, spend30d: a.spend30d, runs7d: a.runs7d,
    evalMin: 80, evalRun: null, cases: [], dryRuns: [],
    approval: null, approvalHistory: [], versions: [], reviews: [],
    reach: 'team', shares: [], channels: [
      { id: 'auton', allowed: true, on: true, version: a.version, health: 'ok' },
      { id: 'teams', allowed: true, on: false, health: 'ok' },
      { id: 'slack', allowed: true, on: false, health: 'ok' },
      { id: 'email', allowed: true, on: false, health: 'disconnected' },
      { id: 'api', allowed: true, on: false, health: 'ok', needsApproval: true },
    ],
    runs: [], feedback: [], proposals: [], alerts: { failRate: 10, costPerRun: 5 }, usage: [], dependants: [], reviewBy: ahead(24 * 120),
  };
};

function invoice(): BuildAgent {
  const a = base('a_invoice');
  return {
    ...a, type: 'task', orb: 2, tags: 'payables, SAP, three-way match', suggestedType: 'task',
    reviewerId: 'p_hind', deputyId: 'p_yousef', editors: ['p_omar'],
    role: bi('Accounts payable matcher for Riyadh Finance', 'مطابِق الحسابات الدائنة في مالية الرياض'),
    goal: bi('Every supplier invoice matched to its order and receipt, and a payment batch ready for approval each Thursday', 'مطابقة كل فاتورة مورد بأمر الشراء والاستلام، وتجهيز دفعة سداد للاعتماد كل خميس'),
    instructions: bi(
      'Match each invoice to its purchase order and goods receipt.\nAllow a price difference of up to 2% per line; above that, hold the invoice and say which line.\nStop when the invoice number was paid before.\nPrepare one payment batch per week. Never release it.',
      'طابق كل فاتورة مع أمر الشراء وإشعار الاستلام.\nاسمح بفرق سعر حتى 2% لكل بند، وما زاد على ذلك علّق الفاتورة وحدّد البند.\nتوقف إذا سبق دفع رقم الفاتورة.\nجهّز دفعة سداد واحدة كل أسبوع، ولا تطلقها أبدًا.',
    ),
    replyLang: 'match', tone: 'formal',
    never: bi('Release a payment\nChange bank details of a supplier\nPay an invoice without a goods receipt', 'إطلاق أي دفعة\nتغيير البيانات البنكية للمورد\nدفع فاتورة دون إشعار استلام'),
    handoffs: [{ topic: bi('Supplier bank detail changes', 'تغيير البيانات البنكية للموردين'), teamId: 't_fin' }, { topic: bi('Contract disputes', 'نزاعات العقود'), teamId: 't_legal' }],
    inputs: [{ name: 'invoice_id', type: 'text', required: true }, { name: 'supplier', type: 'record', required: false }, { name: 'cost_centre', type: 'text', required: true, liveName: 'department' }],
    clarify: 'unsure', output: 'table',
    tasks: [
      { id: 'task_match', objective: bi('Match invoice to order and receipt', 'مطابقة الفاتورة بأمر الشراء والاستلام'), tools: ['t_inv_read', 't_po_read'], modelId: 'm_sonnet' },
      { id: 'task_batch', objective: bi('Prepare the weekly payment batch', 'تجهيز دفعة السداد الأسبوعية'), tools: ['t_pay_prep', 't_mail'], modelId: 'm_haiku4' },
    ],
    tools: [
      { toolId: 't_inv_read', ops: ['get', 'list'], fixed: '', level: 'log', retries: 2, timeoutS: 30, ratePerMin: 60, costLimitRun: 0.5 },
      { toolId: 't_po_read', ops: ['get', 'search'], fixed: '', level: 'log', retries: 2, timeoutS: 30, ratePerMin: 60, costLimitRun: 0.5 },
      { toolId: 't_pay_prep', ops: ['draft', 'add'], fixed: 'Company code 1000', level: 'approve', retries: 0, timeoutS: 60, ratePerMin: 10, costLimitRun: 1 },
      { toolId: 't_mail', ops: ['internal'], fixed: '@riyadhfinance.sa only', level: 'notify', retries: 1, timeoutS: 20, ratePerMin: 20, costLimitRun: 0.2 },
    ],
    skills: [{ skillId: 'sk_vat', version: '1.2' }, { skillId: 'sk_iban', version: '2.0' }],
    libraries: ['l_ap_policy', 'l_contracts', 'l_treasury'],
    uploads: [
      { id: 'u1', name: 'Tolerance table 2026.xlsx', ownerId: 'p_lama', sizeMb: 0.4, expiresAt: ahead(5 * 24), status: 'ready' },
      { id: 'u2', name: 'Supplier list scan.pdf', ownerId: 'p_lama', sizeMb: 18.2, expiresAt: ahead(60 * 24), status: 'failed', error: bi('Scanned pages with no text. Upload a searchable PDF.', 'صفحات ممسوحة بلا نص. ارفع ملف PDF قابلًا للبحث.') },
      { id: 'u3', name: 'Payment calendar Q1.pdf', ownerId: 'p_sara', sizeMb: 1.1, expiresAt: ahead(80 * 24), status: 'ready' },
    ],
    modelMode: 'per_step', stepModels: { task_match: 'm_sonnet', task_batch: 'm_haiku4' },
    memory: { on: true, scope: 'agent', retentionDays: 180, policyNote: bi('Admin shortened memory to 90 days for finance agents from 1 Jan. 214 entries older than 90 days will be deleted that day.', 'قصّر المسؤول مدة الذاكرة لوكلاء المالية إلى 90 يومًا اعتبارًا من 1 يناير، وستُحذف 214 مدخلة أقدم من 90 يومًا في ذلك اليوم.') },
    memoryEntries: [
      { id: 'me1', text: bi('Al Noor Trading sends credit notes a week after the invoice', 'ترسل مؤسسة النور التجارية الإشعارات الدائنة بعد الفاتورة بأسبوع'), about: bi('Al Noor Trading', 'مؤسسة النور التجارية'), runId: 'run_98C2', at: ago(200), scope: 'agent' },
      { id: 'me2', text: bi('Cost centre 4410 is closed; use 4420', 'مركز التكلفة 4410 مغلق، ويُستخدم 4420'), about: bi('Cost centres', 'مراكز التكلفة'), runId: 'run_98A0', at: ago(400), scope: 'agent' },
      { id: 'me3', text: bi('Al Rabie invoices include delivery as a separate line', 'تتضمن فواتير شركة الربيع التوصيل بندًا مستقلًا'), about: bi('Al Rabie', 'شركة الربيع'), runId: 'run_9711', at: ago(900), scope: 'agent' },
    ],
    triggers: [
      { id: 'tr_req', kind: 'request', on: true },
      { id: 'tr_sched', kind: 'schedule', on: true, schedule: { freq: 'weekly', days: ['sun', 'mon', 'tue', 'wed', 'thu'], times: ['08:00', '14:00'], tz: 'Asia/Riyadh' } },
      { id: 'tr_event', kind: 'event', on: true, event: { system: 'SAP S/4HANA', event: 'Invoice posted', condition: 'amount > 0 and company_code = 1000', tested: 'match' }, maxPerHour: 120 },
      { id: 'tr_chan', kind: 'channel', on: true, channel: 'teams' },
      { id: 'tr_agent', kind: 'agent', on: true, fromAgent: 'a_p2p', silentSince: undefined },
    ],
    identity: { state: 'ending', name: 'svc-ap-matcher', endsAt: ahead(12 * 24), approverId: 'p_noura' },
    userProposals: [{ id: 'up1', by: 'p_faisal', at: ago(20), text: bi('Do not start on credit notes under SAR 500', 'لا تبدأ على الإشعارات الدائنة الأقل من 500 ريال'), state: 'open' }],
    guardrails: GUARDRAILS().map((g) => (g.id === 'g_topics' ? { ...g, level: 'medium', min: 'medium', raisedAt: ago(26) } : g)),
    status: 'published', liveVersion: '3.2', draftVersion: '3.3', unpublished: true, savedAt: ago(0.3), editedBy: 'p_lama',
    budgetMonth: 25000, testBudget: 150,
    evalMin: 80,
    evalRun: { at: ago(30), passRate: 86, done: 120, total: 120, failed: 17, cost: 38.4, state: 'done', outOfDate: bi('Instructions changed after this run', 'تغيّرت التعليمات بعد هذا التشغيل') },
    cases: cases(),
    dryRuns: [
      { id: 'dr_2', at: ago(3), input: bi('INV-2304 from Al Rabie Co.', 'الفاتورة INV-2304 من شركة الربيع'), result: 'failed', cost: 0.22, durationS: 21,
        simulated: [], skipped: [], error: bi('Read documents: SharePoint credential expired. Ask Omar Alqahtani to reconnect.', 'قراءة المستندات: انتهت بيانات اعتماد SharePoint. اطلب من عمر القحطاني إعادة الربط.') },
      { id: 'dr_1', at: ago(5), input: bi('Last week\'s 40 invoices for Al Noor Trading', 'فواتير الأسبوع الماضي الأربعون لمؤسسة النور التجارية'), result: 'passed', cost: 3.1, durationS: 184,
        simulated: [bi('Simulated: payment batch PB-0412 not created', 'محاكاة: لم تُنشأ دفعة السداد PB-0412'), bi('Simulated: email to Sara Alotaibi not sent', 'محاكاة: لم يُرسل البريد إلى سارة العتيبي')],
        skipped: [bi('Skipped: cannot simulate VAT validation at ZATCA. Would have sent 40 invoices.', 'تُخطي: لا يمكن محاكاة التحقق لدى هيئة الزكاة. كان سيُرسل 40 فاتورة.')] },
    ],
    approval: null,
    approvalHistory: [
      { id: 'apr_311', draftVersion: '3.2', state: 'approved', approverId: 'p_noura', since: ago(190), escalatesAt: ago(142), reach: 'org' },
      { id: 'apr_302', draftVersion: '3.2', state: 'declined', approverId: 'p_noura', since: ago(220), escalatesAt: ago(172), reach: 'org', reason: bi('The eval set has no Arabic cases. Add some and send again.', 'لا توجد حالات عربية في مجموعة الاختبار. أضفها وأعد الإرسال.') },
    ],
    versions: versionsInvoice(),
    reviews: [{
      id: 'rd_1', title: bi('Hold invoices with a missing VAT number', 'تعليق الفواتير بلا رقم ضريبي'), by: 'p_omar', at: ago(20),
      comments: [
        { by: 'p_omar', at: ago(20), text: bi('ZATCA rejects these anyway. Better to hold them here.', 'ترفضها هيئة الزكاة على أي حال، والأفضل تعليقها هنا.') },
        { by: 'p_hind', at: ago(6), text: bi('Agree. Please name the line in the hold note.', 'أوافق، ويُرجى ذكر البند في ملاحظة التعليق.') },
      ],
      changes: { instructions: 'Match each invoice to its purchase order and goods receipt.\nHold invoices without a supplier VAT number.\nStop when the invoice number was paid before.' },
      conflicts: [{ key: 'instructions', label: bi('Instructions', 'التعليمات'), main: bi('Allow a price difference of up to 2% per line.', 'يُسمح بفرق سعر حتى 2% في كل بند.'), review: bi('Allow a price difference of up to 1% per line.', 'يُسمح بفرق سعر حتى 1% في كل بند.') }],
    }],
    reach: 'org',
    shares: [
      { id: 'g_fin_ap', kind: 'group', role: 'user', at: ago(900), runsInProgress: 2 },
      { id: 'g_fin_approvers', kind: 'group', role: 'user', at: ago(900), runsInProgress: 0 },
      { id: 'p_omar', kind: 'person', role: 'editor', at: ago(1200), runsInProgress: 0 },
      { id: 'p_hind', kind: 'person', role: 'user', at: ago(300), runsInProgress: 1 },
    ],
    channels: [
      { id: 'auton', allowed: true, on: true, version: '3.2', health: 'ok' },
      { id: 'teams', allowed: true, on: true, version: '3.2', health: 'ok', rollout: { version: '3.2', groupId: 'g_fin_ap', people: 2, of: 5 } },
      { id: 'slack', allowed: true, on: true, version: '3.1', health: 'failing' },
      { id: 'email', allowed: true, on: false, health: 'disconnected' },
      { id: 'api', allowed: true, on: true, version: '3.2', health: 'ok', needsApproval: true },
    ],
    runs: runs(a.name),
    feedback: [
      { id: 'fb1', kind: 'correction', by: 'p_sara', at: ago(18), runId: 'run_9A12', text: bi('Changed the batch date from Wednesday to Thursday: Wednesday is a bank holiday', 'غيّرت تاريخ الدفعة من الأربعاء إلى الخميس لأن الأربعاء عطلة بنكية') },
      { id: 'fb2', kind: 'declined', by: 'p_yousef', at: ago(40), runId: 'run_99D1', text: bi('Declined: supplier is on the sanctions watch list', 'رُفض: المورد على قائمة مراقبة العقوبات') },
      { id: 'fb3', kind: 'correction', by: 'p_hind', at: ago(70), runId: 'run_99A2', text: bi('Cost centre should be 4420, not 4410', 'مركز التكلفة الصحيح 4420 وليس 4410'), added: true },
    ],
    proposals: [
      { id: 'pr1', kind: 'memory', from: 'run_9A3B', at: ago(10), expiresAt: ahead(62), state: 'open', text: bi('Remember: Al Noor Trading invoices list delivery as a separate line', 'تذكّر: تذكر فواتير مؤسسة النور التجارية التوصيل بندًا مستقلًا') },
      { id: 'pr2', kind: 'skill', from: 'run_9A12', at: ago(30), expiresAt: ahead(18), state: 'open', text: bi('New skill: net credit notes against their invoice before batching', 'مهارة جديدة: خصم الإشعارات الدائنة من فواتيرها قبل تجهيز الدفعة') },
      { id: 'pr3', kind: 'memory', from: 'run_98F0', at: ago(200), expiresAt: ago(32), state: 'expired', text: bi('Remember: Al Rabie prefers email over Teams', 'تذكّر: تفضل شركة الربيع البريد على Teams') },
    ],
    usage: [
      { personId: 'p_faisal', runs: 142, accepted: 131 }, { personId: 'p_sara', runs: 88, accepted: 80 }, { personId: 'p_hind', runs: 41, accepted: 33 }, { personId: 'p_yousef', runs: 19, accepted: 14 },
    ],
    dependants: [
      { id: 'a_p2p', kind: 'workflow', name: bi('Procure to pay', 'من الشراء إلى السداد'), href: '/build/workflows/a_p2p' },
      { id: 'a_close', kind: 'agent', name: bi('Month-end close', 'إقفال نهاية الشهر'), href: '/build/agents/a_close' },
      { id: 'ch_teams', kind: 'channel', name: bi('Teams, Accounts payable', 'Teams، الحسابات الدائنة') },
      { id: 'tr_sched', kind: 'schedule', name: bi('Sun to Thu 08:00 and 14:00 Riyadh', 'الأحد إلى الخميس 08:00 و14:00 بتوقيت الرياض') },
    ],
    reviewBy: ahead(24 * 9),
  };
}

function vendor(): BuildAgent {
  const a = base('a_vendor');
  return {
    ...a, type: 'workflow', orb: 5, builderId: 'p_lama', tags: 'vendors, onboarding', workflow: 'vendor', suggestedType: 'workflow',
    reviewerId: 'p_hind', deputyId: 'p_sara', reviewerLeft: false,
    role: bi('Vendor onboarding assistant', 'مساعد تسجيل الموردين'), goal: bi('A complete, checked vendor record ready for approval', 'سجل مورد مكتمل ومُتحقق منه وجاهز للاعتماد'),
    instructions: bi('Check the commercial registration, VAT certificate and IBAN letter.\nPrepare the vendor record. Never add bank details without the IBAN letter.', 'تحقق من السجل التجاري وشهادة ضريبة القيمة المضافة وخطاب الآيبان.\nجهّز سجل المورد، ولا تُضف بيانات بنكية دون خطاب الآيبان.'),
    tools: [
      { toolId: 't_docs', ops: ['read'], fixed: 'Vendor intake folder', level: 'log', retries: 2, timeoutS: 30, ratePerMin: 30, costLimitRun: 0.3 },
      { toolId: 't_vendor', ops: ['create', 'bank'], fixed: '', level: 'approve', retries: 0, timeoutS: 60, ratePerMin: 10, costLimitRun: 0.5 },
    ],
    skills: [{ skillId: 'sk_iban', version: '2.0' }],
    libraries: ['l_vendor_master'],
    status: 'testing', liveVersion: null, draftVersion: '0.4', savedAt: ago(1), editedBy: 'p_lama',
    evalRun: { at: ago(26), passRate: 64, done: 46, total: 120, failed: 9, cost: 14.2, state: 'stopped', stopReason: bi('Stopped at the test budget of SAR 15.00', 'توقف عند ميزانية الاختبار 15.00 ريال') },
    cases: cases().slice(0, 3),
    approval: { id: 'apr_vendor_2', draftVersion: '0.4', state: 'pending', approverId: 'p_noura', since: ago(7), escalatesAt: ahead(41), reach: 'team', note: bi('First release for Finance only', 'الإصدار الأول للمالية فقط') },
    approvalHistory: [{ id: 'apr_vendor_1', draftVersion: '0.3', state: 'declined', approverId: 'p_noura', since: ago(80), escalatesAt: ago(32), reach: 'team', reason: bi('Add bank details needs approval by Treasury, not Finance approvals.', 'إضافة البيانات البنكية تحتاج اعتماد الخزينة، لا موافقات المالية.') }],
    versions: [],
    remote: { by: 'p_omar', at: ago(0.2), field: 'instructions', theirs: 'Check the commercial registration, VAT certificate, IBAN letter and national address.\nPrepare the vendor record. Never add bank details without the IBAN letter.' },
    reviewBy: null,
  };
}

function contract(): BuildAgent {
  const a = base('a_contract');
  return {
    ...a, type: 'assistant', orb: 7, tags: 'contracts, legal',
    owner: { ownerId: 'p_mansour', state: 'left', proposedAt: ago(120), reason: bi('Mansour Alharthi left the organisation', 'غادر منصور الحارثي المنظمة') },
    reviewerId: null, deputyId: null,
    role: bi('Contract reviewer for Legal', 'مراجع العقود في الشؤون القانونية'),
    goal: bi('Point out where a supplier contract departs from the legal playbook', 'تحديد مواضع اختلاف عقد المورد عن دليل الشؤون القانونية'),
    instructions: bi('Compare the contract with the playbook clause by clause.\nQuote the clause and the playbook rule for every difference.', 'قارن العقد بالدليل بندًا بندًا.\nاقتبس البند وقاعدة الدليل لكل اختلاف.'),
    starters: [bi('Review this supplier contract', 'راجع عقد المورد هذا'), bi('Which clauses differ from the playbook?', 'ما البنود المختلفة عن الدليل؟')],
    placeholder: bi('Attach a contract or ask about a clause', 'أرفق عقدًا أو اسأل عن بند'),
    output: 'template',
    libraries: ['l_playbook', 'l_contracts'],
    tools: [{ toolId: 't_docs', ops: ['read', 'search'], fixed: '', level: 'log', retries: 2, timeoutS: 30, ratePerMin: 30, costLimitRun: 0.3 }],
    status: 'draft', liveVersion: null, draftVersion: '0.1', savedAt: ago(26), editedBy: 'p_omar', reach: 'me',
    channels: base('a_contract').channels.map((c) => ({ ...c, on: false, version: undefined })),
    reviewBy: null,
  };
}

function close(): BuildAgent {
  const a = base('a_close');
  return {
    ...a, orb: 3, reviewerId: 'p_sara', deputyId: 'p_yousef', reviewerLeft: false,
    instructions: bi('Prepare accruals and bank reconciliations for the controller by working day 3.', 'جهّز الاستحقاقات والتسويات البنكية للمراقبة المالية بحلول يوم العمل الثالث.'),
    tools: [{ toolId: 't_po_read', ops: ['search'], fixed: '', level: 'log', retries: 2, timeoutS: 30, ratePerMin: 30, costLimitRun: 0.3 }],
    libraries: ['l_ap_policy'], unpublished: true, draftVersion: '2.1',
    evalRun: { at: ago(50), passRate: 91, done: 60, total: 60, failed: 5, cost: 12, state: 'done' },
    approval: { id: 'apr_close', draftVersion: '2.1', state: 'declined', approverId: 'p_noura', since: ago(30), escalatesAt: ago(0), reach: 'team', reason: bi('The eval set has no Arabic cases. Add some and send again.', 'لا توجد حالات عربية في مجموعة الاختبار. أضفها وأعد الإرسال.') },
    reviewBy: ahead(24 * 3),
  };
}

function expense(): BuildAgent {
  const a = base('a_expense');
  return { ...a, type: 'assistant', orb: 4, reviewerId: 'p_sara', deputyId: 'p_yousef', reviewerLeft: true, libraries: ['l_ap_policy'], evalRun: { at: ago(300), passRate: 93, done: 40, total: 40, failed: 3, cost: 6, state: 'done' } };
}

function access(): BuildAgent {
  const a = base('a_access');
  return { ...a, orb: 6, reviewerId: 'p_noura', deputyId: 'p_bader', libraries: ['l_vendor_master'], evalRun: { at: ago(400), passRate: 84, done: 30, total: 30, failed: 5, cost: 4, state: 'done' } };
}

function archived(): BuildAgent {
  const a = base('a_close');
  return {
    ...a, id: 'a_po_chase', name: bi('PO follow-up', 'متابعة أوامر الشراء'), description: bi('Reminded buyers about open purchase orders', 'كان يذكّر المشترين بأوامر الشراء المفتوحة'), orb: 9,
    builderId: 'p_lama', owner: { ownerId: 'p_lama', state: 'accepted' }, status: 'archived', liveVersion: '1.3', draftVersion: '1.3', archivedAt: ago(24 * 40),
    tools: [{ toolId: 't_mail', ops: ['internal'], fixed: '', level: 'notify', retries: 1, timeoutS: 20, ratePerMin: 20, costLimitRun: 0.2 }, { toolId: 't_ticket', ops: ['create'], fixed: '', level: 'log', retries: 1, timeoutS: 20, ratePerMin: 10, costLimitRun: 0.2 }],
    libraries: ['l_treasury'], runs7d: 0, spend30d: 0, reviewBy: null, dependants: [],
  };
}

export const BUILD: BuildAgent[] = [
  invoice(), vendor(), contract(), close(), expense(), access(), archived(),
  ...AGENTS.filter((x) => !['a_invoice', 'a_vendor', 'a_contract', 'a_close', 'a_expense', 'a_access'].includes(x.id)).map((x) => base(x.id)),
];

export const TEST_PACKET_RUN = 'run_dry_0412';
