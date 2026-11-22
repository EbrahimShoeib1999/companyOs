/**
 * Provider error classification — shared between the AI provider layer
 * (ai-team) and the durable workflow engine (workflows).
 *
 * The provider adapter throws/stamps errors with a machine-readable prefix so
 * downstream layers can distinguish WHY a model call failed WITHOUT re-inspecting
 * SDK objects, and can decide a quota-safe recovery instead of a blind retry that
 * would re-consume a shared/pooled quota.
 *
 * Never logs or embeds API key material — callers sanitize before persisting.
 */

export type ProviderErrorKind =
  | 'QUOTA' // rate limit / daily quota exhausted (429 / RESOURCE_EXHAUSTED)
  | 'TRANSIENT' // timeout / 5xx capacity blip — safe to back off & retry
  | 'EMPTY' // SDK resolved but returned no text (must NOT be a false success)
  | 'AUTH' // API key rejected / permission denied (retry is pointless)
  | 'INVALID_MODEL' // model not found / unsupported (retry is pointless)
  | 'CONFIG' // provider not configured (surface BLOCKED, no retry)
  | 'OTHER';

export interface ProviderErrorInfo {
  kind: ProviderErrorKind;
  /** Credible "retry after" window in ms, parsed from the provider message. */
  retryAfterMs?: number;
}

/** Errors that must not be retried — retrying wastes budget and never succeeds. */
export function isNonRetryableProviderKind(kind: ProviderErrorKind): boolean {
  return kind === 'AUTH' || kind === 'INVALID_MODEL' || kind === 'CONFIG';
}

/**
 * Stamps a provider error with a machine-parseable tag. When a credible retry
 * window is known it is encoded as `|retryAfterMs=<n>` so the scheduler can
 * wait exactly that long instead of tight-looping against a hard quota.
 */
export function tagProviderError(kind: string, message: string, retryAfterMs?: number): string {
  const token = typeof retryAfterMs === 'number' && retryAfterMs > 0
    ? `${kind}|retryAfterMs=${Math.round(retryAfterMs)}`
    : kind;
  return `${token}: ${message}`;
}

/**
 * Parses a retry delay from a provider error string. Handles the Gemini forms
 * `Please retry in 13h38m2.5s`, a bare `retryDelay: 3600s`, and our own
 * `retryAfterMs=<n>` stamp. Returns undefined when nothing credible is found.
 */
export function parseRetryAfterMs(message: string): number | undefined {
  if (!message) return undefined;
  const stamp = /retryAfterMs=(\d+)/i.exec(message);
  if (stamp) {
    const v = Number(stamp[1]);
    return Number.isFinite(v) && v > 0 ? v : undefined;
  }
  const idx = message.toLowerCase().indexOf('retry in ');
  if (idx !== -1) {
    const tail = message.slice(idx + 'retry in '.length, idx + 'retry in '.length + 48);
    let ms = 0;
    const h = /(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?)/i.exec(tail);
    const m = /(\d+(?:\.\d+)?)\s*(?:m|mins?|minutes?)(?![a-z])/i.exec(tail);
    const s = /(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)(?![a-z])/i.exec(tail);
    if (h) ms += Number(h[1]) * 3_600_000;
    if (m) ms += Number(m[1]) * 60_000;
    if (s) ms += Number(s[1]) * 1_000;
    return ms > 0 ? Math.round(ms) : undefined;
  }
  const delay = /retry\s*delay[^0-9]*(\d+(?:\.\d+)?)\s*s(?:ec|econds?)?/i.exec(message);
  if (delay) return Math.round(Number(delay[1]) * 1000);
  return undefined;
}

/** Classifies a provider error message into a recovery category. */
export function classifyProviderError(message: string): ProviderErrorInfo {
  const m = String(message ?? '');
  const lower = m.toLowerCase();

  if (/provider_empty_response/.test(lower)) return { kind: 'EMPTY' };

  if (
    /provider_quota_exhausted|resource_exhausted|rate.?limit|\b429\b|quota|exceeded/.test(lower)
  ) {
    return { kind: 'QUOTA', retryAfterMs: parseRetryAfterMs(m) };
  }

  if (
    /provider_unconfigured|not configured|unconfigured|image_gen_api_key|missing required configuration/.test(lower)
  ) {
    return { kind: 'CONFIG' };
  }

  if (
    /provider_blocked|api_key_invalid|\b403\b|permission_denied|invalid.?api.?key|key_missing|auth/.test(lower)
  ) {
    return { kind: 'AUTH' };
  }

  if (/model.{0,24}(not\s+found|does\s+not\s+exist|unsupported)|unsupported\s+model|\b404\b|not_found|was\s+not\s+found|no\s+such\s+model/.test(lower)) {
    return { kind: 'INVALID_MODEL' };
  }

  if (/timeout|timed\s+out|\b50[0234]\b|unavailable|connection|econnreset|overload|capacity|backend/.test(lower)) {
    return { kind: 'TRANSIENT' };
  }

  return { kind: 'OTHER' };
}
