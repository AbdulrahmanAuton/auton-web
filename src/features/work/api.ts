import { ApiError, forcedState, mock, mutate, newId } from '../../api/mock';
import type { Id } from '../../api/types';
import { agent } from '../../api/fixtures/agents';
import type { Bi } from '../../lib/i18n';
import { ASK_AGENTS, BRIEF, COVERS, DECISIONS, HISTORY, NOTICES, OWNED, PASSED, PREFS, RUNS, defaultPrefs } from './fixtures';
import type { Channel, Cover, Decision, HistoryRec, OwnedAgent, Prefs, WorkRun } from './types';

/** Work area API. Every function resolves fixtures through mock() today; shapes follow the backend contract. */
const nowIso = () => new Date().toISOString();

/* Decisions (M2, M3, S4) */

/** Same action for the same run shows once (M2.8). */
const dedupe = (list: Decision[]) => {
  const seen = new Set<string>();
  return list.filter((d) => { const k = `${d.runId}:${d.actionKey}`; if (seen.has(k)) return false; seen.add(k); return true; });
};

export type InboxData = { items: Decision[]; digest: Decision[]; failedSources: { id: string; name: Bi; lastUpdated: string }[]; stale: boolean; loadedAt: string };

export const listInbox = (personId: Id) => mock<InboxData>(() => {
  const mine = dedupe(DECISIONS.filter((d) => d.approverId === personId));
  const st = forcedState();
  return {
    items: mine.filter((d) => !d.digest),
    digest: mine.filter((d) => d.digest),
    failedSources: st === 'partial' ? [{ id: 'src_zatca', name: { en: 'ZATCA e-invoice check (vendor agent)', ar: 'فحص الفوترة الإلكترونية (وكيل مورد)' }, lastUpdated: new Date(Date.now() - 52 * 60e3).toISOString() }] : [],
    stale: st === 'stale',
    loadedAt: new Date(Date.now() - (st === 'stale' ? 4 * 60e3 : 0)).toISOString(),
  };
}, { empty: { items: [], digest: [], failedSources: [], stale: false, loadedAt: nowIso() } });

/** Waiting count for the nav (M2.1). */
export const countWaiting = (personId: Id) => mock(() => dedupe(DECISIONS.filter((d) => d.approverId === personId && !d.digest && (d.status === 'waiting' || d.status === 'stale' || d.status === 'escalated'))).length, { ms: 80, empty: 0 });

export const getDecision = (id: Id) => mock(() => {
  const d = DECISIONS.find((x) => x.id === id);
  if (!d) throw new ApiError('not_found');
  return d;
});

const find = (id: Id) => {
  const d = DECISIONS.find((x) => x.id === id);
  if (!d) throw new ApiError('not_found');
  return d;
};

export type DecideResult = { applied: boolean; decision: Decision; message?: Bi };
export type DecideInput = { action: 'approve' | 'edit' | 'decline' | 'ask' | 'takeover'; reason?: string; note?: string; edits?: Record<string, string | number> };

/** Idempotent (M3.12): a second submit returns the current state without applying again. Rechecks state before running (M3.11, S3.6). */
export const decide = (id: Id, input: DecideInput, actorId: Id) => mutate<DecideResult>(() => {
  const d = find(id);
  if (d.status === 'decided' || d.status === 'withdrawn' || d.status === 'expired') {
    return { applied: false, decision: d, message: { en: 'Not applied: this was already decided.', ar: 'لم يُطبَّق: سبق البت فيه.' } };
  }
  if (d.onSubmit === 'conflict' && input.action !== 'ask') {
    d.status = 'decided'; d.decidedBy = 'p_hind'; d.decidedAt = new Date(Date.now() - 2 * 60e3).toISOString(); d.decidedVia = 'slack';
    d.stateText = { en: 'Declined by Hind in Slack', ar: 'رفضته هند عبر Slack' };
    return { applied: false, decision: d, message: { en: 'Not applied: Hind declined this in Slack 2 minutes ago.', ar: 'لم يُطبَّق: رفضته هند عبر Slack قبل دقيقتين.' } };
  }
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });
  d.unread = false;
  if (input.action === 'ask') {
    d.status = 'asked';
    d.stateText = { en: `Waiting for the agent: you asked at ${time}`, ar: `بانتظار الوكيل: أرسلت سؤالك الساعة ${time}` };
    return { applied: true, decision: d };
  }
  d.decidedBy = actorId; d.decidedAt = nowIso(); d.decidedVia = 'auton'; d.status = 'decided';
  const second = d.policy.steps?.some((s) => s.state === 'waiting');
  if (input.action === 'approve' || input.action === 'edit') {
    d.stateText = input.action === 'edit'
      ? { en: `Edited and approved by you at ${time}`, ar: `عدّلته واعتمدته الساعة ${time}` }
      : second
        ? { en: `Approved by you at ${time}. Waiting for the second approver.`, ar: `اعتمدته الساعة ${time}، وبانتظار المعتمد الثاني.` }
        : { en: `Approved by you at ${time}`, ar: `اعتمدته الساعة ${time}` };
    if (input.edits?.amount != null) d.impact = Number(input.edits.amount);
  } else if (input.action === 'decline') {
    d.stateText = { en: `Declined by you: ${input.reason ?? ''}`, ar: `رفضته: ${input.reason ?? ''}` };
  } else {
    d.stateText = { en: 'Taken over by you. The agent stopped on this item.', ar: 'توليت المهمة، وتوقف الوكيل عن العمل عليها.' };
  }
  return { applied: true, decision: d };
});

