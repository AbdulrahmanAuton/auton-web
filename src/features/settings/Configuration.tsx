import { useMemo, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { Button, Checkbox, CodeBlock, DiffView, Field, Input, Link, ListRow, Select, StatusText, StickyBar, Stepper, useToast } from '@auton/ui';
import { useNavigate } from 'react-router';
import { useSession } from '../../app/session';
import { GROUPS } from '../../api/fixtures/org';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { FeatureFlag, Values } from './types';
import { Block, ReadOnlyNote, SettingsPage, useAccess, useInvalidate, useLocalize } from './ui';
import { LIST, ROWS } from './shared';

const PER_ENV: { key: string; label: Bi }[] = [
  { key: 'routes.timeout', label: { en: 'Route timeouts', ar: 'مهلة المسارات' } },
  { key: 'channels.teams_channel', label: { en: 'Teams channel for alerts', ar: 'قناة Teams للتنبيهات' } },
  { key: 'sync.schedule', label: { en: 'Sync schedules', ar: 'جداول المزامنة' } },
  { key: 'environments.testScope', label: { en: 'Test environment scope', ar: 'صلاحية بيئة الاختبار' } },
  { key: 'tracing.destination', label: { en: 'Trace export address', ar: 'عنوان تصدير التتبع' } },
];

/** A bundle exported from the Jeddah site. Secrets are vault references only (S23.4). */
const BUNDLE_FEATURES: Record<string, FeatureFlag['appliesTo']> = { ft_memory: 'org', ft_voice: 'test' };

const exportYaml = (version: number, flags: FeatureFlag[], perEnv: string[]) => [
  `# Auton configuration, version ${version}`,
  `version: ${version}`,
  'residency: sa',
  'providers:',
  '  oracle:',
  '    region: me-riyadh-1',
  '    api_key: vault://kv/auton/oracle-genai',
  '  google:',
  '    region: me-central2',
  '    api_key: vault://kv/auton/vertex',
  'features:',
  ...flags.map((f) => `  ${f.id}: ${f.appliesTo === 'group' ? `group:${f.groupId}` : f.appliesTo}`),
  'per_environment:',
  ...perEnv.map((k) => `  - ${k}`),
].join('\n');

/** P12.5, P12.6, P12.8, S23.4, S23.5: export and import a configuration bundle, mark values that differ per site. */
export function ConfigurationPage() {
  const t = useT();
  const v = useApi(['settings', 'version'], api.getVersion);
  const f = useApi(['settings', 'features'], api.getFeatures);
  const pe = useApi(['settings', 'perEnvironment'], api.getPerEnvironment);
  const ch = useApi(['settings', 'changes'], api.listChanges);
  return (
    <SettingsPage id="configuration" title={t('Import and export', 'الاستيراد والتصدير')} loading={v.isLoading}
      facts={v.data ? [{ label: t('Version in force', 'الإصدار الساري'), value: String(v.data.version), numeric: true }] : undefined}>
      <Async q={f} what={{ en: 'configuration', ar: 'الإعدادات' }}>
        {(flags) => !v.data || !pe.data ? null : <Body version={v.data.version} flags={flags} perEnv={pe.data} drift={(ch.data ?? []).filter((c) => c.state === 'drift')} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ version, flags, perEnv, drift }: { version: number; flags: FeatureFlag[]; perEnv: string[]; drift: { id: string; title: Bi; at: string }[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('features');
  const ro = access.mode === 'read';
  const yaml = useMemo(() => exportYaml(version, flags, perEnv), [version, flags, perEnv]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([yaml], { type: 'text/yaml' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `auton-config-v${version}.yaml` });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <ReadOnlyNote access={access} />
      {drift.length > 0 && (
        <Block first title={t('Differs from the repository', 'يختلف عن المستودع')}>
          <ul className={LIST}>
            {drift.map((d) => (
              <ListRow key={d.id} href={`/settings/changes/${d.id}`} locale={lang} title={bi(d.title)}
                meta={[d.id]} trailing={<StatusText tone="warning">{t('Choose which to keep', 'اختر ما تُبقيه')}</StatusText>} />
            ))}
          </ul>
        </Block>
      )}
      <Block first={!drift.length} title={t('Export', 'التصدير')} action={<Button variant="secondary" iconStart={Download} onClick={download}>{t('Download bundle', 'تنزيل الحزمة')}</Button>}>
        <p className="m-0 text-body-sm text-fg-secondary">{t('Secrets stay in your vault. The bundle holds references only.', 'تبقى الأسرار في خزنتك، وتحمل الحزمة مراجع إليها فقط.')}</p>
        <CodeBlock code={yaml} language="yaml" title={`auton-config-v${version}.yaml`} lineNumbers maxLines={14} locale={lang} />
      </Block>
      <PerEnvironment saved={perEnv} ro={ro} />
      {!ro && <Import version={version} flags={flags} perEnv={perEnv} access={access} />}
      <Block title={t('Configuration as code', 'الإعدادات كرمز برمجي')}>
        <p className="m-0 text-body-sm text-fg-secondary">{t('The console, the CLI and imports use the same API and the same approvals.', 'تستخدم وحدة التحكم وسطر الأوامر والاستيراد الواجهة نفسها والاعتمادات نفسها.')}</p>
        <CodeBlock code={'auton config plan  auton-config.yaml\nauton config apply auton-config.yaml --request-approval'} language="bash" locale={lang} />
      </Block>
    </>
  );
}

function PerEnvironment({ saved, ro }: { saved: string[]; ro: boolean }) {
  const t = useT();
  const bi = useBi();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [keys, setKeys] = useState(saved);
  const dirty = keys.slice().sort().join() !== saved.slice().sort().join();
  return (
    <Block title={t('Differ per environment or site', 'تختلف حسب البيئة أو الموقع')}>
      <p className="m-0 text-body-sm text-fg-secondary">{t('An import asks for these values instead of copying them.', 'يطلب الاستيراد هذه القيم بدل نسخها.')}</p>
      <div className="flex flex-col gap-s3">
        {PER_ENV.map((p) => <Checkbox key={p.key} label={bi(p.label)} checked={keys.includes(p.key)} disabled={ro}
          onCheckedChange={(v) => setKeys((k) => (v === true ? [...k, p.key] : k.filter((x) => x !== p.key)))} />)}
      </div>
      {dirty && (
        <div className="flex gap-s3">
          <Button variant="secondary" onClick={async () => { await api.savePerEnvironment(keys); invalidate(); toast.show({ tone: 'success', message: t('Saved.', 'حُفظ.') }); }}>{t('Save marks', 'حفظ التحديد')}</Button>
          <Button variant="ghost" onClick={() => setKeys(saved)}>{t('Discard', 'تجاهل')}</Button>
        </div>
      )}
    </Block>
  );
}

function Import({ version, flags, perEnv, access }: { version: number; flags: FeatureFlag[]; perEnv: string[]; access: ReturnType<typeof useAccess> }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const L = useLocalize();
  const nav = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidate();
  const { user } = useSession();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [file, setFile] = useState<string | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({ 'routes.timeout': '30', 'channels.teams_channel': '#finance-alerts', 'sync.schedule': '1h', 'environments.testScope': 'sc_test', 'tracing.destination': '' });
  const [busy, setBusy] = useState(false);

  const asked = PER_ENV.filter((p) => perEnv.includes(p.key));
  const missing = asked.some((p) => !vals[p.key]?.trim());
  const label = (f: FeatureFlag['appliesTo'], g?: string): Bi => f === 'org' ? { en: 'Whole organisation', ar: 'المنظمة كلها' } : f === 'test' ? { en: 'Test environment', ar: 'بيئة الاختبار' } : f === 'off' ? { en: 'Off', ar: 'متوقفة' } : { en: `Group: ${GROUPS.find((x) => x.id === g)?.name.en}`, ar: `مجموعة: ${GROUPS.find((x) => x.id === g)?.name.ar}` };
  const changed = flags.filter((f) => BUNDLE_FEATURES[f.id] && BUNDLE_FEATURES[f.id] !== f.appliesTo);
  const before: Values = Object.fromEntries(changed.map((f) => [f.id, label(f.appliesTo, f.groupId)]));
  const after: Values = Object.fromEntries(changed.map((f) => [f.id, label(BUNDLE_FEATURES[f.id])]));
  const fields = changed.map((f) => ({ key: f.id, label: f.name }));

  const submit = async () => {
    if (!user) return;
    setBusy(true);
    const next = flags.map((f) => (BUNDLE_FEATURES[f.id] ? { ...f, appliesTo: BUNDLE_FEATURES[f.id], groupId: undefined } : f));
    const r = await api.submitChange({
      area: 'features', key: 'features', value: next, title: { en: 'Import from the Jeddah site', ar: 'استيراد من موقع جدة' },
      before, after, fields, impact: [{ kind: 'people', direction: 'affected', count: 18 }], baseVersion: version, authorId: user.id,
      origin: 'import', mode: access.approval === 'none' ? 'apply' : 'request',
    });
    setBusy(false);
    invalidate();
    setStep(0); setFile(null);
    if (r.kind === 'refused') { toast.show({ tone: 'danger', message: bi(r.message) }); return; }
    if ('change' in r) toast.show({ tone: 'success', message: r.kind === 'applied' ? t('Imported. In force everywhere.', 'استُورد وأصبح ساريًا في كل الخدمات.') : t('Sent for approval.', 'أُرسل للاعتماد.'), action: { label: t('View', 'عرض'), onSelect: () => nav(`/settings/changes/${r.change.id}`) } });
  };

  return (
    <Block title={t('Import', 'الاستيراد')}>
      <Stepper locale={lang} orientation="horizontal" label={t('Import steps', 'خطوات الاستيراد')}
        steps={[t('Choose bundle', 'اختيار الحزمة'), t('Site values', 'قيم الموقع'), t('Review', 'المراجعة')].map((title, i) => ({ id: String(i), title, state: i < step ? 'done' : i === step ? 'current' : 'upcoming' }))} />
      {step === 0 && (
        <div className={ROWS}>
          <Field label={t('Bundle', 'الحزمة')} hint={t('YAML exported from another environment or site.', 'ملف YAML مُصدَّر من بيئة أو موقع آخر.')} locale={lang}>
            <Select width="full" value={file ?? ''} onChange={(e) => setFile(e.target.value || null)}>
              <option value="">{t('Choose a file', 'اختر ملفًا')}</option>
              <option value="jeddah">auton-config-jeddah-v17.yaml</option>
            </Select>
          </Field>
          <div><Button variant="secondary" iconStart={Upload} disabled={!file} onClick={() => setStep(asked.length ? 1 : 2)}>{t('Continue', 'متابعة')}</Button></div>
        </div>
      )}
      {step === 1 && (
        <div className={ROWS}>
          {asked.map((p) => (
            <Field key={p.key} layout="inline" label={bi(p.label)} error={!vals[p.key]?.trim() ? t('Needed for this site.', 'مطلوب لهذا الموقع.') : undefined} locale={lang}>
              <Input value={vals[p.key] ?? ''} dir="ltr" onChange={(e) => setVals({ ...vals, [p.key]: e.target.value })} />
            </Field>
          ))}
          <div className="flex gap-s3">
            <Button variant="secondary" disabled={missing} onClick={() => setStep(2)}>{t('Continue', 'متابعة')}</Button>
            <Button variant="ghost" onClick={() => setStep(0)}>{t('Back', 'رجوع')}</Button>
          </div>
        </div>
      )}
      {step === 2 && (
        <>
          <DiffView before={L.values(before)} after={L.values(after)} fields={L.fields(fields)} layout="split" locale={lang} />
          <StickyBar placement="bottom" position="section" locale={lang} className="-mx-s4 w-auto"
            start={<span className="text-label text-fg-primary">{access.approval === 'none' ? t('Applies to every service or none', 'يُطبق على كل الخدمات أو لا شيء') : t('Needs a second admin', 'يحتاج إلى مسؤول ثانٍ')}</span>}
            end={<><Button variant="ghost" onClick={() => setStep(asked.length ? 1 : 0)}>{t('Back', 'رجوع')}</Button><Button variant="primary" loading={busy} onClick={submit}>{access.approval === 'none' ? t('Import', 'استيراد') : t('Request approval', 'طلب الاعتماد')}</Button></>} />
        </>
      )}
      <Link href="/settings/changes?tab=history">{t('Past imports', 'عمليات الاستيراد السابقة')}</Link>
    </Block>
  );
}
