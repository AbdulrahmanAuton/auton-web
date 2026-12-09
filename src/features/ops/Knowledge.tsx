import { useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { Library as LibraryIcon, MoreHorizontal } from 'lucide-react';
import {
  Button, DataTable, Dialog, EmptyState, Field, FilterBar, IconButton, IdText, ImpactSummary, InlineAlert, Menu, PageHeader, PersonPicker,
  RelativeTime, SearchField, Select, StatusText, Textarea, type DataTableColumn, type DirectoryEntry,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { PEOPLE } from '../../api/fixtures/people';
import { TEAMS } from '../../api/fixtures/org';
import { getLibrary, listLibraries, quarantineDoc, quarantineLibrary, releaseDoc, setLibraryOwner, syncNow } from './api';
import { CONNECTIONS } from './fixtures';
import type { LibDoc, Library } from './types';
import { AgentName, PersonName, Section, Tone, forced, minutesSince, useAct, useDuration, useNames, useWords, useText } from './ui';

const FRESH_OPTIONS = [1, 4, 12, 24, 72, 168];

function Freshness({ l }: { l: Library }) {
  const t = useT();
  const lang = useLang();
  const dur = useDuration();
  if (l.freshnessH == null) return <StatusText tone="warning" detail={<RelativeTime date={l.lastSync} locale={lang} tone="inherit" />}>{t('No target', 'بلا هدف')}</StatusText>;
  const late = minutesSince(l.lastSync) > l.freshnessH * 60;
  return <StatusText tone={late ? 'warning' : 'neutral'} dot={late} detail={t(`target ${dur(l.freshnessH * 60)}`, `الهدف ${dur(l.freshnessH * 60)}`)}><RelativeTime date={l.lastSync} locale={lang} tone="inherit" /></StatusText>;
}

export function useDirectory(): DirectoryEntry[] {
  const bi = useBi();
  return PEOPLE.filter((p) => p.status === 'active').map((p) => ({ id: p.id, type: 'person' as const, name: bi(p.name), email: p.email, team: bi(TEAMS.find((x) => x.id === p.teamId)?.name ?? '') }));
}

function OwnerDialog({ l, open, onOpenChange }: { l: Library; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const dur = useDuration();
  const act = useAct();
  const dir = useDirectory();
  const [owner, setOwner] = useState<string | null>(l.ownerId);
  const [fresh, setFresh] = useState<string>(l.freshnessH ? String(l.freshnessH) : '');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t(`Owner and freshness for ${bi(l.name)}`, `مالك ${bi(l.name)} وهدف حداثتها`)}
      confirmLabel={t('Save', 'حفظ')} pendingLabel={t('Saving', 'جارٍ الحفظ')} confirmDisabled={!owner || !fresh} locale={lang}
      onConfirm={() => act(() => setLibraryOwner(l.id, owner, Number(fresh)), t('Owner and target saved.', 'حُفظ المالك والهدف.'))}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Owner', 'المالك')} hint={t('Alerted when the library falls behind.', 'يُنبَّه حين تتأخر المكتبة.')}>
          <PersonPicker entries={dir} value={owner} onValueChange={(v) => setOwner(v as string | null)} locale={lang} />
        </Field>
        <Field label={t('Freshness target', 'هدف الحداثة')}>
          <Select value={fresh} onChange={(e) => setFresh(e.target.value)} placeholder={t('Choose', 'اختر')} width="full">
            {FRESH_OPTIONS.map((h) => <option key={h} value={h}>{dur(h * 60)}</option>)}
          </Select>
        </Field>
      </div>
    </Dialog>
  );
}

export function KnowledgePage() {
  const nav = useNavigate();
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const n = useNames();
  const q = useApi(['ops', 'libraries'], listLibraries);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [edit, setEdit] = useState<Library | null>(null);
  const conn = (id: string) => CONNECTIONS.find((c) => c.id === id)?.name ?? id;

  const columns: DataTableColumn<Library>[] = [
    { id: 'name', header: t('Library', 'المكتبة'), width: 200, sortValue: (l) => bi(l.name), list: 'title',
      cell: (l) => <span className="flex min-w-0 flex-col"><bdi dir="auto" className="truncate">{bi(l.name)}</bdi><bdi dir="ltr" className="text-caption text-fg-tertiary">{conn(l.connectionId)}</bdi></span> },
    { id: 'state', header: t('Sync', 'المزامنة'), width: 190, sortValue: (l) => l.state, list: 'trailing', cell: (l) => <Tone v={w.lib[l.state]} /> },
    { id: 'fresh', header: t('Last sync', 'آخر مزامنة'), width: 170, sortValue: (l) => l.lastSync, list: 'meta', cell: (l) => <Freshness l={l} /> },
    { id: 'owner', header: t('Owner', 'المالك'), width: 160, sortValue: (l) => n.person(l.ownerId), list: 'meta',
      cell: (l) => (l.ownerId ? <PersonName id={l.ownerId} /> : <StatusText tone="warning">{t('No owner', 'بلا مالك')}</StatusText>) },
    { id: 'docs', header: t('Documents', 'المستندات'), width: 120, align: 'end', sortValue: (l) => l.docs, list: 'none',
      cell: (l) => <span className="flex flex-col items-end tabular-nums">{l.docs.toLocaleString('en')}{l.failedDocs > 0 && <span className="text-caption text-status-warning-text">{t(`${l.failedDocs} failed`, `${l.failedDocs} فشلت`)}</span>}</span> },
    { id: 'perm', header: t('Permissions', 'الصلاحيات'), width: 130, priority: 'low', sortValue: (l) => Number(l.permMirrored), list: 'none',
      cell: (l) => (l.permMirrored ? <StatusText tone="success">{t('Mirrored', 'مطابقة للمصدر')}</StatusText> : <StatusText tone="danger">{t('Not in sync', 'غير متزامنة')}</StatusText>) },
    { id: 'agents', header: t('Agents', 'الوكلاء'), width: 80, align: 'end', priority: 'low', sortValue: (l) => l.agentIds.length, list: 'none', cell: (l) => <span className="tabular-nums">{l.agentIds.length}</span> },
  ];

  return (
    <Shell title={t('Knowledge', 'المعرفة')} breadcrumbs={[{ label: t('Overview', 'نظرة عامة'), href: '/admin' }, { label: t('Knowledge', 'المعرفة') }]}>
      <Async q={q} what={{ en: 'knowledge libraries', ar: 'مكتبات المعرفة' }} isEmpty={(d) => d.length === 0}
        empty={{ kind: 'first-use', icon: LibraryIcon, title: t('No knowledge libraries yet', 'لا مكتبات معرفة بعد'), description: t('Libraries appear once a document system is connected.', 'تظهر المكتبات بعد ربط نظام مستندات.'), action: { label: t('Open connections', 'فتح الاتصالات'), href: '/admin/connections' } }}>
        {(list) => {
          const rows = list.filter((l) => (!query || bi(l.name).toLowerCase().includes(query.toLowerCase())) && (!filters.state?.length || filters.state.includes(l.state)));
          const noOwner = list.filter((l) => !l.ownerId || l.freshnessH == null);
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Knowledge', 'المعرفة')} facts={[
                { label: t('Libraries', 'المكتبات'), value: list.length, numeric: true },
                { label: t('Documents', 'المستندات'), value: list.reduce((s, l) => s + l.docs, 0).toLocaleString('en'), numeric: true },
                { label: t('Not owned or tracked', 'بلا مالك أو هدف'), value: noOwner.length, numeric: true },
                { label: t('Permissions mirrored', 'صلاحيات مطابقة'), value: t(`${list.filter((l) => l.permMirrored).length} of ${list.length}`, `${list.filter((l) => l.permMirrored).length} من ${list.length}`), numeric: true },
              ]} />
              {noOwner.length > 0 && <InlineAlert tone="warning" locale={lang} action={{ label: t('Set owner', 'تعيين مالك'), onSelect: () => setEdit(noOwner[0]) }}
                message={t(`${bi(noOwner[0].name)} has no owner or freshness target.`, `مكتبة ${bi(noOwner[0].name)} بلا مالك أو هدف حداثة.`)} />}
              <DataTable label={t('Knowledge libraries', 'مكتبات المعرفة')} locale={lang} columns={columns} rows={rows} getRowId={(l) => l.id} rowLabel={(l) => bi(l.name)}
                onNavigate={nav} rowHref={(l) => `/admin/knowledge/${l.id}`} paging="none"
                rowActions={(l) => [
                  { label: t('Open', 'فتح'), href: `/admin/knowledge/${l.id}` },
                  { label: t('Set owner and target', 'تعيين المالك والهدف'), onSelect: () => setEdit(l) },
                ]}
                toolbar={<FilterBar label={t('Filter libraries', 'تصفية المكتبات')} locale={lang} count={rows.length} total={list.length} noun={{ one: t('library', 'مكتبة'), other: t('libraries', 'مكتبات') }}
                  search={<SearchField placeholder={t('Search libraries', 'البحث في المكتبات')} value={query} onValueChange={setQuery} locale={lang} size="sm" />}
                  filters={[{ id: 'state', label: t('Sync', 'المزامنة'), multiple: true, options: (Object.keys(w.lib) as Library['state'][]).map((s) => ({ value: s, label: w.lib[s][0] })) }]}
                  value={filters} onValueChange={setFilters}
                  stale={forced('stale') ? { label: t('Updated 40 min ago', 'آخر تحديث قبل 40 دقيقة'), onRefresh: () => q.refetch() } : undefined} />}
                empty={<EmptyState kind="no-results" locale={lang} title={t('No libraries match these filters.', 'لا مكتبات تطابق عوامل التصفية.')} action={{ label: t('Clear filters', 'مسح عوامل التصفية'), variant: 'text', onSelect: () => { setQuery(''); setFilters({}); } }} />} />
              {edit && <OwnerDialog l={edit} open onOpenChange={(o) => !o && setEdit(null)} />}
            </div>
          );
        }}
      </Async>
    </Shell>
  );
}

