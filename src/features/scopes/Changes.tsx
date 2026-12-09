import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ShieldOff } from 'lucide-react';
import {
  Avatar, Button, ChangeReview, Combobox, DataTable, Dialog, EmptyState, Field, ImpactSummary, InlineAlert, LedgerTimeline, Link, ListRow, PageHeader, PersonPicker,
  Radio, RelativeTime, StatusText, Tabs, Textarea, TextButton, useToast, type DataTableColumn, type LedgerEntry,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import {
  decideChange, endGrant, entryPool, extendGrant, getDirectory, KEY, listChanges, listExceptions, listExpiry, listRevokes, ownedBy, revokeImpact, revokeItem, suspendRights,
} from './api';
import { isForced, Section, useDirectory, useName, useRefresh, useWords, Who, useDiffWords } from './parts';
import type { ExpiryItem, PendingChange, Revoke } from './types';

type Tab = 'changes' | 'revokes' | 'expiry' | 'ledger';

/** P9 and S22: changes waiting for a second admin, emergency revokes, what is ending or orphaned, and the access ledger. */
export function Changes() {
  const t = useT();
  const { has } = useSession();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'changes';
  const [dialog, setDialog] = useState<null | 'revoke' | 'suspend'>(null);
  const changes = useApi([KEY, 'changes'], listChanges);
  const pending = (changes.data ?? []).filter((c) => c.state === 'pending').length;
  return (
    <Shell title={t('Changes and revokes', 'التغييرات والإلغاءات')} breadcrumbs={[{ label: t('Access', 'الوصول') }, { label: t('Changes and revokes', 'التغييرات والإلغاءات') }]}>
      <PageHeader title={t('Changes and revokes', 'التغييرات والإلغاءات')}
        actions={has('admin') ? (
          <div className="flex flex-wrap gap-s3">
            <Button variant="secondary" data-open="suspend" onClick={() => setDialog('suspend')}>{t('Suspend rights', 'إيقاف الصلاحيات')}</Button>
            <Button variant="danger" iconStart={ShieldOff} data-open="revoke" onClick={() => setDialog('revoke')}>{t('Revoke everywhere', 'إلغاء في كل مكان')}</Button>
          </div>
        ) : undefined} />
      <div className="mt-s6 flex flex-col gap-s5">
        <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })} label={t('Change views', 'عروض التغييرات')} items={[
          { value: 'changes', label: t('Waiting for approval', 'بانتظار الاعتماد'), count: pending },
          { value: 'revokes', label: t('Revokes', 'الإلغاءات') },
          { value: 'expiry', label: t('Ending and orphaned', 'المنتهي واليتيم') },
          { value: 'ledger', label: t('Ledger', 'السجل') },
        ]} />
        {tab === 'changes' && <Pending />}
        {tab === 'revokes' && <Revokes />}
        {tab === 'expiry' && <Expiry />}
        {tab === 'ledger' && <Ledger />}
      </div>
      <RevokeDialog open={dialog === 'revoke'} onOpenChange={(o) => setDialog(o ? 'revoke' : null)} />
      <SuspendDialog open={dialog === 'suspend'} onOpenChange={(o) => setDialog(o ? 'suspend' : null)} />
    </Shell>
  );
}

