import type {
  Budget, Connection, CostRow, Dependency, ExportJob, GatewayCall, Incident, Integrity, LedgerRow, LegalHold, LibDoc, Library,
  LoopStop, Model, ModelChange, ModelSpend, OrgStop, PublishReject, RetentionClass, Route, RunLimit, Signal, StoppedAgent, Tool,
} from './types';

const H = 3600e3;
export const ago = (h: number) => new Date(Date.now() - h * H).toISOString();
export const ahead = (h: number) => new Date(Date.now() + h * H).toISOString();

// ---------- A5 connections ----------
export const CONNECTIONS: Connection[] = [
  { id: 'c_sap', name: 'SAP S/4HANA', system: { en: 'ERP', ar: 'تخطيط الموارد' }, ownerId: 'p_omar', health: 'healthy', lastSync: ago(0.15), freshnessMin: 30,
    perm: { status: 'in_sync', lastOk: ago(0.2) }, holdAfterMin: 60, credential: { kind: 'oauth', expiresAt: ahead(24 * 52), rotatedAt: ago(24 * 38) },
    scopesUsed: ['invoices.read', 'po.read', 'payments.prepare'], scopesGranted: ['invoices.read', 'po.read', 'payments.prepare', 'vendors.write'],
    agentIds: ['a_invoice', 'a_close', 'a_vendor', 'a_expense', 'a_access', 'a_p2p'], errors: [], calls24h: 18420 },
  { id: 'c_sf', name: 'Salesforce', system: { en: 'CRM', ar: 'إدارة العملاء' }, ownerId: 'p_omar', health: 'healthy', lastSync: ago(0.4), freshnessMin: 60,
    perm: { status: 'in_sync', lastOk: ago(0.4) }, holdAfterMin: 60, credential: { kind: 'oauth', expiresAt: ahead(24 * 5), rotatedAt: ago(24 * 85) },
    scopesUsed: ['accounts.read'], scopesGranted: ['accounts.read', 'contacts.read', 'opportunities.write'],
    agentIds: ['a_access'], errors: [], calls24h: 640 },
  { id: 'c_sn', name: 'ServiceNow', system: { en: 'IT service', ar: 'خدمات تقنية المعلومات' }, ownerId: 'p_bader', health: 'degraded', lastSync: ago(1.6), freshnessMin: 15,
    perm: { status: 'failing', lastOk: ago(0.9), failingSince: ago(0.7) }, holdAfterMin: 60, credential: { kind: 'key', expiresAt: ahead(24 * 120), rotatedAt: ago(24 * 20) },
    scopesUsed: ['incident.read', 'incident.write', 'kb.read'], scopesGranted: ['incident.read', 'incident.write', 'kb.read'],
    agentIds: ['a_tickets'], errors: [
      { at: ago(0.3), message: { en: 'ACL export timed out after 120 s', ar: 'انتهت مهلة تصدير صلاحيات الوصول بعد 120 ثانية' } },
      { at: ago(0.7), message: { en: 'Rate limited by ServiceNow (429)', ar: 'قيّدت ServiceNow عدد الطلبات (429)' } },
    ], calls24h: 9310 },
  { id: 'c_wd', name: 'Workday', system: { en: 'HR', ar: 'الموارد البشرية' }, ownerId: 'p_reem', health: 'behind', lastSync: ago(7), freshnessMin: 240,
    perm: { status: 'in_sync', lastOk: ago(7) }, holdAfterMin: 120, credential: { kind: 'certificate', expiresAt: ahead(24 * 210), rotatedAt: ago(24 * 150) },
    scopesUsed: ['workers.read', 'leave.read'], scopesGranted: ['workers.read', 'leave.read', 'payroll.read'],
    agentIds: ['a_leave', 'a_payroll'], errors: [{ at: ago(3), message: { en: 'Report Leave_Balances returned no rows', ar: 'لم يُرجع تقرير أرصدة الإجازات أي صفوف' } }], calls24h: 1220 },
  { id: 'c_sp', name: 'SharePoint', system: { en: 'Documents', ar: 'المستندات' }, ownerId: 'p_omar', health: 'healthy', lastSync: ago(0.5), freshnessMin: 60,
    perm: { status: 'in_sync', lastOk: ago(0.5) }, holdAfterMin: 60, credential: { kind: 'oauth', expiresAt: ahead(24 * 80), rotatedAt: ago(24 * 10) },
    scopesUsed: ['sites.read'], scopesGranted: ['sites.read'], agentIds: ['a_vendor', 'a_contract'], errors: [], calls24h: 2870 },
  { id: 'c_bank', name: 'Bank API (SNB)', system: { en: 'Payments', ar: 'المدفوعات' }, ownerId: 'p_sara', health: 'healthy', lastSync: ago(0.05), freshnessMin: 10,
    perm: { status: 'in_sync', lastOk: ago(0.05) }, holdAfterMin: 15, credential: { kind: 'certificate', expiresAt: ahead(24 * 12), rotatedAt: ago(24 * 353) },
    scopesUsed: ['payments.prepare', 'balances.read'], scopesGranted: ['payments.prepare', 'balances.read'], agentIds: ['a_invoice', 'a_p2p'], errors: [], calls24h: 412 },
  { id: 'c_teams', name: 'Microsoft Teams', system: { en: 'Channel', ar: 'قناة' }, ownerId: 'p_omar', health: 'healthy', lastSync: ago(0.02), freshnessMin: 5,
    perm: { status: 'in_sync', lastOk: ago(0.02) }, holdAfterMin: 30, credential: { kind: 'oauth', expiresAt: ahead(24 * 300), rotatedAt: ago(24 * 60) },
    scopesUsed: ['chat.send', 'cards.send'], scopesGranted: ['chat.send', 'cards.send'], agentIds: ['a_tickets', 'a_leave'], errors: [], calls24h: 5120 },
  { id: 'c_mail', name: 'Exchange email', system: { en: 'Channel', ar: 'قناة' }, ownerId: 'p_omar', health: 'disconnected', lastSync: ago(31), freshnessMin: 5,
    perm: { status: 'stopped', lastOk: ago(31), failingSince: ago(31) }, holdAfterMin: 30, credential: { kind: 'oauth', expiresAt: ago(31), rotatedAt: ago(24 * 365) },
    scopesUsed: [], scopesGranted: ['mail.send'], agentIds: [], errors: [{ at: ago(31), message: { en: 'Consent expired. Reconnect to send decision emails.', ar: 'انتهت الموافقة. أعد الربط لإرسال رسائل القرارات.' } }], calls24h: 0 },
];

