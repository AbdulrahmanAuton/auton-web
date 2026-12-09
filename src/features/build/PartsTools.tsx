import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus, Trash2, Upload as UploadIcon } from 'lucide-react';
import {
  Button, Checkbox, DataTable, Dialog, DiffView, Field, IconButton, InlineAlert, Input, ListRow, Money, NumberInput, Radio, RelativeTime,
  ScopePicker, Select, Sheet, StatusText, Switch, Textarea, TextButton, useToast, type DataTableColumn, type ScopeItem,
} from '@auton/ui';
import { useSession } from '../../app/session';
import { useBi, useLang, useT } from '../../lib/i18n';
import { changeSkill, requestItem } from './api';
import type { ApprovalLevel, CatalogTool, Model, ToolUse } from './types';
import { LEVELS } from './types';
import { PartHeader, PartIssues, useDraft } from './Editor';
import { H, Section, peopleAr, useAct, useNames, useWords } from './ui';

const RUN_LIMIT = 5;

function RequestDialog({ item, onClose }: { item: { id: string; name: string; kind: 'tool' | 'library' | 'model' } | null; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const act = useAct();
  const [reason, setReason] = useState('');
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()} locale={lang} title={item ? t(`Request ${item.name}?`, `طلب ${item.name}؟`) : ''}
      description={t('Your team admin decides. You will be told here and in your inbox.', 'يقرر مسؤول فريقك، وستُبلَّغ هنا وفي صندوقك.')}
      confirmLabel={t('Send request', 'إرسال الطلب')} confirmDisabled={!reason.trim()}
      onConfirm={() => act(() => requestItem(item!.kind, item!.id, reason), t('Request sent to your team admin.', 'أُرسل الطلب إلى مسؤول فريقك.'))}>
      <Field label={t('Why it needs it', 'سبب الحاجة')} locale={lang}><Textarea value={reason} onChange={(e) => setReason(e.target.value)} autoGrow dir="auto" /></Field>
    </Dialog>
  );
}

