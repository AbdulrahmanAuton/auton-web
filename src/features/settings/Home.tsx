import { useNavigate } from 'react-router';
import { Avatar, EmptyState, ListRow, ListRowSkeleton, RelativeTime, StatusText, Stepper, TextButton, type StepperStep } from '@auton/ui';
import { useSession } from '../../app/session';
import { person } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import * as api from './api';
import { Block, SETTINGS_GROUPS, SettingsPage } from './ui';
import { LIST } from './shared';

/** Settings home: setup that remains (A11.5), what needs attention, changes waiting, and every section (phones). */
export function SettingsHome() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const { org } = useSession();
  const version = useApi(['settings', 'version'], api.getVersion);
  const setup = useApi(['settings', 'setup'], api.getSetup);
  const changes = useApi(['settings', 'changes'], api.listChanges);
  const models = useApi(['settings', 'models'], api.getModels);
  const keys = useApi(['settings', 'keys'], api.getKeys);
  const channels = useApi(['settings', 'channels'], api.getChannels);
  const quotas = useApi(['settings', 'quotas'], api.getQuotas);
  const sync = useApi(['settings', 'sync'], api.getSync);

  const v = version.data;
  const inForce = v?.services.filter((s) => s.state === 'in_force' && s.version === v.version).length;

  const attention: { id: string; title: string; meta: string; tone: 'warning' | 'danger'; status: string; href: string }[] = [];
  for (const p of models.data?.providers ?? []) {
    if (p.status === 'key_rejected') attention.push({ id: p.id, title: t(`${p.name} rejected the key`, `رفض ${p.name} المفتاح`), meta: t(`${p.routes} routes and ${p.agents} agents affected`, `يتأثر ${p.routes} مسارات و${p.agents} وكلاء`), tone: 'danger', status: t('Key rejected', 'مفتاح مرفوض'), href: '/settings/models' });
    if (p.status === 'expiring') attention.push({ id: p.id + 'x', title: t(`${p.name} key expires soon`, `ينتهي مفتاح ${p.name} قريبًا`), meta: t(`${p.routes} routes, ${p.agents} agents`, `${p.routes} مسارات، ${p.agents} وكلاء`), tone: 'warning', status: t('Expiring', 'قارب على الانتهاء'), href: '/settings/models' });
  }
  for (const r of models.data?.routes ?? []) if (r.held) attention.push({ id: r.id, title: t(`${r.held} runs held: no route in region`, `${r.held} تشغيلًا معلّقًا: لا مسار داخل المنطقة`), meta: bi(r.task), tone: 'warning', status: t('Held', 'معلّق'), href: '/settings/models' });
  for (const k of keys.data?.keys ?? []) if (k.status === 'expiring') attention.push({ id: k.id, title: t(`API key ${k.name} expires soon`, `ينتهي مفتاح API ‏${k.name} قريبًا`), meta: bi(person(k.ownerId)?.name ?? ''), tone: 'warning', status: t('Expiring', 'قارب على الانتهاء'), href: '/settings/api-keys' });
  const failedN = channels.data?.failed.length ?? 0;
  if (failedN) attention.push({ id: 'fd', title: t(`${failedN} Teams deliveries failed this week`, `فشل تسليم ${failedN} عبر Teams هذا الأسبوع`), meta: t('Delivered in Auton and by email instead', 'سُلّمت في أوتون وبالبريد بدلًا منها'), tone: 'warning', status: t('Delivered elsewhere', 'سُلّمت بطريقة أخرى'), href: '/settings/channels' });
  for (const q of quotas.data?.quotas ?? []) if (q.reached) attention.push({ id: q.id, title: t(`${bi(q.name)} reached its quota`, `بلغ ${bi(q.name)} حصته`), meta: t('Resets 12:00 AM Riyadh time', 'تتجدد 12:00 صباحًا بتوقيت الرياض'), tone: 'warning', status: t('Quota reached', 'بلغت الحصة حدها'), href: '/settings/quotas' });
  for (const s of sync.data?.sync ?? []) if (s.behind) attention.push({ id: s.connectorId, title: t('ServiceNow is behind its freshness target', 'ServiceNow متأخر عن هدف الحداثة'), meta: t('Target 1 hour', 'الهدف ساعة واحدة'), tone: 'warning', status: t('Behind', 'متأخر'), href: '/settings/sync' });

  const pending = (changes.data ?? []).filter((c) => c.state === 'pending-approval');

  return (
    <SettingsPage
      id="home"
      title={t('Settings', 'الإعدادات')}
      loading={version.isLoading}
      facts={[
        { label: t('Organisation', 'المنظمة'), value: bi(org.name) },
        { label: t('Data residency', 'موقع حفظ البيانات'), value: t('Saudi Arabia', 'السعودية') },
        { label: t('Configuration', 'الإعدادات'), value: v ? t(`Version ${v.version}`, `الإصدار ${v.version}`) : undefined, numeric: true },
        { label: t('In force', 'السريان'), value: v ? t(`${inForce} of ${v.services.length} services`, `${inForce} من ${v.services.length} خدمات`) : undefined, numeric: true },
      ]}
    >
      <Async q={setup} what={{ en: 'setup', ar: 'خطوات الإعداد' }} skeleton={<></>}>
        {(steps) => {
          const left = steps.filter((s) => !s.done);
          if (!left.length) return null;
          const firstOpen = steps.findIndex((s) => !s.done);
          const items: StepperStep[] = steps.map((s, i) => ({
            id: s.id, title: bi(s.title),
            state: s.done ? 'done' : i === firstOpen ? 'current' : 'upcoming',
            action: !s.done && i === firstOpen ? <TextButton onClick={() => nav(s.href)}>{t('Open', 'فتح')}</TextButton> : undefined,
            href: !s.done && i !== firstOpen ? s.href : undefined,
            onSelect: () => nav(s.href),
          }));
          return (
            <Block first title={t('Before agents can run', 'قبل أن تعمل الوكلاء')}>
              <Stepper steps={items} orientation="vertical" navigation="free" showCount label={t('Setup steps', 'خطوات الإعداد')} locale={lang} />
            </Block>
          );
        }}
      </Async>

      <Block first={setup.data?.every((s) => s.done)} title={t('Needs attention', 'يحتاج إلى انتباه')}>
        {models.isLoading ? <ul className={LIST}>{[0, 1, 2].map((i) => <ListRowSkeleton key={i} />)}</ul>
          : attention.length === 0 ? <EmptyState kind="cleared" title={t('Nothing needs attention.', 'لا شيء يحتاج إلى انتباه.')} locale={lang} headingLevel={3} />
            : (
              <ul className={LIST}>
                {attention.map((a) => (
                  <ListRow key={a.id} href={a.href} title={a.title} meta={[a.meta]} locale={lang}
                    trailing={<StatusText tone={a.tone}>{a.status}</StatusText>} />
                ))}
              </ul>
            )}
      </Block>

      <Block title={t('Waiting for approval', 'بانتظار الاعتماد')} action={<TextButton onClick={() => nav('/settings/changes')}>{t('All changes', 'كل التغييرات')}</TextButton>}>
        <Async q={changes} what={{ en: 'changes', ar: 'التغييرات' }}>
          {() => pending.length === 0
            ? <p className="m-0 text-body-sm text-fg-secondary">{t('No changes waiting.', 'لا توجد تغييرات بانتظار الاعتماد.')}</p>
            : (
              <ul className={LIST}>
                {pending.map((c) => {
                  const a = person(c.authorId);
                  return (
                    <ListRow key={c.id} href={`/settings/changes/${c.id}`} title={bi(c.title)} locale={lang}
                      leading={<Avatar name={bi(a?.name ?? '')} size="sm" decorative />}
                      meta={[bi(a?.name ?? ''), c.origin === 'fde' ? t('Auton FDE request', 'طلب مهندس ميداني من أوتون') : t('Console', 'وحدة التحكم'), <RelativeTime key="t" date={c.at} locale={lang} />]}
                      trailing={<StatusText tone="warning">{c.origin === 'fde' ? t('Waiting for customer admin', 'بانتظار مسؤول العميل') : t('Waiting for a second admin', 'بانتظار مسؤول ثانٍ')}</StatusText>} />
                  );
                })}
              </ul>
            )}
        </Async>
      </Block>

      {/* Phones and tablets: the sections list replaces the rail. */}
      <div className="flex flex-col gap-s6 min-[1100px]:hidden">
        {SETTINGS_GROUPS.map((g) => (
          <Block key={g.label.en} title={bi(g.label)}>
            <ul className={LIST}>
              {g.items.filter((s) => s.id !== 'home').map((s) => <ListRow key={s.id} href={s.path} title={bi(s.label)} locale={lang} />)}
            </ul>
          </Block>
        ))}
      </div>
    </SettingsPage>
  );
}
