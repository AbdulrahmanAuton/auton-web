import type {
  AccessGrant, AuditEntry, Invite, LinkCheck, OrgContact, RunIdentity, SessionDevice, SsoConnection,
} from './types';

const H = 3600e3;
const ago = (h: number) => new Date(Date.now() - h * H).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * H).toISOString();

/** Email domains Auton knows, for discovery on the sign-in page. auton.ai signs FDEs in with Auton's own SSO (F1.1). */
export const DOMAINS: Record<string, string> = {
  'riyadhfinance.sa': 'org_rf',
  'rf.com.sa': 'org_rf',
  'jeddahops.sa': 'org_jo',
  'najdpilot.sa': 'org_np',
};
export const AUTON_DOMAIN = 'auton.ai';

/** Who to contact when an account is not set up or disabled (M1.3). */
export const CONTACTS: OrgContact[] = [
  { orgId: 'org_rf', name: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, title: { en: 'Head of IT governance', ar: 'رئيسة حوكمة تقنية المعلومات' }, email: 'it-help@riyadhfinance.sa' },
  { orgId: 'org_jo', name: { en: 'Rakan Alsaif', ar: 'راكان السيف' }, title: { en: 'IT service manager', ar: 'مدير خدمات تقنية المعلومات' }, email: 'servicedesk@jeddahops.sa' },
  { orgId: 'org_np', name: { en: 'Lulwa Alfaraj', ar: 'لولوة الفرج' }, title: { en: 'Pilot lead', ar: 'قائدة التجربة' }, email: 'pilot@najdpilot.sa' },
];

/** Deep links whose item is gone, for the landing check after sign-in (M1.8). Anything else opens. */
export const LINKS: Record<string, LinkCheck> = {
  '/decisions/d_4471': { kind: 'decided', by: { en: 'Omar Alqahtani', ar: 'عمر القحطاني' }, at: ago(2.4) },
  '/decisions/d_4402': { kind: 'deleted', at: ago(26) },
  '/agents/a_payroll': { kind: 'hidden' },
};

export const INVITES: Invite[] = [
  { token: 'inv_7Hq2', orgId: 'org_rf', email: 'abeer@riyadhfinance.sa', name: { en: 'Abeer Alrashid', ar: 'عبير الراشد' }, invitedBy: { en: 'Khalid Almutairi', ar: 'خالد المطيري' }, at: ago(20), expiresAt: ahead(6 * 24), status: 'valid', personId: 'p_abeer' },
  { token: 'inv_X81k', orgId: 'org_rf', email: 'rawan@riyadhfinance.sa', name: { en: 'Rawan Alqurashi', ar: 'روان القرشي' }, invitedBy: { en: 'Sara Alotaibi', ar: 'سارة العتيبي' }, at: ago(15 * 24), expiresAt: ago(8 * 24), status: 'expired' },
  { token: 'inv_P0aZ', orgId: 'org_rf', email: 'faisal@riyadhfinance.sa', name: { en: 'Faisal Alshehri', ar: 'فيصل الشهري' }, invitedBy: { en: 'Sara Alotaibi', ar: 'سارة العتيبي' }, at: ago(60 * 24), expiresAt: ago(53 * 24), status: 'used', personId: 'p_faisal' },
  { token: 'inv_R3vk', orgId: 'org_rf', email: 'majed@riyadhfinance.sa', name: { en: 'Majed Alenezi', ar: 'ماجد العنزي' }, invitedBy: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, at: ago(3 * 24), expiresAt: ahead(4 * 24), status: 'revoked' },
];

export const DEVICES: SessionDevice[] = [
  { id: 's_1', personId: '*', browser: 'Chrome 143', os: 'macOS', city: { en: 'Riyadh', ar: 'الرياض' }, kind: 'browser', signedInAt: ago(2.1), lastActiveAt: ago(0), endsAt: ahead(9.9), current: true },
  { id: 's_2', personId: '*', browser: 'Safari', os: 'iPhone', city: { en: 'Riyadh', ar: 'الرياض' }, kind: 'phone', signedInAt: ago(26), lastActiveAt: ago(5.5), endsAt: ahead(1.2) },
  { id: 's_3', personId: '*', browser: 'Microsoft Teams', os: 'Windows', city: { en: 'Riyadh', ar: 'الرياض' }, kind: 'teams', signedInAt: ago(30), lastActiveAt: ago(0.4), endsAt: ahead(6) },
  { id: 's_4', personId: '*', browser: 'Edge 142', os: 'Windows', city: { en: 'Jeddah', ar: 'جدة' }, kind: 'browser', signedInAt: ago(8), lastActiveAt: ago(7.6), endsAt: ahead(0.3) },
];

