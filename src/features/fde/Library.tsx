import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Library as LibraryIcon } from 'lucide-react';
import {
  Button, CodeBlock, DataTable, Dialog, Field, InlineAlert, ListRow, PageHeader, Radio, RelativeTime, StatusText, Stepper, Textarea,
  type DataTableColumn, type StepperStep,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { getReuse, listAssets, publishAsset, removeFinding, requestShareApproval, withdrawAsset } from './api';
import type { Asset, AssetKind, Candidate9, Finding } from './types';
import { AgentName, FdeShell, GrantNote, Section, param, useAct } from './ui';

function useKind() {
  const t = useT();
  return (k: AssetKind) => ({ blueprint: t('Blueprint', 'مخطط جاهز'), skill: t('Skill', 'مهارة'), connector: t('Connector', 'موصّل') }[k]);
}
function useApproval() {
  const t = useT();
  return (c: Candidate9) => ({
    not_requested: <StatusText tone="muted">{t('Not sent to customer', 'لم يُرسل إلى العميل')}</StatusText>,
    pending: <StatusText tone="neutral">{t('Waiting for Noura', 'بانتظار نورة')}</StatusText>,
    approved: <StatusText tone="success">{t('Customer approved', 'اعتمده العميل')}</StatusText>,
    declined: <StatusText tone="danger">{t('Customer declined', 'رفضه العميل')}</StatusText>,
  }[c.publishedAs ? 'approved' : c.approval]);
}

/** /fde/library: Auton's library of blueprints, skills and connectors from past engagements, customer data removed (F9). */
export function LibraryPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const kind = useKind();
  const approval = useApproval();
  const act = useAct();
  const { org } = useSession();
  const q = useApi(['fde', 'assets'], listAssets);
  const mine = useApi(['fde', 'reuse', org.id], () => getReuse(org.id));
  const [withdraw, setWithdraw] = useState<Asset | null>(null);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string>();
  const cols: DataTableColumn<Asset>[] = [
    { id: 'name', header: t('Asset', 'الأصل'), width: 260, list: 'title', sortValue: (a) => bi(a.name), cell: (a) => <span className="flex min-w-0 flex-col"><span className="truncate">{bi(a.name)}</span><span className="truncate text-caption text-fg-tertiary">{bi(a.summary)}</span></span> },
    { id: 'kind', header: t('Kind', 'النوع'), width: 120, list: 'meta', sortValue: (a) => a.kind, cell: (a) => kind(a.kind) },
    { id: 'version', header: t('Version', 'الإصدار'), width: 90, list: 'none', cell: (a) => <span className="tabular-nums">{a.version}</span> },
    { id: 'from', header: t('From', 'المصدر'), width: 200, list: 'meta', cell: (a) => bi(a.from) },
    { id: 'uses', header: t('Customers using it', 'العملاء المستخدمون'), width: 150, align: 'end', list: 'none', sortValue: (a) => a.uses, cell: (a) => <span className="tabular-nums">{a.uses}</span> },
    { id: 'status', header: t('Status', 'الحالة'), width: 240, list: 'trailing', sortValue: (a) => a.status, cell: (a) => (a.status === 'published' ? <StatusText tone="success" detail={<RelativeTime date={a.updatedAt} locale={lang} tone="inherit" />}>{t('Published', 'منشور')}</StatusText> : <StatusText tone="muted" detail={a.withdrawnBecause ? bi(a.withdrawnBecause) : undefined}>{t('Withdrawn', 'مسحوب')}</StatusText>) },
  ];
  return (
    <FdeShell title={t('Library', 'المكتبة')} gate={false}>
      <PageHeader title={t('Library', 'المكتبة')} description={t('Blueprints, skills and connectors from past engagements, with customer data removed.', 'مخططات ومهارات وموصّلات من مشاريع سابقة بعد إزالة بيانات العملاء.')}
        actions={<Button variant="primary" onClick={() => nav(`/fde/library/publish/${mine.data?.[0]?.id ?? 'rc_inv'}`)}>{t('Publish to library', 'النشر في المكتبة')}</Button>} />
      <div className="mt-s5 flex flex-col gap-s6">
        <Section first id="mine" title={t(`From ${bi(org.name)}`, `من ${bi(org.name)}`)}>
          <Async q={mine} what={{ en: 'assets from this engagement', ar: 'أصول هذا المشروع' }}>
            {(list) => list.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('Nothing picked to reuse yet.', 'لم يُختر شيء لإعادة الاستخدام بعد.')}</p> : (
              <ul className="m-0 flex list-none flex-col p-0">
                {list.map((c) => <ListRow key={c.id} locale={lang} href={`/fde/library/publish/${c.id}`} title={bi(c.name)} meta={[kind(c.kind), <AgentName key="a" id={c.fromAgentId} />, t(`${c.findings.filter((f) => !f.removed).length} customer details left`, `${c.findings.filter((f) => !f.removed).length} تفاصيل للعميل متبقية`)]} trailing={approval(c)} />)}
              </ul>
            )}
          </Async>
        </Section>
        <Section id="all" title={t('Auton library', 'مكتبة Auton')}>
          <Async q={q} what={{ en: 'the library', ar: 'المكتبة' }} isEmpty={(d) => d.length === 0}
            empty={{ kind: 'first-use', icon: LibraryIcon, title: t('The library is empty', 'المكتبة فارغة'), description: t('Assets appear here once an FDE publishes them.', 'تظهر الأصول هنا بعد أن ينشرها مهندس ميداني.') }}>
            {(list) => <DataTable label={t('Auton library', 'مكتبة Auton')} locale={lang} columns={cols} rows={list} getRowId={(a) => a.id} rowLabel={(a) => bi(a.name)} paging="none"
              rowActions={(a) => [
                ...(a.kind === 'blueprint' && a.status === 'published' ? [{ label: t('Start an agent from it', 'بدء وكيل منه'), onSelect: () => nav('/fde/build?new=1') }] : []),
                ...(a.mine && a.status === 'published' ? [{ label: t('Withdraw', 'سحب'), onSelect: () => { setWithdraw(a); setReason(''); setErr(undefined); } }] : []),
              ]} />}
          </Async>
        </Section>
      </div>
      <Dialog open={!!withdraw} onOpenChange={(o) => !o && setWithdraw(null)} locale={lang} tone="danger"
        title={t(`Withdraw ${withdraw ? bi(withdraw.name) : ''}?`, `سحب ${withdraw ? bi(withdraw.name) : ''}؟`)}
        description={withdraw ? t(`No one can start from it again. ${withdraw.uses} customers using it are told why. Their agents keep running.`, `لن يبدأ منه أحد بعد الآن، ويُبلَّغ ${withdraw.uses} من العملاء المستخدمين بالسبب، وتستمر وكلاؤهم في العمل.`) : undefined}
        alert={err ? { tone: 'danger', message: err } : undefined}
        confirmLabel={t('Withdraw', 'سحب')} pendingLabel={t('Withdrawing', 'جارٍ السحب')}
        onConfirm={async () => {
          if (reason.trim().length < 5) { setErr(t('Give customers a reason.', 'اذكر سببًا للعملاء.')); throw new ApiError('error', 'invalid'); }
          await act(() => withdrawAsset(withdraw!.id, reason.trim()), (r) => t(`Withdrawn. ${r.told} customers told.`, `سُحب، وأُبلغ ${r.told} من العملاء.`));
        }}>
        <Field label={t('Reason customers see', 'السبب الذي يراه العملاء')}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow /></Field>
      </Dialog>
    </FdeShell>
  );
}

