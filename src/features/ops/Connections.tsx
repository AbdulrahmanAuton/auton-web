import { useState } from 'react';
import { useParams } from 'react-router';
import { MoreHorizontal, Plug } from 'lucide-react';
import {
  Button, DataTable, Dialog, EmptyState, FactsRow, Field, FilterBar, IconButton, IdText, InlineAlert, ListRow, Menu, PageHeader,
  RelativeTime, SearchField, Select, StatusText, Textarea, type DataTableColumn,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { agent } from '../../api/fixtures/agents';
import { getConnection, listConnections, reconnect, rotateCredential, setHoldAfter, syncNow } from './api';
import type { Connection } from './types';
import { AgentName, PersonName, Section, Tone, forced, minutesSince, useAct, useDuration, useNames, useWords, agentsAr, agentsEn } from './ui';

/** Days until the credential or consent expires; negative when expired (A5.7). */
const expiresInDays = (c: Connection) => Math.floor((+new Date(c.credential.expiresAt) - Date.now()) / 864e5);

function PermStatus({ c }: { c: Connection }) {
  const t = useT();
  const dur = useDuration();
  if (c.perm.status === 'in_sync') return <StatusText tone="success">{t('In sync', 'متزامنة')}</StatusText>;
  if (c.perm.status === 'stopped') return <StatusText tone="danger">{t('Stopped. Documents not used', 'متوقفة ولا تُستخدم المستندات')}</StatusText>;
  const left = c.holdAfterMin - minutesSince(c.perm.failingSince);
  return <StatusText tone="danger" detail={left > 0 ? t(`Stops use in ${dur(left)}`, `يتوقف الاستخدام خلال ${dur(left)}`) : undefined}>{t('Failing', 'متعثرة')}</StatusText>;
}

function RotateDialog({ c, open, onOpenChange }: { c: Connection; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const act = useAct();
  const [reason, setReason] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t(`Rotate ${c.name} credential?`, `تجديد بيانات اعتماد ${c.name}؟`)}
      description={t('The new credential applies at every gateway within seconds. Runs keep going.', 'تُطبَّق بيانات الاعتماد الجديدة في كل البوابات خلال ثوانٍ، وتستمر عمليات التشغيل.')}
      confirmLabel={t('Rotate credential', 'تجديد بيانات الاعتماد')} pendingLabel={t('Rotating', 'جارٍ التجديد')} confirmDisabled={!reason.trim()}
      onConfirm={() => act(() => rotateCredential(c.id, reason), t(`${c.name} credential rotated.`, `جُدّدت بيانات اعتماد ${c.name}.`))}>
      <Field label={t('Reason', 'السبب')} hint={t('Recorded in the ledger.', 'يُسجَّل في السجل.')}>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow />
      </Field>
    </Dialog>
  );
}

function ConnectionMenu({ c, onRotate }: { c: Connection; onRotate: () => void }) {
  const t = useT();
  const act = useAct();
  return (
    <Menu align="end" trigger={<IconButton icon={MoreHorizontal} size="sm" label={t(`More actions for ${c.name}`, `إجراءات أخرى لـ ${c.name}`)} />} items={[
      { label: t('Sync now', 'مزامنة الآن'), onSelect: () => act(() => syncNow(c.id), t(`${c.name} synced.`, `تمت مزامنة ${c.name}.`)), disabled: c.health === 'disconnected', reason: t('Reconnect first.', 'أعد الربط أولًا.') },
      { label: t('Reconnect', 'إعادة الربط'), onSelect: () => act(() => reconnect(c.id), t(`${c.name} reconnected.`, `أُعيد ربط ${c.name}.`)) },
      { label: t('Rotate credential', 'تجديد بيانات الاعتماد'), onSelect: onRotate },
    ]} />
  );
}

