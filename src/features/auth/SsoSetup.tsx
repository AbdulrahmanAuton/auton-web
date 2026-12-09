import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Button, CodeBlock, FactsRow, IconButton, Field, IdText, InlineAlert, Input, PageHeader, Radio, Select, StatusText, Stepper, TextButton, Textarea, useToast,
  type StepperStep,
} from '@auton/ui';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import type { Role } from '../../api/types';
import { useBi, useLang, useT } from '../../lib/i18n';
import { runSsoTest, turnOnSso } from './api';
import type { IdpProvider, SsoTestStep } from './types';
import { useRoleWord } from './Me';
import { ReauthDialog, useReauth } from './ui';

type StepId = 'provider' | 'details' | 'domain' | 'test' | 'roles' | 'users' | 'review';
const ORDER: StepId[] = ['provider', 'details', 'domain', 'test', 'roles', 'users', 'review'];
const PROVIDERS: { value: IdpProvider; label: string; protocols: ('oidc' | 'saml')[] }[] = [
  { value: 'entra', label: 'Microsoft Entra ID', protocols: ['oidc', 'saml'] },
  { value: 'okta', label: 'Okta', protocols: ['oidc', 'saml'] },
  { value: 'google', label: 'Google Workspace', protocols: ['oidc', 'saml'] },
  { value: 'oidc', label: 'OIDC', protocols: ['oidc'] },
  { value: 'saml', label: 'SAML 2.0', protocols: ['saml'] },
];
/** The test sign-in returns the admin's own groups; used for the last-admin check (A2.7). */
const MY_GROUPS = ['Auton-Admins', 'IT-All', 'Riyadh-HQ'];

