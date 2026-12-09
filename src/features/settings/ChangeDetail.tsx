import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button, ChangeReview, Dialog, Field, Link, Textarea, TextButton, useToast, type Change } from '@auton/ui';
import { useSession } from '../../app/session';
import { person } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import * as api from './api';
import type { ChangeRecord } from './types';
import { Block, SettingsPage, areaPath, useApprovers, useInvalidate, useLocalize } from './ui';
import { useChangeStatus } from './Changes';

/** P12.2, P12.4, P12.7, P12.8, P12.11, P12.12, D32: one change, approved or declined by a second person. */
export function ChangeDetailPage() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const q = useApi(['settings', 'change', id], () => api.getChange(id));
  return (
    <SettingsPage id="changes" title={q.data ? bi(q.data.title) : t('Change', 'التغيير')} loading={q.isLoading}
      bare crumbs={[{ label: t('Changes', 'التغييرات'), href: '/settings/changes' }, { label: id }]}>
      <Async q={q} what={{ en: 'change', ar: 'التغيير' }}>{(c) => <Detail c={c} />}</Async>
    </SettingsPage>
  );
}

function Detail({ c }: { c: ChangeRecord }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const L = useLocalize();
  const nav = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidate();
  const status = useChangeStatus();
  const approvers = useApprovers();
  const { user, has } = useSession();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const isAuthor = user?.id === c.authorId;
  const isAdmin = has('admin');
  const canDecide = isAdmin || (approvers.single && user?.id === approvers.list[0]?.id);
  const fdeRequest = c.origin === 'fde';

  const change: Change = {
    id: c.id, title: bi(c.title), author: { name: bi(person(c.authorId)?.name ?? { en: '', ar: '' }) }, at: c.at,
    before: L.values(c.before), after: L.values(c.after), fields: L.fields(c.fields), theirs: c.theirs ? L.values(c.theirs) : undefined,
    impact: L.impact(c.impact), simulation: c.simulation ? bi(c.simulation) : undefined,
    environment: c.environment === 'production' ? t('Production', 'الإنتاج') : c.environment === 'test' ? t('Test', 'الاختبار') : t('All environments', 'كل البيئات'),
  };
  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try { await fn(); invalidate(); toast.show({ tone: 'success', message }); }
    catch { toast.show({ tone: 'danger', message: t('Could not do that. Nothing changed.', 'تعذّر ذلك ولم يتغير شيء.') }); }
    finally { setBusy(false); }
  };
  const s = status(c);
  const decidedBy = c.decidedById ? bi(person(c.decidedById)?.name ?? { en: '', ar: '' }) : '';
  const stateText = c.state === 'applied' && decidedBy ? t(`In force, version ${c.version}. Approved by ${decidedBy}`, `سارٍ، الإصدار ${c.version}. اعتمده ${decidedBy}`) : s.text;
  const pending = c.state === 'pending-approval';

  return (
    <div className="flex flex-col gap-s6">
      <ChangeReview
        change={change} kind="settings" state={c.state} layout="page" locale={lang}
        requiresSecondApproval={pending || c.state === 'out-of-date'}
        viewerIsAuthor={isAuthor || !canDecide}
        source={fdeRequest ? 'fde' : c.origin === 'repository' ? 'code' : 'admin'}
        stateText={stateText}
        alertText={c.alert ? bi(c.alert) : c.state === 'out-of-date' ? t(`Settings moved to version ${c.baseVersion + 2} after this was requested. Ask for it again on the current version.`, `انتقلت الإعدادات إلى الإصدار ${c.baseVersion + 2} بعد طلبه. اطلبه مجددًا على الإصدار الحالي.`) : undefined}
        alertLink={c.state === 'failed' ? { label: t('See services', 'عرض الخدمات'), href: '/settings/enforcement' } : undefined}
        onPrimary={busy ? undefined : (o) => {
          if (c.state === 'drift') return run(() => api.resolveDrift(c.id, o.drift ?? 'live', user!.id), o.drift === 'code' ? t('Repository version in force.', 'إصدار المستودع ساري المفعول.') : t('Live settings kept.', 'أُبقيت الإعدادات الحية.'));
          if (pending) return run(() => api.approveChange(c.id, user!.id), t('Approved and in force everywhere.', 'اعتُمد وأصبح ساريًا في كل الخدمات.'));
          if (c.state === 'scheduled-skipped') return nav(areaPath(c.area));
          return undefined;
        }}
        onEdit={c.state === 'scheduled-skipped' ? () => nav(areaPath(c.area)) : undefined}
        onCancelSchedule={isAdmin ? () => run(() => api.cancelSchedule(c.id), t('Schedule cancelled.', 'أُلغيت الجدولة.')) : undefined}
        onRollBack={isAdmin && c.version ? () => nav(`/settings/changes?tab=history&rollback=${c.version! - 1}`) : undefined}
      />

      {pending && (
        <div className="flex flex-wrap items-center gap-s4">
          {!isAuthor && canDecide && <Button variant="secondary" onClick={() => setDeclining(true)}>{t('Decline', 'رفض')}</Button>}
          {isAuthor && <TextButton tone="muted" onClick={() => run(() => api.withdrawChange(c.id), t('Change withdrawn.', 'سُحب التغيير.'))}>{t('Withdraw change', 'سحب التغيير')}</TextButton>}
          {c.approverId && (
            <span className="text-body-sm text-fg-secondary">
              {t(`Asked ${bi(person(c.approverId)?.name ?? { en: '', ar: '' })}`, `طُلب من ${bi(person(c.approverId)?.name ?? { en: '', ar: '' })}`)}
            </span>
          )}
        </div>
      )}

      {(c.reason || c.declineReason || c.evidence?.length) && (
        <Block title={t('Reason and evidence', 'السبب والأدلة')}>
          {c.reason && <p className="m-0 max-w-[68ch] text-body text-fg-primary"><bdi dir="auto">{bi(c.reason)}</bdi></p>}
          {c.declineReason && <p className="m-0 max-w-[68ch] text-body text-fg-primary">{t(`Declined by ${decidedBy}: `, `رفضه ${decidedBy}: `)}<bdi dir="auto">{bi(c.declineReason)}</bdi></p>}
          {c.evidence?.map((e) => <Link key={e.href} href={e.href}>{bi(e.label)}</Link>)}
        </Block>
      )}

      {declining && (
        <Dialog open onOpenChange={(o) => { if (!o) setDeclining(false); }} locale={lang} title={t('Decline this change?', 'رفض هذا التغيير؟')}
          description={t(`${bi(person(c.authorId)?.name ?? { en: '', ar: '' })} sees your reason.`, `يرى ${bi(person(c.authorId)?.name ?? { en: '', ar: '' })} سببك.`)}
          confirmLabel={t('Decline', 'رفض')} confirmDisabled={!reason.trim()}
          onConfirm={() => run(() => api.declineChange(c.id, user!.id, reason.trim()), t('Change declined.', 'رُفض التغيير.'))}>
          <Field label={t('Reason', 'السبب')} locale={lang}><Textarea rows={3} value={reason} dir="auto" onChange={(e) => setReason(e.target.value)} /></Field>
        </Dialog>
      )}
    </div>
  );
}