export const LIBRARIES: Library[] = [
  { id: 'l_policies', name: { en: 'Finance policies', ar: 'سياسات المالية' }, connectionId: 'c_sp', ownerId: 'p_hind', freshnessH: 24, lastSync: ago(2), docs: 342, failedDocs: 0, state: 'synced', permMirrored: true, agentIds: ['a_expense', 'a_close'] },
  { id: 'l_contracts', name: { en: 'Supplier contracts', ar: 'عقود الموردين' }, connectionId: 'c_sp', ownerId: 'p_mansour', freshnessH: 24, lastSync: ago(1), docs: 1284, failedDocs: 6, state: 'synced', permMirrored: true, agentIds: ['a_contract', 'a_vendor'] },
  { id: 'l_kb', name: { en: 'Service desk knowledge', ar: 'معرفة مكتب الخدمة' }, connectionId: 'c_sn', ownerId: 'p_maha', freshnessH: 4, lastSync: ago(1.6), docs: 2210, failedDocs: 0, state: 'perm_failed', permMirrored: false, agentIds: ['a_tickets'] },
  { id: 'l_hr', name: { en: 'HR handbook', ar: 'دليل الموارد البشرية' }, connectionId: 'c_wd', ownerId: null, freshnessH: null, lastSync: ago(30), docs: 118, failedDocs: 0, state: 'behind', permMirrored: true, agentIds: ['a_leave'] },
  { id: 'l_vendor', name: { en: 'Vendor master files', ar: 'ملفات الموردين الرئيسية' }, connectionId: 'c_sap', ownerId: 'p_yousef', freshnessH: 12, lastSync: ago(0.1), docs: 5630, failedDocs: 0, state: 'syncing', permMirrored: true, agentIds: ['a_vendor', 'a_invoice'] },
  { id: 'l_tax', name: { en: 'Tax circulars', ar: 'تعاميم الزكاة والضريبة' }, connectionId: 'c_sp', ownerId: 'p_hind', freshnessH: 168, lastSync: ago(50), docs: 64, failedDocs: 64, state: 'failed', permMirrored: true, agentIds: ['a_ext_tax'] },
];

export const DOCS: LibDoc[] = [
  { id: 'd_1', libraryId: 'l_contracts', title: { en: 'Al Noor Trading master agreement 2025', ar: 'الاتفاقية الإطارية مع النور للتجارة 2025' }, path: '/Contracts/Active/AlNoor-MSA-2025.pdf', updated: ago(24 * 40), state: 'available', runs: 48, decisions: 12 },
  { id: 'd_2', libraryId: 'l_contracts', title: { en: 'Gulf Logistics rate card, draft', ar: 'جدول أسعار الخليج للخدمات اللوجستية، مسودة' }, path: '/Contracts/Drafts/GulfLogistics-rates-v3.xlsx', updated: ago(26), state: 'quarantined', runs: 9, decisions: 3, quarantinedBy: 'p_noura', quarantinedAt: ago(5), reason: { en: 'Draft rates cited as signed terms', ar: 'استُشهد بأسعار مسودة على أنها شروط موقّعة' } },
  { id: 'd_3', libraryId: 'l_contracts', title: { en: 'Riyadh Facilities services contract', ar: 'عقد خدمات مرافق الرياض' }, path: '/Contracts/Active/RF-Facilities-2026.pdf', updated: ago(24 * 9), state: 'available', runs: 21, decisions: 6 },
  { id: 'd_4', libraryId: 'l_contracts', title: { en: 'Scanned addendum, unreadable', ar: 'ملحق ممسوح ضوئيًا غير مقروء' }, path: '/Contracts/Active/addendum-0412.tif', updated: ago(24 * 3), state: 'failed', runs: 0, decisions: 0 },
  { id: 'd_5', libraryId: 'l_policies', title: { en: 'Travel and expense policy v7', ar: 'سياسة السفر والمصروفات الإصدار 7' }, path: '/Policies/TE-policy-v7.docx', updated: ago(24 * 60), state: 'available', runs: 812, decisions: 140 },
  { id: 'd_6', libraryId: 'l_policies', title: { en: 'Delegation of authority matrix', ar: 'مصفوفة تفويض الصلاحيات' }, path: '/Policies/DoA-2026.xlsx', updated: ago(24 * 14), state: 'available', runs: 230, decisions: 61 },
  { id: 'd_7', libraryId: 'l_kb', title: { en: 'VPN reset procedure', ar: 'إجراء إعادة ضبط الشبكة الافتراضية' }, path: 'KB0010231', updated: ago(24 * 2), state: 'available', runs: 140, decisions: 0 },
  { id: 'd_8', libraryId: 'l_kb', title: { en: 'Laptop replacement policy', ar: 'سياسة استبدال الحواسيب المحمولة' }, path: 'KB0010877', updated: ago(24 * 30), state: 'available', runs: 66, decisions: 4 },
  { id: 'd_9', libraryId: 'l_hr', title: { en: 'Annual leave rules 2026', ar: 'قواعد الإجازة السنوية 2026' }, path: 'HR/Leave/annual-2026', updated: ago(24 * 90), state: 'available', runs: 410, decisions: 96 },
  { id: 'd_10', libraryId: 'l_tax', title: { en: 'ZATCA circular 1447/12', ar: 'تعميم هيئة الزكاة 1447/12' }, path: '/Tax/ZATCA-1447-12.pdf', updated: ago(24 * 20), state: 'failed', runs: 0, decisions: 0 },
  { id: 'd_11', libraryId: 'l_vendor', title: { en: 'Vendor 100482 bank letter', ar: 'خطاب البنك للمورد 100482' }, path: 'VENDOR/100482/bank-letter.pdf', updated: ago(24 * 6), state: 'available', runs: 12, decisions: 4 },
];

// ---------- A6 tools and models ----------
export const TOOLS: Tool[] = [
  { id: 'tl_sap_inv', name: 'sap.invoices', server: 'sap-mcp', purpose: { en: 'Read invoices and purchase orders', ar: 'قراءة الفواتير وأوامر الشراء' }, ownerId: 'p_omar', pinned: '2.4.1', latest: '2.4.1', access: 'read', state: 'approved', health: 'ok', agentIds: ['a_invoice', 'a_close', 'a_p2p'], calls7d: 48210 },
  { id: 'tl_sap_pay', name: 'sap.payments.prepare', server: 'sap-mcp', purpose: { en: 'Prepare payment batches for approval', ar: 'تجهيز دفعات السداد للاعتماد' }, ownerId: 'p_sara', pinned: '2.4.1', latest: '2.5.0', access: 'write', state: 'approved', health: 'ok', agentIds: ['a_invoice', 'a_p2p'], calls7d: 1840 },
  { id: 'tl_sn', name: 'servicenow.incidents', server: 'servicenow-mcp', purpose: { en: 'Read, route and update tickets', ar: 'قراءة التذاكر وتوجيهها وتحديثها' }, ownerId: 'p_bader', pinned: '1.9.0', latest: '1.9.0', access: 'write', state: 'approved', health: 'failing', agentIds: ['a_tickets'], calls7d: 30120 },
  { id: 'tl_wd', name: 'workday.leave', server: 'workday-mcp', purpose: { en: 'Read leave balances', ar: 'قراءة أرصدة الإجازات' }, ownerId: 'p_reem', pinned: '0.8.2', latest: '0.8.2', access: 'read', state: 'approved', health: 'ok', agentIds: ['a_leave'], calls7d: 2240 },
  { id: 'tl_sp', name: 'sharepoint.search', server: 'm365-mcp', purpose: { en: 'Search documents the person can open', ar: 'البحث في المستندات التي يحق للشخص فتحها' }, ownerId: 'p_omar', pinned: '3.1.0', latest: '3.2.0', access: 'read', state: 'approved', health: 'ok', agentIds: ['a_vendor', 'a_contract'], calls7d: 6100 },
  { id: 'tl_zatca', name: 'zatca.einvoice.validate', server: 'zatca-mcp', purpose: { en: 'Validate e-invoices with the authority', ar: 'التحقق من الفواتير الإلكترونية لدى الهيئة' }, ownerId: null, pinned: null, latest: '1.0.3', access: 'read', state: 'pending', health: 'ok', agentIds: [], calls7d: 0 },
  { id: 'tl_web', name: 'web.fetch', server: 'auton-core', purpose: { en: 'Fetch public web pages', ar: 'جلب صفحات الويب العامة' }, ownerId: 'p_noura', pinned: '1.2.0', latest: '1.2.0', access: 'read', state: 'blocked', health: 'ok', agentIds: [], calls7d: 0 },
  { id: 'tl_sheets', name: 'excel.write', server: 'm365-mcp', purpose: { en: 'Write to workbooks in OneDrive', ar: 'الكتابة في المصنفات على OneDrive' }, ownerId: null, pinned: null, latest: '3.2.0', access: 'write', state: 'pending', health: 'ok', agentIds: [], calls7d: 0 },
];

