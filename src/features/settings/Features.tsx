import { Field, Select } from '@auton/ui';
import { GROUPS } from '../../api/fixtures/org';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { FeatureFlag, Values } from './types';
import { Block, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useDraft } from './ui';

/** P11.6: features on or off for the organisation, an environment or a group. */
export function FeaturesSettings() {
  const t = useT();
  const q = useApi(['settings', 'features'], api.getFeatures);
  const v = useApi(['settings', 'version'], api.getVersion);
  return (
    <SettingsPage id="features" title={t('Features', 'الميزات')} loading={q.isLoading}
      facts={q.data ? [{ label: t('On somewhere', 'مفعّلة في نطاق ما'), value: `${q.data.filter((f) => f.appliesTo !== 'off').length} / ${q.data.length}`, numeric: true }] : undefined}>
      <Async q={q} what={{ en: 'features', ar: 'الميزات' }}>
        {(d) => v.data ? <Body saved={d} version={v.data.version} /> : null}
      </Async>
    </SettingsPage>
  );
}

function Body({ saved, version }: { saved: FeatureFlag[]; version: number }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('features');
  const { draft, update, reset } = useDraft(saved);
  if (!draft) return null;
  const ro = access.mode === 'read';
  const label = (f: FeatureFlag): Bi => {
    if (f.appliesTo === 'org') return { en: 'Whole organisation', ar: 'المنظمة كلها' };
    if (f.appliesTo === 'test') return { en: 'Test environment', ar: 'بيئة الاختبار' };
    if (f.appliesTo === 'off') return { en: 'Off', ar: 'متوقفة' };
    const g = GROUPS.find((x) => x.id === f.groupId);
    return { en: `Group: ${g?.name.en ?? ''}`, ar: `مجموعة: ${g?.name.ar ?? ''}` };
  };
  const enc = (f: FeatureFlag) => (f.appliesTo === 'group' ? `group:${f.groupId}` : f.appliesTo);
  const flat = (fs: FeatureFlag[]): Values => Object.fromEntries(fs.map((f) => [f.id, label(f)]));
  return (
    <>
      <ReadOnlyNote access={access} />
      <Block first title={t('Where each feature is on', 'أين تعمل كل ميزة')}>
        <div className="flex max-w-[760px] flex-col gap-s5">
          {draft.map((f) => (
            <Field key={f.id} layout="inline" label={bi(f.name)} locale={lang}>
              <Select width="full" value={enc(f)} disabled={ro} onChange={(e) => {
                const v = e.target.value;
                update((d) => d.map((x) => (x.id !== f.id ? x : v.startsWith('group:') ? { ...x, appliesTo: 'group', groupId: v.slice(6) } : { ...x, appliesTo: v as FeatureFlag['appliesTo'], groupId: undefined })));
              }}>
                <option value="org">{t('Whole organisation', 'المنظمة كلها')}</option>
                <option value="test">{t('Test environment only', 'بيئة الاختبار فقط')}</option>
                {GROUPS.map((g) => <option key={g.id} value={`group:${g.id}`}>{t(`Group: ${g.name.en}`, `مجموعة: ${g.name.ar}`)}</option>)}
                <option value="off">{t('Off', 'متوقفة')}</option>
              </Select>
            </Field>
          ))}
        </div>
      </Block>
      <SaveFlow
        area="features" storeKey="features" version={version} value={draft} access={access} onDiscard={reset}
        before={flat(saved)} after={flat(draft)} fields={saved.map((f) => ({ key: f.id, label: f.name }))}
        title={{ en: 'Update features', ar: 'تحديث الميزات' }}
        impact={[{ kind: 'people', direction: 'affected', count: 18 }]}
      />
    </>
  );
}
