import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { MoreHorizontal, Pencil } from 'lucide-react';
import {
  Button, Dialog, IconButton, InlineAlert, Link, Menu, PageHeader, RelativeTime, StatusText, StickyBar, Tabs, TextButton, useToast,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import {
  addAssignment, deleteScope, KEY, listScopes, listVersions, parentsOf, removeAssignment, removeEntry, retireScope, type ScopeDraft,
} from './api';
import { useName, useRefresh, useWords, Who } from './parts';
import { AssignmentsTab, AutonomyTab, ContentsTab, ReachTab, VersionsTab } from './ScopeSections';
import { ScopeReview } from './ScopeReview';
import type { Scope } from './types';

const toDraft = (s: Scope): ScopeDraft => ({
  name: s.name, description: s.description, entries: s.entries, audience: s.audience, audienceGroupIds: s.audienceGroupIds, limits: s.limits,
  serviceIdentity: s.serviceIdentity, locks: s.locks, ownerId: s.ownerId, parentId: s.parentId,
});

/** P4, P5: one scope with its contents, autonomy, reach and limits, assignments and versions. Edits go through review. */
export function ScopeDetail() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const q = useApi([KEY, 'scopes'], listScopes);
  const title = q.data?.find((s) => s.id === id);
  return (
    <Shell title={title ? bi(title.name) : t('Scope', 'النطاق')} breadcrumbs={[{ label: t('Access', 'الوصول') }, { label: t('Scopes', 'النطاقات'), href: '/access/scopes' }, { label: title ? bi(title.name) : '' }]}>
      <Async q={q} what={{ en: 'this scope', ar: 'هذا النطاق' }}>
        {(all) => {
          const s = all.find((x) => x.id === id);
          if (!s) return <InlineAlert tone="warning" message={t('This scope no longer exists. It may have been deleted.', 'لم يعد هذا النطاق موجودًا، وربما حُذف.')} action={{ label: t('All scopes', 'كل النطاقات'), href: '/access/scopes' }} />;
          return <ScopeBody key={s.id + s.version} scope={s} all={all} />;
        }}
      </Async>
    </Shell>
  );
}

