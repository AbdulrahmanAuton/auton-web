import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Avatar, Button, Dialog, ImpactSummary, InlineAlert, PageHeader, PersonPicker, StatusText, StickyBar, useToast, type ImpactItem,
} from '@auton/ui';
import { AGENTS } from '../../api/fixtures/agents';
import { Shell } from '../../app/Shell';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { deactivatePerson, getPerson, listPeople } from './api';
import type { Holding, HoldingKind, PersonDetail } from './types';
import { LIST_FLAT, Section, useDirectory, useNum, useViewer, useWords } from './ui';

const ORDER: HoldingKind[] = ['agent', 'decision', 'approval', 'scope_request', 'share', 'schedule', 'connector', 'library', 'tool', 'scope', 'group', 'api_key'];

/** A2.3, A2.5, A2.6, A2.7: before deactivating, list everything the person owns or holds and reassign each item in
 *  one step. Agents go to a new owner or pause until one is named; the last active admin cannot be deactivated. */
export function Deactivate() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const q = useApi(['people', 'person', id], () => getPerson(id));
  const v = useViewer();
  const admins = useApi(['people', 'list', v.id], () => listPeople(v.id));
  const name = q.data ? bi(q.data.person.name) : '';
  return (
    <Shell title={t('Deactivate', 'إيقاف الحساب')} width="reading"
      breadcrumbs={[{ label: t('People', 'الأشخاص'), href: '/admin/people' }, { label: name || undefined, loading: q.isLoading, href: `/admin/people/${id}` }, { label: t('Deactivate', 'إيقاف الحساب') }]}>
      <Async q={q} what={{ en: 'this person', ar: 'بيانات هذا الشخص' }}>
        {(d) => <Body d={d} lastAdmin={!!admins.data && d.person.roles.includes('admin') && admins.data.filter((p) => p.status === 'active' && p.roles.includes('admin') && p.id !== d.person.id).length === 0} />}
      </Async>
    </Shell>
  );
}

