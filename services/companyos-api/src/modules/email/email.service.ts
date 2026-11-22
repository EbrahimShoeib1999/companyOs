import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { PrismaService } from '../../prisma.service';

/**
 * EmailService — a REAL, provider-agnostic SMTP outbound adapter (nodemailer).
 *
 * Safety contract (Mission 12):
 *  - Credentials (SMTP_HOST/PORT/SECURE/USER/PASS/MAIL_FROM) are read ONLY from the
 *    backend environment. They are never stored in the DB, never returned, never logged.
 *  - `testConnection()` performs a genuine SMTP handshake (`transport.verify()`), so the
 *    verdict reflects an ACTUAL connection, not merely the presence of a key.
 *  - `sendEmail()` is the only path that talks to a mail server. It is invoked exclusively
 *    after an explicit, content+recipient-bound approval, is one-shot (idempotency), and
 *    records a real provider Message-ID as delivery evidence.
 *  - When nothing is configured it honestly reports UNCONFIGURED / BLOCKED / FAILED — it
 *    never fabricates a send.
 */

export type EmailTestStatus = 'HEALTHY' | 'BLOCKED' | 'FAILED' | 'UNCONFIGURED';

export interface EmailTestResult {
  status: EmailTestStatus;
  detail: string;
  latencyMs: number;
  missing?: string[];
}

export interface SendEmailArgs {
  organizationId: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey: string;
  contentHash: string;
  approvalId?: string;
  leadId?: string;
}

export interface SendEmailResult {
  ok: boolean;
  status: 'SENT' | 'FAILED' | 'UNCONFIGURED' | 'BLOCKED' | 'DUPLICATE';
  dispatchId: string;
  providerMessageId?: string;
  detail: string;
}

const REQUIRED_ENV = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'] as const;

@Injectable()
export class EmailService {
  constructor(private prisma: PrismaService) {}

  /** sha256 binding of the exact approved content + recipient. Used for freshness checks. */
  static contentHash(recipient: string, subject: string, body: string): string {
    return crypto.createHash('sha256').update(`${recipient}\u0000${subject}\u0000${body}`).digest('hex');
  }

  private env(name: string): string | undefined {
    const v = process.env[name]?.trim();
    return v && v.length > 0 ? v : undefined;
  }

  /** Which required env-var NAMES are present. Never exposes values. */
  configState() {
    const present: string[] = [];
    const missing: string[] = [];
    for (const name of REQUIRED_ENV) {
      (this.env(name) ? present : missing).push(name);
    }
    return { present, missing, configured: missing.length === 0 };
  }

  private buildTransport(): Transporter {
    const port = Number(this.env('SMTP_PORT') ?? 465);
    const secureRaw = this.env('SMTP_SECURE');
    const secure = secureRaw ? secureRaw.toLowerCase() !== 'false' : port === 465;
    return nodemailer.createTransport({
      host: this.env('SMTP_HOST') as string,
      port,
      secure,
      auth: { user: this.env('SMTP_USER') as string, pass: this.env('SMTP_PASS') as string },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
    });
  }

  private safeHost(): string {
    const host = this.env('SMTP_HOST');
    const port = this.env('SMTP_PORT') ?? '465';
    // host + port are mail-server config, not a credential secret.
    return host ? `${host}:${port}` : 'unknown-host';
  }

  /**
   * Genuine connection test: an actual SMTP handshake. Only a real, successful verify()
   * reports HEALTHY. Auth rejection → BLOCKED; network/timeout → FAILED; no creds → UNCONFIGURED.
   */
  async testConnection(): Promise<EmailTestResult> {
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
    let transport: Transporter | undefined;
    try {
      transport = this.buildTransport();
      await transport.verify(); // real EHLO/STARTTLS/AUTH handshake against the server
      return {
        status: 'HEALTHY',
        latencyMs: Date.now() - t0,
        detail: `SMTP handshake succeeded with ${this.safeHost()}`,
      };
    } catch (e) {
      const msg = redact(e);
      const authRejected = /auth|login|invalid|535|401|username|password|credentials/i.test(msg);
      return {
        status: authRejected ? 'BLOCKED' : 'FAILED',
        latencyMs: Date.now() - t0,
        detail: authRejected
          ? `SMTP credentials rejected by ${this.safeHost()}`
          : `SMTP connection failed: ${msg}`,
      };
    } finally {
      try {
        transport?.close();
      } catch {
        /* ignore */
      }
    }
  }

  /**
   * The only method that actually talks to a mail server.
   * One-shot per idempotencyKey; records real delivery evidence; honest failure states.
   */
  async sendEmail(args: SendEmailArgs): Promise<SendEmailResult> {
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

    let transport: Transporter | undefined;
    try {
      transport = this.buildTransport();
      const info = await transport.sendMail({
        from: this.env('MAIL_FROM') as string,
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
    } catch (e) {
      const msg = redact(e);
      await this.prisma.emailDispatch.update({
        where: { id: queued.id },
        data: { status: 'FAILED', error: msg },
      });
      return { ok: false, status: 'FAILED', dispatchId: queued.id, detail: `Send failed: ${msg}` };
    } finally {
      try {
        transport?.close();
      } catch {
        /* ignore */
      }
    }
  }
}

/** Strip anything credential-shaped before persisting/returning an error line. */
function redact(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  return raw
    .replace(/(password|pass|auth|token|secret)\S*/gi, '$1=[redacted]')
    .replace(/[A-Za-z0-9._%+\-]+:[A-Za-z0-9.\-]*@/g, '[credential]@')
    .slice(0, 200);
}
