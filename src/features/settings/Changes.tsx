import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Avatar, Checkbox, DataTable, Dialog, EmptyState, Field, InlineAlert, LedgerTimeline, RelativeTime, Select, StatusText, Tabs, TabsPanel, useToast,
  type DataTableColumn, type LedgerEntry, type StatusTone,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { PEOPLE, person } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { AreaId, ChangeRecord, Values } from './types';
import { Block, ReadOnlyNote, SETTINGS_GROUPS, SaveFlow, SettingsPage, useAccess, useDraft, useInvalidate, useLocalize } from './ui';

export function useChangeStatus() {
  const t = useT();
  const bi = useBi();
  return (c: ChangeRecord): { tone: StatusTone; text: string } => {
    switch (c.state) {
      case 'pending-approval': return { tone: 'warning', text: c.origin === 'fde' ? t('Waiting for customer admin', 'بانتظار مسؤول العميل') : t('Waiting for a second admin', 'بانتظار مسؤول ثانٍ') };
      case 'scheduled': return { tone: 'neutral', text: c.stateNote ? bi(c.stateNote) : t('Scheduled', 'مجدول') };
      case 'scheduled-skipped': return { tone: 'warning', text: t('Not applied: changed since scheduling', 'لم يُطبق: تغيّر بعد جدولته') };
      case 'out-of-date': return { tone: 'warning', text: t('Out of date', 'لم يعد محدّثًا') };
      case 'drift': return { tone: 'warning', text: t('Differs from repository', 'يختلف عن المستودع') };
      case 'failed': return { tone: 'danger', text: t('Not applied, restored', 'لم يُطبق واستُعيد السابق') };
      case 'declined': return { tone: 'danger', text: t('Declined', 'مرفوض') };
      case 'closed': return { tone: 'muted', text: t('Closed', 'مغلق') };
      case 'rolled-back': return { tone: 'muted', text: t('Rolled back', 'تم التراجع عنه') };
      default: return { tone: 'success', text: c.version ? t(`In force, version ${c.version}`, `سارٍ، الإصدار ${c.version}`) : t('Applied', 'طُبّق') };
    }
  };
}

const AREA_LABEL = (area: AreaId): Bi => {
  const map: Partial<Record<AreaId, string>> = { residency: 'organisation', routes: 'models', change_rules: 'changes' };
  const id = map[area] ?? area;
  return SETTINGS_GROUPS.flatMap((g) => g.items).find((s) => s.id === id)?.label ?? { en: area, ar: area };
};

/** P12.2, P12.3, P12.7, P12.11 to P12.13, S23.1, S23.6, D32: waiting, scheduled, history and approval rules. */
export function ChangesPage() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'waiting';
  const q = useApi(['settings', 'changes'], api.listChanges);
  const v = useApi(['settings', 'version'], api.getVersion);
  const all = q.data ?? [];
  const waiting = all.filter((c) => ['pending-approval', 'out-of-date', 'drift'].includes(c.state));
  const scheduled = all.filter((c) => ['scheduled', 'scheduled-skipped'].includes(c.state));
  return (
    <SettingsPage id="changes" title={t('Changes', 'التغييرات')} loading={q.isLoading}
      facts={v.data ? [
        { label: t('Version in force', 'الإصدار الساري'), value: String(v.data.version), numeric: true },
        { label: t('Waiting', 'بانتظار الاعتماد'), value: String(waiting.length), numeric: true },
        { label: t('Scheduled', 'مجدولة'), value: String(scheduled.length), numeric: true },
      ] : undefined}
    >
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })} label={t('Changes', 'التغييرات')}
        items={[
          { value: 'waiting', label: t('Waiting', 'بانتظار الاعتماد'), count: waiting.length },
          { value: 'scheduled', label: t('Scheduled', 'مجدولة'), count: scheduled.length },
          { value: 'history', label: t('History', 'السجل') },
          { value: 'rules', label: t('Approval rules', 'قواعد الاعتماد') },
        ]}>
        <TabsPanel value="waiting">
          <Async q={q} what={{ en: 'changes', ar: 'التغييرات' }}>{() => <ChangeTable rows={waiting} empty={t('No changes waiting.', 'لا توجد تغييرات بانتظار الاعتماد.')} />}</Async>
        </TabsPanel>
        <TabsPanel value="scheduled">
          <Async q={q} what={{ en: 'changes', ar: 'التغييرات' }}>{() => <ChangeTable rows={scheduled} empty={t('No scheduled changes.', 'لا توجد تغييرات مجدولة.')} />}</Async>
        </TabsPanel>
        <TabsPanel value="history">
          <Async q={q} what={{ en: 'history', ar: 'السجل' }}>{(d) => <HistoryTab changes={d} />}</Async>
        </TabsPanel>
        <TabsPanel value="rules"><RulesTab /></TabsPanel>
      </Tabs>
    </SettingsPage>
  );
}

