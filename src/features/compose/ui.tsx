import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar, Divider, IdText, Money, StatusText, Tabs, useToast, type TabItem } from '@auton/ui';
import { forcedState } from '../../api/mock';
import { agent } from '../../api/fixtures/agents';
import { person } from '../../api/fixtures/people';
import { GROUPS, TEAMS } from '../../api/fixtures/org';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import { CONTRACT_FIELDS, emptyContractFields } from './logic';
import type { AgentLink, AutonomyLevel, LinkType, StepKind, VarType, Workflow } from './types';

/** Shared pieces for the compose screens. Compositions of @auton/ui only. */

export const forced = (s: string) => forcedState() === s;

export function useNames() {
  const bi = useBi();
  const t = useT();
  return {
    person: (id?: string | null) => (id ? (person(id) ? bi(person(id)!.name) : id) : t('No owner', 'بلا مالك')),
    agent: (id?: string) => (agent(id) ? bi(agent(id)!.name) : (id ?? '')),
    group: (id?: string) => { const g = GROUPS.find((x) => x.id === id); return g ? bi(g.name) : (id ?? ''); },
    team: (id?: string) => { const tm = TEAMS.find((x) => x.id === id); return tm ? bi(tm.name) : (id ?? ''); },
    /** The calling side of a link: the registered composite, or the workflow draft's own name. */
    from: (wf: Workflow) => (wf.agentId && agent(wf.agentId) ? bi(agent(wf.agentId)!.name) : bi(wf.name)),
  };
}

/** Agent name with its Orb avatar (agents are never shown with a bot icon). */
export function AgentName({ id, name, size = 'sm', meta }: { id: string; name?: string; size?: 'sm' | 'md'; meta?: ReactNode }) {
  const n = useNames();
  const t = useT();
  const label = name ?? n.agent(id);
  return (
    <span className="inline-flex min-w-0 items-center gap-s2">
      <Avatar kind="agent" size={size} name={label} agentId={id} agentLabel={t('agent', 'وكيل')} decorative />
      <bdi dir="auto" className="truncate">{label}</bdi>
      {meta}
    </span>
  );
}

export function PersonName({ id, size = 'sm' }: { id?: string | null; size?: 'sm' | 'md' }) {
  const n = useNames();
  if (!id) return <span className="text-fg-tertiary">{n.person(null)}</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-s2">
      <Avatar size={size} name={n.person(id)} decorative />
      <bdi dir="auto" className="truncate">{n.person(id)}</bdi>
    </span>
  );
}

/** A titled region: heading, optional end actions, hairline above. Spacing, type and a divider; no box. */
export function Section({ title, id, actions, children, first, count, level = 2 }: { title: string; id: string; actions?: ReactNode; children: ReactNode; first?: boolean; count?: number; level?: 2 | 3 }) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <section aria-labelledby={id} className="flex flex-col gap-s4">
      {!first && <Divider />}
      <div className="flex flex-wrap items-center justify-between gap-s3">
        <H id={id} className={`m-0 ${level === 2 ? 'text-title-3' : 'text-label'} text-fg-primary`}>
          {title}{count != null && <span className="ms-s2 text-label font-normal text-fg-tertiary tabular-nums">{count}</span>}
        </H>
        {actions && <div className="flex flex-wrap items-center gap-s3">{actions}</div>}
      </div>
      <div className="flex flex-col gap-s5">{children}</div>
    </section>
  );
}