export const undoDecision = (id: Id) => mutate(() => {
  const d = find(id);
  d.status = 'waiting'; d.stateText = undefined; d.decidedBy = undefined; d.decidedAt = undefined;
  return d;
});

/** Refresh a stale packet (M3.13): the agent rebuilds it with current data. */
export const refreshPacket = (id: Id) => mutate(() => {
  const d = find(id);
  d.status = 'waiting'; d.stateText = undefined;
  d.evidence = d.evidence.map((e) => ({ ...e, stale: false, syncedAt: nowIso() }));
  d.changes = [{ en: 'Links 39 invoices to PO-8812 and releases them for payment. 2 invoices were credited at 10:02 and left out.', ar: 'يربط 39 فاتورة بأمر الشراء PO-8812 ويحررها للسداد. قُيّد إشعار دائن على فاتورتين الساعة 10:02 فاستُبعدتا.' }];
  return d;
}, 900);

/** Bulk decide low-risk items of one agent and action (M2.9): each recorded separately. */
export const decideMany = (ids: Id[], action: 'approve' | 'decline', actorId: Id, reason?: string) =>
  Promise.all(ids.map((id) => decide(id, { action, reason }, actorId)));

/** Pass one item to a colleague allowed to decide it (M4.2). */
export const passItem = (id: Id, toId: Id, note: string) => mutate(() => {
  const d = find(id);
  PASSED.unshift({ id: newId('ps'), decisionId: id, title: d.title, toId, at: nowIso(), state: 'with', note: note ? { en: note, ar: note } : undefined });
  d.approverId = toId;
  return d;
});

/** Simulated live arrival (M2.7). */
export const liveArrive = (personId: Id) => {
  if (DECISIONS.some((d) => d.id === 'd_live1')) return null;
  const base = DECISIONS.find((d) => d.id === 'd_cn981')!;
  const d: Decision = {
    ...structuredClone(base), id: 'd_live1', approverId: personId, runId: 'run_live1', unread: true, receivedAt: nowIso(),
    title: { en: 'Post credit note CN-0990 to Al Noor Trading', ar: 'ترحيل إشعار دائن CN-0990 لمؤسسة النور التجارية' }, impact: 415,
  };
  DECISIONS.unshift(d);
  return d;
};

