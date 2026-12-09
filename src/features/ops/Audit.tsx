import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { ScrollText } from 'lucide-react';
import {
  Avatar, Button, DataTable, Dialog, EmptyState, FactsRow, Field, FilterBar, IdText, InlineAlert, LedgerTimeline, Link, ListRow, NumberInput,
  PageHeader, ProgressMeter, Radio, RelativeTime, SearchField, SegmentedControl, Sheet, StatusText, Tabs, Textarea, TextButton, Input,
  useToast, type DataTableColumn, type LedgerEntry,
} from '@auton/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { listExports, listLedger, listRetention, placeHold, recordSearch, releaseHold, setRetention, startExport, tickExport } from './api';
import type { EntryType, ExportJob, LedgerRow, LegalHold, RetentionClass } from './types';
import { PersonName, Section, forced, useAct, useNames, useWords, useText } from './ui';

type Tab = 'entries' | 'exports' | 'retention';
const TIME = (lang: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Riyadh' });

export function useLedgerEntry() {
  const tx = useText();
  const bi = useBi();
  const n = useNames();
  return (r: LedgerRow): LedgerEntry => ({
    id: r.id, at: r.at, kind: r.type === 'gap' ? 'gap' : 'entry', sentence: bi(r.sentence), reason: tx(r.reason) || undefined,
    actor: r.actor ? { name: r.actor.kind === 'agent' ? n.agent(r.actor.id) : r.actor.kind === 'system' ? 'Auton' : n.person(r.actor.id), kind: r.actor.kind === 'agent' ? 'agent' : 'person' } : undefined,
    context: r.forId ? `${n.person(r.forId)}` : undefined,
    links: r.object ? [{ label: bi(r.object.label), href: r.object.href }] : undefined,
    diff: r.diff ? { before: r.diff.before, after: r.diff.after } : undefined,
    gap: r.gap,
  });
}

function Actor({ r }: { r: LedgerRow }) {
  const t = useT();
  const n = useNames();
  if (!r.actor) return <span className="text-fg-tertiary">{t('Integrity check', 'فحص السلامة')}</span>;
  if (r.actor.kind === 'system') return <span className="text-fg-secondary">{t('Auton gateway', 'بوابة Auton')}</span>;
  const name = r.actor.kind === 'agent' ? n.agent(r.actor.id) : n.person(r.actor.id);
  return (
    <span className="flex min-w-0 flex-col">
      <span className="inline-flex min-w-0 items-center gap-s2">
        <Avatar kind={r.actor.kind === 'agent' ? 'agent' : 'person'} agentId={r.actor.id} size="sm" name={name} decorative />
        <bdi dir="auto" className="truncate">{name}</bdi>
      </span>
      {r.forId && <span className="truncate text-caption text-fg-tertiary">{t(`for ${n.person(r.forId)}`, `نيابة عن ${n.person(r.forId)}`)}</span>}
    </span>
  );
}

function ExportDialog({ open, onOpenChange, count, onStarted }: { open: boolean; onOpenChange: (o: boolean) => void; count: number; onStarted: (j: ExportJob) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const { user } = useSession();
  const act = useAct();
  const [purpose, setPurpose] = useState<ExportJob['purpose']>('nca');
  const [format, setFormat] = useState<ExportJob['format']>('pdf');
  const big = count > 500;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t('Export evidence', 'تصدير الأدلة')}
      description={t(`${count.toLocaleString('en')} entries that match your filters.`, `${count.toLocaleString('en')} قيدًا يطابق عوامل التصفية.`)}
      confirmLabel={t('Export', 'تصدير')} pendingLabel={t('Starting', 'جارٍ البدء')} confirmDisabled={count === 0}
      onConfirm={async () => { const j = await act(() => startExport(user!.id, user!.name, { purpose, format, entries: count }), big ? t('Preparing export. You will be told when it is ready.', 'جارٍ تجهيز التصدير، وستُبلَّغ حين يجهز.') : t('Export ready.', 'التصدير جاهز.')); if (j) onStarted(j); }}>
      <div className="flex flex-col gap-s5">
        <Field as="group" label={t('Purpose', 'الغرض')}>
          <Radio value={purpose} onValueChange={(v) => setPurpose(v as ExportJob['purpose'])} options={[
            { value: 'pdpl', label: t('PDPL review', 'مراجعة نظام حماية البيانات الشخصية') },
            { value: 'nca', label: t('NCA review', 'مراجعة الهيئة الوطنية للأمن السيبراني') },
            { value: 'internal', label: t('Internal review', 'مراجعة داخلية') },
          ]} />
        </Field>
        <Field as="group" label={t('Format', 'الصيغة')}>
          <Radio value={format} onValueChange={(v) => setFormat(v as ExportJob['format'])} orientation="horizontal" options={[
            { value: 'pdf', label: t('PDF evidence pack', 'حزمة أدلة PDF') }, { value: 'jsonl', label: t('JSON lines', 'أسطر JSON') },
          ]} />
        </Field>
        {big && <p className="m-0 text-body-sm text-fg-secondary">{t('Large sets build in the background. The link opens only for you and expires after 72 hours.', 'تُجهَّز المجموعات الكبيرة في الخلفية، ويُفتح الرابط لك وحدك وتنتهي صلاحيته بعد 72 ساعة.')}</p>}
        <p className="m-0 text-caption text-fg-tertiary">{t(`Recorded in the ledger with your name and purpose. ${bi({ en: 'Hash chain included.', ar: 'تُضمَّن سلسلة البصمات.' })}`, `يُسجَّل في السجل باسمك والغرض. ${bi({ en: 'Hash chain included.', ar: 'تُضمَّن سلسلة البصمات.' })}`)}</p>
      </div>
    </Dialog>
  );
}

