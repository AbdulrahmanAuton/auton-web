import { useMemo } from 'react';
import type { WorkflowGraph, WorkflowNodeKind } from '@auton/ui';
import { useBi, useT } from '../../lib/i18n';
import type { StepKind, Workflow } from './types';
import { useNames, useWords } from './ui';

/** WorkflowCanvas has 7 node kinds; the builder has 11. Prompt shows as agent, search, action and loop as tool, branch and wait as condition, respond as end. */
export const TO_CANVAS: Record<StepKind, WorkflowNodeKind> = {
  trigger: 'trigger', agent: 'agent', prompt: 'agent', search: 'tool', action: 'tool', respond: 'end', branch: 'condition', approval: 'approval', wait: 'condition', loop: 'tool', parallel: 'parallel',
};
export const FROM_CANVAS: Record<WorkflowNodeKind, StepKind> = { trigger: 'trigger', agent: 'agent', tool: 'action', condition: 'branch', approval: 'approval', parallel: 'parallel', end: 'respond' };

export function useCanvasGraph(wf: Workflow): WorkflowGraph {
  const t = useT();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  return useMemo(() => ({
    steps: wf.steps.map((s) => {
      const link = wf.links.find((l) => l.id === s.linkId);
      const detail =
        s.kind === 'agent' ? `${n.agent(s.agentId)}${link ? ` · v${link.release}` : ''}${link?.status === 'pending' ? ` · ${t('Pending owner approval', 'بانتظار موافقة المالك')}` : link?.status === 'broken' ? ` · ${t('Broken', 'معطّل')}` : ''}`
          : s.kind === 'wait' ? (s.wait?.maxMinutes && s.wait.timeoutTo ? t(`${w.stepKind.wait}: max ${s.wait.maxMinutes} min, then timeout path`, `${w.stepKind.wait}: ${s.wait.maxMinutes} دقيقة كحد أقصى، ثم مسار انتهاء المهلة`) : t('Wait: no maximum or timeout path', 'انتظار: بلا حد أقصى أو مسار انتهاء مهلة'))
            : s.kind === 'loop' ? (s.loop?.max ? t(`Loop: up to ${s.loop.max} rounds`, `تكرار: حتى ${s.loop.max} جولات`) : t('Loop: no maximum rounds set', 'تكرار: لم يُحدد أقصى عدد للجولات'))
              : s.kind === 'action' ? `${s.tool ?? ''}${s.write ? ` · ${t('Write', 'كتابة')}` : ''}`
                : s.kind === 'search' ? `${w.stepKind.search} · ${s.tool ?? ''}`
                  : s.kind === 'prompt' ? w.stepKind.prompt
                    : s.detail ? bi(s.detail) : undefined;
      return { id: s.id, kind: TO_CANVAS[s.kind], label: bi(s.label), detail, approver: s.kind === 'approval' && s.approverRule ? bi(s.approverRule) : undefined };
    }),
    links: wf.graph.map((g) => ({ id: g.id, source: g.source, target: g.target, sourceHandle: g.handle ?? null })),
  }), [wf, bi, n, t, w]);
}

