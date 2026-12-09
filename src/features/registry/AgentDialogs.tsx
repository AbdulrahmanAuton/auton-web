import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Dialog, Field, ImpactSummary, PersonPicker, Radio, Textarea, useToast, type ImpactItem } from '@auton/ui';
import { useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { archiveAgents, listLinks, pauseAgent, resumeAgent, stopAgent, stopAll, transferOwnership } from './api';
import { agentsAr, useCanAct, useDirectory, useNames, useRefresh, personOf } from './shared';
import type { RegAgent } from './types';

export type AgentAction = 'stop' | 'quarantine' | 'resume' | 'pause' | 'transfer' | 'archive';

/** One controlled dialog per agent action (A3.3, A3.4, A3.5, A3.7, S15.1, S15.4, S15.5, S15.7). */
export function AgentActionDialog({ action, agent, onClose }: { action: AgentAction | null; agent: RegAgent | null; onClose: () => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const nav = useNavigate();
  const toast = useToast();
  const refresh = useRefresh();
  const { me } = useCanAct();
  const people = useDirectory('person');
  const links = useApi(['registry-links'], listLinks);
  const [mode, setMode] = useState<'stop' | 'quarantine'>('stop');
  const [reason, setReason] = useState('');
  const [approver, setApprover] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<'keep' | 'cancel'>('keep');
  const [owner, setOwner] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!action) return;
    setMode(action === 'quarantine' ? 'quarantine' : 'stop');
    setReason(''); setApprover(null); setDecisions('keep'); setOwner(null); setTouched(false);
  }, [action, agent?.id]);

  if (!agent) return null;
  const agentName = bi(agent.name);
  const callers = (links.data ?? []).filter((l) => l.calledId === agent.id).length;
  const sharedPeople = agent.sharedWith.length ? agent.sharedWith.length * 6 + 2 : 0;
  const openRuns = agent.status === 'live' || agent.status === 'unreachable' ? Math.max(1, Math.round(agent.runs7d / 300)) : 0;
  const waiting = Math.max(agent.held?.decisions ?? 0, Math.round(agent.runs7d / 90));
  const done = () => { void refresh('registry', 'registry-agent', 'registry-lifecycle'); onClose(); };
  const reasonError = touched && !reason.trim() ? t('Give a reason. It goes in the ledger and to the owner.', 'اكتب السبب، فهو يُسجَّل ويصل إلى المالك.') : undefined;
  const needReason = () => { setTouched(true); if (!reason.trim()) return Promise.reject(new Error(t('Add a reason first.', 'أضف السبب أولًا.'))); return null; };
  const common = { open: !!action, onOpenChange: (o: boolean) => { if (!o) onClose(); }, locale: lang };
  const reasonField = (
    <Field label={t('Reason', 'السبب')} error={reasonError} locale={lang}>
      <Textarea value={reason} onChange={(e) => setReason(e.target.value)} dir="auto" autoGrow />
    </Field>
  );

  if (action === 'stop' || action === 'quarantine') {
    const items: ImpactItem[] = [
      { kind: 'runs', direction: 'stop', count: openRuns },
      { kind: 'decisions', direction: 'pause', count: waiting, text: t('waiting decisions held until it resumes', 'قرارات منتظرة تُعلَّق حتى الاستئناف') },
      { kind: 'agents', direction: 'affected', count: callers, severity: callers ? 'warning' : 'none' },
    ];
    return (
      <Dialog {...common} tone="danger" size="md"
        title={mode === 'stop' ? t(`Stop ${agentName}?`, `إيقاف ${agentName}؟`) : t(`Quarantine ${agentName}?`, `عزل ${agentName} للفحص؟`)}
        description={mode === 'stop'
          ? t('Runs stop with their state kept. Actions already taken are listed on the agent.', 'تتوقف التشغيلات مع حفظ حالتها، وتُعرض الإجراءات المنفذة في صفحة الوكيل.')
          : t('Nothing is deleted. Only admins can open or edit it until it is released.', 'لا يُحذف شيء، ولا يفتحه أو يعدله إلا المسؤولون حتى يُفرج عنه.')}
        confirmLabel={mode === 'stop' ? t('Stop agent', 'إيقاف الوكيل') : t('Quarantine agent', 'عزل الوكيل')}
        pendingLabel={t('Stopping', 'جارٍ الإيقاف')}
        onConfirm={() => needReason() ?? stopAgent(agent.id, { mode, reason }, me).then(() => {
          toast.show({ tone: 'success', message: t(`${agentName} stopping. Confirming at every gateway.`, `جارٍ إيقاف ${agentName} والتأكيد في كل البوابات.`), action: { label: t('View', 'عرض'), onSelect: () => { nav(`/admin/agents/${agent.id}`); } } });
          done();
        })}
      >
        <div className="flex flex-col gap-s5">
          <Field as="group" label={t('Action', 'الإجراء')} locale={lang}>
            <Radio value={mode} onValueChange={(v) => setMode(v as 'stop' | 'quarantine')} options={[
              { value: 'stop', label: t('Stop', 'إيقاف'), hint: t('Runs and triggers stop', 'تتوقف التشغيلات والمشغلات') },
              { value: 'quarantine', label: t('Quarantine for inspection', 'عزل للفحص'), hint: t('Kept as is for review', 'يبقى كما هو للمراجعة') },
            ]} />
          </Field>
          <ImpactSummary density="inline" heading={false} items={items} locale={lang} />
          {reasonField}
        </div>
      </Dialog>
    );
  }

  if (action === 'resume') {
    const stoppedBy = agent.statusBy;
    return (
      <Dialog {...common} size="md"
        title={t(`Resume ${agentName}?`, `استئناف ${agentName}؟`)}
        description={agent.reason ? t(`${agent.status === 'quarantined' ? 'Quarantined' : 'Stopped'} by ${name(stoppedBy)}: ${bi(agent.reason)}`, `${agent.status === 'quarantined' ? 'عزله' : 'أوقفه'} ${name(stoppedBy)}: ${bi(agent.reason)}`) : undefined}
        confirmLabel={t('Resume agent', 'استئناف الوكيل')} pendingLabel={t('Resuming', 'جارٍ الاستئناف')}
        onConfirm={() => {
          setTouched(true);
          if (!approver || !reason.trim()) return Promise.reject(new Error(t('Name an approver and a reason.', 'حدد المعتمِد والسبب.')));
          return resumeAgent(agent.id, { approverId: approver, reason, decisions }, me).then(() => {
            toast.show({ tone: 'success', message: t(`${agentName} resumed.`, `استُؤنف ${agentName}.`) });
            done();
          });
        }}
      >
        <div className="flex flex-col gap-s5">
          <Field label={t('Who approves the resume', 'من يوافق على الاستئناف')} error={touched && !approver ? t('Pick an approver other than the person who stopped it.', 'اختر معتمِدًا غير من أوقفه.') : undefined} locale={lang}>
            <PersonPicker entries={people} value={approver} onValueChange={(v) => setApprover(v as string | null)} exclude={[stoppedBy ?? '', me]} locale={lang} />
          </Field>
          {reasonField}
          <Field as="group" label={t('Held decisions', 'القرارات المعلّقة')} locale={lang}>
            <Radio value={decisions} onValueChange={(v) => setDecisions(v as 'keep' | 'cancel')} options={[
              { value: 'keep', label: t(`Keep ${agent.held?.decisions ?? waiting} decidable`, `إبقاء ${agent.held?.decisions ?? waiting} قابلة للقرار`) },
              { value: 'cancel', label: t('Cancel them and tell the requesters', 'إلغاؤها وإبلاغ مقدمي الطلبات') },
            ]} />
          </Field>
        </div>
      </Dialog>
    );
  }

  if (action === 'pause') {
    const items: ImpactItem[] = [
      { kind: 'runs', direction: 'pause', count: openRuns, text: t('runs hold at their next step', 'تشغيلات تتوقف عند خطوتها التالية') },
      { kind: 'people', direction: 'affected', count: sharedPeople, text: t('people who use it are told', 'أشخاص يستخدمونه يُبلَّغون') },
      { kind: 'agents', direction: 'affected', count: callers },
    ];
    return (
      <Dialog {...common} size="md" title={t(`Pause ${agentName}?`, `إيقاف ${agentName} مؤقتًا؟`)}
        description={t('Triggers stop until it is resumed.', 'تتوقف المشغلات حتى يُستأنف.')}
        confirmLabel={t('Pause agent', 'إيقاف مؤقت')} pendingLabel={t('Pausing', 'جارٍ الإيقاف')}
        onConfirm={() => needReason() ?? pauseAgent(agent.id, { decisions, reason }, me).then(() => {
          toast.show({ tone: 'success', message: t(`${agentName} paused.`, `أُوقف ${agentName} مؤقتًا.`), undo: { onUndo: () => resumeAgent(agent.id, { approverId: me, reason: 'Undo', decisions: 'keep' }, me).then(() => { void refresh('registry', 'registry-agent'); }) } });
          done();
        })}
      >
        <div className="flex flex-col gap-s5">
          <ImpactSummary density="inline" heading={false} items={items} locale={lang} />
          <Field as="group" label={t('Waiting decisions', 'القرارات المنتظرة')} locale={lang}>
            <Radio value={decisions} onValueChange={(v) => setDecisions(v as 'keep' | 'cancel')} options={[
              { value: 'keep', label: t('Keep decidable', 'تبقى قابلة للقرار') },
              { value: 'cancel', label: t('Cancel them', 'إلغاؤها') },
            ]} />
          </Field>
          {reasonField}
        </div>
      </Dialog>
    );
  }

  if (action === 'transfer') {
    const pending = agent.pendingOwnerId;
    return (
      <Dialog {...common} size="md" title={t(`Transfer ${agentName}`, `نقل ملكية ${agentName}`)}
        description={t(`Owner now: ${name(agent.ownerId)}. Ownership moves when the new owner accepts.`, `المالك الحالي: ${name(agent.ownerId)}. تنتقل الملكية عند قبول المالك الجديد.`)}
        confirmLabel={t('Send request', 'إرسال الطلب')} pendingLabel={t('Sending', 'جارٍ الإرسال')}
        onConfirm={() => {
          setTouched(true);
          if (!owner) return Promise.reject(new Error(t('Pick the new owner.', 'اختر المالك الجديد.')));
          return transferOwnership(agent.id, owner, me).then(() => {
            toast.show({ tone: 'success', message: t(`Request sent to ${name(owner)}.`, `أُرسل الطلب إلى ${name(owner)}.`) });
            done();
          });
        }}
        alert={pending ? { tone: 'neutral', message: t(`Waiting for ${name(pending)} to accept. A new request replaces it.`, `بانتظار قبول ${name(pending)}، والطلب الجديد يحل محله.`) } : undefined}
      >
        <Field label={t('New owner', 'المالك الجديد')} error={touched && !owner ? t('Pick one active person.', 'اختر شخصًا نشطًا واحدًا.') : undefined} locale={lang}>
          <PersonPicker entries={people} value={owner} onValueChange={(v) => setOwner(v as string | null)} exclude={[agent.ownerId]}
            eligibility={(e) => (personOf(e.id)?.status === 'active' ? { allowed: true } : { allowed: false, reason: t('Not active', 'غير نشط') })} locale={lang} />
        </Field>
      </Dialog>
    );
  }

  if (action === 'archive') {
    const items: ImpactItem[] = [
      { kind: 'runs', direction: 'stop', count: openRuns, text: t('runs in progress are cancelled', 'تشغيلات جارية تُلغى') },
      { kind: 'agents', direction: 'affected', count: callers, severity: callers ? 'warning' : 'none', text: t('composites that call it break', 'وكلاء مركبون يستدعونه يتعطلون') },
      { kind: 'people', direction: 'affected', count: sharedPeople, text: t('people who use it are told', 'أشخاص يستخدمونه يُبلَّغون') },
    ];
    return (
      <Dialog {...common} tone="danger" size="md" title={t(`Archive ${agentName}?`, `أرشفة ${agentName}؟`)}
        description={t('History and ledger stay. It can be restored for 90 days.', 'يبقى السجل والتاريخ، ويمكن استعادته خلال 90 يومًا.')}
        confirmLabel={t('Archive agent', 'أرشفة الوكيل')} pendingLabel={t('Archiving', 'جارٍ الأرشفة')}
        onConfirm={() => archiveAgents([agent.id], me, 0).then(() => {
          toast.show({ tone: 'success', message: t(`${agentName} archived.`, `أُرشف ${agentName}.`), action: { label: t('Open lifecycle', 'فتح دورة الحياة'), onSelect: () => nav('/admin/lifecycle?tab=archived') } });
          done();
        })}
      >
        <ImpactSummary density="inline" heading={false} items={items} locale={lang} />
      </Dialog>
    );
  }
  return null;
}

