import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Avatar, Button, DataTable, Dialog, EmptyState, Field, Input, Link, ListRow, ListRowSkeleton, PageHeader, RelativeTime, Select, StatusText,
  TextButton, Textarea, useToast, type DataTableColumn, type StatusTone,
} from '@auton/ui';
import { KeyRound } from 'lucide-react';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { ORGS } from '../../api/fixtures/org';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import {
  decideExtension, decideGrant, getGrant, listGrants, orgName, requestAccess, requestExtension, revokeGrant, ssoCase, withdrawRequest,
} from './api';
import type { AccessGrant, GrantStatus } from './types';
import { CustomerLine, SectionTitle } from './ui';

const DAY = 24 * 3600e3;

function useStatus() {
  const t = useT();
  return (s: GrantStatus): { label: string; tone: StatusTone } => ({
    pending: { label: t('Waiting for approval', 'بانتظار الموافقة'), tone: 'neutral' as StatusTone },
    granted: { label: t('Granted', 'ممنوح'), tone: 'success' as StatusTone },
    declined: { label: t('Declined', 'مرفوض'), tone: 'danger' as StatusTone },
    expired: { label: t('Expired', 'منتهٍ'), tone: 'muted' as StatusTone },
    revoked: { label: t('Revoked', 'مسحوب'), tone: 'danger' as StatusTone },
    ended: { label: t('Ended early', 'أُنهي مبكرًا'), tone: 'muted' as StatusTone },
  }[s]);
}

function EndsText({ g }: { g: AccessGrant }) {
  const t = useT();
  const lang = useLang();
  if (!g.endsAt) return null;
  const soon = new Date(g.endsAt).getTime() - Date.now() < 3 * DAY;
  return <StatusText tone={soon ? 'warning' : 'neutral'} dot={soon}>{t('Ends', 'ينتهي')} <RelativeTime date={g.endsAt} locale={lang} tone="inherit" mode="absolute" /></StatusText>;
}

const DURATIONS = [1, 3, 7, 14, 30];
/** Arabic counted noun for days: 1 and 2 have their own forms, 3 to 10 plural, 11 and up singular accusative. */
const daysAr = (n: number) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n <= 10 ? `${n} أيام` : `${n} يومًا`);

/** /fde/access: FDEs request and track time-limited customer access (F1); customer admins grant, extend and revoke it (D4 stand-in). */
export function FdeAccessPage() {
  const { has } = useSession();
  return has('fde') ? <FdeView /> : <AdminView />;
}

/* ------------------------------------------------------------------ FDE */

