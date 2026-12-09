import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Dialog, LanguageToggle, RelativeTime, StatusText, ThemeToggle } from '@auton/ui';
import { setLang, setTheme, useBi, useLang, useT, useTheme } from '../../lib/i18n';
import { useSession } from '../../app/session';
import { lastSignInAgoMs } from './api';
import type { AccessGrant } from './types';

/** Frame for signed-out pages (sign in, signed out, session expired, invite, emergency):
 *  one centred column on the canvas, no box, wordmark at the start, language and theme at the end. */
export function PublicFrame({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) {
  const lang = useLang();
  const theme = useTheme();
  const t = useT();
  useEffect(() => { document.title = `${title} · Auton`; }, [title]);
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-fg-primary">
      <a href="#main" className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:start-s4 focus-visible:top-s4">{t('Skip to content', 'انتقل إلى المحتوى')}</a>
      <header className="flex items-center justify-between gap-s4 px-s5 py-s4">
        <span className="font-display text-heading text-fg-primary" translate="no">Auton</span>
        <div className="flex items-center gap-s2">
          <LanguageToggle value={lang} onValueChange={setLang} />
          <ThemeToggle value={theme} onValueChange={setTheme} locale={lang} />
        </div>
      </header>
      <main id="main" className="flex flex-1 justify-center px-s5 pb-s8 pt-s6 min-[720px]:pt-s8">
        <div className={wide ? 'flex w-full max-w-[560px] flex-col gap-s5' : 'flex w-full max-w-[400px] flex-col gap-s5'}>{children}</div>
      </main>
    </div>
  );
}

/** Heading block for public pages: one h1, at most one line under it. */
export function PublicHeading({ title, line }: { title: ReactNode; line?: ReactNode }) {
  return (
    <div className="flex flex-col gap-s2">
      <h1 className="font-display text-title-2 text-fg-primary">{title}</h1>
      {line && <p className="text-body text-fg-secondary">{line}</p>}
    </div>
  );
}

/** Only same-site paths are allowed as a return target (no open redirect). */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return null;
  if (next.startsWith('/sign-in') || next.startsWith('/signed-out') || next.startsWith('/session-expired')) return null;
  return next;
}

export const REMEMBER_KEY = 'auton-auth-last';
export function rememberAccount(email: string) { try { localStorage.setItem(REMEMBER_KEY, email); } catch { /* private mode */ } }
export function rememberedAccount(): string | null { try { return localStorage.getItem(REMEMBER_KEY); } catch { return null; } }

/** A1.9: high-impact changes ask for a recent sign-in. Wrap the action in `run`; the dialog appears when needed. */
let reauthAt = 0;
export function useReauth(windowMinutes: number) {
  const [pending, setPending] = useState<null | (() => void)>(null);
  const run = useCallback((fn: () => void) => {
    const age = reauthAt ? Date.now() - reauthAt : lastSignInAgoMs();
    if (age <= windowMinutes * 60e3) fn();
    else setPending(() => fn);
  }, [windowMinutes]);
  return { run, pending, clear: () => setPending(null) };
}

export function ReauthDialog({ state, windowMinutes }: { state: ReturnType<typeof useReauth>; windowMinutes: number }) {
  const t = useT();
  const lang = useLang();
  const { org } = useSession();
  const bi = useBi();
  return (
    <Dialog
      open={!!state.pending}
      onOpenChange={(o) => { if (!o) state.clear(); }}
      size="sm"
      locale={lang}
      title={t('Sign in again to continue', 'سجّل الدخول مجددًا للمتابعة')}
      description={t(
        `This change needs a sign-in from the last ${windowMinutes} minutes. Your last one was 2 hours ago.`,
        `يتطلب هذا التغيير دخولًا خلال آخر ${windowMinutes} دقيقة، وكان آخر دخول لك قبل ساعتين.`,
      )}
      confirmLabel={t(`Continue with ${bi(org.name)}`, `المتابعة عبر ${bi(org.name)}`)}
      pendingLabel={t('Waiting for sign-in', 'بانتظار الدخول')}
      onConfirm={async () => {
        await new Promise((r) => setTimeout(r, 1000));
        reauthAt = Date.now();
        const fn = state.pending;
        state.clear();
        fn?.();
      }}
    />
  );
}

/** F1.3: FDEs always see the customer they work in and when access ends (bar end of the shell). */
export function CustomerLine({ grant, orgLabel }: { grant?: AccessGrant; orgLabel: string }) {
  const t = useT();
  const lang = useLang();
  if (!grant?.endsAt) return <span className="text-caption text-fg-secondary"><bdi>{orgLabel}</bdi></span>;
  const soon = new Date(grant.endsAt).getTime() - Date.now() < 3 * 24 * 3600e3;
  return (
    <StatusText tone={soon ? 'warning' : 'neutral'} dot={false} aria-label={t(`Working in ${orgLabel}`, `تعمل في ${orgLabel}`)}>
      <span><bdi>{orgLabel}</bdi> · {t('access ends', 'ينتهي الوصول')} <RelativeTime date={grant.endsAt} locale={lang} tone="inherit" mode="absolute" /></span>
    </StatusText>
  );
}

/** A labelled settings row: label and hint at the start, value or control at the end; hairline between rows. */
export function Row({ label, hint, children, id }: { label: ReactNode; hint?: ReactNode; children?: ReactNode; id?: string }) {
  return (
    <div id={id} className="flex flex-col gap-s2 border-b border-default py-s4 last:border-b-0 min-[720px]:flex-row min-[720px]:items-baseline min-[720px]:justify-between min-[720px]:gap-s5">
      <div className="flex min-w-0 flex-col gap-s1 min-[720px]:max-w-[45%] min-[720px]:shrink-0">
        <span className="text-label text-fg-primary">{label}</span>
        {hint && <span className="text-caption text-fg-tertiary">{hint}</span>}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-s3 text-body-sm text-fg-primary min-[720px]:justify-end min-[720px]:text-end">{children}</div>
    </div>
  );
}

/** Section heading inside a page: a type/heading title with generous space above. */
export function SectionTitle({ children, actions, id }: { children: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <div className="mb-s4 mt-s6 flex items-center justify-between gap-s4 first:mt-0">
      <h2 id={id} className="font-display text-heading text-fg-primary">{children}</h2>
      {actions}
    </div>
  );
}
