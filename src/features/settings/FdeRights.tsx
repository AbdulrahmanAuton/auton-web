import { Avatar, Field, ListRow, RelativeTime, Select, StatusText } from '@auton/ui';
import { person } from '../../api/fixtures/people';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { FdeArea, FdeGrant, FdeRight, Values } from './types';
import { Block, LockedNote, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useDraft } from './ui';
import { LIST } from './shared';

const RIGHT: Record<FdeRight, Bi> = {
  direct: { en: 'Change directly', ar: 'تغيير مباشر' },
  approval: { en: 'Needs customer admin approval', ar: 'يحتاج إلى اعتماد مسؤول العميل' },
  never: { en: "Can't change", ar: 'لا يمكن التغيير' },
};

/** P11.10 (D31 stand-in: draft and test direct, production by request; SSO, residency, retention, kill switch and customer keys never). */
export function FdeRightsSettings() {
  const t = useT();
  const q = useApi(['settings', 'fde'], api.getFde);
  return (
    <SettingsPage id="fde_rights" title={t('FDE permissions', 'صلاحيات المهندسين الميدانيين')} loading={q.isLoading}
      facts={q.data ? [
        { label: t('Direct', 'مباشر'), value: String(q.data.areas.filter((a) => a.right === 'direct').length), numeric: true },
        { label: t('Need approval', 'تحتاج إلى اعتماد'), value: String(q.data.areas.filter((a) => a.right === 'approval').length), numeric: true },
        { label: t('Never', 'غير مسموح'), value: String(q.data.areas.filter((a) => a.right === 'never').length), numeric: true },
      ] : undefined}
    >
      <Async q={q} what={{ en: 'FDE permissions', ar: 'صلاحيات المهندسين الميدانيين' }}>
        {(d) => <Body saved={d.areas} grants={d.grants} version={d.version} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ saved, grants, version }: { saved: FdeArea[]; grants: FdeGrant[]; version: number }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('fde_rights');
  const { draft, update, reset } = useDraft(saved);
  if (!draft) return null;
  const ro = access.mode === 'read';
  const flat = (as: FdeArea[]): Values => Object.fromEntries(as.map((a) => [a.id, RIGHT[a.right]]));
  return (
    <>
      <ReadOnlyNote access={access} />
      <Block first title={t('Active FDE access', 'وصول المهندسين الميدانيين الحالي')}>
        <ul className={LIST}>
          {grants.map((g) => {
            const p = person(g.personId);
            return (
              <ListRow key={g.personId} locale={lang} href="/fde/access"
                leading={<Avatar name={bi(p?.name ?? '')} size="sm" decorative />}
                title={bi(p?.name ?? '')}
                meta={[<span key="e">{t('Ends', 'ينتهي')} <RelativeTime date={g.endsAt} locale={lang} /></span>, t(`${g.openRequests} open requests close when access ends`, `${g.openRequests} طلبات مفتوحة تُغلق بانتهاء الوصول`)]}
                trailing={<StatusText tone="success">{t('Active', 'فعّال')}</StatusText>} />
            );
          })}
        </ul>
      </Block>
      <Block title={t('Production settings', 'إعدادات الإنتاج')}>
        <p className="m-0 text-body-sm text-fg-secondary">{t('In draft and test, FDEs change settings directly.', 'في المسودة والاختبار يغيّر المهندسون الميدانيون الإعدادات مباشرة.')}</p>
        <div className="flex max-w-[760px] flex-col gap-s5">
          {draft.map((a) => (
            <Field key={a.id} layout="inline" label={bi(a.name)} readOnly={a.locked || ro} locale={lang}
              hint={a.locked ? <LockedNote policy={{ en: 'Customer control policy', ar: 'سياسة تحكم العميل' }} /> : undefined}>
              <Select width="full" value={a.right} disabled={a.locked || ro} onChange={(e) => update((d) => d.map((x) => (x.id === a.id ? { ...x, right: e.target.value as FdeRight } : x)))}>
                {(['direct', 'approval', 'never'] as FdeRight[]).map((r) => <option key={r} value={r}>{bi(RIGHT[r])}</option>)}
              </Select>
            </Field>
          ))}
        </div>
      </Block>
      <SaveFlow
        area="fde_rights" storeKey="fde" version={version} value={draft} access={access} onDiscard={reset} environment="production"
        before={flat(saved)} after={flat(draft)} fields={saved.map((a) => ({ key: a.id, label: a.name }))}
        title={{ en: 'Update what FDEs may change', ar: 'تحديث ما يمكن للمهندسين الميدانيين تغييره' }}
        impact={[{ kind: 'people', direction: 'affected', count: grants.length, names: grants.map((g) => ({ id: g.personId, name: person(g.personId)?.name ?? { en: '', ar: '' } })) }]}
      />
    </>
  );
}
