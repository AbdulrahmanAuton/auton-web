import type { Bi } from '../../lib/i18n';
import type { AgentLink, Contract, Step, Workflow } from './types';

/** Pure checks shared by the screens and the mock API: publish blockers (B20, B21, B22, B24, B25, S17.5),
 *  variables read before set (B20.10) and cycles between agents (B19.11). */

const b = (en: string, ar: string): Bi => ({ en, ar });

export type Check = { id: string; tone: 'danger' | 'warning'; text: Bi; tab: '' | 'links' | 'versions' | 'scope' | 'reach'; stepId?: string; linkId?: string };

export const CONTRACT_FIELDS: (keyof Contract)[] = ['objective', 'output', 'tools', 'boundaries', 'budget', 'done'];

export function emptyContractFields(c: Contract): (keyof Contract)[] {
  return CONTRACT_FIELDS.filter((k) => {
    const v = c[k];
    if (k === 'budget') return v == null || (v as number) <= 0;
    return !v || !(v as Bi).en.trim();
  });
}

/** Steps that can run before `id` (any path from the trigger). */
function ancestors(wf: Workflow, id: string): Set<string> {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const l of wf.graph) if (l.target === cur && !seen.has(l.source)) { seen.add(l.source); stack.push(l.source); }
  }
  return seen;
}

/** B20.7, B20.10: every variable with the steps that set and read it, and reads with no setter upstream. */
export function variableUse(wf: Workflow) {
  const names = new Set<string>(Object.keys(wf.vars));
  wf.steps.forEach((s) => { s.sets?.forEach((v) => names.add(v)); s.reads?.forEach((v) => names.add(v)); });
  return [...names].sort().map((name) => {
    const setBy = wf.steps.filter((s) => s.sets?.includes(name));
    const readBy = wf.steps.filter((s) => s.reads?.includes(name));
    const early = readBy.filter((r) => { const up = ancestors(wf, r.id); return !setBy.some((s) => up.has(s.id)); });
    return { name, type: wf.vars[name] ?? 'text', setBy, readBy, early };
  });
}

export function unreachable(wf: Workflow): Step[] {
  return wf.steps.filter((s) => s.kind !== 'trigger' && !wf.graph.some((l) => l.target === s.id));
}

export function stepIssues(wf: Workflow, s: Step): Bi[] {
  const out: Bi[] = [];
  if (s.kind === 'loop' && !s.loop?.max) out.push(b('Set a maximum number of rounds', 'حدّد أقصى عدد من الجولات'));
  if (s.kind === 'wait' && (!s.wait?.maxMinutes || !s.wait.timeoutTo)) out.push(b('Set a maximum wait and a timeout path', 'حدّد أقصى انتظار ومسار انتهاء المهلة'));
  if (s.kind === 'approval' && !s.approverRule) out.push(b('No approver under current policy', 'لا يوجد معتمِد بحسب السياسة الحالية'));
  if (s.kind === 'approval' && s.approvalLapseTo == null && !wf.graph.some((l) => l.source === s.id && l.handle === 'expired')) out.push(b('Set a path for a withdrawn or undecided item', 'حدّد مسارًا للطلب المسحوب أو غير المحسوم'));
  if (s.kind === 'branch' && !s.defaultTo) out.push(b('Set a default path', 'حدّد مسارًا افتراضيًا'));
  if (s.kind === 'action' && s.write && !s.undo) out.push(b('No undo step for this action', 'لا خطوة تراجع لهذا الإجراء'));
  const early = variableUse(wf).filter((v) => v.early.some((r) => r.id === s.id)).map((v) => v.name);
  if (early.length) out.push(b(`Reads ${early.join(', ')} before any step sets it`, `يقرأ ${early.join('، ')} قبل أن تحدده أي خطوة`));
  if (s.kind !== 'trigger' && !wf.graph.some((l) => l.target === s.id)) out.push(b('No path reaches this step', 'لا يصل أي مسار إلى هذه الخطوة'));
  return out;
}

