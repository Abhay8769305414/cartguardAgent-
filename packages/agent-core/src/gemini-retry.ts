const DEFAULT_BACKOFF_MS = [15000, 30000, 45000] as const;

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as Record<string, any>;
  if (e.status === 429 || e.code === 429 || e.error?.code === 429) return true;
  if (e.error?.status === 'RESOURCE_EXHAUSTED') return true;
  const msg = String(e.message || '');
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
}

function parseRetryDelayMs(err: unknown): number | null {
  const raw = typeof err === 'object' && err !== null
    ? `${String((err as any).message || '')} ${safeStringify((err as any).details ?? (err as any).error?.details ?? '')}`
    : String(err || '');

  // Matches JSON `"retryDelay":"47s"` / `"retryDelay": "47.5s"` or `"Please retry in 47.2s"`
  const retryDelayMatch =
    raw.match(/retryDelay["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)s/i) ||
    raw.match(/retry\s+in\s+(\d+(?:\.\d+)?)s/i);

  if (!retryDelayMatch) return null;
  const seconds = parseFloat(retryDelayMatch[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  // Add 1s buffer to ensure the server-side quota window has cleared
  return Math.ceil(seconds * 1000) + 1000;
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Executes a live Gemini SDK call with automatic retry on HTTP 429 / RESOURCE_EXHAUSTED.
 * Honors server-provided retryDelay when present, otherwise backs off 15s -> 30s -> 45s.
 */
export async function callGeminiWithRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 3
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (!isRateLimitError(err) || attempt >= maxRetries) {
        throw err;
      }
      const fallbackMs =
        DEFAULT_BACKOFF_MS[Math.min(attempt, DEFAULT_BACKOFF_MS.length - 1)] ?? 45000;
      const delayMs = parseRetryDelayMs(err) ?? fallbackMs;
      attempt++;
      process.stderr.write(
        `[gemini-retry] 429 RESOURCE_EXHAUSTED — waiting ${Math.round(delayMs / 1000)}s before retry ${attempt}/${maxRetries}\n`
      );
      await sleep(delayMs);
    }
  }
}
