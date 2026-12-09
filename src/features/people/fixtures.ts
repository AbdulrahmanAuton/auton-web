import { AGENTS } from '../../api/fixtures/agents';
import { GROUPS, TEAMS } from '../../api/fixtures/org';
import { PEOPLE } from '../../api/fixtures/people';
import type { Role } from '../../api/types';
import type {
  Assignment, BuildingRights, CatalogItem, ChangeRecord, CheckAction, DirectorySync, Holding, PeopleGroup, PersonRecord, RoleGrant,
} from './types';

/** Mock store for the people area. Starts from the shared fixtures (same ids as every other area) and adds what
 *  this area needs: role grants with their source, nested and synced groups, holdings, assignments, history. */

const H = 3600e3;
const ago = (h: number) => new Date(Date.now() - h * H).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * H).toISOString();

/* Groups */
const extraGroups: PeopleGroup[] = [
  { id: 'g_it_admins', name: { en: 'IT admins', ar: 'مسؤولو تقنية المعلومات' }, source: 'idp', memberIds: ['p_omar', 'p_noura'], ownerId: 'p_omar', ownerIds: ['p_omar'], parentId: 'g_it_all', teamId: 't_it', kind: 'custom', createdAt: ago(2400) },
  { id: 'g_treasury', name: { en: 'Treasury', ar: 'الخزينة' }, source: 'idp', parentId: 'g_fin_all', memberIds: ['p_yousef', 'p_fin_016', 'p_fin_022'], ownerId: 'p_sara', ownerIds: ['p_sara'], teamId: 't_fin', kind: 'department', syncLost: ago(46), createdAt: ago(3100) },
  { id: 'g_fin_vendor', name: { en: 'Vendor payments', ar: 'مدفوعات الموردين' }, description: { en: 'Prepare supplier payment batches', ar: 'تجهيز دفعات سداد الموردين' }, source: 'auton', parentId: 'g_fin_ap', memberIds: ['p_faisal', 'p_fin_004', 'p_fin_011'], ownerId: 'p_sara', ownerIds: ['p_sara', 'p_faisal'], teamId: 't_fin', kind: 'custom', createdAt: ago(600) },
  { id: 'g_close', name: { en: 'Month-end close', ar: 'فريق إقفال الشهر' }, source: 'auton', parentId: 'g_fin_all', memberIds: ['p_hind', 'p_lama', 'p_fin_007'], ownerId: 'p_hind', ownerIds: ['p_hind'], teamId: 't_fin', kind: 'custom', createdAt: ago(300) },
  { id: 'g_legal_review', name: { en: 'Contract reviewers', ar: 'مراجعو العقود' }, source: 'auton', memberIds: ['p_huda'], ownerId: 'p_mansour', ownerIds: [], teamId: 't_legal', kind: 'custom', createdAt: ago(1900) },
];
const teamOf: Record<string, string | undefined> = {
  g_fin_all: 't_fin', g_fin_ap: 't_fin', g_fin_approvers: 't_fin', g_ops_all: 't_ops', g_ppl_all: 't_ppl', g_it_all: 't_it', g_auditors: 't_legal',
};

/* Generated colleagues so the list behaves like a real directory (paging, search, filters). */
const FIRST: [string, string][] = [
  ['Abdullah', 'عبدالله'], ['Mohammed', 'محمد'], ['Fahad', 'فهد'], ['Saad', 'سعد'], ['Majed', 'ماجد'], ['Rakan', 'راكان'], ['Hamad', 'حمد'], ['Ziyad', 'زياد'],
  ['Nawaf', 'نواف'], ['Sultan', 'سلطان'], ['Waleed', 'وليد'], ['Ibrahim', 'إبراهيم'], ['Lulwa', 'لولوة'], ['Ghada', 'غادة'], ['Asma', 'أسماء'], ['Shahad', 'شهد'],
  ['Joud', 'جود'], ['Nouf', 'نوف'], ['Rawan', 'روان'], ['Hessa', 'حصة'], ['Amal', 'أمل'], ['Wejdan', 'وجدان'], ['Razan', 'رزان'], ['Mashael', 'مشاعل'],
];
const FAMILY: [string, string][] = [
  ['Alsaud', 'آل سعود'], ['Alqahtani', 'القحطاني'], ['Alghamdi', 'الغامدي'], ['Alzahrani', 'الزهراني'], ['Alotaibi', 'العتيبي'], ['Almutairi', 'المطيري'],
  ['Aldossary', 'الدوسري'], ['Alshehri', 'الشهري'], ['Alharbi', 'الحربي'], ['Alanazi', 'العنزي'], ['Alsubaie', 'السبيعي'], ['Alomari', 'العمري'], ['Albaqami', 'البقمي'],
];
const TITLES: Record<string, [string, string][]> = {
  t_fin: [['Accountant', 'محاسب'], ['AP specialist', 'أخصائي حسابات دائنة'], ['Financial analyst', 'محلل مالي'], ['Treasury analyst', 'محلل خزينة'], ['Payroll accountant', 'محاسب رواتب']],
  t_ops: [['Service desk agent', 'موظف مكتب الخدمة'], ['Field supervisor', 'مشرف ميداني'], ['Logistics planner', 'مخطط لوجستي'], ['Fleet technician', 'فني أسطول']],
  t_ppl: [['HR business partner', 'شريك أعمال الموارد البشرية'], ['Recruiter', 'أخصائي توظيف'], ['Benefits officer', 'مسؤول المزايا']],
  t_it: [['Network engineer', 'مهندس شبكات'], ['Support engineer', 'مهندس دعم'], ['Security analyst', 'محلل أمن']],
  t_legal: [['Paralegal', 'مساعد قانوني'], ['Compliance officer', 'مسؤول التزام']],
};
const TEAM_GROUP: Record<string, string> = { t_fin: 'g_fin_all', t_ops: 'g_ops_all', t_ppl: 'g_ppl_all', t_it: 'g_it_all', t_legal: 'g_legal_review' };
const TEAM_PREFIX: Record<string, string> = { t_fin: 'fin', t_ops: 'ops', t_ppl: 'ppl', t_it: 'it', t_legal: 'leg' };
const TEAM_COUNTS: [string, number][] = [['t_fin', 46], ['t_ops', 58], ['t_ppl', 22], ['t_it', 30], ['t_legal', 12]];

