import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import {
  Button, Checkbox, DataTable, Dialog, EmptyState, Field, ImpactSummary, InlineAlert, LedgerTimeline, Link, ListRow, Money, PageHeader, PersonPicker, Radio,
  RelativeTime, Select, Stat, StatusText, Switch, Tabs, TabsPanel, useToast, type DataTableColumn, type LedgerEntry,
} from '@auton/ui';
import { forcedState } from '../../api/mock';
import { PEOPLE } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getPolicies, proposeCeiling, setPolicySettings, setSod } from './api';
import { Page, inactive, useCanAct, useDirectory, useNames, useNum, useRefresh, useTeamName, useWords } from './shared';
import type { ActionLimit, ApprovalRule, Autonomy, PolicyChange, PublishReason } from './types';

type Data = Awaited<ReturnType<typeof getPolicies>>;

/** A4 Policies and approvals, S3 enforcement: limits by action type, rules, separation of duties, publish approval, enforcement, history. */
export function PoliciesScreen() {
  const t = useT();
  const q = useApi(['registry-policies'], getPolicies);
  return (
    <Page title={t('Policies', 'السياسات')}>
      <Async q={q} what={{ en: 'policies', ar: 'السياسات' }}>{(d) => <PoliciesBody d={d} />}</Async>
    </Page>
  );
}

/** "Create payment over SAR 50,000.00 from Finance: Payment approvers, then Sara Alotaibi" */
export function useRuleSentence() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const team = useTeamName();
  const w = useWords();
  return (r: ApprovalRule, actions: ActionLimit[]): { when: ReactNode; who: string } => {
    const act = actions.find((a) => a.id === r.actionId);
    return {
      when: (
        <>
          {act ? bi(act.action) : r.actionId}
          {r.amountOver ? <> {t('over', 'فوق')} <Money amount={r.amountOver} locale={lang} /></> : null}
          {r.risk && r.risk !== 'any' ? ` · ${t('risk', 'مخاطر')} ${w.risk[r.risk]}` : ''}
          {r.teamId && r.teamId !== 'any' ? ` · ${t('from', 'من')} ${team(r.teamId)}` : ''}
        </>
      ),
      who: `${r.levels.map(name).join(t(', then ', '، ثم '))} · ${t(`due in ${r.dueHours} h, then ${name(r.escalateTo)}`, `خلال ${r.dueHours} ساعة، ثم ${name(r.escalateTo)}`)}`,
    };
  };
}

function PoliciesBody({ d }: { d: Data }) {
  const t = useT();
  const lang = useLang();
  const { canAct } = useCanAct();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'rules';
  const broken = d.rules.filter((r) => r.status === 'broken' || r.levels.some(inactive)).length;
  const pending = d.changes.filter((c) => c.state === 'pending').length;
  const tabs = [
    { value: 'rules', label: t('Approval rules', 'قواعد الموافقة'), count: d.rules.length },
    { value: 'limits', label: t('Autonomy limits', 'حدود الاستقلالية') },
    { value: 'duties', label: t('Separation of duties', 'فصل المهام') },
    { value: 'publish', label: t('Publish approval', 'موافقة النشر') },
    { value: 'enforcement', label: t('Enforcement', 'التطبيق') },
    { value: 'history', label: t('History', 'السجل') },
  ];
  return (
    <>
      <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Policies', 'السياسات')}
        facts={[
          { label: t('Active rules', 'القواعد النشطة'), value: d.rules.filter((r) => r.status === 'active').length, numeric: true },
          { label: t('Broken', 'معطّلة'), value: broken ? <StatusText tone="danger">{broken}</StatusText> : 0, numeric: true },
          { label: t('Waiting for second admin', 'بانتظار مسؤول ثانٍ'), value: pending, numeric: true },
          { label: t('Policy engine', 'محرك السياسات'), value: d.engine.up ? <StatusText tone="success">{t('Answering', 'يعمل')}</StatusText> : <StatusText tone="danger">{t('Unreachable', 'غير متاح')}</StatusText> },
        ]}
        actions={canAct ? <Button variant="primary" iconStart={Plus} asChild><a href="/admin/policies/rules/new">{t('New rule', 'قاعدة جديدة')}</a></Button> : undefined} />
      {!d.engine.up && (
        <div className="mt-s5">
          <InlineAlert tone="danger" live="assertive" locale={lang}
            message={t(`Policy engine unreachable. ${d.engine.heldEngineDown} agent actions are held. None run until checks answer.`, `محرك السياسات غير متاح، وعُلّق ${d.engine.heldEngineDown} إجراءً للوكلاء، ولن يُنفّذ أي منها حتى تعمل الفحوص.`)} />
        </div>
      )}
      <div className="mt-s6">
        <Tabs items={tabs} value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })} label={t('Policy sections', 'أقسام السياسات')}>
          <TabsPanel value="rules"><RulesTab d={d} /></TabsPanel>
          <TabsPanel value="limits"><LimitsTab d={d} /></TabsPanel>
          <TabsPanel value="duties"><DutiesTab d={d} /></TabsPanel>
          <TabsPanel value="publish"><PublishTab d={d} /></TabsPanel>
          <TabsPanel value="enforcement"><EnforcementTab d={d} /></TabsPanel>
          <TabsPanel value="history"><HistoryTab d={d} /></TabsPanel>
        </Tabs>
      </div>
    </>
  );
}

