import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Bell, Link2 } from 'lucide-react';
import {
  Avatar, Button, Dialog, Field, InlineAlert, Input, Link, ListRow, PageHeader, PersonPicker, RelativeTime, Sheet, StatusText, Tabs, Textarea, TextButton,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { CONNECTORS } from '../../api/fixtures/org';
import type { Agent } from '../../api/types';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { decideAccess, decideCaller, decideOwnership, getCatalogue, getLinked, listRegistrations, markAlertRead, readCard, requestAccess, requestRegistration, withdrawRight } from './api';
import type { AccessRequest, CallerRow, Registration } from './types';
import { Facts, Section, useAct, useNames, useWords, useIn } from './ui';
import { useDirectory } from './Workflows';

export type LinkedTab = '' | 'catalogue' | 'external' | 'alerts';

function LinkedTabs({ value, counts }: { value: LinkedTab; counts?: Partial<Record<LinkedTab, number>> }) {
  const t = useT();
  const nav = useNavigate();
  return (
    <Tabs as="nav" label={t('Linked agents views', 'عروض الوكلاء المرتبطين')} value={value} onNavigate={(_, e) => { e.preventDefault(); nav((e.currentTarget as HTMLAnchorElement).getAttribute('href')!); }}
      items={[
        { value: '', label: t('Callers', 'المستدعون'), href: '/build/linked', count: counts?.[''] },
        { value: 'catalogue', label: t('Catalogue', 'الدليل'), href: '/build/linked/catalogue' },
        { value: 'external', label: t('External agents', 'الوكلاء الخارجيون'), href: '/build/linked/external' },
        { value: 'alerts', label: t('Alerts', 'التنبيهات'), href: '/build/linked/alerts', count: counts?.alerts },
      ]} />
  );
}

export function LinkedPage({ tab }: { tab: LinkedTab }) {
  const t = useT();
  const q = useApi(['compose', 'linked'], getLinked);
  const [register, setRegister] = useState(false);
  const counts = q.data ? { '': q.data.requests.filter((r) => r.status === 'open').length + q.data.ownership.filter((o) => o.status === 'open').length || undefined, alerts: q.data.alerts.filter((a) => !a.read).length || undefined } : undefined;
  return (
    <Shell title={t('Linked agents', 'الوكلاء المرتبطون')} breadcrumbs={[{ label: t('Build', 'البناء'), href: '/build' }, { label: t('Linked agents', 'الوكلاء المرتبطون') }]}>
      <div className="flex flex-col gap-s6">
        <PageHeader title={t('Linked agents', 'الوكلاء المرتبطون')}
          actions={tab === 'external' ? <Button variant="primary" onClick={() => setRegister(true)}>{t('Register external agent', 'تسجيل وكيل خارجي')}</Button> : undefined} />
        <div className="flex flex-col gap-s5">
          <LinkedTabs value={tab} counts={counts} />
          {tab === '' && <CallersView />}
          {tab === 'catalogue' && <CatalogueView />}
          {tab === 'external' && <ExternalView />}
          {tab === 'alerts' && <AlertsView />}
        </div>
        {register && <RegisterDialog onClose={() => setRegister(false)} />}
      </div>
    </Shell>
  );
}

// ---------- B22: owners of called agents ----------
function WithdrawDialog({ c, onClose }: { c: CallerRow; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  const q = useApi(['compose', 'linked'], getLinked);
  const wf = q.data?.workflows.find((w) => w.id === c.workflowId);
  const [reason, setReason] = useState('');
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} tone="danger" locale={lang} title={t(`Stop ${wf ? bi(wf.name) : ''} calling ${n.agent(c.calledId)}?`, `إيقاف استدعاء ${wf ? bi(wf.name) : ''} لـ ${n.agent(c.calledId)}؟`)}
      description={t(`The link breaks now and ${n.person(wf?.ownerId)} is told. Runs in progress finish their current call.`, `ينقطع الربط الآن ويُبلغ ${n.person(wf?.ownerId)}، وتكمل التشغيلات الجارية طلبها الحالي.`)}
      confirmLabel={t('Withdraw right', 'سحب الحق')} pendingLabel={t('Withdrawing', 'جارٍ السحب')} confirmDisabled={!reason.trim()}
      onConfirm={async () => { await act(() => withdrawRight(c.id, reason), t('Right withdrawn. The owner was told.', 'سُحب الحق وأُبلغ المالك.')); onClose(); }}>
      <Field label={t('Reason', 'السبب')} hint={t('The caller owner sees this.', 'يراه مالك الجهة المستدعية.')}><Textarea autoGrow value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Dialog>
  );
}