function Body({ d, lastAdmin }: { d: PersonDetail; lastAdmin: boolean }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const v = useViewer();
  const w = useWords();
  const num = useNum();
  const dir = useDirectory();
  const p = d.person;
  const [plan, setPlan] = useState<Record<string, string | null>>({});
  const [all, setAll] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Waiting decisions and approver links default to the deputy so nothing waits on someone who left (A2.8).
  useEffect(() => {
    if (!d.deputy) return;
    setPlan((s) => Object.fromEntries(d.holdings.map((h) => [h.id, s[h.id] ?? (h.kind === 'decision' || h.kind === 'approval' ? d.deputy!.id : null)])));
  }, [d]);

  const groups = ORDER.map((k) => [k, d.holdings.filter((h) => h.kind === k)] as const).filter(([, xs]) => xs.length);
  const agents = d.holdings.filter((h) => h.kind === 'agent');
  const pausing = agents.filter((h) => !plan[h.id]);
  const unowned = d.holdings.filter((h) => h.kind !== 'agent' && !plan[h.id]);
  const assigned = d.holdings.filter((h) => plan[h.id]);
  const entries = dir.people.filter((e) => e.id !== p.id);
  const nameOf = (id: string | null) => entries.find((e) => e.id === id)?.name ?? '';

  const fillAll = () => { if (all) setPlan(Object.fromEntries(d.holdings.map((h) => [h.id, all]))); };
  const impact: ImpactItem[] = [
    { kind: 'agents', direction: 'affected', count: agents.length - pausing.length },
    { kind: 'agents', direction: 'pause', count: pausing.length, severity: pausing.length ? 'warning' : 'none' },
    { kind: 'decisions', direction: 'affected', count: d.holdings.filter((h) => h.kind === 'decision' && plan[h.id]).length },
  ];

  const run = async () => {
    setError(null);
    try {
      await deactivatePerson(p.id, Object.fromEntries(Object.entries(plan).map(([k, x]) => [k, x ?? 'pause'])), v.id);
      qc.invalidateQueries({ queryKey: ['people'] });
      toast.show({ tone: 'success', message: t(`${p.name.en} is deactivated.`, `أُوقف حساب ${p.name.ar}.`) });
      nav(`/admin/people/${p.id}`);
    } catch (e) {
      const msg = e instanceof ApiError && e.message === 'last_admin'
        ? t(`You can't deactivate the last active admin.`, 'لا يمكن إيقاف حساب آخر مسؤول نشط.')
        : t('Could not deactivate. Nothing changed. Try again.', 'تعذّر الإيقاف ولم يتغير شيء. أعد المحاولة.');
      setError(msg);
      throw new Error(msg);
    }
  };

  if (p.status !== 'active' && p.status !== 'invited') {
    return <InlineAlert tone="neutral" message={t('This person is already deactivated.', 'هذا الحساب موقوف بالفعل.')} action={{ label: t('Open profile', 'فتح الملف'), href: `/admin/people/${p.id}` }} locale={lang} />;
  }

  return (
    <div className="flex flex-col gap-s6 pb-s7">
      <PageHeader
        title={t(`Deactivate ${p.name.en}`, `إيقاف حساب ${p.name.ar}`)}
        description={t('Give each item a new owner first. Nothing they own is left behind.', 'انقل كل عنصر إلى مالك جديد أولًا، فلا يبقى شيء دون مالك.')}
        facts={[
          { label: t('Items', 'العناصر'), value: num(d.holdings.length), numeric: true },
          { label: t('Agents', 'الوكلاء'), value: num(agents.length), numeric: true },
          { label: t('Waiting decisions', 'قرارات بانتظار الاعتماد'), value: num(d.holdings.filter((h) => h.kind === 'decision').length), numeric: true },
          { label: t('Deputy', 'النائب'), value: d.deputy ? bi(d.deputy.name) : null },
        ]}
        factsEmptyText={t('Not set', 'غير محدد')}
      />

      {lastAdmin && <InlineAlert tone="danger" live="assertive" message={t(`${p.name.en} is the last active admin. Make someone else admin first.`, `${p.name.ar} آخر مسؤول نشط. عيّن مسؤولًا آخر أولًا.`)} action={{ label: t('Open roles', 'فتح الأدوار'), href: '/admin/roles?view=holders' }} locale={lang} />}

      {d.holdings.length > 0 && (
        <div className="flex flex-wrap items-end gap-s3">
          <PersonPicker className="min-w-[280px] flex-1" label={t('Reassign everything to', 'نقل كل شيء إلى')} entries={entries} value={all} onValueChange={(x) => setAll(x as string | null)} status={dir.status === 'idle' ? 'idle' : dir.status} onRetry={dir.retry} locale={lang} />
          <Button variant="secondary" disabled={!all} onClick={fillAll}>{t('Fill every item', 'تعبئة كل العناصر')}</Button>
        </div>
      )}

      {groups.length === 0 && <p className="m-0 text-body-sm text-fg-secondary">{t('They own nothing and hold nothing. Deactivating only ends their access.', 'لا يملك شيئًا ولا يتولى شيئًا، والإيقاف ينهي وصوله فقط.')}</p>}

      {groups.map(([k, xs], i) => (
        <Section key={k} title={w.holding[k][1]} count={xs.length} divider={i > 0}>
          <ul className={LIST_FLAT}>
            {xs.map((h) => <Row key={h.id} h={h} value={plan[h.id] ?? null} onChange={(x) => setPlan((s) => ({ ...s, [h.id]: x }))} entries={entries} status={dir.status} />)}
          </ul>
        </Section>
      ))}

      <StickyBar placement="bottom" locale={lang} className="-mx-s4 w-auto"
        start={<span className="text-label text-fg-secondary tabular-nums">
          {t(`${assigned.length} of ${d.holdings.length} reassigned`, `نُقل ${assigned.length} من ${d.holdings.length}`)}
          {pausing.length > 0 && <> · <StatusText tone="warning">{t(`${pausing.length} agents will pause`, `سيتوقف ${pausing.length} وكلاء مؤقتًا`)}</StatusText></>}
        </span>}
        end={<>
          <Button variant="ghost" onClick={() => nav(`/admin/people/${p.id}`)}>{t('Cancel', 'إلغاء')}</Button>
          <Button variant="danger" disabled={lastAdmin} onClick={() => setConfirm(true)}>{t('Deactivate', 'إيقاف الحساب')}</Button>
        </>} />

      <Dialog open={confirm} onOpenChange={setConfirm} tone="danger" locale={lang}
        title={t(`Deactivate ${p.name.en}?`, `إيقاف حساب ${p.name.ar}؟`)}
        description={t('They lose access at once. You can reactivate them later; reassigned items stay with their new owners.', 'يفقد الوصول فورًا. يمكن إعادة تفعيله لاحقًا، وتبقى العناصر المنقولة مع ملّاكها الجدد.')}
        confirmLabel={t('Deactivate', 'إيقاف الحساب')} pendingLabel={t('Deactivating', 'جارٍ الإيقاف')} onConfirm={run}
        alert={error ? { tone: 'danger', message: error } : unowned.length ? { tone: 'warning', message: t(`${unowned.length} items will have no owner and appear in Owner needed.`, `سيبقى ${unowned.length} عناصر دون مالك وتظهر في «بحاجة إلى مالك».`) } : undefined}>
        <ImpactSummary items={impact} density="inline" heading={false} locale={lang} />
        {pausing.length > 0 && <p className="m-0 mt-s3 text-body-sm text-fg-secondary">{t(`Pause until an owner is named: ${pausing.map((h) => h.name.en).join(', ')}.`, `تتوقف مؤقتًا حتى تعيين مالك: ${pausing.map((h) => h.name.ar).join('، ')}.`)}</p>}
        <span className="sr-only">{nameOf(all)}</span>
      </Dialog>
    </div>
  );
}