function EntrySheet({ row, rows, onClose, onGo }: { row: LedgerRow; rows: LedgerRow[]; onClose: () => void; onGo: (id: string) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const toEntry = useLedgerEntry();
  const i = rows.findIndex((r) => r.id === row.id);
  const prev = rows[i + 1];
  const chainOk = !prev || prev.hash === row.prev;
  const related = row.object ? rows.filter((r) => r.object?.href === row.object?.href) : [row];
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} locale={lang} size="lg" title={bi(row.sentence)} href={`/audit/${row.id}`}
      status={<><StatusText tone="neutral" dot={false}>{w.entry[row.type]}</StatusText><IdText value={row.id} locale={lang} /></>}
      meta={<RelativeTime date={row.at} locale={lang} mode="absolute" tone="inherit" />}
      onPrev={i > 0 ? () => onGo(rows[i - 1].id) : undefined} onNext={i < rows.length - 1 ? () => onGo(rows[i + 1].id) : undefined}
      prevLabel={t('Newer entry', 'القيد الأحدث')} nextLabel={t('Older entry', 'القيد الأقدم')}>
      <div className="flex flex-col gap-s6">
        <FactsRow layout="stack" facts={[
          { label: t('Actor', 'المنفذ'), value: <Actor r={row} /> },
          { label: t('Object', 'العنصر'), value: row.object ? <Link href={row.object.href}>{bi(row.object.label)}</Link> : null },
          { label: t('Reason', 'السبب'), value: row.reason ? `«${row.reason}»` : null },
          { label: t('Entry hash', 'بصمة القيد'), value: <IdText value={row.hash} truncate="middle" maxChars={20} locale={lang} /> },
          { label: t('Previous hash', 'بصمة القيد السابق'), value: <IdText value={row.prev} truncate="middle" maxChars={20} locale={lang} /> },
          { label: t('Chain', 'السلسلة'), value: chainOk ? <StatusText tone="success">{t('Verified. Unchanged since written.', 'تم التحقق، ولم يتغير منذ كتابته.')}</StatusText> : <StatusText tone="danger">{t('Break detected', 'اكتُشف خلل')}</StatusText> },
        ]} emptyText={t('None', 'لا يوجد')} />
        <LedgerTimeline locale={lang} heading={t('Linked entries', 'القيود المرتبطة')} density="compact" entries={related.slice(0, 12).map(toEntry)} scope="workspace" />
      </div>
    </Sheet>
  );
}

