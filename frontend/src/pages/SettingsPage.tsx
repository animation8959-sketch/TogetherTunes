import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { SyncDiagnostics } from '../components/player/SyncDiagnostics';
import { useAuth } from '../context/AuthContext';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import { getServerUrl, setServerUrl } from '../services/api';

export function SettingsPage() {
  const { user, updateProfile } = useAuth();
  const { diagnostics } = useRoom();
  const { notify } = useToast();

  const [driftThresholdMs, setDriftThresholdMs] = useState(user?.settings.driftThresholdMs ?? 250);
  const [autoFadeSleep, setAutoFadeSleep] = useState(user?.settings.autoFadeSleep ?? true);
  const [showDiagnostics, setShowDiagnostics] = useState(user?.settings.showDiagnostics ?? false);
  const [serverUrl, setServerUrlInput] = useState(getServerUrl());
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [connStatus, setConnStatus] = useState<string>('');
  const [testingConn, setTestingConn] = useState(false);

  const testConnection = async () => {
    setTestingConn(true);
    setConnStatus('');
    try {
      const target = (serverUrl.trim().replace(/\/+$/, '')) || '';
      const res = await fetch(`${target}/api/health`, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const h = await res.json();
      setConnStatus(`Connected · v${h.version || '2.0'} · DB: ${h.databaseMode || 'local'} · Queue: ${h.queueMode || 'in_process'}`);
      notify('Backend server reachable!', 'sage');
    } catch (err: any) {
      setConnStatus(`Unreachable: ${err?.message || 'Check URL and CORS'}`);
      notify('Could not reach backend server', 'coral');
    } finally {
      setTestingConn(false);
    }
  };

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const triggerInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerUrl(serverUrl);
    try {
      await updateProfile({
        settings: {
          driftThresholdMs,
          autoFadeSleep,
          showDiagnostics,
          audioQuality: user?.settings.audioQuality || 'high',
        },
      });
      notify('Settings saved', 'sage');
    } catch (err: any) {
      notify(err?.message || 'Saved local server URL', 'ochre');
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold">Settings</h1>
        <p className="text-sm text-ink-muted mt-1">Tune real-time synchronization, backend endpoint, and sleep preferences.</p>
      </div>

      <form onSubmit={handleSave} className="tt-paper-card rounded-3xl p-6 space-y-5">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
            Backend Server URL (leave blank for default proxy)
          </label>
          <div className="flex gap-2">
            <input
              value={serverUrl}
              onChange={(e) => setServerUrlInput(e.target.value)}
              placeholder="https://api.your-domain.com"
              className="flex-1 min-w-0 px-4 py-3 rounded-2xl bg-ivory border border-ivory-line text-sm font-mono outline-none"
            />
            <button
              type="button"
              onClick={testConnection}
              disabled={testingConn}
              className="px-4 py-2 rounded-2xl bg-sage-soft text-sage-deep text-xs font-semibold shrink-0 hover:opacity-90 disabled:opacity-60"
            >
              {testingConn ? 'Testing...' : 'Test'}
            </button>
          </div>
          {connStatus && (
            <p className={`text-[11px] mt-1.5 font-medium ${connStatus.startsWith('Connected') ? 'text-sage-deep' : 'text-coral-deep'}`}>
              {connStatus}
            </p>
          )}
        </div>

        <div>
          <label className="flex justify-between text-xs font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
            <span>Drift Seek Threshold</span>
            <span className="font-mono text-teal">{driftThresholdMs} ms</span>
          </label>
          <input
            type="range"
            min={150}
            max={1200}
            step={50}
            value={driftThresholdMs}
            onChange={(e) => setDriftThresholdMs(Number(e.target.value))}
            className="w-full accent-teal"
          />
          <p className="text-[11px] text-ink-muted mt-1">
            Small drift uses smooth 0.98×–1.02× playback rate correction before ever issuing a hard seek.
          </p>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-semibold">Gentle Sleep Volume Fade</div>
            <div className="text-xs text-ink-muted">Gradually lower your local volume during the final 60s.</div>
          </div>
          <input type="checkbox" checked={autoFadeSleep} onChange={(e) => setAutoFadeSleep(e.target.checked)} className="w-5 h-5 accent-teal" />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-semibold">Show Sync Diagnostics on Player</div>
            <div className="text-xs text-ink-muted">Display RTT, clock offset, drift, and active adapter.</div>
          </div>
          <input type="checkbox" checked={showDiagnostics} onChange={(e) => setShowDiagnostics(e.target.checked)} className="w-5 h-5 accent-teal" />
        </label>

        <button type="submit" className="w-full py-3 rounded-full bg-teal text-ivory text-sm font-semibold">
          Save Preferences
        </button>
      </form>

      <SyncDiagnostics diag={diagnostics} />

      {installPrompt && (
        <div className="tt-paper-card rounded-3xl p-5 flex items-center justify-between gap-4">
          <div>
            <div className="font-serif text-lg font-semibold">Install TogetherTunes</div>
            <div className="text-xs text-ink-muted">Add directly to your phone or desktop home screen as a PWA.</div>
          </div>
          <button
            type="button"
            onClick={triggerInstall}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-teal text-ivory text-xs font-semibold shrink-0"
          >
            <Download className="w-4 h-4" /> Install
          </button>
        </div>
      )}
    </div>
  );
}
