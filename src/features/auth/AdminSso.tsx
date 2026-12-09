import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Avatar, Button, ChangeReview, CodeBlock, DataTable, Dialog, EmptyState, Field, IdText, InlineAlert, Input, LedgerTimeline, ListRow,
  PageHeader, Radio, RelativeTime, Select, Sheet, StatusText, Stepper, StickyBar, Tabs, TextButton, Textarea, useToast,
  type DataTableColumn, type LedgerEntry, type StepperStep,
} from '@auton/ui';
import { ShieldCheck } from 'lucide-react';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { ApiError, forcedState } from '../../api/mock';
import { PEOPLE } from '../../api/fixtures/people';
import type { Role } from '../../api/types';
import { Async, ListSkeleton, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import {
  addDomain, adminsAfter, checkDomain, confirmRename, deleteMapping, getRunIdentity, getSso, getSsoHistory, rotateScimToken, runSsoTest,
  saveMapping, saveSettings, ssoCase,
} from './api';
import type { ProvisioningEvent, RoleMapping, SessionPolicy, SsoConnection, SsoTestStep } from './types';
import { useRoleWord } from './Me';
import { ReauthDialog, Row, SectionTitle, useReauth } from './ui';

type Tab = 'connection' | 'domains' | 'users' | 'roles' | 'sessions' | 'runs' | 'history';
const DAY = 24 * 3600e3;

/** /admin/sso: A1 status and test, domains, provisioning, role mappings, sessions and emergency route, run identity (S1), history. */
export function AdminSsoPage() {
  const t = useT();
  const lang = useLang();
  const nav = useNavigate();
  const { org } = useSession();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') ?? 'connection') as Tab;
  const q = useApi(['sso', org.id, ssoCase()], () => getSso(org.id));
  const [test, setTest] = useState<{ running: boolean; steps?: SsoTestStep[]; passed?: boolean }>({ running: false });
  const [dirty, setDirty] = useState(0);
  const toast = useToast().show;

  const runTest = async () => {
    setTest({ running: true });
    setParams((p) => { p.delete('tab'); return p; }, { replace: true });
    try {
      const r = await runSsoTest(org.id);
      setTest({ running: false, steps: r.steps, passed: r.passed });
      await q.refetch();
    } catch {
      setTest({ running: false });
      toast({ tone: 'danger', message: t('Could not run the test. Try again.', 'تعذّر تشغيل الاختبار. حاول مرة أخرى.') });
    }
  };

  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'connection', label: t('Connection', 'الاتصال') },
    { value: 'domains', label: t('Domains', 'النطاقات') },
    { value: 'users', label: t('Provisioning', 'تجهيز الحسابات') },
    { value: 'roles', label: t('Role mappings', 'ربط الأدوار'), count: q.data?.mappings.filter((m) => m.status !== 'ok').length || undefined },
    { value: 'sessions', label: t('Sessions and emergency', 'الجلسات والطوارئ') },
    { value: 'runs', label: t('Run identity', 'هوية التشغيل') },
    { value: 'history', label: t('History', 'السجل') },
  ];

  return (
    <Shell title={t('Sign-in and SSO', 'الدخول الموحّد')} width="reading" breadcrumbs={[{ label: t('Settings', 'الإعدادات') }, { label: t('Sign-in and SSO', 'الدخول الموحّد') }]}>
      <Async q={q} what={{ en: 'sign-in settings', ar: 'إعدادات الدخول' }}
        skeleton={<><PageHeader title="" loading facts={[{ label: '', value: '' }]} /><ListSkeleton /></>}
        empty={{ kind: 'first-use', icon: ShieldCheck, title: t('Single sign-on is not set up', 'الدخول الموحّد غير مُعَد'),
          description: t('People cannot sign in until it is.', 'لا يمكن لأحد الدخول قبل إعداده.'),
          action: { label: t('Set up SSO', 'إعداد الدخول الموحّد'), onSelect: () => nav('/admin/sso/setup') } }}
        isEmpty={(d) => d === null}>
        {(conn) => conn && (
          <SsoBody conn={conn} tab={tab} test={test} onTest={runTest} dirty={dirty} setDirty={setDirty} refetch={() => q.refetch()}
            tabsEl={<Tabs as="nav" className="mt-s6" label={t('Sign-in sections', 'أقسام الدخول')} value={tab}
              items={tabs.map((x) => ({ ...x, href: `/admin/sso${x.value === 'connection' ? '' : `?tab=${x.value}`}` }))}
              onNavigate={(v, e) => { e.preventDefault(); setParams((p) => { if (v === 'connection') p.delete('tab'); else p.set('tab', v); return p; }); }} />}
            />
        )}
      </Async>
    </Shell>
  );
}

