import { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  Button, CodeBlock, Dialog, Field, IdText, InlineAlert, ListRow, Money, PersonPicker, RelativeTime, Select, SegmentedControl, Sheet, StatusText, Switch, TextButton,
} from '@auton/ui';
import { useBi, useLang, useT } from '../../lib/i18n';
import { setChannel, setShareRole, share, unshare } from './api';
import type { Channel, ChannelId, Share } from './types';
import { PartHeader, useDraft } from './Editor';
import { AgentName, Section, useAct, useDirectory, useNames, useWords } from './ui';

/** Share (B14): who can use or edit it, what sharing grants, catalogue entry. */
export function SharePage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const act = useAct();
  const dir = useDirectory('both');
  const { a, canEdit } = useDraft();
  const [adding, setAdding] = useState(false);
  const [pick, setPick] = useState<string[]>([]);
  const [role, setRole] = useState<Share['role']>('user');
  const [remove, setRemove] = useState<Share | null>(null);
  const [entry, setEntry] = useState(false);
  const name = (s: Share) => (s.kind === 'org' ? t('Whole organisation', 'المنظمة كلها') : s.kind === 'group' ? n.group(s.id) : n.person(s.id));
  const reachText = { me: t('Only you', 'أنت فقط'), team: t(`Your team, ${n.team(a.teamId)}`, `فريقك، ${n.team(a.teamId)}`), groups: t('Named groups', 'مجموعات محددة'), org: t('Whole organisation', 'المنظمة كلها') }[a.reach];
  return (
    <>
      <PartHeader title={t('Share', 'المشاركة')} actions={canEdit && <Button variant="secondary" iconStart={Plus} onClick={() => setAdding(true)} data-open="share">{t('Share', 'مشاركة')}</Button>}>
        <p className="m-0 text-body-sm text-fg-secondary">{t(`Allowed reach: ${reachText}. Wider reach goes through Publish.`, `النطاق المسموح: ${reachText}. النطاق الأوسع عبر النشر.`)}</p>
      </PartHeader>
      {!a.liveVersion && <InlineAlert tone="neutral" locale={lang} message={t('People you add can use it once it is published.', 'يمكن لمن تضيفهم استخدامه بعد نشره.')} />}
      <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Shared with', 'مشارك مع')}>
        {a.shares.length === 0 && <li className="py-s4 text-body-sm text-fg-secondary">{t('Not shared yet.', 'لم يُشارك بعد.')}</li>}
        {a.shares.map((s) => (
          <ListRow key={s.id} locale={lang} title={name(s)} meta={[t('Added', 'أُضيف'), <RelativeTime key="t" date={s.at} locale={lang} tone="inherit" />]}
            trailing={canEdit
              ? <Select aria-label={t(`Role for ${name(s)}`, `دور ${name(s)}`)} value={s.role} onChange={(e) => act(() => setShareRole(a.id, s.id, e.target.value as Share['role']), t('Role changed.', 'تغيّر الدور.'))}>
                <option value="user">{t('Can use', 'يمكنه الاستخدام')}</option><option value="editor">{t('Can edit', 'يمكنه التعديل')}</option>
              </Select>
              : <span className="text-caption text-fg-secondary">{s.role === 'editor' ? t('Can edit', 'يمكنه التعديل') : t('Can use', 'يمكنه الاستخدام')}</span>}
            actions={canEdit && <TextButton tone="muted" onClick={() => setRemove(s)}>{t('Remove', 'إزالة')}</TextButton>} />
        ))}
      </ul>
      <Section title={t('Catalogue entry', 'بطاقة الفهرس')} id="entry">
        <div className="flex flex-wrap items-center justify-between gap-s3">
          <AgentName a={a} meta={bi(a.description)} />
          <TextButton onClick={() => setEntry(true)}>{t('Preview', 'معاينة')}</TextButton>
        </div>
      </Section>

      {adding && (
        <Sheet open onOpenChange={(o) => !o && setAdding(false)} locale={lang} title={t(`Share ${bi(a.name)}`, `مشاركة ${bi(a.name)}`)}
          footer={<><Button variant="ghost" onClick={() => setAdding(false)}>{t('Cancel', 'إلغاء')}</Button>
            <Button variant="primary" disabled={!pick.length} onClick={() => act(() => share(a.id, pick, role), t(`Shared with ${pick.length}.`, `شوركت مع ${pick.length}.`)).then(() => { setAdding(false); setPick([]); })}>{t('Share', 'مشاركة')}</Button></>}>
          <div className="flex flex-col gap-s5">
            <Field label={t('People or groups', 'أشخاص أو مجموعات')} locale={lang}>
              <PersonPicker kind="both" multiple entries={dir} value={pick} onValueChange={(v) => setPick(Array.isArray(v) ? v : v ? [v] : [])} exclude={a.shares.map((s) => s.id)} locale={lang} />
            </Field>
            <Field as="group" label={t('Role', 'الدور')} locale={lang}>
              <SegmentedControl value={role} onValueChange={(v) => setRole(v as Share['role'])} label={t('Role', 'الدور')} options={[{ value: 'user', label: t('Can use', 'يمكنه الاستخدام') }, { value: 'editor', label: t('Can edit', 'يمكنه التعديل') }]} />
            </Field>
            <ul className="m-0 flex list-disc flex-col gap-s2 ps-s5 text-body-sm">
              <li>{role === 'editor' ? t('They can change the draft. Publishing still needs the checks.', 'يمكنهم تعديل المسودة، ويبقى النشر مشروطًا بالفحوص.') : t('They can run it.', 'يمكنهم تشغيله.')}</li>
              <li>{t("It runs with each person's own access.", 'يعمل بصلاحيات كل شخص.')}</li>
              <li>{t('They may receive its approvals.', 'قد تصلهم طلبات اعتماده.')}</li>
            </ul>
          </div>
        </Sheet>
      )}
      {remove && (
        <Dialog open onOpenChange={(o) => !o && setRemove(null)} tone="danger" locale={lang} title={t(`Remove ${name(remove)}?`, `إزالة ${name(remove)}؟`)}
          description={remove.runsInProgress
            ? t(`${remove.runsInProgress} of their runs are in progress. They finish; no new runs start. Their decisions stay with the approvers.`, `لديهم ${remove.runsInProgress} عمليات جارية تكتمل، ولا تبدأ عمليات جديدة، وتبقى قراراتهم لدى المعتمدين.`)
            : t('They lose access at once.', 'يفقدون الوصول فورًا.')}
          confirmLabel={t('Remove access', 'إزالة الوصول')} onConfirm={() => act(() => unshare(a.id, remove.id), t('Access removed.', 'أُزيل الوصول.'))} />
      )}
      {entry && (
        <Sheet open onOpenChange={setEntry} locale={lang} title={t('How people see it', 'كيف يراه الآخرون')}>
          <div className="flex flex-col gap-s4">
            <AgentName a={a} size="md" />
            <p className="m-0 text-body" dir="auto">{bi(a.description)}</p>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-s4 gap-y-s2 text-body-sm">
              <dt className="text-fg-secondary">{t('Owner', 'المالك')}</dt><dd className="m-0">{n.person(a.owner.ownerId)}</dd>
              <dt className="text-fg-secondary">{t('Team', 'الفريق')}</dt><dd className="m-0">{n.team(a.teamId)}</dd>
              <dt className="text-fg-secondary">{t('Version', 'الإصدار')}</dt><dd className="m-0 tabular-nums">{a.liveVersion ?? t('Not published', 'غير منشور')}</dd>
            </dl>
          </div>
        </Sheet>
      )}
    </>
  );
}

