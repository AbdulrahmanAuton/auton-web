import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Rocket } from 'lucide-react';
import {
  Button, DataTable, Dialog, DiffView, Field, InlineAlert, Link, ListRow, PageHeader, Radio, RelativeTime, Select, StatusText, Textarea,
  type DataTableColumn, type StatusTone,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getRelease, listAgents, listReleases, packageRelease, rebaseRelease, requestReleaseApproval, rollBack, withdrawRelease } from './api';
import type { Release, ReleaseStatus } from './types';
import { AgentName, FdeShell, GrantNote, Section, useAct, useAgentName } from './ui';

function useReleaseStatus() {
  const t = useT();
  return (s: ReleaseStatus): [string, StatusTone] => ({
    draft: [t('Packaged, not requested', 'مُجهّز، لم يُطلب'), 'neutral'],
    pending: [t('Waiting for approval', 'بانتظار الاعتماد'), 'neutral'],
    approved: [t('Approved', 'معتمد'), 'success'],
    voided: [t('Approval voided', 'أُلغي الاعتماد'), 'warning'],
    live: [t('Live', 'يعمل'), 'success'],
    refused: [t('Refused, older base', 'مرفوض، أساس أقدم'), 'danger'],
    rolled_back: [t('Rolled back', 'رُجع عنه'), 'muted'],
    emergency: [t('Rolled back, waiting for confirmation', 'رُجع عنه، بانتظار التأكيد'), 'warning'],
  } as Record<ReleaseStatus, [string, StatusTone]>)[s];
}

const FIELDS = (t: (a: string, b: string) => string) => [
  { key: 'instructions', label: t('Instructions', 'التعليمات') }, { key: 'tools', label: t('Tools', 'الأدوات') }, { key: 'model', label: t('Model route', 'مسار النموذج') },
  { key: 'policy', label: t('Policy', 'السياسة') }, { key: 'threshold', label: t('Variance threshold', 'حد الفرق') }, { key: 'evals', label: t('Eval results', 'نتائج التقييم') },
];

