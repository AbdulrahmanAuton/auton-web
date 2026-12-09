import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Button, ErrorState, Field, Input, InlineAlert, Link, Spinner, StatusText, TextButton, formatTime } from '@auton/ui';
import { ArrowLeft } from 'lucide-react';
import { useSession } from '../../app/session';
import { Shell } from '../../app/Shell';
import { useBi, useLang, useT } from '../../lib/i18n';
import { ApiError } from '../../api/mock';
import { checkLink, contactFor, discover, orgName, providerLabel, signInWithIdp } from './api';
import type { Discovery, LinkCheck, NoAccessReason } from './types';
import { PublicFrame, PublicHeading, rememberAccount, rememberedAccount, safeNext } from './ui';

const qs = (o: Record<string, string | null | undefined>) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Runs the identity provider round trip and routes on the outcome (M1 flow chart). */
export function useIdpSignIn() {
  const nav = useNavigate();
  const { signIn } = useSession();
  return async (email: string, orgId: string, next: string | null, linkOrg: string | null) => {
    const out = await signInWithIdp(email, orgId, linkOrg);
    switch (out.kind) {
      case 'ok':
        rememberAccount(email);
        signIn(out.personId);
        nav(`/sign-in/continue${qs({ next: next ?? (orgId === 'auton' ? '/fde/access' : null) })}`, { replace: true });
        return out;
      case 'idp_unreachable':
        nav(`/sign-in/unavailable${qs({ org: orgId, email, next })}`);
        return out;
      case 'no_access':
        nav(`/sign-in/no-access${qs({ reason: out.reason, org: out.orgId, email })}`);
        return out;
      case 'wrong_org':
        nav(`/sign-in/wrong-org${qs({ org: out.signedInOrgId, link_org: out.linkOrgId, email, pid: out.personId })}`);
        return out;
    }
  };
}

