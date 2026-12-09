import type { Agent } from '../types';

const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
const a = (id: string, en: string, ar: string, pen: string, par: string, o: Partial<Agent>): Agent => ({
  id, name: { en, ar }, purpose: { en: pen, ar: par }, ownerId: 'p_sara', teamId: 't_fin', builderId: 'p_lama',
  status: 'published', risk: 'medium', version: '1.0', kind: 'worker', connectorIds: [], runs7d: 0, spend30d: 0, ...o,
});

export const AGENTS: Agent[] = [
  a('a_invoice', 'Invoice matcher', 'مطابقة الفواتير', 'Matches supplier invoices to purchase orders and prepares payment batches', 'يطابق فواتير الموردين مع أوامر الشراء ويجهز دفعات السداد', { risk: 'high', version: '3.2', connectorIds: ['c_sap', 'c_bank'], lastRun: ago(0.2), runs7d: 412, spend30d: 18420 }),
  a('a_close', 'Month-end close', 'إقفال نهاية الشهر', 'Prepares accruals and reconciliations for the controller', 'يجهز الاستحقاقات والتسويات للمراقب المالي', { ownerId: 'p_hind', version: '2.0', connectorIds: ['c_sap'], lastRun: ago(5), runs7d: 31, spend30d: 6210 }),
  a('a_vendor', 'Vendor onboarding', 'تسجيل الموردين', 'Checks new supplier documents and prepares the vendor record', 'يتحقق من مستندات المورد الجديد ويجهز سجله', { ownerId: 'p_yousef', status: 'testing', version: '0.4', connectorIds: ['c_sap', 'c_sp'], lastRun: ago(20), runs7d: 12, spend30d: 940 }),
  a('a_expense', 'Expense review', 'مراجعة المصروفات', 'Flags out-of-policy expense claims', 'يرصد مطالبات المصروفات المخالفة للسياسة', { ownerId: 'p_hind', risk: 'low', version: '1.4', connectorIds: ['c_sap'], lastRun: ago(1), runs7d: 128, spend30d: 2380 }),
  a('a_tickets', 'Ticket triage', 'فرز التذاكر', 'Routes and drafts replies for service desk tickets', 'يوجه تذاكر مكتب الخدمة ويصوغ الردود', { ownerId: 'p_maha', teamId: 't_ops', builderId: 'p_turki', risk: 'low', version: '4.1', connectorIds: ['c_sn', 'c_teams'], lastRun: ago(0.05), runs7d: 2210, spend30d: 9120 }),
  a('a_fleet', 'Fleet maintenance', 'صيانة الأسطول', 'Schedules vehicle maintenance from telematics alerts', 'يجدول صيانة المركبات من تنبيهات التتبع', { ownerId: 'p_khalid', teamId: 't_ops', builderId: 'p_turki', status: 'paused', version: '1.1', lastRun: ago(70), runs7d: 0, spend30d: 410 }),
  a('a_leave', 'Leave requests', 'طلبات الإجازة', 'Checks leave balances and prepares approvals', 'يتحقق من أرصدة الإجازات ويجهز الموافقات', { ownerId: 'p_reem', teamId: 't_ppl', builderId: 'p_nasser', risk: 'low', version: '2.3', connectorIds: ['c_wd', 'c_teams'], lastRun: ago(0.6), runs7d: 96, spend30d: 1120 }),
  a('a_payroll', 'Payroll variance', 'فروقات الرواتب', 'Explains payroll changes before each run', 'يشرح تغيرات الرواتب قبل كل مسير', { ownerId: 'p_reem', teamId: 't_ppl', builderId: 'p_nasser', risk: 'high', version: '1.0', connectorIds: ['c_wd'], lastRun: ago(30), runs7d: 4, spend30d: 300 }),
  a('a_access', 'Access reviews', 'مراجعات الوصول', 'Prepares quarterly access reviews for managers', 'يجهز مراجعات الوصول الربعية للمديرين', { ownerId: 'p_omar', teamId: 't_it', builderId: 'p_omar', version: '1.2', connectorIds: ['c_sf', 'c_sap'], lastRun: ago(48), runs7d: 2, spend30d: 780 }),
  a('a_contract', 'Contract review', 'مراجعة العقود', 'Compares supplier contracts with the legal playbook', 'يقارن عقود الموردين بدليل الشؤون القانونية', { ownerId: 'p_mansour', teamId: 't_legal', builderId: 'p_omar', status: 'draft', risk: 'medium', version: '0.1', connectorIds: ['c_sp'], runs7d: 0, spend30d: 0 }),
  a('a_p2p', 'Procure to pay', 'من الشراء إلى السداد', 'Links vendor onboarding, invoice matching and payment release', 'يربط تسجيل الموردين ومطابقة الفواتير وإطلاق الدفعات', { kind: 'composite', ownerId: 'p_sara', builderId: 'p_omar', risk: 'high', version: '1.0', connectorIds: ['c_sap', 'c_bank'], lastRun: ago(3), runs7d: 58, spend30d: 7340 }),
  a('a_ext_tax', 'ZATCA e-invoice check', 'فحص الفوترة الإلكترونية', 'External vendor agent that validates e-invoices', 'وكيل خارجي من مورد يتحقق من الفواتير الإلكترونية', { kind: 'external', ownerId: 'p_hind', builderId: 'p_omar', risk: 'medium', version: '2026.11', lastRun: ago(2), runs7d: 380, spend30d: 1900 }),
];

export const agent = (id?: string) => AGENTS.find((x) => x.id === id);