export const MODELS: Model[] = [
  { id: 'm_claude_ksa', name: 'Claude Opus 5', provider: 'Anthropic via AWS', region: 'me-central-1', regionName: { en: 'Riyadh', ar: 'الرياض' }, residency: 'in_country', allowed: true, builderDefault: true, onlyRouteFor: [], costIn: 0.056, costOut: 0.28, health: 'ok', agentIds: ['a_invoice', 'a_close', 'a_p2p', 'a_contract'], runs7d: 920 },
  { id: 'm_sonnet_ksa', name: 'Claude Sonnet 5', provider: 'Anthropic via AWS', region: 'me-central-1', regionName: { en: 'Riyadh', ar: 'الرياض' }, residency: 'in_country', allowed: true, builderDefault: false, onlyRouteFor: [], costIn: 0.011, costOut: 0.056, health: 'ok', agentIds: ['a_tickets', 'a_leave', 'a_expense', 'a_vendor'], runs7d: 2610 },
  { id: 'm_gpt_ksa', name: 'GPT-5.2', provider: 'Azure OpenAI', region: 'ksa-central', regionName: { en: 'Riyadh', ar: 'الرياض' }, residency: 'in_country', allowed: true, builderDefault: false, onlyRouteFor: [], costIn: 0.009, costOut: 0.038, health: 'degraded', agentIds: ['a_tickets', 'a_access'], runs7d: 340 },
  { id: 'm_allam', name: 'ALLaM 2', provider: 'HUMAIN', region: 'me-central-2', regionName: { en: 'Dammam', ar: 'الدمام' }, residency: 'in_country', allowed: true, builderDefault: false, onlyRouteFor: ['r_ar_long'], costIn: 0.004, costOut: 0.012, health: 'ok', agentIds: ['a_payroll'], runs7d: 64 },
  { id: 'm_gemini_doha', name: 'Gemini 3 Pro', provider: 'Google Cloud', region: 'me-central-2', regionName: { en: 'Doha', ar: 'الدوحة' }, residency: 'gcc', allowed: false, builderDefault: false, onlyRouteFor: [], costIn: 0.012, costOut: 0.05, health: 'ok', agentIds: [], runs7d: 0 },
  { id: 'm_gpt_eu', name: 'GPT-5.2', provider: 'Azure OpenAI', region: 'swedencentral', regionName: { en: 'Sweden', ar: 'السويد' }, residency: 'outside', allowed: false, builderDefault: false, onlyRouteFor: [], costIn: 0.008, costOut: 0.034, health: 'ok', agentIds: [], runs7d: 0 },
];

export const MODEL_CHANGES: ModelChange[] = [
  { id: 'mc_1', modelId: 'm_sonnet_ksa', change: { en: 'Provider moves Sonnet 5 to the 2026-12 snapshot', ar: 'ينقل المزوّد Sonnet 5 إلى إصدار ديسمبر 2026' }, at: ahead(24 * 6), tests: { passed: 182, failed: 4, total: 186 }, agents: 4, state: 'scheduled' },
  { id: 'mc_2', modelId: 'm_gpt_ksa', change: { en: 'GPT-5.2 deprecated, replaced by GPT-5.3', ar: 'إيقاف GPT-5.2 واستبداله بـ GPT-5.3' }, at: ahead(24 * 21), tests: { passed: 60, failed: 19, total: 120 }, agents: 2, state: 'testing' },
  { id: 'mc_3', modelId: 'm_claude_ksa', change: { en: 'Output price drops 12%', ar: 'انخفاض سعر المخرجات 12%' }, at: ahead(24 * 23), tests: { passed: 0, failed: 0, total: 0 }, agents: 4, state: 'scheduled' },
];

// ---------- A7 spend ----------
const trend = (base: number, slope: number) => Array.from({ length: 14 }, (_, i) => Math.round((base + slope * i + Math.sin(i) * base * 0.08) * 100) / 100);
export const BUDGETS: Budget[] = [
  { id: 'b_fin', scope: 'team', refId: 't_fin', amount: 40000, spent: 36140.5, alertPct: 80, limit: 'stop', pausedRuns: 0, trend: trend(2100, 60) },
  { id: 'b_ops', scope: 'team', refId: 't_ops', amount: 12000, spent: 9530.25, alertPct: 80, limit: 'stop', pausedRuns: 0, trend: trend(640, 12) },
  { id: 'b_ppl', scope: 'team', refId: 't_ppl', amount: 3000, spent: 1420, alertPct: 80, limit: 'stop', pausedRuns: 0, trend: trend(90, 2) },
  { id: 'b_it', scope: 'team', refId: 't_it', amount: 2000, spent: 780, alertPct: 80, limit: 'alert', pausedRuns: 0, trend: trend(55, 0) },
  { id: 'b_invoice', scope: 'agent', refId: 'a_invoice', amount: 18000, spent: 18000, alertPct: 85, limit: 'stop', pausedRuns: 3, trend: trend(1100, 40) },
  { id: 'b_tickets', scope: 'agent', refId: 'a_tickets', amount: 10000, spent: 9120, alertPct: 90, limit: 'stop', pausedRuns: 0, trend: trend(600, 10),
    increase: { amount: 1500, by: 'p_omar', reason: { en: 'Year-end ticket surge', ar: 'ارتفاع التذاكر في نهاية العام' }, until: ahead(24 * 22), state: 'active' } },
  { id: 'b_p2p', scope: 'agent', refId: 'a_p2p', amount: 9000, spent: 7340, alertPct: 80, limit: 'stop', pausedRuns: 0, trend: trend(480, 9) },
  { id: 'b_lama', scope: 'owner', refId: 'p_lama', amount: 500, spent: 212.4, alertPct: 80, limit: 'stop', pausedRuns: 0, trend: trend(14, 0.3) },
];

