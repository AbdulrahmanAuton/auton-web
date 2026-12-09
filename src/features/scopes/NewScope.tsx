import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Button, Divider, Field, ImpactSummary, Input, PageHeader, PersonPicker, Radio, Select, StickyBar, Textarea, useToast,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { createScope, KEY, listScopes, templateEntries, type ScopeDraft } from './api';
import { TEMPLATES } from './fixtures';
import { Section, useDirectory, useRefresh } from './parts';
import { AutonomyTab, ContentsTab, ReachTab } from './ScopeSections';
import type { Scope, ScopeTemplate } from './types';

/** P4: create a scope from a template, a copy or blank, under a parent it can only narrow (P4.6, P5.4). */
export function NewScope() {
  const t = useT();
  const q = useApi([KEY, 'scopes'], listScopes);
  return (
    <Shell title={t('New scope', 'نطاق جديد')} width="reading" breadcrumbs={[{ label: t('Access', 'الوصول') }, { label: t('Scopes', 'النطاقات'), href: '/access/scopes' }, { label: t('New scope', 'نطاق جديد') }]}>
      <Async q={q} what={{ en: 'scopes', ar: 'النطاقات' }}>{(all) => <Form all={all} />}</Async>
    </Shell>
  );
}

function Form({ all }: { all: Scope[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const dir = useDirectory();
  const refresh = useRefresh();
  const { show: toast } = useToast();
  const { user, has } = useSession();
  const [params] = useSearchParams();
  const copyOf = all.find((s) => s.id === params.get('copy'));
  // Team admins create only under their own team's scopes (P5.4).
  const parents = all.filter((s) => s.status === 'active' && s.layer !== 'team' && (has('admin') || s.teamId === user?.teamId));
  const [start, setStart] = useState<ScopeTemplate['id'] | 'copy'>(copyOf ? 'copy' : 'finance');
  const [copyId, setCopyId] = useState(copyOf?.id ?? all.find((s) => s.layer === 'team')?.id ?? '');
  const [parentId, setParentId] = useState(copyOf?.parentId ?? (has('admin') ? 's_fin' : parents[0]?.id ?? 's_org'));
  const parent = all.find((s) => s.id === parentId)!;
  const fit = (entries: Scope['entries']) => entries.filter((e) => parent.entries.some((p) => p.id === e.id)).map((e) => ({ ...e, source: (e.source === 'locked' ? 'locked' : 'inherited') as Scope['entries'][number]['source'] }));
  const seed = (s: typeof start, cid = copyId): Scope['entries'] => fit(s === 'copy' ? all.find((x) => x.id === cid)?.entries ?? [] : templateEntries(s));
  const [draft, setDraft] = useState<ScopeDraft>(() => ({
    name: copyOf ? { en: `${copyOf.name.en} copy`, ar: `نسخة من ${copyOf.name.ar}` } : { en: '', ar: '' },
    description: copyOf?.description ?? { en: '', ar: '' },
    entries: seed(copyOf ? 'copy' : 'finance', copyOf?.id), audience: 'team', limits: { ...parent.limits }, serviceIdentity: { allowed: false }, locks: [],
    ownerId: user?.id ?? '', parentId,
  }));
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fake: Scope = useMemo(() => ({ ...draft, id: 'new', layer: parent.layer === 'baseline' ? 'department' : 'team', status: 'active', version: 0, changedAt: new Date().toISOString(), changedById: user?.id ?? '', assignments: [], agentIds: [], parentId } as Scope), [draft, parent, parentId, user]);

  const restart = (s: typeof start, cid = copyId) => { setStart(s); setDraft((d) => ({ ...d, entries: seed(s, cid) })); };
  const submit = async () => {
    const e: Record<string, string> = {};
    if (!draft.name.en.trim()) e.nameEn = t('Add an English name.', 'أضف الاسم بالإنجليزية.');
    if (!draft.name.ar.trim()) e.nameAr = t('Add an Arabic name.', 'أضف الاسم بالعربية.');
    if (!draft.ownerId) e.owner = t('Choose one owner.', 'اختر مالكًا واحدًا.');
    if (!reason.trim()) e.reason = t('Give a reason. It goes in the ledger.', 'اكتب السبب، فهو يُحفظ في السجل.');
    if (draft.serviceIdentity.allowed && !draft.serviceIdentity.approverId) e.svc = '1';
    setErrors(e);
    if (Object.keys(e).length) { document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); return; }
    setBusy(true);
    try {
      const s = await createScope({ ...draft, parentId, layer: fake.layer }, { en: reason, ar: reason });
      refresh();
      toast({ message: t('Scope saved. Version 1.', 'حُفظ النطاق، الإصدار 1.'), tone: 'success' });
      nav(`/access/scopes/${s.id}?tab=assign`);
    } catch { toast({ message: t("Couldn't save. Nothing changed.", 'تعذّر الحفظ، ولم يتغير شيء.'), tone: 'danger' }); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-s6 pb-s7">
      <PageHeader title={t('New scope', 'نطاق جديد')} />
      <Section id="start" title={t('Start from', 'البدء من')}>
        <Radio value={start} onValueChange={(v) => restart(v as typeof start)} aria-label={t('Start from', 'البدء من')}
          options={[...TEMPLATES.map((x) => ({ value: x.id, label: bi(x.name), hint: bi(x.detail) })), { value: 'copy', label: t('Copy of a scope', 'نسخة من نطاق'), hint: t('Keeps only what the parent allows', 'يُبقي فقط ما يسمح به النطاق الأعلى') }]} />
        {start === 'copy' && (
          <Field label={t('Scope to copy', 'النطاق المراد نسخه')} locale={lang}>
            <Select value={copyId} onChange={(e) => { setCopyId(e.target.value); restart('copy', e.target.value); }} width="full">
              {all.filter((s) => s.layer !== 'baseline').map((s) => <option key={s.id} value={s.id}>{bi(s.name)}</option>)}
            </Select>
          </Field>
        )}
        <Field label={t('Parent scope', 'النطاق الأعلى')} hint={t('The new scope can only be narrower', 'لا يكون النطاق الجديد إلا أضيق منه')} locale={lang}>
          <Select value={parentId} width="full" onChange={(e) => { const p = all.find((s) => s.id === e.target.value)!; setParentId(p.id); setDraft((d) => ({ ...d, parentId: p.id, limits: { ...p.limits }, entries: d.entries.filter((x) => p.entries.some((y) => y.id === x.id)) })); }}>
            {parents.map((s) => <option key={s.id} value={s.id}>{bi(s.name)}</option>)}
          </Select>
        </Field>
      </Section>
      <Divider spacing="none" />
      <Section id="about" title={t('Name and owner', 'الاسم والمالك')}>
        <div className="grid gap-s4 min-[720px]:grid-cols-2">
          <Field label={t('Name in English', 'الاسم بالإنجليزية')} error={errors.nameEn} locale={lang}><Input dir="ltr" value={draft.name.en} onChange={(e) => setDraft({ ...draft, name: { ...draft.name, en: e.target.value } })} /></Field>
          <Field label={t('Name in Arabic', 'الاسم بالعربية')} error={errors.nameAr} locale={lang}><Input dir="rtl" value={draft.name.ar} onChange={(e) => setDraft({ ...draft, name: { ...draft.name, ar: e.target.value } })} /></Field>
        </div>
        <PersonPicker kind="person" entries={dir.filter((d) => d.type === 'person' && !d.left)} value={draft.ownerId || null} label={t('Owner', 'المالك')} hint={t('One person', 'شخص واحد')} invalid={!!errors.owner} locale={lang}
          onValueChange={(v) => setDraft({ ...draft, ownerId: (v as string) ?? '' })} />
        <div className="grid gap-s4 min-[720px]:grid-cols-2">
          <Field label={t('Description in English', 'الوصف بالإنجليزية')} hint={t('Builders see it', 'يراه المطوّرون')} optional locale={lang}><Textarea dir="ltr" rows={2} value={draft.description.en} onChange={(e) => setDraft({ ...draft, description: { ...draft.description, en: e.target.value } })} /></Field>
          <Field label={t('Description in Arabic', 'الوصف بالعربية')} optional locale={lang}><Textarea dir="rtl" rows={2} value={draft.description.ar} onChange={(e) => setDraft({ ...draft, description: { ...draft.description, ar: e.target.value } })} /></Field>
        </div>
      </Section>
      <Divider spacing="none" />
      <Section id="contents" title={t('Contents', 'المحتويات')}>
        <ContentsTab scope={fake} draft={draft} setDraft={setDraft} editing parent={parent} all={all} onRemoveMissing={() => {}} />
      </Section>
      <Divider spacing="none" />
      <Section id="autonomy" title={t('Autonomy', 'الاستقلالية')}>
        <AutonomyTab scope={fake} draft={draft} setDraft={setDraft} editing parent={parent} all={all} />
      </Section>
      <Divider spacing="none" />
      <ReachTab scope={fake} draft={draft} setDraft={setDraft} editing parent={parent} all={all} />
      <Divider spacing="none" />
      <Section id="preview" title={t('Who it affects', 'من يتأثر به')}>
        <ImpactSummary density="inline" heading={false} locale={lang} items={[{ kind: 'agents', direction: 'affected', count: 0 }, { kind: 'people', direction: 'gain', count: 0 }]}
          scopeText={t('Nothing until you assign it', 'لا شيء حتى تُسنده')} />
        <Field label={t('Why this scope', 'سبب إنشاء النطاق')} error={errors.reason} locale={lang}><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Section>
      <StickyBar placement="bottom" locale={lang} className="-mx-s4 w-auto"
        start={<span className="text-label text-fg-secondary">{t(`${draft.entries.length} items under ${bi(parent.name)}`, `${draft.entries.length} عنصرًا ضمن ${bi(parent.name)}`)}</span>}
        end={<Button variant="primary" loading={busy} onClick={submit}>{t('Create scope', 'إنشاء النطاق')}</Button>} />
    </div>
  );
}
