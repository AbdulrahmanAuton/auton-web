import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Button, FactsRow, Field, IdText, InlineAlert, Input, InputOTP, RelativeTime, Skeleton, StatusText, TextButton, Textarea, formatTime,
} from '@auton/ui';
import { ArrowLeft } from 'lucide-react';
import { useSession } from '../../app/session';
import { useApi } from '../../lib/query';
import { useBi, useLang, useT } from '../../lib/i18n';
import { ApiError } from '../../api/mock';
import { contactFor, emergencySignIn, getInvite, idpDown, orgName, providerLabel, type EmergencyResult } from './api';
import { useIdpSignIn } from './SignIn';
import { PublicFrame, PublicHeading, rememberedAccount, safeNext } from './ui';

/** M1.4: signed out. */
export function SignedOutPage() {
  const t = useT();
  const nav = useNavigate();
  const { user, signOut } = useSession();
  useEffect(() => { if (user) signOut(); }, [user, signOut]);
  return (
    <PublicFrame title={t('Signed out', 'تم تسجيل الخروج')}>
      <PublicHeading title={t('You are signed out', 'تم تسجيل خروجك')} />
      <Button variant="primary" fullWidth onClick={() => nav('/sign-in')}>{t('Sign in again', 'تسجيل الدخول مجددًا')}</Button>
    </PublicFrame>
  );
}

/** M1.7, S1.4: the session ended (idle or at its normal end). Sign in again and return to the same item, edits kept. */
export function SessionExpiredPage() {
  const t = useT();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { user, signOut } = useSession();
  const next = safeNext(params.get('next'));
  const idle = params.get('why') === 'idle';
  const draft = params.get('draft') === '1';
  const email = rememberedAccount();
  const go = useIdpSignIn();
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) signOut(); }, [user, signOut]);

  const again = async () => {
    const domain = email?.split('@')[1];
    if (!email || !domain) { nav(`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ''}`); return; }
    setBusy(true);
    const orgId = domain === 'auton.ai' ? 'auton' : 'org_rf';
    await go(email, orgId, next, null).catch(() => setBusy(false));
  };

  return (
    <PublicFrame title={t('Session ended', 'انتهت الجلسة')}>
      <PublicHeading
        title={t('Your session ended', 'انتهت جلستك')}
        line={idle
          ? t('Signed out after 30 minutes without activity. Sign in to continue where you were.', 'تم تسجيل الخروج بعد 30 دقيقة دون نشاط. سجّل الدخول لتكمل من حيث توقفت.')
          : t('Sign in to continue where you were.', 'سجّل الدخول لتكمل من حيث توقفت.')}
      />
      {draft && <StatusText tone="neutral">{t('Your unsaved edits are kept.', 'تعديلاتك غير المحفوظة محفوظة.')}</StatusText>}
      <div className="flex flex-col gap-s3">
        <Button variant="primary" fullWidth loading={busy} onClick={again}>{t('Sign in again', 'تسجيل الدخول مجددًا')}</Button>
        {email && <span className="text-center text-caption text-fg-tertiary"><bdi dir="ltr">{email}</bdi></span>}
      </div>
    </PublicFrame>
  );
}