export function ConnectionsPage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const n = useNames();
  const dur = useDuration();
  const q = useApi(['ops', 'connections'], listConnections);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [rotate, setRotate] = useState<Connection | null>(null);
  const act = useAct();

  const columns: DataTableColumn<Connection>[] = [
    { id: 'name', header: t('Connection', 'الاتصال'), width: 170, sortValue: (c) => c.name, list: 'title',
      cell: (c) => <span className="flex min-w-0 flex-col"><bdi dir="ltr" className="truncate">{c.name}</bdi><span className="text-caption text-fg-tertiary">{bi(c.system)}</span></span> },
    { id: 'health', header: t('Health', 'الحالة'), width: 180, sortValue: (c) => ['failing', 'disconnected', 'degraded', 'behind', 'healthy'].indexOf(c.health), list: 'trailing', cell: (c) => <Tone v={w.health[c.health]} /> },
    { id: 'sync', header: t('Last sync', 'آخر مزامنة'), width: 130, sortValue: (c) => c.lastSync, list: 'meta',
      cell: (c) => <span className="flex flex-col"><RelativeTime date={c.lastSync} locale={lang} tone="inherit" /><span className="text-caption text-fg-tertiary">{t(`Target ${dur(c.freshnessMin)}`, `الهدف ${dur(c.freshnessMin)}`)}</span></span> },
    { id: 'perm', header: t('Permission sync', 'مزامنة الصلاحيات'), width: 260, sortValue: (c) => c.perm.status, list: 'none', cell: (c) => <PermStatus c={c} /> },
    { id: 'owner', header: t('Owner', 'المالك'), width: 170, sortValue: (c) => n.person(c.ownerId), list: 'meta', cell: (c) => <PersonName id={c.ownerId} /> },
    { id: 'scopes', header: t('Scopes used', 'النطاقات المستخدمة'), width: 130, align: 'end', priority: 'low', sortValue: (c) => c.scopesUsed.length, list: 'none',
      cell: (c) => <span className="tabular-nums">{t(`${c.scopesUsed.length} of ${c.scopesGranted.length}`, `${c.scopesUsed.length} من ${c.scopesGranted.length}`)}</span> },
    { id: 'agents', header: t('Agents', 'الوكلاء'), width: 90, align: 'end', priority: 'low', sortValue: (c) => c.agentIds.length, list: 'none', cell: (c) => <span className="tabular-nums">{c.agentIds.length}</span> },
    { id: 'cred', header: t('Credential', 'بيانات الاعتماد'), width: 170, sortValue: (c) => c.credential.expiresAt, list: 'none',
      cell: (c) => { const d = expiresInDays(c); return d < 0 ? <StatusText tone="danger">{t('Expired', 'منتهية')}</StatusText> : d <= 14 ? <StatusText tone="warning" detail={<RelativeTime date={c.credential.expiresAt} locale={lang} tone="inherit" tense="future" />}>{t('Expires', 'تنتهي')}</StatusText> : <RelativeTime date={c.credential.expiresAt} locale={lang} tone="inherit" tense="future" />; } },
  ];

  return (
    <Shell title={t('Connections', 'الاتصالات')} breadcrumbs={[{ label: t('Overview', 'نظرة عامة'), href: '/admin' }, { label: t('Connections', 'الاتصالات') }]}>
      <Async q={q} what={{ en: 'connections', ar: 'الاتصالات' }}
        empty={{ kind: 'first-use', title: t('No systems connected yet', 'لا أنظمة متصلة بعد'), description: t('Your Auton FDE connects the first systems with you.', 'يربط مهندس Auton الميداني الأنظمة الأولى معك.'), icon: Plug }}
        isEmpty={(d) => d.length === 0}>
        {(list) => {
          const rows = list.filter((c) => (!query || `${c.name} ${bi(c.system)}`.toLowerCase().includes(query.toLowerCase())) && (!filters.health?.length || filters.health.includes(c.health)));
          const attention = list.filter((c) => c.health !== 'healthy');
          const permFail = list.find((c) => c.perm.status === 'failing');
          const expiring = list.filter((c) => { const d = expiresInDays(c); return d >= 0 && d <= 14; }).sort((a, b) => expiresInDays(a) - expiresInDays(b))[0];
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader title={t('Connections', 'الاتصالات')}
                facts={[
                  { label: t('Connected', 'متصلة'), value: t(`${list.filter((c) => c.health !== 'disconnected').length} of ${list.length}`, `${list.filter((c) => c.health !== 'disconnected').length} من ${list.length}`), numeric: true },
                  { label: t('Need attention', 'تحتاج متابعة'), value: attention.length, numeric: true },
                  { label: t('Calls today', 'الطلبات اليوم'), value: list.reduce((s, c) => s + c.calls24h, 0).toLocaleString('en'), numeric: true },
                ]} />
              {(permFail || expiring) && (
                <div className="flex flex-col gap-s3">
                  {permFail && <InlineAlert tone="danger" locale={lang} action={{ label: t('Open', 'فتح'), href: `/admin/connections/${permFail.id}` }}
                    message={t(`${permFail.name} permission sync failing for ${dur(minutesSince(permFail.perm.failingSince))}. Its documents stop being used in ${dur(Math.max(0, permFail.holdAfterMin - minutesSince(permFail.perm.failingSince)))}.`,
                      `مزامنة صلاحيات ${permFail.name} متعثرة منذ ${dur(minutesSince(permFail.perm.failingSince))}، ويتوقف استخدام مستنداتها خلال ${dur(Math.max(0, permFail.holdAfterMin - minutesSince(permFail.perm.failingSince)))}.`)} />}
                  {expiring && <InlineAlert tone="warning" locale={lang} action={{ label: t('Rotate', 'تجديد'), onSelect: () => setRotate(expiring) }}
                    message={t(`${expiring.name} credential expires in ${expiresInDays(expiring)} days. ${expiring.agentIds.length === 1 ? '1 agent depends' : `${expiring.agentIds.length} agents depend`} on it.`, `تنتهي بيانات اعتماد ${expiring.name} خلال ${expiresInDays(expiring)} أيام، ويعتمد عليها ${expiring.agentIds.length === 1 ? 'وكيل واحد' : `${agentsAr(expiring.agentIds.length)}`}.`)} />}
                </div>
              )}
              <DataTable label={t('Connections', 'الاتصالات')} locale={lang} columns={columns} rows={rows} getRowId={(c) => c.id} rowLabel={(c) => c.name}
                rowHref={(c) => `/admin/connections/${c.id}`} paging="none" defaultSort={{ id: 'health', direction: 'asc' }}
                rowActions={(c) => [
                  { label: t('Open', 'فتح'), href: `/admin/connections/${c.id}` },
                  { label: t('Sync now', 'مزامنة الآن'), disabled: c.health === 'disconnected', reason: t('Reconnect first.', 'أعد الربط أولًا.'), onSelect: () => act(() => syncNow(c.id), t(`${c.name} synced.`, `تمت مزامنة ${c.name}.`)) },
                  { label: t('Reconnect', 'إعادة الربط'), onSelect: () => act(() => reconnect(c.id), t(`${c.name} reconnected.`, `أُعيد ربط ${c.name}.`)) },
                  { label: t('Rotate credential', 'تجديد بيانات الاعتماد'), onSelect: () => setRotate(c) },
                ]}
                alert={forced('partial') ? <InlineAlert tone="warning" locale={lang} message={t("Couldn't reach Workday's health endpoint. Its row shows the last known state.", 'تعذّر الوصول إلى نقطة فحص Workday، ويظهر صفها بآخر حالة معروفة.')} action={{ label: t('Retry', 'إعادة المحاولة'), onSelect: () => q.refetch() }} /> : undefined}
                toolbar={<FilterBar label={t('Filter connections', 'تصفية الاتصالات')} locale={lang} count={rows.length} total={list.length}
                  noun={{ one: t('connection', 'اتصال'), other: t('connections', 'اتصالات') }}
                  search={<SearchField placeholder={t('Search connections', 'البحث في الاتصالات')} value={query} onValueChange={setQuery} locale={lang} size="sm" />}
                  filters={[{ id: 'health', label: t('Health', 'الحالة'), multiple: true, options: (Object.keys(w.health) as Connection['health'][]).map((h) => ({ value: h, label: w.health[h][0] })) }]}
                  value={filters} onValueChange={setFilters}
                  stale={forced('stale') ? { label: t('Updated 25 min ago', 'آخر تحديث قبل 25 دقيقة'), onRefresh: () => q.refetch() } : undefined} />}
                empty={<EmptyState kind="no-results" locale={lang} title={t('No connections match these filters.', 'لا اتصالات تطابق عوامل التصفية.')} action={{ label: t('Clear filters', 'مسح عوامل التصفية'), variant: 'text', onSelect: () => { setQuery(''); setFilters({}); } }} />} />
              {rotate && <RotateDialog c={rotate} open onOpenChange={(o) => !o && setRotate(null)} />}
            </div>
          );
        }}
      </Async>
    </Shell>
  );
}

