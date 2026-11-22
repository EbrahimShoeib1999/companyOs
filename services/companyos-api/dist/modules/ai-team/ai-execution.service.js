"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiExecutionService = exports.DEFAULT_GEMINI_MODEL = exports.PROVIDER_KEY_ZAI = exports.PROVIDER_KEY_GEMINI = void 0;
exports.extractFirstJsonObject = extractFirstJsonObject;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma.service");
const audit_service_1 = require("../audit/audit.service");
const provider_error_1 = require("../../common/provider-error");
/**
 * AI Provider Port & Adapters
 *
 * Supported Providers:
 * 1. Google Gemini (primary/configurable) via official @google/genai SDK
 * 2. z-ai-web-dev-sdk (legacy fallback adapter)
 *
 * Principles:
 * - Credentials (GEMINI_API_KEY) are read from backend environment ONLY.
 * - Credentials are NEVER exposed to client bundles, logs, or API responses.
 * - Live inference output is NEVER fabricated or mocked on failure.
 * - Missing credentials, exhausted quotas, and upstream errors accurately
 *   surface as BLOCKED or FAILED states.
 */
exports.PROVIDER_KEY_GEMINI = 'gemini';
exports.PROVIDER_KEY_ZAI = 'z-ai-web-dev-sdk';
exports.DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
/** Agents whose prompts demand strict-JSON output. */
const JSON_OUTPUT_AGENT_KEYS = new Set(['lead-qualifier', 'ceo-copilot', 'sales-outreach']);
const GENERIC_SYSTEM_PROMPT = 'You are a business operations assistant inside Company OS. Answer with concrete, grounded content only. Never invent data that was not provided.';
/**
 * Extracts the first balanced `{...}` block from text (handles strings/escapes),
 * so markdown-fenced JSON still parses.
 */
