import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Lock, Menu as MenuIcon } from 'lucide-react';
import {
  Button, ChangeReview, Divider, Field, Icon, InlineAlert, Menu, PageHeader, SectionRail, Select, Sheet, StickyBar, TextButton, useToast,
  type Change, type ChangeState, type DiffField, type Fact, type ImpactItem,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { PEOPLE, person } from '../../api/fixtures/people';
import { useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { AreaId, ChangeRecord, FieldDef, ImpactDef, Val, Values } from './types';

// ---------------------------------------------------------------- navigation

/** Where an area is edited. */
export function areaPath(area: AreaId) {
  const id = area === 'residency' ? 'organisation' : area === 'routes' ? 'models' : area === 'change_rules' ? 'changes' : area;
  return SETTINGS_GROUPS.flatMap((g) => g.items).find((s) => s.id === id)?.path ?? '/settings';
}

type Section = { id: string; label: Bi; path: string };
type Group = { label: Bi; items: Section[] };

export const SETTINGS_GROUPS: Group[] = [
  { label: { en: 'Organisation', ar: 'المنظمة' }, items: [
    { id: 'home', label: { en: 'Overview', ar: 'نظرة عامة' }, path: '/settings' },
    { id: 'organisation', label: { en: 'Profile and residency', ar: 'الملف وموقع البيانات' }, path: '/settings/organisation' },
    { id: 'language', label: { en: 'Language and formats', ar: 'اللغة والتنسيقات' }, path: '/settings/language' },
    { id: 'channels', label: { en: 'Channels', ar: 'القنوات' }, path: '/settings/channels' },
  ] },
  { label: { en: 'Platform', ar: 'المنصة' }, items: [
    { id: 'environments', label: { en: 'Environments', ar: 'البيئات' }, path: '/settings/environments' },
    { id: 'models', label: { en: 'Models and routes', ar: 'النماذج والمسارات' }, path: '/settings/models' },
    { id: 'quotas', label: { en: 'Quotas', ar: 'الحصص' }, path: '/settings/quotas' },
    { id: 'guardrails', label: { en: 'Guardrails and personal data', ar: 'الضوابط والبيانات الشخصية' }, path: '/settings/guardrails' },
    { id: 'sync', label: { en: 'Data sync', ar: 'مزامنة البيانات' }, path: '/settings/sync' },
    { id: 'features', label: { en: 'Features', ar: 'الميزات' }, path: '/settings/features' },
    { id: 'api_keys', label: { en: 'API keys and webhooks', ar: 'مفاتيح API وخطافات الويب' }, path: '/settings/api-keys' },
    { id: 'tracing', label: { en: 'Tracing and logs', ar: 'التتبع والسجلات' }, path: '/settings/tracing' },
  ] },
  { label: { en: 'Building', ar: 'البناء' }, items: [
    { id: 'builder_defaults', label: { en: 'Builder defaults', ar: 'إعدادات البناء الافتراضية' }, path: '/settings/builder-defaults' },
    { id: 'fde_rights', label: { en: 'FDE permissions', ar: 'صلاحيات المهندسين الميدانيين' }, path: '/settings/fde' },
  ] },
  { label: { en: 'Change control', ar: 'ضبط التغييرات' }, items: [
    { id: 'changes', label: { en: 'Changes', ar: 'التغييرات' }, path: '/settings/changes' },
    { id: 'configuration', label: { en: 'Import and export', ar: 'الاستيراد والتصدير' }, path: '/settings/configuration' },
    { id: 'enforcement', label: { en: 'Enforcement', ar: 'التطبيق والإنفاذ' }, path: '/settings/enforcement' },
  ] },
];

/** Problems, not totals, on the rail (settings-pages). */
function useRailSignals() {
  const changes = useApi(['settings', 'changes'], api.listChanges);
  const models = useApi(['settings', 'models'], api.getModels);
  const keys = useApi(['settings', 'keys'], api.getKeys);
  const waiting = changes.data?.filter((c) => c.state === 'pending-approval').length;
  return {
    changes: waiting ? { count: waiting, tone: 'neutral' as const } : undefined,
    models: models.data?.providers.some((p) => p.status === 'key_rejected') ? { tone: 'danger' as const } : undefined,
    api_keys: keys.data?.keys.some((k) => k.status === 'expiring') ? { tone: 'warning' as const } : undefined,
  } as Record<string, { count?: number; tone: 'neutral' | 'warning' | 'danger' } | undefined>;
}

export function SettingsRail({ active }: { active: string }) {
  const bi = useBi();
  const t = useT();
  const lang = useLang();
  const nav = useNavigate();
  const signals = useRailSignals();
  const paths = Object.fromEntries(SETTINGS_GROUPS.flatMap((g) => g.items.map((s) => [s.id, s.path])));
  return (
    <SectionRail
      mode="route" activeId={active} locale={lang} label={t('Settings sections', 'أقسام الإعدادات')} filterable={false}
      onNavigate={(id) => nav(paths[id])}
      groups={SETTINGS_GROUPS.map((g) => ({
        label: bi(g.label),
        items: g.items.map((s) => {
          const sig = signals[s.id];
          return {
            id: s.id, href: s.path, label: bi(s.label), count: sig?.count, tone: sig?.tone,
            countLabel: sig?.count ? t(`${sig.count} waiting`, `${sig.count} بانتظار الاعتماد`) : undefined,
          };
        }),
      }))}
    />
  );
}

/** In-app links inside a page go through the router (keeps unsaved state and the mock store). */
export function useRouterLinks() {
  const nav = useNavigate();
  return (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement).closest('a');
    const href = a?.getAttribute('href');
    if (!a || !href || !href.startsWith('/') || a.target) return;
    e.preventDefault();
    nav(href);
  };
}

/** Below 1100px the rail moves into a menu in the top bar. */
function SectionsMenu() {
  const bi = useBi();
  const t = useT();
  const nav = useNavigate();
  return (
    <div className="min-[1100px]:hidden">
      <Menu
        align="end"
        trigger={<Button variant="ghost" size="sm" iconStart={MenuIcon}>{t('Sections', 'الأقسام')}</Button>}
        items={SETTINGS_GROUPS.flatMap((g, i) => [
          ...(i > 0 ? [{ type: 'separator' as const }] : []),
          { type: 'label' as const, label: bi(g.label) },
          ...g.items.map((s) => ({ label: bi(s.label), onSelect: () => nav(s.path) })),
        ])}
      />
    </div>
  );
}

export function SettingsPage({ id, title, description, facts, actions, loading, children, crumbs, bare }: {
  id: string; title: string; description?: ReactNode; facts?: Fact[]; actions?: ReactNode; loading?: boolean; children: ReactNode;
  crumbs?: { label: string; href?: string }[];
  /** The child renders its own h1 (ChangeReview page layout). */
  bare?: boolean;
}) {
  const t = useT();
  const home = id === 'home';
  return (
    <Shell
      title={title}
      breadcrumbs={home ? [{ label: t('Settings', 'الإعدادات') }] : [{ label: t('Settings', 'الإعدادات'), href: '/settings' }, ...(crumbs ?? [{ label: title }])]}
      barEnd={<SectionsMenu />}
    >
      <div className="grid gap-s6 pb-s7 min-[1100px]:grid-cols-[216px_minmax(0,1fr)] min-[1100px]:gap-x-s7" onClickCapture={useRouterLinks()}>
        <div className="max-[1099px]:hidden"><SettingsRail active={id} /></div>
        <div className="flex min-w-0 flex-col gap-s6">
          {!bare && <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={title} description={description} facts={facts} actions={actions} loading={loading} />}
          {children}
        </div>
      </div>
    </Shell>
  );
}

/** A titled group of settings rows; hairline above, no box. */
export function Block({ title, action, children, first }: { title: string; action?: ReactNode; children: ReactNode; first?: boolean }) {
  const id = useId();
  return (
    <>
      {!first && <Divider spacing="none" />}
      <section aria-labelledby={id} className="flex min-w-0 flex-col gap-s4">
        <div className="flex min-h-control-sm flex-wrap items-center justify-between gap-s3">
          <h2 id={id} className="m-0 font-display text-heading text-fg-primary">{title}</h2>
          {action}
        </div>
        {children}
      </section>
    </>
  );
}

export function LockedNote({ policy }: { policy: Bi }) {
  const bi = useBi();
  const t = useT();
  return (
    <span className="inline-flex items-center gap-s2 text-caption text-fg-tertiary">
      <Icon icon={Lock} size="sm" />
      {t(`Locked by ${bi(policy)}`, `مقفل بموجب ${bi(policy)}`)}
    </span>
  );
}

// ---------------------------------------------------------------- access

export type Access = { mode: 'edit' | 'request' | 'read'; approval: 'none' | 'second' | 'customer'; reason?: string };

/** Who may change an area: admins edit (second admin where the rules say), FDEs by their rights (P11.10), auditors read. */
export function useAccess(area: AreaId): Access {
  const { has } = useSession();
  const t = useT();
  if (has('admin')) return { mode: 'edit', approval: api.needsSecondAdmin(area) ? 'second' : 'none' };
  if (has('fde')) {
    const right = api.fdeRightFor(area);
    if (right === 'direct') return { mode: 'edit', approval: 'none' };
    if (right === 'approval') return { mode: 'request', approval: 'customer' };
    return { mode: 'read', approval: 'none', reason: t('Only customer admins can change this.', 'يغيّر هذا الإعداد مسؤولو العميل فقط.') };
  }
  return { mode: 'read', approval: 'none', reason: t('You can view these settings. Admins change them.', 'يمكنك عرض هذه الإعدادات، ويغيّرها المسؤولون.') };
}

export function ReadOnlyNote({ access }: { access: Access }) {
  const lang = useLang();
  const t = useT();
  if (access.mode === 'edit') return null;
  if (access.mode === 'request') return <InlineAlert tone="neutral" locale={lang} message={t('Your changes go to a customer admin for approval.', 'تُرسل تغييراتك إلى مسؤول العميل لاعتمادها.')} />;
  return <InlineAlert tone="neutral" locale={lang} message={access.reason} />;
}

/** Admins who may approve another admin's change. One admin: the named deputy (D32 stand-in). */
export function useApprovers() {
  const { user, org } = useSession();
  const single = org.id === 'org_np' || new URLSearchParams(useLocation().search).has('single-admin');
  const admins = PEOPLE.filter((p) => p.roles.includes('admin') && p.status === 'active' && p.id !== user?.id);
  if (single) {
    const d = person(api.deputyId());
    return { single: true, list: d ? [d] : [] };
  }
  return { single: false, list: admins };
}

// ---------------------------------------------------------------- values and diffs

export function useLocalize() {
  const bi = useBi();
  const t = useT();
  const val = (v: Val): string => {
    if (v == null) return '';
    if (typeof v === 'boolean') return v ? t('On', 'مفعّل') : t('Off', 'متوقف');
    if (typeof v === 'number') return v.toLocaleString('en-US');
    if (typeof v === 'string') return v;
    return bi(v);
  };
  return {
    val,
    values: (o: Values) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)])),
    fields: (f: FieldDef[]): DiffField[] => f.map((x) => ({ key: x.key, label: bi(x.label), secret: x.secret })),
    impact: (items: ImpactDef[]): ImpactItem[] => items.map((i) => ({
      kind: i.kind, direction: i.direction, count: i.count, severity: i.severity,
      load: i.names ? async () => i.names!.map((n) => ({ id: n.id, name: bi(n.name), context: n.context ? bi(n.context) : undefined })) : undefined,
    })),
  };
}

