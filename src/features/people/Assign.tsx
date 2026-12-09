import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  Button, ChangeReview, DateRangePicker, Field, InlineAlert, PageHeader, PersonPicker, Radio, Select, StickyBar, Textarea, useToast,
  type DateRange, type ImpactItem,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { ApiError } from '../../api/mock';
import { applyAssignment, listCatalog, previewAssignment, undoChange, type AssignDraft, type AssignPreview } from './api';
import type { AssignmentKind, CatalogItem, ItemType } from './types';
import { useDirectory, useViewer, useWords } from './ui';

/** Diff values are text; amounts follow the Money format (SAR 1,250.00 and 1,250.00 ر.س). */
const sar = (n: number, lang: string) => { const v = n.toLocaleString('en-US', { minimumFractionDigits: 2 }); return lang === 'ar' ? `${v} ر.س` : `SAR ${v}`; };

const TYPE_ORDER: ItemType[] = ['role', 'model', 'connector', 'tool', 'library', 'agent_type', 'autonomy', 'budget', 'channel', 'external', 'right'];

/** P3: give, block or override any item for people or groups, with dates, a preview of who gains or loses and what
 *  is affected, all or nothing for many subjects, and undo. */
export function Assign() {
  const t = useT();
  const q = useApi(['people', 'catalog'], listCatalog);
  return (
    <Shell title={t('Assign access', 'تعيين صلاحية')} width="reading"
      breadcrumbs={[{ label: t('People', 'الأشخاص'), href: '/admin/people' }, { label: t('Assign access', 'تعيين صلاحية') }]}>
      <Async q={q} what={{ en: 'items', ar: 'العناصر' }}>{(items) => <AssignForm items={items} />}</Async>
    </Shell>
  );
}