/* Runs (M6, S9, S14) */
export const listRuns = (personId: Id) => mock(() => RUNS.filter((r) => r.startedBy === personId || (personId === 'p_sara' && r.agentId === 'a_p2p')), { empty: [] });
export const getRun = (id: Id) => mock(() => {
  const r = RUNS.find((x) => x.id === id);
  if (!r) throw new ApiError('not_found');
  return { run: r, retry: RUNS.find((x) => x.retryOf === id), original: RUNS.find((x) => x.id === r.retryOf) };
});
export const stopRun = (id: Id) => mutate(() => {
  const r = RUNS.find((x) => x.id === id)!;
  r.state = 'cancelled'; r.endedAt = nowIso(); r.stateText = { en: 'Stopped by you', ar: 'أوقفته أنت' };
  r.steps = r.steps.map((s) => (s.state === 'current' || s.state === 'next' || s.state === 'waiting' ? { ...s, state: 'skipped' } : s));
  r.actions = r.actions ?? [
    { id: 'a1', text: { en: 'Read 128 invoices from SAP', ar: 'قرأ 128 فاتورة من SAP' }, state: 'done' },
    { id: 'a2', text: { en: 'Saved 3 exception notes in SAP', ar: 'حفظ 3 ملاحظات استثناء في SAP' }, state: 'done', undoable: true },
  ];
  r.withdrawnDecisions = r.decisionId ? 1 : 0;
  return r;
});
export const retryRun = (id: Id) => mutate(() => {
  const r = RUNS.find((x) => x.id === id)!;
  const n: WorkRun = { ...structuredClone(r), id: newId('r'), retryOf: id, state: 'queued', stateText: undefined, startedAt: nowIso(), endedAt: undefined, cost: 0, failure: undefined, partial: undefined, trigger: { en: 'Retry started by you', ar: 'إعادة محاولة بدأتها أنت' }, steps: r.steps.map((s) => ({ ...s, state: 'next', statusText: undefined })) };
  RUNS.unshift(n);
  return n;
});
export const undoRunAction = (runId: Id, actionId: string) => mutate(() => {
  const r = RUNS.find((x) => x.id === runId)!;
  r.actions = r.actions?.map((a) => (a.id === actionId ? { ...a, state: 'undone', undoable: false } : a));
  return r;
});
export const keepPartial = (runId: Id) => mutate(() => runId);
export const connectRun = (runId: Id) => mutate(() => {
  const r = RUNS.find((x) => x.id === runId)!;
  r.state = 'running'; r.waitingOn = undefined; r.activity = 'writing';
  r.current = { en: 'Posting 12 journal entries', ar: 'ترحيل 12 قيدًا' };
  r.steps = r.steps.map((s) => (s.state === 'waiting' ? { ...s, state: 'current', statusText: undefined } : s));
  return r;
}, 900);

/* Ask an agent (M5, S8) */
export const listAskAgents = () => mock(() => ASK_AGENTS, { empty: [] });
export const getAskAgent = (agentId: Id) => mock(() => {
  const a = ASK_AGENTS.find((x) => x.agentId === agentId);
  if (!a) throw new ApiError('not_found');
  if (a.access === 'not-shared') throw new ApiError('denied');
  return a;
});
/** Agent restates the request as a brief (M5.2). */
export const buildBrief = (_agentId: Id, _text: string) => mutate(() => structuredClone(BRIEF), 1200);
export const startRun = (agentId: Id, personId: Id, title: string) => mutate(() => {
  const n: WorkRun = {
    id: newId('r'), agentId, startedBy: personId, title: { en: title, ar: title }, state: 'running', startedAt: nowIso(), cost: 0.1, budget: 9, version: '3.2',
    trigger: { en: 'Started by you from Ask', ar: 'بدأته من صفحة اطلب' }, activity: 'reading',
    current: BRIEF.plan[0].title, next: BRIEF.plan[1].title,
    steps: BRIEF.plan.map((p, i) => ({ id: p.id, name: p.title, state: i === 0 ? 'current' : 'next' })),
  };
  RUNS.unshift(n);
  return n;
});

/* Notifications (M9, S6) */
export const listNotices = (personId: Id) => mock(() => NOTICES.filter((n) => n.personId === personId), { empty: [] });
export const markAllRead = (personId: Id) => mutate(() => { NOTICES.forEach((n) => { if (n.personId === personId) n.unread = false; }); return true; });
export const getPrefs = (personId: Id) => mock(() => (PREFS[personId] ??= defaultPrefs(personId)));
export const savePrefs = (personId: Id, p: Prefs) => mutate(() => { PREFS[personId] = p; return p; }, 350);
export const deliveryIssues = (personId: Id) => mock(() => (personId === 'p_faisal' ? [{ channel: 'teams' as Channel, count: 2, fallback: 'email' as Channel }] : []), { empty: [] });