function AccessRows({ rows }: { rows: AccessRequest[] }) {
  const t = useT();
  const inT = useIn();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {rows.map((r) => (
        <ListRow key={r.id} locale={lang} title={t(`${n.person(r.personId)} to use ${n.agent(r.agentId)}`, `${n.person(r.personId)} لاستخدام ${n.agent(r.agentId)}`)}
          meta={[bi(r.reason), r.status === 'open' && r.deputyAt ? (new Date(r.deputyAt) < new Date() ? t('Now with your deputy too', 'لدى نائبك أيضًا الآن') : <span key="d">{t('Goes to your deputy', 'يذهب إلى نائبك')} {inT(r.deputyAt)}</span>) : <RelativeTime key="a" date={r.at} locale={lang} tone="inherit" />]}
          trailing={r.status === 'open' ? <span className="inline-flex gap-s4">
            <TextButton onClick={() => act(() => decideAccess(r.id, true), t('Access approved.', 'اعتُمد الوصول.'))}>{t('Approve', 'اعتماد')}</TextButton>
            <TextButton tone="muted" onClick={() => act(() => decideAccess(r.id, false), t('Declined.', 'رُفض.'))}>{t('Decline', 'رفض')}</TextButton></span>
            : <StatusText tone={r.status === 'approved' ? 'success' : 'muted'}>{r.status === 'approved' ? t('Approved', 'معتمد') : t('Declined', 'مرفوض')}</StatusText>} />
      ))}
    </ul>
  );
}