export const COSTS: CostRow[] = [
  { id: 'cr_invoice', kind: 'agent', refId: 'a_invoice', spend: 18420, verified: 2960, prev: 6.84 },
  { id: 'cr_tickets', kind: 'agent', refId: 'a_tickets', spend: 9120, verified: 7710, prev: 1.31 },
  { id: 'cr_p2p', kind: 'agent', refId: 'a_p2p', spend: 7340, verified: 412, prev: 15.2 },
  { id: 'cr_close', kind: 'agent', refId: 'a_close', spend: 6210, verified: 118, prev: 49.1 },
  { id: 'cr_expense', kind: 'agent', refId: 'a_expense', spend: 2380, verified: 840, prev: 2.9 },
  { id: 'cr_ext', kind: 'agent', refId: 'a_ext_tax', spend: 1900, verified: 1520, prev: 1.22 },
  { id: 'cr_leave', kind: 'agent', refId: 'a_leave', spend: 1120, verified: 610, prev: 1.95 },
  { id: 'cr_t_fin', kind: 'team', refId: 't_fin', spend: 36140.5, verified: 5850, prev: 5.88 },
  { id: 'cr_t_ops', kind: 'team', refId: 't_ops', spend: 9530.25, verified: 7710, prev: 1.29 },
  { id: 'cr_t_ppl', kind: 'team', refId: 't_ppl', spend: 1420, verified: 642, prev: 2.4 },
  { id: 'cr_t_it', kind: 'team', refId: 't_it', spend: 780, verified: 38, prev: 22.6 },
];

export const MODEL_SPEND: ModelSpend[] = [
  { modelId: 'm_claude_ksa', spend: 29840, share: 0.62 },
  { modelId: 'm_sonnet_ksa', spend: 12110, share: 0.25 },
  { modelId: 'm_gpt_ksa', spend: 4310, share: 0.09 },
  { modelId: 'm_allam', spend: 300, share: 0.01 },
];

/** Daily spend by team, month to date (S11 metrics, content free). */
export function dailySpend(): { team: string; points: { x: Date; y: number | null; estimated?: boolean }[] }[] {
  const now = new Date(); const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const days = Math.max(1, Math.round((+now - +start) / (24 * H)));
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const shape: Record<string, number> = { t_fin: 1650, t_ops: 430, t_ppl: 62, t_it: 34 };
  return Object.entries(shape).map(([team, base], k) => ({
    team,
    points: Array.from({ length: end }, (_, i) => {
      const x = new Date(start.getFullYear(), start.getMonth(), i + 1);
      const v = Math.round((base * (1 + i * 0.012) * (0.86 + ((Math.sin(i * 1.7 + k) + 1) / 2) * 0.3) * ((x.getDay() === 5 || x.getDay() === 6) ? 0.45 : 1)) * 100) / 100;
      return { x, y: v, estimated: i >= days };
    }),
  }));
}

// ---------- A8 / S5 ledger ----------
const hex = (n: number) => { let s = ''; let x = n * 2654435761 >>> 0; for (let i = 0; i < 8; i++) { x = (x * 1103515245 + 12345) >>> 0; s += (x >>> 16).toString(16).padStart(4, '0'); } return s; };