/** Channels (B15): where it is reachable, version per channel, rollout, card previews, API. */
export function ChannelsPage() {
  const t = useT();
  const lang = useLang();
  const w = useWords();
  const n = useNames();
  const act = useAct();
  const { a, canEdit } = useDraft();
  const [preview, setPreview] = useState<ChannelId | null>(null);
  const versions = a.versions.filter((v) => v.state !== 'withdrawn').map((v) => v.v);
  const health = (c: Channel) => (!c.allowed ? <StatusText tone="muted">{t('Not allowed by admin', 'غير مسموح من المسؤول')}</StatusText>
    : c.health === 'disconnected' ? <StatusText tone="danger">{t('Disconnected', 'غير متصل')}</StatusText>
    : c.health === 'failing' ? <StatusText tone="warning">{t('Failing deliveries', 'تعثّر التسليم')}</StatusText>
    : c.on ? <StatusText tone="success">{t('On', 'مفعّل')}</StatusText> : <StatusText tone="muted">{t('Off', 'متوقف')}</StatusText>);
  const api = a.channels.find((c) => c.id === 'api');
  return (
    <>
      <PartHeader title={t('Channels', 'القنوات')} />
      {a.channels.some((c) => c.health === 'failing') && <InlineAlert tone="warning" locale={lang} message={t('Slack deliveries are failing. Messages wait in Auton and nothing is lost.', 'يتعثّر التسليم في Slack، وتنتظر الرسائل في Auton ولا يضيع شيء.')} />}
      <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Channels', 'القنوات')}>
        {a.channels.map((c) => (
          <li key={c.id} className="flex flex-col gap-s3 border-b border-default py-s4">
            <div className="flex flex-wrap items-center justify-between gap-s3">
              <span className="flex flex-col gap-s1">
                <span className="text-label text-fg-primary">{w.channel[c.id]}</span>
                {health(c)}
              </span>
              <span className="flex flex-wrap items-center gap-s4">
                {c.id !== 'auton' && c.id !== 'api' && c.allowed && <TextButton onClick={() => setPreview(c.id)}>{t('Card preview', 'معاينة البطاقة')}</TextButton>}
                {c.allowed && c.on && versions.length > 0 && (
                  <Select aria-label={t(`Version on ${w.channel[c.id]}`, `الإصدار على ${w.channel[c.id]}`)} value={c.version ?? a.liveVersion ?? ''} disabled={!canEdit}
                    onChange={(e) => act(() => setChannel(a.id, c.id, { version: e.target.value }), t('Version changed for this channel.', 'تغيّر إصدار هذه القناة.'))}>
                    {versions.map((v) => <option key={v} value={v}>{v}</option>)}
                  </Select>
                )}
                <Switch label={t('On', 'مفعّل')} aria-label={t(`${w.channel[c.id]} on`, `${w.channel[c.id]} مفعّل`)} checked={c.on} disabled={!canEdit || !c.allowed || c.id === 'auton'}
                  onCheckedChange={(on) => act(() => setChannel(a.id, c.id, { on }), on ? t('Channel on.', 'فُعّلت القناة.') : t('Channel off.', 'أُوقفت القناة.'))} />
              </span>
            </div>
            {c.needsApproval && <span className="text-caption text-fg-secondary">{t('Turning it on needs admin approval at publish.', 'تفعيلها يحتاج موافقة المسؤول عند النشر.')}</span>}
            {c.rollout && (
              <div className="flex flex-wrap items-center justify-between gap-s3">
                <span className="text-body-sm tabular-nums">{t(`${c.rollout.version} for ${n.group(c.rollout.groupId)} first: ${c.rollout.people} of ${c.rollout.of} people`, `${c.rollout.version} لـ${n.group(c.rollout.groupId)} أولًا: ${c.rollout.people} من ${c.rollout.of} أشخاص`)}</span>
                {canEdit && <TextButton tone="muted" onClick={() => act(() => setChannel(a.id, c.id, { rollout: null }), t('Rollout stopped. Everyone stays on the channel version.', 'أُوقف الطرح، ويبقى الجميع على إصدار القناة.'))}>{t('Stop rollout', 'إيقاف الطرح')}</TextButton>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {api?.on && (
        <Section title="API" id="api">
          <div className="flex flex-wrap items-center gap-s3"><span className="text-body-sm text-fg-secondary">{t('Address', 'العنوان')}</span><IdText value={`https://api.auton.sa/v1/agents/${a.id}/runs`} copyable locale={lang} /></div>
          <CodeBlock language="json" title={t('Input schema', 'مخطط المدخلات')} locale={lang} code={JSON.stringify({ type: 'object', required: a.inputs.filter((i) => i.required).map((i) => i.name), properties: Object.fromEntries(a.inputs.map((i) => [i.name, { type: i.type === 'number' ? 'number' : 'string' }])) }, null, 2)} />
          <p className="m-0 text-caption text-fg-tertiary">{t('Callers need a key from an admin. Each call runs as the key holder.', 'يحتاج المتصلون مفتاحًا من المسؤول، ويعمل كل طلب بصلاحيات حامل المفتاح.')}</p>
        </Section>
      )}
      {preview && (
        <Sheet open onOpenChange={(o) => !o && setPreview(null)} locale={lang} title={t(`${w.channel[preview]} card`, `بطاقة ${w.channel[preview]}`)} meta={t('Example decision', 'قرار نموذجي')}>
          <div className="flex flex-col gap-s3 border-b border-default pb-s4">
            <AgentName a={a} />
            <p className="m-0 text-label">{t('Approve payment batch PB-0412 for Al Noor Trading', 'اعتماد دفعة السداد PB-0412 لمؤسسة النور التجارية')}</p>
            <p className="m-0 text-body-sm text-fg-secondary"><Money amount={412880} locale={lang} />{t(' · 38 invoices · due tomorrow', ' · 38 فاتورة · يستحق غدًا')}</p>
            <div className="flex flex-wrap gap-s3">
              {preview === 'email'
                ? <Button variant="primary" size="sm">{t('Open in Auton', 'فتح في Auton')}</Button>
                : <><Button variant="primary" size="sm">{t('Approve', 'اعتماد')}</Button><Button variant="secondary" size="sm">{t('Decline', 'رفض')}</Button><Button variant="ghost" size="sm">{t('Open in Auton', 'فتح في Auton')}</Button></>}
            </div>
          </div>
          <p className="m-0 mt-s4 text-caption text-fg-tertiary">{preview === 'email' ? t('Email cannot take decisions. It links to the packet.', 'لا يُتخذ القرار من البريد، بل يربط بالحزمة.') : t('High risk decisions open in Auton to confirm.', 'تُفتح القرارات عالية المخاطر في Auton للتأكيد.')}</p>
        </Sheet>
      )}
    </>
  );
}
