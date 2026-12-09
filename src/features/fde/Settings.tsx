import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Download } from 'lucide-react';
import {
  Button, ChangeReview, CodeBlock, DataTable, Dialog, DiffView, EmptyState, Field, IdText, InlineAlert, ListRow, PageHeader, RelativeTime, Select, Sheet,
  StatusText, Tabs, TextButton, Textarea, useToast, type DataTableColumn, type StatusTone,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import {
  EXPORT_YAML, applyPlan, changeSetting, classify, getSettings, rollBackOwn, setUpEnvironment, submitRequest, withdrawRequest,
} from './api';
import type { ChangeRequest, Env, PlanLine, RequestState, Setting } from './types';
import { FdeShell, GrantNote, Section, useAct, useWords, useFixed } from './ui';

type Tab = 'settings' | 'requests' | 'code' | 'environments';
const PATH: Record<Tab, string> = { settings: '/fde/settings', requests: '/fde/settings/requests', code: '/fde/settings/code', environments: '/fde/settings/environments' };

function Frame({ tab, children }: { tab: Tab; children: ReactNode }) {
  const t = useT();
  const nav = useNavigate();
  const items = [
    { value: 'settings', label: t('Settings', 'الإعدادات'), href: PATH.settings },
    { value: 'requests', label: t('Change requests', 'طلبات التغيير'), href: PATH.requests },
    { value: 'code', label: t('Configuration as code', 'الإعدادات بالشيفرة'), href: PATH.code },
    { value: 'environments', label: t('Environments', 'البيئات'), href: PATH.environments },
  ];
  return (
    <FdeShell title={t('Settings', 'الإعدادات')}>
      <div className="flex flex-col gap-s5">
        <Tabs as="nav" label={t('Settings views', 'عروض الإعدادات')} items={items} value={tab} onNavigate={(_, e) => { e.preventDefault(); nav((e.currentTarget as HTMLAnchorElement).getAttribute('href')!); }} />
        {children}
      </div>
    </FdeShell>
  );
}

function useNames() {
  const bi = useBi();
  const { org } = useSession();
  return { org: bi(org.name), admin: 'Noura', adminFull: bi({ en: 'Noura Alharbi', ar: 'نورة الحربي' }) };
}

/** What a change will do, in words, before the FDE commits it (F10.1 to F10.5). */
function useOutcome() {
  const t = useT();
  const w = useWords();
  const n = useNames();
  return (kind: ReturnType<typeof classify>, env: Env): [string, StatusTone] => ({
    direct: [t(`Applies now in ${w.env[env].toLowerCase()}. You can roll it back.`, `يُطبَّق الآن في ${w.env[env]}، ويمكنك التراجع عنه.`), 'neutral'],
    tighten: [t(`Tightens security: applies now and ${n.admin} is told.`, `يشدد الأمان: يُطبَّق الآن وتُبلَّغ نورة.`), 'neutral'],
    request: [env === 'production' ? t(`Production: goes to ${n.admin} as a request.`, 'الإنتاج: يُرسل إلى نورة طلبًا.') : t(`Loosens security: needs ${n.admin}'s approval in every environment.`, 'يخفف الأمان: يحتاج اعتماد نورة في كل بيئة.'), 'warning'],
    blocked: [t(`Only ${n.org} admins can change this.`, `التغيير لمسؤولي ${n.org} فقط.`), 'muted'],
    same: [t('No change.', 'لا تغيير.'), 'muted'],
  } as Record<string, [string, StatusTone]>)[kind];
}

/** Change or propose dialog. Production and loosening become a request with diff, reason and test evidence (F10.2, F10.11). */
function ChangeDialog({ setting, env: env0, revise, next, onClose }: { setting: Setting; env: Env; revise?: ChangeRequest; next?: boolean; onClose: () => void }) {
  const fx = useFixed();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const act = useAct();
  const outcome = useOutcome();
  const [env, setEnv] = useState<Env>(env0);
  const opts = setting.scale ?? setting.options ?? [];
  const [value, setValue] = useState(revise?.after ?? (next ? opts[opts.indexOf(setting.values[env0]) + 1] ?? setting.values[env0] : setting.values[env0]));
  const [reason, setReason] = useState(revise ? bi(revise.reason) : '');
  const [evidence, setEvidence] = useState(revise ? bi(revise.evidence) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const kind = classify(setting, env, value);
  const [msg, tone] = outcome(kind, env);
  const isReq = kind === 'request';
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} locale={lang} size={isReq ? 'lg' : undefined}
      title={revise ? t(`Revise ${revise.id}`, `تعديل ${revise.id}`) : bi(setting.name)}
      description={revise?.declinedBecause ? t(`Declined: ${bi(revise.declinedBecause)}`, `رُفض: ${bi(revise.declinedBecause)}`) : undefined}
      confirmLabel={isReq ? t('Send request', 'إرسال الطلب') : t('Apply change', 'تطبيق التغيير')} confirmDisabled={kind === 'same' || kind === 'blocked'} pendingLabel={t('Saving', 'جارٍ الحفظ')}
      onConfirm={async () => {
        if (isReq) {
          const e: Record<string, string> = {};
          if (reason.trim().length < 5) e.reason = t('Say why production needs it.', 'اذكر لماذا يحتاجه الإنتاج.');
          if (evidence.trim().length < 5) e.evidence = t('Add what you tested and the result.', 'أضف ما اختبرته والنتيجة.');
          setErrors(e);
          if (Object.keys(e).length) throw new ApiError('error', 'invalid');
          await act(() => submitRequest({ settingId: setting.id, env, after: value, reason, evidence, revisionOf: revise?.id }), (r) => t(`${r.id} sent to Noura. Recorded in the ledger.`, `أُرسل ${r.id} إلى نورة وسُجّل في السجل.`));
        } else {
          await act(() => changeSetting(setting.id, env, value), kind === 'tighten' ? t('Applied. Noura was told. Recorded in the ledger.', 'طُبّق وأُبلغت نورة، وسُجّل في السجل.') : t('Applied. Recorded in the ledger.', 'طُبّق وسُجّل في السجل.'));
        }
        onClose();
      }}>
      <div className="flex flex-col gap-s4">
        <div className="grid grid-cols-1 gap-s4 min-[720px]:grid-cols-2">
          <Field label={t('Environment', 'البيئة')}>
            <Select value={env} onChange={(e) => { const v = e.target.value as Env; setEnv(v); setValue(setting.values[v]); }} disabled={!!revise}>
              {(['draft', 'test', 'production'] as Env[]).map((x) => <option key={x} value={x}>{w.env[x]}</option>)}
            </Select>
          </Field>
          <Field label={t('Value', 'القيمة')}>
            <Select value={value} onChange={(e) => setValue(e.target.value)}>{opts.map((o) => <option key={o} value={o}>{fx(o)}</option>)}</Select>
          </Field>
        </div>
        <StatusText tone={tone} live>{msg}</StatusText>
        {isReq && (
          <>
            <DiffView before={{ value: fx(setting.values[env]) }} after={{ value: fx(value) }} fields={[{ key: 'value', label: `${bi(setting.name)}, ${w.env[env]}` }]} layout="stacked" locale={lang} />
            <Field label={t('Reason', 'السبب')} error={errors.reason}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow /></Field>
            <Field label={t('Test evidence', 'دليل الاختبار')} error={errors.evidence}><Textarea value={evidence} onChange={(e) => setEvidence(e.target.value)} autoGrow /></Field>
          </>
        )}
      </div>
    </Dialog>
  );
}

