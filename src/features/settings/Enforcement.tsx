import { DataTable, FactsRow, InlineAlert, Link, RelativeTime, StatusText, useToast, type DataTableColumn } from '@auton/ui';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { PolicyLock, ServiceState } from './types';
import { Block, SettingsPage, areaPath, useInvalidate } from './ui';

type Rule = { id: string; rule: Bi; refused: number };

/** S23.1 to S23.7, S10.1 to S10.5 (D41 stand-in figures): what is locked by policy, where settings are in force, tenancy and recovery. */
export function EnforcementPage() {
  const t = useT();
  const q = useApi(['settings', 'enforcement'], api.getEnforcement);
  return (
    <SettingsPage id="enforcement" title={t('Enforcement', 'التطبيق والإنفاذ')} loading={q.isLoading}
      facts={q.data ? [
        { label: t('Version in force', 'الإصدار الساري'), value: String(q.data.version), numeric: true },
        { label: t('Services on it', 'الخدمات عليه'), value: `${q.data.services.filter((s) => s.version === q.data!.version && s.state === 'in_force').length} / ${q.data.services.length}`, numeric: true },
        { label: t('Locked by policy', 'مقفلة بسياسة'), value: String(q.data.locks.length), numeric: true },
      ] : undefined}>
      <Async q={q} what={{ en: 'enforcement', ar: 'الإنفاذ' }}>{(d) => <Body d={d} />}</Async>
    </SettingsPage>
  );
}