function generated(): PersonRecord[] {
  const out: PersonRecord[] = [];
  let k = 0;
  for (const [teamId, n] of TEAM_COUNTS) {
    for (let i = 1; i <= n; i++, k++) {
      const f = FIRST[(k * 7) % FIRST.length], l = FAMILY[(k * 5 + i) % FAMILY.length];
      const ti = TITLES[teamId][(k + i) % TITLES[teamId].length];
      const id = `p_${TEAM_PREFIX[teamId]}_${String(i).padStart(3, '0')}`;
      const status: PersonRecord['status'] = k % 37 === 5 ? 'invited' : k % 41 === 9 ? 'suspended' : 'active';
      const source: PersonRecord['source'] = k % 17 === 3 ? 'manual' : 'idp';
      const email = `${f[0].toLowerCase()}.${l[0].toLowerCase().replace(/^al/, '')}${k % 3 ? '' : k}@riyadhfinance.sa`;
      out.push({
        id, name: { en: `${f[0]} ${l[0]}`, ar: `${f[1]} ${l[1]}` }, email, title: { en: ti[0], ar: ti[1] }, teamId, roles: [], status, source,
        lastSeen: status === 'invited' ? undefined : ago(((k * 53) % 400) / 3 + 0.2), grants: [],
        groupIds: teamId === 't_legal' ? [] : [TEAM_GROUP[teamId]],
      });
    }
  }
  return out;
}

const grantsFor = (id: string, roles: Role[]): RoleGrant[] => {
  const special: Record<string, RoleGrant[]> = {
    p_noura: [{ role: 'admin', source: 'direct' }],
    p_omar: [
      { role: 'admin', source: 'direct' }, { role: 'admin', source: 'idp_group', groupId: 'g_it_admins' },
      { role: 'builder', source: 'auton_group', groupId: 'g_builders' }, { role: 'team_admin', source: 'direct', teamIds: ['t_it'] },
    ],
    p_sara: [{ role: 'team_admin', source: 'direct', teamIds: ['t_fin'] }],
    p_khalid: [{ role: 'team_admin', source: 'direct', teamIds: ['t_ops'] }],
    p_reem: [{ role: 'team_admin', source: 'direct', teamIds: ['t_ppl'] }],
    p_lama: [{ role: 'builder', source: 'auton_group', groupId: 'g_builders' }],
    p_turki: [{ role: 'builder', source: 'auton_group', groupId: 'g_builders' }, { role: 'builder', source: 'direct' }],
    p_nasser: [{ role: 'builder', source: 'auton_group', groupId: 'g_builders' }],
    p_huda: [{ role: 'auditor', source: 'auton_group', groupId: 'g_auditors' }],
    p_fde_ali: [
      { role: 'fde', source: 'direct' },
      { role: 'builder', source: 'direct', engagement: { en: 'Riyadh Finance rollout', ar: 'إطلاق مالية الرياض' }, endsAt: ahead(22 * 24) },
    ],
  };
  return special[id] ?? roles.map((role) => ({ role, source: 'direct' as const }));
};

function people(): PersonRecord[] {
  const base: PersonRecord[] = PEOPLE.map((p) => ({
    ...p,
    grants: grantsFor(p.id, p.roles),
    groupIds: [...GROUPS, ...extraGroups].filter((g) => g.memberIds.includes(p.id)).map((g) => g.id),
    ...(p.id === 'p_mansour' ? { deactivatedAt: ago(170), reassignedAt: ago(170), deactivatedBy: 'p_noura' } : {}),
    ...(p.id === 'p_dana' ? { deactivatedAt: ago(30), deactivatedBy: 'p_reem' } : {}),
  }));
  return [...base, ...generated()];
}