// ---------- B5 tools ----------
export function ToolsPart() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const act = useAct();
  const { a, set, cat, canEdit } = useDraft();
  const [pick, setPick] = useState(false);
  const [edit, setEdit] = useState<ToolUse | null>(null);
  const [req, setReq] = useState<{ id: string; name: string; kind: 'tool' } | null>(null);
  const [skillMove, setSkillMove] = useState<string | null>(null);
  const tool = (id: string) => cat.tools.find((x) => x.id === id)!;
  const items: ScopeItem[] = cat.tools.filter((x) => !x.change).map((x) => ({
    id: x.id, type: 'tool', name: bi(x.name), inScope: x.inScope, blocked: x.blocked,
    meta: [x.system, w.effect[x.effect], t(`${w.risk[x.risk]} risk`, `مخاطر ${w.risk[x.risk]}`)],
    limit: t(`SAR ${x.costPerCall.toFixed(2)} per call`, `${x.costPerCall.toFixed(2)} ر.س لكل طلب`),
    requested: x.requestedAt ? t('Requested', 'مطلوب') : undefined,
    unavailable: x.connection === 'down' ? t('Connection down', 'الاتصال متوقف') : x.connection === 'expired' ? t('Credentials expired', 'انتهت بيانات الاعتماد') : undefined,
  }));
  const newUse = (id: string): ToolUse => { const x = tool(id); return { toolId: id, ops: x.ops.map((o) => o.id), fixed: '', level: x.minLevel, retries: 1, timeoutS: 30, ratePerMin: 30, costLimitRun: 0.5 }; };
  const replace = (u: ToolUse) => { const r = tool(u.toolId).change!.replacementId!; set({ tools: a.tools.map((x) => (x.toolId === u.toolId ? { ...x, toolId: r } : x)), tasks: a.tasks.map((k) => ({ ...k, tools: k.tools.map((y) => (y === u.toolId ? r : y)) })) }); };
  const total = a.tools.reduce((s, u) => s + u.costLimitRun, 0);
  const sk = skillMove ? cat.skills.find((s) => s.id === skillMove)! : null;
  const pinned = sk ? a.skills.find((s) => s.skillId === sk.id)! : null;
  const latest = sk ? sk.versions[sk.versions.length - 1] : null;

  return (
    <>
      <PartHeader title={t('Tools and actions', 'الأدوات والإجراءات')} actions={canEdit && <Button variant="secondary" iconStart={Plus} onClick={() => setPick(true)} data-open="add-tools">{t('Add tools', 'إضافة أدوات')}</Button>} />
      <PartIssues section="tools" />
      <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Tools', 'الأدوات')}>
        {a.tools.map((u) => {
          const x = tool(u.toolId);
          const trailing = x.change
            ? <StatusText tone="danger">{t('Withdrawn', 'مسحوبة')}</StatusText>
            : !x.inScope ? <StatusText tone="danger">{t('Outside your scope', 'خارج نطاقك')}</StatusText>
            : x.connection !== 'ok' ? <StatusText tone="danger">{x.connection === 'expired' ? t('Credentials expired', 'انتهت بيانات الاعتماد') : t('Connection down', 'الاتصال متوقف')}</StatusText>
            : <span className="text-caption text-fg-secondary">{w.level[u.level]}</span>;
          return (
            <ListRow key={u.toolId} locale={lang} title={bi(x.name)}
              meta={[<bdi key="k" dir="ltr" className="font-mono text-caption">{x.key}</bdi>, w.effect[x.effect], <span key="c"><Money amount={x.costPerCall} locale={lang} /> {t('per call', 'لكل طلب')}</span>]}
              trailing={trailing}
              actions={canEdit && (x.change
                ? <TextButton onClick={() => replace(u)}>{t(`Replace with ${bi(tool(x.change.replacementId!).name)}`, `الاستبدال بـ ${bi(tool(x.change.replacementId!).name)}`)}</TextButton>
                : <TextButton onClick={() => setEdit(u)}>{t('Settings', 'الإعدادات')}</TextButton>)} />
          );
        })}
      </ul>
      <p className="m-0 text-caption text-fg-tertiary">
        {t('Cost limit per run', 'حد التكلفة للتشغيل')}{': '}<Money amount={total} locale={lang} />{' '}{t('of', 'من')}{' '}<Money amount={RUN_LIMIT} locale={lang} />
      </p>

      <Section title={t('Skills', 'المهارات')} id="skills" count={a.skills.length}>
        <ul className="m-0 flex list-none flex-col p-0">
          {a.skills.map((s) => {
            const k = cat.skills.find((x) => x.id === s.skillId)!;
            const last = k.versions[k.versions.length - 1];
            return (
              <ListRow key={s.skillId} locale={lang} title={bi(k.name)} meta={[t(`Pinned to ${s.version}`, `مثبتة على ${s.version}`), bi(k.versions.find((v) => v.v === s.version)!.notes)]}
                trailing={last.v !== s.version ? <StatusText tone="warning">{t(`${last.v} available`, `${last.v} متاح`)}</StatusText> : <StatusText tone="success">{t('Latest', 'الأحدث')}</StatusText>}
                actions={canEdit && last.v !== s.version && <TextButton onClick={() => setSkillMove(k.id)}>{t('Review change', 'مراجعة التغيير')}</TextButton>} />
            );
          })}
        </ul>
      </Section>

      <Sheet open={pick} onOpenChange={setPick} locale={lang} size="lg" title={t('Add tools', 'إضافة أدوات')} meta={t('Admin approved catalogue', 'الفهرس المعتمد من المسؤول')}>
        <ScopePicker items={items} types={['tool']} mode="pick" showOutside limits locale={lang} label={t('Tools catalogue', 'فهرس الأدوات')}
          value={a.tools.map((u) => u.toolId)}
          onValueChange={(ids) => set({ tools: [...a.tools.filter((u) => ids.includes(u.toolId) || tool(u.toolId).change), ...ids.filter((id) => !a.tools.some((u) => u.toolId === id)).map(newUse)] })}
          onRequestAccess={(it) => setReq({ id: it.id, name: it.name, kind: 'tool' })} />
      </Sheet>
      {edit && <ToolSheet use={edit} tool={tool(edit.toolId)} onClose={() => setEdit(null)} onSave={(u) => { set({ tools: a.tools.map((x) => (x.toolId === u.toolId ? u : x)) }); setEdit(null); }} />}
      <RequestDialog item={req} onClose={() => setReq(null)} />
      {sk && pinned && latest && (
        <Dialog open onOpenChange={(o) => !o && setSkillMove(null)} size="lg" locale={lang} title={t(`Move ${bi(sk.name)} to ${latest.v}?`, `نقل ${bi(sk.name)} إلى ${latest.v}؟`)}
          description={t('Eval results go out of date until you run them again.', 'تصبح نتائج الاختبار قديمة حتى تعيد تشغيلها.')}
          confirmLabel={t(`Move to ${latest.v}`, `النقل إلى ${latest.v}`)} onConfirm={() => act(() => changeSkill(a.id, sk.id, latest.v), t(`${bi(sk.name)} moved to ${latest.v}.`, `نُقلت ${bi(sk.name)} إلى ${latest.v}.`))}>
          <DiffView locale={lang} labels={{ before: pinned.version, after: latest.v }} before={sk.versions.find((v) => v.v === pinned.version)!.changes} after={latest.changes}
            fields={[{ key: 'rate', label: t('Rate', 'النسبة') }, { key: 'rounding', label: t('Rounding', 'التقريب') }, { key: 'zeroRated', label: t('Zero rated', 'المعفاة') }]} />
        </Dialog>
      )}
    </>
  );
}