function ChangeTable({ rows, empty }: { rows: ChangeRecord[]; empty: string }) {
  const nav = useNavigate();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const status = useChangeStatus();
  const origin = (c: ChangeRecord) => ({ console: t('Console', 'وحدة التحكم'), fde: t('Auton FDE', 'مهندس أوتون الميداني'), repository: t('Repository', 'المستودع'), import: t('Import', 'استيراد') }[c.origin]);
  const cols: DataTableColumn<ChangeRecord>[] = [
    { id: 'title', header: t('Change', 'التغيير'), cell: (c) => bi(c.title), list: 'title' },
    { id: 'area', header: t('Setting', 'الإعداد'), cell: (c) => bi(AREA_LABEL(c.area)), priority: 'low', list: 'none' },
    { id: 'author', header: t('By', 'بواسطة'), list: 'meta', cell: (c) => <span className="inline-flex items-center gap-s2"><Avatar size="sm" name={bi(person(c.authorId)?.name ?? '')} decorative />{bi(person(c.authorId)?.name ?? '')}</span> },
    { id: 'origin', header: t('From', 'المصدر'), cell: origin, list: 'none' },
    { id: 'at', header: t('Since', 'منذ'), cell: (c) => <RelativeTime date={c.at} locale={lang} />, sortValue: (c) => c.at, list: 'meta' },
    { id: 'status', header: t('Status', 'الحالة'), cell: (c) => { const s = status(c); return <StatusText tone={s.tone}>{s.text}</StatusText>; }, list: 'trailing' },
  ];
  return (
    <DataTable label={t('Changes', 'التغييرات')} columns={cols} rows={rows} getRowId={(c) => c.id} rowLabel={(c) => bi(c.title)} locale={lang}
      onNavigate={nav} rowHref={(c) => `/settings/changes/${c.id}`} defaultSort={{ id: 'at', direction: 'desc' }}
      empty={<EmptyState kind="cleared" title={empty} locale={lang} headingLevel={3} />} />
  );
}

