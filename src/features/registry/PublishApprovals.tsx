import { useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Avatar, Button, Dialog, EmptyState, FactsRow, Field, IdText, InlineAlert, Link, ListRow, PageHeader, ProgressBar, RelativeTime, Resizable, Sheet, StatusText, Textarea,
  Tooltip, useToast,
  useMediaQuery, WIDE,
} from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { decidePublish, listAgents, listPublish } from './api';
import { Page, useCanAct, useNames, useRefresh, useWords } from './shared';
import type { PublishRequest, RegAgent } from './types';

/** B12.2, A12.3, D21 stand-in: what needs admin approval to publish, list beside detail like the mail inspiration. */
export function PublishApprovalsScreen() {
  const t = useT();
  const q = useApi(['registry-publish'], listPublish);
  const agents = useApi(['registry'], listAgents);
  const both = { ...q, isLoading: q.isLoading || agents.isLoading, error: q.error ?? agents.error, data: q.data && agents.data ? { list: q.data, agents: agents.data } : undefined };
  return (
    <Page title={t('Publish requests', 'طلبات النشر')} breadcrumbs={[{ label: t('Policies', 'السياسات'), href: '/admin/policies' }, { label: t('Publish requests', 'طلبات النشر') }]}>
      <Async q={both} what={{ en: 'publish requests', ar: 'طلبات النشر' }} isEmpty={(d) => d.list.length === 0}
        empty={{ kind: 'cleared', title: t('No publish requests', 'لا طلبات نشر'), description: t('Builders ask here when publishing needs an admin.', 'يطلب البناة هنا حين يحتاج النشر موافقة مسؤول.') }}>
        {(d) => <Body list={d.list} agents={d.agents} />}
      </Async>
    </Page>
  );
}

