"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.FLOW_VIDEO_HUMAN_ACTION = exports.NANO_BANANA_MODELS = exports.CAPABILITY_TTL_MS = void 0;
exports.CAPABILITY_TTL_MS = {
    VERIFIED: 30 * 60_000,
    QUOTA_EXHAUSTED: 0, // uses provider's own retry window instead
    NOT_AVAILABLE: 6 * 3_600_000, // re-check at most twice a day
    UNCONFIGURED: 5 * 60_000,
    UNVERIFIED: 5 * 60_000,
};
/**
 * Documented model catalog for the image capability (Nano Banana series).
 * Source: https://ai.google.dev/gemini-api/docs/image-generation (fetched
 * 2026-10-28). These are the REAL API model ids — not consumer product names.
 */
exports.NANO_BANANA_MODELS = [
    'gemini-nano-banana-2.1',
    'gemini-3.1-flash-image',
    'gemini-3.1-flash-lite-image',
    'gemini-3-pro-image',
    'gemini-2.5-flash-image',
];
/**
 * Google Flow: NO supported public API exists (verified against
 * ai.google.dev docs 2026-10-28 — Flow is a consumer web product; the Gemini
 * API video path is separate and paid-only). Video therefore always requires
 * a human-actionable handoff from this deployment.
 */
exports.FLOW_VIDEO_HUMAN_ACTION = {
    instructions: 'Google Flow has no supported public API. Generate the video manually in the Flow consumer app ' +
        '(labs.google/flow) with the provided prompt, download the finished file, then upload it to this ' +
        'workflow as an artifact. This adapter never automates an authenticated Google session: it cannot ' +
        'store or extract credentials, must not bypass anti-abuse controls, and UI changes would make the ' +
        'automation unreliable.',
    where: 'https://labs.google/flow (user-owned session, manual)',
};