export const SSO: SsoConnection[] = [
  {
    orgId: 'org_rf', provider: 'entra', providerName: 'Microsoft Entra ID', protocol: 'oidc', health: 'connected',
    issuer: 'https://login.microsoftonline.com/7f3c1d2e-9a41-4b6f-a8d2-1c5e0b9f4a77/v2.0',
    clientId: 'b41f6c2a-0e7d-4d39-9c11-5a2e8f73d604',
    redirectUri: 'https://riyadhfinance.auton.ai/auth/callback',
    certificate: { thumbprint: '3F:A9:12:7C:E4:0B:88:5D', expiresAt: ahead(9 * 24) },
    secretExpiresAt: ahead(142 * 24),
    lastTest: { at: ago(49), by: { en: 'Omar Alqahtani', ar: 'عمر القحطاني' }, passed: true },
    domains: [
      { domain: 'riyadhfinance.sa', status: 'verified', verifiedAt: ago(140 * 24), txt: 'auton-verify=rf-8c21f0a4d9', addedBy: { en: 'Noura Alharbi', ar: 'نورة الحربي' } },
      { domain: 'rf.com.sa', status: 'pending', txt: 'auton-verify=rf-1b7e93c055', addedBy: { en: 'Omar Alqahtani', ar: 'عمر القحطاني' } },
    ],
    provisioning: 'scim',
    scim: { tokenId: 'scim_tok_4f2a…9e1c', tokenCreatedAt: ago(140 * 24), lastSyncAt: ago(0.3), people: 214, groups: 18, errors: 1 },
    policy: { idleMinutes: 30, maxHours: 12, reauthMinutes: 15 },
    mappings: [
      { id: 'm_1', group: 'Auton-Admins', groupId: 'grp_9a1f', role: 'admin', members: 2, status: 'ok', syncedAt: ago(0.3) },
      { id: 'm_2', group: 'Auton-Builders', groupId: 'grp_3c72', role: 'builder', members: 4, status: 'ok', syncedAt: ago(0.3) },
      { id: 'm_3', group: 'Dept-Heads', groupId: 'grp_77d0', role: 'team_admin', members: 4, status: 'ok', syncedAt: ago(0.3) },
      { id: 'm_4', group: 'Internal-Audit', groupId: 'grp_a018', role: 'auditor', members: 1, status: 'ok', syncedAt: ago(0.3) },
      { id: 'm_5', group: 'Finance-Approvers-2023', groupId: 'grp_51be', role: 'team_admin', members: 0, status: 'deleted', syncedAt: ago(0.3) },
      { id: 'm_6', group: 'IT-Platform', groupId: 'grp_0d4e', role: 'builder', members: 3, status: 'renamed', renamedTo: 'IT-Platform-Engineering', syncedAt: ago(0.3) },
    ],
    events: [
      { id: 'e_1', personName: { en: 'Abeer Alrashid', ar: 'عبير الراشد' }, email: 'abeer@riyadhfinance.sa', change: 'created', source: 'scim', at: ago(20) },
      { id: 'e_2', personName: { en: 'Dana Aljuhani', ar: 'دانة الجهني' }, email: 'dana@riyadhfinance.sa', change: 'suspended', source: 'scim', at: ago(31), detail: { en: 'Disabled in Microsoft Entra ID', ar: 'عُطّل في Microsoft Entra ID' } },
      { id: 'e_3', personName: { en: 'Mansour Alharthi', ar: 'منصور الحارثي' }, email: 'mansour@riyadhfinance.sa', change: 'deactivated', source: 'first_sign_in', at: ago(38 * 24), detail: { en: 'Created at first sign-in, removed by an admin', ar: 'أُنشئ عند أول دخول، وأزاله مسؤول' } },
      { id: 'e_4', personName: { en: 'Turki Alanazi', ar: 'تركي العنزي' }, email: 'turki@riyadhfinance.sa', change: 'updated', source: 'scim', at: ago(52), detail: { en: 'Added to Auton-Builders', ar: 'أُضيف إلى Auton-Builders' } },
      { id: 'e_5', personName: { en: 'Yara Almalki', ar: 'يارا المالكي' }, email: 'yara.almalki@riyadhfinance.sa', change: 'failed', source: 'scim', at: ago(3), detail: { en: 'Email already used by another person', ar: 'البريد مستخدم لشخص آخر' } },
      { id: 'e_6', personName: { en: 'Bader Alyami', ar: 'بدر اليامي' }, email: 'bader@riyadhfinance.sa', change: 'first_sign_in', source: 'first_sign_in', at: ago(64 * 24) },
    ],
    breakGlass: [
      { id: 'bg_1', account: 'breakglass-1@riyadhfinance.sa', holder: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, factor: { en: 'Security key', ar: 'مفتاح أمان' }, lastUsedAt: ago(58 * 24), status: 'ready' },
      { id: 'bg_2', account: 'breakglass-2@riyadhfinance.sa', holder: { en: 'Omar Alqahtani', ar: 'عمر القحطاني' }, factor: { en: 'Authenticator code', ar: 'رمز تطبيق المصادقة' }, status: 'ready' },
    ],
  },
  {
    orgId: 'org_jo', provider: 'okta', providerName: 'Okta', protocol: 'saml', health: 'connected',
    issuer: 'http://www.okta.com/exk9jeddahops', clientId: 'auton-jeddahops', redirectUri: 'https://jeddahops.auton.ai/auth/saml/acs',
    metadataUrl: 'https://jeddahops.okta.com/app/exk9/sso/saml/metadata',
    certificate: { thumbprint: '91:0C:6B:2E:77:D1:4A:F3', expiresAt: ahead(300 * 24) }, secretExpiresAt: ahead(300 * 24),
    lastTest: { at: ago(6 * 24), by: { en: 'Rakan Alsaif', ar: 'راكان السيف' }, passed: true },
    domains: [{ domain: 'jeddahops.sa', status: 'verified', verifiedAt: ago(90 * 24), txt: 'auton-verify=jo-55aa', addedBy: { en: 'Rakan Alsaif', ar: 'راكان السيف' } }],
    provisioning: 'first_sign_in',
    scim: { tokenId: '', tokenCreatedAt: ago(0), lastSyncAt: ago(0), people: 0, groups: 0, errors: 0 },
    policy: { idleMinutes: 60, maxHours: 12, reauthMinutes: 30 }, mappings: [], events: [], breakGlass: [],
  },
];

