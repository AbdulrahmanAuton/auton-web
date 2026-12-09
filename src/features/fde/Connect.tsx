import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Plug } from 'lucide-react';
import {
  Button, CodeBlock, DataTable, Dialog, Field, IdText, InlineAlert, Input, ListRow, PageHeader, PersonPicker, ProgressMeter, Radio, RelativeTime,
  Select, StatusText, Stepper, TextButton, type DataTableColumn, type DirectoryEntry, type StepperStep,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { GROUPS, TEAMS } from '../../api/fixtures/org';
import { PEOPLE } from '../../api/fixtures/people';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { addConnector, getConnector, listConnectors, matchSource, retryFailed, runPreflight, setFreshness } from './api';
import type { FdeConnector, Unmatched } from './types';
import { FdeShell, GrantNote, Section, Tone, useAct, useDuration, useWords } from './ui';

const FRESH = [15, 30, 60, 240, 1440];

/** /fde/connect: connectors this FDE sets up with the customer's IT owner (F4). */
export function ConnectPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const w = useWords();
  const dur = useDuration();
  const act = useAct();
  const { org } = useSession();
  const q = useApi(['fde', 'connectors', org.id], () => listConnectors(org.id));
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [priv, setPriv] = useState('no');
  const [owner, setOwner] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const cols: DataTableColumn<FdeConnector>[] = [
    { id: 'name', header: t('Connector', 'الموصّل'), width: 200, list: 'title', sortValue: (c) => c.name,
      cell: (c) => <span className="flex min-w-0 flex-col"><bdi dir="ltr" className="truncate">{c.name}</bdi><span className="text-caption text-fg-tertiary">{bi(c.system)}{c.privateNetwork ? t(' · through relay', ' · عبر المرحّل') : ''}</span></span> },
    { id: 'health', header: t('Health', 'الحالة'), width: 200, list: 'trailing', sortValue: (c) => ['expired', 'failing', 'behind', 'setup', 'syncing', 'healthy'].indexOf(c.health), cell: (c) => <Tone v={w.health[c.health]} /> },
    { id: 'it', header: t('IT owner', 'مسؤول التقنية'), width: 170, list: 'meta', cell: (c) => bi(c.itOwner) },
    { id: 'fresh', header: t('Last sync', 'آخر مزامنة'), width: 150, list: 'meta', sortValue: (c) => c.lastSync ?? '',
      cell: (c) => <span className="flex flex-col">{c.lastSync ? <RelativeTime date={c.lastSync} locale={lang} tone="inherit" /> : <span className="text-fg-tertiary">{t('Not yet', 'لم تتم بعد')}</span>}<span className="text-caption text-fg-tertiary">{t(`Target ${dur(c.freshnessMin)}`, `الهدف ${dur(c.freshnessMin)}`)}</span></span> },
    { id: 'perm', header: t('Permission sync', 'مزامنة الصلاحيات'), width: 150, list: 'none', cell: (c) => (c.permSync ? <StatusText tone="success">{t('On', 'مفعّلة')}</StatusText> : <StatusText tone="muted">{t('Off', 'متوقفة')}</StatusText>) },
    { id: 'unmatched', header: t('Unmatched', 'غير مطابق'), width: 110, align: 'end', list: 'none', sortValue: (c) => c.unmatched.filter((u) => !u.matched).length,
      cell: (c) => { const n = c.unmatched.filter((u) => !u.matched).length; return n ? <StatusText tone="warning">{n}</StatusText> : <span className="tabular-nums text-fg-tertiary">0</span>; } },
  ];

  return (
    <FdeShell title={t('Connectors', 'الموصّلات')}>
      <Async q={q} what={{ en: 'connectors', ar: 'الموصّلات' }} isEmpty={(d) => d.length === 0}
        empty={{ kind: 'first-use', icon: Plug, title: t('No customer systems connected yet', 'لم يُربط أي نظام لدى العميل بعد'), description: t('Set up the first connector with the customer IT owner.', 'أعدّ أول موصّل مع مسؤول التقنية لدى العميل.'), action: { label: t('Add connector', 'إضافة موصّل'), onSelect: () => setAdding(true) } }}>
        {(list) => (
          <div className="flex flex-col gap-s6">
            <PageHeader title={t('Connectors', 'الموصّلات')}
              facts={[
                { label: t('Healthy', 'سليمة'), value: t(`${list.filter((c) => c.health === 'healthy').length} of ${list.length}`, `${list.filter((c) => c.health === 'healthy').length} من ${list.length}`), numeric: true },
                { label: t('Unmatched identities', 'هويات غير مطابقة'), value: list.reduce((n, c) => n + c.unmatched.filter((u) => !u.matched).length, 0), numeric: true },
                { label: t('Through relay', 'عبر المرحّل'), value: list.filter((c) => c.privateNetwork).length, numeric: true },
              ]}
              actions={<Button variant="primary" onClick={() => setAdding(true)}>{t('Add connector', 'إضافة موصّل')}</Button>} />
            <GrantNote />
            {list.filter((c) => c.alert || c.relay?.status === 'preflight_failed').map((c) => (
              <InlineAlert key={c.id} tone={c.health === 'behind' ? 'warning' : 'danger'} locale={lang} action={{ label: t('Open', 'فتح'), href: `/fde/connect/${c.id}` }}
                message={<><bdi dir="ltr">{c.name}</bdi>: {c.alert ? bi(c.alert) : t('relay checks failed. Setup is paused.', 'فشلت فحوص المرحّل وتوقف الإعداد.')}</>} />
            ))}
            <DataTable label={t('Connectors', 'الموصّلات')} locale={lang} columns={cols} rows={list} getRowId={(c) => c.id} rowLabel={(c) => c.name} rowHref={(c) => `/fde/connect/${c.id}`} paging="none" defaultSort={{ id: 'health', direction: 'asc' }} />
          </div>
        )}
      </Async>
      <Dialog open={adding} onOpenChange={(o) => { setAdding(o); setErrors({}); }} locale={lang} title={t('Add connector', 'إضافة موصّل')} confirmLabel={t('Start setup', 'بدء الإعداد')} pendingLabel={t('Starting', 'جارٍ البدء')}
        onConfirm={async () => {
          const e: Record<string, string> = {};
          if (!name.trim()) e.name = t('Name the system, for example Oracle Treasury.', 'سمِّ النظام، مثل Oracle Treasury.');
          if (!owner.trim()) e.owner = t('Name the person in customer IT who sets it up with you.', 'سمِّ الشخص في تقنية العميل الذي يعدّه معك.');
          setErrors(e);
          if (Object.keys(e).length) throw new ApiError('error', 'invalid');
          const id = await act(() => addConnector(org.id, { name: name.trim(), privateNetwork: priv === 'yes', itOwner: owner.trim() }), t('Setup started. Recorded in the ledger.', 'بدأ الإعداد وسُجّل في السجل.'));
          if (id) nav(`/fde/connect/${id}`);
        }}>
        <div className="flex flex-col gap-s4">
          <Field label={t('System', 'النظام')} error={errors.name}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('Is it on a private network?', 'هل هو على شبكة خاصة؟')} as="group" hint={t('Private systems connect through the outbound-only relay.', 'تتصل الأنظمة الخاصة عبر مرحّل باتجاه صادر فقط.')}>
            <Radio value={priv} onValueChange={setPriv} orientation="horizontal" options={[{ value: 'no', label: t('No', 'لا') }, { value: 'yes', label: t('Yes', 'نعم') }]} />
          </Field>
          <Field label={t('Customer IT owner', 'مسؤول التقنية لدى العميل')} error={errors.owner}><Input value={owner} onChange={(e) => setOwner(e.target.value)} /></Field>
        </div>
      </Dialog>
    </FdeShell>
  );
}

