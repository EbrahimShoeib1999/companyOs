"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.IntegrationsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma.service");
const audit_service_1 = require("../audit/audit.service");
const ai_execution_service_1 = require("../ai-team/ai-execution.service");
const email_service_1 = require("../email/email.service");
const CATALOG = {
    AI_PROVIDER: {
        key: 'AI_PROVIDER',
        label: 'Google Gemini (AI text)',
        labelAr: 'نموذج الذكاء الاصطناعي (Gemini)',
        category: 'AI',
        requiredEnv: ['GEMINI_API_KEY'],
        officialSetupUrl: 'https://aistudio.google.com/app/apikey',
        setupSteps: [
            'Create an API key in Google AI Studio.',
            'Set GEMINI_API_KEY in the backend environment (.env).',
            'Run Test connection to verify a live round-trip.',
        ],
        testMode: 'live',
        allowsExternalSend: false,
        costNote: 'Free-tier daily quota; consumer AI Pro subscription does not grant API quota.',
    },
    EMAIL: {
        key: 'EMAIL',
        label: 'Email (SMTP provider)',
        labelAr: 'البريد الإلكتروني',
        category: 'Messaging',
        requiredEnv: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'],
        officialSetupUrl: 'https://nodemailer.com/smtp/',
        setupSteps: [
            'Choose a real SMTP provider (e.g. your mail host, SendGrid, Resend, Gmail app password).',
            'Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM in the backend environment (.env) — never in this table or the browser.',
            'A nodemailer SMTP adapter is deployed in this build; Test connection performs a real handshake.',
            'Sending stays blocked until an explicit CEO approval bound to the exact recipient + content.',
        ],
        testMode: 'smtp',
        allowsExternalSend: true,
        costNote: 'Sending consumes provider send quota.',
    },
    WHATSAPP: {
        key: 'WHATSAPP',
        label: 'WhatsApp Business Cloud API',
        labelAr: 'واتساب للأعمال',
        category: 'Messaging',
        requiredEnv: ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
        officialSetupUrl: 'https://developers.facebook.com/docs/whatsapp/cloud-api/get-started',
        setupSteps: [
            'Create a WhatsApp Business (WABA) in Meta for Developers.',
            'Verify the sending phone number and get an access token + phone number id.',
            'Approved message templates are required for business-initiated messages.',
        ],
        testMode: 'none',
        allowsExternalSend: true,
        oauth: true,
        costNote: 'Per-conversation pricing applies on the Meta platform.',
    },
    CALENDAR: {
        key: 'CALENDAR',
        label: 'Calendar (Google/Outlook)',
        labelAr: 'التقويم',
        category: 'Scheduling',
        requiredEnv: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
        officialSetupUrl: 'https://console.cloud.google.com/apis/credentials',
        setupSteps: [
            'Create OAuth client credentials in Google Cloud Console.',
            'Enable the Calendar API and configure the redirect URI.',
            'The account owner must complete the OAuth consent in the browser.',
        ],
        testMode: 'none',
        allowsExternalSend: false,
        oauth: true,
    },
    PAYMENTS: {
        key: 'PAYMENTS',
        label: 'Payment gateway',
        labelAr: 'بوابة الدفع',
        category: 'Finance',
        requiredEnv: ['PAYMENTS_API_KEY'],
        officialSetupUrl: 'https://dashboard.stripe.com/apikeys',
        setupSteps: [
            'Provide a gateway API key and a reachable webhook endpoint.',
            'Financial settings are never changed without explicit owner approval.',
        ],
        testMode: 'none',
        allowsExternalSend: false,
        costNote: 'FINANCIAL — requires separate explicit approval before any live charge.',
    },
    N8N: {
        key: 'N8N',
        label: 'n8n Webhooks',
        labelAr: 'أتمتة n8n',
        category: 'Automation',
        requiredEnv: ['N8N_BASE_URL', 'N8N_API_KEY'],
        officialSetupUrl: 'https://docs.n8n.io/api/api-integration-setup/',
        setupSteps: [
            'Provide the n8n base URL and an API key.',
            'External orchestration can then be triggered by approved workflows only.',
        ],
        testMode: 'config',
        allowsExternalSend: true,
    },
    ANALYTICS: {
        key: 'ANALYTICS',
        label: 'Analytics',
        labelAr: 'التحليلات',
        category: 'Data',
        requiredEnv: ['GA4_PROPERTY_ID'],
        officialSetupUrl: 'https://developers.google.com/analytics/devguides/reporting/data/v1',
        setupSteps: ['Connect GA4/Metabase export for campaign attribution.'],
        testMode: 'none',
        allowsExternalSend: false,
    },
};
/** Fields an operator may save. Deliberately excludes anything secret. */
const ALLOWED_CONFIG_FIELDS = [
    'provider',
    'fromAddress',
    'replyTo',
    'senderNumber',
    'displayName',
    'defaultModel',
    'redirectUri',
    'webhookBaseUrl',
    'notes',
];
let IntegrationsService = class IntegrationsService {
    prisma;
    audit;
    ai;
    email;
    constructor(prisma, audit, ai, email) {
        this.prisma = prisma;
        this.audit = audit;
        this.ai = ai;
        this.email = email;
    }
    catalogFor(key) {
        return CATALOG[key];
    }
    envPresent(name) {
        const v = process.env[name]?.trim();
        return !!(v && v.length > 0);
    }
    credentialStatus(entry) {
        const present = [];
        const missing = [];
        for (const name of entry.requiredEnv) {
            (this.envPresent(name) ? present : missing).push(name);
        }
        return { present, missing, allPresent: missing.length === 0 };
    }
    /** GET /workflows/integrations — DB rows enriched with the real catalog + credential presence. */
    async list(orgId) {
        const rows = await this.prisma.integration.findMany({
            where: { organizationId: orgId },
            orderBy: { key: 'asc' },
        });
        const aiProvider = await this.ai.providerStatus();
        const items = rows.map((row) => {
            const entry = this.catalogFor(row.key);
            const credentialStatus = entry ? this.credentialStatus(entry) : null;
            return {
                ...row,
                catalog: entry
                    ? {
                        label: entry.label,
                        labelAr: entry.labelAr,
                        category: entry.category,
                        requiredEnv: entry.requiredEnv,
                        officialSetupUrl: entry.officialSetupUrl,
                        setupSteps: entry.setupSteps,
                        testMode: entry.testMode,
                        testSupported: entry.testMode !== 'none',
                        allowsExternalSend: entry.allowsExternalSend,
                        oauth: entry.oauth ?? false,
                        costNote: entry.costNote ?? null,
                    }
                    : null,
                credentialStatus,
                // The DB status badge is only trustworthy if a real test backs it.
                verifiedAt: row.lastCheckedAt,
            };
        });
        return { items, aiProvider };
    }
    /**
     * POST /workflows/integrations/:key/test — perform a REAL connection test.
     * Only AI_PROVIDER has a live probe today. Everything else honestly reports
     * UNCONFIGURED (missing credentials) or NO_ADAPTER (configured but no deployed sender),
     * and is NEVER marked CONNECTED without a genuine success.
     */
    async test(orgId, actor, key) {
        const row = await this.prisma.integration.findFirst({ where: { key, organizationId: orgId } });
        if (!row)
            throw new common_1.NotFoundException({ code: 'INTEGRATION_NOT_FOUND', message: `INTEGRATION_NOT_FOUND:${key}` });
        const entry = this.catalogFor(key);
        const now = new Date();
        let status = row.status;
        let testStatus;
        let detail;
        let extra = {};
        if (key === 'AI_PROVIDER') {
            // GENUINE live round-trip to Google Gemini (no secrets in the result).
            const res = await this.ai.checkProviderHealth();
            testStatus = res.status; // HEALTHY | BLOCKED | FAILED
            status = res.ok && res.status === 'HEALTHY' ? 'CONNECTED' : res.status === 'BLOCKED' ? 'DISCONNECTED' : 'ERROR';
            detail = `${res.provider}/${res.model} ${res.status} latency=${res.latencyMs}ms${res.error ? ` (${redact(res.error)})` : ''}`;
            extra = { latencyMs: res.latencyMs, model: res.model };
        }
        else if (key === 'EMAIL') {
            // GENUINE SMTP handshake (transport.verify) — verdict reflects a real connection,
            // not mere key presence. Result contains no credentials.
            const r = await this.email.testConnection();
            testStatus = r.status; // HEALTHY | BLOCKED | FAILED | UNCONFIGURED
            status = r.status === 'HEALTHY' ? 'CONNECTED' : r.status === 'UNCONFIGURED' ? 'DISCONNECTED' : 'ERROR';
            detail = r.detail;
            extra = {
                latencyMs: r.latencyMs,
                ...(r.missing ? { missingEnv: r.missing } : {}),
                officialSetupUrl: entry?.officialSetupUrl ?? null,
                setupSteps: entry?.setupSteps ?? [],
            };
        }
        else {
            const creds = entry ? this.credentialStatus(entry) : { present: [], missing: [], allPresent: false };
            if (!creds.allPresent) {
                testStatus = 'UNCONFIGURED';
                status = 'DISCONNECTED';
                detail = `Missing credentials: ${creds.missing.join(', ')}. Setup: ${entry?.officialSetupUrl ?? 'n/a'}`;
                extra = { missingEnv: creds.missing, officialSetupUrl: entry?.officialSetupUrl ?? null, setupSteps: entry?.setupSteps ?? [] };
            }
            else if (entry?.testMode === 'none') {
                testStatus = 'NO_ADAPTER';
                status = 'ERROR';
                detail = 'Credentials are present, but no outbound adapter is deployed for this channel in this build. Sending remains blocked.';
                extra = { allowsExternalSend: entry.allowsExternalSend };
            }
            else {
                testStatus = 'NOT_PROBED';
                detail = 'Credentials present; live verification for this channel is not implemented and will not be faked.';
            }
        }
        const updated = await this.prisma.integration.update({
            where: { id: row.id },
            data: { status, lastCheckedAt: now, lastTestStatus: testStatus, lastTestDetail: detail.slice(0, 500) },
        });
        await this.audit.log({
            organizationId: orgId,
            actorId: actor.userId,
            actorLabel: actor.email,
            action: 'INTEGRATION_TEST',
            entity: 'Integration',
            entityId: row.id,
            meta: { key, status, testStatus, detail: detail.slice(0, 300) },
        });
        return {
            key,
            status,
            testStatus,
            detail,
            testedAt: now.toISOString(),
            ...extra,
            integration: { id: updated.id, status: updated.status, lastCheckedAt: updated.lastCheckedAt },
        };
    }
    /**
     * PATCH /workflows/integrations/:key — save NON-SECRET operator config only.
     * This never changes connection status and never enables external sending.
     */
    async updateConfig(orgId, actor, key, body) {
        const row = await this.prisma.integration.findFirst({ where: { key, organizationId: orgId } });
        if (!row)
            throw new common_1.NotFoundException({ code: 'INTEGRATION_NOT_FOUND', message: `INTEGRATION_NOT_FOUND:${key}` });
        const clean = {};
        for (const field of ALLOWED_CONFIG_FIELDS) {
            const v = body?.[field];
            if (typeof v === 'string')
                clean[field] = v.slice(0, 300);
        }
        const config = { ...(row.config ?? {}), ...clean };
        const updated = await this.prisma.integration.update({
            where: { id: row.id },
            data: { config: config },
        });
        await this.audit.log({
            organizationId: orgId,
            actorId: actor.userId,
            actorLabel: actor.email,
            action: 'INTEGRATION_CONFIG_UPDATED',
            entity: 'Integration',
            entityId: row.id,
            // Only the FIELD NAMES are audited, never the values (which must be non-secret anyway).
            meta: { key, changedFields: Object.keys(clean) },
        });
        return { key, config: updated.config, status: updated.status };
    }
};
exports.IntegrationsService = IntegrationsService;
exports.IntegrationsService = IntegrationsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService,
        ai_execution_service_1.AiExecutionService,
        email_service_1.EmailService])
], IntegrationsService);
/** Strip anything that looks like a key/token before storing/returning a detail line. */
function redact(s) {
    return s
        .replace(/AIza[0-9A-Za-z_\-]{10,}/g, '[redacted-key]')
        .replace(/AQ\.[0-9A-Za-z_\-]{10,}/g, '[redacted-key]')
        .replace(/Bearer\s+[0-9A-Za-z._\-]+/gi, 'Bearer [redacted]')
        .slice(0, 200);
}
