import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Briefcase } from 'lucide-react';
import {
  Button, DataTable, Dialog, InlineAlert, Link, ListRow, PageHeader, ProgressBar, ProgressMeter, RelativeTime, Stat, StatusText, Stepper,
  TextButton, type DataTableColumn, type StepperStep,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import { getOverview, listEngagements, missingPeople, orgName } from './api';
import { STAGES, type Engagement, type Grant } from './types';
import { AgentName, FdeShell, GrantNote, Section, Tone, useDuration, useWords } from './ui';

const DAY = 24 * 3600e3;
type Row = Engagement & { grant?: Grant; issues: { id: string; name: string; alert: Bi; tone: 'warning' | 'danger' }[] };

function AccessText({ g }: { g?: Grant }) {
  const t = useT();
  const lang = useLang();
  if (!g) return <StatusText tone="muted">{t('No request', 'لا طلب')}</StatusText>;
  if (g.status === 'pending') return <StatusText tone="neutral">{t('Waiting for approval', 'بانتظار الموافقة')}</StatusText>;
  if (g.status !== 'granted') return <StatusText tone="danger">{t('Ended', 'انتهى')}</StatusText>;
  const soon = +new Date(g.endsAt!) - Date.now() < 3 * DAY;
  return <StatusText tone={soon ? 'warning' : 'success'} detail={<RelativeTime date={g.endsAt} locale={lang} tone="inherit" mode="absolute" />}>{t('Ends', 'ينتهي')}</StatusText>;
}

/** /fde: every customer engagement, its stage and access, alerts from what the FDE set up (F4.5). Switching customer always confirms (F1.3). */
export function EngagementsPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const w = useWords();
  const { org, switchOrg } = useSession();
  const q = useApi(['fde', 'engagements'], listEngagements);
  const [switchTo, setSwitchTo] = useState<Row>();

  const open = (r: Row) => (r.orgId === org.id ? nav('/fde/overview') : setSwitchTo(r));
  const cols: DataTableColumn<Row>[] = [
    { id: 'org', header: t('Customer', 'العميل'), list: 'title', width: 200, sortValue: (r) => bi(orgName(r.orgId)),
      cell: (r) => <span className="flex min-w-0 flex-col"><TextButton onClick={() => open(r)} className="self-start"><bdi>{bi(orgName(r.orgId))}</bdi></TextButton>{r.orgId === org.id && <span className="text-caption text-fg-tertiary">{t('Working here now', 'تعمل هنا الآن')}</span>}</span> },
    { id: 'stage', header: t('Stage', 'المرحلة'), list: 'meta', width: 160, sortValue: (r) => STAGES.indexOf(r.stage), cell: (r) => <span>{w.stage[r.stage]} · {w.level(r.level)}</span> },
    { id: 'next', header: t('Next', 'التالي'), list: 'meta', width: 270, cell: (r) => bi(r.next) },
    { id: 'access', header: t('Access', 'الوصول'), list: 'trailing', width: 220, sortValue: (r) => r.grant?.endsAt ?? '', cell: (r) => <AccessText g={r.grant} /> },
    { id: 'golive', header: t('Go-live', 'التشغيل الفعلي'), list: 'none', width: 130, priority: 'low', sortValue: (r) => r.goLive ?? '', cell: (r) => (r.goLive ? <RelativeTime date={r.goLive} locale={lang} tone="inherit" mode="absolute" /> : <span className="text-fg-tertiary">{t('Not set', 'غير محدد')}</span>) },
    { id: 'hours', header: t('Hours, week', 'الساعات، أسبوع'), list: 'none', width: 90, align: 'end', priority: 'low', sortValue: (r) => r.hoursWeek, cell: (r) => <span className="tabular-nums">{r.hoursWeek}</span> },
  ];

  return (
    <FdeShell title={t('Engagements', 'مشاريع التطبيق')} gate={false}>
      <Async q={q} what={{ en: 'engagements', ar: 'مشاريع التطبيق' }} isEmpty={(d) => d.length === 0}
        empty={{ kind: 'first-use', icon: Briefcase, title: t('No customer access yet', 'لا وصول إلى أي عميل بعد'), description: t('Request access from a customer admin.', 'اطلب الوصول من مسؤول العميل.'), action: { label: t('Request access', 'طلب وصول'), href: '/fde/access' } }}>
        {(rows) => {
          const active = rows.filter((r) => r.grant?.status === 'granted');
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Engagements', 'مشاريع التطبيق')}
                facts={[
                  { label: t('Active', 'النشطة'), value: active.length, numeric: true },
                  { label: t('Alerts', 'التنبيهات'), value: rows.reduce((n, r) => n + r.issues.length, 0), numeric: true },
                  { label: t('Hours this week', 'الساعات هذا الأسبوع'), value: rows.reduce((n, r) => n + r.hoursWeek, 0), numeric: true },
                ]}
                actions={<Button variant="primary" onClick={() => nav('/fde/overview')}>{t(`Continue in ${bi(org.name)}`, `المتابعة في ${bi(org.name)}`)}</Button>} />
              {rows.some((r) => r.issues.length > 0) && (
                <div className="flex flex-col gap-s3">
                  {rows.flatMap((r) => r.issues.map((i) => (
                    <InlineAlert key={i.id} tone={i.tone} locale={lang} action={r.orgId === org.id ? { label: t('Open', 'فتح'), href: `/fde/connect/${i.id}` } : undefined}
                      message={<><bdi>{bi(orgName(r.orgId))}</bdi>, <bdi dir="ltr">{i.name}</bdi>: {bi(i.alert)}</>} />
                  )))}
                </div>
              )}
              <DataTable label={t('Engagements', 'مشاريع التطبيق')} locale={lang} columns={cols} rows={rows} getRowId={(r) => r.orgId} rowLabel={(r) => bi(orgName(r.orgId))} paging="none"
                rowActions={(r) => [
                  r.orgId === org.id ? { label: t('Open overview', 'فتح النظرة العامة'), onSelect: () => nav('/fde/overview') } : { label: t('Switch to this customer', 'التبديل إلى هذا العميل'), onSelect: () => setSwitchTo(r), disabled: r.grant?.status !== 'granted', reason: t('Access not granted yet.', 'لم يُمنح الوصول بعد.') },
                  { label: t('Customer access', 'الوصول إلى العملاء'), href: '/fde/access' },
                ]} />
              {switchTo && (
                <Dialog open onOpenChange={(o) => !o && setSwitchTo(undefined)} size="sm" locale={lang}
                  title={t(`Switch to ${bi(orgName(switchTo.orgId))}?`, `التبديل إلى ${bi(orgName(switchTo.orgId))}؟`)}
                  description={switchTo.grant?.status === 'granted'
                    ? t(`You leave ${bi(org.name)}. Your drafts there are kept. Actions in ${bi(orgName(switchTo.orgId))} are recorded under its grant.`, `ستغادر ${bi(org.name)} مع حفظ مسوداتك هناك، وتُسجَّل إجراءاتك في ${bi(orgName(switchTo.orgId))} ضمن وصولها.`)
                    : t('Access is not granted yet. You will see its request status only.', 'لم يُمنح الوصول بعد، وسترى حالة الطلب فقط.')}
                  confirmLabel={t('Switch customer', 'تبديل العميل')}
                  onConfirm={() => { switchOrg(switchTo.orgId); setSwitchTo(undefined); nav('/fde/overview'); }} />
              )}
            </div>
          );
        }}
      </Async>
    </FdeShell>
  );
}