/** /admin/sso/setup: identity provider setup wizard (A1.2, A1.3, A1.4, D1 and D2 stand-ins). */
export function SsoSetupPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const role = useRoleWord();
  const toast = useToast().show;
  const { org } = useSession();
  const reauth = useReauth(15);
  const [step, setStep] = useState<StepId>('provider');
  const [provider, setProvider] = useState<IdpProvider>('entra');
  const [protocol, setProtocol] = useState<'oidc' | 'saml'>('oidc');
  const [issuer, setIssuer] = useState('');
  const [clientId, setClientId] = useState('');
  const [secret, setSecret] = useState('');
  const [metadata, setMetadata] = useState('');
  const [domain, setDomain] = useState(org.domain);
  const [test, setTest] = useState<{ running: boolean; passed?: boolean; steps?: SsoTestStep[] }>({ running: false });
  const [maps, setMaps] = useState<{ group: string; role: Role }[]>([{ group: 'Auton-Admins', role: 'admin' }, { group: 'Auton-Builders', role: 'builder' }]);
  const [prov, setProv] = useState<'scim' | 'first_sign_in'>('scim');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [turning, setTurning] = useState(false);

  const idx = ORDER.indexOf(step);
  const pName = PROVIDERS.find((p) => p.value === provider)!.label;
  const host = `${org.domain.split('.')[0]}.auton.ai`;
  const adminOk = maps.some((m) => m.role === 'admin' && MY_GROUPS.includes(m.group.trim()));

  const titles: Record<StepId, string> = {
    provider: t('Identity provider', 'مزوّد الهوية'), details: t('Connection details', 'بيانات الاتصال'), domain: t('Email domain', 'نطاق البريد'),
    test: t('Test sign-in', 'اختبار الدخول'), roles: t('Roles', 'الأدوار'), users: t('Accounts', 'الحسابات'), review: t('Turn on', 'التفعيل'),
  };
  const steps: StepperStep[] = ORDER.map((id, i) => ({
    id, title: titles[id], state: i < idx ? 'done' : i === idx ? (id === 'test' && test.passed === false ? 'error' : 'current') : 'upcoming',
    onSelect: i < idx ? () => setStep(id) : undefined,
  }));

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (step === 'details') {
      if (protocol === 'oidc') {
        if (!/^https:\/\/\S+$/.test(issuer)) e.issuer = t('Enter the issuer URL. It starts with https://.', 'أدخل رابط جهة الإصدار، ويبدأ بـ https://.');
        if (!clientId.trim()) e.clientId = t('Enter the client ID.', 'أدخل معرّف العميل.');
        if (!secret) e.secret = t('Enter the client secret.', 'أدخل سرّ العميل.');
      } else if (!/^https:\/\/\S+$/.test(metadata) && !metadata.includes('<EntityDescriptor')) e.metadata = t('Paste the metadata URL or the metadata XML.', 'الصق رابط البيانات الوصفية أو ملف XML.');
    }
    if (step === 'domain' && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(domain.trim())) e.domain = t('Enter a domain like company.sa.', 'أدخل نطاقًا مثل company.sa.');
    if (step === 'roles') {
      if (maps.some((m) => !m.group.trim())) e.roles = t('Fill in every group name, or remove the empty row.', 'أكمل اسم كل مجموعة أو احذف الصف الفارغ.');
      else if (!adminOk) e.roles = t(`You would not be an admin after turning this on. Map one of your groups (${MY_GROUPS.join(', ')}) to Admin.`, `لن تكون مسؤولًا بعد التفعيل. اربط إحدى مجموعاتك (${MY_GROUPS.join('، ')}) بدور المسؤول.`);
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => { if (!validate()) return; setStep(ORDER[idx + 1]); };
  const back = () => { setErrors({}); setStep(ORDER[idx - 1]); };
  const runTest = async () => {
    setTest({ running: true });
    try { const r = await runSsoTest(org.id); setTest({ running: false, passed: r.passed, steps: r.steps }); }
    catch { setTest({ running: false }); setErrors({ test: t('Could not run the test. Try again.', 'تعذّر تشغيل الاختبار. حاول مرة أخرى.') }); }
  };
  const turnOn = () => reauth.run(async () => {
    setTurning(true);
    try {
      await turnOnSso(org.id, { provider, providerName: pName, protocol });
      toast({ tone: 'success', message: t(`Single sign-on is on. People sign in with ${pName}.`, `الدخول الموحّد مفعّل، ويدخل الجميع عبر ${pName}.`) });
      nav('/admin/sso');
    } catch { setErrors({ review: t('Not turned on. Nothing changed. Try again.', 'لم يُفعَّل ولم يتغير شيء. حاول مرة أخرى.') }); setTurning(false); }
  });

  const primary =
    step === 'test' && !test.passed ? <Button variant="primary" loading={test.running} onClick={runTest}>{test.passed === false ? t('Test again', 'إعادة الاختبار') : t('Run test', 'تشغيل الاختبار')}</Button>
    : step === 'review' ? <Button variant="primary" loading={turning} onClick={turnOn}>{t('Turn on single sign-on', 'تفعيل الدخول الموحّد')}</Button>
    : <Button variant="primary" onClick={next}>{t('Continue', 'متابعة')}</Button>;

  return (
    <Shell title={t('Set up single sign-on', 'إعداد الدخول الموحّد')} breadcrumbs={[{ label: t('Sign-in and SSO', 'الدخول الموحّد'), href: '/admin/sso' }, { label: t('Set up', 'الإعداد') }]}>
      <PageHeader title={t('Set up single sign-on', 'إعداد الدخول الموحّد')} description={bi(org.name)} />
      <div className="mt-s6 flex flex-col gap-s6 min-[1100px]:flex-row min-[1100px]:items-start">
        <Stepper className="min-[1100px]:w-[240px] min-[1100px]:shrink-0" steps={steps} label={t('Setup steps', 'خطوات الإعداد')} locale={lang} orientation="vertical" />
        <section aria-labelledby="step-h" className="flex min-w-0 max-w-[600px] flex-1 flex-col gap-s5">
          <h2 id="step-h" className="m-0 -mb-s3 font-display text-title-2 text-fg-primary">{titles[step]}</h2>

          {step === 'provider' && (
            <>
              <Field label={t('Provider', 'المزوّد')}>
                <Select width="full" value={provider} onChange={(e) => { const p = e.target.value as IdpProvider; setProvider(p); setProtocol(PROVIDERS.find((x) => x.value === p)!.protocols[0]); }}>
                  {PROVIDERS.map((p) => <option key={p.value} value={p.value}>{p.value === 'oidc' ? t('Other, OIDC', 'آخر، OIDC') : p.value === 'saml' ? t('Other, SAML 2.0', 'آخر، SAML 2.0') : p.label}</option>)}
                </Select>
              </Field>
              <Field label={t('Protocol', 'البروتوكول')} as="group">
                <Radio value={protocol} onValueChange={(v) => setProtocol(v as 'oidc' | 'saml')} orientation="horizontal"
                  options={[
                    { value: 'oidc', label: 'OpenID Connect', disabled: !PROVIDERS.find((p) => p.value === provider)!.protocols.includes('oidc') },
                    { value: 'saml', label: 'SAML 2.0', disabled: !PROVIDERS.find((p) => p.value === provider)!.protocols.includes('saml') },
                  ]} />
              </Field>
            </>
          )}

          {step === 'details' && (
            <>
              <FactsRow emptyText={t('Not set', 'غير محدد')} layout="stack" facts={[
                { label: protocol === 'oidc' ? t(`Redirect URI, add in ${pName}`, `رابط إعادة التوجيه، أضِفه في ${pName}`) : t(`Reply URL, add in ${pName}`, `رابط الرد، أضِفه في ${pName}`), value: <IdText value={protocol === 'oidc' ? `https://${host}/auth/callback` : `https://${host}/auth/saml/acs`} locale={lang} /> },
                ...(protocol === 'saml' ? [{ label: t('Entity ID', 'معرّف الكيان'), value: <IdText value={`https://${host}`} locale={lang} /> }] : []),
              ]} />
              {protocol === 'oidc' ? (
                <>
                  <Field label={t('Issuer URL', 'رابط جهة الإصدار')} error={errors.issuer}>
                    <Input dir="ltr" type="url" value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="https://login.microsoftonline.com/…/v2.0" spellCheck={false} />
                  </Field>
                  <Field label={t('Client ID', 'معرّف العميل')} error={errors.clientId}>
                    <Input dir="ltr" mono value={clientId} onChange={(e) => setClientId(e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label={t('Client secret', 'سرّ العميل')} error={errors.secret} hint={t('Stored in the vault. Never shown again.', 'يُحفظ في الخزنة ولا يظهر مرة أخرى.')}>
                    <Input dir="ltr" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} />
                  </Field>
                </>
              ) : (
                <Field label={t('Metadata URL or XML', 'رابط البيانات الوصفية أو XML')} error={errors.metadata}>
                  <Textarea dir="ltr" rows={4} className="font-mono" value={metadata} onChange={(e) => setMetadata(e.target.value)} placeholder="https://…/sso/saml/metadata" />
                </Field>
              )}
            </>
          )}

          {step === 'domain' && (
            <>
              <Field label={t('Email domain', 'نطاق البريد')} error={errors.domain} hint={t('People with this domain sign in with this connection.', 'يدخل أصحاب هذا النطاق عبر هذا الاتصال.')}>
                <Input dir="ltr" value={domain} onChange={(e) => setDomain(e.target.value)} spellCheck={false} />
              </Field>
              {domain.trim().toLowerCase() === org.domain
                ? <StatusText tone="success">{t('Verified', 'موثّق')}</StatusText>
                : <CodeBlock language="text" title={t('Add this TXT record at your DNS provider', 'أضِف سجل TXT هذا لدى مزوّد DNS')} code={`${domain.trim()}.  TXT  "auton-verify=${org.id}-5d0c7e"`} locale={lang} />}
            </>
          )}

          {step === 'test' && (
            <>
              <p className="text-body-sm text-fg-secondary">{t(`Sign in once with ${pName} in a new window. Nothing changes for anyone else.`, `سجّل الدخول مرة عبر ${pName} في نافذة جديدة، ولا يتغير شيء لغيرك.`)}</p>
              {errors.test && <InlineAlert tone="danger" message={errors.test} />}
              {test.running && <Stepper state="loading" label={t('Test steps', 'خطوات الاختبار')} locale={lang} steps={[{ id: 'a', title: '', state: 'upcoming' }, { id: 'b', title: '', state: 'upcoming' }]} />}
              {test.steps && !test.running && (
                <div aria-live="polite" className="flex flex-col gap-s3">
                  <Stepper state="readonly" label={t('Test steps', 'خطوات الاختبار')} locale={lang} steps={test.steps.map((s) => ({ id: s.id, title: bi(s.title), state: s.state, detail: s.detail ? bi(s.detail) : undefined }))} />
                  {test.passed
                    ? <FactsRow emptyText={t('Not set', 'غير محدد')} layout="stack" facts={[{ label: t('Your groups', 'مجموعاتك'), value: <bdi dir="ltr">{MY_GROUPS.join(', ')}</bdi> }]} />
                    : <StatusText tone="danger">{t('Fix the failing step, then test again.', 'عالِج الخطوة المتعثرة ثم أعد الاختبار.')}</StatusText>}
                </div>
              )}
            </>
          )}

          {step === 'roles' && (
            <>
              <p className="text-body-sm text-fg-secondary">{t('Everyone who signs in is a business user. Map groups to add roles.', 'كل من يدخل مستخدم أعمال. اربط المجموعات لإضافة الأدوار.')}</p>
              <ul className="m-0 flex list-none flex-col gap-s3 p-0">
                {maps.map((m, i) => (
                  <li key={i} className="flex flex-wrap items-end gap-s3">
                    <Field label={t(`${pName} group`, `مجموعة ${pName}`)} className="min-w-[200px] flex-1">
                      <Input dir="ltr" value={m.group} onChange={(e) => setMaps((x) => x.map((y, j) => (j === i ? { ...y, group: e.target.value } : y)))} placeholder="Finance-Approvers" />
                    </Field>
                    <Field label={t('Auton role', 'دور Auton')}>
                      <Select value={m.role} onChange={(e) => setMaps((x) => x.map((y, j) => (j === i ? { ...y, role: e.target.value as Role } : y)))}>
                        {(['admin', 'team_admin', 'builder', 'auditor'] as Role[]).map((r) => <option key={r} value={r}>{role(r)}</option>)}
                      </Select>
                    </Field>
                    <IconButton icon={X} label={t(`Remove ${m.group || 'row'}`, `حذف ${m.group || 'الصف'}`)} onClick={() => setMaps((x) => x.filter((_, j) => j !== i))} />
                  </li>
                ))}
              </ul>
              <div><TextButton iconStart={Plus} onClick={() => setMaps((x) => [...x, { group: '', role: 'builder' }])}>{t('Add a group', 'إضافة مجموعة')}</TextButton></div>
              {errors.roles && <InlineAlert tone="danger" message={errors.roles} live="assertive" />}
            </>
          )}

          {step === 'users' && (
            <Radio value={prov} onValueChange={(v) => setProv(v as typeof prov)} aria-label={titles.users}
              options={[
                { value: 'scim', label: t(`From ${pName} (SCIM)`, `من ${pName} عبر SCIM`), hint: t('Created, updated and removed automatically. Token shown after turning on.', 'تُنشأ وتُحدَّث وتُزال تلقائيًا. يظهر الرمز بعد التفعيل.') },
                { value: 'first_sign_in', label: t('At first sign-in', 'عند أول دخول'), hint: t('Created when someone first signs in. Removal is by an admin.', 'تُنشأ عند أول دخول، وتُزال بواسطة مسؤول.') },
              ]} />
          )}

          {step === 'review' && (
            <>
              <FactsRow emptyText={t('Not set', 'غير محدد')} layout="stack" facts={[
                { label: t('Provider', 'المزوّد'), value: <bdi dir="ltr">{pName} · {protocol === 'oidc' ? 'OIDC' : 'SAML'}</bdi> },
                { label: t('Domain', 'النطاق'), value: <bdi dir="ltr">{domain}</bdi> },
                { label: t('Test', 'الاختبار'), value: <StatusText tone="success">{t('Passed', 'نجح')}</StatusText> },
                { label: t('Roles', 'الأدوار'), value: maps.map((m) => `${m.group} → ${role(m.role)}`).join(' · ') },
                { label: t('Accounts', 'الحسابات'), value: prov === 'scim' ? 'SCIM' : t('At first sign-in', 'عند أول دخول') },
              ]} />
              <InlineAlert tone="warning" message={t('Everyone signs in with this provider from now on. Open sessions end at their normal time.', 'يدخل الجميع عبر هذا المزوّد من الآن، وتنتهي الجلسات المفتوحة في موعدها.')} />
              {errors.review && <InlineAlert tone="danger" message={errors.review} />}
            </>
          )}

          <div className="flex flex-wrap items-center gap-s3 border-t border-default pt-s4">
            {primary}
            {step === 'test' && test.passed && <Button variant="secondary" onClick={runTest}>{t('Test again', 'إعادة الاختبار')}</Button>}
            {idx > 0 && <TextButton tone="muted" iconStart={ArrowLeft} mirrorIcon onClick={back}>{t('Back', 'رجوع')}</TextButton>}
            <TextButton tone="muted" className="ms-auto" onClick={() => nav('/admin/sso')}>{t('Cancel', 'إلغاء')}</TextButton>
          </div>
        </section>
      </div>
      <ReauthDialog state={reauth} windowMinutes={15} />
    </Shell>
  );
}
