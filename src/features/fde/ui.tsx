import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { Avatar, Dialog, Divider, EmptyState, RelativeTime, StatusText, useMediaQuery, PHONE, useToast, type BreadcrumbItem, type StatusTone } from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { agent as sharedAgent } from '../../api/fixtures/agents';
import { person } from '../../api/fixtures/people';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import { FDE_AGENTS } from './fixtures';
import { grantFor, orgName } from './api';
import type { Basis, ConnHealth, Env, Grant, Stage } from './types';

/** Shared pieces for the FDE screens. Compositions of @auton/ui only. */

const DAY = 24 * 3600e3;
export const param = (k: string) => new URLSearchParams(window.location.search).get(k);

/** F1.3: the customer and the access end, always in the top bar. Within 3 days the end turns warning. */
export function CustomerLine({ grant, org }: { grant?: Grant; org: string }) {
  const t = useT();
  const lang = useLang();
  const phone = useMediaQuery(PHONE);
  if (!grant || grant.status !== 'granted' || !grant.endsAt) {
    return <StatusText tone="muted" dot={false}><span><bdi>{org}</bdi> · {t('no active access', 'لا وصول نشط')}</span></StatusText>;
  }
  const soon = +new Date(grant.endsAt) - Date.now() < 3 * DAY;
  // On phones the bar is narrow: the workspace switcher already names the customer, so only the end shows.
  return (
    <StatusText tone={soon ? 'warning' : 'neutral'} dot={false} aria-label={t(`Working in ${org}`, `تعمل في ${org}`)}>
      <span className="whitespace-nowrap">{!phone && <><bdi>{org}</bdi> · </>}{t('access ends', 'ينتهي الوصول')} <RelativeTime date={grant.endsAt} locale={lang} tone="inherit" mode="absolute" /></span>
    </StatusText>
  );
}

/** Every FDE screen: the console shell, the customer line, and the grant gate (F1.2, F1.6). */
export function FdeShell({ title, breadcrumbs, children, gate = true, width }: {
  title: string; breadcrumbs?: BreadcrumbItem[]; children: ReactNode; gate?: boolean; width?: 'reading' | 'wide' | 'full';
}) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const { org } = useSession();
  const grant = grantFor(org.id);
  const name = bi(org.name);
  const [revokedOpen, setRevokedOpen] = useState(param('access') === 'revoked');
  let body = children;
  if (gate && grant?.status !== 'granted') {
    const ended = grant?.status === 'expired' || grant?.status === 'revoked';
    body = (
      <EmptyState kind="first-use" icon={KeyRound} locale={lang}
        title={ended ? t(`Your access to ${name} ended`, `انتهى وصولك إلى ${name}`) : grant?.status === 'pending' ? t(`Waiting for ${name} to grant access`, `بانتظار منح ${name} الوصول`) : t(`No access to ${name}`, `لا وصول إلى ${name}`)}
        description={ended ? t('Your drafts are kept and were not applied.', 'مسوداتك محفوظة ولم تُطبَّق.') : t('A customer admin grants time-limited access.', 'يمنح مسؤول العميل وصولًا محدد المدة.')}
        action={{ label: ended ? t('See kept drafts', 'عرض المسودات المحفوظة') : t('Customer access', 'الوصول إلى العملاء'), href: '/fde/access' }} />
    );
  }
  return (
    <Shell title={title} breadcrumbs={breadcrumbs} width={width} barEnd={<CustomerLine grant={grant} org={name} />}>
      {/* The page's PageHeader is its h1; a gated page has none, so it names itself here. */}
      {body !== children && <h1 className="sr-only">{title}</h1>}
      {body}
      <Dialog open={revokedOpen} onOpenChange={setRevokedOpen} size="sm" locale={lang} tone="danger" dismissible={false}
        title={t(`${name} revoked your access`, `سحبت ${name} وصولك`)}
        description={t('Unsaved drafts are kept and were not applied. Pending production requests were withdrawn and the customer admin was told.', 'المسودات غير المحفوظة باقية ولم تُطبَّق، وسُحبت طلبات الإنتاج المعلقة وأُبلغ مسؤول العميل.')}
        confirmLabel={t('Go to customer access', 'الانتقال إلى الوصول')} hideClose
        onConfirm={() => nav('/fde/access')} />
    </Shell>
  );
}