/* ---------- Second-admin approval (P9.1, P9.2) ---------- */
function Pending() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const [params, setParams] = useSearchParams();
  const q = useApi([KEY, 'changes'], listChanges);
  return (
    <Async q={q} what={{ en: 'changes', ar: 'التغييرات' }} isEmpty={(d) => !d.some((c) => c.state === 'pending')} empty={{ kind: 'cleared', title: t('No changes waiting.', 'لا توجد تغييرات بانتظار الاعتماد.') }}>
      {(all) => {
        // One change open at a time, so the view has one primary action; the others wait as rows.
        const pending = all.filter((c) => c.state === 'pending');
        const open = pending.find((c) => c.id === params.get('change')) ?? pending[0];
        const rest = pending.filter((c) => c !== open);
        return (
        <div className="flex flex-col gap-s6">
          {open && <PendingOne key={open.id} c={open} />}
          {rest.length > 0 && (
            <section aria-labelledby="also-waiting" className="flex flex-col gap-s3">
              <h2 id="also-waiting" className="m-0 font-display text-heading text-fg-primary">{t('Also waiting', 'بانتظار الاعتماد أيضًا')}</h2>
              <ul className="m-0 list-none p-0">
                {rest.map((c) => (
                  <ListRow key={c.id} locale={lang} title={bi(c.title)} href={`/access/changes?tab=changes&change=${c.id}`}
                    meta={[name(c.authorId), <RelativeTime key="at" date={c.at} locale={lang} tone="inherit" />]}
                    onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); setParams((x) => { x.set('change', c.id); return x; }); window.scrollTo({ top: 0 }); }} />
                ))}
              </ul>
            </section>
          )}
          {all.some((c) => c.state !== 'pending') && <p className="m-0 text-caption text-fg-tertiary">{t('Decided changes are in the ledger.', 'التغييرات المحسومة في السجل.')}<span className="ms-s2" /><Link href="/access/changes?tab=ledger">{t('Open ledger', 'فتح السجل')}</Link></p>}
        </div>
        );
      }}
    </Async>
  );
}

function PendingOne({ c }: { c: PendingChange }) {
  const dw = useDiffWords();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const refresh = useRefresh();
  const { user } = useSession();
  const { show: toast } = useToast();
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const own = c.authorId === user?.id;
  const effect = c.effect === 'pause' ? t('Pause agents that need it', 'إيقاف الوكلاء الذين يحتاجونه') : t('Keep agents running without it', 'إبقاء الوكلاء يعملون دونه');
  return (
    <section aria-label={bi(c.title)} className="flex flex-col gap-s3">
      <ChangeReview kind="scope" state="pending-approval" requiresSecondApproval viewerIsAuthor={own} highImpact locale={lang}
        stateText={own ? t('Waiting for another admin', 'بانتظار مسؤول آخر') : t(`Waiting for you. ${name(c.authorId)} wrote it.`, `بانتظارك، وكتبه ${name(c.authorId)}.`)}
        change={{
          id: c.id, title: bi(c.title), author: { name: name(c.authorId) }, at: c.at, before: dw.values(c.before), after: dw.values(c.after),
          fields: dw.fields(c.before, c.after),
          impact: [
            { kind: 'agents', direction: 'lose', count: c.impact.agents },
            { kind: 'people', direction: 'lose', count: c.impact.people },
            { kind: 'runs', direction: c.effect === 'pause' ? 'pause' : 'affected', count: c.impact.runs },
            { kind: 'decisions', direction: 'affected', count: c.impact.decisions, text: t('return to their requesters', 'تعود إلى مقدّميها') },
          ],
          simulation: t(`Reason: ${bi(c.reason)} Agents: ${effect}.`, `السبب: ${bi(c.reason)} الوكلاء: ${effect}.`),
        }}
        onPrimary={async () => { await decideChange(c.id, true); refresh(); toast({ message: t('Approved and applied. Owners are told.', 'اعتُمد وطُبق، وأُبلغ المالكون.'), tone: 'success' }); }}
        reason={own ? undefined : {
          label: t('Reason to decline', 'سبب الرفض'), hint: t(`${name(c.authorId)} sees it.`, `يراه ${name(c.authorId)}.`),
          value: note, onChange: (v) => { setNote(v); setTried(false); }, error: tried && !note.trim() ? t('Give a reason to decline.', 'اكتب سبب الرفض.') : undefined,
        }}
        onDecline={async (r) => { if (!r) { setTried(true); return; } await decideChange(c.id, false, { en: r, ar: r }); refresh(); toast({ message: t('Declined', 'رُفض') }); }} />
    </section>
  );
}