function Body({ list, agents }: { list: PublishRequest[]; agents: RegAgent[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const wide = useMediaQuery(WIDE);
  const [params, setParams] = useSearchParams();
  const waiting = list.filter((p) => p.status === 'waiting');
  const decided = list.filter((p) => p.status !== 'waiting');
  const selId = params.get('id') ?? (wide ? waiting[0]?.id ?? list[0]?.id : null);
  const sel = list.find((p) => p.id === selId);
  const agentOf = (id: string) => agents.find((a) => a.id === id);
  const choose = (id: string | null) => { const n = new URLSearchParams(params); if (id) n.set('id', id); else n.delete('id'); setParams(n, { replace: true }); };

  const group = (label: string, items: PublishRequest[]) => items.length > 0 && (
    <section key={label} className="flex flex-col">
      <h2 className="px-s3 pb-s2 pt-s4 text-caption text-fg-tertiary">{label}</h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {items.map((p) => {
          const a = agentOf(p.agentId);
          return (
            <ListRow key={p.id} density="compact" selected={p.id === selId} locale={lang} href={`/admin/policies/publish?id=${p.id}`}
              leading={<Avatar kind="agent" size="sm" name={a ? bi(a.name) : p.agentId} agentId={p.agentId} decorative />}
              title={<>{a ? bi(a.name) : p.agentId} <span className="text-fg-tertiary">v{p.version}</span></>}
              meta={[name(p.builderId), <RelativeTime key="t" date={p.requestedAt} locale={lang} tone="inherit" />]}
              trailing={p.status === 'waiting' ? undefined : <StatusText tone={p.status === 'approved' ? 'success' : 'danger'}>{p.status === 'approved' ? t('Approved', 'موافق عليه') : t('Declined', 'مرفوض')}</StatusText>} />
          );
        })}
      </ul>
    </section>
  );
  const listPane = (
    <nav aria-label={t('Publish requests', 'طلبات النشر')} className="flex flex-col">
      {group(t(`Waiting · ${waiting.length}`, `بانتظار القرار · ${waiting.length}`), waiting)}
      {group(t('Decided', 'تم البت'), decided)}
    </nav>
  );

  return (
    <>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Publish requests', 'طلبات النشر')} description={<Link href="/admin/policies?tab=publish">{t('What needs approval', 'ما يحتاج موافقة')}</Link>}
        facts={[{ label: t('Waiting', 'بانتظار القرار'), value: waiting.length, numeric: true }, { label: t('Decided, 30 days', 'تم البت، 30 يومًا'), value: decided.length, numeric: true }]} />
      <div className="mt-s6">
        {wide ? (
          <Resizable defaultSize={340} min={260} max={480} storageKey="registry-publish" handleLabel={t('Resize request list', 'تغيير عرض قائمة الطلبات')} locale={lang} panel={<div className="pe-s4">{listPane}</div>}>
            <div className="min-w-0 ps-s6">{sel ? <Detail p={sel} agent={agentOf(sel.agentId)} /> : <EmptyState kind="none-today" title={t('Pick a request', 'اختر طلبًا')} locale={lang} />}</div>
          </Resizable>
        ) : (
          <>
            {listPane}
            <Sheet open={!!sel} onOpenChange={(o) => { if (!o) choose(null); }} title={sel ? bi(agentOf(sel.agentId)?.name ?? { en: '', ar: '' }) : ''} locale={lang}>
              {sel && <Detail p={sel} agent={agentOf(sel.agentId)} inSheet />}
            </Sheet>
          </>
        )}
      </div>
    </>
  );
}

function Detail({ p, agent, inSheet }: { p: PublishRequest; agent?: RegAgent; inSheet?: boolean }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const w = useWords();
  const toast = useToast();
  const refresh = useRefresh();
  const { canAct, me } = useCanAct();
  const [decline, setDecline] = useState(false);
  const [reason, setReason] = useState('');
  const own = p.builderId === me;
  const belowCheck = p.evalPass < p.evalMin;
  const blocked = own || belowCheck;
  const reach = p.reach === 'org' ? t('Organisation', 'المنظمة') : t('Team', 'الفريق');
  const decide = (d: 'approved' | 'declined') => decidePublish(p.id, d, reason, me).then(async () => {
    await refresh('registry-publish');
    toast.show({ tone: 'success', message: d === 'approved' ? t(`Approved. ${name(p.builderId)} can publish v${p.version}.`, `تمت الموافقة، ويمكن لـ ${name(p.builderId)} نشر v${p.version}.`) : t(`Declined. ${name(p.builderId)} was told why.`, `رُفض، وأُبلغ ${name(p.builderId)} بالسبب.`) });
  });
  return (
    <article className="flex flex-col gap-s5">
      {!inSheet && (
        <header className="flex items-center gap-s3">
          <Avatar kind="agent" size="lg" name={agent ? bi(agent.name) : p.agentId} agentId={p.agentId} decorative />
          <h2 className="text-title-3 font-display"><Link href={`/admin/agents/${p.agentId}`}>{agent ? bi(agent.name) : p.agentId}</Link></h2>
        </header>
      )}
      <FactsRow layout="stack" facts={[
        { label: t('Version', 'الإصدار'), value: <IdText value={`v${p.version}`} copyable={false} /> },
        { label: t('Builder', 'الباني'), value: name(p.builderId) },
        { label: t('Reach', 'النطاق'), value: reach },
        { label: t('Channels', 'القنوات'), value: p.channels.map((c) => (c === 'Email' ? t('Email', 'البريد الإلكتروني') : c)).join(lang === 'ar' ? '، ' : ', ') },
        { label: t('Requested', 'تاريخ الطلب'), value: <RelativeTime date={p.requestedAt} locale={lang} /> },
        { label: t('Change', 'التغيير'), value: <bdi dir="auto">{bi(p.changes)}</bdi> },
      ]} />
      <section className="flex flex-col gap-s2">
        <h3 className="text-heading font-display">{t('Needs an admin because of', 'يحتاج مسؤولًا بسبب')}</h3>
        <ul className="m-0 flex list-none flex-col gap-s1 p-0 text-body-sm">{p.reasons.map((r) => <li key={r}>{w.publish[r]}</li>)}</ul>
      </section>
      <ProgressBar label={t(`Eval pass rate, minimum ${p.evalMin}%`, `نسبة نجاح التقييم، الحد الأدنى ${p.evalMin}%`)} value={p.evalPass} max={100} locale={lang} tone={belowCheck ? 'warning' : undefined} />
      {p.status !== 'waiting' ? (
        <StatusText tone={p.status === 'approved' ? 'success' : 'danger'} detail={p.decidedAt ? <RelativeTime date={p.decidedAt} locale={lang} tone="inherit" /> : undefined}>
          {p.status === 'approved' ? t(`Approved by ${name(p.decidedBy)}`, `وافق عليه ${name(p.decidedBy)}`) : t(`Declined by ${name(p.decidedBy)}`, `رفضه ${name(p.decidedBy)}`)}
        </StatusText>
      ) : canAct && (
        <>
          {own && <InlineAlert tone="neutral" locale={lang} message={t('You built this agent. Another admin approves it.', 'أنت باني هذا الوكيل، فيوافق عليه مسؤول آخر.')} />}
          {!own && belowCheck && <InlineAlert tone="warning" locale={lang} message={t(`Below the ${p.evalMin}% publish check. Decline with what to fix.`, `أقل من حد النشر ${p.evalMin}%، فارفضه مع ما يلزم إصلاحه.`)} />}
          <div className="flex flex-wrap gap-s3">
            {blocked
              ? <Tooltip content={own ? t('Builders cannot approve their own release', 'لا يوافق الباني على إصداره') : t('Below the publish check', 'أقل من حد النشر')}><Button variant="primary" aria-disabled>{t('Approve publish', 'الموافقة على النشر')}</Button></Tooltip>
              : <Button variant="primary" onClick={() => void decide('approved')}>{t('Approve publish', 'الموافقة على النشر')}</Button>}
            {!own && <Button variant="secondary" onClick={() => setDecline(true)} data-open="decline-publish">{t('Decline', 'رفض')}</Button>}
          </div>
        </>
      )}
      <Dialog open={decline} onOpenChange={setDecline} locale={lang} title={t('Decline this publish request?', 'رفض طلب النشر؟')}
        description={t(`${name(p.builderId)} sees your reason.`, `يرى ${name(p.builderId)} السبب.`)} confirmLabel={t('Decline request', 'رفض الطلب')} confirmDisabled={!reason.trim()}
        onConfirm={() => decide('declined')}>
        <Field label={t('Reason', 'السبب')} locale={lang}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} dir="auto" autoGrow /></Field>
      </Dialog>
    </article>
  );
}
