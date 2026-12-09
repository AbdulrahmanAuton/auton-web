import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Boxes } from 'lucide-react';
import {
  Button, DataTable, Dialog, DiffView, Field, InlineAlert, Input, ListRow, PageHeader, PersonPicker, Radio, RelativeTime, Select, StatusText,
  TextButton, type DataTableColumn, type DirectoryEntry,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { PEOPLE } from '../../api/fixtures/people';
import { TEAMS } from '../../api/fixtures/org';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import {
  getAgent, listAgents, listBlueprints, missingPeople, publishAgent, resolveConcurrent, resolveGap, setApproval, setPeople, startAgent,
} from './api';
import type { ApprovalRule, BuildStep, FdeAgent, Gap } from './types';
import { AgentName, FdeShell, GrantNote, Section, Who, useAct } from './ui';

function useStatus() {
  const t = useT();
  return (s: FdeAgent['status']) => ({
    draft: <StatusText tone="neutral">{t('Draft', 'مسودة')}</StatusText>,
    testing: <StatusText tone="neutral">{t('In test', 'قيد الاختبار')}</StatusText>,
    published: <StatusText tone="success">{t('Published', 'منشور')}</StatusText>,
  }[s]);
}

function useDirectory(): DirectoryEntry[] {
  const bi = useBi();
  return PEOPLE.filter((p) => p.status === 'active').map((p) => ({ id: p.id, type: 'person', name: bi(p.name), email: p.email, team: bi(TEAMS.find((x) => x.id === p.teamId)?.name ?? { en: '', ar: '' }) }));
}

/** /fde/build: agents built for this customer, from a blueprint or from scratch (F3.1). */
export function BuildPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const status = useStatus();
  const act = useAct();
  const { org } = useSession();
  const [params, setParams] = useSearchParams();
  const q = useApi(['fde', 'agents', org.id], () => listAgents(org.id));
  const bps = useApi(['fde', 'blueprints'], listBlueprints);
  const [open, setOpen] = useState(params.get('new') === '1');
  const [from, setFrom] = useState<'blueprint' | 'scratch'>('blueprint');
  const [bp, setBp] = useState('');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const chosen = bps.data?.find((b) => b.id === bp);

  const cols: DataTableColumn<FdeAgent>[] = [
    { id: 'name', header: t('Agent', 'الوكيل'), width: 240, list: 'title', sortValue: (a) => bi(a.name), cell: (a) => <AgentName id={a.id} name={bi(a.name)} /> },
    { id: 'version', header: t('Version', 'الإصدار'), width: 90, list: 'none', cell: (a) => <span className="tabular-nums">{a.version}</span> },
    { id: 'status', header: t('Status', 'الحالة'), width: 130, list: 'trailing', sortValue: (a) => a.status, cell: (a) => status(a.status) },
    { id: 'from', header: t('Started from', 'بدأ من'), width: 220, list: 'meta', cell: (a) => (a.from.kind === 'blueprint' ? bi(a.from.name!) : t('Scratch', 'الصفر')) },
    { id: 'people', header: t('Owner, reviewer, deputy', 'المالك والمراجع والنائب'), width: 220, list: 'meta', sortValue: (a) => missingPeople(a).length,
      cell: (a) => { const m = missingPeople(a).length; return m ? <StatusText tone="warning">{t(`${m} not named`, `${m} لم يُسمَّ`)}</StatusText> : a.ownerId === 'p_fde_ali' ? <StatusText tone="warning">{t('You own it', 'أنت المالك')}</StatusText> : <StatusText tone="success">{t('All named', 'سُمّي الجميع')}</StatusText>; } },
    { id: 'gaps', header: t('Not approved yet', 'لم يُعتمد بعد'), width: 140, list: 'none', align: 'end', sortValue: (a) => a.gaps.filter((g) => g.status !== 'replaced').length,
      cell: (a) => { const n = a.gaps.filter((g) => g.status === 'not_approved').length; return n ? <StatusText tone="warning">{n}</StatusText> : <span className="tabular-nums text-fg-tertiary">0</span>; } },
    { id: 'updated', header: t('Updated', 'آخر تحديث'), width: 120, list: 'none', priority: 'low', sortValue: (a) => a.updatedAt, cell: (a) => <RelativeTime date={a.updatedAt} locale={lang} tone="inherit" /> },
  ];

  const close = (o: boolean) => { setOpen(o); if (!o) { setErrors({}); setParams((p) => { p.delete('new'); return p; }, { replace: true }); } };

  return (
    <FdeShell title={t('Agents', 'الوكلاء')}>
      <PageHeader title={t(`Agents for ${bi(org.name)}`, `وكلاء ${bi(org.name)}`)} actions={<Button variant="primary" onClick={() => setOpen(true)}>{t('New agent', 'وكيل جديد')}</Button>} />
      <GrantNote />
      <div className="mt-s5">
        <Async q={q} what={{ en: 'agents', ar: 'الوكلاء' }} isEmpty={(d) => d.length === 0}
          empty={{ kind: 'first-use', icon: Boxes, title: t('No agents built here yet', 'لم يُبنَ أي وكيل هنا بعد'), description: t('Start from a blueprint to reuse what worked at other customers.', 'ابدأ من مخطط جاهز لتستفيد مما نجح لدى عملاء آخرين.'), action: { label: t('New agent', 'وكيل جديد'), onSelect: () => setOpen(true) } }}>
          {(list) => <DataTable label={t('Agents', 'الوكلاء')} locale={lang} columns={cols} rows={list} getRowId={(a) => a.id} rowLabel={(a) => bi(a.name)} rowHref={(a) => `/fde/build/${a.id}`} paging="none" />}
        </Async>
      </div>
      <Dialog open={open} onOpenChange={close} locale={lang} title={t('New agent', 'وكيل جديد')} confirmLabel={t('Create draft', 'إنشاء مسودة')} pendingLabel={t('Creating', 'جارٍ الإنشاء')}
        onConfirm={async () => {
          const e: Record<string, string> = {};
          if (name.trim().length < 3) e.name = t('Name the agent by what it does.', 'سمِّ الوكيل بما يفعله.');
          if (from === 'blueprint' && !bp) e.bp = t('Choose a blueprint or start from scratch.', 'اختر مخططًا جاهزًا أو ابدأ من الصفر.');
          setErrors(e);
          if (Object.keys(e).length) throw new ApiError('error', 'invalid');
          const id = await act(() => startAgent(org.id, { name: name.trim(), blueprintId: from === 'blueprint' ? bp : undefined }), t('Draft created. Recorded in the ledger.', 'أُنشئت المسودة وسُجّلت في السجل.'));
          if (id) nav(`/fde/build/${id}?case=clean`);
        }}>
        <div className="flex flex-col gap-s4">
          <Field label={t('Start from', 'البداية من')} as="group">
            <Radio value={from} onValueChange={(v) => setFrom(v as 'blueprint' | 'scratch')} orientation="horizontal"
              options={[{ value: 'blueprint', label: t('A blueprint', 'مخطط جاهز') }, { value: 'scratch', label: t('Scratch', 'الصفر') }]} />
          </Field>
          {from === 'blueprint' && (
            <Field label={t('Blueprint', 'المخطط الجاهز')} error={errors.bp} loading={bps.isLoading}
              hint={chosen?.needs.length ? t(`Needs ${chosen.needs.join(', ')}. Anything not approved here is listed on the draft.`, `يحتاج ${chosen.needs.join('، ')}. ما لم يُعتمد هنا يظهر في المسودة.`) : undefined}>
              <Select value={bp} onChange={(e) => { setBp(e.target.value); if (!name) setName(bi(bps.data!.find((b) => b.id === e.target.value)!.name)); }} placeholder={t('Choose', 'اختر')} width="full">
                {(bps.data ?? []).map((b) => <option key={b.id} value={b.id}>{bi(b.name)} · {b.version}</option>)}
              </Select>
            </Field>
          )}
          <Field label={t('Name', 'الاسم')} error={errors.name}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        </div>
      </Dialog>
    </FdeShell>
  );
}

