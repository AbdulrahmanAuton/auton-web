import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Library, Workflow as WorkflowIcon } from 'lucide-react';
import {
  Button, DataTable, Dialog, EmptyState, Field, Input, ListRow, PageHeader, PersonPicker, RelativeTime, Select, Sheet, StatusText, Tabs,
  type DataTableColumn, type DirectoryEntry,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { PEOPLE } from '../../api/fixtures/people';
import { TEAMS } from '../../api/fixtures/org';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { listBlueprints, listWorkflows, saveAsBlueprint, useBlueprint } from './api';
import { publishChecks } from './logic';
import type { Blueprint, Workflow } from './types';
import { AgentName, Facts, PersonName, useAct, useNames } from './ui';

export function useDirectory(): DirectoryEntry[] {
  const bi = useBi();
  const n = useNames();
  return PEOPLE.filter((p) => p.status === 'active').map((p) => ({ id: p.id, type: 'person' as const, name: bi(p.name), email: p.email, team: n.team(p.teamId) }));
}

function ListTabs({ value }: { value: 'list' | 'blueprints' }) {
  const t = useT();
  const nav = useNavigate();
  return (
    <Tabs as="nav" label={t('Workflow views', 'عروض سير العمل')} value={value}
      items={[{ value: 'list', label: t('Workflows', 'سير العمل'), href: '/build/workflows' }, { value: 'blueprints', label: t('Blueprints', 'النماذج'), href: '/build/workflows/blueprints' }]}
      onNavigate={(_, e) => { e.preventDefault(); nav((e.currentTarget as HTMLAnchorElement).getAttribute('href')!); }} />
  );
}

export function WfStatus({ wf }: { wf: Workflow }) {
  const t = useT();
  if (wf.status === 'published') return <StatusText tone="success" detail={t(`draft ${wf.draft}`, `مسودة ${wf.draft}`)}>{t(`Published ${wf.version}`, `منشور ${wf.version}`)}</StatusText>;
  if (wf.status === 'paused') return <StatusText tone="warning">{t('Paused', 'متوقف مؤقتًا')}</StatusText>;
  return <StatusText tone="neutral" detail={wf.draft}>{t('Draft', 'مسودة')}</StatusText>;
}

/** B18.1, B18.2: start from a blueprint with team fields filled in. */
export function UseBlueprintDialog({ bp, open, onOpenChange }: { bp: Blueprint | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const act = useAct();
  const nav = useNavigate();
  const dir = useDirectory();
  const { user } = useSession();
  const [name, setName] = useState('');
  const [owner, setOwner] = useState<string | null>(user?.id ?? null);
  const [team, setTeam] = useState(user?.teamId ?? 't_fin');
  if (!bp) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t(`Use ${bp.name.en}`, `استخدام ${bp.name.ar}`)}
      description={t('A new draft. Data, memory, sharing and secrets start empty.', 'مسودة جديدة تبدأ دون بيانات أو ذاكرة أو مشاركة أو أسرار.')}
      confirmLabel={t('Create draft', 'إنشاء مسودة')} pendingLabel={t('Creating', 'جارٍ الإنشاء')} confirmDisabled={!name.trim() || !owner}
      onConfirm={async () => { const wf = await act(() => useBlueprint(bp.id, { name, ownerId: owner!, teamId: team }), t('Draft created.', 'أُنشئت المسودة.')); if (wf) nav(`/build/workflows/${wf.id}`); }}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Name', 'الاسم')}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={bi(bp.name)} /></Field>
        <Field label={t('Team', 'الفريق')}><Select value={team} onChange={(e) => setTeam(e.target.value)} width="full">{TEAMS.map((x) => <option key={x.id} value={x.id}>{bi(x.name)}</option>)}</Select></Field>
        <Field label={t('Owner', 'المالك')} hint={t('Stays in draft until the owner accepts.', 'يبقى مسودة حتى يقبل المالك.')}>
          <PersonPicker entries={dir} value={owner} onValueChange={(v) => setOwner(v as string | null)} locale={lang} />
        </Field>
      </div>
    </Dialog>
  );
}

