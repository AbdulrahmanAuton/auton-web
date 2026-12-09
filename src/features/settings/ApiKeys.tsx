import { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  Avatar, Button, DataTable, Dialog, EmptyState, Field, IdText, InlineAlert, Input, RelativeTime, Select, StatusText, useToast, type DataTableColumn,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { PEOPLE, person } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { ApiKey, Webhook } from './types';
import { Block, ReadOnlyNote, SettingsPage, useAccess, useInvalidate } from './ui';

const SCOPES: { id: string; label: Bi }[] = [
  { id: 'run_invoice', label: { en: 'Start runs: Invoice matcher', ar: 'بدء التشغيل: مطابقة الفواتير' } },
  { id: 'run_tickets', label: { en: 'Start runs: Ticket triage', ar: 'بدء التشغيل: فرز التذاكر' } },
  { id: 'read_runs', label: { en: 'Read runs and spend', ar: 'قراءة عمليات التشغيل والإنفاق' } },
  { id: 'read_ledger', label: { en: 'Read the ledger', ar: 'قراءة السجل' } },
];

/** P11.8, P11.11: API keys and webhooks, each with an owner, scope and end date; create, rotate, revoke. */
export function ApiKeysSettings() {
  const t = useT();
  const { has } = useSession();
  const access = useAccess('api_keys');
  const q = useApi(['settings', 'keys'], api.getKeys);
  const [creating, setCreating] = useState(false);
  return (
    <SettingsPage id="api_keys" title={t('API keys and webhooks', 'مفاتيح API وخطافات الويب')} loading={q.isLoading}
      actions={access.mode === 'edit' && has('admin') ? <Button variant="primary" iconStart={Plus} onClick={() => setCreating(true)}>{t('Create API key', 'إنشاء مفتاح API')}</Button> : undefined}
      facts={q.data ? [
        { label: t('Active keys', 'المفاتيح الفعّالة'), value: String(q.data.keys.filter((k) => k.status === 'active' || k.status === 'expiring').length), numeric: true },
        { label: t('Expiring in 30 days', 'تنتهي خلال 30 يومًا'), value: String(q.data.keys.filter((k) => k.status === 'expiring').length), numeric: true },
        { label: t('Webhooks', 'خطافات الويب'), value: String(q.data.webhooks.length), numeric: true },
      ] : undefined}
    >
      <ReadOnlyNote access={access} />
      <Async q={q} what={{ en: 'API keys', ar: 'مفاتيح API' }}>
        {(d) => <Body keys={d.keys} webhooks={d.webhooks} canEdit={access.mode === 'edit' && has('admin')} onCreate={() => setCreating(true)} />}
      </Async>
      {creating && <CreateDialog onClose={() => setCreating(false)} />}
    </SettingsPage>
  );
}

function Body({ keys, webhooks, canEdit, onCreate }: { keys: ApiKey[]; webhooks: Webhook[]; canEdit: boolean; onCreate: () => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const toast = useToast();
  const invalidate = useInvalidate();
  const [secret, setSecret] = useState<{ name: string; value: string } | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const owner = (id: string) => <span className="inline-flex items-center gap-s2"><Avatar size="sm" name={bi(person(id)?.name ?? '')} decorative />{bi(person(id)?.name ?? '')}</span>;
  const status = (k: ApiKey) => ({
    active: <StatusText tone="success">{t('Active', 'فعّال')}</StatusText>,
    expiring: <StatusText tone="warning">{t('Expires soon', 'قارب على الانتهاء')}</StatusText>,
    revoked: <StatusText tone="muted">{t('Revoked', 'مُلغى')}</StatusText>,
    expired: <StatusText tone="danger">{t('Expired', 'منتهٍ')}</StatusText>,
  }[k.status]);
  const kCols: DataTableColumn<ApiKey>[] = [
    { id: 'name', header: t('Key', 'المفتاح'), cell: (k) => <span className="flex flex-col"><span>{k.name}</span><IdText value={k.prefix} locale={lang} copyable={false} /></span>, sortValue: (k) => k.name, list: 'title' },
    { id: 'owner', header: t('Owner', 'المالك'), cell: (k) => owner(k.ownerId), list: 'meta' },
    { id: 'scope', header: t('Scope', 'النطاق'), cell: (k) => bi(k.scope), priority: 'low', list: 'none' },
    { id: 'ends', header: t('Ends', 'ينتهي'), cell: (k) => <RelativeTime date={k.endsAt} locale={lang} />, sortValue: (k) => k.endsAt, list: 'meta' },
    { id: 'used', header: t('Last used', 'آخر استخدام'), cell: (k) => <RelativeTime date={k.lastUsed} locale={lang} />, priority: 'low', list: 'none' },
    { id: 'status', header: t('Status', 'الحالة'), cell: status, list: 'trailing' },
  ];
  const wCols: DataTableColumn<Webhook>[] = [
    { id: 'url', header: t('Address', 'العنوان'), cell: (w) => <bdi dir="ltr" className="break-all">{w.url}</bdi>, list: 'title' },
    { id: 'events', header: t('Events', 'الأحداث'), cell: (w) => bi(w.events), list: 'meta' },
    { id: 'owner', header: t('Owner', 'المالك'), cell: (w) => owner(w.ownerId), priority: 'low', list: 'none' },
    { id: 'ends', header: t('Ends', 'ينتهي'), cell: (w) => <RelativeTime date={w.endsAt} locale={lang} />, list: 'none' },
    { id: 'status', header: t('Status', 'الحالة'), list: 'trailing', cell: (w) => w.status === 'failing'
      ? <StatusText tone="danger">{t(`Failing: ${w.failures} deliveries`, `متعطل: ${w.failures} محاولات تسليم`)}</StatusText>
      : <StatusText tone="success">{t('Working', 'يعمل')}</StatusText> },
  ];
  const expiring = keys.filter((k) => k.status === 'expiring');
  const rotate = async (k: ApiKey) => {
    const r = await api.rotateKey(k.id);
    invalidate();
    setSecret({ name: k.name, value: r.secret });
  };
  return (
    <>
      {expiring.map((k) => (
        <InlineAlert key={k.id} tone="warning" locale={lang}
          message={t(`${k.name} expires soon. ${bi(k.scope)} stops when it does.`, `ينتهي ${k.name} قريبًا، ويتوقف معه: ${bi(k.scope)}.`)}
          action={canEdit ? { label: t('Rotate key', 'تبديل المفتاح'), onSelect: () => rotate(k) } : undefined} />
      ))}
      <Block first title={t('API keys', 'مفاتيح API')}>
        <DataTable label={t('API keys', 'مفاتيح API')} columns={kCols} rows={keys} getRowId={(k) => k.id} rowLabel={(k) => k.name} locale={lang}
          empty={<EmptyState kind="first-use" title={t('No API keys.', 'لا توجد مفاتيح API.')} action={canEdit ? { label: t('Create API key', 'إنشاء مفتاح API'), onSelect: onCreate } : undefined} locale={lang} headingLevel={3} />}
          rowActions={canEdit ? (k) => (k.status === 'revoked' ? undefined : [
            { label: t('Rotate key', 'تبديل المفتاح'), onSelect: () => rotate(k) },
            { type: 'separator' },
            { label: t('Revoke key', 'إلغاء المفتاح'), tone: 'danger', onSelect: () => setRevoking(k) },
          ]) : undefined} />
      </Block>
      <Block title={t('Webhooks', 'خطافات الويب')}>
        <DataTable label={t('Webhooks', 'خطافات الويب')} columns={wCols} rows={webhooks} getRowId={(w) => w.id} rowLabel={(w) => w.url} locale={lang}
          empty={<EmptyState kind="first-use" title={t('No webhooks.', 'لا توجد خطافات ويب.')} locale={lang} headingLevel={3} />} />
      </Block>
      {secret && (
        <Dialog open onOpenChange={(o) => { if (!o) setSecret(null); }} locale={lang} title={t(`Copy the key for ${secret.name}`, `انسخ مفتاح ${secret.name}`)}
          description={t('It is shown once. Store it in your vault now.', 'يظهر مرة واحدة فقط. احفظه في خزنتك الآن.')}>
          <IdText value={secret.value} locale={lang} />
        </Dialog>
      )}
      {revoking && (
        <Dialog open onOpenChange={(o) => { if (!o) setRevoking(null); }} tone="danger" locale={lang}
          title={t(`Revoke ${revoking.name}?`, `إلغاء ${revoking.name}؟`)}
          description={t(`Calls with this key fail at once: ${bi(revoking.scope)}. This can't be undone; create a new key instead.`, `تفشل الطلبات بهذا المفتاح فورًا: ${bi(revoking.scope)}. لا يمكن التراجع، وأنشئ مفتاحًا جديدًا بدلًا منه.`)}
          confirmLabel={t('Revoke key', 'إلغاء المفتاح')} confirmText={revoking.name}
          onConfirm={async () => { await api.revokeKey(revoking.id); invalidate(); toast.show({ message: t('Key revoked.', 'أُلغي المفتاح.') }); }} />
      )}
    </>
  );
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const { user } = useSession();
  const invalidate = useInvalidate();
  const [name, setName] = useState('');
  const [ownerId, setOwner] = useState(user?.id ?? 'p_noura');
  const [scope, setScope] = useState(SCOPES[0].id);
  const [ends, setEnds] = useState(new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10));
  const [secret, setSecret] = useState<string | null>(null);
  const tooLong = new Date(ends).getTime() - Date.now() > 366 * 864e5;
  if (secret) {
    return (
      <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} locale={lang} title={t(`Copy the key for ${name}`, `انسخ مفتاح ${name}`)}
        description={t('It is shown once. Store it in your vault now.', 'يظهر مرة واحدة فقط. احفظه في خزنتك الآن.')}>
        <IdText value={secret} locale={lang} />
      </Dialog>
    );
  }
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} locale={lang} title={t('Create API key', 'إنشاء مفتاح API')}
      confirmLabel={t('Create key', 'إنشاء المفتاح')} confirmDisabled={!name.trim() || tooLong} closeOnConfirm={false}
      onConfirm={async () => {
        const r = await api.createKey({ name: name.trim(), ownerId, scope: SCOPES.find((s) => s.id === scope)!.label, endsAt: new Date(ends).toISOString() });
        invalidate();
        setSecret(r.secret);
      }}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Name', 'الاسم')} locale={lang}><Input value={name} dir="auto" onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('Owner', 'المالك')} locale={lang}>
          <Select width="full" value={ownerId} onChange={(e) => setOwner(e.target.value)}>
            {PEOPLE.filter((p) => p.status === 'active' && p.id !== 'p_fde_ali').map((p) => <option key={p.id} value={p.id}>{bi(p.name)}</option>)}
          </Select>
        </Field>
        <Field label={t('Scope', 'النطاق')} locale={lang}>
          <Select width="full" value={scope} onChange={(e) => setScope(e.target.value)}>
            {SCOPES.map((s) => <option key={s.id} value={s.id}>{bi(s.label)}</option>)}
          </Select>
        </Field>
        <Field label={t('End date', 'تاريخ الانتهاء')} hint={t('One year at most.', 'سنة واحدة كحد أقصى.')} error={tooLong ? t('Choose a date within a year.', 'اختر تاريخًا خلال سنة.') : undefined} locale={lang}>
          <Input type="text" inputMode="numeric" dir="ltr" value={ends} onChange={(e) => setEnds(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}