export function ConnectionPage() {
  const { id = '' } = useParams();
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const n = useNames();
  const dur = useDuration();
  const act = useAct();
  const q = useApi(['ops', 'connection', id], () => getConnection(id));
  const [rotate, setRotate] = useState(false);
  const name = q.data?.connection.name ?? t('Connection', 'الاتصال');

  return (
    <Shell title={name} breadcrumbs={[{ label: t('Connections', 'الاتصالات'), href: '/admin/connections' }, { label: name }]}>
      <Async q={q} what={{ en: 'this connection', ar: 'هذا الاتصال' }}>
        {({ connection: c, libraries }) => {
          const left = c.holdAfterMin - minutesSince(c.perm.failingSince);
          const days = expiresInDays(c);
          const unused = c.scopesGranted.filter((s) => !c.scopesUsed.includes(s));
          return (
            <div className="flex flex-col gap-s7">
              <PageHeader kind={{ label: t('Connections', 'الاتصالات'), href: '/admin/connections' }} title={<bdi dir="ltr">{c.name}</bdi>}
                facts={[
                  { label: t('Health', 'الحالة'), value: <Tone v={w.health[c.health]} /> },
                  { label: t('Owner', 'المالك'), value: <PersonName id={c.ownerId} /> },
                  { label: t('Last sync', 'آخر مزامنة'), value: <RelativeTime date={c.lastSync} locale={lang} tone="inherit" /> },
                  { label: t('Freshness target', 'هدف الحداثة'), value: dur(c.freshnessMin) },
                  { label: t('Permission sync', 'مزامنة الصلاحيات'), value: <PermStatus c={c} /> },
                ]}
                actions={<>
                  {c.health === 'disconnected' || days < 0
                    ? <Button variant="primary" onClick={() => act(() => reconnect(c.id), t(`${c.name} reconnected.`, `أُعيد ربط ${c.name}.`))}>{t('Reconnect', 'إعادة الربط')}</Button>
                    : <Button variant="secondary" onClick={() => act(() => syncNow(c.id), t(`${c.name} synced.`, `تمت مزامنة ${c.name}.`))}>{t('Sync now', 'مزامنة الآن')}</Button>}
                  <ConnectionMenu c={c} onRotate={() => setRotate(true)} />
                </>} />

              {c.perm.status === 'failing' && (
                <InlineAlert tone="danger" locale={lang} live="polite"
                  message={left > 0
                    ? t(`Permission sync failing since ${new Date(c.perm.failingSince!).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. Documents stop being used in ${dur(left)}. Admins and ${n.person(c.ownerId)} were alerted.`, `مزامنة الصلاحيات متعثرة منذ ${new Date(c.perm.failingSince!).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. يتوقف استخدام المستندات خلال ${dur(left)}. نُبّه المسؤولون و${n.person(c.ownerId)}.`)
                    : t('Permission sync failing too long. Documents are not used until it succeeds.', 'طال تعثر مزامنة الصلاحيات، فلا تُستخدم المستندات حتى تنجح.')}
                  action={{ label: t('Reconnect', 'إعادة الربط'), onSelect: () => act(() => reconnect(c.id), t(`${c.name} reconnected.`, `أُعيد ربط ${c.name}.`)) }} />
              )}
              {c.perm.status === 'stopped' && <InlineAlert tone="danger" locale={lang} message={t('Disconnected. Nothing from this system is used until you reconnect.', 'غير متصل، ولا يُستخدم شيء من هذا النظام حتى تعيد الربط.')} />}
              {days >= 0 && days <= 14 && <InlineAlert tone="warning" locale={lang} action={{ label: t('Rotate', 'تجديد'), onSelect: () => setRotate(true) }}
                message={t(`Credential expires in ${days} days. ${c.agentIds.length === 1 ? '1 agent depends' : `${c.agentIds.length} agents depend`} on it.`, `تنتهي بيانات الاعتماد خلال ${days} أيام، ويعتمد عليها ${c.agentIds.length === 1 ? 'وكيل واحد' : `${agentsAr(c.agentIds.length)}`}.`)} />}

              <Section first title={t('Permission sync', 'مزامنة الصلاحيات')} id="perm">
                <FactsRow facts={[
                  { label: t('Last in sync', 'آخر تزامن'), value: <RelativeTime date={c.perm.lastOk} locale={lang} tone="inherit" /> },
                  { label: t('Alerts go to', 'تذهب التنبيهات إلى'), value: t(`Admins and ${n.person(c.ownerId)}`, `المسؤولين و${n.person(c.ownerId)}`) },
                  { label: t('Credential', 'بيانات الاعتماد'), value: days < 0 ? <StatusText tone="danger">{t('Expired', 'منتهية')}</StatusText> : <span>{t('Expires', 'تنتهي')} <RelativeTime date={c.credential.expiresAt} locale={lang} tone="inherit" tense="future" /></span> },
                ]} />
                <Field label={t('Stop using documents after sync fails for', 'إيقاف استخدام المستندات بعد تعثر المزامنة لمدة')} hint={t('Until sync succeeds again.', 'حتى تنجح المزامنة مجددًا.')} className="max-w-[24rem]">
                  <Select value={String(c.holdAfterMin)} onChange={(e) => act(() => setHoldAfter(c.id, Number(e.target.value)), t('Saved.', 'حُفظ.'))}>
                    {[15, 30, 60, 120, 240].map((m) => <option key={m} value={m}>{dur(m)}</option>)}
                  </Select>
                </Field>
              </Section>

              <Section title={t('Scopes', 'النطاقات')} id="scopes" count={c.scopesGranted.length}>
                <ul className="m-0 flex list-none flex-col p-0">
                  {c.scopesGranted.map((s) => {
                    const users = c.agentIds.filter((a) => agent(a)).length;
                    return <ListRow key={s} locale={lang} title={<IdText value={s} copyable={false} locale={lang} />}
                      trailing={c.scopesUsed.includes(s) ? <StatusText tone="neutral">{t(`Used by ${agentsEn(users)}`, `يستخدمه ${agentsAr(users)}`)}</StatusText> : <StatusText tone="muted">{t('Not used in 90 days', 'لم يُستخدم منذ 90 يومًا')}</StatusText>} />;
                  })}
                </ul>
                {unused.length > 0 && <p className="m-0 text-body-sm text-fg-secondary">{t(`${unused.length} granted scopes are unused. Ask ${n.person(c.ownerId)} to remove them at the source.`, `${unused.length} نطاقات ممنوحة غير مستخدمة. اطلب من ${n.person(c.ownerId)} إزالتها من المصدر.`)}</p>}
              </Section>

              <Section title={t('Agents that depend on it', 'الوكلاء المعتمدون عليه')} id="agents" count={c.agentIds.length}>
                {c.agentIds.length === 0
                  ? <EmptyState kind="none-today" size="sm" locale={lang} title={t('No agents use this connection', 'لا وكلاء يستخدمون هذا الاتصال')} />
                  : <ul className="m-0 flex list-none flex-col p-0">{c.agentIds.map((a) => <ListRow key={a} locale={lang} href={`/admin/agents/${a}`} title={<AgentName id={a} />} meta={[t(`Owner ${n.person(agent(a)?.ownerId)}`, `المالك ${n.person(agent(a)?.ownerId)}`)]} trailing={agent(a)?.lastRun ? <RelativeTime date={agent(a)!.lastRun} locale={lang} /> : undefined} />)}</ul>}
              </Section>

              <Section title={t('Knowledge libraries', 'مكتبات المعرفة')} id="libs" count={libraries.length}>
                {libraries.length === 0
                  ? <p className="m-0 text-body-sm text-fg-tertiary">{t('No libraries index this system.', 'لا مكتبات تفهرس هذا النظام.')}</p>
                  : <ul className="m-0 flex list-none flex-col p-0">{libraries.map((l) => <ListRow key={l.id} locale={lang} href={`/admin/knowledge/${l.id}`} title={bi(l.name)} meta={[t(`${l.docs.toLocaleString('en')} documents`, `${l.docs.toLocaleString('en')} مستند`)]} trailing={<Tone v={w.lib[l.state]} />} />)}</ul>}
              </Section>

              <Section title={t('Errors', 'الأخطاء')} id="errors" count={c.errors.length}>
                {c.errors.length === 0
                  ? <p className="m-0 text-body-sm text-fg-tertiary">{t('No errors in the last 7 days.', 'لا أخطاء خلال آخر 7 أيام.')}</p>
                  : <ul className="m-0 flex list-none flex-col p-0">{c.errors.map((e, i) => <ListRow key={i} locale={lang} title={bi(e.message)} trailing={<RelativeTime date={e.at} locale={lang} />} />)}</ul>}
              </Section>
              <RotateDialog c={c} open={rotate} onOpenChange={setRotate} />
            </div>
          );
        }}
      </Async>
    </Shell>
  );
}

