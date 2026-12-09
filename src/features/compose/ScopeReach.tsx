import { useState } from 'react';
import {
  Button, Dialog, Field, InlineAlert, ListRow, Money, PersonPicker, Radio, RelativeTime, ScopePicker, Select, StatusText, Textarea, TextButton,
  type ScopeItem,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { useBi, useLang, useT } from '../../lib/i18n';
import { decideAccess, nameOwner, removeAccess, removeOutside, requestScope, setAutonomy, setEditors, setReach, withdrawScopeAsk } from './api';
import { RUNS } from './fixtures';
import type { AutonomyLevel, Reach, ScopeAsk } from './types';
import type { TabProps } from './Composite';
import { Facts, Section, useAct, useNames, useWords, useIn } from './ui';
import { useDirectory } from './Workflows';

const RANK: AutonomyLevel[] = ['suggest', 'ask', 'act_notify', 'act'];

type Ask = Pick<ScopeAsk, 'item' | 'itemType'>;

/** B25.5: request access from inside the builder; one open request per item. */
function RequestDialog({ wfId, ask, onClose }: { wfId: string; ask: Ask; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const act = useAct();
  const [reason, setReason] = useState('');
  const [days, setDays] = useState<'' | '7' | '14' | '30'>('');
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} locale={lang} title={t(`Request ${ask.item.en}`, `طلب ${ask.item.ar}`)}
      description={t('Your team admin decides. You can keep building meanwhile.', 'يقرر مسؤول فريقك، ويمكنك مواصلة البناء في الأثناء.')}
      confirmLabel={t('Send request', 'إرسال الطلب')} pendingLabel={t('Sending', 'جارٍ الإرسال')} confirmDisabled={!reason.trim()}
      onConfirm={async () => { await act(() => requestScope(wfId, { ...ask, reason: { en: reason, ar: reason }, days: days ? Number(days) : null }), t('Request sent.', 'أُرسل الطلب.')); onClose(); }}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Why it is needed', 'سبب الحاجة')}><Textarea autoGrow value={reason} onChange={(e) => setReason(e.target.value)} placeholder={bi(ask.item)} /></Field>
        <Field label={t('For how long', 'المدة')}>
          <Select width="full" value={days} onChange={(e) => setDays(e.target.value as typeof days)}>
            <option value="">{t('No end date', 'دون تاريخ انتهاء')}</option>
            <option value="7">{t('7 days', '7 أيام')}</option><option value="14">{t('14 days', '14 يومًا')}</option><option value="30">{t('30 days', '30 يومًا')}</option>
          </Select>
        </Field>
      </div>
    </Dialog>
  );
}

function AskState({ a }: { a: ScopeAsk }) {
  const t = useT();
  if (a.status === 'open') return <StatusText tone="neutral">{t('Waiting for team admin', 'بانتظار مسؤول الفريق')}</StatusText>;
  if (a.status === 'granted') return <StatusText tone="success">{a.endsAt ? t('Granted for a limited time', 'ممنوح لمدة محددة') : t('Granted', 'ممنوح')}</StatusText>;
  if (a.status === 'narrowed') return <StatusText tone="warning">{t('Granted, narrower', 'ممنوح بنطاق أضيق')}</StatusText>;
  if (a.status === 'declined') return <StatusText tone="danger">{t('Declined', 'مرفوض')}</StatusText>;
  return <StatusText tone="muted">{t('Withdrawn', 'مسحوب')}</StatusText>;
}

