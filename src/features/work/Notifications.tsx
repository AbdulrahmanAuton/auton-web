import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import {
  Button, Checkbox, Divider, Dot, Field, InlineAlert, Input, Link, ListRow, PageHeader, Radio, RelativeTime, SegmentedControl, Select,
  PHONE, StatusText, Switch, Tabs, TextButton, useMediaQuery, useToast,
} from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { deliveryIssues, getPrefs, listNotices, markAllRead, savePrefs } from './api';
import { DECISIONS } from './fixtures';
import { channelName, Page, useMe, useNames, useRefresh, useRiskWord } from './shared';
import type { Channel, Notice, Prefs } from './types';

/** M9: notices in Auton, where and when the person hears (channels, quiet hours), and the cards channels carry (S6). */
export function NotificationsScreen() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'notices';
  return (
    <Page title={t('Notifications', 'الإشعارات')} width="reading">
      <PageHeader title={t('Notifications', 'الإشعارات')} />
      <Tabs className="mt-s6" label={t('Notification sections', 'أقسام الإشعارات')} value={tab} onValueChange={(v) => setParams(v === 'notices' ? {} : { tab: v }, { replace: true })}
        items={[{ value: 'notices', label: t('Notices', 'الإشعارات') }, { value: 'settings', label: t('Preferences', 'التفضيلات') }, { value: 'cards', label: t('Decision cards', 'بطاقات القرار') }]} />
      <div className="pt-s5">
        {tab === 'notices' ? <Notices /> : tab === 'settings' ? <Preferences /> : <Cards />}
      </div>
    </Page>
  );
}