const LEVEL = (t: (a: string, b: string) => string) => ({ none: t('No approval', 'دون اعتماد'), one: t('One approver', 'معتمِد واحد'), two: t('Two approvers', 'معتمِدان') });

/** /fde/build/:id: what an agent needs before it can be published for this customer (F3.2 to F3.6). Full editing lives in the builder. */
export function AgentBuildPage() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const act = useAct();
  const status = useStatus();
  const dir = useDirectory();
  const q = useApi(['fde', 'agent', id], () => getAgent(id));
  const [people, setPeopleState] = useState<{ ownerId?: string; reviewerId?: string; deputyId?: string }>({});
  const [publishAsk, setPublishAsk] = useState(false);
  const [replace, setReplace] = useState<Gap | null>(null);
  const [replacement, setReplacement] = useState('');
  const [policyHit, setPolicyHit] = useState<ApprovalRule | null>(null);
  useEffect(() => { if (q.data) setPeopleState({ ownerId: q.data.ownerId, reviewerId: q.data.reviewerId, deputyId: q.data.deputyId }); }, [q.data]);
  const name = q.data ? bi(q.data.name) : t('Agent', 'الوكيل');
  const L = LEVEL(t);
  const words = { ownerId: t('owner', 'المالك'), reviewerId: t('reviewer', 'المراجع'), deputyId: t('deputy', 'النائب') };

  return (
    <FdeShell title={name} breadcrumbs={[{ label: t('Agents', 'الوكلاء'), href: '/fde/build' }, { label: name }]}>
      <Async q={q} what={{ en: 'this agent', ar: 'هذا الوكيل' }}>
        {(a) => {
          const missing = missingPeople({ ...a, ...people });
          const open = a.gaps.filter((g) => g.status === 'not_approved');
          const dirty = people.ownerId !== a.ownerId || people.reviewerId !== a.reviewerId || people.deputyId !== a.deputyId;
          const stepCols: DataTableColumn<BuildStep>[] = [
            { id: 'name', header: t('Step', 'الخطوة'), width: 200, list: 'title', cell: (s) => bi(s.name) },
            { id: 'trigger', header: t('Trigger', 'المشغّل'), width: 280, list: 'meta', cell: (s) => <span>{{ manual: t('Manual', 'يدوي'), schedule: t('Schedule', 'مجدول'), event: t('Event', 'حدث'), api: t('API', 'واجهة برمجية'), agent: t('Another agent', 'وكيل آخر') }[s.trigger]} · {bi(s.triggerDetail)}</span> },
            { id: 'model', header: t('Model', 'النموذج'), width: 220, list: 'trailing', cell: (s) => <bdi dir="auto">{s.model}</bdi> },
          ];
          const apCols: DataTableColumn<ApprovalRule>[] = [
            { id: 'action', header: t('Action', 'الإجراء'), width: 260, list: 'title', cell: (r) => bi(r.action) },
            { id: 'level', header: t('Needs', 'يحتاج'), width: 200, list: 'trailing',
              cell: (r) => (
                <Select aria-label={t(`Approval for ${bi(r.action)}`, `اعتماد ${bi(r.action)}`)} value={r.level}
                  onChange={async (e) => {
                    const v = e.target.value as ApprovalRule['level'];
                    try { await act(() => setApproval(a.id, r.id, v), t('Approval level saved.', 'حُفظ مستوى الاعتماد.'), { silentError: true }); setPolicyHit(null); }
                    catch (err) { if (err instanceof ApiError && err.kind === 'conflict') setPolicyHit(r); }
                  }}>
                  {(['none', 'one', 'two'] as const).map((l) => <option key={l} value={l}>{L[l]}</option>)}
                </Select>
              ) },
            { id: 'policy', header: t('Customer policy', 'سياسة العميل'), width: 260, list: 'meta', cell: (r) => <span>{bi(r.policy)} · {t('at least', 'على الأقل')} {L[r.policyMin].toLowerCase()}</span> },
          ];
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader kind={{ label: t('Agents', 'الوكلاء'), href: '/fde/build' }} title={<AgentName id={a.id} name={bi(a.name)} size="md" />} description={bi(a.purpose) || undefined}
                facts={[
                  { label: t('Status', 'الحالة'), value: status(a.status) },
                  { label: t('Version', 'الإصدار'), value: a.version, numeric: true },
                  { label: t('Started from', 'بدأ من'), value: a.from.kind === 'blueprint' ? bi(a.from.name!) : t('Scratch', 'الصفر') },
                  { label: t('Owner', 'المالك'), value: <Who id={a.ownerId} /> },
                  { label: t('Updated', 'آخر تحديث'), value: <RelativeTime date={a.updatedAt} locale={lang} tone="inherit" /> },
                ]}
                actions={<>
                  <Button variant="secondary" onClick={() => { window.location.href = `/build/agents/${a.id}?org=${a.orgId}`; }}>{t('Open in builder', 'فتح في أداة البناء')}</Button>
                  {a.status === 'draft' && <Button variant="primary" onClick={() => setPublishAsk(true)}>{t('Publish to test', 'النشر للاختبار')}</Button>}
                </>} />
              <GrantNote />

              {a.concurrent && (
                <Section first id="conflict" title={t('Changed since you opened it', 'تغيّر منذ فتحته')}>
                  <InlineAlert tone="warning" locale={lang} message={t(`${bi(a.concurrent.by)} saved this draft ${'at ' + new Date(a.concurrent.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. Review both before saving yours.`, `حفظت ${bi(a.concurrent.by)} هذه المسودة الساعة ${new Date(a.concurrent.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. راجع النسختين قبل حفظ نسختك.`)} />
                  <DiffView mode="conflict" before={a.concurrent.before} after={a.concurrent.yours} theirs={a.concurrent.theirs} locale={lang}
                    fields={[{ key: 'instructions', label: t('Instructions', 'التعليمات') }, { key: 'threshold', label: t('Variance threshold', 'حد الفرق') }, { key: 'model', label: t('Model', 'النموذج') }]} />
                  <div className="flex flex-wrap gap-s3">
                    <Button variant="secondary" onClick={() => act(() => resolveConcurrent(a.id, 'both'), t(`Saved with ${bi(a.concurrent!.by)}'s change and yours.`, `حُفظ مع تغيير ${bi(a.concurrent!.by)} وتغييرك.`))}>{t('Keep both changes', 'الإبقاء على التغييرين')}</Button>
                    <TextButton tone="muted" onClick={() => act(() => resolveConcurrent(a.id, 'theirs'), t('Your change was discarded.', 'تُرك تغييرك.'))}>{t('Discard mine', 'ترك تغييري')}</TextButton>
                  </div>
                </Section>
              )}

              <Section first={!a.concurrent} id="gaps" title={t('Not approved by the customer', 'غير معتمد لدى العميل')} count={a.gaps.length}>
                {a.gaps.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('Everything this agent uses is approved here.', 'كل ما يستخدمه هذا الوكيل معتمد هنا.')}</p> : (
                  <ul className="m-0 flex list-none flex-col p-0">
                    {a.gaps.map((g) => (
                      <ListRow key={g.id} locale={lang} title={<bdi dir="ltr">{g.name}</bdi>}
                        meta={[{ tool: t('Tool', 'أداة'), connector: t('Connector', 'موصّل'), model: t('Model', 'نموذج') }[g.kind], ...(g.replacement ? [t(`Replaced with ${g.replacement}`, `استُبدل بـ ${g.replacement}`)] : [])]}
                        trailing={g.status === 'not_approved'
                          ? <span className="flex items-center gap-s3">
                              <TextButton onClick={() => act(() => resolveGap(a.id, g.id, { request: true }), t(`Requested ${g.name} from Noura.`, `طُلب ${g.name} من نورة.`))}>{t('Request', 'طلب')}</TextButton>
                              <TextButton tone="muted" onClick={() => { setReplace(g); setReplacement(''); }}>{t('Replace', 'استبدال')}</TextButton>
                            </span>
                          : g.status === 'requested'
                            ? <StatusText tone="neutral" detail={<RelativeTime date={g.requestedAt} locale={lang} tone="inherit" />}>{t('Requested', 'مطلوب')}</StatusText>
                            : <StatusText tone="success">{t('Replaced', 'استُبدل')}</StatusText>} />
                    ))}
                  </ul>
                )}
              </Section>

              <Section id="setup" title={t('Setup', 'الإعداد')}>
                <DataTable label={t('Steps', 'الخطوات')} locale={lang} columns={stepCols} rows={a.steps} getRowId={(s) => s.id} rowLabel={(s) => bi(s.name)} paging="none"
                  empty={<p className="m-0 py-s4 text-body-sm text-fg-tertiary">{t('No steps yet. Add them in the builder.', 'لا خطوات بعد. أضفها في أداة البناء.')}</p>} />
                <dl className="m-0 grid grid-cols-1 gap-s4 min-[720px]:grid-cols-2">
                  <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Tools', 'الأدوات')}</dt><dd className="m-0 text-body-sm"><bdi dir="ltr">{a.tools.join(', ') || '0'}</bdi></dd></div>
                  <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Knowledge', 'المعرفة')}</dt><dd className="m-0 text-body-sm">{a.knowledge.map(bi).join(lang === 'ar' ? '، ' : ', ') || t('None', 'لا شيء')}</dd></div>
                </dl>
              </Section>

              <Section id="approvals" title={t('Actions that need approval', 'الإجراءات التي تحتاج اعتمادًا')} count={a.approvals.length}>
                {policyHit && <InlineAlert tone="danger" locale={lang} focusOnMount message={t(`Not saved: ${bi(policyHit.policy)} needs at least ${L[policyHit.policyMin].toLowerCase()} for ${bi(policyHit.action).toLowerCase()}.`, `لم يُحفظ: تشترط ${bi(policyHit.policy)} ${L[policyHit.policyMin]} على الأقل لـ${bi(policyHit.action)}.`)} />}
                <DataTable label={t('Approvals', 'الاعتمادات')} locale={lang} columns={apCols} rows={a.approvals} getRowId={(r) => r.id} rowLabel={(r) => bi(r.action)} paging="none"
                  empty={<p className="m-0 py-s4 text-body-sm text-fg-tertiary">{t('No actions on customer systems.', 'لا إجراءات على أنظمة العميل.')}</p>} />
              </Section>

              <Section id="people" title={t('Owner, reviewer and deputy', 'المالك والمراجع والنائب')}>
                <div className="grid max-w-[48rem] grid-cols-1 gap-s4 min-[720px]:grid-cols-3">
                  <PersonPicker label={t('Owner', 'المالك')} entries={dir} value={people.ownerId ?? null} onValueChange={(v) => setPeopleState((p) => ({ ...p, ownerId: (v as string) || undefined }))} locale={lang}
                    hint={people.ownerId === 'p_fde_ali' ? t('Transfer to customer staff before handover.', 'انقلها إلى موظفي العميل قبل التسليم.') : undefined} invalid={publishAsk && !people.ownerId} />
                  <PersonPicker label={t('Reviewer', 'المراجع')} entries={dir} value={people.reviewerId ?? null} onValueChange={(v) => setPeopleState((p) => ({ ...p, reviewerId: (v as string) || undefined }))} exclude={people.ownerId ? [people.ownerId] : []} locale={lang} />
                  <PersonPicker label={t('Deputy', 'النائب')} entries={dir} value={people.deputyId ?? null} onValueChange={(v) => setPeopleState((p) => ({ ...p, deputyId: (v as string) || undefined }))} exclude={people.ownerId ? [people.ownerId] : []} locale={lang} />
                </div>
                <Button variant="secondary" size="sm" className="self-start" disabled={!dirty} onClick={() => act(() => setPeople(a.id, people), t('People saved. Each was told.', 'حُفظ الأشخاص وأُبلغ كل منهم.'))}>{t('Save people', 'حفظ الأشخاص')}</Button>
              </Section>

              <Dialog open={publishAsk} onOpenChange={setPublishAsk} locale={lang} size="sm"
                title={missing.length || open.length ? t('Not ready to publish', 'غير جاهز للنشر') : t(`Publish ${bi(a.name)} to test?`, `نشر ${bi(a.name)} للاختبار؟`)}
                description={missing.length
                  ? t(`Name the ${missing.map((m) => words[m]).join(' and ')} first.`, `سمِّ ${missing.map((m) => words[m]).join(' و')} أولًا.`)
                  : open.length ? t(`${open.length} items are not approved by the customer: ${open.map((g) => g.name).join(', ')}. Request or replace each.`, `${open.length} عناصر غير معتمدة لدى العميل: ${open.map((g) => g.name).join('، ')}. اطلب كلًا منها أو استبدله.`)
                  : t('It runs in test only. Production needs a release the customer admin approves.', 'يعمل في الاختبار فقط، والإنتاج يحتاج إصدارًا يعتمده مسؤول العميل.')}
                confirmLabel={missing.length || open.length ? undefined : t('Publish to test', 'النشر للاختبار')}
                onConfirm={missing.length || open.length ? undefined : () => act(() => publishAgent(a.id), t('Published to test. Recorded in the ledger.', 'نُشر للاختبار وسُجّل في السجل.'))} />

              <Dialog open={!!replace} onOpenChange={(o) => !o && setReplace(null)} locale={lang} size="sm" title={t(`Replace ${replace?.name ?? ''}`, `استبدال ${replace?.name ?? ''}`)}
                confirmLabel={t('Replace', 'استبدال')} confirmDisabled={!replacement}
                onConfirm={() => act(() => resolveGap(a.id, replace!.id, { replacement }), t(`Replaced with ${replacement}.`, `استُبدل بـ ${replacement}.`))}>
                <Field label={t('Approved here', 'المعتمد هنا')}>
                  <Select value={replacement} onChange={(e) => setReplacement(e.target.value)} placeholder={t('Choose', 'اختر')} width="full">
                    {(replace?.kind === 'model' ? ['Allam 2 (in Kingdom)', 'Small model, fast route'] : replace?.kind === 'tool' ? ['sp.read', 'sap.read_ledger'] : ['SAP S/4HANA', 'SharePoint']).map((o) => <option key={o} value={o}>{o}</option>)}
                  </Select>
                </Field>
              </Dialog>
            </div>
          );
        }}
      </Async>
    </FdeShell>
  );
}