function QuarantineDialog({ doc, lib, open, onOpenChange }: { doc?: LibDoc; lib?: Library; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  const [reason, setReason] = useState('');
  const name = doc ? bi(doc.title) : lib ? bi(lib.name) : '';
  const runs = doc ? doc.runs : 0;
  const decisions = doc ? doc.decisions : 0;
  const agents = lib ? lib.agentIds : [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange} tone="danger" locale={lang}
      title={t(`Quarantine ${name}?`, `عزل ${name}؟`)}
      description={doc ? t('Agents stop citing it at once. Runs and decisions that used it are listed for review.', 'يتوقف الوكلاء عن الاستشهاد به فورًا، وتُعرض عمليات التشغيل والقرارات التي استخدمته للمراجعة.')
        : t('Agents stop using every document in this library until you release it.', 'يتوقف الوكلاء عن استخدام كل مستندات هذه المكتبة حتى تعيد تفعيلها.')}
      confirmLabel={t('Quarantine', 'عزل')} pendingLabel={t('Quarantining', 'جارٍ العزل')} confirmDisabled={!reason.trim()}
      onConfirm={() => act<unknown>(() => (doc ? quarantineDoc(doc.id, reason) : quarantineLibrary(lib!.id, reason, true)), t(`${name} quarantined.`, `عُزل ${name}.`), { undo: doc ? () => releaseDoc(doc.id) : () => quarantineLibrary(lib!.id, 'Undo', false) })}>
      <div className="flex flex-col gap-s5">
        <ImpactSummary heading={false} density="full" locale={lang} items={doc ? [
          { kind: 'runs', direction: 'affected', count: runs, load: async () => Array.from({ length: Math.min(runs, 8) }, (_, i) => ({ id: `r_${88000 - i * 13}`, name: `r_${88000 - i * 13}`, kind: 'other' as const })) },
          { kind: 'decisions', direction: 'affected', count: decisions, severity: decisions ? 'warning' : 'none', load: async () => Array.from({ length: Math.min(decisions, 8) }, (_, i) => ({ id: `dc_${40210 - i * 7}`, name: `dc_${40210 - i * 7}`, kind: 'other' as const })) },
        ] : [
          { kind: 'agents', direction: 'affected', count: agents.length, load: async () => agents.map((a) => ({ id: a, name: n.agent(a), agentId: a, kind: 'agent' as const })) },
          { kind: 'runs', direction: 'affected', count: 120 },
        ]} />
        <Field label={t('Reason', 'السبب')} hint={t('Recorded in the ledger.', 'يُسجَّل في السجل.')}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow />
        </Field>
      </div>
    </Dialog>
  );
}

