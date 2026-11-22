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
var WorkflowEngineService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkflowEngineService = void 0;
const common_1 = require("@nestjs/common");
const crypto = __importStar(require("crypto"));
const prisma_service_1 = require("../../prisma.service");
const audit_service_1 = require("../audit/audit.service");
const tool_registry_service_1 = require("./tools/tool-registry.service");
const artifact_service_1 = require("./artifact.service");
const workflow_planner_service_1 = require("./workflow-planner.service");
const provider_error_1 = require("../../common/provider-error");
/** Task statuses that mean the task will not transition further on its own. */
const TERMINAL_STATUSES = new Set(['SUCCEEDED', 'FAILED', 'BLOCKED', 'CANCELLED', 'NEEDS_HUMAN_REVIEW', 'NEEDS_HUMAN_ACTION']);
/** Risk categories that must never auto-execute — approval gate first. */
const GATED_RISKS = new Set(['EXTERNAL_ACTION', 'FINANCIAL_IRREVERSIBLE', 'APPROVAL_REQUIRED']);
/** Maximum bounded QA correction rounds before escalating to human review. */
const MAX_CORRECTION_ROUNDS = 1;
/**
 * Quota-aware provider recovery windows. A 429 must NOT be retried on the tight
 * transient backoff (that re-burns a shared/daily quota). When the provider gives
 * a credible "retry in" window we honor it; otherwise we wait a conservative
 * interval, and we clamp absurdly long hints to a bounded maximum.
 */
