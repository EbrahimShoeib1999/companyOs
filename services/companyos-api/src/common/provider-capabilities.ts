/**
 * Mission 10 — Hybrid Google AI integration: typed provider capability layer.
 *
 * Provider-specific knowledge (models, quotas, retryability, human-interaction
 * requirements) lives HERE and in the adapters that consume it — never in the
 * durable workflow engine, which only sees ToolResult statuses.
 *
 * Capability verdicts are evidence-based:
 *  - VERIFIED           → observed working against the real service.
 *  - NOT_AVAILABLE      → observed refusal that a retry cannot fix (free-tier
 *                         limit 0, no billing, shut-down product API).
 *  - QUOTA_EXHAUSTED    → observed a real quota wall WITH a credible retry window.
 *  - UNVERIFIED         → documented to exist but not yet observed from this host.
 *  - UNCONFIGURED       → required credential is absent.
 */

export type CapabilityVerdict =
  | 'VERIFIED'
  | 'NOT_AVAILABLE'
  | 'QUOTA_EXHAUSTED'
  | 'UNVERIFIED'
  | 'UNCONFIGURED';

export type HumanInteraction = 'NONE' | 'OPTIONAL' | 'REQUIRED';

export type MediaKind = 'text' | 'image' | 'video';

/** What a caller must know to schedule a provider call safely. */
export interface ProviderCapability {
  /** Stable id used by tools + UI, e.g. 'gemini-text', 'nano-banana-image'. */
  id: string;
  kind: MediaKind;
  provider: string;
  /** Model id actually used (never switched to evade a shared quota). */
  model: string;
  /** Official docs the verdict is based on. */
  docsRef: string;
  verdict: CapabilityVerdict;
  /** Human-readable evidence for the verdict (redacted — never contains keys). */
  evidence: string;
  /** When verdict=QUOTA_EXHAUSTED: earliest credible retry time. */
  retryAfter?: string;
  /** Whether a retry could ever change the outcome. */
  retryable: boolean;
  /** True when invoking this capability acts on the outside world. */
  externalSideEffect: boolean;
  timeoutMs: number;
  maxAttempts: number;
  /** Artifact contract the adapter guarantees on success. */
  outputArtifact: { required: boolean; mimeTypes: string[]; minBytes: number };
  /** Whether a human must drive/authorize part of the flow. */
  humanInteraction: HumanInteraction;
  /** Exact manual handoff when humanInteraction != NONE. */
  humanAction?: { instructions: string; where: string };
  checkedAt: string;
}

/** Discovery cache: one probe result per capability, bounded TTLs. */
export interface CapabilityProbeResult {
  verdict: CapabilityVerdict;
  evidence: string;
  retryAfterMs?: number;
  /** TTL after which a re-probe is allowed. NOT_AVAILABLE is effectively permanent
   *  until configuration changes; QUOTA re-probes only at the credible window. */
  cacheUntilMs: number;
}

export const CAPABILITY_TTL_MS = {
  VERIFIED: 30 * 60_000,
  QUOTA_EXHAUSTED: 0, // uses provider's own retry window instead
  NOT_AVAILABLE: 6 * 3_600_000, // re-check at most twice a day
  UNCONFIGURED: 5 * 60_000,
  UNVERIFIED: 5 * 60_000,
} as const;

/**
 * Documented model catalog for the image capability (Nano Banana series).
 * Source: https://ai.google.dev/gemini-api/docs/image-generation (fetched
 * 2026-10-28). These are the REAL API model ids — not consumer product names.
 */
export const NANO_BANANA_MODELS = [
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-lite-image',
  'gemini-3-pro-image',
  'gemini-2.5-flash-image',
] as const;

/**
 * Google Flow: NO supported public API exists (verified against
 * ai.google.dev docs 2026-10-28 — Flow is a consumer web product; the Gemini
 * API video path is separate and paid-only). Video therefore always requires
 * a human-actionable handoff from this deployment.
 */
export const FLOW_VIDEO_HUMAN_ACTION = {
  instructions:
    'Google Flow has no supported public API. Generate the video manually in the Flow consumer app ' +
    '(labs.google/flow) with the provided prompt, download the finished file, then upload it to this ' +
    'workflow as an artifact. This adapter never automates an authenticated Google session: it cannot ' +
    'store or extract credentials, must not bypass anti-abuse controls, and UI changes would make the ' +
    'automation unreliable.',
  where: 'https://labs.google/flow (user-owned session, manual)',
} as const;
