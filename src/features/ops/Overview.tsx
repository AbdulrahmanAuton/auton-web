import type { ReactNode } from 'react';
import { InlineAlert, LedgerTimeline, Link, ListRow, Money, PageHeader, ProgressMeter, RelativeTime, StatusText, type StatusTone } from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { AGENTS } from '../../api/fixtures/agents';
import { getOverview } from './api';
import { ago } from './fixtures';
import { Section, Tone, minutesSince, useDuration, useNames, useWords } from './ui';
import { useLedgerEntry } from './Audit';

type Item = { id: string; title: string; meta: ReactNode[]; tone: StatusTone; status: string; href: string };

export function OverviewPage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const dur = useDuration();
  const { org } = useSession();
  const toEntry = useLedgerEntry();
  const q = useApi(['ops', 'overview'], getOverview);

  return (
    <Shell title={t('Overview', 'نظرة عامة')}>
      <Async q={q} what={{ en: 'the overview', ar: 'النظرة العامة' }}>
        {(d) => {
          const attention: Item[] = [];
          d.signals.filter((s) => s.severity === 'high' && !s.incidentId && !s.reviewed).forEach((s) => attention.push({
            id: s.id, title: t(`${w.signal[s.type]} on ${n.agent(s.agentId)}`, `${w.signal[s.type]} على ${n.agent(s.agentId)}`), tone: 'danger', status: t('Not opened', 'لم يُفتح'), href: '/admin/incidents',
            meta: [bi(s.reason), t(`Alerting ${n.person(s.escalateTo)} next`, `يُنبَّه ${n.person(s.escalateTo)} تاليًا`), <RelativeTime key="e" date={s.escalateAt} locale={lang} tone="inherit" tense="future" />],
          }));
          d.connections.filter((c) => c.perm.status === 'failing').forEach((c) => attention.push({
            id: c.id, title: t(`${c.name} permission sync failing`, `مزامنة صلاحيات ${c.name} متعثرة`), tone: 'danger', status: t('Failing', 'متعثرة'), href: `/admin/connections/${c.id}`,
            meta: [t(`Documents stop being used in ${dur(Math.max(0, c.holdAfterMin - minutesSince(c.perm.failingSince)))}`, `يتوقف استخدام المستندات خلال ${dur(Math.max(0, c.holdAfterMin - minutesSince(c.perm.failingSince)))}`)],
          }));
          d.budgets.filter((b) => b.pausedRuns > 0).forEach((b) => attention.push({
            id: b.id, title: t(`${n.agent(b.refId)} stopped at its budget`, `توقف ${n.agent(b.refId)} عند ميزانيته`), tone: 'danger', status: t('Stopped at limit', 'توقف عند الحد'), href: '/admin/spend',
            meta: [t(`${b.pausedRuns} runs paused`, `${b.pausedRuns} عمليات معلّقة`)],
          }));
          d.connections.filter((c) => { const days = (+new Date(c.credential.expiresAt) - Date.now()) / 864e5; return days >= 0 && days <= 14; }).forEach((c) => attention.push({
            id: `cred_${c.id}`, title: t(`${c.name} credential expires soon`, `بيانات اعتماد ${c.name} تنتهي قريبًا`), tone: 'warning', status: t('Expires', 'تنتهي'), href: `/admin/connections/${c.id}`,
            meta: [<RelativeTime key="x" date={c.credential.expiresAt} locale={lang} tone="inherit" tense="future" />, c.agentIds.length === 1 ? t('1 agent depends on it', 'يعتمد عليها وكيل واحد') : t(`${c.agentIds.length} agents depend on it`, `يعتمد عليها ${c.agentIds.length} وكلاء`)],
          }));
          d.changes.filter((c) => c.tests.total && c.tests.failed / c.tests.total > 0.1).forEach((c) => attention.push({
            id: c.id, title: bi(c.change), tone: 'warning', status: t(`${c.tests.failed} tests failed`, `فشل ${c.tests.failed} اختبارًا`), href: '/admin/tools/models',
            meta: [<span key="d">{t('Applies', 'يُطبق')} <RelativeTime date={c.at} locale={lang} tone="inherit" tense="future" /></span>],
          }));
          d.libraries.filter((l) => !l.ownerId).forEach((l) => attention.push({
            id: l.id, title: t(`${bi(l.name)} has no owner`, `مكتبة ${bi(l.name)} بلا مالك`), tone: 'warning', status: t('No owner', 'بلا مالك'), href: `/admin/knowledge/${l.id}`, meta: [t('Nobody is alerted when it falls behind', 'لا يُنبَّه أحد حين تتأخر')],
          }));
          const waiting = [
            { id: 'w1', title: t('Publish Vendor onboarding 0.4 to Finance', 'نشر تسجيل الموردين 0.4 لفريق المالية'), who: 'p_yousef', since: ago(20), href: '/admin/agents/a_vendor', kind: t('Release', 'إصدار') },
            { id: 'w2', title: t('Lama Aldosari asks for SharePoint Finance site', 'تطلب لمى الدوسري موقع المالية في SharePoint'), who: 'p_lama', since: ago(5), href: '/access/requests', kind: t('Scope request', 'طلب نطاق') },
            { id: 'w3', title: t('Approve tool zatca.einvoice.validate', 'اعتماد أداة zatca.einvoice.validate'), who: 'p_hind', since: ago(28), href: '/admin/tools', kind: t('Tool', 'أداة') },
            { id: 'w4', title: t('One-time increase for Invoice matcher', 'زيادة لمرة واحدة لمطابق الفواتير'), who: 'p_sara', since: ago(5.5), href: '/admin/spend', kind: t('Budget', 'ميزانية') },
          ];
          const open = d.incidents.filter((i) => i.state !== 'closed');
          const teams = d.budgets.filter((b) => b.scope === 'team');
          const live = AGENTS.filter((a) => a.status === 'published').length;
          return (
            <div className="flex flex-col gap-s7">
              <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={bi(org.name)}
                facts={[
                  { label: t('Agents live', 'الوكلاء العاملون'), value: t(`${live} of ${AGENTS.length}`, `${live} من ${AGENTS.length}`), numeric: true },
                  { label: t('Agents stopped', 'وكلاء متوقفون'), value: d.stopped.length, numeric: true },
                  { label: t('Spend this month', 'الإنفاق هذا الشهر'), value: <span className="tabular-nums"><Money amount={teams.reduce((s, b) => s + b.spent, 0)} locale={lang} /> <span className="text-fg-tertiary">{t('of', 'من')} <Money amount={teams.reduce((s, b) => s + b.amount, 0)} locale={lang} /></span></span> },
                  { label: t('Ledger', 'السجل'), value: d.integrity.ok ? <StatusText tone="success" detail={<RelativeTime date={d.integrity.checkedAt} locale={lang} tone="inherit" />}>{t('No breaks', 'لا خلل')}</StatusText> : <StatusText tone="danger">{t('Break found', 'وُجد خلل')}</StatusText> },
                ]} />
              {d.orgStop.active && <InlineAlert tone="danger" locale={lang} live="assertive" message={t('All agents are stopped.', 'كل الوكلاء متوقفون.')} action={{ label: t('Open incidents', 'فتح الحوادث'), href: '/admin/incidents' }} />}

              <div className="grid gap-x-s7 gap-y-s7 min-[1100px]:grid-cols-3">
                <div className="flex min-w-0 flex-col gap-s7 min-[1100px]:col-span-2">
                  <Section first title={t('Needs attention now', 'يحتاج انتباهك الآن')} id="now" count={attention.length}>
                    {attention.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('Nothing needs you right now.', 'لا شيء يحتاجك الآن.')}</p> : (
                      <ul className="m-0 flex list-none flex-col p-0">
                        {attention.map((a) => <ListRow key={a.id} locale={lang} href={a.href} title={a.title} meta={a.meta} trailing={<StatusText tone={a.tone}>{a.status}</StatusText>} />)}
                      </ul>
                    )}
                  </Section>
                  <Section title={t('Waiting on admins', 'بانتظار المسؤولين')} id="waiting" count={waiting.length}>
                    <ul className="m-0 flex list-none flex-col p-0">
                      {waiting.map((x) => <ListRow key={x.id} locale={lang} href={x.href} title={x.title} meta={[x.kind, n.person(x.who)]}
                        trailing={<span className="text-caption text-fg-tertiary">{t('Waiting', 'منتظر')} <RelativeTime date={x.since} locale={lang} tone="inherit" /></span>} />)}
                    </ul>
                  </Section>
                  <Section title={t('Recent changes', 'آخر التغييرات')} id="changes" actions={<Link href="/audit">{t('Ledger', 'السجل')}</Link>}>
                    <LedgerTimeline locale={lang} heading={false} density="compact" entries={d.ledger.map(toEntry)} scope="workspace" />
                  </Section>
                </div>
                <div className="flex min-w-0 flex-col gap-s7">
                  <Section first title={t('Incidents', 'الحوادث')} id="inc" count={open.length} actions={<Link href="/admin/incidents/list">{t('All', 'الكل')}</Link>}>
                    {open.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('No open incidents.', 'لا حوادث مفتوحة.')}</p> : (
                      <ul className="m-0 flex list-none flex-col p-0">
                        {open.map((i) => <ListRow key={i.id} locale={lang} href={`/admin/incidents/${i.id}`} title={bi(i.title)} meta={[<RelativeTime key="o" date={i.openedAt} locale={lang} tone="inherit" />, n.person(i.ownerId)]}
                          trailing={<Tone v={i.state === 'open' ? [t('Open', 'مفتوحة'), 'danger'] : [t('Monitoring', 'قيد المتابعة'), 'warning']} />} />)}
                      </ul>
                    )}
                  </Section>
                  <Section title={t('Connections', 'الاتصالات')} id="conn" actions={<Link href="/admin/connections">{t('All', 'الكل')}</Link>}>
                    <ul className="m-0 flex list-none flex-col p-0">
                      {[...d.connections].sort((a, b) => ['failing', 'disconnected', 'degraded', 'behind', 'healthy'].indexOf(a.health) - ['failing', 'disconnected', 'degraded', 'behind', 'healthy'].indexOf(b.health)).slice(0, 6).map((c) => (
                        <ListRow key={c.id} locale={lang} href={`/admin/connections/${c.id}`} title={<bdi dir="ltr">{c.name}</bdi>} meta={[<RelativeTime key="s" date={c.lastSync} locale={lang} tone="inherit" />]} trailing={<Tone v={w.health[c.health]} />} />
                      ))}
                    </ul>
                  </Section>
                  <Section title={t('Spend against budget', 'الإنفاق مقابل الميزانية')} id="spend" actions={<Link href="/admin/spend">{t('Spend', 'الإنفاق')}</Link>}>
                    <div className="flex flex-col gap-s5">
                      {teams.map((b) => { const st = b.spent >= b.amount ? 'danger' : b.spent >= b.amount * b.alertPct / 100 ? 'warning' : 'success'; return (
                        <ProgressMeter key={b.id} measure="money" locale={lang} label={n.team(b.refId)} total={b.amount} thresholds={{ alert: b.amount * b.alertPct / 100, limit: b.amount }}
                          parts={[{ key: 's', label: t('Spent', 'المُنفق'), count: b.spent, tone: st }]} />); })}
                    </div>
                  </Section>
                </div>
              </div>
            </div>
          );
        }}
      </Async>
    </Shell>
  );
}