export const RUN_IDENTITY: RunIdentity = {
  lifeMinutes: 15, issued24h: 2412, refused24h: 3, checkedAt: ago(0.02),
  exceptions: [
    { id: 'x_1', agentId: 'a_close', agentName: { en: 'Month-end close', ar: 'إقفال نهاية الشهر' }, owner: { en: 'Hind Alzahrani', ar: 'هند الزهراني' }, access: { en: 'Finance ledger, read and post accruals', ar: 'دفتر المالية، قراءة وترحيل الاستحقاقات' }, scope: { en: 'SAP S/4HANA, company code 1000', ar: 'SAP S/4HANA، رمز الشركة 1000' }, approvedAt: ago(12 * 24), expiresAt: ahead(18 * 24) },
    { id: 'x_2', agentId: 'a_access', agentName: { en: 'Access reviews', ar: 'مراجعات الوصول' }, owner: { en: 'Omar Alqahtani', ar: 'عمر القحطاني' }, access: { en: 'Read every user and role', ar: 'قراءة جميع المستخدمين والأدوار' }, scope: { en: 'Salesforce, SAP S/4HANA', ar: 'Salesforce و SAP S/4HANA' }, approvedAt: ago(40 * 24), expiresAt: ahead(3 * 24) },
  ],
  refusals: [
    { id: 'rf_1', runId: 'run_8f21c4', agentName: { en: 'Payroll variance', ar: 'فروقات الرواتب' }, actingFor: { en: 'Dana Aljuhani', ar: 'دانة الجهني' }, reason: { en: 'Renewal refused: Dana Aljuhani is suspended', ar: 'رُفض التجديد: حساب دانة الجهني موقوف' }, at: ago(1.2) },
    { id: 'rf_2', runId: 'run_7c09aa', agentName: { en: 'Leave requests', ar: 'طلبات الإجازة' }, actingFor: { en: 'Dana Aljuhani', ar: 'دانة الجهني' }, reason: { en: 'Renewal refused: Dana Aljuhani is suspended', ar: 'رُفض التجديد: حساب دانة الجهني موقوف' }, at: ago(1.3) },
    { id: 'rf_3', runId: 'run_61de02', agentName: { en: 'Invoice matcher', ar: 'مطابقة الفواتير' }, actingFor: { en: 'Faisal Alshehri', ar: 'فيصل الشهري' }, reason: { en: 'Identity used for a second run', ar: 'استُخدمت الهوية لتشغيل ثانٍ' }, at: ago(9) },
  ],
};

