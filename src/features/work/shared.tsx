import { useCallback, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { BreadcrumbItem, DirectoryEntry, InboxItem, Packet, StatusTone } from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { agent } from '../../api/fixtures/agents';
import { person, PEOPLE } from '../../api/fixtures/people';
import { TEAMS } from '../../api/fixtures/org';
import { useBi, useT, type Bi } from '../../lib/i18n';
import type { Decision, RunState, WorkRun } from './types';

/** Page frame: Shell plus click delegation so in-app anchors navigate without a reload. */
export function Page({ title, breadcrumbs, children, width, barEnd }: { title: string; breadcrumbs?: BreadcrumbItem[]; children: ReactNode; width?: 'reading' | 'wide' | 'full'; barEnd?: ReactNode }) {
  const nav = useNavigate();
  const onClick = useCallback((e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement).closest('a');
    const href = a?.getAttribute('href');
    if (!a || !href || !href.startsWith('/') || a.target === '_blank') return;
    e.preventDefault();
    nav(href);
  }, [nav]);
  return (
    <Shell title={title} breadcrumbs={breadcrumbs} width={width} barEnd={barEnd}>
      <div onClick={onClick} className="flex flex-col">{children}</div>
    </Shell>
  );
}

const mq = (q: string) => (cb: () => void) => { const m = window.matchMedia(q); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
/** Wide screens (1100px and up) show list and detail side by side. */
export function useWide() {
  return useSyncExternalStore(mq('(min-width: 1100px)'), () => window.matchMedia('(min-width: 1100px)').matches, () => true);
}

export function useRefresh() {
  const qc = useQueryClient();
  return useCallback((...keys: string[]) => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k] }))), [qc]);
}

export function useMe() {
  const { user } = useSession();
  return user?.id ?? 'p_faisal';
}

/** Names for people and agents in the current language. */
export function useNames() {
  const bi = useBi();
  const t = useT();
  const p = useCallback((id?: string) => { const x = person(id); return x ? bi(x.name) : t('Not set', 'غير محدد'); }, [bi, t]);
  const first = useCallback((id?: string) => p(id).split(' ')[0], [p]);
  const a = useCallback((id?: string) => { const x = agent(id); return x ? bi(x.name) : t('Unknown agent', 'وكيل غير معروف'); }, [bi, t]);
  return { person: p, first, agent: a };
}

/** Directory entries for PersonPicker. */
export function useDirectory(): DirectoryEntry[] {
  const bi = useBi();
  return PEOPLE.filter((p) => p.status === 'active' || p.status === 'deprovisioned').map((p) => ({
    id: p.id, type: 'person', name: bi(p.name), email: p.email, team: bi(TEAMS.find((t) => t.id === p.teamId)?.name ?? ''),
  }));
}

export const riskTone = (r: 'low' | 'medium' | 'high'): StatusTone => (r === 'high' ? 'danger' : r === 'medium' ? 'warning' : 'neutral');

export function useRiskWord() {
  const t = useT();
  return (r: 'low' | 'medium' | 'high') => (r === 'high' ? t('High risk', 'مخاطر عالية') : r === 'medium' ? t('Medium risk', 'مخاطر متوسطة') : t('Low risk', 'مخاطر منخفضة'));
}

/** Inbox rows from decisions. */
export function useToInbox() {
  const bi = useBi();
  const n = useNames();
  return (d: Decision): InboxItem => ({
    id: d.id,
    title: bi(d.title),
    summary: d.summary ? bi(d.summary) : undefined,
    agent: { name: n.agent(d.agentId), owner: n.person(agent(d.agentId)?.ownerId) },
    risk: d.risk,
    dueAt: d.dueAt,
    receivedAt: d.receivedAt,
    unread: d.unread,
    impact: d.impact != null ? { amount: d.impact } : undefined,
    cost: d.cost,
    deputyFor: d.deputyFor ? n.person(d.deputyFor) : undefined,
    state: d.status === 'decided' || d.status === 'withdrawn' || d.status === 'expired' || d.status === 'held' || d.status === 'escalated' ? d.status
      : d.status === 'failed' ? 'decided' : 'waiting',
    stateText: d.stateText ? bi(d.stateText) : undefined,
    bulk: d.risk === 'low',
  });
}