function ToolSheet({ use, tool, onClose, onSave }: { use: ToolUse; tool: CatalogTool; onClose: () => void; onSave: (u: ToolUse) => void }) {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const w = useWords();
  const [u, setU] = useState(use);
  const allowed = LEVELS.slice(LEVELS.indexOf(tool.minLevel));
  const over = u.costLimitRun > RUN_LIMIT;
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} locale={lang} title={bi(tool.name)} meta={<bdi dir="ltr">{tool.key}</bdi>}
      status={<StatusText tone={tool.effect === 'change' ? 'warning' : 'neutral'}>{w.effect[tool.effect]}</StatusText>}
      footer={<><Button variant="ghost" onClick={onClose}>{t('Cancel', 'إلغاء')}</Button><Button variant="primary" disabled={over || !u.ops.length} onClick={() => onSave(u)}>{t('Save tool', 'حفظ الأداة')}</Button></>}>
      <div className="flex flex-col gap-s5">
        <Field as="group" label={t('Allowed operations', 'العمليات المسموحة')} locale={lang} error={!u.ops.length ? t('Pick at least one operation.', 'اختر عملية واحدة على الأقل.') : undefined}>
          <div className="flex flex-col gap-s2">
            {tool.ops.map((o) => <Checkbox key={o.id} label={bi(o.label)} checked={u.ops.includes(o.id)} onCheckedChange={(c) => setU({ ...u, ops: c ? [...u.ops, o.id] : u.ops.filter((x) => x !== o.id) })} />)}
          </div>
        </Field>
        <Field label={t('Fixed inputs', 'مدخلات ثابتة')} locale={lang} optional hint={t('Example: internal addresses only', 'مثال: العناوين الداخلية فقط')}>
          <Input value={u.fixed} dir="auto" onChange={(e) => setU({ ...u, fixed: e.target.value })} />
        </Field>
        <Field label={t('Approval level', 'مستوى الاعتماد')} locale={lang} hint={t(`Minimum set by admin: ${w.level[tool.minLevel]}`, `الحد الأدنى من المسؤول: ${w.level[tool.minLevel]}`)}>
          <Select value={u.level} onChange={(e) => setU({ ...u, level: e.target.value as ApprovalLevel })} width="full">
            {allowed.map((l) => <option key={l} value={l}>{w.level[l]}</option>)}
          </Select>
        </Field>
        <div className="grid gap-s5 min-[720px]:grid-cols-3">
          <Field label={t('Retries', 'إعادة المحاولة')} locale={lang}><NumberInput value={u.retries} onValueChange={(v) => setU({ ...u, retries: v ?? 0 })} min={0} max={5} steppers locale={lang} decreaseLabel={t('Fewer retries', 'تقليل')} increaseLabel={t('More retries', 'زيادة')} /></Field>
          <Field label={t('Timeout', 'المهلة')} locale={lang}><NumberInput value={u.timeoutS} onValueChange={(v) => setU({ ...u, timeoutS: v ?? 30 })} min={5} max={600} unit={t('s', 'ث')} unitSpoken={t('seconds', 'ثانية')} locale={lang} /></Field>
          <Field label={t('Rate limit', 'حد المعدل')} locale={lang}><NumberInput value={u.ratePerMin} onValueChange={(v) => setU({ ...u, ratePerMin: v ?? 1 })} min={1} max={600} unit={t('per min', 'في الدقيقة')} locale={lang} /></Field>
        </div>
        <Field label={t('Cost limit per run', 'حد التكلفة للتشغيل')} locale={lang}
          error={over ? t(`Above the agent limit of SAR ${RUN_LIMIT.toFixed(2)} per run. Lower it or ask the owner to raise the budget.`, `أعلى من حد الوكيل ${RUN_LIMIT.toFixed(2)} ر.س للتشغيل. اخفضه أو اطلب من المالك رفع الميزانية.`) : undefined}>
          <NumberInput value={u.costLimitRun} onValueChange={(v) => setU({ ...u, costLimitRun: v ?? 0 })} format="money" min={0} locale={lang} />
        </Field>
      </div>
    </Sheet>
  );
}

