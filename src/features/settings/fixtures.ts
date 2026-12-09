import type {
  AgentEval, AgentRelease, ApiKey, BlockedPromotion, BuilderDefaults, Channel, ChangeRecord, FailedDelivery, FdeArea, FdeGrant,
  FeatureFlag, GuardrailCheck, LanguageSettings, OrgProfile, PiiRule, PlatformRelease, PolicyLock, Provider, Quota, Residency, Route,
  ServiceState, StageSettings, SyncSetting, TracingSettings, Webhook,
} from './types';

const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
const ahead = (h: number) => new Date(Date.now() + h * 3600e3).toISOString();
const bi = (en: string, ar: string) => ({ en, ar });

/** Version of the whole configuration now in force. */
export const CONFIG_VERSION = 42;

export const PROFILE: OrgProfile = {
  nameEn: 'Riyadh Finance', nameAr: 'مالية الرياض', domain: 'riyadhfinance.sa', domainVerified: true, plan: 'enterprise',
  cardName: 'Riyadh Finance agents', supportEmail: 'it-governance@riyadhfinance.sa',
};

export const RESIDENCY: Residency = {
  region: 'sa',
  stored: [
    { id: 'gcp-me-central2', detail: bi('Customer data, ledger and documents', 'بيانات العميل والسجل والمستندات') },
    { id: 'oracle-me-jeddah-1', detail: bi('Encrypted backups', 'النسخ الاحتياطية المشفرة') },
  ],
  models: [
    { id: 'oracle-me-riyadh-1', detail: bi('Model inference', 'تشغيل النماذج') },
    { id: 'gcp-me-central2', detail: bi('Model inference, fallback', 'تشغيل النماذج، احتياطي') },
  ],
  blocked: [
    { id: 'azure-uaenorth', detail: bi('Outside the Kingdom: blocked by residency', 'خارج المملكة: محظورة بموقع حفظ البيانات') },
    { id: 'aws-eu-central-1', detail: bi('Outside the Kingdom: blocked by residency', 'خارج المملكة: محظورة بموقع حفظ البيانات') },
  ],
  storedTb: 4.2,
};

export const LANGUAGE: LanguageSettings = {
  defaultLanguage: 'ar', timeZone: 'Asia/Riyadh', calendar: 'gregorian_hijri', weekStart: 'sunday', timeFormat: '12h', cardLanguage: 'person',
};

export const CHANNELS: Channel[] = [
  { id: 'teams', name: 'Microsoft Teams', status: 'connected', detail: bi('Tenant riyadhfinance.onmicrosoft.com', 'المستأجر riyadhfinance.onmicrosoft.com'), connectedAt: ago(24 * 61), deliveries7d: 3120, failed7d: 14 },
  { id: 'slack', name: 'Slack', status: 'not_connected', deliveries7d: 0, failed7d: 0 },
  { id: 'email', name: 'Email', status: 'connected', detail: bi('From agents@riyadhfinance.sa', 'من agents@riyadhfinance.sa'), connectedAt: ago(24 * 61), deliveries7d: 860, failed7d: 0 },
];

export const FAILED_DELIVERIES: FailedDelivery[] = [
  { id: 'fd_1', at: ago(0.4), personId: 'p_sara', item: bi('Approve payment batch PB-2291', 'اعتماد دفعة السداد PB-2291'), channel: 'teams', reason: bi('Teams did not respond', 'لم تستجب Teams'), deliveredVia: ['auton', 'email'] },
  { id: 'fd_2', at: ago(3), personId: 'p_yousef', item: bi('Review vendor Gulf Freight', 'مراجعة المورد الخليج للشحن'), channel: 'teams', reason: bi('Person not found in Teams', 'الشخص غير موجود في Teams'), deliveredVia: ['auton', 'email'] },
  { id: 'fd_3', at: ago(27), personId: 'p_khalid', item: bi('Fleet maintenance paused', 'إيقاف صيانة الأسطول مؤقتًا'), channel: 'teams', reason: bi('Message too large for a card', 'الرسالة أكبر من حجم البطاقة'), deliveredVia: ['auton'] },
];

export const STAGES: StageSettings = {
  privateDrafts: true, draftEffects: 'test_data',
  draftScope: 'sc_sandbox', testScope: 'sc_fin_test', productionScope: 'sc_fin_prod',
  testToProduction: 'approved_release', draftToTest: 'builder',
};

export const SCOPES = [
  { id: 'sc_sandbox', name: bi('Sandbox, test data only', 'بيئة تجريبية، بيانات اختبار فقط') },
  { id: 'sc_fin_test', name: bi('Finance test systems', 'أنظمة الاختبار للمالية') },
  { id: 'sc_fin_prod', name: bi('Finance production', 'إنتاج المالية') },
  { id: 'sc_ops_prod', name: bi('Operations production', 'إنتاج العمليات') },
];

export const BLOCKED_PROMOTIONS: BlockedPromotion[] = [
  { agentId: 'a_vendor', version: '0.4', releaseId: 'rel_vendor_04', missing: [bi('SharePoint, Vendor documents library', 'SharePoint، مكتبة مستندات الموردين'), bi('SAP, create vendor record', 'SAP، إنشاء سجل مورد')] },
];

