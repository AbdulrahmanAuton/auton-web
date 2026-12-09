import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Plus } from 'lucide-react';
import {
  Avatar, Button, Checkbox, DataTable, Dialog, DiffView, EmptyState, Field, FactsRow, ImpactSummary, InlineAlert, Input, Link, ListRow, NumberInput, PageHeader,
  PersonPicker, RelativeTime, StatusText, Switch, Textarea, Tooltip, useToast, type DataTableColumn,
} from '@auton/ui';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { addExternal, fetchCard, getExternal, getExternalAgent, saveExternal, setA2A, setExternalStatus } from './api';
import { Page, useCanAct, useDirectory, useNames, useRefresh, useWords, personOf } from './shared';
import type { DataClass, ExternalAgent } from './types';

const CLASSES: DataClass[] = ['public', 'internal', 'confidential', 'personal', 'financial', 'payment'];

function useExtWords() {
  const t = useT();
  return {
    sig: { verified: t('Verified', 'موثّقة'), self: t('Self-asserted', 'غير موثّقة'), expired: t('Signature expired', 'انتهى التوقيع') } as Record<ExternalAgent['signature'], string>,
    status: { allowed: t('Allowed', 'مسموح'), suspended: t('Suspended', 'معلّق'), revoked: t('Revoked', 'ملغى'), review: t('Waiting for review', 'بانتظار المراجعة') } as Record<ExternalAgent['status'], string>,
    tone: { allowed: 'success', suspended: 'warning', revoked: 'danger', review: 'neutral' } as const,
  };
}

/** A16 External and vendor agents: A2A switches and the allow list. */
export function ExternalScreen() {
  const t = useT();
  const q = useApi(['registry-external'], getExternal);
  return (
    <Page title={t('External agents', 'الوكلاء الخارجيون')}>
      <Async q={q} what={{ en: 'external agents', ar: 'الوكلاء الخارجيين' }}>{(d) => <ListBody a2a={d.a2a} list={d.list} />}</Async>
    </Page>
  );
}

