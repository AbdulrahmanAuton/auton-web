import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar, Divider, StatusText, useToast, type DirectoryEntry, type StatusTone } from '@auton/ui';
import { forcedState } from '../../api/mock';
import { PEOPLE, person } from '../../api/fixtures/people';
import { GROUPS, TEAMS } from '../../api/fixtures/org';
import { useBi, useT, type Bi } from '../../lib/i18n';
import type { AgentType, ApprovalLevel, BuildAgent, CatalogTool, ChannelId, Issue, Library, Model, RunState, Section as SectionId, Skill, TriggerKind } from './types';

/** Shared pieces for the builder screens. Compositions of @auton/ui only. */

export const forced = (s: string) => forcedState() === s;
export const H = 3600e3;

export function useNames() {
  const bi = useBi();
  const t = useT();
  return {
    person: (id?: string | null) => (id ? (person(id) ? bi(person(id)!.name) : id) : t('Not set', 'غير محدد')),
    team: (id?: string) => { const tm = TEAMS.find((x) => x.id === id); return tm ? bi(tm.name) : (id ?? ''); },
    group: (id?: string) => { const g = GROUPS.find((x) => x.id === id); return g ? bi(g.name) : (id ?? ''); },
  };
}

/** Directory entries for PersonPicker: active people and groups. */
export function useDirectory(kind: 'person' | 'both' = 'person'): DirectoryEntry[] {
  const bi = useBi();
  const n = useNames();
  const people: DirectoryEntry[] = PEOPLE.map((p) => ({ id: p.id, type: 'person', name: bi(p.name), email: p.email, team: n.team(p.teamId), left: p.status === 'deprovisioned' }));
  if (kind === 'person') return people;
  return [...GROUPS.map((g) => ({ id: g.id, type: 'group' as const, name: bi(g.name), members: g.memberIds.length })), ...people];
}

/** Agent name with its Orb avatar (agents are never shown with a bot icon). */
export function AgentName({ a, size = 'sm', meta }: { a: Pick<BuildAgent, 'id' | 'name'>; size?: 'sm' | 'md'; meta?: ReactNode }) {
  const bi = useBi();
  const t = useT();
  return (
    <span className="inline-flex min-w-0 items-center gap-s2">
      <Avatar kind="agent" size={size} name={bi(a.name)} agentId={a.id} agentLabel={t('agent', 'وكيل')} decorative />
      <bdi dir="auto" className="truncate">{bi(a.name)}</bdi>
      {meta}
    </span>
  );
}

/** The builder assistant, shown with the Orb. */
export function Assistant({ busy }: { busy?: boolean }) {
  const t = useT();
  return <Avatar kind="agent" size="sm" busy={busy} name={t('Builder assistant', 'مساعد البناء')} agentId="builder_assistant" agentLabel={t('agent', 'وكيل')} decorative />;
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

/** A titled region: heading, optional end actions, hairline above. No box. */
export function Section({ title, id, actions, children, first, count, level = 2 }: { title: string; id?: string; actions?: ReactNode; children: ReactNode; first?: boolean; count?: number; level?: 2 | 3 }) {
  const Hd = level === 2 ? 'h2' : 'h3';
  return (
    <section aria-labelledby={id} className="flex flex-col gap-s4">
      {!first && <Divider />}
      <div className="flex flex-wrap items-center justify-between gap-s3">
        <Hd id={id} className={`m-0 ${level === 2 ? 'text-title-3' : 'text-label'} text-fg-primary`}>
          {title}{count != null && <span className="ms-s2 text-label font-normal text-fg-tertiary tabular-nums">{count}</span>}
        </Hd>
        {actions && <div className="flex flex-wrap items-center gap-s3">{actions}</div>}
      </div>
      <div className="flex flex-col gap-s5">{children}</div>
    </section>
  );
}

/** Label and value on one line, wrapping under 720px. */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-s1 py-s2 min-[720px]:grid-cols-[200px_1fr] min-[720px]:gap-s4">
      <span className="text-label text-fg-secondary">{label}</span>
      <div className="min-w-0 text-body-sm text-fg-primary">{children}</div>
    </div>
  );
}

export function Tone({ v }: { v: [string, StatusTone] }) {
  return <StatusText tone={v[1]}>{v[0]}</StatusText>;
}

