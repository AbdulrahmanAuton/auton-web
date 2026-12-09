import { useSearchParams } from 'react-router';
import {
  Avatar, EmptyState, FactsRow, Field, IdText, InlineAlert, Money, PageHeader, PersonPicker, RelativeTime, Select, Skeleton, StatusText,
} from '@auton/ui';
import { AGENTS } from '../../api/fixtures/agents';
import { Shell } from '../../app/Shell';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { WhyBody } from './AccessParts';
import { checkAccess, listCheckActions } from './api';
import type { AccessCheck, AccessLayer } from './types';
import { LIST_FLAT, PeopleTabs, Section, useDirectory } from './ui';

/** S21: why a person can or cannot do something through an agent. Every layer must allow it; layers are never
 *  added together. Names the deciding layer, the strictest autonomy, the one budget pool and the scope versions. */
export function CheckAccess() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const dir = useDirectory();
  const [params, setParams] = useSearchParams();
  const actions = useApi(['people', 'check-actions'], listCheckActions);
  const personId = params.get('person') ?? 'p_lama';
  const agentIds = [...new Set((actions.data ?? []).map((a) => a.agentId))];
  const agentId = params.get('agent') ?? 'a_invoice';
  const agentActions = (actions.data ?? []).filter((a) => a.agentId === agentId);
  const actionId = params.get('action') && agentActions.some((a) => a.id === params.get('action')) ? params.get('action')! : agentActions[0]?.id ?? '';
  const set = (k: string, v: string | null) => setParams((s) => { if (v) s.set(k, v); else s.delete(k); if (k === 'agent') s.delete('action'); return s; }, { replace: true });
  const q = useApi(['people', 'check', personId, agentId, actionId], () => checkAccess(personId, agentId, actionId), { enabled: !!personId && !!actionId });

  return (
    <Shell title={t('Check access', 'تحقّق من الصلاحية')}>
      <PageHeader title={t('People', 'الأشخاص')} />
      <PeopleTabs />
      <div className="mt-s5 flex flex-col gap-s6">
        <div className="grid gap-s4 min-[1100px]:grid-cols-3">
          <PersonPicker label={t('Person', 'الشخص')} entries={dir.people} value={personId} onValueChange={(x) => set('person', x as string | null)} status={dir.status} onRetry={dir.retry} locale={lang} />
          <Field label={t('Agent', 'الوكيل')} loading={actions.isLoading}>
            <Select value={agentId} onChange={(e) => set('agent', e.target.value)} width="full">
              {agentIds.map((id) => <option key={id} value={id}>{bi(AGENTS.find((a) => a.id === id)?.name ?? { en: id, ar: id })}</option>)}
            </Select>
          </Field>
          <Field label={t('Action', 'الإجراء')} loading={actions.isLoading}>
            <Select value={actionId} onChange={(e) => set('action', e.target.value)} width="full">
              {agentActions.map((a) => <option key={a.id} value={a.id}>{bi(a.name)}</option>)}
            </Select>
          </Field>
        </div>
        {!personId ? <EmptyState kind="first-use" title={t('Choose a person to check.', 'اختر شخصًا للتحقق.')} locale={lang} /> : (
          <Async q={q} what={{ en: 'the check', ar: 'نتيجة التحقق' }} skeleton={<div className="flex flex-col gap-s3"><Skeleton width="60%" /><Skeleton width="90%" /><Skeleton width="80%" /></div>}>
            {(c) => <Result c={c} />}
          </Async>
        )}
      </div>
    </Shell>
  );
}

function LayerState({ l }: { l: AccessLayer }) {
  const t = useT();
  if (l.outcome === 'blocked') return <StatusText tone="danger">{t('Blocks it', 'يمنعه')}</StatusText>;
  if (l.outcome === 'approval') return <StatusText tone="warning">{t('Needs a person', 'يحتاج موافقة شخص')}</StatusText>;
  return <StatusText tone="success">{t('Allows it', 'يسمح به')}</StatusText>;
}