/* Assignable items (P3.1) with the baseline ceiling (S21.2). */
const lv = (...v: [string, string][]) => v.map(([en, ar]) => ({ en, ar }));
const USE = lv(['Allowed', 'مسموح']);
export const CATALOG: CatalogItem[] = [
  { id: 'r_builder', type: 'role', name: { en: 'Builder role', ar: 'دور منشئ الوكلاء' }, levels: lv(['Holds', 'يحمله']), ceiling: 0, teamAssignable: true },
  { id: 'r_auditor', type: 'role', name: { en: 'Auditor role', ar: 'دور المدقّق' }, levels: lv(['Holds', 'يحمله']), ceiling: 0 },
  { id: 'm_gpt', type: 'model', name: { en: 'GPT-4.1, Azure UAE North', ar: 'GPT-4.1، Azure الإمارات الشمالية' }, levels: USE, ceiling: 0 },
  { id: 'm_claude', type: 'model', name: { en: 'Claude Sonnet, Bedrock me-central-1', ar: 'Claude Sonnet، Bedrock me-central-1' }, levels: USE, ceiling: 0 },
  { id: 'm_allam', type: 'model', name: { en: 'ALLaM 7B, in region', ar: 'ALLaM 7B، داخل المنطقة' }, levels: USE, ceiling: 0, teamAssignable: true },
  { id: 'c_sap', type: 'connector', name: { en: 'SAP S/4HANA', ar: 'SAP S/4HANA' }, levels: lv(['Read', 'قراءة'], ['Read and write', 'قراءة وكتابة']), ceiling: 1, teamAssignable: true },
  { id: 'c_bank', type: 'connector', name: { en: 'Bank API (SNB)', ar: 'واجهة البنك (الأهلي)' }, levels: lv(['Read', 'قراءة'], ['Prepare payments', 'تجهيز المدفوعات'], ['Release payments', 'إطلاق المدفوعات']), ceiling: 2, teamAssignable: true },
  { id: 'c_wd', type: 'connector', name: { en: 'Workday', ar: 'Workday' }, levels: lv(['Read', 'قراءة'], ['Read and write', 'قراءة وكتابة']), ceiling: 0 },
  { id: 'c_sf', type: 'connector', name: { en: 'Salesforce', ar: 'Salesforce' }, levels: lv(['Read', 'قراءة'], ['Read and write', 'قراءة وكتابة']), ceiling: 1 },
  { id: 'c_sn', type: 'connector', name: { en: 'ServiceNow', ar: 'ServiceNow' }, levels: lv(['Read', 'قراءة'], ['Read and write', 'قراءة وكتابة']), ceiling: 1 },
  { id: 'c_sp', type: 'connector', name: { en: 'SharePoint', ar: 'SharePoint' }, levels: lv(['Read', 'قراءة'], ['Read and write', 'قراءة وكتابة']), ceiling: 1, teamAssignable: true },
  { id: 't_email', type: 'tool', name: { en: 'Send external email', ar: 'إرسال بريد خارجي' }, levels: USE, ceiling: 0 },
  { id: 't_vendor', type: 'tool', name: { en: 'Create vendor record', ar: 'إنشاء سجل مورد' }, levels: USE, ceiling: 0, teamAssignable: true },
  { id: 'l_fin', type: 'library', name: { en: 'Finance policies', ar: 'سياسات المالية' }, levels: lv(['Read', 'قراءة']), ceiling: 0, teamAssignable: true },
  { id: 'l_contracts', type: 'library', name: { en: 'Supplier contracts', ar: 'عقود الموردين' }, levels: lv(['Read', 'قراءة']), ceiling: 0 },
  { id: 'l_hr', type: 'library', name: { en: 'HR handbook', ar: 'دليل الموارد البشرية' }, levels: lv(['Read', 'قراءة']), ceiling: 0 },
  { id: 'at_background', type: 'agent_type', name: { en: 'Background agents', ar: 'الوكلاء في الخلفية' }, levels: USE, ceiling: 0 },
  { id: 'at_workflow', type: 'agent_type', name: { en: 'Workflows', ar: 'سير العمل' }, levels: USE, ceiling: 0 },
  { id: 'au_pay', type: 'autonomy', name: { en: 'Payments autonomy', ar: 'استقلالية المدفوعات' }, levels: lv(['Ask a person', 'يطلب موافقة شخص'], ['Act and notify', 'ينفّذ ثم يُبلغ'], ['Act alone', 'ينفّذ وحده']), ceiling: 1 },
  { id: 'b_cap', type: 'budget', name: { en: 'Personal monthly cap', ar: 'الحد الشهري الشخصي' }, levels: lv(['500', '500'], ['2000', '2000'], ['5000', '5000'], ['20000', '20000']), ceiling: 2, teamAssignable: true },
  { id: 'ch_teams', type: 'channel', name: { en: 'Microsoft Teams', ar: 'Microsoft Teams' }, levels: USE, ceiling: 0 },
  { id: 'ch_email', type: 'channel', name: { en: 'Email', ar: 'البريد الإلكتروني' }, levels: USE, ceiling: 0 },
  { id: 'ch_slack', type: 'channel', name: { en: 'Slack', ar: 'Slack' }, levels: USE, ceiling: -1 },
  { id: 'x_zatca', type: 'external', name: { en: 'ZATCA e-invoice check', ar: 'فحص الفوترة الإلكترونية' }, levels: USE, ceiling: 0 },
  { id: 'w_build', type: 'right', name: { en: 'Build agents', ar: 'بناء الوكلاء' }, levels: USE, ceiling: 0 },
  { id: 'w_publish', type: 'right', name: { en: 'Publish agents', ar: 'نشر الوكلاء' }, levels: USE, ceiling: 0 },
  { id: 'w_share', type: 'right', name: { en: 'Share agents', ar: 'مشاركة الوكلاء' }, levels: lv(['Own team', 'الفريق نفسه'], ['Named groups', 'مجموعات محددة'], ['Organisation', 'المؤسسة كلها']), ceiling: 2 },
];

