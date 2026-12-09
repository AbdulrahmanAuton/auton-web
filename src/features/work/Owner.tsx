import { useState } from 'react';
import { useParams } from 'react-router';
import { Ellipsis } from 'lucide-react';
import {
  Avatar, Button, IconButton, Dialog, Divider, ImpactSummary, InlineAlert, ListRow, Menu, Money, PageHeader, PersonPicker, ProgressMeter, RelativeTime, Select,
  Stat, StatusText, TextButton, useToast,
} from '@auton/ui';
import { agent as agentById } from '../../api/fixtures/agents';
import { person } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { cancelHandover, getOwned, handOver, listOwned, markChangeReviewed, pauseAgent, resumeAgent, setActionMode, setPeople } from './api';
import { isActive, Page, useDirectory, useMe, useNames, useRefresh, useRunState, useToInbox } from './shared';
import type { OwnedAgent } from './types';

/** M7: the agents this person owns. */
export function OwnedListScreen() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const q = useApi(['owned', me], () => listOwned(me));
  return (
    <Page title={t('My agents', 'وكلائي')} width="reading">
      <PageHeader title={t('My agents', 'وكلائي')} />
      <div className="mt-s6">
        <Async q={q} what={{ en: 'your agents', ar: 'وكلاؤك' }} isEmpty={(d) => d.length === 0}
          empty={{ kind: 'first-use', title: t('You own no agents', 'لا تملك أي وكيل'), description: t('Agents handed over to you appear here.', 'تظهر هنا الوكلاء التي تُسلَّم إليك.') }}>
          {(list) => (
            <ul className="m-0 flex list-none flex-col gap-s1 p-0">
              {list.map((o) => {
                const ag = agentById(o.agentId);
                if (!ag) return null;
                return (
                  <ListRow key={o.agentId} locale={lang} href={`/agents/${o.agentId}`}
                    leading={<Avatar kind="agent" agentId={ag.id} name={bi(ag.name)} decorative />}
                    title={bi(ag.name)}
                    meta={[t(`Version ${ag.version}`, `الإصدار ${ag.version}`), <span key="s"><Money amount={o.spend} locale={lang} /> {t('of', 'من')} <Money amount={o.budget} locale={lang} /></span>]}
                    trailing={<OwnedStatus o={o} />}
                  />
                );
              })}
            </ul>
          )}
        </Async>
      </div>
    </Page>
  );
}

function OwnedStatus({ o }: { o: OwnedAgent }) {
  const t = useT();
  if (o.status === 'stopped-by-admin') return <StatusText tone="danger">{t('Stopped by an admin', 'أوقفه المسؤول')}</StatusText>;
  if (o.status === 'paused') return <StatusText tone="warning">{t('Paused', 'متوقف مؤقتًا')}</StatusText>;
  if (o.staffAlert) return <StatusText tone="warning">{t('Needs a reviewer', 'يحتاج مراجعًا')}</StatusText>;
  return <StatusText tone="success">{t('Active', 'نشط')}</StatusText>;
}

/** M7 owner view: health, runs, decisions, spend, people, action levels, changes, pause and handover. */
export function OwnedAgentScreen() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const ag = agentById(id);
  const name = ag ? bi(ag.name) : t('Agent', 'وكيل');
  const q = useApi(['owned-agent', id], () => getOwned(id));
  return (
    <Page title={name} breadcrumbs={[{ label: t('My agents', 'وكلائي'), href: '/agents' }, { label: name }]} width="wide">
      <Async q={q} what={{ en: 'this agent', ar: 'هذا الوكيل' }}>{(d) => <OwnerBody d={d} name={name} />}</Async>
    </Page>
  );
}

type OwnedData = Awaited<ReturnType<typeof getOwned>>;

