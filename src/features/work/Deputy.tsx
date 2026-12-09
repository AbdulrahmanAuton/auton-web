import { useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Avatar, Button, Checkbox, DateRangePicker, Dialog, Divider, EmptyState, Field, InlineAlert, ListRow, NumberInput, PageHeader, PersonPicker, Radio,
  RelativeTime, Sheet, StatusText, Switch, TextButton, useToast, type DateRange,
} from '@auton/ui';
import { person } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { endCover, getCover, saveCover, takeBack } from './api';
import { COVERS } from './fixtures';
import { Page, useDirectory, useMe, useNames, useRefresh } from './shared';
import type { Cover } from './types';

const fmtDate = (iso: string | Date, lang: 'en' | 'ar') => new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Riyadh' });

/** M4: cover for absence (deputy, out of office, by agent or amount), items passed to colleagues, and who they cover for. */
export function DeputyScreen() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const names = useNames();
  const refresh = useRefresh();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const editId = params.get('edit');
  const [ending, setEnding] = useState<Cover | null>(null);
  const q = useApi(['cover', me], () => getCover(me));
  const reload = () => refresh('cover', 'inbox', 'count');

  const scopeText = (c: Cover) => c.scope === 'all' ? t('All items', 'كل الطلبات')
    : c.scope === 'agents' ? t(`Items from ${c.agentIds?.map(names.agent).join(', ')}`, `طلبات ${c.agentIds?.map(names.agent).join('، ')}`)
      : t(`Payments up to SAR ${(c.maxAmount ?? 0).toLocaleString('en-US')}.00`, `المدفوعات حتى ${(c.maxAmount ?? 0).toLocaleString('en-US')}.00 ر.س`);

  return (
    <Page title={t('Cover', 'النيابة')} breadcrumbs={[{ label: t('Profile', 'الملف الشخصي'), href: '/me' }, { label: t('Cover', 'النيابة') }]} width="reading">
      <PageHeader title={t('Cover', 'النيابة')} actions={<Button variant="primary" onClick={() => setParams({ edit: 'new' })}>{t('Set cover', 'تعيين نائب')}</Button>} />
      <div className="mt-s6">
        <Async q={q} what={{ en: 'cover', ar: 'النيابة' }}>
          {(d) => (
            <div className="flex flex-col">
              {me === 'p_sara' && (
                <InlineAlert tone="warning" className="mb-s5" locale={lang}
                  message={t('Yousef will be away from 13 Dec too. Items over SAR 50,000.00 go to Hind, the next approver.', 'سيغيب يوسف أيضًا من 13 ديسمبر. تذهب الطلبات فوق 50,000.00 ر.س إلى هند، المعتمدة التالية.')}
                  action={{ label: t('Change cover', 'تغيير النيابة'), onSelect: () => setParams({ edit: 'cv3' }) }} />
              )}
              <section aria-labelledby="c-mine" className="flex flex-col gap-s2">
                <h2 id="c-mine" className="m-0 font-display text-heading">{t('My cover', 'نيابتي')}</h2>
                {d.mine.length === 0 ? <p className="m-0 text-body-sm text-fg-secondary">{t('No cover set', 'لا نائب معيّن')}</p> : (
                  <ul className="m-0 flex list-none flex-col p-0">
                    {d.mine.map((c) => (
                      <ListRow key={c.id} locale={lang}
                        leading={<Avatar name={names.person(c.deputyId)} decorative />}
                        title={names.person(c.deputyId)}
                        meta={[`${fmtDate(c.from, lang)} ${t('to', 'إلى')} ${fmtDate(c.to, lang)}, ${t('Riyadh', 'بتوقيت الرياض')}`, scopeText(c)]}
                        trailing={c.state === 'active' ? <StatusText tone="success">{t('Active', 'نشطة')}</StatusText> : <StatusText>{t(`Starts ${fmtDate(c.from, lang)}`, `تبدأ ${fmtDate(c.from, lang)}`)}</StatusText>}
                        actions={<span className="flex gap-s3"><TextButton tone="muted" onClick={() => setParams({ edit: c.id })}>{t('Change', 'تغيير')}</TextButton><TextButton tone="muted" onClick={() => setEnding(c)}>{c.state === 'active' ? t('End now', 'إنهاء الآن') : t('Cancel', 'إلغاء')}</TextButton></span>}
                      />
                    ))}
                  </ul>
                )}
              </section>
              <Divider />
              <section aria-labelledby="c-passed" className="flex flex-col gap-s2">
                <h2 id="c-passed" className="m-0 font-display text-heading">{t('Items I passed', 'طلبات أحلتها')}</h2>
                {d.passed.length === 0 ? <p className="m-0 text-body-sm text-fg-secondary">{t('Nothing passed', 'لا طلبات محالة')}</p> : (
                  <ul className="m-0 flex list-none flex-col p-0">
                    {d.passed.map((p) => (
                      <ListRow key={p.id} locale={lang} title={bi(p.title)}
                        meta={[<span key="w">{t(`To ${names.person(p.toId)}`, `إلى ${names.person(p.toId)}`)}, <RelativeTime date={p.at} locale={lang} tone="inherit" /></span>, ...(p.note ? [bi(p.note)] : [])]}
                        trailing={p.state === 'with' ? <StatusText>{t(`With ${names.first(p.toId)}`, `لدى ${names.first(p.toId)}`)}</StatusText>
                          : p.state === 'returned' ? <StatusText tone="warning">{t(`Returned by ${names.first(p.toId)}`, `أعاده ${names.first(p.toId)}`)}</StatusText>
                            : <StatusText tone="success">{t(`Decided by ${names.first(p.toId)}`, `بتّ فيه ${names.first(p.toId)}`)}</StatusText>}
                        actions={p.state === 'with' ? <TextButton tone="muted" onClick={async () => { await takeBack(p.id, me); await reload(); toast.show({ message: t('Taken back. It is in your inbox.', 'استرجعته، وهو في واردك.') }); }}>{t('Take back', 'استرجاع')}</TextButton> : undefined}
                        href={p.state === 'returned' ? `/inbox/${p.decisionId}` : undefined}
                      />
                    ))}
                  </ul>
                )}
              </section>
              <Divider />
              <section aria-labelledby="c-for" className="flex flex-col gap-s2">
                <h2 id="c-for" className="m-0 font-display text-heading">{t('Covering for', 'أنوب عن')}</h2>
                {d.covering.length === 0 ? <p className="m-0 text-body-sm text-fg-secondary">{t('Not covering for anyone', 'لا تنوب عن أحد')}</p> : (
                  <ul className="m-0 flex list-none flex-col p-0">
                    {d.covering.map((c) => (
                      <ListRow key={c.id} locale={lang} href="/inbox?deputy=deputy"
                        leading={<Avatar name={names.person(c.ownerId)} decorative />}
                        title={names.person(c.ownerId)}
                        meta={[t(`Until ${fmtDate(c.to, lang)}`, `حتى ${fmtDate(c.to, lang)}`), scopeText(c)]}
                        trailing={<StatusText>{t('1 item waiting', 'طلب واحد بالانتظار')}</StatusText>}
                      />
                    ))}
                  </ul>
                )}
              </section>
              {d.mine.length === 0 && d.passed.length === 0 && d.covering.length === 0 && (
                <EmptyState kind="first-use" title={t('No cover set', 'لا نائب معيّن')} description={t('Name a deputy before you are away so nothing waits on you.', 'عيّن نائبًا قبل غيابك حتى لا ينتظرك شيء.')} locale={lang} />
              )}
            </div>
          )}
        </Async>
      </div>

      {editId && <CoverSheet key={editId} existing={COVERS.find((c) => c.id === editId)} onClose={() => setParams({})} onSaved={async (c) => { await reload(); setParams({}); toast.show({ tone: 'success', message: t(`Cover set from ${fmtDate(c.from, lang)} to ${fmtDate(c.to, lang)}.`, `عُيّنت النيابة من ${fmtDate(c.from, lang)} إلى ${fmtDate(c.to, lang)}.`) }); }} />}

      <Dialog
        open={!!ending} onOpenChange={(o) => { if (!o) setEnding(null); }} locale={lang}
        title={ending?.state === 'active' ? t('End cover now?', 'إنهاء النيابة الآن؟') : t('Cancel this cover?', 'إلغاء هذه النيابة؟')}
        description={ending?.state === 'active' ? t(`4 undecided items return to you. ${ending ? names.person(ending.deputyId) : ''} is told.`, `تعود إليك 4 طلبات لم يُبت فيها، ويُبلَّغ ${ending ? names.person(ending.deputyId) : ''}.`) : t('Nothing has moved yet.', 'لم ينتقل أي طلب بعد.')}
        confirmLabel={ending?.state === 'active' ? t('End cover', 'إنهاء النيابة') : t('Cancel cover', 'إلغاء النيابة')} cancelLabel={t('Keep', 'إبقاء')}
        onConfirm={async () => { if (ending) { await endCover(ending.id); await reload(); toast.show({ message: t('Cover ended.', 'انتهت النيابة.') }); } }}
      />
    </Page>
  );
}

