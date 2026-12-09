import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Map as MapIcon } from 'lucide-react';
import {
  Button, DataTable, Dialog, Field, FlowDiagram, InlineAlert, Input, ListRow, Money, NumberInput, PageHeader, Radio, RelativeTime, Stat,
  StatusText, Textarea, type DataTableColumn,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { addNote, getUseCase, listUseCases, newUseCase, saveBaseline } from './api';
import type { Basis, Candidate, Figure, UseCase } from './types';
import { FdeShell, GrantNote, Section, Tone, useAct, useWords } from './ui';

function useFigure() {
  const t = useT();
  const lang = useLang();
  return (f: Pick<Figure, 'value' | 'unit'>) => {
    if (f.value == null) return <span className="text-fg-tertiary">{t('Not known', 'غير معروف')}</span>;
    const n = f.value.toLocaleString('en');
    switch (f.unit) {
      case 'sar': return <Money amount={f.value} locale={lang} />;
      case 'percent': return <span className="tabular-nums">{n}%</span>;
      case 'min': return <span className="tabular-nums">{t(`${n} min`, `${n} دقيقة`)}</span>;
      case 'hours': return <span className="tabular-nums">{t(`${n} h`, `${n} ساعة`)}</span>;
      default: return <span className="tabular-nums">{t(`${n} a month`, `${n} شهريًا`)}</span>;
    }
  };
}

/** /fde/discover: use cases for this customer, each with its workflow map and baseline (F2). */
export function DiscoverPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const act = useAct();
  const { org } = useSession();
  const q = useApi(['fde', 'usecases', org.id], () => listUseCases(org.id));
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [team, setTeam] = useState('');
  const [err, setErr] = useState<string>();
  const status = (u: UseCase) => ({
    mapping: <StatusText tone="warning">{t('Mapping, baseline missing', 'قيد الرسم، ينقصه خط الأساس')}</StatusText>,
    ready: <StatusText tone="success">{t('Ready to build', 'جاهز للبناء')}</StatusText>,
    building: <StatusText tone="neutral">{t('Building', 'قيد البناء')}</StatusText>,
  }[u.status]);

  return (
    <FdeShell title={t('Workflow maps', 'خرائط سير العمل')}>
      <PageHeader title={t('Workflow maps', 'خرائط سير العمل')}
        actions={<Button variant="primary" onClick={() => setAdding(true)}>{t('New use case', 'حالة استخدام جديدة')}</Button>} />
      <GrantNote />
      <div className="mt-s5">
        <Async q={q} what={{ en: 'use cases', ar: 'حالات الاستخدام' }} isEmpty={(d) => d.length === 0}
          empty={{ kind: 'first-use', icon: MapIcon, title: t('No use cases mapped yet', 'لم تُرسم أي حالة استخدام بعد'), description: t('Map the work with the team before building.', 'ارسم العمل مع الفريق قبل البناء.'), action: { label: t('New use case', 'حالة استخدام جديدة'), onSelect: () => setAdding(true) } }}>
          {(list) => (
            <ul className="m-0 flex list-none flex-col p-0">
              {list.map((u) => {
                const missing = u.baseline.filter((f) => f.basis === 'unknown').length;
                return (
                  <ListRow key={u.id} locale={lang} href={`/fde/discover/${u.id}`} title={bi(u.name)}
                    meta={[bi(u.team), missing ? t(`${missing} baseline figures unknown`, `${missing} من أرقام خط الأساس غير معروفة`) : t(`${u.baseline.length} baseline figures`, `${u.baseline.length} أرقام لخط الأساس`), <RelativeTime key="u" date={u.updatedAt} locale={lang} tone="inherit" />]}
                    trailing={status(u)} />
                );
              })}
            </ul>
          )}
        </Async>
      </div>
      <Dialog open={adding} onOpenChange={(o) => { setAdding(o); setErr(undefined); }} locale={lang} title={t('New use case', 'حالة استخدام جديدة')}
        confirmLabel={t('Create', 'إنشاء')} pendingLabel={t('Creating', 'جارٍ الإنشاء')}
        onConfirm={async () => {
          if (name.trim().length < 3) { setErr(t('Name the work, for example Invoice exceptions.', 'سمِّ العمل، مثل استثناءات الفواتير.')); throw new Error('invalid'); }
          const id = await act(() => newUseCase(org.id, name.trim(), team.trim()), t('Use case created. Recorded in the ledger.', 'أُنشئت حالة الاستخدام وسُجّلت في السجل.'));
          if (id) nav(`/fde/discover/${id}`);
        }}>
        <div className="flex flex-col gap-s4">
          <Field label={t('Name', 'الاسم')} error={err}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('Team', 'الفريق')} optional><Input value={team} onChange={(e) => setTeam(e.target.value)} /></Field>
        </div>
      </Dialog>
    </FdeShell>
  );
}