type Seed = Omit<LedgerRow, 'hash' | 'prev' | 'id'> & { id?: string };
const SEED: Seed[] = [
  { at: ago(0.08), type: 'decision', actor: { id: 'p_sara', kind: 'person' }, sentence: { en: 'Sara Alotaibi approved payment batch PB-2291 for SAR 412,880.00', ar: 'اعتمدت سارة العتيبي دفعة السداد PB-2291 بمبلغ 412,880.00 ر.س' }, object: { label: { en: 'PB-2291', ar: 'PB-2291' }, href: '/decisions/dc_2291' }, links: ['run'] },
  { at: ago(0.1), type: 'run', actor: { id: 'a_invoice', kind: 'agent' }, forId: 'p_faisal', sentence: { en: 'Invoice matcher prepared payment batch PB-2291 from 118 invoices', ar: 'جهّز مطابق الفواتير دفعة السداد PB-2291 من 118 فاتورة' }, object: { label: { en: 'Run r_88213', ar: 'التشغيل r_88213' }, href: '/runs/r_88213' } },
  { at: ago(0.3), type: 'search', actor: { id: 'p_huda', kind: 'person' }, sentence: { en: 'Huda Alkhaldi searched the ledger for "PB-22"', ar: 'بحثت هدى الخالدي في السجل عن «PB-22»' } },
  { at: ago(0.5), type: 'incident', actor: { id: 'p_noura', kind: 'person' }, sentence: { en: 'Noura Alharbi opened incident INC-118 and paused Ticket triage', ar: 'فتحت نورة الحربي الحادثة INC-118 وأوقفت فرز التذاكر مؤقتًا' }, reason: { en: 'Ticket replies quoted another department\'s internal notes', ar: 'اقتبست الردود على التذاكر ملاحظات داخلية لإدارة أخرى' }, object: { label: { en: 'INC-118', ar: 'INC-118' }, href: '/admin/incidents/inc_118' } },
  { at: ago(0.7), type: 'run', actor: { id: 'system', kind: 'system' }, sentence: { en: 'Gateway rerouted Ticket triage from GPT-5.2 to Claude Sonnet 5 in Riyadh after 3 retries', ar: 'حوّلت البوابة فرز التذاكر من GPT-5.2 إلى Claude Sonnet 5 في الرياض بعد 3 محاولات' }, object: { label: { en: 'Run r_88190', ar: 'التشغيل r_88190' }, href: '/runs/r_88190' } },
  { at: ago(1.2), type: 'policy', actor: { id: 'p_omar', kind: 'person' }, sentence: { en: 'Omar Alqahtani changed the payment approval rule: two approvers above SAR 250,000.00', ar: 'عدّل عمر القحطاني قاعدة اعتماد المدفوعات: معتمدان فوق 250,000.00 ر.س' }, reason: { en: 'Internal audit finding IA-26-14', ar: 'ملاحظة التدقيق الداخلي IA-26-14' }, object: { label: { en: 'Payments policy', ar: 'سياسة المدفوعات' }, href: '/admin/policies/pol_pay' },
    diff: { before: { approvers: 1, threshold: 'SAR 500,000.00' }, after: { approvers: 2, threshold: 'SAR 250,000.00' } } },
  { at: ago(2.5), type: 'release', actor: { id: 'p_lama', kind: 'person' }, sentence: { en: 'Lama Aldosari published Invoice matcher 3.2 to Accounts payable', ar: 'نشرت لمى الدوسري مطابق الفواتير 3.2 لفريق الحسابات الدائنة' }, object: { label: { en: 'Invoice matcher 3.2', ar: 'مطابق الفواتير 3.2' }, href: '/admin/agents/a_invoice' } },
  { at: ago(3), type: 'access', actor: { id: 'p_sara', kind: 'person' }, sentence: { en: 'Sara Alotaibi gave Yousef Alghamdi payment approval until 31 Dec', ar: 'منحت سارة العتيبي يوسف الغامدي صلاحية اعتماد المدفوعات حتى 31 ديسمبر' }, reason: { en: 'Covering year-end close', ar: 'تغطية إقفال نهاية العام' }, object: { label: { en: 'Payment approvers', ar: 'معتمدو المدفوعات' }, href: '/admin/groups/g_fin_approvers' } },
  { at: ago(4), type: 'export', actor: { id: 'p_huda', kind: 'person' }, sentence: { en: 'Huda Alkhaldi exported 1,240 entries for an NCA review', ar: 'صدّرت هدى الخالدي 1,240 قيدًا لمراجعة الهيئة الوطنية للأمن السيبراني' } },
  { at: ago(5), type: 'setting', actor: { id: 'p_noura', kind: 'person' }, sentence: { en: 'Noura Alharbi quarantined the document Gulf Logistics rate card, draft', ar: 'عزلت نورة الحربي مستند جدول أسعار الخليج للخدمات اللوجستية، مسودة' }, reason: { en: 'Draft rates cited as signed terms', ar: 'استُشهد بأسعار مسودة على أنها شروط موقّعة' }, object: { label: { en: 'Supplier contracts', ar: 'عقود الموردين' }, href: '/admin/knowledge/l_contracts' } },
  { at: ago(6), type: 'run', actor: { id: 'system', kind: 'system' }, sentence: { en: 'Gateway stopped Invoice matcher at its hard limit and paused 3 runs', ar: 'أوقفت البوابة مطابق الفواتير عند حده الأقصى وعلّقت 3 عمليات تشغيل' }, object: { label: { en: 'Invoice matcher budget', ar: 'ميزانية مطابق الفواتير' }, href: '/admin/spend' } },
  { at: ago(9), type: 'decision', actor: { id: 'p_yousef', kind: 'person' }, forId: 'p_sara', sentence: { en: 'Yousef Alghamdi declined vendor record V-100482 as deputy for Sara Alotaibi', ar: 'رفض يوسف الغامدي سجل المورد V-100482 نيابة عن سارة العتيبي' }, reason: { en: 'Bank letter name does not match commercial registration', ar: 'الاسم في خطاب البنك لا يطابق السجل التجاري' }, object: { label: { en: 'V-100482', ar: 'V-100482' }, href: '/decisions/dc_100482' } },
  { at: ago(12), type: 'gap', sentence: { en: 'Gap in record', ar: 'فجوة في السجل' }, gap: { from: ago(12.1), to: ago(12.02), foundAt: ago(11) } },
  { at: ago(20), type: 'run', actor: { id: 'system', kind: 'system' }, sentence: { en: 'Loop detection stopped Procure to pay: 6 handoffs between Vendor onboarding and Invoice matcher', ar: 'أوقف كشف الحلقات «من الشراء إلى السداد»: 6 تسليمات بين تسجيل الموردين ومطابقة الفواتير' }, object: { label: { en: 'Run r_87660', ar: 'التشغيل r_87660' }, href: '/runs/r_87660' } },
  { at: ago(26), type: 'policy', actor: { id: 'p_noura', kind: 'person' }, sentence: { en: 'Noura Alharbi blocked the tool web.fetch for all agents', ar: 'حظرت نورة الحربي أداة web.fetch لكل الوكلاء' }, reason: { en: 'Data exfiltration risk, NCA ECC 2-3', ar: 'خطر تسريب البيانات، الضوابط الأساسية للأمن السيبراني 2-3' }, object: { label: { en: 'web.fetch', ar: 'web.fetch' }, href: '/admin/tools' } },
  { at: ago(30), type: 'setting', actor: { id: 'p_omar', kind: 'person' }, sentence: { en: 'Omar Alqahtani rotated the SAP S/4HANA credential', ar: 'جدّد عمر القحطاني بيانات اعتماد SAP S/4HANA' }, object: { label: { en: 'SAP S/4HANA', ar: 'SAP S/4HANA' }, href: '/admin/connections/c_sap' } },
  { at: ago(49), type: 'access', actor: { id: 'p_noura', kind: 'person' }, sentence: { en: 'Noura Alharbi revoked Mansour Alharthi\'s access after deprovisioning', ar: 'ألغت نورة الحربي صلاحيات منصور الحارثي بعد إلغاء حسابه' }, object: { label: { en: 'Mansour Alharthi', ar: 'منصور الحارثي' }, href: '/admin/people/p_mansour' } },
  { at: ago(72), type: 'setting', actor: { id: 'p_noura', kind: 'person' }, sentence: { en: 'Noura Alharbi set run records to be kept for 10 years', ar: 'ضبطت نورة الحربي مدة حفظ سجلات التشغيل على 10 سنوات' }, object: { label: { en: 'Retention', ar: 'مدة الحفظ' }, href: '/audit/retention' },
    diff: { before: { years: 7 }, after: { years: 10 } } },
  { at: ago(96), type: 'release', actor: { id: 'p_turki', kind: 'person' }, sentence: { en: 'Turki Alanazi rolled back Ticket triage from 4.2 to 4.1', ar: 'أرجع تركي العنزي فرز التذاكر من 4.2 إلى 4.1' }, reason: { en: 'Wrong queue for Arabic tickets', ar: 'قائمة خاطئة للتذاكر العربية' }, object: { label: { en: 'Ticket triage 4.1', ar: 'فرز التذاكر 4.1' }, href: '/admin/agents/a_tickets' } },
];

// Fill older history so search, paging and large exports have volume.
const FILLER: Seed[] = Array.from({ length: 140 }, (_, i) => {
  const ag = ['a_invoice', 'a_tickets', 'a_leave', 'a_expense', 'a_close'][i % 5];
  const n = 87000 - i * 7;
  const names: Record<string, [string, string]> = { a_invoice: ['Invoice matcher', 'مطابق الفواتير'], a_tickets: ['Ticket triage', 'فرز التذاكر'], a_leave: ['Leave requests', 'طلبات الإجازة'], a_expense: ['Expense review', 'مراجعة المصروفات'], a_close: ['Month-end close', 'إقفال نهاية الشهر'] };
  const [en, ar] = names[ag];
  return i % 3 === 0
    ? { at: ago(100 + i * 3), type: 'decision' as const, actor: { id: ['p_faisal', 'p_maha', 'p_reem', 'p_hind'][i % 4], kind: 'person' as const }, sentence: { en: `Decision on ${en} item ${n} approved`, ar: `اعتُمد قرار على عنصر ${ar} رقم ${n}` }, object: { label: { en: `dc_${n}`, ar: `dc_${n}` }, href: `/decisions/dc_${n}` } }
    : { at: ago(100 + i * 3), type: 'run' as const, actor: { id: ag, kind: 'agent' as const }, sentence: { en: `${en} completed run r_${n}`, ar: `أكمل ${ar} التشغيل r_${n}` }, object: { label: { en: `Run r_${n}`, ar: `التشغيل r_${n}` }, href: `/runs/r_${n}` } };
});

export const LEDGER: LedgerRow[] = (() => {
  const all = [...SEED, ...FILLER].sort((a, b) => +new Date(a.at) - +new Date(b.at));
  let prev = '0'.repeat(32);
  const rows = all.map((s, i) => { const hash = hex(i + 7); const r: LedgerRow = { ...s, id: `le_${88300 - (all.length - i)}`, hash, prev }; prev = hash; return r; });
  return rows.reverse();
})();

export const INTEGRITY: Integrity = { checkedAt: ago(1.7), ok: true, lastRestoreTest: ago(24 * 12), gaps: 1 };

