import { useState } from 'react';
import { Button, DataTable, Field, InlineAlert, NumberInput, Sheet, StatusText, type DataTableColumn } from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import * as api from './api';
import type { Quota, Values } from './types';
import { LockedNote, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useDraft } from './ui';

const fmt = (n: number) => n.toLocaleString('en-US');
const SCOPE = {
  organisation: { en: 'Organisation', ar: 'المنظمة' }, group: { en: 'Group', ar: 'مجموعة' }, agent: { en: 'Agent', ar: 'وكيل' }, person: { en: 'Person', ar: 'شخص' },
};

/** P11.3, P11.13, S23.2: quotas for requests, tokens and runs per person, group, agent and organisation, at or below the baseline. */
export function QuotasSettings() {
  const t = useT();
  const q = useApi(['settings', 'quotas'], api.getQuotas);
  return (
    <SettingsPage id="quotas" title={t('Quotas', 'الحصص')} loading={q.isLoading}
      facts={q.data ? [
        { label: t('Baseline, tokens a day', 'خط الأساس، الرموز في اليوم'), value: fmt(q.data.baseline.tokens), numeric: true },
        { label: t('Resets', 'التجديد'), value: t('12:00 AM Riyadh time', '12:00 صباحًا بتوقيت الرياض') },
        { label: t('Reached now', 'بلغت حدها الآن'), value: String(q.data.quotas.filter((x) => x.reached).length), numeric: true },
      ] : undefined}
    >
      <Async q={q} what={{ en: 'quotas', ar: 'الحصص' }}>
        {(d) => <Body saved={d.quotas} baseline={d.baseline} version={d.version} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ saved, baseline, version }: { saved: Quota[]; baseline: { requests: number; tokens: number; runs: number }; version: number }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('quotas');
  const { draft, update, reset } = useDraft(saved);
  const [editId, setEditId] = useState<string | null>(null);
  if (!draft) return null;
  const ro = access.mode === 'read';
  const reached = draft.filter((x) => x.reached);
  const flat = (qs: Quota[]): Values => Object.fromEntries(qs.map((x) => [x.id, `${fmt(x.requests)} / ${fmt(x.tokens)} / ${fmt(x.runs)}`]));

  const cols: DataTableColumn<Quota>[] = [
    { id: 'name', header: t('Applies to', 'ينطبق على'), list: 'title', width: 220, sortValue: (r) => bi(r.name),
      cell: (r) => <span className="flex flex-col"><span>{bi(r.name)}</span><span className="text-caption text-fg-tertiary">{bi(SCOPE[r.scope])}</span></span> },
    { id: 'requests', header: t('Requests a day', 'الطلبات في اليوم'), cell: (r) => fmt(r.requests), align: 'end', sortValue: (r) => r.requests, list: 'none' },
    { id: 'tokens', header: t('Tokens a day', 'الرموز في اليوم'), cell: (r) => fmt(r.tokens), align: 'end', sortValue: (r) => r.tokens, list: 'meta' },
    { id: 'runs', header: t('Runs a day', 'التشغيلات في اليوم'), cell: (r) => fmt(r.runs), align: 'end', sortValue: (r) => r.runs, priority: 'low', list: 'none' },
    { id: 'used', header: t('Used today', 'المستخدم اليوم'), list: 'trailing',
      cell: (r) => r.reached
        ? <StatusText tone="warning">{t('Quota reached', 'بلغت الحصة حدها')}</StatusText>
        : r.scope === 'person' ? <span className="text-fg-tertiary">{t('Per person', 'لكل شخص')}</span>
          : <span className="tabular-nums">{t(`${Math.round((r.usedTokens / r.tokens) * 100)}% of tokens`, `${Math.round((r.usedTokens / r.tokens) * 100)}% من الرموز`)}</span> },
  ];
  const editing = draft.find((x) => x.id === editId);

  return (
    <>
      <ReadOnlyNote access={access} />
      {reached.map((r) => (
        <InlineAlert key={r.id} tone="warning" locale={lang}
          message={t(`${bi(r.name)} reached its quota. New runs wait until 12:00 AM Riyadh time. Its owner and the people who asked were told.`, `بلغ ${bi(r.name)} حصته، وتنتظر التشغيلات الجديدة حتى 12:00 صباحًا بتوقيت الرياض. أُبلغ مالكه ومن طلبوا.`)}
          action={ro ? undefined : { label: t('Edit quota', 'تعديل الحصة'), onSelect: () => setEditId(r.id) }} />
      ))}
      <DataTable
        label={t('Quotas', 'الحصص')} columns={cols} rows={draft} getRowId={(r) => r.id} rowLabel={(r) => bi(r.name)} locale={lang}
        toolbar={<LockedNote policy={{ en: 'Auton contract: at or below the baseline', ar: 'عقد أوتون: لا تتجاوز خط الأساس' }} />}
        rowActions={ro ? undefined : (r) => [{ label: t('Edit quota', 'تعديل الحصة'), onSelect: () => setEditId(r.id) }]}
      />
      {editing && (
        <QuotaSheet quota={editing} baseline={baseline} onClose={() => setEditId(null)}
          onDone={(q) => { update((d) => d.map((x) => (x.id === q.id ? q : x))); setEditId(null); }} />
      )}
      <SaveFlow
        area="quotas" storeKey="quotas" version={version} value={draft} access={access} onDiscard={reset}
        before={flat(saved)} after={flat(draft)} fields={saved.map((x) => ({ key: x.id, label: { en: `${x.name.en}: requests / tokens / runs`, ar: `${x.name.ar}: الطلبات / الرموز / التشغيلات` } }))}
        title={{ en: 'Update quotas', ar: 'تحديث الحصص' }}
        impact={[{ kind: 'agents', direction: 'affected', count: 4 }, { kind: 'people', direction: 'affected', count: 17 }]}
        simulation={{ en: 'Against the last 7 days: 2 days would have reached the new limits.', ar: 'على آخر 7 أيام: كانت الحدود الجديدة ستُبلغ في يومين.' }}
        validate={() => {
          const over = draft.find((x) => x.tokens > baseline.tokens || x.requests > baseline.requests || x.runs > baseline.runs);
          return over ? { en: `${over.name.en} is above the contract baseline. Lower it to ${fmt(baseline.tokens)} tokens or less.`, ar: `${over.name.ar} أعلى من خط العقد الأساسي. اخفضه إلى ${fmt(baseline.tokens)} رمز أو أقل.` } : null;
        }}
      />
    </>
  );
}

function QuotaSheet({ quota, baseline, onClose, onDone }: { quota: Quota; baseline: { requests: number; tokens: number; runs: number }; onClose: () => void; onDone: (q: Quota) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const [q, setQ] = useState(quota);
  const err = (v: number, max: number) => (v > max ? t(`Above the baseline of ${fmt(max)}. Lower it.`, `أعلى من خط الأساس ${fmt(max)}. اخفضه.`) : undefined);
  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }} title={bi(quota.name)} meta={bi(SCOPE[quota.scope])} locale={lang}
      footer={<><Button variant="primary" onClick={() => onDone({ ...q, reached: q.tokens > q.usedTokens ? false : q.reached })}>{t('Keep these edits', 'الإبقاء على التعديلات')}</Button><Button variant="secondary" onClick={onClose}>{t('Cancel', 'إلغاء')}</Button></>}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Requests a day', 'الطلبات في اليوم')} error={err(q.requests, baseline.requests)} locale={lang}>
          <NumberInput value={q.requests} min={0} step={100} onValueChange={(v) => setQ({ ...q, requests: v ?? 0 })} locale={lang} />
        </Field>
        <Field label={t('Tokens a day', 'الرموز في اليوم')} error={err(q.tokens, baseline.tokens)} locale={lang}>
          <NumberInput value={q.tokens} min={0} step={1_000_000} onValueChange={(v) => setQ({ ...q, tokens: v ?? 0 })} locale={lang} />
        </Field>
        <Field label={t('Runs a day', 'التشغيلات في اليوم')} error={err(q.runs, baseline.runs)} locale={lang}>
          <NumberInput value={q.runs} min={0} step={10} onValueChange={(v) => setQ({ ...q, runs: v ?? 0 })} locale={lang} />
        </Field>
      </div>
    </Sheet>
  );
}