/** Invite acceptance: an invited person signs in through the organisation's SSO; no Auton password. */
export function InvitePage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const { token = '' } = useParams();
  const { user, signOut } = useSession();
  const q = useApi(['invite', token], () => getInvite(token));
  const go = useIdpSignIn();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const title = t('Invitation', 'دعوة');

  if (q.isLoading) return <PublicFrame title={title}><Skeleton width="70%" /><Skeleton width="90%" /><Skeleton width="100%" /></PublicFrame>;
  if (q.error || !q.data) {
    const notFound = q.error instanceof ApiError && q.error.kind === 'not_found';
    return (
      <PublicFrame title={title}>
        <PublicHeading
          title={notFound ? t('This invite link is not valid', 'رابط الدعوة غير صالح') : t('Could not load the invite', 'تعذّر تحميل الدعوة')}
          line={notFound ? t('Check the link in your email, or ask for a new invite.', 'تحقّق من الرابط في بريدك أو اطلب دعوة جديدة.') : t('Try again in a moment.', 'حاول مرة أخرى بعد قليل.')}
        />
        {notFound ? <div><TextButton iconStart={ArrowLeft} mirrorIcon onClick={() => nav('/sign-in')}>{t('Go to sign in', 'الذهاب إلى تسجيل الدخول')}</TextButton></div>
          : <Button variant="primary" fullWidth onClick={() => q.refetch()}>{t('Try again', 'إعادة المحاولة')}</Button>}
      </PublicFrame>
    );
  }

  const inv = q.data;
  const org = bi(orgName(inv.orgId));
  const provider = providerLabel(inv.orgId);
  const toSignIn = <Button variant="primary" fullWidth onClick={() => nav('/sign-in')}>{t('Sign in', 'تسجيل الدخول')}</Button>;

  if (inv.status === 'expired') return (
    <PublicFrame title={title}>
      <PublicHeading title={t('This invite expired', 'انتهت صلاحية هذه الدعوة')}
        line={<>{t('It expired', 'انتهت في')} <RelativeTime date={inv.expiresAt} locale={lang} mode="absolute" tone="inherit" />. {t(`Ask ${bi(inv.invitedBy)} for a new one.`, `اطلب دعوة جديدة من ${bi(inv.invitedBy)}.`)}</>} />
    </PublicFrame>
  );
  if (inv.status === 'used') return (
    <PublicFrame title={title}>
      <PublicHeading title={t('This invite was already used', 'استُخدمت هذه الدعوة من قبل')} line={t('Sign in with your work account.', 'سجّل الدخول بحساب العمل.')} />
      {toSignIn}
    </PublicFrame>
  );
  if (inv.status === 'revoked') {
    const c = contactFor(inv.orgId);
    return (
      <PublicFrame title={title}>
        <PublicHeading title={t('This invite was withdrawn', 'سُحبت هذه الدعوة')} line={t(`Contact ${bi(c.name)} if you still need access.`, `تواصل مع ${bi(c.name)} إن كنت ما زلت بحاجة إلى الوصول.`)} />
      </PublicFrame>
    );
  }

  if (user && user.email !== inv.email) return (
    <PublicFrame title={title}>
      <PublicHeading title={<>{t('This invite is for', 'هذه الدعوة موجهة إلى')} <bdi dir="ltr">{inv.email}</bdi></>}
        line={<>{t('You are signed in as', 'أنت مسجّل الدخول باسم')} <bdi dir="ltr">{user.email}</bdi>.</>} />
      <Button variant="primary" fullWidth onClick={() => signOut()}>{t('Sign out and continue', 'تسجيل الخروج والمتابعة')}</Button>
    </PublicFrame>
  );
  if (user) return <Navigate to="/" replace />;

  const accept = async () => {
    setBusy(true); setFailed(false);
    try { await go(inv.email, inv.orgId, '/inbox', null); } catch { setFailed(true); setBusy(false); }
  };

  return (
    <PublicFrame title={title}>
      <PublicHeading title={t(`Join ${org} on Auton`, `الانضمام إلى ${org} في Auton`)}
        line={t(`${bi(inv.invitedBy)} invited you.`, `دعاك ${bi(inv.invitedBy)}.`)} />
      <FactsRow emptyText={t('Not set', 'غير محدد')} layout="stack" facts={[
        { label: t('Account', 'الحساب'), value: <bdi dir="ltr">{inv.email}</bdi> },
        { label: t('Expires', 'تنتهي'), value: <RelativeTime date={inv.expiresAt} locale={lang} tone="inherit" /> },
      ]} />
      <div className="flex flex-col gap-s3">
        {failed && <InlineAlert tone="danger" message={t('Sign-in did not finish. Try again.', 'لم يكتمل الدخول. حاول مرة أخرى.')} />}
        <Button variant="primary" fullWidth loading={busy} onClick={accept}>{t(`Continue with ${org}`, `المتابعة عبر ${org}`)}</Button>
        <span className="text-center text-caption text-fg-tertiary"><bdi dir="ltr">{provider}</bdi></span>
      </div>
    </PublicFrame>
  );
}

