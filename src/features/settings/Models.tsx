import { useSearchParams } from 'react-router';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  Button, DataTable, Dialog, Field, IdText, InlineAlert, Input, NumberInput, RelativeTime, Select, Sheet,
  StatusText, Tabs, TabsPanel, cloudRegion, cloudRegionLabel, type DataTableColumn,
} from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import { MODELS_IN_REGION, MODELS_OUT_OF_REGION } from './fixtures';
import type { Provider, Route, Values } from './types';
import { Block, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useDraft } from './ui';
import { ahead } from './shared';

type Models = { providers: Provider[]; routes: Route[] };

/** P11.1, P11.2, P11.11, P11.12: providers with keys and regions, and routes whose fallbacks stay in residency. */
export function ModelsSettings() {
  const t = useT();
  const q = useApi(['settings', 'models'], api.getModels);
  return (
    <SettingsPage id="models" title={t('Models and routes', 'النماذج والمسارات')} loading={q.isLoading}
      facts={q.data ? [
        { label: t('Providers on', 'المزوّدون المفعّلون'), value: String(q.data.providers.filter((p) => p.enabled).length), numeric: true },
        { label: t('Routes', 'المسارات'), value: String(q.data.routes.length), numeric: true },
        { label: t('Fallbacks', 'المسارات الاحتياطية'), value: t('In region only', 'داخل المنطقة فقط') },
      ] : undefined}
    >
      <Async q={q} what={{ en: 'model providers', ar: 'مزوّدي النماذج' }} isEmpty={(d) => d.providers.length === 0}
        empty={{ kind: 'first-use', title: t('No model providers.', 'لا يوجد مزوّدو نماذج.'), description: t('Add one to run agents.', 'أضف مزوّدًا لتعمل الوكلاء.') }}>
        {(d) => <Body saved={{ providers: d.providers, routes: d.routes }} version={d.version} />}
      </Async>
    </SettingsPage>
  );
}

const providerFields = (ps: Provider[]) => ps.map((p) => ({ key: `p_${p.id}`, label: { en: `${p.name} ${p.service.en}`, ar: `${p.name} ${p.service.ar}` } }));
const routeFields = (rs: Route[]) => rs.map((r) => ({ key: `r_${r.id}`, label: r.task }));