/** A3.3: emergency stop of every agent, typed confirmation and a reason. */
export function StopAllDialog({ open, onOpenChange, live }: { open: boolean; onOpenChange: (o: boolean) => void; live: number }) {
  const t = useT();
  const lang = useLang();
  const toast = useToast();
  const refresh = useRefresh();
  const { me } = useCanAct();
  const [reason, setReason] = useState('');
  const phrase = t('STOP ALL', 'إيقاف الكل');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} tone="danger" size="md" locale={lang}
      title={t('Stop all agents?', 'إيقاف كل الوكلاء؟')}
      description={t(`${live} agents stop now. Runs stop with their state kept and waiting decisions are held.`, `يتوقف الآن ${agentsAr(live)}، وتتوقف التشغيلات مع حفظ حالتها وتُعلَّق القرارات المنتظرة.`)}
      confirmLabel={t('Stop all agents', 'إيقاف كل الوكلاء')} pendingLabel={t('Stopping', 'جارٍ الإيقاف')} confirmText={phrase}
      confirmDisabled={!reason.trim()}
      onConfirm={() => stopAll(reason, me).then((n) => {
        toast.show({ tone: 'success', message: t(`${n} agents stopping. Confirming at every gateway.`, `جارٍ إيقاف ${agentsAr(n)} والتأكيد في كل البوابات.`) });
        void refresh('registry');
        setReason('');
      })}
    >
      <Field label={t('Reason', 'السبب')} hint={t('Every admin and agent owner is told.', 'يُبلَّغ كل المسؤولين ومالكي الوكلاء.')} locale={lang}>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} dir="auto" autoGrow />
      </Field>
    </Dialog>
  );
}
