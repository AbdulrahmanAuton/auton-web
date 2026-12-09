import { Avatar, Field, FlowDiagram, InlineAlert, Radio, Select, StatusText, Switch } from '@auton/ui';
import { agent } from '../../api/fixtures/agents';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { BlockedPromotion, StageSettings, Values } from './types';
import { Block, LockedNote, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useDraft } from './ui';
import { ROWS } from './shared';

/** P10 (D30 stand-in: stages per agent): private drafts, a scope per stage, production only through an approved release. */
export function EnvironmentsSettings() {
  const t = useT();
  const q = useApi(['settings', 'stages'], api.getStages);
  return (
    <SettingsPage id="environments" title={t('Environments', 'البيئات')} loading={q.isLoading}
      facts={[
        { label: t('Stages', 'المراحل'), value: t('Draft, test, production', 'مسودة، اختبار، إنتاج') },
        { label: t('Production needs', 'يتطلب الإنتاج'), value: t('An approved release', 'إصدارًا معتمدًا') },
      ]}
    >
      <Async q={q} what={{ en: 'environments', ar: 'البيئات' }}>
        {(d) => <Body saved={d.stages} scopes={d.scopes} blocked={d.blocked} version={d.version} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ saved, scopes, blocked, version }: { saved: StageSettings; scopes: { id: string; name: Bi }[]; blocked: BlockedPromotion[]; version: number }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('environments');
  const { draft, update, reset } = useDraft(saved);
  if (!draft) return null;
  const ro = access.mode === 'read';
  const scopeName = (id: string) => scopes.find((s) => s.id === id)?.name ?? { en: id, ar: id };
  const flat = (s: StageSettings): Values => ({
    privateDrafts: s.privateDrafts,
    draftEffects: s.draftEffects === 'test_data' ? { en: 'Test data', ar: 'بيانات اختبار' } : { en: 'No real effects', ar: 'دون آثار فعلية' },
    draftScope: scopeName(s.draftScope), testScope: scopeName(s.testScope), productionScope: scopeName(s.productionScope),
    draftToTest: s.draftToTest === 'builder' ? { en: 'The builder', ar: 'الباني' } : { en: 'A team admin', ar: 'مسؤول الفريق' },
  });

  const ScopeSelect = ({ k, label }: { k: 'draftScope' | 'testScope' | 'productionScope'; label: string }) => (
    <Field layout="inline" label={label} locale={lang}>
      <Select width="full" value={draft[k]} disabled={ro} onChange={(e) => update((d) => ({ ...d, [k]: e.target.value }))}>
        {scopes.map((s) => <option key={s.id} value={s.id}>{bi(s.name)}</option>)}
      </Select>
    </Field>
  );

  return (
    <>
      <ReadOnlyNote access={access} />
      {blocked.map((b) => {
        const a = agent(b.agentId);
        return (
          <InlineAlert key={b.releaseId} tone="warning" locale={lang}
            message={t(
              `${a ? bi(a.name) : b.agentId} ${b.version} can't go to production. Its production scope lacks ${b.missing.map(bi).join(', ')}.`,
              `لا يمكن نقل ${a ? bi(a.name) : b.agentId} ${b.version} إلى الإنتاج، إذ تنقص صلاحية الإنتاج ${b.missing.map(bi).join('، ')}.`,
            )}
            action={{ label: t('Open release', 'فتح الإصدار'), href: `/admin/releases/${b.releaseId}` }} />
        );
      })}

      <Block first title={t('Stages', 'المراحل')}>
        <FlowDiagram
          className="w-full" locale={lang} flowId="P10" title={t('Stages', 'المراحل')}
          summary={t('Agents move from draft to test to production. Production needs an approved release.', 'تنتقل الوكلاء من المسودة إلى الاختبار ثم الإنتاج، ويتطلب الإنتاج إصدارًا معتمدًا.')}
          source={[
            'flowchart LR',
            `  D(["${t('Draft', 'المسودة')}: ${bi(scopeName(draft.draftScope))}"]) -->|${draft.draftToTest === 'builder' ? t('Builder moves it', 'ينقله الباني') : t('Team admin approves', 'يعتمده مسؤول الفريق')}| T["${t('Test', 'الاختبار')}: ${bi(scopeName(draft.testScope))}"]`,
            `  T --> R{"${t('Release approved?', 'اعتُمد الإصدار؟')}"}`,
            `  R -->|${t('Yes', 'نعم')}| P(["${t('Production', 'الإنتاج')}: ${bi(scopeName(draft.productionScope))}"])`,
            `  R -->|${t('No', 'لا')}| S(["${t('Stays on test scope', 'يبقى على صلاحية الاختبار')}"])`,
          ].join('\n')}
        />
      </Block>

      <Block title={t('Draft', 'المسودة')}>
        <div className={ROWS}>
          <Switch label={t('Private draft space for each builder', 'مساحة مسودة خاصة لكل باني')} hint={t('Drafts run only for their builder.', 'تعمل المسودات لبانيها فقط.')}
            checked={draft.privateDrafts} disabled={ro} onCheckedChange={(v) => update((d) => ({ ...d, privateDrafts: v }))} />
          <Field layout="inline" label={t('Draft runs use', 'تستخدم تشغيلات المسودة')} as="group" locale={lang}>
            <Radio value={draft.draftEffects} disabled={ro} onValueChange={(v) => update((d) => ({ ...d, draftEffects: v as StageSettings['draftEffects'] }))}
              options={[
                { value: 'test_data', label: t('Test data', 'بيانات اختبار') },
                { value: 'no_effects', label: t('Real data, no real effects', 'بيانات حقيقية دون آثار فعلية'), hint: t('Writes are recorded, not sent.', 'تُسجَّل عمليات الكتابة ولا تُرسل.') },
              ]} />
          </Field>
          <ScopeSelect k="draftScope" label={t('Draft scope', 'صلاحية المسودة')} />
          <Field layout="inline" label={t('Moves to test', 'النقل إلى الاختبار')} locale={lang}>
            <Select width="full" value={draft.draftToTest} disabled={ro} onChange={(e) => update((d) => ({ ...d, draftToTest: e.target.value as StageSettings['draftToTest'] }))}>
              <option value="builder">{t('The builder', 'الباني')}</option>
              <option value="team_admin">{t('A team admin approves', 'يعتمده مسؤول الفريق')}</option>
            </Select>
          </Field>
        </div>
      </Block>

      <Block title={t('Test', 'الاختبار')}>
        <div className={ROWS}><ScopeSelect k="testScope" label={t('Test scope', 'صلاحية الاختبار')} /></div>
      </Block>

      <Block title={t('Production', 'الإنتاج')}>
        <div className={ROWS}>
          <ScopeSelect k="productionScope" label={t('Production scope', 'صلاحية الإنتاج')} />
          <Field layout="inline" label={t('Moves to production', 'النقل إلى الإنتاج')} readOnly locale={lang}
            hint={<LockedNote policy={{ en: 'Release policy', ar: 'سياسة الإصدارات' }} />}>
            <span className="inline-flex items-center gap-s2 text-body-sm text-fg-primary"><Avatar size="sm" name={t('Admin', 'مسؤول')} decorative />{t('After an admin approves the release', 'بعد اعتماد مسؤول للإصدار')}</span>
          </Field>
          <p className="m-0 text-caption text-fg-tertiary"><StatusText tone="neutral" size="sm">{t('A release is blocked when production lacks anything the agent used in test.', 'يُمنع الإصدار إذا نقص الإنتاجَ أيُّ شيء استخدمه الوكيل في الاختبار.')}</StatusText></p>
        </div>
      </Block>

      <SaveFlow
        area="environments" storeKey="stages" version={version} value={draft} access={access} onDiscard={reset}
        before={flat(saved)} after={flat(draft)} environment="all"
        fields={[
          { key: 'privateDrafts', label: { en: 'Private draft spaces', ar: 'مساحات المسودة الخاصة' } },
          { key: 'draftEffects', label: { en: 'Draft runs use', ar: 'تستخدم تشغيلات المسودة' } },
          { key: 'draftScope', label: { en: 'Draft scope', ar: 'صلاحية المسودة' } },
          { key: 'draftToTest', label: { en: 'Moves to test', ar: 'النقل إلى الاختبار' } },
          { key: 'testScope', label: { en: 'Test scope', ar: 'صلاحية الاختبار' } },
          { key: 'productionScope', label: { en: 'Production scope', ar: 'صلاحية الإنتاج' } },
        ]}
        title={{ en: 'Update environment stages', ar: 'تحديث مراحل البيئات' }}
        impact={[{ kind: 'agents', direction: 'affected', count: 12 }, { kind: 'people', direction: 'affected', count: 4 }]}
        simulation={{ en: 'Against the last 200 runs: none would have changed stage.', ar: 'على آخر 200 تشغيل: لم يكن أي منها سيغيّر مرحلته.' }}
      />
    </>
  );
}