/* Cover and passing (M4) */
export const getCover = (personId: Id) => mock(() => ({
  mine: COVERS.filter((c) => c.ownerId === personId && c.state !== 'ended'),
  covering: COVERS.filter((c) => c.deputyId === personId && c.state === 'active'),
  passed: PASSED.filter(() => personId === 'p_faisal'),
}), { empty: { mine: [], covering: [], passed: [] } });
export const saveCover = (c: Omit<Cover, 'id' | 'state'> & { id?: Id }) => mutate(() => {
  const exist = c.id ? COVERS.find((x) => x.id === c.id) : undefined;
  const state: Cover['state'] = new Date(c.from).getTime() <= Date.now() ? 'active' : 'scheduled';
  if (exist) { Object.assign(exist, c, { state }); return exist; }
  const n: Cover = { ...c, id: newId('cv'), state };
  COVERS.unshift(n);
  return n;
});
export const endCover = (id: Id) => mutate(() => { const c = COVERS.find((x) => x.id === id)!; c.state = 'ended'; c.to = nowIso(); return c; });
export const takeBack = (passedId: Id, personId: Id) => mutate(() => {
  const p = PASSED.find((x) => x.id === passedId)!;
  const i = PASSED.indexOf(p);
  PASSED.splice(i, 1);
  const d = DECISIONS.find((x) => x.id === p.decisionId);
  if (d) d.approverId = personId;
  return p;
});

/* Owned agents (M7) */
export const listOwned = (personId: Id) => mock(() => OWNED.filter((o) => agent(o.agentId)?.ownerId === personId), { empty: [] });
export const getOwned = (agentId: Id) => mock(() => {
  const o = OWNED.find((x) => x.agentId === agentId);
  if (!o) throw new ApiError('denied');
  return { owned: o, runs: RUNS.filter((r) => r.agentId === agentId), decisions: DECISIONS.filter((d) => d.agentId === agentId && !d.digest).slice(0, 5) };
});
const own = (agentId: Id) => OWNED.find((x) => x.agentId === agentId)!;
export const setPeople = (agentId: Id, reviewerId?: Id, deputyId?: Id) => mutate(() => { const o = own(agentId); o.reviewerId = reviewerId; o.deputyId = deputyId; o.staffAlert = undefined; return o; });
export const setActionMode = (agentId: Id, actionId: string, mode: OwnedAgent['actions'][number]['mode']) => mutate(() => {
  const o = own(agentId);
  o.actions = o.actions.map((a) => (a.id === actionId ? { ...a, mode } : a));
  return o;
}, 300);
export const pauseAgent = (agentId: Id) => mutate(() => { const o = own(agentId); o.status = 'paused'; o.pausedAt = nowIso(); return o; });
export const resumeAgent = (agentId: Id) => mutate(() => {
  const o = own(agentId);
  if (o.status === 'stopped-by-admin') throw new ApiError('denied', 'Stopped by an admin');
  o.status = 'active'; o.pausedAt = undefined; return o;
});
export const handOver = (agentId: Id, toId: Id) => mutate(() => {
  const o = own(agentId);
  o.handover = { toId, sentAt: nowIso(), expiresAt: new Date(Date.now() + 7 * 86400e3).toISOString(), state: 'pending' };
  return o;
});
export const cancelHandover = (agentId: Id) => mutate(() => { const o = own(agentId); o.handover = undefined; return o; });
export const markChangeReviewed = (agentId: Id, changeId: string) => mutate(() => {
  const o = own(agentId);
  o.changes = o.changes.map((c) => (c.id === changeId ? { ...c, reviewed: true } : c));
  return o;
}, 250);

/* History (M8) */
export const listHistory = (personId: Id) => mock(() => HISTORY.filter((h) => h.decidedBy === personId || h.onBehalfOf === personId || (personId === 'p_sara' && ['a_invoice', 'a_p2p'].includes(h.agentId))), { empty: [] });
export const getHistory = (id: Id) => mock(() => {
  const h = HISTORY.find((x) => x.id === id);
  if (!h) throw new ApiError('not_found');
  return h;
});
/** Export with only what the person may open now (M8.4); large packs build in the background (M8.5); recorded (M8.7). */
export const exportPack = (h: HistoryRec, personId: Id) => mutate(() => {
  const included = h.evidence.filter((e) => e.state === 'available').length;
  const left = h.evidence.length - included;
  h.ledger.push({ id: newId('l'), at: nowIso(), actor: { id: personId, kind: 'person' }, sentence: { en: `Exported the decision pack: ${included} sources, ${left} left out.`, ar: `صدّر حزمة القرار: ${included} مصادر، واستُبعد ${left}.` } });
  return { included, left, large: !!h.large, expiresAt: new Date(Date.now() + 72 * 3600e3).toISOString() };
}, 800);
