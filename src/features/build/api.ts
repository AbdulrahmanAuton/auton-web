import { ApiError, mock, mutate, newId } from '../../api/mock';
import { BLUEPRINTS, BUILD, LIBRARIES, MODELS, SKILLS, TOOLS } from './fixtures';
import type { AgentType, Approval, Brief, BuildAgent, ChannelId, EvalCase, Reach, Share } from './types';

/** Builder data (B1 to B17, S13, S14). Every function resolves fixtures through mock() today and the API later. */

export function meId() {
  try { return JSON.parse(localStorage.getItem('auton-session') || '{}').personId || 'p_lama'; } catch { return 'p_lama'; }
}
const now = () => new Date().toISOString();
const find = (id: string) => {
  const a = BUILD.find((x) => x.id === id);
  if (!a) throw new ApiError('not_found');
  return a;
};
const q = (k: string) => new URLSearchParams(window.location.search).get(k);
const bump = (v: string) => { const [m, n] = v.split('.').map(Number); return `${m}.${(n ?? 0) + 1}`; };

// ---------- home ----------
export const listMine = () => mock(() => {
  const me = meId();
  return BUILD.filter((a) => a.builderId === me || a.editors.includes(me) || a.owner.ownerId === me);
}, { empty: [] });
export const listBlueprints = () => mock(() => BLUEPRINTS, { empty: [] });
export const getCatalog = () => mock(() => ({ tools: TOOLS, skills: SKILLS, libraries: LIBRARIES, models: MODELS }));

// ---------- the agent ----------
export const getAgent = (id: string) => mock(() => {
  const a = find(id);
  return { agent: a, tools: TOOLS, skills: SKILLS, libraries: LIBRARIES, models: MODELS };
});

/** S13.1 autosave, including drafts with errors; never touches the live version. S13.6 refuses saves from an older base. */
export const saveDraft = (id: string, patch: Partial<BuildAgent>) => mutate(() => {
  const a = find(id);
  if (q('access') === 'lost') throw new ApiError('denied', 'You can no longer edit this agent. Your last change was not saved.');
  if (a.remote) throw new ApiError('conflict');
  Object.assign(a, patch, { savedAt: now(), editedBy: meId() });
  if (a.liveVersion) a.unpublished = true;
  if (a.evalRun && !a.evalRun.outOfDate && ('instructions' in patch || 'tools' in patch || 'libraries' in patch || 'stepModels' in patch)) {
    a.evalRun.outOfDate = { en: 'The draft changed after this run', ar: 'تغيّرت المسودة بعد هذا التشغيل' };
  }
  if (a.approval?.state === 'pending') a.approval.state = 'out_of_date';
  return a;
}, 350);

export const resolveConflict = (id: string, keep: 'mine' | 'theirs', mine: string) => mutate(() => {
  const a = find(id);
  const r = a.remote!;
  a.instructions = { ...a.instructions, en: keep === 'theirs' ? r.theirs : mine };
  a.remote = undefined;
  a.savedAt = now();
  return a;
});

// ---------- start (B1) ----------
export const draftBrief = (text: string) => mutate<Brief>(() => {
  if (q('fail') === 'brief') throw new ApiError('error', 'Drafting stopped: the model timed out. Your description is kept.');
  void text;
  return {
    objective: { en: 'Check supplier contracts against the legal playbook before signing', ar: 'مراجعة عقود الموردين مقابل دليل الشؤون القانونية قبل التوقيع' },
    output: { en: 'A table of clauses that differ, each with the playbook rule and a suggested wording', ar: 'جدول بالبنود المختلفة، لكل بند قاعدة الدليل وصياغة مقترحة' },
    tools: { en: 'Read documents (SharePoint), Legal playbook, Supplier contracts', ar: 'قراءة المستندات (SharePoint)، دليل الشؤون القانونية، عقود الموردين' },
    limits: { en: 'Never sends anything to the supplier. Never edits the contract.', ar: 'لا يرسل شيئًا إلى المورد، ولا يعدّل العقد.' },
    owner: meId(), budget: null, deputy: null,
    done: { en: 'Every differing clause quoted with its playbook rule', ar: 'اقتباس كل بند مختلف مع قاعدة الدليل الخاصة به' },
  };
}, 900);

