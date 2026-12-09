import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { FlaskConical } from 'lucide-react';
import {
  Avatar, Button, CodeBlock, DataTable, Dialog, Field, IdText, InlineAlert, ListRow, Money, PageHeader, PersonPicker, RelativeTime, Select, Sheet, Stat,
  StatusText, type DataTableColumn, type DirectoryEntry,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { PEOPLE } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getDryRun, listAgents, listDryRuns, reassignPacket, remindReviewers, startDryRun } from './api';
import type { Packet } from './types';
import { AgentName, FdeShell, GrantNote, Section, pct, useAct, useAgentName } from './ui';

/** /fde/dry-runs: dry runs on real data with every effect off (F6). */
export function DryRunsPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const act = useAct();
  const an = useAgentName();
  const { org } = useSession();
  const q = useApi(['fde', 'dryruns', org.id], () => listDryRuns(org.id));
  const agents = useApi(['fde', 'agents', org.id], () => listAgents(org.id));
  const [start, setStart] = useState(false);
  const [agentId, setAgentId] = useState('a_invoice');
  const [hours, setHours] = useState('72');
  return (
    <FdeShell title={t('Dry runs', 'التشغيل التجريبي')}>
      <PageHeader description={<GrantNote />} factsEmptyText={t('Not set', 'غير محدد')} title={t('Dry runs', 'التشغيل التجريبي')} actions={<Button variant="primary" onClick={() => setStart(true)}>{t('Start dry run', 'بدء تشغيل تجريبي')}</Button>} />
      <div className="mt-s6">
        <Async q={q} what={{ en: 'dry runs', ar: 'عمليات التشغيل التجريبي' }} isEmpty={(d) => d.length === 0}
          empty={{ kind: 'first-use', icon: FlaskConical, title: t('No dry runs yet', 'لا تشغيل تجريبي بعد'), description: t('Run an agent on real data with every effect off.', 'شغّل وكيلًا على بيانات حقيقية مع إيقاف كل أثر.'), action: { label: t('Start dry run', 'بدء تشغيل تجريبي'), onSelect: () => setStart(true) } }}>
          {(list) => (
            <ul className="m-0 flex list-none flex-col p-0">
              {list.map((d) => {
                const open = d.packets.filter((p) => p.status === 'unreviewed').length;
                return (
                  <ListRow key={d.id} locale={lang} href={`/fde/dry-runs/${d.id}`} leading={<Avatar kind="agent" size="sm" name={an(d.agentId)} agentId={d.agentId} decorative />}
                    title={t(`${an(d.agentId)} ${d.agentVersion}`, `${an(d.agentId)} ${d.agentVersion}`)}
                    meta={[bi(d.source), t(`${d.packets.length} packets, ${open} unreviewed`, `${d.packets.length} حزم، ${open} غير مراجعة`)]}
                    trailing={d.status === 'running' ? <StatusText tone="neutral" pulse detail={<span>{t('ends', 'ينتهي')} <RelativeTime date={d.endsAt} locale={lang} tone="inherit" /></span>}>{t('Running', 'جارٍ')}</StatusText> : <StatusText tone="muted">{t('Finished', 'انتهى')}</StatusText>} />
                );
              })}
            </ul>
          )}
        </Async>
      </div>
      <Dialog open={start} onOpenChange={setStart} locale={lang} title={t('Start dry run', 'بدء تشغيل تجريبي')}
        description={t('The agent reads real data. Every step that would change a customer system is blocked and logged.', 'يقرأ الوكيل بيانات حقيقية، ويُحظر ويُسجَّل كل خطوة كانت ستغيّر نظامًا لدى العميل.')}
        confirmLabel={t('Start dry run', 'بدء تشغيل تجريبي')} pendingLabel={t('Starting', 'جارٍ البدء')}
        onConfirm={async () => { const r = await act(() => startDryRun(org.id, agentId, Number(hours)), t('Dry run started. Packets go to reviewers marked Test.', 'بدأ التشغيل التجريبي، وتذهب الحزم إلى المراجعين بعلامة اختبار.')); if (r) nav(`/fde/dry-runs/${r.id}`); }}>
        <div className="flex flex-col gap-s4">
          <Field label={t('Agent', 'الوكيل')} loading={agents.isLoading}>
            <Select value={agentId} onChange={(e) => setAgentId(e.target.value)} width="full">{(agents.data ?? []).map((a) => <option key={a.id} value={a.id}>{bi(a.name)} {a.version}</option>)}</Select>
          </Field>
          <Field label={t('Run for', 'المدة')}>
            <Select value={hours} onChange={(e) => setHours(e.target.value)}>{['24', '48', '72'].map((h) => <option key={h} value={h}>{t(`${h} hours`, `${h} ساعة`)}</option>)}</Select>
          </Field>
        </div>
      </Dialog>
    </FdeShell>
  );
}

