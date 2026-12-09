import { Avatar, Checkbox, Field, ListRow, NumberInput, Select, StatusText } from '@auton/ui';
import { GROUPS } from '../../api/fixtures/org';
import { agent } from '../../api/fixtures/agents';
import { person } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import { GUARDRAILS, MODELS_IN_REGION } from './fixtures';
import type { AgentEval, BuilderDefaults, MemoryRule, Values } from './types';
import { Block, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useDraft } from './ui';
import { LIST, ROWS } from './shared';

/** Amounts inside diff values (plain text): the same form Money shows, SAR 1,250.00 and 1,250.00 ر.س. */
const sarBi = (n: number) => { const v = n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return { en: `SAR ${v}`, ar: `${v} ر.س` }; };

const CHECKS: { id: string; label: Bi }[] = [
  { id: 'evals', label: { en: 'Eval suite passes', ar: 'اجتياز مجموعة التقييم' } },
  { id: 'redteam', label: { en: 'Red team prompts pass', ar: 'اجتياز اختبارات الاختراق' } },
  { id: 'owner', label: { en: 'One named owner', ar: 'مالك واحد مسمّى' } },
  { id: 'scope', label: { en: 'Scope reviewed by an admin', ar: 'مراجعة مسؤول للصلاحية' } },
  { id: 'cost', label: { en: 'Cost estimate within budget', ar: 'تقدير التكلفة ضمن الميزانية' } },
  { id: 'arabic', label: { en: 'Arabic answers reviewed', ar: 'مراجعة الإجابات العربية' } },
];
const STEPS: { id: string; label: Bi }[] = [
  { id: 'reasoning', label: { en: 'Reasoning and planning', ar: 'الاستدلال والتخطيط' } },
  { id: 'drafting', label: { en: 'Drafting', ar: 'الصياغة' } },
  { id: 'extraction', label: { en: 'Extraction', ar: 'الاستخراج' } },
  { id: 'classification', label: { en: 'Classification', ar: 'التصنيف' } },
];
const RISK: Record<MemoryRule['risk'], Bi> = { low: { en: 'Low risk agents', ar: 'وكلاء منخفضو الخطورة' }, medium: { en: 'Medium risk agents', ar: 'وكلاء متوسطو الخطورة' }, high: { en: 'High risk agents', ar: 'وكلاء عاليو الخطورة' } };
const MODE: Record<MemoryRule['mode'], Bi> = { off: { en: 'No memory', ar: 'دون ذاكرة' }, read: { en: 'Read only', ar: 'قراءة فقط' }, read_write: { en: 'Read and write', ar: 'قراءة وكتابة' } };
const SCOPE: Record<'person' | 'team' | 'agent', Bi> = { person: { en: 'Person', ar: 'الشخص' }, team: { en: 'Team', ar: 'الفريق' }, agent: { en: 'Agent', ar: 'الوكيل' } };

