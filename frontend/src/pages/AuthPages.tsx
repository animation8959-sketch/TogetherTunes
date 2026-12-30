import React, { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Server } from 'lucide-react';
import { GoogleSignInButton } from '../components/auth/GoogleSignInButton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getServerUrl, isNativeAppWithoutServer, setServerUrl } from '../services/api';

function ServerConfigDrawer() {
  const [open, setOpen] = useState(() => isNativeAppWithoutServer());
  const [url, setUrl] = useState(getServerUrl());
  const [status, setStatus] = useState('');
  const [testing, setTesting] = useState(false);

  const handleSaveAndTest = async () => {
    setTesting(true);
    setStatus('');
    const cleaned = url.trim().replace(/\/+$/, '');
    setServerUrl(cleaned);
    if (!cleaned) {
      setStatus('Cleared — using default origin proxy.');
      setTesting(false);
      return;
    }
    try {
      const res = await fetch(`${cleaned}/api/health`, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const h = await res.json();
      setStatus(`Connected · v${h.version || '2.0'} (${h.databaseMode || 'local'})`);
    } catch (err: any) {
      setStatus(`Unreachable: ${err?.message || 'Check URL and HTTPS'}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="pt-2 border-t border-ivory-line/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-ink-muted hover:text-teal transition py-1"
      >
        <Server className="w-3.5 h-3.5" />
        {open ? 'Hide Server Settings' : getServerUrl() ? 'Server Connected (Edit URL)' : 'Server Settings (Required on APK)'}
      </button>
      {open && (
        <div className="mt-2.5 p-3 rounded-2xl bg-ivory border border-ivory-line space-y-2">
          <p className="text-[11px] text-ink-muted">
            Enter your TogetherTunes backend URL (e.g. from Render, Docker, or your host):
          </p>
          <div className="flex gap-2">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://your-backend.onrender.com"
              autoCapitalize="none"
              autoCorrect="off"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-ivory-card border border-ivory-line text-xs font-mono outline-none focus:border-teal"
            />
            <button
              type="button"
              onClick={handleSaveAndTest}
              disabled={testing}
              className="px-3 py-2 rounded-xl bg-sage-soft text-sage-deep text-xs font-semibold shrink-0 disabled:opacity-60"
            >
              {testing ? '...' : 'Save & Test'}
            </button>
          </div>
          {status && (
            <p className={`text-[11px] font-medium ${status.startsWith('Connected') ? 'text-sage-deep' : 'text-coral-deep'}`}>
              {status}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const { notify } = useToast();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const handleGoogle = useCallback(async (credential: string) => {
    setErrorMsg('');
    await loginWithGoogle(credential);
    notify('Signed in with Gmail!', 'sage');
    nav('/home');
  }, [loginWithGoogle, nav, notify]);

  const handleGoogleErr = useCallback((msg: string) => {
    setErrorMsg(msg);
    notify(msg, 'ochre');
  }, [notify]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await login(email.trim().toLowerCase(), password);
      nav('/home');
    } catch (err: any) {
      const msg = err?.message || 'Unable to log in';
      setErrorMsg(msg);
      notify(msg, 'coral');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
      <div className="tt-paper-card rounded-[28px] max-w-md w-full p-7 sm:p-8 space-y-5">
        <div className="text-center">
          <Link to="/" className="font-serif italic text-3xl font-semibold text-teal">TogetherTunes</Link>
          <h1 className="font-serif text-2xl font-semibold text-ink mt-3">Welcome back</h1>
          <p className="text-sm text-ink-muted mt-1">Sign in to rejoin your private listening room.</p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-coral-soft border border-coral/40 px-4 py-3 text-xs text-coral-deep flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1.5">Email</label>
            <input
              type="email"
              required
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none focus:border-teal"
              placeholder="you@gmail.com"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1.5">Password</label>
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 pr-11 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none focus:border-teal"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-teal p-1"
                aria-label={showPw ? 'Hide password' : 'Show password'}
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-3.5 rounded-full bg-teal text-ivory font-semibold text-sm hover:bg-teal-cta disabled:opacity-60 transition"
          >
            {busy ? 'Signing in...' : 'Log In'}
          </button>
        </form>

        <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-ink-muted">
          <div className="flex-1 h-px bg-ivory-line" />
          <span>or</span>
          <div className="flex-1 h-px bg-ivory-line" />
        </div>

        <GoogleSignInButton
          onCredential={handleGoogle}
          onError={handleGoogleErr}
          label="Sign in with Gmail"
        />

        <p className="text-center text-xs text-ink-muted">
          New to TogetherTunes?{' '}
          <Link to="/signup" className="text-teal font-semibold hover:underline">Create an account</Link>
        </p>

        <ServerConfigDrawer />
      </div>
    </div>
  );
}

export function SignUpPage() {
  const { signup, loginWithGoogle } = useAuth();
  const { notify } = useToast();
  const nav = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [city, setCity] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const handleGoogle = useCallback(async (credential: string) => {
    setErrorMsg('');
    await loginWithGoogle(credential);
    notify('Welcome to TogetherTunes!', 'sage');
    nav('/home');
  }, [loginWithGoogle, nav, notify]);

  const handleGoogleErr = useCallback((msg: string) => {
    setErrorMsg(msg);
    notify(msg, 'ochre');
  }, [notify]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await signup(email.trim().toLowerCase(), password, displayName.trim(), city.trim() || undefined);
      notify('Welcome to TogetherTunes!', 'sage');
      nav('/home');
    } catch (err: any) {
      const msg = err?.message || 'Unable to sign up';
      setErrorMsg(msg);
      notify(msg, 'coral');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
      <div className="tt-paper-card rounded-[28px] max-w-md w-full p-7 sm:p-8 space-y-5">
        <div className="text-center">
          <Link to="/" className="font-serif italic text-3xl font-semibold text-teal">TogetherTunes</Link>
          <h1 className="font-serif text-2xl font-semibold text-ink mt-3">Create your account</h1>
          <p className="text-sm text-ink-muted mt-1">Start listening together from anywhere on earth.</p>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-coral-soft border border-coral/40 px-4 py-3 text-xs text-coral-deep flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1.5">Your Name</label>
              <input
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none focus:border-teal"
                placeholder="Aira"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1.5">City (optional)</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none focus:border-teal"
                placeholder="London"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1.5">Email</label>
            <input
              type="email"
              required
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none focus:border-teal"
              placeholder="you@gmail.com"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-muted uppercase tracking-wider mb-1.5">Password</label>
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 pr-11 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none focus:border-teal"
                placeholder="At least 6 characters"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-teal p-1"
                aria-label={showPw ? 'Hide password' : 'Show password'}
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-3.5 rounded-full bg-teal text-ivory font-semibold text-sm hover:bg-teal-cta disabled:opacity-60 transition"
          >
            {busy ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-ink-muted">
          <div className="flex-1 h-px bg-ivory-line" />
          <span>or</span>
          <div className="flex-1 h-px bg-ivory-line" />
        </div>

        <GoogleSignInButton
          onCredential={handleGoogle}
          onError={handleGoogleErr}
          label="Sign up with Gmail"
        />

        <p className="text-center text-xs text-ink-muted">
          Already have an account?{' '}
          <Link to="/login" className="text-teal font-semibold hover:underline">Log in</Link>
        </p>

        <ServerConfigDrawer />
      </div>
    </div>
  );
}
