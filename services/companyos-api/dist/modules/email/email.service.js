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
exports.EmailService = void 0;
const common_1 = require("@nestjs/common");
const crypto = __importStar(require("crypto"));
const nodemailer = __importStar(require("nodemailer"));
const prisma_service_1 = require("../../prisma.service");
const REQUIRED_ENV = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'];
let EmailService = class EmailService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    /** sha256 binding of the exact approved content + recipient. Used for freshness checks. */
    static contentHash(recipient, subject, body) {
        return crypto.createHash('sha256').update(`${recipient}\u0000${subject}\u0000${body}`).digest('hex');
    }
    env(name) {
        const v = process.env[name]?.trim();
        return v && v.length > 0 ? v : undefined;
    }
    /** Which required env-var NAMES are present. Never exposes values. */
    configState() {
        const present = [];
        const missing = [];
        for (const name of REQUIRED_ENV) {
            (this.env(name) ? present : missing).push(name);
        }
        return { present, missing, configured: missing.length === 0 };
    }
    buildTransport() {
        const port = Number(this.env('SMTP_PORT') ?? 465);
        const secureRaw = this.env('SMTP_SECURE');
        const secure = secureRaw ? secureRaw.toLowerCase() !== 'false' : port === 465;
        return nodemailer.createTransport({
            host: this.env('SMTP_HOST'),
            port,
            secure,
            auth: { user: this.env('SMTP_USER'), pass: this.env('SMTP_PASS') },
            connectionTimeout: 8000,
            greetingTimeout: 8000,
            socketTimeout: 12000,
        });
    }
    safeHost() {
        const host = this.env('SMTP_HOST');
        const port = this.env('SMTP_PORT') ?? '465';
        // host + port are mail-server config, not a credential secret.
        return host ? `${host}:${port}` : 'unknown-host';
    }
    /**
     * Genuine connection test: an actual SMTP handshake. Only a real, successful verify()
     * reports HEALTHY. Auth rejection → BLOCKED; network/timeout → FAILED; no creds → UNCONFIGURED.
     */
    async testConnection() {
        const cs = this.configState();
        if (!cs.configured) {
            return {
                status: 'UNCONFIGURED',
                latencyMs: 0,
                missing: cs.missing,
                detail: `Missing SMTP environment variables: ${cs.missing.join(', ')}`,
            };
        }
        const t0 = Date.now();
        let transport;
        try {
            transport = this.buildTransport();
            await transport.verify(); // real EHLO/STARTTLS/AUTH handshake against the server
            return {
                status: 'HEALTHY',
                latencyMs: Date.now() - t0,
                detail: `SMTP handshake succeeded with ${this.safeHost()}`,
            };
        }
        catch (e) {
            const msg = redact(e);
            const authRejected = /auth|login|invalid|535|401|username|password|credentials/i.test(msg);
            return {
                status: authRejected ? 'BLOCKED' : 'FAILED',
                latencyMs: Date.now() - t0,
                detail: authRejected
                    ? `SMTP credentials rejected by ${this.safeHost()}`
                    : `SMTP connection failed: ${msg}`,
            };
        }
        finally {
            try {
                transport?.close();
            }
            catch {
                /* ignore */
            }
        }
    }
    /**
     * The only method that actually talks to a mail server.
     * One-shot per idempotencyKey; records real delivery evidence; honest failure states.
     */
    async sendEmail(args) {
        const existing = await this.prisma.emailDispatch.findFirst({
            where: { organizationId: args.organizationId, idempotencyKey: args.idempotencyKey },
        });
        if (existing && existing.status === 'SENT') {
            return {
                ok: true,
                status: 'DUPLICATE',
                dispatchId: existing.id,
                providerMessageId: existing.providerMessageId ?? undefined,
                detail: 'Already dispatched (idempotent) — no duplicate send.',
            };
        }
        const cs = this.configState();
        if (!cs.configured) {
            const dispatch = await this.prisma.emailDispatch.upsert({
                where: { organizationId_idempotencyKey: { organizationId: args.organizationId, idempotencyKey: args.idempotencyKey } },
                create: {
                    organizationId: args.organizationId,
                    approvalId: args.approvalId,
                    leadId: args.leadId,
                    recipient: args.to,
                    subject: args.subject,
                    contentHash: args.contentHash,
                    status: 'UNCONFIGURED',
                    error: `Missing SMTP env: ${cs.missing.join(', ')}`,
                    transport: null,
                    idempotencyKey: args.idempotencyKey,
                },
                update: { status: 'UNCONFIGURED', error: `Missing SMTP env: ${cs.missing.join(', ')}`, contentHash: args.contentHash },
            });
            return { ok: false, status: 'UNCONFIGURED', dispatchId: dispatch.id, detail: `Email channel unconfigured (missing ${cs.missing.join(', ')}). Nothing sent.` };
        }
        const queued = await this.prisma.emailDispatch.upsert({
            where: { organizationId_idempotencyKey: { organizationId: args.organizationId, idempotencyKey: args.idempotencyKey } },
            create: {
                organizationId: args.organizationId,
                approvalId: args.approvalId,
                leadId: args.leadId,
                recipient: args.to,
                subject: args.subject,
                contentHash: args.contentHash,
                status: 'QUEUED',
                transport: this.safeHost(),
                idempotencyKey: args.idempotencyKey,
            },
            update: { status: 'QUEUED', contentHash: args.contentHash, recipient: args.to, subject: args.subject },
        });
        let transport;
        try {
            transport = this.buildTransport();
            const info = await transport.sendMail({
                from: this.env('MAIL_FROM'),
                to: args.to,
                subject: args.subject,
                text: args.text,
                ...(args.html ? { html: args.html } : {}),
            });
            const updated = await this.prisma.emailDispatch.update({
                where: { id: queued.id },
                data: { status: 'SENT', providerMessageId: info.messageId ?? null, sentAt: new Date(), error: null },
            });
            return {
                ok: true,
                status: 'SENT',
                dispatchId: updated.id,
                providerMessageId: info.messageId ?? undefined,
                detail: `Delivered via ${this.safeHost()} (Message-ID ${info.messageId ?? 'n/a'}).`,
            };
        }
        catch (e) {
            const msg = redact(e);
            await this.prisma.emailDispatch.update({
                where: { id: queued.id },
                data: { status: 'FAILED', error: msg },
            });
            return { ok: false, status: 'FAILED', dispatchId: queued.id, detail: `Send failed: ${msg}` };
        }
        finally {
            try {
                transport?.close();
            }
            catch {
                /* ignore */
            }
        }
    }
};
exports.EmailService = EmailService;
exports.EmailService = EmailService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], EmailService);
/** Strip anything credential-shaped before persisting/returning an error line. */
function redact(e) {
    const raw = e instanceof Error ? e.message : String(e);
    return raw
        .replace(/(password|pass|auth|token|secret)\S*/gi, '$1=[redacted]')
        .replace(/[A-Za-z0-9._%+\-]+:[A-Za-z0-9.\-]*@/g, '[credential]@')
        .slice(0, 200);
}
