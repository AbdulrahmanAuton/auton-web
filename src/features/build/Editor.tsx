import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ellipsis } from 'lucide-react';
import {
  PHONE, SegmentedControl, useMediaQuery,
  Button, Dialog, DiffView, IconButton, InlineAlert, Menu, SectionRail, Skeleton, StatusText, StickyBar, type StickyBarStatus,
} from '@auton/ui';
import { Shell } from '../../app/Shell';
import { useSession } from '../../app/session';
import { ApiError } from '../../api/mock';
import { Async, ListSkeleton, useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { discardDraft, getAgent, resolveConflict, saveDraft } from './api';
import type { BuildAgent, Issue, Section as SectionId } from './types';
import { AgentName, issuesAr, issuesOf, useAct, useNames, useWords, type Catalog } from './ui';
import { BuilderChat } from './Chat';
import { PreviewSheet } from './Preview';
import { BehaviourPart, IdentityPart, TypePart, StepsPart } from './PartsCore';
import { KnowledgePart, ModelPart, ToolsPart } from './PartsTools';
import { GuardrailsPart, MemoryPart, TriggersPart } from './PartsRun';
import { TestPage } from './Test';
import { PublishPage } from './Publish';
import { VersionsPage } from './Versions';
import { ChannelsPage, SharePage } from './Share';
import { MonitorPage } from './Monitor';
import { LifecyclePage } from './Lifecycle';

/** The agent builder (B1.7, B2 to B17, S13): one page, a rail of parts and pages, fields and the builder assistant kept in sync,
 *  autosave in words, conflicts refused and shown. StepBuilder is the workflow editor (WorkflowCanvas belongs to compose). */

type Draft = {
  a: BuildAgent; cat: Catalog; issues: Issue[]; status: StickyBarStatus;
  set: (p: Partial<BuildAgent>) => void;
  canEdit: boolean; isOwner: boolean; me: string;
  setWorkflowIssues: (n: number) => void;
  openPreview: () => void;
};
const Ctx = createContext<Draft | null>(null);
export const useDraft = () => { const c = useContext(Ctx); if (!c) throw new Error('useDraft outside the editor'); return c; };

const PARTS: SectionId[] = ['type', 'identity', 'behaviour', 'steps', 'tools', 'knowledge', 'model', 'memory', 'triggers', 'guardrails'];
const PAGES: SectionId[] = ['test', 'publish', 'versions', 'share', 'channels'];
const RUN: SectionId[] = ['monitor', 'lifecycle'];

export function AgentEditorPage() {
  const { id = '', section = 'identity' } = useParams();
  const t = useT();
  const bi = useBi();
  const q = useApi(['build', 'agent', id], () => getAgent(id));
  const title = q.data ? bi(q.data.agent.name) : t('Agent', 'الوكيل');
  return (
    <Shell title={title} width="full" breadcrumbs={[{ label: t('Build', 'البناء'), href: '/build' }, { label: title, loading: q.isLoading }]}>
      <Async q={q} what={{ en: 'this agent', ar: 'هذا الوكيل' }}
        skeleton={<div className="flex flex-col gap-s5"><Skeleton width="40%" /><ListSkeleton rows={8} /></div>}>
        {(d) => <EditorBody key={d.agent.id} data={d} section={section as SectionId} />}
      </Async>
    </Shell>
  );
}

function EditorBody({ data, section }: { data: Awaited<ReturnType<typeof getAgent>>; section: SectionId }) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const w = useWords();
  const n = useNames();
  const nav = useNavigate();
  const qc = useQueryClient();
  const act = useAct();
  const { user, has } = useSession();
  const [params, setParams] = useSearchParams();
  const me = user?.id ?? '';
  const cat: Catalog = { tools: data.tools, skills: data.skills, libraries: data.libraries, models: data.models };
  const [a, setA] = useState<BuildAgent>(() => structuredClone(data.agent));
  const [status, setStatus] = useState<StickyBarStatus>('saved');
  const [wfIssues, setWfIssues] = useState(0);
  const [conflict, setConflict] = useState(params.get('conflict') === 'open' && !!data.agent.remote);
  const [lost, setLost] = useState<string | null>(null);
  const [preview, setPreview] = useState(params.get('preview') === 'open');
  const [discard, setDiscard] = useState(false);
  const pending = useRef<Partial<BuildAgent>>({});
  const timer = useRef<number | undefined>(undefined);
  const view = params.get('view') === 'chat' ? 'chat' : 'fields';

  // Server changes from other actions (publish, eval runs) flow back in when nothing is waiting to save.
  useEffect(() => { if (!Object.keys(pending.current).length) setA(structuredClone(data.agent)); }, [data.agent]);

  const flush = async () => {
    const patch = pending.current;
    pending.current = {};
    if (!Object.keys(patch).length) return;
    try {
      await saveDraft(a.id, patch);
      setStatus('saved');
      await qc.invalidateQueries({ queryKey: ['build'] });
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'conflict') { pending.current = patch; setStatus('unsaved'); setConflict(true); return; }
      if (e instanceof ApiError && e.kind === 'denied') { setStatus('error'); setLost(e.message); return; }
      pending.current = { ...patch, ...pending.current };
      setStatus(navigator.onLine ? 'error' : 'offline');
    }
  };
  useEffect(() => () => { window.clearTimeout(timer.current); void flush(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<BuildAgent>) => {
    setA((x) => ({ ...x, ...p, unpublished: !!x.liveVersion || x.unpublished }));
    pending.current = { ...pending.current, ...p };
    setStatus('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 600);
  };

  // Cmd or Ctrl S forces a save.
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); window.clearTimeout(timer.current); void flush(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const issues = useMemo(() => issuesOf(a, cat, wfIssues), [a, wfIssues]); // eslint-disable-line react-hooks/exhaustive-deps
  const canEdit = (a.builderId === me || a.editors.includes(me) || has('fde')) && a.status !== 'archived';
  const isOwner = a.owner.ownerId === me && a.owner.state === 'accepted';
  const count = (s: SectionId) => issues.filter((i) => i.section === s).length;
  const tone = (s: SectionId) => (issues.some((i) => i.section === s && i.tone === 'danger') ? 'danger' as const : count(s) ? 'warning' as const : 'neutral' as const);
  const visibleParts = PARTS.filter((p) => p !== 'steps' || a.type !== 'assistant');
  const href = (s: SectionId) => `/build/agents/${a.id}/${s}`;
  const item = (s: SectionId) => ({ id: s, label: s === 'steps' && a.type === 'task' ? t('Tasks', 'المهام') : w.section[s], href: href(s), count: count(s) || undefined, tone: tone(s), countLabel: t(`${count(s)} to fix`, `${issuesAr(count(s))} بحاجة إلى إصلاح`) });
  const go = (s: string) => nav(`${href(s as SectionId)}${view === 'chat' ? '?view=chat' : ''}`);

  const isPart = PARTS.includes(section);
  const body = (() => {
    switch (section) {
      case 'type': return <TypePart />;
      case 'identity': return <IdentityPart />;
      case 'behaviour': return <BehaviourPart />;
      case 'steps': return <StepsPart />;
      case 'tools': return <ToolsPart />;
      case 'knowledge': return <KnowledgePart />;
      case 'model': return <ModelPart />;
      case 'memory': return <MemoryPart />;
      case 'triggers': return <TriggersPart />;
      case 'guardrails': return <GuardrailsPart />;
      case 'test': return <TestPage />;
      case 'publish': return <PublishPage />;
      case 'versions': return <VersionsPage />;
      case 'share': return <SharePage />;
      case 'channels': return <ChannelsPage />;
      case 'monitor': return <MonitorPage />;
      case 'lifecycle': return <LifecyclePage />;
      default: return <IdentityPart />;
    }
  })();

  const draftState = a.status === 'archived'
    ? <StatusText tone="neutral">{t('Archived', 'مؤرشف')}</StatusText>
    : a.unpublished && a.liveVersion
      ? <StatusText tone="warning">{t(`Unpublished changes · live ${a.liveVersion}`, `تغييرات غير منشورة · المنشور ${a.liveVersion}`)}</StatusText>
      : <StatusText tone={w.status[a.status][1]}>{a.liveVersion && !a.unpublished ? t(`Live ${a.liveVersion}`, `منشور ${a.liveVersion}`) : t(`Draft ${a.draftVersion}`, `مسودة ${a.draftVersion}`)}</StatusText>;

  const blockers = issues.filter((i) => i.blocker).length;
  const phone = useMediaQuery(PHONE);
  const modeCtl = { value: view, label: t('Edit by', 'التحرير عبر'), onValueChange: (v: string) => setParams((p) => { if (v === 'chat') p.set('view', 'chat'); else p.delete('view'); return p; }, { replace: true }),
    options: [{ value: 'fields', label: t('Fields', 'الحقول') }, { value: 'chat', label: t('Conversation', 'المحادثة') }] };
  const ctx: Draft = { a, cat, issues, status, set, canEdit, isOwner, me, setWorkflowIssues: setWfIssues, openPreview: () => setPreview(true) };

  return (
    <Ctx.Provider value={ctx}>
      <div className="flex flex-col gap-s5">
        <StickyBar position="section" locale={lang} status={status} onRetry={() => void flush()}
          start={<span className="flex min-w-0 items-center gap-s3"><span className="min-w-0 truncate text-label text-fg-primary"><AgentName a={a} /></span>{!phone && draftState}</span>}
          mode={phone ? undefined : modeCtl}
          end={(
            <span className="flex items-center gap-s2">
              {!phone && <Button variant="secondary" size="sm" onClick={() => setPreview(true)} data-open="preview">{t('Preview', 'معاينة')}</Button>}
              {section !== 'publish' && a.status !== 'archived' && (
                <Button variant={isPart ? 'primary' : 'secondary'} size="sm" onClick={() => go('publish')}>
                  {blockers ? t(`Publish · ${blockers} to fix`, `نشر · ${issuesAr(blockers)}`) : t('Publish', 'نشر')}
                </Button>
              )}
              <Menu align="end" trigger={<IconButton icon={Ellipsis} size="sm" label={t(`More actions for ${bi(a.name)}`, `إجراءات أخرى لـ ${bi(a.name)}`)} />} items={[
                ...(phone ? [{ label: t('Preview', 'معاينة'), onSelect: () => setPreview(true) }] : []),
                { label: t('Discard changes', 'تجاهل التغييرات'), onSelect: () => setDiscard(true), disabled: !a.unpublished || !a.liveVersion, reason: t('No unpublished changes.', 'لا توجد تغييرات غير منشورة.') },
                { label: t('Duplicate', 'إنشاء نسخة'), href: `/build/agents/new?way=duplicate&from=${a.id}` },
                { label: t('Open owner view', 'فتح عرض المالك'), href: `/agents/${a.id}` },
                { type: 'separator' },
                { label: t('Archive or delete', 'أرشفة أو حذف'), href: href('lifecycle'), tone: 'danger' },
              ]} />
            </span>
          )} />
        {phone && (
          <div className="flex flex-col gap-s3">
            {draftState}
            <SegmentedControl {...modeCtl} />
          </div>
        )}

        {!canEdit && a.status !== 'archived' && <InlineAlert tone="neutral" locale={lang} message={t(`You can view this agent. Ask ${n.person(a.builderId)} to add you as an editor.`, `يمكنك عرض هذا الوكيل. اطلب من ${n.person(a.builderId)} إضافتك محررًا.`)} />}
        {lost && <InlineAlert tone="danger" locale={lang} live="assertive" focusOnMount message={t('You can no longer edit this agent. Your last change was not saved.', 'لم يعد بإمكانك تحرير هذا الوكيل، ولم يُحفظ آخر تغيير.')} action={{ label: t('Copy my change', 'نسخ تغييري'), onSelect: () => void navigator.clipboard?.writeText(JSON.stringify(pending.current)) }} />}

        <div className="flex items-start gap-s6 max-[719px]:flex-col max-[719px]:items-stretch max-[719px]:gap-s4">
          <SectionRail mode="route" activeId={section} onNavigate={go} label={t('Agent parts', 'أجزاء الوكيل')} locale={lang}
            groups={[
              { label: t('Build', 'البناء'), items: visibleParts.map(item) },
              { label: t('Ship', 'الإطلاق'), items: PAGES.map(item) },
              { label: t('Run', 'التشغيل'), items: RUN.map(item) },
            ]} />
          <div className={`min-w-0 flex-1 ${view === 'chat' ? 'max-[1099px]:hidden' : ''}`}>
            <div className="flex max-w-[880px] flex-col gap-s5">{body}</div>
          </div>
          {view === 'chat' && (
            <aside aria-label={t('Builder assistant', 'مساعد البناء')} className="w-full shrink-0 min-[1100px]:sticky min-[1100px]:top-s4 min-[1100px]:w-[380px]">
              <BuilderChat />
            </aside>
          )}
        </div>
      </div>

      <PreviewSheet open={preview} onOpenChange={setPreview} />
      {a.remote && <ConflictDialog open={conflict} onOpenChange={setConflict} mine={(pending.current.instructions as BuildAgent['instructions'] | undefined)?.en ?? a.instructions.en}
        onDone={async (keep, mine) => { pending.current = {}; await act(() => resolveConflict(a.id, keep, mine), keep === 'mine' ? t('Your version saved.', 'حُفظت نسختك.') : t('Their version kept.', 'أُبقيت النسخة الأخرى.')); setStatus('saved'); }} />}
      <Dialog open={discard} onOpenChange={setDiscard} tone="danger" locale={lang} title={t('Discard unpublished changes?', 'تجاهل التغييرات غير المنشورة؟')}
        description={t(`The draft goes back to live version ${a.liveVersion}. This cannot be undone.`, `تعود المسودة إلى الإصدار المنشور ${a.liveVersion}، ولا يمكن التراجع عن ذلك.`)}
        confirmLabel={t('Discard changes', 'تجاهل التغييرات')} onConfirm={() => act(() => discardDraft(a.id), t('Changes discarded.', 'تم تجاهل التغييرات.'))} />
    </Ctx.Provider>
  );
}

/** S13.6: a save from an older version is refused; both versions shown so the builder merges, never a silent overwrite. */
function ConflictDialog({ open, onOpenChange, mine, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; mine: string; onDone: (keep: 'mine' | 'theirs', mine: string) => Promise<void> }) {
  const t = useT();
  const lang = useLang();
  const n = useNames();
  const { a } = useDraft();
  const r = a.remote!;
  const [keep, setKeep] = useState<'mine' | 'theirs'>('mine');
  return (
    <Dialog open={open} onOpenChange={onOpenChange} size="lg" locale={lang} dismissible={false}
      title={t(`${n.person(r.by)} saved a newer draft`, `حفظ ${n.person(r.by)} مسودة أحدث`)}
      description={t('Your change was not saved. Review both and choose what to keep.', 'لم يُحفظ تغييرك. راجع النسختين واختر ما تبقيه.')}
      confirmLabel={keep === 'mine' ? t('Keep mine', 'إبقاء نسختي') : t('Keep theirs', 'إبقاء نسختهم')}
      onConfirm={() => onDone(keep, mine)}>
      <div className="flex flex-col gap-s4">
        <DiffView mode="conflict" locale={lang} before={{ instructions: a.instructions.en }} after={{ instructions: mine }} theirs={{ instructions: r.theirs }}
          fields={[{ key: 'instructions', label: t('Instructions', 'التعليمات') }]} />
        <div className="flex flex-wrap gap-s3">
          <Button variant={keep === 'mine' ? 'secondary' : 'ghost'} aria-pressed={keep === 'mine'} onClick={() => setKeep('mine')}>{t('Mine', 'نسختي')}</Button>
          <Button variant={keep === 'theirs' ? 'secondary' : 'ghost'} aria-pressed={keep === 'theirs'} onClick={() => setKeep('theirs')}>{t('Theirs', 'نسختهم')}</Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Small wrapper for part pages: a heading line and the content. */
export function PartHeader({ title, actions, children }: { title: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-s2">
      <div className="flex flex-wrap items-center justify-between gap-s3">
        <h1 className="m-0 font-display text-title-2 text-fg-primary">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-s3">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/** Issues for one part, each a single line with its tone. */
export function PartIssues({ section }: { section: SectionId }) {
  const { issues } = useDraft();
  const lang = useLang();
  const list = issues.filter((i) => i.section === section);
  if (!list.length) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-s2 p-0" aria-label={lang === 'ar' ? 'بحاجة إلى إصلاح' : 'To fix'}>
      {list.map((i, k) => <li key={k}><StatusText tone={i.tone}>{i.text[lang]}</StatusText></li>)}
    </ul>
  );
}
