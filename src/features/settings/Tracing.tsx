import { CodeBlock, Field, NumberInput, Radio, Select, Switch } from '@auton/ui';
import { Async, useApi } from '../../lib/query';
import { useBi, useLang, useT, type Bi } from '../../lib/i18n';
import * as api from './api';
import type { TracingSettings, Values } from './types';
import { Block, LockedNote, ReadOnlyNote, SaveFlow, SettingsPage, useAccess, useDraft } from './ui';
import { ROWS } from './shared';

const CAPTURE: Record<TracingSettings['capture'], Bi> = { all: { en: 'Every step', ar: 'كل خطوة' }, metadata: { en: 'Steps without content', ar: 'الخطوات دون المحتوى' }, errors: { en: 'Errors only', ar: 'الأخطاء فقط' } };
const DEST: Record<TracingSettings['destination'], Bi> = {
  none: { en: 'Keep in Auton only', ar: 'الاحتفاظ في أوتون فقط' }, otel: { en: 'OpenTelemetry collector', ar: 'مجمّع OpenTelemetry' }, splunk: { en: 'Splunk', ar: 'Splunk' },
  azure_monitor: { en: 'Azure Monitor', ar: 'Azure Monitor' }, s3_region: { en: 'Object storage in region', ar: 'تخزين كائنات داخل المنطقة' },
};
const FORMAT: Record<TracingSettings['format'], string> = { otlp: 'OTLP', jsonl: 'JSON lines', cef: 'CEF' };

/** P11.9: what is traced, where traces and logs are exported, and in what format. */
export function TracingSettingsPage() {
  const t = useT();
  const q = useApi(['settings', 'tracing'], api.getTracing);
  return (
    <SettingsPage id="tracing" title={t('Tracing and logs', 'التتبع والسجلات')} loading={q.isLoading}>
      <Async q={q} what={{ en: 'tracing settings', ar: 'إعدادات التتبع' }}>
        {(d) => <Body saved={d.tracing} floor={d.floor} version={d.version} />}
      </Async>
    </SettingsPage>
  );
}

function Body({ saved, floor, version }: { saved: TracingSettings; floor: number; version: number }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const access = useAccess('tracing');
  const { draft, update, reset } = useDraft(saved);
  if (!draft) return null;
  const ro = access.mode === 'read';
  const flat = (s: TracingSettings): Values => ({
    capture: CAPTURE[s.capture], promptCapture: s.promptCapture, sampleRate: `${s.sampleRate}%`, retentionDays: s.retentionDays,
    destination: DEST[s.destination], format: FORMAT[s.format],
  });
  const sample = JSON.stringify({ trace_id: '4bf92f3577b34da6a3ce929d0e0e4736', run: 'run_8f2a91', agent: 'a_invoice', step: 'tool.sap.read', ms: 412, tokens: 1820, region: 'me-central2', content: draft.promptCapture ? '[masked: IBAN]' : undefined }, null, 2);
  return (
    <>
      <ReadOnlyNote access={access} />
      <Block first title={t('What is traced', 'ما يُتتبَّع')}>
        <div className={ROWS}>
          <Field layout="inline" label={t('Capture', 'الالتقاط')} as="group" locale={lang}>
            <Radio value={draft.capture} disabled={ro} onValueChange={(v) => update((d) => ({ ...d, capture: v as TracingSettings['capture'] }))}
              options={(Object.keys(CAPTURE) as TracingSettings['capture'][]).map((k) => ({ value: k, label: bi(CAPTURE[k]) }))} />
          </Field>
          <Switch label={t('Keep prompts and outputs', 'الاحتفاظ بالتعليمات والمخرجات')} hint={t('Personal data stays masked.', 'تبقى البيانات الشخصية مخفية.')}
            checked={draft.promptCapture} disabled={ro || draft.capture !== 'all'} onCheckedChange={(v) => update((d) => ({ ...d, promptCapture: v }))} />
          <Field layout="inline" label={t('Sample rate', 'نسبة العينة')} locale={lang}>
            <NumberInput value={draft.sampleRate} min={1} max={100} unit="%" unitSpoken={t('percent', 'بالمئة')} disabled={ro} onValueChange={(v) => update((d) => ({ ...d, sampleRate: v ?? 100 }))} locale={lang} />
          </Field>
          <Field layout="inline" label={t('Keep for', 'مدة الاحتفاظ')} hint={<LockedNote policy={{ en: `Audit record policy: at least ${floor} days`, ar: `سياسة سجل التدقيق: ${floor} يوم على الأقل` }} />} locale={lang}>
            <NumberInput value={draft.retentionDays} min={floor} max={3650} unit={t('days', 'يوم')} disabled={ro} onValueChange={(v) => update((d) => ({ ...d, retentionDays: Math.max(v ?? floor, floor) }))} locale={lang} />
          </Field>
        </div>
      </Block>
      <Block title={t('Export', 'التصدير')}>
        <div className={ROWS}>
          <Field layout="inline" label={t('Export to', 'التصدير إلى')} locale={lang}>
            <Select width="full" value={draft.destination} disabled={ro} onChange={(e) => update((d) => ({ ...d, destination: e.target.value as TracingSettings['destination'] }))}>
              {(Object.keys(DEST) as TracingSettings['destination'][]).map((k) => <option key={k} value={k}>{bi(DEST[k])}</option>)}
            </Select>
          </Field>
          <Field layout="inline" label={t('Format', 'الصيغة')} locale={lang}>
            <Select width="full" value={draft.format} disabled={ro || draft.destination === 'none'} onChange={(e) => update((d) => ({ ...d, format: e.target.value as TracingSettings['format'] }))}>
              {(Object.keys(FORMAT) as TracingSettings['format'][]).map((k) => <option key={k} value={k}>{FORMAT[k]}</option>)}
            </Select>
          </Field>
        </div>
        <CodeBlock code={sample} language="json" title={t('One span, as exported', 'مقطع واحد كما يُصدَّر')} locale={lang} />
      </Block>
      <SaveFlow
        area="tracing" storeKey="tracing" version={version} value={draft} access={access} onDiscard={reset}
        before={flat(saved)} after={flat(draft)}
        fields={[
          { key: 'capture', label: { en: 'Capture', ar: 'الالتقاط' } }, { key: 'promptCapture', label: { en: 'Keep prompts and outputs', ar: 'الاحتفاظ بالتعليمات والمخرجات' } },
          { key: 'sampleRate', label: { en: 'Sample rate', ar: 'نسبة العينة' } }, { key: 'retentionDays', label: { en: 'Keep for, days', ar: 'مدة الاحتفاظ، بالأيام' } },
          { key: 'destination', label: { en: 'Export to', ar: 'التصدير إلى' } }, { key: 'format', label: { en: 'Format', ar: 'الصيغة' } },
        ]}
        title={{ en: 'Update tracing and logs', ar: 'تحديث التتبع والسجلات' }}
        impact={[{ kind: 'connections', direction: 'affected', count: 1 }]}
      />
    </>
  );
}