function RetentionDialog({ c, open, onOpenChange, holds }: { c: RetentionClass; open: boolean; onOpenChange: (o: boolean) => void; holds: number }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const act = useAct();
  const [years, setYears] = useState<number | null>(c.years);
  const below = years != null && years < c.legalMin;
  const shorter = years != null && !below && years < c.years;
  const deleted = shorter ? Math.round(c.records * ((c.years - years!) / c.years) * 0.4) : 0;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t(`Keep ${bi(c.name).toLowerCase()} for`, `مدة حفظ ${bi(c.name)}`)}
      confirmLabel={shorter ? t('Shorten and delete', 'تقصير وحذف') : t('Save', 'حفظ')} pendingLabel={t('Saving', 'جارٍ الحفظ')} tone={shorter ? 'danger' : 'default'}
      confirmDisabled={years == null || below || years === c.years}
      onConfirm={() => act(() => setRetention(c.id, years!), t('Retention saved.', 'حُفظت مدة الحفظ.'))}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Years', 'السنوات')} error={below ? t(`The legal minimum is ${c.legalMin} years.`, `الحد النظامي الأدنى ${c.legalMin} سنوات.`) : undefined} hint={t(`Legal minimum ${c.legalMin} years.`, `الحد النظامي الأدنى ${c.legalMin} سنوات.`)}>
          <NumberInput value={years} onValueChange={setYears} min={1} max={30} steppers decreaseLabel={t('Fewer years', 'سنوات أقل')} increaseLabel={t('More years', 'سنوات أكثر')} locale={lang} />
        </Field>
        {shorter && <InlineAlert tone="warning" locale={lang} message={t(`About ${deleted.toLocaleString('en')} records older than ${years} years will be deleted on 1 Jan. ${holds} records under legal hold are kept.`, `سيُحذف نحو ${deleted.toLocaleString('en')} سجلًا أقدم من ${years} سنوات في 1 يناير، وتبقى ${holds} سجلات معلّق حذفها.`)} />}
      </div>
    </Dialog>
  );
}

function HoldDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const act = useAct();
  const [name, setName] = useState('');
  const [scope, setScope] = useState('');
  const [reason, setReason] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t('Place legal hold', 'تعليق الحذف لأمر نظامي')}
      description={t('Chosen records are kept past their retention period until you release the hold.', 'تُحفظ السجلات المختارة بعد انقضاء مدة حفظها حتى ترفع التعليق.')}
      confirmLabel={t('Place hold', 'تعليق الحذف')} pendingLabel={t('Placing', 'جارٍ التعليق')} confirmDisabled={!name.trim() || !scope.trim() || !reason.trim()}
      onConfirm={() => act(() => placeHold({ name: { en: name, ar: name }, scope: { en: scope, ar: scope }, reason }), t('Legal hold placed.', 'عُلّق الحذف.'))}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Name', 'الاسم')}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('Records', 'السجلات')} hint={t('Agents, people or dates.', 'وكلاء أو أشخاص أو تواريخ.')}><Input value={scope} onChange={(e) => setScope(e.target.value)} /></Field>
        <Field label={t('Reason', 'السبب')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow /></Field>
      </div>
    </Dialog>
  );
}

