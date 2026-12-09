import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Field, InlineAlert, ListRow, Radio, RelativeTime, StatusText, Textarea, TextButton, Tooltip, useToast } from '@auton/ui';
import { useBi, useLang, useT } from '../../lib/i18n';
import { needsApproval, publish, withdrawApproval } from './api';
import type { Approval, Reach, Section as SectionId } from './types';
import { PartHeader, useDraft } from './Editor';
import { Section, issuesAr, useAct, useNames } from './ui';

/** Publish (B12, S13.2, S14.2, B14.2; D21 stand-in): checks first, admin approval when policy says so, all or nothing. */
export function PublishPage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const nav = useNavigate();
  const act = useAct();
  const toast = useToast();
  const { a, cat, issues, canEdit } = useDraft();
  const [reach, setReach] = useState<Reach>(a.reach);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const has = (s: SectionId) => issues.some((i) => i.section === s && i.blocker);
  const r = a.evalRun;
  const checks: { label: string; ok: boolean; detail?: string; fix: SectionId }[] = [
    { label: t('Owner accepted', 'قبل المالك'), ok: a.owner.state === 'accepted', detail: a.owner.state !== 'accepted' ? t(`${n.person(a.owner.ownerId)} has not accepted`, `لم يقبل ${n.person(a.owner.ownerId)}`) : undefined, fix: 'identity' },
    { label: t('Reviewer and deputy named', 'تحديد المراجع والنائب'), ok: !!a.reviewerId && !!a.deputyId && !a.reviewerLeft, fix: 'identity' },
    { label: t('Eval threshold met', 'تحقق حد الاختبار'), ok: !!r && r.state === 'done' && !r.outOfDate && r.passRate >= a.evalMin,
      detail: !r ? t('Not run yet', 'لم تُشغَّل بعد') : r.outOfDate ? t('Out of date. Run again', 'قديمة. أعد التشغيل') : r.state !== 'done' ? t(`${r.total - r.done} cases left`, `بقيت ${r.total - r.done} حالة`) : t(`${r.passRate}% · minimum ${a.evalMin}%`, `${r.passRate}% · الحد الأدنى ${a.evalMin}%`), fix: 'test' },
    { label: t('Guardrails on', 'الضوابط مفعّلة'), ok: a.guardrails.filter((g) => g.min !== 'off').every((g) => g.on), fix: 'guardrails' },
    { label: t('Budget set', 'تحديد الميزانية'), ok: a.budgetMonth > 0, fix: 'tools' },
    { label: t('Triggers valid', 'المشغّلات سليمة'), ok: !has('triggers'), fix: 'triggers' },
    { label: t('No withdrawn or out of scope tools', 'لا أدوات مسحوبة أو خارج النطاق'), ok: !has('tools'), fix: 'tools' },
    { label: t('Knowledge available', 'المعرفة متاحة'), ok: !has('knowledge'), fix: 'knowledge' },
    ...(a.type === 'workflow' ? [{ label: t('Every decision point has an approver', 'لكل نقطة قرار معتمِد'), ok: false, detail: t('Treasury over SAR 1M has no members', 'لا أعضاء في قاعدة الخزينة فوق مليون ريال'), fix: 'steps' as SectionId }] : []),
  ];
  const failing = checks.filter((c) => !c.ok).length;
  const approval = needsApproval(a, reach);
  const ap = a.approval;
  const reachOpts: { value: Reach; label: string; hint?: string }[] = [
    { value: 'me', label: t('Only me', 'أنا فقط') },
    { value: 'team', label: t(`My team, ${n.team(a.teamId)}`, `فريقي، ${n.team(a.teamId)}`), hint: a.risk === 'high' ? t('Needs admin approval: high risk tools', 'يحتاج موافقة المسؤول: أدوات عالية المخاطر') : undefined },
    { value: 'groups', label: t('Named groups', 'مجموعات محددة'), hint: t('Needs admin approval', 'يحتاج موافقة المسؤول') },
    { value: 'org', label: t('Whole organisation', 'المنظمة كلها'), hint: t('Needs admin approval', 'يحتاج موافقة المسؤول') },
  ];
  const go = async () => {
    setFailed(false);
    setBusy(true);
    try {
      const res = await act(() => publish(a.id, reach, note), (x) => (x.kind === 'published' ? t(`${x.version} is live for ${reachOpts.find((o) => o.value === reach)!.label}.`, `الإصدار ${x.version} يعمل الآن لـ${reachOpts.find((o) => o.value === reach)!.label}.`)
        : x.kind === 'pending' ? t('This draft already has a pending request. Showing it.', 'لهذه المسودة طلب قائم، وهذا هو.') : t('Approval requested.', 'طُلبت الموافقة.')));
      if (res) setNote('');
    } catch { setFailed(true); } finally { setBusy(false); }
  };
  const label = approval ? t('Request approval', 'طلب موافقة') : t('Publish', 'نشر');
  const primary = (
    <Button variant="primary" loading={busy} disabled={failing > 0 || !canEdit || ap?.state === 'pending'} onClick={go} data-open="publish">
      {failing ? t(`${failing} checks to fix`, `${issuesAr(failing)} بحاجة إلى إصلاح`) : label}
    </Button>
  );
  return (
    <>
      <PartHeader title={t(`Publish ${a.draftVersion}`, `نشر الإصدار ${a.draftVersion}`)}>
        {a.liveVersion && <p className="m-0 text-body-sm text-fg-secondary">{t(`${a.liveVersion} keeps running until this goes live.`, `يستمر الإصدار ${a.liveVersion} في العمل حتى ينشر هذا.`)}</p>}
      </PartHeader>

      {failed && <InlineAlert tone="danger" locale={lang} focusOnMount message={a.liveVersion ? t(`Publish failed: the gateway did not confirm. ${a.liveVersion} is still live.`, `تعذّر النشر: لم تؤكد البوابة. ما زال الإصدار ${a.liveVersion} يعمل.`) : t('Publish failed: the gateway did not confirm. Nothing went live.', 'تعذّر النشر: لم تؤكد البوابة، ولم يُنشر شيء.')}
        action={{ label: t('Try again', 'إعادة المحاولة'), onSelect: go }} />}
      {ap && <ApprovalState ap={ap} onWithdraw={() => act(() => withdrawApproval(a.id), t('Request withdrawn. The draft stays unpublished.', 'سُحب الطلب وبقيت المسودة غير منشورة.'))} onResend={go} />}

      <Field as="group" label={t('Who can use it', 'من يمكنه استخدامه')} locale={lang}>
        <Radio value={reach} onValueChange={(v) => setReach(v as Reach)} options={reachOpts} disabled={!canEdit} />
      </Field>

      <Section title={t('Checks', 'الفحوص')} id="checks" count={checks.length}>
        <p className="m-0 text-body-sm text-fg-secondary" aria-live="polite">{t(`${checks.length - failing} of ${checks.length} checks pass`, `نجح ${checks.length - failing} من ${checks.length} فحوص`)}</p>
        <ul className="m-0 flex list-none flex-col p-0">
          {checks.map((c) => (
            <ListRow key={c.label} locale={lang} title={c.label} meta={c.detail ? [c.detail] : undefined}
              trailing={c.ok ? <StatusText tone="success">{t('Pass', 'ناجح')}</StatusText> : <StatusText tone="danger">{t('To fix', 'بحاجة إلى إصلاح')}</StatusText>}
              actions={!c.ok && <TextButton onClick={() => nav(`/build/agents/${a.id}/${c.fix}`)}>{t('Fix', 'إصلاح')}</TextButton>} />
          ))}
        </ul>
      </Section>

      <Section title={t('What sharing grants', 'ما تمنحه المشاركة')} id="grants">
        <ul className="m-0 flex list-disc flex-col gap-s2 ps-s5 text-body-sm text-fg-primary">
          <li>{t(`${reachOpts.find((o) => o.value === reach)!.label} can run it.`, `يمكن لـ${reachOpts.find((o) => o.value === reach)!.label} تشغيله.`)}</li>
          <li>{t("It runs with each user's own access.", 'يعمل بصلاحيات كل مستخدم.')}</li>
          <li>{t(`${a.tools.filter((u) => u.level === 'approve').map((u) => bi(cat.tools.find((x) => x.id === u.toolId)!.name)).join(', ') || 'No action'} may send them approvals.`, `${a.tools.filter((u) => u.level === 'approve').map((u) => bi(cat.tools.find((x) => x.id === u.toolId)!.name)).join('، ') || 'لا إجراء'} قد يرسل إليهم طلبات اعتماد.`)}</li>
        </ul>
      </Section>

      <Section title={t('Change note', 'ملاحظة التغيير')} id="note">
        <Field label={t('What changed?', 'ما الذي تغيّر؟')} locale={lang} count={{ value: note.length, max: 200 }}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} dir="auto" autoGrow disabled={!canEdit} />
        </Field>
        {a.liveVersion && <p className="m-0 text-caption text-fg-tertiary">{t(`${a.runs.filter((x) => ['running', 'waiting', 'queued', 'paused'].includes(x.state)).length} runs in progress finish on ${a.liveVersion}. New runs start on ${a.draftVersion}.`, `تكتمل ${a.runs.filter((x) => ['running', 'waiting', 'queued', 'paused'].includes(x.state)).length} عمليات جارية على ${a.liveVersion}، وتبدأ العمليات الجديدة على ${a.draftVersion}.`)}</p>}
        <div className="flex flex-wrap items-center gap-s4">
          {failing ? <Tooltip content={t('Fix the checks above first', 'أصلح الفحوص أعلاه أولًا')}>{primary}</Tooltip> : primary}
          {approval && !failing && <span className="text-caption text-fg-secondary">{t('Goes to Noura Alharbi, IT governance', 'يُرسل إلى نورة الحربي، حوكمة تقنية المعلومات')}</span>}
        </div>
      </Section>

      {a.approvalHistory.length > 0 && (
        <Section title={t('Earlier requests', 'الطلبات السابقة')} id="history" count={a.approvalHistory.length}>
          <ul className="m-0 flex list-none flex-col p-0">
            {a.approvalHistory.map((h) => (
              <ListRow key={h.id} locale={lang} title={t(`Draft ${h.draftVersion}`, `المسودة ${h.draftVersion}`)}
                meta={[n.person(h.approverId), <RelativeTime key="t" date={h.since} locale={lang} tone="inherit" />, ...(h.reason ? [bi(h.reason)] : [])]}
                trailing={<HistoryState h={h} />} />
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function HistoryState({ h }: { h: Approval }) {
  const t = useT();
  if (h.state === 'approved') return <StatusText tone="success">{t('Approved', 'معتمد')}</StatusText>;
  if (h.state === 'declined') return <StatusText tone="danger">{t('Declined', 'مرفوض')}</StatusText>;
  if (h.state === 'withdrawn') return <StatusText tone="neutral">{t('Withdrawn', 'مسحوب')}</StatusText>;
  return <StatusText tone="warning">{t('Out of date', 'قديم')}</StatusText>;
}

function ApprovalState({ ap, onWithdraw, onResend }: { ap: Approval; onWithdraw: () => void; onResend: () => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  if (ap.state === 'pending') return (
    <div className="flex flex-col gap-s2">
      <div className="flex flex-wrap items-center justify-between gap-s3">
        <StatusText tone="neutral" detail={<RelativeTime date={ap.since} locale={lang} tone="inherit" />}>{t(`Draft ${ap.draftVersion} waiting on ${n.person(ap.approverId)}`, `المسودة ${ap.draftVersion} بانتظار ${n.person(ap.approverId)}`)}</StatusText>
        <Button variant="secondary" onClick={onWithdraw}>{t('Withdraw request', 'سحب الطلب')}</Button>
      </div>
      <span className="text-caption text-fg-tertiary">{t('Goes to Finance admins if not answered', 'يُصعَّد إلى مسؤولي المالية إن لم يُرد عليه')} <RelativeTime date={ap.escalatesAt} locale={lang} tone="inherit" tense="future" /></span>
    </div>
  );
  if (ap.state === 'out_of_date') return <InlineAlert tone="warning" locale={lang} message={t(`Out of date: the draft changed after you asked. ${n.person(ap.approverId)} cannot approve it.`, `قديم: تغيّرت المسودة بعد الطلب، ولا يمكن لـ${n.person(ap.approverId)} اعتماده.`)} action={{ label: t('Send again', 'إعادة الإرسال'), onSelect: onResend }} />;
  if (ap.state === 'declined') return <InlineAlert tone="danger" locale={lang} message={t(`Declined by ${n.person(ap.approverId)}: ${ap.reason ? bi(ap.reason) : ''}`, `رفضه ${n.person(ap.approverId)}: ${ap.reason ? bi(ap.reason) : ''}`)} action={{ label: t('Fix and send again', 'أصلح وأعد الإرسال'), onSelect: onResend }} />;
  return null;
}
