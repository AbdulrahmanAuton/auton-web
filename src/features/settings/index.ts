import { createElement as h } from 'react';
import { History, Rocket, Settings } from 'lucide-react';
import type { Feature } from '../../app/feature';
import { listChanges, listReleases } from './api';
import { useApi } from '../../lib/query';
import { SettingsHome } from './Home';
import { OrganisationSettings } from './Organisation';
import { LanguageSettingsPage } from './Language';
import { ChannelsSettings } from './Channels';
import { EnvironmentsSettings } from './Environments';
import { ModelsSettings } from './Models';
import { QuotasSettings } from './Quotas';
import { GuardrailsSettings } from './Guardrails';
import { SyncSettings } from './Sync';
import { FeaturesSettings } from './Features';
import { ApiKeysSettings } from './ApiKeys';
import { TracingSettingsPage } from './Tracing';
import { FdeRightsSettings } from './FdeRights';
import { BuilderDefaultsSettings } from './BuilderDefaults';
import { ChangesPage } from './Changes';
import { ChangeDetailPage } from './ChangeDetail';
import { ConfigurationPage } from './Configuration';
import { EnforcementPage } from './Enforcement';
import { ReleaseDetailPage, ReleasesPage } from './Releases';

const ADMIN_READ = ['admin', 'auditor', 'fde'] as const;

function usePendingChanges() {
  const q = useApi(['settings', 'changes'], listChanges);
  const n = q.data?.filter((c) => c.state === 'pending-approval').length;
  return n ? { count: n, label: { en: `${n} waiting for approval`, ar: `${n} بانتظار الاعتماد` } } : undefined;
}
function useWaitingReleases() {
  const q = useApi(['settings', 'releases'], listReleases);
  const n = q.data?.filter((r) => r.state === 'waiting').length;
  return n ? { count: n, label: { en: `${n} releases waiting`, ar: `${n} إصدارات بانتظار الاعتماد` } } : undefined;
}