/** A1.5, A1.8 (D3 stand-in): break-glass admin sign-in while SSO is down. Emergency account, second factor, reason; recorded and every other admin told. */
export function EmergencySignInPage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const nav = useNavigate();
  const { signIn } = useSession();
  const down = idpDown();
  const [account, setAccount] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<EmergencyResult>();
  const [failed, setFailed] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!account.trim()) err.account = t('Enter the emergency account.', 'أدخل حساب الطوارئ.');
    if (!secret) err.secret = t('Enter the passphrase.', 'أدخل عبارة المرور.');
    if (code.length !== 6) err.code = t('Enter the 6 digit code.', 'أدخل الرمز المكوّن من 6 أرقام.');
    if (reason.trim().length < 10) err.reason = t('Say why, in a sentence. It goes on the record.', 'اذكر السبب في جملة، فهو يُسجَّل.');
    setErrors(err);
    if (Object.keys(err).length) return;
    setBusy(true); setFailed(false);
    try {
      const r = await emergencySignIn({ account, secret, code, reason });
      setRes(r);
      if (r.kind === 'bad_code') { setCode(''); setErrors({ code: t(`That code did not match. ${r.triesLeft} tries left.`, `الرمز غير مطابق. تبقّت ${r.triesLeft} محاولات.`) }); }
      if (r.kind === 'unknown_account') setErrors({ account: t('This is not an emergency account.', 'هذا ليس حساب طوارئ.') });
    } catch { setFailed(true); } finally { setBusy(false); }
  };

  const title = t('Emergency sign-in', 'دخول الطوارئ');

  if (res?.kind === 'ok') return (
    <PublicFrame title={title}>
      <PublicHeading title={t('Signed in with the emergency route', 'تم الدخول عبر مسار الطوارئ')}
        line={t(`${res.notified.map(bi).join(', ')} was told. This session ends at ${formatTime(new Date(res.endsAt), lang)} and cannot be extended.`, `أُبلغ ${res.notified.map(bi).join('، ')}. تنتهي هذه الجلسة الساعة ${formatTime(new Date(res.endsAt), lang)} ولا يمكن تمديدها.`)} />
      <FactsRow emptyText={t('Not set', 'غير محدد')} layout="stack" facts={[{ label: t('Recorded as', 'سُجّل برقم'), value: <IdText value={res.ledgerId} locale={lang} /> }]} />
      <Button variant="primary" fullWidth onClick={() => { signIn('p_noura'); nav('/admin/sso', { replace: true }); }}>{t('Open sign-in settings', 'فتح إعدادات الدخول')}</Button>
    </PublicFrame>
  );

  if (res?.kind === 'locked') return (
    <PublicFrame title={title}>
      <PublicHeading title={t('Emergency sign-in is locked', 'دخول الطوارئ مقفل')} line={t('Too many wrong codes. Locked for 15 minutes. All admins were told.', 'أخطاء كثيرة في الرمز. أُقفل لمدة 15 دقيقة، وأُبلغ جميع المسؤولين.')} />
    </PublicFrame>
  );

  return (
    <PublicFrame title={title}>
      <PublicHeading title={title} line={t('For admins when single sign-on is down. Every use is recorded and all other admins are told.', 'للمسؤولين عند تعطّل الدخول الموحّد. يُسجَّل كل استخدام ويُبلغ بقية المسؤولين.')} />
      {(!down || res?.kind === 'sso_up') && (
        <InlineAlert tone="warning" message={t('Single sign-on is working. Use the normal sign-in.', 'الدخول الموحّد يعمل. استخدم تسجيل الدخول المعتاد.')}
          action={{ label: t('Go to sign in', 'الذهاب إلى تسجيل الدخول'), onSelect: () => nav('/sign-in') }} />
      )}
      <form onSubmit={submit} noValidate className="flex flex-col gap-s4" aria-disabled={!down}>
        <Field label={t('Emergency account', 'حساب الطوارئ')} error={errors.account} disabled={!down}>
          <Input type="email" dir="ltr" autoComplete="username" spellCheck={false} value={account} onChange={(e) => setAccount(e.target.value)} placeholder="breakglass-1@riyadhfinance.sa" />
        </Field>
        <Field label={t('Passphrase', 'عبارة المرور')} error={errors.secret} disabled={!down}>
          <Input type="password" dir="ltr" autoComplete="current-password" value={secret} onChange={(e) => setSecret(e.target.value)} />
        </Field>
        <Field label={t('Security key code', 'رمز مفتاح الأمان')} error={errors.code} disabled={!down}>
          <InputOTP groups={[3, 3]} value={code} onChange={setCode} verifying={busy} />
        </Field>
        <Field label={t('Reason', 'السبب')} error={errors.reason} disabled={!down} hint={t('Recorded and sent to every other admin.', 'يُسجَّل ويُرسل إلى بقية المسؤولين.')}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('Microsoft Entra ID outage, incident INC-0418', 'انقطاع Microsoft Entra ID، الحادثة INC-0418')} />
        </Field>
        {failed && <InlineAlert tone="danger" message={t('Sign-in did not finish. Nothing was recorded. Try again.', 'لم يكتمل الدخول ولم يُسجَّل شيء. حاول مرة أخرى.')} />}
        <Button type="submit" variant="primary" fullWidth loading={busy} disabled={!down}>{t('Sign in', 'تسجيل الدخول')}</Button>
      </form>
    </PublicFrame>
  );
}