function HistoryTab({ changes }: { changes: ChangeRecord[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const L = useLocalize();
  const nav = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidate();
  const { user, has } = useSession();
  const [params, setParams] = useSearchParams();
  const rb = params.get('rollback');
  const done = changes.filter((c) => ['applied', 'failed', 'declined', 'rolled-back', 'closed'].includes(c.state)).sort((a, b) => b.at.localeCompare(a.at));
  const failed = changes.find((c) => c.state === 'failed');
  const entries: LedgerEntry[] = done.map((c) => {
    const who = bi(person(c.decidedById ?? c.authorId)?.name ?? '');
    const sentence = c.state === 'applied'
      ? t(`${bi(person(c.authorId)?.name ?? '')} applied "${bi(c.title)}" as version ${c.version}.`, `طبّق ${bi(person(c.authorId)?.name ?? '')} «${bi(c.title)}» في الإصدار ${c.version}.`)
      : c.state === 'failed' ? t(`"${bi(c.title)}" did not apply and was restored.`, `لم يُطبق «${bi(c.title)}» واستُعيد السابق.`)
        : c.state === 'declined' ? t(`${who} declined "${bi(c.title)}".`, `رفض ${who} «${bi(c.title)}».`)
          : t(`"${bi(c.title)}" was closed.`, `أُغلق «${bi(c.title)}».`);
    return {
      id: c.id, at: c.at, actor: { name: bi(person(c.authorId)?.name ?? ''), kind: 'person' as const }, sentence,
      context: c.decidedById && c.state === 'applied' ? t(`Approved by ${who}`, `اعتمده ${who}`) : undefined,
      reason: c.reason ? bi(c.reason) : c.declineReason ? bi(c.declineReason) : undefined,
      diff: { before: L.values(c.before), after: L.values(c.after), fields: L.fields(c.fields) },
      links: [
        { label: t('Open change', 'فتح التغيير'), href: `/settings/changes/${c.id}` },
        ...(c.version && c.version > 1 && has('admin') ? [{ label: t(`Roll back to version ${c.version - 1}`, `الرجوع إلى الإصدار ${c.version - 1}`), href: `/settings/changes?tab=history&rollback=${c.version - 1}` }] : []),
      ],
    };
  });
  return (
    <div className="flex flex-col gap-s5">
      {failed && has('admin') && (
        <InlineAlert tone="warning" locale={lang} message={t(`${bi(failed.title)} failed to apply. Every service runs the last working configuration.`, `تعذّر تطبيق «${bi(failed.title)}»، وتعمل كل الخدمات بآخر إعداد يعمل.`)}
          action={{ label: t('Restore last working configuration', 'استعادة آخر إعداد يعمل'), onSelect: async () => { await api.restoreLastWorking(user!.id); invalidate(); toast.show({ tone: 'success', message: t('Last working configuration in force.', 'آخر إعداد يعمل ساري المفعول.') }); } }} />
      )}
      <LedgerTimeline entries={entries} scope="setting" heading={false} locale={lang} integrity={{ checkedAt: new Date(Date.now() - 3 * 3600e3) }} canExport onExport={() => nav('/settings/configuration')} />
      {rb && (
        <Dialog open onOpenChange={(o) => { if (!o) setParams({ tab: 'history' }, { replace: true }); }} locale={lang}
          title={t(`Roll back to version ${rb}?`, `الرجوع إلى الإصدار ${rb}؟`)}
          description={t('This becomes a new version. History stays as it is.', 'يصبح هذا إصدارًا جديدًا، ويبقى السجل كما هو.')}
          confirmLabel={t('Roll back', 'الرجوع')}
          onConfirm={async () => { const c = await api.rollBackTo(Number(rb), user!.id); invalidate(); setParams({ tab: 'history' }, { replace: true }); toast.show({ tone: 'success', message: t(`Version ${c.version} in force.`, `الإصدار ${c.version} ساري المفعول.`) }); }} />
      )}
    </div>
  );
}

const RULE_AREAS: { id: AreaId; label: Bi }[] = [
  { id: 'residency', label: { en: 'Data residency', ar: 'موقع حفظ البيانات' } },
  { id: 'models', label: { en: 'Models and providers', ar: 'النماذج والمزوّدون' } },
  { id: 'routes', label: { en: 'Routes', ar: 'المسارات' } },
  { id: 'quotas', label: { en: 'Quotas', ar: 'الحصص' } },
  { id: 'guardrails', label: { en: 'Guardrails and personal data', ar: 'الضوابط والبيانات الشخصية' } },
  { id: 'environments', label: { en: 'Environments', ar: 'البيئات' } },
  { id: 'fde_rights', label: { en: 'FDE permissions', ar: 'صلاحيات المهندسين الميدانيين' } },
  { id: 'builder_defaults', label: { en: 'Builder defaults', ar: 'إعدادات البناء الافتراضية' } },
  { id: 'tracing', label: { en: 'Tracing and logs', ar: 'التتبع والسجلات' } },
  { id: 'change_rules', label: { en: 'These rules', ar: 'هذه القواعد' } },
];

/** Which settings need a second admin, and who approves when there is only one admin (D32 stand-in: a named deputy). */
function RulesTab() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('change_rules');
  const q = useApi(['settings', 'rules'], api.getRules);
  const saved = q.data?.rules;
  const { draft, update, reset } = useDraft(saved);
  const ro = access.mode !== 'edit';
  const flat = (r: NonNullable<typeof saved>): Values => ({
    ...Object.fromEntries(RULE_AREAS.map((a) => [a.id, r.secondApproval.includes(a.id) ? { en: 'Second admin', ar: 'مسؤول ثانٍ' } : { en: 'One admin', ar: 'مسؤول واحد' }])),
    deputy: person(r.singleAdminDeputyId)?.name ?? null,
  });
  return (
    <Async q={q} what={{ en: 'approval rules', ar: 'قواعد الاعتماد' }}>
      {() => !draft || !saved ? null : (
        <div className="flex flex-col gap-s6">
          <ReadOnlyNote access={access} />
          <Block first title={t('Need a second admin', 'تحتاج إلى مسؤول ثانٍ')}>
            <div className="grid gap-s3 min-[720px]:grid-cols-2">
              {RULE_AREAS.map((a) => (
                <Checkbox key={a.id} label={bi(a.label)} checked={draft.secondApproval.includes(a.id)} disabled={ro || a.id === 'residency' || a.id === 'change_rules'}
                  onCheckedChange={(v) => update((d) => ({ ...d, secondApproval: v === true ? [...d.secondApproval, a.id] : d.secondApproval.filter((x) => x !== a.id) }))} />
              ))}
            </div>
          </Block>
          <Block title={t('When there is only one admin', 'عند وجود مسؤول واحد فقط')}>
            <Field layout="inline" label={t('Named deputy approves', 'يعتمد النائب المسمّى')} hint={t('Gets admin approval rights for second-person changes only.', 'يحصل على حق الاعتماد في التغييرات التي تحتاج إلى شخص ثانٍ فقط.')} locale={lang}>
              <Select width="full" value={draft.singleAdminDeputyId} disabled={ro} onChange={(e) => update((d) => ({ ...d, singleAdminDeputyId: e.target.value }))}>
                {PEOPLE.filter((p) => p.status === 'active' && (p.roles.includes('admin') || p.roles.includes('team_admin'))).map((p) => <option key={p.id} value={p.id}>{bi(p.name)}</option>)}
              </Select>
            </Field>
          </Block>
          <SaveFlow
            area="change_rules" storeKey="rules" version={q.data!.version} value={draft} access={access} onDiscard={reset}
            before={flat(saved)} after={flat(draft)}
            fields={[...RULE_AREAS.map((a) => ({ key: a.id, label: a.label })), { key: 'deputy', label: { en: 'Named deputy for a single admin', ar: 'النائب المسمّى عند وجود مسؤول واحد' } }]}
            title={{ en: 'Update approval rules', ar: 'تحديث قواعد الاعتماد' }}
            impact={[{ kind: 'people', direction: 'affected', count: 2 }]}
          />
        </div>
      )}
    </Async>
  );
}
