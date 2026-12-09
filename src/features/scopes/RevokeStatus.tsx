import { useState } from 'react';
import { useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Button, Dialog, Field, FactsRow, ImpactSummary, InlineAlert, Link, PageHeader, ProgressBar, RelativeTime, StatusText, Textarea, TextButton, useToast,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getRevoke, KEY, restoreRevoke, retryGateway } from './api';
import { RevokeState } from './Changes';
import { Section, useName, useRefresh, useWords, Who } from './parts';
import { forcedState } from '../../api/mock';

/** P9.4, P9.5, S22.7: where an emergency revoke is in force, who was told, and restore. */
export function RevokeStatus() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const name = useName();
  const refresh = useRefresh();
  const { has } = useSession();
  const { show: toast } = useToast();
  const { id = '' } = useParams();
  const q = useQuery({
    queryKey: [KEY, 'revoke', id, forcedState()],
    queryFn: () => getRevoke(id),
    refetchInterval: (query) => (query.state.data?.gateways.some((g) => g.state === 'pending') ? 500 : false),
  });
  const [restoring, setRestoring] = useState(false);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [retrying, setRetrying] = useState<string | null>(null);
  return (
    <Shell title={t('Revoke status', 'حالة الإلغاء')} breadcrumbs={[{ label: t('Access', 'الوصول') }, { label: t('Changes and revokes', 'التغييرات والإلغاءات'), href: '/access/changes?tab=revokes' }, { label: q.data ? bi(q.data.item) : '' }]}>
      <Async q={q} what={{ en: 'the revoke', ar: 'الإلغاء' }}>
        {(r) => {
          const done = r.gateways.filter((g) => g.state === 'in_force').length;
          const failed = r.gateways.filter((g) => g.state === 'failed').length;
          const pending = r.gateways.length - done - failed;
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader title={t(`${bi(r.item)} revoked`, `أُلغي ${bi(r.item)}`)}
                actions={has('admin') && !r.restoredAt ? <Button variant="secondary" onClick={() => { setTried(false); setReason(''); setRestoring(true); }}>{t('Restore', 'استعادة')}</Button> : undefined} />
              <div className="flex flex-wrap items-center gap-x-s4 gap-y-s1">
                <RevokeState r={r} />
                <span className="text-body-sm text-fg-secondary">{t(`By ${name(r.byId)}`, `بواسطة ${name(r.byId)}`)}</span>
                <RelativeTime date={r.at} locale={lang} className="text-body-sm text-fg-secondary" tone="inherit" />
              </div>
              {r.restoredAt && <InlineAlert message={t(`Restored by ${name(r.restoredById)}. Agents can use it again.`, `استعاده ${name(r.restoredById)}، ويمكن للوكلاء استخدامه مجددًا.`)} />}
              {failed > 0 && !r.restoredAt && <InlineAlert tone="danger" message={t(`Not confirmed at ${failed} gateway. Calls there are refused until it confirms.`, `لم يُؤكد في ${failed} بوابة، وتُرفض الطلبات عندها حتى التأكيد.`)} />}
              <div className="flex flex-col gap-s2">
                <ProgressBar value={done} max={r.gateways.length} tone={failed ? 'danger' : done === r.gateways.length ? 'success' : 'neutral'} label={t('In force at gateways', 'سارٍ في البوابات')} showCount locale={lang} />
                {(pending > 0 || failed > 0) && <span className="text-caption text-fg-secondary">{[pending ? t(`${pending} confirming`, `${pending} قيد التأكيد`) : '', failed ? t(`${failed} not confirmed`, `${failed} غير مؤكد`) : ''].filter(Boolean).join(t(', ', '، '))}</span>}
              </div>
              <FactsRow emptyText={t('Not set', 'غير محدد')} facts={[
                { label: t('Kind', 'النوع'), value: w.kindOne[r.itemKind] },
                { label: t('Scopes', 'النطاقات'), value: <span className="tabular-nums">{r.scopeIds.length}</span> },
                { label: t('Tokens cut', 'رموز أُلغيت'), value: <span className="tabular-nums">{r.tokensCut}</span> },
                { label: t('Agents', 'الوكلاء'), value: r.effect === 'pause' ? t('Paused', 'أُوقفت') : t('Running without it', 'تعمل دونه') },
              ]} />
              <Section id="reason" level={3} tag="h2" title={t('Reason', 'السبب')}>
                <p className="m-0 max-w-[68ch] text-body text-fg-primary"><bdi dir="auto">{bi(r.reason)}</bdi></p>
              </Section>
              <Section id="effect" level={3} tag="h2" title={t('Effect', 'الأثر')}>
                <ImpactSummary density="inline" heading={false} locale={lang} items={[
                  { kind: 'agents', direction: r.effect === 'pause' ? 'pause' : 'lose', count: r.agents },
                  { kind: 'runs', direction: r.effect === 'pause' ? 'pause' : 'stop', count: r.runs, text: t('stopped at their next step', 'توقفت عند خطوتها التالية') },
                  { kind: 'decisions', direction: 'affected', count: r.decisionsReturned, text: t('returned to their requesters', 'عادت إلى مقدّميها') },
                ]} />
              </Section>
              <Section id="told" level={3} tag="h2" title={t('Told', 'أُبلغ')} count={r.notified.length}>
                {r.notified.length ? (
                  <ul className="m-0 flex list-none flex-wrap gap-x-s6 gap-y-s3 p-0">{r.notified.map((p) => <li key={p}><Who id={p} detail={t('Agent owner', 'مالك وكيل')} /></li>)}</ul>
                ) : <p className="m-0 text-body-sm text-fg-secondary">{t('No agent owners affected.', 'لا مالكين متأثرين.')}</p>}
              </Section>
              <Section id="gw" level={3} tag="h2" title={t('Gateways', 'البوابات')} count={r.gateways.length}>
                <ul className="m-0 grid list-none grid-cols-1 gap-x-s7 p-0 min-[720px]:grid-cols-2" aria-live="polite">
                  {r.gateways.map((g) => (
                    <li key={g.id} className="flex min-h-11 items-center justify-between gap-s3 border-b border-default py-s2">
                      <span className="flex min-w-0 flex-col"><span className="truncate text-body-sm text-fg-primary">{bi(g.name)}</span><span className="text-caption text-fg-tertiary"><bdi dir="ltr">{g.region}</bdi></span></span>
                      <span className="flex items-center gap-s3">
                        {g.state === 'in_force' && <StatusText tone="success" detail={g.at ? <RelativeTime date={g.at} locale={lang} tone="inherit" /> : undefined}>{t('In force', 'سارٍ')}</StatusText>}
                        {g.state === 'pending' && <StatusText live>{t('Confirming', 'قيد التأكيد')}</StatusText>}
                        {g.state === 'failed' && (<>
                          <StatusText tone="danger">{t('Not confirmed', 'غير مؤكد')}</StatusText>
                          <TextButton disabled={retrying === g.id} onClick={async () => { setRetrying(g.id); try { await retryGateway(r.id, g.id); refresh(); toast({ message: t('In force at every gateway', 'سارٍ في كل البوابات'), tone: 'success' }); } finally { setRetrying(null); } }}>{retrying === g.id ? t('Retrying', 'جارٍ إعادة المحاولة') : t('Retry', 'إعادة المحاولة')}</TextButton>
                        </>)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
              <p className="m-0 text-caption text-fg-tertiary"><Link href="/access/changes?tab=ledger">{t('Recorded in the ledger', 'مسجّل في السجل')}</Link></p>
              <Dialog open={restoring} onOpenChange={setRestoring} locale={lang} title={t(`Restore ${bi(r.item)}?`, `استعادة ${bi(r.item)}؟`)}
                description={t(`Puts it back in the ${r.scopeIds.length} scopes it was removed from. Paused agents stay paused until their owners resume them.`, `يعيده إلى ${r.scopeIds.length} من النطاقات التي أُزيل منها، وتبقى الوكلاء المتوقفة حتى يستأنفها مالكوها.`)}
                confirmLabel={t('Restore', 'استعادة')}
                onConfirm={async () => { setTried(true); if (!reason.trim()) throw new Error('reason'); await restoreRevoke(r.id, { en: reason, ar: reason }); refresh(); toast({ message: t('Restored. Owners are told.', 'استُعيد، وأُبلغ المالكون.'), tone: 'success' }); }}>
                <Field label={t('Reason', 'السبب')} error={tried && !reason.trim() ? t('Give a reason.', 'اكتب السبب.') : undefined} locale={lang}>
                  <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
                </Field>
              </Dialog>
            </div>
          );
        }}
      </Async>
    </Shell>
  );
}
