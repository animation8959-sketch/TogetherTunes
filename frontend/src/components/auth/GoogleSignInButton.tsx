import React, { useEffect, useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import { apiFetch } from '../../services/api';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

let gisPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')));
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Unable to load Google Identity Services'));
    document.head.appendChild(s);
  });
  return gisPromise;
}

interface GoogleSignInButtonProps {
  onCredential: (credential: string) => Promise<void>;
  onError: (msg: string) => void;
  label?: string;
}

/**
 * Official Google Identity Services (Gmail / Google OAuth 2.0) Sign-In Button.
 * Reads client ID dynamically from backend GET /api/auth/providers (or VITE_GOOGLE_CLIENT_ID).
 * Never fakes authentication when GOOGLE_CLIENT_ID is not yet configured.
 */
export function GoogleSignInButton({ onCredential, onError, label = 'Continue with Gmail' }: GoogleSignInButtonProps) {
  const btnRef = useRef<HTMLDivElement | null>(null);
  const [clientId, setClientId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [gisReady, setGisReady] = useState(false);

  useEffect(() => {
    let active = true;
    const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';

    apiFetch<{ googleEnabled: boolean; googleClientId: string | null }>('/api/auth/providers')
      .then((res) => {
        if (!active) return;
        setClientId(res.googleClientId || envClientId);
      })
      .catch(() => {
        if (active) setClientId(envClientId);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!clientId || !btnRef.current) return;
    let cancelled = false;

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled || !btnRef.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response) => {
            if (!response.credential) {
              onError('Google sign-in was cancelled.');
              return;
            }
            try {
              await onCredential(response.credential);
            } catch (err: any) {
              onError(err?.message || 'Google sign-in failed.');
            }
          },
        });
        btnRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(btnRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          width: 320,
        });
        setGisReady(true);
      })
      .catch((err) => {
        if (!cancelled) onError(err?.message || 'Google Sign-In unavailable offline');
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, onCredential, onError]);

  if (loading) {
    return (
      <div className="w-full py-3 rounded-full border border-ivory-line bg-ivory text-center text-xs text-ink-muted">
        Checking Gmail Sign-In...
      </div>
    );
  }

  if (!clientId) {
    return (
      <button
        type="button"
        onClick={() => onError('Set GOOGLE_CLIENT_ID in backend .env to enable live Gmail Sign-In.')}
        className="w-full py-3 px-4 rounded-full border border-ivory-line bg-ivory text-ink text-sm font-medium inline-flex items-center justify-center gap-2.5 hover:border-teal/40 transition"
      >
        <Mail className="w-4 h-4 text-coral" />
        {label}
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-ochre-soft text-ochre-deep font-semibold">
          Setup key
        </span>
      </button>
    );
  }

  return (
    <div className="w-full flex flex-col items-center gap-1.5">
      <div ref={btnRef} className="min-h-[42px] flex items-center justify-center w-full" />
      {!gisReady && (
        <span className="text-[11px] text-ink-muted">Loading Google Sign-In...</span>
      )}
    </div>
  );
}