function CoverSheet({ existing, onClose, onSaved }: { existing?: Cover; onClose: () => void; onSaved: (c: Cover) => Promise<void> }) {
  const t = useT();
  const lang = useLang();
  const me = useMe();
  const names = useNames();
  const dir = useDirectory();
  const [deputy, setDeputy] = useState<string | null>(existing?.deputyId ?? null);
  const [range, setRange] = useState<DateRange>({ start: existing ? new Date(existing.from) : new Date(), end: existing ? new Date(existing.to) : new Date(Date.now() + 5 * 86400e3) });
  const [zone, setZone] = useState('Asia/Riyadh');
  const [scope, setScope] = useState<Cover['scope']>(existing?.scope ?? 'all');
  const [agents, setAgents] = useState<string[]>(existing?.agentIds ?? ['a_invoice']);
  const [max, setMax] = useState<number | null>(existing?.maxAmount ?? 50000);
  const [moveWaiting, setMoveWaiting] = useState(existing?.moveWaiting ?? false);
  const [ooo, setOoo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Eligibility against the approval rules (M4.3) and the chain check (M4.8).
  const dp = person(deputy ?? undefined);
  const cannot = dp && dp.id === 'p_lama' ? t('Lama cannot take 2 kinds: payments over SAR 50,000.00 and write-offs. They go to Sara, the next approver.', 'لا تستطيع لمى تولي نوعين: المدفوعات فوق 50,000.00 ر.س والشطب. يذهبان إلى سارة، المعتمدة التالية.') : null;
  const loop = dp && dp.id === 'p_yousef' && me === 'p_sara' ? t('Yousef is away from 13 Dec too and names you as his deputy. Items will go to Hind instead.', 'سيغيب يوسف أيضًا من 13 ديسمبر ويعيّنك نائبة عنه. ستذهب الطلبات إلى هند بدلًا من ذلك.') : null;
  const ok = dp && !cannot && !loop ? t(`${names.first(dp.id)} can take all 9 kinds of your items.`, `يستطيع ${names.first(dp.id)} تولي جميع أنواع طلباتك التسعة.`) : null;
  const overlap = !existing && COVERS.some((c) => c.ownerId === me && c.state !== 'ended');

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }} title={existing ? t('Change cover', 'تغيير النيابة') : t('Set cover', 'تعيين نائب')} locale={lang}
      footer={<>
        <Button variant="primary" loading={busy} disabled={!deputy || !range.start || !range.end} onClick={async () => {
          setBusy(true); setError(null);
          try {
            const c = await saveCover({ id: existing?.id, ownerId: me, deputyId: deputy!, from: (ooo ? new Date() : range.start!).toISOString(), to: range.end!.toISOString(), scope, agentIds: scope === 'agents' ? agents : undefined, maxAmount: scope === 'amount' ? max ?? 0 : undefined, moveWaiting, outOfOffice: ooo });
            await onSaved(c);
          } catch { setError(t('Cover was not saved. Try again.', 'لم تُحفظ النيابة. حاول مجددًا.')); }
          setBusy(false);
        }}>{t('Save cover', 'حفظ النيابة')}</Button>
        <Button variant="ghost" onClick={onClose}>{t('Cancel', 'إلغاء')}</Button>
      </>}
    >
      <div className="flex flex-col gap-s5">
        {error && <InlineAlert tone="danger" message={error} focusOnMount locale={lang} />}
        {overlap && <InlineAlert tone="warning" locale={lang} message={t('You already have a cover period. Saving adds a second one; overlapping days use the earlier one.', 'لديك فترة نيابة بالفعل. الحفظ يضيف فترة ثانية، والأيام المتداخلة تتبع الأقدم.')} />}
        <Switch label={t("I'm away now", 'أنا غائب الآن')} hint={t('Starts cover at once until the end date.', 'تبدأ النيابة فورًا حتى تاريخ الانتهاء.')} checked={ooo} onCheckedChange={setOoo} />
        <PersonPicker label={t('Deputy', 'النائب')} entries={dir} value={deputy} onValueChange={(v) => setDeputy(v as string | null)} exclude={[me]} locale={lang}
          eligibility={(e) => { const p = person(e.id); if (!p || p.status !== 'active') return { allowed: false, reason: t('Not active', 'غير نشط') }; if (p.teamId !== 't_fin') return { allowed: false, reason: t('Cannot decide Finance items', 'لا يبت في طلبات المالية') }; return { allowed: true }; }} />
        {(cannot || loop) && <InlineAlert tone="warning" message={loop ?? cannot} locale={lang} />}
        {ok && <p className="m-0 text-body-sm text-fg-secondary">{ok}</p>}
        <DateRangePicker legend={t('Cover period', 'فترة النيابة')} value={range} onValueChange={setRange} withZone zone={zone} onZoneChange={setZone}
          zones={[{ value: 'Asia/Riyadh', label: t('Riyadh', 'الرياض') }, { value: 'Asia/Dubai', label: t('Dubai', 'دبي') }]} min={new Date(Date.now() - 60e3)} locale={lang} state={ooo ? 'ready' : 'ready'} />
        <Field as="group" label={t('Which items', 'أي الطلبات')} locale={lang}>
          <Radio value={scope} onValueChange={(v) => setScope(v as Cover['scope'])}
            options={[{ value: 'all', label: t('All my items', 'كل طلباتي') }, { value: 'agents', label: t('Items from some agents', 'طلبات وكلاء محددين') }, { value: 'amount', label: t('Up to an amount', 'حتى مبلغ محدد') }]} />
        </Field>
        {scope === 'agents' && (
          <div className="flex flex-col gap-s2 ps-s5">
            {['a_invoice', 'a_close', 'a_expense', 'a_p2p'].map((a) => (
              <Checkbox key={a} label={names.agent(a)} checked={agents.includes(a)} onCheckedChange={(c) => setAgents((x) => (c ? [...x, a] : x.filter((y) => y !== a)))} />
            ))}
            <span className="text-caption text-fg-secondary">{t('Items from other agents stay with you.', 'تبقى طلبات الوكلاء الآخرين لديك.')}</span>
          </div>
        )}
        {scope === 'amount' && (
          <Field label={t('Up to', 'حتى')} hint={t('Larger items go to the next approver in the rules.', 'تذهب الطلبات الأكبر إلى المعتمد التالي وفق القواعد.')} locale={lang} className="ps-s5">
            <NumberInput value={max} onValueChange={setMax} format="money" locale={lang} min={0} />
          </Field>
        )}
        <Checkbox label={t('Move my waiting items too', 'نقل طلباتي المنتظرة أيضًا')} hint={t('Off: only new items go to your deputy.', 'عند الإيقاف: تذهب الطلبات الجديدة فقط إلى نائبك.')} checked={moveWaiting} onCheckedChange={(c) => setMoveWaiting(c === true)} />
      </div>
    </Sheet>
  );
}