/** /fde/settings: every setting by environment with what the FDE may do (F10.1, F10.3 to F10.5, F10.8). */
export function FdeSettingsPage() {
  const fx = useFixed();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const act = useAct();
  const n = useNames();
  const { org } = useSession();
  const q = useApi(['fde', 'settings', org.id], () => getSettings(org.id));
  const [edit, setEdit] = useState<{ s: Setting; env: Env; next?: boolean } | null>(null);
  return (
    <Frame tab="settings">
      <Async q={q} what={{ en: 'settings', ar: 'الإعدادات' }}>
        {(d) => {
          const cols: DataTableColumn<Setting>[] = [
            { id: 'name', header: t('Setting', 'الإعداد'), width: 260, list: 'title', cell: (s) => <span className="flex min-w-0 flex-col"><span className="truncate">{bi(s.name)}</span><span className="text-caption text-fg-tertiary">{bi(s.group)}{s.security ? t(' · security', ' · أمني') : ''}</span></span> },
            ...(['draft', 'test', 'production'] as Env[]).map((e): DataTableColumn<Setting> => ({ id: e, header: w.env[e], width: 150, list: e === 'production' ? 'trailing' : 'none', cell: (s) => <bdi dir="auto">{fx(s.values[e])}</bdi> })),
            { id: 'rule', header: t('You may', 'يمكنك'), width: 260, list: 'meta',
              cell: (s) => (s.right === 'never' ? <StatusText tone="muted">{t(`Only ${n.org} admins`, `لمسؤولي ${n.org} فقط`)}</StatusText> : s.security ? <span>{t('Tighten directly, loosen by request', 'التشديد مباشرة، والتخفيف بطلب')}</span> : <span>{t('Direct except production', 'مباشرة عدا الإنتاج')}</span>) },
          ];
          const pending = d.requests.filter((r) => r.state === 'pending').length;
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader description={<GrantNote />} factsEmptyText={t('Not set', 'غير محدد')} title={t('Settings', 'الإعدادات')}
                facts={[
                  { label: t('You change directly', 'تغيّره مباشرة'), value: t('Draft and test', 'المسودة والاختبار') },
                  { label: t('Production', 'الإنتاج'), value: t(`By request to ${n.admin}`, 'بطلب إلى نورة') },
                  { label: t('Requests waiting', 'طلبات بالانتظار'), value: pending, numeric: true },
                ]}
                actions={<Button variant="primary" onClick={() => setEdit({ s: d.settings[0], env: 'production', next: true })}>{t('Propose production change', 'اقتراح تغيير في الإنتاج')}</Button>} />
              <DataTable label={t('Settings', 'الإعدادات')} locale={lang} columns={cols} rows={d.settings} getRowId={(s) => s.id} rowLabel={(s) => bi(s.name)} paging="none"
                rowActions={(s) => (s.right === 'never' ? undefined : [
                  { label: t('Change in draft', 'تغيير في المسودة'), onSelect: () => setEdit({ s, env: 'draft' }) },
                  { label: t('Change in test', 'تغيير في الاختبار'), onSelect: () => setEdit({ s, env: 'test' }) },
                  { label: t('Propose change', 'اقتراح تغيير'), onSelect: () => setEdit({ s, env: 'production' }) },
                ])} />
              <Section id="own" title={t('Your changes', 'تغييراتك')} count={d.own.length}>
                <ul className="m-0 flex list-none flex-col p-0">
                  {d.own.map((c) => {
                    const s = d.settings.find((x) => x.id === c.settingId)!;
                    return (
                      <ListRow key={c.id} locale={lang} title={t(`${bi(s.name)}: ${fx(c.before)} to ${fx(c.after)}`, `${bi(s.name)}: من ${fx(c.before)} إلى ${fx(c.after)}`)}
                        meta={[w.env[c.env], c.kind === 'tightened' ? t('Tightened, Noura told', 'شُدّد وأُبلغت نورة') : t('Direct', 'مباشر'), <RelativeTime key="a" date={c.at} locale={lang} tone="inherit" />]}
                        trailing={c.rolledBack ? <StatusText tone="muted">{t('Rolled back', 'تُراجع عنه')}</StatusText>
                          : c.env === 'production' ? <StatusText tone="muted">{t('Only Noura can undo', 'نورة وحدها تتراجع عنه')}</StatusText>
                          : <TextButton tone="muted" onClick={() => act(() => rollBackOwn(c.id), t(`Rolled back to ${fx(c.before)}.`, `أُعيد إلى ${fx(c.before)}.`))}>{t('Roll back', 'تراجع')}</TextButton>} />
                    );
                  })}
                </ul>
              </Section>
              {edit && <ChangeDialog setting={edit.s} env={edit.env} next={edit.next} onClose={() => setEdit(null)} />}
            </div>
          );
        }}
      </Async>
    </Frame>
  );
}

