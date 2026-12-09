import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar, Divider, StatusText, useToast, type StatusTone } from '@auton/ui';
import { forcedState } from '../../api/mock';
import { agent } from '../../api/fixtures/agents';
import { person } from '../../api/fixtures/people';
import { TEAMS } from '../../api/fixtures/org';
import { useBi, useT } from '../../lib/i18n';
import type { Text, ConnHealth, EntryType, LibraryState, Residency, Severity, SignalType } from './types';

/** Small shared pieces for the ops screens. Compositions of @auton/ui only. */

export const forced = (s: string) => forcedState() === s;

/** Reads typed text that may be bilingual (fixtures) or as typed (entered in the console). */
export function useText() {
  const bi = useBi();
  return (v?: Text | null) => (v == null ? '' : typeof v === 'string' ? v : bi(v));
}

export function useNames() {
  const bi = useBi();
  const t = useT();
  return {
    person: (id?: string | null) => (id ? (person(id) ? bi(person(id)!.name) : id) : t('No owner', 'بلا مالك')),
    agent: (id?: string) => (agent(id) ? bi(agent(id)!.name) : (id ?? '')),
    team: (id?: string) => { const tm = TEAMS.find((x) => x.id === id); return tm ? bi(tm.name) : (id ?? ''); },
  };
}

/** Agent name with its Orb avatar (agents are never shown with a bot icon). */
export function AgentName({ id, size = 'sm', meta }: { id: string; size?: 'sm' | 'md'; meta?: ReactNode }) {
  const n = useNames();
  const t = useT();
  return (
    <span className="inline-flex min-w-0 items-center gap-s2">
      <Avatar kind="agent" size={size} name={n.agent(id)} agentId={id} agentLabel={t('agent', 'وكيل')} decorative />
      <bdi dir="auto" className="truncate">{n.agent(id)}</bdi>
      {meta}
    </span>
  );
}

export function PersonName({ id, size = 'sm' }: { id?: string | null; size?: 'sm' | 'md' }) {
  const n = useNames();
  if (!id) return <span className="text-fg-tertiary">{n.person(null)}</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-s2">
      <Avatar size={size} name={n.person(id)} decorative />
      <bdi dir="auto" className="truncate">{n.person(id)}</bdi>
    </span>
  );
}