let seq = 0;
const as = (itemId: string, subject: Assignment['subject'], kind: Assignment['kind'], level: number, o: Partial<Assignment> = {}): Assignment =>
  ({ id: `as_${++seq}`, itemId, subject, kind, level, by: 'p_noura', at: ago(24 * (10 + seq)), ...o });
const g = (id: string) => ({ type: 'group' as const, id });
const p = (id: string) => ({ type: 'person' as const, id });

function assignments(): Assignment[] {
  return [
    as('m_gpt', g('g_fin_all'), 'grant', 0), as('c_sap', g('g_fin_all'), 'grant', 0), as('l_fin', g('g_fin_all'), 'grant', 0),
    as('ch_teams', g('g_fin_all'), 'grant', 0), as('b_cap', g('g_fin_all'), 'grant', 1), as('l_contracts', g('g_fin_all'), 'grant', 0),
    as('c_sap', g('g_fin_ap'), 'grant', 1), as('c_bank', g('g_fin_ap'), 'grant', 1, { at: ago(6 * 24) }), as('au_pay', g('g_fin_ap'), 'grant', 0),
    as('t_vendor', g('g_fin_vendor'), 'grant', 0, { by: 'p_sara' }), as('x_zatca', g('g_fin_ap'), 'grant', 0),
    as('c_bank', g('g_fin_approvers'), 'grant', 2), as('au_pay', g('g_fin_approvers'), 'grant', 1), as('b_cap', g('g_fin_approvers'), 'grant', 2),
    as('c_bank', g('g_treasury'), 'grant', 2, { off: true }),
    as('w_build', g('g_builders'), 'grant', 0), as('w_publish', g('g_builders'), 'grant', 0), as('w_share', g('g_builders'), 'grant', 1),
    as('m_claude', g('g_builders'), 'grant', 0), as('at_workflow', g('g_builders'), 'grant', 0), as('m_allam', g('g_builders'), 'grant', 0),
    as('m_gpt', g('g_ops_all'), 'grant', 0), as('c_sn', g('g_ops_all'), 'grant', 1), as('ch_teams', g('g_ops_all'), 'grant', 0),
    as('at_background', g('g_ops_all'), 'block', 0, { reason: { en: 'No background agents for Operations until the fleet review ends', ar: 'لا وكلاء في الخلفية للعمليات حتى انتهاء مراجعة الأسطول' } }),
    as('m_gpt', g('g_ppl_all'), 'grant', 0), as('c_wd', g('g_ppl_all'), 'grant', 1, { at: ago(26), by: 'p_reem' }), as('l_hr', g('g_ppl_all'), 'grant', 0),
    as('m_gpt', g('g_it_all'), 'grant', 0), as('m_claude', g('g_it_all'), 'grant', 0), as('c_sap', g('g_it_all'), 'grant', 0),
    as('c_sf', g('g_it_all'), 'grant', 1), as('c_sp', g('g_it_all'), 'grant', 1), as('ch_email', g('g_it_all'), 'grant', 0),
    as('t_email', p('p_faisal'), 'block', 0, { at: ago(8 * 24), reason: { en: 'Sent a supplier statement to the wrong address on 1 Dec', ar: 'أُرسل كشف حساب مورد إلى عنوان خاطئ في 1 ديسمبر' } }),
    as('c_bank', p('p_lama'), 'override', 0, { by: 'p_sara', reason: { en: 'Builds Invoice matcher, needs read only', ar: 'تبني مطابقة الفواتير وتحتاج القراءة فقط' } }),
    as('c_bank', p('p_hind'), 'grant', 2, { by: 'p_sara', at: ago(72), start: ago(72), end: ahead(5 * 24), reason: { en: 'Quarter close', ar: 'إقفال الربع' } }),
    as('b_cap', p('p_hind'), 'grant', 0, { end: ago(9 * 24), start: ago(40 * 24), reason: { en: 'Budget pilot', ar: 'تجربة الميزانية' } }),
    as('w_build', p('p_fde_ali'), 'grant', 0, { end: ahead(22 * 24), reason: { en: 'Riyadh Finance rollout', ar: 'إطلاق مالية الرياض' } }),
    as('m_gpt', g('g_auditors'), 'grant', 0),
  ];
}