export const PROVIDERS: Provider[] = [
  { id: 'pv_oci', name: 'Oracle Cloud', service: bi('Generative AI', 'الذكاء الاصطناعي التوليدي'), region: 'oracle-me-riyadh-1', inResidency: true, enabled: true, keyId: 'ocid1.key.oc1.me-riyadh-1.a7f3', keyExpires: ahead(24 * 9), status: 'expiring', models: ['Cohere Command R+', 'Llama 3.3 70B'], routes: 3, agents: 9 },
  { id: 'pv_gcp', name: 'Google Cloud', service: bi('Vertex AI', 'Vertex AI'), region: 'gcp-me-central2', inResidency: true, enabled: true, keyId: 'sa-auton@rf-prod.iam', keyExpires: ahead(24 * 120), status: 'working', models: ['Gemini 2.5 Pro', 'Gemini 2.5 Flash', 'text-embedding-005'], routes: 5, agents: 12 },
  { id: 'pv_humain', name: 'HUMAIN', service: bi('ALLaM', 'علّام'), region: 'oracle-me-riyadh-1', inResidency: true, enabled: true, keyId: 'hk_live_19c2', keyExpires: ahead(24 * 200), status: 'key_rejected', models: ['ALLaM 34B'], routes: 2, agents: 4 },
  { id: 'pv_azure', name: 'Azure', service: bi('OpenAI Service', 'خدمة OpenAI'), region: 'azure-uaenorth', inResidency: false, enabled: false, keyId: 'az-openai-uaen-01', keyExpires: ahead(24 * 300), status: 'off', models: ['GPT-4.1'], routes: 0, agents: 0 },
];

export const MODELS_IN_REGION = ['Gemini 2.5 Pro', 'Gemini 2.5 Flash', 'Cohere Command R+', 'Llama 3.3 70B', 'ALLaM 34B', 'text-embedding-005'];
export const MODELS_OUT_OF_REGION = ['GPT-4.1'];

export const ROUTES: Route[] = [
  { id: 'rt_reason', task: bi('Reasoning and planning', 'الاستدلال والتخطيط'), models: ['Gemini 2.5 Pro', 'Cohere Command R+'], rateLimit: 600, timeoutS: 60 },
  { id: 'rt_draft', task: bi('Drafting in Arabic', 'الصياغة بالعربية'), models: ['ALLaM 34B', 'Gemini 2.5 Pro'], rateLimit: 300, timeoutS: 45 },
  { id: 'rt_extract', task: bi('Document extraction', 'استخراج المستندات'), models: ['ALLaM 34B'], rateLimit: 200, timeoutS: 90, held: 18 },
  { id: 'rt_classify', task: bi('Classification', 'التصنيف'), models: ['Gemini 2.5 Flash', 'Llama 3.3 70B'], rateLimit: 1200, timeoutS: 20 },
  { id: 'rt_embed', task: bi('Embeddings', 'التضمين'), models: ['text-embedding-005'], rateLimit: 3000, timeoutS: 15 },
];

/** Contract baseline: no quota may go above these (S23.2). */
export const QUOTA_BASELINE = { requests: 200000, tokens: 400_000_000, runs: 50000 };

export const QUOTAS: Quota[] = [
  { id: 'q_org', scope: 'organisation', name: bi('Riyadh Finance', 'مالية الرياض'), requests: 150000, tokens: 300_000_000, runs: 40000, usedTokens: 182_400_000 },
  { id: 'q_fin', scope: 'group', targetId: 'g_fin_all', name: bi('Finance, everyone', 'المالية، الجميع'), requests: 40000, tokens: 90_000_000, runs: 9000, usedTokens: 61_200_000 },
  { id: 'q_ops', scope: 'group', targetId: 'g_ops_all', name: bi('Operations, everyone', 'العمليات، الجميع'), requests: 60000, tokens: 80_000_000, runs: 20000, usedTokens: 79_100_000 },
  { id: 'q_tickets', scope: 'agent', targetId: 'a_tickets', name: bi('Ticket triage', 'فرز التذاكر'), requests: 20000, tokens: 30_000_000, runs: 3000, usedTokens: 30_000_000, reached: true },
  { id: 'q_invoice', scope: 'agent', targetId: 'a_invoice', name: bi('Invoice matcher', 'مطابقة الفواتير'), requests: 15000, tokens: 40_000_000, runs: 1500, usedTokens: 22_800_000 },
  { id: 'q_person', scope: 'person', name: bi('Each person', 'كل شخص'), requests: 800, tokens: 2_000_000, runs: 120, usedTokens: 0 },
];

export const GUARDRAILS: GuardrailCheck[] = [
  { id: 'gr_injection', name: bi('Prompt injection', 'حقن التعليمات'), action: 'block', threshold: 80, floor: 70 },
  { id: 'gr_grounding', name: bi('Answer not supported by sources', 'إجابة لا تدعمها المصادر'), action: 'hold', threshold: 75 },
  { id: 'gr_toxicity', name: bi('Harmful or abusive language', 'لغة مؤذية أو مسيئة'), action: 'block', threshold: 70 },
  { id: 'gr_secrets', name: bi('Secrets in output', 'أسرار في المخرجات'), action: 'block', threshold: 90, floor: 90 },
  { id: 'gr_offtopic', name: bi('Off the agent purpose', 'خارج غرض الوكيل'), action: 'log', threshold: 60 },
];

export const PII_RULES: PiiRule[] = [
  { id: 'pii_nid', dataClass: bi('National ID and Iqama', 'الهوية الوطنية والإقامة'), rule: 'mask', lockedBy: bi('PDPL data policy', 'سياسة حماية البيانات الشخصية') },
  { id: 'pii_iban', dataClass: bi('IBAN and card numbers', 'الآيبان وأرقام البطاقات'), rule: 'mask' },
  { id: 'pii_salary', dataClass: bi('Salary and payroll', 'الرواتب ومسيرات الأجور'), rule: 'block_external' },
  { id: 'pii_phone', dataClass: bi('Phone numbers', 'أرقام الجوال'), rule: 'mask' },
  { id: 'pii_email', dataClass: bi('Work email', 'البريد الإلكتروني للعمل'), rule: 'allow' },
  { id: 'pii_health', dataClass: bi('Health information', 'المعلومات الصحية'), rule: 'block_external', lockedBy: bi('PDPL data policy', 'سياسة حماية البيانات الشخصية') },
];