function Body({ saved, version }: { saved: Models; version: number }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('models');
  const { draft, update, reset } = useDraft(saved);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'providers';
  const setTab = (v: string) => setParams({ tab: v }, { replace: true });
  const [routeId, setRouteId] = useState<string | null>(null);
  const [rotating, setRotating] = useState<Provider | null>(null);
  const [adding, setAdding] = useState(false);
  if (!draft) return null;
  const ro = access.mode === 'read';

  const working = (model: string) => draft.providers.some((p) => p.enabled && p.status !== 'key_rejected' && p.models.includes(model));
  const regionName = (id: string) => { const r = cloudRegion(id); return r ? cloudRegionLabel(r, lang, 'full') : id; };
  const statusOf = (p: Provider) => {
    if (!p.enabled) return <StatusText tone="muted">{p.inResidency ? t('Off', 'متوقف') : t('Off: outside residency', 'متوقف: خارج المنطقة')}</StatusText>;
    if (p.status === 'key_rejected') return <StatusText tone="danger">{t('Key rejected', 'مفتاح مرفوض')}</StatusText>;
    if (p.status === 'expiring') return <StatusText tone="warning">{t('Key expires soon', 'المفتاح قارب على الانتهاء')}</StatusText>;
    return <StatusText tone="success">{t('Working', 'يعمل')}</StatusText>;
  };

  const flat = (m: Models): Values => ({
    ...Object.fromEntries(m.providers.map((p) => [`p_${p.id}`, p.enabled ? { en: `On, key ${p.keyId.slice(-4)}`, ar: `مفعّل، المفتاح ${p.keyId.slice(-4)}` } : { en: 'Off', ar: 'متوقف' }])),
    ...Object.fromEntries(m.routes.map((r) => [`r_${r.id}`, `${r.models.join(' > ')} · ${r.rateLimit}/min · ${r.timeoutS} s`])),
  });

  const pCols: DataTableColumn<Provider>[] = [
    { id: 'name', header: t('Provider', 'المزوّد'), cell: (p) => <span className="flex flex-col"><span>{p.name}</span><span className="text-caption text-fg-tertiary">{bi(p.service)}</span></span>, sortValue: (p) => p.name, list: 'title' },
    { id: 'region', header: t('Region', 'المنطقة'), cell: (p) => regionName(p.region), list: 'meta' },
    { id: 'key', header: t('Key', 'المفتاح'), cell: (p) => <IdText value={p.keyId} truncate="middle" maxChars={18} locale={lang} />, priority: 'low', list: 'none' },
    { id: 'expires', header: t('Key expires', 'ينتهي المفتاح'), cell: (p) => <RelativeTime date={p.keyExpires} tense="future" locale={lang} />, sortValue: (p) => p.keyExpires, list: 'meta' },
    { id: 'use', header: t('Used by', 'يستخدمه'), cell: (p) => t(`${p.routes} routes, ${p.agents} agents`, `${p.routes} مسارات، ${p.agents} وكلاء`), align: 'end', priority: 'low', list: 'none' },
    { id: 'status', header: t('Status', 'الحالة'), cell: statusOf, list: 'trailing' },
  ];

  const rCols: DataTableColumn<Route>[] = [
    { id: 'task', header: t('Task', 'المهمة'), cell: (r) => bi(r.task), list: 'title' },
    { id: 'order', header: t('Model order', 'ترتيب النماذج'), cell: (r) => <bdi dir="ltr">{r.models.map((m, i) => `${i + 1}. ${m}`).join('   ')}</bdi>, list: 'meta' },
    { id: 'rate', header: t('Per minute', 'في الدقيقة'), cell: (r) => r.rateLimit.toLocaleString('en-US'), align: 'end', sortValue: (r) => r.rateLimit, list: 'none' },
    { id: 'timeout', header: t('Timeout', 'المهلة'), cell: (r) => t(`${r.timeoutS} s`, `${r.timeoutS} ث`), align: 'end', list: 'none' },
    { id: 'state', header: t('Status', 'الحالة'), list: 'trailing', cell: (r) => r.held
      ? <StatusText tone="warning">{t(`${r.held} runs held`, `${r.held} تشغيلًا معلّقًا`)}</StatusText>
      : r.models.some(working) ? <StatusText tone="success">{t('Working', 'يعمل')}</StatusText> : <StatusText tone="danger">{t('No working model', 'لا نموذج يعمل')}</StatusText> },
  ];

  const rejected = draft.providers.find((p) => p.status === 'key_rejected' && p.enabled);
  const held = draft.routes.find((r) => r.held);
  const editing = draft.routes.find((r) => r.id === routeId);

  return (
    <>
      <ReadOnlyNote access={access} />
      {rejected && (
        <InlineAlert tone="danger" locale={lang}
          message={t(`${rejected.name} rejected the key. ${rejected.routes} routes and ${rejected.agents} agents affected. Rotate the key.`, `رفض ${rejected.name} المفتاح، ويتأثر ${rejected.routes} مسارات و${rejected.agents} وكلاء. بدّل المفتاح.`)}
          action={ro ? undefined : { label: t('Rotate key', 'تبديل المفتاح'), onSelect: () => setRotating(rejected) }} />
      )}
      <Tabs value={tab} onValueChange={setTab} label={t('Models and routes', 'النماذج والمسارات')}
        items={[{ value: 'providers', label: t('Providers', 'المزوّدون'), count: draft.providers.length }, { value: 'routes', label: t('Routes', 'المسارات'), count: draft.routes.length }]}>
        <TabsPanel value="providers">
          <DataTable
            label={t('Model providers', 'مزوّدو النماذج')} columns={pCols} rows={draft.providers} getRowId={(p) => p.id} rowLabel={(p) => p.name} locale={lang}
            toolbar={ro ? undefined : <div className="flex justify-end"><Button variant="secondary" iconStart={Plus} onClick={() => setAdding(true)}>{t('Add provider', 'إضافة مزوّد')}</Button></div>}
            rowActions={ro ? undefined : (p) => [
              { label: t('Rotate key', 'تبديل المفتاح'), onSelect: () => setRotating(p) },
              p.enabled
                ? { label: t('Turn off', 'إيقاف'), onSelect: () => update((d) => ({ ...d, providers: d.providers.map((x) => (x.id === p.id ? { ...x, enabled: false } : x)) })) }
                : { label: t('Turn on', 'تفعيل'), disabled: !p.inResidency, reason: t('Outside the residency region.', 'خارج منطقة حفظ البيانات.'), onSelect: () => update((d) => ({ ...d, providers: d.providers.map((x) => (x.id === p.id ? { ...x, enabled: true } : x)) })) },
              { type: 'separator' },
              { label: t('Remove provider', 'إزالة المزوّد'), tone: 'danger', onSelect: () => update((d) => ({ ...d, providers: d.providers.filter((x) => x.id !== p.id) })) },
            ]}
          />
        </TabsPanel>
        <TabsPanel value="routes">
          <div className="flex flex-col gap-s4">
            {held && (
              <InlineAlert tone="warning" locale={lang}
                message={t(`${held.held} ${held.task.en.toLowerCase()} runs held: no working model in region. They resume when one returns. Agent owners were told.`, `${held.held} تشغيلًا لـ${held.task.ar} معلّقة: لا نموذج يعمل داخل المنطقة. تُستأنف عند عودة أحدها، وأُبلغ مالكو الوكلاء.`)}
                action={ro ? undefined : { label: t('Edit route', 'تعديل المسار'), onSelect: () => setRouteId(held.id) }} />
            )}
            <DataTable
              label={t('Gateway routes', 'مسارات البوابة')} columns={rCols} rows={draft.routes} getRowId={(r) => r.id} rowLabel={(r) => bi(r.task)} locale={lang}
              rowActions={ro ? undefined : (r) => [{ label: t('Edit route', 'تعديل المسار'), onSelect: () => setRouteId(r.id) }]}
            />
          </div>
        </TabsPanel>
      </Tabs>

      {editing && (
        <RouteSheet route={editing} onClose={() => setRouteId(null)}
          onDone={(r) => { update((d) => ({ ...d, routes: d.routes.map((x) => (x.id === r.id ? r : x)) })); setRouteId(null); }} />
      )}
      {rotating && (
        <RotateDialog provider={rotating} onClose={() => setRotating(null)}
          onDone={(keyId) => { update((d) => ({ ...d, providers: d.providers.map((x) => (x.id === rotating.id ? { ...x, keyId, keyExpires: ahead(365), status: 'working' } : x)) })); setRotating(null); }} />
      )}
      {adding && <AddProviderDialog onClose={() => setAdding(false)} onDone={(p) => { update((d) => ({ ...d, providers: [...d.providers, p] })); setAdding(false); }} />}

      <SaveFlow
        area="models" storeKey="models" version={version} value={draft} access={access} onDiscard={reset} environment="all"
        before={flat(saved)} after={flat(draft)}
        fields={[...providerFields([...saved.providers, ...draft.providers.filter((p) => !saved.providers.some((s) => s.id === p.id))]), ...routeFields(saved.routes)]}
        title={{ en: 'Update model providers and routes', ar: 'تحديث مزوّدي النماذج والمسارات' }}
        impact={[{ kind: 'agents', direction: 'affected', count: 12 }, { kind: 'runs', direction: 'affected', count: 18 }]}
        simulation={{ en: 'Against the last 500 runs: 18 held runs would resume, 0 would change region.', ar: 'على آخر 500 تشغيل: ستُستأنف 18 عملية معلّقة، ولن تغيّر أي عملية منطقتها.' }}
        validate={() => {
          const empty = draft.routes.find((r) => r.models.every((m) => !draft.providers.some((p) => p.models.includes(m))));
          if (empty) return { en: `${empty.task.en} would have no model. Choose a replacement first.`, ar: `سيبقى مسار ${empty.task.ar} دون نموذج. اختر بديلًا أولًا.` };
          const outside = draft.routes.find((r) => r.models.some((m) => MODELS_OUT_OF_REGION.includes(m)));
          if (outside) return { en: `${outside.task.en} falls back outside Saudi Arabia. Choose a model in region.`, ar: `مسار ${outside.task.ar} يحتاط بنموذج خارج السعودية. اختر نموذجًا داخل المنطقة.` };
          return null;
        }}
      />
    </>
  );
}