const STATE: Record<RequestState, Parameters<typeof ChangeReview>[0]['state']> = {
  pending: 'pending-approval', applied: 'applied', declined: 'declined', out_of_date: 'out-of-date', conflict: 'conflict', withdrawn: 'closed', revised: 'closed',
};

/** /fde/settings/requests: production change requests, declined with reason and revised, out of date after approval, withdrawn when access ended (F10.2, F10.10, F10.11, F10.13). */
export function FdeRequestsPage() {
  const fx = useFixed();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const act = useAct();
  const { org } = useSession();
  const q = useApi(['fde', 'settings', org.id], () => getSettings(org.id));
  const [open, setOpen] = useState<string | null>(new URLSearchParams(window.location.search).get('open'));
  const [revise, setRevise] = useState<ChangeRequest | null>(null);
  const word = (s: RequestState): [string, StatusTone] => ({
    pending: [t('Waiting for Noura', 'بانتظار نورة'), 'neutral'], applied: [t('Applied', 'طُبّق'), 'success'], declined: [t('Declined', 'مرفوض'), 'danger'],
    out_of_date: [t('Not applied: out of date', 'لم يُطبَّق: قديم'), 'warning'], conflict: [t('Conflict', 'تعارض'), 'warning'], withdrawn: [t('Withdrawn', 'مسحوب'), 'muted'], revised: [t('Replaced by a revision', 'حلّ محله تعديل'), 'muted'],
  } as Record<RequestState, [string, StatusTone]>)[s];
  return (
    <Frame tab="requests">
      <Async q={q} what={{ en: 'change requests', ar: 'طلبات التغيير' }}>
        {(d) => {
          const name = (id: string) => bi(d.settings.find((s) => s.id === id)!.name);
          const cur = d.requests.find((r) => r.id === open);
          const cols: DataTableColumn<ChangeRequest>[] = [
            { id: 'id', header: t('Request', 'الطلب'), width: 100, list: 'none', cell: (r) => <IdText value={r.id} copyable={false} locale={lang} /> },
            { id: 'what', header: t('Change', 'التغيير'), width: 320, list: 'title', cell: (r) => t(`${name(r.settingId)}: ${fx(r.before)} to ${fx(r.after)}`, `${name(r.settingId)}: من ${fx(r.before)} إلى ${fx(r.after)}`) },
            { id: 'env', header: t('Environment', 'البيئة'), width: 120, list: 'meta', cell: (r) => w.env[r.env] },
            { id: 'state', header: t('Status', 'الحالة'), width: 260, list: 'trailing', sortValue: (r) => r.state, cell: (r) => { const [l, tone] = word(r.state); return <StatusText tone={tone} detail={r.declinedBecause && r.state === 'declined' ? bi(r.declinedBecause) : undefined}>{l}</StatusText>; } },
            { id: 'at', header: t('Sent', 'أُرسل'), width: 120, list: 'meta', sortValue: (r) => r.at, cell: (r) => <RelativeTime date={r.at} locale={lang} tone="inherit" /> },
          ];
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader description={<GrantNote />} factsEmptyText={t('Not set', 'غير محدد')} title={t('Change requests', 'طلبات التغيير')} facts={[
                { label: t('Waiting', 'بالانتظار'), value: d.requests.filter((r) => r.state === 'pending').length, numeric: true },
                { label: t('Need your action', 'تحتاج إجراءك'), value: d.requests.filter((r) => r.state === 'declined' || r.state === 'out_of_date').length, numeric: true },
              ]} />
              <DataTable label={t('Change requests', 'طلبات التغيير')} locale={lang} columns={cols} rows={d.requests} getRowId={(r) => r.id} rowLabel={(r) => r.id} paging="none"
                rowActions={(r) => [
                  { label: t('Open', 'فتح'), onSelect: () => setOpen(r.id) },
                  ...(r.state === 'declined' || r.state === 'out_of_date' ? [{ label: r.state === 'declined' ? t('Revise and send again', 'التعديل والإرسال مجددًا') : t('Make a new diff', 'إنشاء مقارنة جديدة'), onSelect: () => setRevise(r) }] : []),
                  ...(r.state === 'pending' ? [{ label: t('Withdraw', 'سحب'), onSelect: () => act(() => withdrawRequest(r.id), t(`${r.id} withdrawn. Noura was told.`, `سُحب ${r.id} وأُبلغت نورة.`)) }] : []),
                ]}
                empty={<EmptyState kind="none-today" size="sm" locale={lang} title={t('No change requests yet', 'لا طلبات تغيير بعد')} />} />
              <Sheet open={!!cur} onOpenChange={(o) => !o && setOpen(null)} locale={lang} size="lg" title={cur ? `${cur.id} · ${name(cur.settingId)}` : ''}
                status={cur ? <StatusText tone={word(cur.state)[1]}>{word(cur.state)[0]}</StatusText> : undefined}>
                {cur && (
                  <div className="flex flex-col gap-s5">
                    {cur.revisionOf && <p className="m-0 text-caption text-fg-tertiary">{t(`Revision of ${cur.revisionOf}, kept in its history.`, `تعديل للطلب ${cur.revisionOf} المحفوظ في سجله.`)}</p>}
                    <ChangeReview kind="settings" source="fde" layout="dialog" locale={lang} state={STATE[cur.state]}
                      change={{ id: cur.id, title: t(`${name(cur.settingId)} to ${fx(cur.after)}`, `${name(cur.settingId)} إلى ${fx(cur.after)}`), author: { name: t('Ali Hassan', 'علي حسن') }, at: cur.at, environment: w.env[cur.env],
                        before: { value: fx(cur.state === 'out_of_date' ? cur.liveNow ?? '' : cur.before) }, after: { value: fx(cur.after) }, fields: [{ key: 'value', label: name(cur.settingId) }], impact: [{ kind: 'agents', direction: 'affected', count: 4 }],
                        simulation: bi(cur.evidence) }}
                      viewerIsAuthor
                      stateText={cur.state === 'pending' ? t(`Waiting for Noura Alharbi since ${new Date(cur.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })}`, `بانتظار نورة الحربي منذ ${new Date(cur.at).toLocaleString('ar-SA-u-nu-latn-ca-gregory', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`) : cur.decidedBy ? t(`${bi(cur.decidedBy)}`, `${bi(cur.decidedBy)}`) : undefined}
                      alertText={cur.state === 'out_of_date' ? t(`Not applied: production changed to ${cur.liveNow} after Noura approved. Make a new diff.`, `لم يُطبَّق: تغيّر الإنتاج إلى ${cur.liveNow} بعد اعتماد نورة. أنشئ مقارنة جديدة.`)
                        : cur.state === 'declined' ? t(`Declined: ${bi(cur.declinedBecause!)}`, `رُفض: ${bi(cur.declinedBecause!)}`)
                        : cur.state === 'withdrawn' || cur.state === 'revised' ? (cur.declinedBecause ? bi(cur.declinedBecause) : t('Replaced by a revision.', 'حلّ محله تعديل.')) : undefined}
                      onEdit={cur.state === 'declined' || cur.state === 'out_of_date' ? () => setRevise(cur) : undefined}
                      onWithdraw={cur.state === 'pending' ? () => { void act(() => withdrawRequest(cur.id), t(`${cur.id} withdrawn. Noura was told.`, `سُحب ${cur.id} وأُبلغت نورة.`)).then(() => setOpen(null)); } : undefined} />
                    <dl className="m-0 flex flex-col gap-s3">
                      <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Reason', 'السبب')}</dt><dd className="m-0">{bi(cur.reason)}</dd></div>
                    </dl>
                  </div>
                )}
              </Sheet>
              {revise && <ChangeDialog setting={d.settings.find((s) => s.id === revise.settingId)!} env={revise.env} revise={revise} onClose={() => { setRevise(null); setOpen(null); }} />}
            </div>
          );
        }}
      </Async>
    </Frame>
  );
}

