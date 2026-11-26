import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FAIR } from '../lib/config.ts';
import { countdownText } from '../lib/countdown.ts';
import { useAuth } from '../state/auth.tsx';
import { Icon } from '../components/Icon.tsx';

export function Login() {
  const { sendCode, verifyCode, backend } = useAuth();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);
  const { headline } = countdownText();

  useEffect(() => {
    if (step === 'code') codeRef.current?.focus();
  }, [step]);

  const submitEmail = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const addr = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) return setError('Enter your full email address.');
    setBusy(true);
    const r = await sendCode(addr);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setEmail(addr);
    setStep('code');
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(code.trim())) return setError('Enter the 6-digit code from the email.');
    setBusy(true);
    const r = await verifyCode(email, code.trim());
    setBusy(false);
    if (!r.ok) setError(r.error);
  };

  const resend = async () => {
    setError('');
    setBusy(true);
    const r = await sendCode(email);
    setBusy(false);
    if (r.ok) setNotice('New code sent. It can take a minute to arrive.');
    else setError(r.error);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-brand text-on-brand">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
        <img src="/icons/icon.svg" alt="" width={64} height={64} className="rounded-2xl shadow-lift" />
        <p className="mt-6 text-sm font-semibold opacity-85">{headline}</p>
        <h1 className="mt-1 text-3xl leading-tight font-extrabold">
          {FAIR.name} {FAIR.year}
          <span className="block text-xl font-bold opacity-90">Student Guide</span>
        </h1>
        <p className="mt-3 opacity-90">
          {FAIR.dateLabel} · {FAIR.venue}, {FAIR.building}
        </p>
        <p className="mt-1 opacity-90">Pick out your next great opportunity before you walk in, and know exactly where to find it once you do.</p>

        <div className="mt-8 rounded-[var(--radius-card)] bg-surface p-5 text-ink shadow-lift">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand-ink">
            <Icon name="graduation" size={14} /> Kellogg students only
          </p>
          {step === 'email' ? (
            <form onSubmit={submitEmail} noValidate className="mt-4">
              <label htmlFor="email" className="block text-sm font-bold">Kellogg email</label>
              <input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@kellogg.northwestern.edu"
                aria-invalid={!!error}
                aria-describedby={error ? 'login-error' : undefined}
                className="mt-1.5 h-12 w-full rounded-xl border border-line bg-surface px-3.5 text-[16px]"
              />
              <button type="submit" disabled={busy} className="mt-4 min-h-12 w-full rounded-xl bg-brand font-bold text-on-brand disabled:opacity-60">
                {busy ? 'Sending…' : 'Email me a sign-in code'}
              </button>
            </form>
          ) : (
            <form onSubmit={submitCode} noValidate className="mt-4">
              <p className="text-sm">
                We sent a 6-digit code to <strong>{email}</strong>.
              </p>
              <label htmlFor="code" className="mt-3 block text-sm font-bold">Sign-in code</label>
              <input
                id="code"
                ref={codeRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                aria-invalid={!!error}
                aria-describedby={error ? 'login-error' : undefined}
                className="tabular mt-1.5 h-14 w-full rounded-xl border border-line bg-surface px-3.5 text-center text-2xl font-bold tracking-[0.4em]"
              />
              <button type="submit" disabled={busy} className="mt-4 min-h-12 w-full rounded-xl bg-brand font-bold text-on-brand disabled:opacity-60">
                {busy ? 'Checking…' : 'Sign in'}
              </button>
              <div className="mt-3 flex justify-between text-sm">
                <button type="button" onClick={() => { setStep('email'); setCode(''); setError(''); }} className="min-h-11 font-semibold text-brand-ink">Use a different email</button>
                <button type="button" onClick={() => void resend()} disabled={busy} className="min-h-11 font-semibold text-brand-ink">Send a new code</button>
              </div>
            </form>
          )}
          {error && <p id="login-error" role="alert" className="mt-3 rounded-xl bg-[var(--role-iu-bg)] p-3 text-sm font-semibold text-[var(--role-iu-ink)]">{error}</p>}
          {notice && <p role="status" className="mt-3 text-sm text-muted">{notice}</p>}
          {__DEMO__ && backend?.kind === 'demo' && (
            <p className="mt-3 rounded-xl bg-[var(--role-su-bg)] p-3 text-xs text-[var(--role-su-ink)]">
              <strong>Demo mode:</strong> no email is sent. Use any @kellogg.northwestern.edu address and code <strong>123456</strong>.
            </p>
          )}
        </div>
        <p className="mt-5 text-xs opacity-80">
          Privacy: this site stores only your email, your starred companies and visited marks. Your list is private to you; organizers can’t see it.
        </p>
      </main>
    </div>
  );
}