/** The change as ChangeReview reads it. */
export function useToChange() {
  const bi = useBi();
  const L = useLocalize();
  const t = useT();
  return (c: ChangeRecord): Change => ({
    id: c.id, title: bi(c.title), author: { name: bi(person(c.authorId)?.name ?? c.authorId) }, at: c.at,
    environment: c.environment === 'production' ? t('Production', 'الإنتاج') : c.environment === 'test' ? t('Test', 'الاختبار') : c.environment === 'draft' ? t('Draft', 'المسودة') : t('All environments', 'كل البيئات'),
    before: L.values(c.before), after: L.values(c.after), fields: L.fields(c.fields), theirs: c.theirs ? L.values(c.theirs) : undefined,
    impact: L.impact(c.impact), simulation: c.simulation ? bi(c.simulation) : undefined,
  });
}

/** Local edits, kept until applied or discarded. */
export function useDraft<T>(saved: T | undefined) {
  const [draft, setDraft] = useState<T | undefined>(saved);
  const key = JSON.stringify(saved);
  useEffect(() => { setDraft(saved); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = useCallback((fn: (d: T) => T) => setDraft((d) => (d === undefined ? d : fn(structuredClone(d)))), []);
  return { draft, setDraft, update, reset: () => setDraft(saved) };
}

/** Count of top-level differences for "Unsaved changes (n)". */
export function countDiff(before: Values, after: Values) {
  return Object.keys({ ...before, ...after }).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).length;
}

export function diffOnly(before: Values, after: Values, fields: FieldDef[]) {
  const keys = fields.map((f) => f.key).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  const pick = (o: Values) => Object.fromEntries(keys.map((k) => [k, o[k] ?? null]));
  return { before: pick(before), after: pick(after), fields: fields.filter((f) => keys.includes(f.key)) };
}

export function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['settings'] });
}