export function linkIssues(wf: Workflow, l: AgentLink): Check[] {
  const out: Check[] = [];
  const empty = emptyContractFields(l.contract);
  if (empty.length) out.push({ id: `c_${l.id}`, tone: 'danger', tab: 'links', linkId: l.id, text: b(`Contract has ${empty.length} empty ${empty.length === 1 ? 'field' : 'fields'}`, `في العقد ${empty.length === 1 ? 'حقل فارغ' : empty.length === 2 ? 'حقلان فارغان' : `${empty.length} حقول فارغة`}`) });
  if ((l.contract.budget ?? 0) > wf.runBudget) out.push({ id: `bud_${l.id}`, tone: 'danger', tab: 'links', linkId: l.id, text: b('Contract budget is larger than the run budget', 'ميزانية العقد أكبر من ميزانية التشغيل') });
  if (l.status === 'broken') out.push({ id: `br_${l.id}`, tone: 'danger', tab: 'links', linkId: l.id, text: l.brokenReason ?? b('Broken: no longer accepts calls', 'معطّل: لم يعد يقبل الطلبات') });
  if (l.status === 'pending') out.push({ id: `pe_${l.id}`, tone: 'danger', tab: 'links', linkId: l.id, text: b('Pending owner approval', 'بانتظار موافقة المالك') });
  if (l.status === 'refused') out.push({ id: `rf_${l.id}`, tone: 'danger', tab: 'links', linkId: l.id, text: b('Refused by the agent owner', 'رفضه مالك الوكيل') });
  if (l.contractStale) out.push({ id: `st_${l.id}`, tone: 'warning', tab: 'links', linkId: l.id, text: b('Contract out of date', 'العقد غير محدّث') });
  return out;
}

/** Everything that blocks or warns before a composite can be released. */
export function publishChecks(wf: Workflow): Check[] {
  const out: Check[] = [];
  if (!wf.ownerId) out.push({ id: 'owner', tone: 'danger', tab: 'reach', text: b('Name the composite owner', 'سمِّ مالك الوكيل المركب') });
  else if (!wf.ownerAccepted) out.push({ id: 'owner', tone: 'danger', tab: 'reach', text: b('The named owner has not accepted yet', 'لم يقبل المالك المسمّى بعد') });
  for (const s of wf.steps) for (const [i, text] of stepIssues(wf, s).entries()) {
    const warn = text.en.startsWith('Reads') || text.en.startsWith('No undo');
    out.push({ id: `s_${s.id}_${i}`, tone: warn ? 'warning' : 'danger', tab: '', stepId: s.id, text });
  }
  for (const l of wf.links) out.push(...linkIssues(wf, l));
  for (const p of wf.pinned) {
    if (p.withdrawn) out.push({ id: `w_${p.agentId}`, tone: 'danger', tab: 'versions', text: b(`Pinned release ${p.release} was withdrawn`, `سُحب الإصدار المثبّت ${p.release}`), linkId: p.agentId });
    if (p.notCallable) out.push({ id: `nc_${p.agentId}`, tone: 'danger', tab: 'versions', text: b('A pinned agent no longer accepts calls from this composite', 'وكيل مثبّت لم يعد يقبل الطلبات من هذا الوكيل المركب'), linkId: p.agentId });
  }
  for (const o of wf.outside) out.push({ id: `o_${o.id}`, tone: 'danger', tab: 'scope', text: b(`Outside your scope: ${o.item.en}`, `خارج نطاقك: ${o.item.ar}`) });
  return out;
}

/** Calls between agents outside any one composite (from the registry links), plus the composites' own links. */
const STANDING_CALLS: [string, string][] = [['a_invoice', 'a_ext_tax'], ['a_close', 'a_p2p']];

export function createsCycle(all: Workflow[], from: string, to: string): boolean {
  const edges: [string, string][] = [...STANDING_CALLS, ...all.flatMap((w) => w.links.map((l) => [w.agentId ?? l.fromAgentId, l.toAgentId] as [string, string]))];
  if (from === to) return true;
  const seen = new Set<string>();
  const stack = [to];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === from) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    edges.filter(([a]) => a === cur).forEach(([, z]) => stack.push(z));
  }
  return false;
}

export const callerAgentId = (wf: Workflow) => wf.agentId ?? `${wf.id}_agent`;