function extractFirstJsonObject(text) {
    const start = text.indexOf('{');
    if (start === -1)
        return null;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i++) {
        const ch = text[i];
        if (inString) {
            if (escaped)
                escaped = false;
            else if (ch === '\\')
                escaped = true;
            else if (ch === '"')
                inString = false;
            continue;
        }
        if (ch === '"')
            inString = true;
        else if (ch === '{')
            depth++;
        else if (ch === '}') {
            depth--;
            if (depth === 0)
                return text.slice(start, i + 1);
        }
    }
    return null;
}
let AiExecutionService = class AiExecutionService {
    prisma;
    audit;
    logger = new common_1.Logger('AiExecutionService');
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    /** Public engine entrypoint. Creates + executes an AgentRun for (org, agentKey). */
    async executeAgent(orgId, agentKey, input, opts) {
        const agent = await this.prisma.agent.findUnique({
            where: { organizationId_key: { organizationId: orgId, key: agentKey } },
        });
        if (!agent)
            throw new common_1.ConflictException({ code: 'NO_AGENT_CONFIGURED', message: 'NO_AGENT_CONFIGURED' });
        if (!agent.enabled)
            throw new common_1.ConflictException({ code: 'AGENT_DISABLED', message: 'AGENT_DISABLED' });
        if (opts?.idempotencyKey) {
            const dup = await this.prisma.agentRun.findFirst({
                where: { organizationId: orgId, idempotencyKey: opts.idempotencyKey },
                orderBy: { startedAt: 'desc' },
            });
            if (dup)
                return { ...dup, isDuplicate: true };
        }
        const run = await this.prisma.agentRun.create({
            data: {
                organizationId: orgId,
                agentId: agent.id,
                triggeredById: opts?.triggeredBy ?? null,
                input: input,
                status: 'RUNNING',
                idempotencyKey: opts?.idempotencyKey ?? null,
            },
        });
        await this.executeExistingRun(agent, run, input);
        const fresh = await this.prisma.agentRun.findUnique({ where: { id: run.id } });
        return (fresh ?? run);
    }
    /**
     * WF-02 / POST ai-team/runs/process-pending: executes AgentRun rows left in
     * PENDING with input {leadId} for the 'lead-qualifier' agent (enqueued by CRM).
     */
    async consumePendingQualifications(orgId, limit = 10) {
        const agent = await this.prisma.agent.findUnique({
            where: { organizationId_key: { organizationId: orgId, key: 'lead-qualifier' } },
        });
        const results = [];
        if (!agent)
            return { processed: 0, results };
        const pending = await this.prisma.agentRun.findMany({
            where: { organizationId: orgId, agentId: agent.id, status: 'PENDING' },
            orderBy: { startedAt: 'asc' },
            take: limit,
        });
        for (const run of pending) {
            const leadId = run.input?.leadId;
            if (!leadId || typeof leadId !== 'string') {
                await this.prisma.agentRun.update({
                    where: { id: run.id },
                    data: { status: 'FAILED', error: 'INVALID_INPUT: leadId required', finishedAt: new Date() },
                });
                results.push({ runId: run.id, status: 'FAILED', error: 'INVALID_INPUT: leadId required' });
                continue;
            }
            try {
                await this.executeExistingRun(agent, run, { leadId });
                results.push({ runId: run.id, status: 'EXECUTED' });
            }
            catch (e) {
                results.push({ runId: run.id, status: 'FAILED', error: e instanceof Error ? e.message : String(e) });
            }
        }
        return { processed: pending.length, results };
    }
    /**
     * Executes an already-created AgentRun (status RUNNING expected) to completion.
     * On provider failure: run → FAILED 'PROVIDER_UNAVAILABLE: …' + ConflictException.
     */
    async executeExistingRun(agent, run, input) {
        const startedAt = Date.now();
        try {
            const { system, user, lead } = await this.buildPrompts(agent, input);
            const providerResult = await this.callProvider(agent, system, user);
            const latencyMs = Date.now() - startedAt;
            const isJsonAgent = JSON_OUTPUT_AGENT_KEYS.has(agent.key);
            let output;
            let parsedData = null;
            if (isJsonAgent) {
                const jsonText = extractFirstJsonObject(providerResult.text);
                if (jsonText) {
                    try {
                        parsedData = JSON.parse(jsonText);
                        output = {
                            parsed: true,
                            data: parsedData,
                            raw: providerResult.text,
                            provider: providerResult.providerKey,
                            model: providerResult.model,
                        };
                    }
                    catch {
                        parsedData = null;
                        output = {
                            raw: providerResult.text,
                            parsed: false,
                            provider: providerResult.providerKey,
                            model: providerResult.model,
                        };
                    }
                }
                else {
                    output = {
                        raw: providerResult.text,
                        parsed: false,
                        provider: providerResult.providerKey,
                        model: providerResult.model,
                    };
                }
            }
            else {
                output = {
                    raw: providerResult.text,
                    provider: providerResult.providerKey,
                    model: providerResult.model,
                };
            }
            const updated = await this.prisma.agentRun.update({
                where: { id: run.id },
                data: {
                    status: 'SUCCEEDED',
                    output: output,
                    usage: (providerResult.usage ?? {
                        provider: providerResult.providerKey,
                        model: providerResult.model,
                    }),
                    latencyMs,
                    finishedAt: new Date(),
                    error: null,
                },
            });
            // lead-qualifier side effects (WF-02) — only on a fully SUCCEEDED, parsed run.
            if (agent.key === 'lead-qualifier' && updated.status === 'SUCCEEDED' && parsedData && lead) {
                await this.applyQualification(agent.organizationId, lead.id, parsedData);
            }
            // requireApproval → park the run as AWAITING_APPROVAL with an AGENT_ACTION approval.
            if (agent.requireApproval) {
                await this.prisma.$transaction([
                    this.prisma.approval.create({
                        data: {
                            organizationId: agent.organizationId,
                            type: 'AGENT_ACTION',
                            title: `${agent.name} output requires review`,
                            payload: { runId: run.id, agentKey: agent.key, output },
                            status: 'PENDING',
                            requestedBy: 'ai-team',
                        },
                    }),
                    this.prisma.agentRun.update({
                        where: { id: run.id },
                        data: { status: 'AWAITING_APPROVAL' },
                    }),
                ]);
            }
        }
        catch (e) {
            const rawMsg = e instanceof Error ? e.message : String(e);
            const sanitized = this.sanitizeError(rawMsg);
            const isBlocked = sanitized.includes('PROVIDER_BLOCKED') || sanitized.includes('KEY_MISSING') || sanitized.includes('not configured');
            const isQuota = sanitized.includes('PROVIDER_QUOTA_EXHAUSTED') || sanitized.includes('429') || sanitized.includes('RESOURCE_EXHAUSTED');
            let errorLabel;
            if (isBlocked) {
                errorLabel = sanitized.startsWith('BLOCKED:') ? sanitized : `BLOCKED: ${sanitized}`;
            }
            else if (isQuota) {
                errorLabel = sanitized.startsWith('BLOCKED:') ? sanitized : `BLOCKED: QUOTA_EXHAUSTED: ${sanitized}`;
            }
            else {
                errorLabel = sanitized.startsWith('FAILED:') ? sanitized : `FAILED: ${sanitized}`;
            }
            await this.prisma.agentRun
                .update({
                where: { id: run.id },
                data: {
                    status: 'FAILED',
                    error: errorLabel,
                    latencyMs: Date.now() - startedAt,
                    finishedAt: new Date(),
                    usage: {
                        provider: agent.providerKey,
                        model: agent.model,
                        error: errorLabel,
                    },
                },
            })
                .catch(() => undefined);
            this.logger.warn(`AgentRun ${run.id} failed: ${errorLabel}`);
            const errCode = isBlocked ? 'PROVIDER_BLOCKED' : isQuota ? 'PROVIDER_QUOTA_EXHAUSTED' : 'PROVIDER_UNAVAILABLE';
            throw new common_1.ConflictException({ code: errCode, message: errorLabel });
        }
    }
    /** Builds system/user prompts. Specializes 'lead-qualifier' (WF-02). */
    async buildPrompts(agent, input) {
        if (agent.key === 'lead-qualifier') {
            const leadId = input.leadId;
            if (!leadId || typeof leadId !== 'string')
                throw new common_1.BadRequestException({ code: 'INVALID_INPUT', message: 'INVALID_INPUT: leadId required' });
            const lead = await this.prisma.lead.findFirst({
                where: { id: leadId, organizationId: agent.organizationId },
                include: { company: true, campaign: true },
            });
            if (!lead)
                throw new common_1.ConflictException({ code: 'LEAD_NOT_FOUND', message: 'LEAD_NOT_FOUND' });
            const system = 'You are a B2B lead qualification analyst for a software services company selling to Egypt & Gulf. ' +
                'Return STRICT JSON: {"score": number 0-100, "summary": string, "evidence": [{"claim": string, "label": "verified"|"sourced"|"inference", "source": string}]}. ' +
                'Use only provided data; label anything not in data as inference.';
            const user = JSON.stringify({
                name: lead.name,
                company: lead.company?.name ?? null,
                industry: lead.industry,
                country: lead.country,
                interest: lead.interest,
                notes: lead.notes,
                campaign: lead.campaign?.name ?? null,
            });
            return { system, user, lead: { id: lead.id } };
        }
        return { system: agent.systemPrompt ?? GENERIC_SYSTEM_PROMPT, user: JSON.stringify(input) };
    }
    /** Lead enrichment after a parsed qualification. */
    async applyQualification(orgId, leadId, data) {
        const score = typeof data.score === 'number' ? Math.max(0, Math.min(100, Math.round(data.score))) : null;
        const summary = typeof data.summary === 'string' ? data.summary : null;
        const evidence = Array.isArray(data.evidence) ? data.evidence : [];
        const lead = await this.prisma.lead.findUnique({ where: { id: leadId } });
        if (!lead)
            return;
        await this.prisma.lead.update({
            where: { id: leadId },
            data: {
                score: score ?? lead.score,
                evidence: evidence,
                aiSummary: summary,
                ...(lead.status === 'NEW' || lead.status === 'RESEARCHING' ? { status: 'QUALIFIED' } : {}),
            },
        });
        await this.prisma.activity.create({
            data: {
                organizationId: orgId,
                type: 'NOTE',
                subject: 'AI qualification completed',
                body: summary,
                leadId,
                outcome: 'AI',
            },
        });
        if (lead.assigneeId) {
            await this.prisma.notification.create({
                data: {
                    organizationId: orgId,
                    userId: lead.assigneeId,
                    title: 'Lead qualified by AI',
                    body: `${lead.name}: ${summary ?? 'qualification run completed'} (score ${score ?? 'n/a'})`,
                    link: `#/crm/leads/${leadId}`,
                },
            });
        }
    }
    /** AI Provider router. Routes to Gemini if configured/requested, else legacy adapter. */
    async callProvider(agent, system, user) {
        const providerKey = (agent.providerKey || '').toLowerCase();
        const isGeminiRequested = providerKey === 'gemini' || providerKey === 'google' || providerKey === 'google-genai';
        const isGeminiModel = (agent.model || '').toLowerCase().includes('gemini');
        const hasGeminiKey = !!process.env.GEMINI_API_KEY?.trim();
        // Prefer Gemini when explicitly configured, when a gemini model is selected,
        // or when GEMINI_API_KEY is present in the backend environment.
        const preferGemini = isGeminiRequested || isGeminiModel || (hasGeminiKey && providerKey !== 'z-ai-web-dev-sdk');
        if (preferGemini) {
            return this.callGeminiProvider(agent, system, user);
        }
        return this.callZaiProvider(agent.model, system, user);
    }
    /**
     * Official Google GenAI SDK Provider Adapter.
     * - Reads GEMINI_API_KEY from backend environment only.
     * - Uses supported Google GenAI models (gemini-3.5-flash, gemini-3.6-flash, gemini-3.8-flash, etc.).
     * - Bounded retries on transient 503/network spikes.
     * - Timeouts, token usage metadata, and cost tracking.
     * - Never exposes API key in errors, logs, or responses.
     */
    async callGeminiProvider(agent, system, user) {
        const rawKey = process.env.GEMINI_API_KEY?.trim();
        if (!rawKey) {
            throw new Error('PROVIDER_BLOCKED: GEMINI_API_KEY is not configured in backend environment. Please set GEMINI_API_KEY in .env.');
        }
        // Determine target model
        let targetModel = (agent.model && agent.model.toLowerCase().includes('gemini'))
            ? agent.model.replace(/^models\//, '')
            : (process.env.GEMINI_MODEL || 'gemini-3.5-flash');
        // If agent specifies legacy/unsupported glm-4.6, map to configured Gemini model
        if (targetModel.toLowerCase().includes('glm')) {
            targetModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
        }
        let GoogleGenAI;
        try {
            const genaiMod = await Promise.resolve().then(() => __importStar(require('@google/genai')));
            GoogleGenAI = genaiMod.GoogleGenAI;
        }
        catch (err) {
            throw new Error(`PROVIDER_UNAVAILABLE: Failed to import @google/genai SDK: ${this.sanitizeError(err?.message || err)}`);
        }
        const ai = new GoogleGenAI({ apiKey: rawKey });
        const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS || 25000);
        const isJsonAgent = JSON_OUTPUT_AGENT_KEYS.has(agent.key);
        // Candidate fallback models for TRANSIENT 5xx/capacity blips ONLY.
        // Quota (429) and auth errors short-circuit below and NEVER switch models,
        // so a shared/pooled quota is never bypassed by trying sibling models.
        // Bounded to a small set so one task cannot fan out into many provider calls.
        const candidateModels = Array.from(new Set([
            targetModel,
            process.env.GEMINI_MODEL || 'gemini-3.5-flash',
        ])).slice(0, 2);
        let lastError = null;
        for (const modelName of candidateModels) {
            const maxRetries = 1;
            for (let attempt = 0; attempt <= maxRetries; attempt++) {
                try {
                    const config = {
                        systemInstruction: system,
                    };
                    if (isJsonAgent) {
                        config.responseMimeType = 'application/json';
                    }
                    if (modelName.includes('3.8')) {
                        config.thinkingConfig = { thinkingBudget: 0 };
                    }
                    const callPromise = ai.models.generateContent({
                        model: modelName,
                        contents: user,
                        config,
                    });
                    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout after ${timeoutMs}ms waiting for Gemini (${modelName})`)), timeoutMs));
                    const response = await Promise.race([callPromise, timeoutPromise]);
                    const text = response?.text ?? '';
                    // A resolved-but-empty response must NEVER be treated as success. The
                    // SDK can resolve without throwing when output is safety-blocked or a
                    // thinking model returns no visible candidates — surfacing these as a
                    // distinct error prevents hollow "successful" artifacts downstream.
                    const blockReason = response?.promptFeedback?.blockReason;
                    if (blockReason) {
                        throw new Error(`PROVIDER_BLOCKED: response blocked by provider safety filter (${blockReason})`);
                    }
                    if (!String(text).trim()) {
                        const finishReason = response?.candidates?.[0]?.finishReason ?? 'NO_CANDIDATES';
                        throw new Error(`PROVIDER_EMPTY_RESPONSE: model returned no text (finishReason: ${finishReason})`);
                    }
                    const usageMeta = response?.usageMetadata ?? null;
                    const promptTokens = usageMeta?.promptTokenCount ?? undefined;
                    const completionTokens = usageMeta?.candidatesTokenCount ?? undefined;
                    const totalTokens = usageMeta?.totalTokenCount ?? undefined;
                    const thoughtsTokens = usageMeta?.thoughtsTokenCount ?? undefined;
                    // Compute estimated cost in USD cents (~$0.075/1M prompt, ~$0.30/1M completion)
                    let costUsdCents = null;
                    if (promptTokens !== undefined && completionTokens !== undefined) {
                        const costDollars = (promptTokens * 0.075 + completionTokens * 0.30) / 1000000;
                        costUsdCents = Math.round(costDollars * 100 * 100) / 100;
                    }
                    return {
                        text,
                        providerKey: exports.PROVIDER_KEY_GEMINI,
                        model: modelName,
                        usage: {
                            provider: exports.PROVIDER_KEY_GEMINI,
                            model: modelName,
                            promptTokens,
                            completionTokens,
                            totalTokens,
                            thoughtsTokens,
                            costUsdCents,
                            serviceTier: usageMeta?.serviceTier ?? 'standard',
                        },
                    };
                }
                catch (err) {
                    lastError = err;
                    const errMsg = this.sanitizeError(err?.message || String(err));
                    this.logger.warn(`Gemini attempt ${attempt + 1} with ${modelName} failed: ${errMsg}`);
                    // Empty / safety-blocked output is a definitive non-success for this call:
                    // propagate immediately WITHOUT retrying or switching models, so we never
                    // burn additional (pooled) quota on a response that will just be empty again.
                    if (errMsg.includes('PROVIDER_EMPTY_RESPONSE') || errMsg.includes('safety filter')) {
                        throw new Error(errMsg.startsWith('PROVIDER') ? errMsg : `PROVIDER_EMPTY_RESPONSE: ${errMsg}`);
                    }
                    // Quota / 429 — stamp a credible retry window when the provider publishes one.
                    if (errMsg.includes('429') || errMsg.includes('quota') || errMsg.includes('RESOURCE_EXHAUSTED')) {
                        const retryAfterMs = (0, provider_error_1.parseRetryAfterMs)(errMsg);
                        throw new Error((0, provider_error_1.tagProviderError)('PROVIDER_QUOTA_EXHAUSTED', errMsg, retryAfterMs));
                    }
                    // Auth rejection / 403
                    if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('403') || errMsg.includes('PERMISSION_DENIED')) {
                        throw new Error(`PROVIDER_BLOCKED: Gemini API key rejected: ${errMsg}`);
                    }
                    // Backoff before retry
                    if (attempt < maxRetries) {
                        await new Promise((r) => setTimeout(r, 1200));
                    }
                }
            }
        }
        const finalMsg = this.sanitizeError(lastError?.message || 'Gemini inference failed across candidate models');
        throw new Error(`PROVIDER_UNAVAILABLE: ${finalMsg}`);
    }
    /** Legacy z-ai-web-dev-sdk adapter. Preserved for backward compatibility. */
    async callZaiProvider(model, system, user) {
        try {
            const mod = (await Promise.resolve().then(() => __importStar(require('z-ai-web-dev-sdk'))));
            const ZaiCtor = (mod?.default ?? mod);
            if (!ZaiCtor || typeof ZaiCtor.create !== 'function') {
                throw new Error('SDK loaded but ZAI.create() missing');
            }
            const zai = (await ZaiCtor.create());
            const body = {
                messages: [
                    { role: 'system', content: system },
                    { role: 'user', content: user },
                ],
            };
            if (model)
                body.model = model;
            const completion = (await zai.chat.completions.create(body));
            const text = completion.choices?.[0]?.message?.content ?? '';
            const rawUsage = completion.usage ?? null;
            const usage = rawUsage
                ? {
                    provider: exports.PROVIDER_KEY_ZAI,
                    model: model || 'glm-4.6',
                    promptTokens: (rawUsage.prompt_tokens ?? rawUsage.promptTokens),
                    completionTokens: (rawUsage.completion_tokens ?? rawUsage.completionTokens),
                }
                : null;
            return { text, providerKey: exports.PROVIDER_KEY_ZAI, model: model || 'glm-4.6', usage };
        }
        catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            throw new Error(`PROVIDER_UNAVAILABLE: ${msg}`);
        }
    }
    /**
     * Redacts any API key from error strings to prevent leaking in logs,
     * exceptions, or database error fields.
     */
    sanitizeError(msg) {
        const key = process.env.GEMINI_API_KEY?.trim();
        let sanitized = msg;
        if (key && key.length > 4) {
            sanitized = sanitized.split(key).join('[REDACTED_API_KEY]');
        }
        return sanitized.replace(/key=[a-zA-Z0-9_\-]+/gi, 'key=[REDACTED]');
    }
    /**
     * Safe provider health/configuration check.
     * Validates backend configuration WITHOUT revealing secrets.
     */
    async providerStatus() {
        const key = process.env.GEMINI_API_KEY?.trim();
        const configured = !!(key && key.length > 5);
        const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
        let zaiImportable = false;
        try {
            const mod = (await Promise.resolve().then(() => __importStar(require('z-ai-web-dev-sdk'))));
            zaiImportable = !!(mod?.default ?? mod);
        }
        catch {
            zaiImportable = false;
        }
        return {
            providerKey: exports.PROVIDER_KEY_GEMINI,
            configured,
            model,
            supportedModels: [
                'gemini-3.5-flash',
                'gemini-3.6-flash',
                'gemini-3.8-flash',
                'gemini-3.5-flash-lite',
                'gemini-3.1-flash-lite',
            ],
            checkedAt: new Date().toISOString(),
            status: configured ? 'CONFIGURED' : 'BLOCKED',
            note: configured
                ? `Google Gemini provider active (model: ${model}). Credentials securely read from backend environment.`
                : 'BLOCKED: GEMINI_API_KEY is not configured in backend environment. Set GEMINI_API_KEY in .env.',
            legacy: {
                providerKey: exports.PROVIDER_KEY_ZAI,
                importable: zaiImportable,
            },
        };
    }
    /**
     * Live provider health probe.
     * Sends a minimal 1-token prompt to test end-to-end connectivity,
     * measures latency, and returns safe status without revealing secrets.
     */
    async checkProviderHealth() {
        const rawKey = process.env.GEMINI_API_KEY?.trim();
        const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
        if (!rawKey) {
            return {
                ok: false,
                provider: exports.PROVIDER_KEY_GEMINI,
                model,
                latencyMs: 0,
                status: 'BLOCKED',
                error: 'GEMINI_API_KEY is not configured in backend environment',
            };
        }
        const start = Date.now();
        try {
            const { GoogleGenAI } = (await Promise.resolve().then(() => __importStar(require('@google/genai'))));
            const ai = new GoogleGenAI({ apiKey: rawKey });
            await Promise.race([
                ai.models.generateContent({
                    model,
                    contents: 'ping',
                }),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Health probe timeout after 8s')), 8000)),
            ]);
            return {
                ok: true,
                provider: exports.PROVIDER_KEY_GEMINI,
                model,
                latencyMs: Date.now() - start,
                status: 'HEALTHY',
            };
        }
        catch (err) {
            const msg = this.sanitizeError(err?.message || String(err));
            const isBlocked = msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED');
            const isQuota = msg.includes('429') || msg.includes('quota') || msg.includes('RESOURCE_EXHAUSTED');
            return {
                ok: false,
                provider: exports.PROVIDER_KEY_GEMINI,
                model,
                latencyMs: Date.now() - start,
                status: isBlocked || isQuota ? 'BLOCKED' : 'FAILED',
                error: msg,
            };
        }
    }
};
exports.AiExecutionService = AiExecutionService;
exports.AiExecutionService = AiExecutionService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], AiExecutionService);