function CallersView() {
  const t = useT();
  const inT = useIn();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const act = useAct();
  const q = useApi(['compose', 'linked'], getLinked);
  const [withdraw, setWithdraw] = useState<CallerRow | null>(null);
  return (
    <Async q={q} what={{ en: 'callers', ar: 'المستدعين' }} isEmpty={(d) => d.mine.length === 0 && d.ownership.length === 0}
      empty={{ kind: 'first-use', icon: Link2, title: t('No agents of yours are called', 'لا يُستدعى أي من وكلائك'), description: t('When a composite asks to call an agent you own, you decide here.', 'حين يطلب وكيل مركب استدعاء وكيل تملكه، تقرر هنا.') }}>
      {(d) => {
        const wfName = (id: string) => bi(d.workflows.find((x) => x.id === id)?.name ?? { en: id, ar: id });
        const open = d.requests.filter((r) => r.status === 'open');
        const owns = d.ownership.filter((o) => o.status === 'open');
        const access = d.access;
        return (
          <div className="flex flex-col gap-s6">
            {owns.length > 0 && (
              <Section first title={t('Asked to own', 'طُلب منك تولّي الملكية')} id="own" count={owns.length}>
                <ul className="m-0 flex list-none flex-col p-0">
                  {owns.map((o) => (
                    <ListRow key={o.id} locale={lang} title={wfName(o.workflowId)} href={`/build/workflows/${o.workflowId}`}
                      meta={[t(`Asked by ${n.person(o.askedBy)}`, `طلبه ${n.person(o.askedBy)}`), <RelativeTime key="a" date={o.at} locale={lang} tone="inherit" />]}
                      trailing={<span className="inline-flex gap-s4">
                        <TextButton onClick={() => act(() => decideOwnership(o.id, true), t('You own it now.', 'أصبحت مالكه.'))}>{t('Accept', 'قبول')}</TextButton>
                        <TextButton tone="muted" onClick={() => act(() => decideOwnership(o.id, false), t('Declined. The builder was told.', 'رُفض وأُبلغ المنشئ.'))}>{t('Decline', 'رفض')}</TextButton></span>} />
                  ))}
                </ul>
              </Section>
            )}
            <Section first={!owns.length} title={t('Requests to call your agents', 'طلبات استدعاء وكلائك')} id="requests" count={open.length}>
              {open.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('No open requests.', 'لا طلبات مفتوحة.')}</p> : (
                <ul className="m-0 flex list-none flex-col p-0">
                  {open.map((r) => (
                    <ListRow key={r.id} locale={lang} leading={<Avatar kind="agent" size="md" name={n.agent(r.calledId)} agentId={r.calledId} decorative />}
                      title={t(`${wfName(r.workflowId)} wants to call ${n.agent(r.calledId)}`, `يريد ${wfName(r.workflowId)} استدعاء ${n.agent(r.calledId)}`)}
                      meta={[w.linkType[r.type].name, bi(r.objective), t(`By ${n.person(r.requestedBy)}`, `من ${n.person(r.requestedBy)}`), <span key="d">{t('To your deputy', 'إلى نائبك')} {inT(r.deputyAt)}</span>]}
                      trailing={<span className="inline-flex gap-s4">
                        <TextButton onClick={() => act(() => decideCaller(r.id, true), t('Approved. The link is active.', 'اعتُمد وأصبح الربط نشطًا.'))}>{t('Approve', 'اعتماد')}</TextButton>
                        <TextButton tone="muted" onClick={() => act(() => decideCaller(r.id, false), t('Refused. The builder was told.', 'رُفض وأُبلغ المنشئ.'))}>{t('Refuse', 'رفض')}</TextButton></span>} />
                  ))}
                </ul>
              )}
            </Section>
            <Section title={t('Who calls your agents', 'من يستدعي وكلاءك')} id="callers" count={d.callers.filter((c) => c.status === 'active').length}>
              <ul className="m-0 flex list-none flex-col p-0">
                {d.callers.map((c) => (
                  <ListRow key={c.id} locale={lang} title={t(`${wfName(c.workflowId)} calls ${n.agent(c.calledId)}`, `${wfName(c.workflowId)} يستدعي ${n.agent(c.calledId)}`)}
                    meta={[w.linkType[c.type].name, t(`${c.calls30d} calls in 30 days`, `${c.calls30d} طلبًا خلال 30 يومًا`), <span key="s">{t('Since', 'منذ')} <RelativeTime date={c.since} locale={lang} tone="inherit" /></span>]}
                    trailing={c.status === 'withdrawn' ? <StatusText tone="muted">{t('Right withdrawn', 'سُحب الحق')}</StatusText> : <TextButton tone="muted" onClick={() => setWithdraw(c)}>{t('Withdraw right', 'سحب الحق')}</TextButton>} />
                ))}
              </ul>
            </Section>
            {access.length > 0 && (
              <Section title={t('Access requests', 'طلبات الوصول')} id="access" count={access.filter((r) => r.status === 'open').length}><AccessRows rows={access} /></Section>
            )}
            {withdraw && <WithdrawDialog c={withdraw} onClose={() => setWithdraw(null)} />}
          </div>
        );
      }}
    </Async>
  );
}