function FdeView() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const status = useStatus();
  const toast = useToast().show;
  const { user, org, switchOrg } = useSession();
  const [params, setParams] = useSearchParams();
  const q = useApi(['grants', 'fde', user?.id], () => listGrants({ fdeId: user!.id }));
  const [req, setReq] = useState<{ orgId: string } | null>(params.get('request') ? { orgId: params.get('request')! } : null);
  const [scope, setScope] = useState('');
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(7);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ext, setExt] = useState<AccessGrant>();
  const [extDays, setExtDays] = useState(7);
  const [extReason, setExtReason] = useState('');
  const [extError, setExtError] = useState<string>();
  const [switchTo, setSwitchTo] = useState<AccessGrant>();
  const [revoked, setRevoked] = useState(ssoCase() === 'revoked');

  const grants = q.data ?? [];
  const active = grants.filter((g) => g.status === 'granted');
  const current = active.find((g) => g.orgId === org.id);
  const others = grants.filter((g) => g.status !== 'granted');
  const openOrgs = new Set(grants.filter((g) => g.status === 'pending' || g.status === 'granted').map((g) => g.orgId));

  useEffect(() => { if (req && !scope && !reason) setDays(7); }, [req, scope, reason]);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!req?.orgId) e.org = t('Choose a customer.', 'اختر العميل.');
    if (scope.trim().length < 5) e.scope = t('Say what you will work on.', 'اذكر ما ستعمل عليه.');
    if (reason.trim().length < 5) e.reason = t('Give the customer admin a reason.', 'اذكر سببًا لمسؤول العميل.');
    setErrors(e);
    if (Object.keys(e).length) throw new Error('invalid');
    try {
      await requestAccess({ orgId: req!.orgId, scope, reason, days });
      await q.refetch();
      setReq(null); setScope(''); setReason('');
      setParams((p) => { p.delete('request'); return p; }, { replace: true });
      toast({ tone: 'success', message: t(`Sent to ${bi(orgName(req!.orgId))} admins.`, `أُرسل إلى مسؤولي ${bi(orgName(req!.orgId))}.`) });
    } catch (err) {
      setErrors({ org: err instanceof ApiError && err.kind === 'conflict' ? t('You already have an open request or grant there.', 'لديك طلب مفتوح أو وصول ممنوح هناك.') : t('Not sent. Try again.', 'لم يُرسل. حاول مرة أخرى.') });
      throw err;
    }
  };

  const cols: DataTableColumn<AccessGrant>[] = [
    { id: 'org', header: t('Customer', 'العميل'), list: 'title', width: 200, sortValue: (g) => bi(orgName(g.orgId)), cell: (g) => bi(orgName(g.orgId)) },
    { id: 'scope', header: t('Work', 'العمل'), list: 'meta', width: 260, cell: (g) => bi(g.scope) },
    { id: 'status', header: t('Status', 'الحالة'), list: 'trailing', width: 300, sortValue: (g) => g.status,
      cell: (g) => <StatusText tone={status(g.status).tone} detail={g.adminReason ? `${bi(g.decidedBy!)}: ${bi(g.adminReason)}` : g.status === 'pending' ? t('Customer admin decides', 'يقرر مسؤول العميل') : undefined}>{status(g.status).label}</StatusText> },
    { id: 'when', header: t('Updated', 'آخر تحديث'), list: 'meta', width: 140, sortValue: (g) => new Date(g.decidedAt ?? g.requestedAt), cell: (g) => <RelativeTime date={g.endsAt && g.status !== 'pending' && g.status !== 'declined' ? g.endsAt : g.decidedAt ?? g.requestedAt} locale={lang} tone="inherit" /> },
  ];

  return (
    <Shell title={t('Customer access', 'الوصول إلى العملاء')} barEnd={<CustomerLine grant={current} orgLabel={bi(org.name)} />}>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')}
        title={t('Customer access', 'الوصول إلى العملاء')}
        facts={[
          { label: t('Working in', 'تعمل في'), value: current ? bi(org.name) : <span className="text-fg-tertiary">{t('No customer', 'لا يوجد عميل')}</span> },
          { label: t('Active grants', 'الوصول الممنوح'), value: active.length, numeric: true },
        ]}
        actions={<Button variant="primary" onClick={() => setReq({ orgId: '' })}>{t('Request access', 'طلب وصول')}</Button>}
      />
      <Async q={q} what={{ en: 'access requests', ar: 'طلبات الوصول' }}
        skeleton={<ul className="m-0 list-none p-0">{[0, 1, 2].map((i) => <ListRowSkeleton key={i} />)}</ul>}
        isEmpty={(d) => d.length === 0}
        empty={{ kind: 'first-use', icon: KeyRound, title: t('No customer access yet', 'لا يوجد وصول إلى أي عميل بعد'), description: t('Request access from a customer admin.', 'اطلب الوصول من مسؤول العميل.'), action: { label: t('Request access', 'طلب وصول'), onSelect: () => setReq({ orgId: '' }) } }}>
        {() => (
          <>
            <SectionTitle id="act-h">{t('Active', 'النشط')}</SectionTitle>
            {active.length === 0 ? <p className="mt-s3 text-body-sm text-fg-secondary">{t('No active access.', 'لا وصول نشط.')}</p> : (
              <ul className="m-0 mt-s2 list-none p-0" aria-labelledby="act-h">
                {active.map((g) => (
                  <ListRow key={g.id} locale={lang} selected={g.orgId === org.id}
                    title={bi(orgName(g.orgId))}
                    meta={[
                      bi(g.scope),
                      t(`Granted by ${bi(g.decidedBy!)}`, `منحه ${bi(g.decidedBy!)}`),
                      <Link key="log" tone="meta" href={`/audit?actor=${g.fdeId}&org=${g.orgId}`}>{t(`${g.actions ?? 0} actions recorded`, `${g.actions ?? 0} إجراءً مسجّلًا`)}</Link>,
                      ...(g.extension?.status === 'pending' ? [t(`Extension of ${g.extension.days} days waiting`, `تمديد ${daysAr(g.extension.days)} بانتظار الموافقة`)] : []),
                      ...(g.extension?.status === 'declined' ? [t(`Extension declined: ${bi(g.extension.adminReason!)}`, `رُفض التمديد: ${bi(g.extension.adminReason!)}`)] : []),
                    ]}
                    trailing={<span className="flex flex-wrap items-center gap-s3">
                      <EndsText g={g} />
                      {g.extension?.status !== 'pending' && <TextButton tone="muted" onClick={() => { setExt(g); setExtReason(''); setExtError(undefined); }}>{t('Request extension', 'طلب تمديد')}</TextButton>}
                      {g.orgId === org.id ? <StatusText tone="neutral" dot={false}>{t('Current', 'الحالي')}</StatusText>
                        : <Button size="sm" variant="secondary" onClick={() => setSwitchTo(g)}>{t('Switch to this customer', 'التبديل إلى هذا العميل')}</Button>}
                    </span>}
                  />
                ))}
              </ul>
            )}
            <SectionTitle id="hist-h">{t('Requests and history', 'الطلبات والسجل')}</SectionTitle>
            <div className="mt-s3">
              <DataTable label={t('Requests and history', 'الطلبات والسجل')} locale={lang} rows={others} columns={cols} getRowId={(g) => g.id} rowLabel={(g) => bi(orgName(g.orgId))} paging="none"
                onNavigate={(h) => { if (h) nav(h); }} rowHref={(g) => (g.status === 'revoked' || g.status === 'expired' || g.status === 'ended' ? `/fde/access/ended?grant=${g.id}` : '')}
                rowActions={(g) => g.status === 'pending'
                  ? [{ label: t('Withdraw request', 'سحب الطلب'), tone: 'danger', onSelect: async () => { await withdrawRequest(g.id); await q.refetch(); toast({ message: t('Request withdrawn.', 'سُحب الطلب.') }); } }]
                  : g.status === 'declined' || g.status === 'expired' || g.status === 'revoked' ? [{ label: t('Request again', 'طلب مجددًا'), onSelect: () => { setReq({ orgId: g.orgId }); setScope(bi(g.scope)); } }] : undefined}
                empty={<EmptyState locale={lang} title={t('No past requests', 'لا طلبات سابقة')} />} />
            </div>
          </>
        )}
      </Async>

      <Dialog open={!!req} onOpenChange={(o) => { if (!o) { setReq(null); setErrors({}); setParams((p) => { p.delete('request'); return p; }, { replace: true }); } }} locale={lang} closeOnConfirm={false}
        title={t('Request customer access', 'طلب وصول إلى عميل')}
        description={t('The customer admin decides. Every action is recorded. You cannot approve releases, decisions or scope requests.', 'يقرر مسؤول العميل، ويُسجَّل كل إجراء. لا يمكنك اعتماد الإصدارات أو القرارات أو طلبات النطاق.')}
        confirmLabel={t('Send request', 'إرسال الطلب')} pendingLabel={t('Sending', 'جارٍ الإرسال')}
        onConfirm={async () => { await submit().catch(() => undefined); }}>
        <div className="flex flex-col gap-s4">
          <Field label={t('Customer', 'العميل')} error={errors.org}>
            <Select width="full" placeholder={t('Choose a customer', 'اختر العميل')} value={req?.orgId ?? ''} onChange={(e) => setReq({ orgId: e.target.value })}>
              {ORGS.map((o) => <option key={o.id} value={o.id} disabled={openOrgs.has(o.id)}>{bi(o.name)}{openOrgs.has(o.id) ? t(' (open)', ' (مفتوح)') : ''}</option>)}
            </Select>
          </Field>
          <Field label={t('Work', 'العمل')} error={errors.scope}>
            <Input value={scope} onChange={(e) => setScope(e.target.value)} placeholder={t('Build and test Finance agents', 'بناء وكلاء المالية واختبارها')} dir="auto" />
          </Field>
          <Field label={t('For how long', 'المدة')}>
            <Select width="full" value={days} onChange={(e) => setDays(+e.target.value)}>
              {DURATIONS.map((d) => <option key={d} value={d}>{d === 1 ? t('1 day', 'يوم واحد') : t(`${d} days`, daysAr(d))}</option>)}
            </Select>
          </Field>
          <Field label={t('Reason', 'السبب')} error={errors.reason}>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('Invoice matching rollout, phase 2', 'المرحلة الثانية من إطلاق مطابقة الفواتير')} />
          </Field>
        </div>
      </Dialog>

      <Dialog open={!!ext} onOpenChange={(o) => !o && setExt(undefined)} locale={lang} size="sm" closeOnConfirm={false}
        title={t(`Extend access to ${ext ? bi(orgName(ext.orgId)) : ''}`, `تمديد الوصول إلى ${ext ? bi(orgName(ext.orgId)) : ''}`)}
        description={ext && <>{t('Access ends', 'ينتهي الوصول')} <RelativeTime date={ext.endsAt} locale={lang} tone="inherit" mode="absolute" />. {t('If the admin does not approve before then, it ends; your drafts are kept.', 'إن لم يوافق المسؤول قبل ذلك ينتهي، وتبقى مسوداتك محفوظة.')}</>}
        confirmLabel={t('Request extension', 'طلب تمديد')} pendingLabel={t('Sending', 'جارٍ الإرسال')}
        onConfirm={async () => {
          if (extReason.trim().length < 5) { setExtError(t('Give a reason for the extension.', 'اذكر سبب التمديد.')); return; }
          await requestExtension(ext!.id, extDays, extReason); await q.refetch(); setExt(undefined);
          toast({ tone: 'success', message: t('Extension requested.', 'طُلب التمديد.') });
        }}>
        <div className="flex flex-col gap-s4">
          <Field label={t('Extra time', 'المدة الإضافية')}>
            <Select width="full" value={extDays} onChange={(e) => setExtDays(+e.target.value)}>
              {[3, 7, 14].map((d) => <option key={d} value={d}>{t(`${d} days`, daysAr(d))}</option>)}
            </Select>
          </Field>
          <Field label={t('Reason', 'السبب')} error={extError}>
            <Textarea value={extReason} onChange={(e) => { setExtReason(e.target.value); setExtError(undefined); }} />
          </Field>
        </div>
      </Dialog>

      <Dialog open={!!switchTo} onOpenChange={(o) => !o && setSwitchTo(undefined)} locale={lang} size="sm"
        title={t(`Switch to ${switchTo ? bi(orgName(switchTo.orgId)) : ''}?`, `التبديل إلى ${switchTo ? bi(orgName(switchTo.orgId)) : ''}؟`)}
        description={t(`You leave ${bi(org.name)}. Your drafts there are kept. Actions from now on are recorded in the new customer.`, `ستغادر ${bi(org.name)} وتبقى مسوداتك هناك محفوظة، وتُسجَّل الإجراءات من الآن لدى العميل الجديد.`)}
        confirmLabel={t('Switch customer', 'تبديل العميل')}
        onConfirm={() => { switchOrg(switchTo!.orgId); setSwitchTo(undefined); nav('/fde'); }} />

      <Dialog open={revoked} onOpenChange={setRevoked} locale={lang} size="sm" dismissible={false}
        title={t('Najd Pilot revoked your access', 'سحبت تجربة نجد وصولك')}
        description={t('Unsaved drafts are kept and were not applied.', 'المسودات غير المحفوظة محفوظة ولم تُطبَّق.')}
        confirmLabel={t('See what was kept', 'عرض ما حُفظ')} onConfirm={() => nav('/fde/access/ended?grant=g_np_old')} />
    </Shell>
  );
}

