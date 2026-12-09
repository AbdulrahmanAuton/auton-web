import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, Settings2 } from 'lucide-react';
import {
  Avatar, Button, Checkbox, DataTable, Dialog, DiffView, Divider, EmptyState, FactsRow, Field, ImpactSummary, InlineAlert, LedgerTimeline, Link, ListRow,
  Money, PageHeader, RelativeTime, Resizable, Select, StatusText, Tabs, Textarea, useToast, type DataTableColumn, type LedgerEntry, useMediaQuery, WIDE,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { decideRequest, endException, extendException, getDurations, KEY, listExceptions, listRequests, setDurations } from './api';
import { AGENT, daysUntil, isForced, Section, useName, useRefresh, useWords, Who, useDiffWords } from './parts';
import type { GrantDurations, ScopeException, ScopeRequest } from './types';

type Tab = 'mine' | 'open' | 'decided' | 'ending';
const isOpen = (r: ScopeRequest) => r.state === 'waiting' || r.state === 'escalated';

/** P7: scope requests from builders and agents; approve with an end date, approve less, or decline with a reason. */
export function Requests() {
  const t = useT();
  const lang = useLang();
  const nav = useNavigate();
  const isWide = useMediaQuery(WIDE);
  const { id } = useParams();
  const { user, has } = useSession();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'mine';
  const q = useApi([KEY, 'requests'], listRequests);
  const durations = useApi([KEY, 'durations'], getDurations);
  const ex = useApi([KEY, 'exceptions'], listExceptions);
  const [durOpen, setDurOpen] = useState(false);
  const list = q.data ?? [];
  const mine = list.filter((r) => isOpen(r) && r.reviewerId === user?.id);
  const open = list.filter(isOpen);
  const decided = list.filter((r) => !isOpen(r));
  const ending = (ex.data ?? []).filter((x) => x.status === 'active' && daysUntil(x.endsAt) <= 30);
  const rows = tab === 'mine' ? mine : tab === 'open' ? open : decided;
  const selected = list.find((r) => r.id === id);
  const go = (rid: string) => nav({ pathname: `/access/requests/${rid}`, search: params.toString() });
  useEffect(() => {
    if (!id && isWide && rows.length && tab !== 'ending') nav({ pathname: `/access/requests/${rows[0].id}`, search: params.toString() }, { replace: true });
  }, [id, isWide, rows.length, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const listPane = (
    <Async q={q} what={{ en: 'scope requests', ar: 'طلبات النطاق' }} isEmpty={(d) => d.length === 0}
      empty={{ kind: 'cleared', title: t('No requests waiting.', 'لا توجد طلبات بانتظار القرار.') }}>
      {() => rows.length === 0
        ? <EmptyState kind="cleared" locale={lang} title={tab === 'mine' ? t('Nothing waits for you.', 'لا شيء بانتظارك.') : t('No requests here.', 'لا توجد طلبات هنا.')} action={tab === 'mine' && open.length ? { label: t('See all open', 'عرض كل المفتوحة'), onSelect: () => setParams({ tab: 'open' }), variant: 'text' } : undefined} />
        : <RequestList rows={rows} selectedId={id} onOpen={go} bleed={!isWide} />}
    </Async>
  );

  return (
    <Shell title={t('Scope requests', 'طلبات النطاق')} breadcrumbs={[{ label: t('Access', 'الوصول') }, { label: t('Scope requests', 'طلبات النطاق') }]}>
      {(!id || isWide) && (
        <>
          <PageHeader title={t('Scope requests', 'طلبات النطاق')}
            actions={has('admin') ? <Button variant="secondary" iconStart={Settings2} onClick={() => setDurOpen(true)}>{t('Durations', 'المدد')}</Button> : undefined} />
          <Tabs className="mt-s6" value={tab} label={t('Request views', 'عروض الطلبات')} onValueChange={(v) => { setParams({ tab: v }); if (v === 'ending') nav({ pathname: '/access/requests', search: `tab=${v}` }); }}
            items={[
              { value: 'mine', label: t('Waiting for me', 'بانتظاري'), count: mine.length },
              { value: 'open', label: t('All open', 'كل المفتوحة'), count: open.length },
              { value: 'decided', label: t('Decided', 'المحسومة') },
              { value: 'ending', label: t('Ending soon', 'ينتهي قريبًا'), count: ending.length },
            ]} />
        </>
      )}
      {isForced('partial') && <InlineAlert className="mt-s5" tone="warning" message={t('Impact unavailable for 2 requests. Try again.', 'الأثر غير متاح لطلبين. حاول مجددًا.')} />}
      <div className="mt-s5">
        {tab === 'ending' ? (
          <Async q={ex} what={{ en: 'grants ending soon', ar: 'الصلاحيات التي تنتهي قريبًا' }}>{() => <Ending rows={ending} />}</Async>
        ) : isWide ? (
          <Resizable side="start" defaultSize={420} min={320} max={560} storageKey="access-requests" handleLabel={t('Resize list', 'تغيير حجم القائمة')} locale={lang} panel={listPane}>
            <div className="min-w-0 ps-s6">
              {selected ? <RequestDetail r={selected} max={durations.data?.maxDays ?? 60} /> : q.data && <EmptyState kind="none-today" locale={lang} title={t('Pick a request to review.', 'اختر طلبًا لمراجعته.')} />}
            </div>
          </Resizable>
        ) : selected ? (
          <div className="flex flex-col gap-s4">
            <Link standalone href={`/access/requests?${params.toString()}`} onClick={(e) => { e.preventDefault(); nav({ pathname: '/access/requests', search: params.toString() }); }}>
              <ArrowLeft aria-hidden className="size-icon-sm rtl:-scale-x-100" strokeWidth={1.5} absoluteStrokeWidth />{t('Scope requests', 'طلبات النطاق')}
            </Link>
            <RequestDetail r={selected} max={durations.data?.maxDays ?? 60} page />
          </div>
        ) : listPane}
      </div>
      {durations.data && <DurationsDialog open={durOpen} onOpenChange={setDurOpen} value={durations.data} />}
    </Shell>
  );
}

/** Grouped by date like a mail list: Today, Yesterday, Earlier. */
function RequestList({ rows, selectedId, onOpen, bleed }: { rows: ScopeRequest[]; selectedId?: string; onOpen: (id: string) => void; bleed: boolean }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const w = useWords();
  const day = (iso: string) => { const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5); return d < 1 ? 0 : d < 2 ? 1 : 2; };
  const groups = [t('Today', 'اليوم'), t('Yesterday', 'أمس'), t('Earlier', 'سابقًا')];
  return (
    <div className={bleed ? 'flex flex-col gap-s4' : 'flex flex-col gap-s4 pe-s4'}>
      {groups.map((g, gi) => {
        const items = rows.filter((r) => day(r.createdAt) === gi);
        if (!items.length) return null;
        return (
          <section key={g} aria-label={g} className="flex flex-col gap-s1">
            <h2 className={`m-0 text-caption font-medium text-fg-tertiary ${bleed ? '' : 'px-s4'}`}>{g}</h2>
            <ul className="m-0 flex list-none flex-col p-0">
              {items.map((r) => (
                <ListRow key={r.id} density="compact" bleed={bleed} selected={r.id === selectedId} locale={lang} href={`/access/requests/${r.id}`}
                  onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); onOpen(r.id); }}
                  leading={r.requester.kind === 'agent'
                    ? <Avatar kind="agent" agentId={r.requester.id} size="sm" name={name(r.requester.id)} decorative />
                    : <Avatar size="sm" name={name(r.requester.id)} decorative />}
                  title={<span className="truncate"><bdi dir="auto">{bi(r.item)}</bdi></span>}
                  meta={[...(r.requester.kind === 'agent' ? [] : [name(r.requester.id)]), name(r.agentId), w.risk[r.risk]]}
                  trailing={<span className="flex flex-col items-end gap-s1"><RelativeTime date={r.createdAt} locale={lang} tone="inherit" className="text-caption text-fg-tertiary" />
                    {r.state === 'escalated' ? <StatusText tone="warning">{t('Moved to admins', 'نُقل إلى المسؤولين')}</StatusText> : !isOpen(r) ? <StateText r={r} /> : null}</span>} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function StateText({ r }: { r: ScopeRequest }) {
  const t = useT();
  const map = {
    waiting: <StatusText>{t('Waiting', 'بانتظار القرار')}</StatusText>,
    escalated: <StatusText tone="warning">{t('Moved to admins', 'نُقل إلى المسؤولين')}</StatusText>,
    approved: <StatusText tone="success">{t('Approved', 'تمت الموافقة')}</StatusText>,
    narrowed: <StatusText tone="success">{t('Approved with changes', 'موافقة بتعديل')}</StatusText>,
    declined: <StatusText tone="danger">{t('Declined', 'مرفوض')}</StatusText>,
    withdrawn: <StatusText tone="muted">{t('Closed', 'مغلق')}</StatusText>,
  };
  return map[r.state];
}

function RequestDetail({ r, max, page = false }: { r: ScopeRequest; max: number; page?: boolean }) {
  const H = page ? 'h1' : 'h2';
  const dw = useDiffWords();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const w = useWords();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const { user } = useSession();
  const asked = Math.min(r.days, max);
  const [days, setDays] = useState(asked);
  const [dialog, setDialog] = useState<null | 'narrow' | 'decline'>(null);
  const [note, setNote] = useState('');
  const [keep, setKeep] = useState<string[]>(['read']);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setDays(Math.min(r.days, max)); setNote(''); setTried(false); }, [r.id, max]); // eslint-disable-line react-hooks/exhaustive-deps
  const ag = AGENT(r.agentId)!;
  const own = r.requester.id === user?.id;
  const open = isOpen(r);
  const roleWord = { item_owner: t('item owner', 'مالك العنصر'), team_admin: t('team admin', 'مسؤول الفريق'), admin: t('admin', 'مسؤول') };
  const choices = [7, 14, 30, 60, 90].filter((d) => d <= max);
  if (!choices.includes(asked)) choices.push(asked);

  const decide = async (d: Parameters<typeof decideRequest>[1], msg: string) => {
    setBusy(true);
    try { await decideRequest(r.id, d, user?.id ?? 'p_noura'); refresh(); toast({ message: msg, tone: 'success' }); setDialog(null); }
    catch (e) { toast({ message: (e as Error).message === 'Already decided' ? t('Already decided by another reviewer.', 'حسمه مراجع آخر بالفعل.') : t("Couldn't save the decision. Nothing changed. Try again.", 'تعذّر حفظ القرار، ولم يتغير شيء. حاول مجددًا.'), tone: 'danger' }); throw e; }
    finally { setBusy(false); }
  };
  const history: LedgerEntry[] = [
    { id: 'c', at: r.createdAt, actor: { name: name(r.requester.id), kind: r.requester.kind }, sentence: t(`Asked for ${w.days(r.days)}`, `طلب لمدة ${w.days(r.days)}`), reason: bi(r.reason) },
    ...(r.mergedCount ? [{ id: 'm', at: r.createdAt, sentence: t(`${r.mergedCount} later request for the same agent and item joined this one`, `انضم ${r.mergedCount} طلب لاحق للوكيل والعنصر نفسيهما إلى هذا الطلب`) }] : []),
    ...(r.itemOwnerId && r.reviewerRole !== 'item_owner' ? [{ id: 'o', at: new Date(new Date(r.createdAt).getTime() + 3600e3).toISOString(), actor: { name: name(r.itemOwnerId), kind: 'person' as const }, sentence: t('Item owner reviewed first and passed it on', 'راجعه مالك العنصر أولًا ثم مرّره') }] : []),
    ...(r.escalatedAt ? [{ id: 'e', at: r.escalatedAt, sentence: t('Moved to admins: Khalid Almutairi did not act within 2 days', 'نُقل إلى المسؤولين: لم يتصرف خالد المطيري خلال يومين') }] : []),
    ...(r.decidedAt ? [{ id: 'd', at: r.decidedAt, actor: r.decidedById ? { name: name(r.decidedById), kind: 'person' as const } : undefined, sentence: r.closedReason ? bi(r.closedReason) : t('Decided', 'حُسم'), reason: r.decisionNote ? bi(r.decisionNote) : undefined }] : []),
  ];

  return (
    <article aria-labelledby="rq-title" className="flex max-w-[880px] flex-col gap-s6 pb-s7">
      <header className="flex flex-col gap-s3">
        <H id="rq-title" className="m-0 font-display text-title-3 text-fg-primary">
          {t(`${name(r.requester.id)} asks for ${name(r.agentId)} to use ${bi(r.item)} for ${w.days(r.days)}`, `يطلب ${name(r.requester.id)} أن يستخدم ${name(r.agentId)} ${bi(r.item)} لمدة ${w.days(r.days)}`)}
        </H>
        <div className="flex flex-wrap items-center gap-x-s4 gap-y-s1">
          {r.state === 'waiting' && <StatusText detail={<RelativeTime date={r.createdAt} locale={lang} tone="inherit" />}>{r.reviewerId === user?.id ? t('Waiting for you', 'بانتظارك') : t(`Waiting for ${name(r.reviewerId)} (${roleWord[r.reviewerRole!]})`, `بانتظار ${name(r.reviewerId)} (${roleWord[r.reviewerRole!]})`)}</StatusText>}
          {r.state === 'escalated' && <StatusText tone="warning" detail={<RelativeTime date={r.escalatedAt!} locale={lang} tone="inherit" />}>{t('Moved to admins after 2 days', 'نُقل إلى المسؤولين بعد يومين')}</StatusText>}
          {!open && <StateText r={r} />}
          {r.mergedCount ? <span className="text-caption text-fg-tertiary">{t(`${r.mergedCount + 1} requests merged`, `دُمج ${r.mergedCount + 1} من الطلبات`)}</span> : null}
        </div>
      </header>

      <FactsRow emptyText={t('Not set', 'غير محدد')} facts={[
        { label: t('Agent owner', 'مالك الوكيل'), value: name(ag.ownerId) },
        { label: t('Item', 'العنصر'), value: w.kindOne[r.itemKind] },
        { label: t('Risk', 'المخاطر'), value: <StatusText tone={r.risk === 'high' ? 'warning' : 'neutral'}>{w.risk[r.risk]}</StatusText> },
        { label: t('Asked for', 'المدة المطلوبة'), value: w.days(r.days) },
      ]} />

      <Section id="why" level={3} tag={page ? 'h2' : undefined} title={t('Why the agent needs it', 'لماذا يحتاجه الوكيل')}>
        <p className="m-0 max-w-[68ch] text-body text-fg-primary"><bdi dir="auto">{bi(r.reason)}</bdi></p>
      </Section>

      {r.evidence && (
        <Section id="ev" level={3} tag={page ? 'h2' : undefined} title={t('Prepared by the agent', 'أعدّه الوكيل')}>
          <div className="flex items-center gap-s2 text-body-sm text-fg-secondary"><Avatar kind="agent" agentId={r.agentId} size="sm" name={name(r.agentId)} decorative />{t(`${name(r.agentId)} raised this after ${r.evidence.blocked} blocked runs`, `رفعه ${name(r.agentId)} بعد ${r.evidence.blocked} عمليات تشغيل محظورة`)}</div>
          <dl className="m-0 grid grid-cols-1 gap-x-s6 gap-y-s3 min-[720px]:grid-cols-[160px_minmax(0,1fr)]">
            <dt className="text-caption text-fg-tertiary">{t('Evidence', 'الأدلة')}</dt>
            <dd className="m-0 flex flex-wrap gap-x-s3 gap-y-s1">{r.evidence.runs.map((x) => <Link key={x} href={`/runs/${x}`}><bdi dir="ltr">{x}</bdi></Link>)}</dd>
            <dt className="text-caption text-fg-tertiary">{t('How sure', 'مدى التأكد')}</dt>
            <dd className="m-0 text-body-sm text-fg-primary">{bi(r.evidence.confidence)}</dd>
            <dt className="text-caption text-fg-tertiary">{t('Cost of blocked runs', 'تكلفة التشغيلات المحظورة')}</dt>
            <dd className="m-0 text-body-sm"><Money amount={r.evidence.cost} locale={lang} /></dd>
            <dt className="text-caption text-fg-tertiary">{t('Undo', 'التراجع')}</dt>
            <dd className="m-0 text-body-sm text-fg-primary">{t('Ends on its end date. End it early any time.', 'ينتهي في تاريخه، ويمكن إنهاؤه مبكرًا في أي وقت.')}</dd>
          </dl>
        </Section>
      )}

      {Object.keys(r.after).length > 0 && (
        <Section id="gain" level={3} tag={page ? 'h2' : undefined} title={t('What the agent would gain', 'ما الذي سيكسبه الوكيل')}>
          <DiffView before={dw.values(r.before)} after={dw.values(r.after)} fields={dw.fields(r.before, r.after)} layout="split" locale={lang} labels={{ before: t('Now', 'الآن'), after: t('If approved', 'عند الموافقة') }} />
          <ImpactSummary density="inline" heading={false} locale={lang} status={isForced('partial') ? 'partial' : 'ready'} items={[
            { kind: 'people', direction: 'gain', count: r.impact.people, text: t('through this agent', 'عبر هذا الوكيل') },
            { kind: 'runs', direction: 'affected', count: r.impact.runs },
            { kind: 'decisions', direction: 'affected', count: r.impact.decisions },
          ]} />
          <p className="m-0 text-caption text-fg-tertiary">{t('When it ends, runs finish their current step and stop using it.', 'عند انتهائه تكمل التشغيلات خطوتها الحالية ثم تتوقف عن استخدامه.')}</p>
        </Section>
      )}

      {open && own && <InlineAlert message={t('You asked for this. Another admin decides.', 'أنت مقدّم الطلب، ويقرّر فيه مسؤول آخر.')} />}
      {open && !own && (
        <>
          <Divider spacing="none" />
          <div className="flex flex-col gap-s4">
            <Field label={t('Approve until', 'الموافقة لمدة')} locale={lang} hint={r.days > max ? t(`Asked for ${w.days(r.days)}. Longest allowed is ${w.days(max)}.`, `طُلب ${w.days(r.days)}، وأطول مدة مسموحة ${w.days(max)}.`) : undefined} hintTone={r.days > max ? 'warning' : 'neutral'}>
              <Select value={String(days)} onChange={(e) => setDays(Number(e.target.value))}>{choices.sort((a, b) => a - b).map((d) => <option key={d} value={d}>{w.days(d)}</option>)}</Select>
            </Field>
            <div className="flex flex-wrap items-center gap-s3">
              <Button variant="primary" loading={busy} onClick={() => decide({ kind: 'approve', days }, t(`Approved for ${w.days(days)}`, `تمت الموافقة لمدة ${w.days(days)}`)).catch(() => {})}>{t('Approve', 'موافقة')}</Button>
              <Button variant="secondary" data-open="narrow" onClick={() => { setTried(false); setNote(''); setDialog('narrow'); }}>{t('Approve less', 'موافقة بنطاق أضيق')}</Button>
              <Button variant="ghost" data-open="decline" onClick={() => { setTried(false); setNote(''); setDialog('decline'); }}>{t('Decline', 'رفض')}</Button>
            </div>
          </div>
        </>
      )}
      {!open && r.decisionNote && <InlineAlert tone={r.state === 'declined' ? 'danger' : 'neutral'} message={bi(r.decisionNote)} />}

      <Section id="hist" level={3} tag={page ? 'h2' : undefined} title={t('History', 'السجل')}>
        <LedgerTimeline scope="assignment" heading={false} density="compact" entries={history} order="oldest" locale={lang} />
      </Section>

      <Dialog open={dialog === 'narrow'} onOpenChange={(o) => !o && setDialog(null)} locale={lang}
        title={t('Approve less than asked', 'الموافقة بأقل من المطلوب')} description={t('The requester sees what was asked and what was granted.', 'يرى مقدّم الطلب ما طلبه وما مُنح.')}
        confirmLabel={t('Approve less', 'موافقة بنطاق أضيق')} pendingLabel={t('Saving', 'جارٍ الحفظ')}
        onConfirm={async () => { setTried(true); if (!note.trim()) throw new Error('reason'); await decide({ kind: 'narrow', days, note: { en: note, ar: note }, keep }, t('Approved with changes', 'تمت الموافقة مع تعديل')); }}>
        <div className="flex flex-col gap-s4">
          <Field label={t('Grant only', 'منح فقط')} as="group" locale={lang}>
            <div className="flex flex-col gap-s2">
              <Checkbox label={t('Read instead of write', 'القراءة بدل الكتابة')} checked={keep.includes('read')} onCheckedChange={(c) => setKeep(c ? [...keep, 'read'] : keep.filter((k) => k !== 'read'))} />
              <Checkbox label={t('Runs started by the requester\'s team only', 'التشغيلات التي يبدؤها فريق مقدّم الطلب فقط')} checked={keep.includes('team')} onCheckedChange={(c) => setKeep(c ? [...keep, 'team'] : keep.filter((k) => k !== 'team'))} />
            </div>
          </Field>
          <Field label={t('For', 'لمدة')} locale={lang}>
            <Select value={String(Math.min(days, 7))} onChange={(e) => setDays(Number(e.target.value))}>{choices.filter((d) => d <= asked).map((d) => <option key={d} value={d}>{w.days(d)}</option>)}</Select>
          </Field>
          <Field label={t('Reason', 'السبب')} error={tried && !note.trim() ? t('Say why it is narrower.', 'اذكر سبب التضييق.') : undefined} locale={lang}>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </Dialog>
      <Dialog open={dialog === 'decline'} onOpenChange={(o) => !o && setDialog(null)} locale={lang}
        title={t(`Decline ${bi(r.item)}?`, `رفض ${bi(r.item)}؟`)} description={t('The requester and the agent owner see your reason.', 'يرى مقدّم الطلب ومالك الوكيل السبب.')}
        confirmLabel={t('Decline request', 'رفض الطلب')}
        onConfirm={async () => { setTried(true); if (!note.trim()) throw new Error('reason'); await decide({ kind: 'decline', note: { en: note, ar: note } }, t('Declined', 'رُفض')); }}>
        <Field label={t('Reason', 'السبب')} hint={t('Say what to use instead, if anything', 'اذكر البديل إن وُجد')} error={tried && !note.trim() ? t('Give a reason.', 'اكتب السبب.') : undefined} locale={lang}>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Dialog>
    </article>
  );
}

/** P7.5: temporary grants, exceptions and FDE access about to end; extend or end early. */
function Ending({ rows }: { rows: ScopeException[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const kind = { person: t('Exception', 'استثناء'), agent: t('Temporary grant', 'صلاحية مؤقتة'), fde: t('FDE access', 'وصول مهندس ميداني') };
  const columns: DataTableColumn<ScopeException>[] = [
    { id: 'holder', header: t('Holder', 'صاحبه'), width: 220, list: 'title', cell: (r) => <Who id={r.holder.id} kind={r.holder.kind === 'agent' ? 'agent' : 'person'} detail={kind[r.holder.kind]} /> },
    { id: 'item', header: t('Access', 'الوصول'), width: 260, list: 'meta', cell: (r) => <bdi dir="auto">{bi(r.item)}</bdi> },
    { id: 'by', header: t('Granted by', 'منحه'), width: 160, priority: 'low', list: 'none', cell: (r) => name(r.grantedById) },
    { id: 'told', header: t('Told', 'أُبلغ'), width: 160, priority: 'low', list: 'none', cell: (r) => r.notifiedAt ? <span className="text-fg-secondary">{t('Holder and granter', 'صاحبه ومانحه')}</span> : <span className="text-fg-tertiary">{t('7 days before', 'قبل 7 أيام')}</span> },
    { id: 'ends', header: t('Ends', 'ينتهي'), width: 150, list: 'trailing', sortValue: (r) => r.endsAt, cell: (r) => <StatusText tone={daysUntil(r.endsAt) <= 7 ? 'warning' : 'neutral'}><RelativeTime date={r.endsAt} locale={lang} tense="future" tone="inherit" /></StatusText> },
  ];
  if (!rows.length) return <EmptyState kind="cleared" locale={lang} title={t('Nothing ends in the next 30 days.', 'لا شيء ينتهي خلال 30 يومًا.')} />;
  return (
    <div className="flex flex-col gap-s3">
      <DataTable<ScopeException> label={t('Ending soon', 'ينتهي قريبًا')} columns={columns} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => bi(r.item)} paging="none" locale={lang} defaultSort={{ id: 'ends', direction: 'asc' }}
        rowActions={(r) => [
          { label: t('Extend 30 days', 'تمديد 30 يومًا'), onSelect: async () => { await extendException(r.id, 30); refresh(); toast({ message: t('Extended by 30 days', 'مُدد 30 يومًا') }); } },
          { type: 'separator' as const },
          { label: t('End now', 'إنهاء الآن'), tone: 'danger' as const, onSelect: async () => { await endException(r.id); refresh(); toast({ message: t('Ended. Runs finish their current step.', 'انتهى، وتكمل التشغيلات خطوتها الحالية.') }); } },
        ]} />
      <p className="m-0 text-caption text-fg-tertiary">{t('When access ends, runs finish or pause at their next step, never fail.', 'عند انتهاء الوصول تكمل التشغيلات أو تتوقف عند خطوتها التالية، ولا تفشل.')}</p>
    </div>
  );
}

/** P7.4: default and longest durations for exceptions and elevations. */
function DurationsDialog({ open, onOpenChange, value }: { open: boolean; onOpenChange: (o: boolean) => void; value: GrantDurations }) {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const [d, setD] = useState(value);
  const opts = [7, 14, 30, 60, 90, 180];
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t('Grant durations', 'مدد المنح')}
      confirmLabel={t('Save durations', 'حفظ المدد')} confirmDisabled={d.defaultDays > d.maxDays}
      onConfirm={async () => { await setDurations(d); refresh(); toast({ message: t('Durations saved', 'حُفظت المدد') }); }}>
      <div className="flex flex-col gap-s4">
        <Field label={t('Default', 'الافتراضية')} locale={lang} error={d.defaultDays > d.maxDays ? t('Default can\'t be longer than the longest.', 'لا تتجاوز الافتراضية أطول مدة.') : undefined}>
          <Select value={String(d.defaultDays)} onChange={(e) => setD({ ...d, defaultDays: Number(e.target.value) })}>{opts.map((o) => <option key={o} value={o}>{w.days(o)}</option>)}</Select>
        </Field>
        <Field label={t('Longest allowed', 'أطول مدة مسموحة')} locale={lang}>
          <Select value={String(d.maxDays)} onChange={(e) => setD({ ...d, maxDays: Number(e.target.value) })}>{opts.map((o) => <option key={o} value={o}>{w.days(o)}</option>)}</Select>
        </Field>
      </div>
    </Dialog>
  );
}