export function ScopeTab({ wf, canEdit, asks }: TabProps) {
  const t = useT();
  const inT = useIn();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const act = useAct();
  const dir = useDirectory();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [editors, setEd] = useState<string[]>(wf.editors);
  const tools = [...new Set(wf.steps.filter((s) => s.tool).map((s) => s.tool!))];
  const openAsk = (name: string) => asks.find((a) => a.item.en === name && a.status === 'open');
  const items: ScopeItem[] = [
    ...tools.map((tool) => ({ id: tool, type: (tool.includes('.') ? 'tool' : 'library') as ScopeItem['type'], name: tool, inScope: true })),
    { id: 'm_fast', type: 'model', name: 'Auton Fast', inScope: true, meta: [t('Default', 'الافتراضي')] },
    ...wf.outside.map((o) => { const a = openAsk(o.item.en); return { id: o.id, type: o.itemType as ScopeItem['type'], name: bi(o.item), inScope: false, meta: [bi(o.why)], requested: a ? t(`Requested ${new Date(a.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`, `طُلب ${new Date(a.at).toLocaleDateString('ar-SA-u-nu-latn', { day: 'numeric', month: 'short' })}`) : undefined }; }),
    { id: 'x_payroll_db', type: 'data', name: t('Payroll records', 'سجلات الرواتب'), inScope: false, blocked: true },
  ];
  const [picked, setPicked] = useState<string[]>(items.filter((i) => i.inScope).map((i) => i.id));
  return (
    <div className="flex flex-col gap-s6">
      {wf.outside.length > 0 && (
        <Section first title={t('Outside your scope', 'خارج نطاقك')} id="outside" count={wf.outside.length}>
          <p className="m-0 text-body-sm text-fg-secondary">{t('These stay in the draft but block release until they are granted or removed.', 'تبقى في المسودة لكنها تمنع الإصدار حتى تُمنح أو تُزال.')}</p>
          <ul className="m-0 flex list-none flex-col p-0">
            {wf.outside.map((o) => {
              const a = openAsk(o.item.en);
              return (
                <ListRow key={o.id} locale={lang} title={bi(o.item)} meta={[bi(o.why), t(`Used by ${o.usedBy.en}`, `تستخدمه ${o.usedBy.ar}`)]}
                  trailing={canEdit ? <span className="inline-flex items-center gap-s4">
                    {a ? <StatusText tone="neutral">{t('Requested', 'مطلوب')}</StatusText> : <TextButton onClick={() => setAsk({ item: o.item, itemType: o.itemType })}>{t('Request access', 'طلب الوصول')}</TextButton>}
                    <TextButton tone="muted" onClick={() => act(() => removeOutside(wf.id, o.id), t('Removed from the draft.', 'أُزيل من المسودة.'))}>{t('Remove', 'إزالة')}</TextButton>
                  </span> : undefined} />
              );
            })}
          </ul>
        </Section>
      )}

      <Section first={!wf.outside.length} title={t('What it uses', 'ما يستخدمه')} id="uses">
        <ScopePicker label={t('Tools, knowledge and models', 'الأدوات والمعرفة والنماذج')} locale={lang} items={items} types={['tool', 'library', 'model', 'data']} value={picked} onValueChange={canEdit ? setPicked : () => undefined}
          onRequestAccess={canEdit ? (i) => setAsk({ item: { en: i.name, ar: i.name }, itemType: i.type as Ask['itemType'] }) : undefined} />
      </Section>

      <Section title={t('Your requests', 'طلباتك')} id="asks" count={asks.length}>
        {asks.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('No requests.', 'لا طلبات.')}</p> : (
          <ul className="m-0 flex list-none flex-col p-0">
            {asks.map((a) => (
              <ListRow key={a.id} locale={lang} title={bi(a.item)}
                meta={[
                  a.outcome ? bi(a.outcome) : bi(a.reason),
                  a.endsAt ? <span key="e">{t('Ends', 'ينتهي')} {inT(a.endsAt)}{a.loses ? t(`, then loses ${a.loses.en}`, `، ثم يفقد ${a.loses.ar}`) : ''}</span> : <RelativeTime key="a" date={a.at} locale={lang} tone="inherit" />,
                ]}
                trailing={<span className="inline-flex items-center gap-s4"><AskState a={a} />
                  {a.status === 'open' && canEdit && <TextButton tone="muted" onClick={() => act(() => withdrawScopeAsk(a.id), t('Request withdrawn.', 'سُحب الطلب.'))}>{t('Withdraw', 'سحب')}</TextButton>}</span>} />
            ))}
          </ul>
        )}
      </Section>

      <Section title={t('Autonomy per action', 'الاستقلالية لكل إجراء')} id="autonomy">
        <ul className="m-0 flex list-none flex-col p-0">
          {wf.autonomy.map((a) => {
            const cap = RANK[Math.min(RANK.indexOf(a.ceiling), RANK.indexOf(a.ownerChoice))];
            const over = RANK.indexOf(a.setting) > RANK.indexOf(cap);
            return (
              <ListRow key={a.id} locale={lang} title={bi(a.action)}
                meta={[<bdi key="t" dir="ltr" className="font-mono">{a.tool}</bdi>, a.ceiling === cap ? t(`Policy allows up to ${w.autonomy[a.ceiling]}`, `تسمح السياسة حتى ${w.autonomy[a.ceiling]}`) : t(`Owner allows up to ${w.autonomy[a.ownerChoice]}`, `يسمح المالك حتى ${w.autonomy[a.ownerChoice]}`),
                  ...(over ? [<StatusText key="o" tone="danger">{t('Above what is allowed. Lower it to release.', 'أعلى من المسموح، فاخفضه للإصدار.')}</StatusText>] : [])]}
                trailing={<Select aria-label={t(`Autonomy for ${a.action.en}`, `الاستقلالية لـ ${a.action.ar}`)} value={a.setting} disabled={!canEdit}
                  onChange={(e) => act(() => setAutonomy(wf.id, a.id, e.target.value as AutonomyLevel), t('Saved.', 'حُفظ.'))}>
                  {RANK.map((r) => <option key={r} value={r} disabled={RANK.indexOf(r) > RANK.indexOf(cap) && r !== a.setting}>{w.autonomy[r]}</option>)}
                </Select>} />
            );
          })}
        </ul>
      </Section>

      <Section title={t('Who can edit', 'من يمكنه التعديل')} id="editors">
        <Facts rows={[[t('Builder', 'المنشئ'), n.person(wf.builderId)]]} />
        <Field label={t('Editors', 'المحررون')} hint={t('Editors need the builder role and stay within their own scope.', 'يلزم المحررين دور البناء، ويبقون ضمن نطاقهم.')}>
          <PersonPicker multiple entries={dir} value={editors} onValueChange={(v) => setEd(v as string[])} exclude={[wf.builderId]} locale={lang} disabled={!canEdit} />
        </Field>
        {canEdit && editors.join() !== wf.editors.join() && <div><Button variant="secondary" size="sm" onClick={() => act(() => setEditors(wf.id, editors), t('Editors saved.', 'حُفظ المحررون.'))}>{t('Save editors', 'حفظ المحررين')}</Button></div>}
      </Section>
      {ask && <RequestDialog wfId={wf.id} ask={ask} onClose={() => setAsk(null)} />}
    </div>
  );
}

