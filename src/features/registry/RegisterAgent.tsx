import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Checkbox, Field, InlineAlert, Input, PageHeader, PersonPicker, Radio, Select, Textarea, useToast } from '@auton/ui';
import type { RiskLevel } from '../../api/types';
import { CONNECTORS, TEAMS } from '../../api/fixtures/org';
import { useBi, useLang, useT } from '../../lib/i18n';
import { findDuplicate, registerAgent } from './api';
import { Page, useCanAct, useDirectory, useRefresh, useWords, personOf } from './shared';

/** Connector system kinds by meaning (the shared fixture carries English only). */
const SYSTEM_AR: Record<string, string> = { ERP: 'تخطيط الموارد', CRM: 'إدارة العملاء', ITSM: 'خدمات التقنية', HR: 'الموارد البشرية', Documents: 'المستندات', Payments: 'المدفوعات' };

/** A3.2: register an agent from another vendor or built in house, with owner, scopes and connection. A3.8 warns on duplicates. */
export function RegisterAgentScreen() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const toast = useToast();
  const refresh = useRefresh();
  const w = useWords();
  const { me } = useCanAct();
  const people = useDirectory('person');
  const [source, setSource] = useState<'vendor' | 'inhouse'>('vendor');
  const [name, setName] = useState('');
  const [vendor, setVendor] = useState('');
  const [address, setAddress] = useState('');
  const [purpose, setPurpose] = useState('');
  const [owner, setOwner] = useState<string | null>(null);
  const [team, setTeam] = useState('');
  const [risk, setRisk] = useState<RiskLevel>('medium');
  const [connectors, setConnectors] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const dup = useMemo(() => (vendor.trim() && address.trim().length > 6 ? findDuplicate(vendor, address) : undefined), [vendor, address]);

  const errors = {
    name: !name.trim() ? t('Name the agent as people will see it.', 'اكتب اسم الوكيل كما سيظهر للناس.') : undefined,
    vendor: source === 'vendor' && !vendor.trim() ? t('Name the vendor.', 'اكتب اسم المورد.') : undefined,
    address: !address.trim() ? t('Add the agent card URL or endpoint.', 'أضف رابط بطاقة الوكيل أو عنوانه.') : undefined,
    owner: !owner ? t('Every agent needs one owner.', 'لكل وكيل مالك واحد.') : undefined,
    team: !team ? t('Pick the team it works for.', 'اختر الفريق الذي يعمل له.') : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const submit = async () => {
    setTried(true);
    if (!valid) return;
    setSaving(true);
    try {
      const a = await registerAgent({ source, name, vendor, address, ownerId: owner!, teamId: team, risk, connectorIds: connectors, purpose }, me);
      await refresh('registry');
      toast.show({ tone: 'success', message: t(`${name} registered. ${bi(personOf(owner!)!.name)} is asked to accept it.`, `سُجّل ${name}، وطُلب من ${bi(personOf(owner!)!.name)} قبوله.`) });
      nav(`/admin/agents/${a.id}`);
    } finally { setSaving(false); }
  };
  const err = (k: keyof typeof errors) => (tried ? errors[k] : undefined);

  return (
    <Page title={t('Register agent', 'تسجيل وكيل')} width="reading" breadcrumbs={[{ label: t('Registry', 'سجل الوكلاء'), href: '/admin/agents' }, { label: t('Register agent', 'تسجيل وكيل') }]}>
      <PageHeader title={t('Register agent', 'تسجيل وكيل')} />
      <form className="mt-s6 flex max-w-[640px] flex-col gap-s5" onSubmit={(e) => { e.preventDefault(); void submit(); }} noValidate>
        <Field as="group" label={t('Where it runs', 'أين يعمل')} locale={lang}>
          <Radio value={source} onValueChange={(v) => setSource(v as 'vendor' | 'inhouse')} options={[
            { value: 'vendor', label: t("Another vendor's platform", 'منصة مورد آخر'), hint: 'Copilot Studio, Agentforce, UiPath' },
            { value: 'inhouse', label: t('Built in house', 'مبني داخليًا') },
          ]} />
        </Field>
        <Field label={t('Name', 'الاسم')} error={err('name')} locale={lang}>
          <Input value={name} onChange={(e) => setName(e.target.value)} dir="auto" autoComplete="off" />
        </Field>
        {source === 'vendor' && (
          <Field label={t('Vendor', 'المورد')} error={err('vendor')} locale={lang}>
            <Input value={vendor} onChange={(e) => setVendor(e.target.value)} dir="ltr" autoComplete="off" />
          </Field>
        )}
        <Field label={t('Agent card or endpoint', 'بطاقة الوكيل أو عنوانه')} error={err('address')} locale={lang}>
          <Input type="url" value={address} onChange={(e) => setAddress(e.target.value)} dir="ltr" mono autoComplete="off" />
        </Field>
        {dup && (
          <InlineAlert tone="warning" locale={lang}
            message={t(`${bi(dup.name)} is already registered with this vendor and address.`, `${bi(dup.name)} مسجّل مسبقًا بالمورد والعنوان نفسيهما.`)}
            action={{ label: t('Open it', 'فتحه'), href: `/admin/agents/${dup.id}` }} />
        )}
        <Field label={t('What it does', 'ما يقوم به')} optional locale={lang}>
          <Textarea value={purpose} onChange={(e) => setPurpose(e.target.value)} dir="auto" autoGrow />
        </Field>
        <Field label={t('Owner', 'المالك')} hint={t('They are asked to accept. It stays paused until then.', 'يُطلب منه القبول، ويبقى موقوفًا حتى ذلك.')} error={err('owner')} locale={lang}>
          <PersonPicker entries={people} value={owner} onValueChange={(v) => setOwner(v as string | null)}
            eligibility={(e) => (personOf(e.id)?.status === 'active' ? { allowed: true } : { allowed: false, reason: t('Not active', 'غير نشط') })} locale={lang} />
        </Field>
        <Field label={t('Team', 'الفريق')} error={err('team')} locale={lang}>
          <Select value={team} onChange={(e) => setTeam(e.target.value)} placeholder={t('Choose a team', 'اختر فريقًا')} width="full">
            {TEAMS.map((x) => <option key={x.id} value={x.id}>{bi(x.name)}</option>)}
          </Select>
        </Field>
        <Field as="group" label={t('Risk', 'المخاطر')} locale={lang}>
          <Radio orientation="horizontal" value={risk} onValueChange={(v) => setRisk(v as RiskLevel)}
            options={(['low', 'medium', 'high'] as const).map((r) => ({ value: r, label: w.risk[r] }))} />
        </Field>
        <Field as="group" label={t('Connections it may use', 'الاتصالات المسموح بها')} hint={t('Read only until a policy allows more.', 'قراءة فقط حتى تسمح سياسة بأكثر.')} locale={lang}>
          <div className="flex flex-col gap-s3">
            {CONNECTORS.filter((c) => c.system !== 'Channel').map((c) => (
              <Checkbox key={c.id} label={c.name} hint={lang === 'ar' ? SYSTEM_AR[c.system] ?? c.system : c.system} checked={connectors.includes(c.id)}
                onCheckedChange={(v) => setConnectors((s) => (v ? [...s, c.id] : s.filter((x) => x !== c.id)))} />
            ))}
          </div>
        </Field>
        <div className="flex flex-wrap gap-s3 pt-s3">
          <Button type="submit" variant="primary" loading={saving}>{saving ? t('Registering', 'جارٍ التسجيل') : t('Register agent', 'تسجيل وكيل')}</Button>
          <Button variant="ghost" asChild><a href="/admin/agents">{t('Cancel', 'إلغاء')}</a></Button>
        </div>
      </form>
    </Page>
  );
}