/** /fde/discover/:id: the workflow map, decision points, baseline with basis and source, candidate agents, notes (F2.1, F2.2). */
export function UseCasePage() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const w = useWords();
  const fig = useFigure();
  const act = useAct();
  const q = useApi(['fde', 'usecase', id], () => getUseCase(id));
  const [edit, setEdit] = useState<Figure | null>(null);
  const [saveAsk, setSaveAsk] = useState(false);
  const [note, setNote] = useState('');
  const name = q.data ? bi(q.data.name) : t('Use case', 'حالة الاستخدام');

  return (
    <FdeShell title={name} breadcrumbs={[{ label: t('Workflow maps', 'خرائط سير العمل'), href: '/fde/discover' }, { label: name }]}>
      <Async q={q} what={{ en: 'this workflow map', ar: 'خريطة سير العمل' }}>
        {(u) => {
          const missing = u.baseline.filter((f) => f.basis === 'unknown' || f.value == null);
          const estimated = u.baseline.filter((f) => f.basis === 'estimated');
          const vol = u.baseline.find((f) => f.unit === 'month')?.value ?? null;
          const pctF = u.baseline.find((f) => f.unit === 'percent')?.value ?? 100;
          const mins = u.baseline.find((f) => f.unit === 'min')?.value ?? null;
          const rate = u.baseline.find((f) => f.unit === 'sar' && /hour|الساعة/.test(f.label.en))?.value ?? null;
          const hours = vol != null && mins != null ? (vol * (pctF / 100) * mins) / 60 : null;
          const cost = hours != null && rate != null ? hours * rate : null;
          const ranked = [...u.candidates].sort((a, b) => b.valueYear - a.valueYear || ['low', 'medium', 'high'].indexOf(a.risk) - ['low', 'medium', 'high'].indexOf(b.risk));
          const candCols: DataTableColumn<Candidate>[] = [
            { id: 'rank', header: t('Rank', 'الترتيب'), width: 70, align: 'end', list: 'none', cell: (c) => <span className="tabular-nums">{ranked.indexOf(c) + 1}</span> },
            { id: 'name', header: t('Candidate agent', 'الوكيل المرشح'), width: 200, list: 'title', cell: (c) => bi(c.name) },
            { id: 'value', header: t('Value a year', 'القيمة سنويًا'), width: 150, align: 'end', list: 'trailing', sortValue: (c) => c.valueYear, cell: (c) => (c.valueYear ? <Money amount={c.valueYear} locale={lang} /> : <span className="text-fg-tertiary">{t('Needs baseline', 'يحتاج خط الأساس')}</span>) },
            { id: 'hours', header: t('Hours a month', 'الساعات شهريًا'), width: 120, align: 'end', list: 'none', sortValue: (c) => c.hoursMonth, cell: (c) => <span className="tabular-nums">{c.hoursMonth}</span> },
            { id: 'risk', header: t('Risk', 'المخاطر'), width: 280, list: 'meta', sortValue: (c) => ['low', 'medium', 'high'].indexOf(c.risk),
              cell: (c) => <StatusText tone={c.risk === 'high' ? 'danger' : c.risk === 'medium' ? 'warning' : 'neutral'} detail={bi(c.riskWhy)}>{{ low: t('Low', 'منخفضة'), medium: t('Medium', 'متوسطة'), high: t('High', 'عالية') }[c.risk]}</StatusText> },
            { id: 'action', header: t('Plan', 'الخطة'), width: 200, list: 'meta', cell: (c) => bi(c.action) },
          ];
          const figCols: DataTableColumn<Figure>[] = [
            { id: 'label', header: t('Figure', 'الرقم'), width: 220, list: 'title', cell: (f) => bi(f.label) },
            { id: 'value', header: t('Today', 'اليوم'), width: 150, align: 'end', list: 'trailing', cell: (f) => fig(f) },
            { id: 'basis', header: t('Basis', 'الأساس'), width: 130, list: 'meta', sortValue: (f) => f.basis, cell: (f) => <Tone v={w.basis[f.basis]} /> },
            { id: 'source', header: t('Source', 'المصدر'), width: 280, list: 'meta', cell: (f) => (f.source ? bi(f.source) : <span className="text-fg-tertiary">{t('No source', 'بلا مصدر')}</span>) },
          ];
          const save = () => act(() => saveBaseline(u.id, u.baseline), (r) => r.missing ? t(`Saved with ${r.missing} unknown figures marked. Recorded in the ledger.`, `حُفظت مع تمييز ${r.missing} أرقام غير معروفة، وسُجّلت في السجل.`) : t('Workflow map saved. Recorded in the ledger.', 'حُفظت خريطة سير العمل وسُجّلت في السجل.'));
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader kind={{ label: t('Workflow maps', 'خرائط سير العمل'), href: '/fde/discover' }} title={bi(u.name)} description={bi(u.summary) || undefined}
                facts={[
                  { label: t('Team', 'الفريق'), value: bi(u.team) },
                  { label: t('Systems', 'الأنظمة'), value: u.systems.length ? <bdi dir="ltr">{u.systems.join(', ')}</bdi> : null },
                  { label: t('Decision points', 'نقاط القرار'), value: u.decisions.length, numeric: true },
                  { label: t('Updated', 'آخر تحديث'), value: <span>{bi(u.updatedBy)} · <RelativeTime date={u.updatedAt} locale={lang} tone="inherit" /></span> },
                ]}
                factsEmptyText={t('Not set', 'غير محدد')}
                actions={<Button variant="primary" onClick={() => (missing.length ? setSaveAsk(true) : save())}>{t('Save workflow map', 'حفظ خريطة سير العمل')}</Button>} />
              <GrantNote />
              {missing.length > 0 && (
                <InlineAlert tone="warning" locale={lang} action={{ label: t('Fill in', 'إكمال'), onSelect: () => setEdit(missing[0]) }}
                  message={t(`Baseline incomplete: ${missing.map((f) => bi(f.label).toLowerCase()).join(', ')} not known.`, `خط الأساس ناقص: ${missing.map((f) => bi(f.label)).join('، ')} غير معروف.`)} />
              )}

              <Section first id="map" title={t('Workflow', 'سير العمل')}>
                <FlowDiagram className="w-full" flowId={u.id.replace('uc_', '').toUpperCase()} title={bi(u.name)} source={bi(u.flow)} kinds="shape" lazy={false}
                  summary={bi(u.summary) || bi(u.name)} locale={lang} />
              </Section>

              <Section id="decisions" title={t('Where people decide', 'أين يقرر الناس')} count={u.decisions.length}>
                {u.decisions.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('No decision points marked yet.', 'لم تُحدَّد نقاط قرار بعد.')}</p> : (
                  <ul className="m-0 flex list-none flex-col p-0">
                    {u.decisions.map((d) => <ListRow key={d.id} locale={lang} title={bi(d.label)} meta={[bi(d.who), bi(d.rule)]} />)}
                  </ul>
                )}
              </Section>

              <Section id="baseline" title={t('Baseline today', 'خط الأساس اليوم')} actions={<Button variant="secondary" size="sm" onClick={() => setEdit({ id: '', label: { en: '', ar: '' }, value: null, unit: 'month', basis: 'estimated' })}>{t('Add figure', 'إضافة رقم')}</Button>}>
                <div className="grid grid-cols-1 gap-s5 min-[720px]:grid-cols-3">
                  <Stat label={t('Hours a month on this work', 'ساعات العمل شهريًا')} value={hours != null ? Math.round(hours) : null} locale={lang}
                    note={estimated.length ? t('Partly estimated', 'تقديري جزئيًا') : undefined} />
                  <Stat label={t('Cost a month', 'التكلفة شهريًا')} value={cost != null ? Math.round(cost) : null} format="money" locale={lang}
                    note={estimated.length ? t('Partly estimated', 'تقديري جزئيًا') : undefined} />
                  <Stat label={t('Volume a month', 'الحجم شهريًا')} value={vol} locale={lang} />
                </div>
                <DataTable label={t('Baseline', 'خط الأساس')} locale={lang} columns={figCols} rows={u.baseline} getRowId={(f) => f.id} rowLabel={(f) => bi(f.label)} paging="none"
                  rowActions={(f) => [{ label: t('Edit figure', 'تعديل الرقم'), onSelect: () => setEdit(f) }]} />
              </Section>

              <Section id="candidates" title={t('Candidate agents', 'الوكلاء المرشحون')} count={ranked.length}>
                <DataTable label={t('Candidate agents, ranked by value and risk', 'الوكلاء المرشحون مرتبين حسب القيمة والمخاطر')} locale={lang} columns={candCols} rows={ranked} getRowId={(c) => c.id} rowLabel={(c) => bi(c.name)} paging="none"
                  rowActions={() => [{ label: t('Start building', 'بدء البناء'), onSelect: () => nav('/fde/build?new=1') }]}
                  empty={<p className="m-0 py-s4 text-body-sm text-fg-tertiary">{t('No candidates yet.', 'لا مرشحين بعد.')}</p>} />
              </Section>

              <Section id="notes" title={t('Notes', 'الملاحظات')} count={u.notes.length}>
                <div className="flex max-w-[40rem] flex-col gap-s3">
                  <Field label={t('Add a note', 'إضافة ملاحظة')}><Textarea value={note} onChange={(e) => setNote(e.target.value)} autoGrow /></Field>
                  <Button variant="secondary" size="sm" className="self-start" disabled={!note.trim()} onClick={async () => { await act(() => addNote(u.id, note.trim()), t('Note added.', 'أُضيفت الملاحظة.')); setNote(''); }}>{t('Add note', 'إضافة الملاحظة')}</Button>
                </div>
                <ul className="m-0 flex list-none flex-col p-0">
                  {u.notes.map((n) => <ListRow key={n.id} locale={lang} title={<span className="whitespace-normal">{bi(n.text)}</span>} meta={[bi(n.by), <RelativeTime key="a" date={n.at} locale={lang} tone="inherit" />]} />)}
                </ul>
              </Section>

              <FigureDialog fig={edit} onClose={() => setEdit(null)} onSave={async (f) => {
                const next = f.id ? u.baseline.map((x) => (x.id === f.id ? f : x)) : [...u.baseline, { ...f, id: `b_${Date.now()}` }];
                await act(() => saveBaseline(u.id, next), t('Figure saved.', 'حُفظ الرقم.'));
              }} />
              <Dialog open={saveAsk} onOpenChange={setSaveAsk} locale={lang} size="sm"
                title={t(`Save with ${missing.length} figures unknown?`, `الحفظ مع ${missing.length} أرقام غير معروفة؟`)}
                description={t('They stay marked Unknown on the map and in the value estimate until someone fills them in.', 'تبقى مميزة بأنها غير معروفة في الخريطة وفي تقدير القيمة حتى تُستكمل.')}
                confirmLabel={t('Save marked', 'حفظ مع التمييز')} onConfirm={save} />
            </div>
          );
        }}
      </Async>
    </FdeShell>
  );
}