function RouteSheet({ route, onClose, onDone }: { route: Route; onClose: () => void; onDone: (r: Route) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const [r, setR] = useState(route);
  const slot = (i: number) => r.models[i] ?? '';
  const setSlot = (i: number, v: string) => {
    const m = [...r.models];
    m[i] = v;
    setR({ ...r, models: m.filter(Boolean) });
  };
  const labels = [t('First choice', 'الخيار الأول'), t('Fallback 1', 'الاحتياطي 1'), t('Fallback 2', 'الاحتياطي 2')];
  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }} title={bi(route.task)} meta={t('Route', 'مسار')} locale={lang}
      footer={<><Button variant="primary" onClick={() => onDone(r)}>{t('Keep these edits', 'الإبقاء على التعديلات')}</Button><Button variant="secondary" onClick={onClose}>{t('Cancel', 'إلغاء')}</Button></>}>
      <div className="flex flex-col gap-s5">
        {labels.map((l, i) => (
          <Field key={l} label={l} optional={i > 0} hint={i === 0 ? t('Fallbacks outside residency are not offered.', 'لا تُعرض المسارات الاحتياطية خارج المنطقة.') : undefined} locale={lang}>
            <Select width="full" value={slot(i)} onChange={(e) => setSlot(i, e.target.value)} placeholder={i > 0 ? t('None', 'لا يوجد') : undefined}>
              {i > 0 && <option value="">{t('None', 'لا يوجد')}</option>}
              {MODELS_IN_REGION.map((m) => <option key={m} value={m} disabled={r.models.includes(m) && slot(i) !== m}>{m}</option>)}
              {MODELS_OUT_OF_REGION.map((m) => <option key={m} value={m} disabled>{t(`${m} (outside residency)`, `${m} (خارج المنطقة)`)}</option>)}
            </Select>
          </Field>
        ))}
        <Field label={t('Requests a minute', 'الطلبات في الدقيقة')} locale={lang}>
          <NumberInput value={r.rateLimit} min={1} max={5000} onValueChange={(v) => setR({ ...r, rateLimit: v ?? 1 })} locale={lang} />
        </Field>
        <Field label={t('Timeout', 'المهلة')} locale={lang}>
          <NumberInput value={r.timeoutS} min={5} max={300} unit={t('s', 'ث')} unitSpoken={t('seconds', 'ثانية')} onValueChange={(v) => setR({ ...r, timeoutS: v ?? 5 })} locale={lang} />
        </Field>
      </div>
    </Sheet>
  );
}

