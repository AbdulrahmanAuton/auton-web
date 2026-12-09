import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Avatar, Button, ChangeReview, ListRow, PageHeader, RelativeTime, RoleMatrix, Switch, useToast, type MatrixCells, type MatrixItem, type MatrixSubject,
} from '@auton/ui';
import { AGENTS } from '../../api/fixtures/agents';
import { forcedState } from '../../api/mock';
import { Shell } from '../../app/Shell';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getBuilding, saveBuilding } from './api';
import { personById } from './logic';
import type { BuildingRights as BR } from './types';
import { LIST, Section } from './ui';

/** A12 (D10 stand-in: the builder right is granted to groups here, people inherit it): who may build, share, publish,
 *  which agent types and triggers, and when publishing needs approval (D21). Changes are reviewed, then applied. */
export function BuildingRights() {
  const t = useT();
  const q = useApi(['people', 'building'], getBuilding);
  return (
    <Shell title={t('Building rights', 'صلاحيات البناء')}>
      <Async q={q} what={{ en: 'building rights', ar: 'صلاحيات البناء' }} empty={{ kind: 'first-use', title: t('No building rights yet.', 'لا صلاحيات بناء بعد.') }} isEmpty={(d) => !d.subjects.length}>
        {(d) => <Body d={d} />}
      </Async>
    </Shell>
  );
}

