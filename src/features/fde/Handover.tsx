import { useState } from 'react';
import {
  Button, Checkbox, DataTable, Dialog, InlineAlert, Link, ListRow, PageHeader, PersonPicker, ProgressBar, RelativeTime, StatusText, TextButton,
  type DataTableColumn, type DirectoryEntry,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { PEOPLE } from '../../api/fixtures/people';
import { TEAMS } from '../../api/fixtures/org';
import { agent as sharedAgent } from '../../api/fixtures/agents';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { advanceLevel, getHandover, settleItem, shareRunbook, toggleItem, transferOwner } from './api';
import type { OpenItem, Transfer } from './types';
import { AgentName, FdeShell, GrantNote, Section, Who, useAct, useAgentName, usePersonName, useWords } from './ui';

/** /fde/handover: ladder L0 to L4 with checklists, owner transfer to named staff, runbook, and everything still with the FDE (F8.1 to F8.4). */
export function HandoverPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const act = useAct();
  const w = useWords();
  const an = useAgentName();
  const pn = usePersonName();
  const { org } = useSession();
  const q = useApi(['fde', 'handover', org.id], () => getHandover(org.id));
  const [pick, setPick] = useState<{ kind: 'agent'; agentId: string } | { kind: 'item'; item: OpenItem } | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [shareAsk, setShareAsk] = useState(false);
  const dir: DirectoryEntry[] = PEOPLE.filter((p) => p.status === 'active' && !p.roles.includes('fde')).map((p) => ({ id: p.id, type: 'person', name: bi(p.name), email: p.email, team: bi(TEAMS.find((x) => x.id === p.teamId)?.name ?? { en: '', ar: '' }) }));
  const kind = { draft: t('Draft', 'مسودة'), change: t('Change request', 'طلب تغيير'), scope: t('Scope request', 'طلب نطاق'), schedule: t('Schedule', 'جدول'), agent: t('Agent you own', 'وكيل تملكه') };

  return (
    <FdeShell title={t('Handover', 'التسليم')}>
      <Async q={q} what={{ en: 'the handover', ar: 'التسليم' }}>
        {(d) => {
          const cur = d.ladder.find((l) => l.level === d.engagement.level)!;
          const done = cur.items.filter((i) => i.done).length;
          const complete = done === cur.items.length;
          const owned = d.agents.filter((a) => a.ownerId === 'p_fde_ali');
          const open = d.openItems.filter((o) => o.status === 'open');
          const rows: (Transfer & { owner?: string })[] = d.transfers.map((x) => ({ ...x, owner: (d.agents.find((a) => a.id === x.agentId)?.ownerId) ?? sharedAgent(x.agentId)?.ownerId }));
          const tcols: DataTableColumn<Transfer & { owner?: string }>[] = [
            { id: 'agent', header: t('Agent', 'الوكيل'), width: 220, list: 'title', cell: (x) => <AgentName id={x.agentId} /> },
            { id: 'owner', header: t('Owner now', 'المالك الآن'), width: 180, list: 'meta', cell: (x) => (x.status === 'accepted' ? <Who id={x.to} /> : <Who id={x.owner} />) },
            { id: 'to', header: t('Handing to', 'التسليم إلى'), width: 180, list: 'meta', cell: (x) => (x.to && x.status !== 'accepted' ? <Who id={x.to} /> : <span className="text-fg-tertiary">{x.status === 'accepted' ? t('Done', 'تم') : t('Not chosen', 'لم يُختر')}</span>) },
            { id: 'status', header: t('Status', 'الحالة'), width: 280, list: 'trailing', sortValue: (x) => ['declined', 'not_started', 'pending', 'accepted'].indexOf(x.status),
              cell: (x) => ({
                not_started: <StatusText tone="warning">{t('Not started', 'لم يبدأ')}</StatusText>,
                pending: <StatusText tone="neutral" detail={<RelativeTime date={x.at} locale={lang} tone="inherit" />}>{t(`Waiting for ${pn(x.to)} to accept`, `بانتظار قبول ${pn(x.to)}`)}</StatusText>,
                accepted: <StatusText tone="success">{t('Accepted', 'قُبل')}</StatusText>,
                declined: <StatusText tone="danger" detail={x.reason ? bi(x.reason) : undefined}>{t(`Declined by ${pn(x.to)}`, `رفضه ${pn(x.to)}`)}</StatusText>,
              }[x.status]) },
          ];
          const ocols: DataTableColumn<OpenItem>[] = [
            { id: 'title', header: t('Item', 'العنصر'), width: 300, list: 'title', cell: (o) => bi(o.title) },
            { id: 'kind', header: t('Kind', 'النوع'), width: 150, list: 'meta', sortValue: (o) => o.kind, cell: (o) => kind[o.kind] },
            { id: 'status', header: t('Status', 'الحالة'), width: 200, list: 'trailing', sortValue: (o) => o.status,
              cell: (o) => (o.status === 'open' ? <StatusText tone="warning">{t('With you', 'لديك')}</StatusText> : o.status === 'handed' ? <StatusText tone="success" detail={pn(o.to)}>{t('Handed over', 'سُلّم')}</StatusText> : <StatusText tone="muted">{t('Closed', 'أُغلق')}</StatusText>) },
            { id: 'at', header: t('Since', 'منذ'), width: 120, list: 'none', sortValue: (o) => o.at, cell: (o) => <RelativeTime date={o.at} locale={lang} tone="inherit" /> },
          ];
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader factsEmptyText={t('Not set', 'غير محدد')} title={t('Handover', 'التسليم')}
                facts={[
                  { label: t('Level', 'المستوى'), value: `${w.level(cur.level)} · ${bi(cur.name)}` },
                  { label: t('Checklist', 'القائمة'), value: t(`${done} of ${cur.items.length} done`, `أُنجز ${done} من ${cur.items.length}`), numeric: true },
                  { label: t('Agents you own', 'وكلاء تملكهم'), value: owned.length, numeric: true },
                  { label: t('Items with you', 'عناصر لديك'), value: open.length, numeric: true },
                  { label: t('Access ends', 'ينتهي الوصول'), value: <RelativeTime date={d.grant?.endsAt} locale={lang} tone="inherit" mode="absolute" /> },
                ]}
                actions={<span className="flex flex-wrap items-center gap-s3">{!complete && <span id="advance-why" className="text-caption text-fg-tertiary">{t('Finish the checklist first', 'أكمل القائمة أولًا')}</span>}<Button variant="primary" disabled={!complete} aria-describedby={complete ? undefined : 'advance-why'} onClick={() => act(() => advanceLevel(org.id), t(`${w.level(cur.level + 1)} reached.`, `بُلغ ${w.level(cur.level + 1)}.`))}>{t(`Move to ${w.level(cur.level + 1)}`, `الانتقال إلى ${w.level(cur.level + 1)}`)}</Button></span>} />
              <GrantNote />
              {(owned.length > 0 || open.length > 0) && (
                <InlineAlert tone="warning" locale={lang} action={{ label: t('Review', 'مراجعة'), href: '#open' }}
                  message={t(`Before access ends: ${owned.length === 1 ? '1 agent' : `${owned.length} agents`} still owned by you and ${open.length} items with you.`, `قبل انتهاء الوصول: ما زلت تملك ${owned.length === 1 ? 'وكيلًا واحدًا' : `${owned.length} وكلاء`} ولديك ${open.length} عناصر.`)} />
              )}

              <Section first id="ladder" title={t('Handover ladder', 'سُلّم التسليم')}>
                <ol className="m-0 flex list-none flex-col p-0">
                  {d.ladder.map((l) => {
                    const isCur = l.level === cur.level;
                    const reached = l.level < cur.level;
                    const n = l.items.filter((i) => i.done).length;
                    return (
                      <li key={l.level} className="flex flex-col gap-s3 border-b border-default py-s4 last:border-b-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-s3">
                          <span className={isCur ? 'text-body font-medium text-fg-primary' : 'text-body text-fg-secondary'}>{w.level(l.level)} · {bi(l.name)}</span>
                          {reached ? <StatusText tone="success">{t('Reached', 'تحقق')}</StatusText> : isCur ? <StatusText tone="neutral">{t('Current', 'الحالي')}</StatusText> : <StatusText tone="muted">{t(`${l.items.length} checks`, `${l.items.length} فحوص`)}</StatusText>}
                        </div>
                        {isCur && (
                          <>
                            <p id={`gate-${l.level}`} className="m-0 text-body-sm text-fg-secondary">{bi(l.gate)}</p>
                            <ProgressBar value={n} max={l.items.length} label={t('Checklist', 'القائمة')} showCount locale={lang} className="max-w-[30rem]" />
                            <div className="flex flex-col gap-s3" aria-describedby={`gate-${l.level}`}>
                              {l.items.map((i) => (
                                <Checkbox key={i.id} checked={i.done} label={bi(i.label)} hint={i.done && i.by ? t(`Done by ${bi(i.by)}`, `أنجزه ${bi(i.by)}`) : undefined}
                                  onCheckedChange={(v) => act(() => toggleItem(l.level, i.id, v === true), v === true ? t('Marked done.', 'عُلّم منجزًا.') : t('Marked not done.', 'عُلّم غير منجز.'))} />
                              ))}
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </Section>

              <Section id="owners" title={t('Agent owners', 'مالكو الوكلاء')} count={rows.length}>
                <DataTable label={t('Agent owners', 'مالكو الوكلاء')} locale={lang} columns={tcols} rows={rows} getRowId={(x) => x.agentId} rowLabel={(x) => an(x.agentId)} paging="none"
                  rowActions={(x) => (x.status === 'accepted' ? undefined : [{ label: x.status === 'declined' ? t('Pick another person', 'اختيار شخص آخر') : x.status === 'pending' ? t('Change person', 'تغيير الشخص') : t('Transfer owner', 'نقل الملكية'), onSelect: () => { setPick({ kind: 'agent', agentId: x.agentId }); setTo(null); } }])} />
              </Section>

              <Section id="runbook" title={t('Runbook', 'دليل التشغيل')} actions={<TextButton onClick={() => setShareAsk(true)}>{d.runbook.sharedWith ? t('Share again', 'المشاركة مجددًا') : t('Share with customer admin', 'المشاركة مع مسؤول العميل')}</TextButton>}>
                <ProgressBar value={d.runbook.sections.filter((s) => s.done).length} max={d.runbook.sections.length} label={t('Sections written', 'الأقسام المكتوبة')} showCount locale={lang} className="max-w-[30rem]" />
                <ul className="m-0 flex list-none flex-col p-0">
                  {d.runbook.sections.map((s) => <ListRow key={s.id} locale={lang} title={bi(s.title)} trailing={s.done ? <StatusText tone="success">{t('Written', 'مكتوب')}</StatusText> : <StatusText tone="warning">{t('To write', 'للكتابة')}</StatusText>} />)}
                </ul>
                <p className="m-0 text-caption text-fg-tertiary">{d.runbook.sharedWith ? <>{t(`Shared with ${bi(d.runbook.sharedWith)}`, `شُورك مع ${bi(d.runbook.sharedWith)}`)} <RelativeTime date={d.runbook.sharedAt} locale={lang} tone="inherit" /></> : <>{t('Not shared yet. Updated', 'لم يُشارك بعد. آخر تحديث')} <RelativeTime date={d.runbook.updatedAt} locale={lang} tone="inherit" /></>}</p>
              </Section>

              <Section id="open" title={t('Still with you', 'ما زال لديك')} count={open.length}>
                <DataTable label={t('Items still with you', 'عناصر ما زالت لديك')} locale={lang} columns={ocols} rows={d.openItems} getRowId={(o) => o.id} rowLabel={(o) => bi(o.title)} paging="none"
                  rowActions={(o) => (o.status !== 'open' ? undefined : [
                    { label: t('Hand over', 'تسليم'), onSelect: () => { setPick({ kind: 'item', item: o }); setTo(null); } },
                    ...(o.kind !== 'agent' ? [{ label: o.kind === 'change' || o.kind === 'scope' ? t('Withdraw', 'سحب') : t('Close', 'إغلاق'), onSelect: () => act(() => settleItem(o.id, { close: true }), t('Closed. Kept in the ledger.', 'أُغلق وبقي في السجل.')) }] : []),
                  ])} />
              </Section>

              <Section id="keep" title={t('What you keep after access ends', 'ما يبقى لك بعد انتهاء الوصول')}>
                <ul className="m-0 flex list-none flex-col p-0">
                  <ListRow locale={lang} title={t('Ledger entries for your own actions, read only', 'قيود السجل لإجراءاتك، للقراءة فقط')} meta={[<Link key="l" tone="meta" href={`/audit?actor=p_fde_ali&org=${org.id}`}>{t(`${d.grant?.actions ?? 0} entries`, `${d.grant?.actions ?? 0} قيدًا`)}</Link>]} />
                  <ListRow locale={lang} title={t('Blueprints you publish, with customer data removed', 'المخططات الجاهزة التي تنشرها بعد إزالة بيانات العميل')} meta={[<Link key="r" tone="meta" href="/fde/library">{t('Library', 'المكتبة')}</Link>]} />
                  <ListRow locale={lang} title={t('Nothing else. Drafts stay with the customer and are never applied.', 'لا شيء غير ذلك. تبقى المسودات لدى العميل ولا تُطبَّق.')} />
                </ul>
              </Section>

              <Dialog open={!!pick} onOpenChange={(o) => !o && setPick(null)} locale={lang}
                title={pick?.kind === 'agent' ? t(`Transfer ${an(pick.agentId)}`, `نقل ملكية ${an(pick.agentId)}`) : pick ? t(`Hand over ${bi(pick.item.title)}`, `تسليم ${bi(pick.item.title)}`) : ''}
                description={pick?.kind === 'agent' ? t('They become the one accountable owner once they accept. Until then you stay owner.', 'يصبح المالك المسؤول الوحيد بعد قبوله، وتبقى المالك حتى ذلك.') : t('They are told and the item moves to them.', 'يُبلَّغ وينتقل العنصر إليه.')}
                confirmLabel={pick?.kind === 'agent' ? t('Send for acceptance', 'إرسال للقبول') : t('Hand over', 'تسليم')} confirmDisabled={!to}
                onConfirm={() => (pick?.kind === 'agent'
                  ? act(() => transferOwner(pick.agentId, to!), t(`Sent to ${pn(to!)} to accept.`, `أُرسل إلى ${pn(to!)} للقبول.`))
                  : act(() => settleItem((pick as { item: OpenItem }).item.id, { to: to! }), t(`Handed to ${pn(to!)}.`, `سُلّم إلى ${pn(to!)}.`)))}>
                <PersonPicker label={t('Customer staff', 'موظف لدى العميل')} entries={dir} value={to} onValueChange={(v) => setTo(v as string | null)} exclude={['p_fde_ali']} locale={lang}
                  eligibility={(e) => (PEOPLE.find((p) => p.id === e.id)?.status !== 'active' ? { allowed: false, reason: t('Not active', 'غير نشط') } : { allowed: true })} />
              </Dialog>
              <Dialog open={shareAsk} onOpenChange={setShareAsk} locale={lang} size="sm" title={t('Share runbook with Noura Alharbi?', 'مشاركة دليل التشغيل مع نورة الحربي؟')}
                description={t(`${d.runbook.sections.filter((s) => !s.done).length} sections are still to write. She can follow the rest now.`, `ما زال ${d.runbook.sections.filter((s) => !s.done).length} أقسام للكتابة، ويمكنها اتباع البقية الآن.`)}
                confirmLabel={t('Share runbook', 'مشاركة الدليل')} onConfirm={() => act(() => shareRunbook({ en: 'Noura Alharbi', ar: 'نورة الحربي' }), t('Runbook shared with Noura.', 'شُورك الدليل مع نورة.'))} />
            </div>
          );
        }}
      </Async>
    </FdeShell>
  );
}