// ---------- B18.3, B18.4, B26.3, B26.4: catalogue ----------
function AgentSheet({ a, requested, onClose }: { a: Agent; requested?: AccessRequest; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  const { user } = useSession();
  const [ask, setAsk] = useState(false);
  const [reason, setReason] = useState('');
  const sameTeam = a.teamId === user?.teamId;
  const reachable = (cid: string) => sameTeam || cid === 'c_sap' || cid === 'c_sp';
  const out = a.connectorIds.filter((c) => !reachable(c));
  const canUse = sameTeam || a.ownerId === user?.id;
  return (
    <>
      <Sheet open onOpenChange={(o) => !o && onClose()} locale={lang} title={bi(a.name)} meta={a.kind === 'external' ? t('Built elsewhere', 'مبني خارج أوتون') : n.team(a.teamId)}
        status={a.status === 'paused' ? <StatusText tone="warning">{t('Paused', 'متوقف مؤقتًا')}</StatusText> : undefined}
        footer={!canUse ? (requested ? <StatusText tone="neutral">{t('Access requested', 'طُلب الوصول')}</StatusText> : <Button variant="primary" onClick={() => setAsk(true)}>{t('Request access', 'طلب الوصول')}</Button>) : undefined}>
        <div className="flex flex-col gap-s6">
          <Facts rows={[
            [t('Does', 'يقوم بـ'), bi(a.purpose)],
            [t('Owner', 'المالك'), n.person(a.ownerId)],
            [t('Release', 'الإصدار'), a.version],
            [t('Runs, 7 days', 'تشغيلات 7 أيام'), <span key="r" className="tabular-nums">{a.runs7d}</span>],
            ...(a.kind === 'external' ? [[t('Behaviour', 'السلوك'), t('Set by the vendor. Not editable in Auton.', 'يحدده المورد، ولا يُعدّل في أوتون.')] as [string, string]] : []),
          ]} />
          <Section title={t('What it uses', 'ما يستخدمه')} id="uses" level={3}>
            <ul className="m-0 flex list-none flex-col p-0">
              {a.connectorIds.map((cid) => { const c = CONNECTORS.find((x) => x.id === cid); return (
                <ListRow key={cid} locale={lang} title={c?.name ?? cid} meta={[c?.system ?? '']}
                  trailing={reachable(cid) ? <StatusText tone="success">{t('You have access', 'لديك وصول')}</StatusText> : <StatusText tone="muted">{t("You can't reach this", 'لا تصل إليه')}</StatusText>} />); })}
            </ul>
            {out.length > 0 && <p className="m-0 text-body-sm text-fg-secondary">{t('Results from what you cannot reach are withheld from you.', 'تُحجب عنك النتائج المأخوذة مما لا تصل إليه.')}</p>}
          </Section>
        </div>
      </Sheet>
      <Dialog open={ask} onOpenChange={setAsk} locale={lang} title={t(`Request access to ${bi(a.name)}`, `طلب الوصول إلى ${bi(a.name)}`)}
        description={t(`${n.person(a.ownerId)} decides. Unanswered after 2 days, it goes to the deputy.`, `يقرر ${n.person(a.ownerId)}، وإن لم يُرد خلال يومين يذهب إلى النائب.`)}
        confirmLabel={t('Send request', 'إرسال الطلب')} pendingLabel={t('Sending', 'جارٍ الإرسال')} confirmDisabled={!reason.trim()}
        onConfirm={async () => { await act(() => requestAccess(a.id, reason), t('Request sent.', 'أُرسل الطلب.')); setAsk(false); onClose(); }}>
        <Field label={t('What you need it for', 'سبب حاجتك إليه')}><Textarea autoGrow value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Dialog>
    </>
  );
}

function CatalogueView() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const { user } = useSession();
  const q = useApi(['compose', 'catalogue'], getCatalogue);
  const [open, setOpen] = useState<Agent | null>(null);
  return (
    <Async q={q} what={{ en: 'the catalogue', ar: 'الدليل' }} isEmpty={(d) => d.agents.length === 0}
      empty={{ kind: 'no-results', title: t('No agents to show', 'لا وكلاء للعرض'), description: t('Published agents you may see appear here.', 'تظهر هنا الوكلاء المنشورة المتاحة لك.') }}>
      {(d) => (
        <>
          <ul className="m-0 flex list-none flex-col p-0">
            {d.agents.map((a) => {
              const req = d.requests.find((r) => r.agentId === a.id && r.personId === user?.id && r.status === 'open');
              return (
                <ListRow key={a.id} locale={lang} selected={open?.id === a.id} leading={<Avatar kind="agent" size="md" name={bi(a.name)} agentId={a.id} decorative />}
                  title={<button type="button" className="text-start" onClick={() => setOpen(a)}>{bi(a.name)}</button>}
                  meta={[bi(a.purpose), n.person(a.ownerId), a.kind === 'external' ? t('Built elsewhere', 'مبني خارج أوتون') : n.team(a.teamId)]}
                  trailing={req ? <StatusText tone="neutral">{t('Requested', 'مطلوب')}</StatusText> : a.status === 'paused' ? <StatusText tone="warning">{t('Paused', 'متوقف مؤقتًا')}</StatusText> : undefined} />
              );
            })}
          </ul>
          {open && <AgentSheet a={open} requested={d.requests.find((r) => r.agentId === open.id && r.personId === user?.id && r.status === 'open')} onClose={() => setOpen(null)} />}
        </>
      )}
    </Async>
  );
}