function RuleStatus({ r }: { r: ApprovalRule }) {
  const t = useT();
  const bi = useBi();
  const name = useNames();
  const gone = r.levels.find(inactive);
  if (r.status === 'broken' || gone) return <StatusText tone="danger">{t('Broken', 'معطّلة')}: {r.brokenReason ? bi(r.brokenReason) : t(`${name(gone)} is not active`, `${name(gone)} غير نشط`)}</StatusText>;
  const map: Record<ApprovalRule['status'], [string, 'success' | 'neutral' | 'warning' | 'danger' | 'muted']> = {
    active: [t('Active', 'نشطة'), 'success'], draft: [t('Draft', 'مسودة'), 'neutral'], pending: [t('Waiting for second admin', 'بانتظار مسؤول ثانٍ'), 'neutral'],
    returned: [t('Returned: policy changed since', 'أُعيدت: تغيّرت السياسة بعدها'), 'warning'], declined: [t('Declined', 'مرفوضة'), 'danger'], withdrawn: [t('Withdrawn', 'مسحوبة'), 'muted'], broken: ['', 'danger'],
  };
  return <StatusText tone={map[r.status][1]}>{map[r.status][0]}</StatusText>;
}

function RulesTab({ d }: { d: Data }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const sentence = useRuleSentence();
  const changes = d.changes.filter((c) => c.state === 'pending' || c.state === 'returned');
  if (!d.rules.length) {
    return <EmptyState kind="first-use" title={t('No approval rules', 'لا قواعد موافقة')} description={t('Every action asks its agent owner until a rule says otherwise.', 'كل إجراء يطلب موافقة مالك الوكيل حتى تحدد قاعدة غير ذلك.')}
      action={{ label: t('New rule', 'قاعدة جديدة'), href: '/admin/policies/rules/new', variant: 'link' }} locale={lang} />;
  }
  return (
    <div className="flex flex-col gap-s6">
      {changes.length > 0 && (
        <section className="flex flex-col gap-s3">
          <h2 className="text-heading font-display">{t('Changes waiting', 'تغييرات منتظرة')}</h2>
          <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
            {changes.map((c) => (
              <ListRow key={c.id} title={<bdi dir="auto">{bi(c.title)}</bdi>} href={`/admin/policies/changes/${c.id}`} locale={lang}
                meta={[t(`By ${name(c.authorId)}`, `من ${name(c.authorId)}`), <RelativeTime key="at" date={c.at} locale={lang} tone="inherit" />]}
                trailing={c.state === 'pending'
                  ? <StatusText>{t(`Waiting for ${name(c.approverId)}`, `بانتظار ${name(c.approverId)}`)}</StatusText>
                  : <StatusText tone="warning">{t('Returned to author', 'أُعيد إلى كاتبه')}</StatusText>} />
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-s3">
        <h2 className="text-heading font-display">{t('Rules', 'القواعد')}</h2>
        <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
          {d.rules.map((r) => {
            const s = sentence(r, d.actions);
            const gone = r.status === 'broken' || r.levels.some(inactive);
            return (
              <ListRow key={r.id} title={<bdi dir="auto">{bi(r.name)}</bdi>} href={`/admin/policies/rules/${r.id}`} locale={lang}
                meta={[<span key="w">{s.when}</span>, s.who, ...(gone && r.waiting ? [t(`${r.waiting} waiting items went to ${name(r.escalateTo)}`, `ذهب ${r.waiting} عناصر منتظرة إلى ${name(r.escalateTo)}`)] : [])]}
                trailing={<RuleStatus r={r} />} />
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function LimitsTab({ d }: { d: Data }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const toast = useToast();
  const refresh = useRefresh();
  const { canAct, me } = useCanAct();
  const [ask, setAsk] = useState<{ a: ActionLimit; to: Autonomy } | null>(null);
  const pendingFor = (id: string) => d.changes.find((c) => c.ruleId === `limit:${id}` && c.state === 'pending');
  const cols: DataTableColumn<ActionLimit>[] = [
    { id: 'action', header: t('Action', 'الإجراء'), width: 260, list: 'title', sortValue: (a) => bi(a.action), cell: (a) => bi(a.action) },
    { id: 'system', header: t('System', 'النظام'), width: 170, list: 'meta', sortValue: (a) => a.system, cell: (a) => <bdi dir="ltr">{a.system}</bdi> },
    { id: 'risk', header: t('Risk', 'المخاطر'), width: 100, list: 'meta', cell: (a) => w.risk[a.risk] },
    { id: 'ceiling', header: t('Most an agent may do', 'أقصى ما يفعله الوكيل'), width: 240, list: 'trailing',
      cell: (a) => {
        const p = pendingFor(a.id);
        if (p) return <StatusText>{t('Waiting for second admin', 'بانتظار مسؤول ثانٍ')}</StatusText>;
        return canAct ? (
          <Select aria-label={t(`Limit for ${bi(a.action)}`, `حد ${bi(a.action)}`)} value={a.ceiling} onChange={(e) => setAsk({ a, to: e.target.value as Autonomy })}>
            {(Object.keys(w.autonomy) as Autonomy[]).map((k) => <option key={k} value={k}>{w.autonomy[k]}</option>)}
          </Select>
        ) : w.autonomy[a.ceiling];
      } },
    { id: 'using', header: t('Agents using it', 'وكلاء يستخدمونه'), width: 130, align: 'end', list: 'none', sortValue: (a) => a.agentsUsing, cell: (a) => <span className="tabular-nums">{a.agentsUsing}</span> },
  ];
  return (
    <>
      <DataTable label={t('Autonomy limits', 'حدود الاستقلالية')} columns={cols} rows={d.actions} getRowId={(a) => a.id} rowLabel={(a) => bi(a.action)} paging="none"
        defaultSort={{ id: 'system', direction: 'asc' }} locale={lang} />
      <Dialog open={!!ask} onOpenChange={(o) => { if (!o) setAsk(null); }} locale={lang}
        title={ask ? t(`Set ${bi(ask.a.action)} to ${w.autonomy[ask.to]}?`, `جعل ${bi(ask.a.action)}: ${w.autonomy[ask.to]}؟`) : ''}
        description={t('Owners can set their agents stricter, never looser.', 'يمكن للمالكين جعل وكلائهم أشد، لا أخف.')}
        confirmLabel={d.sod.find((s) => s.id === 'second')?.on ? t('Send for approval', 'إرسال للموافقة') : t('Apply', 'تطبيق')}
        onConfirm={() => { if (!ask) return; const x = ask; return proposeCeiling(x.a.id, x.to, { en: `${x.a.action.en}: ${w.autonomy[x.to]}`, ar: `${x.a.action.ar}: ${w.autonomy[x.to]}` }, me).then((r) => {
          toast.show({ tone: 'success', message: r.pending ? t('Sent to a second admin.', 'أُرسل إلى مسؤول ثانٍ.') : t('Limit applied.', 'طُبّق الحد.') });
          void refresh('registry-policies');
        }); }}>
        {ask && <ImpactSummary density="inline" heading={false} locale={lang} items={[{ kind: 'agents', direction: 'affected', count: ask.a.agentsUsing }]} />}
      </Dialog>
    </>
  );
}

function DutiesTab({ d }: { d: Data }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const refresh = useRefresh();
  const people = useDirectory('person');
  const { canAct } = useCanAct();
  const [saving, setSaving] = useState<string | null>(null);
  const admins = PEOPLE.filter((p) => p.roles.includes('admin') && p.status === 'active');
  return (
    <div className="flex max-w-[720px] flex-col gap-s6">
      <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
        {d.sod.map((s) => (
          <li key={s.id} className="py-s4">
            <Switch label={bi(s.label)} hint={s.locked ? t('Always on', 'مفعّل دائمًا') : undefined} checked={s.on} disabled={s.locked || !canAct}
              pending={saving === s.id} statusText={saving === s.id ? t('Saving', 'جارٍ الحفظ') : undefined}
              onCheckedChange={(v) => { setSaving(s.id); void setSod(s.id, v).then(() => refresh('registry-policies')).finally(() => setSaving(null)); }} />
          </li>
        ))}
      </ul>
      <section className="flex flex-col gap-s4">
        <h2 className="text-heading font-display">{t('When no other admin can approve', 'عند غياب مسؤول آخر للموافقة')}</h2>
        {admins.length < 3 && <p className="text-body-sm text-fg-secondary">{t(`${admins.length} active admins.`, `${admins.length} مسؤولون نشطون.`)}</p>}
        <Field as="group" label={t('Second approver', 'المعتمِد الثاني')} locale={lang}>
          <Radio value={d.settings.fallbackKind} disabled={!canAct} onValueChange={(v) => { void setPolicySettings({ fallbackKind: v as 'deputy' }).then(() => refresh('registry-policies')); }}
            options={[
              { value: 'deputy', label: t('A named deputy admin', 'نائب مسؤول محدد') },
              { value: 'team_admin', label: t('A team admin', 'مسؤول فريق') },
              { value: 'support', label: t('Auton support, for 72 hours', 'دعم أوتون لمدة 72 ساعة') },
            ]} />
        </Field>
        {d.settings.fallbackKind === 'deputy' && (
          <Field label={t('Deputy admin', 'نائب المسؤول')} locale={lang}>
            <PersonPicker entries={people} value={d.settings.fallbackApprover} disabled={!canAct}
              onValueChange={(v) => { void setPolicySettings({ fallbackApprover: (v as string) ?? '' }).then(() => refresh('registry-policies')); }} locale={lang} />
          </Field>
        )}
      </section>
    </div>
  );
}

function PublishTab({ d }: { d: Data }) {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const refresh = useRefresh();
  const { canAct } = useCanAct();
  const needs = d.settings.publishNeeds;
  return (
    <div className="flex max-w-[720px] flex-col gap-s6">
      <Field as="group" label={t('Publishing needs admin approval when the agent has', 'يحتاج النشر موافقة مسؤول عندما يكون للوكيل')} locale={lang}>
        <div className="flex flex-col gap-s3">
          {(Object.keys(needs) as PublishReason[]).map((k) => (
            <Checkbox key={k} label={w.publish[k]} checked={needs[k]} disabled={!canAct}
              onCheckedChange={(v) => { void setPolicySettings({ publishNeeds: { ...needs, [k]: v === true } }).then(() => refresh('registry-policies')); }} />
          ))}
        </div>
      </Field>
      <Switch label={t('Team admins approve publishing to their own team', 'مسؤولو الفرق يوافقون على النشر لفرقهم')} hint={t('Organisation reach always needs an admin.', 'النشر للمنظمة يحتاج مسؤولًا دائمًا.')}
        checked={d.settings.teamAdminsApproveTeamReach} disabled={!canAct}
        onCheckedChange={(v) => { void setPolicySettings({ teamAdminsApproveTeamReach: v }).then(() => refresh('registry-policies')); }} />
      <Link href="/admin/policies/publish" standalone>{t('Open publish requests', 'فتح طلبات النشر')}</Link>
    </div>
  );
}

function EnforcementTab({ d }: { d: Data }) {
  const t = useT();
  const lang = useLang();
  const num = useNum();
  const w = useWords();
  const e = d.engine;
  const st = forcedState();
  const s = (label: string, value: number, note?: string) => (
    <Stat label={label} value={value} locale={lang} note={note} state={st === 'stale' ? 'stale' : 'ready'} updatedAt={st === 'stale' ? new Date(Date.now() - 40 * 60e3) : undefined} />
  );
  return (
    <div className="flex flex-col gap-s6">
      <div className="grid gap-x-s6 gap-y-s5 min-[720px]:grid-cols-3">
        {s(t('Actions checked today', 'إجراءات فُحصت اليوم'), e.checkedToday)}
        {s(t('Held for a person', 'معلّقة لقرار شخص'), e.heldForApproval)}
        {s(t('Held, engine unavailable', 'معلّقة لتعذّر المحرك'), e.heldEngineDown)}
        {s(t('Returned for a new decision', 'أُعيدت لقرار جديد'), e.returnedOnRecheck, t('Policy or scope changed after approval', 'تغيّرت السياسة أو النطاق بعد الموافقة'))}
        {s(t('Later decisions refused', 'قرارات لاحقة رُفضت'), e.lateDecisionsRefused, t('Only the first decision counts', 'يُعتد بالقرار الأول فقط'))}
        {s(t('Escalated to deputy', 'صُعّدت إلى النائب'), e.escalated)}
      </div>
      <section className="flex flex-col gap-s3">
        <h2 className="text-heading font-display">{t('What happens by risk', 'ما يحدث حسب المخاطر')}</h2>
        <ul className="m-0 flex list-none flex-col divide-y divide-line-default p-0">
          <ListRow title={w.risk.low} trailing={<span className="text-body-sm">{t('Logged', 'يُسجَّل')}</span>} locale={lang} />
          <ListRow title={w.risk.medium} trailing={<span className="text-body-sm">{t('Logged, owner told', 'يُسجَّل ويُبلَّغ المالك')}</span>} locale={lang} />
          <ListRow title={w.risk.high} trailing={<span className="text-body-sm">{t('Held for approval, run kept', 'يُعلَّق للموافقة مع حفظ التشغيل')}</span>} locale={lang} />
          <ListRow title={t('Due time passes', 'انقضاء المهلة')} trailing={<span className="text-body-sm">{t('Goes to the deputy. Never approved on timeout.', 'يذهب إلى النائب، ولا موافقة تلقائية أبدًا.')}</span>} locale={lang} />
        </ul>
        <p className="text-caption text-fg-tertiary">{t(`Approved on timeout: ${num(e.autoApproved)}`, `موافقات تلقائية عند انقضاء المهلة: ${num(e.autoApproved)}`)}</p>
      </section>
    </div>
  );
}

function HistoryTab({ d }: { d: Data }) {
  const bi = useBi();
  const lang = useLang();
  const name = useNames();
  const entries: LedgerEntry[] = d.ledger.map((e) => ({
    id: e.id, at: e.at, actor: { name: name(e.actorId), kind: 'person' }, sentence: `${name(e.actorId)} ${bi(e.sentence)}`,
    reason: e.reason ? bi(e.reason) : undefined, diff: e.diff ? { before: e.diff.before, after: e.diff.after } : undefined,
  }));
  return <LedgerTimeline entries={entries} scope="setting" heading={false} emptyKind="new" locale={lang} />;
}