function SsoBody({ conn, tab, test, onTest, dirty, setDirty, refetch, tabsEl }: {
  conn: SsoConnection; tab: Tab; test: { running: boolean; steps?: SsoTestStep[]; passed?: boolean }; onTest: () => void;
  dirty: number; setDirty: (n: number) => void; refetch: () => void; tabsEl: ReactNode;
}) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const { has, org } = useSession();
  const canEdit = has('admin');
  const failing = conn.health === 'down';
  const certDays = (new Date(conn.certificate.expiresAt).getTime() - Date.now()) / DAY;
  const broken = conn.mappings.filter((m) => m.status !== 'ok');

  const status = failing
    ? <StatusText tone="danger">{t('Failing', 'متعطّل')}</StatusText>
    : conn.health === 'degraded' ? <StatusText tone="warning">{t('Slow', 'بطيء')}</StatusText>
    : <StatusText tone="success">{t('Connected', 'متصل')}</StatusText>;

  return (
    <>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')}
        title={t('Sign-in and SSO', 'الدخول الموحّد')}
        facts={[
          { label: t('Status', 'الحالة'), value: status },
          { label: t('Provider', 'المزوّد'), value: <bdi dir="ltr">{conn.providerName} · {conn.protocol === 'oidc' ? 'OIDC' : 'SAML'}</bdi> },
          { label: t('Last tested', 'آخر اختبار'), value: <RelativeTime date={conn.lastTest.at} locale={lang} tone="inherit" /> },
          { label: t('Certificate', 'الشهادة'), value: certDays < 0
            ? <StatusText tone="danger">{t('Expired', 'منتهية')}</StatusText>
            : <StatusText tone={certDays < 30 ? 'warning' : 'neutral'} dot={certDays < 30}>{t('Expires', 'تنتهي')} <RelativeTime date={conn.certificate.expiresAt} locale={lang} tone="inherit" tense="future" /></StatusText> },
        ]}
        actions={<Button variant={dirty ? 'secondary' : 'primary'} loading={test.running} onClick={onTest}>{test.running ? t('Testing', 'جارٍ الاختبار') : t('Test sign-in', 'اختبار الدخول')}</Button>}
      />
      {forcedState() === 'stale' && (
        <div className="mt-s5"><StatusText tone="warning">{t('Health check not responding. Showing status from 9:10 AM.', 'فحص الحالة لا يستجيب. تظهر الحالة من 9:10 ص.')}</StatusText></div>
      )}
      {!canEdit && (
        <div className="mt-s5"><InlineAlert tone="neutral" message={t(`Only ${bi(org.name)} admins can change sign-in settings.`, `يغيّر إعدادات الدخول مسؤولو ${bi(org.name)} فقط.`)} /></div>
      )}
      {tabsEl}
      <div className="pt-s5">
        {tab === 'connection' && <ConnectionTab conn={conn} test={test} certDays={certDays} canEdit={canEdit} broken={broken.length} refetch={refetch} />}
        {tab === 'domains' && <DomainsTab conn={conn} canEdit={canEdit} refetch={refetch} />}
        {tab === 'users' && <ProvisioningTab conn={conn} canEdit={canEdit} refetch={refetch} />}
        {tab === 'roles' && <RolesTab conn={conn} canEdit={canEdit} refetch={refetch} />}
        {tab === 'sessions' && <SessionsTab conn={conn} canEdit={canEdit} setDirty={setDirty} refetch={refetch} />}
        {tab === 'runs' && <RunIdentityTab />}
        {tab === 'history' && <HistoryTab />}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ connection */

function ConnectionTab({ conn, test, certDays, canEdit, broken, refetch }: {
  conn: SsoConnection; test: { running: boolean; steps?: SsoTestStep[]; passed?: boolean }; certDays: number; canEdit: boolean; broken: number; refetch: () => void;
}) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const [, setParams] = useSearchParams();
  const [upload, setUpload] = useState(false);
  const [pem, setPem] = useState('');
  const [pemError, setPemError] = useState<string>();
  const reauth = useReauth(conn.policy.reauthMinutes);
  const toast = useToast().show;
  const failing = conn.health === 'down';

  const steps: StepperStep[] | undefined = test.steps?.map((s) => ({ id: s.id, title: bi(s.title), state: s.state, detail: s.detail ? bi(s.detail) : undefined }));

  return (
    <div className="flex flex-col gap-s5">
      {failing ? (
        <InlineAlert tone="danger" live="assertive"
          message={<>{t('Sign-in failing since', 'الدخول متعطّل منذ')} <RelativeTime date={conn.healthSince} locale={lang} tone="inherit" />. {t('The signing certificate expired. All admins were alerted.', 'انتهت شهادة التوقيع، وأُبلغ جميع المسؤولين.')}</>}
          action={canEdit ? { label: t('Upload certificate', 'رفع الشهادة'), onSelect: () => setUpload(true) } : undefined} />
      ) : certDays < 30 ? (
        <InlineAlert tone="warning"
          message={<>{t('Signing certificate expires', 'تنتهي شهادة التوقيع')} <RelativeTime date={conn.certificate.expiresAt} locale={lang} tone="inherit" tense="future" />. {t('Admins are alerted daily until it is replaced.', 'يُنبَّه المسؤولون يوميًا حتى استبدالها.')}</>}
          action={canEdit ? { label: t('Upload certificate', 'رفع الشهادة'), onSelect: () => setUpload(true) } : undefined} />
      ) : null}
      {broken > 0 && !failing && certDays >= 30 && (
        <InlineAlert tone="warning" message={t(`${broken} role mappings are broken and grant no role.`, `${broken} من روابط الأدوار معطّلة ولا تمنح أي دور.`)}
          action={{ label: t('Review mappings', 'مراجعة الربط'), onSelect: () => setParams((p) => { p.set('tab', 'roles'); return p; }) }} />
      )}

      {(test.running || steps) && (
        <section aria-labelledby="test-h">
          <SectionTitle id="test-h">{t('Test result', 'نتيجة الاختبار')}</SectionTitle>
          <div className="mt-s3 max-w-[540px]" aria-live="polite">
            {test.running ? <Stepper state="loading" label={t('Test steps', 'خطوات الاختبار')} locale={lang} steps={[{ id: 'a', title: '', state: 'upcoming' }, { id: 'b', title: '', state: 'upcoming' }, { id: 'c', title: '', state: 'upcoming' }]} />
              : <>
                <Stepper state="readonly" label={t('Test steps', 'خطوات الاختبار')} locale={lang} steps={steps!} />
                <div className="mt-s3">{test.passed
                  ? <StatusText tone="success" live>{t('All 5 steps passed.', 'نجحت الخطوات الخمس.')}</StatusText>
                  : <StatusText tone="danger" live>{t('Failed at step 2. Fix it, then test again.', 'تعذّر عند الخطوة 2. عالِج المشكلة ثم أعد الاختبار.')}</StatusText>}</div>
              </>}
          </div>
        </section>
      )}

      <section aria-labelledby="conn-h">
        <SectionTitle id="conn-h" actions={canEdit ? <TextButton tone="muted" onClick={() => reauth.run(() => nav('/admin/sso/setup'))}>{t('Replace connection', 'استبدال الاتصال')}</TextButton> : undefined}>
          {t('Connection', 'الاتصال')}
        </SectionTitle>
        <div className="mt-s2">
          <Row label={t('Protocol', 'البروتوكول')}><bdi dir="ltr">{conn.protocol === 'oidc' ? 'OpenID Connect' : 'SAML 2.0'}</bdi></Row>
          <Row label={t('Issuer', 'جهة الإصدار')}><IdText value={conn.issuer} truncate="middle" maxChars={40} locale={lang} /></Row>
          <Row label={conn.protocol === 'oidc' ? t('Client ID', 'معرّف العميل') : t('Entity ID', 'معرّف الكيان')}><IdText value={conn.clientId} locale={lang} /></Row>
          <Row label={conn.protocol === 'oidc' ? t('Redirect URI', 'رابط إعادة التوجيه') : t('Reply URL', 'رابط الرد')} hint={t(`Add this in ${conn.providerName}.`, `أضِفه في ${conn.providerName}.`)}><IdText value={conn.redirectUri} tone="secondary" locale={lang} /></Row>
          <Row label={t('Signing certificate', 'شهادة التوقيع')}>
            <IdText value={conn.certificate.thumbprint} copyable={false} locale={lang} />
            <StatusText tone={certDays < 0 ? 'danger' : certDays < 30 ? 'warning' : 'neutral'} dot={certDays < 30}>
              {certDays < 0 ? t('Expired', 'منتهية') : t('Expires', 'تنتهي')} <RelativeTime date={conn.certificate.expiresAt} locale={lang} tone="inherit" />
            </StatusText>
          </Row>
          {conn.protocol === 'oidc' && <Row label={t('Client secret', 'سرّ العميل')}><span className="text-fg-secondary">{t('Stored in the vault', 'محفوظ في الخزنة')}</span><span className="text-fg-tertiary">{t('Expires', 'ينتهي')} <RelativeTime date={conn.secretExpiresAt} locale={lang} tone="inherit" /></span></Row>}
          <Row label={t('Alerts', 'التنبيهات')} hint={t('Sent to every admin by email and in Auton.', 'تُرسل إلى كل مسؤول بالبريد وفي Auton.')}>
            {t('On any failure, and 30 days before a certificate or secret expires', 'عند أي تعطّل، وقبل 30 يومًا من انتهاء شهادة أو سرّ')}
          </Row>
          <Row label={t('Last test', 'آخر اختبار')}>
            <StatusText tone={conn.lastTest.passed ? 'success' : 'danger'}>{conn.lastTest.passed ? t('Passed', 'نجح') : t('Failed', 'فشل')}</StatusText>
            <span className="text-fg-secondary">{bi(conn.lastTest.by)} · <RelativeTime date={conn.lastTest.at} locale={lang} tone="inherit" /></span>
          </Row>
        </div>
      </section>

      <Dialog open={upload} onOpenChange={(o) => { setUpload(o); setPemError(undefined); }} locale={lang}
        title={t('Upload signing certificate', 'رفع شهادة التوقيع')}
        description={t(`Download it from ${conn.providerName}. Sign-in keeps using the current one until the test passes.`, `نزّلها من ${conn.providerName}. يستمر الدخول بالشهادة الحالية حتى ينجح الاختبار.`)}
        confirmLabel={t('Upload and test', 'رفع واختبار')} pendingLabel={t('Testing', 'جارٍ الاختبار')} closeOnConfirm={false}
        onConfirm={() => new Promise<void>((resolve) => {
          if (!pem.includes('BEGIN CERTIFICATE')) { setPemError(t('Paste the whole certificate, from BEGIN CERTIFICATE to END CERTIFICATE.', 'الصق الشهادة كاملة من BEGIN CERTIFICATE إلى END CERTIFICATE.')); resolve(); return; }
          reauth.run(() => setTimeout(() => { setUpload(false); setPem(''); toast({ tone: 'success', message: t('Certificate replaced. Test passed.', 'استُبدلت الشهادة ونجح الاختبار.') }); refetch(); }, 900));
          resolve();
        })}>
        <Field label={t('Certificate (PEM)', 'الشهادة (PEM)')} error={pemError}>
          <Textarea dir="ltr" rows={6} className="font-mono" value={pem} onChange={(e) => { setPem(e.target.value); setPemError(undefined); }} placeholder="-----BEGIN CERTIFICATE-----" />
        </Field>
      </Dialog>
      <ReauthDialog state={reauth} windowMinutes={conn.policy.reauthMinutes} />
    </div>
  );
}