function Entries({ onCount }: { onCount: (count: number) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const nav = useNavigate();
  const { entryId } = useParams();
  const { user, has } = useSession();
  const toEntry = useLedgerEntry();
  const q = useApi(['ops', 'ledger'], listLedger);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [view, setView] = useState<'table' | 'timeline'>('table');
  const [page, setPage] = useState(1);
  const fmt = TIME(lang);
  const brk = new URLSearchParams(useLocation().search).get('integrity') === 'break';

  const onSearch = (s: string) => { if (user && s.trim().length > 1) recordSearch(user.id, user.name, s.trim()); };

  return (
    <Async q={q} what={{ en: 'the ledger', ar: 'السجل' }} isEmpty={(d) => d.rows.length === 0}
      empty={{ kind: 'first-use', icon: ScrollText, title: t('No entries yet', 'لا قيود بعد'), description: t('Runs, decisions, releases and changes appear here as they happen.', 'تظهر هنا عمليات التشغيل والقرارات والإصدارات والتغييرات فور حدوثها.') }}>
      {({ rows: all, integrity }) => {
        const days = filters.when?.[0] ? Number(filters.when[0]) : 0;
        const rows = all.filter((r) => (!query || `${bi(r.sentence)} ${r.id} ${r.hash} ${r.object ? bi(r.object.label) : ''}`.toLowerCase().includes(query.toLowerCase()))
          && (!filters.type?.length || filters.type.includes(r.type))
          && (!filters.actor?.length || filters.actor.includes(r.actor?.kind ?? 'system'))
          && (!days || Date.now() - +new Date(r.at) < days * 864e5));
        queueMicrotask(() => onCount(rows.length));
        const open = entryId ? all.find((r) => r.id === entryId) : undefined;
        const cols: DataTableColumn<LedgerRow>[] = [
          { id: 'at', header: t('Time, Riyadh', 'الوقت، الرياض'), width: 170, sortValue: (r) => r.at, list: 'meta', cell: (r) => <time dateTime={r.at} className="tabular-nums text-fg-secondary">{fmt.format(new Date(r.at))}</time> },
          { id: 'type', header: t('Type', 'النوع'), width: 140, sortValue: (r) => w.entry[r.type], list: 'none', cell: (r) => (r.type === 'gap' ? <StatusText tone="warning">{w.entry.gap}</StatusText> : w.entry[r.type]) },
          { id: 'actor', header: t('Actor', 'المنفذ'), width: 200, sortValue: (r) => r.actor?.id, list: 'meta', cell: (r) => <Actor r={r} /> },
          { id: 'summary', header: t('Summary', 'الملخص'), width: 420, list: 'title',
            cell: (r) => r.type === 'gap' && r.gap ? <span className="text-status-warning-text">{t(`Gap in record, ${fmt.format(new Date(r.gap.from))} to ${fmt.format(new Date(r.gap.to))}. Found by integrity check, never rewritten.`, `فجوة في السجل من ${fmt.format(new Date(r.gap.from))} إلى ${fmt.format(new Date(r.gap.to))}، كشفها فحص السلامة ولم يُعَد كتابتها.`)}</span> : <bdi dir="auto" className="line-clamp-2">{bi(r.sentence)}</bdi> },
          { id: 'id', header: t('Entry', 'القيد'), width: 120, priority: 'low', sortValue: (r) => r.id, list: 'none', cell: (r) => <IdText value={r.id} copyable={false} locale={lang} /> },
        ];
        return (
          <div className="flex flex-col gap-s5">
            {brk || !integrity.ok
              ? <InlineAlert tone="danger" locale={lang} live="assertive" message={t('Integrity check found a break at entry le_88213. Admins were alerted. Entries are kept as written.', 'كشف فحص السلامة خللًا عند القيد le_88213، ونُبّه المسؤولون. تبقى القيود كما كُتبت.')} action={has('admin') ? { label: t('Open entry', 'فتح القيد'), href: '/audit/le_88213' } : undefined} />
              : integrity.gaps > 0 && <InlineAlert tone="warning" locale={lang} message={t(`${integrity.gaps} gap found after the restore on ${fmt.format(new Date(Date.now() - 12 * 3600e3))}. It shows in place and is never backfilled.`, `وُجدت فجوة واحدة بعد الاستعادة في ${fmt.format(new Date(Date.now() - 12 * 3600e3))}، وتظهر في مكانها ولا تُملأ لاحقًا.`)} />}
            {view === 'table' ? (
              <DataTable label={t('Ledger entries', 'قيود السجل')} locale={lang} columns={cols} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => r.id} density="compact"
                onNavigate={nav} rowHref={(r) => `/audit/${r.id}`} paging="pages" pageSize={25} page={page} onPageChange={setPage} manualSort={false} defaultSort={{ id: 'at', direction: 'desc' }}
                toolbar={<LedgerFilters query={query} setQuery={(v) => { setQuery(v); setPage(1); }} onSearch={onSearch} filters={filters} setFilters={(v) => { setFilters(v); setPage(1); }} count={rows.length} total={all.length} view={view} setView={setView} stale={forced('stale')} onRefresh={() => q.refetch()} />}
                empty={<EmptyState kind="no-results" locale={lang} title={t('No entries match these filters.', 'لا قيود تطابق عوامل التصفية.')} action={{ label: t('Clear filters', 'مسح عوامل التصفية'), variant: 'text', onSelect: () => { setQuery(''); setFilters({}); } }} />} />
            ) : (
              <LedgerTimeline locale={lang} heading={false} entries={rows.slice(0, page * 40).map(toEntry)} integrity={{ checkedAt: integrity.checkedAt }} tamper={brk}
                hasMore={rows.length > page * 40} onLoadMore={() => setPage(page + 1)} emptyKind={query || Object.keys(filters).length ? 'filtered' : 'new'} onClearFilters={() => { setQuery(''); setFilters({}); }}
                toolbar={<LedgerFilters query={query} setQuery={setQuery} onSearch={onSearch} filters={filters} setFilters={setFilters} count={rows.length} total={all.length} view={view} setView={setView} stale={forced('stale')} onRefresh={() => q.refetch()} />}
                stale={forced('stale')} onRefresh={() => q.refetch()} />
            )}
            {open && <EntrySheet row={open} rows={all} onClose={() => nav('/audit')} onGo={(id) => nav(`/audit/${id}`)} />}
            {entryId && !open && <InlineAlert tone="warning" locale={lang} message={t(`Entry ${entryId} is not in this workspace or you can't see it.`, `القيد ${entryId} ليس في مساحة العمل هذه أو لا تملك صلاحية رؤيته.`)} />}
          </div>
        );
      }}
    </Async>
  );
}

