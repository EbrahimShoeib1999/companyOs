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
exports.ApprovalsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma.service");
const audit_service_1 = require("../audit/audit.service");
const email_service_1 = require("../email/email.service");
let ApprovalsService = class ApprovalsService {
    prisma;
    audit;
    email;
    constructor(prisma, audit, email) {
        this.prisma = prisma;
        this.audit = audit;
        this.email = email;
    }
    async list(orgId, filters) {
        const page = filters.page ?? 1;
        const pageSize = filters.pageSize ?? 20;
        const where = { organizationId: orgId };
        if (filters.status)
            where.status = filters.status;
        if (filters.type)
            where.type = filters.type;
        const [items, total] = await Promise.all([
            this.prisma.approval.findMany({
                where: where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.approval.count({ where: where }),
        ]);
        return { items, total, page, pageSize };
    }
    async create(orgId, actor, data) {
        const approval = await this.prisma.approval.create({
            data: {
                organizationId: orgId,
                type: data.type,
                title: data.title,
                payload: (data.payload ?? null),
                status: 'PENDING',
                requestedBy: actor ? actor.userId : 'internal',
            },
        });
        await this.audit.log({
            organizationId: orgId,
            actorId: actor?.userId ?? null,
            actorLabel: actor?.email ?? 'internal',
            action: 'APPROVAL_CREATED',
            entity: 'Approval',
            entityId: approval.id,
            meta: { type: data.type, title: data.title },
        });
        return approval;
    }
    /** Decide a PENDING approval + apply side effects per type. 409 ALREADY_DECIDED otherwise. */
    async decide(orgId, actor, id, dto) {
        const approval = await this.prisma.approval.findFirst({
            where: { id, organizationId: orgId },
        });
        if (!approval)
            throw new common_1.NotFoundException({ code: 'APPROVAL_NOT_FOUND', message: 'APPROVAL_NOT_FOUND' });
        if (approval.status !== 'PENDING')
            throw new common_1.ConflictException({ code: 'ALREADY_DECIDED', message: 'Approval already decided' });
        // Server-side freshness binding: an approval decision may only be made on the
        // exact artifact versions that were reviewed. If content drifted, the CEO must
        // re-review the refreshed package (stale approvals are auto-invalidated).
        if (approval.type === 'WORKFLOW_STEP') {
            await this.assertWorkflowApprovalFreshOrFail(orgId, approval);
        }
        // Outreach sends are bound to the exact recipient + content reviewed. If the lead's
        // address changed since approval creation, the hash no longer matches → stale → 409,
        // a NEW approval is required. The approval is never marked APPROVED on drift.
        if (approval.type === 'OUTREACH_SEND' && dto.decision === 'APPROVED') {
            await this.assertOutreachApprovalFreshOrFail(orgId, approval);
        }
        const now = new Date();
        const updated = await this.prisma.approval.update({
            where: { id },
            data: {
                status: dto.decision,
                decidedById: actor.userId,
                decidedAt: now,
                decisionNote: dto.note ?? null,
            },
        });
        try {
            await this.applySideEffects(orgId, actor, updated, dto.decision, dto.note ?? null);
        }
        catch (e) {
            // Side effect failure must not lose the decision; surface honestly in audit.
            await this.audit.log({
                organizationId: orgId,
                actorId: actor.userId,
                actorLabel: actor.email,
                action: 'APPROVAL_SIDE_EFFECT_FAILED',
                entity: 'Approval',
                entityId: id,
                meta: { type: approval.type, decision: dto.decision, error: e instanceof Error ? e.message : String(e) },
            });
            throw e;
        }
        await this.audit.log({
            organizationId: orgId,
            actorId: actor.userId,
            actorLabel: actor.email,
            action: `APPROVAL_${dto.decision}`,
            entity: 'Approval',
            entityId: id,
            meta: { type: approval.type, note: dto.note ?? null },
        });
        return updated;
    }
    async applySideEffects(orgId, actor, approval, decision, note) {
        const payload = (approval.payload ?? {});
        switch (approval.type) {
            case 'OUTREACH_SEND': {
                if (decision !== 'APPROVED')
                    return;
                const leadId = typeof payload.leadId === 'string' ? payload.leadId : null;
                const draft = (payload.draft ?? {});
                const recipientAtApproval = typeof payload.recipient === 'string' ? payload.recipient : null;
                const lead = leadId
                    ? await this.prisma.lead.findFirst({ where: { id: leadId, organizationId: orgId }, include: { contact: true } })
                    : null;
                const recipient = lead?.email ?? lead?.contact?.email ?? recipientAtApproval ?? null;
                const subject = draft.subject ?? '(no subject)';
                const body = draft.body ?? draft.raw ?? '';
                if (!lead || !recipient) {
                    await this.prisma.activity.create({
                        data: {
                            organizationId: orgId,
                            type: 'NOTE',
                            subject: 'Outreach approved — nothing sent',
                            body: 'Approved but no valid recipient address on the lead. No email dispatched.',
                            leadId,
                            actorId: actor.userId,
                            outcome: 'BLOCKED',
                        },
                    });
                    return;
                }
                const contentHash = email_service_1.EmailService.contentHash(recipient, subject, body);
                const cs = this.email.configState();
                if (!cs.configured) {
                    // FAIL-CLOSED: approved but the EMAIL channel has no live credentials. Mark lead
                    // approved (not contacted), record an UNCONFIGURED dispatch for evidence/dedupe.
                    await this.prisma.lead.update({ where: { id: lead.id }, data: { status: 'CONTACT_APPROVED' } });
                    await this.email.sendEmail({
                        organizationId: orgId,
                        to: recipient,
                        subject,
                        text: body,
                        idempotencyKey: `outreach:${approval.id}`,
                        contentHash,
                        approvalId: approval.id,
                        leadId: lead.id,
                    });
                    await this.prisma.activity.create({
                        data: {
                            organizationId: orgId,
                            type: 'NOTE',
                            subject: 'Outreach approved — SENDING BLOCKED',
                            body: `Approved by ${actor.name}. Email not sent: EMAIL channel unconfigured (missing ${cs.missing.join(', ')}). Configure SMTP, run a passing connection test, then re-approve.`,
                            leadId: lead.id,
                            actorId: actor.userId,
                            outcome: 'BLOCKED',
                        },
                    });
                    return;
                }
                // Channel configured → REAL one-shot send (deduped by approval id).
                const result = await this.email.sendEmail({
                    organizationId: orgId,
                    to: recipient,
                    subject,
                    text: body,
                    idempotencyKey: `outreach:${approval.id}`,
                    contentHash,
                    approvalId: approval.id,
                    leadId: lead.id,
                });
                if (result.status === 'SENT' || result.status === 'DUPLICATE') {
                    await this.prisma.lead.update({ where: { id: lead.id }, data: { status: 'CONTACTED' } });
                    await this.prisma.activity.create({
                        data: {
                            organizationId: orgId,
                            type: 'EMAIL',
                            subject,
                            body: `Sent to ${recipient}. Provider Message-ID: ${result.providerMessageId ?? 'n/a'} (${result.status}).`,
                            leadId: lead.id,
                            actorId: actor.userId,
                            outcome: 'SENT',
                        },
                    });
                }
                else {
                    await this.prisma.lead.update({ where: { id: lead.id }, data: { status: 'CONTACT_APPROVED' } });
                    await this.prisma.activity.create({
                        data: {
                            organizationId: orgId,
                            type: 'NOTE',
                            subject: 'Outreach send FAILED',
                            body: `Approved and attempted, but delivery failed: ${result.detail}`,
                            leadId: lead.id,
                            actorId: actor.userId,
                            outcome: 'FAILED',
                        },
                    });
                }
                return;
            }
            case 'INVOICE_REMINDER': {
                if (decision !== 'APPROVED')
                    return;
                // EMAIL DRAFT ONLY — never marked sent (outbound channel is disconnected by design).
                const number = typeof payload.number === 'string' ? payload.number : 'unknown';
                await this.prisma.activity.create({
                    data: {
                        organizationId: orgId,
                        type: 'EMAIL',
                        subject: `[DRAFT — NOT SENT] Payment reminder: invoice ${number}`,
                        body: note ?? `Reminder draft for invoice ${number}. Kept as DRAFT; outbound EMAIL integration is disconnected.`,
                        actorId: actor.userId,
                        outcome: 'DRAFT', // explicitly a draft; never 'sent'
                    },
                });
                return;
            }
            case 'AGENT_ACTION': {
                const runId = typeof payload.runId === 'string' ? payload.runId : null;
                if (!runId)
                    return;
                if (decision === 'APPROVED') {
                    await this.prisma.agentRun.updateMany({
                        where: { id: runId, organizationId: orgId, status: 'AWAITING_APPROVAL' },
                        data: { status: 'SUCCEEDED', finishedAt: new Date() },
                    });
                }
                else {
                    await this.prisma.agentRun.updateMany({
                        where: { id: runId, organizationId: orgId, status: 'AWAITING_APPROVAL' },
                        data: { status: 'FAILED', error: 'REJECTED_BY_APPROVAL', finishedAt: new Date() },
                    });
                }
                return;
            }
            case 'EXPENSE_APPROVAL': {
                const expenseId = typeof payload.expenseId === 'string' ? payload.expenseId : null;
                if (!expenseId)
                    return;
                const status = decision === 'APPROVED' ? 'APPROVED' : 'REJECTED';
                await this.prisma.expense.updateMany({
                    where: { id: expenseId, organizationId: orgId },
                    data: { status: status, approvedById: actor.userId },
                });
                return;
            }
            case 'WORKFLOW_STEP': {
                const taskId = typeof payload.taskId === 'string' ? payload.taskId : null;
                const runId = approval.workflowRunId ?? (typeof payload.workflowRunId === 'string' ? payload.workflowRunId : null);
                if (taskId && runId) {
                    // Gated single-step approval: re-arm or cancel exactly that task.
                    if (decision === 'APPROVED') {
                        await this.prisma.workflowTask.updateMany({
                            where: { id: taskId, workflowRunId: runId, organizationId: orgId, status: 'AWAITING_APPROVAL' },
                            data: { status: 'PENDING', nextAttemptAt: new Date(), error: null, leaseOwner: null, leaseExpiresAt: null },
                        });
                    }
                    else {
                        await this.prisma.workflowTask.updateMany({
                            where: { id: taskId, workflowRunId: runId, organizationId: orgId, status: 'AWAITING_APPROVAL' },
                            data: { status: 'CANCELLED', error: 'REJECTED_BY_APPROVAL', leaseOwner: null, leaseExpiresAt: null },
                        });
                    }
                }
                else if (decision === 'APPROVED' && runId) {
                    // Package approval authorizes the reviewed INTERNAL content items only:
                    // items created by this run's marketing_content_sync task move IN_REVIEW → APPROVED.
                    // External publication / ad-spend channels are DISCONNECTED in this
                    // deployment, so nothing is sent externally by this approval by design.
                    const syncTasks = await this.prisma.workflowTask.findMany({
                        where: { workflowRunId: runId, organizationId: orgId, toolKey: 'marketing_content_sync' },
                        select: { output: true },
                    });
                    const itemIds = syncTasks
                        .flatMap((t) => {
                        const out = (t.output ?? {});
                        return Array.isArray(out.contentItemIds) ? out.contentItemIds : [];
                    })
                        .filter((id) => typeof id === 'string');
                    if (itemIds.length > 0) {
                        await this.prisma.contentItem.updateMany({
                            where: { id: { in: itemIds }, organizationId: orgId, status: 'IN_REVIEW' },
                            data: { status: 'APPROVED' },
                        });
                    }
                }
                return;
            }
            default:
                return; // DEAL_DISCOUNT: decision recorded, no extra side effect wired yet
        }
    }
    /**
     * Verifies that artifacts bound into a WORKFLOW_STEP approval payload still match
     * the stored sha256/version. Drift → invalidate + refuse the decision (409).
     */
    async assertWorkflowApprovalFreshOrFail(orgId, approval) {
        const payload = (approval.payload ?? {});
        const bound = payload?.deliverablesSummary?.artifactsList ?? [];
        if (!Array.isArray(bound) || bound.length === 0)
            return;
        const current = await this.prisma.artifact.findMany({
            where: { id: { in: bound.map((b) => b.id) }, organizationId: orgId },
            select: { id: true, sha256: true, version: true },
        });
        const drifted = bound.some((b) => {
            const c = current.find((x) => x.id === b.id);
            return !c || (b.sha256 && c.sha256 !== b.sha256) || (typeof b.version === 'number' && c.version !== b.version);
        });
        if (drifted) {
            await this.prisma.approval.update({ where: { id: approval.id }, data: { invalidatedAt: new Date() } });
            await this.audit.log({
                organizationId: orgId,
                actorLabel: 'approvals-service',
                action: 'APPROVAL_DECISION_REFUSED_STALE_CONTENT',
                entity: 'Approval',
                entityId: approval.id,
                meta: { reason: 'Bound artifact sha256/version no longer matches stored artifacts; re-review required.' },
            });
            throw new common_1.ConflictException({
                code: 'APPROVAL_STALE_CONTENT',
                message: 'Reviewed artifacts changed after this approval was created. Approve the refreshed package instead.',
            });
        }
    }
    /**
     * Outreach freshness binding: recompute recipient+content hash from the CURRENT lead and
     * compare to the hash frozen in the approval payload at draft time. A changed recipient
     * address (or missing binding) invalidates the approval and forces a NEW approval — the
     * decision is refused with 409 and the approval is never marked APPROVED.
     */
    async assertOutreachApprovalFreshOrFail(orgId, approval) {
        const payload = (approval.payload ?? {});
        const boundHash = typeof payload.contentHash === 'string' ? payload.contentHash : null;
        const recipientAtApproval = typeof payload.recipient === 'string' ? payload.recipient : null;
        // Approvals created before content-hash binding existed are not retro-bound; allow them.
        if (!boundHash || !recipientAtApproval)
            return;
        const draft = (payload.draft ?? {});
        const leadId = typeof payload.leadId === 'string' ? payload.leadId : null;
        const lead = leadId
            ? await this.prisma.lead.findFirst({ where: { id: leadId, organizationId: orgId }, include: { contact: true } })
            : null;
        const recipient = lead?.email ?? lead?.contact?.email ?? recipientAtApproval;
        const currentHash = email_service_1.EmailService.contentHash(recipient, draft.subject ?? '(no subject)', draft.body ?? draft.raw ?? '');
        if (currentHash !== boundHash) {
            await this.prisma.approval.update({ where: { id: approval.id }, data: { invalidatedAt: new Date() } });
            await this.audit.log({
                organizationId: orgId,
                actorLabel: 'approvals-service',
                action: 'APPROVAL_DECISION_REFUSED_STALE_OUTREACH',
                entity: 'Approval',
                entityId: approval.id,
                meta: { reason: 'Recipient/content changed after approval; a new approval is required.' },
            });
            throw new common_1.ConflictException({
                code: 'APPROVAL_STALE_CONTENT',
                message: 'The recipient or message content changed after this approval was created. Re-review and approve the updated draft.',
            });
        }
    }
};
exports.ApprovalsService = ApprovalsService;
exports.ApprovalsService = ApprovalsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService,
        email_service_1.EmailService])
], ApprovalsService);
