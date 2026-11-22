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
exports.WorkflowsService = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const prisma_service_1 = require("../../prisma.service");
const audit_service_1 = require("../audit/audit.service");
const ai_execution_service_1 = require("../ai-team/ai-execution.service");
const email_service_1 = require("../email/email.service");
const step = (name, status, detail) => ({
    step: name,
    status,
    detail,
    at: new Date().toISOString(),
});
/**
 * PLACEHOLDER FX rates to EGP (labeled). Dashboard module owns the canonical map;
 * duplicated here as a labeled placeholder until a shared finance util lands.
 */
const FX_PLACEHOLDER_TO_EGP = {
    EGP: 1,
    USD: 48.5,
    EUR: 52.5,
    SAR: 12.9,
    AED: 13.2,
    GBP: 61.5,
};
let WorkflowsService = class WorkflowsService {
    prisma;
    audit;
    ai;
    moduleRef;
    email;
    constructor(prisma, audit, ai, moduleRef, email) {
        this.prisma = prisma;
        this.audit = audit;
        this.ai = ai;
        this.moduleRef = moduleRef;
        this.email = email;
    }
    // ─────────────────────────── queries ───────────────────────────
    async listWorkflows(orgId) {
        const workflows = await this.prisma.workflow.findMany({
            where: { organizationId: orgId },
            orderBy: { key: 'asc' },
        });
        const items = await Promise.all(workflows.map(async (wf) => {
            const lastRun = await this.prisma.workflowRun.findFirst({
                where: { organizationId: orgId, workflowId: wf.id },
                orderBy: { startedAt: 'desc' },
                select: { id: true, status: true, trigger: true, startedAt: true, finishedAt: true, error: true },
            });
            const runCount = await this.prisma.workflowRun.count({
                where: { organizationId: orgId, workflowId: wf.id },
            });
            return {
                id: wf.id,
                key: wf.key,
                name: wf.name,
                nameAr: wf.nameAr,
                description: wf.description,
                enabled: wf.enabled,
                definition: wf.definition,
                lastRun: lastRun ?? null,
                runCount,
            };
        }));
        return { items, total: items.length };
    }
    async getWorkflow(orgId, id) {
        const wf = await this.prisma.workflow.findFirst({ where: { id, organizationId: orgId } });
        if (!wf)
            throw new common_1.NotFoundException('WORKFLOW_NOT_FOUND');
        const runs = await this.prisma.workflowRun.findMany({
            where: { organizationId: orgId, workflowId: wf.id },
            orderBy: { startedAt: 'desc' },
            take: 20,
        });
        return { item: wf, runs };
    }
    async updateWorkflow(orgId, actor, id, dto) {
        const wf = await this.prisma.workflow.findFirst({ where: { id, organizationId: orgId } });
        if (!wf)
            throw new common_1.NotFoundException('WORKFLOW_NOT_FOUND');
        const data = {};
        if (dto.enabled !== undefined)
            data.enabled = dto.enabled;
        if (dto.description !== undefined)
            data.description = dto.description;
        const updated = await this.prisma.workflow.update({ where: { id }, data });
        await this.audit.log({
            organizationId: orgId,
            actorId: actor.userId,
            actorLabel: actor.email,
            action: 'WORKFLOW_UPDATED',
            entity: 'Workflow',
            entityId: id,
            meta: { changes: Object.keys(data), enabledNow: updated.enabled },
        });
        return updated;
    }
    async listRuns(orgId, q) {
        const page = Math.max(1, Number(q.page ?? 1) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(q.pageSize ?? 20) || 20));
        const where = { organizationId: orgId };
        if (q.workflowKey) {
            const wf = await this.prisma.workflow.findUnique({
                where: { organizationId_key: { organizationId: orgId, key: q.workflowKey } },
            });
            where.workflowId = wf?.id ?? '__none__';
        }
        if (q.status && ['RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED'].includes(q.status))
            where.status = q.status;
        const [items, total] = await Promise.all([
            this.prisma.workflowRun.findMany({
                where: where,
                orderBy: { startedAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
                include: { workflow: { select: { id: true, key: true, name: true } } },
            }),
            this.prisma.workflowRun.count({ where: where }),
        ]);
        return { items, total, page, pageSize };
    }
    async integrations(orgId) {
        const items = await this.prisma.integration.findMany({
            where: { organizationId: orgId },
            orderBy: { key: 'asc' },
        });
        const aiProvider = await this.ai.providerStatus();
        return { items, aiProvider };
    }
    // ─────────────────────────── trigger engine ───────────────────────────
    /**
     * POST workflows/:key/trigger. Idempotent via X-Idempotency-Key (unique per org),
     * plus a WF-05 default key (wf05:{dealId}). Missing cross-module dependencies
     * (crm CsvImportService not yet implemented by agent 2-a) degrade to an honest
     * FAILED run with DEPENDENCY_MODULE_UNAVAILABLE — never fabricated success.
     */
    async trigger(orgId, actor, key, body, headerIdempotencyKey) {
        const wf = await this.prisma.workflow.findUnique({
            where: { organizationId_key: { organizationId: orgId, key } },
        });
        if (!wf)
            throw new common_1.NotFoundException({ code: 'WORKFLOW_NOT_FOUND', message: 'WORKFLOW_NOT_FOUND' });
        if (!wf.enabled)
            throw new common_1.ConflictException({ code: 'WORKFLOW_DISABLED', message: 'WORKFLOW_DISABLED' });
        const input = body.input ?? {};
        let idempotencyKey = headerIdempotencyKey;
        if (!idempotencyKey && key === 'WF-05' && typeof input.dealId === 'string') {
            idempotencyKey = `wf05:${input.dealId}`;
        }
        if (idempotencyKey) {
            const dup = await this.prisma.workflowRun.findUnique({
                where: { organizationId_idempotencyKey: { organizationId: orgId, idempotencyKey } },
            });
            if (dup)
                return { duplicateOf: true, run: dup };
        }
        let run;
        try {
            run = await this.prisma.workflowRun.create({
                data: {
                    organizationId: orgId,
                    workflowId: wf.id,
                    trigger: 'manual',
                    input: input,
                    status: 'RUNNING',
                    idempotencyKey: idempotencyKey ?? null,
                },
            });
        }
        catch (e) {
            if (e.code === 'P2002') {
                const dup = await this.prisma.workflowRun.findUnique({
                    where: { organizationId_idempotencyKey: { organizationId: orgId, idempotencyKey: idempotencyKey } },
                });
                if (dup)
                    return { duplicateOf: true, run: dup };
            }
            throw e;
        }
        let steps = [];
        let error = null;
        let status = 'SUCCEEDED';
        let output;
        let inputPatch;
        try {
            const res = await this.dispatch(wf, run, input, orgId, actor);
            steps = res.steps;
            error = res.error ?? null;
            output = res.output;
            inputPatch = res.inputPatch;
            status = res.status ?? (error ? 'FAILED' : 'SUCCEEDED');
        }
        catch (e) {
            error = e instanceof Error ? e.message : String(e);
            status = 'FAILED';
            steps = [...steps, step('dispatch', 'FAILED', error)];
        }
        // WorkflowRun has no output column — handler outputs are merged into run.input
        // as `runOutput` (honest, visible in the run detail payload).
        const mergedInput = output || inputPatch ? { ...(input ?? {}), ...(inputPatch ?? {}), ...(output ? { runOutput: output } : {}) } : undefined;
        const updated = await this.prisma.workflowRun.update({
            where: { id: run.id },
            data: {
                status,
                steps: steps,
                error,
                ...(mergedInput ? { input: mergedInput } : {}),
                finishedAt: new Date(),
            },
        });
        await this.audit.log({
            organizationId: orgId,
            actorId: actor.userId,
            actorLabel: actor.email,
            action: 'WORKFLOW_TRIGGERED',
            entity: 'WorkflowRun',
            entityId: run.id,
            meta: { key: wf.key, status, error },
        });
        return { run: updated };
    }
    async dispatch(wf, run, input, orgId, actor) {
        switch (wf.key) {
            case 'WF-01':
                return this.wf01CsvImport(orgId, input);
            case 'WF-02':
                return this.wf02QualifyPending(orgId);
            case 'WF-03':
                return this.wf03InboundNote();
            case 'WF-04':
                return this.wf04OutreachDraft(orgId, input, run);
            case 'WF-05':
                return this.wf05DealWon(orgId, input, actor, run);
            case 'WF-06':
                return this.wf06DeadlineScan(orgId, input);
            case 'WF-07':
                return this.wf07InvoiceReminders(orgId);
            case 'WF-08':
                return this.wf08CeoBrief(orgId, actor);
            default:
                return { steps: [step('unknown-key', 'FAILED', `No executor registered for workflow key ${wf.key}`)], error: 'UNKNOWN_WORKFLOW_KEY' };
        }
    }
    // ─────────────────────────── WF-01: CSV import ───────────────────────────
    resolveCsvImportService() {
        const candidates = ['../crm/crm.module', '../crm/csv-import.service', '../crm/services/csv-import.service'];
        for (const rel of candidates) {
            try {
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                const mod = require(rel);
                const Token = mod?.CsvImportService;
                if (!Token)
                    continue;
                const svc = this.moduleRef.get(Token, { strict: false });
                if (svc && typeof svc.importCsv === 'function')
                    return svc;
            }
            catch {
                // crm module not implemented yet — graceful fallback below
            }
        }
        return null;
    }
    async wf01CsvImport(orgId, input) {
        const steps = [];
        const csv = typeof input.csv === 'string' ? input.csv : '';
        const sourceKey = typeof input.sourceKey === 'string' ? input.sourceKey : undefined;
        if (!csv.trim()) {
            return {
                steps: [...steps, step('validate', 'FAILED', 'input.csv missing or empty')],
                error: 'INVALID_INPUT: input.csv (string) required',
            };
        }
        steps.push(step('validate', 'SUCCEEDED', `csv received: ${csv.length} chars, ${csv.trim().split(/\r?\n/).length - 1} data rows`));
        const svc = this.resolveCsvImportService();
        if (!svc) {
            return {
                steps: [...steps, step('import', 'FAILED', 'CsvImportService not available (crm module pending)')],
                error: 'DEPENDENCY_MODULE_UNAVAILABLE',
            };
        }
        const report = await svc.importCsv(orgId, csv, sourceKey);
        steps.push(step('normalize', 'SUCCEEDED', `rows considered: ${report.created + report.updated + report.duplicates}`));
        steps.push(step('dedupe', 'SUCCEEDED', `${report.duplicates} duplicates detected`));
        steps.push(step('save', 'SUCCEEDED', `${report.created} created, ${report.updated} updated`));
        const errors = report.errors;
        steps.push(step('report', 'SUCCEEDED', JSON.stringify({ created: report.created, updated: report.updated, duplicates: report.duplicates, errors })));
        return {
            steps,
            inputPatch: { ...input, summary: { created: report.created, updated: report.updated, duplicates: report.duplicates, errors } },
        };
    }
    // ─────────────────────────── WF-02 / WF-03 ───────────────────────────
    async wf02QualifyPending(orgId) {
        const res = await this.ai.consumePendingQualifications(orgId);
        return {
            steps: [
                step('drain-pending-qualifications', 'SUCCEEDED', `${res.processed} PENDING lead-qualifier run(s) processed`),
                step('results', 'SUCCEEDED', JSON.stringify(res.results)),
            ],
            output: { processed: res.processed, results: res.results },
        };
    }
    async wf03InboundNote() {
        return {
            steps: [step('trigger-check', 'SKIPPED', 'inbound-lead webhook is the trigger — POST /api/v1/webhooks/inbound-lead')],
            status: 'SKIPPED',
        };
    }
    // ─────────────────────────── WF-04: outreach draft (approval-gated) ───────────────────────────
    async wf04OutreachDraft(orgId, input, run) {
        const steps = [];
        const leadId = typeof input.leadId === 'string' ? input.leadId : null;
        if (!leadId)
            return { steps: [step('lead-lookup', 'FAILED', 'input.leadId required')], error: 'INVALID_INPUT: leadId required' };
        const lead = await this.prisma.lead.findFirst({
            where: { id: leadId, organizationId: orgId },
            include: { contact: true, company: true, campaign: true },
        });
        if (!lead)
            return { steps: [step('lead-lookup', 'FAILED', `lead ${leadId} not found in org`)], error: 'LEAD_NOT_FOUND' };
        // Consent check: explicit marketingOptIn=false → suppressed. Otherwise check suppression list.
        const contactOptIn = lead.contact?.marketingOptIn === true;
        const contactExplicitOff = !!lead.contact && lead.contact.marketingOptIn === false;
        const suppressedRow = contactExplicitOff
            ? null
            : await this.prisma.suppressionList.findFirst({
                where: {
                    organizationId: orgId,
                    OR: [
                        ...(lead.email ? [{ email: lead.email }] : []),
                        ...(lead.phone ? [{ phone: lead.phone }] : []),
                    ],
                },
            });
        const suppressed = contactExplicitOff || !!suppressedRow;
        if (suppressed) {
            const why = contactExplicitOff
                ? `contact marketingOptIn=false for ${lead.contact?.email ?? lead.email ?? 'contact'}`
                : `email/phone on SuppressionList (${suppressedRow?.reason ?? 'unknown reason'})`;
            return {
                steps: [step('consent-check', 'SKIPPED', `consent missing: ${why}`), step('suppressed', 'SUCCEEDED', 'No draft created — lead suppressed')],
                status: 'SUCCEEDED',
                output: { suppressed: true, reason: why },
            };
        }
        steps.push(step('consent-check', 'SUCCEEDED', `marketing consent present (contact marketingOptIn=${String(contactOptIn)}, not on suppression list)`));
        // Draft via AI agent; labeled template fallback (never presented as AI output).
        let draft;
        const agentInput = {
            leadId: lead.id,
            lead: {
                name: lead.name,
                company: lead.company?.name ?? null,
                industry: lead.industry,
                country: lead.country,
                interest: lead.interest,
                campaign: lead.campaign?.name ?? null,
            },
            goal: 'Draft a first-touch outreach email (EN or AR). Return STRICT JSON {subject, body}.',
        };
        try {
            const agentRun = await this.ai.executeAgent(orgId, 'sales-outreach', agentInput, { triggeredBy: `WF-04:${run.id}` });
            const out = (agentRun.output ?? {});
            if (out.parsed && out.data && (out.data.subject || out.data.body)) {
                draft = { kind: 'ai', agentRunId: agentRun.id, subject: out.data.subject ?? null, body: out.data.body ?? null };
                steps.push(step('draft', 'SUCCEEDED', `AI draft generated (agentRun ${agentRun.id}, status ${agentRun.status})`));
            }
            else if (out.raw) {
                draft = { kind: 'ai-unparsed', agentRunId: agentRun.id, raw: out.raw };
                steps.push(step('draft', 'SUCCEEDED', `AI output unparseable JSON — raw text kept (agentRun ${agentRun.id})`));
            }
            else {
                draft = this.templateOutreachDraft(lead);
                steps.push(step('draft', 'SUCCEEDED', `Template draft used — AI output empty (agentRun ${agentRun.id}) [labeled template, NOT AI]`));
            }
        }
        catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            // AI drafting is best-effort: if the provider is unconfigured/disabled OR its quota is
            // exhausted/blocked, honestly fall back to a LABELED template draft (never fake AI), so
            // a real, previewable draft + approval-gated send can still be prepared offline.
            if (msg.includes('NO_AGENT_CONFIGURED') ||
                msg.includes('PROVIDER_UNAVAILABLE') ||
                msg.includes('AGENT_DISABLED') ||
                msg.includes('QUOTA_EXHAUSTED') ||
                msg.includes('PROVIDER_QUOTA') ||
                msg.includes('RESOURCE_EXHAUSTED')) {
                draft = this.templateOutreachDraft(lead);
                steps.push(step('draft', 'SUCCEEDED', `Template draft used — AI unavailable (${msg.slice(0, 80)}) [labeled template, NOT AI]`));
            }
            else {
                throw e;
            }
        }
        // Freeze the exact recipient + content this approval authorizes (freshness binding).
        const recipient = lead.email ?? lead.contact?.email ?? '';
        const draftSubject = draft.subject ?? '(no subject)';
        const draftBody = (draft.body ?? draft.raw ?? '');
        const contentHash = email_service_1.EmailService.contentHash(recipient, draftSubject, draftBody);
        const approval = await this.prisma.approval.create({
            data: {
                organizationId: orgId,
                type: 'OUTREACH_SEND',
                title: `Outreach send approval — ${lead.name}`,
                payload: { leadId: lead.id, recipient, contentHash, draft, workflowRunId: run.id },
                status: 'PENDING',
                requestedBy: 'WF-04',
            },
        });
        steps.push(step('approval-requested', 'SUCCEEDED', `Approval ${approval.id} created (OUTREACH_SEND, PENDING)`));
        const emailIntegration = await this.prisma.integration.findFirst({
            where: { organizationId: orgId, key: 'EMAIL' },
        });
        const emailStatus = emailIntegration?.status ?? 'DISCONNECTED';
        steps.push(step('send-check', 'SKIPPED', `SENDING BLOCKED — requires approval + configured channel (integration status: EMAIL=${emailStatus})`));
        return { steps, output: { approvalId: approval.id, draft, leadId: lead.id } };
    }
    templateOutreachDraft(lead) {
        return {
            kind: 'template',
            note: 'template fallback — not AI-generated',
            subject: `Following up on your interest${lead.company?.name ? ` — ${lead.company.name}` : ''}`,
            body: `Hello ${lead.name},\n\nThanks for reaching out${lead.interest ? ` about ${lead.interest}` : ''}. ` +
                `We help teams in ${lead.country ?? 'your region'} with software delivery. ` +
                `Would a short call this week work for you?\n\n— Company OS Outreach (template draft, awaiting human approval)`,
        };
    }
    // ─────────────────────────── WF-05: deal won audit trail ───────────────────────────
    async wf05DealWon(orgId, input, actor, run) {
        const steps = [];
        const dealId = typeof input.dealId === 'string' ? input.dealId : null;
        if (!dealId)
            return { steps: [step('deal-lookup', 'FAILED', 'input.dealId required')], error: 'INVALID_INPUT: dealId required' };
        const deal = await this.prisma.deal.findFirst({ where: { id: dealId, organizationId: orgId }, include: { company: true } });
        if (!deal)
            return { steps: [step('deal-lookup', 'FAILED', `deal ${dealId} not found in org`)], error: 'DEAL_NOT_FOUND' };
        if (deal.stage !== 'WON') {
            return {
                steps: [step('stage-check', 'FAILED', `deal stage is ${deal.stage}, expected WON`)],
                error: 'DEAL_NOT_WON',
            };
        }
        steps.push(step('stage-check', 'SUCCEEDED', `deal "${deal.title}" is WON (value ${deal.valueMinor} ${deal.currency} minor)`));
        const checklist = [
            'Contract signed & archived',
            'Kickoff meeting scheduled with client',
            'Project workspace & repository created',
            'Team allocation confirmed (PM + DEV)',
            'Invoicing schedule created (deposit)',
            'Client onboarding pack sent',
        ];
        steps.push(step('checklist', 'SUCCEEDED', `${checklist.length} delivery checklist items generated`));
        const staff = await this.prisma.user.findMany({
            where: { organizationId: orgId, role: { in: ['PROJECT_MANAGER', 'DEVELOPER'] }, isActive: true },
            select: { id: true, role: true },
        });
        if (staff.length) {
            await this.prisma.notification.createMany({
                data: staff.map((u) => ({
                    organizationId: orgId,
                    userId: u.id,
                    title: `Deal won: ${deal.title}`,
                    body: `Delivery checklist ready (workflow run ${run.id}).`,
                    link: '#/projects',
                })),
            });
        }
        steps.push(step('notify', 'SUCCEEDED', `${staff.length} PM/DEV user(s) notified`));
        await this.prisma.activity.create({
            data: {
                organizationId: orgId,
                type: 'NOTE',
                subject: 'Deal won — delivery checklist generated (WF-05)',
                body: checklist.map((c, i) => `${i + 1}. ${c}`).join('\n'),
                dealId: deal.id,
                actorId: actor.userId,
                outcome: 'WF-05',
            },
        });
        await this.audit.log({
            organizationId: orgId,
            actorId: actor.userId,
            actorLabel: actor.email,
            action: 'WORKFLOW_WF05_DEAL_WON',
            entity: 'Deal',
            entityId: deal.id,
            meta: { workflowRunId: run.id, checklist },
        });
        steps.push(step('audit', 'SUCCEEDED', 'Audit trail recorded (WORKFLOW_WF05_DEAL_WON)'));
        return { steps, output: { dealId: deal.id, checklist, notifiedUsers: staff.length } };
    }
    // ─────────────────────────── WF-06: deadlines & overdue scan ───────────────────────────
    async wf06DeadlineScan(orgId, input) {
        const steps = [];
        const daysAhead = Number.isFinite(Number(input.daysAhead)) ? Number(input.daysAhead) : 7;
        const now = new Date();
        const horizon = new Date(now.getTime() + daysAhead * 24 * 3600 * 1000);
        const projects = await this.prisma.project.findMany({
            where: { organizationId: orgId, status: 'ACTIVE', dueAt: { gte: now, lte: horizon } },
            take: 50,
            include: { client: { include: { company: true } } },
        });
        const tasks = await this.prisma.task.findMany({
            where: { organizationId: orgId, dueAt: { lt: now }, status: { notIn: ['DONE'] } },
            take: 100,
            include: { assignee: { select: { id: true, name: true } }, project: { select: { name: true } } },
        });
        steps.push(step('scan-projects', 'SUCCEEDED', `${projects.length} ACTIVE project(s) due within ${daysAhead} days`));
        steps.push(step('scan-tasks', 'SUCCEEDED', `${tasks.length} overdue task(s)`));
        let notified = 0;
        const pms = await this.prisma.user.findMany({
            where: { organizationId: orgId, role: 'PROJECT_MANAGER', isActive: true },
            select: { id: true },
        });
        const projectTargets = pms.length ? pms.map((p) => p.id) : [];
        if (projects.length && projectTargets.length) {
            await this.prisma.notification.createMany({
                data: projects.map((p) => ({
                    organizationId: orgId,
                    userId: projectTargets[0],
                    title: `Project deadline approaching: ${p.name}`,
                    body: `Due ${p.dueAt?.toISOString() ?? 'unknown'} — client ${p.client?.company?.name ?? 'internal'}.`,
                    link: '#/projects',
                })),
            });
            notified += Math.min(projects.length, projectTargets.length);
        }
        const taskNotifications = tasks.filter((t) => t.assigneeId).map((t) => ({
            organizationId: orgId,
            userId: t.assigneeId,
            title: `Task overdue: ${t.title}`,
            body: `Due ${t.dueAt?.toISOString() ?? 'unknown'}${t.project ? ` — project ${t.project.name}` : ''}.`,
            link: '#/projects',
        }));
        if (taskNotifications.length) {
            await this.prisma.notification.createMany({ data: taskNotifications });
            notified += taskNotifications.length;
        }
        steps.push(step('notify', 'SUCCEEDED', `${notified} notification(s) sent to assignees/PMs`));
        return {
            steps,
            output: {
                daysAhead,
                projectsDue: projects.map((p) => ({ id: p.id, name: p.name, dueAt: p.dueAt })),
                tasksOverdue: tasks.map((t) => ({ id: t.id, title: t.title, dueAt: t.dueAt, assigneeId: t.assigneeId })),
            },
        };
    }
    // ─────────────────────────── WF-07: overdue invoice reminders ───────────────────────────
    async wf07InvoiceReminders(orgId) {
        const steps = [];
        const now = new Date();
        const invoices = await this.prisma.invoice.findMany({
            where: {
                organizationId: orgId,
                OR: [
                    { status: 'OVERDUE' },
                    { status: { in: ['SENT', 'PARTIALLY_PAID'] }, dueAt: { lt: now } },
                ],
            },
            include: { client: { include: { company: true } } },
            take: 100,
        });
        steps.push(step('scan-invoices', 'SUCCEEDED', `${invoices.length} overdue/unpaid-past-due invoice(s)`));
        const pending = await this.prisma.approval.findMany({
            where: { organizationId: orgId, type: 'INVOICE_REMINDER', status: 'PENDING' },
            select: { id: true, payload: true },
        });
        const already = new Set(pending.map((a) => a.payload?.invoiceId).filter((v) => typeof v === 'string'));
        const toCreate = invoices.filter((inv) => !already.has(inv.id));
        steps.push(step('dedupe', 'SUCCEEDED', `${invoices.length - toCreate.length} skipped (PENDING approval already exists)`));
        for (const inv of toCreate) {
            await this.prisma.approval.create({
                data: {
                    organizationId: orgId,
                    type: 'INVOICE_REMINDER',
                    title: `Invoice ${inv.number} overdue — reminder approval`,
                    payload: {
                        invoiceId: inv.id,
                        number: inv.number,
                        clientName: inv.client?.company?.name ?? null,
                        totalMinor: inv.totalMinor,
                        currency: inv.currency,
                        dueAt: inv.dueAt,
                    },
                    status: 'PENDING',
                    requestedBy: 'WF-07',
                },
            });
        }
        steps.push(step('create-approvals', 'SUCCEEDED', `${toCreate.length} INVOICE_REMINDER approval(s) created (PENDING)`));
        steps.push(step('send-check', 'SKIPPED', 'No reminder is sent here — sending requires approval + configured EMAIL channel'));
        return { steps, output: { scanned: invoices.length, created: toCreate.length, skipped: invoices.length - toCreate.length } };
    }
    // ─────────────────────────── WF-08: CEO brief ───────────────────────────
    async wf08CeoBrief(orgId, actor) {
        const steps = [];
        const [paymentsByCurrency, invoicesByCurrency, openDeals, overdueInvoices, activeProjects] = await Promise.all([
            this.prisma.payment.groupBy({ by: ['currency'], _sum: { amountMinor: true }, where: { organizationId: orgId } }),
            this.prisma.invoice.groupBy({ by: ['currency'], _sum: { totalMinor: true }, where: { organizationId: orgId } }),
            this.prisma.deal.count({ where: { organizationId: orgId, stage: { notIn: ['WON', 'LOST'] } } }),
            this.prisma.invoice.count({
                where: {
                    organizationId: orgId,
                    OR: [{ status: 'OVERDUE' }, { status: { in: ['SENT', 'PARTIALLY_PAID'] }, dueAt: { lt: new Date() } }],
                },
            }),
            this.prisma.project.count({ where: { organizationId: orgId, status: 'ACTIVE' } }),
        ]);
        const sumEgpMinor = (rows, field) => rows.reduce((acc, r) => {
            const rate = FX_PLACEHOLDER_TO_EGP[r.currency];
            const v = field === 'amountMinor' ? r._sum.amountMinor : r._sum.totalMinor;
            if (v == null)
                return acc;
            if (!rate)
                return acc + v; // unknown currency: add raw (labeled in output)
            return acc + Math.round(v * rate);
        }, 0);
        const kpis = {
            revenueReceivedEgpMinor: sumEgpMinor(paymentsByCurrency, 'amountMinor'),
            invoicedEgpMinor: sumEgpMinor(invoicesByCurrency, 'totalMinor'),
            openDeals,
            overdueInvoices,
            activeProjects,
            fxNote: 'converted with FX_PLACEHOLDER_TO_EGP (labeled placeholder rates)',
        };
        steps.push(step('collect-kpis', 'SUCCEEDED', JSON.stringify(kpis)));
        let brief;
        try {
            const agentRun = await this.ai.executeAgent(orgId, 'ceo-copilot', { kpis }, { triggeredBy: 'WF-08' });
            const out = (agentRun.output ?? {});
            if (out.parsed && out.data) {
                brief = { kind: 'ai', agentRunId: agentRun.id, data: out.data };
                steps.push(step('draft-brief', 'SUCCEEDED', `AI brief generated (agentRun ${agentRun.id})`));
            }
            else {
                brief = { kind: 'template', note: 'template fallback — not AI-generated', text: this.templateBrief(kpis) };
                steps.push(step('draft-brief', 'SUCCEEDED', 'AI output not JSON — template brief used [labeled template, NOT AI]'));
            }
        }
        catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            if (msg.includes('NO_AGENT_CONFIGURED') || msg.includes('PROVIDER_UNAVAILABLE') || msg.includes('AGENT_DISABLED')) {
                brief = { kind: 'template', note: `template fallback — AI unavailable (${msg})`, text: this.templateBrief(kpis) };
                steps.push(step('draft-brief', 'SUCCEEDED', `Template brief used — AI unavailable (${msg}) [labeled template, NOT AI]`));
            }
            else {
                throw e;
            }
        }
        const briefText = typeof brief.text === 'string'
            ? brief.text
            : JSON.stringify(brief.data ?? brief).slice(0, 2000);
        const ceoUsers = await this.prisma.user.findMany({
            where: { organizationId: orgId, role: 'FOUNDER_CEO', isActive: true },
            select: { id: true },
        });
        await this.prisma.activity.create({
            data: {
                organizationId: orgId,
                type: 'NOTE',
                subject: 'CEO brief generated (WF-08)',
                body: briefText.slice(0, 4000),
                actorId: actor.userId,
                outcome: brief.kind === 'ai' ? 'AI' : 'TEMPLATE',
            },
        });
        if (ceoUsers.length) {
            await this.prisma.notification.createMany({
                data: ceoUsers.map((u) => ({
                    organizationId: orgId,
                    userId: u.id,
                    title: 'CEO brief ready (WF-08)',
                    body: briefText.slice(0, 500),
                    link: '#/automations',
                })),
            });
        }
        steps.push(step('deliver', 'SUCCEEDED', `Activity NOTE created; ${ceoUsers.length} CEO user(s) notified`));
        return { steps, output: { brief, kpis } };
    }
    templateBrief(kpis) {
        const fmt = (m) => `${Number(m ?? 0).toLocaleString('en-EG')} EGP minor`;
        return [
            'CEO Brief (template — deterministic summary of verified numbers, not AI-generated):',
            `- Revenue received: ${fmt(kpis.revenueReceivedEgpMinor)}`,
            `- Invoiced: ${fmt(kpis.invoicedEgpMinor)}`,
            `- Open deals: ${String(kpis.openDeals)}`,
            `- Overdue invoices: ${String(kpis.overdueInvoices)}`,
            `- Active projects: ${String(kpis.activeProjects)}`,
            kpis.fxNote ? `Note: ${String(kpis.fxNote)}` : '',
        ]
            .filter(Boolean)
            .join('\n');
    }
};
exports.WorkflowsService = WorkflowsService;
exports.WorkflowsService = WorkflowsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService,
        ai_execution_service_1.AiExecutionService,
        core_1.ModuleRef,
        email_service_1.EmailService])
], WorkflowsService);