function SaveBlueprintDialog({ workflows, open, onOpenChange }: { workflows: Workflow[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const act = useAct();
  const [wf, setWf] = useState(workflows[0]?.id ?? '');
  const [name, setName] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} locale={lang} title={t('Save as team blueprint', 'الحفظ كنموذج للفريق')}
      confirmLabel={t('Save blueprint', 'حفظ النموذج')} pendingLabel={t('Saving', 'جارٍ الحفظ')} confirmDisabled={!wf || !name.trim()}
      onConfirm={() => act(() => saveAsBlueprint(wf, name), t('Blueprint saved for your team.', 'حُفظ النموذج لفريقك.'))}>
      <div className="flex flex-col gap-s5">
        <Field label={t('From', 'من')}><Select value={wf} onChange={(e) => setWf(e.target.value)} width="full">{workflows.map((w) => <option key={w.id} value={w.id}>{bi(w.name)}</option>)}</Select></Field>
        <Field label={t('Blueprint name', 'اسم النموذج')}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="flex flex-col gap-s2">
          <span className="text-label text-fg-primary">{t('Removed before saving', 'يُزال قبل الحفظ')}</span>
          <ul className="m-0 flex list-none flex-col gap-s1 p-0 text-body-sm text-fg-secondary">
            <li>{t('Data and recorded runs', 'البيانات والتشغيلات المسجلة')}</li>
            <li>{t('Memory', 'الذاكرة')}</li>
            <li>{t('Sharing and access', 'المشاركة والوصول')}</li>
            <li>{t('Secrets and connections', 'الأسرار والاتصالات')}</li>
          </ul>
        </div>
      </div>
    </Dialog>
  );
}

function NewWorkflowDialog({ open, onOpenChange, blueprints }: { open: boolean; onOpenChange: (o: boolean) => void; blueprints: Blueprint[] }) {
  const t = useT();
  const bi = useBi();
  const [bp, setBp] = useState<Blueprint | null>(null);
  const lang = useLang();
  const live = blueprints.filter((x) => !x.withdrawn);
  return (
    <>
      <Dialog open={open && !bp} onOpenChange={onOpenChange} locale={lang} title={t('New workflow', 'سير عمل جديد')} description={t('Start from a blueprint your teams already use.', 'ابدأ من نموذج تستخدمه فرقك.')}>
        <ul className="m-0 flex list-none flex-col p-0">
          {live.map((x) => (
            <ListRow key={x.id} locale={lang} title={<button type="button" className="text-start" onClick={() => setBp(x)}>{bi(x.name)}</button>}
              meta={[bi(x.purpose)]} trailing={<span className="text-caption text-fg-tertiary tabular-nums">{t(`${x.teams} teams`, `${x.teams} فرق`)}</span>} />
          ))}
        </ul>
      </Dialog>
      <UseBlueprintDialog bp={bp} open={open && !!bp} onOpenChange={(o) => { if (!o) { setBp(null); onOpenChange(false); } }} />
    </>
  );
}