const PROVIDER_RETRY_DEFAULT_MS = 30 * 60 * 1000; // no retry hint → 30 min, not seconds
const PROVIDER_RETRY_MAX_MS = 24 * 60 * 60 * 1000; // clamp pathological hints
let WorkflowEngineService = WorkflowEngineService_1 = class WorkflowEngineService {
    prisma;
    planner;
    toolRegistry;
    artifactService;
    audit;
    logger = new common_1.Logger(WorkflowEngineService_1.name);
    workerId = `worker-${process.pid}-${crypto.randomBytes(3).toString('hex')}`;
    tickMs = Number(process.env.WORKFLOW_TICK_MS || 5000);
    maxConcurrentTasks = Number(process.env.WORKFLOW_MAX_CONCURRENCY || 2);
    timer = null;
    busy = false;
    constructor(prisma, planner, toolRegistry, artifactService, audit) {
        this.prisma = prisma;
        this.planner = planner;
        this.toolRegistry = toolRegistry;
        this.artifactService = artifactService;
        this.audit = audit;
    }
    /**
     * Durable in-process scheduler. All state lives in PostgreSQL, so killing this
     * process loses nothing: leases expire, stale tasks are recovered, and any
     * process (this one or the standalone worker) resumes advancement.
     * Set WORKFLOW_WORKER_ONLY=1 in the API process to let ONLY the dedicated
     * worker process (src/worker.ts) advance runs.
     */
    async onModuleInit() {
        if (process.env.WORKFLOW_WORKER_ONLY === '1') {
            this.logger.log('Scheduler disabled in this process (WORKFLOW_WORKER_ONLY=1); the dedicated worker advances runs.');
            return;
        }
        this.timer = setInterval(() => void this.tick(), this.tickMs);
        this.logger.log(`Workflow scheduler active (worker ${this.workerId}, tick ${this.tickMs}ms, concurrency ${this.maxConcurrentTasks}).`);
    }
    onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
    }
    async tick() {
        if (this.busy)
            return;
        this.busy = true;
        try {
            await this.recoverStaleTasks();
            const runs = await this.prisma.workflowRun.findMany({
                where: { status: 'RUNNING' },
                orderBy: { startedAt: 'asc' },
                take: 5,
            });
            for (const run of runs) {
                await this.advanceRun(run.id);
            }
        }
        catch (err) {
            this.logger.error(`Scheduler tick error: ${err.message}`);
        }
        finally {
            this.busy = false;
        }
    }
    /**
     * Plans and PERSISTS an autonomous workflow from a CEO prompt, then returns
     * immediately. Execution is advanced durably by the scheduler/worker so a
     * process restart never strands a run.
     */
    async planAndExecute(opts) {
        // 1. Idempotency check — repeat submissions return the original run.
        if (opts.idempotencyKey) {
            const existingRun = await this.prisma.workflowRun.findUnique({
                where: {
                    organizationId_idempotencyKey: {
                        organizationId: opts.organizationId,
                        idempotencyKey: opts.idempotencyKey,
                    },
                },
                include: { tasks: true },
            });
            if (existingRun) {
                this.logger.log(`Returning existing workflow run for idempotency key '${opts.idempotencyKey}'`);
                return { workflowRun: existingRun, isDuplicate: true };
            }
        }
        // 2. Ensure parent Workflow entity exists.
        const workflow = await this.ensureAutonomousWorkflow(opts.organizationId);
        // 3. Generate schema-validated, whitelist-enforced DAG plan.
        this.logger.log(`Planning autonomous workflow for prompt: "${opts.prompt.slice(0, 120)}…"`);
        const plan = await this.planner.plan(opts.prompt, opts.organizationId);
        // 4. Persist run + all tasks atomically (single transaction).
        const { run: workflowRun, tasks } = await this.persistPlan(workflow.id, opts, plan);
        await this.audit.log({
            organizationId: opts.organizationId,
            actorId: opts.userId,
            actorLabel: 'CEO_COMMAND',
            action: 'WORKFLOW_PLANNED',
            entity: 'WorkflowRun',
            entityId: workflowRun.id,
            meta: {
                planSource: plan.source, planVersion: workflowRun.planVersion,
                taskCount: plan.tasks.length, prompt: opts.prompt.slice(0, 300),
            },
        });
        // 5. Kick the scheduler immediately (best-effort); durable path is the tick.
        void this.advanceRun(workflowRun.id).catch((e) => this.logger.warn(`Fast-path advance failed: ${e.message}`));
        return {
            workflowRun: { ...workflowRun, tasks },
            plan,
            isDuplicate: false,
            execution: 'SCHEDULED',
        };
    }
    async persistPlan(workflowId, opts, plan) {
        const registered = await this.toolRegistry.listTools();
        const toolByKey = new Map(registered.map((t) => [t.key, t]));
        return this.prisma.$transaction(async (tx) => {
            const run = await tx.workflowRun.create({
                data: {
                    organizationId: opts.organizationId,
                    workflowId,
                    trigger: 'CEO_CHAT_COMMAND',
                    input: {
                        prompt: opts.prompt,
                        planSummary: plan.goal,
                        requestedById: opts.userId,
                        correctionRounds: 0,
                    },
                    status: 'RUNNING',
                    idempotencyKey: opts.idempotencyKey ?? null,
                    planVersion: 1,
                    planSnapshot: plan,
                    plannerSource: plan.source,
                    steps: [{ step: 'PLAN_ACCEPTED', status: 'SUCCEEDED', detail: `Plan source=${plan.source}, ${plan.tasks.length} tasks`, at: new Date().toISOString() }],
                },
                include: { tasks: true },
            });
            const created = [];
            for (const task of plan.tasks) {
                const tool = toolByKey.get(task.toolKey);
                // Permissions are ALWAYS the tool's declared set — the plan cannot widen them.
                const grantedPermissions = tool ? tool.requiredPermissions : [];
                const t = await tx.workflowTask.create({
                    data: {
                        organizationId: opts.organizationId,
                        workflowRunId: run.id,
                        taskKey: task.taskKey,
                        title: task.title,
                        agentKey: task.agentKey,
                        toolKey: task.toolKey,
                        status: 'PENDING',
                        dependsOn: task.dependsOn,
                        input: task.input ?? {},
                        maxRetries: 2,
                        riskCategory: GATED_RISKS.has(task.riskCategory) ? task.riskCategory : (tool?.riskCategory === 'EXTERNAL_ACTION' ? 'EXTERNAL_ACTION' : task.riskCategory),
                        toolPermissions: grantedPermissions,
                        completionCriteria: task.completionCriteria,
                        reviewCriteria: task.reviewCriteria,
                    },
                });
                created.push(t);
            }
            return { run, tasks: created };
        });
    }
    /**
     * Advances a persisted run: claims ready tasks under row locks and executes
     * them within the concurrency budget. Safe to call from multiple processes —
     * transaction-level locking guarantees exactly-one claimer.
     */
    async advanceRun(workflowRunId) {
        const run = await this.prisma.workflowRun.findUnique({
            where: { id: workflowRunId },
            include: { tasks: true },
        });
        if (!run || run.status !== 'RUNNING')
            return;
        let progress = true;
        while (progress) {
            progress = false;
            const fresh = await this.prisma.workflowRun.findUnique({ where: { id: workflowRunId }, include: { tasks: true } });
            if (!fresh || fresh.status !== 'RUNNING')
                return; // cancelled/paused mid-loop
            const tasks = fresh.tasks;
            // Provider-quota parked tasks (WAITING_FOR_PROVIDER) become eligible again only
            // once their credible retry window has elapsed — never sooner, so quota is not
            // re-consumed by tight polling.
            const dueProvider = tasks.filter((t) => t.status === 'WAITING_FOR_PROVIDER' && (!t.nextAttemptAt || t.nextAttemptAt <= new Date()));
            for (const t of dueProvider) {
                await this.prisma.workflowTask.update({
                    where: { id: t.id },
                    data: { status: 'PENDING', nextAttemptAt: new Date(), leaseOwner: null, leaseExpiresAt: null },
                });
                await this.appendEvent(fresh.id, t.taskKey, 'PENDING', 'provider-retry-window-elapsed');
                progress = true;
            }
            if (dueProvider.length > 0)
                continue;
            const pending = tasks.filter((t) => t.status === 'PENDING' && (!t.nextAttemptAt || t.nextAttemptAt <= new Date()));
            const runningCount = tasks.filter((t) => t.status === 'RUNNING').length;
            // A BLOCKED or NEEDS_HUMAN_ACTION prerequisite is resolved-for-dependents:
            // non-media work may continue around it, exactly as with BLOCKED.
            const succeededOrBlocked = new Set(tasks.filter((t) => t.status === 'SUCCEEDED' || t.status === 'BLOCKED' || t.status === 'NEEDS_HUMAN_ACTION').map((t) => t.taskKey));
            const failedKeys = new Set(tasks.filter((t) => t.status === 'FAILED' || t.status === 'CANCELLED').map((t) => t.taskKey));
            // A NEEDS_HUMAN_REVIEW prerequisite is terminal: dependents must not strand forever.
            const reviewKeys = new Set(tasks.filter((t) => t.status === 'NEEDS_HUMAN_REVIEW').map((t) => t.taskKey));
            const ready = pending.filter((t) => t.dependsOn.every((d) => succeededOrBlocked.has(d)));
            // Partial-failure handling: dependents of failed tasks can never run.
            const starved = pending.filter((t) => t.dependsOn.some((d) => failedKeys.has(d)));
            for (const s of starved) {
                await this.prisma.workflowTask.update({
                    where: { id: s.id },
                    data: { status: 'CANCELLED', error: `Prerequisite failed: ${s.dependsOn.filter((d) => failedKeys.has(d)).join(', ')}` },
                });
                await this.appendEvent(fresh.id, s.taskKey, 'CANCELLED', 'dependency-failure');
                progress = true;
            }
            if (starved.length > 0)
                continue;
            // Dependents blocked only by a NEEDS_HUMAN_REVIEW prerequisite: cancel honestly
            // so the run finalizes and the review package surfaces the root cause.
            const reviewStarved = pending.filter((t) => !t.dependsOn.some((d) => failedKeys.has(d)) && t.dependsOn.some((d) => reviewKeys.has(d)));
            for (const s of reviewStarved) {
                await this.prisma.workflowTask.update({
                    where: { id: s.id },
                    data: { status: 'CANCELLED', error: `Prerequisite awaiting human review: ${s.dependsOn.filter((d) => reviewKeys.has(d)).join(', ')}` },
                });
                await this.appendEvent(fresh.id, s.taskKey, 'CANCELLED', 'dependency-needs-human-review');
                progress = true;
            }
            if (reviewStarved.length > 0)
                continue;
            if (ready.length === 0 && runningCount === 0) {
                if (tasks.some((t) => t.status === 'WAITING_FOR_PROVIDER'))
                    return; // stay RUNNING until the provider window elapses
                const stillPending = tasks.filter((t) => t.status === 'PENDING' && t.dependsOn.every((d) => succeededOrBlocked.has(d)));
                const awaitingRetry = tasks.filter((t) => t.status === 'PENDING' && t.nextAttemptAt && t.nextAttemptAt > new Date());
                if (awaitingRetry.length > 0)
                    return; // back off; next tick resumes
                if (stillPending.length > 0)
                    return; // gated externally; scheduler keeps RUNNING
                await this.tryCorrectionOrFinalize(fresh);
                return;
            }
            const budget = Math.max(0, this.maxConcurrentTasks - runningCount);
            for (const readyTask of ready.slice(0, budget || ready.length)) {
                const claimed = await this.claimTask(readyTask.id);
                if (!claimed)
                    continue;
                await this.executeClaimedTask(claimed, fresh);
                progress = true;
            }
        }
    }
    /**
     * Transactional claim with SELECT … FOR UPDATE SKIP LOCKED: exactly one
     * process can transition PENDING → RUNNING for a given task.
     */
    async claimTask(taskId) {
        return this.prisma.$transaction(async (tx) => {
            const locked = await tx.$queryRaw `
        SELECT * FROM "WorkflowTask" WHERE id = ${taskId} AND status = 'PENDING'
        FOR UPDATE SKIP LOCKED
      `;
            const current = locked[0];
            if (!current)
                return null;
            if (current.nextAttemptAt && current.nextAttemptAt > new Date())
                return null;
            return tx.workflowTask.update({
                where: { id: taskId },
                data: {
                    status: 'RUNNING',
                    leaseOwner: this.workerId,
                    leaseExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
                    startedAt: new Date(),
                },
            });
        }).catch(() => null);
    }
    /** Executes an already-claimed task with timeout, risk gating, and permission grants. */
    async executeClaimedTask(task, run) {
        const startTime = Date.now();
        try {
            // ── Risk gate: external / financial actions never auto-execute ──
            if (GATED_RISKS.has(task.riskCategory)) {
                const approval = await this.createTaskApproval(run, task);
                await this.prisma.workflowTask.update({
                    where: { id: task.id },
                    data: {
                        status: 'AWAITING_APPROVAL',
                        leaseOwner: null,
                        leaseExpiresAt: null,
                        error: `Gated behind approval ${approval.id} (risk: ${task.riskCategory})`,
                    },
                });
                await this.appendEvent(run.id, task.taskKey, 'AWAITING_APPROVAL', task.riskCategory);
                return;
            }
            // ── Build context: real dependency outputs keyed by taskKey ──
            const allTasks = await this.prisma.workflowTask.findMany({ where: { workflowRunId: run.id } });
            const prerequisiteOutputs = {};
            for (const depKey of task.dependsOn) {
                const depTask = allTasks.find((t) => t.taskKey === depKey);
                if (depTask?.output) {
                    prerequisiteOutputs[depKey] = depTask.output;
                    // Semantic aliases so tools can read stable role names.
                    const alias = this.dependencyAlias(depKey);
                    if (alias)
                        prerequisiteOutputs[alias] = depTask.output;
                }
            }
            const artifacts = await this.prisma.artifact.findMany({ where: { workflowRunId: run.id } });
            const context = {
                organizationId: run.organizationId,
                userId: typeof run.input?.requestedById === 'string' ? run.input.requestedById : undefined,
                workflowRunId: run.id,
                taskId: task.id,
                agentKey: task.agentKey,
                // Persisted per-task grant (== tool declaration; NOT '*').
                permissions: task.toolPermissions,
                approvalGranted: false,
                prerequisiteOutputs,
                prerequisiteArtifacts: artifacts.map((art) => ({
                    id: art.id, title: art.title, filename: art.filename,
                    storagePath: art.storagePath, sha256: art.sha256 ?? undefined, content: art.content ?? undefined,
                })),
            };
            if (!task.toolKey)
                throw new Error(`Task '${task.taskKey}' does not specify a toolKey`);
            // ── Execute with bounded timeout ──
            const result = await awaitWithTimeout(this.toolRegistry.execute(task.toolKey, task.input || {}, context), task.timeoutMs, `TOOL_TIMEOUT: ${task.toolKey} exceeded ${task.timeoutMs}ms`);
            const latencyMs = Date.now() - startTime;
            // ── Persist real artifacts (versioned; invalidate stale approvals) ──
            const savedArtifacts = [];
            for (const art of result.artifacts ?? []) {
                // Binary artifacts (images) arrive base64-encoded by the tool adapter;
                // the artifact service stores the REAL decoded bytes and hashes them.
                const content = art.encoding === 'base64' ? Buffer.from(art.content, 'base64') : art.content;
                const saved = await this.artifactService.saveArtifact({
                    organizationId: run.organizationId,
                    workflowRunId: run.id,
                    taskId: task.id,
                    title: art.title,
                    filename: art.filename,
                    mimeType: art.mimeType,
                    content,
                    metadata: art.metadata,
                });
                savedArtifacts.push({ id: saved.id, title: saved.title, filename: saved.filename, sha256: saved.sha256 || '' });
            }
            if (savedArtifacts.length > 0) {
                await this.invalidateStaleApprovals(run.id);
            }
            const finalStatus = result.status === 'BLOCKED' ? 'BLOCKED'
                : result.status === 'NEEDS_HUMAN_ACTION' ? 'NEEDS_HUMAN_ACTION'
                    : result.status === 'NEEDS_HUMAN_REVIEW' ? 'NEEDS_HUMAN_REVIEW'
                        : result.success ? 'SUCCEEDED'
                            : 'FAILED';
            // Returned FAILED with an error is retryable like a thrown exception, but the
            // RETRY POLICY is provider-aware: quota exhaustion parks the task in
            // WAITING_FOR_PROVIDER until a credible retry window elapses (never tight
            // polling), non-retryable classes (auth / invalid-model / misconfig) fail now,
            // and only genuine transient faults use the short exponential backoff.
            if (finalStatus === 'FAILED' && result.error) {
                const info = (0, provider_error_1.classifyProviderError)(result.error);
                const decision = this.providerRetryDecision(task, info.kind, info.retryAfterMs);
                await this.prisma.workflowTask.update({
                    where: { id: task.id },
                    data: {
                        status: decision.status,
                        retryCount: decision.retryCount,
                        nextAttemptAt: decision.nextAttemptAt,
                        output: (result.data ?? {}),
                        artifacts: savedArtifacts,
                        error: sanitizeMessage(result.error),
                        latencyMs,
                        usage: result.usage ?? {},
                        finishedAt: decision.status === 'FAILED' ? new Date() : null,
                        leaseOwner: null,
                        leaseExpiresAt: null,
                    },
                });
                await this.appendEvent(run.id, task.taskKey, decision.status, `${info.kind}${decision.waitMs ? ` (retry ${Math.round(decision.waitMs / 1000)}s)` : ''}`.slice(0, 200));
                this.logger.warn(`Task [${task.taskKey}] provider ${info.kind} → ${decision.status} (attempt ${decision.retryCount}/${task.maxRetries})`);
                return;
            }
            // ── Deliverable validation vs. plan completion criteria (Phase 5 review pipeline) ──
            // Runs only for SUCCEEDED tasks that produced NO DB artifacts of their own:
            // missing/invalid-format deliverables and brand omissions are flagged honestly,
            // never silently passed.
            let validatedStatus = finalStatus;
            let validationWarnings = [];
            if (finalStatus === 'SUCCEEDED' && savedArtifacts.length === 0) {
                validationWarnings = await this.validateTaskDeliverables(task, run, result);
                if (validationWarnings.length > 0)
                    validatedStatus = 'NEEDS_HUMAN_REVIEW';
            }
            await this.prisma.workflowTask.update({
                where: { id: task.id },
                data: {
                    status: validatedStatus,
                    output: {
                        ...(result.data ?? {}),
                        ...(validationWarnings.length > 0 ? { warnings: validationWarnings, validationSummary: result.summary } : {}),
                    },
                    artifacts: savedArtifacts,
                    error: result.error ?? null,
                    latencyMs,
                    usage: result.usage ?? {},
                    finishedAt: new Date(),
                    leaseOwner: null,
                    leaseExpiresAt: null,
                },
            });
            await this.appendEvent(run.id, task.taskKey, validatedStatus, result.summary.slice(0, 300));
            this.logger.log(`Task [${task.taskKey}] → ${validatedStatus} (${latencyMs}ms)`);
        }
        catch (err) {
            const latencyMs = Date.now() - startTime;
            const info = (0, provider_error_1.classifyProviderError)(err.message);
            const decision = this.providerRetryDecision(task, info.kind, info.retryAfterMs);
            this.logger.error(`Task [${task.taskKey}] error: ${err.message} (attempt ${decision.retryCount}/${task.maxRetries} → ${decision.status})`);
            await this.prisma.workflowTask.update({
                where: { id: task.id },
                data: {
                    status: decision.status,
                    retryCount: decision.retryCount,
                    nextAttemptAt: decision.nextAttemptAt,
                    error: sanitizeMessage(err.message),
                    latencyMs,
                    finishedAt: decision.status === 'FAILED' ? new Date() : null,
                    leaseOwner: null,
                    leaseExpiresAt: null,
                },
            });
            await this.appendEvent(run.id, task.taskKey, decision.status, `${info.kind}: ${sanitizeMessage(err.message).slice(0, 160)}`);
        }
    }
    /**
     * Provider-aware retry scheduling. Quota exhaustion parks the task until a
     * credible window elapses (bounded by the task's retry budget so it can never
     * poll indefinitely); non-retryable faults (auth / invalid-model / misconfig)
     * fail immediately; genuine transients use short exponential backoff.
     */
    providerRetryDecision(task, kind, retryAfterMs) {
        const retryCount = task.retryCount + 1;
        const withinBudget = retryCount <= task.maxRetries;
        if (kind === 'QUOTA') {
            if (!withinBudget)
                return { status: 'FAILED', retryCount, nextAttemptAt: null };
            const waitMs = Math.min(retryAfterMs ?? PROVIDER_RETRY_DEFAULT_MS, PROVIDER_RETRY_MAX_MS);
            return { status: 'WAITING_FOR_PROVIDER', retryCount, nextAttemptAt: new Date(Date.now() + waitMs), waitMs };
        }
        if ((0, provider_error_1.isNonRetryableProviderKind)(kind) || !withinBudget) {
            return { status: 'FAILED', retryCount, nextAttemptAt: null };
        }
        const backoffMs = 10_000 * Math.pow(3, retryCount - 1);
        return { status: 'PENDING', retryCount, nextAttemptAt: new Date(Date.now() + backoffMs), waitMs: backoffMs };
    }
    /**
     * Post-execution completeness validation for tasks that produce NO file artifacts
     * (e.g. DB-sync tools). Returns human-readable findings; empty array = passes.
     * AI validation is advisory — findings route to NEEDS_HUMAN_REVIEW, never a guarantee.
     */
    async validateTaskDeliverables(task, run, result) {
        const findings = [];
        const data = (result.data ?? {});
        const criteria = String(task.completionCriteria ?? '').toLowerCase();
        // Completeness: criteria that imply persisted records must actually report them.
        if (/content item|persist|database|in_review/.test(criteria)) {
            const ids = Array.isArray(data.contentItemIds) ? data.contentItemIds.filter((v) => typeof v === 'string') : [];
            const count = typeof data.count === 'number' ? data.count : ids.length;
            if (count === 0)
                findings.push('Validation: task reported success but persisted zero deliverables — verify manually.');
        }
        // Brand-rule presence: content deliverables should mention the campaign brand.
        const brand = String(run.planSnapshot?.targetBrand ?? '').trim();
        if (brand) {
            const serialized = JSON.stringify(data).toLowerCase();
            if (!serialized.includes(brand.toLowerCase())) {
                findings.push(`Validation: configured brand '${brand}' not referenced in structured output — check brand-rule compliance.`);
            }
        }
        return findings;
    }
    /**
     * Bounded QA correction: if the quality review failed/flagged deliverables and
     * no correction round has run yet, reset the flagged deliverables + QA task for
     * exactly one automated correction pass. Otherwise finalize (NEEDS_HUMAN_REVIEW).
     */
    async tryCorrectionOrFinalize(run) {
        const tasks = run.tasks;
        const qaTask = tasks.find((t) => t.taskKey === 'quality_review');
        const input = (run.input ?? {});
        const correctionRounds = typeof input.correctionRounds === 'number' ? input.correctionRounds : 0;
        const qaFailed = qaTask && (qaTask.status === 'FAILED' || qaTask.status === 'NEEDS_HUMAN_REVIEW');
        const qaScoreLow = qaTask?.status === 'SUCCEEDED' && typeof qaTask.output?.overallScore === 'number' && qaTask.output.overallScore < 80;
        if ((qaFailed || qaScoreLow) && correctionRounds < MAX_CORRECTION_ROUNDS) {
            const deliverableKeys = tasks
                .filter((t) => (t.status === 'SUCCEEDED' || t.status === 'FAILED' || t.status === 'NEEDS_HUMAN_REVIEW') && t.taskKey !== 'quality_review' && t.toolKey !== 'marketing_content_sync' && t.toolKey !== 'image_generator')
                .map((t) => t.taskKey);
            if (deliverableKeys.length > 0) {
                await this.prisma.$transaction([
                    this.prisma.workflowTask.updateMany({
                        where: { workflowRunId: run.id, taskKey: { in: [...deliverableKeys, 'quality_review'] } },
                        data: { status: 'PENDING', retryCount: 0, nextAttemptAt: null, leaseOwner: null, leaseExpiresAt: null },
                    }),
                    this.prisma.workflowRun.update({
                        where: { id: run.id },
                        data: { input: { ...input, correctionRounds: correctionRounds + 1 } },
                    }),
                ]);
                await this.appendEvent(run.id, 'CORRECTION_ROUND', 'RUNNING', `Re-queued ${deliverableKeys.length} deliverable tasks + QA after failed review`);
                return; // scheduler picks the run up again
            }
        }
        await this.finalizeRun(run.id, run.organizationId);
    }
    /**
     * Finalizes the run: real counters only, and a CEO approval package bound to
     * planVersion + artifact sha256 versions. No fabricated scores or counts.
     */
    async finalizeRun(workflowRunId, organizationId) {
        const run = await this.prisma.workflowRun.findUnique({
            where: { id: workflowRunId },
            include: { tasks: true, artifacts: true },
        });
        if (!run || run.status !== 'RUNNING')
            return;
        const tasks = run.tasks;
        const failedTasks = tasks.filter((t) => t.status === 'FAILED' || t.status === 'CANCELLED');
        const blockedTasks = tasks.filter((t) => t.status === 'BLOCKED');
        const needsReviewTasks = tasks.filter((t) => t.status === 'NEEDS_HUMAN_REVIEW');
        const needsHumanActionTasks = tasks.filter((t) => t.status === 'NEEDS_HUMAN_ACTION');
        const awaiting = tasks.filter((t) => t.status === 'AWAITING_APPROVAL');
        const succeededTasks = tasks.filter((t) => t.status === 'SUCCEEDED');
        // QA score is REAL or null — never a hardcoded placeholder.
        const qaTask = tasks.find((t) => t.taskKey === 'quality_review');
        const qaData = qaTask?.status === 'SUCCEEDED' ? qaTask.output : null;
        const qaScore = typeof qaData?.overallScore === 'number' ? qaData.overallScore : null;
        const hasFailed = failedTasks.length > 0;
        const finalRunStatus = hasFailed ? 'FAILED' : 'SUCCEEDED';
        // Aggregate ACTUAL recorded provider usage/cost from completed tasks.
        let actualTokens = 0;
        let actualCostUsdCents = 0;
        let costMeasured = false;
        for (const t of tasks) {
            const u = t.usage ?? {};
            if (typeof u.totalTokens === 'number') {
                actualTokens += u.totalTokens;
                costMeasured = true;
            }
            if (typeof u.costUsdCents === 'number') {
                actualCostUsdCents += u.costUsdCents;
                costMeasured = true;
            }
        }
        const plan = (run.planSnapshot ?? {});
        const approvalTitle = plan.goal
            ? `CEO Approval: ${String(plan.goal).slice(0, 160)}`
            : `CEO Approval: workflow run ${workflowRunId}`;
        await this.prisma.workflowRun.update({
            where: { id: workflowRunId },
            data: {
                status: finalRunStatus,
                finishedAt: new Date(),
                error: hasFailed ? `Tasks failed/cancelled: ${failedTasks.map((t) => t.taskKey).join(', ')}` : null,
                steps: appendStep(run.steps, { step: 'RUN_FINALIZED', status: finalRunStatus, detail: `${succeededTasks.length} succeeded, ${blockedTasks.length} blocked, ${needsHumanActionTasks.length} need human action, ${needsReviewTasks.length} need review, ${failedTasks.length} failed`, at: new Date().toISOString() }),
            },
        });
        if (finalRunStatus === 'SUCCEEDED') {
            const payload = {
                workflowRunId,
                planVersion: run.planVersion,
                goal: plan.goal ?? null,
                targetBrand: plan.targetBrand ?? null,
                targetRegion: plan.targetRegion ?? null,
                planSource: run.plannerSource,
                deliverablesSummary: {
                    totalArtifacts: run.artifacts.length,
                    artifactsList: run.artifacts.map((a) => ({
                        id: a.id, title: a.title, filename: a.filename, sha256: a.sha256, version: a.version, mimeType: a.mimeType,
                    })),
                    tasksSucceeded: succeededTasks.length,
                    tasksTotal: tasks.length,
                    qaAuditScore: qaScore,
                    qaAssessment: qaData?.overallAssessment ?? (qaScore === null ? 'Automated QA did not produce a numeric score — human review required.' : null),
                    needsHumanReviewItems: needsReviewTasks.map((t) => ({ taskKey: t.taskKey, title: t.title, reason: t.error ?? 'automated validation insufficient' })),
                    // Deliverables a human must produce because no compliant provider API is
                    // available (e.g. image free-tier limit 0, Google Flow has no API). Listed
                    // honestly so the package is never mistaken for fully automated output.
                    needsHumanActionItems: needsHumanActionTasks.map((t) => ({
                        taskKey: t.taskKey,
                        title: t.title,
                        reason: sanitizeMessage(t.error ?? 'No compliant provider path; human handoff required'),
                        handoff: t.output?.humanAction ?? null,
                    })),
                    missingDeliverables: needsHumanActionTasks.map((t) => t.title),
                    blockedItems: blockedTasks.map((b) => ({
                        taskKey: b.taskKey, title: b.title, reason: sanitizeMessage(b.error ?? 'Provider not configured'),
                    })),
                },
                costSummary: costMeasured
                    ? { actualTokens, actualCostUsdCents, note: 'Sum of ACTUAL provider-reported usage on completed tasks.' }
                    : { note: 'Provider did not report usage for any task; no cost figure is shown rather than an estimate.' },
                plannedExternalActions: plan.externalActions ?? [],
                assumptions: plan.assumptions ?? [],
                plannerNotes: plan.plannerNotes ?? [],
                reviewNotes: 'Approving authorizes the staged internal content to move to APPROVED. External publication/ad-spend channels remain DISCONNECTED; nothing is sent externally by this approval.',
                requestedByUserId: run.input?.requestedById ?? null,
            };
            const existingApproval = await this.prisma.approval.findFirst({
                where: { organizationId, type: 'WORKFLOW_STEP', workflowRunId, status: 'PENDING' },
            });
            if (!existingApproval) {
                const approval = await this.prisma.approval.create({
                    data: {
                        organizationId,
                        type: 'WORKFLOW_STEP',
                        title: approvalTitle,
                        payload: payload,
                        status: 'PENDING',
                        workflowRunId,
                        requestedBy: run.input?.requestedById ?? 'workflow-engine',
                    },
                });
                // Notify CEO-role users that an approval package is ready.
                const ceos = await this.prisma.user.findMany({
                    where: { organizationId, role: 'FOUNDER_CEO', isActive: true },
                    select: { id: true },
                });
                for (const ceo of ceos) {
                    await this.prisma.notification.create({
                        data: {
                            organizationId,
                            userId: ceo.id,
                            title: 'Approval package ready: autonomous workflow',
                            body: approvalTitle,
                            link: `#/automations/run/${workflowRunId}`,
                        },
                    });
                }
                this.logger.log(`Created pending CEO Approval record for run ${workflowRunId}`);
            }
        }
        // Re-arm any AWAITING_APPROVAL tasks whose approval has since been granted.
        for (const t of awaiting) {
            const approval = await this.prisma.approval.findFirst({
                where: { organizationId, workflowRunId, status: 'APPROVED', payload: { path: ['taskId'], equals: t.id } },
            });
            if (approval) {
                await this.prisma.workflowTask.update({
                    where: { id: t.id },
                    data: { status: 'PENDING', nextAttemptAt: new Date(), error: null },
                });
            }
        }
    }
    /** Approval record that binds the exact task + plan version it gates. */
    async createTaskApproval(run, task) {
        const existing = await this.prisma.approval.findFirst({
            where: { organizationId: run.organizationId, workflowRunId: run.id, status: 'PENDING', type: 'WORKFLOW_STEP', payload: { path: ['taskId'], equals: task.id } },
        });
        if (existing)
            return existing;
        const approval = await this.prisma.approval.create({
            data: {
                organizationId: run.organizationId,
                type: 'WORKFLOW_STEP',
                title: `Approval required — gated task "${task.title}" (${task.riskCategory})`,
                payload: {
                    workflowRunId: run.id,
                    taskId: task.id,
                    taskKey: task.taskKey,
                    toolKey: task.toolKey,
                    riskCategory: task.riskCategory,
                    planVersion: run.planVersion,
                    proposedAction: task.input ?? {},
                    note: 'External/irreversible action remains BLOCKED until this approval is granted.',
                },
                status: 'PENDING',
                workflowRunId: run.id,
                requestedBy: 'workflow-engine',
            },
        });
        return approval;
    }
    /**
     * Recovers stale tasks whose lease expired (worker crash / restart).
     * Respects retry budget; exhausted tasks fail instead of looping forever.
     */
    async recoverStaleTasks(organizationId) {
        const whereClause = {
            status: 'RUNNING',
            leaseExpiresAt: { lt: new Date() },
        };
        if (organizationId)
            whereClause.organizationId = organizationId;
        const staleTasks = await this.prisma.workflowTask.findMany({ where: whereClause });
        for (const stale of staleTasks) {
            const retryCount = stale.retryCount + 1;
            const willRetry = retryCount <= stale.maxRetries;
            this.logger.warn(`Recovering stale task ${stale.id} (lease expired ${stale.leaseExpiresAt}) → ${willRetry ? 'PENDING' : 'FAILED'}`);
            await this.prisma.workflowTask.update({
                where: { id: stale.id },
                data: {
                    status: willRetry ? 'PENDING' : 'FAILED',
                    retryCount,
                    nextAttemptAt: willRetry ? new Date() : null,
                    error: willRetry ? 'Recovered after worker lease expiry' : 'ABANDONED: lease expired and retry budget exhausted',
                    leaseOwner: null,
                    leaseExpiresAt: null,
                },
            });
        }
        return { recoveredCount: staleTasks.length };
    }
    /** Cancels a run: PENDING/awaiting tasks stop; RUNNING tasks finish then observe cancel. */
    async cancelRun(organizationId, runId, reason = 'Cancelled by CEO') {
        const run = await this.prisma.workflowRun.findFirst({ where: { id: runId, organizationId } });
        if (!run)
            throw new common_1.NotFoundException('Workflow run not found');
        if (run.status === 'SUCCEEDED' || run.status === 'CANCELLED') {
            throw new common_1.ConflictException({ code: 'RUN_NOT_CANCELLABLE', message: `Run already ${run.status}` });
        }
        await this.prisma.workflowTask.updateMany({
            where: { workflowRunId: runId, status: { in: ['PENDING', 'AWAITING_APPROVAL'] } },
            data: { status: 'CANCELLED', error: reason, leaseOwner: null, leaseExpiresAt: null },
        });
        return this.prisma.workflowRun.update({
            where: { id: runId },
            data: {
                status: 'CANCELLED',
                error: reason,
                finishedAt: new Date(),
                steps: appendStep(run.steps, { step: 'RUN_CANCELLED', status: 'CANCELLED', detail: reason, at: new Date().toISOString() }),
            },
        });
    }
    /** Safe pause: scheduler stops advancing; already-RUNNING tasks complete. */
    async pauseRun(organizationId, runId, reason) {
        const run = await this.prisma.workflowRun.findFirst({ where: { id: runId, organizationId } });
        if (!run)
            throw new common_1.NotFoundException('Workflow run not found');
        if (run.status !== 'RUNNING')
            throw new common_1.ConflictException({ code: 'RUN_NOT_PAUSABLE', message: `Cannot pause a ${run.status} run` });
        return this.prisma.workflowRun.update({
            where: { id: runId },
            data: { status: 'PAUSED', pausedAt: new Date(), pauseReason: reason ?? 'Paused', steps: appendStep(run.steps, { step: 'RUN_PAUSED', status: 'RUNNING', detail: reason ?? 'Paused', at: new Date().toISOString() }) },
        });
    }
    /** Resume: back to RUNNING; scheduler re-claims pending/ready work. */
    async resumeRun(organizationId, runId) {
        const run = await this.prisma.workflowRun.findFirst({ where: { id: runId, organizationId } });
        if (!run)
            throw new common_1.NotFoundException('Workflow run not found');
        if (run.status !== 'PAUSED')
            throw new common_1.ConflictException({ code: 'RUN_NOT_RESUMABLE', message: `Only PAUSED runs can resume (current: ${run.status})` });
        return this.prisma.workflowRun.update({
            where: { id: runId },
            data: { status: 'RUNNING', pausedAt: null, pauseReason: null, steps: appendStep(run.steps, { step: 'RUN_RESUMED', status: 'RUNNING', detail: 'Resumed', at: new Date().toISOString() }) },
        });
    }
    /** Run detail with tasks + artifacts for progress UIs. */
    async getRunDetail(organizationId, runId) {
        const run = await this.prisma.workflowRun.findUnique({
            where: { id: runId },
            include: {
                tasks: { orderBy: { createdAt: 'asc' } },
                artifacts: { orderBy: { createdAt: 'asc' } },
                approvals: { orderBy: { createdAt: 'desc' }, select: { id: true, type: true, title: true, status: true, payload: true, decisionNote: true, decidedAt: true, invalidatedAt: true, createdAt: true } },
            },
        });
        if (!run || run.organizationId !== organizationId)
            throw new common_1.NotFoundException('Workflow run not found');
        return run;
    }
    /**
     * Invalidates PENDING/APPROVED package approvals when artifact contents changed
     * after they were created (approval must reflect exactly what was reviewed).
     */
    async invalidateStaleApprovals(workflowRunId) {
        const approvals = await this.prisma.approval.findMany({
            where: { workflowRunId, type: 'WORKFLOW_STEP', status: { in: ['PENDING', 'APPROVED'] }, invalidatedAt: null },
        });
        for (const ap of approvals) {
            const payload = (ap.payload ?? {});
            const bound = payload?.deliverablesSummary?.artifactsList ?? [];
            if (!Array.isArray(bound) || bound.length === 0)
                continue;
            const current = await this.prisma.artifact.findMany({
                where: { id: { in: bound.map((b) => b.id) }, workflowRunId },
                select: { id: true, sha256: true, version: true },
            });
            const drifted = bound.some((b) => {
                const c = current.find((x) => x.id === b.id);
                return !c || (b.sha256 && c.sha256 !== b.sha256) || (typeof b.version === 'number' && c.version !== b.version);
            });
            if (drifted) {
                await this.prisma.approval.update({ where: { id: ap.id }, data: { invalidatedAt: new Date() } });
                await this.audit.log({
                    organizationId: ap.organizationId, actorLabel: 'workflow-engine',
                    action: 'APPROVAL_INVALIDATED_CONTENT_CHANGED', entity: 'Approval', entityId: ap.id,
                    meta: { workflowRunId },
                });
            }
        }
    }
    async appendEvent(workflowRunId, step, status, detail) {
        const run = await this.prisma.workflowRun.findUnique({ where: { id: workflowRunId }, select: { steps: true } });
        if (!run)
            return;
        await this.prisma.workflowRun.update({
            where: { id: workflowRunId },
            data: { steps: appendStep(run.steps, { step, status, detail, at: new Date().toISOString() }) },
        });
    }
    dependencyAlias(taskKey) {
        const map = {
            market_research: 'research',
            campaign_strategy: 'strategy',
            copywriting: 'copywriting',
            creative_specs: 'creative',
        };
        return map[taskKey] ?? null;
    }
    async ensureAutonomousWorkflow(organizationId) {
        let wf = await this.prisma.workflow.findFirst({
            where: { organizationId, key: 'AUTONOMOUS_CAMPAIGN_ENGINE' },
        });
        if (!wf) {
            wf = await this.prisma.workflow.create({
                data: {
                    organizationId,
                    key: 'AUTONOMOUS_CAMPAIGN_ENGINE',
                    name: 'Autonomous Campaign Engine',
                    nameAr: 'محرك الحملات التسويقية الذاتي',
                    description: 'Autonomous multi-agent marketing campaign generation, strategy, bilingual copywriting, QA review, and CEO approval gating.',
                    enabled: true,
                },
            });
        }
        return wf;
    }
};
exports.WorkflowEngineService = WorkflowEngineService;
exports.WorkflowEngineService = WorkflowEngineService = WorkflowEngineService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        workflow_planner_service_1.WorkflowPlannerService,
        tool_registry_service_1.ToolRegistryService,
        artifact_service_1.ArtifactService,
        audit_service_1.AuditService])
], WorkflowEngineService);
/** Appends an event to the JSON steps array, bounded to the most recent 200. */
function appendStep(steps, event) {
    const arr = Array.isArray(steps) ? steps : [];
    return [...arr, event].slice(-200);
}
function awaitWithTimeout(promise, timeoutMs, message) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
/** Redacts secret-looking fragments from persisted error strings. */
function sanitizeMessage(msg) {
    return String(msg ?? '')
        .replace(/AIza[0-9A-Za-z_\-]{20,}/g, '[REDACTED_KEY]')
        .replace(/sk-[A-Za-z0-9_\-]{10,}/g, '[REDACTED_KEY]')
        .replace(/key=[A-Za-z0-9_\-]+/gi, 'key=[REDACTED]')
        .slice(0, 1000);
}