function LedgerFilters(p: { query: string; setQuery: (v: string) => void; onSearch: (v: string) => void; filters: Record<string, string[]>; setFilters: (v: Record<string, string[]>) => void; count: number; total: number; view: 'table' | 'timeline'; setView: (v: 'table' | 'timeline') => void; stale: boolean; onRefresh: () => void }) {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const types: EntryType[] = ['run', 'decision', 'release', 'policy', 'access', 'setting', 'incident', 'export', 'search', 'gap'];
  return (
    <div className="flex flex-col gap-s2">
      <FilterBar label={t('Filter ledger', 'تصفية السجل')} locale={lang} count={p.count} total={p.total} noun={{ one: t('entry', 'قيد'), other: t('entries', 'قيود') }}
        search={<SearchField placeholder={t('Search text, IDs and hashes', 'البحث في النص والمعرّفات والبصمات')} value={p.query} onValueChange={p.setQuery} onSearch={p.onSearch} mode="debounced" shortcut locale={lang} size="sm"
          hint={t('Searches are recorded in the ledger.', 'تُسجَّل عمليات البحث في السجل.')} />}
        filters={[
          { id: 'type', label: t('Type', 'النوع'), multiple: true, options: types.map((x) => ({ value: x, label: w.entry[x] })) },
          { id: 'actor', label: t('Actor', 'المنفذ'), multiple: true, options: [{ value: 'person', label: t('People', 'أشخاص') }, { value: 'agent', label: t('Agents', 'وكلاء') }, { value: 'system', label: t('Auton', 'Auton') }] },
          { id: 'when', label: t('When', 'الوقت'), options: [{ value: '1', label: t('Today', 'اليوم') }, { value: '7', label: t('Last 7 days', 'آخر 7 أيام') }, { value: '30', label: t('Last 30 days', 'آخر 30 يومًا') }] },
        ]}
        value={p.filters} onValueChange={p.setFilters}
        stale={p.stale ? { label: t('Updated 12 min ago', 'آخر تحديث قبل 12 دقيقة'), onRefresh: p.onRefresh } : undefined} />
      <div className="flex flex-wrap items-center gap-s3">
        <SegmentedControl size="sm" label={t('View', 'العرض')} value={p.view} onValueChange={(v) => p.setView(v as 'table' | 'timeline')} options={[{ value: 'table', label: t('Table', 'جدول') }, { value: 'timeline', label: t('Timeline', 'خط زمني') }]} />
      </div>
    </div>
  );
}