// ---------- B6 knowledge ----------
export function KnowledgePart() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const n = useNames();
  const toast = useToast();
  const { a, set, cat, canEdit } = useDraft();
  const [pick, setPick] = useState(false);
  const [req, setReq] = useState<{ id: string; name: string; kind: 'library' } | null>(null);
  const lib = (id: string) => cat.libraries.find((x) => x.id === id)!;
  const items: ScopeItem[] = cat.libraries.filter((l) => !l.state).map((l) => ({
    id: l.id, type: 'library', name: bi(l.name), inScope: l.inScope, meta: [n.person(l.ownerId), t(`${l.docs} documents`, `${l.docs} مستندًا`)],
    stale: l.sync === 'stale' ? t('Behind freshness target', 'متأخرة عن هدف الحداثة') : undefined, unavailable: l.sync === 'failed' ? bi(l.error!) : undefined,
  }));
  const upload = () => {
    const f = { id: `u_${Date.now()}`, name: 'Supplier price list Dec.xlsx', ownerId: a.builderId, sizeMb: 2.3, expiresAt: new Date(Date.now() + 90 * 24 * H).toISOString(), status: 'processing' as const };
    set({ uploads: [f, ...a.uploads] });
    window.setTimeout(() => set({ uploads: [{ ...f, status: 'ready' }, ...a.uploads] }), 1200);
  };
  return (
    <>
      <PartHeader title={t('Knowledge', 'المعرفة')} actions={canEdit && <Button variant="secondary" iconStart={Plus} onClick={() => setPick(true)}>{t('Attach libraries', 'إرفاق مكتبات')}</Button>} />
      <PartIssues section="knowledge" />
      <ul className="m-0 flex list-none flex-col p-0" aria-label={t('Libraries', 'المكتبات')}>
        {a.libraries.map((id) => {
          const l = lib(id);
          const sync = l.state ? <StatusText tone="danger">{l.state === 'quarantined' ? t('Quarantined. Not used', 'معزولة ولا تُستخدم') : t('Removed. Not used', 'محذوفة ولا تُستخدم')}</StatusText>
            : l.sync === 'failed' ? <StatusText tone="danger" detail={bi(l.error!)}>{t('Sync failed', 'فشل التزامن')}</StatusText>
            : l.sync === 'stale' ? <StatusText tone="warning" detail={<RelativeTime date={l.lastSync} locale={lang} tone="inherit" />}>{t(`Target ${l.freshnessH} h`, `الهدف ${l.freshnessH} ساعة`)}</StatusText>
            : <StatusText tone="success" detail={<RelativeTime date={l.lastSync} locale={lang} tone="inherit" />}>{t('Synced', 'متزامنة')}</StatusText>;
          return (
            <ListRow key={id} locale={lang} title={bi(l.name)} trailing={sync}
              meta={[n.person(l.ownerId), t(`${l.docs.toLocaleString('en')} documents`, `${l.docs.toLocaleString('en')} مستندًا`),
                ...(l.lacking ? [<span key="x" className="text-status-warning-text">{t(`${l.lacking} people it is shared with cannot open it`, `${peopleAr(l.lacking)} ممن شوركوا لا يمكنهم فتحها`)}</span>] : [])]}
              actions={canEdit && <IconButton icon={Trash2} size="sm" label={t(`Detach ${bi(l.name)}`, `فصل ${bi(l.name)}`)} onClick={() => set({ libraries: a.libraries.filter((x) => x !== id) })} />} />
          );
        })}
      </ul>

      <Section title={t('Files for this agent only', 'ملفات لهذا الوكيل فقط')} id="files" count={a.uploads.length}
        actions={canEdit && <Button variant="secondary" size="sm" iconStart={UploadIcon} onClick={upload}>{t('Upload', 'رفع')}</Button>}>
        <p className="m-0 text-caption text-fg-tertiary">{t('Up to 20 files, 25 MB each. PDF, DOCX, XLSX or CSV.', 'حتى 20 ملفًا، 25 ميغابايت لكل ملف. PDF أو DOCX أو XLSX أو CSV.')}</p>
        <ul className="m-0 flex list-none flex-col p-0">
          {a.uploads.map((u) => {
            const soon = +new Date(u.expiresAt) - Date.now() < 7 * 24 * H;
            return (
              <ListRow key={u.id} locale={lang} title={<bdi dir="ltr">{u.name}</bdi>}
                meta={[n.person(u.ownerId), t(`${u.sizeMb} MB`, `${u.sizeMb} ميغابايت`), <span key="e">{t('Expires', 'ينتهي')} <RelativeTime date={u.expiresAt} locale={lang} tone="inherit" tense="future" /></span>]}
                trailing={u.status === 'failed' ? <StatusText tone="danger" detail={bi(u.error!)}>{t('Failed', 'فشل')}</StatusText>
                  : u.status === 'processing' ? <StatusText tone="neutral" pulse>{t('Processing', 'قيد المعالجة')}</StatusText>
                  : soon ? <StatusText tone="warning">{t('Expires soon', 'ينتهي قريبًا')}</StatusText> : <StatusText tone="success">{t('Ready', 'جاهز')}</StatusText>}
                actions={canEdit && (soon && u.status === 'ready'
                  ? <TextButton onClick={() => { set({ uploads: a.uploads.map((x) => (x.id === u.id ? { ...x, expiresAt: new Date(Date.now() + 90 * 24 * H).toISOString() } : x)) }); toast.show({ tone: 'success', message: t('Renewed for 90 days.', 'جُدّد لمدة 90 يومًا.') }); }}>{t('Renew', 'تجديد')}</TextButton>
                  : u.status === 'failed' ? <TextButton onClick={upload}>{t('Replace', 'استبدال')}</TextButton> : undefined)} />
            );
          })}
        </ul>
      </Section>

      <Section title={t('Answers', 'الإجابات')} id="answers">
        <Switch label={t('Require a citation for every claim', 'اشتراط مصدر لكل معلومة')} checked={a.citations} disabled={!canEdit} onCheckedChange={(c) => set({ citations: c })} />
        <Field as="group" label={t('When no source supports an answer', 'عندما لا يدعم أي مصدر الإجابة')} locale={lang}>
          <Radio value={a.noSource} orientation="horizontal" disabled={!canEdit} onValueChange={(v) => set({ noSource: v as 'say' | 'ask' })}
            options={[{ value: 'say', label: t('Say so', 'يصرّح بذلك') }, { value: 'ask', label: t('Ask the person', 'يسأل الشخص') }]} />
        </Field>
      </Section>

      <Sheet open={pick} onOpenChange={setPick} locale={lang} size="lg" title={t('Attach libraries', 'إرفاق مكتبات')}>
        <ScopePicker items={items} types={['library']} mode="pick" showOutside locale={lang} label={t('Libraries', 'المكتبات')} value={a.libraries}
          onValueChange={(ids) => set({ libraries: [...a.libraries.filter((x) => lib(x).state), ...ids.filter((x) => !lib(x).state)] })}
          onRequestAccess={(it) => setReq({ id: it.id, name: it.name, kind: 'library' })} />
      </Sheet>
      <RequestDialog item={req} onClose={() => setReq(null)} />
    </>
  );
}

