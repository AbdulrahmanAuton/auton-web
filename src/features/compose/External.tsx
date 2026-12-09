import { useState } from 'react';
import { useParams } from 'react-router';
import { Dialog, DiffView, Field, IdText, InlineAlert, Link, ListRow, Money, PageHeader, Radio, RelativeTime, StatusText } from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { checkCard, getExternal } from './api';
import type { ExternalAgent } from './types';
import { Facts, Section, useAct, useNames } from './ui';

type TaskState = ExternalAgent['tasks'][number]['state'];

function CheckCardDialog({ x, onClose }: { x: ExternalAgent; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const n = useNames();
  const act = useAct();
  const [allow, setAllow] = useState<'no' | 'yes'>('no');
  const fresh = x.skills.filter((s) => s.isNew);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} size="lg" locale={lang} title={t(`Check the new card for ${n.agent(x.agentId)}`, `فحص البطاقة الجديدة لـ ${n.agent(x.agentId)}`)}
      description={t(`${x.cardChange!.held} calls are held until you confirm.`, `${x.cardChange!.held} طلبات معلّقة حتى تؤكد.`)}
      confirmLabel={t('Confirm and release calls', 'التأكيد وإطلاق الطلبات')} pendingLabel={t('Confirming', 'جارٍ التأكيد')}
      onConfirm={async () => { await act(() => checkCard(x.agentId, allow === 'yes'), t('Card confirmed. Held calls released.', 'أُكدت البطاقة وأُطلقت الطلبات المعلّقة.')); onClose(); }}>
      <div className="flex flex-col gap-s5">
        <DiffView before={x.cardChange!.before} after={x.cardChange!.after} labels={{ before: t('Checked card', 'البطاقة المفحوصة'), after: t('New card', 'البطاقة الجديدة') }}
          fields={[{ key: 'version', label: t('Version', 'الإصدار') }, { key: 'skills', label: t('Skills', 'المهارات') }, { key: 'endpoint', label: t('Address', 'العنوان') }, { key: 'key', label: t('Signing key', 'مفتاح التوقيع') }]} />
        {fresh.length > 0 && (
          <Field as="group" label={t(`Allow ${fresh.map((s) => s.name.en).join(', ')}?`, `السماح بـ ${fresh.map((s) => s.name.ar).join('، ')}؟`)} hint={t('Skills that write are refused at the gateway either way.', 'المهارات التي تكتب تُرفض في البوابة في كل الأحوال.')}>
            <Radio value={allow} onValueChange={(v) => setAllow(v as 'no' | 'yes')} options={[{ value: 'no', label: t('Keep it blocked', 'إبقاؤها محجوبة') }, { value: 'yes', label: t('Allow it', 'السماح بها') }]} />
          </Field>
        )}
      </div>
    </Dialog>
  );
}

