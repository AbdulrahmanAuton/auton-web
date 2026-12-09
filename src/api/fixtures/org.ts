import type { Connector, Group, Org, Team } from '../types';

export const ORGS: Org[] = [
  { id: 'org_rf', name: { en: 'Riyadh Finance', ar: 'مالية الرياض' }, domain: 'riyadhfinance.sa', region: 'me-central-1', plan: 'enterprise', idp: { provider: 'entra', protocol: 'oidc', scim: true, status: 'connected' } },
  { id: 'org_jo', name: { en: 'Jeddah Operations', ar: 'عمليات جدة' }, domain: 'jeddahops.sa', region: 'me-central-1', plan: 'enterprise', idp: { provider: 'okta', protocol: 'saml', scim: false, status: 'connected' } },
  { id: 'org_np', name: { en: 'Najd Pilot', ar: 'تجربة نجد' }, domain: 'najdpilot.sa', region: 'me-central-2', plan: 'pilot', idp: { provider: 'none', protocol: 'oidc', scim: false, status: 'not_set' } },
];

export const TEAMS: Team[] = [
  { id: 't_fin', name: { en: 'Finance', ar: 'المالية' }, adminIds: ['p_sara'] },
  { id: 't_ops', name: { en: 'Operations', ar: 'العمليات' }, adminIds: ['p_khalid'] },
  { id: 't_ppl', name: { en: 'People', ar: 'الموارد البشرية' }, adminIds: ['p_reem'] },
  { id: 't_it', name: { en: 'IT', ar: 'تقنية المعلومات' }, adminIds: ['p_omar'] },
  { id: 't_legal', name: { en: 'Legal', ar: 'الشؤون القانونية' }, adminIds: [] },
];

export const GROUPS: Group[] = [
  { id: 'g_fin_all', name: { en: 'Finance, everyone', ar: 'المالية، الجميع' }, source: 'idp', memberIds: ['p_sara', 'p_faisal', 'p_lama', 'p_yousef', 'p_hind'], ownerId: 'p_sara' },
  { id: 'g_fin_ap', name: { en: 'Accounts payable', ar: 'الحسابات الدائنة' }, source: 'idp', parentId: 'g_fin_all', memberIds: ['p_faisal', 'p_lama'], ownerId: 'p_sara' },
  { id: 'g_fin_approvers', name: { en: 'Payment approvers', ar: 'معتمدو المدفوعات' }, description: { en: 'Approve payments over 50,000 SAR', ar: 'اعتماد المدفوعات فوق 50,000 ريال' }, source: 'auton', parentId: 'g_fin_all', memberIds: ['p_sara', 'p_yousef'], ownerId: 'p_sara' },
  { id: 'g_ops_all', name: { en: 'Operations, everyone', ar: 'العمليات، الجميع' }, source: 'idp', memberIds: ['p_khalid', 'p_maha', 'p_turki', 'p_abeer'], ownerId: 'p_khalid' },
  { id: 'g_ppl_all', name: { en: 'People, everyone', ar: 'الموارد البشرية، الجميع' }, source: 'idp', memberIds: ['p_reem', 'p_nasser', 'p_dana'], ownerId: 'p_reem' },
  { id: 'g_builders', name: { en: 'Agent builders', ar: 'بناة الوكلاء' }, description: { en: 'May build and test agents', ar: 'يمكنهم بناء الوكلاء واختبارها' }, source: 'auton', memberIds: ['p_omar', 'p_lama', 'p_turki', 'p_nasser'], ownerId: 'p_noura' },
  { id: 'g_it_all', name: { en: 'IT, everyone', ar: 'تقنية المعلومات، الجميع' }, source: 'idp', memberIds: ['p_omar', 'p_noura', 'p_bader'], ownerId: 'p_omar' },
  { id: 'g_auditors', name: { en: 'Internal audit', ar: 'التدقيق الداخلي' }, source: 'auton', memberIds: ['p_huda'], ownerId: 'p_noura' },
];

export const CONNECTORS: Connector[] = [
  { id: 'c_sap', name: 'SAP S/4HANA', system: 'ERP', status: 'connected', ownerId: 'p_omar' },
  { id: 'c_sf', name: 'Salesforce', system: 'CRM', status: 'connected', ownerId: 'p_omar' },
  { id: 'c_sn', name: 'ServiceNow', system: 'ITSM', status: 'degraded', ownerId: 'p_bader' },
  { id: 'c_wd', name: 'Workday', system: 'HR', status: 'connected', ownerId: 'p_reem' },
  { id: 'c_sp', name: 'SharePoint', system: 'Documents', status: 'connected', ownerId: 'p_omar' },
  { id: 'c_bank', name: 'Bank API (SNB)', system: 'Payments', status: 'connected', ownerId: 'p_sara' },
  { id: 'c_teams', name: 'Microsoft Teams', system: 'Channel', status: 'connected', ownerId: 'p_omar' },
  { id: 'c_mail', name: 'Exchange email', system: 'Channel', status: 'disconnected', ownerId: 'p_omar' },
];