/** /fde/releases: release bundles for this customer and their approval state (F7). */
export function ReleasesPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const act = useAct();
  const st = useReleaseStatus();
  const an = useAgentName();
  const { org } = useSession();
  const q = useApi(['fde', 'releases', org.id], () => listReleases(org.id));
  const agents = useApi(['fde', 'agents', org.id], () => listAgents(org.id));
  const [pack, setPack] = useState(false);
  const [agentId, setAgentId] = useState('');
  const [noEvals, setNoEvals] = useState(false);
  const cols: DataTableColumn<Release>[] = [
    { id: 'agent', header: t('Agent', 'الوكيل'), width: 230, list: 'title', sortValue: (r) => an(r.agentId), cell: (r) => <AgentName id={r.agentId} /> },
    { id: 'version', header: t('Version', 'الإصدار'), width: 150, list: 'meta', cell: (r) => <span className="tabular-nums">{t(`${r.version} on ${r.base}`, `${r.version} على ${r.base}`)}</span> },
    { id: 'status', header: t('Status', 'الحالة'), width: 280, list: 'trailing', sortValue: (r) => r.status, cell: (r) => { const [l, tone] = st(r.status); return <StatusText tone={tone}>{l}</StatusText>; } },
    { id: 'approver', header: t('Approver', 'المعتمِد'), width: 160, list: 'meta', cell: (r) => bi(r.approver) },
    { id: 'when', header: t('Requested', 'تاريخ الطلب'), width: 130, list: 'none', sortValue: (r) => r.requestedAt ?? '', cell: (r) => (r.requestedAt ? <RelativeTime date={r.requestedAt} locale={lang} tone="inherit" /> : <span className="text-fg-tertiary">{t('Not yet', 'لم يُطلب')}</span>) },
  ];
  return (
    <FdeShell title={t('Releases', 'الإصدارات')}>
      <PageHeader title={t('Releases', 'الإصدارات')} actions={<Button variant="primary" onClick={() => { setPack(true); setNoEvals(false); }}>{t('Package release', 'تجهيز إصدار')}</Button>} />
      <GrantNote />
      <div className="mt-s5">
        <Async q={q} what={{ en: 'releases', ar: 'الإصدارات' }} isEmpty={(d) => d.length === 0}
          empty={{ kind: 'first-use', icon: Rocket, title: t('No releases yet', 'لا إصدارات بعد'), description: t('Package an agent with its eval results for the customer admin to approve.', 'جهّز وكيلًا مع نتائج تقييمه ليعتمده مسؤول العميل.'), action: { label: t('Package release', 'تجهيز إصدار'), onSelect: () => setPack(true) } }}>
          {(list) => <DataTable label={t('Releases', 'الإصدارات')} locale={lang} columns={cols} rows={list} getRowId={(r) => r.id} rowLabel={(r) => `${an(r.agentId)} ${r.version}`} rowHref={(r) => `/fde/releases/${r.id}`} paging="none" />}
        </Async>
      </div>
      <Dialog open={pack} onOpenChange={setPack} locale={lang} title={t('Package release', 'تجهيز إصدار')}
        description={t('The bundle holds the agent, instructions, tools, model route, policy and eval results.', 'تضم الحزمة الوكيل والتعليمات والأدوات ومسار النموذج والسياسة ونتائج التقييم.')}
        alert={noEvals ? { tone: 'danger', message: t('No eval results for this agent. Run its evals first.', 'لا نتائج تقييم لهذا الوكيل. شغّل تقييمه أولًا.'), action: { label: t('Open evals', 'فتح التقييم'), href: '/fde/evals' } } : undefined}
        confirmLabel={t('Package', 'تجهيز')} confirmDisabled={!agentId} pendingLabel={t('Packaging', 'جارٍ التجهيز')}
        onConfirm={async () => {
          try { const id = await act(() => packageRelease(org.id, agentId), t('Release packaged.', 'جُهّز الإصدار.'), { silentError: true }); if (id) nav(`/fde/releases/${id}`); }
          catch (e) { if (e instanceof ApiError && e.kind === 'conflict') setNoEvals(true); throw e; }
        }}>
        <Field label={t('Agent', 'الوكيل')} loading={agents.isLoading}>
          <Select value={agentId} onChange={(e) => { setAgentId(e.target.value); setNoEvals(false); }} placeholder={t('Choose', 'اختر')} width="full">
            {(agents.data ?? []).filter((a) => a.status !== 'published').map((a) => <option key={a.id} value={a.id}>{bi(a.name)} {a.version}</option>)}
          </Select>
        </Field>
      </Dialog>
    </FdeShell>
  );
}