export const SYNC: SyncSetting[] = [
  { connectorId: 'c_sap', schedule: '15m', freshness: '1h', lastSync: ago(0.15) },
  { connectorId: 'c_sf', schedule: '1h', freshness: '6h', lastSync: ago(0.7) },
  { connectorId: 'c_sn', schedule: '15m', freshness: '1h', lastSync: ago(3.2), behind: true },
  { connectorId: 'c_wd', schedule: '6h', freshness: '24h', lastSync: ago(2.5) },
  { connectorId: 'c_sp', schedule: '1h', freshness: '6h', lastSync: ago(0.4) },
  { connectorId: 'c_bank', schedule: '15m', freshness: '1h', lastSync: ago(0.1) },
];
export const SYNC_LANES = { deletionsFirst: true, permissionsFirst: true };

export const FEATURES: FeatureFlag[] = [
  { id: 'ft_teams_ask', name: bi('Ask agents from Teams', 'سؤال الوكلاء من Teams'), appliesTo: 'org' },
  { id: 'ft_memory', name: bi('Agent memory', 'ذاكرة الوكيل'), appliesTo: 'test' },
  { id: 'ft_linked', name: bi('Linked agents', 'الوكلاء المترابطون'), appliesTo: 'group', groupId: 'g_builders' },
  { id: 'ft_voice', name: bi('Voice requests', 'الطلبات الصوتية'), appliesTo: 'off' },
  { id: 'ft_blueprints', name: bi('Blueprint gallery', 'معرض القوالب'), appliesTo: 'org' },
  { id: 'ft_external', name: bi('External vendor agents', 'وكلاء الموردين الخارجيين'), appliesTo: 'group', groupId: 'g_fin_all' },
];

export const API_KEYS: ApiKey[] = [
  { id: 'key_erp', name: 'SAP event bridge', ownerId: 'p_omar', scope: bi('Start runs: Invoice matcher', 'بدء التشغيل: مطابقة الفواتير'), createdAt: ago(24 * 80), endsAt: ahead(24 * 6), lastUsed: ago(0.2), status: 'expiring', prefix: 'atn_live_7f3c' },
  { id: 'key_bi', name: 'Power BI reporting', ownerId: 'p_bader', scope: bi('Read runs and spend', 'قراءة عمليات التشغيل والإنفاق'), createdAt: ago(24 * 40), endsAt: ahead(24 * 140), lastUsed: ago(5), status: 'active', prefix: 'atn_live_a19e' },
  { id: 'key_sn', name: 'ServiceNow intake', ownerId: 'p_maha', scope: bi('Start runs: Ticket triage', 'بدء التشغيل: فرز التذاكر'), createdAt: ago(24 * 20), endsAt: ahead(24 * 70), lastUsed: ago(0.05), status: 'active', prefix: 'atn_live_5d20' },
  { id: 'key_old', name: 'Pilot script', ownerId: 'p_omar', scope: bi('Full access', 'وصول كامل'), createdAt: ago(24 * 200), endsAt: ago(24 * 12), lastUsed: ago(24 * 30), status: 'expired', prefix: 'atn_live_0b11' },
];

export const WEBHOOKS: Webhook[] = [
  { id: 'wh_sn', url: 'https://riyadhfinance.service-now.com/api/auton/events', events: bi('Run finished, decision made', 'انتهاء التشغيل، اتخاذ قرار'), ownerId: 'p_maha', endsAt: ahead(24 * 90), status: 'working' },
  { id: 'wh_siem', url: 'https://siem.riyadhfinance.sa/hooks/auton', events: bi('Incidents, policy blocks', 'الحوادث، منع بالسياسة'), ownerId: 'p_bader', endsAt: ahead(24 * 30), status: 'failing', failures: 3 },
];

export const TRACING: TracingSettings = { capture: 'metadata', promptCapture: false, sampleRate: 100, retentionDays: 400, destination: 'otel', format: 'otlp' };
export const RETENTION_FLOOR = 400;

export const FDE_AREAS: FdeArea[] = [
  { id: 'models', name: bi('Models and routes', 'النماذج والمسارات'), right: 'approval' },
  { id: 'quotas', name: bi('Quotas', 'الحصص'), right: 'approval' },
  { id: 'guardrails', name: bi('Guardrails and personal data', 'الضوابط والبيانات الشخصية'), right: 'approval' },
  { id: 'sync', name: bi('Data sync', 'مزامنة البيانات'), right: 'direct' },
  { id: 'features', name: bi('Features', 'الميزات'), right: 'direct' },
  { id: 'tracing', name: bi('Tracing and logs', 'التتبع والسجلات'), right: 'direct' },
  { id: 'builder_defaults', name: bi('Builder defaults', 'إعدادات البناء الافتراضية'), right: 'approval' },
  { id: 'environments', name: bi('Environments', 'البيئات'), right: 'approval' },
  { id: 'channels', name: bi('Channels', 'القنوات'), right: 'approval' },
  { id: 'api_keys', name: bi('API keys and webhooks', 'مفاتيح API وخطافات الويب'), right: 'never' },
  { id: 'sso', name: bi('Sign-in and SSO', 'الدخول والدخول الموحّد'), right: 'never', locked: true },
  { id: 'residency', name: bi('Data residency', 'موقع حفظ البيانات'), right: 'never', locked: true },
  { id: 'retention', name: bi('Retention', 'مدة الاحتفاظ'), right: 'never', locked: true },
  { id: 'kill_switch', name: bi('Stop all agents', 'إيقاف كل الوكلاء'), right: 'never', locked: true },
  { id: 'customer_keys', name: bi('Customer encryption keys', 'مفاتيح التشفير الخاصة بالعميل'), right: 'never', locked: true },
];

export const FDE_GRANTS: FdeGrant[] = [{ personId: 'p_fde_ali', endsAt: ahead(24 * 11), openRequests: 2 }];