function ListBody({ a2a, list }: { a2a: { outgoing: boolean; incoming: boolean }; list: ExternalAgent[] }) {
  const nav = useNavigate();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const w = useWords();
  const x = useExtWords();
  const refresh = useRefresh();
  const { canAct } = useCanAct();
  const [saving, setSaving] = useState(false);
  const cols: DataTableColumn<ExternalAgent>[] = [
    { id: 'name', header: t('Agent', 'الوكيل'), width: 220, list: 'title', sortValue: (e) => bi(e.name),
      cell: (e) => (
        <span className="flex min-w-0 items-center gap-s3">
          <Avatar kind="agent" size="sm" name={bi(e.name)} agentId={e.id} decorative />
          <span className="flex min-w-0 flex-col"><bdi dir="auto" className="truncate">{bi(e.name)}</bdi><bdi dir="ltr" className="truncate text-caption text-fg-tertiary">{e.vendor}</bdi></span>
        </span>
      ) },
    { id: 'domain', header: t('Issuing domain', 'النطاق المُصدِر'), width: 180, priority: 'low', list: 'none', cell: (e) => <bdi dir="ltr" className="font-mono text-caption">{e.domain}</bdi> },
    { id: 'card', header: t('Agent card', 'بطاقة الوكيل'), width: 160, list: 'meta', cell: (e) => <StatusText tone={e.signature === 'verified' ? 'success' : 'warning'}>{x.sig[e.signature]}</StatusText> },
    { id: 'data', header: t('Data it may receive', 'البيانات المسموح إرسالها'), width: 190, list: 'none', cell: (e) => (e.dataClasses.length ? e.dataClasses.map((c) => w.dataClass[c]).join(', ') : <span className="text-fg-tertiary">{t('None', 'لا شيء')}</span>) },
    { id: 'owner', header: t('Approving owner', 'المالك المعتمِد'), width: 140, list: 'meta', cell: (e) => (e.ownerId ? name(e.ownerId) : <span className="text-fg-tertiary">{t('Not set', 'غير محدد')}</span>) },
    { id: 'status', header: t('Status', 'الحالة'), width: 170, list: 'trailing', sortValue: (e) => e.status,
      cell: (e) => <StatusText tone={x.tone[e.status]} detail={e.status === 'allowed' && e.lastCall ? <RelativeTime date={e.lastCall} locale={lang} tone="inherit" /> : undefined}>{x.status[e.status]}</StatusText> },
  ];
  const toggle = (dir: 'outgoing' | 'incoming', v: boolean) => { setSaving(true); void setA2A(dir, v).then(() => refresh('registry-external')).finally(() => setSaving(false)); };
  return (
    <>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('External agents', 'الوكلاء الخارجيون')}
        facts={[
          { label: t('Allowed', 'مسموح'), value: list.filter((e) => e.status === 'allowed').length, numeric: true },
          { label: t('Suspended', 'معلّق'), value: list.filter((e) => e.status === 'suspended').length, numeric: true },
          { label: t('Waiting for review', 'بانتظار المراجعة'), value: list.filter((e) => e.status === 'review').length, numeric: true },
        ]}
        actions={canAct ? <Button variant="primary" iconStart={Plus} asChild><a href="/admin/external/new">{t('Add external agent', 'إضافة وكيل خارجي')}</a></Button> : undefined} />
      <section className="mt-s6 flex max-w-[720px] flex-col divide-y divide-line-default" aria-label={t('Agent to agent calls', 'الاستدعاء بين الوكلاء')}>
        <div className="py-s3"><Switch label={t('Calls going out', 'الاستدعاءات الصادرة')} hint={t('Our agents call allowed agents only', 'تستدعي وكلاؤنا الوكلاء المسموح بهم فقط')} checked={a2a.outgoing} disabled={!canAct} pending={saving} onCheckedChange={(v) => toggle('outgoing', v)} /></div>
        <div className="py-s3"><Switch label={t('Calls coming in', 'الاستدعاءات الواردة')} hint={t('Not available at launch', 'غير متاح عند الإطلاق')} checked={a2a.incoming} disabled /></div>
      </section>
      <div className="mt-s6">
        <DataTable label={t('Allow list', 'قائمة السماح')} columns={cols} rows={list} getRowId={(e) => e.id} rowLabel={(e) => bi(e.name)} onNavigate={nav} rowHref={(e) => `/admin/external/${e.id}`} paging="none" locale={lang}
          alert={!a2a.outgoing ? <InlineAlert tone="warning" locale={lang} message={t('Calls going out are off. Linked steps to these agents take their error path.', 'الاستدعاءات الصادرة متوقفة، وتأخذ الخطوات المرتبطة بهذه الوكلاء مسار الخطأ.')} /> : undefined}
          empty={<EmptyState kind="first-use" title={t('No external agents', 'لا وكلاء خارجيين')} description={t('Agents from outside are reached only through this list.', 'لا يُتواصل مع الوكلاء الخارجيين إلا عبر هذه القائمة.')} locale={lang}
            action={canAct ? { label: t('Add external agent', 'إضافة وكيل خارجي'), href: '/admin/external/new', variant: 'link' } : undefined} />} />
      </div>
    </>
  );
}

/** A16.2 to A16.7: one external agent, its card, skills, data classes, limits, open tasks, suspend, revoke, approve again after a card change. */
export function ExternalDetailScreen() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const q = useApi(['registry-external-agent', id], () => getExternalAgent(id));
  const title = q.data ? bi(q.data.name) : t('External agent', 'وكيل خارجي');
  return (
    <Page title={title} width="reading" breadcrumbs={[{ label: t('External agents', 'الوكلاء الخارجيون'), href: '/admin/external' }, { label: title, loading: q.isLoading }]}>
      <Async q={q} what={{ en: 'this agent', ar: 'هذا الوكيل' }}>{(e) => <Detail key={e.id + e.status} e={e} />}</Async>
    </Page>
  );
}