/** One line under page actions that names the grant every action is recorded under. */
export function GrantNote() {
  const t = useT();
  const { org } = useSession();
  const g = grantFor(org.id);
  if (!g || g.status !== 'granted') return null;
  return <span className="block text-body-sm text-fg-tertiary">{t(`Recorded in the ledger under grant ${g.id.toUpperCase()}`, `يُسجَّل في السجل ضمن الوصول ${g.id.toUpperCase()}`)}</span>;
}

/** A titled region: heading, optional end actions, hairline above. */
export function Section({ title, id, actions, children, first, count }: { title: string; id: string; actions?: ReactNode; children: ReactNode; first?: boolean; count?: number }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-s4">
      {!first && <Divider />}
      <div className="flex flex-wrap items-center justify-between gap-s3">
        <h2 id={id} className="m-0 text-heading font-display text-fg-primary">
          {title}{count != null && <span className="ms-s2 text-label font-normal tabular-nums text-fg-tertiary">{count}</span>}
        </h2>
        {actions && <div className="flex flex-wrap items-center gap-s3">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function useAgentName() {
  const bi = useBi();
  return (id?: string) => {
    const a = FDE_AGENTS.find((x) => x.id === id) ?? sharedAgent(id);
    return a ? bi(a.name) : (id ?? '');
  };
}

/** Agents always show with their Orb, never a bot icon. */
export function AgentName({ id, name, size = 'sm' }: { id: string; name?: string; size?: 'sm' | 'md' }) {
  const t = useT();
  const an = useAgentName();
  const label = name ?? an(id);
  return (
    <span className="inline-flex min-w-0 items-center gap-s2">
      <Avatar kind="agent" size={size} name={label} agentId={id} agentLabel={t('agent', 'وكيل')} decorative />
      <bdi dir="auto" className="truncate">{label}</bdi>
    </span>
  );
}

/** A person by directory id or by name only (customer staff outside the shared directory). */
export function Who({ id, name, size = 'sm' }: { id?: string; name?: Bi; size?: 'sm' | 'md' }) {
  const bi = useBi();
  const t = useT();
  const p = person(id);
  const label = p ? bi(p.name) : name ? bi(name) : null;
  if (!label) return <span className="text-fg-tertiary">{t('Not named', 'لم يُسمَّ')}</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-s2">
      <Avatar size={size} name={label} decorative />
      <bdi dir="auto" className="truncate">{label}</bdi>
    </span>
  );
}
export function usePersonName() {
  const bi = useBi();
  const t = useT();
  return (id?: string) => (person(id) ? bi(person(id)!.name) : t('Not named', 'لم يُسمَّ'));
}

/** Runs a mutation, refreshes FDE data and confirms in a Toast that names the ledger. */
export function useAct() {
  const qc = useQueryClient();
  const toast = useToast();
  const t = useT();
  return async function act<R>(fn: () => Promise<R>, ok: string | ((r: R) => string), opts: { undo?: () => Promise<unknown>; silentError?: boolean } = {}): Promise<R | undefined> {
    try {
      const r = await fn();
      await qc.invalidateQueries({ queryKey: ['fde'] });
      toast.show({ tone: 'success', message: typeof ok === 'function' ? ok(r) : ok, undo: opts.undo ? { onUndo: async () => { await opts.undo!(); await qc.invalidateQueries({ queryKey: ['fde'] }); } } : undefined });
      return r;
    } catch (e) {
      if (!opts.silentError) toast.show({ tone: 'danger', message: t("Couldn't save. Nothing changed. Try again.", 'تعذّر الحفظ ولم يتغير شيء. أعد المحاولة.') });
      throw e;
    }
  };
}

export function useWords() {
  const t = useT();
  const stage: Record<Stage, string> = {
    discover: t('Discover', 'الاستكشاف'), connect: t('Connect data', 'ربط البيانات'), build: t('Build', 'البناء'), evaluate: t('Evaluate', 'التقييم'),
    dry_run: t('Dry run', 'التشغيل التجريبي'), release: t('Release', 'الإصدار'), handover: t('Handover', 'التسليم'),
  };
  const basis: Record<Basis, [string, StatusTone]> = {
    measured: [t('Measured', 'مقيس'), 'neutral'], estimated: [t('Estimated', 'تقديري'), 'warning'], unknown: [t('Unknown', 'غير معروف'), 'danger'],
  };
  const health: Record<ConnHealth, [string, StatusTone]> = {
    healthy: [t('Healthy', 'سليم'), 'success'], syncing: [t('First sync running', 'المزامنة الأولى جارية'), 'neutral'],
    behind: [t('Behind freshness target', 'متأخر عن هدف الحداثة'), 'warning'], failing: [t('Sync failing', 'المزامنة متعثرة'), 'danger'],
    expired: [t('Credential expired', 'انتهت بيانات الاعتماد'), 'danger'], setup: [t('Setting up', 'قيد الإعداد'), 'neutral'],
  };
  const env: Record<Env, string> = { draft: t('Draft', 'المسودة'), test: t('Test', 'الاختبار'), production: t('Production', 'الإنتاج') };
  const level = (n: number) => t(`L${n}`, `المستوى ${n}`);
  return { stage, basis, health, env, level };
}

export function Tone({ v, detail }: { v: [string, StatusTone]; detail?: ReactNode }) {
  return <StatusText tone={v[1]} detail={detail}>{v[0]}</StatusText>;
}

export const customerOf = (orgId: string) => orgName(orgId);

/** Minutes as words: "45 min", "4 h", "2 days". */
export function useDuration() {
  const t = useT();
  return (min: number) => (min < 60 ? t(`${min} min`, `${min} دقيقة`) : min < 48 * 60 ? t(`${Math.round(min / 60)} h`, `${Math.round(min / 60)} ساعة`) : t(`${Math.round(min / 1440)} days`, `${Math.round(min / 1440)} أيام`));
}

/** Percent with one decimal. */
export const pct = (n: number) => `${(Math.round(n * 10) / 10).toFixed(1)}%`;

/** 12-hour clock time with Western digits in both languages: "3:42 PM", "3:42 م". */
export const clock = (iso: string | Date, lang: 'en' | 'ar') => new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { hour: 'numeric', minute: '2-digit' });