/** A13 (D13, D37 stand-ins): publish checks, default models, starting guardrails, memory by risk, budgets, blueprints. New agents only. */
export function BuilderDefaultsSettings() {
  const t = useT();
  const q = useApi(['settings', 'builder'], api.getBuilder);
  return (
    <SettingsPage id="builder_defaults" title={t('Builder defaults', 'إعدادات البناء الافتراضية')} loading={q.isLoading}
      description={t('New agents start with these. Published agents keep theirs until their next release.', 'تبدأ الوكلاء الجديدة بهذه الإعدادات، وتحتفظ الوكلاء المنشورة بإعداداتها حتى إصدارها التالي.')}
      facts={q.data ? [
        { label: t('Publish checks', 'فحوص النشر'), value: String(q.data.defaults.checks.length), numeric: true },
        { label: t('Minimum eval pass rate', 'أدنى نسبة نجاح في التقييم'), value: `${q.data.defaults.minPassRate}%`, numeric: true },
      ] : undefined}
    >
      <Async q={q} what={{ en: 'builder defaults', ar: 'إعدادات البناء' }}>
        {(d) => <Body saved={d.defaults} evals={d.evals} blueprints={d.blueprints} version={d.version} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ saved, evals, blueprints, version }: { saved: BuilderDefaults; evals: AgentEval[]; blueprints: { id: string; name: Bi }[]; version: number }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('builder_defaults');
  const { draft, update, reset } = useDraft(saved);
  if (!draft) return null;
  const ro = access.mode === 'read';
  const toggle = (list: string[], id: string, on: boolean) => (on ? [...new Set([...list, id])] : list.filter((x) => x !== id));
  const setMemory = (risk: MemoryRule['risk'], patch: Partial<MemoryRule>) => update((d) => ({ ...d, memory: d.memory.map((m) => (m.risk === risk ? { ...m, ...patch } : m)) }));
  const below = evals.filter((e) => e.passRate < draft.minPassRate);
  const audience = (v: string): Bi => (v === 'everyone' ? { en: 'Everyone who builds', ar: 'كل البناة' } : v === 'nobody' ? { en: 'Hidden', ar: 'مخفي' } : GROUPS.find((g) => g.id === v)?.name ?? { en: v, ar: v });

  const flat = (b: BuilderDefaults): Values => ({
    checks: { en: b.checks.map((c) => CHECKS.find((x) => x.id === c)?.label.en).join(', '), ar: b.checks.map((c) => CHECKS.find((x) => x.id === c)?.label.ar).join('، ') },
    minPassRate: `${b.minPassRate}%`,
    ...Object.fromEntries(STEPS.map((s) => [`m_${s.id}`, b.models[s.id]])),
    guardrails: { en: b.guardrails.map((g) => GUARDRAILS.find((x) => x.id === g)?.name.en).join(', '), ar: b.guardrails.map((g) => GUARDRAILS.find((x) => x.id === g)?.name.ar).join('، ') },
    ...Object.fromEntries(b.memory.map((m) => [`mem_${m.risk}`, m.mode === 'off' ? MODE.off : { en: `${MODE[m.mode].en}, ${m.scopes.join(', ')}, ${m.retentionDays} days`, ar: `${MODE[m.mode].ar}، ${m.scopes.map((s) => SCOPE[s].ar).join('، ')}، ${m.retentionDays} يومًا` }])),
    budgetPerRun: sarBi(b.budgetPerRun), budgetMonthly: sarBi(b.budgetMonthly),
    ...Object.fromEntries(Object.entries(b.blueprints).map(([k, v]) => [`bp_${k}`, audience(v)])),
  });

  return (
    <>
      <ReadOnlyNote access={access} />
      <Block first title={t('Publish checks', 'فحوص النشر')}>
        <div className={ROWS}>
          <Field label={t('Every agent must pass', 'يجب أن يجتاز كل وكيل')} as="group" locale={lang}>
            <div className="flex flex-col gap-s3">
              {CHECKS.map((c) => <Checkbox key={c.id} label={bi(c.label)} checked={draft.checks.includes(c.id)} disabled={ro} onCheckedChange={(v) => update((d) => ({ ...d, checks: toggle(d.checks, c.id, v === true) }))} />)}
            </div>
          </Field>
          <Field layout="inline" label={t('Minimum eval pass rate', 'أدنى نسبة نجاح في التقييم')} locale={lang}>
            <NumberInput value={draft.minPassRate} min={50} max={100} unit="%" unitSpoken={t('percent', 'بالمئة')} disabled={ro} onValueChange={(v) => update((d) => ({ ...d, minPassRate: v ?? 90 }))} locale={lang} />
          </Field>
        </div>
        {draft.minPassRate !== saved.minPassRate && (
          <div className="flex flex-col gap-s3">
            <p className="m-0 text-body-sm text-fg-secondary">
              {below.length
                ? t(`${below.length} published agents fall below ${draft.minPassRate}% and must pass at their next release.`, `${below.length} وكلاء منشورة دون ${draft.minPassRate}% ويجب أن تجتاز عند إصدارها التالي.`)
                : t('Every published agent already passes.', 'كل الوكلاء المنشورة تجتاز بالفعل.')}
            </p>
            {below.length > 0 && (
              <ul className={LIST}>
                {below.map((e) => {
                  const a = agent(e.agentId);
                  return (
                    <ListRow key={e.agentId} href={`/admin/agents/${e.agentId}`} locale={lang}
                      leading={<Avatar kind="agent" agentId={e.agentId} name={bi(a?.name ?? '')} size="sm" decorative />}
                      title={bi(a?.name ?? e.agentId)} meta={[t(`Owner ${bi(person(a?.ownerId)?.name ?? '')}`, `المالك ${bi(person(a?.ownerId)?.name ?? '')}`), `v${a?.version}`]}
                      trailing={<StatusText tone="warning">{t(`Last eval ${e.passRate}%`, `آخر تقييم ${e.passRate}%`)}</StatusText>} />
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </Block>

      <Block title={t('Default models', 'النماذج الافتراضية')}>
        <div className={ROWS}>
          {STEPS.map((s) => (
            <Field key={s.id} layout="inline" label={bi(s.label)} locale={lang}>
              <Select width="full" value={draft.models[s.id]} disabled={ro} onChange={(e) => update((d) => ({ ...d, models: { ...d.models, [s.id]: e.target.value } }))}>
                {MODELS_IN_REGION.filter((m) => !m.startsWith('text-')).map((m) => <option key={m} value={m}>{m}</option>)}
              </Select>
            </Field>
          ))}
        </div>
      </Block>

      <Block title={t('Starting guardrails', 'الضوابط عند البدء')}>
        <div className="flex flex-col gap-s3">
          {GUARDRAILS.map((g) => <Checkbox key={g.id} label={bi(g.name)} checked={draft.guardrails.includes(g.id)} disabled={ro || g.id === 'gr_secrets'}
            hint={g.id === 'gr_secrets' ? t('Always on by the security baseline.', 'مفعّل دائمًا بخط الأمان الأساسي.') : undefined}
            onCheckedChange={(v) => update((d) => ({ ...d, guardrails: toggle(d.guardrails, g.id, v === true) }))} />)}
        </div>
      </Block>

      <Block title={t('Memory', 'الذاكرة')}>
        <div className="flex max-w-[760px] flex-col gap-s6">
          {draft.memory.map((m) => (
            <div key={m.risk} className="flex flex-col gap-s4">
              <Field layout="inline" label={bi(RISK[m.risk])} locale={lang}
                hint={m.mode === 'off' && saved.memory.find((x) => x.risk === m.risk)?.mode !== 'off' ? t('Existing entries stay read only until their retention ends.', 'تبقى المدخلات الحالية للقراءة فقط حتى تنتهي مدة الاحتفاظ بها.') : undefined}>
                <Select width="full" value={m.mode} disabled={ro} onChange={(e) => setMemory(m.risk, { mode: e.target.value as MemoryRule['mode'] })}>
                  {(['off', 'read', 'read_write'] as const).map((k) => <option key={k} value={k}>{bi(MODE[k])}</option>)}
                </Select>
              </Field>
              {m.mode !== 'off' && (
                <div className="grid gap-s4 min-[720px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                  <Field label={t('Remembers per', 'يتذكر لكل')} as="group" locale={lang}>
                    <div className="flex flex-wrap gap-s5">
                      {(['person', 'team', 'agent'] as const).map((s) => <Checkbox key={s} label={bi(SCOPE[s])} checked={m.scopes.includes(s)} disabled={ro}
                        onCheckedChange={(v) => setMemory(m.risk, { scopes: (v === true ? [...m.scopes, s] : m.scopes.filter((x) => x !== s)) as MemoryRule['scopes'] })} />)}
                    </div>
                  </Field>
                  <Field label={t('Keep for', 'مدة الاحتفاظ')} locale={lang}>
                    <Select width="full" value={String(m.retentionDays)} disabled={ro} onChange={(e) => setMemory(m.risk, { retentionDays: Number(e.target.value) })}>
                      {[7, 30, 90, 365].map((n) => <option key={n} value={n}>{t(`${n} days`, `${n} يومًا`)}</option>)}
                    </Select>
                  </Field>
                </div>
              )}
            </div>
          ))}
        </div>
      </Block>

      <Block title={t('Budgets', 'الميزانيات')}>
        <div className={ROWS}>
          <Field layout="inline" label={t('Each run', 'كل تشغيل')} locale={lang}>
            <NumberInput value={draft.budgetPerRun} format="money" min={0} disabled={ro} onValueChange={(v) => update((d) => ({ ...d, budgetPerRun: v ?? 0 }))} locale={lang} />
          </Field>
          <Field layout="inline" label={t('Each agent, a month', 'كل وكيل، شهريًا')} locale={lang}>
            <NumberInput value={draft.budgetMonthly} format="money" min={0} step={100} disabled={ro} onValueChange={(v) => update((d) => ({ ...d, budgetMonthly: v ?? 0 }))} locale={lang} />
          </Field>
        </div>
      </Block>

      <Block title={t('Blueprints', 'القوالب')}>
        <div className={ROWS}>
          {blueprints.map((b) => (
            <Field key={b.id} layout="inline" label={bi(b.name)} locale={lang}>
              <Select width="full" value={draft.blueprints[b.id]} disabled={ro} onChange={(e) => update((d) => ({ ...d, blueprints: { ...d.blueprints, [b.id]: e.target.value } }))}>
                <option value="everyone">{t('Everyone who builds', 'كل البناة')}</option>
                {GROUPS.map((g) => <option key={g.id} value={g.id}>{bi(g.name)}</option>)}
                <option value="nobody">{t('Hidden', 'مخفي')}</option>
              </Select>
            </Field>
          ))}
        </div>
      </Block>

      <SaveFlow
        area="builder_defaults" storeKey="builder" version={version} value={draft} access={access} onDiscard={reset}
        before={flat(saved)} after={flat(draft)}
        fields={[
          { key: 'checks', label: { en: 'Publish checks', ar: 'فحوص النشر' } }, { key: 'minPassRate', label: { en: 'Minimum eval pass rate', ar: 'أدنى نسبة نجاح في التقييم' } },
          ...STEPS.map((s) => ({ key: `m_${s.id}`, label: { en: `Default model, ${s.label.en.toLowerCase()}`, ar: `النموذج الافتراضي، ${s.label.ar}` } })),
          { key: 'guardrails', label: { en: 'Starting guardrails', ar: 'الضوابط عند البدء' } },
          ...saved.memory.map((m) => ({ key: `mem_${m.risk}`, label: { en: `Memory, ${RISK[m.risk].en.toLowerCase()}`, ar: `الذاكرة، ${RISK[m.risk].ar}` } })),
          { key: 'budgetPerRun', label: { en: 'Budget each run', ar: 'ميزانية كل تشغيل' } }, { key: 'budgetMonthly', label: { en: 'Budget each agent a month', ar: 'ميزانية كل وكيل شهريًا' } },
          ...blueprints.map((b) => ({ key: `bp_${b.id}`, label: { en: `Blueprint: ${b.name.en}`, ar: `القالب: ${b.name.ar}` } })),
        ]}
        title={{ en: 'Update builder defaults', ar: 'تحديث إعدادات البناء الافتراضية' }}
        impact={[{ kind: 'agents', direction: 'affected', count: below.length, severity: below.length ? 'warning' : 'none' }]}
        simulation={{ en: 'Applies to new agents only. Published agents are checked at their next release.', ar: 'ينطبق على الوكلاء الجديدة فقط، وتُفحص المنشورة عند إصدارها التالي.' }}
      />
    </>
  );
}