/* ---------- Revokes (P9.4, P9.5) ---------- */
function Revokes() {
  const nav = useNavigate();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const q = useApi([KEY, 'revokes'], listRevokes);
  const columns: DataTableColumn<Revoke>[] = [
    { id: 'item', header: t('Revoked', 'المُلغى'), width: 240, list: 'title', cell: (r) => <bdi dir="auto">{bi(r.item)}</bdi> },
    { id: 'by', header: t('By', 'بواسطة'), width: 180, list: 'meta', cell: (r) => name(r.byId) },
    { id: 'at', header: t('When', 'متى'), width: 140, list: 'meta', sortValue: (r) => r.at, cell: (r) => <RelativeTime date={r.at} locale={lang} /> },
    { id: 'reach', header: t('Agents', 'الوكلاء'), width: 100, align: 'end', priority: 'low', list: 'none', cell: (r) => <span className="tabular-nums">{r.agents}</span> },
    { id: 'state', header: t('Status', 'الحالة'), width: 200, list: 'trailing', cell: (r) => <RevokeState r={r} /> },
  ];
  return (
    <Async q={q} what={{ en: 'revokes', ar: 'الإلغاءات' }} isEmpty={(d) => d.length === 0} empty={{ kind: 'cleared', title: t('Nothing revoked.', 'لم يُلغَ شيء.') }}>
      {(rows) => <DataTable<Revoke> label={t('Revokes', 'الإلغاءات')} columns={columns} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => bi(r.item)} onNavigate={nav} rowHref={(r) => `/access/changes/revokes/${r.id}`} paging="none" locale={lang} defaultSort={{ id: 'at', direction: 'desc' }} />}
    </Async>
  );
}

export function RevokeState({ r }: { r: Revoke }) {
  const t = useT();
  if (r.restoredAt) return <StatusText tone="muted">{t('Restored', 'استُعيد')}</StatusText>;
  const done = r.gateways.filter((g) => g.state === 'in_force').length;
  const failed = r.gateways.some((g) => g.state === 'failed');
  if (failed) return <StatusText tone="danger">{t(`In force at ${done} of ${r.gateways.length}`, `سارٍ في ${done} من ${r.gateways.length}`)}</StatusText>;
  if (done < r.gateways.length) return <StatusText tone="warning" live>{t(`In force at ${done} of ${r.gateways.length}`, `سارٍ في ${done} من ${r.gateways.length}`)}</StatusText>;
  return <StatusText tone="success">{t('In force everywhere', 'سارٍ في كل مكان')}</StatusText>;
}

function RevokeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const nav = useNavigate();
  const refresh = useRefresh();
  const pool = entryPool().filter((e) => ['connector', 'model', 'channel', 'external', 'action'].includes(e.kind));
  const [entryId, setEntryId] = useState<string | null>(null);
  const [effect, setEffect] = useState<'keep' | 'pause'>('keep');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const imp = useMemo(() => (entryId ? revokeImpact(entryId) : null), [entryId, open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setEntryId(null); setReason(''); setTried(false); } }} locale={lang} tone="danger" size="md"
      title={t('Revoke everywhere', 'إلغاء في كل مكان')} description={t('Removes it from every scope at once. Takes effect at every gateway within seconds.', 'يُزيله من كل النطاقات دفعة واحدة، ويسري في كل البوابات خلال ثوانٍ.')}
      confirmLabel={t('Revoke now', 'إلغاء الآن')}
      onConfirm={async () => {
        setTried(true);
        if (!entryId || !reason.trim()) throw new Error('invalid');
        const r = await revokeItem({ entryId, reason: { en: reason, ar: reason }, effect });
        refresh();
        nav(`/access/changes/revokes/${r.id}`);
      }}>
      <div className="flex flex-col gap-s4">
        <Field label={t('What to revoke', 'ما الذي تلغيه')} error={tried && !entryId ? t('Pick what to revoke.', 'اختر ما تلغيه.') : undefined} locale={lang}>
          <Combobox label={t('What to revoke', 'ما الذي تلغيه')} value={entryId} onValueChange={setEntryId} invalid={tried && !entryId}
            options={pool.map((e) => ({ value: e.id, label: bi(e.name), detail: w.kindOne[e.kind] }))} optionLayout="two-line" />
        </Field>
        {imp && (
          <ImpactSummary density="inline" heading={false} locale={lang} items={[
            { kind: 'agents', direction: effect === 'pause' ? 'pause' : 'lose', count: imp.agents },
            { kind: 'people', direction: 'lose', count: imp.people },
            { kind: 'runs', direction: effect === 'pause' ? 'pause' : 'affected', count: imp.runs, text: t('stop at their next step', 'تتوقف عند خطوتها التالية') },
            { kind: 'decisions', direction: 'affected', count: imp.decisions, text: t('return to their requesters', 'تعود إلى مقدّميها') },
          ]} />
        )}
        <Field label={t('Agents that use it', 'الوكلاء الذين يستخدمونه')} as="group" locale={lang}>
          <Radio value={effect} onValueChange={(v) => setEffect(v as 'keep' | 'pause')} options={[
            { value: 'keep', label: t('Keep running without it', 'تستمر دونه'), hint: t('Steps that need it ask a person', 'الخطوات التي تحتاجه تطلب شخصًا') },
            { value: 'pause', label: t('Pause them', 'إيقافها مؤقتًا'), hint: t('Owners resume them', 'يستأنفها المالكون') },
          ]} />
        </Field>
        <Field label={t('Reason', 'السبب')} hint={t('Owners and the ledger see it', 'يراه المالكون والسجل')} error={tried && !reason.trim() ? t('Give a reason.', 'اكتب السبب.') : undefined} locale={lang}>
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}

/** P9.3: suspend one person's builder, owner and share rights at once. */
function SuspendDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const dir = useDirectory();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const [personId, setPersonId] = useState<string | null>('p_lama');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const owned = personId ? ownedBy(personId) : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} tone="danger" title={t('Suspend rights', 'إيقاف الصلاحيات')}
      description={t('Stops building, owning and sharing now. Sign-in and their own access stay.', 'يوقف البناء والملكية والمشاركة فورًا، ويبقى الدخول ووصوله الشخصي.')}
      confirmLabel={t('Suspend', 'إيقاف')}
      onConfirm={async () => {
        setTried(true);
        if (!personId || !reason.trim()) throw new Error('invalid');
        await suspendRights(personId, { en: reason, ar: reason });
        refresh();
        toast({ message: t('Rights suspended. Their agents ask a person before acting.', 'أُوقفت الصلاحيات، وتطلب وكلاؤه موافقة شخص قبل التنفيذ.'), tone: 'success' });
      }}>
      <div className="flex flex-col gap-s4">
        <PersonPicker kind="person" entries={dir.filter((d) => d.type === 'person')} value={personId} onValueChange={(v) => setPersonId((v as string) ?? null)} label={t('Person', 'الشخص')} invalid={tried && !personId} locale={lang} />
        {owned && (
          <div className="flex flex-col gap-s2">
            <span className="text-label text-fg-primary">{t('Affected', 'المتأثر')}</span>
            {owned.agents.length + owned.built.length + owned.scopes.length === 0
              ? <span className="text-body-sm text-fg-secondary">{t('Owns nothing.', 'لا يملك شيئًا.')}</span>
              : (
                <ul className="m-0 flex list-none flex-col p-0">
                  {owned.agents.map((a) => <ListRow key={a.id} density="compact" locale={lang} leading={<Avatar kind="agent" agentId={a.id} size="sm" name={bi(a.name)} decorative />} title={bi(a.name)} meta={[t('Owner', 'المالك')]} />)}
                  {owned.built.filter((a) => !owned.agents.includes(a)).map((a) => <ListRow key={a.id} density="compact" locale={lang} leading={<Avatar kind="agent" agentId={a.id} size="sm" name={bi(a.name)} decorative />} title={bi(a.name)} meta={[t('Builder', 'المنشئ')]} />)}
                  {owned.scopes.map((s) => <ListRow key={s.id} density="compact" locale={lang} title={bi(s.name)} meta={[t('Scope owner', 'مالك النطاق')]} />)}
                </ul>
              )}
          </div>
        )}
        <Field label={t('Reason', 'السبب')} error={tried && !reason.trim() ? t('Give a reason.', 'اكتب السبب.') : undefined} locale={lang}>
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}