export function useWords() {
  const t = useT();
  const type: Record<AgentType, { name: string; line: string; example: string }> = {
    assistant: { name: t('Assistant', 'مساعد'), line: t('Answers questions in a chat', 'يجيب عن الأسئلة في محادثة'), example: t('Example: contract questions for Legal', 'مثال: أسئلة العقود للشؤون القانونية') },
    task: { name: t('Task agent', 'وكيل مهام'), line: t('Does one job end to end', 'ينجز عملًا واحدًا من أوله لآخره'), example: t('Example: match invoices and prepare a payment batch', 'مثال: مطابقة الفواتير وتجهيز دفعة السداد') },
    workflow: { name: t('Workflow', 'سير عمل'), line: t('Fixed steps with branches and approvals', 'خطوات ثابتة مع مسارات واعتمادات'), example: t('Example: vendor onboarding with a Treasury approval', 'مثال: تسجيل مورد مع اعتماد الخزينة') },
  };
  const status: Record<BuildAgent['status'], [string, StatusTone]> = {
    draft: [t('Draft', 'مسودة'), 'neutral'], testing: [t('Testing', 'قيد الاختبار'), 'neutral'], published: [t('Live', 'يعمل'), 'success'],
    paused: [t('Paused', 'متوقف مؤقتًا'), 'warning'], archived: [t('Archived', 'مؤرشف'), 'neutral'],
  };
  const level: Record<ApprovalLevel, string> = { log: t('Log only', 'تسجيل فقط'), notify: t('Notify the owner', 'إشعار المالك'), approve: t('Ask a person to approve', 'طلب موافقة شخص') };
  const trigger: Record<TriggerKind, string> = {
    request: t('On request', 'عند الطلب'), schedule: t('Schedule', 'جدولة'), event: t('Event', 'حدث'), api: t('API call', 'استدعاء API'), agent: t('Another agent', 'وكيل آخر'), channel: t('Channel message', 'رسالة في قناة'),
  };
  const channel: Record<ChannelId, string> = { auton: 'Auton', teams: 'Microsoft Teams', slack: 'Slack', email: t('Email', 'البريد الإلكتروني'), api: 'API' };
  const run: Record<RunState, [string, StatusTone]> = {
    queued: [t('Queued', 'في الانتظار'), 'neutral'], running: [t('Running', 'قيد التشغيل'), 'neutral'], waiting: [t('Waiting', 'بانتظار'), 'warning'],
    paused: [t('Paused', 'متوقف مؤقتًا'), 'warning'], completed: [t('Completed', 'مكتمل'), 'success'], failed: [t('Failed', 'فشل'), 'danger'],
    timed_out: [t('Timed out', 'انتهت المهلة'), 'danger'], cancelled: [t('Cancelled', 'أُلغي'), 'neutral'], stopped: [t('Stopped by a limit', 'أوقفه حدّ'), 'warning'],
  };
  const risk = { low: t('Low', 'منخفضة'), medium: t('Medium', 'متوسطة'), high: t('High', 'عالية') };
  const effect = { read: t('Reads data', 'يقرأ البيانات'), change: t('Changes data', 'يغيّر البيانات') };
  const section: Record<SectionId, string> = {
    type: t('Type', 'النوع'), identity: t('Identity', 'الهوية'), behaviour: t('Behaviour', 'السلوك'), steps: t('Steps', 'الخطوات'), tools: t('Tools', 'الأدوات'),
    knowledge: t('Knowledge', 'المعرفة'), model: t('Model', 'النموذج'), memory: t('Memory', 'الذاكرة'), triggers: t('Triggers', 'المشغّلات'), guardrails: t('Guardrails', 'الضوابط'),
    test: t('Test', 'الاختبار'), publish: t('Publish', 'النشر'), versions: t('Versions', 'الإصدارات'), share: t('Sharing', 'المشاركة'), channels: t('Channels', 'القنوات'),
    monitor: t('Monitor', 'المتابعة'), lifecycle: t('Lifecycle', 'دورة الحياة'),
  };
  return { type, status, level, trigger, channel, run, risk, effect, section };
}

export type Catalog = { tools: CatalogTool[]; skills: Skill[]; libraries: Library[]; models: Model[] };

const tokensOf = (s: string) => Math.ceil(s.length / 3.6);
/** Instructions and fixed context against the model window (B4.10). */
export function contextUse(a: BuildAgent, cat: Catalog) {
  const m = cat.models.find((x) => x.id === (a.modelMode === 'per_step' ? Object.values(a.stepModels)[0] : 'm_sonnet')) ?? cat.models[0];
  const small = Object.values(a.stepModels).map((id) => cat.models.find((x) => x.id === id)!).filter(Boolean).sort((x, y) => x.contextK - y.contextK)[0] ?? m;
  const instr = tokensOf(a.instructions.en + a.role.en + a.goal.en + a.never.en) + 1800;
  const uploads = a.uploads.filter((u) => u.status === 'ready').reduce((s, u) => s + Math.round(u.sizeMb * 22000), 0);
  const tools = a.tools.length * 900;
  return { model: small, used: instr + uploads + tools, limit: small.contextK * 1000, parts: { instr, uploads, tools } };
}