export const SSO_HISTORY: AuditEntry[] = [
  { id: 'l_1', at: ago(49), actor: { en: 'Omar Alqahtani', ar: 'عمر القحطاني' }, actorKind: 'person', sentence: { en: 'Omar Alqahtani tested sign-in. All 5 steps passed.', ar: 'اختبر عمر القحطاني الدخول، ونجحت الخطوات الخمس.' } },
  { id: 'l_2', at: ago(72), actor: { en: 'Auton', ar: 'Auton' }, actorKind: 'person', sentence: { en: 'Alert sent to 2 admins: signing certificate expires in 14 days.', ar: 'أُرسل تنبيه إلى مسؤولَين: تنتهي شهادة التوقيع بعد 14 يومًا.' } },
  { id: 'l_3', at: ago(9 * 24), actor: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, actorKind: 'person', sentence: { en: 'Noura Alharbi changed idle timeout from 60 to 30 minutes.', ar: 'غيّرت نورة الحربي مهلة الخمول من 60 إلى 30 دقيقة.' }, reason: { en: 'Internal audit finding IA-2026-14', ar: 'ملاحظة التدقيق الداخلي IA-2026-14' } },
  { id: 'l_4', at: ago(58 * 24), actor: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, actorKind: 'person', sentence: { en: 'Noura Alharbi signed in with the emergency route. Omar Alqahtani was told.', ar: 'دخلت نورة الحربي عبر مسار الطوارئ، وأُبلغ عمر القحطاني.' }, reason: { en: 'Microsoft Entra ID outage, incident INC-0412', ar: 'انقطاع Microsoft Entra ID، الحادثة INC-0412' } },
  { id: 'l_5', at: ago(140 * 24), actor: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, actorKind: 'person', sentence: { en: 'Noura Alharbi turned on sign-in with Microsoft Entra ID.', ar: 'فعّلت نورة الحربي الدخول عبر Microsoft Entra ID.' } },
];

/** FDE names that are not people in the customer directory. */
const ALI = { en: 'Ali Hassan', ar: 'علي حسن' };
const HAMZA = { en: 'Hamza Alawi', ar: 'حمزة العلوي' };