function Exports() {
  const t = useT();
  const lang = useLang();
  const { user } = useSession();
  const q = useApi(['ops', 'exports'], listExports);
  const purpose: Record<ExportJob['purpose'], string> = { pdpl: t('PDPL review', 'مراجعة حماية البيانات'), nca: t('NCA review', 'مراجعة الأمن السيبراني'), internal: t('Internal review', 'مراجعة داخلية') };
  const cols: DataTableColumn<ExportJob>[] = [
    { id: 'what', header: t('Export', 'التصدير'), width: 230, list: 'title', sortValue: (j) => j.at,
      cell: (j) => <span className="flex flex-col"><span>{purpose[j.purpose]}</span><span className="text-caption text-fg-tertiary">{j.format === 'pdf' ? t('PDF evidence pack', 'حزمة أدلة PDF') : t('JSON lines', 'أسطر JSON')} · {t(`${j.entries.toLocaleString('en')} entries`, `${j.entries.toLocaleString('en')} قيد`)}</span></span> },
    { id: 'by', header: t('By', 'بواسطة'), width: 180, list: 'meta', sortValue: (j) => j.by, cell: (j) => <PersonName id={j.by} /> },
    { id: 'at', header: t('Started', 'بدأ'), width: 130, list: 'meta', sortValue: (j) => j.at, cell: (j) => <RelativeTime date={j.at} locale={lang} tone="inherit" /> },
    { id: 'state', header: t('State', 'الحالة'), width: 300, list: 'trailing', sortValue: (j) => j.state,
      cell: (j) => j.state === 'building' ? <ProgressMeter size="sm" live label={t('Preparing export', 'جارٍ تجهيز التصدير')} total={j.entries} parts={[{ key: 'd', label: t('Done', 'جاهز'), count: j.done, tone: 'success' }]} locale={lang} />
        : j.state === 'ready' ? <StatusText tone="success" detail={<>{t('expires', 'ينتهي')} <RelativeTime date={j.expiresAt} locale={lang} tone="inherit" tense="future" /></>}>{t('Ready', 'جاهز')}</StatusText>
        : j.state === 'expired' ? <StatusText tone="muted">{t('Link expired. Export again.', 'انتهى الرابط. صدّر مجددًا.')}</StatusText>
        : <StatusText tone="danger">{t('Failed. Nothing was shared.', 'فشل ولم يُشارك شيء.')}</StatusText> },
    { id: 'left', header: t('Left out', 'المستبعد'), width: 120, align: 'end', priority: 'low', list: 'none', sortValue: (j) => j.leftOut,
      cell: (j) => (j.leftOut ? <span className="text-status-warning-text tabular-nums">{j.leftOut}</span> : <span className="tabular-nums text-fg-tertiary">0</span>) },
  ];
  return (
    <Async q={q} what={{ en: 'exports', ar: 'عمليات التصدير' }} isEmpty={(d) => d.length === 0}
      empty={{ kind: 'first-use', title: t('No exports yet', 'لا عمليات تصدير بعد'), description: t('Exports you start from the ledger appear here.', 'تظهر هنا عمليات التصدير التي تبدؤها من السجل.') }}>
      {(list) => (
        <DataTable label={t('Exports', 'عمليات التصدير')} locale={lang} columns={cols} rows={list} getRowId={(j) => j.id} rowLabel={(j) => purpose[j.purpose]} paging="none"
          rowActions={(j) => j.state === 'ready' && j.by === user?.id ? [{ label: t('Download', 'تنزيل'), onSelect: () => {} }]
            : j.state === 'ready' ? [{ label: t('Download', 'تنزيل'), disabled: true, reason: t('Only the person who exported can open this link.', 'لا يفتح هذا الرابط إلا من صدّره.') }] : undefined}
          alert={list.some((j) => j.leftOut > 0) ? <InlineAlert tone="warning" locale={lang} message={t('Some exports left out entries the exporter may no longer see.', 'استبعدت بعض عمليات التصدير قيودًا لم يعد مُصدّرها يملك صلاحية رؤيتها.')} /> : undefined} />
      )}
    </Async>
  );
}