/* Things people own or hold (A2.5, A2.9). */
const hd = (id: string, kind: Holding['kind'], en: string, ar: string, holderId: string | null, o: Partial<Holding> = {}): Holding =>
  ({ id, kind, name: { en, ar }, holderId, ...o });

function holdings(): Holding[] {
  const agents = AGENTS.map((a) => (a.ownerId === 'p_mansour'
    ? hd(`h_${a.id}`, 'agent', a.name.en, a.name.ar, null, { agentId: a.id, formerId: 'p_mansour', paused: true })
    : hd(`h_${a.id}`, 'agent', a.name.en, a.name.ar, a.ownerId, { agentId: a.id })));
  return [
    ...agents,
    hd('d_2291', 'decision', 'Pay invoice batch 2291', 'سداد دفعة الفواتير 2291', 'p_sara', { agentId: 'a_invoice', due: ahead(5), detail: { en: '38 invoices, SAR 184,300.00', ar: '38 فاتورة، 184,300.00 ر.س' } }),
    hd('d_vbank', 'decision', 'Change bank account for Al Rajhi Steel', 'تغيير الحساب البنكي لشركة الراجحي للحديد', 'p_sara', { agentId: 'a_vendor', due: ahead(20) }),
    hd('d_p2p', 'decision', 'Release Procure to pay run 118', 'إطلاق تشغيل من الشراء إلى السداد 118', 'p_sara', { agentId: 'a_p2p', due: ahead(30) }),
    hd('d_accr', 'decision', 'Approve December accruals', 'اعتماد استحقاقات ديسمبر', 'p_hind', { agentId: 'a_close', due: ahead(52) }),
    hd('d_exp', 'decision', 'Reject 3 out-of-policy expense claims', 'رفض 3 مطالبات مصروفات مخالفة', 'p_hind', { agentId: 'a_expense', due: ahead(8) }),
    hd('d_dup', 'decision', 'Hold duplicate invoice from Gulf Cables', 'تعليق فاتورة مكررة من الخليج للكابلات', 'p_faisal', { agentId: 'a_invoice', due: ahead(3) }),
    hd('d_fx', 'decision', 'Approve USD transfer to Siemens', 'اعتماد تحويل بالدولار إلى سيمنس', 'p_yousef', { agentId: 'a_p2p', due: ahead(26) }),
    hd('d_nda', 'decision', 'Sign NDA with Najm Logistics', 'توقيع اتفاقية سرية مع نجم للخدمات اللوجستية', 'p_hind', { agentId: 'a_contract', movedFrom: 'p_mansour', movedAt: ago(170), due: ahead(10) }),
    hd('d_msa', 'decision', 'Accept MSA changes from Elm', 'قبول تعديلات اتفاقية الخدمات مع علم', 'p_hind', { agentId: 'a_contract', movedFrom: 'p_mansour', movedAt: ago(170), due: ago(2) }),
    hd('sr_bank', 'scope_request', 'Bank API release for Invoice matcher', 'إطلاق المدفوعات عبر واجهة البنك لمطابقة الفواتير', 'p_sara', { agentId: 'a_invoice', detail: { en: 'Requested 2 Dec, ends 31 Mar', ar: 'طُلب في 2 ديسمبر، ينتهي 31 مارس' } }),
    hd('sr_wd', 'scope_request', 'Workday write for Leave requests', 'الكتابة في Workday لطلبات الإجازة', 'p_reem', { agentId: 'a_leave' }),
    hd('sh_inv', 'share', 'Invoice matcher shared with Accounts payable', 'مشاركة مطابقة الفواتير مع الحسابات الدائنة', 'p_sara', { agentId: 'a_invoice' }),
    hd('sh_p2p', 'share', 'Procure to pay shared with Treasury', 'مشاركة من الشراء إلى السداد مع الخزينة', 'p_sara', { agentId: 'a_p2p' }),
    hd('sc_inv', 'schedule', 'Invoice matcher, daily 06:00', 'مطابقة الفواتير، يوميًا 06:00', 'p_sara', { agentId: 'a_invoice' }),
    hd('sc_acc', 'schedule', 'Access reviews, first Sunday of the quarter', 'مراجعات الوصول، أول أحد في الربع', 'p_omar', { agentId: 'a_access' }),
    hd('ap_50k', 'approval', 'Approver for payments over SAR 50,000.00', 'معتمِد المدفوعات فوق 50,000.00 ر.س', 'p_sara'),
    hd('ap_vendor', 'approval', 'Approver for new vendors', 'معتمِد الموردين الجدد', 'p_yousef'),
    hd('cn_bank', 'connector', 'Bank API (SNB)', 'واجهة البنك (الأهلي)', 'p_sara'),
    hd('cn_sap', 'connector', 'SAP S/4HANA', 'SAP S/4HANA', 'p_omar'),
    hd('cn_sf', 'connector', 'Salesforce', 'Salesforce', 'p_omar'),
    hd('cn_sn', 'connector', 'ServiceNow', 'ServiceNow', 'p_bader'),
    hd('lb_legal', 'library', 'Legal playbook', 'دليل الشؤون القانونية', null, { formerId: 'p_mansour' }),
    hd('lb_fin', 'library', 'Finance policies', 'سياسات المالية', 'p_hind'),
    hd('tl_docu', 'tool', 'DocuSign envelope', 'مظروف DocuSign', null, { formerId: 'p_mansour' }),
    hd('sp_legal', 'scope', 'Legal drafting scope', 'نطاق الصياغة القانونية', null, { formerId: 'p_mansour' }),
    hd('gr_legal', 'group', 'Contract reviewers', 'مراجعو العقود', null, { formerId: 'p_mansour' }),
    hd('ak_contracts', 'api_key', 'Contracts webhook key', 'مفتاح إشعارات العقود', null, { formerId: 'p_mansour', detail: { en: 'Last used 6 days ago', ar: 'آخر استخدام قبل 6 أيام' } }),
    hd('ak_fleet', 'api_key', 'Telematics ingest key', 'مفتاح استقبال بيانات التتبع', 'p_khalid'),
  ];
}