/** /fde/library/publish/:id: remove customer data, check similar assets, get the customer admin's approval, then publish (F9.1 to F9.3, D36 stand-in). */
export function PublishAssetPage() {
  const { id = '' } = useParams();
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const act = useAct();
  const kind = useKind();
  const approval = useApproval();
  const { org } = useSession();
  const q = useApi(['fde', 'reuse', org.id], () => getReuse(org.id));
  const lib = useApi(['fde', 'assets'], listAssets);
  const [as, setAs] = useState<string>('new');
  const [blocked, setBlocked] = useState<string>();

  return (
    <FdeShell title={t('Publish to library', 'النشر في المكتبة')} breadcrumbs={[{ label: t('Library', 'المكتبة'), href: '/fde/library' }, { label: t('Publish', 'النشر') }]}>
      <Async q={q} what={{ en: 'this asset', ar: 'هذا الأصل' }}>
        {(list) => {
          const c = list.find((x) => x.id === id);
          if (!c) return <p className="text-body-sm text-fg-tertiary">{t('This asset is not in this engagement.', 'هذا الأصل ليس في هذا المشروع.')}</p>;
          const left = c.findings.filter((f) => !f.removed);
          const approved = c.approval === 'approved' || param('approved') === '1';
          const similar = (lib.data ?? []).filter((a) => c.similar.includes(a.id));
          const steps: StepperStep[] = [
            { id: 'clean', title: t('Remove customer data', 'إزالة بيانات العميل'), state: left.length ? 'current' : 'done', detail: left.length ? t(`${left.length} details left`, `${left.length} تفاصيل متبقية`) : undefined },
            { id: 'similar', title: t('Check similar assets', 'مراجعة الأصول المشابهة'), state: left.length ? 'upcoming' : 'done' },
            { id: 'approve', title: t('Customer admin approves what leaves', 'يعتمد مسؤول العميل ما يخرج'), state: approved ? 'done' : c.approval === 'pending' ? 'current' : left.length ? 'upcoming' : 'current' },
            { id: 'publish', title: t('Publish', 'النشر'), state: c.publishedAs ? 'done' : approved ? 'current' : 'upcoming' },
          ];
          const fcols: DataTableColumn<Finding>[] = [
            { id: 'sample', header: t('Found', 'ما وُجد'), width: 280, list: 'title', cell: (f) => <bdi dir="ltr" className={f.removed ? 'text-fg-tertiary line-through' : ''}>{f.sample}</bdi> },
            { id: 'kind', header: t('Kind', 'النوع'), width: 130, list: 'meta', cell: (f) => ({ name: t('Customer name', 'اسم العميل'), iban: t('IBAN', 'رقم الآيبان'), email: t('Email', 'بريد'), vendor: t('Supplier name', 'اسم مورد'), amount: t('Amount', 'مبلغ') }[f.kind]) },
            { id: 'field', header: t('Where', 'الموضع'), width: 180, list: 'meta', cell: (f) => <bdi dir="ltr">{f.field}</bdi> },
            { id: 'status', header: t('Status', 'الحالة'), width: 140, list: 'trailing', cell: (f) => (f.removed ? <StatusText tone="success">{t('Removed', 'أُزيل')}</StatusText> : <StatusText tone="danger">{t('Still there', 'ما زال موجودًا')}</StatusText>) },
          ];
          const primary = c.publishedAs ? undefined
            : approved ? <Button variant="primary" onClick={async () => { try { await act(() => publishAsset(c.id, as === 'new' ? undefined : as), t('Published to the Auton library.', 'نُشر في مكتبة Auton.'), { silentError: true }); } catch { setBlocked(t('Not published: the customer admin has not approved.', 'لم يُنشر: لم يعتمده مسؤول العميل.')); } }}>{as === 'new' ? t('Publish', 'نشر') : t('Publish as new version', 'نشر كإصدار جديد')}</Button>
            : c.approval === 'pending' ? undefined
              : <Button variant="primary" onClick={async () => { try { await act(() => requestShareApproval(c.id), t('Sent to Noura to approve what leaves.', 'أُرسل إلى نورة لاعتماد ما يخرج.'), { silentError: true }); } catch { setBlocked(t(`Not sent: ${left.length} customer details are still in it. Remove them first.`, `لم يُرسل: ما زالت فيه ${left.length} تفاصيل للعميل. أزلها أولًا.`)); } }}>{t('Ask customer admin to approve', 'طلب اعتماد مسؤول العميل')}</Button>;
          return (
            <div className="flex flex-col gap-s6">
              <PageHeader kind={{ label: t('Library', 'المكتبة'), href: '/fde/library' }} title={bi(c.name)}
                facts={[
                  { label: t('Kind', 'النوع'), value: kind(c.kind) },
                  { label: t('From agent', 'من الوكيل'), value: <AgentName id={c.fromAgentId} /> },
                  { label: t('Customer approval', 'اعتماد العميل'), value: approved && c.approval !== 'approved' ? <StatusText tone="success">{t('Customer approved', 'اعتمده العميل')}</StatusText> : approval(c) },
                ]}
                actions={primary} />
              <GrantNote />
              {blocked && <InlineAlert tone="danger" locale={lang} focusOnMount message={blocked} />}
              {c.publishedAs && <InlineAlert tone="neutral" locale={lang} message={t('Published. Other customers can start from it.', 'نُشر، ويمكن للعملاء الآخرين البدء منه.')} action={{ label: t('Open library', 'فتح المكتبة'), href: '/fde/library' }} />}
              <Stepper steps={steps} orientation="horizontal" navigation="linear" label={t('Publish steps', 'خطوات النشر')} locale={lang} />

              <Section first id="data" title={t('Customer data found', 'بيانات العميل المكتشفة')} count={c.findings.length}>
                {left.length > 0 && <InlineAlert tone="warning" locale={lang} message={t(`${left.length} details would leave ${bi(org.name)}. Remove each one.`, `${left.length} تفاصيل ستخرج من ${bi(org.name)}. أزل كلًا منها.`)} />}
                <DataTable label={t('Customer data found', 'بيانات العميل المكتشفة')} locale={lang} columns={fcols} rows={c.findings} getRowId={(f) => f.id} rowLabel={(f) => f.sample} paging="none"
                  rowActions={(f) => (f.removed ? undefined : [{ label: t('Remove', 'إزالة'), onSelect: () => act(() => removeFinding(c.id, f.id), t('Removed and replaced with a placeholder.', 'أُزيل واستُبدل بعنصر نائب.')) }])} />
              </Section>

              <Section id="similar" title={t('Similar in the library', 'مشابه في المكتبة')} count={similar.length}>
                {similar.length === 0 ? <p className="m-0 text-body-sm text-fg-tertiary">{t('Nothing similar. It publishes as a new asset.', 'لا شيء مشابه، وسيُنشر أصلًا جديدًا.')}</p> : (
                  <Field label={t('Publish as', 'النشر بصفة')} as="group">
                    <Radio value={as} onValueChange={setAs}
                      options={[{ value: 'new', label: t('A new asset', 'أصل جديد') }, ...similar.map((a) => ({ value: a.id, label: t(`New version of ${bi(a.name)}`, `إصدار جديد من ${bi(a.name)}`), hint: t(`Now ${a.version}, used by ${a.uses} customers`, `الحالي ${a.version}، يستخدمه ${a.uses} من العملاء`) }))]} />
                  </Field>
                )}
              </Section>

              <Section id="leaves" title={t('What leaves the customer', 'ما يخرج من العميل')}>
                <CodeBlock language="yaml" title={t('Cleaned bundle', 'الحزمة بعد التنظيف')} locale={lang} maxLines={14}
                  code={`name: ${c.name.en}\nkind: ${c.kind}\ninstructions: |\n  Match each invoice to its purchase order.\n  Hold variances over <threshold> for <AP role>.\n  Never pay without a PO number.\ntools: [erp.read_po, erp.post_invoice, mail.read]\neval_cases: 238\ncustomer: <removed>\nbank_account: ${left.some((f) => f.kind === 'iban') ? 'SA03 8000 0000 6080 1016 4471' : '<removed>'}\ncontact: ${left.some((f) => f.kind === 'email') ? 'faisal@riyadhfinance.sa' : '<removed>'}`} />
              </Section>
            </div>
          );
        }}
      </Async>
    </FdeShell>
  );
}