function Detail({ e }: { e: ExternalAgent }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const w = useWords();
  const x = useExtWords();
  const toast = useToast();
  const refresh = useRefresh();
  const people = useDirectory('person');
  const { canAct, me } = useCanAct();
  const [draft, setDraft] = useState(e);
  const [confirm, setConfirm] = useState<'suspended' | 'revoked' | 'allowed' | null>(null);
  const [reason, setReason] = useState('');
  const dirty = JSON.stringify(draft) !== JSON.stringify(e);
  const set = (p: Partial<ExternalAgent>) => setDraft((d) => ({ ...d, ...p }));
  const unsigned = e.signature !== 'verified';
  const needsApproval = e.status === 'review' || e.status === 'suspended';

  const approve = needsApproval && canAct ? (
    unsigned
      ? <Tooltip content={t('Signed agent cards only', 'البطاقات الموثّقة فقط')}><Button variant="primary" aria-disabled>{e.status === 'review' ? t('Allow agent', 'السماح بالوكيل') : t('Allow again', 'السماح مجددًا')}</Button></Tooltip>
      : <Button variant="primary" onClick={() => setConfirm('allowed')} data-open="allow">{e.status === 'review' ? t('Allow agent', 'السماح بالوكيل') : t('Allow again', 'السماح مجددًا')}</Button>
  ) : null;

  return (
    <>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={<span className="inline-flex items-center gap-s3"><Avatar kind="agent" size="lg" name={bi(e.name)} agentId={e.id} decorative /><bdi dir="auto">{bi(e.name)}</bdi></span>}
        facts={[
          { label: t('Vendor', 'المورد'), value: <bdi dir="ltr">{e.vendor}</bdi> },
          { label: t('Agent card', 'بطاقة الوكيل'), value: <StatusText tone={e.signature === 'verified' ? 'success' : 'warning'}>{x.sig[e.signature]}</StatusText> },
          { label: t('Status', 'الحالة'), value: <StatusText tone={x.tone[e.status]}>{x.status[e.status]}</StatusText> },
          { label: t('Approving owner', 'المالك المعتمِد'), value: e.ownerId ? name(e.ownerId) : null },
          { label: t('Approved by', 'وافق عليه'), value: e.approvedBy ? name(e.approvedBy) : null },
        ]}
        actions={canAct ? (
          <>
            {e.status === 'allowed' && <Button variant="secondary" onClick={() => setConfirm('suspended')} data-open="suspend">{t('Suspend', 'تعليق')}</Button>}
            {e.status !== 'revoked' && <Button variant="danger" onClick={() => setConfirm('revoked')} data-open="revoke">{t('Revoke', 'إلغاء')}</Button>}
            {approve}
          </>
        ) : undefined} />

      {(e.status === 'suspended' || e.status === 'revoked' || (e.status === 'review' && unsigned)) && <div className="mt-s5 flex flex-col gap-s4">
        {e.status === 'suspended' && e.statusReason && <InlineAlert tone="warning" locale={lang} message={t(`Suspended: ${bi(e.statusReason)}. Calls are held until an admin allows it again.`, `معلّق: ${bi(e.statusReason)}. الطلبات معلّقة حتى يسمح به مسؤول مجددًا.`)} />}
        {e.status === 'revoked' && e.statusReason && <InlineAlert tone="danger" locale={lang} message={t(`Revoked: ${bi(e.statusReason)}.`, `ملغى: ${bi(e.statusReason)}.`)} />}
        {e.status === 'review' && unsigned && <InlineAlert tone="danger" locale={lang} message={t('This card is not signed. Ask the vendor for a signed card; unsigned agents cannot be allowed.', 'هذه البطاقة غير موثّقة، فاطلب من المورد بطاقة موثّقة، ولا يُسمح بالوكلاء غير الموثّقين.')} />}
      </div>}

      {e.cardChange && (
        <section className="mt-s6 flex flex-col gap-s3">
          <h2 className="text-heading font-display">{t('Card changed', 'تغيّرت البطاقة')} <RelativeTime date={e.cardChange.at} locale={lang} tone="inherit" className="text-caption font-normal text-fg-tertiary" /></h2>
          <DiffView before={{ v: e.cardChange.before }} after={{ v: e.cardChange.after }} fields={[{ key: 'v', label: bi(e.cardChange.field) }]} locale={lang} />
        </section>
      )}

      <div className="mt-s6 flex flex-col gap-s6">
        <FactsRow layout="stack" facts={[
          { label: t('Issuing domain', 'النطاق المُصدِر'), value: <bdi dir="ltr" className="font-mono text-caption">{e.domain}</bdi> },
          { label: t('Agent card', 'بطاقة الوكيل'), value: <Link href={e.cardUrl} external newTabLabel={t('(opens in a new tab)', '(يفتح في تبويب جديد)')}><bdi dir="ltr">{e.cardUrl.replace('https://', '')}</bdi></Link> },
          { label: t('Write steps', 'خطوات الكتابة'), value: t('Always owned by an Auton agent', 'تتولاها دائمًا وكلاء أوتون') },
          { label: t('Calls, 30 days', 'الاستدعاءات، 30 يومًا'), value: e.calls30d, numeric: true },
        ]} />

        <Field as="group" label={t('Allowed skills', 'المهارات المسموحة')} locale={lang}>
          <div className="flex flex-col gap-s3">
            {draft.skills.map((s) => <Checkbox key={s.id} label={bi(s.name)} checked={s.allowed} disabled={!canAct || e.status === 'revoked'}
              onCheckedChange={(v) => set({ skills: draft.skills.map((k) => (k.id === s.id ? { ...k, allowed: v === true } : k)) })} />)}
          </div>
        </Field>
        <Field as="group" label={t('Data it may receive', 'البيانات المسموح إرسالها')} hint={t('Personal data needs a processing agreement under PDPL.', 'البيانات الشخصية تتطلب اتفاقية معالجة وفق نظام حماية البيانات.')} locale={lang}>
          <div className="grid gap-s3 min-[720px]:grid-cols-2">
            {CLASSES.map((c) => <Checkbox key={c} label={w.dataClass[c]} checked={draft.dataClasses.includes(c)} disabled={!canAct || e.status === 'revoked'}
              onCheckedChange={(v) => set({ dataClasses: v ? [...draft.dataClasses, c] : draft.dataClasses.filter((k) => k !== c) })} />)}
          </div>
        </Field>
        <div className="grid gap-s5 min-[720px]:grid-cols-3">
          <Field label={t('Most per task', 'الحد لكل مهمة')} locale={lang}><NumberInput format="money" value={draft.mandate.perTask} onValueChange={(v) => set({ mandate: { ...draft.mandate, perTask: v ?? 0 } })} min={0} locale={lang} disabled={!canAct} /></Field>
          <Field label={t('Calls per day', 'الاستدعاءات يوميًا')} locale={lang}><NumberInput format="integer" value={draft.mandate.callsPerDay} onValueChange={(v) => set({ mandate: { ...draft.mandate, callsPerDay: v ?? 0 } })} min={0} locale={lang} disabled={!canAct} /></Field>
          <Field label={t('No reply after', 'دون رد بعد')} hint={t('The step takes its error path', 'تأخذ الخطوة مسار الخطأ')} locale={lang}>
            <NumberInput format="integer" value={draft.timeoutMin} onValueChange={(v) => set({ timeoutMin: v ?? 1 })} min={1} max={120} unit={t('min', 'دقيقة')} locale={lang} disabled={!canAct} />
          </Field>
        </div>
        <Field label={t('Approving owner', 'المالك المعتمِد')} locale={lang}>
          <PersonPicker entries={people} value={draft.ownerId ?? null} onValueChange={(v) => set({ ownerId: (v as string) ?? undefined })} disabled={!canAct} locale={lang} />
        </Field>
        <Switch label={t('Available to link', 'متاح للربط')} hint={e.registryId ? t('Builders can add it as a step', 'يمكن للبناة إضافته كخطوة') : t('Register it in the registry first', 'سجّله في سجل الوكلاء أولًا')}
          checked={draft.linkable} disabled={!canAct || !e.registryId || e.status !== 'allowed'} onCheckedChange={(v) => set({ linkable: v })} />
        {e.registryId && <Link href={`/admin/agents/${e.registryId}`} standalone>{t('Open in registry', 'فتحه في سجل الوكلاء')}</Link>}
        {canAct && dirty && !needsApproval && (
          <div className="sticky bottom-0 z-sticky flex items-center gap-s3 border-t border-default py-s3 glass">
            <Button variant="primary" onClick={() => { void saveExternal(e.id, draft).then(async () => { await refresh('registry-external', 'registry-external-agent'); toast.show({ tone: 'success', message: t('Changes saved.', 'حُفظت التغييرات.') }); }); }}>{t('Save changes', 'حفظ التغييرات')}</Button>
            <Button variant="ghost" onClick={() => setDraft(e)}>{t('Discard', 'تجاهل')}</Button>
          </div>
        )}

        <section className="flex flex-col gap-s3">
          <h2 className="text-heading font-display">{t('Open tasks', 'المهام المفتوحة')}</h2>
          {e.openTasks.length ? (
            <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
              {e.openTasks.map((k) => <ListRow key={k.id} title={bi(k.skill)} href={`/runs/${k.runId}`} meta={[t(`For ${name(k.forId)}`, `لصالح ${name(k.forId)}`), <RelativeTime key="t" date={k.startedAt} locale={lang} tone="inherit" />]} locale={lang} />)}
            </ul>
          ) : <p className="text-body-sm text-fg-secondary">{t('No open tasks.', 'لا مهام مفتوحة.')}</p>}
        </section>
      </div>

      <Dialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }} tone={confirm === 'allowed' ? 'default' : 'danger'} locale={lang}
        title={confirm === 'allowed' ? t(`Allow ${bi(e.name)}?`, `السماح بـ ${bi(e.name)}؟`) : confirm === 'suspended' ? t(`Suspend ${bi(e.name)}?`, `تعليق ${bi(e.name)}؟`) : t(`Revoke ${bi(e.name)}?`, `إلغاء ${bi(e.name)}؟`)}
        description={confirm === 'allowed' ? t('Calls resume within the skills, data and limits set here.', 'تُستأنف الطلبات ضمن المهارات والبيانات والحدود المحددة هنا.')
          : confirm === 'suspended' ? t('Calls to it stop until it is allowed again.', 'تتوقف الطلبات إليه حتى يُسمح به مجددًا.') : t('Calls stop. Allowing it again needs a new review.', 'تتوقف الطلبات، والسماح به مجددًا يتطلب مراجعة جديدة.')}
        confirmLabel={confirm === 'allowed' ? t('Allow agent', 'السماح بالوكيل') : confirm === 'suspended' ? t('Suspend agent', 'تعليق الوكيل') : t('Revoke agent', 'إلغاء الوكيل')}
        confirmDisabled={confirm !== 'allowed' && !reason.trim()}
        onConfirm={() => { if (!confirm) return; const x = confirm; return (confirm === 'allowed' ? saveExternal(e.id, draft) : Promise.resolve()).then(() => setExternalStatus(e.id, x, reason, me)).then(async (r) => {
          await refresh('registry-external', 'registry-external-agent');
          toast.show({ tone: 'success', message: r.cancelled ? t(`${r.cancelled} open tasks cancelled with ${e.vendor} and recorded.`, `أُلغيت ${r.cancelled} مهام مفتوحة لدى ${e.vendor} وسُجّلت.`) : t('Saved.', 'حُفظ.') });
          setReason('');
        }); }}>
        {confirm && confirm !== 'allowed' && (
          <div className="flex flex-col gap-s5">
            <ImpactSummary density="inline" heading={false} locale={lang} items={[
              { kind: 'runs', direction: 'stop', count: e.openTasks.length, text: t('open tasks cancelled with the vendor', 'مهام مفتوحة تُلغى لدى المورد') },
              { kind: 'agents', direction: 'affected', count: e.registryId ? 2 : 0, severity: e.registryId ? 'warning' : 'none', text: t('agents that call it take their error path', 'وكلاء يستدعونه يأخذون مسار الخطأ') },
            ]} />
            <Field label={t('Reason', 'السبب')} locale={lang}><Textarea value={reason} onChange={(ev) => setReason(ev.target.value)} dir="auto" autoGrow /></Field>
          </div>
        )}
      </Dialog>
    </>
  );
}

