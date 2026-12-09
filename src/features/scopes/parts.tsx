import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Avatar, Tabs } from '@auton/ui';
import { AGENTS } from '../../api/fixtures/agents';
import { GROUPS, TEAMS } from '../../api/fixtures/org';
import { PEOPLE } from '../../api/fixtures/people';
import { forcedState } from '../../api/mock';
import { useBi, useT, type Bi } from '../../lib/i18n';
import { KEY } from './api';
import type { Audience, Autonomy, DiffRec, ItemKind, Layer } from './types';
import { AUTONOMY_ORDER } from './types';

/** Small compositions shared by the scopes screens. Built only from @auton/ui atoms and tokens. */

export const PERSON = (id?: string) => PEOPLE.find((p) => p.id === id);
export const AGENT = (id?: string) => AGENTS.find((a) => a.id === id);
export const GROUP = (id?: string) => GROUPS.find((g) => g.id === id);
export const TEAM = (id?: string) => TEAMS.find((g) => g.id === id);

/** Name of a person, group or agent by id. */
export function useName() {
  const bi = useBi();
  return (id?: string) => {
    const p = PERSON(id); if (p) return bi(p.name);
    const a = AGENT(id); if (a) return bi(a.name);
    const g = GROUP(id); if (g) return bi(g.name);
    return id ?? '';
  };
}

/** Avatar and name in one line; agents always show their Orb. */
export function Who({ id, kind, size = 'sm', detail }: { id: string; kind?: 'person' | 'group' | 'agent' | 'fde'; size?: 'sm' | 'md'; detail?: ReactNode }) {
  const name = useName()(id);
  const t = useT();
  const k = kind ?? (AGENT(id) ? 'agent' : 'person');
  return (
    <span className="inline-flex min-w-0 items-center gap-s2">
      {k === 'agent'
        ? <Avatar kind="agent" agentId={id} size={size} name={name} agentLabel={t('agent', 'وكيل')} decorative />
        : <Avatar size={size} name={name} decorative />}
      <span className="flex min-w-0 flex-col">
        <bdi dir="auto" className="truncate">{name}</bdi>
        {detail && <span className="truncate text-caption text-fg-tertiary">{detail}</span>}
      </span>
    </span>
  );
}

export function useWords() {
  const t = useT();
  const autonomy: Record<Autonomy, string> = { alone: t('Act alone', 'ينفّذ وحده'), notify: t('Act and notify', 'ينفّذ ثم يُبلغ'), ask: t('Ask a person', 'يطلب موافقة شخص'), blocked: t('Blocked', 'محظور') };
  const layer: Record<Layer, string> = { baseline: t('Organisation', 'المؤسسة'), department: t('Department', 'الإدارة'), team: t('Team', 'الفريق') };
  const kind: Record<ItemKind, string> = {
    library: t('Knowledge libraries', 'مكتبات المعرفة'), connector: t('Connectors', 'الموصلات'), action: t('Tools and actions', 'الأدوات والإجراءات'),
    model: t('Models and regions', 'النماذج والمناطق'), data: t('Data classes', 'فئات البيانات'), channel: t('Channels', 'القنوات'), external: t('External agents', 'الوكلاء الخارجيون'),
  };
  const kindOne: Record<ItemKind, string> = {
    library: t('Library', 'مكتبة'), connector: t('Connector', 'موصل'), action: t('Action', 'إجراء'), model: t('Model', 'نموذج'), data: t('Data class', 'فئة بيانات'), channel: t('Channel', 'قناة'), external: t('External agent', 'وكيل خارجي'),
  };
  const audience: Record<Audience, string> = { builder: t('Builder only', 'المطوّر فقط'), team: t('Team', 'الفريق'), groups: t('Named groups', 'مجموعات محددة'), org: t('Whole organisation', 'المؤسسة كلها') };
  const risk = { low: t('Low', 'منخفضة'), medium: t('Medium', 'متوسطة'), high: t('High', 'عالية') };
  const days = (n: number) => (n === 1 ? t('1 day', 'يوم واحد') : t(`${n} days`, n === 2 ? 'يومان' : n <= 10 ? `${n} أيام` : `${n} يومًا`));
  return { autonomy, layer, kind, kindOne, audience, risk, days };
}

