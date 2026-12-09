import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Avatar, Button, DataTable, Dialog, DiffView, EmptyState, FactsRow, Field, InlineAlert, Link, Money, PageHeader, Radio, RelativeTime, Select,
  StatusText, Switch, Tabs, TabsPanel, TextButton, formatDate, useToast, type DataTableColumn, type StatusTone,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { agent } from '../../api/fixtures/agents';
import { GROUPS } from '../../api/fixtures/org';
import { person } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import * as api from './api';
import type { AgentRelease, PlatformRelease } from './types';
import { Block, useInvalidate, useLocalize, useRouterLinks } from './ui';
import { LIST } from './shared';

function useReleaseStatus() {
  const t = useT();
  const bi = useBi();
  return (r: AgentRelease): { tone: StatusTone; text: string } => {
    switch (r.state) {
      case 'waiting': return r.missingInProduction?.length ? { tone: 'danger', text: t('Blocked: scope missing', 'متوقف: نقص في الصلاحية') } : { tone: 'warning', text: t('Waiting for approval', 'بانتظار الاعتماد') };
      case 'approval_cancelled': return { tone: 'warning', text: t('Approval cancelled: release changed', 'أُلغي الاعتماد: تغيّر الإصدار') };
      case 'staged': return { tone: 'neutral', text: t(`Live for ${bi(GROUPS.find((g) => g.id === r.stagedGroupId)?.name ?? { en: '', ar: '' })}`, `يعمل لـ${bi(GROUPS.find((g) => g.id === r.stagedGroupId)?.name ?? { en: '', ar: '' })}`) };
      case 'live': return { tone: 'success', text: t('Live', 'يعمل') };
      case 'declined': return { tone: 'muted', text: t('Declined', 'مرفوض') };
      default: return { tone: 'muted', text: t('Rolled back', 'تم التراجع عنه') };
    }
  };
}

/** A10 agent releases and Auton platform releases. */
export function ReleasesPage() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'agents';
  const q = useApi(['settings', 'releases'], api.listReleases);
  const p = useApi(['settings', 'platform'], api.listPlatformReleases);
  const waiting = q.data?.filter((r) => r.state === 'waiting' || r.state === 'approval_cancelled').length ?? 0;
  return (
    <Shell title={t('Releases', 'الإصدارات')} breadcrumbs={[{ label: t('Releases', 'الإصدارات') }]}>
      <div className="flex flex-col gap-s6 pb-s7" onClickCapture={useRouterLinks()}>
        <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Releases', 'الإصدارات')} loading={q.isLoading}
          facts={q.data ? [
            { label: t('Waiting for you', 'بانتظارك'), value: String(waiting), numeric: true },
            { label: t('Live for one group', 'تعمل لمجموعة واحدة'), value: String(q.data.filter((r) => r.state === 'staged').length), numeric: true },
          ] : undefined} />
        <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })} label={t('Releases', 'الإصدارات')}
          items={[{ value: 'agents', label: t('Agents', 'الوكلاء'), count: waiting || undefined }, { value: 'platform', label: t('Auton platform', 'منصة أوتون') }]}>
          <TabsPanel value="agents"><Async q={q} what={{ en: 'releases', ar: 'الإصدارات' }}>{(d) => <AgentTable rows={d} />}</Async></TabsPanel>
          <TabsPanel value="platform"><Async q={p} what={{ en: 'platform releases', ar: 'إصدارات المنصة' }}>{(d) => <Platform rows={d} />}</Async></TabsPanel>
        </Tabs>
      </div>
    </Shell>
  );
}

function AgentTable({ rows }: { rows: AgentRelease[] }) {
  const nav = useNavigate();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const status = useReleaseStatus();
  const cols: DataTableColumn<AgentRelease>[] = [
    { id: 'agent', header: t('Agent', 'الوكيل'), list: 'title', sortValue: (r) => bi(agent(r.agentId)?.name ?? { en: '', ar: '' }), cell: (r) => (
      <span className="flex min-w-0 items-center gap-s2"><Avatar kind="agent" size="sm" agentId={r.agentId} name={bi(agent(r.agentId)?.name ?? { en: '', ar: '' })} decorative /><span className="truncate">{bi(agent(r.agentId)?.name ?? { en: '', ar: '' })}</span></span>) },
    { id: 'v', header: t('Version', 'الإصدار'), list: 'meta', cell: (r) => <bdi dir="ltr">{`${r.from} → ${r.to}`}</bdi> },
    { id: 'by', header: t('Requested by', 'طلبه'), list: 'none', cell: (r) => bi(person(r.requestedById)?.name ?? { en: '', ar: '' }) },
    { id: 'pass', header: t('Tests passed', 'الاختبارات الناجحة'), align: 'end', list: 'none', sortValue: (r) => r.passRate, cell: (r) => `${r.passRate}%` },
    { id: 'at', header: t('Requested', 'تاريخ الطلب'), list: 'meta', sortValue: (r) => r.requestedAt, cell: (r) => <RelativeTime date={r.requestedAt} locale={lang} /> },
    { id: 's', header: t('Status', 'الحالة'), list: 'trailing', cell: (r) => { const s = status(r); return <StatusText tone={s.tone}>{s.text}</StatusText>; } },
  ];
  return (
    <DataTable label={t('Agent releases', 'إصدارات الوكلاء')} columns={cols} rows={rows} getRowId={(r) => r.id} rowLabel={(r) => bi(agent(r.agentId)?.name ?? { en: '', ar: '' })}
      onNavigate={nav} rowHref={(r) => `/admin/releases/${r.id}`} locale={lang} defaultSort={{ id: 'at', direction: 'desc' }}
      empty={<EmptyState kind="cleared" title={t('No releases waiting.', 'لا توجد إصدارات بانتظار الاعتماد.')} locale={lang} headingLevel={3} />} />
  );
}