/** F1.6: access ended or revoked. Drafts are kept and never applied. */
export function AccessEndedPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const id = params.get('grant') ?? 'g_np_old';
  const q = useApi(['grant', id], () => getGrant(id));
  return (
    <Shell title={t('Access ended', 'انتهى الوصول')} width="reading" breadcrumbs={[{ label: t('Customer access', 'الوصول إلى العملاء'), href: '/fde/access' }, { label: t('Access ended', 'انتهى الوصول') }]}>
      <Async q={q} what={{ en: 'this access', ar: 'هذا الوصول' }}>
        {(g) => {
          const org = bi(orgName(g.orgId));
          const drafts = g.drafts ?? [];
          return (
            <>
              <PageHeader factsEmptyText={t('Not set', 'غير محدد')}
                title={g.status === 'revoked' ? t(`${org} revoked your access`, `سحبت ${org} وصولك`) : t(`Your access to ${org} ended`, `انتهى وصولك إلى ${org}`)}
                description={g.status === 'revoked' && g.adminReason ? `${bi(g.decidedBy!)}: ${bi(g.adminReason)}` : undefined}
                facts={[
                  { label: t('Ended', 'انتهى'), value: <RelativeTime date={g.endsAt} locale={lang} tone="inherit" mode="absolute" /> },
                  { label: t('Work', 'العمل'), value: bi(g.scope) },
                  { label: t('Actions recorded', 'الإجراءات المسجّلة'), value: g.actions ?? 0, numeric: true },
                ]}
                actions={<Button variant="primary" onClick={() => nav(`/fde/access?request=${g.orgId}`)}>{t('Request access again', 'طلب الوصول مجددًا')}</Button>}
              />
              <SectionTitle id="drafts-h">{t('Kept, not applied', 'محفوظ ولم يُطبَّق')}</SectionTitle>
              {drafts.length === 0 ? <p className="mt-s3 text-body-sm text-fg-secondary">{t('You had no unfinished drafts.', 'لم تكن لديك مسودات غير مكتملة.')}</p> : (
                <ul className="m-0 mt-s2 list-none p-0" aria-labelledby="drafts-h">
                  {drafts.map((d) => <ListRow key={d.id} locale={lang} title={bi(d.title)} meta={[bi(d.kind), <>{t('Saved', 'حُفظ')} <RelativeTime date={d.savedAt} locale={lang} tone="inherit" /></>]} />)}
                </ul>
              )}
              <p className="mt-s5 text-caption text-fg-tertiary">{t('Drafts open again when you have access. Nothing was sent to production.', 'تُفتح المسودات مجددًا عند منحك الوصول، ولم يُرسل شيء إلى الإنتاج.')}</p>
            </>
          );
        }}
      </Async>
    </Shell>
  );
}