function history(): ChangeRecord[] {
  return [
    { id: 'CH-4108', title: { en: 'Gave People, everyone Workday read and write', ar: 'منح الموارد البشرية، الجميع القراءة والكتابة في Workday' }, by: 'p_reem', at: ago(26), itemIds: ['c_wd'], subjects: [g('g_ppl_all')], kind: 'assignment', gains: 0, losses: 0 },
    { id: 'CH-4102', title: { en: 'Turned off Treasury assignments: removed from Entra ID', ar: 'إيقاف تعيينات الخزينة: حُذفت من Entra ID' }, by: 'system', at: ago(46), itemIds: ['c_bank'], subjects: [g('g_treasury')], kind: 'assignment', gains: 0, losses: 1 },
    { id: 'CH-4097', title: { en: 'Removed Workday write from People, everyone', ar: 'إزالة الكتابة في Workday من الموارد البشرية، الجميع' }, by: 'p_noura', at: ago(50), itemIds: ['c_wd'], subjects: [g('g_ppl_all')], kind: 'assignment', gains: 0, losses: 25, supersededBy: 'CH-4108' },
    { id: 'CH-4090', title: { en: 'Temporary Bank API release for Hind Alzahrani', ar: 'إطلاق مؤقت للمدفوعات عبر واجهة البنك لهند الزهراني' }, by: 'p_sara', at: ago(72), itemIds: ['c_bank'], subjects: [p('p_hind')], kind: 'assignment', gains: 1, losses: 0 },
    { id: 'CH-4071', title: { en: 'Gave Accounts payable Bank API: prepare payments', ar: 'منح الحسابات الدائنة تجهيز المدفوعات عبر واجهة البنك' }, by: 'p_noura', at: ago(6 * 24), itemIds: ['c_bank'], subjects: [g('g_fin_ap')], kind: 'assignment', gains: 2, losses: 0 },
    { id: 'CH-4066', title: { en: 'Blocked Send external email for Faisal Alshehri', ar: 'حظر إرسال البريد الخارجي لفيصل الشهري' }, by: 'p_noura', at: ago(8 * 24), itemIds: ['t_email'], subjects: [p('p_faisal')], kind: 'assignment', gains: 0, losses: 1 },
    { id: 'CH-4052', title: { en: 'Added 3 people to Month-end close', ar: 'إضافة 3 أشخاص إلى فريق إقفال الشهر' }, by: 'p_hind', at: ago(12 * 24), itemIds: [], subjects: [g('g_close')], kind: 'membership', gains: 3, losses: 0 },
    { id: 'CH-4031', title: { en: 'Made Sara Alotaibi team admin for Finance', ar: 'تعيين سارة العتيبي مسؤولة فريق المالية' }, by: 'p_noura', at: ago(30 * 24), itemIds: [], subjects: [p('p_sara')], kind: 'role', gains: 1, losses: 0 },
    { id: 'CH-4020', title: { en: 'Blocked background agents for Operations, everyone', ar: 'حظر الوكلاء في الخلفية للعمليات، الجميع' }, by: 'p_noura', at: ago(34 * 24), itemIds: ['at_background'], subjects: [g('g_ops_all')], kind: 'building', gains: 0, losses: 58 },
  ];
}