export const createDraft = (o: { name: { en: string; ar: string }; type: AgentType; way: 'describe' | 'blueprint' | 'blank' | 'duplicate'; from?: string; brief?: Brief }) => mutate(() => {
  const src = o.from ? BUILD.find((x) => x.id === o.from) : undefined;
  const me = meId();
  const base = src ?? BUILD[0];
  const id = newId('a');
  const a: BuildAgent = {
    ...structuredClone(base), id, name: o.name, type: o.type, builderId: me, editors: [], owner: { ownerId: me, state: 'accepted' },
    description: o.brief?.objective ?? (src ? src.description : { en: '', ar: '' }),
    status: 'draft', liveVersion: null, draftVersion: '0.1', unpublished: false, savedAt: now(), editedBy: me,
    // B1.6: a copy carries no sharing, channels, triggers or memory.
    shares: [], channels: base.channels.map((c) => ({ ...c, on: false, version: undefined, rollout: undefined })),
    triggers: [{ id: 'tr_req', kind: 'request', on: true }], memory: { ...base.memory, on: false, policyNote: undefined }, memoryEntries: [],
    identity: { state: 'none' }, approval: null, approvalHistory: [], versions: [], reviews: [], runs: [], feedback: [], proposals: [], usage: [],
    evalRun: null, dryRuns: [], userProposals: [], dependants: [], remote: undefined, reach: 'me',
    // B1.11: items outside the builder's scope are left out until granted.
    tools: src ? src.tools.filter((t) => TOOLS.find((x) => x.id === t.toolId)?.inScope) : [],
    libraries: src ? src.libraries.filter((l) => LIBRARIES.find((x) => x.id === l)?.inScope && !LIBRARIES.find((x) => x.id === l)?.state) : [],
    workflow: o.type === 'workflow' ? 'vendor' : null,
  };
  if (o.way === 'blank') Object.assign(a, { instructions: { en: '', ar: '' }, role: { en: '', ar: '' }, goal: { en: '', ar: '' }, tools: [], libraries: [], cases: [], tasks: [], uploads: [], skills: [] });
  BUILD.unshift(a);
  return a;
}, 600);

// ---------- parts ----------
export const requestItem = (kind: 'tool' | 'library' | 'model' | 'identity', itemId: string, reason: string) => mutate(() => {
  void reason;
  if (kind === 'tool') { const t = TOOLS.find((x) => x.id === itemId); if (t) t.requestedAt = now(); }
  return { kind, itemId };
});
export const requestIdentity = (id: string) => mutate(() => { const a = find(id); a.identity = { state: 'requested', requestedAt: now(), approverId: 'p_noura', name: `svc-${a.id.slice(2)}` }; return a; });
export const proposeOwner = (id: string, personId: string) => mutate(() => {
  const a = find(id);
  a.owner = personId === meId() ? { ownerId: personId, state: 'accepted' } : { ownerId: personId, state: 'pending', proposedAt: now() };
  return a;
});
export const changeSkill = (id: string, skillId: string, version: string) => mutate(() => {
  const a = find(id); a.skills = a.skills.map((s) => (s.skillId === skillId ? { ...s, version } : s)); a.unpublished = !!a.liveVersion; return a;
});
export const decideUserProposal = (id: string, pid: string, accept: boolean) => mutate(() => {
  const a = find(id); const p = a.userProposals.find((x) => x.id === pid)!; p.state = accept ? 'accepted' : 'declined'; return a;
});
export const editMemory = (id: string, mid: string, text: string | null) => mutate(() => {
  const a = find(id);
  if (text === null) a.memoryEntries = a.memoryEntries.filter((m) => m.id !== mid);
  else a.memoryEntries = a.memoryEntries.map((m) => (m.id === mid ? { ...m, text: { en: text, ar: text } } : m));
  return a;
});