function Result({ c }: { c: AccessCheck }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const decider = c.layers.find((l) => l.id === c.decidedBy);
  const headline = c.outcome === 'blocked'
    ? t(`Blocked by ${decider!.name.en}: ${decider!.detail.en}.`, `محظور في ${decider!.name.ar}: ${decider!.detail.ar}.`)
    : c.outcome === 'approval'
      ? t(`Allowed after a person approves: ${decider!.detail.en}.`, `مسموح بعد موافقة شخص: ${decider!.detail.ar}.`)
      : t('Allowed by every layer.', 'تسمح به كل الطبقات.');
  return (
    <div className="flex flex-col gap-s6">
      <div className="flex flex-col gap-s2" role="status">
        <p className="m-0 flex items-center gap-s3 font-display text-title-3 text-fg-primary">
          <Avatar kind="agent" agentId={c.agentId} name={bi(c.names.agent)} size="md" decorative />
          <span>{headline}</span>
        </p>
        <p className="m-0 text-caption text-fg-tertiary">
          {t(`${c.names.person.en} using ${c.names.agent.en} to ${c.action.name.en.toLowerCase()}. Checked `, `${c.names.person.ar} عبر ${c.names.agent.ar}: ${c.action.name.ar}. تحقق `)}
          <RelativeTime date={c.checkedAt} locale={lang} tone="inherit" />{t(' against the current versions.', ' مقابل الإصدارات الحالية.')}
        </p>
      </div>

      <Section title={t('Every layer must allow it', 'يجب أن تسمح كل طبقة')} divider={false}>
        <ol className={LIST_FLAT}>
          {c.layers.map((l) => (
            <li key={l.id} className="flex flex-col gap-s1 py-s3 min-[720px]:flex-row min-[720px]:items-center min-[720px]:gap-s4">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-sm text-fg-primary">{bi(l.name)}{l.id === c.decidedBy && <span className="ms-s2 text-caption text-fg-tertiary">{t('decides', 'الحاسم')}</span>}</span>
                <span className="text-caption text-fg-tertiary">{bi(l.detail)}</span>
              </div>
              <IdText value={l.version} copyable={false} locale={lang} />
              <LayerState l={l} />
            </li>
          ))}
        </ol>
      </Section>

      {c.builderGap && (
        <InlineAlert tone="warning" locale={lang} message={t(
          `Next release of ${c.names.agent.en} is refused: its scope (${c.builderGap.agentLevel.en}) is above its builder ${c.builderGap.builder.en}'s access (${c.builderGap.builderLevel?.en ?? 'none'}).`,
          `يُرفض الإصدار التالي من ${c.names.agent.ar}: نطاقه (${c.builderGap.agentLevel.ar}) أعلى من صلاحية منشئه ${c.builderGap.builder.ar} (${c.builderGap.builderLevel?.ar ?? 'لا شيء'}).`)} />
      )}

      <Section title={t('Limits that apply', 'الحدود السارية')}>
        <FactsRow emptyText={t('Not set', 'غير محدد')} facts={[
          { label: t('Autonomy, strictest layer', 'الاستقلالية، أشد طبقة'), value: <span>{bi(c.autonomy.value)} <span className="text-fg-tertiary">· {bi(c.autonomy.from)}</span></span> },
          { label: t('Charged to', 'يُحتسب على'), value: <span>{bi(c.budget.pool)} · <Money amount={c.budget.poolLeft} locale={lang} /> {t('left', 'متبقٍ')}</span> },
          { label: t('Personal cap', 'الحد الشخصي'), value: c.budget.personalCap ? <span><Money amount={c.budget.personalLeft} locale={lang} /> {t('of', 'من')} <Money amount={c.budget.personalCap} locale={lang} /></span> : t('No cap set', 'لا حد') },
        ]} />
        <p className="m-0 text-caption text-fg-tertiary">{t('One budget pool per run: the owning team, plus the person\'s cap. Group budgets are never added.', 'لكل تشغيل ميزانية واحدة: ميزانية الفريق المالك مع حد الشخص، ولا تُجمع ميزانيات المجموعات.')}</p>
      </Section>

      <Section title={t(`${c.names.person.en}'s own access to ${c.personAccess.item.name.en}`, `صلاحية ${c.names.person.ar} في ${c.personAccess.item.name.ar}`)}>
        {c.personAccess.contributions.length ? <WhyBody a={c.personAccess} /> : <p className="m-0 text-body-sm text-fg-secondary">{t('No group, override or block mentions this item for them.', 'لا تذكر أي مجموعة أو استثناء أو حظر هذا العنصر لهم.')}</p>}
      </Section>

      <Section title={t('Recorded with each run', 'يُسجَّل مع كل تشغيل')}>
        <FactsRow emptyText={t('Not set', 'غير محدد')} facts={c.scopeVersions.map((s) => ({ label: bi(s.name), value: <IdText value={s.version} copyable={false} locale={lang} /> }))} />
        <p className="m-0 text-caption text-fg-tertiary">{t(`Runs use ${c.names.person.en}'s access and record these versions. A change applies at the next check.`, `تعمل التشغيلات بصلاحية ${c.names.person.ar} وتسجّل هذه الإصدارات، ويسري أي تغيير عند التحقق التالي.`)}</p>
      </Section>
    </div>
  );
}
