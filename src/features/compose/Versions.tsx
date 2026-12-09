import { useState } from 'react';
import { Button, DataTable, InlineAlert, ListRow, Money, RelativeTime, Select, Stat, StatusText, TextButton, type DataTableColumn } from '@auton/ui';
import { useBi, useLang, useT } from '../../lib/i18n';
import { acceptUpdate, pinRelease, runEvals, simulate, testUpdate, type SimOutcome } from './api';
import type { EvalCase, PinnedRelease } from './types';
import type { TabProps } from './Composite';
import { AgentName, Facts, Section, useAct, useNames, useWords } from './ui';

/** Releases a pinned agent could use: the pinned one, the latest, and the one before (fixtures). */
const choices = (p: PinnedRelease) => [...new Set([p.latest, p.release, ...(p.release.includes('.') && !p.release.startsWith('20') ? [`${p.release.split('.')[0]}.${Math.max(0, Number(p.release.split('.')[1]) - 1)}`] : [])])];

export function VersionsTab({ wf, all, canEdit }: TabProps) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const w = useWords();
  const act = useAct();
  const [tested, setTested] = useState<Record<string, { passed: number; total: number } | 'running'>>({});
  const [sources, setSources] = useState<Record<string, 'recorded' | 'stub'>>({});
  const [sim, setSim] = useState<SimOutcome | 'running' | null>(null);
  const [evalRunning, setEvalRunning] = useState(false);
  const updates = wf.pinned.filter((p) => p.latest !== p.release && !p.withdrawn);
  const blocked = wf.pinned.filter((p) => p.withdrawn || p.notCallable);
  const linked = wf.pinned.map((p) => p.agentId);
  const passBefore = wf.evals.cases.filter((c) => c.before === 'pass').length;
  const passAfter = wf.evals.cases.filter((c) => c.after === 'pass').length;
  const ran = wf.evals.cases.some((c) => c.after);

  const pinCols: DataTableColumn<PinnedRelease>[] = [
    { id: 'agent', header: t('Linked agent', 'الوكيل المرتبط'), cell: (p) => <AgentName id={p.agentId} />, list: 'title', width: 240 },
    { id: 'pinned', header: t('Pinned', 'المثبّت'), cell: (p) => canEdit
      ? <Select aria-label={t(`Pinned release of ${n.agent(p.agentId)}`, `الإصدار المثبّت لـ ${n.agent(p.agentId)}`)} value={p.release} onChange={(e) => act(() => pinRelease(wf.id, p.agentId, e.target.value), t('Pinned.', 'ثُبّت.'))}>
          {choices(p).map((v) => <option key={v} value={v}>{v}</option>)}</Select>
      : <span className="tabular-nums">{p.release}</span>, list: 'meta' },
    { id: 'latest', header: t('Latest', 'الأحدث'), cell: (p) => <span className="tabular-nums">{p.latest}</span>, list: 'none' },
    { id: 'state', header: t('Status', 'الحالة'), list: 'trailing', cell: (p) => p.withdrawn ? <StatusText tone="danger">{t(`${p.release} withdrawn. Runs blocked.`, `سُحب ${p.release}، والتشغيلات متوقفة.`)}</StatusText>
      : p.notCallable ? <StatusText tone="danger">{t('No longer accepts calls', 'لم يعد يقبل الطلبات')}</StatusText>
        : p.latest !== p.release ? <StatusText tone="warning">{t(`${p.latest} available`, `${p.latest} متاح`)}</StatusText>
          : <StatusText tone="success">{t('Current', 'محدّث')}</StatusText> },
  ];
  const evalCols: DataTableColumn<EvalCase>[] = [
    { id: 'name', header: t('Case', 'الحالة'), cell: (c) => bi(c.name), list: 'title', width: 320 },
    { id: 'before', header: wf.version ?? t('Previous', 'السابق'), cell: (c) => c.before === 'pass' ? <StatusText tone="success">{t('Pass', 'نجح')}</StatusText> : <StatusText tone="danger">{t('Fail', 'أخفق')}</StatusText>, list: 'meta' },
    { id: 'after', header: t(`Draft ${wf.draft}`, `المسودة ${wf.draft}`), cell: (c) => !c.after ? <StatusText tone="muted">{t('Not run', 'لم يُشغّل')}</StatusText> : c.after === 'pass' ? <StatusText tone="success">{t('Pass', 'نجح')}</StatusText> : <StatusText tone="danger">{t('Fail', 'أخفق')}</StatusText>, list: 'trailing' },
    { id: 'change', header: t('Change', 'التغيير'), cell: (c) => c.after && c.after !== c.before ? <span className="text-body-sm">{c.after === 'pass' ? t('Fixed', 'أُصلح') : t('Broke', 'تعطّل')}{c.note ? ` · ${bi(c.note)}` : ''}</span> : <span className="text-fg-tertiary">{t('Same', 'دون تغيير')}</span>, list: 'none' },
  ];

  return (
    <div className="flex flex-col gap-s6">
      {blocked.length > 0 && <InlineAlert tone="danger" locale={lang} message={t(`${blocked.map((p) => `${n.agent(p.agentId)} ${p.release}`).join(', ')} can no longer be used. Runs are blocked and this composite cannot be released until you pin another release.`, `لم يعد ممكنًا استخدام ${blocked.map((p) => `${n.agent(p.agentId)} ${p.release}`).join('، ')}، فالتشغيلات متوقفة ولا يمكن إصدار هذا الوكيل المركب حتى تثبّت إصدارًا آخر.`)} />}

      <Section first title={t('Release bundle', 'حزمة الإصدار')} id="bundle">
        <Facts rows={[
          [t('Draft', 'المسودة'), wf.draft],
          [t('Flow', 'التدفق'), t(`${wf.steps.length} steps, ${wf.graph.length} paths`, `${wf.steps.length} خطوة، و${wf.graph.length} مسارًا`)],
          [t('Contracts', 'العقود'), t(`${wf.links.length} links`, `${wf.links.length} روابط`)],
          [t('Limits', 'الحدود'), t(`Depth ${wf.limits.depth}, ${wf.limits.branches} branches, ${wf.limits.rounds} loop rounds, ${wf.limits.minutes} min`, `عمق ${wf.limits.depth}، و${wf.limits.branches} فروع، و${wf.limits.rounds} جولات، و${wf.limits.minutes} دقيقة`)],
          [t('Run budget', 'ميزانية التشغيل'), <Money key="m" amount={wf.runBudget} locale={lang} />],
        ]} />
        <DataTable label={t('Pinned releases', 'الإصدارات المثبتة')} locale={lang} columns={pinCols} rows={wf.pinned} getRowId={(p) => p.agentId} rowLabel={(p) => n.agent(p.agentId)} paging="none" density="compact" />
      </Section>

      {updates.length > 0 && (
        <Section title={t('Linked agent updates', 'تحديثات الوكلاء المرتبطين')} id="updates" count={updates.length}>
          <ul className="m-0 flex list-none flex-col p-0">
            {updates.map((p) => {
              const others = all.filter((x) => x.id !== wf.id && x.pinned.some((q) => q.agentId === p.agentId));
              const r = tested[p.agentId];
              return (
                <ListRow key={p.agentId} locale={lang} title={t(`${n.agent(p.agentId)} ${p.latest}`, `${n.agent(p.agentId)} ${p.latest}`)}
                  meta={[p.outputChanged ? t('Changes its output format', 'يغيّر صيغة مخرجاته') : t('Same inputs and output', 'المدخلات والمخرجات نفسها'),
                    others.length ? t(`Also affects ${others.map((o) => bi(o.name)).join(', ')}`, `يؤثر أيضًا في ${others.map((o) => bi(o.name)).join('، ')}`) : t('Affects only this composite', 'يؤثر في هذا الوكيل المركب فقط'),
                    ...(r && r !== 'running' ? [t(`Tests: ${r.passed} of ${r.total} passed`, `الاختبارات: نجح ${r.passed} من ${r.total}`)] : [])]}
                  trailing={canEdit ? (r && r !== 'running'
                    ? <TextButton onClick={() => act(() => acceptUpdate(wf.id, p.agentId), t(`Now on ${n.agent(p.agentId)} ${p.latest}. Contract marked current.`, `صار على ${n.agent(p.agentId)} ${p.latest}، والعقد محدّث.`))}>{t('Accept update', 'قبول التحديث')}</TextButton>
                    : <TextButton loading={r === 'running'} onClick={async () => { setTested({ ...tested, [p.agentId]: 'running' }); const res = await testUpdate(wf.id, p.agentId); setTested((x) => ({ ...x, [p.agentId]: res })); }}>
                        {r === 'running' ? t('Testing', 'جارٍ الاختبار') : t(`Run tests on ${p.latest}`, `تشغيل الاختبارات على ${p.latest}`)}</TextButton>) : undefined} />
              );
            })}
          </ul>
        </Section>
      )}

      <Section title={t('Simulate', 'المحاكاة')} id="simulate"
        actions={canEdit ? <Button variant="secondary" size="sm" loading={sim === 'running'} onClick={async () => { setSim('running'); setSim(await simulate(wf.id, sources)); }}>{t('Simulate', 'محاكاة')}</Button> : undefined}>
        <p className="m-0 text-body-sm text-fg-secondary">{t('No real effects. Linked and external agents answer from recorded or stubbed outputs.', 'بلا آثار فعلية، وتجيب الوكلاء المرتبطة والخارجية من مخرجات مسجلة أو بديلة.')}</p>
        <ul className="m-0 flex list-none flex-col p-0">
          {linked.map((id) => {
            const p = wf.pinned.find((x) => x.agentId === id)!;
            const v = sources[id] ?? 'recorded';
            const stale = v === 'recorded' && p.latest !== p.release;
            return (
              <ListRow key={id} locale={lang} title={<AgentName id={id} />}
                meta={[stale ? <StatusText key="s" tone="warning">{t(`Recorded with ${p.release}. ${p.latest} is out, so it is out of date.`, `مسجلة مع ${p.release}، وصدر ${p.latest} فلم تعد محدّثة.`)}</StatusText> : v === 'recorded' ? t('Recorded from run r_88213', 'مسجلة من التشغيل r_88213') : t('Stubbed output from the contract', 'مخرج بديل من العقد')]}
                trailing={<Select aria-label={t(`Output source for ${n.agent(id)}`, `مصدر مخرجات ${n.agent(id)}`)} value={v} disabled={!canEdit} onChange={(e) => setSources({ ...sources, [id]: e.target.value as 'recorded' | 'stub' })}>
                  <option value="recorded">{t('Recorded', 'مسجلة')}</option><option value="stub">{t('Stub', 'بديلة')}</option></Select>} />
            );
          })}
        </ul>
        {sim && sim !== 'running' && (
          <div className="flex flex-col gap-s3" aria-live="polite">
            <StatusText tone={sim.steps.every((s) => s.ok) ? 'success' : 'danger'} emphasis>
              {sim.steps.every((s) => s.ok) ? t(`Simulation passed: ${sim.steps.length} steps, no real effects`, `نجحت المحاكاة: ${sim.steps.length} خطوة دون آثار فعلية`) : t('Simulation stopped: a loop has no maximum rounds', 'توقفت المحاكاة: تكرار بلا حد أقصى للجولات')}
            </StatusText>
            <ol className="m-0 flex list-none flex-col p-0">
              {sim.steps.map((s, i) => <ListRow key={s.id} locale={lang} title={`${i + 1}. ${bi(s.name)}`}
                meta={[s.source === 'recorded' ? t('Recorded output', 'مخرج مسجل') : s.source === 'stub' ? t('Stubbed output', 'مخرج بديل') : t('Simulated', 'محاكى'), ...(s.note ? [bi(s.note)] : [])]}
                trailing={s.ok ? <StatusText tone="success">{t('Passed', 'نجح')}</StatusText> : <StatusText tone="danger">{t('Stopped', 'توقف')}</StatusText>} />)}
            </ol>
          </div>
        )}
      </Section>

      <Section title={t('Eval set', 'مجموعة التقييم')} id="evals"
        actions={canEdit ? <Button variant="secondary" size="sm" loading={evalRunning} onClick={async () => { setEvalRunning(true); try { await act(() => runEvals(wf.id), t('Eval set finished.', 'اكتمل التقييم.')); } finally { setEvalRunning(false); } }}>{t('Run eval set', 'تشغيل التقييم')}</Button> : undefined}>
        {wf.evals.cases.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('No eval cases yet. Add cases from real runs in the builder.', 'لا حالات تقييم بعد. أضف حالات من تشغيلات حقيقية في أداة البناء.')}</p> : <>
          <div className="flex flex-wrap gap-s7">
            <Stat label={t(`Version ${wf.version ?? 'previous'}`, `الإصدار ${wf.version ?? 'السابق'}`)} value={passBefore} unit={t(`of ${wf.evals.cases.length} passed`, `من ${wf.evals.cases.length} نجحت`)} locale={lang} />
            <Stat label={t(`Draft ${wf.draft}`, `المسودة ${wf.draft}`)} value={ran ? passAfter : null} unit={t(`of ${wf.evals.cases.length} passed`, `من ${wf.evals.cases.length} نجحت`)} locale={lang}
              updatedAt={wf.evals.lastRunAt ?? undefined} emptyText={ran ? undefined : t('Not run on this draft yet', 'لم يُشغّل على هذه المسودة بعد')} />
          </div>
          <p className="m-0 text-caption text-fg-tertiary">{bi(wf.evals.set)}{wf.evals.lastRunAt && <> · <RelativeTime date={wf.evals.lastRunAt} locale={lang} tone="inherit" /></>}</p>
          <DataTable label={t('Eval cases', 'حالات التقييم')} locale={lang} columns={evalCols} rows={wf.evals.cases} getRowId={(c) => c.id} rowLabel={(c) => bi(c.name)} paging="none" density="compact" />
        </>}
      </Section>

      <Section title={t('Releases', 'الإصدارات')} id="releases" count={wf.releases.length}>
        {wf.releases.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('Not released yet.', 'لم يصدر بعد.')}</p> : (
          <ul className="m-0 flex list-none flex-col p-0">
            {wf.releases.map((r) => <ListRow key={r.version} locale={lang} title={`${r.version} · ${bi(r.note)}`} meta={[n.person(r.by), w.reach[r.reach], <RelativeTime key="t" date={r.at} locale={lang} tone="inherit" />]}
              trailing={r.current ? <StatusText tone="success">{t('Live', 'منشور')}</StatusText> : undefined} />)}
          </ul>
        )}
      </Section>
    </div>
  );
}