function ScopeBody({ scope, all }: { scope: Scope; all: Scope[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const w = useWords();
  const name = useName();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const { has, user } = useSession();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState(params.get('tab') ?? 'contents');
  const [draft, setDraft] = useState<ScopeDraft>(() => toDraft(scope));
  const [editing, setEditing] = useState(false);
  const [review, setReview] = useState(false);
  const [confirm, setConfirm] = useState<null | 'retire' | 'delete'>(null);
  const versions = useApi([KEY, 'versions', scope.id], () => listVersions(scope.id));
  const parent = parentsOf(scope, all)[0];

  // Team admins edit only scopes of their teams, below department level (P5.4). Auditors read.
  const teamAdminOf = user?.roles.includes('team_admin') && scope.teamId === user.teamId && scope.layer === 'team';
  const canEdit = (has('admin') || !!teamAdminOf) && scope.status === 'active';
  useEffect(() => { if (params.get('edit') === '1' && canEdit) setEditing(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const changes = JSON.stringify(toDraft(scope)) !== JSON.stringify(draft);
  const changeCount = (() => {
    let n = 0;
    const ids = new Set([...scope.entries, ...draft.entries].map((e) => e.id));
    ids.forEach((i) => { const a = scope.entries.find((e) => e.id === i); const b = draft.entries.find((e) => e.id === i); if (JSON.stringify(a) !== JSON.stringify(b)) n++; });
    if (scope.audience !== draft.audience) n++;
    if (JSON.stringify(scope.limits) !== JSON.stringify(draft.limits)) n++;
    if (JSON.stringify(scope.serviceIdentity) !== JSON.stringify(draft.serviceIdentity)) n++;
    if (scope.locks.join() !== draft.locks.join()) n++;
    return n;
  })();
  const invalid = draft.entries.some((e) => { const c = parent?.entries.find((p) => p.id === e.id); return c?.amountLimit != null && e.amountLimit != null && e.amountLimit > c.amountLimit; })
    || (parent ? (Object.keys(draft.limits) as (keyof Scope['limits'])[]).some((k) => draft.limits[k] > parent.limits[k]) : false)
    || (draft.serviceIdentity.allowed && !draft.serviceIdentity.approverId);
  const missing = scope.entries.filter((e) => e.missing);
  const inUse = scope.assignments.length + scope.agentIds.length > 0;

  const facts = [
    { label: t('Layer', 'الطبقة'), value: w.layer[scope.layer] },
    { label: t('Parent', 'النطاق الأعلى'), value: parent ? <Link href={`/access/scopes/${parent.id}`}>{bi(parent.name)}</Link> : t('None, this is the ceiling', 'لا يوجد، هذا هو السقف') },
    { label: t('Owner', 'المالك'), value: <Who id={scope.ownerId} /> },
    { label: t('Version', 'الإصدار'), value: <span className="tabular-nums">{scope.version}</span>, numeric: true },
    { label: t('Changed', 'آخر تغيير'), value: <span>{name(scope.changedById)}{t(', ', '، ')}<RelativeTime date={scope.changedAt} locale={lang} tone="inherit" /></span> },
  ];

  const menu = [
    { label: t('Check access', 'تحقّق من الصلاحية'), onSelect: () => nav('/access/check') },
    { label: t('Compare versions', 'مقارنة الإصدارات'), onSelect: () => nav(`/access/check?mode=compare&a=${scope.id}@${Math.max(1, scope.version - 1)}&b=${scope.id}`) },
    ...(has('admin', 'team_admin') ? [{ label: t('Copy as new scope', 'نسخ كنطاق جديد'), onSelect: () => nav(`/access/scopes/new?copy=${scope.id}`) }] : []),
    ...(has('admin') && scope.layer !== 'baseline' ? [
      { type: 'separator' as const },
      scope.status === 'retired'
        ? { label: t('Take assignments again', 'قبول الإسناد مجددًا'), onSelect: async () => { await retireScope(scope.id, false); refresh(); toast({ message: t('Scope active again', 'عاد النطاق نشطًا') }); } }
        : { label: t('Retire scope', 'إيقاف النطاق'), onSelect: () => setConfirm('retire') },
      { label: t('Delete scope', 'حذف النطاق'), tone: 'danger' as const, onSelect: () => setConfirm('delete') },
    ] : []),
  ];

  const tabs = [
    { value: 'contents', label: t('Contents', 'المحتويات'), count: draft.entries.length },
    { value: 'autonomy', label: t('Autonomy', 'الاستقلالية') },
    { value: 'reach', label: t('Reach and limits', 'النطاق والحدود') },
    { value: 'assign', label: t('Assignments', 'الإسناد'), count: scope.assignments.length },
    { value: 'versions', label: t('Versions', 'الإصدارات'), count: scope.version },
  ];
  const common = { scope, draft, setDraft, editing, parent, all };

  return (
    <div className="flex flex-col gap-s6 pb-s7">
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')}
        title={bi(scope.name)}
        description={<bdi dir="auto">{bi(scope.description)}</bdi>}
        facts={facts}
        actions={!editing ? (
          <>
            {canEdit && <Button variant="primary" iconStart={Pencil} onClick={() => setEditing(true)}>{scope.layer === 'baseline' ? t('Edit baseline', 'تعديل النطاق الأساسي') : t('Edit scope', 'تعديل النطاق')}</Button>}
            <Menu align="end" items={menu} trigger={<IconButton data-open="more" icon={MoreHorizontal} label={t('More actions', 'إجراءات أخرى')} />} />
          </>
        ) : undefined}
      />

      <div className="flex flex-col gap-s3 empty:hidden">
        {scope.status === 'retired' && <InlineAlert message={t(`Retired. Takes no new assignments; ${scope.agentIds.length} agents still use it.`, `موقوف. لا يقبل إسنادًا جديدًا، وما زال ${scope.agentIds.length} من الوكلاء يستخدمونه.`)} />}
        {scope.pendingChangeId && <InlineAlert message={t('A change to this scope waits for a second admin.', 'تغيير على هذا النطاق بانتظار مسؤول ثانٍ.')} action={{ label: t('Review', 'مراجعة'), href: '/access/changes' }} />}
        {missing.map((m) => (
          <InlineAlert key={m.id} tone="warning" message={t(`${bi(m.name)}: ${bi(m.missing!)}. ${name(scope.ownerId)} was told.`, `${bi(m.name)}: ${bi(m.missing!)}، وأُبلغ ${name(scope.ownerId)}.`)}
            action={canEdit ? { label: t('Remove from scope', 'إزالة من النطاق'), onSelect: async () => { await removeEntry(scope.id, m.id); refresh(); toast({ message: t('Removed from scope', 'أُزيل من النطاق') }); } } : undefined} />
        ))}
        {!canEdit && has('auditor') && !has('admin') && <InlineAlert message={t('You can view this scope but not change it.', 'يمكنك عرض هذا النطاق دون تغييره.')} />}
        {!canEdit && has('team_admin') && !has('admin') && scope.status === 'active' && <InlineAlert message={t('Only admins change this scope. Team admins change their team scopes.', 'يغيّر هذا النطاق المسؤولون فقط، ويغيّر مسؤولو الفرق نطاقات فرقهم.')} />}
        {editing && parent && <p className="m-0 text-caption text-fg-tertiary">{t(`Only what ${bi(parent.name)} allows can be added.`, `لا يُضاف إلا ما يسمح به ${bi(parent.name)}.`)}</p>}
      </div>

      <div className="flex flex-col gap-s5">
      <Tabs value={tab} onValueChange={(v) => { setTab(v); setParams((p) => { p.set('tab', v); return p; }, { replace: true }); }} items={tabs} label={t('Scope sections', 'أقسام النطاق')} />
      <div className="min-h-[40vh]">
        {tab === 'contents' && <ContentsTab {...common} onRemoveMissing={async (m) => { await removeEntry(scope.id, m.id); refresh(); }} />}
        {tab === 'autonomy' && <AutonomyTab {...common} />}
        {tab === 'reach' && <ReachTab {...common} />}
        {tab === 'assign' && (
          <AssignmentsTab scope={scope} canEdit={canEdit || (has('admin') && scope.status === 'retired')}
            onAssign={async (ids) => { await addAssignment(scope.id, ids); refresh(); toast({ message: t(`Assigned to ${ids.length}`, `أُسند إلى ${ids.length}`) }); }}
            onUnassign={async (aid) => {
              await removeAssignment(scope.id, aid); refresh();
              toast({ message: t(`Removed ${name(aid)}`, `أُزيل ${name(aid)}`), undo: { onUndo: async () => { await addAssignment(scope.id, [aid]); refresh(); } } });
            }} />
        )}
        {tab === 'versions' && (
          <Async q={versions} what={{ en: 'versions', ar: 'الإصدارات' }} isEmpty={(v) => v.length === 0} empty={{ title: t('No versions recorded yet.', 'لا توجد إصدارات مسجلة بعد.'), kind: 'none-today' }}>
            {(v) => <VersionsTab versions={v} />}
          </Async>
        )}
      </div>
      </div>

      {editing && (
        <StickyBar placement="bottom" locale={lang} className="-mx-s4 w-auto" status={changes ? 'unsaved' : undefined}
          start={<span className="text-label text-fg-secondary">{changes ? t(`Unsaved changes (${changeCount})`, `تغييرات غير محفوظة (${changeCount})`) : t('No changes yet', 'لا تغييرات بعد')}</span>}
          end={(
            <>
              <TextButton tone="muted" onClick={() => { setDraft(toDraft(scope)); setEditing(false); }}>{changes ? t('Discard', 'تجاهل') : t('Cancel', 'إلغاء')}</TextButton>
              <Button variant="primary" aria-disabled={!changes || invalid || undefined} onClick={() => { if (changes && !invalid) setReview(true); }}>{t('Review changes', 'مراجعة التغييرات')}</Button>
            </>
          )} />
      )}
      {editing && invalid && <StatusText tone="danger" size="md" live>{t('Fix the values above the parent limits first.', 'صحّح القيم التي تتجاوز حدود النطاق الأعلى أولًا.')}</StatusText>}

      <ScopeReview open={review} onOpenChange={setReview} scope={scope} draft={draft} onDone={() => { setReview(false); setEditing(false); }} />

      <Dialog open={confirm === 'retire'} onOpenChange={(o) => !o && setConfirm(null)} locale={lang}
        title={t(`Retire ${bi(scope.name)}?`, `إيقاف ${bi(scope.name)}؟`)}
        description={t('It takes no new assignments. Existing assignments and agents keep working.', 'لن يقبل إسنادًا جديدًا، وتستمر الإسنادات والوكلاء الحالية.')}
        confirmLabel={t('Retire scope', 'إيقاف النطاق')}
        onConfirm={async () => { await retireScope(scope.id); refresh(); toast({ message: t('Scope retired', 'أُوقف النطاق'), undo: { onUndo: async () => { await retireScope(scope.id, false); refresh(); } } }); }} />

      {inUse ? (
        <Dialog open={confirm === 'delete'} onOpenChange={(o) => !o && setConfirm(null)} locale={lang}
          title={t(`Can't delete ${bi(scope.name)}`, `لا يمكن حذف ${bi(scope.name)}`)}
          description={t(`Used by ${scope.agentIds.length} agents and ${scope.assignments.length} assignments. Retire it instead.`, `يستخدمه ${scope.agentIds.length} من الوكلاء و${scope.assignments.length} من الإسنادات. أوقفه بدلًا من ذلك.`)}
          confirmLabel={scope.status === 'retired' ? undefined : t('Retire scope', 'إيقاف النطاق')}
          onConfirm={scope.status === 'retired' ? undefined : async () => { await retireScope(scope.id); refresh(); toast({ message: t('Scope retired', 'أُوقف النطاق') }); }} />
      ) : (
        <Dialog open={confirm === 'delete'} onOpenChange={(o) => !o && setConfirm(null)} locale={lang} tone="danger"
          title={t(`Delete ${bi(scope.name)} permanently?`, `حذف ${bi(scope.name)} نهائيًا؟`)}
          description={t('Nothing uses it. Its versions stay in the ledger.', 'لا يستخدمه شيء، وتبقى إصداراته في السجل.')}
          confirmText={bi(scope.name)} confirmLabel={t('Delete scope', 'حذف النطاق')}
          onConfirm={async () => { await deleteScope(scope.id); refresh(); toast({ message: t('Scope deleted', 'حُذف النطاق') }); nav('/access/scopes'); }} />
      )}
    </div>
  );
}
