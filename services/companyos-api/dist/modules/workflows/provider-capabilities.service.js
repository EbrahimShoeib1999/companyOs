"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var ProviderCapabilitiesService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProviderCapabilitiesService = void 0;
const common_1 = require("@nestjs/common");
const provider_capabilities_1 = require("../../common/provider-capabilities");
/**
 * Mission 10 — capability discovery + image adapter.
 *
 * One bounded probe per capability with cached verdicts; the exhausted text
 * quota and NOT_AVAILABLE verdicts are NEVER re-polled aggressively. Provider
 * knowledge stays behind this service — the workflow engine and tools only see
 * ProviderCapability + ToolResult values.
 *
 * Security: the API key is read from the backend environment only, is never
 * returned in any structure, and all provider messages are redacted before
 * caching/reporting.
 */
let ProviderCapabilitiesService = ProviderCapabilitiesService_1 = class ProviderCapabilitiesService {
    logger = new common_1.Logger(ProviderCapabilitiesService_1.name);
    cache = new Map();
    /** Env-configured image model (single model — discovery never switches models to evade quota). */
    get imageModel() {
        return (process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image').trim();
    }
    get textModel() {
        return (process.env.GEMINI_MODEL || 'gemini-3.5-flash').trim();
    }
    hasKey() {
        const k = process.env.GEMINI_API_KEY?.trim();
        return !!k && k.length > 5;
    }
    /** Redact any key-shaped token before an error string is cached or surfaced. */
    redact(message) {
        return String(message ?? '')
            .replace(/AIza[0-9A-Za-z_\-]{20,}/g, '[REDACTED_KEY]')
            .replace(/AQ\.[0-9A-Za-z_\-]{10,}/g, '[REDACTED_KEY]')
            .replace(/\s+/g, ' ')
            .slice(0, 300);
    }
    /**
     * Bounded discovery for the image capability: exactly ONE minimal generation
     * attempt per cache window, classified into an evidence-backed verdict:
     *  - free-tier limit 0 / permanent refusal  → NOT_AVAILABLE (needs billing)
     *  - 429 with a credible retry window       → QUOTA_EXHAUSTED
     *  - model not found / not granted          → NOT_AVAILABLE
     *  - key absent                             → UNCONFIGURED
     *  - image bytes returned                   → VERIFIED
     */
    async probeImageCapability() {
        const cached = this.cache.get('image');
        if (cached && cached.cacheUntilMs > Date.now())
            return cached;
        if (!this.hasKey()) {
            const res = {
                verdict: 'UNCONFIGURED',
                evidence: 'GEMINI_API_KEY is not set in the backend environment.',
                cacheUntilMs: Date.now() + provider_capabilities_1.CAPABILITY_TTL_MS.UNCONFIGURED,
            };
            this.cache.set('image', { ...res, checkedAt: new Date().toISOString() });
            return res;
        }
        let result;
        try {
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const { GoogleGenAI } = require('@google/genai');
            const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });
            const r = await ai.models.generateContent({
                model: this.imageModel,
                contents: 'A tiny simple red circle on white background, nothing else.',
                config: { responseModalities: ['IMAGE'] },
            });
            const parts = r?.candidates?.[0]?.content?.parts ?? [];
            const img = parts.find((p) => p.inlineData || p.inline_data);
            const data = img?.inlineData?.data ?? img?.inline_data?.data;
            if (data && Buffer.from(data, 'base64').length > 100) {
                result = {
                    verdict: 'VERIFIED',
                    evidence: `One real image (${Buffer.from(data, 'base64').length} bytes) generated via model ${this.imageModel}.`,
                    cacheUntilMs: Date.now() + provider_capabilities_1.CAPABILITY_TTL_MS.VERIFIED,
                };
            }
            else {
                result = {
                    verdict: 'NOT_AVAILABLE',
                    evidence: 'Provider responded without image bytes for an image-modality request.',
                    cacheUntilMs: Date.now() + provider_capabilities_1.CAPABILITY_TTL_MS.NOT_AVAILABLE,
                };
            }
        }
        catch (e) {
            const msg = this.redact(e?.message ?? e);
            const lower = msg.toLowerCase();
            if (/limit:\s*0/.test(lower)) {
                // Free-tier ceiling of zero is a configuration wall, not a spent quota:
                // retrying today can never succeed — billing must be enabled.
                result = {
                    verdict: 'NOT_AVAILABLE',
                    evidence: `Free-tier limit is 0 for this model (requires a billed API project): ${msg}`,
                    cacheUntilMs: Date.now() + provider_capabilities_1.CAPABILITY_TTL_MS.NOT_AVAILABLE,
                };
            }
            else if (/429|quota|resource_exhausted|retry in/.test(lower)) {
                const retryMs = this.parseRetryMs(msg);
                result = {
                    verdict: 'QUOTA_EXHAUSTED',
                    evidence: msg,
                    retryAfterMs: retryMs,
                    cacheUntilMs: Date.now() + Math.min(retryMs ?? provider_capabilities_1.CAPABILITY_TTL_MS.NOT_AVAILABLE, 3_600_000),
                };
            }
            else if (/not.?found|unsupported|404|was not found|permission/i.test(lower)) {
                result = {
                    verdict: 'NOT_AVAILABLE',
                    evidence: `Model ${this.imageModel} is not available for this key: ${msg}`,
                    cacheUntilMs: Date.now() + provider_capabilities_1.CAPABILITY_TTL_MS.NOT_AVAILABLE,
                };
            }
            else {
                result = {
                    verdict: 'UNVERIFIED',
                    evidence: `Probe failed without a classifiable verdict: ${msg}`,
                    cacheUntilMs: Date.now() + provider_capabilities_1.CAPABILITY_TTL_MS.UNVERIFIED,
                };
            }
        }
        this.cache.set('image', { ...result, checkedAt: new Date().toISOString() });
        this.logger.log(`image capability probe → ${result.verdict}`);
        return result;
    }
    /** Snapshot of every capability the hybrid architecture knows about. */
    async capabilities() {
        const now = new Date().toISOString();
        const imageProbe = await this.probeImageCapability();
        const textCached = this.cache.get('text');
        return [
            {
                id: 'gemini-text',
                kind: 'text',
                provider: 'gemini',
                model: this.textModel,
                docsRef: 'https://ai.google.dev/gemini-api/docs',
                verdict: textCached?.verdict ?? (this.hasKey() ? 'UNVERIFIED' : 'UNCONFIGURED'),
                evidence: textCached?.evidence ?? 'Text generation runs through the workflow scheduler; its quota state is observed live (WAITING_FOR_PROVIDER parking) rather than probed separately.',
                retryable: true,
                externalSideEffect: false,
                timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS || 25000),
                maxAttempts: 2,
                outputArtifact: { required: true, mimeTypes: ['text/markdown', 'application/json'], minBytes: 1 },
                humanInteraction: 'NONE',
                checkedAt: textCached?.checkedAt ?? now,
            },
            {
                id: 'nano-banana-image',
                kind: 'image',
                provider: 'gemini',
                model: this.imageModel,
                docsRef: 'https://ai.google.dev/gemini-api/docs/image-generation',
                verdict: imageProbe.verdict,
                evidence: imageProbe.evidence,
                retryAfter: imageProbe.retryAfterMs ? new Date(Date.now() + imageProbe.retryAfterMs).toISOString() : undefined,
                retryable: imageProbe.verdict === 'QUOTA_EXHAUSTED' || imageProbe.verdict === 'UNVERIFIED',
                externalSideEffect: false,
                timeoutMs: 60000,
                maxAttempts: 1,
                outputArtifact: { required: true, mimeTypes: ['image/png', 'image/jpeg', 'image/webp'], minBytes: 1024 },
                humanInteraction: imageProbe.verdict === 'VERIFIED' ? 'NONE' : 'REQUIRED',
                humanAction: imageProbe.verdict === 'VERIFIED'
                    ? undefined
                    : {
                        instructions: 'Enable billing on the Gemini API project (free tier hard-limits image models to 0 requests) OR generate the image manually in a Google consumer app and upload it as an artifact. No paid service is enabled without explicit owner consent.',
                        where: 'https://aistudio.google.com → billing; docs catalog: ' + provider_capabilities_1.NANO_BANANA_MODELS.join(', '),
                    },
                checkedAt: now,
            },
            {
                id: 'google-flow-video',
                kind: 'video',
                provider: 'google-flow',
                model: 'flow (consumer product — no API model id exists)',
                docsRef: 'https://ai.google.dev/gemini-api/docs/video',
                verdict: 'NOT_AVAILABLE',
                evidence: 'No Google-supported public API for Google Flow; the Gemini API Veo 3.1 preview was shut down and remaining video models are paid-only. Browser automation of the user\'s authenticated session is not used: it cannot be done without credential handling and anti-abuse risks.',
                retryable: false,
                externalSideEffect: true,
                timeoutMs: 0,
                maxAttempts: 0,
                outputArtifact: { required: true, mimeTypes: ['video/mp4', 'video/webm'], minBytes: 4096 },
                humanInteraction: 'REQUIRED',
                humanAction: { ...provider_capabilities_1.FLOW_VIDEO_HUMAN_ACTION },
                checkedAt: now,
            },
        ];
    }
    /**
     * Generate ONE real image via the configured Nano-Banana-class model.
     * Returns validated bytes (magic-checked) or a tagged provider error — never
     * a placeholder. The engine persists the returned buffer as a tenant-scoped
     * artifact with sha256 + dimensions computed by the artifact service.
     */
    async generateImage(prompt) {
        const cap = await this.probeImageCapability();
        if (cap.verdict !== 'VERIFIED') {
            throw new Error(`IMAGE_CAPABILITY_${cap.verdict}: ${cap.evidence}`);
        }
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { GoogleGenAI } = require('@google/genai');
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });
        const r = await Promise.race([
            ai.models.generateContent({
                model: this.imageModel,
                contents: prompt,
                config: { responseModalities: ['IMAGE'] },
            }),
            new Promise((_, reject) => setTimeout(() => reject(new Error('IMAGE_TIMEOUT: generation exceeded 60s')), 60000)),
        ]);
        const parts = r?.candidates?.[0]?.content?.parts ?? [];
        const img = parts.find((p) => p.inlineData || p.inline_data);
        const data = img?.inlineData?.data ?? img?.inline_data?.data;
        if (!data)
            throw new Error('PROVIDER_EMPTY_RESPONSE: image request returned no image bytes');
        const buffer = Buffer.from(data, 'base64');
        const declaredMime = img?.inlineData?.mimeType ?? img?.inline_data?.mime_type ?? '';
        const mimeType = this.verifyMagic(buffer, declaredMime);
        return { buffer, mimeType, model: this.imageModel };
    }
    /** Magic-byte validation: bytes must actually be the image they claim to be. */
    verifyMagic(b, declared) {
        if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
            return 'image/png';
        if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
            return 'image/jpeg';
        if (b.length >= 12 && b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP')
            return 'image/webp';
        throw new Error(`PROVIDER_INVALID_IMAGE: returned bytes are not a valid PNG/JPEG/WEBP stream (declared ${declared || 'unknown'})`);
    }
    parseRetryMs(msg) {
        const idx = msg.toLowerCase().indexOf('retry in ');
        if (idx === -1)
            return undefined;
        const tail = msg.slice(idx + 9, idx + 60);
        let ms = 0;
        const h = /(\d+(?:\.\d+)?)\s*h/i.exec(tail);
        const m = /(\d+(?:\.\d+)?)\s*m(?!i)/i.exec(tail);
        const s = /(\d+(?:\.\d+)?)\s*s/i.exec(tail);
        if (h)
            ms += Number(h[1]) * 3_600_000;
        if (m)
            ms += Number(m[1]) * 60_000;
        if (s)
            ms += Number(s[1]) * 1000;
        return ms > 0 ? Math.round(ms) : undefined;
    }
};
exports.ProviderCapabilitiesService = ProviderCapabilitiesService;
exports.ProviderCapabilitiesService = ProviderCapabilitiesService = ProviderCapabilitiesService_1 = __decorate([
    (0, common_1.Injectable)()
], ProviderCapabilitiesService);