/** Packet for DecisionPacket. Extra lines (impact, policy) are composed by the caller. */
export function useToPacket() {
  const bi = useBi();
  const n = useNames();
  return (d: Decision, extraChanges: ReactNode[] = []): Packet => ({
    id: d.id,
    title: bi(d.title),
    agent: { name: n.agent(d.agentId), owner: n.person(agent(d.agentId)?.ownerId) },
    risk: d.risk,
    dueAt: d.dueAt,
    changes: [...d.changes.map(bi), ...extraChanges],
    diff: d.diff ? { title: bi(d.diff.title), before: d.diff.before, after: d.diff.after, fields: d.diff.fields.map((f) => ({ key: f.key, label: bi(f.label) })) } : undefined,
    why: bi(d.why),
    evidence: d.evidence.map((e) => ({
      id: e.id, source: bi(e.source), passage: e.passage ? bi(e.passage) : undefined, syncedAt: e.syncedAt, stale: e.stale, status: e.status ?? 'ok',
      href: e.status && e.status !== 'ok' ? undefined : `/inbox/${d.id}?source=${e.id}`,
    })),
    uncertainty: [`${bi(confidenceWord(d.confidence.level))}. ${bi(d.confidence.basis)}`, ...d.uncertainty.map(bi), ...(d.verifier ? [bi(d.verifier.text)] : [])],
    runAs: { name: n.person(d.runAsId) },
    model: bi(d.model),
    cost: d.cost,
    runId: d.runId,
    undo: { available: d.undo.available, text: bi(d.undo.text), window: d.undo.window ? bi(d.undo.window) : undefined },
  });
}

export const confidenceWord = (l: 'high' | 'medium' | 'low'): Bi =>
  l === 'high' ? { en: 'Confidence high', ar: 'ثقة عالية' } : l === 'medium' ? { en: 'Confidence medium', ar: 'ثقة متوسطة' } : { en: 'Confidence low', ar: 'ثقة منخفضة' };

export const channelName = (c: string): Bi =>
  c === 'teams' ? { en: 'Teams', ar: 'Teams' } : c === 'slack' ? { en: 'Slack', ar: 'Slack' } : c === 'email' ? { en: 'Email', ar: 'البريد' } : { en: 'Auton', ar: 'Auton' };

/** Run state words and tone (S14.4: exactly one state). */
export function useRunState() {
  const t = useT();
  const bi = useBi();
  return (r: WorkRun): { label: string; tone: StatusTone; pulse?: boolean } => {
    const words: Record<RunState, [string, string, StatusTone]> = {
      queued: ['Queued', 'في الانتظار', 'neutral'], running: ['Running', 'قيد التشغيل', 'neutral'], 'waiting-approval': ['Waiting for approval', 'بانتظار الاعتماد', 'warning'],
      'waiting-connector': ['Waiting for a connection', 'بانتظار اتصال', 'warning'], paused: ['Paused', 'متوقف مؤقتًا', 'warning'], failed: ['Failed', 'فشل', 'danger'],
      'timed-out': ['Timed out', 'انتهت المهلة', 'danger'], cancelled: ['Stopped', 'أُوقف', 'muted'], completed: ['Completed', 'اكتمل', 'success'], 'limit-reached': ['Stopped at its limit', 'توقف عند حده', 'danger'],
    };
    const [en, ar, tone] = words[r.state];
    return { label: r.stateText ? bi(r.stateText) : t(en, ar), tone, pulse: r.state === 'running' };
  };
}

export const isActive = (r: WorkRun) => ['queued', 'running', 'waiting-approval', 'waiting-connector', 'paused'].includes(r.state);