/* ------------------------------------------------------------------ domains */

function DomainsTab({ conn, canEdit, refetch }: { conn: SsoConnection; canEdit: boolean; refetch: () => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const [checking, setChecking] = useState<string>();
  const [result, setResult] = useState<Record<string, 'not_found' | 'verified'>>({});
  const [value, setValue] = useState('');
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState(false);

  const check = async (d: string) => {
    setChecking(d);
    try { const r = await checkDomain(conn.orgId, d); setResult((x) => ({ ...x, [d]: r })); } finally { setChecking(undefined); }
  };
  const add = async () => {
    const v = value.trim().toLowerCase();
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v)) { setError(t('Enter a domain like company.sa.', 'أدخل نطاقًا مثل company.sa.')); return; }
    setAdding(true);
    try { await addDomain(conn.orgId, v); setValue(''); refetch(); }
    catch (e) { setError(e instanceof ApiError && e.kind === 'conflict' ? t('This domain is already listed.', 'هذا النطاق مدرج مسبقًا.') : t('Could not add the domain. Try again.', 'تعذّرت إضافة النطاق. حاول مرة أخرى.')); }
    finally { setAdding(false); }
  };

  return (
    <div className="flex max-w-[720px] flex-col gap-s5">
      <p className="text-body-sm text-fg-secondary">{t('People with these email domains sign in with this connection.', 'يدخل أصحاب البريد في هذه النطاقات عبر هذا الاتصال.')}</p>
      <ul className="m-0 flex list-none flex-col p-0">
        {conn.domains.map((d) => (
          <li key={d.domain} className="flex flex-col gap-s3 border-b border-default py-s4 last:border-b-0">
            <div className="flex flex-wrap items-baseline justify-between gap-s3">
              <span className="text-body-sm font-medium"><bdi dir="ltr">{d.domain}</bdi></span>
              {d.status === 'verified'
                ? <StatusText tone="success">{t('Verified', 'موثّق')} <RelativeTime date={d.verifiedAt} locale={lang} tone="inherit" /></StatusText>
                : <StatusText tone="warning">{t('Waiting for DNS record', 'بانتظار سجل DNS')}</StatusText>}
            </div>
            {d.status !== 'verified' && (
              <>
                <CodeBlock language="text" title={t('Add this TXT record at your DNS provider', 'أضِف سجل TXT هذا لدى مزوّد DNS')} code={`${d.domain}.  TXT  "${d.txt}"`} locale={lang} />
                <div className="flex flex-wrap items-center gap-s3">
                  {canEdit && <Button variant="secondary" size="sm" loading={checking === d.domain} onClick={() => check(d.domain)}>{t('Check now', 'تحقّق الآن')}</Button>}
                  {result[d.domain] === 'not_found' && <StatusText tone="warning" live>{t('Record not found yet. DNS changes can take up to an hour.', 'لم يُعثر على السجل بعد. قد يستغرق تحديث DNS حتى ساعة.')}</StatusText>}
                  <span className="text-caption text-fg-tertiary">{t('Added by', 'أضافه')} {bi(d.addedBy)}</span>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form className="flex flex-wrap items-end gap-s3" onSubmit={(e) => { e.preventDefault(); void add(); }} noValidate>
          <Field label={t('Add a domain', 'إضافة نطاق')} error={error} className="min-w-[240px] flex-1">
            <Input dir="ltr" value={value} onChange={(e) => { setValue(e.target.value); setError(undefined); }} placeholder="company.sa" spellCheck={false} />
          </Field>
          <Button type="submit" variant="secondary" loading={adding}>{t('Add domain', 'إضافة النطاق')}</Button>
        </form>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ provisioning (A1.4, D2) */

function ProvisioningTab({ conn, canEdit, refetch }: { conn: SsoConnection; canEdit: boolean; refetch: () => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const toast = useToast().show;
  const reauth = useReauth(conn.policy.reauthMinutes);
  const [mode, setMode] = useState(conn.provisioning);
  const [confirmMode, setConfirmMode] = useState(false);
  const [rotate, setRotate] = useState(false);
  const [newToken, setNewToken] = useState<string>();
  const partial = forcedState() === 'partial';

  const change: Record<ProvisioningEvent['change'], { label: string; tone: 'success' | 'neutral' | 'warning' | 'danger' | 'muted' }> = {
    created: { label: t('Created', 'أُنشئ'), tone: 'success' },
    first_sign_in: { label: t('Created at first sign-in', 'أُنشئ عند أول دخول'), tone: 'success' },
    updated: { label: t('Updated', 'حُدّث'), tone: 'neutral' },
    suspended: { label: t('Suspended', 'أُوقف'), tone: 'warning' },
    deactivated: { label: t('Removed', 'أُزيل'), tone: 'muted' },
    failed: { label: t('Not created', 'لم يُنشأ'), tone: 'danger' },
  };
  const cols: DataTableColumn<ProvisioningEvent>[] = [
    { id: 'person', header: t('Person', 'الشخص'), list: 'title', width: 220, sortValue: (r) => bi(r.personName),
      cell: (r) => <span className="flex min-w-0 flex-col"><span className="truncate">{bi(r.personName)}</span><bdi dir="ltr" className="truncate text-caption text-fg-tertiary">{r.email}</bdi></span> },
    { id: 'change', header: t('Change', 'التغيير'), list: 'trailing', width: 200,
      cell: (r) => <span className="flex flex-col"><StatusText tone={change[r.change].tone}>{change[r.change].label}</StatusText>{r.detail && <span className="text-caption text-fg-tertiary">{bi(r.detail)}</span>}</span> },
    { id: 'source', header: t('Source', 'المصدر'), list: 'meta', width: 160, cell: (r) => (r.source === 'scim' ? t('SCIM sync', 'مزامنة SCIM') : t('First sign-in', 'أول دخول')) },
    { id: 'at', header: t('When', 'الوقت'), list: 'meta', width: 140, sortValue: (r) => new Date(r.at), cell: (r) => <RelativeTime date={r.at} locale={lang} tone="inherit" /> },
  ];

  return (
    <div className="flex flex-col gap-s5">
      <section aria-labelledby="prov-h" className="max-w-[720px]">
        <SectionTitle id="prov-h">{t('How people get an account', 'كيف تُنشأ الحسابات')}</SectionTitle>
        <Radio className="mt-s3" value={mode} disabled={!canEdit} onValueChange={(v) => { setMode(v as typeof mode); if (v !== conn.provisioning) setConfirmMode(true); }}
          aria-label={t('How people get an account', 'كيف تُنشأ الحسابات')}
          options={[
            { value: 'scim', label: t(`From ${conn.providerName} (SCIM)`, `من ${conn.providerName} عبر SCIM`), hint: t('Created, updated and removed automatically.', 'تُنشأ وتُحدَّث وتُزال تلقائيًا.') },
            { value: 'first_sign_in', label: t('At first sign-in', 'عند أول دخول'), hint: t('Created when someone first signs in. Removal is by an admin.', 'تُنشأ عند أول دخول، وتُزال بواسطة مسؤول.') },
          ]} />
      </section>

      {conn.provisioning === 'scim' && (
        <section aria-labelledby="scim-h" className="max-w-[720px]">
          <SectionTitle id="scim-h">{t('SCIM sync', 'مزامنة SCIM')}</SectionTitle>
          <div className="mt-s2">
            <Row label={t('Last sync', 'آخر مزامنة')}>
              {partial ? <StatusText tone="warning">{t('Sync status unknown', 'حالة المزامنة غير معروفة')}</StatusText>
                : <><StatusText tone={conn.scim.errors ? 'warning' : 'success'}>{conn.scim.errors ? t(`${conn.scim.errors} error`, `خطأ واحد`) : t('No errors', 'دون أخطاء')}</StatusText><RelativeTime date={conn.scim.lastSyncAt} locale={lang} tone="inherit" /></>}
            </Row>
            <Row label={t('Synced', 'المُزامَن')}><span className="tabular-nums">{t(`${conn.scim.people} people, ${conn.scim.groups} groups`, `${conn.scim.people} شخصًا، ${conn.scim.groups} مجموعة`)}</span></Row>
            <Row label={t('SCIM endpoint', 'نقطة SCIM')}><IdText value={`https://${conn.redirectUri.split('/')[2]}/scim/v2`} locale={lang} /></Row>
            <Row label={t('Token', 'الرمز')} hint={<>{t('Created', 'أُنشئ')} <RelativeTime date={conn.scim.tokenCreatedAt} locale={lang} tone="inherit" /></>}>
              <IdText value={conn.scim.tokenId} copyable={false} locale={lang} />
              {canEdit && <TextButton tone="muted" onClick={() => setRotate(true)}>{t('Rotate token', 'تدوير الرمز')}</TextButton>}
            </Row>
          </div>
        </section>
      )}

      <section aria-labelledby="ev-h">
        <SectionTitle id="ev-h">{t('Recent account changes', 'آخر تغييرات الحسابات')}</SectionTitle>
        <div className="mt-s3">
          <DataTable label={t('Recent account changes', 'آخر تغييرات الحسابات')} columns={cols} rows={conn.events} getRowId={(r) => r.id} rowLabel={(r) => bi(r.personName)}
            locale={lang} density="compact" paging="none" defaultSort={{ id: 'at', direction: 'desc' }}
            empty={<EmptyState locale={lang} title={t('No account changes yet', 'لا تغييرات في الحسابات بعد')} />} />
        </div>
      </section>

      <Dialog open={confirmMode} onOpenChange={(o) => { if (!o) { setConfirmMode(false); setMode(conn.provisioning); } }} locale={lang}
        title={mode === 'first_sign_in' ? t('Create accounts at first sign-in?', 'إنشاء الحسابات عند أول دخول؟') : t('Create accounts with SCIM?', 'إنشاء الحسابات عبر SCIM؟')}
        description={mode === 'first_sign_in'
          ? t(`SCIM sync stops. People removed in ${conn.providerName} keep their Auton account until an admin removes it.`, `تتوقف مزامنة SCIM. يبقى حساب من يُزال من ${conn.providerName} في Auton حتى يزيله مسؤول.`)
          : t(`Accounts follow ${conn.providerName}. People not in the synced groups lose access at the next sync.`, `تتبع الحسابات ${conn.providerName}. يفقد الوصول من ليس في المجموعات المُزامَنة عند المزامنة التالية.`)}
        confirmLabel={t('Change provisioning', 'تغيير طريقة التجهيز')} pendingLabel={t('Saving', 'جارٍ الحفظ')}
        onConfirm={() => new Promise<void>((resolve) => {
          reauth.run(async () => {
            await saveSettings(conn.orgId, { provisioning: mode });
            refetch();
            toast({ tone: 'success', message: t('Provisioning changed. In force now.', 'تغيّرت طريقة التجهيز وهي سارية الآن.') });
          });
          setConfirmMode(false);
          resolve();
        })} />

      <Dialog open={rotate} onOpenChange={(o) => { setRotate(o); if (!o) setNewToken(undefined); }} locale={lang}
        title={newToken ? t('Copy the new token now', 'انسخ الرمز الجديد الآن') : t('Rotate the SCIM token?', 'تدوير رمز SCIM؟')}
        description={newToken ? t(`It is shown once. Paste it in ${conn.providerName}; sync stops until you do.`, `يظهر مرة واحدة. الصقه في ${conn.providerName}، وتتوقف المزامنة حتى ذلك.`)
          : t(`The current token stops working at once. Sync pauses until the new one is in ${conn.providerName}.`, `يتوقف الرمز الحالي فورًا، وتتوقف المزامنة حتى يُضاف الجديد في ${conn.providerName}.`)}
        tone={newToken ? 'default' : 'danger'}
        confirmLabel={newToken ? t('Done', 'تم') : t('Rotate token', 'تدوير الرمز')} pendingLabel={t('Rotating', 'جارٍ التدوير')} closeOnConfirm={!!newToken}
        onConfirm={async () => {
          if (newToken) return;
          await new Promise<void>((resolve) => reauth.run(async () => { await rotateScimToken(conn.orgId); setNewToken(`scim_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`); refetch(); resolve(); }));
        }}>
        {newToken && <CodeBlock language="text" code={newToken} locale={lang} />}
      </Dialog>
      <ReauthDialog state={reauth} windowMinutes={conn.policy.reauthMinutes} />
    </div>
  );
}

/* ------------------------------------------------------------------ role mappings (A1.3, A1.7, A2.7) */

function RolesTab({ conn, canEdit, refetch }: { conn: SsoConnection; canEdit: boolean; refetch: () => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const role = useRoleWord();
  const toast = useToast().show;
  const reauth = useReauth(conn.policy.reauthMinutes);
  const [remove, setRemove] = useState<RoleMapping>();
  const [edit, setEdit] = useState<RoleMapping | 'new'>();
  const [group, setGroup] = useState('');
  const [newRole, setNewRole] = useState<Role>('builder');
  const [formError, setFormError] = useState<string>();
  const { org } = useSession();
  const roles: Role[] = ['admin', 'team_admin', 'builder', 'auditor'];
  const admins = adminsAfter(conn.mappings);
  const adminNames = PEOPLE.filter((p) => p.status === 'active' && p.roles.includes('admin')).map((p) => bi(p.name));
  const blocksRemove = remove ? adminsAfter(conn.mappings.filter((m) => m.id !== remove.id)) === 0 : false;

  const openEdit = (m: RoleMapping | 'new') => { setEdit(m); setGroup(m === 'new' ? '' : m.group); setNewRole(m === 'new' ? 'builder' : m.role); setFormError(undefined); };

  const statusCell = (m: RoleMapping) => m.status === 'ok'
    ? <StatusText tone="success">{t('Active', 'فعّال')}</StatusText>
    : m.status === 'deleted'
      ? <StatusText tone="danger" detail={t('Grants no role', 'لا يمنح أي دور')}>{t('Broken: group not found', 'معطّل: المجموعة غير موجودة')}</StatusText>
      : <StatusText tone="warning" detail={t('Grants no role', 'لا يمنح أي دور')}>{t('Renamed to', 'أصبح اسمها')} <bdi dir="ltr">{m.renamedTo}</bdi></StatusText>;

  const cols: DataTableColumn<RoleMapping>[] = [
    { id: 'group', header: t(`${conn.providerName} group`, `مجموعة ${conn.providerName}`), list: 'title', width: 260, sortValue: (r) => r.group,
      cell: (r) => <span className="flex min-w-0 flex-col"><bdi dir="ltr" className={r.status === 'ok' ? 'truncate' : 'truncate text-fg-secondary line-through'}>{r.group}</bdi><IdText value={r.groupId} copyable={false} className="text-caption" locale={lang} /></span> },
    { id: 'role', header: t('Auton role', 'دور Auton'), list: 'meta', width: 160, sortValue: (r) => r.role, cell: (r) => role(r.role) },
    { id: 'members', header: t('Members', 'الأعضاء'), align: 'end', width: 110, list: 'meta', sortValue: (r) => r.members, cell: (r) => <span className="tabular-nums">{r.status === 'deleted' ? 0 : r.members}</span> },
    { id: 'status', header: t('Status', 'الحالة'), width: 300, list: 'trailing', sortValue: (r) => r.status, cell: statusCell },
  ];

  const save = async () => {
    if (edit === 'new' && !group.trim()) { setFormError(t(`Enter the group name as it appears in ${conn.providerName}.`, `أدخل اسم المجموعة كما يظهر في ${conn.providerName}.`)); throw new Error('invalid'); }
    try {
      await saveMapping(conn.orgId, edit === 'new' ? { group: group.trim(), role: newRole } : { ...(edit as RoleMapping), role: newRole });
      refetch();
      toast({ tone: 'success', message: t('Mapping saved. Roles update at next sign-in.', 'حُفظ الربط، وتُحدَّث الأدوار عند الدخول التالي.') });
    } catch (e) {
      if (e instanceof ApiError && e.message === 'last_admin') setFormError(t('Refused: this leaves no active admin. Map another group to Admin first.', 'مرفوض: لن يبقى مسؤول فعّال. اربط مجموعة أخرى بدور المسؤول أولًا.'));
      else setFormError(t('Could not save. Nothing changed. Try again.', 'تعذّر الحفظ ولم يتغير شيء. حاول مرة أخرى.'));
      throw e;
    }
  };

  return (
    <div className="flex flex-col gap-s4">
      {admins <= 1 && (
        <InlineAlert tone="warning" message={t(`Only 1 active admin left (${adminNames[0]}). If ${conn.providerName} removes them, nobody can change Auton settings.`, `بقي مسؤول فعّال واحد فقط (${adminNames[0]}). إن أزاله ${conn.providerName} فلن يستطيع أحد تغيير إعدادات Auton.`)} />
      )}
      <DataTable label={t('Role mappings', 'ربط الأدوار')} columns={cols} rows={conn.mappings} getRowId={(r) => r.id} rowLabel={(r) => r.group} locale={lang} paging="none"
        toolbar={<div className="flex w-full flex-wrap items-center justify-between gap-s3">
          <span className="text-caption text-fg-tertiary">{t('Everyone who signs in is a business user. Mappings add roles.', 'كل من يدخل مستخدم أعمال، والربط يضيف الأدوار.')}</span>
          {canEdit && <Button size="sm" variant="secondary" onClick={() => openEdit('new')}>{t('Add mapping', 'إضافة ربط')}</Button>}
        </div>}
        rowActions={canEdit ? (r) => [
          ...(r.status === 'renamed' ? [{ label: t(`Use ${r.renamedTo}`, `استخدام ${r.renamedTo}`), onSelect: async () => { await confirmRename(conn.orgId, r.id); refetch(); toast({ tone: 'success', message: t('Mapping fixed. Roles are granted again.', 'أُصلح الربط وعادت الأدوار.') }); } }] : []),
          ...(r.status === 'ok' ? [{ label: t('Change role', 'تغيير الدور'), onSelect: () => openEdit(r) }] : []),
          { type: 'separator' as const },
          { label: t('Remove mapping', 'إزالة الربط'), tone: 'danger' as const, onSelect: () => setRemove(r) },
        ] : undefined}
        empty={<EmptyState locale={lang} title={t('No role mappings', 'لا يوجد ربط للأدوار')} description={t('Everyone who signs in is a business user.', 'كل من يدخل مستخدم أعمال.')} />}
      />

      <Dialog open={!!remove} onOpenChange={(o) => !o && setRemove(undefined)} locale={lang} tone="danger"
        title={t('Remove this mapping?', 'إزالة هذا الربط؟')}
        description={remove && (blocksRemove
          ? t(`Removing ${remove.group} leaves ${bi(org.name)} with no active admin, so it is refused. Map another group to Admin first.`, `إزالة ${remove.group} تترك ${bi(org.name)} دون مسؤول فعّال، لذا هي مرفوضة. اربط مجموعة أخرى بدور المسؤول أولًا.`)
          : t(`${remove.members} people lose the ${role(remove.role)} role at their next sign-in, unless another mapping gives it.`, `يفقد ${remove.members} أشخاص دور ${role(remove.role)} عند دخولهم التالي، ما لم يمنحه ربط آخر.`))}
        alert={blocksRemove ? { tone: 'danger', message: t('Auton always keeps at least one active admin.', 'يحتفظ Auton دائمًا بمسؤول فعّال واحد على الأقل.') } : undefined}
        confirmLabel={t('Remove mapping', 'إزالة الربط')} confirmDisabled={blocksRemove} pendingLabel={t('Removing', 'جارٍ الإزالة')}
        onConfirm={() => new Promise<void>((resolve, reject) => {
          const r = remove!;
          reauth.run(async () => {
            try { await deleteMapping(conn.orgId, r.id); refetch(); toast({ message: t(`Removed ${r.group}.`, `أُزيل ${r.group}.`) }); }
            catch { toast({ tone: 'danger', message: t('Refused: this leaves no active admin.', 'مرفوض: لن يبقى مسؤول فعّال.') }); }
          });
          setRemove(undefined);
          resolve(); void reject;
        })} />

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(undefined)} locale={lang} closeOnConfirm={false}
        title={edit === 'new' ? t('Add a role mapping', 'إضافة ربط دور') : t('Change role', 'تغيير الدور')}
        confirmLabel={edit === 'new' ? t('Add mapping', 'إضافة الربط') : t('Change role', 'تغيير الدور')} pendingLabel={t('Saving', 'جارٍ الحفظ')}
        onConfirm={async () => { await save().then(() => setEdit(undefined)).catch(() => undefined); }}>
        <div className="flex flex-col gap-s4">
          <Field label={t(`${conn.providerName} group`, `مجموعة ${conn.providerName}`)} error={edit === 'new' ? formError : undefined} readOnly={edit !== 'new'}>
            <Input dir="ltr" value={group} onChange={(e) => { setGroup(e.target.value); setFormError(undefined); }} readOnly={edit !== 'new'} placeholder="Finance-Approvers" />
          </Field>
          <Field label={t('Auton role', 'دور Auton')} error={edit !== 'new' ? formError : undefined}>
            <Select value={newRole} onChange={(e) => { setNewRole(e.target.value as Role); setFormError(undefined); }} width="full">
              {roles.map((r) => <option key={r} value={r}>{role(r)}</option>)}
            </Select>
          </Field>
        </div>
      </Dialog>
      <ReauthDialog state={reauth} windowMinutes={conn.policy.reauthMinutes} />
    </div>
  );
}

/* ------------------------------------------------------------------ sessions and emergency (S1.4, S1.5, A1.5, A1.8, A1.9) */

function SessionsTab({ conn, canEdit, setDirty, refetch }: { conn: SsoConnection; canEdit: boolean; setDirty: (n: number) => void; refetch: () => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const toast = useToast().show;
  const reauth = useReauth(conn.policy.reauthMinutes);
  const [policy, setPolicy] = useState<SessionPolicy>(conn.policy);
  const [review, setReview] = useState(false);
  const [applying, setApplying] = useState(false);
  const changed = (Object.keys(policy) as (keyof SessionPolicy)[]).filter((k) => policy[k] !== conn.policy[k]);
  const set = (k: keyof SessionPolicy, v: number) => { const next = { ...policy, [k]: v }; setPolicy(next); setDirty((Object.keys(next) as (keyof SessionPolicy)[]).filter((x) => next[x] !== conn.policy[x]).length); };

  const minutes = (n: number) => t(`${n} minutes`, `${n} دقيقة`);
  const hours = (n: number) => t(`${n} hours`, `${n} ساعة`);
  const fields = [
    { key: 'idleMinutes', label: t('Idle sign-out', 'الخروج عند الخمول') },
    { key: 'maxHours', label: t('Longest session', 'أطول جلسة') },
    { key: 'reauthMinutes', label: t('Sign in again before high-impact changes', 'إعادة الدخول قبل التغييرات عالية الأثر') },
  ];
  const fmt = (p: SessionPolicy) => ({ idleMinutes: minutes(p.idleMinutes), maxHours: hours(p.maxHours), reauthMinutes: minutes(p.reauthMinutes) });

  return (
    <div className="flex flex-col gap-s5 pb-s7">
      <section aria-labelledby="sess-h" className="max-w-[760px]">
        <SectionTitle id="sess-h">{t('Sessions', 'الجلسات')}</SectionTitle>
        <div className="mt-s2">
          <Row label={t('Idle sign-out', 'الخروج عند الخمول')} hint={t('People return to where they were after signing in again.', 'يعود الشخص إلى حيث كان بعد إعادة الدخول.')}>
            <Select aria-label={t('Idle sign-out', 'الخروج عند الخمول')} value={policy.idleMinutes} disabled={!canEdit} onChange={(e) => set('idleMinutes', +e.target.value)}>
              {[15, 30, 60, 120].map((n) => <option key={n} value={n}>{minutes(n)}</option>)}
            </Select>
          </Row>
          <Row label={t('Longest session', 'أطول جلسة')}>
            <Select aria-label={t('Longest session', 'أطول جلسة')} value={policy.maxHours} disabled={!canEdit} onChange={(e) => set('maxHours', +e.target.value)}>
              {[8, 12, 24].map((n) => <option key={n} value={n}>{hours(n)}</option>)}
            </Select>
          </Row>
          <Row label={t('Sign in again before high-impact changes', 'إعادة الدخول قبل التغييرات عالية الأثر')} hint={t('Stopping all agents, sign-in settings, residency.', 'إيقاف كل الوكلاء، وإعدادات الدخول، وموقع البيانات.')}>
            <Select aria-label={t('Sign in again before high-impact changes', 'إعادة الدخول قبل التغييرات عالية الأثر')} value={policy.reauthMinutes} disabled={!canEdit} onChange={(e) => set('reauthMinutes', +e.target.value)}>
              {[5, 15, 30, 60].map((n) => <option key={n} value={n}>{t(`If last sign-in is over ${n} minutes ago`, `إن مضى على آخر دخول أكثر من ${n} دقيقة`)}</option>)}
            </Select>
          </Row>
          <Row label={t(`When ${conn.providerName} is down`, `عند تعطّل ${conn.providerName}`)}>
            <span className="text-fg-secondary">{t('Sessions end on time, never extended. New sign-ins only by the emergency route.', 'تنتهي الجلسات في موعدها دون تمديد، والدخول الجديد عبر مسار الطوارئ فقط.')}</span>
          </Row>
        </div>
      </section>

      <section aria-labelledby="em-h" className="max-w-[760px]">
        <SectionTitle id="em-h">{t('Emergency sign-in', 'دخول الطوارئ')}</SectionTitle>
        <p className="mt-s2 text-body-sm text-fg-secondary">{t('For admins when single sign-on is down. Every use is recorded and all other admins are told.', 'للمسؤولين عند تعطّل الدخول الموحّد. يُسجَّل كل استخدام ويُبلغ بقية المسؤولين.')}</p>
        <ul className="m-0 mt-s3 list-none p-0" aria-label={t('Emergency accounts', 'حسابات الطوارئ')}>
          {conn.breakGlass.map((b) => (
            <ListRow key={b.id} locale={lang} title={<bdi dir="ltr">{b.account}</bdi>}
              meta={[bi(b.holder), bi(b.factor), b.lastUsedAt ? <>{t('Last used', 'آخر استخدام')} <RelativeTime date={b.lastUsedAt} locale={lang} tone="inherit" /></> : t('Never used', 'لم يُستخدم')]}
              trailing={b.status === 'ready' ? <StatusText tone="success">{t('Ready', 'جاهز')}</StatusText> : <StatusText tone="danger">{t('Locked', 'مقفل')}</StatusText>} />
          ))}
        </ul>
        <div className="mt-s2">
          <Row label={t('Address', 'العنوان')} hint={t('Not linked from the sign-in page.', 'غير مرتبط بصفحة الدخول.')}><IdText value={`https://${conn.redirectUri.split('/')[2]}/sign-in/emergency`} locale={lang} /></Row>
          <Row label={t('Each use', 'عند كل استخدام')}><span className="text-fg-secondary">{t('Second factor, a reason, a 1 hour session, an alert to every other admin', 'عامل ثانٍ وسبب وجلسة ساعة واحدة وتنبيه لبقية المسؤولين')}</span></Row>
        </div>
      </section>

      {changed.length > 0 && (
        <StickyBar placement="bottom" position="section" locale={lang} status="unsaved" className="-mx-s4 w-auto"
          start={<span className="text-label tabular-nums">{t(`Unsaved changes (${changed.length})`, `تغييرات غير محفوظة (${changed.length})`)}</span>}
          end={<><Button variant="ghost" onClick={() => { setPolicy(conn.policy); setDirty(0); }}>{t('Discard', 'تجاهل')}</Button><Button variant="primary" onClick={() => setReview(true)}>{t('Review changes', 'مراجعة التغييرات')}</Button></>} />
      )}

      <Sheet open={review} onOpenChange={setReview} size="lg" locale={lang} title={t('Review changes', 'مراجعة التغييرات')}>
        <ChangeReview kind="settings" state={applying ? 'applying' : 'previewed'} highImpact locale={lang}
          applying={applying ? { done: 3, total: 9, label: t('Applying to services', 'جارٍ التطبيق على الخدمات') } : undefined}
          change={{
            id: 'CH-SSO-118', title: t('Change session rules', 'تغيير قواعد الجلسات'), author: { name: t('Noura Alharbi', 'نورة الحربي') }, at: new Date(),
            before: fmt(conn.policy), after: fmt(policy), fields: fields.map((f) => ({ key: f.key, label: f.label })),
            impact: [{ kind: 'people', direction: 'affected', count: conn.scim.people, text: t('new sessions follow the new rules', 'تتبع الجلسات الجديدة القواعد الجديدة') }],
          }}
          onEdit={() => setReview(false)} onDiscard={() => { setPolicy(conn.policy); setDirty(0); setReview(false); }}
          onPrimary={() => reauth.run(async () => {
            setApplying(true);
            try {
              await saveSettings(conn.orgId, { policy });
              setReview(false); setDirty(0); refetch();
              toast({ tone: 'success', message: t('In force for new sessions.', 'سارية على الجلسات الجديدة.') });
            } catch { toast({ tone: 'danger', message: t('Not saved. Nothing changed. Try again.', 'لم يُحفظ ولم يتغير شيء. حاول مرة أخرى.') }); }
            finally { setApplying(false); }
          })} />
      </Sheet>
      <ReauthDialog state={reauth} windowMinutes={conn.policy.reauthMinutes} />
    </div>
  );
}

/* ------------------------------------------------------------------ run identity (S1.2, S1.3, S1.6) */

function RunIdentityTab() {
  const nav = useNavigate();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const q = useApi(['run-identity'], getRunIdentity);
  return (
    <Async q={q} what={{ en: 'run identity', ar: 'هوية التشغيل' }}>
      {(d) => (
        <div className="flex flex-col gap-s5">
          <div className="max-w-[760px]">
            <Row label={t('Each run', 'كل تشغيل')}><span>{t(`Its own identity, valid ${d.lifeMinutes} minutes, for that run only`, `هوية خاصة به، صالحة ${d.lifeMinutes} دقيقة، لذلك التشغيل فقط`)}</span></Row>
            <Row label={t('Checked at', 'يُتحقق منها في')}><span>{t('The gateway, on every call', 'البوابة، عند كل استدعاء')}</span></Row>
            <Row label={t('Renewal', 'التجديد')}><span>{t('Only while the person it acts for is still active', 'فقط ما دام الشخص الذي يعمل نيابة عنه فعّالًا')}</span></Row>
            <Row label={t('Access by default', 'الوصول الافتراضي')}><span>{t('The access of the person who starts the run', 'صلاحيات الشخص الذي يبدأ التشغيل')}</span></Row>
            <Row label={t('Last 24 hours', 'آخر 24 ساعة')}>
              <span className="tabular-nums">{t(`${d.issued24h.toLocaleString('en')} issued`, `${d.issued24h.toLocaleString('en')} صادرة`)}</span>
              <StatusText tone={d.refused24h ? 'warning' : 'success'}><span className="tabular-nums">{t(`${d.refused24h} refused`, `${d.refused24h} مرفوضة`)}</span></StatusText>
            </Row>
          </div>

          <section aria-labelledby="wide-h">
            <SectionTitle id="wide-h">{t('Wider access', 'وصول أوسع')}</SectionTitle>
            <p className="mt-s2 text-body-sm text-fg-secondary">{t('Approved by the agent owner, with a scope and an end date.', 'باعتماد مالك الوكيل، مع نطاق وتاريخ انتهاء.')}</p>
            <div className="mt-s3">
              <DataTable label={t('Wider access', 'وصول أوسع')} locale={lang} paging="none" rows={d.exceptions} getRowId={(r) => r.id} rowLabel={(r) => bi(r.agentName)}
                onNavigate={nav} rowHref={(r) => `/agents/${r.agentId}`}
                columns={[
                  { id: 'agent', header: t('Agent', 'الوكيل'), list: 'title', width: 220, cell: (r) => <span className="flex min-w-0 items-center gap-s2"><Avatar kind="agent" size="sm" name={bi(r.agentName)} agentId={r.agentId} decorative /><span className="truncate">{bi(r.agentName)}</span></span> },
                  { id: 'owner', header: t('Owner', 'المالك'), list: 'meta', width: 170, cell: (r) => bi(r.owner) },
                  { id: 'access', header: t('Access', 'الوصول'), list: 'meta', width: 260, cell: (r) => <span className="flex flex-col"><span>{bi(r.access)}</span><span className="text-caption text-fg-tertiary">{bi(r.scope)}</span></span> },
                  { id: 'ends', header: t('Ends', 'ينتهي'), list: 'trailing', width: 150, sortValue: (r) => new Date(r.expiresAt),
                    cell: (r) => { const soon = new Date(r.expiresAt).getTime() - Date.now() < 7 * DAY; return <StatusText tone={soon ? 'warning' : 'neutral'} dot={soon}><RelativeTime date={r.expiresAt} locale={lang} tone="inherit" tense="future" /></StatusText>; } },
                ]}
                empty={<EmptyState locale={lang} title={t('No agent runs with wider access', 'لا يعمل أي وكيل بوصول أوسع')} />} />
            </div>
          </section>

          <section aria-labelledby="ref-h">
            <SectionTitle id="ref-h">{t('Refused at the gateway', 'رُفضت عند البوابة')}</SectionTitle>
            {d.refusals.length === 0 ? <p className="mt-s3 text-body-sm text-fg-secondary">{t('Nothing refused in the last 24 hours.', 'لم يُرفض شيء خلال آخر 24 ساعة.')}</p> : (
              <ul className="m-0 mt-s3 list-none p-0">
                {d.refusals.map((r) => (
                  <ListRow key={r.id} locale={lang} title={bi(r.reason)}
                    leading={<Avatar kind="agent" size="sm" name={bi(r.agentName)} decorative />}
                    meta={[bi(r.agentName), <IdText key="id" value={r.runId} copyable={false} locale={lang} />, <RelativeTime key="at" date={r.at} locale={lang} tone="inherit" />]}
                    href={`/runs/${r.runId}`} />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Async>
  );
}

/* ------------------------------------------------------------------ history */

function HistoryTab() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const q = useApi(['sso-history'], getSsoHistory);
  const entries: LedgerEntry[] = useMemo(() => (q.data ?? []).map((e) => ({
    id: e.id, at: e.at, actor: { name: bi(e.actor), kind: e.actorKind }, sentence: bi(e.sentence), reason: e.reason ? bi(e.reason) : undefined,
  })), [q.data, bi]);
  const status = q.isLoading ? 'loading' : q.error ? (q.error instanceof ApiError && q.error.kind === 'denied' ? 'denied' : q.error instanceof ApiError && q.error.kind === 'offline' ? 'offline' : 'error') : 'ready';
  return (
    <LedgerTimeline entries={entries} scope="setting" heading={false} aria-label={t('Sign-in history', 'سجل الدخول')} status={status} onRetry={() => q.refetch()}
      emptyKind="new" integrity={{ checkedAt: new Date(Date.now() - 600e3) }} locale={lang} />
  );
}