export function ReachTab({ wf, canEdit, requests }: TabProps) {
  const t = useT();
  const inT = useIn();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const act = useAct();
  const dir = useDirectory();
  const { user } = useSession();
  const [owner, setOwner] = useState<string | null>(wf.ownerId);
  const [reach, setR] = useState<Reach>(wf.reachRequest?.reach ?? wf.reach);
  const isOwner = wf.ownerId === user?.id;
  const reqs = requests.filter((r) => r.agentId === wf.agentId);
  return (
    <div className="flex flex-col gap-s6">
      {wf.plannedChange && (
        <InlineAlert tone="warning" locale={lang} message={t(`${wf.plannedChange.what.en}. It will lose: ${wf.plannedChange.loses.map((l) => l.en).join(', ')}.`, `${wf.plannedChange.what.ar}. سيفقد: ${wf.plannedChange.loses.map((l) => l.ar).join('، ')}.`)} />
      )}
      <Section first title={t('Owner', 'المالك')} id="owner">
        {wf.ownerId && wf.ownerAccepted ? (
          <Facts rows={[[t('Owner', 'المالك'), n.person(wf.ownerId)], [t('Answers for', 'مسؤول عن'), t('Every run, the contracts and who can use it', 'كل تشغيل، والعقود، ومن يمكنه الاستخدام')]]} />
        ) : (
          <div className="flex flex-col gap-s4">
            <StatusText tone="warning">{wf.ownerId ? t(`Waiting for ${n.person(wf.ownerId)} to accept. It can't be released until then.`, `بانتظار قبول ${n.person(wf.ownerId)}، ولا يمكن إصداره قبل ذلك.`) : t("No owner. It can't be released without one.", 'لا مالك، ولا يمكن إصداره دون مالك.')}</StatusText>
            {canEdit && (
              <div className="flex flex-wrap items-end gap-s3">
                <Field label={t('Owner', 'المالك')}><PersonPicker entries={dir} value={owner} onValueChange={(v) => setOwner(v as string | null)} locale={lang} /></Field>
                <Button variant="secondary" disabled={!owner || owner === wf.ownerId} onClick={() => act(() => nameOwner(wf.id, owner!), t(`Asked ${n.person(owner)} to own it.`, `طُلب من ${n.person(owner)} تولّي ملكيته.`))}>{t('Ask to own', 'طلب الملكية')}</Button>
              </div>
            )}
          </div>
        )}
      </Section>

      <Section title={t('Who it reaches', 'من يصل إليه')} id="reach">
        <Field as="group" label={t('Available to', 'متاح لـ')} hint={t('Wider reach needs approval at release.', 'الوصول الأوسع يحتاج موافقة عند الإصدار.')}>
          <Radio value={reach} disabled={!canEdit && !isOwner} onValueChange={(v) => setR(v as Reach)}
            options={(['own', 'team', 'org'] as Reach[]).map((r) => ({ value: r, label: w.reach[r] }))} />
        </Field>
        {wf.reachRequest && <StatusText tone={wf.reachRequest.status === 'declined' ? 'danger' : 'neutral'}>
          {wf.reachRequest.status === 'pending' ? t(`Approval requested for ${w.reach[wf.reachRequest.reach]}`, `طُلبت الموافقة على ${w.reach[wf.reachRequest.reach]}`) : t(`Declined: ${wf.reachRequest.reason?.en ?? ''}`, `رُفض: ${wf.reachRequest.reason?.ar ?? ''}`)}</StatusText>}
        {(canEdit || isOwner) && reach !== (wf.reachRequest?.reach ?? wf.reach) && (
          <div><Button variant="secondary" size="sm" onClick={() => act(() => setReach(wf.id, reach), reach === 'own' ? t('Reach saved.', 'حُفظ الوصول.') : t('Approval requested.', 'طُلبت الموافقة.'))}>
            {reach === 'own' ? t('Save', 'حفظ') : t('Request approval', 'طلب الموافقة')}</Button></div>
        )}
      </Section>

      <Section title={t('Who can use it', 'من يمكنه الاستخدام')} id="access" count={wf.access.length}>
        <ul className="m-0 flex list-none flex-col p-0">
          {wf.access.map((a) => (
            <ListRow key={a.id} locale={lang} title={a.kind === 'group' ? n.group(a.id) : n.person(a.id)} meta={[bi(a.via), <RelativeTime key="s" date={a.since} locale={lang} tone="inherit" />]}
              trailing={isOwner || canEdit ? <TextButton tone="muted" onClick={() => act(() => removeAccess(wf.id, a.id), t('Access removed.', 'أُزيل الوصول.'))}>{t('Remove', 'إزالة')}</TextButton> : undefined} />
          ))}
        </ul>
      </Section>

      {reqs.length > 0 && (
        <Section title={t('Access requests', 'طلبات الوصول')} id="requests" count={reqs.filter((r) => r.status === 'open').length}>
          <ul className="m-0 flex list-none flex-col p-0">
            {reqs.map((r) => (
              <ListRow key={r.id} locale={lang} title={n.person(r.personId)}
                meta={[bi(r.reason), r.status === 'open' && r.deputyAt ? (new Date(r.deputyAt) < new Date() ? t('Now with the deputy', 'لدى النائب الآن') : <span key="d">{t('Goes to the deputy', 'يذهب إلى النائب')} {inT(r.deputyAt)}</span>) : <RelativeTime key="a" date={r.at} locale={lang} tone="inherit" />]}
                trailing={r.status !== 'open' ? <StatusText tone={r.status === 'approved' ? 'success' : 'muted'}>{r.status === 'approved' ? t('Approved', 'معتمد') : t('Declined', 'مرفوض')}</StatusText>
                  : isOwner ? <span className="inline-flex gap-s4"><TextButton onClick={() => act(() => decideAccess(r.id, true), t('Access approved.', 'اعتُمد الوصول.'))}>{t('Approve', 'اعتماد')}</TextButton><TextButton tone="muted" onClick={() => act(() => decideAccess(r.id, false), t('Declined.', 'رُفض.'))}>{t('Decline', 'رفض')}</TextButton></span>
                    : <StatusText tone="neutral">{t('Waiting for owner', 'بانتظار المالك')}</StatusText>} />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

export function RunsTab({ wf }: TabProps) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const runs = RUNS.filter((r) => r.workflowId === wf.id);
  const tone = (s: string) => (s === 'failed' || s === 'limit-reached' ? 'danger' : s === 'completed' ? 'success' : s === 'cancelled' ? 'muted' : s.startsWith('waiting') ? 'warning' : 'neutral') as 'danger';
  const label: Record<string, [string, string]> = {
    running: ['Running', 'قيد التشغيل'], 'waiting-approval': ['Waiting for a person', 'بانتظار شخص'], 'waiting-connector': ['Waiting for a system', 'بانتظار نظام'], paused: ['Paused', 'متوقف مؤقتًا'],
    failed: ['Failed', 'تعثّر'], completed: ['Completed', 'اكتمل'], 'limit-reached': ['Limit reached', 'بلغ الحد'], cancelled: ['Stopped', 'أُوقف'],
  };
  if (!runs.length) return <p className="m-0 text-body-sm text-fg-tertiary">{t('No runs yet.', 'لا تشغيلات بعد.')}</p>;
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {runs.map((r) => (
        <ListRow key={r.id} locale={lang} href={`/runs/${r.id}`} title={bi(r.title)}
          meta={[n.person(r.startedBy), <RelativeTime key="s" date={r.startedAt} locale={lang} tone="inherit" />, <Money key="c" amount={r.cost} locale={lang} />, `v${r.version}`]}
          trailing={<StatusText tone={tone(r.state)}>{t(label[r.state][0], label[r.state][1])}</StatusText>} />
      ))}
    </ul>
  );
}