/* ---------- Ending and orphaned (S22) ---------- */
function Expiry() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const q = useApi([KEY, 'expiry'], listExpiry);
  const d = useApi([KEY, 'directory'], getDirectory);
  const stale = isForced('stale');
  const sections: { id: string; title: string; kinds: ExpiryItem['kind'][]; act?: boolean }[] = [
    { id: 'ending', title: t('Ending soon', 'ينتهي قريبًا'), kinds: ['grant', 'exception', 'fde'], act: true },
    { id: 'orphan', title: t('Owner left', 'غادر المالك'), kinds: ['orphan'] },
    { id: 'after', title: t('After access ended', 'بعد انتهاء الوصول'), kinds: ['degraded', 'paused', 'returned', 'held'] },
    { id: 'release', title: t('Waiting for a release', 'بانتظار إصدار'), kinds: ['release'] },
  ];
  const kindWord: Record<ExpiryItem['kind'], string> = {
    grant: t('Temporary grant', 'صلاحية مؤقتة'), exception: t('Exception', 'استثناء'), fde: t('FDE access', 'وصول مهندس ميداني'), orphan: t('Orphaned', 'دون مالك'),
    degraded: t('Running with less', 'يعمل بصلاحيات أقل'), paused: t('Paused', 'متوقف'), returned: t('Decisions returned', 'قرارات أُعيدت'), held: t('Step held', 'خطوة معلّقة'), release: t('Next release', 'الإصدار القادم'),
  };
  return (
    <div className="flex flex-col gap-s6">
      <Async q={d} what={{ en: 'directory status', ar: 'حالة الدليل' }}>
        {(dir) => (stale || !dir.reachable)
          ? <InlineAlert tone="warning" message={t('Directory unreachable for 3 hours. Group grants use the last synced membership until 18:00, then stop.', 'الدليل غير متاح منذ 3 ساعات، وتستخدم صلاحيات المجموعات آخر عضوية متزامنة حتى 18:00 ثم تتوقف.')} />
          : <p className="m-0 flex flex-wrap gap-x-s2 text-caption text-fg-tertiary"><span>{t('Directory synced', 'زُومن الدليل')}</span><RelativeTime date={dir.lastSync} locale={lang} tone="inherit" /><span>·</span><span>{t('Last access change took effect', 'آخر تغيير وصول سرى')}</span><RelativeTime date={dir.lastChangeAppliedAt} locale={lang} tone="inherit" /></p>}
      </Async>
      <Async q={q} what={{ en: 'ending and orphaned access', ar: 'الوصول المنتهي واليتيم' }} isEmpty={(x) => x.length === 0} empty={{ kind: 'cleared', title: t('Nothing ending or orphaned.', 'لا شيء ينتهي أو بلا مالك.') }}>
        {(items) => (
          <>
            {sections.map((s) => {
              const rows = items.filter((i) => s.kinds.includes(i.kind));
              if (!rows.length) return null;
              return (
                <Section key={s.id} id={`xp-${s.id}`} title={s.title} count={rows.length}>
                  <ul className="m-0 flex list-none flex-col p-0">
                    {rows.map((i) => (
                      <ListRow key={i.id} locale={lang}
                        leading={i.agentId ? <Avatar kind="agent" agentId={i.agentId} size="sm" name={name(i.agentId)} decorative /> : i.personId ? <Avatar size="sm" name={name(i.personId)} decorative /> : undefined}
                        title={<bdi dir="auto">{bi(i.item)}</bdi>}
                        meta={[name(i.agentId ?? i.personId), kindWord[i.kind], bi(i.detail), ...(i.notified?.length ? [t(`Told ${i.notified.map(name).join(', ')}`, `أُبلغ ${i.notified.map(name).join('، ')}`)] : [])]}
                        trailing={
                          <span className="flex flex-wrap items-center justify-end gap-s3">
                            <RelativeTime date={i.at} locale={lang} tense={new Date(i.at) > new Date() ? 'future' : undefined} className="text-caption text-fg-tertiary" tone="inherit" />
                            {s.act && <TextButton onClick={async () => { await extendGrant(i.id, 30); refresh(); toast({ message: t('Extended by 30 days', 'مُدد 30 يومًا') }); }}>{t('Extend', 'تمديد')}</TextButton>}
                            {s.act && <TextButton tone="muted" onClick={async () => { await endGrant(i.id); refresh(); toast({ message: t('Ended. Runs finish their current step.', 'انتهى، وتكمل التشغيلات خطوتها الحالية.') }); }}>{t('End now', 'إنهاء الآن')}</TextButton>}
                            {i.kind === 'orphan' && i.agentId && <Link href={`/agents/${i.agentId}`}>{t('Assign owner', 'تعيين مالك')}</Link>}
                            {(i.kind === 'degraded' || i.kind === 'paused') && i.agentId && <Link href={`/agents/${i.agentId}`}>{t('Open agent', 'فتح الوكيل')}</Link>}
                            {i.kind === 'returned' && <Link href="/inbox">{t('Open inbox', 'فتح صندوق الوارد')}</Link>}
                          </span>
                        } />
                    ))}
                  </ul>
                </Section>
              );
            })}
          </>
        )}
      </Async>
    </div>
  );
}