export const BUILDER_DEFAULTS: BuilderDefaults = {
  checks: ['evals', 'redteam', 'owner', 'scope', 'cost'],
  minPassRate: 90,
  models: { reasoning: 'Gemini 2.5 Pro', drafting: 'ALLaM 34B', extraction: 'ALLaM 34B', classification: 'Gemini 2.5 Flash' },
  guardrails: ['gr_injection', 'gr_grounding', 'gr_toxicity', 'gr_secrets'],
  memory: [
    { risk: 'low', mode: 'read_write', scopes: ['person', 'agent'], retentionDays: 90 },
    { risk: 'medium', mode: 'read_write', scopes: ['agent'], retentionDays: 30 },
    { risk: 'high', mode: 'read', scopes: ['agent'], retentionDays: 30 },
  ],
  budgetPerRun: 5,
  budgetMonthly: 3000,
  blueprints: { bp_invoice: 'g_fin_all', bp_tickets: 'everyone', bp_leave: 'g_ppl_all', bp_contract: 'g_builders', bp_payroll: 'nobody' },
};

export const BLUEPRINTS = [
  { id: 'bp_invoice', name: bi('Invoice matching', 'مطابقة الفواتير') },
  { id: 'bp_tickets', name: bi('Service desk triage', 'فرز طلبات الدعم') },
  { id: 'bp_leave', name: bi('Leave requests', 'طلبات الإجازة') },
  { id: 'bp_contract', name: bi('Contract comparison', 'مقارنة العقود') },
  { id: 'bp_payroll', name: bi('Payroll checks', 'تدقيق الرواتب') },
];

/** Latest eval pass rate of published agents (A13.5). */
export const AGENT_EVALS: AgentEval[] = [
  { agentId: 'a_invoice', passRate: 96 }, { agentId: 'a_close', passRate: 93 }, { agentId: 'a_expense', passRate: 98 },
  { agentId: 'a_tickets', passRate: 91 }, { agentId: 'a_leave', passRate: 97 }, { agentId: 'a_payroll', passRate: 94 },
  { agentId: 'a_access', passRate: 92 }, { agentId: 'a_p2p', passRate: 95 },
];

export const POLICY_LOCKS: PolicyLock[] = [
  { id: 'lk_res', area: 'residency', setting: bi('Data residency', 'موقع حفظ البيانات'), value: bi('Saudi Arabia', 'السعودية'), policy: bi('Data sovereignty', 'سيادة البيانات'), appliesTo: bi('All environments, every service', 'كل البيئات وكل الخدمات'), since: ago(24 * 90) },
  { id: 'lk_fallback', area: 'routes', setting: bi('Route fallbacks', 'المسارات الاحتياطية'), value: bi('In region only', 'داخل المنطقة فقط'), policy: bi('Data sovereignty', 'سيادة البيانات'), appliesTo: bi('Every route', 'كل المسارات'), since: ago(24 * 90) },
  { id: 'lk_nid', area: 'guardrails', setting: bi('National ID and Iqama', 'الهوية الوطنية والإقامة'), value: bi('Masked', 'مُقنَّعة'), policy: bi('PDPL data policy', 'سياسة حماية البيانات الشخصية'), appliesTo: bi('All environments', 'كل البيئات'), since: ago(24 * 60) },
  { id: 'lk_health', area: 'guardrails', setting: bi('Health information', 'المعلومات الصحية'), value: bi('Never leaves Auton', 'لا تغادر أوتون'), policy: bi('PDPL data policy', 'سياسة حماية البيانات الشخصية'), appliesTo: bi('All environments', 'كل البيئات'), since: ago(24 * 60) },
  { id: 'lk_secrets', area: 'guardrails', setting: bi('Secrets in output', 'أسرار في المخرجات'), value: bi('Block at 90 or above', 'منع عند 90 فأعلى'), policy: bi('Security baseline', 'خط الأمان الأساسي'), appliesTo: bi('Production', 'الإنتاج'), since: ago(24 * 45) },
  { id: 'lk_retention', area: 'tracing', setting: bi('Trace and log retention', 'مدة الاحتفاظ بالتتبع والسجلات'), value: bi('At least 400 days', '400 يوم على الأقل'), policy: bi('Audit record policy', 'سياسة سجل التدقيق'), appliesTo: bi('Production', 'الإنتاج'), since: ago(24 * 45) },
  { id: 'lk_quota', area: 'quotas', setting: bi('Quotas', 'الحصص'), value: bi('At or below the contract baseline', 'لا تتجاوز خط العقد الأساسي'), policy: bi('Auton contract', 'عقد أوتون'), appliesTo: bi('Organisation, groups, agents, people', 'المنظمة والمجموعات والوكلاء والأشخاص'), since: ago(24 * 120) },
  { id: 'lk_release', area: 'environments', setting: bi('Production tools and data', 'أدوات الإنتاج وبياناته'), value: bi('Approved release only', 'بإصدار معتمد فقط'), policy: bi('Release policy', 'سياسة الإصدارات'), appliesTo: bi('Production', 'الإنتاج'), since: ago(24 * 30) },
];

export const SERVICES: ServiceState[] = [
  { id: 'sv_gw_ruh', name: bi('Gateway', 'البوابة'), region: bi('Riyadh', 'الرياض'), version: 42, state: 'in_force', at: ago(0.9) },
  { id: 'sv_gw_jed', name: bi('Gateway', 'البوابة'), region: bi('Jeddah', 'جدة'), version: 42, state: 'in_force', at: ago(0.9) },
  { id: 'sv_policy', name: bi('Policy engine', 'محرك السياسات'), region: bi('Dammam', 'الدمام'), version: 42, state: 'in_force', at: ago(0.9) },
  { id: 'sv_router', name: bi('Model router', 'موجّه النماذج'), region: bi('Riyadh', 'الرياض'), version: 42, state: 'in_force', at: ago(0.9) },
  { id: 'sv_sched', name: bi('Run scheduler', 'مجدول التشغيل'), region: bi('Dammam', 'الدمام'), version: 42, state: 'in_force', at: ago(0.9) },
  { id: 'sv_channels', name: bi('Channel delivery', 'التسليم عبر القنوات'), region: bi('Dammam', 'الدمام'), version: 42, state: 'in_force', at: ago(0.9) },
  { id: 'sv_sync', name: bi('Connector sync', 'مزامنة الموصلات'), region: bi('Dammam', 'الدمام'), version: 42, state: 'in_force', at: ago(0.9) },
  { id: 'sv_ledger', name: bi('Ledger', 'السجل'), region: bi('Dammam', 'الدمام'), version: 42, state: 'in_force', at: ago(0.9) },
  { id: 'sv_console', name: bi('Configuration API', 'واجهة الإعدادات البرمجية'), region: bi('Dammam', 'الدمام'), version: 42, state: 'in_force', at: ago(0.9) },
];