const sync = (): DirectorySync => ({
  provider: 'Entra ID', protocol: 'OIDC, SCIM', lastSuccess: ago(0.1), lastAttempt: ago(0.1), status: 'ok', alertAfterMin: 60, people: 186, groups: 8,
  errors: [
    { id: 'se_3', at: ago(46), message: { en: 'Treasury was removed in Entra ID. Its assignment is off and kept for review.', ar: 'حُذفت مجموعة الخزينة في Entra ID. أُوقف تعيينها وحُفظ للمراجعة.' } },
    { id: 'se_2', at: ago(98), message: { en: 'Entra ID removed Omar Alqahtani from IT admins. He keeps admin through a direct grant.', ar: 'أزال Entra ID عمر القحطاني من مسؤولي تقنية المعلومات. يبقى مسؤولًا عبر منح مباشر.' } },
    { id: 'se_1', at: ago(170), message: { en: 'Mansour Alharthi was disabled in Entra ID. 2 waiting decisions moved to Hind Alzahrani.', ar: 'عُطّل حساب منصور الحارثي في Entra ID. نُقل قراران بانتظار الاعتماد إلى هند الزهراني.' } },
  ],
});

const building = (): BuildingRights => ({
  subjects: [
    { id: 'g_builders', type: 'group', name: { en: 'Agent builders', ar: 'بناة الوكلاء' }, members: 4 },
    { id: 'g_fin_all', type: 'group', name: { en: 'Finance, everyone', ar: 'المالية، الجميع' }, members: 51, teamId: 't_fin' },
    { id: 'g_ops_all', type: 'group', name: { en: 'Operations, everyone', ar: 'العمليات، الجميع' }, members: 62, teamId: 't_ops' },
    { id: 'g_ppl_all', type: 'group', name: { en: 'People, everyone', ar: 'الموارد البشرية، الجميع' }, members: 25, teamId: 't_ppl' },
    { id: 'g_it_all', type: 'group', name: { en: 'IT, everyone', ar: 'تقنية المعلومات، الجميع' }, members: 33, teamId: 't_it' },
    { id: 'p_fde_ali', type: 'person', name: { en: 'Ali Hassan', ar: 'علي حسن' }, members: 1 },
  ],
  values: {
    g_builders: { build: true, share: 'named', pub_teams: true, pub_email: true, pub_web: true, type_assistant: true, type_task: true, type_workflow: true, trig_schedule: true, trig_background: true, svc_identity: null },
    g_fin_all: { build: null, share: 'team', pub_teams: true, pub_email: null, pub_web: true, type_assistant: true, type_task: true, type_workflow: null, trig_schedule: true, trig_background: null, svc_identity: null },
    g_ops_all: { build: null, share: 'team', pub_teams: true, pub_email: null, pub_web: true, type_assistant: true, type_task: true, type_workflow: null, trig_schedule: true, trig_background: null, svc_identity: null },
    g_ppl_all: { build: null, share: 'team', pub_teams: true, pub_email: null, pub_web: true, type_assistant: true, type_task: null, type_workflow: null, trig_schedule: null, trig_background: null, svc_identity: null },
    g_it_all: { build: null, share: 'org', pub_teams: true, pub_email: true, pub_web: true, type_assistant: true, type_task: true, type_workflow: true, trig_schedule: true, trig_background: true, svc_identity: true },
    p_fde_ali: { build: true, share: 'team', pub_teams: null, pub_email: null, pub_web: null, type_assistant: true, type_task: true, type_workflow: true, trig_schedule: true, trig_background: null, svc_identity: null },
  },
  sources: {
    g_ops_all: { trig_background: { source: 'block', text: { en: 'Blocked for Operations until the fleet review ends', ar: 'محظور للعمليات حتى انتهاء مراجعة الأسطول' } } },
    p_fde_ali: { build: { source: 'temporary', text: { en: 'Engagement Riyadh Finance rollout, ends in 22 days. No approval rights.', ar: 'مهمة إطلاق مالية الرياض، تنتهي بعد 22 يومًا. دون صلاحية اعتماد.' } } },
    g_it_all: { svc_identity: { source: 'override', text: { en: 'Set by Noura Alharbi for the platform team', ar: 'ضبطته نورة الحربي لفريق المنصة' } } },
  },
  approvalRules: [
    { id: 'risk', name: { en: 'Uses a high-risk tool', ar: 'يستخدم أداة عالية المخاطر' }, on: true },
    { id: 'org', name: { en: 'Shared with the whole organisation', ar: 'مشارك مع المؤسسة كلها' }, on: true },
    { id: 'external', name: { en: 'Publishes to an external channel', ar: 'يُنشر في قناة خارجية' }, on: true },
    { id: 'svc', name: { en: 'Runs with a service identity', ar: 'يعمل بهوية خدمة' }, on: true },
    { id: 'team_admin_org', name: { en: 'Team admins may approve organisation-wide publishing', ar: 'يمكن لمسؤولي الفرق اعتماد النشر على مستوى المؤسسة' }, on: false },
  ],
  keptLive: [
    { agentId: 'a_leave', personId: 'p_nasser', since: ago(70) },
    { agentId: 'a_payroll', personId: 'p_nasser', since: ago(70) },
  ],
});