export const GRANTS: AccessGrant[] = [
  {
    id: 'g_rf', fdeId: 'p_fde_ali', fdeName: ALI, orgId: 'org_rf', days: 14, requestedAt: ago(13 * 24), status: 'granted',
    scope: { en: 'Build and test Finance agents', ar: 'بناء وكلاء المالية واختبارها' },
    reason: { en: 'Invoice matching rollout, phase 2', ar: 'المرحلة الثانية من إطلاق مطابقة الفواتير' },
    decidedBy: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, decidedAt: ago(12.8 * 24), startsAt: ago(12.8 * 24), endsAt: ahead(2 * 24 + 5), actions: 312,
    extension: { days: 7, reason: { en: 'Payment batch tests move to next week', ar: 'تأجّلت اختبارات دفعات السداد إلى الأسبوع القادم' }, requestedAt: ago(3), status: 'pending' },
  },
  {
    id: 'g_jo', fdeId: 'p_fde_ali', fdeName: ALI, orgId: 'org_jo', days: 30, requestedAt: ago(21 * 24), status: 'granted',
    scope: { en: 'Connect ServiceNow and tune ticket triage', ar: 'ربط ServiceNow وضبط فرز التذاكر' },
    reason: { en: 'Service desk onboarding', ar: 'تهيئة مكتب الخدمة' },
    decidedBy: { en: 'Rakan Alsaif', ar: 'راكان السيف' }, decidedAt: ago(20 * 24), startsAt: ago(20 * 24), endsAt: ahead(10 * 24), actions: 128,
  },
  {
    id: 'g_np', fdeId: 'p_fde_ali', fdeName: ALI, orgId: 'org_np', days: 7, requestedAt: ago(3), status: 'pending',
    scope: { en: 'Set up the pilot workspace', ar: 'إعداد مساحة العمل التجريبية' },
    reason: { en: 'Pilot kick-off on 14 Dec', ar: 'انطلاق التجربة في 14 ديسمبر' },
  },
  {
    id: 'g_jo_old', fdeId: 'p_fde_ali', fdeName: ALI, orgId: 'org_jo', days: 7, requestedAt: ago(40 * 24), status: 'declined',
    scope: { en: 'Fleet maintenance discovery', ar: 'استكشاف صيانة الأسطول' }, reason: { en: 'Workflow mapping', ar: 'رسم مسارات العمل' },
    decidedBy: { en: 'Rakan Alsaif', ar: 'راكان السيف' }, decidedAt: ago(39 * 24), adminReason: { en: 'Fleet project starts in January', ar: 'يبدأ مشروع الأسطول في يناير' },
  },
  {
    id: 'g_np_old', fdeId: 'p_fde_ali', fdeName: ALI, orgId: 'org_np', days: 14, requestedAt: ago(30 * 24), status: 'revoked',
    scope: { en: 'Leave requests agent', ar: 'وكيل طلبات الإجازة' }, reason: { en: 'HR pilot', ar: 'تجربة الموارد البشرية' },
    decidedBy: { en: 'Lulwa Alfaraj', ar: 'لولوة الفرج' }, decidedAt: ago(8 * 24), startsAt: ago(29 * 24), endsAt: ago(8 * 24), actions: 64,
    adminReason: { en: 'Pilot paused until budget approval', ar: 'أُوقفت التجربة حتى اعتماد الميزانية' },
    drafts: [
      { id: 'd_1', title: { en: 'Leave requests, version 2.4', ar: 'طلبات الإجازة، الإصدار 2.4' }, kind: { en: 'Agent draft', ar: 'مسودة وكيل' }, savedAt: ago(8.1 * 24) },
      { id: 'd_2', title: { en: 'Raise leave approval limit to 10 days', ar: 'رفع حد اعتماد الإجازة إلى 10 أيام' }, kind: { en: 'Production change request, withdrawn', ar: 'طلب تغيير في الإنتاج، سُحب' }, savedAt: ago(8.2 * 24) },
      { id: 'd_3', title: { en: 'Arabic eval set, 40 cases', ar: 'مجموعة تقييم عربية، 40 حالة' }, kind: { en: 'Eval set draft', ar: 'مسودة مجموعة تقييم' }, savedAt: ago(9 * 24) },
    ],
  },
  {
    id: 'g_rf_old', fdeId: 'p_fde_ali', fdeName: ALI, orgId: 'org_rf', days: 14, requestedAt: ago(60 * 24), status: 'expired',
    scope: { en: 'Discovery workshops, Finance', ar: 'ورش الاستكشاف، المالية' }, reason: { en: 'Discovery', ar: 'الاستكشاف' },
    decidedBy: { en: 'Noura Alharbi', ar: 'نورة الحربي' }, decidedAt: ago(59 * 24), startsAt: ago(59 * 24), endsAt: ago(45 * 24), actions: 41,
    drafts: [],
  },
  {
    id: 'g_rf_hamza', fdeId: 'p_fde_hamza', fdeName: HAMZA, orgId: 'org_rf', days: 5, requestedAt: ago(5), status: 'pending',
    scope: { en: 'Install the relay for SAP S/4HANA', ar: 'تثبيت المرحّل لـ SAP S/4HANA' },
    reason: { en: 'Relay preflight failed last week', ar: 'فشل الفحص المسبق للمرحّل الأسبوع الماضي' },
  },
];