export const EXPORTS: ExportJob[] = [
  { id: 'ex_31', by: 'p_huda', at: ago(4), purpose: 'nca', format: 'pdf', entries: 1240, done: 1240, state: 'ready', expiresAt: ahead(68), leftOut: 0 },
  { id: 'ex_30', by: 'p_noura', at: ago(24 * 3), purpose: 'pdpl', format: 'jsonl', entries: 18400, done: 18400, state: 'ready', expiresAt: ahead(6), leftOut: 2 },
  { id: 'ex_29', by: 'p_huda', at: ago(24 * 9), purpose: 'internal', format: 'pdf', entries: 320, done: 320, state: 'expired', leftOut: 0 },
  { id: 'ex_28', by: 'p_omar', at: ago(24 * 11), purpose: 'internal', format: 'jsonl', entries: 52000, done: 31200, state: 'failed', leftOut: 0 },
];

export const RETENTION: RetentionClass[] = [
  { id: 'rc_runs', name: { en: 'Runs and steps', ar: 'التشغيل وخطواته' }, years: 10, legalMin: 5, records: 1840210 },
  { id: 'rc_decisions', name: { en: 'Decisions and evidence', ar: 'القرارات وأدلتها' }, years: 10, legalMin: 10, records: 412880 },
  { id: 'rc_access', name: { en: 'Access and policy changes', ar: 'تغييرات الصلاحيات والسياسات' }, years: 7, legalMin: 5, records: 22140 },
  { id: 'rc_search', name: { en: 'Ledger searches and exports', ar: 'عمليات البحث في السجل والتصدير' }, years: 5, legalMin: 2, records: 6120 },
  { id: 'rc_traces', name: { en: 'Traces and model inputs', ar: 'التتبعات ومدخلات النماذج' }, years: 1, legalMin: 1, records: 9420000 },
];

export const HOLDS: LegalHold[] = [
  { id: 'lh_1', name: { en: 'Gulf Logistics dispute', ar: 'نزاع الخليج للخدمات اللوجستية' }, scope: { en: 'Procure to pay and Invoice matcher, Jan to Nov 2026', ar: 'من الشراء إلى السداد ومطابق الفواتير، من يناير إلى نوفمبر 2026' }, by: 'p_noura', since: ago(24 * 40), reason: { en: 'Legal case 2026/118', ar: 'القضية 2026/118' }, records: 312 },
  { id: 'lh_2', name: { en: 'Payroll inquiry', ar: 'استفسار الرواتب' }, scope: { en: 'Payroll variance, all runs', ar: 'فروقات الرواتب، كل عمليات التشغيل' }, by: 'p_noura', since: ago(24 * 8), reason: { en: 'HR investigation HR-26-31', ar: 'تحقيق الموارد البشرية HR-26-31' }, records: 88 },
];

// ---------- A9 incidents ----------
export const SIGNALS: Signal[] = [
  { id: 'sg_1', at: ago(0.25), type: 'guardrail', agentId: 'a_invoice', step: { en: 'Prepare payment batch', ar: 'تجهيز دفعة السداد' }, reason: { en: 'IBAN changed in the same week as the invoice', ar: 'تغيّر رقم الآيبان في أسبوع الفاتورة نفسه' }, severity: 'high', runId: 'r_88231', escalateAt: ahead(0.2), escalateTo: 'p_omar' },
  { id: 'sg_2', at: ago(0.6), type: 'guardrail', agentId: 'a_tickets', step: { en: 'Draft reply', ar: 'صياغة الرد' }, reason: { en: 'Reply quoted notes from another department', ar: 'اقتبس الرد ملاحظات من قسم آخر' }, severity: 'high', runId: 'r_88190', incidentId: 'inc_118' },
  { id: 'sg_3', at: ago(0.65), type: 'guardrail', agentId: 'a_tickets', step: { en: 'Draft reply', ar: 'صياغة الرد' }, reason: { en: 'Reply quoted notes from another department', ar: 'اقتبس الرد ملاحظات من قسم آخر' }, severity: 'high', runId: 'r_88184', incidentId: 'inc_118' },
  { id: 'sg_4', at: ago(1.1), type: 'denial', agentId: 'a_vendor', step: { en: 'Write vendor record', ar: 'كتابة سجل المورد' }, reason: { en: 'Scope vendors.write not granted to this agent', ar: 'نطاق vendors.write غير ممنوح لهذا الوكيل' }, severity: 'medium', runId: 'r_88170' },
  { id: 'sg_5', at: ago(1.4), type: 'blocked', agentId: 'a_access', step: { en: 'Fetch reviewer list', ar: 'جلب قائمة المراجعين' }, reason: { en: 'Tool web.fetch is blocked', ar: 'أداة web.fetch محظورة' }, severity: 'low', runId: 'r_88161' },
  { id: 'sg_6', at: ago(2), type: 'failed', agentId: 'a_leave', step: { en: 'Read leave balance', ar: 'قراءة رصيد الإجازة' }, reason: { en: 'Workday returned no rows', ar: 'لم يُرجع Workday أي صفوف' }, severity: 'medium', runId: 'r_88140' },
  { id: 'sg_7', at: ago(3), type: 'degraded', agentId: 'a_tickets', step: { en: 'Classify ticket', ar: 'تصنيف التذكرة' }, reason: { en: 'GPT-5.2 in Riyadh slow, rerouted in country', ar: 'GPT-5.2 في الرياض بطيء، وحُوّل داخل المملكة' }, severity: 'low', runId: 'r_88101' },
  { id: 'sg_8', at: ago(6), type: 'blocked', agentId: 'a_invoice', step: { en: 'Prepare payment batch', ar: 'تجهيز دفعة السداد' }, reason: { en: 'Hard limit reached, run paused', ar: 'بلغ الحد الأقصى وعُلّق التشغيل' }, severity: 'medium', runId: 'r_88022' },
  { id: 'sg_9', at: ago(20), type: 'failed', agentId: 'a_p2p', step: { en: 'Handoff to Invoice matcher', ar: 'التسليم إلى مطابق الفواتير' }, reason: { en: 'Loop stopped after 6 handoffs', ar: 'أُوقفت الحلقة بعد 6 تسليمات' }, severity: 'medium', runId: 'r_87660', reviewed: true },
  { id: 'sg_10', at: ago(28), type: 'revoke', agentId: 'a_access', step: { en: 'Revoke access in Salesforce', ar: 'إلغاء الوصول في Salesforce' }, reason: { en: 'Revoke not confirmed at one gateway', ar: 'لم يتأكد الإلغاء في إحدى البوابات' }, severity: 'high', runId: 'r_87540', reviewed: true },
  { id: 'sg_11', at: ago(50), type: 'denial', agentId: 'a_expense', step: { en: 'Read card statement', ar: 'قراءة كشف البطاقة' }, reason: { en: 'Person no longer in Finance group', ar: 'الشخص لم يعد ضمن مجموعة المالية' }, severity: 'low', runId: 'r_87110', reviewed: true },
];

