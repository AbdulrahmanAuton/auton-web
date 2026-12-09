import { useState } from 'react';
import { Mail, MessageSquare, MessagesSquare } from 'lucide-react';
import {
  Avatar, Button, DataTable, Dialog, EmptyState, Field, Icon, Input, ListRow, RelativeTime, StatusText, TextButton, useToast, type DataTableColumn,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { person } from '../../api/fixtures/people';
import { ApiError } from '../../api/mock';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import * as api from './api';
import type { Channel, FailedDelivery } from './types';
import { Block, ReadOnlyNote, SettingsPage, useAccess, useInvalidate } from './ui';
import { LIST } from './shared';

/** Channel names stay as the product calls them; Email is a word, so it is translated. */
const cn = (c: { id: string; name: string }, t: (en: string, ar: string) => string) => (c.id === 'email' ? t('Email', 'البريد الإلكتروني') : c.name);

const ICON = { teams: MessagesSquare, slack: MessageSquare, email: Mail };

/** A11.2, A11.3 (D6 stand-in: Teams, Slack and email at launch). */
export function ChannelsSettings() {
  const t = useT();
  const q = useApi(['settings', 'channels'], api.getChannels);
  return (
    <SettingsPage id="channels" title={t('Channels', 'القنوات')} loading={q.isLoading}
      facts={q.data ? [
        { label: t('Connected', 'متصلة'), value: `${q.data.channels.filter((c) => c.status === 'connected').length} / ${q.data.channels.length}`, numeric: true },
        { label: t('Failed this week', 'تعذّر تسليمها هذا الأسبوع'), value: String(q.data.failed.length), numeric: true },
        { label: t('When delivery fails', 'عند تعذّر التسليم'), value: t('In Auton and by email', 'في أوتون وبالبريد') },
      ] : undefined}
    >
      <Async q={q} what={{ en: 'channels', ar: 'القنوات' }} isEmpty={(d) => d.channels.length === 0}
        empty={{ kind: 'first-use', title: t('No channels yet.', 'لا توجد قنوات بعد.'), description: t('People get items in Auton until a channel is connected.', 'يتلقى الأشخاص العناصر في أوتون حتى تُربط قناة.') }}>
        {(d) => <Body channels={d.channels} failed={d.failed} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ channels, failed }: { channels: Channel[]; failed: FailedDelivery[] }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('channels');
  const canEdit = access.mode === 'edit';
  const [connecting, setConnecting] = useState<Channel | null>(null);

  const cols: DataTableColumn<FailedDelivery>[] = [
    { id: 'item', header: t('Item', 'العنصر'), cell: (r) => bi(r.item), list: 'title' },
    { id: 'person', header: t('Person', 'الشخص'), cell: (r) => <span className="inline-flex items-center gap-s2"><Avatar size="sm" name={bi(person(r.personId)?.name ?? '')} decorative />{bi(person(r.personId)?.name ?? '')}</span>, list: 'meta' },
    { id: 'reason', header: t('Why it failed', 'سبب التعذّر'), cell: (r) => <StatusText tone="warning" dot={false}>{bi(r.reason)}</StatusText>, list: 'meta' },
    { id: 'via', header: t('Delivered instead', 'سُلّم بدلًا من ذلك'), cell: (r) => r.deliveredVia.map((v) => (v === 'auton' ? t('In Auton', 'في أوتون') : t('Email', 'البريد'))).join(t(', ', '، ')), priority: 'low', list: 'none' },
    { id: 'at', header: t('When', 'الوقت'), cell: (r) => <RelativeTime date={r.at} locale={lang} />, sortValue: (r) => r.at, align: 'end', list: 'trailing' },
  ];

  return (
    <>
      <ReadOnlyNote access={access} />
      <Block first title={t('Where people get items', 'أين يتلقى الأشخاص العناصر')}>
        <ul className={LIST}>
          {channels.map((c) => (
            <ListRow
              key={c.id} locale={lang}
              leading={<Icon icon={ICON[c.id]} size="md" className="text-fg-secondary" />}
              title={cn(c, t)}
              meta={[
                c.detail ? bi(c.detail) : t('Not connected', 'غير متصلة'),
                c.status === 'connected' ? t(`${c.deliveries7d.toLocaleString('en-US')} sent this week`, `أُرسل ${c.deliveries7d.toLocaleString('en-US')} هذا الأسبوع`) : undefined,
              ].filter(Boolean)}
              trailing={(
                <span className="inline-flex items-center gap-s4">
                  {c.status === 'connected'
                    ? <StatusText tone="success">{t('Connected', 'متصلة')}</StatusText>
                    : <StatusText tone="muted">{t('Not connected', 'غير متصلة')}</StatusText>}
                  {canEdit && c.status !== 'connected' && <Button size="sm" variant="secondary" onClick={() => setConnecting(c)}>{t(`Connect ${cn(c, t)}`, `ربط ${cn(c, t)}`)}</Button>}
                  {canEdit && c.status === 'connected' && c.id !== 'email' && <DisconnectButton channel={c} />}
                </span>
              )}
            />
          ))}
        </ul>
      </Block>

      <Block title={t('Failed deliveries', 'تسليم متعذّر')}>
        <DataTable
          label={t('Failed deliveries', 'تسليم متعذّر')} columns={cols} rows={failed} getRowId={(r) => r.id} rowLabel={(r) => bi(r.item)}
          density="compact" defaultSort={{ id: 'at', direction: 'desc' }} locale={lang}
          empty={<EmptyState kind="cleared" title={t('Every item was delivered.', 'سُلّمت كل العناصر.')} locale={lang} headingLevel={3} />}
        />
      </Block>

      {connecting && <ConnectDialog channel={connecting} onClose={() => setConnecting(null)} />}
    </>
  );
}

function DisconnectButton({ channel }: { channel: Channel }) {
  const t = useT();
  const lang = useLang();
  const toast = useToast();
  const invalidate = useInvalidate();
  return (
    <Dialog
      tone="danger" locale={lang}
      trigger={<TextButton tone="muted">{t('Disconnect', 'فصل')}</TextButton>}
      title={t(`Disconnect ${cn(channel, t)}?`, `فصل ${cn(channel, t)}؟`)}
      description={t('Items go to Auton and email instead. Reconnect at any time.', 'تذهب العناصر إلى أوتون والبريد بدلًا منها، ويمكن إعادة الربط في أي وقت.')}
      confirmLabel={t(`Disconnect ${cn(channel, t)}`, `فصل ${cn(channel, t)}`)}
      onConfirm={async () => { await api.disconnectChannel(channel.id); invalidate(); toast.show({ message: t(`${cn(channel, t)} disconnected.`, `فُصلت ${cn(channel, t)}.`) }); }}
    />
  );
}

/** Connect, test, show the error and try again (A11 flow). */
function ConnectDialog({ channel, onClose }: { channel: Channel; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const toast = useToast();
  const invalidate = useInvalidate();
  const { has } = useSession();
  const [workspace, setWorkspace] = useState('riyadhfinance.slack.com');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const test = async () => {
    setBusy(true); setError(null);
    try {
      await api.testChannel(channel.id, workspace);
      invalidate();
      toast.show({ tone: 'success', message: t(`${cn(channel, t)} connected. Test message delivered.`, `رُبطت ${cn(channel, t)} ووصلت رسالة الاختبار.`) });
      onClose();
    } catch (e) {
      setError(e instanceof ApiError && !/\.slack\.com$/.test(workspace.trim())
        ? t('Enter the workspace address, like name.slack.com.', 'أدخل عنوان مساحة العمل، مثل name.slack.com.')
        : t('Slack did not accept the connection: the Auton app is not approved in this workspace. Ask your Slack admin to approve it, then test again.', 'لم تقبل Slack الربط لأن تطبيق أوتون غير معتمد في مساحة العمل هذه. اطلب من مسؤول Slack اعتماده ثم أعد الاختبار.'));
    } finally { setBusy(false); }
  };
  return (
    <Dialog
      open onOpenChange={(o) => { if (!o) onClose(); }} locale={lang}
      title={t(`Connect ${cn(channel, t)}`, `ربط ${cn(channel, t)}`)}
      description={t('Auton sends a test message before saving.', 'يرسل أوتون رسالة اختبار قبل الحفظ.')}
      footer={(
        <div className="flex flex-wrap justify-end gap-s3">
          <Button variant="secondary" onClick={onClose}>{t('Cancel', 'إلغاء')}</Button>
          <Button variant="primary" loading={busy} disabled={!has('admin')} onClick={test}>{busy ? t('Testing', 'جارٍ الاختبار') : t('Test and connect', 'اختبار وربط')}</Button>
        </div>
      )}
    >
      <Field label={t('Workspace address', 'عنوان مساحة العمل')} error={error ?? undefined} locale={lang}>
        <Input dir="ltr" value={workspace} onChange={(e) => setWorkspace(e.target.value)} />
      </Field>
    </Dialog>
  );
}