function Retention() {
  const tx = useText();
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const { has } = useSession();
  const admin = has('admin');
  const act = useAct();
  const q = useApi(['ops', 'retention'], listRetention);
  const [edit, setEdit] = useState<RetentionClass | null>(null);
  const [hold, setHold] = useState(false);
  const holdCols: DataTableColumn<LegalHold>[] = [
    { id: 'name', header: t('Hold', 'التعليق'), width: 220, list: 'title', sortValue: (h) => bi(h.name), cell: (h) => <span className="flex flex-col"><span>{bi(h.name)}</span><span className="text-caption text-fg-tertiary">{bi(h.scope)}</span></span> },
    { id: 'records', header: t('Records', 'السجلات'), width: 110, align: 'end', list: 'meta', sortValue: (h) => h.records, cell: (h) => <span className="tabular-nums">{h.records.toLocaleString('en')}</span> },
    { id: 'by', header: t('Placed by', 'بواسطة'), width: 180, list: 'meta', sortValue: (h) => h.by, cell: (h) => <PersonName id={h.by} /> },
    { id: 'since', header: t('Since', 'منذ'), width: 130, list: 'none', sortValue: (h) => h.since, cell: (h) => <RelativeTime date={h.since} locale={lang} tone="inherit" /> },
    { id: 'reason', header: t('Reason', 'السبب'), width: 220, list: 'none', cell: (h) => <bdi dir="auto">{tx(h.reason)}</bdi> },
  ];
  return (
    <Async q={q} what={{ en: 'retention', ar: 'مدد الحفظ' }}>
      {({ classes, holds }) => (
        <div className="flex flex-col gap-s6">
          {!admin && <InlineAlert tone="neutral" locale={lang} message={t('Read only. Admins change retention and legal holds.', 'للقراءة فقط، ويغيّر المسؤولون مدد الحفظ وتعليق الحذف.')} />}
          <Section first title={t('How long records are kept', 'مدة حفظ السجلات')} id="ret">
            <ul className="m-0 flex list-none flex-col p-0">
              {classes.map((c) => <ListRow key={c.id} locale={lang} title={bi(c.name)}
                meta={[t(`${c.records.toLocaleString('en')} records`, `${c.records.toLocaleString('en')} سجل`), t(`Legal minimum ${c.legalMin} years`, `الحد النظامي ${c.legalMin} سنوات`)]}
                trailing={<span className="text-label tabular-nums text-fg-primary">{t(`${c.years} years`, `${c.years} سنوات`)}</span>}
                actions={admin ? <TextButton tone="muted" onClick={() => setEdit(c)}>{t('Change', 'تغيير')}</TextButton> : undefined} />)}
            </ul>
          </Section>
          <Section title={t('Legal holds', 'تعليق الحذف')} id="holds" count={holds.length} actions={admin ? <Button variant="secondary" size="sm" onClick={() => setHold(true)}>{t('Place hold', 'تعليق الحذف')}</Button> : undefined}>
            <DataTable label={t('Legal holds', 'تعليق الحذف')} locale={lang} columns={holdCols} rows={holds} getRowId={(h) => h.id} rowLabel={(h) => bi(h.name)} paging="none"
              rowActions={admin ? (h) => [{ label: t('Release hold', 'رفع التعليق'), tone: 'danger', onSelect: () => act(() => releaseHold(h.id), t('Hold released.', 'رُفع التعليق.')) }] : undefined}
              empty={<EmptyState kind="none-today" size="sm" locale={lang} title={t('No legal holds', 'لا تعليق للحذف')} />} />
          </Section>
          {edit && <RetentionDialog c={edit} open holds={holds.reduce((s, h) => s + h.records, 0)} onOpenChange={(o) => !o && setEdit(null)} />}
          <HoldDialog open={hold} onOpenChange={setHold} />
        </div>
      )}
    </Async>
  );
}

