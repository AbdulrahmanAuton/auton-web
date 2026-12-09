import { useState } from 'react';
import {
  Button, Dialog, FactsRow, Field, ImpactSummary, Input, RegionMap, REGION_CODES as C, RESIDENCY_TONES as R, Radio, StatusText,
  cloudRegionLabel, cloudRegion, cloudRegionPoints, useToast,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import * as api from './api';
import type { OrgProfile, Residency, ResidencyRegion, Values } from './types';
import { Block, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useApprovers, useDraft, useInvalidate } from './ui';
import { ROWS } from './shared';

const REGION_NAME: Record<ResidencyRegion, { en: string; ar: string }> = {
  sa: { en: 'Saudi Arabia', ar: 'السعودية' },
  ae: { en: 'United Arab Emirates', ar: 'الإمارات' },
  eu: { en: 'European Union', ar: 'الاتحاد الأوروبي' },
};

/** A11.1, A11.4, P11.7, S10.2: name in both languages, domain, card branding, and where data and models live. */
export function OrganisationSettings() {
  const t = useT();
  const q = useApi(['settings', 'profile'], api.getProfile);
  return (
    <SettingsPage id="organisation" title={t('Profile and residency', 'الملف وموقع البيانات')} loading={q.isLoading}
      facts={q.data ? [
        { label: t('Domain', 'النطاق'), value: <bdi dir="ltr">{q.data.profile.domain}</bdi> },
        { label: t('Plan', 'الخطة'), value: q.data.profile.plan === 'pilot' ? t('Pilot', 'تجريبية') : t('Enterprise', 'المؤسسات') },
        { label: t('Data residency', 'موقع حفظ البيانات'), value: t(REGION_NAME[q.data.residency.region].en, REGION_NAME[q.data.residency.region].ar) },
      ] : undefined}
    >
      <Async q={q} what={{ en: 'organisation settings', ar: 'إعدادات المنظمة' }}>
        {(d) => <Body profile={d.profile} residency={d.residency} version={d.version} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ profile, residency, version }: { profile: OrgProfile; residency: Residency; version: number }) {
  const t = useT();
  const lang = useLang();
  const access = useAccess('organisation');
  const { draft, update, reset } = useDraft(profile);
  const ro = access.mode === 'read';
  if (!draft) return null;
  const flat = (p: OrgProfile): Values => ({ nameEn: p.nameEn, nameAr: p.nameAr, cardName: p.cardName, supportEmail: p.supportEmail });
  const nameError = !draft.nameEn.trim() ? t('Enter the name in English.', 'أدخل الاسم بالإنجليزية.') : undefined;
  const nameArError = !draft.nameAr.trim() ? t('Enter the name in Arabic.', 'أدخل الاسم بالعربية.') : undefined;
  return (
    <>
      <ReadOnlyNote access={access} />
      <Block first title={t('Profile', 'الملف')}>
        <div className={ROWS}>
          <Field layout="inline" label={t('Name in English', 'الاسم بالإنجليزية')} error={nameError} readOnly={ro} locale={lang}>
            <Input dir="ltr" value={draft.nameEn} readOnly={ro} onChange={(e) => update((d) => ({ ...d, nameEn: e.target.value }))} />
          </Field>
          <Field layout="inline" label={t('Name in Arabic', 'الاسم بالعربية')} error={nameArError} readOnly={ro} locale={lang}>
            <Input dir="rtl" lang="ar" value={draft.nameAr} readOnly={ro} onChange={(e) => update((d) => ({ ...d, nameAr: e.target.value }))} />
          </Field>
          <Field layout="inline" label={t('Domain', 'النطاق')} hint={t('Verified. Sign-in accepts this domain only.', 'تم التحقق منه، ولا يقبل الدخول إلا هذا النطاق.')} readOnly locale={lang}>
            <Input dir="ltr" mono value={draft.domain} readOnly />
          </Field>
          <Field layout="inline" label={t('Name on decision cards', 'الاسم على بطاقات القرار')} hint={t('Shown in Teams, Slack and email.', 'يظهر في Teams وSlack والبريد.')} readOnly={ro} locale={lang}>
            <Input value={draft.cardName} dir="auto" readOnly={ro} onChange={(e) => update((d) => ({ ...d, cardName: e.target.value }))} />
          </Field>
          <Field layout="inline" label={t('Support contact', 'جهة الدعم')} readOnly={ro} locale={lang}>
            <Input type="email" dir="ltr" value={draft.supportEmail} readOnly={ro} onChange={(e) => update((d) => ({ ...d, supportEmail: e.target.value }))} />
          </Field>
        </div>
      </Block>

      <ResidencyBlock residency={residency} version={version} />

      <SaveFlow
        area="organisation" storeKey="profile" version={version} value={draft} access={access} onDiscard={reset}
        before={flat(profile)} after={flat(draft)}
        fields={[
          { key: 'nameEn', label: { en: 'Name in English', ar: 'الاسم بالإنجليزية' } },
          { key: 'nameAr', label: { en: 'Name in Arabic', ar: 'الاسم بالعربية' } },
          { key: 'cardName', label: { en: 'Name on decision cards', ar: 'الاسم على بطاقات القرار' } },
          { key: 'supportEmail', label: { en: 'Support contact', ar: 'جهة الدعم' } },
        ]}
        title={{ en: 'Update organisation profile', ar: 'تحديث ملف المنظمة' }}
        impact={[{ kind: 'people', direction: 'affected', count: 18 }]}
        validate={() => (nameError || nameArError ? { en: 'Both names are needed. Add the missing name.', ar: 'الاسمان مطلوبان. أضف الاسم الناقص.' } : null)}
      />
    </>
  );
}

function ResidencyBlock({ residency, version }: { residency: Residency; version: number }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const { user, has } = useSession();
  const toast = useToast();
  const invalidate = useInvalidate();
  const approvers = useApprovers();
  const access = useAccess('residency');
  const [to, setTo] = useState<ResidencyRegion>(residency.region === 'sa' ? 'ae' : 'sa');

  const label = (id: string) => { const r = cloudRegion(id); return r ? cloudRegionLabel(r, lang, 'full') : id; };
  const points = cloudRegionPoints([
    ...residency.stored.map((s) => ({ id: s.id, tone: R.stored, detail: bi(s.detail) })),
    ...residency.models.filter((m) => !residency.stored.some((s) => s.id === m.id)).map((m) => ({ id: m.id, tone: R.models, detail: bi(m.detail) })),
    ...residency.blocked.map((b) => ({ id: b.id, tone: R.blocked, detail: bi(b.detail) })),
  ], lang);

  const summary = t(
    'Customer data stays in Google Cloud Dammam with backups in Oracle Cloud Jeddah. Models run in Riyadh and Dammam. Regions outside the Kingdom are blocked.',
    'تبقى بيانات العميل في Google Cloud الدمام ونسخها الاحتياطية في Oracle Cloud جدة، وتعمل النماذج في الرياض والدمام، والمناطق خارج المملكة محظورة.',
  );

  const request = async () => {
    if (!user) return;
    const r = await api.submitChange({
      area: 'residency', key: 'residency', value: { ...residency, region: to }, baseVersion: version, authorId: user.id, mode: 'request',
      title: { en: `Move data residency to ${REGION_NAME[to].en}`, ar: `نقل موقع حفظ البيانات إلى ${REGION_NAME[to].ar}` },
      before: { region: REGION_NAME[residency.region] }, after: { region: REGION_NAME[to] },
      fields: [{ key: 'region', label: { en: 'Data residency', ar: 'موقع حفظ البيانات' } }],
      impact: [{ kind: 'agents', direction: 'pause', count: 12, severity: 'warning' }, { kind: 'connections', direction: 'affected', count: 6 }, { kind: 'runs', direction: 'stop', count: 4, severity: 'warning' }],
      approverId: approvers.list[0]?.id,
    });
    invalidate();
    if (r.kind === 'requested') toast.show({ tone: 'success', message: t('Residency change sent for approval.', 'أُرسل تغيير موقع البيانات للاعتماد.') });
  };

  return (
    <Block
      title={t('Data residency', 'موقع حفظ البيانات')}
      action={(
        <Dialog
          size="lg" locale={lang} tone="danger"
          trigger={<Button variant="secondary" disabled={!has('admin')}>{t('Change residency', 'تغيير موقع البيانات')}</Button>}
          title={t('Change data residency?', 'تغيير موقع حفظ البيانات؟')}
          description={t('Agents pause while stored data moves. A second admin approves first.', 'تتوقف الوكلاء مؤقتًا أثناء نقل البيانات المخزنة، ويعتمد مسؤول ثانٍ التغيير أولًا.')}
          confirmLabel={t('Send for approval', 'إرسال للاعتماد')} confirmText={t(REGION_NAME[to].en, REGION_NAME[to].ar)}
          onConfirm={request}
        >
          <div className="flex flex-col gap-s5">
            <Field label={t('Move to', 'النقل إلى')} as="group" locale={lang}>
              <Radio value={to} onValueChange={(v) => setTo(v as ResidencyRegion)}
                options={(['sa', 'ae', 'eu'] as ResidencyRegion[]).filter((r) => r !== residency.region).map((r) => ({ value: r, label: t(REGION_NAME[r].en, REGION_NAME[r].ar) }))} />
            </Field>
            <ImpactSummary locale={lang} items={[
              { kind: 'agents', direction: 'pause', count: 12, severity: 'warning' },
              { kind: 'runs', direction: 'stop', count: 4, severity: 'warning' },
              { kind: 'connections', direction: 'affected', count: 6 },
            ]} />
            <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-s5 gap-y-s3 text-body-sm">
              <dt className="text-fg-tertiary">{t('Providers that stop', 'مزوّدون يتوقفون')}</dt>
              <dd className="m-0">{t('Oracle Cloud Riyadh, HUMAIN ALLaM', 'Oracle Cloud الرياض، علّام من هيوماين')}</dd>
              <dt className="text-fg-tertiary">{t('Routes to rebuild', 'مسارات يلزم إعدادها')}</dt>
              <dd className="m-0 tabular-nums">{t('5 of 5', '5 من 5')}</dd>
              <dt className="text-fg-tertiary">{t('Stored data to move', 'بيانات مخزنة تُنقل')}</dt>
              <dd className="m-0 tabular-nums"><bdi dir="ltr">{residency.storedTb} TB</bdi>{t(', about 6 hours', '، نحو 6 ساعات')}</dd>
            </dl>
          </div>
        </Dialog>
      )}
    >
      {access.mode !== 'edit' && <p className="m-0 text-caption text-fg-tertiary">{t('Only customer admins can change residency.', 'يغيّر موقع البيانات مسؤولو العميل فقط.')}</p>}
      <RegionMap
        className="w-full" locale={lang} scale="category" height={340} bounds={[[-12, 8], [66, 56]]}
        categories={[
          { tone: R.stored, label: t('Data stored', 'مكان تخزين البيانات') },
          { tone: R.models, label: t('Models run', 'مكان تشغيل النماذج') },
          { tone: R.blocked, label: t('Blocked', 'محظور') },
        ]}
        regions={[{ code: C.SA, label: t('Saudi Arabia', 'السعودية'), tone: R.stored, detail: t('Customer data, ledger and documents', 'بيانات العميل والسجل والمستندات') }]}
        points={points} updatedAt={new Date(Date.now() - 4 * 60e3)} summary={summary}
      />
      <FactsRow emptyText={t('Not set', 'غير محدد')} facts={[
        { label: t('Data stored', 'تخزين البيانات'), value: residency.stored.map((s) => label(s.id)).join(t(', ', '، ')) },
        { label: t('Models run', 'تشغيل النماذج'), value: residency.models.map((s) => label(s.id)).join(t(', ', '، ')) },
        { label: t('Stored', 'المخزّن'), value: <bdi dir="ltr">{residency.storedTb} TB</bdi>, numeric: true },
        { label: t('Failover', 'التحويل عند العطل'), value: <StatusText tone="success">{t('In region only', 'داخل المنطقة فقط')}</StatusText> },
      ]} />
    </Block>
  );
}