/** /fde/releases/:id: bundle and what changed, approval request, voided approval, older base refused, rollback with checks and emergency rollback (F7.1 to F7.7, D35 stand-in). */
export function ReleasePage() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const act = useAct();
  const st = useReleaseStatus();
  const an = useAgentName();
  const q = useApi(['fde', 'release', id], () => getRelease(id));
  const [rb, setRb] = useState(false);
  const [mode, setMode] = useState<'normal' | 'emergency'>('normal');
  const [reason, setReason] = useState('');
  const [rbErr, setRbErr] = useState<string>();
  const title = q.data ? `${an(q.data.agentId)} ${q.data.version}` : t('Release', 'الإصدار');

  return (
    <FdeShell title={title} breadcrumbs={[{ label: t('Releases', 'الإصدارات'), href: '/fde/releases' }, { label: title }]}>
      <Async q={q} what={{ en: 'this release', ar: 'هذا الإصدار' }}>
        {(r) => {
          const [label, tone] = st(r.status);
          const failed = r.rollbackChecks.filter((c) => !c.ok);
          const prevVersion = r.base;
          const primary = r.status === 'draft' || r.status === 'voided'
            ? <Button variant="primary" onClick={() => act(() => requestReleaseApproval(r.id), t(`Sent to ${bi(r.approver)} for approval.`, `أُرسل إلى ${bi(r.approver)} للاعتماد.`))}>{r.status === 'voided' ? t('Request approval again', 'طلب الاعتماد مجددًا') : t('Request approval', 'طلب الاعتماد')}</Button>
            : r.status === 'refused'
              ? <Button variant="primary" onClick={() => act(() => rebaseRelease(r.id), t(`Rebuilt on ${r.live}. Run evals before requesting approval.`, `أُعيد البناء على ${r.live}. شغّل التقييم قبل طلب الاعتماد.`))}>{t(`Rebuild on ${r.live}`, `إعادة البناء على ${r.live}`)}</Button>
              : r.status === 'pending'
                ? <Button variant="secondary" onClick={() => act(() => withdrawRelease(r.id), t('Request withdrawn.', 'سُحب الطلب.'))}>{t('Withdraw request', 'سحب الطلب')}</Button>
                : r.status === 'live'
                  ? <Button variant="danger" onClick={() => { setRb(true); setMode(failed.length ? 'emergency' : 'normal'); }}>{t(`Roll back to ${prevVersion}`, `الرجوع إلى ${prevVersion}`)}</Button>
                  : undefined;
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader kind={{ label: t('Releases', 'الإصدارات'), href: '/fde/releases' }} title={<AgentName id={r.agentId} size="md" name={`${an(r.agentId)} ${r.version}`} />}
                facts={[
                  { label: t('Status', 'الحالة'), value: <StatusText tone={tone} detail={r.status === 'pending' && r.requestedAt ? <span>{t('since', 'منذ')} <RelativeTime date={r.requestedAt} locale={lang} tone="inherit" /></span> : undefined}>{label}</StatusText> },
                  { label: t('Built on', 'مبني على'), value: r.base, numeric: true },
                  { label: t('Live now', 'العامل الآن'), value: r.live, numeric: true },
                  { label: t('Approver', 'المعتمِد'), value: bi(r.approver) },
                  { label: t('Eval results', 'نتائج التقييم'), value: r.evalRunId ? <Link href="/fde/evals/ev_invoice">{r.evalPassed}</Link> : <StatusText tone="danger">{t('Missing', 'غير موجودة')}</StatusText> },
                ]}
                actions={primary} />
              <GrantNote />

              {r.status === 'pending' && <InlineAlert tone="neutral" locale={lang} message={t(`Waiting on ${bi(r.approver)}. Any change to the bundle voids the approval.`, `بانتظار ${bi(r.approver)}. أي تغيير على الحزمة يُلغي الاعتماد.`)} />}
              {r.status === 'voided' && <InlineAlert tone="warning" locale={lang} message={t(`Approval voided: ${bi(r.voidedBecause!).toLowerCase()} Request approval again.`, `أُلغي الاعتماد: ${bi(r.voidedBecause!)} اطلب الاعتماد مجددًا.`)} />}
              {r.status === 'refused' && <InlineAlert tone="danger" locale={lang} message={t(`Refused: ${bi(r.refusedBecause!).toLowerCase()}`, `مرفوض: ${bi(r.refusedBecause!)}`)} />}
              {r.status === 'emergency' && r.emergency && <InlineAlert tone="warning" locale={lang} message={t(`Rolled back at ${new Date(r.emergency.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. ${bi(r.approver)} was told and must confirm.`, `رُجع عنه الساعة ${new Date(r.emergency.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. أُبلغ ${bi(r.approver)} ويجب أن يؤكد.`)} />}
              {!r.evalRunId && r.status !== 'refused' && <InlineAlert tone="danger" locale={lang} message={t('No eval results in this bundle. Run evals first.', 'لا نتائج تقييم في هذه الحزمة. شغّل التقييم أولًا.')} action={{ label: t('Open evals', 'فتح التقييم'), href: '/fde/evals' }} />}

              <Section first id="bundle" title={t('What changed', 'ما الذي تغيّر')}>
                <DiffView before={r.previous} after={r.bundle} title={r.status === 'refused' ? t(`${r.live} live to your ${r.version}`, `${r.live} العامل مقابل ${r.version} لديك`) : t(`${r.base} to ${r.version}`, `من ${r.base} إلى ${r.version}`)} fields={FIELDS(t)} collapseUnchanged locale={lang}
                  labels={{ before: r.status === 'refused' ? t(`Live ${r.live}`, `العامل ${r.live}`) : t(`Release ${r.base}`, `الإصدار ${r.base}`), after: t(`This bundle ${r.version}`, `هذه الحزمة ${r.version}`) }} />
              </Section>

              {r.status === 'live' && r.rollbackChecks.length > 0 && (
                <Section id="rollback" title={t(`Rolling back to ${prevVersion}`, `الرجوع إلى ${prevVersion}`)}>
                  <ul className="m-0 flex list-none flex-col p-0">
                    {r.rollbackChecks.map((c) => <ListRow key={c.id} locale={lang} title={bi(c.label)} meta={c.detail ? [bi(c.detail)] : undefined} trailing={c.ok ? <StatusText tone="success">{t('Available', 'متاح')}</StatusText> : <StatusText tone="danger">{t('No longer available', 'لم يعد متاحًا')}</StatusText>} />)}
                  </ul>
                </Section>
              )}

              <Dialog open={rb} onOpenChange={(o) => { setRb(o); setRbErr(undefined); }} locale={lang} tone="danger"
                title={t(`Roll back ${an(r.agentId)} to ${prevVersion}?`, `الرجوع بـ${an(r.agentId)} إلى ${prevVersion}؟`)}
                description={t(`Production runs ${prevVersion} from the next run. Runs in progress finish on ${r.version}.`, `يعمل الإنتاج بالإصدار ${prevVersion} من التشغيل التالي، وتكتمل العمليات الجارية على ${r.version}.`)}
                alert={rbErr ? { tone: 'danger', message: rbErr } : failed.length ? { tone: 'warning', message: t(`${failed.length} things ${prevVersion} needs are no longer available. It will run without them.`, `${failed.length} مما يحتاجه ${prevVersion} لم يعد متاحًا، وسيعمل دونها.`) } : undefined}
                confirmLabel={mode === 'emergency' ? t('Roll back now', 'الرجوع الآن') : t('Request rollback', 'طلب الرجوع')} pendingLabel={t('Rolling back', 'جارٍ الرجوع')}
                onConfirm={async () => {
                  if (mode === 'emergency' && reason.trim().length < 5) { setRbErr(t('Say what is wrong in production.', 'اذكر ما الخلل في الإنتاج.')); throw new ApiError('error', 'invalid'); }
                  try {
                    await act(() => rollBack(r.id, { emergency: mode === 'emergency', reason }), mode === 'emergency' ? t(`Rolled back. ${bi(r.approver)} was told and must confirm.`, `تم الرجوع، وأُبلغ ${bi(r.approver)} ويجب أن يؤكد.`) : t(`Rollback sent to ${bi(r.approver)} for approval.`, `أُرسل طلب الرجوع إلى ${bi(r.approver)} للاعتماد.`), { silentError: true });
                  } catch (e) {
                    setRbErr(e instanceof ApiError && e.kind === 'conflict' ? t('Not rolled back: checks failed. Use an emergency rollback or fix them first.', 'لم يتم الرجوع: فشلت الفحوص. استخدم رجوع الطوارئ أو أصلحها أولًا.') : t("Couldn't roll back. Nothing changed. Try again.", 'تعذّر الرجوع ولم يتغير شيء. أعد المحاولة.'));
                    throw e;
                  }
                }}>
                <div className="flex flex-col gap-s4">
                  <Field label={t('How', 'الطريقة')} as="group">
                    <Radio value={mode} onValueChange={(v) => setMode(v as 'normal' | 'emergency')}
                      options={[
                        { value: 'normal', label: t(`Ask ${bi(r.approver)} to approve first`, `طلب اعتماد ${bi(r.approver)} أولًا`), disabled: failed.length > 0, hint: failed.length ? t('Needs every check to pass.', 'يتطلب نجاح كل الفحوص.') : undefined },
                        { value: 'emergency', label: t('Emergency: roll back now', 'طوارئ: الرجوع الآن'), hint: t(`${bi(r.approver)} is told at once and confirms afterwards.`, `يُبلَّغ ${bi(r.approver)} فورًا ويؤكد لاحقًا.`) },
                      ]} />
                  </Field>
                  {mode === 'emergency' && <Field label={t('What is wrong in production', 'ما الخلل في الإنتاج')} hint={t('Sent to the customer admin and recorded in the ledger.', 'يُرسل إلى مسؤول العميل ويُسجَّل في السجل.')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow /></Field>}
                </div>
              </Dialog>
            </div>
          );
        }}
      </Async>
    </FdeShell>
  );
}