export function ExternalPage() {
  const { id = '' } = useParams();
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const { user, has } = useSession();
  const q = useApi(['compose', 'external', id], () => getExternal(id));
  const [check, setCheck] = useState(false);
  const title = n.agent(id) || t('External agent', 'وكيل خارجي');
  const stateWord: Record<TaskState, [string, string, 'neutral' | 'warning' | 'danger' | 'success' | 'muted']> = {
    submitted: ['Sent', 'أُرسلت', 'neutral'], working: ['Working', 'قيد العمل', 'neutral'], 'input-required': ['Needs input', 'تحتاج مدخلات', 'warning'],
    'auth-required': ['Needs sign-in', 'تحتاج تسجيل دخول', 'warning'], completed: ['Completed', 'اكتملت', 'success'], failed: ['Failed', 'تعثّرت', 'danger'], canceled: ['Cancelled', 'أُلغيت', 'muted'],
  };
  return (
    <Shell title={title} breadcrumbs={[{ label: t('Linked agents', 'الوكلاء المرتبطون'), href: '/build/linked' }, { label: t('External agents', 'الوكلاء الخارجيون'), href: '/build/linked/external' }, { label: title }]}>
      <Async q={q} what={{ en: 'this external agent', ar: 'هذا الوكيل الخارجي' }}>
        {(x) => {
          const canCheck = x.ownerId === user?.id || x.reviewerId === user?.id || has('admin');
          const days = Math.round((new Date(x.expiresAt).getTime() - Date.now()) / 864e5);
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader kind={{ label: t('External agents', 'الوكلاء الخارجيون'), href: '/build/linked/external' }} title={title}
                description={t(`Built by ${x.vendor}. Its behaviour is set there and can't be edited in Auton.`, `بناه ${x.vendor}، ويُحدَّد سلوكه هناك ولا يُعدّل في أوتون.`)}
                facts={[
                  { label: t('Owner', 'المالك'), value: n.person(x.ownerId) },
                  { label: t('Reviewer', 'المراجِع'), value: n.person(x.reviewerId) },
                  { label: t('Deputy', 'النائب'), value: n.person(x.deputyId) },
                  { label: t('Card', 'البطاقة'), value: x.signature === 'verified' ? <StatusText tone="success">{t('Signed', 'موقّعة')}</StatusText> : x.signature === 'expired' ? <StatusText tone="danger">{t('Signature expired', 'انتهى التوقيع')}</StatusText> : <StatusText tone="danger">{t('Not signed', 'غير موقّعة')}</StatusText> },
                ]} />
              {x.cardChange && <InlineAlert tone="warning" locale={lang} message={t(`The card changed. ${x.cardChange.held} new calls are held until it is checked.`, `تغيّرت البطاقة، وعُلّقت ${x.cardChange.held} طلبات جديدة حتى تُفحص.`)}
                action={canCheck ? { label: t('Check the card', 'فحص البطاقة'), onSelect: () => setCheck(true) } : undefined} />}
              {!x.cardChange && days <= 30 && <InlineAlert tone="warning" locale={lang} message={t(`The signature ends in ${days} days. New calls are held after that until ${x.vendor} signs again.`, `ينتهي التوقيع بعد ${days} يومًا، وتُعلّق الطلبات الجديدة بعده حتى يوقّع ${x.vendor} من جديد.`)} />}

              <Section first title={t('Signed card', 'البطاقة الموقّعة')} id="card">
                <Facts rows={[
                  [t('Issuer', 'المُصدر'), x.issuer],
                  [t('Signing key', 'مفتاح التوقيع'), <IdText key="k" value={x.keyId} locale={lang} />],
                  [t('Signed', 'تاريخ التوقيع'), <RelativeTime key="s" date={x.signedAt} locale={lang} />],
                  [t('Expires', 'ينتهي'), <RelativeTime key="e" date={x.expiresAt} locale={lang} />],
                  [t('Card address', 'عنوان البطاقة'), <bdi key="u" dir="ltr" className="break-all font-mono text-body-sm">{x.cardUrl}</bdi>],
                ]} />
              </Section>

              <Section title={t('Skills', 'المهارات')} id="skills" count={x.skills.length}>
                <ul className="m-0 flex list-none flex-col p-0">
                  {x.skills.map((s) => (
                    <ListRow key={s.id} locale={lang} title={bi(s.name)} meta={[<IdText key="i" value={s.id} copyable={false} locale={lang} />]}
                      trailing={s.isNew ? <StatusText tone="warning">{t('New, held', 'جديدة، معلّقة')}</StatusText> : s.allowed ? <StatusText tone="success">{t('Allowed', 'مسموح')}</StatusText> : <StatusText tone="muted">{t('Not allowed', 'غير مسموح')}</StatusText>} />
                  ))}
                </ul>
              </Section>

              <Section title={t('Mandate', 'التفويض')} id="mandate">
                <Facts rows={[
                  [t('Commitments', 'الالتزامات'), bi(x.mandate.commitments)],
                  [t('Writes', 'الكتابة'), bi(x.mandate.writes)],
                  [t('Data it receives', 'البيانات التي يتلقاها'), bi(x.mandate.data)],
                  [t('Spend per task', 'الإنفاق لكل مهمة'), <Money key="m" amount={x.mandate.spendPerTask} locale={lang} />],
                  [t('Timeout', 'المهلة'), t(`${x.timeoutMinutes} min, then the task is cancelled`, `${x.timeoutMinutes} دقيقة، ثم تُلغى المهمة`)],
                  [t('Traffic', 'الحركة'), x.inbound ? t('Outgoing and incoming, through the main gateway', 'صادرة وواردة عبر البوابة الرئيسية') : t('Outgoing only, through the main gateway', 'صادرة فقط عبر البوابة الرئيسية')],
                ]} />
              </Section>

              <Section title={t('Tasks', 'المهام')} id="tasks" count={x.tasks.length}>
                <ul className="m-0 flex list-none flex-col p-0">
                  {x.tasks.map((k) => { const [en, ar, tone] = stateWord[k.state]; return (
                    <ListRow key={k.id} locale={lang} title={bi(k.skill)}
                      meta={[<IdText key="i" value={k.taskId} locale={lang} />, ...(k.note ? [bi(k.note)] : []), <RelativeTime key="a" date={k.at} locale={lang} tone="inherit" />]}
                      trailing={<span className="inline-flex items-center gap-s4"><StatusText tone={tone}>{t(en, ar)}</StatusText><Link href={`/runs/${k.runId}`}>{t('Run', 'التشغيل')}</Link></span>} />); })}
                </ul>
              </Section>
              {check && x.cardChange && <CheckCardDialog x={x} onClose={() => setCheck(false)} />}
            </div>
          );
        }}
      </Async>
    </Shell>
  );
}