function Notices() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const me = useMe();
  const refresh = useRefresh();
  const [, setParams] = useSearchParams();
  const q = useApi(['notices', me], () => listNotices(me));
  const issues = useApi(['delivery', me], () => deliveryIssues(me));
  const groupOf = (iso: string) => {
    const d = new Date(iso); const s = new Date(); s.setHours(0, 0, 0, 0);
    return d.getTime() >= s.getTime() ? 'today' : d.getTime() >= s.getTime() - 86400e3 ? 'yesterday' : 'earlier';
  };
  const labels: Record<string, string> = { today: t('Today', 'اليوم'), yesterday: t('Yesterday', 'أمس'), earlier: t('Earlier', 'أقدم') };
  const channelsLine = (n: Notice) => n.channels.map((c) => bi(channelName(c))).join(t(' and ', ' و'));
  return (
    <div className="flex flex-col gap-s5">
      {issues.data?.map((i) => (
        <InlineAlert key={i.channel} tone="warning" locale={lang}
          message={t(`${bi(channelName(i.channel))} could not deliver ${i.count} notices. Sent by ${bi(channelName(i.fallback)).toLowerCase()}.`, `تعذّر على ${bi(channelName(i.channel))} توصيل ${i.count} إشعارات، فأُرسلت عبر ${bi(channelName(i.fallback))}.`)}
          action={{ label: t('Check channels', 'مراجعة القنوات'), onSelect: () => setParams({ tab: 'settings' }, { replace: true }) }} />
      ))}
      <Async q={q} what={{ en: 'notifications', ar: 'الإشعارات' }} isEmpty={(d) => d.length === 0}
        empty={{ kind: 'cleared', title: t('No notifications', 'لا إشعارات'), description: t('Decisions, reminders and run results arrive here.', 'تصل هنا القرارات والتذكيرات ونتائج التشغيل.') }}>
        {(list) => (
          <div className="flex flex-col gap-s5">
            <div className="flex items-center justify-between">
              <span className="text-label text-fg-secondary tabular-nums">{t(`${list.filter((n) => n.unread).length} unread`, `${list.filter((n) => n.unread).length} غير مقروءة`)}</span>
              <TextButton tone="muted" disabled={!list.some((n) => n.unread)} onClick={async () => { await markAllRead(me); await refresh('notices'); }}>{t('Mark all read', 'تعليم الكل كمقروء')}</TextButton>
            </div>
            {(['today', 'yesterday', 'earlier'] as const).map((g) => {
              const items = list.filter((n) => groupOf(n.at) === g);
              if (!items.length) return null;
              return (
                <section key={g} aria-labelledby={`ng-${g}`} className="flex flex-col gap-s1">
                  <h2 id={`ng-${g}`} className="m-0 pb-s1 text-label font-normal text-fg-secondary">{labels[g]}</h2>
                  <ul className="m-0 flex list-none flex-col gap-s1 p-0">
                    {items.map((n) => (
                      <ListRow key={n.id} locale={lang} href={n.href}
                        leading={<span className="flex w-2 items-center">{n.unread && <Dot tone="neutral" size="md" />}</span>}
                        title={bi(n.title)}
                        meta={[...(n.detail ? [bi(n.detail)] : []), n.heldQuietHours ? t('Held during quiet hours', 'أُجّل خلال ساعات الهدوء') : t(`In ${channelsLine(n)}`, `عبر ${channelsLine(n)}`)]}
                        trailing={<RelativeTime date={n.at} locale={lang} />}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </Async>
    </div>
  );
}

function Preferences() {
  const t = useT();
  const lang = useLang();
  const me = useMe();
  const q = useApi(['prefs', me], () => getPrefs(me));
  return (
    <Async q={q} what={{ en: 'preferences', ar: 'التفضيلات' }}>{(p) => <PrefsForm initial={p} me={me} lang={lang} t={t} />}</Async>
  );
}

function PrefsForm({ initial, me, lang, t }: { initial: Prefs; me: string; lang: 'en' | 'ar'; t: (en: string, ar: string) => string }) {
  const bi = useBi();
  const toast = useToast();
  const [p, setP] = useState(initial);
  const [status, setStatus] = useState<Record<string, { text: string; tone: 'neutral' | 'success' | 'danger' }>>({});
  useEffect(() => setP(initial), [initial]);

  const save = async (next: Prefs, key: string) => {
    const prev = p;
    setP(next);
    setStatus((s) => ({ ...s, [key]: { text: t('Saving', 'جارٍ الحفظ'), tone: 'neutral' } }));
    try {
      await savePrefs(me, next);
      setStatus((s) => ({ ...s, [key]: { text: t('Saved', 'حُفظ'), tone: 'success' } }));
      toast.show({ tone: 'success', message: t('Saved.', 'حُفظ.') });
    } catch {
      setP(prev);
      setStatus((s) => ({ ...s, [key]: { text: t('Not saved. Try again', 'لم يُحفظ. حاول مجددًا'), tone: 'danger' } }));
    }
  };
  const chRow = (c: Channel) => {
    const ch = p.channels[c];
    const label = bi(channelName(c)) === 'Auton' ? t('In Auton', 'في Auton') : bi(channelName(c));
    if (!ch.available) return <div key={c} className="flex items-center justify-between gap-s3 py-s2"><span className="text-body-sm text-fg-primary">{label}</span><span className="text-body-sm text-fg-secondary">{ch.reason ? bi(ch.reason) : ''}</span></div>;
    return (
      <Switch key={c} label={label} checked={ch.on} disabled={c === 'auton'}
        hint={c === 'auton' ? t('Always on', 'مفعّل دائمًا') : ch.account ? t(`Linked as ${ch.account}`, `مرتبط باسم ${ch.account}`) : undefined}
        statusText={status[c]?.text} statusTone={status[c]?.tone}
        onCheckedChange={(v) => save({ ...p, channels: { ...p.channels, [c]: { ...ch, on: v } } }, c)} />
    );
  };
  const ev = (k: keyof Prefs['events'], en: string, ar: string, hint?: string) => (
    <Checkbox key={k} label={t(en, ar)} hint={hint} checked={p.events[k]} onCheckedChange={(v) => save({ ...p, events: { ...p.events, [k]: v === true } }, k)} />
  );
  const section = (id: string, title: string, children: ReactNode) => (
    <section aria-labelledby={id} className="flex flex-col gap-s3">
      <h2 id={id} className="m-0 font-display text-heading text-fg-primary">{title}</h2>
      {children}
    </section>
  );
  return (
    <div className="flex flex-col">
      {section('pf-where', t('Where', 'أين'), <div className="flex flex-col gap-s2">{(['auton', 'email', 'teams', 'slack'] as Channel[]).map(chRow)}</div>)}
      <Divider />
      {section('pf-what', t('What', 'ماذا'), (
        <div className="flex flex-col gap-s3">
          {ev('decision', 'A decision waits for me', 'قرار بانتظاري')}
          <div className="flex flex-wrap items-center gap-s3">
            {ev('reminder', 'Reminder before it is due', 'تذكير قبل الاستحقاق')}
            <Select aria-label={t('Reminder lead time', 'وقت التذكير')} value={p.reminderLead} disabled={!p.events.reminder} onChange={(e) => save({ ...p, reminderLead: e.target.value as Prefs['reminderLead'] }, 'lead')}>
              <option value="1h">{t('1 hour before', 'قبل ساعة')}</option><option value="4h">{t('4 hours before', 'قبل 4 ساعات')}</option><option value="1d">{t('1 day before', 'قبل يوم')}</option>
            </Select>
          </div>
          {ev('escalated', 'An item is escalated', 'تصعيد طلب')}
          {ev('runDone', 'A run I started finishes', 'اكتمال تشغيل بدأته')}
          {ev('runFailed', 'A run fails or needs my input', 'فشل تشغيل أو حاجته إلى مدخلاتي')}
          {ev('cover', 'Cover periods start or end', 'بدء فترة النيابة أو انتهاؤها')}
          {ev('ownerAlerts', 'Changes to agents I own', 'تغييرات على وكلائي')}
        </div>
      ))}
      <Divider />
      {section('pf-low', t('Low-risk updates', 'التحديثات منخفضة المخاطر'), (
        <Radio aria-label={t('Low-risk updates', 'التحديثات منخفضة المخاطر')} value={p.lowRisk} onValueChange={(v) => save({ ...p, lowRisk: v as Prefs['lowRisk'] }, 'low')}
          options={[{ value: 'digest', label: t('Daily digest at 08:00', 'ملخص يومي الساعة 08:00') }, { value: 'each', label: t('Each one', 'كل تحديث على حدة') }]} />
      ))}
      <Divider />
      {section('pf-repeat', t('Repeats', 'التكرار'), (
        <Field label={t('At most one notice per item every', 'إشعار واحد على الأكثر لكل طلب كل')} locale={lang}>
          <Select value={p.repeatWindow} onChange={(e) => save({ ...p, repeatWindow: e.target.value as Prefs['repeatWindow'] }, 'repeat')}>
            <option value="30m">{t('30 minutes', '30 دقيقة')}</option><option value="1h">{t('1 hour', 'ساعة')}</option><option value="4h">{t('4 hours', '4 ساعات')}</option>
          </Select>
        </Field>
      ))}
      <Divider />
      {section('pf-quiet', t('Quiet hours', 'ساعات الهدوء'), (
        <div className="flex flex-col gap-s4">
          <Switch label={t('Hold notices during quiet hours', 'تأجيل الإشعارات خلال ساعات الهدوء')} hint={t('Items that would pass their due time still reach you.', 'تصلك الطلبات التي سيفوت موعدها رغم ذلك.')}
            checked={p.quiet.on} statusText={status.quiet?.text} statusTone={status.quiet?.tone} onCheckedChange={(v) => save({ ...p, quiet: { ...p.quiet, on: v } }, 'quiet')} />
          {p.quiet.on && (
            <div className="grid gap-s4 min-[720px]:grid-cols-3">
              <Field label={t('From', 'من')} locale={lang}><Input dir="ltr" inputMode="numeric" value={p.quiet.from} onChange={(e) => setP({ ...p, quiet: { ...p.quiet, from: e.target.value } })} onBlur={() => save(p, 'quiet')} /></Field>
              <Field label={t('To', 'إلى')} locale={lang}><Input dir="ltr" inputMode="numeric" value={p.quiet.to} onChange={(e) => setP({ ...p, quiet: { ...p.quiet, to: e.target.value } })} onBlur={() => save(p, 'quiet')} /></Field>
              <Field label={t('Time zone', 'المنطقة الزمنية')} locale={lang}>
                <Select value={p.quiet.zone} onChange={(e) => save({ ...p, quiet: { ...p.quiet, zone: e.target.value } }, 'quiet')}>
                  <option value="Asia/Riyadh">{t('Riyadh', 'الرياض')}</option><option value="Asia/Dubai">{t('Dubai', 'دبي')}</option><option value="Europe/London">{t('London', 'لندن')}</option>
                </Select>
              </Field>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** decide-from-teams-slack-email: how a decision looks where people work. The inbox stays the source of truth. */
function Cards() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const names = useNames();
  const risk = useRiskWord();
  const [params, setParams] = useSearchParams();
  const ids = ['d_cn981', 'd_4471', 'd_pb118'];
  const id = ids.includes(params.get('item') ?? '') ? params.get('item')! : 'd_4471';
  const [state, setState] = useState('ready');
  const [channel, setChannel] = useState('teams');
  const d = DECISIONS.find((x) => x.id === id)!;
  const high = d.risk === 'high';
  const fmtMoney = (n: number) => (lang === 'ar' ? `${n.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س` : `SAR ${n.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  const due = new Date(d.dueAt).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });
  const result = state === 'approved' ? t('Approved by you at 10:14. Undo in Auton', 'اعتمدته الساعة 10:14. للتراجع افتح Auton')
    : state === 'conflict' ? t('Lama approved this at 10:12. Your decision was not applied.', 'اعتمدته لمى الساعة 10:12. لم يُطبَّق قرارك.')
      : state === 'stale' ? t('The data changed. Review the refreshed item in Auton.', 'تغيّرت البيانات. راجع الطلب المحدث في Auton.') : null;

  const phone = useMediaQuery(PHONE);
  const states = [{ value: 'ready', label: t('Waiting', 'بانتظارك') }, { value: 'approved', label: t('Approved', 'معتمد') }, { value: 'conflict', label: t('Decided elsewhere', 'بُتّ فيه في مكان آخر') }, { value: 'stale', label: t('Changed', 'تغيّر') }];

  const facts: [string, string][] = [
    ...(d.impact != null ? [[t('Amount', 'المبلغ'), fmtMoney(d.impact)] as [string, string]] : []),
    [t('Risk', 'المخاطر'), risk(d.risk)],
    [t('Due', 'الاستحقاق'), `${due} ${t('Riyadh', 'بتوقيت الرياض')}`],
    [t('Undo', 'التراجع'), d.undo.available ? t(`Can be undone for ${d.undo.window ? bi(d.undo.window) : ''}`, `يمكن التراجع خلال ${d.undo.window ? bi(d.undo.window) : ''}`) : t("Can't be undone", 'لا يمكن التراجع')],
  ];

  return (
    <div className="flex flex-col gap-s5">
      <div className="flex flex-wrap items-end gap-s4">
        <Field label={t('Item', 'الطلب')} locale={lang}>
          <Select value={id} onChange={(e) => setParams({ tab: 'cards', item: e.target.value }, { replace: true })}>
            {ids.map((x) => { const dx = DECISIONS.find((y) => y.id === x)!; return <option key={x} value={x}>{`${bi(dx.title)} · ${risk(dx.risk)}`}</option>; })}
          </Select>
        </Field>
        {phone ? (
          <Field label={t('Card state', 'حالة البطاقة')} locale={lang}>
            <Select value={state} onChange={(e) => setState(e.target.value as typeof state)}>
              {states.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </Field>
        ) : <SegmentedControl label={t('Card state', 'حالة البطاقة')} value={state} onValueChange={setState} size="sm" options={states} />}
      </div>
      <Tabs label={t('Channel', 'القناة')} value={channel} onValueChange={setChannel} items={[{ value: 'teams', label: 'Teams' }, { value: 'slack', label: 'Slack' }, { value: 'email', label: t('Email', 'البريد') }]} />

      {/* A picture of another product's surface: the one tinted area on this page. */}
      <figure className="m-0 flex flex-col gap-s3 rounded-lg bg-sunken p-s5" aria-label={t(`${channel} card preview`, `معاينة بطاقة ${channel}`)}>
        {channel === 'email' && (
          <div className="flex flex-col gap-s1 border-b border-default pb-s3 text-body-sm">
            <span><span className="text-fg-tertiary">{t('Subject', 'الموضوع')} </span>{t(`Decide by ${due}: ${bi(d.title)}`, `للبت قبل ${due}: ${bi(d.title)}`)}</span>
            <span className="text-fg-tertiary">{t(`${names.agent(d.agentId)} prepared it`, `أعدّه ${names.agent(d.agentId)}`)}</span>
          </div>
        )}
        <strong className="text-body font-medium text-fg-primary" dir="auto">{bi(d.title)}</strong>
        <span className="text-body-sm text-fg-secondary">{t(`${names.agent(d.agentId)} (owner ${names.person('p_sara')}) prepared this.`, `أعدّ هذا ${names.agent(d.agentId)} (المالكة ${names.person('p_sara')}).`)}</span>
        <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-s4 gap-y-s1 text-body-sm">
          {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-fg-tertiary">{k}</dt><dd className="m-0 tabular-nums">{v}</dd></div>)}
        </dl>
        {d.evidence[0] && (
          <p className="m-0 text-body-sm">{d.evidence[0].passage ? bi(d.evidence[0].passage) : ''} <Link href={`/inbox/${d.id}?source=${d.evidence[0].id}`}>{t('Open source', 'فتح المصدر')}</Link></p>
        )}
        {d.evidence.length > 1 && <span className="text-caption text-fg-tertiary">{t(`${d.evidence.length - 1} more sources in Auton`, `${d.evidence.length - 1} مصادر أخرى في Auton`)}</span>}
        {result ? (
          <p className="m-0 text-body-sm text-fg-primary" role="status">{result}</p>
        ) : high ? (
          <div className="flex flex-col gap-s2">
            <span className="text-body-sm text-fg-secondary">{t('High risk items are decided in Auton.', 'تُعتمد الطلبات عالية المخاطر في Auton.')}</span>
            <div><Button variant="secondary" size="sm" onClick={() => {}}>{t('Open in Auton', 'افتح في Auton')}</Button></div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-s2">
            <Button variant="secondary" size="sm">{channel === 'email' ? t('Approve in Auton', 'اعتماد في Auton') : t('Approve', 'اعتماد')}</Button>
            <Button variant="ghost" size="sm">{t('Decline', 'رفض')}</Button>
            <Button variant="ghost" size="sm">{t('Open in Auton', 'افتح في Auton')}</Button>
          </div>
        )}
        <span className="text-caption text-fg-tertiary"><bdi dir="ltr">{d.id}</bdi>{channel === 'email' ? t('. Buttons open a confirmation page; nothing acts on opening a link.', '. تفتح الأزرار صفحة تأكيد، ولا يُنفَّذ شيء بمجرد فتح الرابط.') : ''}</span>
      </figure>
      {state === 'ready' && !high && <StatusText>{t('Edit then approve, Ask for more and Take over open Auton.', 'التعديل ثم الاعتماد وطلب المزيد وتولي المهمة تُفتح في Auton.')}</StatusText>}
    </div>
  );
}
