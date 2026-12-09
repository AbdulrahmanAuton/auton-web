import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button, ChangeReview, Dialog, Field, Textarea, TextButton, useToast, type ChangeState } from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { decideChange, getChange } from './api';
import { Page, useCanAct, useNames, useRefresh, useWords } from './shared';

/** A4.6, A4.10, A4.11, P1.5: second admin reviews a policy change; the author can withdraw; a change returns when the policy moved meanwhile. */
export function PolicyChangeScreen() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const toast = useToast();
  const refresh = useRefresh();
  const name = useNames();
  const w = useWords();
  const { canAct, me } = useCanAct();
  const q = useApi(['registry-change', id], () => getChange(id));
  const [decline, setDecline] = useState(false);
  const [reason, setReason] = useState('');
  const title = q.data ? bi(q.data.change.title) : t('Policy change', 'تغيير سياسة');
  return (
    <Page title={title} width="reading" breadcrumbs={[{ label: t('Policies', 'السياسات'), href: '/admin/policies' }, { label: title, loading: q.isLoading }]}>
      <Async q={q} what={{ en: 'this change', ar: 'هذا التغيير' }}>
        {({ change: c }) => {
          const author = c.authorId === me;
          const state: ChangeState = c.state === 'pending' ? 'pending-approval' : c.state === 'returned' ? 'out-of-date' : c.state === 'approved' ? 'applied' : c.state === 'declined' ? 'declined' : 'closed';
          const stateText = c.state === 'pending' ? t(`Waiting for ${name(c.approverId)} to approve`, `بانتظار موافقة ${name(c.approverId)}`)
            : c.state === 'returned' ? t('Returned to the author: the rule changed since it was sent', 'أُعيد إلى كاتبه: تغيّرت القاعدة بعد إرساله')
              : c.state === 'withdrawn' ? t(`Withdrawn by ${name(c.authorId)}`, `سحبه ${name(c.authorId)}`) : undefined;
          const show = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'ceiling' && typeof v === 'string' && v in w.autonomy ? w.autonomy[v as keyof typeof w.autonomy] : typeof v === 'string' ? (/^p_/.test(v) ? name(v) : v) : v && typeof v === 'object' && 'en' in v ? bi(v as { en: string; ar: string }) : v]));
          const done = async (msg: string) => { await refresh('registry-change', 'registry-policies'); toast.show({ tone: 'success', message: msg }); };
          return (
            <div className="flex flex-col gap-s5">
              <ChangeReview kind="policy" state={state} stateText={stateText} requiresSecondApproval viewerIsAuthor={author} locale={lang}
                alertText={c.state === 'returned' ? t('Someone changed this rule after the request was sent. Open the rule, review both and send again.', 'عدّل أحدهم القاعدة بعد إرسال الطلب، فافتح القاعدة وراجع النسختين وأرسله مجددًا.') : undefined}
                alertLink={{ label: t('Open rule', 'فتح القاعدة'), href: `/admin/policies/rules/${c.ruleId}` }}
                change={{
                  id: c.id, title: bi(c.title), author: { name: name(c.authorId) }, at: c.at, environment: t('Production', 'الإنتاج'),
                  before: show(c.before), after: show(c.after),
                  fields: [{ key: 'approvers', label: t('Who approves', 'من يوافق') }, { key: 'due', label: t('Due in', 'المهلة') }, { key: 'escalate', label: t('Escalate to', 'يُصعَّد إلى') }, { key: 'ceiling', label: t('Most an agent may do', 'أقصى ما يفعله الوكيل') }]
                    .filter((f) => f.key in c.before || f.key in c.after),
                  impact: [{ kind: 'decisions', direction: 'affected', count: c.moves, text: t('waiting decisions move to the new approver', 'قرارات منتظرة تنتقل إلى المعتمِد الجديد') }],
                  simulation: bi(c.simulation),
                }}
                onEdit={() => nav(`/admin/policies/rules/${c.ruleId}`)}
                onPrimary={() => { if (!canAct || author) return; void decideChange(c.id, 'approve', me).then(() => done(t(`Approved. ${c.moves} waiting items moved; their first approvers were told.`, `تمت الموافقة، ونُقل ${c.moves} عناصر منتظرة وأُبلغ معتمدوها الأوائل.`))); }} />
              {c.state === 'pending' && canAct && (
                <div className="flex flex-wrap items-center gap-s3">
                  {author
                    ? <TextButton tone="muted" onClick={() => { void decideChange(c.id, 'withdraw', me).then(() => done(t('Change withdrawn.', 'سُحب التغيير.'))); }}>{t('Withdraw change', 'سحب التغيير')}</TextButton>
                    : <Button variant="secondary" onClick={() => setDecline(true)} data-open="decline">{t('Decline', 'رفض')}</Button>}
                </div>
              )}
              <Dialog open={decline} onOpenChange={setDecline} locale={lang} title={t('Decline this change?', 'رفض هذا التغيير؟')}
                description={t(`It returns to ${name(c.authorId)} with your reason.`, `يعود إلى ${name(c.authorId)} مع السبب.`)}
                confirmLabel={t('Decline change', 'رفض التغيير')} confirmDisabled={!reason.trim()}
                onConfirm={() => decideChange(c.id, 'decline', me).then(() => done(t('Change declined.', 'رُفض التغيير.')))}>
                <Field label={t('Reason', 'السبب')} locale={lang}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} dir="auto" autoGrow /></Field>
              </Dialog>
            </div>
          );
        }}
      </Async>
    </Page>
  );
}