/** A titled region: heading, optional end actions, hairline above. Spacing, type and a divider; no box. */
export function Section({ title, id, actions, children, first, count }: { title: string; id?: string; actions?: ReactNode; children: ReactNode; first?: boolean; count?: number }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-s4">
      {!first && <Divider />}
      <div className="flex flex-wrap items-center justify-between gap-s3">
        <h2 id={id} className="m-0 text-heading font-display text-fg-primary">
          {title}{count != null && <span className="ms-s2 text-label font-normal text-fg-tertiary tabular-nums">{count}</span>}
        </h2>
        {actions && <div className="flex items-center gap-s3">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function useWords() {
  const t = useT();
  const health: Record<ConnHealth, [string, StatusTone]> = {
    healthy: [t('Healthy', 'سليم'), 'success'],
    behind: [t('Behind freshness target', 'متأخر عن هدف الحداثة'), 'warning'],
    degraded: [t('Degraded', 'أداء متراجع'), 'warning'],
    failing: [t('Sync failing', 'المزامنة متعثرة'), 'danger'],
    disconnected: [t('Disconnected', 'غير متصل'), 'danger'],
  };
  const lib: Record<LibraryState, [string, StatusTone]> = {
    synced: [t('Synced', 'متزامنة'), 'success'],
    syncing: [t('Syncing', 'جارٍ التزامن'), 'neutral'],
    behind: [t('Behind freshness target', 'متأخرة عن هدف الحداثة'), 'warning'],
    failed: [t('Sync failed', 'فشل التزامن'), 'danger'],
    perm_failed: [t('Permission sync failing', 'مزامنة الصلاحيات متعثرة'), 'danger'],
    quarantined: [t('Quarantined', 'معزولة'), 'danger'],
  };
  const signal: Record<SignalType, string> = {
    blocked: t('Blocked action', 'إجراء محظور'), denial: t('Policy denial', 'رفض السياسة'), guardrail: t('Guardrail block', 'حظر الضوابط'),
    failed: t('Failed run', 'تشغيل فاشل'), degraded: t('Degraded provider', 'مزوّد متراجع'), revoke: t('Failed revoke', 'إلغاء صلاحية فاشل'),
  };
  const severity: Record<Severity, [string, StatusTone]> = {
    high: [t('High', 'عالية'), 'danger'], medium: [t('Medium', 'متوسطة'), 'warning'], low: [t('Low', 'منخفضة'), 'neutral'],
  };
  const residency: Record<Residency, string> = {
    in_country: t('In the Kingdom', 'داخل المملكة'), gcc: t('GCC, outside the Kingdom', 'الخليج، خارج المملكة'), outside: t('Outside the region', 'خارج المنطقة'),
  };
  const entry: Record<EntryType, string> = {
    run: t('Run', 'تشغيل'), decision: t('Decision', 'قرار'), release: t('Release', 'إصدار'), policy: t('Policy change', 'تغيير سياسة'),
    access: t('Access change', 'تغيير صلاحية'), setting: t('Setting change', 'تغيير إعداد'), export: t('Export', 'تصدير'),
    search: t('Search', 'بحث'), incident: t('Incident', 'حادثة'), gap: t('Gap', 'فجوة'),
  };
  return { health, lib, signal, severity, residency, entry };
}

export function Tone({ v }: { v: [string, StatusTone] }) {
  return <StatusText tone={v[1]}>{v[0]}</StatusText>;
}

/** Minutes as words: "45 min", "4 h", "2 days". */
export function useDuration() {
  const t = useT();
  return (min: number) => (min < 60 ? t(`${min} min`, `${min} دقيقة`) : min < 48 * 60 ? t(`${Math.round(min / 60)} h`, `${Math.round(min / 60)} ساعة`) : t(`${Math.round(min / 1440)} days`, `${Math.round(min / 1440)} أيام`));
}

export const minutesSince = (iso?: string | null) => (iso ? Math.round((Date.now() - +new Date(iso)) / 60e3) : Infinity);

/** Runs a mutation, refreshes ops data, and confirms with a Toast (danger toast when it fails, nothing changed). */
export function useAct() {
  const qc = useQueryClient();
  const toast = useToast();
  const t = useT();
  return async function act<R>(fn: () => Promise<R>, ok: string | ((r: R) => string), opts: { undo?: () => Promise<unknown> } = {}): Promise<R | undefined> {
    try {
      const r = await fn();
      await qc.invalidateQueries({ queryKey: ['ops'] });
      toast.show({ tone: 'success', message: typeof ok === 'function' ? ok(r) : ok, undo: opts.undo ? { onUndo: async () => { await opts.undo!(); await qc.invalidateQueries({ queryKey: ['ops'] }); } } : undefined });
      return r;
    } catch (e) {
      toast.show({ tone: 'danger', message: t("Couldn't save. Nothing changed. Try again.", 'تعذّر الحفظ ولم يتغير شيء. أعد المحاولة.') });
      throw e;
    }
  };
}

/** Agent counts with correct number agreement in English and Arabic. */
export const agentsEn = (n: number) => (n === 1 ? '1 agent' : `${n} agents`);
export const agentsAr = (n: number) => (n === 1 ? 'وكيل واحد' : n === 2 ? 'وكيلان' : n >= 3 && n <= 10 ? `${n} وكلاء` : `${n} وكيلًا`);

/** 12-hour clock time with Western digits in both languages: "3:42 PM", "3:42 م". */
export const clock = (iso: string | Date, lang: 'en' | 'ar') => new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { hour: 'numeric', minute: '2-digit' });