/** Autonomy options no wider than the parent ceiling (values above it are absent, not disabled). */
export function autonomyOptions(words: Record<Autonomy, string>, ceiling?: Autonomy) {
  const from = ceiling ? AUTONOMY_ORDER.indexOf(ceiling) : 0;
  return AUTONOMY_ORDER.slice(from).map((v) => ({ value: v, label: words[v] }));
}

export const wider = (a: Autonomy, b: Autonomy) => AUTONOMY_ORDER.indexOf(a) < AUTONOMY_ORDER.indexOf(b);

/** Refetch every scopes query after a change. */
export function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: [KEY] });
}

export const isForced = (s: string) => forcedState() === s;

/** A titled region: heading, optional count and end slot, content. Spacing and type only, no box. */
/** level sets the look; tag overrides the heading element when the outline needs it (a label-sized h2 under the page h1). */
export function Section({ title, count, end, children, id, level = 2, tag }: { title: string; count?: number; end?: ReactNode; children: ReactNode; id?: string; level?: 2 | 3; tag?: 'h2' | 'h3' }) {
  const H = tag ?? (level === 2 ? 'h2' : 'h3');
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-s4">
      <div className="flex flex-wrap items-baseline justify-between gap-s3">
        <H id={id} className={`m-0 font-display ${level === 2 ? 'text-heading' : 'text-label'} text-fg-primary`}>
          {title}{count != null && <span className="ms-s2 font-sans text-label font-normal tabular-nums text-fg-tertiary">{count}</span>}
        </H>
        {end}
      </div>
      {children}
    </section>
  );
}

/** Sub-navigation inside an access page (Tabs as links, underline on the divider). */
export function SubNav({ items, value, label }: { items: { value: string; label: string; href: string; count?: number }[]; value: string; label: string }) {
  const nav = useNavigate();
  return (
    <Tabs as="nav" className="mt-s6" label={label} value={value} items={items}
      onNavigate={(v, e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); nav(items.find((i) => i.value === v)!.href); }} />
  );
}

export const bi2 = (en: string, ar: string): Bi => ({ en, ar });
export const DAY = 864e5;
export const daysUntil = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / DAY);

/** People and groups for PersonPicker, from the shared fixtures. */
export function useDirectory(): import('@auton/ui').DirectoryEntry[] {
  const bi = useBi();
  return [
    ...PEOPLE.map((p) => ({ id: p.id, type: 'person' as const, name: bi(p.name), email: p.email, team: TEAM(p.teamId) ? bi(TEAM(p.teamId)!.name) : undefined, left: p.status === 'deprovisioned' })),
    ...GROUPS.map((g) => ({ id: g.id, type: 'group' as const, name: bi(g.name), members: g.memberIds.length })),
  ];
}

const DIFF_KEYS: Record<string, Bi> = {
  pay: { en: 'Send payment', ar: 'إرسال دفعة' }, bank: { en: 'Bank API (SNB)', ar: 'واجهة البنك (SNB)' }, cost: { en: 'Cost per run', ar: 'التكلفة لكل تشغيل' },
  refunds: { en: 'Refunds', ar: 'المبالغ المستردة' }, libraries: { en: 'Libraries', ar: 'المكتبات' }, dataClasses: { en: 'Data classes', ar: 'فئات البيانات' },
  connectors: { en: 'Connectors', ar: 'الموصّلات' }, post: { en: 'Post invoices', ar: 'ترحيل الفواتير' }, vendor: { en: 'Create vendor record', ar: 'إنشاء سجل مورد' },
  models: { en: 'Models', ar: 'النماذج' }, external: { en: 'External agents', ar: 'الوكلاء الخارجيون' }, template: { en: 'Template', ar: 'القالب' },
  restricted: { en: 'Restricted data', ar: 'البيانات المقيدة' }, items: { en: 'Items', ar: 'العناصر' }, audience: { en: 'Widest audience', ar: 'أوسع جمهور' },
};

/** Diff records in the reader's language: values from { en, ar }, keys labelled (brand names stay as written). */
export function useDiffWords() {
  const bi = useBi();
  const values = (r: DiffRec): Record<string, string> => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'string' ? v : bi(v)]));
  const fields = (...rs: DiffRec[]) => [...new Set(rs.flatMap((r) => Object.keys(r)))].map((key) => ({ key, label: DIFF_KEYS[key] ? bi(DIFF_KEYS[key]) : key }));
  return { values, fields };
}