export function LibraryPage() {
  const tx = useText();
  const { id = '' } = useParams();
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const n = useNames();
  const act = useAct();
  const q = useApi(['ops', 'library', id], () => getLibrary(id));
  const [edit, setEdit] = useState(false);
  const [qDoc, setQDoc] = useState<LibDoc | null>(null);
  const [qLib, setQLib] = useState(false);
  const title = q.data ? bi(q.data.library.name) : t('Library', 'المكتبة');

  const docState = (d: LibDoc) => d.state === 'quarantined' ? <StatusText tone="danger" detail={d.quarantinedAt ? <RelativeTime date={d.quarantinedAt} locale={lang} tone="inherit" /> : undefined}>{t('Quarantined', 'معزول')}</StatusText>
    : d.state === 'failed' ? <StatusText tone="warning">{t('Could not index', 'تعذّرت فهرسته')}</StatusText> : <StatusText tone="neutral" dot={false}>{t('Available', 'متاح')}</StatusText>;
  const columns: DataTableColumn<LibDoc>[] = [
    { id: 'title', header: t('Document', 'المستند'), width: 300, sortValue: (d) => bi(d.title), list: 'title',
      cell: (d) => <span className="flex min-w-0 flex-col"><bdi dir="auto" className="truncate">{bi(d.title)}</bdi><bdi dir="ltr" className="truncate font-mono text-caption text-fg-tertiary">{d.path}</bdi></span> },
    { id: 'state', header: t('State', 'الحالة'), width: 160, sortValue: (d) => d.state, list: 'trailing', cell: docState },
    { id: 'runs', header: t('Used in runs', 'في التشغيل'), width: 120, align: 'end', sortValue: (d) => d.runs, list: 'meta', cell: (d) => <span className="tabular-nums">{d.runs.toLocaleString('en')}</span> },
    { id: 'dec', header: t('Decisions', 'القرارات'), width: 110, align: 'end', sortValue: (d) => d.decisions, list: 'none', cell: (d) => <span className="tabular-nums">{d.decisions.toLocaleString('en')}</span> },
    { id: 'upd', header: t('Changed at source', 'تغيّر في المصدر'), width: 160, priority: 'low', sortValue: (d) => d.updated, list: 'none', cell: (d) => <RelativeTime date={d.updated} locale={lang} tone="inherit" /> },
  ];

  return (
    <Shell title={title} breadcrumbs={[{ label: t('Knowledge', 'المعرفة'), href: '/admin/knowledge' }, { label: title }]}>
      <Async q={q} what={{ en: 'this library', ar: 'هذه المكتبة' }}>
        {({ library: l, docs, connection }) => (
          <div className="flex flex-col gap-s6">
            <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={bi(l.name)}
              facts={[
                { label: t('Sync', 'المزامنة'), value: <Tone v={w.lib[l.state]} /> },
                { label: t('Source', 'المصدر'), value: <a className="text-fg-primary" href={`/admin/connections/${connection.id}`}><bdi dir="ltr">{connection.name}</bdi></a> },
                { label: t('Owner', 'المالك'), value: l.ownerId ? <PersonName id={l.ownerId} /> : <StatusText tone="warning">{t('No owner', 'بلا مالك')}</StatusText> },
                { label: t('Last sync', 'آخر مزامنة'), value: <Freshness l={l} /> },
                { label: t('Permissions', 'الصلاحيات'), value: l.permMirrored ? t('Mirrored from source', 'مطابقة للمصدر') : <StatusText tone="danger">{t('Not in sync', 'غير متزامنة')}</StatusText> },
              ]}
              actions={<>
                {(!l.ownerId || l.freshnessH == null)
                  ? <Button variant="primary" onClick={() => setEdit(true)}>{t('Set owner and target', 'تعيين المالك والهدف')}</Button>
                  : <Button variant="secondary" onClick={() => setEdit(true)}>{t('Edit owner and target', 'تعديل المالك والهدف')}</Button>}
                <Menu align="end" trigger={<IconButton icon={MoreHorizontal} size="sm" label={t(`More actions for ${bi(l.name)}`, `إجراءات أخرى لـ ${bi(l.name)}`)} />} items={[
                  { label: t('Sync now', 'مزامنة الآن'), onSelect: () => act(() => syncNow(connection.id), t('Sync started.', 'بدأت المزامنة.')) },
                  { type: 'separator' },
                  l.state === 'quarantined'
                    ? { label: t('Release library', 'إعادة تفعيل المكتبة'), onSelect: () => act(() => quarantineLibrary(l.id, 'Released', false), t('Library released.', 'أُعيد تفعيل المكتبة.')) }
                    : { label: t('Quarantine library', 'عزل المكتبة'), tone: 'danger', onSelect: () => setQLib(true) },
                ]} />
              </>} />

            {l.state === 'perm_failed' && <InlineAlert tone="danger" locale={lang} action={{ label: t('Open connection', 'فتح الاتصال'), href: `/admin/connections/${connection.id}` }}
              message={t(`Permissions from ${connection.name} are not in sync. Agents stop using these documents when the hold time passes.`, `صلاحيات ${connection.name} غير متزامنة، ويتوقف الوكلاء عن استخدام هذه المستندات حين تنقضي مهلة التعليق.`)} />}
            {l.state === 'failed' && <InlineAlert tone="danger" locale={lang} action={{ label: t('Retry sync', 'إعادة المزامنة'), onSelect: () => act(() => syncNow(connection.id), t('Sync started.', 'بدأت المزامنة.')) }}
              message={t(`Last sync failed. ${l.failedDocs} documents could not be read. Agents use the copy from the last good sync.`, `فشلت آخر مزامنة وتعذّرت قراءة ${l.failedDocs} مستندًا. يستخدم الوكلاء نسخة آخر مزامنة ناجحة.`)} />}
            {l.state === 'quarantined' && <InlineAlert tone="danger" locale={lang} message={t('Quarantined. Agents do not use any document here.', 'معزولة، ولا يستخدم الوكلاء أي مستند فيها.')} />}

            <Section first title={t('Documents', 'المستندات')} id="docs" count={l.docs}>
              <DataTable label={t('Documents', 'المستندات')} locale={lang} columns={columns} rows={docs} getRowId={(d) => d.id} rowLabel={(d) => bi(d.title)} paging="none"
                rowActions={(d) => d.state === 'quarantined'
                  ? [{ label: t('Release document', 'إعادة تفعيل المستند'), onSelect: () => act(() => releaseDoc(d.id), t('Document released.', 'أُعيد تفعيل المستند.')) }]
                  : [{ label: t('Quarantine document', 'عزل المستند'), tone: 'danger', onSelect: () => setQDoc(d) }]}
                empty={<EmptyState kind="none-today" size="sm" locale={lang} title={t('No documents indexed yet', 'لم تُفهرس مستندات بعد')} />} />
              {docs.length < l.docs && <p className="m-0 text-caption text-fg-tertiary">{t(`Showing documents with activity. ${l.docs.toLocaleString('en')} indexed in total.`, `تظهر المستندات ذات النشاط. المفهرس كله ${l.docs.toLocaleString('en')}.`)}</p>}
            </Section>

            {docs.some((d) => d.state === 'quarantined') && (
              <Section title={t('Quarantined', 'المعزولة')} id="q">
                <ul className="m-0 flex list-none flex-col gap-s3 p-0">
                  {docs.filter((d) => d.state === 'quarantined').map((d) => (
                    <li key={d.id} className="flex flex-col gap-s2">
                      <span className="text-body text-fg-primary">{bi(d.title)}</span>
                      <span className="text-body-sm text-fg-secondary">{t(`By ${n.person(d.quarantinedBy)}: "${tx(d.reason)}". Used in ${d.runs} runs and ${d.decisions} decisions before.`, `عزله ${n.person(d.quarantinedBy)}: «${tx(d.reason)}». استُخدم قبل ذلك في ${d.runs} عمليات تشغيل و${d.decisions} قرارات.`)}</span>
                      <span className="flex flex-wrap gap-s3">{Array.from({ length: Math.min(d.decisions, 3) }, (_, i) => <a key={i} href={`/decisions/dc_${40210 - i * 7}`} className="text-body-sm text-fg-primary"><IdText value={`dc_${40210 - i * 7}`} copyable={false} locale={lang} /></a>)}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            <Section title={t('Agents using it', 'الوكلاء المستخدمون لها')} id="agents" count={l.agentIds.length}>
              <ul className="m-0 flex list-none flex-wrap gap-x-s6 gap-y-s3 p-0">{l.agentIds.map((a) => <li key={a}><a href={`/admin/agents/${a}`} className="text-body text-fg-primary no-underline hover-fine:underline"><AgentName id={a} /></a></li>)}</ul>
            </Section>
            <OwnerDialog l={l} open={edit} onOpenChange={setEdit} />
            {qDoc && <QuarantineDialog doc={qDoc} open onOpenChange={(o) => !o && setQDoc(null)} />}
            <QuarantineDialog lib={l} open={qLib} onOpenChange={setQLib} />
          </div>
        )}
      </Async>
    </Shell>
  );
}