/** /fde/connect/:id: setup checklist with the IT owner, relay preflight, permission sync, freshness, first sync and unmatched identities (F4.1 to F4.5). */
export function ConnectorPage() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const dur = useDuration();
  const act = useAct();
  const q = useApi(['fde', 'connector', id], () => getConnector(id));
  const [checking, setChecking] = useState(false);
  const [match, setMatch] = useState<Unmatched | null>(null);
  const [matchTo, setMatchTo] = useState<string | null>(null);
  const dir: DirectoryEntry[] = [
    ...PEOPLE.filter((p) => p.status === 'active').map((p) => ({ id: p.id, type: 'person' as const, name: bi(p.name), email: p.email, team: bi(TEAMS.find((x) => x.id === p.teamId)?.name ?? { en: '', ar: '' }) })),
    ...GROUPS.map((g) => ({ id: g.id, type: 'group' as const, name: bi(g.name), members: g.memberIds.length })),
  ];
  const name = q.data?.name ?? t('Connector', 'الموصّل');

  return (
    <FdeShell title={name} breadcrumbs={[{ label: t('Connectors', 'الموصّلات'), href: '/fde/connect' }, { label: name }]}>
      <Async q={q} what={{ en: 'this connector', ar: 'هذا الموصّل' }}>
        {(c) => {
          const relayFailed = c.relay?.status === 'preflight_failed';
          const failing = c.relay?.checks.find((k) => k.ok === false);
          const steps: StepperStep[] = c.steps.map((s) => ({
            id: s.id, title: bi(s.label), state: s.state, detail: s.who === 'it' ? t(`Customer IT: ${bi(c.itOwner)}`, `تقنية العميل: ${bi(c.itOwner)}`) : t('You', 'أنت'),
            reason: s.state === 'error' ? t('Relay check failed. See below.', 'فشل فحص المرحّل، انظر أدناه.') : undefined,
          }));
          const unmatched = c.unmatched.filter((u) => !u.matched);
          const hidden = unmatched.reduce((n, u) => n + u.items, 0);
          const ucols: DataTableColumn<Unmatched>[] = [
            { id: 'src', header: t('In the source', 'في المصدر'), width: 260, list: 'title', cell: (u) => <span className="flex flex-col"><bdi dir="ltr">{u.source}</bdi><span className="text-caption text-fg-tertiary">{u.kind === 'group' ? t('Group', 'مجموعة') : t('User', 'مستخدم')}</span></span> },
            { id: 'items', header: t('Items hidden', 'عناصر مخفية'), width: 130, align: 'end', list: 'trailing', sortValue: (u) => u.items, cell: (u) => (u.matched ? <StatusText tone="success">{t('Matched', 'طوبق')}</StatusText> : <span className="tabular-nums">{u.items.toLocaleString('en')}</span>) },
            { id: 'note', header: t('Why', 'السبب'), width: 260, list: 'meta', cell: (u) => (u.suggestion ? bi(u.suggestion) : null) },
          ];
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader kind={{ label: t('Connectors', 'الموصّلات'), href: '/fde/connect' }} title={<bdi dir="ltr">{c.name}</bdi>}
                facts={[
                  { label: t('Health', 'الحالة'), value: <Tone v={w.health[c.health]} /> },
                  { label: t('IT owner', 'مسؤول التقنية'), value: bi(c.itOwner) },
                  { label: t('Network', 'الشبكة'), value: c.privateNetwork ? t('Private, through relay', 'خاصة، عبر المرحّل') : t('Internet', 'الإنترنت') },
                  { label: t('Freshness target', 'هدف الحداثة'), value: dur(c.freshnessMin) },
                  { label: t('Last sync', 'آخر مزامنة'), value: c.lastSync ? <RelativeTime date={c.lastSync} locale={lang} tone="inherit" /> : null },
                ]}
                factsEmptyText={t('Not yet', 'لم تتم بعد')}
                actions={relayFailed ? <Button variant="primary" loading={checking} onClick={async () => { setChecking(true); try { await act(() => runPreflight(c.id), (r) => (r.passed ? t('Relay checks passed.', 'اجتاز المرحّل الفحوص.') : t('Relay checks failed again. Nothing changed.', 'فشلت فحوص المرحّل مجددًا ولم يتغير شيء.'))); } finally { setChecking(false); } }}>{checking ? t('Checking', 'جارٍ الفحص') : t('Run checks again', 'إعادة الفحص')}</Button> : undefined} />
              <GrantNote />
              {c.alert && <InlineAlert tone={c.health === 'behind' ? 'warning' : 'danger'} locale={lang} message={<>{bi(c.alert)} {t(`You and ${bi(c.itOwner)} were alerted.`, `نُبّهت أنت و${bi(c.itOwner)}.`)}</>} />}

              {steps.length > 0 && (
                <Section first id="checklist" title={t('Setup with customer IT', 'الإعداد مع تقنية العميل')}>
                  <Stepper steps={steps} orientation="vertical" navigation="linear" showCount label={t('Setup steps', 'خطوات الإعداد')} locale={lang} className="max-w-[40rem]" />
                </Section>
              )}

              {c.relay && (
                <Section first={!steps.length} id="relay" title={t('Relay', 'المرحّل')}>
                  <p className="m-0 text-body-sm text-fg-secondary">{t('Outbound only. Nothing opens inbound on the customer network.', 'باتجاه صادر فقط، ولا يُفتح أي منفذ وارد في شبكة العميل.')}</p>
                  <div className="flex flex-wrap items-center gap-s3 text-body-sm"><span className="text-fg-secondary">{t('Host', 'المضيف')}</span><IdText value={c.relay.host} locale={lang} /></div>
                  {relayFailed && failing && <InlineAlert tone="danger" locale={lang} message={<>{t('Preflight failed:', 'فشل الفحص المسبق:')} {bi(failing.label)}. {failing.detail && bi(failing.detail)}</>} />}
                  {c.relay.checks.length > 0 && (
                    <ul className="m-0 flex list-none flex-col p-0">
                      {c.relay.checks.map((k) => <ListRow key={k.id} locale={lang} title={bi(k.label)} trailing={k.ok === true ? <StatusText tone="success">{t('Passed', 'نجح')}</StatusText> : k.ok === false ? <StatusText tone="danger">{t('Failed', 'فشل')}</StatusText> : <StatusText tone="muted">{t('Not run', 'لم يُفحص')}</StatusText>} />)}
                    </ul>
                  )}
                  {c.relay.status !== 'connected' && (
                    <CodeBlock language="bash" title={t('Install on a server inside the network', 'التثبيت على خادم داخل الشبكة')} locale={lang}
                      code={`curl -fsSL https://get.auton.ai/relay | sudo sh -s -- \\\n  --org ${c.orgId} --token rly_••••••••4a2f --outbound-only`} redact={['token']} />
                  )}
                </Section>
              )}

              <Section id="sync" title={t('Permission sync and freshness', 'مزامنة الصلاحيات والحداثة')}>
                <div className="flex flex-col gap-s4 min-[720px]:flex-row min-[720px]:items-end min-[720px]:gap-s6">
                  <div className="flex flex-col gap-s1">
                    <span className="text-label text-fg-secondary">{t('Permission sync', 'مزامنة الصلاحيات')}</span>
                    {c.permSync ? <StatusText tone="success">{t('On. Agents see only what each person may see.', 'مفعّلة، ولا ترى الوكلاء إلا ما يحق لكل شخص رؤيته.')}</StatusText> : <StatusText tone="warning">{t('Off until setup reaches it', 'متوقفة حتى يصل إليها الإعداد')}</StatusText>}
                  </div>
                  <Field label={t('Freshness target', 'هدف الحداثة')} className="max-w-[16rem]">
                    <Select value={String(c.freshnessMin)} onChange={(e) => act(() => setFreshness(c.id, Number(e.target.value)), t('Freshness target saved.', 'حُفظ هدف الحداثة.'))}>
                      {FRESH.map((m) => <option key={m} value={m}>{dur(m)}</option>)}
                    </Select>
                  </Field>
                </div>
              </Section>

              {c.firstSync && (
                <Section id="first" title={t('First sync', 'المزامنة الأولى')}>
                  <ProgressMeter className="max-w-[40rem]" label={t(`${c.name} first sync`, `المزامنة الأولى لـ ${c.name}`)} total={c.firstSync.total} live locale={lang}
                    parts={[
                      { key: 'd', label: t('Synced', 'متزامن'), count: c.firstSync.done, tone: 'success' },
                      { key: 'f', label: t('Failed', 'فشل'), count: c.firstSync.failed, tone: 'danger' },
                      { key: 'w', label: t('Waiting', 'بالانتظار'), count: c.firstSync.total - c.firstSync.done - c.firstSync.failed, tone: 'neutral' },
                    ]}
                    meta={t(`About ${dur(c.firstSync.etaMin)} left`, `بقي نحو ${dur(c.firstSync.etaMin)}`)}
                    action={c.firstSync.failed > 0 ? <TextButton tone="muted" onClick={() => act(() => retryFailed(c.id), t('Failed items queued again.', 'أُعيدت العناصر الفاشلة إلى القائمة.'))}>{t('Retry failed', 'إعادة الفاشلة')}</TextButton> : undefined} />
                  {c.firstSync.failures.length > 0 && (
                    <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Failed items', 'العناصر الفاشلة')}>
                      {c.firstSync.failures.map((f) => <ListRow key={f.item} locale={lang} title={<bdi dir="ltr">{f.item}</bdi>} trailing={<StatusText tone="danger">{bi(f.reason)}</StatusText>} />)}
                      {c.firstSync.failed > c.firstSync.failures.length && <li className="py-s3 text-caption text-fg-tertiary">{t(`${c.firstSync.failed - c.firstSync.failures.length} more`, `${c.firstSync.failed - c.firstSync.failures.length} أخرى`)}</li>}
                    </ul>
                  )}
                </Section>
              )}

              {c.unmatched.length > 0 && (
                <Section id="unmatched" title={t('Unmatched users and groups', 'مستخدمون ومجموعات غير مطابقة')} count={unmatched.length}>
                  {hidden > 0 && <InlineAlert tone="warning" locale={lang} message={t(`${hidden.toLocaleString('en')} items they guard are hidden from agents until matched.`, `${hidden.toLocaleString('en')} عنصرًا تحميها مخفية عن الوكلاء حتى تتم المطابقة.`)} />}
                  <DataTable label={t('Unmatched users and groups', 'مستخدمون ومجموعات غير مطابقة')} locale={lang} columns={ucols} rows={c.unmatched} getRowId={(u) => u.id} rowLabel={(u) => u.source} paging="none"
                    rowActions={(u) => (u.matched ? undefined : [{ label: t('Match in Entra ID', 'مطابقة في Entra ID'), onSelect: () => { setMatch(u); setMatchTo(null); } }])} />
                </Section>
              )}

              <Dialog open={!!match} onOpenChange={(o) => !o && setMatch(null)} locale={lang} title={t(`Match ${match?.source ?? ''}`, `مطابقة ${match?.source ?? ''}`)}
                description={t(`The ${match?.items.toLocaleString('en') ?? 0} items it guards become visible to agents only for the people you match.`, `تصبح العناصر الـ ${match?.items.toLocaleString('en') ?? 0} التي يحميها مرئية للوكلاء للأشخاص الذين تطابقهم فقط.`)}
                confirmLabel={t('Match', 'مطابقة')} confirmDisabled={!matchTo}
                onConfirm={() => act(() => matchSource(c.id, match!.id), t('Matched. Recorded in the ledger.', 'تمت المطابقة وسُجّلت في السجل.'))}>
                <PersonPicker label={t('Person or group in the identity provider', 'شخص أو مجموعة في مزوّد الهوية')} kind="both" entries={dir} value={matchTo} onValueChange={(v) => setMatchTo(v as string | null)} locale={lang} />
              </Dialog>
            </div>
          );
        }}
      </Async>
    </FdeShell>
  );
}