/** Label and value rows, one per line, no box. */
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="m-0 flex flex-col gap-s3">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-s1 min-[720px]:grid-cols-[11rem_minmax(0,1fr)] min-[720px]:items-baseline min-[720px]:gap-x-s6">
          <dt className="text-label text-fg-secondary">{k}</dt>
          <dd className="m-0 min-w-0 text-body-sm text-fg-primary">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function useWords() {
  const t = useT();
  const linkType: Record<LinkType, { name: string; line: string }> = {
    step: { name: t('Agent as a step', 'وكيل كخطوة'), line: t('Another agent does one bounded task and returns the result', 'وكيل آخر ينجز مهمة محددة ويعيد النتيجة') },
    sequence: { name: t('Sequence', 'تسلسل'), line: t('Agents run in a fixed order, each passing its output on', 'وكلاء بترتيب ثابت، كل منهم يسلّم ناتجه للتالي') },
    parallel: { name: t('Parallel, read only', 'متوازٍ للقراءة فقط'), line: t('Several agents read at once; one agent merges', 'عدة وكلاء يقرؤون معًا، ووكيل واحد يدمج النتائج') },
    review: { name: t('Review loop', 'حلقة مراجعة'), line: t('A verifier checks the draft and sends findings back, up to a set number of rounds', 'مدقق يراجع المسودة ويعيد ملاحظاته حتى عدد محدد من الجولات') },
    router: { name: t('Router', 'موجّه'), line: t('Classifies the request and sends it to one agent, with a default', 'يصنّف الطلب ويوجهه إلى وكيل واحد، مع مسار افتراضي') },
    handoff: { name: t('Handoff', 'تسليم'), line: t('Passes the conversation; the other agent takes over', 'ينقل المحادثة، ويتولاها الوكيل الآخر') },
    orchestrator: { name: t('Orchestrator', 'منسّق'), line: t('Picks agents from a fixed list at run time', 'يختار وكلاء من قائمة ثابتة أثناء التشغيل') },
  };
  const stepKind: Record<StepKind, string> = {
    trigger: t('Trigger', 'مُشغِّل'), agent: t('Agent', 'وكيل'), prompt: t('Prompt', 'تعليمات'), search: t('Search knowledge', 'بحث في المعرفة'),
    action: t('Perform action', 'تنفيذ إجراء'), respond: t('Respond', 'رد'), branch: t('Branch', 'تفرّع'), approval: t('Approval', 'موافقة'),
    wait: t('Wait', 'انتظار'), loop: t('Loop', 'تكرار'), parallel: t('Parallel', 'متوازٍ'),
  };
  const autonomy: Record<AutonomyLevel, string> = {
    suggest: t('Suggest only', 'اقتراح فقط'), ask: t('Ask first', 'يسأل أولًا'), act_notify: t('Act, then tell', 'ينفّذ ثم يُبلغ'), act: t('Act', 'ينفّذ'),
  };
  const varType: Record<VarType, string> = {
    text: t('Text', 'نص'), number: t('Number', 'رقم'), money: t('Money', 'مبلغ'), list: t('List', 'قائمة'), record: t('Record', 'سجل'), yes_no: t('Yes or no', 'نعم أو لا'),
  };
  const contract: Record<(typeof CONTRACT_FIELDS)[number], string> = {
    objective: t('Objective', 'الهدف'), output: t('Output format', 'صيغة المخرج'), tools: t('Tools and sources', 'الأدوات والمصادر'),
    boundaries: t('Boundaries', 'الحدود'), budget: t('Budget', 'الميزانية'), done: t('Done when', 'يكتمل عندما'),
  };
  const reach = { own: t('Only you', 'أنت فقط'), team: t('Your team', 'فريقك'), org: t('The organisation', 'المنظمة') };
  return { linkType, stepKind, autonomy, varType, contract, reach };
}

export function LinkStatus({ l }: { l: AgentLink }) {
  const t = useT();
  const bi = useBi();
  if (l.status === 'pending') return <StatusText tone="neutral">{t('Pending owner approval', 'بانتظار موافقة المالك')}</StatusText>;
  if (l.status === 'broken') return <StatusText tone="danger">{t('Broken', 'معطّل')}</StatusText>;
  if (l.status === 'refused') return <StatusText tone="danger">{t('Refused by owner', 'رفضه المالك')}</StatusText>;
  if (emptyContractFields(l.contract).length) return <StatusText tone="danger">{t('Contract incomplete', 'العقد غير مكتمل')}</StatusText>;
  if (l.contractStale) return <StatusText tone="warning" title={bi(l.contractStale)}>{t('Contract out of date', 'العقد غير محدّث')}</StatusText>;
  return <StatusText tone="success">{t('Active', 'نشط')}</StatusText>;
}