function AssignForm({ items }: { items: CatalogItem[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const v = useViewer();
  const w = useWords();
  const dir = useDirectory();
  const [params] = useSearchParams();
  const initial = [...(params.get('people')?.split(',') ?? []), ...(params.get('groups')?.split(',') ?? [])].filter(Boolean);
  const [to, setTo] = useState<string[]>(initial);
  const offered = items.filter((i) => i.ceiling >= 0 && (v.isAdmin || i.teamAssignable));
  const [itemId, setItemId] = useState(params.get('item') ?? '');
  const [kind, setKind] = useState<AssignmentKind>('grant');
  const [level, setLevel] = useState(Number(params.get('level') ?? 0));
  const [reason, setReason] = useState('');
  const [timing, setTiming] = useState<'permanent' | 'temporary'>('permanent');
  const [range, setRange] = useState<DateRange>({ start: new Date(), end: null });
  const [preview, setPreview] = useState<AssignPreview | null>(null);
  const [checking, setChecking] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const item = items.find((i) => i.id === itemId);
  const subjects = to.map((id) => ({ type: (id.startsWith('g_') ? 'group' : 'person') as 'group' | 'person', id }));
  const onlyPeople = subjects.length > 0 && subjects.every((s) => s.type === 'person');
  const levels = item ? item.levels.map((l, i) => ({ l, i })).filter(({ i }) => i <= item.ceiling) : [];
  const draft: AssignDraft = {
    itemId, subjects, kind, level: kind === 'block' ? 0 : level, reason: reason.trim() || undefined,
    start: timing === 'temporary' ? range.start?.toISOString() : undefined, end: timing === 'temporary' ? range.end?.toISOString() : undefined,
  };
  const errors = {
    to: !to.length ? t('Choose at least one person or group.', 'اختر شخصًا أو مجموعة على الأقل.') : undefined,
    item: !item ? t('Choose what to assign.', 'اختر ما تريد تعيينه.') : undefined,
    reason: kind !== 'grant' && !reason.trim() ? t('Say why. People see this on their access page.', 'اذكر السبب، فهو يظهر في صفحة صلاحيات الشخص.') : undefined,
    end: timing === 'temporary' && !range.end ? t('Set an end date.', 'حدد تاريخ الانتهاء.') : undefined,
    kind: kind === 'override' && !onlyPeople && to.length ? t('Overrides are for single people. Use a grant for groups.', 'الاستثناء لأشخاص فقط. استخدم المنح للمجموعات.') : undefined,
  };
  const valid = !Object.values(errors).some(Boolean);

  const runPreview = async () => {
    setTouched(true);
    if (!valid) return;
    setChecking(true); setApplyError(null);
    try { setPreview(await previewAssignment(draft, v.id)); } finally { setChecking(false); }
  };
  // ?preview=1 opens straight on the impact preview (links from group and person pages, review captures).
  useEffect(() => { if (params.get('preview') === '1' && valid) void runPreview(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const valueWords = (lvl: number) => (item ? (item.type === 'budget' ? sar(Number(item.levels[lvl].en), lang) : bi(item.levels[lvl])) : '');
  const subjectNames = to.map((id) => dir.all.find((e) => e.id === id)?.name ?? id);
  const kindWord = { grant: t('Grant', 'منح'), block: t('Block', 'حظر'), override: t('Override', 'استثناء') }[kind];
  const title = item ? (kind === 'block'
    ? t(`Block ${item.name.en} for ${subjectNames.length === 1 ? subjectNames[0] : `${subjectNames.length} subjects`}`, `حظر ${item.name.ar} عن ${subjectNames.length === 1 ? subjectNames[0] : `${subjectNames.length} جهات`}`)
    : t(`${kindWord} ${item.name.en}: ${valueWords(level)} to ${subjectNames.length === 1 ? subjectNames[0] : `${subjectNames.length} subjects`}`, `${kindWord} ${item.name.ar}: ${valueWords(level)} إلى ${subjectNames.length === 1 ? subjectNames[0] : `${subjectNames.length} جهات`}`)) : '';

  const impact: ImpactItem[] = preview ? [
    { kind: 'people', direction: 'gain', count: preview.gain.length, load: async () => preview.gain.map((p) => ({ id: p.id, name: bi(p.name), context: bi(p.title) })) },
    { kind: 'people', direction: 'lose', count: preview.lose.length, severity: preview.lose.length ? 'warning' : 'none', load: async () => preview.lose.map((p) => ({ id: p.id, name: bi(p.name), context: bi(p.title) })) },
    { kind: 'groups', direction: 'affected', count: subjects.filter((s) => s.type === 'group').length },
    { kind: 'agents', direction: 'affected', count: preview.agents.length, load: async () => preview.agents.map((a) => ({ id: a.id, name: bi(a.name), context: t(`Owner: ${a.owner.en}`, `المالك: ${a.owner.ar}`), agentId: a.id, kind: 'agent' as const })) },
    { kind: 'runs', direction: 'affected', count: preview.runs },
    { kind: 'decisions', direction: 'affected', count: preview.decisions },
  ] : [];

  const apply = async () => {
    setApplyError(null);
    try {
      const rec = await applyAssignment(draft, v.id, { en: title, ar: title }, preview?.gain.length ?? 0, preview?.lose.length ?? 0);
      qc.invalidateQueries({ queryKey: ['people'] });
      const n = preview ? preview.gain.length + preview.lose.length : 0;
      toast.show({
        tone: 'success', message: t(`Assigned. ${n} people changed.`, `عُيّن. تغيّرت صلاحيات ${n} أشخاص.`),
        undo: { onUndo: async () => { await undoChange(rec.id); qc.invalidateQueries({ queryKey: ['people'] }); } },
      });
      nav(onlyPeople && to.length === 1 ? `/admin/people/${to[0]}` : to.length === 1 ? `/admin/groups/${to[0]}` : '/admin/people/history');
    } catch (e) {
      setApplyError(e instanceof ApiError && e.kind === 'conflict' ? e.message : t('Could not apply. Nothing changed.', 'تعذّر التطبيق ولم يتغير شيء.'));
    }
  };

  if (preview) {
    const blocked = preview.blockers.length > 0 || !!applyError;
    return (
      <div className="flex flex-col gap-s5 pb-s6">
        <ChangeReview kind="assignment" locale={lang} state={blocked ? 'bulk-blocked' : 'previewed'} previewedAt={new Date()} highImpact={preview.lose.length > 0}
          alertText={blocked ? t(`Nothing applied. ${preview.blockers.length || 1} blocked the change: ${preview.blockers.map((b) => b.en).join('; ') || applyError}.`, `لم يُطبق شيء. منع التغييرَ ${preview.blockers.length || 1}: ${preview.blockers.map((b) => b.ar).join('؛ ') || applyError}.`) : undefined}
          change={{
            id: t('New change', 'تغيير جديد'), title, author: { name: t('You', 'أنت') }, at: new Date(),
            before: null,
            after: {
              to: subjectNames.join(lang === 'ar' ? '، ' : ', '), item: item ? bi(item.name) : '', kind: kindWord,
              ...(kind !== 'block' ? { value: valueWords(level) } : {}),
              timing: timing === 'permanent' ? t('Permanent', 'دائم') : `${range.start?.toISOString().slice(0, 10)} ${t('to', 'إلى')} ${range.end?.toISOString().slice(0, 10)}`,
              ...(reason ? { reason } : {}),
            },
            fields: [
              { key: 'to', label: t('To', 'إلى') }, { key: 'item', label: t('Item', 'العنصر') }, { key: 'kind', label: t('Kind', 'النوع') },
              { key: 'value', label: t('Value', 'القيمة') }, { key: 'timing', label: t('Timing', 'المدة') }, { key: 'reason', label: t('Reason', 'السبب') },
            ],
            impact,
            simulation: preview.capped ? t('Some people get less than this: the organisation baseline caps it.', 'يحصل بعضهم على أقل من ذلك لأن النطاق الأساسي للمؤسسة يقيّده.') : preview.unchanged ? t(`${preview.unchanged} already have this or more, or a block stops it.`, `${preview.unchanged} لديهم هذا أو أكثر، أو يمنعه حظر.`) : undefined,
          }}
          onPrimary={apply} onEdit={() => setPreview(null)} onDiscard={() => nav(-1)} />
        {blocked && <div><Button variant="secondary" onClick={() => { setPreview(null); setApplyError(null); }}>{t('Change the selection', 'تعديل الاختيار')}</Button></div>}
      </div>
    );
  }

  const grouped = TYPE_ORDER.map((ty) => [ty, offered.filter((i) => i.type === ty)] as const).filter(([, xs]) => xs.length);
  return (
    <div className="flex flex-col gap-s6 pb-s7">
      <PageHeader title={t('Assign access', 'تعيين صلاحية')} description={v.isTeamAdmin ? t('Within your teams and their scopes.', 'ضمن فرقك ونطاقاتها.') : undefined} />
      <div className="flex flex-col gap-s5">
        <PersonPicker label={t('To', 'إلى')} kind="both" multiple entries={dir.all} value={to} onValueChange={(x) => setTo((x as string[]) ?? [])} status={dir.status} onRetry={dir.retry}
          invalid={touched && !!errors.to} hint={touched && errors.to ? errors.to : t('People or groups. Many at once apply together or not at all.', 'أشخاص أو مجموعات. التعيين لعدة جهات يُطبق كاملًا أو لا يُطبق.')} locale={lang} />
        <Field label={t('Item', 'العنصر')} error={touched ? errors.item : undefined}>
          <Select value={itemId} onChange={(e) => { setItemId(e.target.value); setLevel(0); }} placeholder={t('Choose an item', 'اختر عنصرًا')} width="full">
            {grouped.map(([ty, xs]) => <optgroup key={ty} label={w.itemType[ty]}>{xs.map((i) => <option key={i.id} value={i.id}>{bi(i.name)}</option>)}</optgroup>)}
          </Select>
        </Field>
        <Field as="group" label={t('What to do', 'الإجراء')} error={touched ? errors.kind : undefined}>
          <Radio value={kind} onValueChange={(x) => setKind(x as AssignmentKind)} options={[
            { value: 'grant', label: t('Grant', 'منح'), hint: t('Adds to what their groups give', 'يضاف إلى ما تمنحه مجموعاتهم') },
            { value: 'block', label: t('Block', 'حظر'), hint: t('Wins over every grant', 'يسري على كل منح') },
            { value: 'override', label: t('Override for one person', 'استثناء لشخص'), hint: t('Replaces what their groups give', 'يحل محل ما تمنحه مجموعاته'), disabled: !onlyPeople && to.length > 0 },
          ]} />
        </Field>
        {item && kind !== 'block' && levels.length > 1 && (
          <Field label={t('Value', 'القيمة')} hint={t(`The baseline allows up to ${valueWords(item.ceiling)}.`, `يسمح النطاق الأساسي حتى ${valueWords(item.ceiling)}.`)}>
            <Select value={String(level)} onChange={(e) => setLevel(Number(e.target.value))} width="full">
              {levels.map(({ i }) => <option key={i} value={i}>{valueWords(i)}</option>)}
            </Select>
          </Field>
        )}
        <Field label={t('Reason', 'السبب')} optional={kind === 'grant'} error={touched ? errors.reason : undefined}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} autoGrow placeholder={kind === 'override' ? t('Why this differs from their groups', 'سبب اختلافه عن مجموعاته') : undefined} />
        </Field>
        <Field as="group" label={t('Timing', 'المدة')}>
          <Radio value={timing} onValueChange={(x) => setTiming(x as 'permanent' | 'temporary')} orientation="horizontal"
            options={[{ value: 'permanent', label: t('Permanent', 'دائم') }, { value: 'temporary', label: t('Temporary', 'مؤقت') }]} />
        </Field>
        {timing === 'temporary' && (
          <DateRangePicker value={range} onValueChange={setRange} min={new Date(Date.now() - 864e5)} legend={t('Grant period', 'مدة المنح')} labels={{ start: t('Starts', 'يبدأ'), end: t('Ends', 'ينتهي') }}
            errors={touched && errors.end ? { end: errors.end } : undefined} locale={lang} />
        )}
        {kind === 'block' && item && <InlineAlert tone="warning" message={t(`A block wins over every grant of ${item.name.en}, including overrides.`, `يسري الحظر على كل منح لـ${item.name.ar}، بما فيها الاستثناءات.`)} locale={lang} />}
      </div>
      <StickyBar placement="bottom" locale={lang} className="-mx-s4 w-auto"
        end={<><Button variant="ghost" onClick={() => nav(-1)}>{t('Cancel', 'إلغاء')}</Button><Button variant="primary" loading={checking} onClick={runPreview}>{t('Preview impact', 'معاينة الأثر')}</Button></>} />
    </div>
  );
}