/** A16.2 add flow: fetch the card, check its signature (D20: signed only), set skills, data classes, limits and owner. */
export function ExternalNewScreen() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const toast = useToast();
  const refresh = useRefresh();
  const w = useWords();
  const x = useExtWords();
  const people = useDirectory('person');
  const { me } = useCanAct();
  const [url, setUrl] = useState('');
  const [card, setCard] = useState<Awaited<ReturnType<typeof fetchCard>> | null>(null);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  const [classes, setClasses] = useState<DataClass[]>(['internal']);
  const [perTask, setPerTask] = useState<number | null>(2);
  const [perDay, setPerDay] = useState<number | null>(200);
  const [timeout, setTimeoutMin] = useState<number | null>(10);
  const [owner, setOwner] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setCard(null); setError(null); }, [url]);

  const fetchIt = async () => {
    setFetching(true); setError(null);
    try { const c = await fetchCard(url); setCard(c); setSkills([]); } catch (e) { setError(e instanceof ApiError && e.message.startsWith('That address') ? t('That address is not an https agent card. Check it and try again.', 'هذا العنوان ليس بطاقة وكيل عبر https، فتحقق منه وأعد المحاولة.') : t("Couldn't reach the card. Try again.", 'تعذّر الوصول إلى البطاقة، أعد المحاولة.')); } finally { setFetching(false); }
  };
  const errs = { skills: !skills.length ? t('Allow at least one skill.', 'اسمح بمهارة واحدة على الأقل.') : undefined, owner: !owner ? t('Name the owner who answers for it.', 'حدد المالك المسؤول عنه.') : undefined };
  const add = async () => {
    setTried(true);
    if (!card || card.signature !== 'verified' || errs.skills || errs.owner) return;
    setSaving(true);
    try {
      const a = await addExternal({ url, name: card.name, vendor: card.vendor, domain: card.domain, signature: card.signature, skills: card.skills.map((s) => ({ ...s, allowed: skills.includes(s.id) })),
        dataClasses: classes, perTask: perTask ?? 0, callsPerDay: perDay ?? 0, ownerId: owner!, timeoutMin: timeout ?? 10 }, me);
      await refresh('registry-external');
      toast.show({ tone: 'success', message: t(`${bi(a.name)} added to the allow list.`, `أُضيف ${bi(a.name)} إلى قائمة السماح.`) });
      nav(`/admin/external/${a.id}`);
    } finally { setSaving(false); }
  };

  return (
    <Page title={t('Add external agent', 'إضافة وكيل خارجي')} width="reading" breadcrumbs={[{ label: t('External agents', 'الوكلاء الخارجيون'), href: '/admin/external' }, { label: t('Add', 'إضافة') }]}>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Add external agent', 'إضافة وكيل خارجي')} />
      <div className="mt-s6 flex max-w-[640px] flex-col gap-s5">
        <form className="flex items-end gap-s3" onSubmit={(e) => { e.preventDefault(); void fetchIt(); }}>
          <Field className="min-w-0 flex-1" label={t('Agent card URL', 'رابط بطاقة الوكيل')} error={error ?? undefined} locale={lang}>
            <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} dir="ltr" mono placeholder="https://" />
          </Field>
          <Button type="submit" variant="secondary" loading={fetching}>{fetching ? t('Checking', 'جارٍ الفحص') : t('Check card', 'فحص البطاقة')}</Button>
        </form>

        {card && (
          <>
            {card.known && <InlineAlert tone="warning" locale={lang} message={t('This agent is already on the allow list.', 'هذا الوكيل موجود في قائمة السماح.')} action={{ label: t('Open it', 'فتحه'), href: `/admin/external/${card.known}` }} />}
            <FactsRow layout="stack" facts={[
              { label: t('Name', 'الاسم'), value: bi(card.name) },
              { label: t('Vendor', 'المورد'), value: <bdi dir="ltr">{card.vendor}</bdi> },
              { label: t('Issuing domain', 'النطاق المُصدِر'), value: <bdi dir="ltr" className="font-mono text-caption">{card.domain}</bdi> },
              { label: t('Signature', 'التوقيع'), value: <StatusText tone={card.signature === 'verified' ? 'success' : 'warning'}>{x.sig[card.signature]}{card.keyId ? ` · ${card.keyId}` : ''}</StatusText> },
            ]} />
            {card.signature !== 'verified' ? (
              <InlineAlert tone="danger" locale={lang} message={t('Unsigned cards cannot be allowed. Ask the vendor for a signed card.', 'لا يُسمح بالبطاقات غير الموثّقة، فاطلب من المورد بطاقة موثّقة.')} />
            ) : (
              <>
                <Field as="group" label={t('Allowed skills', 'المهارات المسموحة')} error={tried ? errs.skills : undefined} locale={lang}>
                  <div className="flex flex-col gap-s3">
                    {card.skills.map((s) => <Checkbox key={s.id} label={bi(s.name)} checked={skills.includes(s.id)} onCheckedChange={(v) => setSkills((k) => (v ? [...k, s.id] : k.filter((i) => i !== s.id)))} />)}
                  </div>
                </Field>
                <Field as="group" label={t('Data it may receive', 'البيانات المسموح إرسالها')} hint={t('Personal data needs a processing agreement under PDPL.', 'البيانات الشخصية تتطلب اتفاقية معالجة وفق نظام حماية البيانات.')} locale={lang}>
                  <div className="grid gap-s3 min-[720px]:grid-cols-2">
                    {CLASSES.map((c) => <Checkbox key={c} label={w.dataClass[c]} checked={classes.includes(c)} onCheckedChange={(v) => setClasses((k) => (v ? [...k, c] : k.filter((i) => i !== c)))} />)}
                  </div>
                </Field>
                <div className="grid gap-s5 min-[720px]:grid-cols-3">
                  <Field label={t('Most per task', 'الحد لكل مهمة')} locale={lang}><NumberInput format="money" value={perTask} onValueChange={setPerTask} min={0} locale={lang} /></Field>
                  <Field label={t('Calls per day', 'الاستدعاءات يوميًا')} locale={lang}><NumberInput format="integer" value={perDay} onValueChange={setPerDay} min={0} locale={lang} /></Field>
                  <Field label={t('No reply after', 'دون رد بعد')} locale={lang}><NumberInput format="integer" value={timeout} onValueChange={setTimeoutMin} min={1} max={120} unit={t('min', 'دقيقة')} locale={lang} /></Field>
                </div>
                <Field label={t('Approving owner', 'المالك المعتمِد')} error={tried ? errs.owner : undefined} locale={lang}>
                  <PersonPicker entries={people} value={owner} onValueChange={(v) => setOwner(v as string | null)}
                    eligibility={(e) => (personOf(e.id)?.status === 'active' ? { allowed: true } : { allowed: false, reason: t('Not active', 'غير نشط') })} locale={lang} />
                </Field>
                <p className="text-body-sm text-fg-secondary">{t('Write steps stay with an Auton agent.', 'تبقى خطوات الكتابة لدى وكلاء أوتون.')}</p>
              </>
            )}
          </>
        )}
        <div className="flex flex-wrap gap-s3 pt-s3">
          <Button variant="primary" aria-disabled={!card || card.signature !== 'verified' || undefined} loading={saving} onClick={() => void add()}>{t('Add to allow list', 'إضافة إلى قائمة السماح')}</Button>
          <Button variant="ghost" asChild><a href="/admin/external">{t('Cancel', 'إلغاء')}</a></Button>
        </div>
      </div>
    </Page>
  );
}