/* ---------- Ledger (S22.8) ---------- */
function Ledger() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const { show: toast } = useToast();
  const rv = useApi([KEY, 'revokes'], listRevokes);
  const ch = useApi([KEY, 'changes'], listChanges);
  const ex = useApi([KEY, 'exceptions'], listExceptions);
  const ready = rv.data && ch.data && ex.data;
  const entries: LedgerEntry[] = ready ? [
    ...rv.data!.map((r): LedgerEntry => ({ id: r.id, at: r.at, actor: { name: name(r.byId), kind: 'person' }, sentence: t(`Revoked ${bi(r.item)} everywhere`, `ألغى ${bi(r.item)} في كل مكان`), reason: bi(r.reason), links: [{ label: t('Status', 'الحالة'), href: `/access/changes/revokes/${r.id}` }] })),
    ...ch.data!.map((c): LedgerEntry => ({ id: c.id, at: c.at, actor: { name: name(c.authorId), kind: 'person' }, sentence: c.state === 'pending' ? t(`Proposed: ${bi(c.title)}`, `اقترح: ${bi(c.title)}`) : c.state === 'applied' ? t(`Applied: ${bi(c.title)}`, `طُبق: ${bi(c.title)}`) : t(`Declined: ${bi(c.title)}`, `رُفض: ${bi(c.title)}`), reason: bi(c.reason), diff: { before: c.before, after: c.after } })),
    ...ex.data!.map((x): LedgerEntry => ({ id: x.id, at: x.grantedAt, actor: { name: name(x.grantedById), kind: 'person' }, sentence: t(`Granted ${name(x.holder.id)} an exception: ${bi(x.item)}`, `منح ${name(x.holder.id)} استثناءً: ${bi(x.item)}`), reason: bi(x.reason) })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at)) : [];
  if (!ready || rv.isError) return <Async q={rv} what={{ en: 'the ledger', ar: 'السجل' }}>{() => null}</Async>;
  if (!entries.length) return <EmptyState kind="none-today" locale={lang} title={t('No access changes yet.', 'لا توجد تغييرات وصول بعد.')} />;
  return <LedgerTimeline scope="workspace" heading={false} entries={entries} locale={lang} canExport onExport={() => toast({ message: t('Ledger exported', 'صُدّر السجل'), tone: 'success' })} />;
}