/** What each agent's scope and policy allow, for the effective permission explainer (S21). */
export const CHECK_ACTIONS: CheckAction[] = [
  { id: 'x_release', agentId: 'a_invoice', name: { en: 'Release a payment batch', ar: 'إطلاق دفعة سداد' }, itemId: 'c_bank' },
  { id: 'x_prepare', agentId: 'a_invoice', name: { en: 'Prepare a payment batch', ar: 'تجهيز دفعة سداد' }, itemId: 'c_bank' },
  { id: 'x_post', agentId: 'a_close', name: { en: 'Post journal entries in SAP', ar: 'ترحيل القيود في SAP' }, itemId: 'c_sap' },
  { id: 'x_reply', agentId: 'a_tickets', name: { en: 'Email the requester', ar: 'مراسلة مقدم الطلب بالبريد' }, itemId: 't_email' },
  { id: 'x_balance', agentId: 'a_leave', name: { en: 'Update a leave balance in Workday', ar: 'تحديث رصيد إجازة في Workday' }, itemId: 'c_wd' },
  { id: 'x_vendor', agentId: 'a_vendor', name: { en: 'Create a vendor record', ar: 'إنشاء سجل مورد' }, itemId: 't_vendor' },
];
/** Level the action needs from its item. */
export const ACTION_LEVEL: Record<string, number> = { x_release: 2, x_prepare: 1, x_post: 1, x_reply: 0, x_balance: 1, x_vendor: 0 };
/** Highest level the agent's configured scope allows per item. */
export const AGENT_SCOPE: Record<string, Record<string, number>> = {
  a_invoice: { c_bank: 2, c_sap: 1 }, a_close: { c_sap: 1 }, a_tickets: { c_sn: 1 }, a_leave: { c_wd: 1 }, a_vendor: { c_sap: 1, t_vendor: 0 },
};
/** Team scope ceilings that are narrower than the baseline. */
export const TEAM_SCOPE: Record<string, Record<string, number>> = { t_ops: { t_email: -1 }, t_fin: { c_bank: 2 } };
/** Policies that hold an action for a person. */
export const POLICY: Record<string, { en: string; ar: string }> = {
  x_release: { en: 'Two approvers for payments over SAR 50,000.00', ar: 'اعتماد شخصين للمدفوعات فوق 50,000.00 ر.س' },
  x_post: { en: 'Controller approves journal entries', ar: 'تعتمد المراقبة المالية القيود' },
};
export const TEAM_BUDGET: Record<string, { name: { en: string; ar: string }; left: number }> = {
  t_fin: { name: { en: 'Finance team budget', ar: 'ميزانية فريق المالية' }, left: 11420 },
  t_ops: { name: { en: 'Operations team budget', ar: 'ميزانية فريق العمليات' }, left: 3880 },
  t_ppl: { name: { en: 'People team budget', ar: 'ميزانية فريق الموارد البشرية' }, left: 6150 },
  t_it: { name: { en: 'IT team budget', ar: 'ميزانية فريق تقنية المعلومات' }, left: 9200 },
  t_legal: { name: { en: 'Legal team budget', ar: 'ميزانية فريق الشؤون القانونية' }, left: 2000 },
};

/** The store. Mutations change it in place so the session keeps them. */
export const db = {
  people: people(),
  groups: [
    ...GROUPS.map((x): PeopleGroup => ({
      ...x, teamId: teamOf[x.id], kind: x.id.endsWith('_all') ? 'department' : 'custom', ownerIds: [x.ownerId], createdAt: ago(2000),
      memberIds: [...x.memberIds, ...(x.id === 'g_fin_all' ? range('fin', 46) : x.id === 'g_ops_all' ? range('ops', 58) : x.id === 'g_ppl_all' ? range('ppl', 22) : x.id === 'g_it_all' ? range('it', 30) : [])],
    })),
    ...extraGroups,
  ],
  teams: TEAMS.map((x) => ({ ...x, adminIds: [...x.adminIds] })),
  assignments: assignments(),
  holdings: holdings(),
  history: history(),
  sync: sync(),
  building: building(),
};

function range(prefix: string, n: number) {
  return Array.from({ length: n }, (_, i) => `p_${prefix}_${String(i + 1).padStart(3, '0')}`);
}