/** /fde/settings/code: configuration as code, plan with live drift that is never overwritten silently, export without secrets (F10.6, F10.7, F10.12). */
export function FdeCodePage() {
  const fx = useFixed();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const act = useAct();
  const toast = useToast();
  const { org } = useSession();
  const q = useApi(['fde', 'settings', org.id], () => getSettings(org.id));
  const [ask, setAsk] = useState(false);
  return (
    <Frame tab="code">
      <Async q={q} what={{ en: 'the configuration plan', ar: 'خطة الإعدادات' }}>
        {(d) => {
          const name = (id: string) => bi(d.settings.find((s) => s.id === id)!.name);
          const count = (a: PlanLine['action']) => d.plan.filter((p) => p.action === a).length;
          const drift = d.plan.filter((p) => p.action === 'drift');
          const action = (p: PlanLine) => ({
            apply: <StatusText tone="neutral">{t('Applies now', 'يُطبَّق الآن')}</StatusText>,
            request: <StatusText tone="neutral">{t('Becomes a request to Noura', 'يصبح طلبًا إلى نورة')}</StatusText>,
            blocked: <StatusText tone="danger">{t('Blocked: protected setting', 'محظور: إعداد محمي')}</StatusText>,
            drift: <StatusText tone="warning">{t('Live differs. Left as is', 'الحي مختلف. يبقى كما هو')}</StatusText>,
            none: <StatusText tone="muted">{t('No change', 'لا تغيير')}</StatusText>,
          }[p.action]);
          const cols: DataTableColumn<PlanLine>[] = [
            { id: 'setting', header: t('Setting', 'الإعداد'), width: 240, list: 'title', cell: (p) => name(p.settingId) },
            { id: 'env', header: t('Environment', 'البيئة'), width: 120, list: 'meta', cell: (p) => w.env[p.env] },
            { id: 'live', header: t('Live', 'الحي'), width: 150, list: 'none', cell: (p) => <bdi dir="auto">{fx(p.live)}</bdi> },
            { id: 'repo', header: t('Repository', 'المستودع'), width: 170, list: 'meta', cell: (p) => <bdi dir="auto">{fx(p.repo)}</bdi> },
            { id: 'action', header: t('Plan', 'الخطة'), width: 260, list: 'trailing', sortValue: (p) => p.action, cell: action },
          ];
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader description={<GrantNote />} factsEmptyText={t('Not set', 'غير محدد')} title={t('Configuration as code', 'الإعدادات بالشيفرة')}
                facts={[
                  { label: t('Repository', 'المستودع'), value: <IdText value="git.riyadhfinance.sa/platform/auton-config" locale={lang} truncate="middle" maxChars={34} /> },
                  { label: t('Commit', 'الإيداع'), value: <IdText value="4f2a91c" locale={lang} /> },
                  { label: t('Planned', 'خُطط'), value: <RelativeTime date={new Date(Date.now() - 12 * 60e3).toISOString()} locale={lang} tone="inherit" /> },
                ]}
                actions={<Button variant="primary" onClick={() => setAsk(true)} disabled={!count('apply') && !count('request')}>{t('Apply plan', 'تطبيق الخطة')}</Button>} />
              {drift.map((p) => (
                <div key={p.settingId + p.env} className="flex flex-col gap-s3">
                  <InlineAlert tone="warning" locale={lang} message={t(`${name(p.settingId)} in ${w.env[p.env].toLowerCase()} is ${fx(p.live)} live but ${fx(p.repo)} in the repository. The plan does not overwrite it.`, `${name(p.settingId)} في ${w.env[p.env]} قيمته الحية ${fx(p.live)} وفي المستودع ${fx(p.repo)}. لن تستبدلها الخطة.`)} />
                  <DiffView mode="drift" before={{ value: fx(p.live) }} after={{ value: fx(p.repo) }} fields={[{ key: 'value', label: name(p.settingId) }]} labels={{ before: t('Live', 'الحي'), after: t('Repository', 'المستودع') }} locale={lang} />
                </div>
              ))}
              <Section first id="plan" title={t('Plan', 'الخطة')} count={d.plan.length}>
                <DataTable label={t('Plan of changes', 'خطة التغييرات')} locale={lang} columns={cols} rows={d.plan} getRowId={(p) => p.settingId + p.env} rowLabel={(p) => name(p.settingId)} paging="none" />
              </Section>
              <Section id="export" title={t('Export for another site', 'التصدير لموقع آخر')} actions={<Button variant="secondary" size="sm" iconStart={Download} onClick={() => toast.show({ tone: 'success', message: t('Bundle downloaded. No secrets in it.', 'نُزّلت الحزمة، ولا أسرار فيها.') })}>{t('Download bundle', 'تنزيل الحزمة')}</Button>}>
                <CodeBlock language="yaml" title="auton.config.yaml" code={EXPORT_YAML} maxLines={12} locale={lang} redact={['provider_key']} />
              </Section>
              <Dialog open={ask} onOpenChange={setAsk} locale={lang} title={t('Apply this plan?', 'تطبيق هذه الخطة؟')}
                description={t(`${count('apply')} apply now in draft and test. ${count('request')} go to Noura as requests. ${count('blocked')} blocked. ${count('drift')} left as live.`, `${count('apply')} تُطبَّق الآن في المسودة والاختبار، و${count('request')} تذهب إلى نورة طلبات، و${count('blocked')} محظور، و${count('drift')} يبقى كما هو حيًا.`)}
                confirmLabel={t('Apply plan', 'تطبيق الخطة')} pendingLabel={t('Applying', 'جارٍ التطبيق')}
                onConfirm={() => act(() => applyPlan(), (r) => t(`${r.applied} applied, ${r.requested} sent as requests. Recorded in the ledger.`, `طُبّق ${r.applied}، وأُرسل ${r.requested} طلبات، وسُجّل ذلك في السجل.`))} />
            </div>
          );
        }}
      </Async>
    </Frame>
  );
}