/** Everything that needs the builder, by part (feeds the rail, the home list and the publish checks). */
export function issuesOf(a: BuildAgent, cat: Catalog, workflowIssues = 0): Issue[] {
  const out: Issue[] = [];
  const add = (section: Issue['section'], tone: Issue['tone'], en: string, ar: string, blocker = false) => out.push({ section, tone, text: { en, ar }, blocker });
  const pn = (id?: string | null) => person(id ?? '')?.name ?? { en: id ?? '', ar: id ?? '' };
  if (a.owner.state === 'pending') add('identity', 'warning', `Waiting on ${pn(a.owner.ownerId).en} to accept ownership`, `بانتظار قبول ${pn(a.owner.ownerId).ar} للملكية`, true);
  if (a.owner.state === 'declined') add('identity', 'danger', `${pn(a.owner.ownerId).en} declined ownership`, `رفض ${pn(a.owner.ownerId).ar} الملكية`, true);
  if (a.owner.state === 'expired') add('identity', 'danger', 'Owner did not answer in time', 'لم يرد المالك المقترح في الوقت المحدد', true);
  if (a.owner.state === 'left') add('identity', 'danger', `${pn(a.owner.ownerId).en} left. Propose another owner`, `غادر ${pn(a.owner.ownerId).ar}. اقترح مالكًا آخر`, true);
  if (!a.reviewerId || !a.deputyId) add('identity', 'danger', 'Name a reviewer and a deputy', 'حدّد مراجعًا ونائبًا', true);
  if (a.reviewerLeft) add('identity', 'warning', `Reviewer ${pn(a.reviewerId).en} lost access. Name another`, `فقد المراجع ${pn(a.reviewerId).ar} صلاحيته. حدّد غيره`);
  for (const u of a.tools) {
    const tool = cat.tools.find((x) => x.id === u.toolId);
    if (!tool) continue;
    if (tool.change) add('tools', 'danger', `${tool.name.en} was withdrawn. Replace it`, `سُحبت أداة ${tool.name.ar}. استبدلها`, true);
    if (!tool.inScope) add('tools', 'danger', `${tool.name.en} is outside your scope now`, `أداة ${tool.name.ar} خارج نطاقك الآن`, true);
    if (tool.connection !== 'ok') add('tools', 'warning', `${tool.system}: ${tool.connection === 'expired' ? 'credentials expired' : 'connection down'}`, `${tool.system}: ${tool.connection === 'expired' ? 'انتهت بيانات الاعتماد' : 'الاتصال متوقف'}`);
  }
  for (const s of a.skills) {
    const sk = cat.skills.find((x) => x.id === s.skillId);
    const latest = sk?.versions[sk.versions.length - 1];
    if (sk && latest && latest.v !== s.version) add('tools', 'warning', `${sk.name.en} ${latest.v} is available`, `يتوفر الإصدار ${latest.v} من ${sk.name.ar}`);
  }
  for (const id of a.libraries) {
    const l = cat.libraries.find((x) => x.id === id);
    if (!l) continue;
    if (l.state) add('knowledge', 'danger', `${l.name.en} was ${l.state === 'quarantined' ? 'quarantined' : 'removed'}. The agent stopped using it`, `${l.state === 'quarantined' ? 'عُزلت' : 'حُذفت'} مكتبة ${l.name.ar} وتوقف الوكيل عن استخدامها`, true);
    else if (l.sync === 'failed') add('knowledge', 'warning', `${l.name.en}: sync failed`, `${l.name.ar}: فشل التزامن`);
    else if (l.sync === 'stale') add('knowledge', 'warning', `${l.name.en} is behind its freshness target`, `${l.name.ar} متأخرة عن هدف الحداثة`);
  }
  for (const u of a.uploads) {
    if (u.status === 'failed') add('knowledge', 'warning', `${u.name} failed to process`, `تعذّرت معالجة ${u.name}`);
    else if (+new Date(u.expiresAt) - Date.now() < 7 * 24 * H) add('knowledge', 'warning', `${u.name} expires soon`, `ينتهي ${u.name} قريبًا`);
  }
  for (const mid of Object.values(a.stepModels)) {
    const m = cat.models.find((x) => x.id === mid);
    if (m?.retiresAt) add('model', 'warning', `${m.name} retires soon`, `يتقاعد ${m.name} قريبًا`);
  }
  if (a.inputs.some((i) => i.liveName && i.liveName !== i.name)) add('behaviour', 'warning', 'A renamed input breaks 2 callers', 'تغيير اسم مدخل يعطّل جهتين تستدعيان الوكيل');
  const c = contextUse(a, cat);
  if (c.used > c.limit * 0.9) add('behaviour', 'warning', 'Instructions and files exceed the model window', 'التعليمات والملفات تتجاوز سعة النموذج');
  const needsId = a.triggers.some((x) => x.on && (x.kind === 'schedule' || x.kind === 'event'));
  if (needsId && a.identity.state === 'none') add('triggers', 'danger', 'Schedules and events need a service identity', 'الجدولة والأحداث تحتاج هوية خدمة', true);
  if (a.identity.state === 'ending') add('triggers', 'warning', `Service identity ${a.identity.name} ends soon`, `تنتهي هوية الخدمة ${a.identity.name} قريبًا`);
  if (a.identity.state === 'ended') add('triggers', 'danger', 'Service identity ended. Triggers paused', 'انتهت هوية الخدمة وتوقفت المشغّلات', true);
  if (a.triggers.some((x) => x.silentSince)) add('triggers', 'warning', 'An event source stopped sending events', 'توقف مصدر أحداث عن الإرسال');
  if (a.guardrails.some((g) => g.raisedAt)) add('guardrails', 'warning', 'Admin raised a minimum', 'رفع المسؤول حدًا أدنى');
  if (a.memory.policyNote) add('memory', 'warning', 'Memory policy shortens retention', 'سياسة الذاكرة تقصّر مدة الاحتفاظ');
  if (workflowIssues) add('steps', 'danger', `${workflowIssues} step issues`, `${workflowIssues} مشكلات في الخطوات`, true);
  if (!a.evalRun) add('test', 'danger', 'No eval run yet', 'لم تُشغَّل الاختبارات بعد', true);
  else if (a.evalRun.state === 'stopped') add('test', 'danger', `Eval run stopped with ${a.evalRun.total - a.evalRun.done} cases left`, `توقف تشغيل الاختبارات وبقيت ${a.evalRun.total - a.evalRun.done} حالة`, true);
  else if (a.evalRun.outOfDate) add('test', 'danger', 'Eval results out of date', 'نتائج الاختبار قديمة', true);
  else if (a.evalRun.passRate < a.evalMin) add('test', 'danger', `Pass rate ${a.evalRun.passRate}% is under ${a.evalMin}%`, `نسبة النجاح ${a.evalRun.passRate}% أقل من ${a.evalMin}%`, true);
  return out;
}

