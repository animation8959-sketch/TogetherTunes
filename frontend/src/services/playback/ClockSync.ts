/**
 * Multi-sample NTP-style clock offset estimator.
 * Takes up to 7 recent round-trip samples and picks the lowest-RTT median window
 * to minimize jitter and asymmetric latency spikes across mobile/Wi-Fi networks.
 */
export interface ClockSample {
  rttMs: number;
  offsetMs: number;
  atMs: number;
}

export class ClockSync {
  private samples: ClockSample[] = [];
  private readonly maxSamples = 7;

  addSample(clientSentMs: number, serverTimeMs: number, clientRecvMs = Date.now()): { rttMs: number; offsetMs: number } {
    const rttMs = Math.max(0, clientRecvMs - clientSentMs);
    const offsetMs = serverTimeMs - (clientSentMs + rttMs / 2);
    this.samples.push({ rttMs, offsetMs, atMs: clientRecvMs });
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
    return { rttMs: this.getRttMs(), offsetMs: this.getOffsetMs() };
  }

  private bestSamples(): ClockSample[] {
    if (this.samples.length === 0) return [];
    const sortedByRtt = [...this.samples].sort((a, b) => a.rttMs - b.rttMs);
    // Keep lowest-RTT half (minimum 1) to filter out network bufferbloat spikes
    const keep = Math.max(1, Math.ceil(sortedByRtt.length / 2));
    return sortedByRtt.slice(0, keep);
  }

  getOffsetMs(): number {
    const best = this.bestSamples();
    if (best.length === 0) return 0;
    const offsets = best.map((s) => s.offsetMs).sort((a, b) => a - b);
    return Math.round(offsets[Math.floor(offsets.length / 2)]);
  }

  getRttMs(): number {
    const best = this.bestSamples();
    if (best.length === 0) return 0;
    return Math.round(best.reduce((a, b) => a + b.rttMs, 0) / best.length);
  }

  getSampleCount(): number {
    return this.samples.length;
  }

  serverNowMs(): number {
    return Date.now() + this.getOffsetMs();
  }

  reset(): void {
    this.samples = [];
  }
}