function Body({ d }: { d: BR }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const qc = useQueryClient();
  const toast = useToast();
  const [pending, setPending] = useState<Record<string, Record<string, boolean | string | null>>>({});
  const [rules, setRules] = useState(d.approvalRules);
  const [review, setReview] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setRules(d.approvalRules), [d.approvalRules]);

  const SHARE: Record<string, string> = { team: t('Own team', 'فريقه'), named: t('Named people', 'أشخاص محددون'), org: t('Organisation', 'المؤسسة') };
  const shareKey = (label: string | boolean | null) => Object.entries(SHARE).find(([, l]) => l === label)?.[0] ?? null;
  const items: MatrixItem[] = [
    { id: 'build', kind: t('Build', 'البناء'), name: t('Build and test agents', 'بناء الوكلاء واختبارها'), valueType: 'boolean' },
    { id: 'share', kind: t('Share', 'المشاركة'), name: t('Share up to', 'المشاركة حتى'), valueType: 'level', levels: Object.values(SHARE) },
    { id: 'pub_teams', kind: t('Publish to', 'النشر في'), name: 'Microsoft Teams', valueType: 'boolean' },
    { id: 'pub_email', kind: t('Publish to', 'النشر في'), name: t('Email', 'البريد'), valueType: 'boolean' },
    { id: 'pub_web', kind: t('Publish to', 'النشر في'), name: t('Auton web', 'أوتون على الويب'), valueType: 'boolean' },
    { id: 'type_assistant', kind: t('Agent types', 'أنواع الوكلاء'), name: t('Assistant', 'مساعد'), valueType: 'boolean' },
    { id: 'type_task', kind: t('Agent types', 'أنواع الوكلاء'), name: t('Task agent', 'وكيل مهام'), valueType: 'boolean' },
    { id: 'type_workflow', kind: t('Agent types', 'أنواع الوكلاء'), name: t('Workflow', 'سير عمل'), valueType: 'boolean' },
    { id: 'trig_schedule', kind: t('Triggers', 'المشغّلات'), name: t('On a schedule', 'وفق جدول'), valueType: 'boolean' },
    { id: 'trig_background', kind: t('Triggers', 'المشغّلات'), name: t('In the background', 'في الخلفية'), valueType: 'boolean' },
    { id: 'svc_identity', kind: t('Triggers', 'المشغّلات'), name: t('Service identity', 'هوية خدمة'), valueType: 'boolean' },
  ];
  const subjects: MatrixSubject[] = d.subjects.map((s) => ({ id: s.id, kind: s.type, name: bi(s.name) }));
  const cells: MatrixCells = Object.fromEntries(d.subjects.map((s) => [s.id, Object.fromEntries(items.map((it) => {
    const raw = d.values[s.id]?.[it.id] ?? null;
    const src = d.sources[s.id]?.[it.id];
    const value = it.id === 'share' && typeof raw === 'string' ? SHARE[raw] : raw;
    return [it.id, { value: src?.source === 'block' ? null : value, source: src?.source ?? (s.type === 'group' ? 'group' : 'role'), sourceText: src?.text ? bi(src.text) : undefined }];
  }))]));

  const count = Object.values(pending).reduce((n, r) => n + Object.keys(r).length, 0);
  const rulesChanged = rules.filter((r) => r.on !== d.approvalRules.find((x) => x.id === r.id)?.on);
  const validate = (s: string, i: string, v: boolean | string | null) => {
    if (d.sources[s]?.[i]?.source === 'block') return t('Blocked by policy. Lift the block first.', 'محظور بسياسة؛ ارفع الحظر أولًا.');
    if (s === 'p_fde_ali' && i === 'share' && v === SHARE.org) return t('Engineers share within their engagement only.', 'يشارك المهندس ضمن مهمته فقط.');
    return undefined;
  };
  const word = (v: boolean | string | null | undefined) => (v === true ? t('Allowed', 'مسموح') : !v ? t('Not allowed', 'غير مسموح') : String(v));
  const fields = [
    ...Object.entries(pending).flatMap(([s, r]) => Object.keys(r).map((i) => ({ key: `${s}.${i}`, label: `${subjects.find((x) => x.id === s)?.name}, ${items.find((x) => x.id === i)?.name}` }))),
    ...rulesChanged.map((r) => ({ key: `rule.${r.id}`, label: t(`Approval: ${r.name.en}`, `الاعتماد: ${r.name.ar}`) })),
  ];
  const before = Object.fromEntries(fields.map((f) => { const [s, i] = f.key.split('.'); return [f.key, s === 'rule' ? (d.approvalRules.find((x) => x.id === i)!.on ? t('Needs approval', 'يحتاج اعتمادًا') : t('No approval', 'دون اعتماد')) : word(cells[s]?.[i]?.value)]; }));
  const after = Object.fromEntries(fields.map((f) => { const [s, i] = f.key.split('.'); return [f.key, s === 'rule' ? (rules.find((x) => x.id === i)!.on ? t('Needs approval', 'يحتاج اعتمادًا') : t('No approval', 'دون اعتماد')) : word(pending[s][i])]; }));
  const affected = Object.keys(pending).reduce((n, s) => n + (d.subjects.find((x) => x.id === s)?.members ?? 0), 0);
  const losing = Object.values(pending).flatMap((r) => Object.values(r)).filter((v) => !v).length;

  if (review) {
    return (
      <ChangeReview kind="policy" state="previewed" previewedAt={new Date()} highImpact={losing > 0} locale={lang} alertText={err ?? undefined}
        change={{ id: t('New change', 'تغيير جديد'), title: t('Building rights', 'صلاحيات البناء'), author: { name: t('You', 'أنت') }, at: new Date(), before, after, fields,
          impact: [{ kind: 'people', direction: losing ? 'lose' : 'gain', count: affected, severity: losing ? 'warning' : 'none' }] }}
        onEdit={() => { setReview(false); setErr(null); }} onDiscard={() => { setPending({}); setRules(d.approvalRules); setReview(false); setErr(null); }}
        onPrimary={async () => {
          try {
            const values = structuredClone(d.values);
            for (const [s, r] of Object.entries(pending)) for (const [i, v] of Object.entries(r)) values[s][i] = i === 'share' ? shareKey(v) : v;
            await saveBuilding(values, rules);
            setPending({}); setReview(false); qc.invalidateQueries({ queryKey: ['people', 'building'] });
            toast.show({ tone: 'success', message: t('Building rights saved. Live agents keep running.', 'حُفظت صلاحيات البناء، وتستمر الوكلاء المنشورة في العمل.') });
          } catch { setErr(t('Nothing applied. Try again.', 'لم يُطبق شيء. أعد المحاولة.')); }
        }} />
    );
  }

  return (
    <div className="flex flex-col gap-s6">
      <PageHeader title={t('Building rights', 'صلاحيات البناء')} description={t('Granted to groups. People get the builder role through these groups.', 'تُمنح للمجموعات، ويحصل الأشخاص على دور منشئ الوكلاء عبرها.')} />
      <RoleMatrix view="groups" subjects={subjects} items={items} cells={cells} editable pending={pending} validate={validate}
        onEdit={(s, i, v) => setPending((p) => ({ ...p, [s]: { ...p[s], [i]: v } }))}
        onReview={() => setReview(true)} status={forcedState() === 'partial' ? 'partial' : 'ready'} syncedAt="09:30" locale={lang} />

      <Section title={t('Publishing needs approval when', 'يحتاج النشر اعتمادًا حين')}>
        <div className="flex flex-col gap-s4">
          {rules.map((r) => (
            <Switch key={r.id} label={bi(r.name)} checked={r.on} onCheckedChange={(on) => setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, on } : x)))} />
          ))}
        </div>
        {rulesChanged.length > 0 && count === 0 && (
          <div><Button variant="secondary" onClick={() => setReview(true)}>{t(`Review ${rulesChanged.length} rule changes`, `مراجعة ${rulesChanged.length} تغييرات في القواعد`)}</Button></div>
        )}
      </Section>

      <Section title={t('Still live after rights were removed', 'ما زالت تعمل بعد سحب الصلاحية')} count={d.keptLive.length}>
        {d.keptLive.length ? (
          <>
            <p className="m-0 text-caption text-fg-tertiary">{t('They keep running with their owner. Only new building and publishing stops.', 'تستمر في العمل مع مالكها، ويتوقف البناء والنشر الجديد فقط.')}</p>
            <ul className={LIST}>
              {d.keptLive.map((k) => {
                const a = AGENTS.find((x) => x.id === k.agentId);
                const p = personById(k.personId);
                return (
                  <ListRow key={k.agentId} href={`/agents/${k.agentId}`} locale={lang}
                    leading={<Avatar kind="agent" agentId={k.agentId} name={a ? bi(a.name) : k.agentId} size="sm" decorative />}
                    title={a ? bi(a.name) : k.agentId}
                    meta={[t(`Built by ${p ? p.name.en : ''}`, `بناه ${p ? p.name.ar : ''}`), <span key="s">{t('Rights removed ', 'سُحبت الصلاحية ')}<RelativeTime date={k.since} locale={lang} tone="inherit" /></span>]} />
                );
              })}
            </ul>
          </>
        ) : <p className="m-0 text-body-sm text-fg-secondary">{t('None.', 'لا شيء.')}</p>}
      </Section>
    </div>
  );
}