function OwnerBody({ d, name }: { d: OwnedData; name: string }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const names = useNames();
  const dir = useDirectory();
  const toast = useToast();
  const refresh = useRefresh();
  const runState = useRunState();
  const toInbox = useToInbox();
  const o = d.owned;
  const ag = agentById(o.agentId);
  const reload = () => refresh('owned-agent', 'owned', 'ask-agents');
  const [pause, setPause] = useState(false);
  const [people, setPeopleOpen] = useState(false);
  const [hand, setHand] = useState(false);
  const [reviewer, setReviewer] = useState<string | null>(o.reviewerId && !o.staffAlert ? o.reviewerId : null);
  const [deputy, setDeputy] = useState<string | null>(o.deputyId ?? null);
  const [to, setTo] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const active = d.runs.filter(isActive);
  const waiting = d.decisions.filter((x) => ['waiting', 'stale', 'escalated'].includes(x.status));
  const order = { log: 0, notify: 1, approve: 2 } as const;

  const primary = o.status === 'stopped-by-admin' ? undefined
    : o.status === 'paused' ? <Button variant="primary" onClick={async () => { await resumeAgent(o.agentId); await reload(); toast.show({ tone: 'success', message: t('Resumed. New runs can start.', 'استُؤنف، ويمكن بدء تشغيلات جديدة.') }); }}>{t('Resume', 'استئناف')}</Button>
      : <Button variant="secondary" data-pause onClick={() => setPause(true)}>{t('Pause', 'إيقاف مؤقت')}</Button>;

  return (
    <div className="flex flex-col gap-s6">
      <PageHeader
        leading={<Avatar kind="agent" size="lg" agentId={o.agentId} name={name} decorative />}
        title={name}
        description={ag ? bi(ag.purpose) : undefined}
        actions={<>
          {primary}
          <Menu align="end" trigger={<IconButton icon={Ellipsis} label={t('More actions', 'إجراءات أخرى')} />} items={[
            { label: t('Reviewer and deputy', 'المراجع والنائب'), onSelect: () => setPeopleOpen(true) },
            { label: t('Hand over ownership', 'نقل الملكية'), onSelect: () => setHand(true), disabled: !!o.handover && o.handover.state === 'pending', reason: t('A handover is pending', 'نقل الملكية قيد الانتظار') },
            { label: t('Open in the builder', 'افتح في أداة البناء'), href: `/build/agents/${o.agentId}` },
          ]} />
        </>}
        facts={[
          { label: t('Status', 'الحالة'), value: <OwnedStatus o={o} /> },
          { label: t('Version', 'الإصدار'), value: ag?.version ?? '', numeric: true },
          { label: t('Reviewer', 'المراجع'), value: o.reviewerId ? names.person(o.reviewerId) : t('None', 'لا أحد') },
          { label: t('Deputy', 'النائب'), value: o.deputyId ? names.person(o.deputyId) : t('None', 'لا أحد') },
        ]}
      />

      {o.status === 'stopped-by-admin' && o.stoppedBy && (
        <InlineAlert tone="danger" locale={lang}
          message={<>{t(`Stopped by ${names.person(o.stoppedBy.personId)}`, `أوقفه ${names.person(o.stoppedBy.personId)}`)} <RelativeTime date={o.stoppedBy.at} locale={lang} tone="inherit" />. {bi(o.stoppedBy.reason)} {t('Only an admin can start it again.', 'لا يعيد تشغيله إلا المسؤول.')}</>}
          action={{ label: t(`Message ${names.first(o.stoppedBy.personId)}`, `مراسلة ${names.first(o.stoppedBy.personId)}`), onSelect: () => toast.show({ message: t('Message sent.', 'أُرسلت الرسالة.') }) }} />
      )}
      {o.status === 'paused' && o.pausedAt && (
        <InlineAlert tone="warning" locale={lang} message={<>{t('Paused', 'متوقف مؤقتًا')} <RelativeTime date={o.pausedAt} locale={lang} tone="inherit" />. {t('Waiting decisions are held.', 'القرارات المنتظرة معلّقة.')}</>} />
      )}
      {o.staffAlert && (
        <InlineAlert tone="warning" locale={lang} message={bi(o.staffAlert.text)} action={{ label: t('Choose a reviewer', 'اختر مراجعًا'), onSelect: () => setPeopleOpen(true) }} />
      )}
      {o.handover && (
        <InlineAlert tone={o.handover.state === 'pending' ? 'neutral' : 'warning'} locale={lang}
          message={o.handover.state === 'pending'
            ? <>{t(`Handover to ${names.person(o.handover.toId)} is waiting for them to accept. Expires`, `نقل الملكية إلى ${names.person(o.handover.toId)} بانتظار قبوله. تنتهي صلاحيته`)} <RelativeTime date={o.handover.expiresAt} locale={lang} tone="inherit" />. {t('You stay the owner until then.', 'تبقى المالك حتى ذلك الحين.')}</>
            : <>{t(`${names.person(o.handover.toId)} declined the handover.`, `رفض ${names.person(o.handover.toId)} نقل الملكية.`)} {o.handover.reason ? bi(o.handover.reason) : ''}</>}
          action={o.handover.state === 'pending' ? { label: t('Cancel handover', 'إلغاء النقل'), onSelect: async () => { await cancelHandover(o.agentId); await reload(); } } : undefined} />
      )}

      <section aria-labelledby="health-h" className="flex flex-col gap-s4">
        <h2 id="health-h" className="m-0 font-display text-heading">{t('Health, last 30 days', 'الأداء، آخر 30 يومًا')}</h2>
        <div className="grid gap-s5 min-[720px]:grid-cols-3">
          <Stat label={t('Approved without edits', 'اعتُمد دون تعديل')} value={Math.round(o.approvedShare * 100)} format="percent" trend={o.qualityTrend} locale={lang} />
          <Stat label={t('Decisions', 'القرارات')} value={o.decisions30d} locale={lang} note={o.corrections ? t(`${o.corrections} corrected by people`, `صحّح الناس ${o.corrections} منها`) : undefined} />
          <Stat label={t('Spend', 'الإنفاق')} value={o.spend} format="money" trend={o.spendTrend} locale={lang} />
        </div>
        <ProgressMeter label={t('Monthly budget', 'الميزانية الشهرية')} total={o.budget} measure="money" locale={lang}
          parts={[{ key: 'spent', label: t('Spent', 'المصروف'), count: o.spend, tone: o.spend / o.budget > 0.8 ? 'warning' : 'success' }]} />
      </section>

      <Divider spacing="none" />
      <div className="grid gap-s6 min-[1100px]:grid-cols-2">
        <section aria-labelledby="runs-h" className="flex flex-col gap-s2">
          <h2 id="runs-h" className="m-0 font-display text-heading">{t('Runs', 'التشغيلات')} <span className="text-fg-secondary tabular-nums">{active.length}</span></h2>
          {d.runs.length === 0 ? <p className="m-0 text-body-sm text-fg-secondary">{t('No runs yet', 'لا تشغيلات بعد')}</p> : (
            <ul className="m-0 flex list-none flex-col p-0">
              {d.runs.slice(0, 5).map((r) => { const s = runState(r); return (
                <ListRow key={r.id} density="compact" locale={lang} href={`/work/${r.id}`} title={bi(r.title)}
                  meta={[names.person(r.startedBy), <RelativeTime key="t" date={r.startedAt} locale={lang} tone="inherit" />]}
                  trailing={<StatusText tone={s.tone} pulse={s.pulse}>{s.label}</StatusText>} />
              ); })}
            </ul>
          )}
        </section>
        <section aria-labelledby="dec-h" className="flex flex-col gap-s2">
          <h2 id="dec-h" className="m-0 font-display text-heading">{t('Decisions waiting', 'قرارات بالانتظار')} <span className="text-fg-secondary tabular-nums">{waiting.length}</span></h2>
          {waiting.length === 0 ? <p className="m-0 text-body-sm text-fg-secondary">{t('Nothing waiting', 'لا شيء بالانتظار')}</p> : (
            <ul className="m-0 flex list-none flex-col p-0">
              {waiting.map((x) => { const i = toInbox(x); return (
                <ListRow key={x.id} density="compact" locale={lang} href={`/decisions/${x.id}`} title={i.title}
                  meta={[t(`With ${names.person(x.approverId)}`, `لدى ${names.person(x.approverId)}`)]}
                  trailing={<RelativeTime date={x.dueAt} tense="future" locale={lang} />} />
              ); })}
            </ul>
          )}
        </section>
      </div>

      <Divider spacing="none" />
      <section aria-labelledby="act-h" className="flex flex-col gap-s2">
        <h2 id="act-h" className="m-0 font-display text-heading">{t('What it may do alone', 'ما يمكنه فعله وحده')}</h2>
        <ul className="m-0 flex list-none flex-col p-0">
          {o.actions.map((a) => (
            <ListRow key={a.id} locale={lang} title={bi(a.label)}
              meta={a.adminMin !== 'log' ? [t(`Your admin requires at least ${a.adminMin === 'approve' ? 'approval' : 'a notice'}`, `يشترط المسؤول ${a.adminMin === 'approve' ? 'الاعتماد' : 'الإشعار'} على الأقل`)] : undefined}
              trailing={
                <Select aria-label={t(`Level for ${bi(a.label)}`, `مستوى ${bi(a.label)}`)} value={a.mode} disabled={saving === a.id || o.status === 'stopped-by-admin'}
                  onChange={async (e) => { setSaving(a.id); await setActionMode(o.agentId, a.id, e.target.value as typeof a.mode); await reload(); setSaving(null); toast.show({ tone: 'success', message: t('Saved. Applies to new runs.', 'حُفظ، ويسري على التشغيلات الجديدة.') }); }}>
                  {(['log', 'notify', 'approve'] as const).map((m) => (
                    <option key={m} value={m} disabled={order[m] < order[a.adminMin]}>{m === 'log' ? t('Log only', 'تسجيل فقط') : m === 'notify' ? t('Notify me', 'أشعرني') : t('Ask for approval', 'اطلب الاعتماد')}</option>
                  ))}
                </Select>
              } />
          ))}
        </ul>
      </section>

      {o.changes.length > 0 && (
        <>
          <Divider spacing="none" />
          <section aria-labelledby="chg-h" className="flex flex-col gap-s2">
            <h2 id="chg-h" className="m-0 font-display text-heading">{t('Tool and source changes', 'تغييرات الأدوات والمصادر')}</h2>
            <ul className="m-0 flex list-none flex-col p-0">
              {o.changes.map((c) => (
                <ListRow key={c.id} locale={lang} title={bi(c.text)} meta={[<RelativeTime key="t" date={c.at} locale={lang} tone="inherit" />]}
                  trailing={c.reviewed ? <StatusText tone="muted">{t('Reviewed', 'تمت مراجعته')}</StatusText> : undefined}
                  actions={c.reviewed ? undefined : <TextButton onClick={async () => { await markChangeReviewed(o.agentId, c.id); await reload(); }}>{t('Mark reviewed', 'تعليم كمراجَع')}</TextButton>} />
              ))}
            </ul>
          </section>
        </>
      )}

      <Dialog open={pause} onOpenChange={setPause} tone="danger" locale={lang}
        title={t(`Pause ${name}?`, `إيقاف ${name} مؤقتًا؟`)}
        description={t('New runs stop starting. Runs in progress finish their current step and wait. You can resume any time.', 'تتوقف التشغيلات الجديدة، وتُكمل الجارية خطوتها الحالية ثم تنتظر. يمكنك الاستئناف في أي وقت.')}
        confirmLabel={t('Pause agent', 'إيقاف الوكيل مؤقتًا')} cancelLabel={t('Keep running', 'متابعة التشغيل')}
        onConfirm={async () => { await pauseAgent(o.agentId); await reload(); toast.show({ message: t('Paused. People who use it are told.', 'أُوقف مؤقتًا، وأُبلغ مستخدموه.') }); }}>
        <ImpactSummary heading={false} density="inline" locale={lang} items={[
          { kind: 'runs', direction: 'pause', count: active.length },
          { kind: 'decisions', direction: 'pause', count: waiting.length },
          { kind: 'people', direction: 'affected', count: 14 },
        ]} />
      </Dialog>

      <Dialog open={people} onOpenChange={setPeopleOpen} locale={lang}
        title={t('Reviewer and deputy', 'المراجع والنائب')}
        description={t('The reviewer checks changes before they publish. The deputy owns it while you are away.', 'يراجع المراجع التغييرات قبل نشرها، ويتولى النائب الملكية أثناء غيابك.')}
        confirmLabel={t('Save', 'حفظ')} confirmDisabled={!reviewer}
        onConfirm={async () => { await setPeople(o.agentId, reviewer ?? undefined, deputy ?? undefined); await reload(); toast.show({ tone: 'success', message: t('Saved.', 'حُفظ.') }); }}>
        <div className="flex flex-col gap-s4">
          <PersonPicker label={t('Reviewer', 'المراجع')} entries={dir} value={reviewer} onValueChange={(v) => setReviewer(v as string | null)} exclude={[me]} locale={lang}
            eligibility={(e) => { const p = person(e.id); return p && p.status === 'active' ? { allowed: true } : { allowed: false, reason: t('Not active', 'غير نشط') }; }} />
          <PersonPicker label={t('Deputy', 'النائب')} entries={dir} value={deputy} onValueChange={(v) => setDeputy(v as string | null)} exclude={[me]} locale={lang}
            eligibility={(e) => { const p = person(e.id); return p && p.status === 'active' ? { allowed: true } : { allowed: false, reason: t('Not active', 'غير نشط') }; }} />
        </div>
      </Dialog>

      <Dialog open={hand} onOpenChange={setHand} locale={lang}
        title={t(`Hand over ${name}?`, `نقل ملكية ${name}؟`)}
        description={t('They must accept within 7 days. You stay the owner until they do.', 'يجب أن يقبل خلال 7 أيام، وتبقى المالك حتى ذلك الحين.')}
        confirmLabel={t('Send handover', 'إرسال طلب النقل')} confirmDisabled={!to}
        onConfirm={async () => { if (!to) return; await handOver(o.agentId, to); await reload(); toast.show({ message: t(`Sent to ${names.person(to)}.`, `أُرسل إلى ${names.person(to)}.`) }); }}>
        <PersonPicker label={t('New owner', 'المالك الجديد')} entries={dir} value={to} onValueChange={(v) => setTo(v as string | null)} exclude={[me]} locale={lang}
          eligibility={(e) => { const p = person(e.id); if (!p || p.status !== 'active') return { allowed: false, reason: t('Not active', 'غير نشط') }; if (p.teamId !== ag?.teamId) return { allowed: false, reason: t('Not in the owning team', 'ليس من الفريق المالك') }; return { allowed: true }; }} />
      </Dialog>
    </div>
  );
}