/** /fde/dry-runs/:id: test packets for expert review, comparison with what people did, blocked steps with their inputs, unreviewed by whom (F6.1 to F6.4). */
export function DryRunPage() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const act = useAct();
  const an = useAgentName();
  const q = useApi(['fde', 'dryrun', id], () => getDryRun(id));
  const [open, setOpen] = useState<Packet | null>(null);
  const [reassign, setReassign] = useState<Packet | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const dir: DirectoryEntry[] = PEOPLE.filter((p) => p.status === 'active' && p.teamId === 't_fin').map((p) => ({ id: p.id, type: 'person', name: bi(p.name), email: p.email }));
  const title = q.data ? t(`${an(q.data.agentId)} dry run`, `التشغيل التجريبي لـ${an(q.data.agentId)}`) : t('Dry run', 'التشغيل التجريبي');

  return (
    <FdeShell title={title} breadcrumbs={[{ label: t('Dry runs', 'التشغيل التجريبي'), href: '/fde/dry-runs' }, { label: title }]}>
      <Async q={q} what={{ en: 'this dry run', ar: 'هذا التشغيل التجريبي' }}>
        {(d) => {
          const unrev = d.packets.filter((p) => p.status === 'unreviewed');
          const reviewers = [...new Set(unrev.map((p) => bi(p.reviewer)))];
          const reviewed = d.packets.filter((p) => p.status !== 'unreviewed');
          const correct = d.packets.filter((p) => p.status === 'correct').length;
          const agree = d.packets.filter((p) => p.match).length;
          const status = (p: Packet) => ({
            unreviewed: <StatusText tone="warning" detail={p.remindedAt ? <span>{t('reminded', 'ذُكّر')} <RelativeTime date={p.remindedAt} locale={lang} tone="inherit" /></span> : <RelativeTime date={p.sentAt} locale={lang} tone="inherit" />}>{t('Unreviewed', 'غير مراجعة')}</StatusText>,
            correct: <StatusText tone="success">{t('Correct', 'صحيحة')}</StatusText>,
            wrong: <StatusText tone="danger">{t('Wrong', 'خاطئة')}</StatusText>,
          }[p.status]);
          const cols: DataTableColumn<Packet>[] = [
            { id: 'title', header: t('Test packet', 'حزمة الاختبار'), width: 280, list: 'title', cell: (p) => <span className="flex min-w-0 flex-col"><span className="truncate">{bi(p.title)}</span><span className="text-caption text-fg-tertiary">{t('Test, cannot be acted on', 'اختبار، لا يمكن التصرف بها')}</span></span> },
            { id: 'reviewer', header: t('Reviewer', 'المراجع'), width: 170, list: 'meta', sortValue: (p) => bi(p.reviewer), cell: (p) => bi(p.reviewer) },
            { id: 'status', header: t('Review', 'المراجعة'), width: 200, list: 'trailing', sortValue: (p) => ['unreviewed', 'wrong', 'correct'].indexOf(p.status), cell: status },
            { id: 'people', header: t('People did', 'ما فعله الناس'), width: 240, list: 'meta', cell: (p) => <span className="flex flex-col"><span>{bi(p.peopleDid)}</span>{p.match ? <StatusText tone="success" dot={false}>{t('Same as agent', 'مثل الوكيل')}</StatusText> : <StatusText tone="warning" dot={false}>{t('Different from agent', 'يختلف عن الوكيل')}</StatusText>}</span> },
            { id: 'amount', header: t('Amount', 'المبلغ'), width: 140, align: 'end', list: 'none', priority: 'low', sortValue: (p) => p.amount ?? 0, cell: (p) => <Money amount={p.amount} locale={lang} /> },
          ];
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader description={<GrantNote />} factsEmptyText={t('Not set', 'غير محدد')} title={<AgentName id={d.agentId} size="md" name={t(`${an(d.agentId)} ${d.agentVersion}, dry run`, `${an(d.agentId)} ${d.agentVersion}، تشغيل تجريبي`)} />}
                facts={[
                  { label: t('Effects', 'الأثر'), value: <StatusText tone="neutral">{t('Off', 'متوقف')}</StatusText> },
                  { label: t('Data', 'البيانات'), value: bi(d.source) },
                  { label: t('Ends', 'ينتهي'), value: <RelativeTime date={d.endsAt} locale={lang} tone="inherit" mode="absolute" /> },
                  { label: t('Cost so far', 'التكلفة حتى الآن'), value: <Money amount={d.cost} locale={lang} /> },
                ]}
                actions={unrev.length ? <Button variant="primary" onClick={() => act(() => remindReviewers(d.id, unrev.map((p) => p.id)), t(`Reminded ${reviewers.length} reviewers.`, `ذُكّر ${reviewers.length} من المراجعين.`))}>{t(`Remind ${reviewers.length} reviewers`, `تذكير ${reviewers.length} من المراجعين`)}</Button> : undefined} />

              <Section first id="compare" title={t('Compared with what people did', 'مقارنة بما فعله الناس')}>
                <div className="grid grid-cols-1 gap-s5 min-[720px]:grid-cols-3">
                  <Stat label={t('Agent matched people', 'تطابق الوكيل مع الناس')} value={(agree / d.packets.length) * 100} format="percent" locale={lang} note={t(`${agree} of ${d.packets.length} packets`, `${agree} من ${d.packets.length} حزم`)} />
                  <Stat label={t('Experts marked correct', 'صحيحة بحكم الخبراء')} value={reviewed.length ? (correct / reviewed.length) * 100 : null} format="percent" locale={lang} note={t(`${reviewed.length} reviewed so far`, `رُوجع ${reviewed.length} حتى الآن`)} />
                  <Stat label={t('Steps blocked', 'خطوات محظورة')} value={d.blocked.length} locale={lang} />
                </div>
                <p className="m-0 text-caption text-fg-tertiary">{t(`Match ${pct((agree / d.packets.length) * 100)} counts packets where the agent proposed what people actually did.`, `يحتسب التطابق ${pct((agree / d.packets.length) * 100)} الحزم التي اقترح فيها الوكيل ما فعله الناس فعلًا.`)}</p>
              </Section>

              <Section id="packets" title={t('Test packets', 'حزم الاختبار')} count={d.packets.length}>
                {unrev.length > 0 && <InlineAlert tone="warning" locale={lang} message={t(`${unrev.length} unreviewed: ${reviewers.join(', ')}.`, `${unrev.length} غير مراجعة: ${reviewers.join('، ')}.`)} />}
                <DataTable label={t('Test packets', 'حزم الاختبار')} locale={lang} columns={cols} rows={d.packets} getRowId={(p) => p.id} rowLabel={(p) => bi(p.title)} paging="none"
                  selectable isRowSelectable={(p) => p.status === 'unreviewed'} selected={sel} onSelectedChange={setSel}
                  bulkActions={[{ id: 'remind', label: t(`Remind about ${sel.length}`, `تذكير بشأن ${sel.length}`), run: () => act(() => remindReviewers(d.id, sel), t('Reviewers reminded.', 'ذُكّر المراجعون.')).then(() => setSel([])) }]}
                  rowActions={(p) => [
                    { label: t('Open packet', 'فتح الحزمة'), onSelect: () => setOpen(p) },
                    ...(p.status === 'unreviewed' ? [
                      { label: t('Remind reviewer', 'تذكير المراجع'), onSelect: () => act(() => remindReviewers(d.id, [p.id]), t(`${bi(p.reviewer)} reminded.`, `ذُكّر ${bi(p.reviewer)}.`)) },
                      { label: t('Reassign', 'إسناد لغيره'), onSelect: () => { setReassign(p); setTo(null); } },
                    ] : []),
                  ]} />
              </Section>

              <Section id="blocked" title={t('Steps blocked', 'الخطوات المحظورة')} count={d.blocked.length}>
                <ul className="m-0 flex list-none flex-col gap-s5 p-0">
                  {d.blocked.map((b) => (
                    <li key={b.id} className="flex flex-col gap-s3">
                      <div className="flex flex-wrap items-baseline justify-between gap-s3">
                        <span className="flex flex-wrap items-baseline gap-s3"><span className="text-body">{bi(b.action)}</span><IdText value={b.tool} copyable={false} locale={lang} /></span>
                        <span className="flex items-center gap-s3"><StatusText tone="neutral">{t('Blocked, not sent', 'حُظر ولم يُرسل')}</StatusText><RelativeTime date={b.at} locale={lang} /></span>
                      </div>
                      <CodeBlock language="json" title={t('Would have sent', 'كان سيرسل')} code={JSON.stringify(b.inputs, null, 2)} maxLines={8} locale={lang} />
                    </li>
                  ))}
                </ul>
              </Section>

              <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)} locale={lang} title={open ? bi(open.title) : ''} status={open ? <StatusText tone="warning">{t('Test packet', 'حزمة اختبار')}</StatusText> : undefined}
                meta={open ? <span className="inline-flex items-center gap-s2"><Avatar kind="agent" size="sm" name={an(d.agentId)} agentId={d.agentId} decorative />{t(`Prepared by ${an(d.agentId)}`, `أعدّها ${an(d.agentId)}`)}</span> : undefined}>
                {open && (
                  <div className="flex flex-col gap-s5">
                    <InlineAlert tone="neutral" locale={lang} message={t('A dry run packet. It cannot be approved or applied.', 'حزمة تشغيل تجريبي، لا يمكن اعتمادها أو تطبيقها.')} />
                    <dl className="m-0 flex flex-col gap-s4">
                      <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Agent proposed', 'اقترح الوكيل')}</dt><dd className="m-0">{bi(open.proposal)}</dd></div>
                      <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('People did', 'ما فعله الناس')}</dt><dd className="m-0">{bi(open.peopleDid)}</dd></div>
                      <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Confidence', 'الثقة')}</dt><dd className="m-0 tabular-nums">{pct(open.confidence * 100)}</dd></div>
                      <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Amount', 'المبلغ')}</dt><dd className="m-0"><Money amount={open.amount} locale={lang} /></dd></div>
                      <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Undo', 'التراجع')}</dt><dd className="m-0">{t('Nothing to undo. No system was changed.', 'لا شيء للتراجع عنه، لم يتغير أي نظام.')}</dd></div>
                      <div className="flex flex-col gap-s1"><dt className="text-label text-fg-secondary">{t('Reviewer', 'المراجع')}</dt><dd className="m-0">{bi(open.reviewer)}</dd></div>
                    </dl>
                    <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Blocked steps for this packet', 'الخطوات المحظورة لهذه الحزمة')}>
                      {d.blocked.filter((b) => b.packetId === open.id).map((b) => <ListRow key={b.id} locale={lang} title={bi(b.action)} meta={[b.tool]} trailing={<StatusText tone="neutral">{t('Blocked', 'محظور')}</StatusText>} />)}
                    </ul>
                  </div>
                )}
              </Sheet>

              <Dialog open={!!reassign} onOpenChange={(o) => !o && setReassign(null)} locale={lang} title={t('Reassign packet', 'إسناد الحزمة لغيره')}
                description={reassign ? t(`From ${bi(reassign.reviewer)}. The new reviewer gets it marked Test.`, `من ${bi(reassign.reviewer)}. يتلقاها المراجع الجديد بعلامة اختبار.`) : undefined}
                confirmLabel={t('Reassign', 'إسناد')} confirmDisabled={!to}
                onConfirm={() => { const p = PEOPLE.find((x) => x.id === to)!; return act(() => reassignPacket(d.id, reassign!.id, p.name), t(`Sent to ${bi(p.name)}.`, `أُرسلت إلى ${bi(p.name)}.`)); }}>
                <PersonPicker label={t('Reviewer', 'المراجع')} entries={dir} value={to} onValueChange={(v) => setTo(v as string | null)} locale={lang} />
              </Dialog>
            </div>
          );
        }}
      </Async>
    </FdeShell>
  );
}