/** /fde/settings/environments: draft, test and production for this customer; production needs the customer admin (F10.9). */
export function FdeEnvironmentsPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const act = useAct();
  const { org } = useSession();
  const q = useApi(['fde', 'settings', org.id], () => getSettings(org.id));
  return (
    <Frame tab="environments">
      <Async q={q} what={{ en: 'environments', ar: 'البيئات' }}>
        {(d) => (
          <div className="flex flex-col gap-s6">
            <PageHeader description={<GrantNote />} factsEmptyText={t('Not set', 'غير محدد')} title={t('Environments', 'البيئات')} />
            <ul className="m-0 flex list-none flex-col p-0">
              {d.environments.map((e) => (
                <ListRow key={e.env} locale={lang} title={w.env[e.env]}
                  meta={[bi(e.scope), ...(e.approvedBy ? [t(`Approved by ${bi(e.approvedBy)}`, `اعتمدتها ${bi(e.approvedBy)}`)] : []), ...(e.at ? [<RelativeTime key="a" date={e.at} locale={lang} tone="inherit" />] : [])]}
                  trailing={e.state === 'ready' ? <StatusText tone="success">{t('Ready', 'جاهزة')}</StatusText>
                    : e.state === 'pending' ? <StatusText tone="neutral">{t('Waiting for Noura', 'بانتظار نورة')}</StatusText>
                    : <TextButton onClick={() => act(() => setUpEnvironment(e.env), e.env === 'production' ? t('Sent to Noura to approve.', 'أُرسلت إلى نورة للاعتماد.') : t('Environment ready.', 'البيئة جاهزة.'))}>{e.env === 'production' ? t('Ask Noura to approve', 'طلب اعتماد نورة') : t('Set up', 'إعداد')}</TextButton>} />
              ))}
            </ul>
            <p className="m-0 text-caption text-fg-tertiary">{t('Production is created only after the customer admin approves it.', 'لا تُنشأ بيئة الإنتاج إلا بعد اعتماد مسؤول العميل.')}</p>
          </div>
        )}
      </Async>
    </Frame>
  );
}
