import { useMemo } from 'react';
import type { WorkflowGraph, WorkflowNodeKind } from '@auton/ui';
import { useBi, useT } from '../../lib/i18n';
import type { StepKind, Workflow } from './types';
import { useNames } from './ui';

/** Builder step kinds map one to one onto WorkflowCanvas kinds; only branch is the canvas condition. */
export const TO_CANVAS: Record<StepKind, WorkflowNodeKind> = {
  trigger: 'trigger', agent: 'agent', prompt: 'prompt', search: 'search', action: 'action', respond: 'respond', branch: 'condition', approval: 'approval', wait: 'wait', loop: 'loop', parallel: 'parallel',
};
export const FROM_CANVAS: Record<WorkflowNodeKind, StepKind> = {
  trigger: 'trigger', agent: 'agent', tool: 'action', condition: 'branch', approval: 'approval', parallel: 'parallel', end: 'respond',
  prompt: 'prompt', search: 'search', action: 'action', wait: 'wait', loop: 'loop', respond: 'respond',
};

export function useCanvasGraph(wf: Workflow): WorkflowGraph {
  const t = useT();
  const bi = useBi();
  const n = useNames();
  return useMemo(() => {
    const kindOf = new Map(wf.steps.map((s) => [s.id, s.kind]));
    return {
      steps: wf.steps.map((s) => {
        const link = wf.links.find((l) => l.id === s.linkId);
        const timeoutStep = s.wait?.timeoutTo ? wf.steps.find((x) => x.id === s.wait?.timeoutTo) : undefined;
        const detail =
          s.kind === 'agent' ? [n.agent(s.agentId), link && `v${link.release}`, link?.status === 'pending' ? t('Pending owner approval', 'بانتظار موافقة المالك') : link?.status === 'broken' ? t('Broken', 'معطّل') : ''].filter(Boolean).join(' · ')
            : s.kind === 'wait' ? (s.wait?.maxMinutes && timeoutStep ? t(`Then ${bi(timeoutStep.label)}`, `ثم ${bi(timeoutStep.label)}`) : t('No maximum or timeout path', 'بلا حد أقصى أو مسار انتهاء مهلة'))
              : s.kind === 'loop' ? (s.loop?.max ? bi(s.loop.over) : t('No maximum rounds set', 'لم يُحدد أقصى عدد للجولات'))
                : s.kind === 'action' ? `${s.tool ?? ''}${s.write ? ` · ${t('Write', 'كتابة')}` : ''}`
                  : s.kind === 'search' ? s.tool
                    : s.detail ? bi(s.detail) : undefined;
        return {
          id: s.id, kind: TO_CANVAS[s.kind], label: bi(s.label), detail,
          agentId: s.kind === 'agent' ? s.agentId : undefined,
          timeout: s.kind === 'wait' && s.wait?.maxMinutes ? t(`${s.wait.maxMinutes} min`, `${s.wait.maxMinutes} دقيقة`) : undefined,
          maxRounds: s.kind === 'loop' ? s.loop?.max ?? undefined : undefined,
          approver: s.kind === 'approval' && s.approverRule ? bi(s.approverRule) : undefined,
        };
      }),
      // Stored graphs from before the real kinds used condition exits on wait and none on loop: a wait continues on "next"
      // (its timeout path is the step setting, named in its caption) and a loop continues on "done".
      links: wf.graph.flatMap((g) => {
        const k = kindOf.get(g.source);
        if (k === 'wait' && g.handle === 'otherwise') return [];
        const handle = k === 'wait' && g.handle === 'yes' ? 'next' : k === 'loop' && !g.handle ? 'done' : g.handle ?? null;
        return [{ id: g.id, source: g.source, target: g.target, sourceHandle: handle }];
      }),
    };
  }, [wf, bi, n, t]);
}