const PATHS: Record<string, string> = { discover: '/fde/discover', connect: '/fde/connect', build: '/fde/build', evaluate: '/fde/evals', dry_run: '/fde/dry-runs', release: '/fde/releases', handover: '/fde/handover' };

/** /fde/overview: one customer at a glance (pattern fde-engagement, engagement overview). */
export function OverviewPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const w = useWords();
  const dur = useDuration();
  const { org } = useSession();
  const q = useApi(['fde', 'overview', org.id], () => getOverview(org.id));

  return (
    <FdeShell title={t('Overview', 'نظرة عامة')} breadcrumbs={[{ label: t('Engagements', 'مشاريع التطبيق'), href: '/fde' }, { label: bi(org.name) }]}>
      <Async q={q} what={{ en: 'this engagement', ar: 'مشروع التطبيق' }}>
        {(d) => {
          const e = d.engagement;
          const daysLeft = d.grant?.endsAt ? (+new Date(d.grant.endsAt) - Date.now()) / DAY : 99;
          const lvl = d.ladder.find((l) => l.level === e.level)!;
          const done = lvl.items.filter((i) => i.done).length;
          const stageIdx = STAGES.indexOf(e.stage);
          const steps: StepperStep[] = STAGES.map((s, i) => ({ id: s, title: w.stage[s], state: i < stageIdx ? 'done' : i === stageIdx ? 'current' : 'upcoming', href: PATHS[s] }));
          const mine = d.openItems.filter((o) => o.status === 'open');
          const owned = d.agents.filter((a) => a.ownerId === 'p_fde_ali');
          const evalRun = d.evals[0]?.runs[0];
          const unreviewed = d.dryRuns.flatMap((r) => r.packets).filter((p) => p.status === 'unreviewed').length;
          const pending = d.releases.find((r) => r.status === 'pending');
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={<bdi>{bi(org.name)}</bdi>}
                facts={[
                  { label: t('Access', 'الوصول'), value: <StatusText tone={daysLeft < 3 ? 'warning' : 'success'}>{t('Granted · ends', 'ممنوح · ينتهي')} <RelativeTime date={d.grant?.endsAt} locale={lang} tone="inherit" mode="absolute" /></StatusText> },
                  { label: t('Stage', 'المرحلة'), value: w.stage[e.stage] },
                  { label: t('Handover', 'التسليم'), value: w.level(e.level) },
                  { label: t('Go-live target', 'موعد التشغيل الفعلي'), value: <RelativeTime date={e.goLive} locale={lang} tone="inherit" mode="absolute" /> },
                  { label: t('Actions recorded', 'الإجراءات المسجلة'), value: <Link tone="meta" href={`/audit?actor=p_fde_ali&org=${org.id}`}>{d.grant?.actions ?? 0}</Link>, numeric: true },
                ]}
                actions={daysLeft < 7
                  ? <Button variant="primary" onClick={() => nav('/fde/access')}>{t('Request extension', 'طلب تمديد')}</Button>
                  : <Button variant="primary" onClick={() => nav('/fde/handover')}>{t('Continue handover', 'متابعة التسليم')}</Button>} />
              <GrantNote />

              <Section first id="stage" title={t('Stage', 'المرحلة')}>
                <Stepper steps={steps} orientation="horizontal" navigation="free" label={t('Engagement stages', 'مراحل مشروع التطبيق')} locale={lang} />
              </Section>

              <Section id="ladder" title={t(`Handover, ${w.level(e.level)} ${bi(lvl.name)}`, `التسليم، ${w.level(e.level)} ${bi(lvl.name)}`)} actions={<Link href="/fde/handover">{t('Open handover', 'فتح التسليم')}</Link>}>
                <ProgressBar value={done} max={lvl.items.length} label={t('Checklist done', 'المنجز من القائمة')} showCount locale={lang} className="max-w-[30rem]" />
                <p className="m-0 text-body-sm text-fg-secondary">{bi(lvl.gate)}</p>
              </Section>

              <Section id="open" title={t('Still with you', 'ما زال لديك')} count={mine.length} actions={<Link href="/fde/handover#open">{t('Hand over or close', 'تسليم أو إغلاق')}</Link>}>
                {owned.length > 0 && <InlineAlert tone="warning" locale={lang} message={t(`You still own ${owned.length === 1 ? '1 agent' : `${owned.length} agents`}. Transfer before access ends.`, `ما زلت تملك ${owned.length === 1 ? 'وكيلًا واحدًا' : `${owned.length} وكلاء`}. انقل الملكية قبل انتهاء الوصول.`)} action={{ label: t('Transfer', 'نقل'), href: '/fde/handover#owners' }} />}
                <ul className="m-0 flex list-none flex-col p-0">
                  {mine.slice(0, 4).map((o) => <ListRow key={o.id} locale={lang} title={bi(o.title)} meta={[{ draft: t('Draft', 'مسودة'), change: t('Change request', 'طلب تغيير'), scope: t('Scope request', 'طلب نطاق'), schedule: t('Schedule', 'جدول'), agent: t('Agent you own', 'وكيل تملكه') }[o.kind]]} trailing={<RelativeTime date={o.at} locale={lang} />} />)}
                </ul>
              </Section>

              <Section id="data" title={t('Connectors', 'الموصّلات')} count={d.connectors.length} actions={<Link href="/fde/connect">{t('All connectors', 'كل الموصّلات')}</Link>}>
                <ul className="m-0 flex list-none flex-col p-0">
                  {d.connectors.map((c) => (
                    <ListRow key={c.id} locale={lang} href={`/fde/connect/${c.id}`} title={<bdi dir="ltr">{c.name}</bdi>}
                      meta={[t(`IT owner ${bi(c.itOwner)}`, `مسؤول التقنية ${bi(c.itOwner)}`), ...(c.lastSync ? [<RelativeTime key="s" date={c.lastSync} locale={lang} tone="inherit" />] : [])]}
                      trailing={c.firstSync
                        ? <ProgressMeter size="sm" className="w-[14rem]" label={t('First sync', 'المزامنة الأولى')} total={c.firstSync.total} locale={lang}
                            parts={[{ key: 'd', label: t('Synced', 'متزامن'), count: c.firstSync.done, tone: 'success' }, { key: 'f', label: t('Failed', 'فشل'), count: c.firstSync.failed, tone: 'danger' }]} />
                        : <Tone v={w.health[c.health]} />} />
                  ))}
                </ul>
                {d.connectors.find((c) => c.firstSync) && <p className="m-0 text-caption text-fg-tertiary">{t(`SharePoint: about ${dur(d.connectors.find((c) => c.firstSync)!.firstSync!.etaMin)} left`, `SharePoint: بقي نحو ${dur(d.connectors.find((c) => c.firstSync)!.firstSync!.etaMin)}`)}</p>}
              </Section>

              <Section id="quality" title={t('Evals and dry runs', 'التقييم والتشغيل التجريبي')}>
                <div className="grid grid-cols-1 gap-s5 min-[720px]:grid-cols-3">
                  <Stat label={t('Eval pass rate', 'نسبة النجاح في التقييم')} value={evalRun ? (evalRun.passed / evalRun.total) * 100 : null} format="percent" href="/fde/evals/ev_invoice" locale={lang}
                    note={d.evals[0]?.staleBecause ? t('Out of date: agent changed', 'قديمة: تغيّر الوكيل') : undefined} />
                  <Stat label={t('Dry-run packets unreviewed', 'حزم التشغيل التجريبي غير المراجعة')} value={unreviewed} href="/fde/dry-runs/dr_invoice_3" locale={lang} />
                  <Stat label={t('Agents missing people', 'وكلاء ينقصهم أشخاص')} value={d.agents.filter((a) => missingPeople(a).length).length} href="/fde/build" locale={lang} />
                </div>
              </Section>

              {pending && (
                <Section id="release" title={t('Release waiting', 'إصدار بالانتظار')}>
                  <ul className="m-0 flex list-none flex-col p-0">
                    <ListRow locale={lang} href={`/fde/releases/${pending.id}`} title={<AgentName id={pending.agentId} />} meta={[t(`Version ${pending.version}`, `الإصدار ${pending.version}`), t(`Approver ${bi(pending.approver)}`, `المعتمِد ${bi(pending.approver)}`)]}
                      trailing={<StatusText tone="neutral" detail={<RelativeTime date={pending.requestedAt} locale={lang} tone="inherit" />}>{t('Waiting for approval', 'بانتظار الاعتماد')}</StatusText>} />
                  </ul>
                </Section>
              )}
            </div>
          );
        }}
      </Async>
    </FdeShell>
  );
}
