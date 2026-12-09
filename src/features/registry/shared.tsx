import { useCallback, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { BreadcrumbItem, DirectoryEntry, StatusTone } from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { GROUPS, TEAMS, CONNECTORS } from '../../api/fixtures/org';
import { PEOPLE } from '../../api/fixtures/people';
import type { RiskLevel } from '../../api/types';
import { useBi, useLang, useT } from '../../lib/i18n';
import type { Autonomy, DataClass, LinkType, PublishReason, RegStatus, RunLimitKey } from './types';

/** Same-origin links inside a page navigate in the app (DataTable rows and Links render plain anchors). */
export function Page({ title, breadcrumbs, children, width }: { title: string; breadcrumbs?: BreadcrumbItem[]; children: ReactNode; width?: 'reading' | 'wide' | 'full' }) {
  const nav = useNavigate();
  const onClick = useCallback((e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement).closest('a');
    const href = a?.getAttribute('href');
    if (!a || !href || !href.startsWith('/') || a.target === '_blank') return;
    e.preventDefault();
    nav(href);
  }, [nav]);
  return (
    <Shell title={title} breadcrumbs={breadcrumbs} width={width}>
      {/* Click delegation only: links stay real anchors for keyboard and new-tab use. */}
      <div onClick={onClick} className="flex flex-col">{children}</div>
    </Shell>
  );
}

export function useRefresh() {
  const qc = useQueryClient();
  return useCallback((...keys: string[]) => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k] }))), [qc]);
}

/** Admins act; auditors read. */
export function useCanAct() {
  const { has, user } = useSession();
  return { canAct: has('admin'), me: user?.id ?? 'p_noura' };
}

/** Names for people, groups and the rule tokens owner and deputy. */
export function useNames() {
  const bi = useBi();
  const t = useT();
  return useCallback((id?: string) => {
    if (!id) return t('Not set', 'غير محدد');
    if (id === 'owner') return t('Agent owner', 'مالك الوكيل');
    if (id === 'deputy') return t("Owner's deputy", 'نائب المالك');
    const p = PEOPLE.find((x) => x.id === id);
    if (p) return bi(p.name);
    const g = GROUPS.find((x) => x.id === id);
    if (g) return bi(g.name);
    const tm = TEAMS.find((x) => x.id === id);
    if (tm) return bi(tm.name);
    return id;
  }, [bi, t]);
}

export const personOf = (id?: string) => PEOPLE.find((p) => p.id === id);
/** A4.9: approvers who are gone or inactive. */
export const inactive = (id?: string) => {
  const p = personOf(id);
  return !!p && (p.status === 'suspended' || p.status === 'deprovisioned');
};

export function useDirectory(kind: 'person' | 'both' = 'person'): DirectoryEntry[] {
  const bi = useBi();
  const people: DirectoryEntry[] = PEOPLE.filter((p) => p.status !== 'deprovisioned').map((p) => ({
    id: p.id, type: 'person', name: bi(p.name), email: p.email, team: bi(TEAMS.find((x) => x.id === p.teamId)?.name ?? ''),
  }));
  if (kind === 'person') return people;
  return [...GROUPS.map((g): DirectoryEntry => ({ id: g.id, type: 'group', name: bi(g.name), members: g.memberIds.length })), ...people];
}

export function useTeamName() {
  const bi = useBi();
  return (id?: string) => bi(TEAMS.find((x) => x.id === id)?.name ?? '');
}
export const connectorName = (id: string) => CONNECTORS.find((c) => c.id === id)?.name ?? id;

export function useWords() {
  const t = useT();
  const status: Record<RegStatus, string> = {
    live: t('Live', 'يعمل'), testing: t('Testing', 'قيد الاختبار'), draft: t('Draft', 'مسودة'), paused: t('Paused', 'متوقف مؤقتًا'),
    stopped: t('Stopped', 'موقوف'), quarantined: t('Quarantined', 'معزول للفحص'), unreachable: t('Not reachable', 'تعذّر الوصول'), archived: t('Archived', 'مؤرشف'),
  };
  const risk: Record<RiskLevel, string> = { low: t('Low', 'منخفضة'), medium: t('Medium', 'متوسطة'), high: t('High', 'عالية') };
  const autonomy: Record<Autonomy, string> = {
    alone: t('Act alone', 'يعمل وحده'), notify: t('Act and notify', 'يعمل ويُبلغ'), ask: t('Ask a person', 'يطلب موافقة شخص'), blocked: t('Blocked', 'محظور'),
  };
  const callable: Record<'none' | 'team' | 'groups' | 'everyone', string> = {
    none: t('No one', 'لا أحد'), team: t('Own team', 'فريقه فقط'), groups: t('Named groups', 'مجموعات محددة'), everyone: t('Everyone', 'الجميع'),
  };
  const link: Record<LinkType, string> = {
    step: t('Agent as a step', 'وكيل كخطوة'), sequence: t('Sequence', 'تسلسل'), parallel: t('Parallel, read only', 'متوازٍ للقراءة فقط'),
    review: t('Review loop', 'حلقة مراجعة'), router: t('Router', 'موجّه'), handoff: t('Handoff', 'تسليم'), orchestrator: t('Orchestrator', 'منسّق'),
  };
  const limit: Record<RunLimitKey, string> = {
    depth: t('Depth', 'العمق'), branches: t('Parallel branches', 'الفروع المتوازية'), steps: t('Steps', 'الخطوات'),
    loops: t('Loop rounds', 'جولات المراجعة'), minutes: t('Run time, minutes', 'مدة التشغيل بالدقائق'), budget: t('Budget per run', 'الميزانية لكل تشغيل'),
  };
  const publish: Record<PublishReason, string> = {
    org_reach: t('Organisation reach', 'متاح للمنظمة كلها'), external_channel: t('External channel', 'قناة خارجية'),
    risky_tools: t('High risk tools', 'أدوات عالية المخاطر'), service_identity: t('Service identity', 'هوية خدمة'),
  };
  const dataClass: Record<DataClass, string> = {
    public: t('Public', 'عامة'), internal: t('Internal', 'داخلية'), confidential: t('Confidential', 'سرية'),
    personal: t('Personal data', 'بيانات شخصية'), financial: t('Financial records', 'سجلات مالية'), payment: t('Payment details', 'بيانات الدفع'),
  };
  return { status, risk, autonomy, callable, link, limit, publish, dataClass };
}

export const statusTone = (s: RegStatus): StatusTone =>
  s === 'live' ? 'success' : s === 'stopped' || s === 'quarantined' ? 'danger' : s === 'unreachable' ? 'warning' : s === 'archived' ? 'muted' : 'neutral';

export const riskOrder: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2 };

/** Days between now and an ISO date (positive in the past). */
export const daysAgo = (iso?: string) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400e3) : Infinity);

export function useNum() {
  const lang = useLang();
  return (n: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US').format(n);
}

/** Auton breakpoints: phone under 720px, wide from 1100px. */
export function useWide(query = '(min-width: 1100px)') {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => window.matchMedia(query).matches,
    () => true,
  );
}
