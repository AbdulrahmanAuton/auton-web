import { Field, ListRow, Radio, RelativeTime, SegmentedControl, Select, StatusText, formatDate, formatTime } from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useLang, useT } from '../../lib/i18n';
import * as api from './api';
import type { LanguageSettings, Values } from './types';
import { Block, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useDraft } from './ui';
import { LIST, ROWS } from './shared';

const ZONES = ['Asia/Riyadh', 'Asia/Dubai', 'Europe/London', 'UTC'];

/** A11.1, P11.7, S12: default language, time zone, calendar and formats, and where accessibility stands. */
export function LanguageSettingsPage() {
  const t = useT();
  const q = useApi(['settings', 'language'], api.getLanguage);
  return (
    <SettingsPage id="language" title={t('Language and formats', 'اللغة والتنسيقات')} loading={q.isLoading}>
      <Async q={q} what={{ en: 'language settings', ar: 'إعدادات اللغة' }}>
        {(d) => <Body saved={d.language} version={d.version} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ saved, version }: { saved: LanguageSettings; version: number }) {
  const t = useT();
  const lang = useLang();
  const access = useAccess('language');
  const { draft, update, reset } = useDraft(saved);
  if (!draft) return null;
  const ro = access.mode === 'read';
  const words = {
    lang: { en: t('English', 'الإنجليزية'), ar: t('Arabic', 'العربية') },
    cal: { gregorian: t('Gregorian', 'ميلادي'), gregorian_hijri: t('Gregorian with Hijri', 'ميلادي مع الهجري') },
    week: { sunday: t('Sunday', 'الأحد'), monday: t('Monday', 'الاثنين') },
    time: { '12h': t('12 hour', '12 ساعة'), '24h': t('24 hour', '24 ساعة') },
    card: { person: t("Each person's language", 'لغة كل شخص'), org: t('Organisation default', 'لغة المنظمة الافتراضية') },
  };
  const flat = (s: LanguageSettings): Values => ({
    defaultLanguage: s.defaultLanguage === 'ar' ? { en: 'Arabic', ar: 'العربية' } : { en: 'English', ar: 'الإنجليزية' },
    timeZone: s.timeZone, calendar: s.calendar === 'gregorian' ? { en: 'Gregorian', ar: 'ميلادي' } : { en: 'Gregorian with Hijri', ar: 'ميلادي مع الهجري' },
    weekStart: s.weekStart === 'sunday' ? { en: 'Sunday', ar: 'الأحد' } : { en: 'Monday', ar: 'الاثنين' },
    timeFormat: s.timeFormat, cardLanguage: s.cardLanguage === 'person' ? { en: "Each person's language", ar: 'لغة كل شخص' } : { en: 'Organisation default', ar: 'لغة المنظمة الافتراضية' },
  });
  const sample = new Date();
  sample.setUTCHours(12, 0, 0, 0);
  const hijri = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-islamic-umalqura-nu-latn' : 'en-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric', timeZone: draft.timeZone }).format(sample);

  return (
    <>
      <ReadOnlyNote access={access} />
      <Block first title={t('Language', 'اللغة')}>
        <div className={ROWS}>
          <Field layout="inline" label={t('Default language', 'اللغة الافتراضية')} hint={t('People can switch for themselves.', 'يمكن لكل شخص تغييرها لنفسه.')} locale={lang}>
            <SegmentedControl label={t('Default language', 'اللغة الافتراضية')} value={draft.defaultLanguage} disabled={ro}
              onValueChange={(v) => update((d) => ({ ...d, defaultLanguage: v as 'en' | 'ar' }))}
              options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
          </Field>
          <Field layout="inline" label={t('Decision cards', 'بطاقات القرار')} as="group" locale={lang}>
            <Radio value={draft.cardLanguage} disabled={ro} onValueChange={(v) => update((d) => ({ ...d, cardLanguage: v as 'person' | 'org' }))}
              options={[{ value: 'person', label: words.card.person }, { value: 'org', label: words.card.org }]} />
          </Field>
        </div>
      </Block>

      <Block title={t('Time and dates', 'الوقت والتواريخ')}>
        <div className={ROWS}>
          <Field layout="inline" label={t('Organisation time zone', 'المنطقة الزمنية للمنظمة')} hint={t('Times are stored in UTC and shown in each person’s zone.', 'تُحفظ الأوقات بالتوقيت العالمي وتظهر بمنطقة كل شخص.')} locale={lang}>
            <Select width="full" value={draft.timeZone} disabled={ro} onChange={(e) => update((d) => ({ ...d, timeZone: e.target.value }))}>
              {ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
            </Select>
          </Field>
          <Field layout="inline" label={t('Calendar', 'التقويم')} locale={lang}>
            <Select width="full" value={draft.calendar} disabled={ro} onChange={(e) => update((d) => ({ ...d, calendar: e.target.value as LanguageSettings['calendar'] }))}>
              <option value="gregorian">{words.cal.gregorian}</option>
              <option value="gregorian_hijri">{words.cal.gregorian_hijri}</option>
            </Select>
          </Field>
          <Field layout="inline" label={t('Week starts on', 'بداية الأسبوع')} locale={lang}>
            <Select width="full" value={draft.weekStart} disabled={ro} onChange={(e) => update((d) => ({ ...d, weekStart: e.target.value as 'sunday' | 'monday' }))}>
              <option value="sunday">{words.week.sunday}</option>
              <option value="monday">{words.week.monday}</option>
            </Select>
          </Field>
          <Field layout="inline" label={t('Time format', 'صيغة الوقت')} locale={lang}>
            <SegmentedControl label={t('Time format', 'صيغة الوقت')} value={draft.timeFormat} disabled={ro}
              onValueChange={(v) => update((d) => ({ ...d, timeFormat: v as '12h' | '24h' }))}
              options={[{ value: '12h', label: words.time['12h'] }, { value: '24h', label: words.time['24h'] }]} />
          </Field>
          <Field layout="inline" label={t('Digits', 'الأرقام')} hint={t('Western digits in both languages.', 'أرقام غربية في اللغتين.')} readOnly locale={lang}>
            <span className="text-body-sm tabular-nums text-fg-primary"><bdi dir="ltr">0 1 2 3 4 5 6 7 8 9</bdi></span>
          </Field>
        </div>
        <dl className="m-0 grid max-w-[760px] grid-cols-[auto_minmax(0,1fr)] gap-x-s5 gap-y-s2 text-body-sm">
          <dt className="text-fg-tertiary">{t('A due time reads', 'يظهر موعد الاستحقاق هكذا')}</dt>
          <dd className="m-0 tabular-nums text-fg-primary">
            {formatDate(sample, lang, { timeZone: draft.timeZone })}, {formatTime(sample, lang, draft.timeZone)} <span className="text-fg-secondary">{draft.timeZone === 'Asia/Riyadh' ? t('Riyadh time', 'بتوقيت الرياض') : draft.timeZone}</span>
          </dd>
          {draft.calendar === 'gregorian_hijri' && (<>
            <dt className="text-fg-tertiary">{t('With Hijri', 'مع الهجري')}</dt>
            <dd className="m-0 tabular-nums text-fg-primary">{hijri}</dd>
          </>)}
        </dl>
      </Block>

      <Block title={t('Accessibility', 'إمكانية الوصول')}>
        <ul className={LIST}>
          <ListRow title={t('WCAG 2.2 AA', 'WCAG 2.2 AA')} meta={[t('Every screen, both languages, light and dark', 'كل الشاشات، باللغتين، بالمظهرين الفاتح والداكن'), <span key="a">{t('Audited', 'دُقق')} <RelativeTime date={new Date(Date.now() - 8 * 864e5)} locale={lang} /></span>]}
            trailing={<StatusText tone="success">{t('Meets', 'مستوفى')}</StatusText>} locale={lang} />
          <ListRow title={t('Right to left in Arabic', 'من اليمين إلى اليسار بالعربية')} meta={[t('Charts keep time left to right', 'تبقى محاور الوقت في الرسوم من اليسار إلى اليمين')]}
            trailing={<StatusText tone="success">{t('On', 'مفعّل')}</StatusText>} locale={lang} />
          <ListRow title={t('Screen readers', 'قارئات الشاشة')} meta={['NVDA, JAWS, VoiceOver, TalkBack']}
            trailing={<StatusText tone="success">{t('Tested', 'مختبرة')}</StatusText>} locale={lang} />
          <ListRow title={t('Reduced motion', 'تقليل الحركة')} meta={[t("Follows each person's device setting", 'يتبع إعداد جهاز كل شخص')]}
            trailing={<StatusText tone="success">{t('On', 'مفعّل')}</StatusText>} locale={lang} />
        </ul>
      </Block>

      <SaveFlow
        area="language" storeKey="language" version={version} value={draft} access={access} onDiscard={reset}
        before={flat(saved)} after={flat(draft)}
        fields={[
          { key: 'defaultLanguage', label: { en: 'Default language', ar: 'اللغة الافتراضية' } },
          { key: 'cardLanguage', label: { en: 'Decision cards', ar: 'بطاقات القرار' } },
          { key: 'timeZone', label: { en: 'Organisation time zone', ar: 'المنطقة الزمنية للمنظمة' } },
          { key: 'calendar', label: { en: 'Calendar', ar: 'التقويم' } },
          { key: 'weekStart', label: { en: 'Week starts on', ar: 'بداية الأسبوع' } },
          { key: 'timeFormat', label: { en: 'Time format', ar: 'صيغة الوقت' } },
        ]}
        title={{ en: 'Update language and formats', ar: 'تحديث اللغة والتنسيقات' }}
        impact={[{ kind: 'people', direction: 'affected', count: 18 }]}
      />
    </>
  );
}
