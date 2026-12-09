import { useState, type ReactNode } from 'react';
import { Lock, Plus } from 'lucide-react';
import {
  AgentRow, Button, Divider, Field, LedgerTimeline, Money, ListRow, NumberInput, PersonPicker, Popover, Radio, RelativeTime, ScopePicker,
  Select, StatusText, Switch, TextButton, Tooltip, type AgentRowAgent, type LedgerEntry, type ScopeItem, type ScopeType,
} from '@auton/ui';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import type { ScopeDraft } from './api';
import { AGENT, autonomyOptions, PERSON, Section, useDirectory, useName, useWords, Who, useDiffWords } from './parts';
import type { Audience, Autonomy, ItemKind, RunLimits, Scope, ScopeEntry, ScopeVersion } from './types';
import { ITEM_KINDS } from './types';

/** The tab bodies of a scope (Contents, Autonomy, Reach and limits, Assignments, Versions), read and edit. */

type Common = { scope: Scope; draft: ScopeDraft; setDraft: (d: ScopeDraft) => void; editing: boolean; parent?: Scope; all: Scope[] };

const pickerType = (k: ItemKind): ScopeType => (k === 'library' ? 'library' : k === 'model' ? 'model' : k === 'channel' ? 'channel' : 'tool');

/** Contents: grouped rows per kind, separated by hairlines (P4.1, P4.10, P5.3). */
export function ContentsTab({ scope, draft, setDraft, editing, parent, all, onRemoveMissing }: Common & { onRemoveMissing: (e: ScopeEntry) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const lockedName = (e: ScopeEntry) => bi(all.find((s) => s.id === e.lockedBy)?.name ?? { en: 'a parent scope', ar: 'نطاق أعلى' });
  return (
    <div className="flex flex-col gap-s6">
      {ITEM_KINDS.map((k) => {
        const items = draft.entries.filter((e) => e.kind === k);
        const ceiling = (parent?.entries ?? []).filter((e) => e.kind === k);
        if (!items.length && !editing) return null;
        const pickerItems: ScopeItem[] = (parent ? ceiling : items).map((e) => ({ id: e.id, type: pickerType(k), name: bi(e.name), meta: e.detail ? [bi(e.detail)] : undefined, inScope: true }));
        return (
          <Section key={k} id={`k-${k}`} title={w.kind[k]} count={items.length}
            end={editing && parent && ceiling.length > 0 ? (
              <Popover modal title={w.kind[k]} side="bottom" align="end"
                trigger={<Button variant="ghost" size="sm" iconStart={Plus}>{t('Add or remove', 'إضافة أو إزالة')}</Button>}>
                <ScopePicker className="w-[min(420px,80vw)]" types={[pickerType(k)]} items={pickerItems} locale={lang}
                  label={t(`${w.kind[k]} allowed by ${bi(parent.name)}`, `${w.kind[k]} المسموحة في ${bi(parent.name)}`)}
                  value={items.map((i) => i.id)}
                  onValueChange={(ids) => setDraft({ ...draft, entries: [...draft.entries.filter((e) => e.kind !== k), ...ceiling.filter((c) => ids.includes(c.id)).map((c) => draft.entries.find((d) => d.id === c.id) ?? { ...c, source: 'inherited' as const })] })} />
              </Popover>
            ) : undefined}>
            {items.length === 0
              ? <p className="m-0 text-body-sm text-fg-tertiary">{t('None in this scope', 'لا شيء ضمن هذا النطاق')}</p>
              : (
                <ul className="m-0 flex list-none flex-col p-0">
                  {items.map((e) => (
                    <ListRow key={e.id} locale={lang}
                      title={<bdi dir="auto">{bi(e.name)}</bdi>}
                      meta={[e.detail ? bi(e.detail) : null, e.lastUsed ? <span key="u">{t('Used', 'استُخدم')} <RelativeTime date={e.lastUsed} locale={lang} tone="inherit" /></span> : t('Never used', 'لم يُستخدم')].filter(Boolean) as ReactNode[]}
                      trailing={
                        e.missing ? <StatusText tone="warning">{t('Removed at source', 'حُذف من مصدره')}</StatusText>
                          : e.source === 'locked' ? (
                            <Tooltip content={t(`Locked in ${lockedName(e)}`, `مقفل في ${lockedName(e)}`)}>
                              <span tabIndex={0} aria-label={t(`Locked in ${lockedName(e)}`, `مقفل في ${lockedName(e)}`)} className="inline-flex items-center gap-s1 text-caption text-fg-tertiary">
                                <Lock aria-hidden className="size-icon-sm" strokeWidth={1.5} absoluteStrokeWidth />{t('Locked', 'مقفل')}
                              </span>
                            </Tooltip>
                          ) : scope.layer === 'baseline' ? undefined : <span className="text-caption text-fg-tertiary">{e.source === 'added' ? t('Added here', 'أُضيف هنا') : t('From parent', 'من النطاق الأعلى')}</span>
                      }
                      actions={e.missing ? <TextButton tone="muted" onClick={() => onRemoveMissing(e)}>{t('Remove from scope', 'إزالة من النطاق')}</TextButton>
                        : editing && e.source !== 'locked' ? <TextButton tone="muted" onClick={() => setDraft({ ...draft, entries: draft.entries.filter((x) => x.id !== e.id) })}>{t('Remove', 'إزالة')}</TextButton> : undefined}
                    />
                  ))}
                </ul>
              )}
          </Section>
        );
      })}
    </div>
  );
}

/** Autonomy: the highest level per action, never above the parent (P4.2, P5.4). */
export function AutonomyTab({ draft, setDraft, editing, parent, all }: Common) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const actions = draft.entries.filter((e) => e.kind === 'action');
  const set = (id: string, patch: Partial<ScopeEntry>) => setDraft({ ...draft, entries: draft.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  if (!actions.length) return <p className="m-0 text-body-sm text-fg-tertiary">{t('No actions in this scope.', 'لا توجد إجراءات ضمن هذا النطاق.')}</p>;
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {actions.map((e) => {
        const ceil = parent?.entries.find((p) => p.id === e.id);
        const locked = e.source === 'locked';
        const overLimit = ceil?.amountLimit != null && e.amountLimit != null && e.amountLimit > ceil.amountLimit;
        return (
          <li key={e.id} className="flex flex-col gap-s3 border-b border-default py-s4 min-[720px]:flex-row min-[720px]:items-start min-[720px]:justify-between">
            <div className="flex min-w-0 flex-col gap-s1">
              <bdi dir="auto" className="text-body text-fg-primary">{bi(e.name)}</bdi>
              {ceil?.autonomy && parent && <span className="text-caption text-fg-tertiary">{t(`${bi(parent.name)} allows up to ${w.autonomy[ceil.autonomy]}`, `يسمح ${bi(parent.name)} حتى ${w.autonomy[ceil.autonomy]}`)}</span>}
              {locked && <span className="text-caption text-fg-tertiary">{t(`Locked in ${bi(all.find((s) => s.id === e.lockedBy)?.name ?? { en: '', ar: '' })}`, `مقفل في ${bi(all.find((s) => s.id === e.lockedBy)?.name ?? { en: '', ar: '' })}`)}</span>}
            </div>
            <div className="flex flex-wrap items-end gap-s4">
              {editing && !locked ? (
                <Field label={t('Highest autonomy', 'أعلى استقلالية')} locale={lang}>
                  <Select value={e.autonomy} onChange={(ev) => set(e.id, { autonomy: ev.target.value as Autonomy })}>
                    {autonomyOptions(w.autonomy, ceil?.autonomy).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                </Field>
              ) : <StatusText tone={e.autonomy === 'blocked' ? 'danger' : 'neutral'} size="md">{w.autonomy[e.autonomy ?? 'alone']}</StatusText>}
              {e.amountLimit != null && (editing && !locked ? (
                <Field label={t('Most per action', 'الحد لكل إجراء')} locale={lang}
                  error={overLimit ? t(`Above the ${bi(parent!.name)} ceiling`, `أعلى من سقف ${bi(parent!.name)}`) : undefined}
                  hint={ceil?.amountLimit != null ? <>{t('Parent allows', 'يسمح الأعلى بـ')} <MoneyText n={ceil.amountLimit} /></> : undefined}>
                  <NumberInput value={e.amountLimit} onValueChange={(v) => set(e.id, { amountLimit: v ?? 0 })} format="money" min={0} max={ceil?.amountLimit} locale={lang} invalid={overLimit} />
                </Field>
              ) : <span className="text-body-sm text-fg-secondary">{t('Up to', 'حتى')} <MoneyText n={e.amountLimit} /></span>)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function MoneyText({ n }: { n: number }) {
  const lang = useLang();
  return <Money amount={n} locale={lang} />;
}

const AUDIENCE_ORDER: Audience[] = ['builder', 'team', 'groups', 'org'];

/** Reach and limits: widest audience, run limits, service identity (P4.3, P4.4, P4.5, P5.3). */
export function ReachTab({ scope, draft, setDraft, editing, parent, all }: Common) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const dir = useDirectory();
  const name = useName();
  const lockedBy = (k: Scope['locks'][number]) => [parent, ...(parent ? all.filter((s) => s.id === parent.parentId) : [])].find((p) => p?.locks.includes(k));
  const limitsLock = lockedBy('limits');
  const maxAudience = parent ? AUDIENCE_ORDER.indexOf(parent.audience) : 3;
  const L: { key: keyof RunLimits; label: string; unit?: string; money?: boolean }[] = [
    { key: 'steps', label: t('Steps per run', 'الخطوات لكل تشغيل') },
    { key: 'minutes', label: t('Minutes per run', 'الدقائق لكل تشغيل') },
    { key: 'costPerRun', label: t('Cost per run', 'التكلفة لكل تشغيل'), money: true },
    { key: 'parallel', label: t('Parallel sub-agents', 'الوكلاء الفرعيون بالتوازي') },
    { key: 'depth', label: t('Depth of agent calls', 'عمق الاستدعاء بين الوكلاء') },
  ];
  return (
    <div className="flex max-w-[720px] flex-col gap-s6">
      <Section id="aud" title={t('Widest audience', 'أوسع جمهور')}>
        {editing ? (
          <Radio value={draft.audience} onValueChange={(v) => setDraft({ ...draft, audience: v as Audience })} aria-label={t('Widest audience', 'أوسع جمهور')}
            options={AUDIENCE_ORDER.slice(0, maxAudience + 1).map((a) => ({ value: a, label: w.audience[a] }))} />
        ) : <p className="m-0 text-body text-fg-primary">{w.audience[draft.audience]}{draft.audience === 'groups' && draft.audienceGroupIds?.length ? <span className="text-fg-secondary">: {draft.audienceGroupIds.map(name).join('، ')}</span> : null}</p>}
        {editing && draft.audience === 'groups' && (
          <PersonPicker kind="group" multiple entries={dir} value={draft.audienceGroupIds ?? []} label={t('Groups', 'المجموعات')} locale={lang}
            onValueChange={(v) => setDraft({ ...draft, audienceGroupIds: (v as string[]) ?? [] })} />
        )}
      </Section>
      <Divider spacing="none" />
      <Section id="lim" title={t('Run limits', 'حدود التشغيل')}>
        {limitsLock && <p className="m-0 inline-flex items-center gap-s1 text-caption text-fg-tertiary"><Lock aria-hidden className="size-icon-sm" strokeWidth={1.5} absoluteStrokeWidth />{t(`Locked in ${bi(limitsLock.name)}`, `مقفل في ${bi(limitsLock.name)}`)}</p>}
        <dl className="m-0 grid grid-cols-1 gap-x-s6 gap-y-s4 min-[720px]:grid-cols-2">
          {L.map((l) => {
            const pv = parent?.limits[l.key];
            const v = draft.limits[l.key];
            const over = pv != null && v > pv;
            return editing && !limitsLock ? (
              <Field key={l.key} label={l.label} locale={lang} error={over ? t('Above the parent limit', 'أعلى من حد النطاق الأعلى') : undefined}
                hint={pv != null ? (l.money ? <>{t('Parent allows', 'يسمح الأعلى بـ')} <MoneyText n={pv} /></> : t(`Parent allows ${pv}`, `يسمح الأعلى بـ ${pv}`)) : undefined}>
                <NumberInput value={v} min={1} max={pv} format={l.money ? 'money' : 'integer'} locale={lang} invalid={over}
                  onValueChange={(n) => setDraft({ ...draft, limits: { ...draft.limits, [l.key]: n ?? 0 } })} />
              </Field>
            ) : (
              <div key={l.key} className="flex flex-col gap-s1">
                <dt className="text-caption text-fg-tertiary">{l.label}</dt>
                <dd className="m-0 text-body tabular-nums text-fg-primary">{l.money ? <MoneyText n={v} /> : v}</dd>
              </div>
            );
          })}
        </dl>
      </Section>
      <Divider spacing="none" />
      <Section id="svc" title={t('Service identity', 'هوية الخدمة')}>
        {editing ? (
          <>
            <Switch label={t('Agents may run with a service identity', 'يمكن للوكلاء العمل بهوية خدمة')} hint={t('For schedules and events nobody starts', 'للجداول والأحداث التي لا يبدؤها أحد')}
              checked={draft.serviceIdentity.allowed} onCheckedChange={(c) => setDraft({ ...draft, serviceIdentity: { ...draft.serviceIdentity, allowed: c } })} />
            {draft.serviceIdentity.allowed && (
              <PersonPicker kind="person" entries={dir.filter((d) => d.type === 'person' && !d.left)} value={draft.serviceIdentity.approverId ?? null} label={t('Who approves it', 'من يوافق عليها')} locale={lang}
                invalid={!draft.serviceIdentity.approverId}
                onValueChange={(v) => setDraft({ ...draft, serviceIdentity: { ...draft.serviceIdentity, approverId: (v as string) ?? undefined } })} />
            )}
          </>
        ) : (
          <p className="m-0 text-body text-fg-primary">
            {draft.serviceIdentity.allowed ? t(`Allowed, approved by ${name(draft.serviceIdentity.approverId)}`, `مسموح، بموافقة ${name(draft.serviceIdentity.approverId)}`) : t('Runs use the invoker\'s access only', 'يعمل التشغيل بصلاحيات من بدأه فقط')}
          </p>
        )}
      </Section>
      {scope.layer === 'baseline' && (
        <>
          <Divider spacing="none" />
          <Section id="locks" title={t('Locked for every scope below', 'مقفل لكل النطاقات الأدنى')}>
            {(['audience', 'limits', 'serviceIdentity', 'data'] as const).map((k) => (
              <Switch key={k} disabled={!editing}
                label={{ audience: t('Widest audience', 'أوسع جمهور'), limits: t('Run limits', 'حدود التشغيل'), serviceIdentity: t('Service identity', 'هوية الخدمة'), data: t('Data classes', 'فئات البيانات') }[k]}
                checked={draft.locks.includes(k)} onCheckedChange={(c) => setDraft({ ...draft, locks: c ? [...draft.locks, k] : draft.locks.filter((x) => x !== k) })} />
            ))}
          </Section>
        </>
      )}
    </div>
  );
}

/** Assignments: people, groups and builders this scope applies to, and the agents built under it (P5.2). */
export function AssignmentsTab({ scope, canEdit, onAssign, onUnassign }: { scope: Scope; canEdit: boolean; onAssign: (ids: string[]) => void; onUnassign: (id: string) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const dir = useDirectory();
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const kindWord = { person: t('Person', 'شخص'), group: t('Group', 'مجموعة'), builder: t('Builder', 'مطوّر') };
  const retired = scope.status === 'retired';
  return (
    <div className="flex flex-col gap-s6">
      <Section id="as" title={t('Assigned to', 'مُسند إلى')} count={scope.assignments.length}
        end={canEdit ? (retired
          ? <Tooltip content={t('Retired scopes take no new assignments', 'لا تقبل النطاقات الموقوفة إسنادًا جديدًا')}><Button variant="secondary" size="sm" aria-disabled iconStart={Plus}>{t('Assign', 'إسناد')}</Button></Tooltip>
          : (
            <Popover modal open={open} onOpenChange={setOpen} title={t('Assign scope', 'إسناد النطاق')} side="bottom" align="end"
              trigger={<Button variant="secondary" size="sm" iconStart={Plus}>{t('Assign', 'إسناد')}</Button>}
              footer={<Button variant="secondary" size="sm" aria-disabled={!picked.length || undefined} onClick={() => { if (!picked.length) return; onAssign(picked); setPicked([]); setOpen(false); }}>{t('Assign', 'إسناد')}</Button>}>
              <PersonPicker kind="both" multiple entries={dir.filter((d) => !d.left)} exclude={scope.assignments.map((a) => a.id)} value={picked}
                onValueChange={(v) => setPicked((v as string[]) ?? [])} label={t('People, groups or builders', 'أشخاص أو مجموعات أو مطوّرون')} locale={lang} className="w-[min(380px,80vw)]" />
            </Popover>
          )) : undefined}>
        {scope.assignments.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('Not assigned yet', 'لم يُسند بعد')}</p> : (
          <ul className="m-0 flex list-none flex-col p-0">
            {scope.assignments.map((a) => (
              <ListRow key={a.id} locale={lang}
                title={<Who id={a.id} kind={a.kind === 'group' ? 'group' : 'person'} />}
                meta={[kindWord[a.kind], <span key="t">{t('Added', 'أُضيف')} <RelativeTime date={a.addedAt} locale={lang} tone="inherit" /></span>]}
                actions={canEdit ? <TextButton tone="muted" onClick={() => onUnassign(a.id)}>{t('Remove', 'إزالة')}</TextButton> : undefined} />
            ))}
          </ul>
        )}
      </Section>
      <Section id="ag" title={t('Agents in this scope', 'الوكلاء ضمن هذا النطاق')} count={scope.agentIds.length}>
        {scope.agentIds.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('No agents use it', 'لا تستخدمه أي وكلاء')}</p> : (
          <ul className="m-0 flex list-none flex-col p-0">
            {scope.agentIds.map((id) => <AgentRow key={id} agent={toAgentRow(id, bi)} href={`/agents/${id}`} density="compact" locale={lang} />)}
          </ul>
        )}
      </Section>
    </div>
  );
}

export function toAgentRow(id: string, bi: (v: Bi) => string): AgentRowAgent {
  const a = AGENT(id)!;
  const owner = PERSON(a.ownerId);
  return {
    id: a.id, name: bi(a.name), vendor: a.kind === 'external' ? 'External' : 'Auton', owner: owner && owner.status !== 'deprovisioned' ? { name: bi(owner.name) } : null,
    risk: a.risk, release: a.version, cost: a.spend30d, status: a.status === 'published' || a.status === 'testing' ? 'active' : a.status === 'paused' ? 'paused' : a.status === 'archived' ? 'archived' : 'draft', lastRun: a.lastRun,
  };
}

/** Versions: who changed what, when and why (P4.8). */
export function VersionsTab({ versions }: { versions: ScopeVersion[] }) {
  const dw = useDiffWords();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const name = useName();
  const entries: LedgerEntry[] = versions.map((v) => ({
    id: `${v.scopeId}-${v.version}`, at: v.at, actor: { name: name(v.byId), kind: 'person' },
    sentence: t(`Version ${v.version}: ${bi(v.summary)}`, `الإصدار ${v.version}: ${bi(v.summary)}`), reason: bi(v.reason),
    diff: Object.keys(v.after).length ? { before: dw.values(v.before), after: dw.values(v.after), fields: dw.fields(v.before, v.after) } : undefined,
    links: v.version > 1 ? [{ label: t('Compare with current', 'مقارنة بالحالي'), href: `/access/check?mode=compare&a=${v.scopeId}@${v.version}&b=${v.scopeId}` }] : undefined,
  }));
  return <LedgerTimeline scope="setting" heading={false} entries={entries} locale={lang} emptyKind="new" />;
}