export function WorkflowsPage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const { has } = useSession();
  const q = useApi(['compose', 'workflows'], listWorkflows);
  const bq = useApi(['compose', 'blueprints'], listBlueprints);
  const [create, setCreate] = useState(false);
  const canBuild = has('builder', 'admin', 'fde');
  const nav = useNavigate();
  const cols: DataTableColumn<Workflow>[] = [
    { id: 'name', header: t('Workflow', 'سير العمل'), cell: (w) => <AgentName id={w.agentId ?? w.id} name={bi(w.name)} />, sortValue: (w) => bi(w.name), list: 'title', width: 240 },
    { id: 'owner', header: t('Owner', 'المالك'), cell: (w) => <PersonName id={w.ownerId} />, sortValue: (w) => n.person(w.ownerId), list: 'meta', width: 180 },
    { id: 'status', header: t('Status', 'الحالة'), cell: (w) => w.ownerId && !w.ownerAccepted ? <StatusText tone="warning">{t('Owner not accepted', 'لم يقبل المالك')}</StatusText> : <WfStatus wf={w} />, list: 'trailing', width: 210 },
    { id: 'checks', header: t('Before release', 'قبل الإصدار'), cell: (w) => { const k = publishChecks(w).filter((c) => c.tone === 'danger').length; return k ? <StatusText tone="danger">{t(`${k} to fix`, `${k} للإصلاح`)}</StatusText> : <StatusText tone="success">{t('Ready', 'جاهز')}</StatusText>; }, list: 'none', width: 120 },
    { id: 'links', header: t('Linked agents', 'وكلاء مرتبطون'), align: 'end', cell: (w) => <span className="tabular-nums">{w.links.length}</span>, sortValue: (w) => w.links.length, priority: 'low', list: 'none', width: 120 },
    { id: 'runs', header: t('Runs, 7 days', 'تشغيلات 7 أيام'), align: 'end', cell: (w) => <span className="tabular-nums">{w.runs7d}</span>, sortValue: (w) => w.runs7d, priority: 'low', list: 'none', width: 120 },
    { id: 'updated', header: t('Updated', 'آخر تعديل'), cell: (w) => <RelativeTime date={w.updatedAt} locale={lang} />, sortValue: (w) => w.updatedAt, list: 'meta', width: 120 },
  ];
  return (
    <Shell title={t('Workflows', 'سير العمل')} breadcrumbs={[{ label: t('Build', 'البناء'), href: '/build' }, { label: t('Workflows', 'سير العمل') }]}>
      <div className="flex flex-col gap-s6">
        <PageHeader title={t('Workflows', 'سير العمل')}
          actions={canBuild ? <Button variant="primary" onClick={() => setCreate(true)}>{t('New workflow', 'سير عمل جديد')}</Button> : undefined} />
        <div className="flex flex-col gap-s5">
          <ListTabs value="list" />
          <Async q={q} what={{ en: 'workflows', ar: 'سير العمل' }} isEmpty={(d) => d.length === 0}
            empty={{ kind: 'first-use', icon: WorkflowIcon, title: t('No workflows yet', 'لا سير عمل بعد'), description: t('Link agents into one flow with an owner, contracts and limits.', 'اربط الوكلاء في تدفق واحد بمالك وعقود وحدود.'),
              action: canBuild ? { label: t('Start from a blueprint', 'البدء من نموذج'), href: '/build/workflows/blueprints' } : undefined }}>
            {(rows) => (
              <DataTable label={t('Workflows', 'سير العمل')} locale={lang} columns={cols} rows={rows} getRowId={(w) => w.id} rowLabel={(w) => bi(w.name)}
                rowHref={(w) => `/build/workflows/${w.id}`} onNavigate={nav} paging="none" defaultSort={{ id: 'updated', direction: 'desc' }} />
            )}
          </Async>
        </div>
        {bq.data && <NewWorkflowDialog open={create} onOpenChange={setCreate} blueprints={bq.data} />}
      </div>
    </Shell>
  );
}