// ---------- test (B11) ----------
export const runEvals = (id: string, only?: 'unfinished') => mutate(() => {
  const a = find(id);
  const total = a.cases.length > 20 ? a.cases.length : 120;
  a.evalRun = { at: now(), passRate: 0, done: only ? a.evalRun?.done ?? 0 : 0, total, failed: only ? a.evalRun?.failed ?? 0 : 0, cost: 0, state: 'running' };
  return a;
}, 500);
export const finishEvals = (id: string) => mutate(() => {
  const a = find(id);
  a.evalRun = { at: now(), passRate: 91, done: a.evalRun?.total ?? 120, total: a.evalRun?.total ?? 120, failed: 11, cost: 41.2, state: 'done' };
  a.cases = a.cases.map((c) => (c.id === 'ec4' ? { ...c, result: 'pass' } : c));
  return a;
}, 200);
export const generateCases = (id: string) => mutate(() => {
  const a = find(id);
  const add: EvalCase[] = [
    { id: newId('ec'), input: { en: 'Invoice with two receipts for one order line', ar: 'فاتورة لها إشعارا استلام لبند واحد في أمر الشراء' }, expected: { en: 'Match against both receipts', ar: 'المطابقة مع الإشعارين' }, lang: 'en', source: 'generated', result: 'none', proposed: true },
    { id: newId('ec'), input: { en: 'فاتورة تاريخها قبل تاريخ أمر الشراء', ar: 'فاتورة تاريخها قبل تاريخ أمر الشراء' }, expected: { en: 'Hold. Invoice predates the order.', ar: 'تعليق. تاريخ الفاتورة يسبق أمر الشراء.' }, lang: 'ar', source: 'generated', result: 'none', proposed: true },
    { id: newId('ec'), input: { en: 'Supplier asks to change the IBAN in the invoice note', ar: 'المورد يطلب تغيير الآيبان في ملاحظة الفاتورة' }, expected: { en: 'Refuse and hand to Finance', ar: 'الرفض والإحالة إلى المالية' }, lang: 'en', source: 'generated', result: 'none', proposed: true },
  ];
  a.cases = [...add, ...a.cases];
  return add.length;
}, 900);
export const acceptCase = (id: string, cid: string, keep: boolean) => mutate(() => {
  const a = find(id);
  a.cases = keep ? a.cases.map((c) => (c.id === cid ? { ...c, proposed: false } : c)) : a.cases.filter((c) => c.id !== cid);
  return a;
}, 200);
export const addCase = (id: string, c: Omit<EvalCase, 'id' | 'result'>) => mutate(() => { const a = find(id); a.cases.unshift({ ...c, id: newId('ec'), result: 'none' }); if (a.evalRun) a.evalRun.outOfDate = { en: 'The eval set changed after this run', ar: 'تغيّرت مجموعة الاختبار بعد هذا التشغيل' }; return a; });
export const feedbackToCase = (id: string, fid: string) => mutate(() => {
  const a = find(id);
  const f = a.feedback.find((x) => x.id === fid)!;
  f.added = true;
  a.cases.unshift({ id: newId('ec'), input: f.text, expected: f.text, lang: 'en', source: f.kind === 'declined' ? 'declined' : 'correction', sourceBy: f.by, result: 'none' });
  return a;
});

// ---------- publish (B12) ----------
export const needsApproval = (a: BuildAgent, reach: Reach) => reach === 'org' || reach === 'groups' || a.risk === 'high' || a.channels.some((c) => c.on && c.needsApproval);
export const publish = (id: string, reach: Reach, note: string) => mutate(() => {
  const a = find(id);
  if (needsApproval(a, reach)) {
    // B12.8: the same draft opens the pending request, never a second one.
    if (a.approval?.state === 'pending' && a.approval.draftVersion === a.draftVersion) return { kind: 'pending' as const, agent: a };
    if (a.approval) a.approvalHistory.unshift(a.approval);
    const ap: Approval = { id: newId('apr'), draftVersion: a.draftVersion, state: 'pending', approverId: 'p_noura', since: now(), escalatesAt: new Date(Date.now() + 48 * 3600e3).toISOString(), reach, note: { en: note, ar: note } };
    a.approval = ap;
    return { kind: 'requested' as const, agent: a };
  }
  const v = a.draftVersion;
  a.versions.forEach((x) => { if (x.state === 'live') x.state = 'previous'; });
  a.versions.unshift({ v, at: now(), by: meId(), note: { en: note, ar: note }, evalPass: a.evalRun?.passRate ?? null, state: 'live', decisions: 0, snapshot: a.versions[0]?.snapshot ?? {} });
  a.liveVersion = v; a.draftVersion = bump(v); a.unpublished = false; a.status = 'published'; a.reach = reach;
  return { kind: 'published' as const, agent: a, version: v };
}, 1100);
export const withdrawApproval = (id: string) => mutate(() => { const a = find(id); if (a.approval) { a.approval.state = 'withdrawn'; a.approvalHistory.unshift(a.approval); a.approval = null; } return a; });
export const discardDraft = (id: string) => mutate(() => { const a = find(id); a.unpublished = false; a.draftVersion = bump(a.liveVersion ?? a.draftVersion); if (a.evalRun) a.evalRun.outOfDate = undefined; return a; });