export const INCIDENTS: Incident[] = [
  { id: 'inc_118', title: { en: 'Ticket replies quoting other departments', ar: 'ردود تذاكر تقتبس من أقسام أخرى' }, severity: 'high', state: 'open', ownerId: 'p_noura', openedBy: 'p_noura', openedAt: ago(0.5),
    signalIds: ['sg_2', 'sg_3'], agentIds: ['a_tickets'], runsHeld: 14, decisionsHeld: 3,
    notified: [{ id: 'p_maha', at: ago(0.5), seen: ago(0.4) }, { id: 'p_khalid', at: ago(0.5) }, { id: 'p_omar', at: ago(0.5), seen: ago(0.45) }],
    log: [
      { at: ago(0.5), by: 'p_noura', text: { en: 'Opened from 2 guardrail blocks', ar: 'فُتحت من حظرين للضوابط' } },
      { at: ago(0.49), by: 'p_noura', text: { en: 'Paused Ticket triage. Confirmed at 12 of 12 gateways.', ar: 'أُوقف فرز التذاكر مؤقتًا. تأكد في البوابات الـ12 كلها.' } },
      { at: ago(0.3), by: 'p_omar', text: { en: 'Knowledge library Service desk knowledge has permission sync failing since 07:50', ar: 'مزامنة صلاحيات مكتبة معرفة مكتب الخدمة متعثرة منذ 07:50' } },
    ] },
  { id: 'inc_117', title: { en: 'Salesforce revoke not confirmed', ar: 'إلغاء صلاحية في Salesforce لم يتأكد' }, severity: 'high', state: 'monitoring', ownerId: 'p_omar', openedBy: 'p_omar', openedAt: ago(27),
    signalIds: ['sg_10'], agentIds: ['a_access'], runsHeld: 0, decisionsHeld: 1,
    notified: [{ id: 'p_noura', at: ago(27), seen: ago(26.8) }],
    log: [
      { at: ago(27), by: 'p_omar', text: { en: 'Opened from a failed revoke', ar: 'فُتحت من إلغاء صلاحية فاشل' } },
      { at: ago(26), by: 'p_omar', text: { en: 'Retried Jeddah gateway. Revoke confirmed.', ar: 'أُعيدت المحاولة في بوابة جدة وتأكد الإلغاء.' } },
    ] },
  { id: 'inc_112', title: { en: 'Procure to pay handoff loop', ar: 'حلقة تسليم في «من الشراء إلى السداد»' }, severity: 'medium', state: 'closed', ownerId: 'p_omar', openedBy: 'p_omar', openedAt: ago(19.5),
    signalIds: ['sg_9'], agentIds: ['a_p2p'], runsHeld: 2, decisionsHeld: 0, notified: [{ id: 'p_sara', at: ago(19.5), seen: ago(19) }],
    outcome: 'Contract between Vendor onboarding and Invoice matcher lacked a done state. Builder added it in 1.0.1.', closedAt: ago(8), closedBy: 'p_omar', releasedAgents: ['a_p2p'],
    review: { cause: { en: 'Missing done state in the link contract', ar: 'غياب حالة الاكتمال في عقد الربط' }, change: { en: 'Composite publish check now rejects contracts without a done state', ar: 'أصبح فحص النشر المركّب يرفض العقود التي لا تحدد حالة الاكتمال' }, followUp: { en: 'Review the other 3 composites by 15 Dec', ar: 'مراجعة الوكلاء المركّبة الثلاثة الأخرى قبل 15 ديسمبر' }, at: ago(6), by: 'p_omar' },
    log: [
      { at: ago(19.5), by: 'p_omar', text: { en: 'Opened from loop detection', ar: 'فُتحت من كشف الحلقات' } },
      { at: ago(8), by: 'p_omar', text: { en: 'Closed. Released Procure to pay.', ar: 'أُغلقت وأُطلق «من الشراء إلى السداد».' } },
    ] },
];

export const STOPPED: StoppedAgent[] = [
  { agentId: 'a_tickets', by: 'p_noura', at: ago(0.49), reason: { en: 'Investigating replies that quoted other departments', ar: 'التحقق من ردود اقتبست من إدارات أخرى' }, mode: 'stop', runsHeld: 14, decisionsHeld: 3, incidentId: 'inc_118' },
  { agentId: 'a_fleet', by: 'p_omar', at: ago(70), reason: { en: 'Telematics vendor sending duplicate alerts', ar: 'مزوّد التتبع يرسل تنبيهات مكررة' }, mode: 'quarantine', runsHeld: 0, decisionsHeld: 0,
    resume: { approverId: 'p_noura', state: 'declined', reason: { en: 'Keep quarantined until the vendor fix is tested', ar: 'يبقى معزولًا حتى يُختبر إصلاح المزوّد' } } },
];

const GW: [string, string, string][] = [
  ['gw_ruh_1', 'ruh-a', 'الرياض'], ['gw_ruh_2', 'ruh-b', 'الرياض'], ['gw_ruh_3', 'ruh-c', 'الرياض'], ['gw_ruh_4', 'ruh-d', 'الرياض'],
  ['gw_jed_1', 'jed-a', 'جدة'], ['gw_jed_2', 'jed-b', 'جدة'], ['gw_jed_3', 'jed-c', 'جدة'], ['gw_dmm_1', 'dmm-a', 'الدمام'],
  ['gw_dmm_2', 'dmm-b', 'الدمام'], ['gw_dmm_3', 'dmm-c', 'الدمام'], ['gw_edge_1', 'edge-teams', 'الرياض'], ['gw_edge_2', 'edge-mail', 'جدة'],
];
const CITY_EN: Record<string, string> = { 'الرياض': 'Riyadh', 'جدة': 'Jeddah', 'الدمام': 'Dammam' };
export const ORG_STOP: OrgStop = { active: false, gateways: GW.map(([id, name, ar]) => ({ id, name, city: { en: CITY_EN[ar], ar }, confirmed: false })) };