export function BlueprintsPage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const { has, user } = useSession();
  const q = useApi(['compose', 'blueprints'], listBlueprints);
  const wq = useApi(['compose', 'workflows'], listWorkflows);
  const [open, setOpen] = useState<Blueprint | null>(null);
  const [use, setUse] = useState<Blueprint | null>(null);
  const [save, setSave] = useState(false);
  const canBuild = has('builder', 'admin', 'fde');
  const mine = (wq.data ?? []).filter((w) => w.builderId === user?.id || w.editors.includes(user?.id ?? ''));
  return (
    <Shell title={t('Blueprints', 'النماذج')} breadcrumbs={[{ label: t('Build', 'البناء'), href: '/build' }, { label: t('Workflows', 'سير العمل'), href: '/build/workflows' }, { label: t('Blueprints', 'النماذج') }]}>
      <div className="flex flex-col gap-s6">
        <PageHeader title={t('Workflows', 'سير العمل')}
          actions={canBuild && mine.length > 0 ? <Button variant="secondary" onClick={() => setSave(true)}>{t('Save as blueprint', 'الحفظ كنموذج')}</Button> : undefined} />
        <div className="flex flex-col gap-s5">
          <ListTabs value="blueprints" />
          <Async q={q} what={{ en: 'blueprints', ar: 'النماذج' }} isEmpty={(d) => d.length === 0}
            empty={{ kind: 'first-use', icon: Library, title: t('No blueprints yet', 'لا نماذج بعد'), description: t('Save a proven agent as a blueprint for your team.', 'احفظ وكيلًا ناجحًا كنموذج لفريقك.') }}>
            {(rows) => (
              <ul className="m-0 flex list-none flex-col p-0">
                {rows.map((x) => (
                  <ListRow key={x.id} locale={lang} selected={open?.id === x.id}
                    title={<button type="button" className="text-start" onClick={() => setOpen(x)}>{bi(x.name)}</button>}
                    meta={[bi(x.purpose), x.tools.join(', '), n.team(x.byTeam)]}
                    trailing={x.withdrawn ? <StatusText tone="warning">{t('Withdrawn', 'مسحوب')}</StatusText> : <span className="text-caption text-fg-tertiary tabular-nums">{x.teams === 1 ? t('1 team', 'فريق واحد') : t(`${x.teams} teams`, `${x.teams} فرق`)}</span>} />
                ))}
              </ul>
            )}
          </Async>
        </div>
        <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)} locale={lang} title={open ? bi(open.name) : ''}
          meta={open ? t(`By ${n.person(open.by)}, ${n.team(open.byTeam)}`, `من ${n.person(open.by)}، ${n.team(open.byTeam)}`) : undefined}
          status={open?.withdrawn ? <StatusText tone="warning">{t('Withdrawn', 'مسحوب')}</StatusText> : undefined}
          footer={open && !open.withdrawn && canBuild ? <Button variant="primary" onClick={() => { setUse(open); setOpen(null); }}>{t('Use blueprint', 'استخدام النموذج')}</Button> : undefined}>
          {open && (
            <div className="flex flex-col gap-s6">
              <Facts rows={[
                [t('Purpose', 'الغرض'), bi(open.purpose)],
                [t('Tools needed', 'الأدوات المطلوبة'), open.tools.join(', ')],
                [t('Sample output', 'مثال على المخرج'), <span key="s" dir="auto">{bi(open.sample)}</span>],
                [t('Teams using it', 'الفرق المستخدمة'), <span key="n" className="tabular-nums">{open.teams}</span>],
                [t('Updated', 'آخر تحديث'), <RelativeTime key="u" date={open.updatedAt} locale={lang} />],
                ...(open.withdrawn ? [[t('Withdrawn', 'سُحب'), <span key="w">{bi(open.withdrawn.reason)} · <RelativeTime date={open.withdrawn.at} locale={lang} tone="inherit" /></span>] as [string, ReactNode]] : []),
              ]} />
              {open.withdrawn && <p className="m-0 text-body-sm text-fg-secondary">{t('Agents already built from it keep working unchanged.', 'الوكلاء المبنيون منه يواصلون العمل دون تغيير.')}</p>}
            </div>
          )}
        </Sheet>
        <UseBlueprintDialog bp={use} open={!!use} onOpenChange={(o) => !o && setUse(null)} />
        {save && <SaveBlueprintDialog workflows={mine} open onOpenChange={setSave} />}
      </div>
    </Shell>
  );
}