function Body({ d }: { d: Awaited<ReturnType<typeof api.getEnforcement>> }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const toast = useToast();
  const invalidate = useInvalidate();
  const { user, has } = useSession();

  const lockCols: DataTableColumn<PolicyLock>[] = [
    { id: 'setting', header: t('Setting', 'الإعداد'), list: 'title', sortValue: (r) => bi(r.setting), cell: (r) => <Link href={areaPath(r.area)}>{bi(r.setting)}</Link> },
    { id: 'value', header: t('Locked to', 'مقفل على'), cell: (r) => bi(r.value), list: 'meta' },
    { id: 'policy', header: t('Policy', 'السياسة'), cell: (r) => bi(r.policy), list: 'meta' },
    { id: 'applies', header: t('Applies to', 'ينطبق على'), cell: (r) => bi(r.appliesTo), priority: 'low', list: 'none' },
    { id: 'since', header: t('Since', 'منذ'), cell: (r) => <RelativeTime date={r.since} locale={lang} />, priority: 'low', list: 'none' },
  ];
  const svcCols: DataTableColumn<ServiceState>[] = [
    { id: 'name', header: t('Service', 'الخدمة'), cell: (s) => `${bi(s.name)}, ${bi(s.region)}`, list: 'title' },
    { id: 'v', header: t('Version', 'الإصدار'), cell: (s) => String(s.version), align: 'end', list: 'meta' },
    { id: 'at', header: t('Confirmed', 'التأكيد'), cell: (s) => <RelativeTime date={s.at} locale={lang} />, list: 'meta' },
    { id: 'state', header: t('Status', 'الحالة'), list: 'trailing', cell: (s) => s.state === 'failed' ? <StatusText tone="danger">{t('Failed', 'فشل')}</StatusText>
      : s.state === 'applying' ? <StatusText tone="neutral">{t('Applying', 'قيد التطبيق')}</StatusText> : <StatusText tone="success">{t('In force', 'سارٍ')}</StatusText> },
  ];
  const r = d.refused30d;
  const rules: Rule[] = [
    { id: 'residency', rule: { en: 'Fallback or provider outside residency', ar: 'مسار احتياطي أو مزوّد خارج موقع البيانات' }, refused: r.residency },
    { id: 'quota', rule: { en: 'Quota above the contract baseline', ar: 'حصة أعلى من خط العقد الأساسي' }, refused: r.quota },
    { id: 'older', rule: { en: 'Saved from an older version', ar: 'حُفظ من إصدار أقدم' }, refused: r.older },
    { id: 'secrets', rule: { en: 'Secret written into configuration', ar: 'سرّ مكتوب في الإعدادات' }, refused: r.secrets },
    { id: 'floor', rule: { en: 'Below a policy floor', ar: 'دون حد أدنى بالسياسة' }, refused: r.floor },
  ];
  const ruleCols: DataTableColumn<Rule>[] = [
    { id: 'rule', header: t('Refused before applying', 'يُرفض قبل التطبيق'), cell: (x) => bi(x.rule), list: 'title' },
    { id: 'n', header: t('Last 30 days', 'آخر 30 يومًا'), cell: (x) => String(x.refused), align: 'end', list: 'trailing' },
  ];
  const tn = d.tenancy;

  return (
    <>
      {d.lastFailed && has('admin') && (
        <InlineAlert tone="warning" locale={lang} message={bi(d.lastFailed.alert ?? d.lastFailed.title)}
          action={{ label: t('Restore last working configuration', 'استعادة آخر إعداد يعمل'), onSelect: async () => { await api.restoreLastWorking(user!.id); invalidate(); toast.show({ tone: 'success', message: t('Last working configuration in force.', 'آخر إعداد يعمل ساري المفعول.') }); } }} />
      )}
      <Block first title={t('Locked by policy', 'مقفلة بسياسة')}>
        <DataTable label={t('Locked settings', 'الإعدادات المقفلة')} columns={lockCols} rows={d.locks} getRowId={(x) => x.id} rowLabel={(x) => bi(x.setting)} locale={lang} />
      </Block>
      <Block title={t('Where settings are in force', 'أين تسري الإعدادات')}>
        <DataTable label={t('Services', 'الخدمات')} columns={svcCols} rows={d.services} getRowId={(x) => x.id} rowLabel={(x) => `${bi(x.name)} ${bi(x.region)}`} locale={lang} />
      </Block>
      <Block title={t('Checks before applying', 'فحوص قبل التطبيق')}>
        <DataTable label={t('Checks', 'الفحوص')} columns={ruleCols} rows={rules} getRowId={(x) => x.id} rowLabel={(x) => bi(x.rule)} locale={lang} />
      </Block>
      <Block title={t('Tenancy', 'عزل العملاء')}>
        <FactsRow emptyText={t('Not set', 'غير محدد')} facts={[
          { label: t('Reads and writes checked, 30 days', 'عمليات القراءة والكتابة المفحوصة، 30 يومًا'), value: tn.checks30d.toLocaleString('en-US'), numeric: true },
          { label: t('Mismatches blocked', 'حالات عدم تطابق مُنعت'), value: String(tn.mismatches30d), numeric: true },
        ]} />
        {tn.mismatches30d > 0 && (
          <p className="m-0 max-w-[68ch] text-body-sm text-fg-secondary"><RelativeTime date={tn.lastMismatch.at} locale={lang} />{t(': ', ': ')}{bi(tn.lastMismatch.detail)}</p>
        )}
      </Block>
      <Block title={t('Recovery', 'التعافي')}>
        <FactsRow emptyText={t('Not set', 'غير محدد')} facts={[
          { label: t('Fails over between', 'التحويل الاحتياطي بين'), value: bi(tn.failoverPair) },
          { label: t('Data loss at most', 'أقصى فقد للبيانات'), value: t(`${tn.rpoMinutes} minutes`, `${tn.rpoMinutes} دقيقة`) },
          { label: t('Back within', 'العودة خلال'), value: t(`${tn.rtoHours} hours`, `${tn.rtoHours} ساعات`) },
        ]} />
        <p className="m-0 text-body-sm text-fg-secondary">
          {t('Backups are encrypted and stay in the Kingdom. If both sites fail, agents stop rather than move out of region. Last restore test ', 'النسخ الاحتياطية مشفرة وتبقى داخل المملكة، وإذا تعطل الموقعان تتوقف الوكلاء بدل الانتقال خارج المنطقة. آخر اختبار استعادة ')}
          <RelativeTime date={tn.lastRestoreTest} locale={lang} />{t(', next ', '، والتالي ')}<RelativeTime date={tn.nextRestoreTest} locale={lang} />.
        </p>
      </Block>
    </>
  );
}
