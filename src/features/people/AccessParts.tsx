import { useState } from 'react';
import { DataTable, Money, RelativeTime, Sheet, StatusText, type DataTableColumn } from '@auton/ui';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import type { CatalogItem, EffectiveAccess } from './types';
import { LIST, useWords } from './ui';

/** A level as words, or Money for budgets. */
export function ValueText({ item, level }: { item: CatalogItem; level: number | null }) {
  const bi = useBi();
  const lang = useLang();
  if (level == null) return null;
  if (item.type === 'budget') return <Money amount={Number(item.levels[level]?.en ?? 0)} locale={lang} />;
  return <>{bi(item.levels[level] ?? item.levels[0])}</>;
}

export function Outcome({ a }: { a: EffectiveAccess }) {
  const t = useT();
  if (a.outcome === 'blocked') return <StatusText tone="danger">{t('Blocked', 'محظور')}</StatusText>;
  if (a.outcome === 'none') return <StatusText tone="muted">{t('Not allowed', 'غير مسموح')}</StatusText>;
  return <span><ValueText item={a.item} level={a.level} /></span>;
}

function sourceWords(a: EffectiveAccess, t: (en: string, ar: string) => string, bi: (v: Bi) => string) {
  switch (a.source) {
    case 'block': return t(`Block: ${bi(a.from)}`, `حظر: ${bi(a.from)}`);
    case 'override': return bi(a.from);
    case 'temporary': return t(`${bi(a.from)}, temporary`, `${bi(a.from)}، مؤقت`);
    case 'baseline_cap': return t('Capped by the organisation baseline', 'مقيّد بالنطاق الأساسي للمؤسسة');
    case 'group': return t(`From ${bi(a.from)}`, `من ${bi(a.from)}`);
    default: return t('No grant', 'لا منح');
  }
}

/** P3.7: the effective value of each item and where it came from; "Why" opens the rule's working (S21.2). */
export function EffectiveTable({ access, empty }: { access: EffectiveAccess[]; empty?: React.ReactNode }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const [why, setWhy] = useState<EffectiveAccess | null>(null);
  const rank = (a: EffectiveAccess) => (a.outcome === 'blocked' ? 0 : a.source === 'override' || a.source === 'temporary' ? 1 : 2);
  const rows = [...access].sort((a, b) => rank(a) - rank(b));
  const columns: DataTableColumn<EffectiveAccess>[] = [
    { id: 'item', header: t('Item', 'العنصر'), width: 250, list: 'title', sortValue: (a) => bi(a.item.name), cell: (a) => <bdi className="truncate">{bi(a.item.name)}</bdi> },
    { id: 'type', header: t('Kind', 'النوع'), width: 150, priority: 'low', list: 'none', sortValue: (a) => a.item.type, cell: (a) => w.itemType[a.item.type] },
    { id: 'value', header: t('Effective value', 'القيمة الفعلية'), width: 170, list: 'trailing', cell: (a) => <Outcome a={a} /> },
    { id: 'from', header: t('From', 'المصدر'), width: 250, list: 'meta', cell: (a) => <span className="truncate">{sourceWords(a, t, bi)}</span> },
    { id: 'end', header: t('Ends', 'ينتهي'), width: 120, priority: 'low', list: 'none', cell: (a) => (a.end ? <RelativeTime date={a.end} locale={lang} tone="inherit" /> : null) },
  ];
  return (
    <>
      <DataTable label={t('Effective access', 'الصلاحيات الفعلية')} columns={columns} rows={rows} getRowId={(a) => a.item.id} rowLabel={(a) => bi(a.item.name)}
        density="compact" paging="none" locale={lang} empty={empty}
        rowActions={(a) => [{ label: t('Why this value', 'سبب هذه القيمة'), onSelect: () => setWhy(a) }]} />
      <WhySheet access={why} onClose={() => setWhy(null)} />
    </>
  );
}

/** S21.2 laid out: each contribution in the order the rule reads them, the winner marked, the baseline cap last. */
export function WhySheet({ access, onClose }: { access: EffectiveAccess | null; onClose: () => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const a = access;
  return (
    <Sheet open={!!a} onOpenChange={(o) => { if (!o) onClose(); }} mode="modal" locale={lang}
      title={a ? bi(a.item.name) : ''} status={a ? <Outcome a={a} /> : undefined}
      meta={a ? sourceWords(a, t, bi) : undefined}>
      {a && <WhyBody a={a} />}
    </Sheet>
  );
}

export function WhyBody({ a }: { a: EffectiveAccess }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const kindWord = (k: string) => (k === 'block' ? t('Block', 'حظر') : k === 'override' ? t('Override', 'استثناء') : t('Grant', 'منح'));
  return (
    <div className="flex flex-col gap-s5">
      <ol className={LIST} aria-label={t('How the value was worked out', 'كيف حُسبت القيمة')}>
        {a.contributions.map((c) => (
          <li key={c.assignment.id} className="flex flex-col gap-s1 px-s4 py-s3">
            <div className="flex items-center justify-between gap-s4">
              <span className="text-body-sm text-fg-primary">
                {kindWord(c.assignment.kind)}{c.assignment.kind !== 'block' && <>: <ValueText item={a.item} level={c.assignment.level} /></>}
              </span>
              {c.expired ? <StatusText tone="muted">{t('Ended', 'انتهى')}</StatusText>
                : c.wins ? <StatusText tone={c.assignment.kind === 'block' ? 'danger' : 'success'}>{c.capped ? t('Wins, capped', 'يسري مقيّدًا') : t('Wins', 'يسري')}</StatusText>
                  : <StatusText tone="muted">{t('Not used', 'غير مستخدم')}</StatusText>}
            </div>
            <span className="text-caption text-fg-tertiary">
              {c.via.type === 'person' ? t('For this person', 'لهذا الشخص') : c.via.path ? t(`Through ${c.via.path.map(bi).join(' in ')}`, `عبر ${c.via.path.map(bi).join(' ضمن ')}`) : t(`Group ${bi(c.via.name)}`, `مجموعة ${bi(c.via.name)}`)}
              {c.assignment.reason && <> · {bi(c.assignment.reason)}</>}
              {c.assignment.end && <> · {c.expired ? t('ended ', 'انتهى ') : t('ends ', 'ينتهي ')}<RelativeTime date={c.assignment.end} locale={lang} tone="inherit" /></>}
            </span>
          </li>
        ))}
        <li className="flex items-center justify-between gap-s4 px-s4 py-s3">
          <span className="text-body-sm text-fg-primary">{t('Organisation baseline', 'النطاق الأساسي للمؤسسة')}</span>
          <span className="text-body-sm text-fg-secondary">{a.item.ceiling < 0 ? t('Not allowed', 'غير مسموح') : <>{t('Up to ', 'حتى ')}<ValueText item={a.item} level={a.item.ceiling} /></>}</span>
        </li>
      </ol>
      <p className="m-0 text-caption text-fg-tertiary">{t('A block wins. Then an override for the person. Then the highest grant from their groups. Nothing goes above the baseline.', 'الحظر يسري أولًا، ثم استثناء الشخص، ثم أعلى منح من مجموعاته، ولا شيء يتجاوز النطاق الأساسي.')}</p>
    </div>
  );
}