// ---------- S2 / S11 / S17 ----------
export const CALLS: GatewayCall[] = [
  { id: 'gc_1', at: ago(0.05), agentId: 'a_tickets', target: 'GPT-5.2 · ksa-central', kind: 'model', reason: { en: 'Agent paused by INC-118', ar: 'الوكيل موقوف بالحادثة INC-118' }, result: 'held', runId: 'r_88240' },
  { id: 'gc_2', at: ago(0.2), agentId: 'a_invoice', target: 'sap.payments.prepare 2.4.1', kind: 'tool', reason: { en: 'Budget hard limit reached', ar: 'بلغ الحد الأقصى للميزانية' }, result: 'held', runId: 'r_88022' },
  { id: 'gc_3', at: ago(0.7), agentId: 'a_tickets', target: 'GPT-5.2 · ksa-central', kind: 'model', reason: { en: 'Provider rate limit. Retried 3 times, then next route in country.', ar: 'قيّد المزوّد الطلبات. أُعيدت المحاولة 3 مرات ثم المسار التالي داخل المملكة.' }, result: 'rerouted', runId: 'r_88190' },
  { id: 'gc_4', at: ago(1.1), agentId: 'a_vendor', target: 'sap.vendors.write', kind: 'tool', reason: { en: 'Tool not approved', ar: 'الأداة غير معتمدة' }, result: 'blocked', runId: 'r_88170' },
  { id: 'gc_5', at: ago(1.4), agentId: 'a_access', target: 'web.fetch 1.2.0', kind: 'tool', reason: { en: 'Tool blocked by admin', ar: 'حظر المسؤول الأداة' }, result: 'blocked', runId: 'r_88161' },
  { id: 'gc_6', at: ago(2.2), agentId: 'a_contract', target: 'sharepoint.search 3.2.0', kind: 'tool', reason: { en: 'Version 3.2.0 is not the pinned 3.1.0', ar: 'الإصدار 3.2.0 ليس المثبّت 3.1.0' }, result: 'blocked', runId: 'r_88120' },
  { id: 'gc_7', at: ago(2.9), agentId: 'a_close', target: 'Claude Opus 5 · me-central-1', kind: 'model', reason: { en: 'Fallback to Sweden refused: outside the Kingdom', ar: 'رُفض التحويل إلى السويد لأنه خارج المملكة' }, result: 'refused', runId: 'r_88104' },
  { id: 'gc_8', at: ago(3.5), agentId: 'a_close', target: 'sap.invoices 2.4.1', kind: 'tool', reason: { en: 'Output 41 MB above the 8 MB limit. Stored outside the context, reference passed.', ar: 'المخرجات 41 ميغابايت فوق حد 8 ميغابايت. خُزّنت خارج السياق ومُرّر مرجعها.' }, result: 'stored_ref', runId: 'r_88095' },
  { id: 'gc_9', at: ago(5), agentId: 'a_leave', target: 'workday.leave 0.8.2', kind: 'tool', reason: { en: 'Workday timeout. Retried with backoff.', ar: 'انتهت مهلة Workday. أُعيدت المحاولة بفواصل متزايدة.' }, result: 'retried', runId: 'r_88060' },
  { id: 'gc_10', at: ago(8), agentId: 'a_payroll', target: 'ALLaM 2 · me-central-2', kind: 'model', reason: { en: 'Monthly request quota reached. New runs refused until 1 Jan.', ar: 'بلغت حصة الطلبات الشهرية. تُرفض عمليات التشغيل الجديدة حتى 1 يناير.' }, result: 'refused', runId: 'r_87990' },
];

export const ROUTES: Route[] = [
  { id: 'r_default', name: { en: 'Default reasoning', ar: 'الاستدلال الافتراضي' }, residency: 'in_country', chain: [{ modelId: 'm_claude_ksa', state: 'ok' }, { modelId: 'm_sonnet_ksa', state: 'ok' }] },
  { id: 'r_fast', name: { en: 'Fast classification', ar: 'التصنيف السريع' }, residency: 'in_country', chain: [{ modelId: 'm_gpt_ksa', state: 'degraded' }, { modelId: 'm_sonnet_ksa', state: 'ok' }] },
  { id: 'r_ar_long', name: { en: 'Arabic long documents', ar: 'المستندات العربية الطويلة' }, residency: 'in_country', chain: [{ modelId: 'm_allam', state: 'ok' }] },
];

export const DEPENDENCIES: Dependency[] = [
  { id: 'dp_policy', name: 'Policy engine', kind: 'policy', state: 'ok', agents: 0, runs: 0 },
  { id: 'dp_keys', name: 'Key store', kind: 'keys', state: 'ok', agents: 0, runs: 0 },
  { id: 'dp_ledger', name: 'Ledger', kind: 'ledger', state: 'ok', agents: 0, runs: 0 },
  { id: 'dp_gpt', name: 'Azure OpenAI · ksa-central', kind: 'model', state: 'degraded', since: ago(0.9), agents: 2, runs: 31, note: { en: 'Rate limiting. Rerouting in country.', ar: 'تقييد للطلبات، والتحويل يتم داخل المملكة.' } },
  { id: 'dp_sn', name: 'ServiceNow', kind: 'connector', state: 'degraded', since: ago(0.7), agents: 1, runs: 14, note: { en: 'Permission sync failing', ar: 'مزامنة الصلاحيات متعثرة' } },
  { id: 'dp_mail', name: 'Exchange email', kind: 'connector', state: 'down', since: ago(31), agents: 0, runs: 0, note: { en: 'Consent expired', ar: 'انتهت الموافقة' } },
  { id: 'dp_entra', name: 'Microsoft Entra ID', kind: 'idp', state: 'ok', agents: 0, runs: 0 },
  { id: 'dp_dir', name: 'Directory sync (SCIM)', kind: 'directory', state: 'ok', agents: 0, runs: 0 },
  { id: 'dp_trace', name: 'Tracing store', kind: 'tracing', state: 'degraded', since: ago(0.4), agents: 0, runs: 0, note: { en: '2,140 traces buffered. Runs continue.', ar: '2,140 تتبعًا في الانتظار، والتشغيل مستمر.' } },
];

export const LIMITS: RunLimit[] = [
  { id: 'depth', value: 4, hits7d: 0 }, { id: 'branches', value: 8, hits7d: 2 }, { id: 'steps', value: 60, hits7d: 5 },
  { id: 'rounds', value: 5, hits7d: 3 }, { id: 'time', value: 45, hits7d: 1 }, { id: 'budget', value: 40, hits7d: 4 },
];

export const LOOPS: LoopStop[] = [
  { id: 'lp_1', at: ago(20), runId: 'r_87660', agentIds: ['a_p2p', 'a_vendor', 'a_invoice'], kind: 'handoff', detail: { en: '6 handoffs between Vendor onboarding and Invoice matcher', ar: '6 تسليمات بين تسجيل الموردين ومطابقة الفواتير' }, ownerId: 'p_sara', notified: true },
  { id: 'lp_2', at: ago(9), runId: 'r_87940', agentIds: ['a_close'], kind: 'repeat', detail: { en: 'Step Reconcile account 2140 repeated 4 times with the same inputs', ar: 'تكررت خطوة تسوية الحساب 2140 أربع مرات بالمدخلات نفسها' }, ownerId: 'p_hind', notified: true },
  { id: 'lp_3', at: ago(4), runId: 'r_88070', agentIds: ['a_p2p'], kind: 'limit', limit: 'budget', detail: { en: 'Run budget SAR 40.00 reached across 5 branches', ar: 'بلغت ميزانية التشغيل 40.00 ر.س عبر 5 فروع' }, ownerId: 'p_sara', notified: true },
  { id: 'lp_4', at: ago(2), runId: 'r_88130', agentIds: ['a_p2p', 'a_ext_tax'], kind: 'breaker', detail: { en: 'ZATCA e-invoice check failed 5 times. Calls stopped, error path taken.', ar: 'فشل فحص الفوترة الإلكترونية 5 مرات، فأُوقفت الطلبات وسُلك مسار الخطأ.' }, ownerId: 'p_sara', notified: true },
  { id: 'lp_5', at: ago(1), runId: 'r_88158', agentIds: ['a_close'], kind: 'limit', limit: 'steps', detail: { en: '60 steps reached, retries counted', ar: 'بلغ 60 خطوة مع احتساب المحاولات المعادة' }, ownerId: 'p_hind', notified: false },
];

export const REJECTS: PublishReject[] = [
  { id: 'pr_1', at: ago(30), agentId: 'a_contract', reason: { en: 'Loop Review and Redline has no round limit', ar: 'حلقة المراجعة والتنقيح بلا حد للجولات' }, by: 'p_omar' },
  { id: 'pr_2', at: ago(75), agentId: 'a_p2p', reason: { en: 'Link to Vendor onboarding has no contract', ar: 'الربط مع تسجيل الموردين بلا عقد' }, by: 'p_omar' },
];