function FigureDialog({ fig, onClose, onSave }: { fig: Figure | null; onClose: () => void; onSave: (f: Figure) => Promise<unknown> }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const [draft, setDraft] = useState<Figure | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const f = draft && fig && draft.id === fig.id ? draft : fig;
  if (!fig || !f) return null;
  const set = (p: Partial<Figure>) => setDraft({ ...f, ...p });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) { onClose(); setDraft(null); setErrors({}); } }} locale={lang}
      title={fig.id ? bi(fig.label) : t('Add baseline figure', 'إضافة رقم لخط الأساس')}
      confirmLabel={t('Save figure', 'حفظ الرقم')} pendingLabel={t('Saving', 'جارٍ الحفظ')}
      onConfirm={async () => {
        const e: Record<string, string> = {};
        if (!fig.id && !f.label.en.trim()) e.label = t('Name the figure.', 'سمِّ الرقم.');
        if (f.basis !== 'unknown' && f.value == null) e.value = t('Enter the value or mark it Unknown.', 'أدخل القيمة أو اجعلها غير معروفة.');
        if (f.basis !== 'unknown' && !f.source?.en.trim()) e.source = t('Say where the figure comes from.', 'اذكر مصدر الرقم.');
        setErrors(e);
        if (Object.keys(e).length) throw new ApiError('error', 'invalid');
        await onSave({ ...f, value: f.basis === 'unknown' ? null : f.value });
        setDraft(null);
        onClose();
      }}>
      <div className="flex flex-col gap-s4">
        {!fig.id && <Field label={t('Figure', 'الرقم')} error={errors.label}><Input value={f.label.en} onChange={(e) => set({ label: { en: e.target.value, ar: e.target.value } })} /></Field>}
        <Field label={t('Basis', 'الأساس')} as="group">
          <Radio value={f.basis} onValueChange={(v) => set({ basis: v as Basis })} orientation="horizontal"
            options={[{ value: 'measured', label: t('Measured', 'مقيس') }, { value: 'estimated', label: t('Estimated', 'تقديري') }, { value: 'unknown', label: t('Unknown', 'غير معروف') }]} />
        </Field>
        {f.basis !== 'unknown' && (
          <Field label={t('Value', 'القيمة')} error={errors.value}>
            <NumberInput value={f.value} onValueChange={(v) => set({ value: v })} locale={lang} format={f.unit === 'sar' ? 'money' : 'integer'}
              unit={f.unit === 'percent' ? '%' : f.unit === 'min' ? t('min', 'دقيقة') : f.unit === 'month' ? t('a month', 'شهريًا') : undefined} />
          </Field>
        )}
        <Field label={t('Source', 'المصدر')} hint={f.basis === 'unknown' ? t('Who will find it out.', 'من سيستوضحه.') : t('Report, interview or time study, with date.', 'تقرير أو مقابلة أو دراسة وقت، مع التاريخ.')} error={errors.source} optional={f.basis === 'unknown'}>
          <Input value={f.source ? bi(f.source) : ''} onChange={(e) => set({ source: { en: e.target.value, ar: e.target.value } })} />
        </Field>
      </div>
    </Dialog>
  );
}