const quotaFields = [
  { key: 'tokens', label: bi('Tokens a day', 'الرموز في اليوم') },
  { key: 'runs', label: bi('Runs a day', 'عمليات التشغيل في اليوم') },
];

export const CHANGES: ChangeRecord[] = [
  {
    id: 'CH-3121', area: 'guardrails', title: bi('Hold answers not supported by sources at 80', 'تعليق الإجابات غير المدعومة بالمصادر عند 80'),
    authorId: 'p_omar', at: ago(2.2), origin: 'console', environment: 'production', state: 'pending-approval', baseVersion: 42,
    before: { gr_grounding: 75, gr_offtopic: bi('Log only', 'تسجيل فقط') }, after: { gr_grounding: 80, gr_offtopic: bi('Hold for approval', 'تعليق للاعتماد') },
    fields: [{ key: 'gr_grounding', label: bi('Answer not supported by sources, threshold', 'إجابة لا تدعمها المصادر، الحد') }, { key: 'gr_offtopic', label: bi('Off the agent purpose, action', 'خارج غرض الوكيل، الإجراء') }],
    reason: bi('Two wrong supplier answers reached approvers last week.', 'وصلت إجابتان خاطئتان عن موردين إلى المعتمدين الأسبوع الماضي.'),
    impact: [{ kind: 'agents', direction: 'affected', count: 11 }, { kind: 'decisions', direction: 'affected', count: 4 }],
    simulation: bi('Against the last 1,000 runs: 23 more would have been held for approval, 0 blocked.', 'على آخر 1,000 تشغيل: كان سيُعلَّق 23 تشغيلًا إضافيًا للاعتماد، ولا يُمنع أي منها.'),
    stateNote: bi('Waiting for a second admin', 'بانتظار مسؤول ثانٍ'), approverId: 'p_noura',
  },
  {
    id: 'CH-3124', area: 'models', title: bi('Raise model router timeout for document extraction', 'رفع مهلة موجّه النماذج لاستخراج المستندات'),
    authorId: 'p_fde_ali', at: ago(5), origin: 'fde', environment: 'production', state: 'pending-approval', baseVersion: 42,
    before: { timeout: '90 s', rate: 200 }, after: { timeout: '120 s', rate: 200 },
    fields: [{ key: 'timeout', label: bi('Timeout', 'المهلة') }, { key: 'rate', label: bi('Requests a minute', 'الطلبات في الدقيقة') }],
    reason: bi('Scanned contracts over 40 pages time out in test.', 'تنتهي مهلة العقود الممسوحة التي تتجاوز 40 صفحة في بيئة الاختبار.'),
    impact: [{ kind: 'agents', direction: 'affected', count: 3 }, { kind: 'runs', direction: 'affected', count: 18 }],
    simulation: bi('Against the last 200 extraction runs: 14 timeouts would have finished.', 'على آخر 200 تشغيل استخراج: كانت 14 مهلة منتهية ستكتمل.'),
    evidence: [{ label: bi('Eval run EV-882, 48 of 50 passed', 'تشغيل التقييم EV-882، نجح 48 من 50'), href: '/build/agents/a_contract' }],
    stateNote: bi('Waiting for customer admin', 'بانتظار مسؤول العميل'),
  },
  {
    id: 'CH-3119', area: 'features', title: bi('Turn on agent memory for Finance', 'تفعيل ذاكرة الوكيل للمالية'),
    authorId: 'p_fde_ali', at: ago(30), origin: 'fde', environment: 'production', state: 'out-of-date', baseVersion: 40,
    before: { ft_memory: bi('Test environment', 'بيئة الاختبار') }, after: { ft_memory: bi('Group: Finance, everyone', 'مجموعة: المالية، الجميع') },
    fields: [{ key: 'ft_memory', label: bi('Agent memory', 'ذاكرة الوكيل') }],
    impact: [{ kind: 'people', direction: 'affected', count: 5 }],
    alert: bi('Features changed in version 41 after this request. Ask Ali Hassan to redo it.', 'تغيّرت الميزات في الإصدار 41 بعد هذا الطلب. اطلب من علي حسن إعادته.'),
  },
  {
    id: 'CH-3110', area: 'quotas', title: bi('Raise Operations tokens to 120 million a day', 'رفع رموز العمليات إلى 120 مليونًا في اليوم'),
    authorId: 'p_noura', at: ago(20), origin: 'console', environment: 'all', state: 'scheduled', baseVersion: 42,
    before: { tokens: '80,000,000', runs: '20,000' }, after: { tokens: '120,000,000', runs: '20,000' }, fields: quotaFields,
    impact: [{ kind: 'groups', direction: 'affected', count: 1 }, { kind: 'agents', direction: 'affected', count: 2 }],
    scheduledFor: ahead(9), stateNote: bi('Scheduled for 11:00 PM Riyadh time', 'مجدول الساعة 11:00 مساءً بتوقيت الرياض'),
  },
  {
    id: 'CH-3102', area: 'sync', title: bi('Sync ServiceNow every 5 minutes', 'مزامنة ServiceNow كل 5 دقائق'),
    authorId: 'p_omar', at: ago(40), origin: 'console', environment: 'all', state: 'scheduled-skipped', baseVersion: 40,
    before: { c_sn: bi('Every 15 minutes', 'كل 15 دقيقة') }, after: { c_sn: bi('Every 5 minutes', 'كل 5 دقائق') },
    fields: [{ key: 'c_sn', label: bi('ServiceNow schedule', 'جدول ServiceNow') }],
    impact: [{ kind: 'connections', direction: 'affected', count: 1 }],
    alert: bi('Not applied at 02:00: data sync changed since this was scheduled. Omar Alqahtani was told.', 'لم يُطبق الساعة 02:00: تغيّرت مزامنة البيانات بعد جدولته، وأُبلغ عمر القحطاني.'),
  },
  {
    id: 'CH-3098', area: 'tracing', title: bi('Export traces to Splunk', 'تصدير التتبع إلى Splunk'),
    authorId: 'p_omar', at: ago(52), origin: 'console', environment: 'all', state: 'failed', baseVersion: 41,
    before: { destination: 'OpenTelemetry', format: 'OTLP' }, after: { destination: 'Splunk', format: 'JSON lines' },
    fields: [{ key: 'destination', label: bi('Export to', 'التصدير إلى') }, { key: 'format', label: bi('Format', 'الصيغة') }],
    impact: [{ kind: 'connections', direction: 'affected', count: 1 }],
    alert: bi('Not applied. Gateway Jeddah could not reach Splunk, so every service was restored to version 41.', 'لم يُطبق. تعذّر على بوابة جدة الوصول إلى Splunk، فأُعيدت كل الخدمات إلى الإصدار 41.'),
  },
  {
    id: 'CH-3095', area: 'routes', title: bi('Repository and live routes differ', 'المسارات في المستودع تختلف عن الحية'),
    authorId: 'p_fde_ali', at: ago(8), origin: 'repository', environment: 'production', state: 'drift', baseVersion: 42,
    before: { rt_classify: 'Gemini 2.5 Flash, Llama 3.3 70B', rt_draft_timeout: '45 s' }, after: { rt_classify: 'Gemini 2.5 Flash', rt_draft_timeout: '60 s' },
    fields: [{ key: 'rt_classify', label: bi('Classification route', 'مسار التصنيف') }, { key: 'rt_draft_timeout', label: bi('Drafting timeout', 'مهلة الصياغة') }],
    impact: [{ kind: 'agents', direction: 'affected', count: 6 }],
    alert: bi('Live settings differ from configuration as code in 2 settings.', 'تختلف الإعدادات الحية عن الإعدادات بالشيفرة في إعدادين.'),
  },
  {
    id: 'CH-3089', area: 'channels', title: bi('Send Finance decisions to the Finance approvals channel', 'إرسال قرارات المالية إلى قناة اعتمادات المالية'),
    authorId: 'p_fde_ali', at: ago(24 * 9), origin: 'fde', environment: 'production', state: 'closed', baseVersion: 38,
    before: { teams_channel: bi('Direct message', 'رسالة مباشرة') }, after: { teams_channel: 'Finance approvals' },
    fields: [{ key: 'teams_channel', label: bi('Teams destination', 'وجهة Teams') }], impact: [{ kind: 'people', direction: 'affected', count: 5 }],
    alert: bi("Closed: Ali Hassan's earlier access ended on 30 Nov.", 'مغلق: انتهت صلاحية علي حسن السابقة في 30 نوفمبر.'),
  },
  {
    id: 'CH-3107', area: 'quotas', title: bi('Lower each person to 600 requests a day', 'خفض حصة كل شخص إلى 600 طلب في اليوم'),
    authorId: 'p_noura', at: ago(1), origin: 'console', environment: 'all', state: 'pending-approval', baseVersion: 42,
    before: { requests: '800' }, after: { requests: '600' }, fields: [{ key: 'requests', label: bi('Requests a day, each person', 'الطلبات في اليوم لكل شخص') }],
    impact: [{ kind: 'people', direction: 'affected', count: 17 }], approverId: 'p_omar',
    stateNote: bi('Waiting for Omar Alqahtani', 'بانتظار عمر القحطاني'),
  },
  // Applied history (versions 39 to 42).
  {
    id: 'CH-3080', area: 'builder_defaults', title: bi('Require red team prompts before publish', 'اشتراط اختبارات الاختراق قبل النشر'),
    authorId: 'p_noura', at: ago(24 * 12), origin: 'console', environment: 'all', state: 'applied', baseVersion: 38, version: 39,
    before: { redteam: bi('Off', 'غير مفعّل') }, after: { redteam: bi('Required', 'مطلوب') }, fields: [{ key: 'redteam', label: bi('Red team prompts pass', 'اجتياز اختبارات الاختراق') }],
    impact: [{ kind: 'agents', direction: 'affected', count: 3 }], reason: bi('Audit finding 2026-14.', 'ملاحظة التدقيق 2026-14.'), decidedById: 'p_omar', decidedAt: ago(24 * 12 - 1),
  },
  {
    id: 'CH-3086', area: 'features', title: bi('Limit linked agents to builders', 'قصر الوكلاء المترابطين على البناة'),
    authorId: 'p_omar', at: ago(24 * 6), origin: 'console', environment: 'all', state: 'applied', baseVersion: 39, version: 40,
    before: { ft_linked: bi('Organisation', 'المنظمة') }, after: { ft_linked: bi('Group: Agent builders', 'مجموعة: بناة الوكلاء') }, fields: [{ key: 'ft_linked', label: bi('Linked agents', 'الوكلاء المترابطون') }],
    impact: [{ kind: 'people', direction: 'lose', count: 13 }], reason: bi('Pilot first with builders.', 'تجربة أولى مع البناة.'),
  },
  {
    id: 'CH-3091', area: 'features', title: bi('Agent memory in test only', 'ذاكرة الوكيل في الاختبار فقط'),
    authorId: 'p_noura', at: ago(24 * 3), origin: 'console', environment: 'all', state: 'applied', baseVersion: 40, version: 41,
    before: { ft_memory: bi('Off', 'متوقفة') }, after: { ft_memory: bi('Test environment', 'بيئة الاختبار') }, fields: [{ key: 'ft_memory', label: bi('Agent memory', 'ذاكرة الوكيل') }],
    impact: [{ kind: 'agents', direction: 'affected', count: 4 }], reason: bi('Try memory before D13 is decided.', 'تجربة الذاكرة قبل حسم القرار D13.'),
  },
  {
    id: 'CH-3104', area: 'models', title: bi('Add HUMAIN ALLaM for Arabic drafting', 'إضافة علّام من هيوماين للصياغة العربية'),
    authorId: 'p_omar', at: ago(26), origin: 'console', environment: 'all', state: 'applied', baseVersion: 41, version: 42,
    before: { rt_draft: 'Gemini 2.5 Pro' }, after: { rt_draft: 'ALLaM 34B, Gemini 2.5 Pro' }, fields: [{ key: 'rt_draft', label: bi('Drafting in Arabic route', 'مسار الصياغة بالعربية') }],
    impact: [{ kind: 'agents', direction: 'affected', count: 5 }], reason: bi('Better Arabic letters to suppliers.', 'رسائل عربية أفضل للموردين.'), decidedById: 'p_noura', decidedAt: ago(25),
  },
];

