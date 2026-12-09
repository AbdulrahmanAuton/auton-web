import { useEffect, useMemo, useState } from 'react';
import { ChangeReview, Field, ListRow, Radio, Sheet, Textarea, useToast, type Change, type DiffField, type ImpactItem } from '@auton/ui';
import { useSession } from '../../app/session';
import { useBi, useLang, useT } from '../../lib/i18n';
import { computeImpact, proposeChange, saveScope, type ScopeDraft } from './api';
import { Section, useName, useRefresh, useWords } from './parts';
import type { Scope } from './types';
import { ITEM_KINDS } from './types';

/** ChangeReview for a scope edit: diff, impact computed in the background (P6.1, P6.5), what each scope below
 *  loses (P5.7), keep or pause affected agents (P9.1), a reason, and a second admin when access is removed. */
export function ScopeReview({ open, onOpenChange, scope, draft, onDone }: {
  open: boolean; onOpenChange: (o: boolean) => void; scope: Scope; draft: ScopeDraft; onDone: () => void;
}) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const name = useName();
  const { show: toast } = useToast();
  const refresh = useRefresh();
  const { user } = useSession();
  const [done, setDone] = useState(0);
  const total = 2000;
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(false);
  const [effect, setEffect] = useState<'keep' | 'pause'>('keep');
  const [busy, setBusy] = useState(false);
  const impact = useMemo(() => computeImpact(scope, draft), [scope, draft]);

  // Long previews run in the background; saving waits for them (P6.5).
  useEffect(() => {
    if (!open) return;
    setDone(0);
    const id = setInterval(() => setDone((d) => { const n = Math.min(total, d + 260); if (n >= total) clearInterval(id); return n; }), 220);
    return () => clearInterval(id);
  }, [open]);
  const computing = done < total;
  const removes = impact.removed.length > 0 || impact.children.length > 0;
  const second = removes || scope.layer === 'baseline';

  const fields: DiffField[] = [];
  const before: Record<string, string> = {};
  const after: Record<string, string> = {};
  for (const k of ITEM_KINDS) {
    const b = scope.entries.filter((e) => e.kind === k).map((e) => bi(e.name)).join(t(', ', '، '));
    const a = draft.entries.filter((e) => e.kind === k).map((e) => bi(e.name)).join(t(', ', '، '));
    if (a !== b) { fields.push({ key: k, label: w.kind[k] }); before[k] = b || t('None', 'لا شيء'); after[k] = a || t('None', 'لا شيء'); }
  }
  for (const e of draft.entries.filter((x) => x.kind === 'action')) {
    const o = scope.entries.find((x) => x.id === e.id);
    if (o && (o.autonomy !== e.autonomy || o.amountLimit !== e.amountLimit)) {
      const key = `auto_${e.id}`;
      fields.push({ key, label: bi(e.name) });
      before[key] = `${w.autonomy[o.autonomy ?? 'alone']}${o.amountLimit != null ? `, ${o.amountLimit.toLocaleString('en-US')}` : ''}`;
      after[key] = `${w.autonomy[e.autonomy ?? 'alone']}${e.amountLimit != null ? `, ${e.amountLimit.toLocaleString('en-US')}` : ''}`;
    }
  }
  if (scope.audience !== draft.audience) { fields.push({ key: 'aud', label: t('Widest audience', 'أوسع جمهور') }); before.aud = w.audience[scope.audience]; after.aud = w.audience[draft.audience]; }
  for (const k of Object.keys(draft.limits) as (keyof Scope['limits'])[]) {
    if (scope.limits[k] !== draft.limits[k]) { fields.push({ key: `l_${k}`, label: { steps: t('Steps per run', 'الخطوات لكل تشغيل'), minutes: t('Minutes per run', 'الدقائق لكل تشغيل'), costPerRun: t('Cost per run, SAR', 'التكلفة لكل تشغيل، ر.س'), parallel: t('Parallel sub-agents', 'الوكلاء الفرعيون بالتوازي'), depth: t('Depth of agent calls', 'عمق الاستدعاء') }[k] }); before[`l_${k}`] = String(scope.limits[k]); after[`l_${k}`] = String(draft.limits[k]); }
  }
  if (scope.serviceIdentity.allowed !== draft.serviceIdentity.allowed || scope.serviceIdentity.approverId !== draft.serviceIdentity.approverId) {
    fields.push({ key: 'svc', label: t('Service identity', 'هوية الخدمة') });
    before.svc = scope.serviceIdentity.allowed ? name(scope.serviceIdentity.approverId) : t('Not allowed', 'غير مسموح');
    after.svc = draft.serviceIdentity.allowed ? name(draft.serviceIdentity.approverId) : t('Not allowed', 'غير مسموح');
  }
  if (scope.locks.join() !== draft.locks.join()) { fields.push({ key: 'locks', label: t('Locked for scopes below', 'مقفل للنطاقات الأدنى') }); before.locks = scope.locks.join(t(', ', '، ')) || t('None', 'لا شيء'); after.locks = draft.locks.join(t(', ', '، ')) || t('None', 'لا شيء'); }

  const items: ImpactItem[] = [
    { kind: 'agents', direction: effect === 'pause' && removes ? 'pause' : 'affected', count: impact.agents, severity: removes ? 'warning' : 'none' },
    { kind: 'people', direction: removes ? 'lose' : 'affected', count: impact.people, severity: removes ? 'warning' : 'none' },
    { kind: 'runs', direction: 'affected', count: impact.runs },
    { kind: 'decisions', direction: 'affected', count: impact.decisions, text: impact.decisions ? t('Return to their requesters', 'تعود إلى مقدّميها') : undefined },
  ];
  const change: Change = {
    id: `${scope.id}-v${scope.version + 1}`,
    title: t(`${bi(scope.name)}, version ${scope.version + 1}`, `${bi(scope.name)}، الإصدار ${scope.version + 1}`),
    author: { name: user ? bi(user.name) : '' }, at: new Date(), before, after, fields, impact: items,
  };

  const primary = async () => {
    if (!reason.trim()) { setReasonError(true); document.getElementById('scope-reason')?.focus(); return; }
    setBusy(true);
    try {
      const r = { en: reason, ar: reason };
      if (second) {
        await proposeChange({ scopeId: scope.id, title: { en: `Change ${scope.name.en}`, ar: `تغيير ${scope.name.ar}` }, authorId: user?.id ?? 'p_noura', reason: r, effect, before, after, impact: { agents: impact.agents, people: impact.people, runs: impact.runs, decisions: impact.decisions } });
        toast({ message: t('Sent to a second admin', 'أُرسل إلى مسؤول ثانٍ'), tone: 'neutral' });
      } else {
        await saveScope(scope.id, draft, r);
        toast({ message: t(`Saved as version ${scope.version + 1}. In force everywhere.`, `حُفظ كإصدار ${scope.version + 1}، وأصبح ساريًا في كل مكان.`), tone: 'success' });
      }
      refresh();
      onDone();
    } catch {
      toast({ message: t("Couldn't save. Nothing changed.", 'تعذّر الحفظ، ولم يتغير شيء.'), tone: 'danger' });
    } finally { setBusy(false); }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} size="lg" mode="modal" title={t('Review changes', 'مراجعة التغييرات')} locale={lang}>
      <div className="flex flex-col gap-s6" aria-busy={busy || undefined}>
        <Field label={t('Why this change', 'سبب التغيير')} id="scope-reason" error={reasonError ? t('Give a reason. It goes in the ledger.', 'اكتب السبب، فهو يُحفظ في السجل.') : undefined} locale={lang}>
          <Textarea rows={2} value={reason} onChange={(e) => { setReason(e.target.value); setReasonError(false); }} />
        </Field>
        {removes && (
          <Field label={t('Affected agents', 'الوكلاء المتأثرون')} as="group" locale={lang}>
            <Radio value={effect} onValueChange={(v) => setEffect(v as 'keep' | 'pause')} options={[
              { value: 'keep', label: t('Keep running without the removed items', 'تواصل العمل دون العناصر المُزالة') },
              { value: 'pause', label: t('Pause until their owners act', 'تتوقف مؤقتًا حتى يتصرّف مالكوها') },
            ]} />
          </Field>
        )}
        {impact.children.length > 0 && (
          <Section id="kids" level={3} title={t(`${impact.children.length} scopes below narrow too`, `سيُضيَّق ${impact.children.length} من النطاقات الأدنى أيضًا`)}>
            <ul className="m-0 flex list-none flex-col p-0">
              {impact.children.map((c) => <ListRow key={c.scopeId} density="compact" title={bi(c.name)} meta={[t(`Loses ${c.loses.map(bi).join(', ')}`, `يفقد ${c.loses.map(bi).join('، ')}`)]} href={`/access/scopes/${c.scopeId}`} locale={lang} />)}
            </ul>
          </Section>
        )}
        <ChangeReview change={change} kind="scope" layout="dialog" locale={lang}
          state={computing ? 'draft' : 'previewed'}
          impactStatus={computing ? 'computing' : 'ready'}
          impactNote={computing ? t(`Checking impact: ${Math.round((done / total) * 100)}% (${done.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} runs)`, `جارٍ فحص الأثر: ${Math.round((done / total) * 100)}% (${done.toLocaleString('en-US')} من ${total.toLocaleString('en-US')} تشغيل)`) : undefined}
          requiresSecondApproval={second} highImpact={removes}
          onPreview={() => {}} onPrimary={primary} onEdit={() => onOpenChange(false)} />
      </div>
    </Sheet>
  );
}