function RotateDialog({ provider, onClose, onDone }: { provider: Provider; onClose: () => void; onDone: (keyId: string) => void }) {
  const t = useT();
  const lang = useLang();
  const [key, setKey] = useState('');
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} locale={lang}
      title={t(`Rotate the ${provider.name} key`, `تبديل مفتاح ${provider.name}`)}
      description={t('The old key keeps working until the change is in force.', 'يبقى المفتاح القديم يعمل حتى يسري التغيير.')}
      confirmLabel={t('Rotate key', 'تبديل المفتاح')} confirmDisabled={key.length < 8} onConfirm={() => onDone(`${provider.keyId.slice(0, -4)}${key.slice(-4)}`)}>
      <Field label={t('New key', 'المفتاح الجديد')} hint={t('Stored in your vault. Only a reference is kept.', 'يُحفظ في خزنتك، ويُبقى مرجعه فقط.')} locale={lang}>
        <Input type="password" dir="ltr" mono autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
      </Field>
    </Dialog>
  );
}

const NEW_PROVIDERS: { id: string; name: string; service: Bi; regions: string[]; models: string[] }[] = [
  { id: 'gcp', name: 'Google Cloud', service: { en: 'Vertex AI', ar: 'Vertex AI' }, regions: ['gcp-me-central2', 'gcp-me-central1'], models: ['Gemini 2.5 Pro'] },
  { id: 'oracle', name: 'Oracle Cloud', service: { en: 'Generative AI', ar: 'الذكاء الاصطناعي التوليدي' }, regions: ['oracle-me-jeddah-1', 'oracle-me-riyadh-1'], models: ['Cohere Command R+'] },
  { id: 'self', name: 'Self-hosted', service: { en: 'Riyadh data centre', ar: 'مركز بيانات الرياض' }, regions: ['oracle-me-riyadh-1'], models: ['Llama 3.3 70B'] },
];

function AddProviderDialog({ onClose, onDone }: { onClose: () => void; onDone: (p: Provider) => void }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const [pid, setPid] = useState(NEW_PROVIDERS[0].id);
  const def = NEW_PROVIDERS.find((p) => p.id === pid)!;
  const [region, setRegion] = useState(def.regions[0]);
  const [key, setKey] = useState('');
  const sa = cloudRegion(region)?.country === '682';
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} locale={lang} title={t('Add provider', 'إضافة مزوّد')}
      confirmLabel={t('Add provider', 'إضافة مزوّد')} confirmDisabled={key.length < 8}
      onConfirm={() => onDone({ id: `pv_${pid}_${Date.now().toString(36)}`, name: def.name, service: def.service, region, inResidency: sa, enabled: sa, keyId: `key_${key.slice(-4)}`, keyExpires: ahead(365), status: sa ? 'working' : 'off', models: def.models, routes: 0, agents: 0 })}>
      <div className="flex flex-col gap-s5">
        <Field label={t('Provider', 'المزوّد')} locale={lang}>
          <Select width="full" value={pid} onChange={(e) => { setPid(e.target.value); setRegion(NEW_PROVIDERS.find((p) => p.id === e.target.value)!.regions[0]); }}>
            {NEW_PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name}, {bi(p.service)}</option>)}
          </Select>
        </Field>
        <Field label={t('Region', 'المنطقة')} hint={sa ? undefined : t('Outside residency. It stays off.', 'خارج المنطقة، فيبقى متوقفًا.')} hintTone={sa ? 'neutral' : 'warning'} locale={lang}>
          <Select width="full" value={region} onChange={(e) => setRegion(e.target.value)}>
            {def.regions.map((r) => { const c = cloudRegion(r); return <option key={r} value={r}>{c ? cloudRegionLabel(c, lang, 'full') : r}</option>; })}
          </Select>
        </Field>
        <Field label={t('Key', 'المفتاح')} hint={t('Stored in your vault. Only a reference is kept.', 'يُحفظ في خزنتك، ويُبقى مرجعه فقط.')} locale={lang}>
          <Input type="password" dir="ltr" mono autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}