/** Who approves second-person changes when an organisation has one admin (D32 stand-in: a named deputy). */
export const CHANGE_RULES = {
  secondApproval: ['residency', 'models', 'routes', 'guardrails', 'environments', 'fde_rights', 'quotas', 'change_rules'] as string[],
  singleAdminDeputyId: 'p_omar',
};

const relFields = [
  { key: 'model', label: bi('Model', 'النموذج') },
  { key: 'instructions', label: bi('Instructions', 'التعليمات') },
  { key: 'tools', label: bi('Tools', 'الأدوات') },
  { key: 'scope', label: bi('Scope', 'الصلاحية') },
  { key: 'approval', label: bi('Approval for payments', 'اعتماد المدفوعات') },
];

export const RELEASES: AgentRelease[] = [
  {
    id: 'rel_invoice_33', agentId: 'a_invoice', from: '3.2', to: '3.3', requestedById: 'p_lama', requestedAt: ago(26), state: 'waiting',
    passRate: 96, tests: { passed: 48, failed: 2, skipped: 0 }, remindedAt: ago(2), runsInProgress: 6, cost7d: 4210,
    changes: { fields: relFields,
      before: { model: 'Gemini 2.5 Pro', instructions: 'v12', tools: bi('SAP read, Bank API read', 'قراءة SAP، قراءة واجهة البنك'), scope: bi('Finance production', 'إنتاج المالية'), approval: bi('Over SAR 50,000', 'فوق 50,000 ر.س') },
      after: { model: 'Gemini 2.5 Pro', instructions: 'v13', tools: bi('SAP read, Bank API read, SharePoint read', 'قراءة SAP، قراءة واجهة البنك، قراءة SharePoint'), scope: bi('Finance production', 'إنتاج المالية'), approval: bi('Over SAR 25,000', 'فوق 25,000 ر.س') } },
  },
  {
    id: 'rel_vendor_04', agentId: 'a_vendor', from: '0.3', to: '0.4', requestedById: 'p_lama', requestedAt: ago(7), state: 'waiting',
    passRate: 88, tests: { passed: 44, failed: 6, skipped: 0 }, runsInProgress: 0, cost7d: 210,
    missingInProduction: [bi('SharePoint, Vendor documents library', 'SharePoint، مكتبة مستندات الموردين'), bi('SAP, create vendor record', 'SAP، إنشاء سجل مورد')],
    changes: { fields: relFields,
      before: { model: 'Gemini 2.5 Flash', instructions: 'v3', tools: bi('SAP read', 'قراءة SAP'), scope: bi('Finance test systems', 'أنظمة الاختبار للمالية'), approval: bi('Every vendor', 'كل مورد') },
      after: { model: 'Gemini 2.5 Pro', instructions: 'v4', tools: bi('SAP read, SAP create vendor, SharePoint read', 'قراءة SAP، إنشاء مورد في SAP، قراءة SharePoint'), scope: bi('Finance production', 'إنتاج المالية'), approval: bi('Every vendor', 'كل مورد') } },
  },
  {
    id: 'rel_access_13', agentId: 'a_access', from: '1.2', to: '1.3', requestedById: 'p_omar', requestedAt: ago(3), state: 'waiting',
    passRate: 94, tests: { passed: 47, failed: 3, skipped: 0 }, runsInProgress: 0, cost7d: 120,
    changes: { fields: relFields,
      before: { model: 'Gemini 2.5 Pro', instructions: 'v5', tools: bi('Salesforce read, SAP read', 'قراءة Salesforce، قراءة SAP'), scope: bi('IT production', 'إنتاج تقنية المعلومات'), approval: bi('Every revoke', 'كل سحب صلاحية') },
      after: { model: 'Gemini 2.5 Pro', instructions: 'v6', tools: bi('Salesforce read, SAP read, Workday read', 'قراءة Salesforce، قراءة SAP، قراءة Workday'), scope: bi('IT production', 'إنتاج تقنية المعلومات'), approval: bi('Every revoke', 'كل سحب صلاحية') } },
  },
  {
    id: 'rel_close_21', agentId: 'a_close', from: '2.0', to: '2.1', requestedById: 'p_lama', requestedAt: ago(30), state: 'approval_cancelled',
    passRate: 93, tests: { passed: 46, failed: 4, skipped: 0 }, approvedById: 'p_noura', bundleChangedAt: ago(4), runsInProgress: 1, cost7d: 1400,
    changes: { fields: relFields,
      before: { model: 'Gemini 2.5 Pro', instructions: 'v7', tools: bi('SAP read', 'قراءة SAP'), scope: bi('Finance production', 'إنتاج المالية'), approval: bi('Every journal', 'كل قيد') },
      after: { model: 'Gemini 2.5 Pro', instructions: 'v9', tools: bi('SAP read, SAP post journal', 'قراءة SAP، ترحيل قيد في SAP'), scope: bi('Finance production', 'إنتاج المالية'), approval: bi('Every journal', 'كل قيد') } },
  },
  {
    id: 'rel_tickets_42', agentId: 'a_tickets', from: '4.1', to: '4.2', requestedById: 'p_turki', requestedAt: ago(50), state: 'staged',
    passRate: 97, tests: { passed: 97, failed: 3, skipped: 0 }, stagedGroupId: 'g_ops_all', stagedAt: ago(20), approvedById: 'p_noura', runsInProgress: 14, cost7d: 2100,
    rollbackBlockers: [],
    changes: { fields: relFields,
      before: { model: 'Gemini 2.5 Flash', instructions: 'v20', tools: bi('ServiceNow read, Teams post', 'قراءة ServiceNow، النشر في Teams'), scope: bi('Operations production', 'إنتاج العمليات'), approval: bi('None', 'لا يوجد') },
      after: { model: 'Gemini 2.5 Flash', instructions: 'v21', tools: bi('ServiceNow read and update, Teams post', 'قراءة ServiceNow وتحديثه، النشر في Teams'), scope: bi('Operations production', 'إنتاج العمليات'), approval: bi('Ticket closure', 'إغلاق التذكرة') } },
  },
  {
    id: 'rel_leave_23', agentId: 'a_leave', from: '2.2', to: '2.3', requestedById: 'p_nasser', requestedAt: ago(24 * 6), state: 'live',
    passRate: 97, tests: { passed: 58, failed: 2, skipped: 0 }, approvedById: 'p_omar', runsInProgress: 2, cost7d: 260,
    rollbackBlockers: [bi('Version 2.2 used Workday write, removed from the People scope on 3 Dec.', 'استخدم الإصدار 2.2 صلاحية الكتابة في Workday، وقد أُزيلت من صلاحية الموارد البشرية في 3 ديسمبر.')],
    changes: { fields: relFields,
      before: { model: 'Gemini 2.5 Flash', instructions: 'v8', tools: bi('Workday read and write', 'قراءة Workday والكتابة فيه'), scope: bi('People production', 'إنتاج الموارد البشرية'), approval: bi('None', 'لا يوجد') },
      after: { model: 'Gemini 2.5 Flash', instructions: 'v9', tools: bi('Workday read', 'قراءة Workday'), scope: bi('People production', 'إنتاج الموارد البشرية'), approval: bi('Over 10 days', 'أكثر من 10 أيام') } },
  },
];