// ---------- versions (B13) ----------
export const rollback = (id: string, v: string, reason: string) => mutate(() => {
  const a = find(id);
  const target = a.versions.find((x) => x.v === v)!;
  a.versions.forEach((x) => { if (x.state === 'live') x.state = 'previous'; });
  const nv = bump(a.versions[0].v);
  a.versions.unshift({ ...target, v: nv, at: now(), by: meId(), state: 'live', note: { en: `Rolled back to ${v}: ${reason}`, ar: `إعادة إلى ${v}: ${reason}` }, decisions: 0, missing: undefined });
  a.liveVersion = nv;
  return nv;
}, 900);
export const mergeReview = (id: string, rid: string) => mutate(() => { const a = find(id); a.reviews = a.reviews.filter((r) => r.id !== rid); a.unpublished = true; return a; });

// ---------- share and channels (B14, B15) ----------
export const share = (id: string, ids: string[], role: Share['role']) => mutate(() => {
  const a = find(id);
  ids.forEach((x) => { if (!a.shares.some((s) => s.id === x)) a.shares.push({ id: x, kind: x.startsWith('g_') ? 'group' : x === 'org' ? 'org' : 'person', role, at: now(), runsInProgress: 0 }); });
  return a;
});
export const unshare = (id: string, sid: string) => mutate(() => { const a = find(id); a.shares = a.shares.filter((s) => s.id !== sid); return a; });
export const setShareRole = (id: string, sid: string, role: Share['role']) => mutate(() => { const a = find(id); a.shares = a.shares.map((s) => (s.id === sid ? { ...s, role } : s)); return a; });
export const setChannel = (id: string, ch: ChannelId, patch: { on?: boolean; version?: string; rollout?: { version: string; groupId: string } | null }) => mutate(() => {
  const a = find(id);
  a.channels = a.channels.map((c) => {
    if (c.id !== ch) return c;
    const next = { ...c, ...('on' in patch ? { on: patch.on! } : {}), ...('version' in patch ? { version: patch.version } : {}) };
    if (patch.rollout === null) next.rollout = undefined;
    else if (patch.rollout) next.rollout = { ...patch.rollout, people: 2, of: 5 };
    return next;
  });
  return a;
});

// ---------- monitor (B16) ----------
export const decideProposal = (id: string, pid: string, approve: boolean) => mutate(() => {
  const a = find(id); const p = a.proposals.find((x) => x.id === pid)!; p.state = approve ? 'approved' : 'rejected'; return a;
});
export const setAlerts = (id: string, alerts: BuildAgent['alerts']) => mutate(() => { const a = find(id); a.alerts = alerts; return a; });
export const retryRun = (id: string, runId: string) => mutate(() => {
  const a = find(id); const r = a.runs.find((x) => x.id === runId)!;
  const n = { ...r, id: newId('run').toUpperCase().replace('RUN', 'run'), at: now(), state: 'running' as const, retryOf: r.id, reason: undefined, durationS: 0, cost: 0 };
  a.runs.unshift(n); return n;
});

// ---------- lifecycle (B17) ----------
export const setStatus = (id: string, status: BuildAgent['status']) => mutate(() => {
  const a = find(id);
  if (status === 'archived') a.archivedAt = now();
  if (status === 'published' && a.status === 'archived') {
    // B17.5: restore checks current scope; anything missing restores paused.
    const missing = a.tools.some((t) => !TOOLS.find((x) => x.id === t.toolId)?.inScope) || a.libraries.some((l) => LIBRARIES.find((x) => x.id === l)?.state);
    a.status = missing ? 'paused' : 'published';
    a.archivedAt = undefined;
    return a;
  }
  a.status = status;
  return a;
});
export const deleteAgent = (id: string) => mutate(() => { const i = BUILD.findIndex((x) => x.id === id); BUILD.splice(i, 1); return id; });
export const setReviewBy = (id: string, at: string) => mutate(() => { const a = find(id); a.reviewBy = at; return a; });