export const feature: Feature = {
  id: 'settings',
  segment: 'admin',
  nav: [
    { id: 'settings', section: 'settings', label: { en: 'Organisation settings', ar: 'إعدادات المنظمة' }, icon: Settings, path: '/settings', order: 910, roles: [...ADMIN_READ] },
    { id: 'settings-changes', section: 'settings', label: { en: 'Setting changes', ar: 'تغييرات الإعدادات' }, icon: History, path: '/settings/changes', order: 920, roles: [...ADMIN_READ], useCount: usePendingChanges },
    { id: 'releases', section: 'settings', label: { en: 'Releases', ar: 'الإصدارات' }, icon: Rocket, path: '/admin/releases', order: 930, roles: ['admin', 'auditor'], useCount: useWaitingReleases },
  ],
  routes: [
    { path: '/settings', element: h(SettingsHome), roles: [...ADMIN_READ] },
    { path: '/settings/organisation', element: h(OrganisationSettings), roles: [...ADMIN_READ] },
    { path: '/settings/language', element: h(LanguageSettingsPage), roles: [...ADMIN_READ] },
    { path: '/settings/channels', element: h(ChannelsSettings), roles: [...ADMIN_READ] },
    { path: '/settings/environments', element: h(EnvironmentsSettings), roles: [...ADMIN_READ] },
    { path: '/settings/models', element: h(ModelsSettings), roles: [...ADMIN_READ] },
    { path: '/settings/quotas', element: h(QuotasSettings), roles: [...ADMIN_READ] },
    { path: '/settings/guardrails', element: h(GuardrailsSettings), roles: [...ADMIN_READ] },
    { path: '/settings/sync', element: h(SyncSettings), roles: [...ADMIN_READ] },
    { path: '/settings/features', element: h(FeaturesSettings), roles: [...ADMIN_READ] },
    { path: '/settings/api-keys', element: h(ApiKeysSettings), roles: [...ADMIN_READ] },
    { path: '/settings/tracing', element: h(TracingSettingsPage), roles: [...ADMIN_READ] },
    { path: '/settings/fde', element: h(FdeRightsSettings), roles: [...ADMIN_READ] },
    { path: '/settings/builder-defaults', element: h(BuilderDefaultsSettings), roles: [...ADMIN_READ] },
    { path: '/settings/changes', element: h(ChangesPage), roles: [...ADMIN_READ] },
    { path: '/settings/changes/:id', element: h(ChangeDetailPage), roles: [...ADMIN_READ] },
    { path: '/settings/configuration', element: h(ConfigurationPage), roles: [...ADMIN_READ] },
    { path: '/settings/enforcement', element: h(EnforcementPage), roles: [...ADMIN_READ] },
    { path: '/admin/releases', element: h(ReleasesPage), roles: ['admin', 'auditor'] },
    { path: '/admin/releases/:id', element: h(ReleaseDetailPage), roles: ['admin', 'auditor'] },
  ],
  screens: [
    { flow: 'A11', title: { en: 'Settings home', ar: 'الإعدادات' }, path: '/settings', order: 1, states: ['first_use', 'loading'] },
    { flow: 'A11', title: { en: 'Profile and residency', ar: 'الملف وموقع البيانات' }, path: '/settings/organisation', order: 2, states: ['error', 'denied'] },
    { flow: 'A11', title: { en: 'Language and formats', ar: 'اللغة والتنسيقات' }, path: '/settings/language', order: 3 },
    { flow: 'A11', title: { en: 'Channels', ar: 'القنوات' }, path: '/settings/channels', order: 4, states: ['empty'] },
    { flow: 'A11', title: { en: 'Settings as auditor', ar: 'الإعدادات بصفة مدقق' }, path: '/settings/organisation', order: 5, as: 'p_huda' },
    { flow: 'A13', title: { en: 'Builder defaults', ar: 'إعدادات البناء الافتراضية' }, path: '/settings/builder-defaults', order: 1, states: ['loading', 'error'] },
    { flow: 'A10', title: { en: 'Releases', ar: 'الإصدارات' }, path: '/admin/releases', order: 1, states: ['empty', 'loading'] },
    { flow: 'A10', title: { en: 'Platform releases', ar: 'إصدارات المنصة' }, path: '/admin/releases?tab=platform', order: 2 },
    { flow: 'A10', title: { en: 'Release waiting, reminded', ar: 'إصدار بانتظار الاعتماد مع تذكير' }, path: '/admin/releases/rel_invoice_33', order: 3 },
    { flow: 'A10', title: { en: 'Approval cancelled', ar: 'اعتماد ملغى' }, path: '/admin/releases/rel_close_21', order: 4 },
    { flow: 'A10', title: { en: 'Own agent release', ar: 'إصدار وكيل بناه المسؤول' }, path: '/admin/releases/rel_access_13', order: 5, as: 'p_omar' },
    { flow: 'A10', title: { en: 'Live for one group', ar: 'يعمل لمجموعة واحدة' }, path: '/admin/releases/rel_tickets_42', order: 6 },
    { flow: 'A10', title: { en: 'Rollback blocked', ar: 'تراجع متوقف' }, path: '/admin/releases/rel_leave_23', order: 7 },
    { flow: 'P10', title: { en: 'Environments', ar: 'البيئات' }, path: '/settings/environments', order: 1, states: ['loading'] },
    { flow: 'P10', title: { en: 'Release blocked by scope', ar: 'إصدار متوقف بسبب الصلاحية' }, path: '/admin/releases/rel_vendor_04', order: 2 },
    { flow: 'P11', title: { en: 'Models and routes', ar: 'النماذج والمسارات' }, path: '/settings/models', order: 1, states: ['empty'] },
    { flow: 'P11', title: { en: 'Routes', ar: 'المسارات' }, path: '/settings/models?tab=routes', order: 2 },
    { flow: 'P11', title: { en: 'Quotas', ar: 'الحصص' }, path: '/settings/quotas', order: 3 },
    { flow: 'P11', title: { en: 'Guardrails', ar: 'الضوابط' }, path: '/settings/guardrails', order: 4 },
    { flow: 'P11', title: { en: 'Data sync', ar: 'مزامنة البيانات' }, path: '/settings/sync', order: 5 },
    { flow: 'P11', title: { en: 'Features', ar: 'الميزات' }, path: '/settings/features', order: 6 },
    { flow: 'P11', title: { en: 'API keys', ar: 'مفاتيح API' }, path: '/settings/api-keys', order: 7, states: ['empty'] },
    { flow: 'P11', title: { en: 'Tracing', ar: 'التتبع' }, path: '/settings/tracing', order: 8 },
    { flow: 'P11', title: { en: 'FDE permissions', ar: 'صلاحيات المهندسين الميدانيين' }, path: '/settings/fde', order: 9 },
    { flow: 'P11', title: { en: 'Guardrails as FDE', ar: 'الضوابط بصفة مهندس ميداني' }, path: '/settings/guardrails', order: 10, as: 'p_fde_ali' },
    { flow: 'P12', title: { en: 'Changes waiting', ar: 'تغييرات بانتظار الاعتماد' }, path: '/settings/changes', order: 1, states: ['empty'] },
    { flow: 'P12', title: { en: 'Scheduled changes', ar: 'التغييرات المجدولة' }, path: '/settings/changes?tab=scheduled', order: 2 },
    { flow: 'P12', title: { en: 'History', ar: 'السجل' }, path: '/settings/changes?tab=history', order: 3 },
    { flow: 'P12', title: { en: 'Roll back', ar: 'الرجوع' }, path: '/settings/changes?tab=history&rollback=40', order: 4 },
    { flow: 'P12', title: { en: 'Approval rules', ar: 'قواعد الاعتماد' }, path: '/settings/changes?tab=rules', order: 5 },
    { flow: 'P12', title: { en: 'Second admin approves', ar: 'يعتمد مسؤول ثانٍ' }, path: '/settings/changes/CH-3121', order: 6 },
    { flow: 'P12', title: { en: 'FDE request with evidence', ar: 'طلب مهندس ميداني مع أدلة' }, path: '/settings/changes/CH-3124', order: 7 },
    { flow: 'P12', title: { en: 'Own change blocked', ar: 'تغييرك بانتظار غيرك' }, path: '/settings/changes/CH-3107', order: 8 },
    { flow: 'P12', title: { en: 'Out of date', ar: 'لم يعد محدّثًا' }, path: '/settings/changes/CH-3119', order: 9 },
    { flow: 'P12', title: { en: 'Scheduled, skipped', ar: 'مجدول لم يُطبق' }, path: '/settings/changes/CH-3102', order: 10 },
    { flow: 'P12', title: { en: 'Drift from repository', ar: 'اختلاف عن المستودع' }, path: '/settings/changes/CH-3095', order: 11 },
    { flow: 'P12', title: { en: 'Failed and restored', ar: 'فشل واستُعيد' }, path: '/settings/changes/CH-3098', order: 12 },
    { flow: 'P12', title: { en: 'Import and export', ar: 'الاستيراد والتصدير' }, path: '/settings/configuration', order: 13 },
    { flow: 'P12', title: { en: 'Single admin, named deputy', ar: 'مسؤول وحيد ونائب مسمّى' }, path: '/settings/changes?tab=rules&single-admin', order: 14 },
    { flow: 'S23', segment: 'system', title: { en: 'Enforcement', ar: 'الإنفاذ' }, path: '/settings/enforcement', order: 1, states: ['loading', 'error'] },
    { flow: 'S10', segment: 'system', title: { en: 'Tenancy and residency', ar: 'العزل وموقع البيانات' }, path: '/settings/enforcement', order: 1 },
    { flow: 'S10', segment: 'system', title: { en: 'Residency map', ar: 'خريطة موقع البيانات' }, path: '/settings/organisation', order: 2 },
    { flow: 'S12', segment: 'system', title: { en: 'Language and accessibility', ar: 'اللغة وإمكانية الوصول' }, path: '/settings/language', order: 1 },
  ],
};