export const PLATFORM_RELEASES: PlatformRelease[] = [
  {
    id: 'pr_2026_12_2', version: '2026.12.2', title: bi('Faster approvals in Teams', 'اعتماد أسرع في Teams'), scheduledFor: ahead(24 * 5 + 3), state: 'scheduled', earlyOptIn: false,
    changes: [bi('Approve and decline from the Teams card without opening Auton', 'الاعتماد والرفض من بطاقة Teams دون فتح أوتون'), bi('Ledger export in CSV and JSON lines', 'تصدير السجل بصيغتي CSV وJSON lines'), bi('Route fallbacks show their region', 'تُظهر المسارات الاحتياطية منطقتها')],
  },
  {
    id: 'pr_2027_01_1', version: '2027.01.1', title: bi('Memory for agents', 'ذاكرة للوكلاء'), scheduledFor: ahead(24 * 33), state: 'early', earlyOptIn: true,
    changes: [bi('Agents can keep memory per person, team or agent', 'يمكن للوكلاء الاحتفاظ بذاكرة لكل شخص أو فريق أو وكيل'), bi('Memory follows the builder defaults by risk level', 'تتبع الذاكرة إعدادات البناء حسب مستوى الخطورة')],
    breaking: bi('Memory stays off for high risk agents until you change builder defaults.', 'تبقى الذاكرة متوقفة للوكلاء عاليي الخطورة حتى تغيّر إعدادات البناء.'),
  },
  {
    id: 'pr_2026_12_1', version: '2026.12.1', title: bi('Policy simulation', 'محاكاة السياسات'), scheduledFor: ago(24 * 3), state: 'rollback_open', earlyOptIn: false, rollbackUntil: ahead(24 * 4),
    changes: [bi('Preview a settings change against recent runs', 'معاينة تغيير الإعدادات على عمليات التشغيل الأخيرة'), bi('Second admin approval for guardrails', 'اعتماد مسؤول ثانٍ للضوابط')],
  },
  {
    id: 'pr_2026_11_3', version: '2026.11.3', title: bi('Arabic decision cards', 'بطاقات القرار بالعربية'), scheduledFor: ago(24 * 17), state: 'done', earlyOptIn: false,
    changes: [bi('Teams and email cards follow each person’s language', 'تتبع بطاقات Teams والبريد لغة كل شخص')],
  },
];

/** Recent tenancy and residency events (S10.3, S10.4, S10.5). */
export const TENANCY = {
  checks30d: 48_210_400,
  mismatches30d: 1,
  lastMismatch: { at: ago(24 * 7), detail: bi('A connector token from another customer was refused on a document read. Auton security and your admins were alerted.', 'رُفض رمز موصل يخص عميلًا آخر عند قراءة مستند، وأُبلغ أمن أوتون ومسؤولوك.') },
  failoverPair: bi('Google Cloud Dammam and Oracle Cloud Jeddah', 'Google Cloud الدمام وOracle Cloud جدة'),
  rpoMinutes: 15, rtoHours: 4, lastRestoreTest: ago(24 * 21), nextRestoreTest: ahead(24 * 9),
};