// ---------------------------------------------------------------- the save path (settings-with-change-control)

type Phase =
  | { s: 'review' }
  | { s: 'refused'; message: string }
  | { s: 'conflict'; byId: string; at: string; theirs: Values }
  | { s: 'applying'; done: number }
  | { s: 'applied'; change: ChangeRecord }
  | { s: 'failed'; change: ChangeRecord };

export type SaveFlowProps<T> = {
  area: AreaId;
  storeKey: api.StoreKey;
  version: number;
  value: T | undefined;
  /** Before and after values for the diff, plus labels. */
  before: Values;
  after: Values;
  fields: FieldDef[];
  title: Bi;
  impact: ImpactDef[];
  simulation?: Bi;
  /** S23.2: refuse before applying. Returns why. */
  validate?: () => Bi | null;
  highImpact?: boolean;
  environment?: 'all' | 'production' | 'test';
  onDiscard: () => void;
  access: Access;
};

export function SaveFlow<T>(p: SaveFlowProps<T>) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const L = useLocalize();
  const { user } = useSession();
  const toast = useToast();
  const go = useNavigate();
  const invalidate = useInvalidate();
  const approvers = useApprovers();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ s: 'review' });
  const [approver, setApprover] = useState('');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearInterval(timer.current), []);

  const d = diffOnly(p.before, p.after, p.fields);
  const n = d.fields.length;
  const needsApproval = p.access.approval !== 'none';

  const openReview = () => {
    const refusal = p.validate?.();
    setPhase(refusal ? { s: 'refused', message: bi(refusal) } : { s: 'review' });
    setApprover(approvers.list[0]?.id ?? '');
    setOpen(true);
  };

  // Cmd or Ctrl S opens Review changes.
  useEffect(() => {
    if (!n || p.access.mode === 'read') return;
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.code === 'KeyS') { e.preventDefault(); openReview(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const submit = async (opts: { when: 'now' | 'schedule'; at?: string; comment?: string }, force = false) => {
    if (!user) return;
    const mode = opts.when === 'schedule' ? 'schedule' : needsApproval ? 'request' : 'apply';
    if (mode === 'apply') setPhase({ s: 'applying', done: 0 });
    try {
      const r = await api.submitChange({
        area: p.area, key: p.storeKey, value: p.value, title: p.title, before: d.before, after: d.after, fields: d.fields, impact: p.impact,
        simulation: p.simulation, baseVersion: p.version, authorId: user.id, mode, at: opts.at, reason: opts.comment,
        approverId: needsApproval && p.access.approval === 'second' ? approver : undefined, origin: p.access.mode === 'request' ? 'fde' : 'console',
        environment: p.environment ?? 'all', force,
      });
      if (r.kind === 'conflict') { setPhase({ s: 'conflict', byId: r.byId, at: r.at, theirs: r.theirs }); return; }
      if (r.kind === 'refused') { setPhase({ s: 'refused', message: bi(r.message) }); return; }
      if (r.kind === 'requested' || r.kind === 'scheduled') {
        setOpen(false);
        p.onDiscard();
        invalidate();
        toast.show({ tone: 'success', message: r.kind === 'requested' ? t('Sent for approval.', 'أُرسل للاعتماد.') : t('Change scheduled.', 'جُدول التغيير.'), action: { label: t('View', 'عرض'), onSelect: () => go(`/settings/changes/${r.change.id}`) } });
        return;
      }
      if (r.kind === 'failed') { window.clearInterval(timer.current); setPhase({ s: 'failed', change: r.change }); invalidate(); return; }
      // Applied: show the services confirming one by one (S23.3), then close.
      let done = 0;
      window.clearInterval(timer.current);
      timer.current = window.setInterval(() => {
        done += 1;
        setPhase({ s: 'applying', done });
        if (done >= 9) {
          window.clearInterval(timer.current);
          setPhase({ s: 'applied', change: r.change });
          invalidate();
          const v = r.change.version ?? 0;
          toast.show({
            tone: 'success', message: t('In force everywhere.', 'سارٍ في كل الخدمات.'),
            undo: { onUndo: async () => { await api.rollBackTo(v - 1, user.id); invalidate(); } },
          });
          window.setTimeout(() => { setOpen(false); p.onDiscard(); }, 900);
        }
      }, 160);
    } catch {
      setPhase({ s: 'refused', message: t('Could not save. Nothing changed. Try again.', 'تعذّر الحفظ ولم يتغير شيء. أعد المحاولة.') });
    }
  };

  const author = { name: bi(user?.name ?? { en: '', ar: '' }) };
  const change: Change = {
    id: t('New change', 'تغيير جديد'), title: bi(p.title), author, at: new Date(),
    before: L.values(d.before), after: L.values(d.after), fields: L.fields(d.fields),
    theirs: phase.s === 'conflict' ? L.values(phase.theirs) : undefined,
    impact: L.impact(p.impact), simulation: p.simulation ? bi(p.simulation) : undefined,
    environment: p.environment === 'production' ? t('Production', 'الإنتاج') : p.environment === 'test' ? t('Test', 'الاختبار') : t('All environments', 'كل البيئات'),
  };
  const state: ChangeState = phase.s === 'refused' ? 'bulk-blocked' : phase.s === 'conflict' ? 'conflict' : phase.s === 'applying' ? 'applying'
    : phase.s === 'applied' ? 'applied' : phase.s === 'failed' ? 'failed' : 'previewed';
  const conflictBy = phase.s === 'conflict' ? bi(person(phase.byId)?.name ?? { en: '', ar: '' }) : '';
  const alertText = phase.s === 'refused' ? phase.message
    : phase.s === 'conflict' ? t(`${conflictBy} changed this after you opened it. Review both versions.`, `عدّله ${conflictBy} بعد أن فتحتَه. راجع النسختين.`)
      : phase.s === 'failed' ? bi(phase.change.alert ?? { en: '', ar: '' }) : undefined;

  const approverSlot = p.access.approval === 'second' ? (
    <Field
      label={approvers.single ? t('Named deputy', 'النائب المسمّى') : t('Second approver', 'المعتمد الثاني')} locale={lang}
      hint={approvers.single ? t('You are the only admin, so your named deputy approves.', 'أنت المسؤول الوحيد، لذا يعتمد نائبك المسمّى.') : undefined}
    >
      <Select width="full" value={approver} onChange={(e) => setApprover(e.target.value)}>
        {approvers.list.map((a) => <option key={a.id} value={a.id}>{bi(a.name)}</option>)}
      </Select>
    </Field>
  ) : undefined;

  if (p.access.mode === 'read') return null;

  return (
    <>
      {n > 0 && (
        <StickyBar
          placement="bottom" position="section" locale={lang} className="-mx-s4 w-auto"
          start={(
            <span className="inline-flex items-center gap-s3">
              <span className="text-label text-fg-primary">{t(`Unsaved changes (${n})`, `تغييرات غير محفوظة (${n})`)}</span>
              <TextButton tone="muted" onClick={p.onDiscard}>{t('Discard', 'تجاهل')}</TextButton>
            </span>
          )}
          end={<Button variant="primary" onClick={openReview}>{t('Review changes', 'مراجعة التغييرات')}</Button>}
        />
      )}
      <Sheet
        open={open} onOpenChange={(o) => { if (phase.s !== 'applying') setOpen(o); }} size="lg" locale={lang}
        title={t('Review changes', 'مراجعة التغييرات')}
        meta={needsApproval ? (p.access.approval === 'customer' ? t('Needs customer admin approval', 'يحتاج إلى اعتماد مسؤول العميل') : t('Needs a second admin', 'يحتاج إلى مسؤول ثانٍ')) : t('Applies to every service or none', 'يُطبق على كل الخدمات أو لا شيء')}
        footer={(phase.s === 'refused' || phase.s === 'failed') ? <Button variant="secondary" onClick={() => setOpen(false)}>{t('Back to editing', 'العودة إلى التعديل')}</Button> : undefined}
      >
        <ChangeReview
          change={change} kind="settings" state={state} layout="dialog" locale={lang}
          requiresSecondApproval={needsApproval}
          source={p.access.mode === 'request' ? 'fde' : 'admin'}
          approverSlot={approverSlot}
          highImpact={p.highImpact}
          alertText={alertText}
          applying={phase.s === 'applying' ? { done: phase.done, total: 9, label: t(`In force at ${phase.done} of 9 services`, `سارٍ في ${phase.done} من 9 خدمات`) } : undefined}
          stateText={phase.s === 'applied' ? t('In force at 9 of 9 services', 'سارٍ في 9 من 9 خدمات') : undefined}
          onPrimary={(o) => submit(o)}
          onReload={() => submit({ when: 'now' }, true)}
          onEdit={() => setOpen(false)}
        />
      </Sheet>
    </>
  );
}

export function useMemoValues<T>(fn: () => T, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(fn, deps);
}