// ---------- S19.1, S19.2, B18.5: external agents ----------
function RegisterDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const act = useAct();
  const dir = useDirectory();
  const { user } = useSession();
  const [url, setUrl] = useState('');
  const [card, setCard] = useState<{ signed: boolean; issuer: string; skills: string[] } | null>(null);
  const [reading, setReading] = useState(false);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [mayAsk, setMayAsk] = useState('');
  const [owner, setOwner] = useState<string | null>(user?.id ?? null);
  const [reviewer, setReviewer] = useState<string | null>(null);
  const [deputy, setDeputy] = useState<string | null>(null);
  const ready = card && name.trim() && purpose.trim() && owner && reviewer && deputy && mayAsk.trim();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} locale={lang} size="lg" title={t('Register external agent', 'تسجيل وكيل خارجي')}
      description={t('An admin approves it. Calls go out through the gateway only.', 'يعتمده مسؤول، وتخرج الطلبات عبر البوابة فقط.')}
      confirmLabel={t('Send for approval', 'إرسال للاعتماد')} pendingLabel={t('Sending', 'جارٍ الإرسال')} confirmDisabled={!ready}
      onConfirm={async () => { await act(() => requestRegistration({ name, vendor: card!.issuer, cardUrl: url, purpose: { en: purpose, ar: purpose }, ownerId: owner!, reviewerId: reviewer!, deputyId: deputy!, mayAsk: { en: mayAsk, ar: mayAsk } }), t('Sent to admins.', 'أُرسل إلى المسؤولين.')); onClose(); }}>
      <div className="flex flex-col gap-s5">
        <div className="flex flex-wrap items-end gap-s3">
          <Field label={t('Agent card URL', 'رابط بطاقة الوكيل')} error={err || undefined} className="min-w-0 flex-1">
            <Input dir="ltr" value={url} onChange={(e) => { setUrl(e.target.value); setCard(null); setErr(''); }} placeholder="https://vendor.example/.well-known/agent.json" />
          </Field>
          <Button variant="secondary" loading={reading} disabled={!url.trim()} onClick={async () => {
            setReading(true); setErr('');
            try { setCard(await readCard(url)); } catch { setErr(t('Enter an https address.', 'أدخل عنوانًا يبدأ بـ https.')); } finally { setReading(false); }
          }}>{t('Read card', 'قراءة البطاقة')}</Button>
        </div>
        {card && (card.signed
          ? <Facts rows={[[t('Signed by', 'موقّعة من'), card.issuer], [t('Skills', 'المهارات'), card.skills.join(', ')]]} />
          : <InlineAlert tone="warning" locale={lang} message={t('This card is not signed. Admins decline unsigned cards.', 'هذه البطاقة غير موقّعة، ويرفض المسؤولون البطاقات غير الموقّعة.')} />)}
        <Field label={t('Name', 'الاسم')}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('What it is for', 'الغرض منه')}><Textarea autoGrow value={purpose} onChange={(e) => setPurpose(e.target.value)} /></Field>
        <Field label={t('What it may ask for', 'ما يحق له طلبه')} hint={t('No writes to your systems. Calls go out only.', 'لا كتابة في أنظمتك، والطلبات صادرة فقط.')}><Textarea autoGrow value={mayAsk} onChange={(e) => setMayAsk(e.target.value)} /></Field>
        <Field label={t('Owner', 'المالك')}><PersonPicker entries={dir} value={owner} onValueChange={(v) => setOwner(v as string | null)} locale={lang} /></Field>
        <Field label={t('Reviewer', 'المراجِع')}><PersonPicker entries={dir} value={reviewer} onValueChange={(v) => setReviewer(v as string | null)} exclude={owner ? [owner] : []} locale={lang} /></Field>
        <Field label={t('Deputy', 'النائب')}><PersonPicker entries={dir} value={deputy} onValueChange={(v) => setDeputy(v as string | null)} exclude={owner ? [owner] : []} locale={lang} /></Field>
      </div>
    </Dialog>
  );
}

function RegState({ r }: { r: Registration }) {
  const t = useT();
  if (r.status === 'approved') return <StatusText tone="success">{t('Approved', 'معتمد')}</StatusText>;
  if (r.status === 'declined') return <StatusText tone="danger">{t('Declined', 'مرفوض')}</StatusText>;
  return <StatusText tone="neutral">{t('Waiting for an admin', 'بانتظار مسؤول')}</StatusText>;
}