function Platform({ rows }: { rows: PlatformRelease[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const toast = useToast();
  const invalidate = useInvalidate();
  const { has } = useSession();
  const [rolling, setRolling] = useState<PlatformRelease | null>(null);
  const admin = has('admin');
  return (
    <div className="flex flex-col gap-s6">
      {rows.map((r, i) => (
        <Block key={r.id} first={i === 0} title={`${r.version} ${bi(r.title)}`}
          action={r.state === 'rollback_open' && admin ? <Button variant="secondary" onClick={() => setRolling(r)}>{t('Roll back', 'التراجع')}</Button> : undefined}>
          <p className="m-0 text-body-sm text-fg-secondary">
            {r.state === 'scheduled' || r.state === 'early'
              ? <>{t('Arrives ', 'يصل ')}{formatDate(new Date(r.scheduledFor), lang)}{t(', Riyadh time', '، بتوقيت الرياض')}</>
              : r.state === 'rollback_open' ? <>{t('Live. You can roll back until ', 'يعمل، ويمكنك التراجع حتى ')}{formatDate(new Date(r.rollbackUntil!), lang)}</>
                : <>{t('Live since ', 'يعمل منذ ')}{formatDate(new Date(r.scheduledFor), lang)}</>}
          </p>
          <ul className="m-0 flex max-w-[68ch] list-disc flex-col gap-s1 ps-s5 text-body text-fg-primary">
            {r.changes.map((c, j) => <li key={j}>{bi(c)}</li>)}
          </ul>
          {r.breaking && <InlineAlert tone="warning" message={bi(r.breaking)} locale={lang} />}
          {(r.state === 'scheduled' || r.state === 'early') && (
            <Switch label={t('Get it early in the test environment', 'الحصول عليه مبكرًا في بيئة الاختبار')} checked={r.earlyOptIn} disabled={!admin}
              onCheckedChange={async (v) => { await api.setEarlyAccess(r.id, v); invalidate(); toast.show({ tone: 'success', message: v ? t('Early access on for test.', 'فُعّل الوصول المبكر للاختبار.') : t('Early access off.', 'أُوقف الوصول المبكر.') }); }} />
          )}
        </Block>
      ))}
      {rolling && (
        <Dialog open onOpenChange={(o) => { if (!o) setRolling(null); }} locale={lang} tone="danger"
          title={t(`Roll back ${rolling.version}?`, `التراجع عن ${rolling.version}؟`)}
          description={t('Your organisation returns to the previous platform version. Settings and data stay.', 'تعود منظمتك إلى إصدار المنصة السابق، وتبقى الإعدادات والبيانات.')}
          confirmLabel={t('Roll back', 'التراجع')}
          onConfirm={async () => { await api.rollbackPlatform(rolling.id); invalidate(); toast.show({ tone: 'success', message: t('Rolled back.', 'تم التراجع.') }); }} />
      )}
    </div>
  );
}

/** A10.1 to A10.6, P10.3 (D38 stand-in): one agent release. */
export function ReleaseDetailPage() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const q = useApi(['settings', 'release', id], () => api.getRelease(id));
  const name = q.data ? `${bi(agent(q.data.agentId)?.name ?? { en: '', ar: '' })} ${q.data.to}` : t('Release', 'الإصدار');
  return (
    <Shell title={name} breadcrumbs={[{ label: t('Releases', 'الإصدارات'), href: '/admin/releases' }, { label: name }]}>
      <div className="flex flex-col gap-s6 pb-s7" onClickCapture={useRouterLinks()}>
        <Async q={q} what={{ en: 'release', ar: 'الإصدار' }}>{(r) => <Release r={r} />}</Async>
      </div>
    </Shell>
  );
}

function Release({ r }: { r: AgentRelease }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const L = useLocalize();
  const nav = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidate();
  const status = useReleaseStatus();
  const { user, has } = useSession();
  const [approving, setApproving] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [target, setTarget] = useState<'everyone' | 'group'>('group');
  const [group, setGroup] = useState(GROUPS[0]?.id ?? '');
  const [runs, setRuns] = useState<'finish' | 'stop'>('finish');
  const a = agent(r.agentId);
  const s = status(r);
  const admin = has('admin');
  const own = user?.id === r.requestedById || user?.id === a?.builderId;
  const blocked = !!r.missingInProduction?.length;
  const canApprove = admin && !own && !blocked && (r.state === 'waiting' || r.state === 'approval_cancelled');
  const nm = (id?: string) => bi(person(id)?.name ?? { en: '', ar: '' });
  const act = async (fn: () => Promise<unknown>, message: string) => {
    try { await fn(); invalidate(); toast.show({ tone: 'success', message }); }
    catch { toast.show({ tone: 'danger', message: t('Could not do that. Nothing changed.', 'تعذّر ذلك ولم يتغير شيء.') }); }
  };

  const primary = canApprove ? <Button variant="primary" onClick={() => setApproving(true)}>{t('Approve release', 'اعتماد الإصدار')}</Button>
    : r.state === 'staged' && admin ? <Button variant="primary" onClick={() => act(() => api.releaseToEveryone(r.id), t('Live for everyone.', 'يعمل للجميع.'))}>{t('Release to everyone', 'الإصدار للجميع')}</Button>
      : undefined;

  return (
    <>
      <PageHeader
        title={`${bi(a?.name ?? { en: '', ar: '' })} ${r.to}`}
        leading={<Avatar kind="agent" agentId={r.agentId} name={bi(a?.name ?? { en: '', ar: '' })} size="lg" decorative />}
        description={<StatusText tone={s.tone}>{s.text}</StatusText>}
        actions={primary}
        facts={[
          { label: t('Tests passed', 'الاختبارات الناجحة'), value: `${r.tests.passed} / ${r.tests.passed + r.tests.failed + r.tests.skipped}`, numeric: true },
          { label: t('Requested by', 'طلبه'), value: nm(r.requestedById) },
          { label: t('Runs in progress', 'تشغيلات جارية'), value: String(r.runsInProgress), numeric: true },
          { label: t('Cost, last 7 days', 'التكلفة، آخر 7 أيام'), value: <Money amount={r.cost7d} locale={lang} /> },
        ]}
      />

      {blocked && (
        <InlineAlert tone="danger" locale={lang}
          message={t(`Can't go to production. The production scope lacks what this agent used in test: ${r.missingInProduction!.map((m) => m.en).join('; ')}.`, `لا يمكن نقله إلى الإنتاج، إذ تفتقد صلاحية الإنتاج ما استخدمه الوكيل في الاختبار: ${r.missingInProduction!.map((m) => m.ar).join('؛ ')}.`)}
          action={{ label: t('Open scopes', 'فتح الصلاحيات'), href: '/access/scopes' }} />
      )}
      {r.state === 'approval_cancelled' && (
        <InlineAlert tone="warning" locale={lang}
          message={t(`${nm(r.approvedById)}'s approval was cancelled because the release changed after it was approved. Review it again.`, `أُلغي اعتماد ${nm(r.approvedById)} لأن الإصدار تغيّر بعد اعتماده. راجعه مجددًا.`)} />
      )}
      {own && admin && (r.state === 'waiting' || r.state === 'approval_cancelled') && (
        <InlineAlert tone="neutral" locale={lang} message={t('You built or requested this release, so another admin approves it.', 'أنت من بنى هذا الإصدار أو طلبه، لذا يعتمده مسؤول آخر.')} />
      )}
      {r.remindedAt && r.state === 'waiting' && (
        <p className="m-0 text-body-sm text-fg-secondary">
          {t('Waiting more than a day. Approvers reminded ', 'ينتظر أكثر من يوم. ذُكّر المعتمدون ')}<RelativeTime date={r.remindedAt} locale={lang} />{t(`, and ${nm(r.requestedById)} was told.`, `، وأُبلغ ${nm(r.requestedById)}.`)}
        </p>
      )}

      <Block first title={t('What changed', 'ما تغيّر')}>
        <DiffView before={L.values(r.changes.before)} after={L.values(r.changes.after)} fields={L.fields(r.changes.fields)} layout="split" locale={lang} />
      </Block>

      <Block title={t('Tests', 'الاختبارات')} action={<Link standalone href={`/build/agents/${r.agentId}`}>{t('Open eval run', 'فتح تشغيل التقييم')}</Link>}>
        <FactsRow emptyText={t('Not set', 'غير محدد')} facts={[
          { label: t('Passed', 'نجح'), value: String(r.tests.passed), numeric: true },
          { label: t('Failed', 'فشل'), value: String(r.tests.failed), numeric: true },
          { label: t('Pass rate', 'نسبة النجاح'), value: `${r.passRate}%`, numeric: true },
        ]} />
      </Block>

      {(r.state === 'waiting' || r.state === 'approval_cancelled') && admin && !own && (
        <div><TextButton tone="muted" onClick={() => act(() => api.declineRelease(r.id), t('Release declined.', 'رُفض الإصدار.'))}>{t('Decline release', 'رفض الإصدار')}</TextButton></div>
      )}
      {(r.state === 'live' || r.state === 'staged') && admin && (
        <div><TextButton onClick={() => setRolling(true)}>{t(`Roll back to ${r.from}`, `الرجوع إلى ${r.from}`)}</TextButton></div>
      )}

      {approving && (
        <Dialog open onOpenChange={(o) => { if (!o) setApproving(false); }} locale={lang} title={t(`Approve ${bi(a?.name ?? { en: '', ar: '' })} ${r.to}?`, `اعتماد ${bi(a?.name ?? { en: '', ar: '' })} ${r.to}؟`)}
          confirmLabel={t('Approve release', 'اعتماد الإصدار')}
          onConfirm={() => act(() => api.approveRelease(r.id, user!.id, target === 'group' ? group : undefined), target === 'group' ? t('Live for one group.', 'يعمل لمجموعة واحدة.') : t('Live for everyone.', 'يعمل للجميع.'))}>
          <div className="flex flex-col gap-s4">
            <Field label={t('Release to', 'الإصدار إلى')} as="group" locale={lang}>
              <Radio value={target} onValueChange={(v) => setTarget(v as 'everyone' | 'group')}
                options={[{ value: 'group', label: t('One group first', 'مجموعة واحدة أولًا') }, { value: 'everyone', label: t('Everyone', 'الجميع') }]} />
            </Field>
            {target === 'group' && (
              <Field label={t('Group', 'المجموعة')} locale={lang}>
                <Select width="full" value={group} onChange={(e) => setGroup(e.target.value)}>
                  {GROUPS.map((g) => <option key={g.id} value={g.id}>{bi(g.name)}</option>)}
                </Select>
              </Field>
            )}
          </div>
        </Dialog>
      )}

      {rolling && (
        <Dialog open onOpenChange={(o) => { if (!o) setRolling(false); }} locale={lang}
          title={t(`Roll back to ${r.from}?`, `الرجوع إلى ${r.from}؟`)}
          description={r.rollbackBlockers?.length ? undefined : t(`${r.from} was approved before and still fits current scopes and policies, so no new approval is needed.`, `اعتُمد ${r.from} سابقًا وما زال يوافق الصلاحيات والسياسات الحالية، فلا يحتاج إلى اعتماد جديد.`)}
          confirmLabel={r.rollbackBlockers?.length ? undefined : t('Roll back', 'الرجوع')}
          footer={r.rollbackBlockers?.length ? <Button variant="secondary" onClick={() => setRolling(false)}>{t('Close', 'إغلاق')}</Button> : undefined}
          onConfirm={() => act(() => api.rollbackRelease(r.id, runs), t(`Back on ${r.from}.`, `عاد إلى ${r.from}.`)).then(() => nav('/admin/releases'))}>
          {r.rollbackBlockers?.length ? (
            <div className="flex flex-col gap-s3">
              <InlineAlert tone="warning" locale={lang} message={t(`${r.from} no longer fits current scopes and policies:`, `لم يعد ${r.from} يوافق الصلاحيات والسياسات الحالية:`)} />
              <ul className={LIST}>{r.rollbackBlockers.map((b, i) => <li key={i} className="py-s2 text-body text-fg-primary">{bi(b)}</li>)}</ul>
              <p className="m-0 text-body-sm text-fg-secondary">{t('Fix the release forward instead, or change the scope first.', 'أصلح الإصدار بإصدار جديد، أو غيّر الصلاحية أولًا.')}</p>
            </div>
          ) : r.runsInProgress > 0 ? (
            <Field label={t(`${r.runsInProgress} runs in progress on ${r.to}`, `${r.runsInProgress} تشغيلات جارية على ${r.to}`)} as="group" locale={lang}>
              <Radio value={runs} onValueChange={(v) => setRuns(v as 'finish' | 'stop')}
                options={[{ value: 'finish', label: t(`Let them finish on ${r.to}`, `تركها تكتمل على ${r.to}`) }, { value: 'stop', label: t('Stop them now', 'إيقافها الآن') }]} />
            </Field>
          ) : null}
        </Dialog>
      )}
    </>
  );
}
