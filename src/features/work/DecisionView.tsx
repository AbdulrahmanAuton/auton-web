import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, Ellipsis, Maximize2 } from 'lucide-react';
import {
  Button, DecisionPacket, DiffView, Dialog, Field, IconButton, ImpactSummary, InlineAlert, Input, Link, ListRow, Menu, NumberInput,
  PersonPicker, RelativeTime, Sheet, StatusText, Textarea, useToast, type DecisionAction, type PacketState,
} from '@auton/ui';
import { ApiError } from '../../api/mock';
import { person } from '../../api/fixtures/people';
import { useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { decide, getDecision, passItem, refreshPacket, undoDecision } from './api';
import { channelName, useDirectory, useMe, useNames, useRefresh, useToPacket } from './shared';
import type { Decision } from './types';

/** The open decision: DecisionPacket plus the parts the organism leaves to the screen (impact, policy, second approver,
 *  delivery, pass to, edit then approve, evidence at source, partly done). M3, M4.2, S4, S6. */
export function DecisionView({ id, layout, onClose, backHref }: { id: string; layout: 'sheet' | 'page'; onClose?: () => void; backHref?: string }) {
  const q = useApi(['decision', id], () => getDecision(id));
  const lang = useLang();
  const t = useT();
  if (q.isLoading) return <DecisionPacket status="loading" onDecide={() => {}} locale={lang} layout={layout} />;
  if (q.error) {
    const kind = q.error instanceof ApiError ? q.error.kind : 'error';
    return <DecisionPacket status={kind === 'denied' ? 'denied' : kind === 'offline' ? 'offline' : 'error'} onDecide={() => {}} onRetry={() => q.refetch()} contact={{ name: t('the agent owner', 'مالك الوكيل') }} locale={lang} layout={layout} />;
  }
  if (!q.data) return null;
  return <Loaded d={q.data} layout={layout} onClose={onClose} backHref={backHref} />;
}

function Loaded({ d, layout, onClose, backHref }: { d: Decision; layout: 'sheet' | 'page'; onClose?: () => void; backHref?: string }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const names = useNames();
  const toPacket = useToPacket();
  const refresh = useRefresh();
  const toast = useToast();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [conflict, setConflict] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [passOpen, setPassOpen] = useState(params.get('pass') === '1');

  useEffect(() => { setConflict(null); }, [d.id]);

  const reload = () => refresh('decision', 'inbox', 'count', 'notices');
  const firstOther = names.first(d.otherApproverId);

  const due = new Date(d.dueAt).getTime();
  const state: PacketState = conflict ? 'already-decided'
    : d.status === 'blocked' ? 'blocked-sod'
      : d.status === 'stale' ? 'stale'
        : d.status === 'held' ? 'agent-stopped'
          : d.status === 'escalated' ? 'escalated'
            : d.status === 'decided' || d.status === 'failed' ? 'decided'
              : d.status === 'withdrawn' ? 'withdrawn'
                : d.status === 'expired' ? 'expired'
                  : due < Date.now() || due - Date.now() < 2 * 3600e3 ? 'due-soon' : 'waiting';

  const stateText = d.status === 'waiting' && due < Date.now() ? t('Past due. Decide now or it escalates again.', 'تجاوز موعده. قرّر الآن وإلا صُعّد مرة أخرى.')
    : d.stateText ? bi(d.stateText) : undefined;

  const onDecide = async (action: DecisionAction, payload?: { reason?: string; note?: string }) => {
    if (action === 'edit') { setEditOpen(true); return; }
    const res = await decide(d.id, { action, reason: payload?.reason, note: payload?.note }, me);
    if (!res.applied) { setConflict(res.message ? bi(res.message) : t('Not applied.', 'لم يُطبَّق.')); await reload(); return; }
    await reload();
    if (action === 'approve') {
      toast.show({ tone: 'success', message: t('Approved.', 'تم الاعتماد.'), undo: d.undo.available ? { onUndo: async () => { await undoDecision(d.id); await reload(); } } : undefined });
    } else if (action === 'decline') toast.show({ tone: 'success', message: t('Declined. Reason sent to the agent owner.', 'تم الرفض، وأُرسل السبب إلى مالك الوكيل.') });
    else if (action === 'ask') toast.show({ tone: 'success', message: t('Question sent to the agent.', 'أُرسل سؤالك إلى الوكيل.') });
    else toast.show({ tone: 'success', message: t('Taken over.', 'توليت المهمة.') });
  };

  // Lines composed into What changes: approval level and second approver, then impact.
  const extra: ReactNode[] = [
    <span key="policy">{bi(d.policy.rule)}: {bi(d.policy.level)}</span>,
  ];
  if (d.policy.steps) {
    const approved = d.policy.steps.filter((s) => s.state === 'approved');
    const waiting = d.policy.steps.find((s) => s.state === 'waiting' || s.state === 'you');
    extra.push(
      <span key="steps" className="inline-flex flex-wrap items-center gap-x-s3 gap-y-s1">
        {approved.map((s) => <StatusText key={s.personId} tone="success">{t(`Approved by ${names.person(s.personId)}`, `اعتمده ${names.person(s.personId)}`)}</StatusText>)}
        {waiting && <StatusText tone="neutral">{waiting.state === 'you' ? t('Your approval completes it', 'اعتمادك يكمله') : t(`Waiting for ${names.person(waiting.personId)}`, `بانتظار ${names.person(waiting.personId)}`)}</StatusText>}
      </span>,
    );
  }
  const impact = d.impactLines.filter((l) => l.kind !== 'money');
  if (impact.length) {
    extra.push(
      <ImpactSummary
        key="impact" density="inline" heading={false} locale={lang}
        items={impact.map((l) => ({ kind: l.kind, direction: l.direction ?? 'affected', count: l.count, amount: l.amount, text: l.text ? bi(l.text) : undefined }))}
      />,
    );
  }

  const failedCh = d.delivery.filter((x) => x.state === 'failed');
  const okCh = d.delivery.filter((x) => x.state !== 'failed' && x.channel !== 'auton');
  const deliveryLine = d.status === 'waiting' || d.status === 'stale' ? (
    <span className="text-caption text-fg-tertiary">
      {okCh.length ? t(`Also sent by ${okCh.map((c) => bi(channelName(c.channel))).join(' and ')}`, `أُرسل أيضًا عبر ${okCh.map((c) => bi(channelName(c.channel))).join(' و')}`) : t('In Auton only', 'في Auton فقط')}
      {failedCh.length > 0 && <>. {t(`${failedCh.map((c) => bi(channelName(c.channel))).join(', ')} could not deliver`, `تعذّر التوصيل عبر ${failedCh.map((c) => bi(channelName(c.channel))).join('، ')}`)}</>}
    </span>
  ) : <span />;

  const canPass = d.status === 'waiting' || d.status === 'stale' || d.status === 'asked';
  const moreItems = [
    { label: t('Pass to a colleague', 'إحالة إلى زميل'), onSelect: () => setPassOpen(true), disabled: !canPass, reason: canPass ? undefined : t('Only open items can be passed.', 'تُحال الطلبات المفتوحة فقط.') },
    { label: t('Preview Teams card', 'معاينة بطاقة Teams'), href: `/notifications?tab=cards&item=${d.id}` },
    { label: t('Open history', 'فتح السجل'), href: '/history' },
  ];

  const sourceId = params.get('source');
  const source = d.evidence.find((e) => e.id === sourceId);

  return (
    <div className="flex flex-col gap-s4">
      <div className="flex min-h-control-md items-center gap-s3">
        {backHref && <IconButton icon={ArrowLeft} label={t('Back to inbox', 'العودة إلى الوارد')} className="rtl:-scale-x-100" onClick={() => nav(backHref)} />}
        {deliveryLine}
        <span className="flex-1" />
        {layout === 'sheet' && <IconButton icon={Maximize2} label={t('Open as page', 'فتح كصفحة')} onClick={() => nav(`/decisions/${d.id}`)} />}
        <Menu align="end" items={moreItems} trigger={<IconButton icon={Ellipsis} label={t('More actions for this decision', 'إجراءات أخرى لهذا القرار')} />} />
      </div>

      {d.outcome && (
        <div className="flex flex-col gap-s3">
          <InlineAlert tone="danger" live="assertive" message={t('The approved action was only partly done. 2 payments failed and were not retried.', 'نُفذ الإجراء المعتمد جزئيًا. فشلت دفعتان ولم تُعد محاولتهما.')} locale={lang} />
          <ul className="m-0 flex list-none flex-col p-0">
            {d.outcome.done.map((x, i) => <ListRow key={`d${i}`} density="compact" title={bi(x)} trailing={<StatusText tone="success">{t('Done', 'تم')}</StatusText>} locale={lang} />)}
            {d.outcome.undone.map((x, i) => <ListRow key={`u${i}`} density="compact" title={bi(x)} trailing={<StatusText tone="neutral">{t('Undone', 'تم التراجع')}</StatusText>} locale={lang} />)}
            {d.outcome.notUndone.map((x, i) => <ListRow key={`n${i}`} density="compact" title={bi(x)} trailing={<StatusText tone="danger">{t('Not paid', 'لم يُدفع')}</StatusText>} locale={lang} />)}
          </ul>
        </div>
      )}

      <DecisionPacket
        packet={toPacket(d, extra)}
        state={state}
        stateText={stateText}
        layout={layout}
        asDeputy={d.deputyFor ? { for: names.person(d.deputyFor) } : undefined}
        otherApprover={firstOther}
        decidedBy={d.decidedBy ? (d.decidedBy === me ? t('you', 'أنت') : names.person(d.decidedBy)) : undefined}
        message={conflict ?? undefined}
        ownEstimate={d.ownEstimate && d.status === 'waiting' ? { agentValue: bi(d.ownEstimate), onSubmit: () => {} } : undefined}
        onDecide={onDecide}
        onUndo={d.status === 'decided' && d.decidedBy === me && d.undo.available ? async () => { await undoDecision(d.id); await reload(); toast.show({ message: t('Decision undone.', 'تم التراجع عن القرار.') }); } : undefined}
        onRefresh={async () => { await refreshPacket(d.id); await reload(); toast.show({ tone: 'success', message: t('Packet refreshed with current data.', 'حُدّث الطلب بالبيانات الحالية.') }); }}
        onRetryEvidence={() => {}}
        contact={{ name: names.person(d.otherApproverId) }}
        locale={lang}
      />

      {editOpen && <EditSheet d={d} onClose={() => setEditOpen(false)} onDone={reload} />}
      {passOpen && <PassDialog d={d} onClose={() => { setPassOpen(false); if (params.get('pass')) { const p = new URLSearchParams(params); p.delete('pass'); setParams(p, { replace: true }); } }} onDone={async (to) => { await reload(); toast.show({ tone: 'success', message: t(`Passed to ${names.person(to)}.`, `أُحيل إلى ${names.person(to)}.`) }); nav('/inbox'); }} />}

      <Sheet
        open={!!source}
        onOpenChange={(o) => { if (!o) { params.delete('source'); setParams(params, { replace: true }); } }}
        title={source ? bi(source.source) : ''}
        meta={source?.syncedAt ? <>{t('Synced', 'آخر مزامنة')} <RelativeTime date={source.syncedAt} locale={lang} /></> : undefined}
        status={source?.stale ? <StatusText tone="warning">{t('Past its freshness target', 'تجاوز هدف التحديث')}</StatusText> : undefined}
        locale={lang}
      >
        {source && (
          <div className="flex flex-col gap-s4">
            <blockquote dir="auto" className="m-0 text-body text-fg-primary">{source.passage ? bi(source.passage) : ''}</blockquote>
            {source.masked && <p className="m-0 text-caption text-fg-secondary">{t('Personal data masked: IBAN and national ID.', 'أُخفيت البيانات الشخصية: الآيبان ورقم الهوية.')}</p>}
            <Link href="https://sap.riyadhfinance.sa/fiori" external newTabLabel={t('opens in a new tab', 'يفتح في علامة تبويب جديدة')}>{t('Open in the source system', 'فتح في النظام المصدر')}</Link>
          </div>
        )}
      </Sheet>
    </div>
  );
}

/** Edit then approve: fields editable, DiffView of the person's edits against the agent's proposal. */
function EditSheet({ d, onClose, onDone }: { d: Decision; onClose: () => void; onDone: () => Promise<unknown> }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const toast = useToast();
  const fields = d.editable ?? [{ key: 'note', label: { en: 'Note to the supplier', ar: 'ملاحظة للمورد' }, kind: 'text' as const, value: '' }];
  const [vals, setVals] = useState<Record<string, string | number>>(() => Object.fromEntries(fields.map((f) => [f.key, f.value])));
  const [busy, setBusy] = useState(false);
  const fmt = (f: (typeof fields)[number], v: string | number) => (f.kind === 'money' ? `SAR ${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2 })}` : String(v));
  const changed = fields.some((f) => vals[f.key] !== f.value);
  return (
    <Sheet
      open onOpenChange={(o) => { if (!o) onClose(); }}
      title={t('Edit then approve', 'تعديل ثم اعتماد')} meta={bi(d.title)} locale={lang}
      footer={<>
        <Button variant="primary" loading={busy} disabled={!changed} onClick={async () => {
          setBusy(true);
          await decide(d.id, { action: 'edit', edits: vals }, me);
          await onDone();
          setBusy(false);
          onClose();
          toast.show({ tone: 'success', message: t('Approved with your edits.', 'اعتُمد بتعديلاتك.'), undo: d.undo.available ? { onUndo: async () => { await undoDecision(d.id); await onDone(); } } : undefined });
        }}>{t('Approve with edits', 'اعتماد مع التعديلات')}</Button>
        <Button variant="ghost" onClick={onClose}>{t('Cancel', 'إلغاء')}</Button>
      </>}
    >
      <div className="flex flex-col gap-s5">
        {fields.map((f) => (
          <Field key={f.key} label={bi(f.label)} locale={lang}>
            {f.kind === 'money'
              ? <NumberInput value={Number(vals[f.key])} onValueChange={(v) => setVals({ ...vals, [f.key]: v ?? 0 })} format="money" locale={lang} />
              : f.kind === 'date'
                ? <Input type="text" inputMode="numeric" value={String(vals[f.key])} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
                : <Textarea value={String(vals[f.key])} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />}
          </Field>
        ))}
        <DiffView
          title={t("Agent's proposal and your edits", 'مقترح الوكيل وتعديلاتك')} layout="stacked" locale={lang}
          before={Object.fromEntries(fields.map((f) => [f.key, fmt(f, f.value)]))}
          after={Object.fromEntries(fields.map((f) => [f.key, fmt(f, vals[f.key])]))}
          fields={fields.map((f) => ({ key: f.key, label: bi(f.label) }))}
        />
      </div>
    </Sheet>
  );
}

/** Pass one item to a colleague allowed to decide it (M4.2). Separation of duties excludes the requester. */
function PassDialog({ d, onClose, onDone }: { d: Decision; onClose: () => void; onDone: (to: string) => Promise<unknown> }) {
  const t = useT();
  const lang = useLang();
  const me = useMe();
  const dir = useDirectory();
  const [to, setTo] = useState<string | null>(null);
  const [note, setNote] = useState('');
  return (
    <Dialog
      open onOpenChange={(o) => { if (!o) onClose(); }} locale={lang}
      title={t('Pass to a colleague', 'إحالة إلى زميل')}
      description={t('It leaves your inbox. You can take it back until they decide.', 'يخرج من واردك، ويمكنك استرجاعه ما لم يبت فيه.')}
      confirmLabel={t('Pass', 'إحالة')} confirmDisabled={!to}
      onConfirm={async () => { if (!to) return; await passItem(d.id, to, note); await onDone(to); }}
    >
      <div className="flex flex-col gap-s4">
        <PersonPicker
          label={t('Colleague', 'الزميل')} entries={dir} value={to} onValueChange={(v) => setTo(v as string | null)} locale={lang}
          exclude={[me, ...(d.requesterId ? [d.requesterId] : [])]}
          eligibility={(e) => {
            const p = person(e.id);
            if (!p || p.status !== 'active') return { allowed: false, reason: t('Not active', 'غير نشط') };
            if (p.teamId !== 't_fin') return { allowed: false, reason: t('Not an approver for Finance items', 'ليس معتمدًا لطلبات المالية') };
            if (d.risk === 'high' && !['p_sara', 'p_yousef'].includes(p.id)) return { allowed: false, reason: t("Can't approve high-risk payments", 'لا يعتمد الدفعات عالية المخاطر') };
            return { allowed: true };
          }}
        />
        <Field label={t('Note', 'ملاحظة')} optional locale={lang}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} autoGrow />
        </Field>
      </div>
    </Dialog>
  );
}