export function AuditPage({ tab = 'entries' }: { tab?: Tab }) {
  const t = useT();
  const lang = useLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { has } = useSession();
  const q = useApi(['ops', 'ledger'], listLedger);
  const [exportCount, setExportCount] = useState<number | null>(null);
  const [filtered, setFiltered] = useState<number | null>(null);
  const building = useRef<string[]>([]);

  // Large exports build in the background; the person is told when ready (A8.4).
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!building.current.length) return;
      building.current = building.current.filter((jid) => {
        const j = tickExport(jid);
        if (j && j.state === 'ready') { toast.show({ tone: 'success', message: t('Export ready.', 'التصدير جاهز.'), action: { label: t('Download', 'تنزيل'), onSelect: () => {} } }); return false; }
        return true;
      });
      qc.invalidateQueries({ queryKey: ['ops', 'exports'] });
    }, 1200);
    return () => window.clearInterval(id);
  }, [qc, toast, t]);

  const integrity = q.data?.integrity;
  const facts = useMemo(() => integrity ? [
    { label: t('Integrity', 'السلامة'), value: integrity.ok ? <StatusText tone="success" detail={<RelativeTime date={integrity.checkedAt} locale={lang} tone="inherit" />}>{t('No breaks', 'لا خلل')}</StatusText> : <StatusText tone="danger">{t('Break found', 'وُجد خلل')}</StatusText> },
    { label: t('Last restore test', 'آخر اختبار استعادة'), value: <RelativeTime date={integrity.lastRestoreTest} locale={lang} tone="inherit" /> },
    { label: t('Entries', 'القيود'), value: q.data!.rows.length.toLocaleString('en'), numeric: true },
    { label: t('Record', 'السجل'), value: t('Append only', 'إضافة فقط') },
  ] : undefined, [integrity, q.data, t, lang]);

  return (
    <Shell title={t('Ledger', 'سجل التدقيق')} breadcrumbs={[{ label: t('Ledger', 'سجل التدقيق') }]}>
      <div className="flex flex-col gap-s6">
        <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Ledger', 'سجل التدقيق')} facts={facts} loading={q.isLoading}
          actions={<Button variant="primary" onClick={() => setExportCount(tab === 'entries' && filtered != null ? filtered : q.data?.rows.length ?? 0)} disabled={!q.data}>{t('Export evidence', 'تصدير الأدلة')}</Button>} />
        <Tabs as="nav" label={t('Ledger views', 'عروض السجل')} value={tab} items={[
          { value: 'entries', label: t('Entries', 'القيود'), href: '/audit' },
          { value: 'exports', label: t('Exports', 'عمليات التصدير'), href: '/audit/exports' },
          { value: 'retention', label: t('Retention', 'مدد الحفظ'), href: '/audit/retention' },
        ]} />
        {tab === 'entries' && <Entries onCount={(c) => setFiltered((p) => (p === c ? p : c))} />}
        {tab === 'exports' && <Exports />}
        {tab === 'retention' && <Retention />}
      </div>
      <ExportDialog open={exportCount != null} count={exportCount ?? 0} onOpenChange={(o) => !o && setExportCount(null)}
        onStarted={(j) => { if (j.state === 'building') { building.current.push(j.id); nav('/audit/exports'); } }} />
    </Shell>
  );
}