/** B21.2: the handoff card. Same block in the editor, the run view and the packet: a heading line plus label rows. */
export function HandoffCard({ wf, l, actingFor, compact }: { wf: Workflow; l: AgentLink; actingFor?: string; compact?: boolean }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const n = useNames();
  const w = useWords();
  const to = agent(l.toAgentId);
  const empty = emptyContractFields(l.contract);
  const val = (k: (typeof CONTRACT_FIELDS)[number]) => {
    if (empty.includes(k)) return <StatusText tone="danger">{t('Empty. Required to publish.', 'فارغ، ومطلوب للنشر.')}</StatusText>;
    if (k === 'budget') return <Money amount={l.contract.budget} locale={lang} />;
    return <span dir="auto">{bi(l.contract[k] as Bi)}</span>;
  };
  return (
    <div className="flex flex-col gap-s5">
      <div className="flex flex-wrap items-center gap-x-s3 gap-y-s2 text-body">
        <AgentName id={wf.agentId ?? wf.id} name={n.from(wf)} />
        <span className="text-fg-tertiary">{w.linkType[l.type].name}</span>
        <AgentName id={l.toAgentId} />
        <IdText value={`v${l.release}`} copyable={false} locale={lang} />
      </div>
      {l.brokenReason && <StatusText tone="danger">{bi(l.brokenReason)}</StatusText>}
      {l.contractStale && <StatusText tone="warning">{t(`Contract out of date: ${l.contractStale.en}`, `العقد غير محدّث: ${l.contractStale.ar}`)}</StatusText>}
      <Facts rows={[
        [t('From', 'من'), <span key="f">{n.from(wf)} · {t(`Owner ${n.person(wf.ownerId)}`, `المالك ${n.person(wf.ownerId)}`)}</span>],
        [t('To', 'إلى'), <span key="t">{n.agent(l.toAgentId)} · {t(`Owner ${n.person(to?.ownerId)}`, `المالك ${n.person(to?.ownerId)}`)}{to?.kind === 'external' ? ` · ${t('Built elsewhere', 'مبني خارج أوتون')}` : ''}</span>],
        [t('Acting for', 'نيابة عن'), actingFor ? n.person(actingFor) : t('The person who starts the run', 'الشخص الذي يبدأ التشغيل')],
        [t('Scope granted', 'النطاق الممنوح'), <span key="s" className="flex flex-col gap-s1">{l.scope.map((s, i) => <span key={i}>{bi(s)}</span>)}<span className="text-fg-secondary">{l.writes ? t('May write', 'يحق له الكتابة') : t('Read only', 'قراءة فقط')}</span></span>],
        [t('Context', 'السياق'), l.context === 'full' ? t('Full conversation', 'المحادثة كاملة') : t('Only the task', 'المهمة فقط')],
        ...(compact ? [] : CONTRACT_FIELDS.map((k) => [w.contract[k], val(k)] as [string, ReactNode])),
      ]} />
    </div>
  );
}

/** Tabs that are routes (Tabs as nav) for a composite. */
export function WorkflowTabs({ id, value, counts }: { id: string; value: string; counts?: Partial<Record<string, number>> }) {
  const t = useT();
  const nav = useNavigate();
  const items: TabItem[] = [
    { value: '', label: t('Flow', 'التدفق') },
    { value: 'links', label: t('Linked agents', 'الوكلاء المرتبطون'), count: counts?.links },
    { value: 'versions', label: t('Versions and tests', 'الإصدارات والاختبارات') },
    { value: 'scope', label: t('Scope', 'النطاق'), count: counts?.scope },
    { value: 'reach', label: t('Reach and access', 'الوصول والاستخدام') },
    { value: 'runs', label: t('Runs', 'التشغيلات') },
  ].map((x) => ({ ...x, href: `/build/workflows/${id}${x.value ? `/${x.value}` : ''}` }));
  return <Tabs as="nav" label={t('Composite views', 'عروض الوكيل المركب')} items={items} value={value} onNavigate={(_, e) => { e.preventDefault(); nav((e.currentTarget as HTMLAnchorElement).getAttribute('href')!); }} />;
}

/** Runs a mutation, refreshes compose data, and confirms with a Toast (danger toast when it fails, nothing changed). */
export function useAct() {
  const qc = useQueryClient();
  const toast = useToast();
  const t = useT();
  return async function act<R>(fn: () => Promise<R>, ok: string | ((r: R) => string), opts: { fail?: string } = {}): Promise<R | undefined> {
    try {
      const r = await fn();
      await qc.invalidateQueries({ queryKey: ['compose'] });
      if (ok) toast.show({ tone: 'success', message: typeof ok === 'function' ? ok(r) : ok });
      return r;
    } catch (e) {
      toast.show({ tone: 'danger', message: opts.fail ?? t("Couldn't save. Nothing changed. Try again.", 'تعذّر الحفظ ولم يتغير شيء. أعد المحاولة.') });
      throw e;
    }
  };
}

export const agentsEn = (k: number) => (k === 1 ? '1 agent' : `${k} agents`);
export const agentsAr = (k: number) => (k === 1 ? 'وكيل واحد' : k === 2 ? 'وكيلان' : k >= 3 && k <= 10 ? `${k} وكلاء` : `${k} وكيلًا`);

/** Future time inside a sentence, lower case: "in 22 h", "in 3 days". RelativeTime starts a phrase with a capital. */
export function useIn() {
  const t = useT();
  return (date: string) => {
    const h = Math.max(1, Math.round((new Date(date).getTime() - Date.now()) / 36e5));
    if (h < 48) return t(`in ${h} h`, `خلال ${h} ساعة`);
    const d = Math.round(h / 24);
    return t(`in ${d} days`, d <= 10 ? `خلال ${d} أيام` : `خلال ${d} يومًا`);
  };
}