// ---------- B7 model (D14 stand-in) ----------
export function ModelPart() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const nav = useNavigate();
  const { has } = useSession();
  const { a, set, cat, canEdit } = useDraft();
  const [req, setReq] = useState<{ id: string; name: string; kind: 'model' } | null>(null);
  const mayPick = has('admin') || has('fde');
  const def = cat.models.find((m) => m.isDefault)!;
  const retiring = Object.values(a.stepModels).map((id) => cat.models.find((m) => m.id === id)!).find((m) => m?.retiresAt);
  const steps = a.type === 'assistant' ? [{ id: 'main', objective: { en: 'Every answer', ar: 'كل الإجابات' }, tools: a.tools.map((x) => x.toolId) }] : a.tasks.length ? a.tasks : [{ id: 'main', objective: { en: 'The whole job', ar: 'العمل كله' }, tools: a.tools.map((x) => x.toolId) }];
  const why = (m: Model, needsTools: boolean) => (!m.allowed ? t('not allowed for you', 'غير مسموح لك') : needsTools && !m.caps.includes('tools') ? t('cannot use tools', 'لا يستخدم الأدوات') : '');
  const cols: DataTableColumn<Model>[] = [
    { id: 'name', header: t('Model', 'النموذج'), list: 'title', width: 170, cell: (m) => <span className="flex flex-col"><bdi dir="ltr">{m.name}</bdi>{m.retiresAt && <StatusText tone="warning">{t('Retiring', 'سيتقاعد')}</StatusText>}</span> },
    { id: 'route', header: t('Runs in', 'يعمل في'), list: 'meta', width: 170, cell: (m) => `${bi(m.route)}, ${bi(m.region)}` },
    { id: 'ar', header: t('Arabic score', 'درجة العربية'), align: 'end', width: 110, sortValue: (m) => m.arabic, list: 'meta', cell: (m) => <span className="tabular-nums">{m.arabic}</span> },
    { id: 'cost', header: t('Per 1k tokens', 'لكل 1000 رمز'), align: 'end', width: 120, sortValue: (m) => m.costPer1k, list: 'trailing', cell: (m) => <Money amount={m.costPer1k} locale={lang} decimals="auto" /> },
    { id: 'ctx', header: t('Window', 'السعة'), align: 'end', width: 90, priority: 'low', list: 'none', cell: (m) => <span className="tabular-nums">{m.contextK}k</span> },
    { id: 'allowed', header: t('For you', 'لك'), width: 120, list: 'none', cell: (m) => (m.allowed ? <StatusText tone="success">{t('Allowed', 'مسموح')}</StatusText> : <StatusText tone="neutral">{t('Not allowed', 'غير مسموح')}</StatusText>) },
  ];
  return (
    <>
      <PartHeader title={t('Model', 'النموذج')} />
      <PartIssues section="model" />
      <p className="m-0 text-body text-fg-primary">{t(`Organisation default: ${def.name} via ${def.route.en}, ${def.region.en}`, `الافتراضي للمنظمة: ${def.name} عبر ${def.route.ar}، ${def.region.ar}`)}</p>
      {retiring && (
        <InlineAlert tone="warning" locale={lang} message={<>{t(`${retiring.name} retires`, `يتقاعد ${retiring.name}`)} <RelativeTime date={retiring.retiresAt} locale={lang} tone="inherit" tense="future" mode="absolute" />{t(`. Run the eval set on ${cat.models.find((m) => m.id === retiring.replacementId)?.name} before it applies.`, `. شغّل مجموعة الاختبار على ${cat.models.find((m) => m.id === retiring.replacementId)?.name} قبل التطبيق.`)}</>}
          action={{ label: t('Run evals on replacement', 'تشغيل الاختبار على البديل'), onSelect: () => nav(`/build/agents/${a.id}/test?model=${retiring.replacementId}`) }} />
      )}
      <Field as="group" label={t('Which model', 'أي نموذج')} locale={lang} hint={mayPick ? undefined : t('Your admin has not allowed you to choose models.', 'لم يسمح لك المسؤول باختيار النماذج.')}
        hintAction={mayPick ? undefined : { label: t('Ask for it', 'اطلب ذلك'), onSelect: () => setReq({ id: 'model_choice', name: t('model choice', 'اختيار النموذج'), kind: 'model' }) }}>
        <Radio value={a.modelMode} disabled={!canEdit || !mayPick} onValueChange={(v) => set({ modelMode: v as 'default' | 'per_step' })} options={[
          { value: 'default', label: t('Use the organisation default', 'استخدام الافتراضي للمنظمة') },
          { value: 'per_step', label: a.type === 'workflow' ? t('Choose per step', 'الاختيار لكل خطوة') : t('Choose per task', 'الاختيار لكل مهمة') },
        ]} />
      </Field>
      {a.modelMode === 'per_step' && (
        <div className="flex flex-col gap-s4">
          {steps.map((s) => {
            const needsTools = s.tools.length > 0;
            return (
              <Field key={s.id} label={bi(s.objective)} locale={lang} disabled={!mayPick || !canEdit}
                hint={a.liveVersion ? t('A model change goes live only after the eval set passes.', 'لا يُطبَّق تغيير النموذج إلا بعد نجاح مجموعة الاختبار.') : undefined}>
                <Select value={a.stepModels[s.id] ?? def.id} width="full" disabled={!mayPick || !canEdit} onChange={(e) => set({ stepModels: { ...a.stepModels, [s.id]: e.target.value } })}>
                  {cat.models.map((m) => { const r = why(m, needsTools); return (
                    <option key={m.id} value={m.id} disabled={!!r}>{`${m.name} · ${bi(m.region)} · ${t('Arabic', 'العربية')} ${m.arabic} · ${t(`SAR ${m.costPer1k} per 1k`, `${m.costPer1k} ر.س لكل 1000`)}${r ? ` (${r})` : ''}`}</option>
                  ); })}
                </Select>
              </Field>
            );
          })}
        </div>
      )}
      <Section title={t('Models open to you', 'النماذج المتاحة لك')} id="models">
        <DataTable label={t('Models', 'النماذج')} locale={lang} density="compact" columns={cols} rows={cat.models} getRowId={(m) => m.id} rowLabel={(m) => m.name} paging="none" />
      </Section>
      <RequestDialog item={req} onClose={() => setReq(null)} />
    </>
  );
}