function Row({ h, value, onChange, entries, status }: { h: Holding; value: string | null; onChange: (id: string | null) => void; entries: ReturnType<typeof useDirectory>['people']; status: 'idle' | 'loading' | 'error' }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const agent = AGENTS.find((a) => a.id === h.agentId);
  const isAgent = h.kind === 'agent';
  const hint = !value ? (isAgent ? t('Pauses until an owner is named', 'يتوقف مؤقتًا حتى تعيين مالك') : h.kind === 'decision' ? t('Moves to the next approver', 'ينتقل إلى المعتمِد التالي') : t('Left without an owner', 'يبقى دون مالك')) : undefined;
  return (
    <li className="flex flex-col gap-s3 py-s3 min-[720px]:flex-row min-[720px]:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-s3">
        {isAgent && agent && <Avatar kind="agent" agentId={agent.id} name={bi(agent.name)} size="sm" decorative />}
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-body-sm text-fg-primary">{bi(h.name)}</span>
          <span className="truncate text-caption text-fg-tertiary">{[agent && !isAgent ? bi(agent.name) : null, h.detail ? bi(h.detail) : null].filter(Boolean).join(' · ') || null}</span>
        </div>
      </div>
      <div className="flex w-full flex-col gap-s1 min-[720px]:w-[300px]">
        <PersonPicker size="sm" label={isAgent ? t(`New owner of ${h.name.en}`, `المالك الجديد لـ${h.name.ar}`) : t(`New holder of ${h.name.en}`, `المتولي الجديد لـ${h.name.ar}`)}
          className="[&_label]:sr-only" entries={entries} value={value} onValueChange={(x) => onChange(x as string | null)} status={status} locale={lang} />
        {hint && <StatusText tone={isAgent ? 'warning' : 'muted'} size="sm">{hint}</StatusText>}
      </div>
    </li>
  );
}