/** Runs a mutation, refreshes builder data, and confirms with a Toast (danger toast when it fails, nothing changed). */
export function useAct() {
  const qc = useQueryClient();
  const toast = useToast();
  const t = useT();
  return async function act<R>(fn: () => Promise<R>, ok: string | ((r: R) => string) | null, opts: { undo?: () => Promise<unknown> } = {}): Promise<R | undefined> {
    try {
      const r = await fn();
      await qc.invalidateQueries({ queryKey: ['build'] });
      if (ok) toast.show({ tone: 'success', message: typeof ok === 'function' ? ok(r) : ok, undo: opts.undo ? { onUndo: async () => { await opts.undo!(); await qc.invalidateQueries({ queryKey: ['build'] }); } } : undefined });
      return r;
    } catch (e) {
      toast.show({ tone: 'danger', message: t("Couldn't save. Nothing changed. Try again.", 'تعذّر الحفظ ولم يتغير شيء. أعد المحاولة.') });
      throw e;
    }
  };
}

export const casesAr = (n: number) => (n === 1 ? 'حالة واحدة' : n === 2 ? 'حالتان' : n >= 3 && n <= 10 ? `${n} حالات` : `${n} حالة`);
export const issuesAr = (n: number) => (n === 1 ? 'مشكلة واحدة' : n === 2 ? 'مشكلتان' : n >= 3 && n <= 10 ? `${n} مشكلات` : `${n} مشكلة`);
export const peopleAr = (n: number) => (n === 1 ? 'شخص واحد' : n === 2 ? 'شخصان' : n >= 3 && n <= 10 ? `${n} أشخاص` : `${n} شخصًا`);
export const pl = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`;

export const biText = (b: Bi, lang: 'en' | 'ar') => b[lang];
