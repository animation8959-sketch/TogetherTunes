import React from 'react';
import { Activity } from 'lucide-react';
import { SyncDiagnostics as SyncDiagnosticsType } from '@shared/types';

export function SyncDiagnostics({ diag, dark = false }: { diag: SyncDiagnosticsType; dark?: boolean }) {
  const driftAbs = Math.abs(diag.driftMs);
  const driftTone = driftAbs < 120 ? 'text-sage-deep bg-sage-soft' : driftAbs < 350 ? 'text-ochre-deep bg-ochre-soft' : 'text-ivory bg-coral-deep';

  return (
    <div className={`rounded-2xl p-4 border text-xs ${dark ? 'bg-teal-card/70 border-ivory/15 text-ivory/85' : 'bg-ivory-card border-ivory-line text-ink'}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 font-semibold">
          <Activity className="w-4 h-4 text-ochre" />
          Real-Time Sync Diagnostics
        </div>
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${driftTone}`}>
          Drift: {diag.driftMs > 0 ? '+' : ''}{diag.driftMs} ms
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-[11px]">
        <div>
          <div className="opacity-60">RTT Latency</div>
          <div className="font-semibold">{diag.rttMs} ms ({diag.samples} samples)</div>
        </div>
        <div>
          <div className="opacity-60">Clock Offset</div>
          <div className="font-semibold">{diag.clockOffsetMs} ms</div>
        </div>
        <div>
          <div className="opacity-60">Correction</div>
          <div className="font-semibold capitalize">{diag.correctionMode} ({diag.playbackRate.toFixed(2)}×)</div>
        </div>
        <div>
          <div className="opacity-60">Adapter / Ver</div>
          <div className="font-semibold">{diag.adapter} · v{diag.stateVersion}</div>
        </div>
      </div>
    </div>
  );
}