/* ------------------------------------------------------------------ customer admin */

function AdminView() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const status = useStatus();
  const toast = useToast().show;
  const { org } = useSession();
  const q = useApi(['grants', 'org', org.id], () => listGrants({ orgId: org.id }));
  const [grant, setGrant] = useState<AccessGrant>();
  const [grantDays, setGrantDays] = useState(7);
  const [decline, setDecline] = useState<{ g: AccessGrant; ext?: boolean }>();
  const [why, setWhy] = useState('');
  const [whyError, setWhyError] = useState<string>();
  const [revoke, setRevoke] = useState<AccessGrant>();

  const rows = q.data ?? [];
  const pending = rows.filter((g) => g.status === 'pending');
  const active = rows.filter((g) => g.status === 'granted');
  const past = rows.filter((g) => g.status !== 'pending' && g.status !== 'granted');
  const needReason = (fn: () => Promise<void>) => async () => {
    if (why.trim().length < 5) { setWhyError(t('Give a reason. The FDE sees it.', 'اذكر السبب، فهو يظهر للمهندس.')); return; }
    await fn();
  };

  return (
    <Shell title={t('FDE access', 'وصول مهندسي Auton')}>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('FDE access', 'وصول مهندسي Auton')}
        description={t(`Auton engineers work in ${bi(org.name)} only with a time-limited grant from an admin.`, `يعمل مهندسو Auton في ${bi(org.name)} فقط بوصول محدد المدة يمنحه مسؤول.`)}
        facts={[{ label: t('Waiting', 'بانتظارك'), value: pending.length + active.filter((g) => g.extension?.status === 'pending').length, numeric: true }, { label: t('Active', 'نشط'), value: active.length, numeric: true }]} />
      <Async q={q} what={{ en: 'FDE access', ar: 'وصول المهندسين' }} isEmpty={(d) => d.length === 0}
        empty={{ kind: 'none-today', title: t('No FDE has asked for access', 'لم يطلب أي مهندس الوصول') }}>
        {() => (
          <>
            <SectionTitle id="wait-h">{t('Waiting for you', 'بانتظارك')}</SectionTitle>
            {pending.length + active.filter((g) => g.extension?.status === 'pending').length === 0 ? <p className="mt-s3 text-body-sm text-fg-secondary">{t('Nothing waiting.', 'لا شيء بانتظارك.')}</p> : (
              <ul className="m-0 mt-s2 list-none p-0" aria-labelledby="wait-h">
                {pending.map((g) => (
                  <ListRow key={g.id} locale={lang} leading={<Avatar name={bi(g.fdeName)} />}
                    title={t(`${bi(g.fdeName)} asks for ${g.days} days`, `يطلب ${bi(g.fdeName)} وصولًا لمدة ${daysAr(g.days)}`)}
                    meta={[bi(g.scope), bi(g.reason), <RelativeTime key="at" date={g.requestedAt} locale={lang} tone="inherit" />]}
                    trailing={<span className="flex gap-s2">
                      <Button size="sm" variant="secondary" onClick={() => { setDecline({ g }); setWhy(''); setWhyError(undefined); }}>{t('Decline', 'رفض')}</Button>
                      <Button size="sm" variant="secondary" onClick={() => { setGrant(g); setGrantDays(g.days); }}>{t('Grant', 'منح')}</Button>
                    </span>} />
                ))}
                {active.filter((g) => g.extension?.status === 'pending').map((g) => (
                  <ListRow key={`${g.id}-ext`} locale={lang} leading={<Avatar name={bi(g.fdeName)} />}
                    title={t(`${bi(g.fdeName)} asks to extend by ${g.extension!.days} days`, `يطلب ${bi(g.fdeName)} تمديدًا لمدة ${daysAr(g.extension!.days)}`)}
                    meta={[bi(g.extension!.reason), <EndsText key="e" g={g} />]}
                    trailing={<span className="flex gap-s2">
                      <Button size="sm" variant="secondary" onClick={() => { setDecline({ g, ext: true }); setWhy(''); setWhyError(undefined); }}>{t('Decline', 'رفض')}</Button>
                      <Button size="sm" variant="secondary" onClick={async () => { await decideExtension(g.id, true); await q.refetch(); toast({ tone: 'success', message: t('Extension approved.', 'اعتُمد التمديد.') }); }}>{t('Extend', 'تمديد')}</Button>
                    </span>} />
                ))}
              </ul>
            )}

            <SectionTitle id="active-h">{t('Active', 'النشط')}</SectionTitle>
            {active.length === 0 ? <p className="mt-s3 text-body-sm text-fg-secondary">{t('No FDE has access now.', 'لا يملك أي مهندس وصولًا الآن.')}</p> : (
              <ul className="m-0 mt-s2 list-none p-0" aria-labelledby="active-h">
                {active.map((g) => (
                  <ListRow key={g.id} locale={lang} leading={<Avatar name={bi(g.fdeName)} />} title={bi(g.fdeName)}
                    meta={[bi(g.scope), <Link key="l" tone="meta" href={`/audit?actor=${g.fdeId}`}>{t(`${g.actions ?? 0} actions recorded`, `${g.actions ?? 0} إجراءً مسجّلًا`)}</Link>]}
                    trailing={<span className="flex items-center gap-s3"><EndsText g={g} /><TextButton tone="muted" onClick={() => { setRevoke(g); setWhy(''); setWhyError(undefined); }}>{t('Revoke', 'سحب الوصول')}</TextButton></span>} />
                ))}
              </ul>
            )}

            {past.length > 0 && (
              <>
                <SectionTitle id="past-h">{t('Past', 'السابق')}</SectionTitle>
                <div className="mt-s3">
                  <DataTable label={t('Past FDE access', 'وصول المهندسين السابق')} locale={lang} rows={past} getRowId={(g) => g.id} rowLabel={(g) => bi(g.fdeName)} paging="none" density="compact"
                    columns={[
                      { id: 'fde', header: t('FDE', 'المهندس'), list: 'title', width: 180, cell: (g) => bi(g.fdeName) },
                      { id: 'scope', header: t('Work', 'العمل'), list: 'meta', width: 240, cell: (g) => bi(g.scope) },
                      { id: 'status', header: t('Status', 'الحالة'), list: 'trailing', width: 160, cell: (g) => <StatusText tone={status(g.status).tone}>{status(g.status).label}</StatusText> },
                      { id: 'end', header: t('Ended', 'انتهى'), list: 'meta', width: 140, cell: (g) => <RelativeTime date={g.endsAt ?? g.decidedAt} locale={lang} tone="inherit" /> },
                    ]} />
                </div>
              </>
            )}
          </>
        )}
      </Async>

      <Dialog open={!!grant} onOpenChange={(o) => !o && setGrant(undefined)} locale={lang}
        title={t(`Grant ${grant ? bi(grant.fdeName) : ''} access?`, `منح ${grant ? bi(grant.fdeName) : ''} الوصول؟`)}
        description={grant && bi(grant.scope)}
        alert={{ tone: 'neutral', message: t('Cannot approve releases, decisions or scope requests. Every action is recorded.', 'لا يمكنه اعتماد الإصدارات أو القرارات أو طلبات النطاق، ويُسجَّل كل إجراء.') }}
        confirmLabel={t('Grant access', 'منح الوصول')} pendingLabel={t('Granting', 'جارٍ المنح')}
        onConfirm={async () => { await decideGrant(grant!.id, 'grant', { days: grantDays }); await q.refetch(); toast({ tone: 'success', message: t(`Access granted for ${grantDays} days.`, `مُنح الوصول لمدة ${daysAr(grantDays)}.`) }); }}>
        <Field label={t('Access ends after', 'ينتهي الوصول بعد')}>
          <Select width="full" value={grantDays} onChange={(e) => setGrantDays(+e.target.value)}>
            {DURATIONS.map((d) => <option key={d} value={d}>{d === 1 ? t('1 day', 'يوم واحد') : t(`${d} days`, daysAr(d))}</option>)}
          </Select>
        </Field>
      </Dialog>

      <Dialog open={!!decline} onOpenChange={(o) => !o && setDecline(undefined)} locale={lang} size="sm" closeOnConfirm={false}
        title={decline?.ext ? t('Decline the extension?', 'رفض التمديد؟') : t('Decline this request?', 'رفض هذا الطلب؟')}
        description={decline?.ext ? t('Access ends at its current time. Drafts are kept.', 'ينتهي الوصول في موعده الحالي وتبقى المسودات محفوظة.') : undefined}
        confirmLabel={t('Decline', 'رفض')} pendingLabel={t('Declining', 'جارٍ الرفض')}
        onConfirm={needReason(async () => {
          const d = decline!;
          if (d.ext) await decideExtension(d.g.id, false, why); else await decideGrant(d.g.id, 'decline', { reason: why });
          await q.refetch(); setDecline(undefined);
          toast({ message: t('Declined. The FDE sees your reason.', 'رُفض، ويظهر السبب للمهندس.') });
        })}>
        <Field label={t('Reason', 'السبب')} error={whyError}><Textarea value={why} onChange={(e) => { setWhy(e.target.value); setWhyError(undefined); }} /></Field>
      </Dialog>

      <Dialog open={!!revoke} onOpenChange={(o) => !o && setRevoke(undefined)} locale={lang} tone="danger" closeOnConfirm={false}
        title={t(`Revoke ${revoke ? bi(revoke.fdeName) : ''}'s access now?`, `سحب وصول ${revoke ? bi(revoke.fdeName) : ''} الآن؟`)}
        description={t('Their session ends at once. Drafts are kept and never applied. Open change requests close.', 'تنتهي جلسته فورًا، وتبقى المسودات محفوظة دون تطبيق، وتُغلق طلبات التغيير المفتوحة.')}
        confirmLabel={t('Revoke access', 'سحب الوصول')} pendingLabel={t('Revoking', 'جارٍ السحب')}
        onConfirm={needReason(async () => { await revokeGrant(revoke!.id, why); await q.refetch(); setRevoke(undefined); toast({ message: t('Access revoked.', 'سُحب الوصول.') }); })}>
        <Field label={t('Reason', 'السبب')} error={whyError}><Textarea value={why} onChange={(e) => { setWhy(e.target.value); setWhyError(undefined); }} /></Field>
      </Dialog>
    </Shell>
  );
}