/** M1.1, A1.1, F1.1: single sign-on only. Email finds the organisation, then the organisation's identity provider. */
export function SignInPage() {
  const t = useT();
  const bi = useBi();
  const [params, setParams] = useSearchParams();
  const { user } = useSession();
  const next = safeNext(params.get('next'));
  const linkOrg = params.get('org');
  const [email, setEmail] = useState(params.get('email') ?? rememberedAccount() ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Discovery | null>(null);
  const [failure, setFailure] = useState<string>();
  const go = useIdpSignIn();
  const auto = useRef(false);

  const find = async (value: string) => {
    const v = value.trim();
    if (!v) { setError(t('Enter your work email.', 'أدخل بريد العمل.')); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setError(t('Enter an email like name@company.sa.', 'أدخل بريدًا مثل name@company.sa.')); return; }
    setBusy(true); setError(undefined); setFailure(undefined);
    try {
      const d = await discover(v);
      if (d.kind === 'unknown') setError(t(`No organisation uses ${d.domain} on Auton. Use your work email.`, `لا توجد منظمة تستخدم ${d.domain} في Auton. استخدم بريد العمل.`));
      else { setFound(d); setParams((p) => { p.set('email', v); return p; }, { replace: true }); }
    } catch {
      setFailure(t('Could not check your email. Check your connection and try again.', 'تعذّر التحقق من البريد. تحقّق من الاتصال وحاول مرة أخرى.'));
    } finally { setBusy(false); }
  };

  useEffect(() => {
    if (auto.current || !params.get('email')) return;
    auto.current = true;
    void find(params.get('email')!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (user) return <Navigate to={`/sign-in/continue${qs({ next })}`} replace />;

  const onEmail = (e: FormEvent) => { e.preventDefault(); void find(email); };
  const onContinue = async (e: FormEvent) => {
    e.preventDefault();
    if (!found || found.kind === 'unknown') return;
    setBusy(true); setFailure(undefined);
    try { await go(email.trim(), found.kind === 'auton' ? 'auton' : found.orgId, next, linkOrg); }
    catch (err) {
      setFailure(err instanceof ApiError && err.kind === 'offline'
        ? t('You are offline. Connect and try again.', 'لا يوجد اتصال. اتصل بالشبكة وحاول مرة أخرى.')
        : t('Sign-in did not finish. Try again.', 'لم يكتمل الدخول. حاول مرة أخرى.'));
      setBusy(false);
    }
  };

  const orgLabel = found?.kind === 'org' ? bi(found.orgName) : 'Auton';
  const provider = found && found.kind !== 'unknown' ? found.providerName : '';

  return (
    <PublicFrame title={t('Sign in', 'تسجيل الدخول')}>
      {!found ? (
        <>
          <PublicHeading title={t('Sign in to Auton', 'تسجيل الدخول إلى Auton')} />
          <form onSubmit={onEmail} noValidate className="flex flex-col gap-s4">
            <Field label={t('Work email', 'بريد العمل')} error={error}>
              <Input type="email" name="email" autoComplete="username" inputMode="email" dir="ltr" spellCheck={false}
                value={email} onChange={(e) => { setEmail(e.target.value); setError(undefined); }} placeholder="name@company.sa" />
            </Field>
            {failure && <InlineAlert tone="danger" message={failure} />}
            <Button type="submit" variant="primary" fullWidth loading={busy}>{t('Continue', 'متابعة')}</Button>
          </form>
        </>
      ) : (
        <>
          <PublicHeading
            title={<bdi>{orgLabel}</bdi>}
            line={<span className="inline-flex flex-wrap items-baseline gap-s2"><bdi dir="ltr">{email.trim()}</bdi>
              <TextButton tone="muted" type="button" onClick={() => { setFound(null); setParams((p) => { p.delete('email'); return p; }, { replace: true }); }}>{t('Change', 'تغيير')}</TextButton></span>}
          />
          <form onSubmit={onContinue} className="flex flex-col gap-s3">
            {failure && <InlineAlert tone="danger" message={failure} />}
            <Button type="submit" variant="primary" fullWidth loading={busy} autoFocus>
              {busy ? t(`Waiting for ${provider}`, `بانتظار ${provider}`) : t(`Continue with ${orgLabel}`, `المتابعة عبر ${orgLabel}`)}
            </Button>
            <span className="text-center text-caption text-fg-tertiary"><bdi dir="ltr">{provider}</bdi></span>
          </form>
        </>
      )}
    </PublicFrame>
  );
}

/** M1.6, S1.5: the identity provider does not answer. Try again; existing sessions keep running to their normal end. */
export function SignInUnavailablePage() {
  const t = useT();
  const lang = useLang();
  const [params] = useSearchParams();
  const orgId = params.get('org') ?? 'org_rf';
  const email = params.get('email') ?? '';
  const next = safeNext(params.get('next'));
  const provider = providerLabel(orgId);
  const go = useIdpSignIn();
  const [busy, setBusy] = useState(false);
  const [againAt, setAgainAt] = useState<Date>();
  const retry = async () => {
    setBusy(true);
    const out = await go(email, orgId, next, null).catch(() => null);
    if (!out || out.kind === 'idp_unreachable') setAgainAt(new Date());
    setBusy(false);
  };
  return (
    <PublicFrame title={t('Sign-in unavailable', 'تسجيل الدخول غير متاح')}>
      <PublicHeading
        title={t('Sign-in is unavailable right now', 'تسجيل الدخول غير متاح الآن')}
        line={t(`${provider} is not responding. Try again in a few minutes.`, `لا يستجيب ${provider}. حاول مرة أخرى بعد دقائق.`)}
      />
      <div className="flex flex-col gap-s3">
        <Button variant="primary" fullWidth loading={busy} onClick={retry}>{t('Try again', 'إعادة المحاولة')}</Button>
        {againAt && <StatusText tone="warning" live>{t(`Still unavailable at ${formatTime(againAt, lang)}.`, `ما زال غير متاح عند ${formatTime(againAt, lang)}.`)}</StatusText>}
      </div>
      <p className="text-body-sm text-fg-secondary">{t('Already signed in on another device? That session keeps working until it ends.', 'هل سجّلت الدخول على جهاز آخر؟ تبقى تلك الجلسة تعمل حتى موعد انتهائها.')}</p>
    </PublicFrame>
  );
}

/** M1.3: not set up, suspended or removed. Name the person to contact. */
export function NoAccessPage() {
  const t = useT();
  const bi = useBi();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const reason = (params.get('reason') ?? 'not_provisioned') as NoAccessReason;
  const orgId = params.get('org') ?? 'org_rf';
  const email = params.get('email');
  const c = contactFor(orgId);
  const titles: Record<NoAccessReason, string> = {
    not_provisioned: t('Your account is not set up in Auton yet', 'لم يُجهَّز حسابك في Auton بعد'),
    suspended: t('Your account is suspended', 'حسابك موقوف'),
    deprovisioned: t('Your account was removed from Auton', 'أُزيل حسابك من Auton'),
  };
  return (
    <PublicFrame title={titles[reason]}>
      <PublicHeading title={titles[reason]} line={t(`Contact ${bi(c.name)}, ${bi(c.title)}.`, `تواصل مع ${bi(c.name)}، ${bi(c.title)}.`)} />
      <div className="flex flex-col items-start gap-s3">
        <Link standalone href={`mailto:${c.email}`}><bdi dir="ltr">{c.email}</bdi></Link>
        {email && <span className="text-caption text-fg-tertiary">{t('Signed in as', 'تم الدخول باسم')} <bdi dir="ltr">{email}</bdi> · <bdi>{bi(orgName(orgId))}</bdi></span>}
      </div>
      <div><TextButton iconStart={ArrowLeft} mirrorIcon onClick={() => nav('/sign-in')}>{t('Use another account', 'استخدام حساب آخر')}</TextButton></div>
    </PublicFrame>
  );
}

/** A link from one organisation opened with an account from another. */
export function WrongOrgPage() {
  const t = useT();
  const bi = useBi();
  const nav = useNavigate();
  const { signIn } = useSession();
  const [params] = useSearchParams();
  const org = bi(orgName(params.get('org') ?? 'org_rf'));
  const linkOrg = bi(orgName(params.get('link_org') ?? 'org_jo'));
  const email = params.get('email') ?? '';
  const pid = params.get('pid');
  return (
    <PublicFrame title={t('Different organisation', 'منظمة مختلفة')}>
      <PublicHeading
        title={t(`This link is for ${linkOrg}`, `هذا الرابط يخص ${linkOrg}`)}
        line={<>{t('You signed in as', 'سجّلت الدخول باسم')} <bdi dir="ltr">{email}</bdi>{t(`, which belongs to ${org}.`, `، وهو حساب في ${org}.`)}</>}
      />
      <div className="flex flex-col gap-s3">
        <Button variant="primary" fullWidth onClick={() => nav('/sign-in')}>{t('Use another account', 'استخدام حساب آخر')}</Button>
        {pid && <Button variant="secondary" fullWidth onClick={() => { rememberAccount(email); signIn(pid); nav('/', { replace: true }); }}>{t(`Go to ${org}`, `الانتقال إلى ${org}`)}</Button>}
      </div>
    </PublicFrame>
  );
}

/** M1.2, M1.8: after sign-in open the linked item, or say why it cannot open and offer the inbox. Shows none of its content. */
export function ContinuePage() {
  const t = useT();
  const lang = useLang();
  const bi = useBi();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [check, setCheck] = useState<LinkCheck | 'error' | null>(null);

  useEffect(() => {
    if (!next) { nav('/', { replace: true }); return; }
    let live = true;
    checkLink(next).then((c) => { if (!live) return; if (c.kind === 'ok') nav(c.path, { replace: true }); else setCheck(c); }).catch(() => live && setCheck('error'));
    return () => { live = false; };
  }, [next, nav]);

  const inbox = { label: t('Go to inbox', 'الانتقال إلى الوارد'), href: '/inbox' };
  let body = (
    <div className="flex items-center gap-s3 py-s6 text-body-sm text-fg-secondary" role="status">
      <Spinner decorative />{t('Opening the item you were sent', 'جارٍ فتح العنصر المرسل إليك')}
    </div>
  );
  if (check === 'error') body = <ErrorState kind="failed" locale={lang} title={t('Could not open the link', 'تعذّر فتح الرابط')} retry={() => { setCheck(null); if (next) nav(0); }} link={inbox} headingLevel={2} />;
  else if (check?.kind === 'decided') body = <ErrorState kind="removed" locale={lang} headingLevel={2} title={t('This item was already decided', 'اتُّخذ القرار في هذا العنصر مسبقًا')}
    description={t(`Decided by ${bi(check.by)} at ${formatTime(new Date(check.at), lang)}.`, `اتخذه ${bi(check.by)} الساعة ${formatTime(new Date(check.at), lang)}.`)} link={inbox} />;
  else if (check?.kind === 'deleted') body = <ErrorState kind="not-found" locale={lang} headingLevel={2} title={t('This item was deleted', 'حُذف هذا العنصر')} description={t('Nothing from it is shown.', 'لا يُعرض أي شيء منه.')} link={inbox} />;
  else if (check?.kind === 'hidden') body = <ErrorState kind="permission" locale={lang} headingLevel={2} title={t('You can no longer see this item', 'لم يعد بإمكانك رؤية هذا العنصر')} description={t('It may have moved to someone else.', 'ربما انتقل إلى شخص آخر.')} link={inbox} />;

  return <Shell title={t('Opening link', 'فتح الرابط')} width="reading"><h1 className="sr-only">{t('Opening link', 'فتح الرابط')}</h1>{body}</Shell>;
}
