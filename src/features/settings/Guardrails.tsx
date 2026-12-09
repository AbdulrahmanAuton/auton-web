import { Field, Select, Slider } from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { GuardrailCheck, PiiRule, Values } from './types';
import { Block, LockedNote, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useDraft } from './ui';

type G = { checks: GuardrailCheck[]; pii: PiiRule[] };
const ACTION: Record<GuardrailCheck['action'], Bi> = { block: { en: 'Block', ar: 'منع' }, hold: { en: 'Hold for approval', ar: 'تعليق للاعتماد' }, log: { en: 'Log only', ar: 'تسجيل فقط' } };
const RULE: Record<PiiRule['rule'], Bi> = { mask: { en: 'Mask', ar: 'إخفاء' }, block_external: { en: 'Never leaves Auton', ar: 'لا تغادر أوتون' }, allow: { en: 'Allow', ar: 'سماح' } };

/** P11.4: guardrail checks with thresholds, and personal data rules for each data class. */
export function GuardrailsSettings() {
  const t = useT();
  const q = useApi(['settings', 'guardrails'], api.getGuardrails);
  return (
    <SettingsPage id="guardrails" title={t('Guardrails and personal data', 'الضوابط والبيانات الشخصية')} loading={q.isLoading}
      facts={q.data ? [
        { label: t('Checks on', 'الفحوص المفعّلة'), value: String(q.data.checks.filter((c) => c.action !== 'log').length), numeric: true },
        { label: t('Data classes', 'فئات البيانات'), value: String(q.data.pii.length), numeric: true },
        { label: t('Changes need', 'تحتاج التغييرات إلى'), value: t('A second admin', 'مسؤول ثانٍ') },
      ] : undefined}
    >
      <Async q={q} what={{ en: 'guardrails', ar: 'الضوابط' }}>
        {(d) => <Body saved={{ checks: d.checks, pii: d.pii }} version={d.version} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ saved, version }: { saved: G; version: number }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('guardrails');
  const { draft, update, reset } = useDraft(saved);
  if (!draft) return null;
  const ro = access.mode === 'read';
  const flat = (g: G): Values => ({
    ...Object.fromEntries(g.checks.map((c) => [c.id, { en: `${ACTION[c.action].en} at ${c.threshold}`, ar: `${ACTION[c.action].ar} عند ${c.threshold}` }])),
    ...Object.fromEntries(g.pii.map((p) => [p.id, RULE[p.rule]])),
  });
  return (
    <>
      <ReadOnlyNote access={access} />
      <Block first title={t('Checks', 'الفحوص')}>
        <div className="flex max-w-[760px] flex-col gap-s6">
          {draft.checks.map((c) => (
            <div key={c.id} className="grid gap-s4 min-[720px]:grid-cols-[minmax(0,1fr)_200px] min-[720px]:items-end">
              <Slider label={bi(c.name)} value={[c.threshold]} min={0} max={100} step={5} disabled={ro} locale={lang}
                hint={c.floor ? t(`Policy floor ${c.floor}`, `الحد الأدنى بالسياسة ${c.floor}`) : undefined}
                onValueChange={([v]) => update((d) => ({ ...d, checks: d.checks.map((x) => (x.id === c.id ? { ...x, threshold: Math.max(v, x.floor ?? 0) } : x)) }))}
                marks={c.floor ? [{ value: c.floor }] : undefined} />
              <Field label={t('Then', 'ثم')} locale={lang}>
                <Select width="full" value={c.action} disabled={ro} onChange={(e) => update((d) => ({ ...d, checks: d.checks.map((x) => (x.id === c.id ? { ...x, action: e.target.value as GuardrailCheck['action'] } : x)) }))}>
                  {(['block', 'hold', 'log'] as const).map((a) => <option key={a} value={a}>{bi(ACTION[a])}</option>)}
                </Select>
              </Field>
            </div>
          ))}
        </div>
      </Block>

      <Block title={t('Personal data', 'البيانات الشخصية')}>
        <div className="flex max-w-[760px] flex-col gap-s5">
          {draft.pii.map((p) => (
            <Field key={p.id} layout="inline" label={bi(p.dataClass)} readOnly={!!p.lockedBy || ro} hint={p.lockedBy ? <LockedNote policy={p.lockedBy} /> : undefined} locale={lang}>
              <Select width="full" value={p.rule} disabled={!!p.lockedBy || ro}
                onChange={(e) => update((d) => ({ ...d, pii: d.pii.map((x) => (x.id === p.id ? { ...x, rule: e.target.value as PiiRule['rule'] } : x)) }))}>
                {(['mask', 'block_external', 'allow'] as const).map((r) => <option key={r} value={r}>{bi(RULE[r])}</option>)}
              </Select>
            </Field>
          ))}
        </div>
      </Block>

      <SaveFlow
        area="guardrails" storeKey="guardrails" version={version} value={draft} access={access} onDiscard={reset} environment="production"
        before={flat(saved)} after={flat(draft)}
        fields={[...saved.checks.map((c) => ({ key: c.id, label: c.name })), ...saved.pii.map((p) => ({ key: p.id, label: p.dataClass }))]}
        title={{ en: 'Update guardrails and personal data rules', ar: 'تحديث الضوابط وقواعد البيانات الشخصية' }}
        impact={[{ kind: 'agents', direction: 'affected', count: 11 }, { kind: 'decisions', direction: 'affected', count: 4 }]}
        simulation={{ en: 'Against the last 1,000 runs: 23 more would have been held for approval, 2 more blocked.', ar: 'على آخر 1,000 تشغيل: كان سيُعلَّق 23 تشغيلًا إضافيًا للاعتماد ويُمنع 2 آخران.' }}
        highImpact
      />
    </>
  );
}
