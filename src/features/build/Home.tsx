import { useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { Button, DataTable, ListRow, Money, PageHeader, RelativeTime, StatusText, type DataTableColumn } from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useBi, useLang, useT } from '../../lib/i18n';
import { Async, useApi } from '../../lib/query';
import { getCatalog, listBlueprints, listMine } from './api';
import type { BuildAgent } from './types';
import { AgentName, Section, issuesOf, useNames, useWords } from './ui';

/** /build: my agents and drafts, what needs attention, blueprints (B1, S13.4). */
export function BuildHomePage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const n = useNames();
  const nav = useNavigate();
  const mine = useApi(['build', 'mine'], listMine);
  const cat = useApi(['build', 'catalog'], getCatalog);
  const bps = useApi(['build', 'blueprints'], listBlueprints);
  const newAgent = <Button variant="primary" iconStart={Plus} onClick={() => nav('/build/agents/new')} data-open="new">{t('New agent', 'وكيل جديد')}</Button>;
  const cols: DataTableColumn<BuildAgent>[] = [
    { id: 'name', header: t('Agent', 'الوكيل'), width: 280, list: 'title', sortValue: (a) => bi(a.name), cell: (a) => <AgentName a={a} meta={w.type[a.type].name} /> },
    { id: 'status', header: t('Status', 'الحالة'), width: 150, list: 'trailing', sortValue: (a) => a.status,
      cell: (a) => <StatusText tone={w.status[a.status][1]} detail={a.unpublished && a.status !== 'draft' ? t(`Draft ${a.draftVersion}`, `مسودة ${a.draftVersion}`) : undefined}>{w.status[a.status][0]}</StatusText> },
    { id: 'version', header: t('Live', 'المنشور'), width: 80, list: 'none', cell: (a) => <span className="tabular-nums">{a.liveVersion ?? t('None', 'لا يوجد')}</span> },
    { id: 'owner', header: t('Owner', 'المالك'), width: 160, list: 'meta', cell: (a) => n.person(a.owner.ownerId) },
    { id: 'spend', header: t('Spend, 30 days', 'الإنفاق، 30 يومًا'), width: 130, align: 'end', priority: 'low', list: 'none', sortValue: (a) => a.spend30d, cell: (a) => <Money amount={a.spend30d} locale={lang} /> },
    { id: 'saved', header: t('Edited', 'آخر تعديل'), width: 130, list: 'meta', sortValue: (a) => a.savedAt, cell: (a) => <RelativeTime date={a.savedAt} locale={lang} /> },
  ];
  return (
    <Shell title={t('Build', 'البناء')} width="wide">
      <div className="flex flex-col gap-s6">
      <PageHeader title={t('Build', 'البناء')} actions={newAgent} />
      <Async q={mine} what={{ en: 'your agents', ar: 'وكلاءك' }} isEmpty={(d) => d.length === 0}
        empty={{ kind: 'first-use', title: t('No agents yet', 'لا وكلاء بعد'), description: t('Describe what you need, or start from a blueprint.', 'صِف ما تحتاجه، أو ابدأ من مخطط جاهز.'), action: { label: t('New agent', 'وكيل جديد'), href: '/build/agents/new' } }}>
        {(agents) => {
          const attention = cat.data ? agents.filter((a) => a.status !== 'archived').flatMap((a) => {
            const blockers = issuesOf(a, cat.data!).filter((i) => i.blocker);
            const out: { a: BuildAgent; text: string; tone: 'danger' | 'warning'; href: string }[] = [];
            if (a.approval?.state === 'declined') out.push({ a, text: t('Approval declined', 'رُفضت الموافقة'), tone: 'danger', href: `/build/agents/${a.id}/publish` });
            if (a.remote) out.push({ a, text: t('Someone saved a newer draft', 'حفظ شخص آخر مسودة أحدث'), tone: 'warning', href: `/build/agents/${a.id}/behaviour` });
            if (a.owner.state === 'left') out.push({ a, text: t('Owner left the organisation', 'غادر المالك المنظمة'), tone: 'danger', href: `/build/agents/${a.id}/identity` });
            if (a.reviewerLeft) out.push({ a, text: t('Reviewer left. Name a new one', 'غادر المراجع، حدّد غيره'), tone: 'warning', href: `/build/agents/${a.id}/identity` });
            if (a.reviewBy && +new Date(a.reviewBy) - Date.now() < 14 * 864e5) out.push({ a, text: t('Review date is close', 'اقترب تاريخ المراجعة'), tone: 'warning', href: `/build/agents/${a.id}/lifecycle` });
            if (blockers.length && !out.length) out.push({ a, text: t(`${blockers.length} blockers before publishing`, `${blockers.length} عوائق قبل النشر`), tone: 'warning', href: `/build/agents/${a.id}/${blockers[0].section}` });
            return out;
          }) : [];
          return (
            <div className="flex flex-col gap-s6">
              {attention.length > 0 && (
                <Section title={t('Needs attention', 'يحتاج انتباهك')} id="attention" count={attention.length} first>
                  <ul className="m-0 flex list-none flex-col p-0">
                    {attention.map((x, i) => (
                      <ListRow key={i} locale={lang} href={x.href} title={x.text} leading={<AgentName a={x.a} />}
                        trailing={<StatusText tone={x.tone}>{x.tone === 'danger' ? t('Blocked', 'متوقف') : t('To check', 'للمراجعة')}</StatusText>} />
                    ))}
                  </ul>
                </Section>
              )}
              <Section title={t('My agents', 'وكلائي')} id="mine" count={agents.length} first={!attention.length}>
                <DataTable label={t('My agents', 'وكلائي')} locale={lang} columns={cols} rows={agents} getRowId={(a) => a.id} rowLabel={(a) => bi(a.name)}
                  rowHref={(a) => `/build/agents/${a.id}`} onNavigate={nav} paging="none" defaultSort={{ id: 'saved', direction: 'desc' }}
                  rowActions={(a) => [
                    { label: t('Open', 'فتح'), href: `/build/agents/${a.id}` },
                    { label: t('Test', 'اختبار'), href: `/build/agents/${a.id}/test` },
                    { label: t('Duplicate', 'إنشاء نسخة'), href: `/build/agents/new?way=duplicate&from=${a.id}` },
                  ]} />
              </Section>
              <Section title={t('Blueprints', 'المخططات الجاهزة')} id="blueprints">
                <Async q={bps} what={{ en: 'blueprints', ar: 'المخططات' }}>
                  {(list) => (
                    <ul className="m-0 flex list-none flex-col p-0">
                      {list.filter((b) => b.state !== 'withdrawn').map((b) => (
                        <ListRow key={b.id} locale={lang} title={bi(b.name)} href={`/build/agents/new?way=blueprint&bp=${b.id}`}
                          meta={[w.type[b.type].name, bi(b.purpose), t(`Used by ${b.teams} teams`, `يستخدمه ${b.teams} فرق`)]}
                          trailing={b.state === 'partly' ? <StatusText tone="warning">{t('Partly available', 'متاح جزئيًا')}</StatusText> : undefined} />
                      ))}
                    </ul>
                  )}
                </Async>
              </Section>
            </div>
          );
        }}
      </Async>
      </div>
    </Shell>
  );
}