function ExternalView() {
  const t = useT();
  const inT = useIn();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const q = useApi(['compose', 'registrations'], listRegistrations);
  return (
    <Async q={q} what={{ en: 'external agents', ar: 'الوكلاء الخارجيين' }} isEmpty={(d) => d.external.length === 0 && d.registrations.length === 0}
      empty={{ kind: 'first-use', icon: Link2, title: t('No external agents', 'لا وكلاء خارجيون'), description: t('Register a vendor agent by its signed card.', 'سجّل وكيل مورد ببطاقته الموقّعة.') }}>
      {(d) => (
        <div className="flex flex-col gap-s6">
          <Section first title={t('Registered', 'المسجّلة')} id="registered" count={d.external.length}>
            <ul className="m-0 flex list-none flex-col p-0">
              {d.external.map((x) => (
                <ListRow key={x.id} locale={lang} href={`/build/linked/external/${x.agentId}`} leading={<Avatar kind="agent" size="md" name={n.agent(x.agentId)} agentId={x.agentId} decorative />}
                  title={n.agent(x.agentId)} meta={[x.vendor, n.person(x.ownerId), <span key="e">{t('Signature ends', 'ينتهي التوقيع')} {inT(x.expiresAt)}</span>]}
                  trailing={x.cardChange ? <StatusText tone="warning">{t(`${x.cardChange.held} calls held`, `${x.cardChange.held} طلبات معلّقة`)}</StatusText> : x.signature === 'verified' ? <StatusText tone="success">{t('Signed', 'موقّعة')}</StatusText> : <StatusText tone="danger">{t('Not signed', 'غير موقّعة')}</StatusText>} />
              ))}
            </ul>
          </Section>
          <Section title={t('Requests', 'الطلبات')} id="regs" count={d.registrations.length}>
            <ul className="m-0 flex list-none flex-col p-0">
              {d.registrations.map((r) => (
                <ListRow key={r.id} locale={lang} title={`${r.name} · ${r.vendor}`}
                  meta={[r.reason ? bi(r.reason) : bi(r.purpose), r.signature === 'verified' ? t('Signed card', 'بطاقة موقّعة') : t('Self-declared card', 'بطاقة غير موقّعة'), <RelativeTime key="a" date={r.decidedAt ?? r.at} locale={lang} tone="inherit" />]}
                  trailing={<RegState r={r} />} />
              ))}
            </ul>
          </Section>
        </div>
      )}
    </Async>
  );
}

// ---------- B22.4, B22.5, B18.6: alerts ----------
function AlertsView() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const act = useAct();
  const q = useApi(['compose', 'linked'], getLinked);
  return (
    <Async q={q} what={{ en: 'alerts', ar: 'التنبيهات' }} isEmpty={(d) => d.alerts.length === 0}
      empty={{ kind: 'first-use', icon: Bell, title: t('No alerts', 'لا تنبيهات'), description: t('Releases, pauses and card changes of agents you link to show here.', 'تظهر هنا الإصدارات والإيقافات وتغييرات البطاقات للوكلاء الذين تربطهم.') }}>
      {(d) => (
        <ul className="m-0 flex list-none flex-col p-0">
          {d.alerts.map((a) => (
            <ListRow key={a.id} locale={lang} leading={<Avatar kind="agent" size="md" name={bi(a.text)} agentId={a.agentId} decorative />}
              title={<span className={a.read ? 'text-fg-secondary' : 'text-fg-primary'}>{bi(a.text)}</span>}
              meta={[...(a.detail ? [bi(a.detail)] : []), <RelativeTime key="a" date={a.at} locale={lang} tone="inherit" />]}
              trailing={<span className="inline-flex items-center gap-s4">
                {a.href && <Link href={a.href} onClick={() => !a.read && void markAlertRead(a.id)}>{a.actionLabel ? bi(a.actionLabel) : t('Open', 'فتح')}</Link>}
                {!a.read && <TextButton tone="muted" onClick={() => act(() => markAlertRead(a.id), '')}>{t('Mark read', 'تعليم كمقروء')}</TextButton>}
              </span>} />
          ))}
        </ul>
      )}
    </Async>
  );
}

