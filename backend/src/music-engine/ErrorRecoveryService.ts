export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly recoverable: boolean;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR', recoverable = true) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.recoverable = recoverable;
  }
}

interface BreakerState {
  failures: number;
  openedAtMs: number | null;
}

/**
 * Error recovery + lightweight per-provider circuit breaker so one degraded
 * music provider, Whisper worker, or FFmpeg service never crashes playback.
 */
export class ErrorRecoveryService {
  private readonly breakers = new Map<string, BreakerState>();
  private readonly failureThreshold = 3;
  private readonly cooldownMs = 30_000;

  isOpen(serviceName: string): boolean {
    const state = this.breakers.get(serviceName);
    if (!state || state.openedAtMs === null) return false;
    if (Date.now() - state.openedAtMs > this.cooldownMs) {
      // Half-open retry
      this.breakers.set(serviceName, { failures: 0, openedAtMs: null });
      return false;
    }
    return true;
  }

  recordSuccess(serviceName: string): void {
    this.breakers.delete(serviceName);
  }

  recordFailure(serviceName: string): void {
    const state = this.breakers.get(serviceName) || { failures: 0, openedAtMs: null };
    const failures = state.failures + 1;
    this.breakers.set(serviceName, {
      failures,
      openedAtMs: failures >= this.failureThreshold ? Date.now() : null,
    });
  }

  async withFallback<T>(
    serviceName: string,
    fn: () => Promise<T>,
    fallback: T,
    timeoutMs = 8000,
  ): Promise<T> {
    if (this.isOpen(serviceName)) {
      return fallback;
    }
    try {
      const result = await Promise.race([
        fn(),
        new Promise<T>((_, reject) =>
          setTimeout(() => reject(new Error(`${serviceName} timed out after ${timeoutMs}ms`)), timeoutMs),
        ),
      ]);
      this.recordSuccess(serviceName);
      return result;
    } catch {
      this.recordFailure(serviceName);
      return fallback;
    }
  }
}

export const errorRecovery = new ErrorRecoveryService();