/** Arabic for the English values carried in FDE fixtures (model routes, policies, eval summaries). Tool ids and versions stay as they are. */
const FIXED_AR: Record<string, string> = {
  'Allam 2 (in Kingdom)': 'علّام 2 (داخل المملكة)', 'Small model, fast route': 'نموذج صغير، مسار سريع', 'Document reader v2': 'قارئ المستندات v2',
  'Flag variances over 2%': 'نبّه إلى الفروق التي تتجاوز 2%', 'Flag variances over 2%. Ignore rounding under SAR 1.': 'نبّه إلى الفروق التي تتجاوز 2%، وتجاهل فروق التقريب دون ريال واحد.',
  'v3 plus sanctions check': 'v3 مع فحص العقوبات', None: 'لا يوجد',
  Mask: 'إخفاء', Block: 'حظر', Allow: 'سماح', Kingdom: 'المملكة', 'Kingdom and GCC': 'المملكة والخليج', 'Any region': 'أي منطقة', Off: 'متوقف', On: 'مفعّل',
  Riyadh: 'الرياض', 'Riyadh and Bahrain': 'الرياض والبحرين', '7 years': '7 سنوات', 'Granted until 11 Dec': 'ممنوح حتى 11 ديسمبر', Armed: 'جاهز',
  instructions: 'التعليمات', 'eval case cs2': 'حالة التقييم cs2', 'threshold note': 'ملاحظة الحد', examples: 'الأمثلة',
};
const arFixed = (v: string) => FIXED_AR[v]
  ?? v.replace(/^Finance payments (v\d+)$/, 'مدفوعات المالية $1').replace(/^GL policy (v\d+)$/, 'سياسة دفتر الأستاذ $1').replace(/^Vendor master (v\d+)$/, 'بيانات الموردين $1')
    .replace(/^Run (\d+), (\d+) of (\d+)$/, 'التشغيل $1، $2 من $3').replace(/^(\d+) s$/, '$1 ث');
/** Shows a fixture value in the page language: useFixed()(value), or useFixed().all(record) for a DiffView side. */
export function useFixed() {
  const lang = useLang();
  const one = (v: string) => (lang === 'ar' ? arFixed(v) : v);
  return Object.assign(one, { all: <T extends Record<string, unknown>>(o: T): T => (lang === 'ar' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? arFixed(v) : v])) as T : o) });
}
