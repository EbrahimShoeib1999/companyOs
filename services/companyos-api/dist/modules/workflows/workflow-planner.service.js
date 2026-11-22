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
var WorkflowPlannerService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkflowPlannerService = exports.PlannerUnavailableError = exports.WorkflowPlanDto = exports.PlannedTaskDto = exports.PLAN_RISK_CATEGORIES = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const ai_execution_service_1 = require("../ai-team/ai-execution.service");
const prisma_service_1 = require("../../prisma.service");
const tool_registry_service_1 = require("./tools/tool-registry.service");
exports.PLAN_RISK_CATEGORIES = [
    'INTERNAL_SAFE',
    'INTERNAL_BUSINESS_IMPACT',
    'EXTERNAL_ACTION',
    'FINANCIAL_IRREVERSIBLE',
];
/**
 * Schema-validated planner task DTO (class-validator — the validation library
 * already used across this project). Model output is parsed into THIS shape;
 * anything that fails validation rejects the whole plan.
 */
class PlannedTaskDto {
    taskKey;
    title;
    agentKey;
    toolKey;
    dependsOn;
    input;
    riskCategory;
    completionCriteria;
    reviewCriteria;
}
exports.PlannedTaskDto = PlannedTaskDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(60),
    __metadata("design:type", String)
], PlannedTaskDto.prototype, "taskKey", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], PlannedTaskDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(60),
    __metadata("design:type", String)
], PlannedTaskDto.prototype, "agentKey", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(60),
    __metadata("design:type", String)
], PlannedTaskDto.prototype, "toolKey", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.ArrayMaxSize)(20),
    __metadata("design:type", Array)
], PlannedTaskDto.prototype, "dependsOn", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], PlannedTaskDto.prototype, "input", void 0);
__decorate([
    (0, class_validator_1.IsIn)(exports.PLAN_RISK_CATEGORIES),
    __metadata("design:type", Object)
], PlannedTaskDto.prototype, "riskCategory", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], PlannedTaskDto.prototype, "completionCriteria", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], PlannedTaskDto.prototype, "reviewCriteria", void 0);
class WorkflowPlanDto {
    goal;
    deliverables;
    assumptions;
    externalActions;
    approvalRequired;
    tasks;
}
exports.WorkflowPlanDto = WorkflowPlanDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], WorkflowPlanDto.prototype, "goal", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.ArrayMaxSize)(30),
    __metadata("design:type", Array)
], WorkflowPlanDto.prototype, "deliverables", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.ArrayMaxSize)(30),
    __metadata("design:type", Array)
], WorkflowPlanDto.prototype, "assumptions", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    (0, class_validator_1.ArrayMaxSize)(30),
    __metadata("design:type", Array)
], WorkflowPlanDto.prototype, "externalActions", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], WorkflowPlanDto.prototype, "approvalRequired", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => PlannedTaskDto),
    (0, class_validator_1.ArrayNotEmpty)(),
    (0, class_validator_1.ArrayMaxSize)(40),
    __metadata("design:type", Array)
], WorkflowPlanDto.prototype, "tasks", void 0);
/** Thrown when NO safe plan can be produced; surfaced as 400 with an honest code. */
class PlannerUnavailableError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
exports.PlannerUnavailableError = PlannerUnavailableError;
let WorkflowPlannerService = class WorkflowPlannerService {
    static { WorkflowPlannerService_1 = this; }
    ai;
    prisma;
    toolRegistry;
    logger = new common_1.Logger(WorkflowPlannerService_1.name);
    /**
     * Agent keys the planner may assign. All must ALSO exist enabled in the
     * org's Agent registry (verified per plan) — this list only bounds the prompt.
     */
    static ALLOWED_AGENT_KEYS = [
        'market-research', 'marketing-agent', 'sales-outreach', 'qa-agent', 'knowledge-agent', 'proposal-agent',
    ];
    constructor(ai, prisma, toolRegistry) {
        this.ai = ai;
        this.prisma = prisma;
        this.toolRegistry = toolRegistry;
    }
    /**
     * Plans an autonomous execution DAG from a CEO natural-language prompt.
     * Order of guarantees:
     *  1. Gemini output is parsed and validated against strict DTOs + tool/agent whitelists.
     *  2. Invalid or unsafe model output is REJECTED (never silently widened).
     *  3. If Gemini is unavailable, an explicitly-labelled verified fallback template is used.
     */
    async plan(prompt, organizationId) {
        if (!prompt || prompt.trim().length < 10) {
            throw new common_1.BadRequestException({ code: 'PROMPT_TOO_SHORT', message: 'Command prompt is too short to plan safely.' });
        }
        const plannerNotes = [];
        let geminiPlan = null;
        let geminiError = null;
        try {
            geminiPlan = await this.planWithGemini(prompt, organizationId, plannerNotes);
        }
        catch (err) {
            geminiError = err?.message ? String(err.message).slice(0, 300) : 'unknown planner error';
            this.logger.warn(`Gemini planner unavailable/invalid: ${geminiError}`);
        }
        if (geminiPlan) {
            await this.finalValidate(geminiPlan, organizationId);
            return geminiPlan;
        }
        // Honest, explicitly-labelled fallback: pre-verified campaign template.
        plannerNotes.push(`Planner fell back to the verified campaign template because Gemini planning was unavailable or returned invalid output (${geminiError ?? 'n/a'}).`);
        const fallback = this.buildVerifiedCampaignPlan(prompt, plannerNotes, geminiError ?? 'Gemini planner failed');
        await this.finalValidate(fallback, organizationId);
        return fallback;
    }
    async planWithGemini(prompt, organizationId, notes) {
        const registeredTools = await this.toolRegistry.listTools();
        const toolWhitelist = registeredTools.map((t) => t.key);
        const riskWhitelist = registeredTools.map((t) => ({ key: t.key, risk: t.riskCategory, permissions: t.requiredPermissions }));
        const systemPrompt = 'You are the Company OS Principal Autonomous Workflow Architect. ' +
            'Deconstruct the CEO prompt into a structured, dependency-linked task execution plan (DAG). ' +
            `Allowed agent keys: ${JSON.stringify(WorkflowPlannerService_1.ALLOWED_AGENT_KEYS)}. ` +
            `Allowed tool keys (STRICT — anything else invalidates the plan): ${JSON.stringify(toolWhitelist)}. ` +
            `Tool risk metadata: ${JSON.stringify(riskWhitelist)}. ` +
            `Allowed risk categories: ${JSON.stringify(exports.PLAN_RISK_CATEGORIES)}. ` +
            'RULES: ' +
            '1. NEVER generate arbitrary shell, SQL, code-execution, or URL-fetch tasks; only whitelisted tools. ' +
            '2. Dependent tasks must list prerequisite taskKeys in "dependsOn". ' +
            '3. Quality review must depend on all content/creative deliverables. ' +
            '4. Any external publishing, outreach send, or ad spend must be classified EXTERNAL_ACTION or FINANCIAL_IRREVERSIBLE. ' +
            '5. Do NOT invent facts; carry the CEO prompt through verbatim in task inputs where relevant. ' +
            'Return a STRICT JSON object with keys: ' +
            '"goal" (string), "targetBrand" (string), "targetRegion" (string), "durationWeeks" (number), ' +
            '"deliverables" (array of strings), "assumptions" (array of strings), "externalActions" (array of strings), ' +
            '"approvalRequired" (boolean — must be true if any external action exists), ' +
            '"tasks" (array of {taskKey, title, agentKey, toolKey, dependsOn, input, riskCategory, completionCriteria, reviewCriteria}).';
        const mockAgent = {
            id: 'internal-planner',
            organizationId,
            key: 'ceo-planner',
            name: 'Executive Workflow Planner',
            model: ai_execution_service_1.DEFAULT_GEMINI_MODEL,
            providerKey: 'gemini',
            enabled: true,
            requireApproval: false,
            systemPrompt,
        };
        const response = await this.ai['callGeminiProvider'](mockAgent, systemPrompt, JSON.stringify({ prompt }));
        const jsonStr = (0, ai_execution_service_1.extractFirstJsonObject)(response.text);
        if (!jsonStr)
            throw new PlannerUnavailableError('PLANNER_NO_JSON', 'Gemini planner returned no parseable JSON object.');
        const parsed = JSON.parse(jsonStr);
        // ---- DTO validation: rejects unsafe/invalid model output outright ----
        const dto = this.validateDto(parsed);
        // ---- Whitelist + semantic validation against the REAL tool registry ----
        const toolByKey = new Map(registeredTools.map((t) => [t.key, t]));
        for (const task of dto.tasks) {
            const tool = toolByKey.get(task.toolKey);
            if (!tool) {
                throw new PlannerUnavailableError('PLAN_TOOL_NOT_REGISTERED', `Planner referenced unregistered tool '${task.toolKey}' in task '${task.taskKey}'.`);
            }
            if (!WorkflowPlannerService_1.ALLOWED_AGENT_KEYS.includes(task.agentKey)) {
                throw new PlannerUnavailableError('PLAN_AGENT_NOT_ALLOWED', `Planner referenced disallowed agent '${task.agentKey}' in task '${task.taskKey}'.`);
            }
            // The model must not UNDER-declare risk relative to what the tool itself reports.
            if (task.riskCategory !== tool.riskCategory && (tool.riskCategory === 'EXTERNAL_ACTION' || tool.riskCategory === 'FINANCIAL_IRREVERSIBLE')) {
                throw new PlannerUnavailableError('PLAN_RISK_UNDERSTATED', `Task '${task.taskKey}' understates risk for tool '${task.toolKey}' (${tool.riskCategory}).`);
            }
        }
        this.assertAcyclic(dto.tasks);
        const hasExternal = dto.tasks.some((t) => t.riskCategory === 'EXTERNAL_ACTION' || t.riskCategory === 'FINANCIAL_IRREVERSIBLE');
        if (hasExternal && dto.approvalRequired !== true) {
            throw new PlannerUnavailableError('PLAN_MISSING_APPROVAL_FLAG', 'Plan contains external/irreversible actions but approvalRequired is not true.');
        }
        // Real usage only — no fabricated estimates.
        const actualTokens = response.usage?.totalTokens;
        const actualCostUsd = typeof response.usage?.costUsdCents === 'number' ? response.usage.costUsdCents / 100 : undefined;
        if (actualTokens === undefined)
            notes.push('Planner usage tokens were not reported by the provider; cost shown as unmeasured.');
        return {
            goal: dto.goal,
            targetBrand: typeof parsed.targetBrand === 'string' ? parsed.targetBrand.slice(0, 120) : 'Code Zone Plus',
            targetRegion: typeof parsed.targetRegion === 'string' ? parsed.targetRegion.slice(0, 120) : 'Egypt and the Gulf',
            durationWeeks: typeof parsed.durationWeeks === 'number' && parsed.durationWeeks > 0 && parsed.durationWeeks <= 52 ? parsed.durationWeeks : 2,
            deliverables: dto.deliverables,
            assumptions: dto.assumptions,
            externalActions: dto.externalActions,
            approvalRequired: true, // CEO approval is always required for the final external package
            estimatedCost: {
                provider: response.providerKey || 'gemini',
                model: response.model || ai_execution_service_1.DEFAULT_GEMINI_MODEL,
                plannerActualTokens: actualTokens,
                plannerActualCostUsd: actualCostUsd,
                note: 'Cost reflects ACTUAL planner API usage only. Task-level provider costs are recorded per completed task; forward cost estimates are not reliably published by the provider.',
            },
            source: 'GEMINI',
            plannerNotes: notes,
            tasks: dto.tasks,
        };
    }
    /** class-validator DTO validation of raw model JSON. Throws on anything invalid. */
    validateDto(parsed) {
        // Nested items must be REAL PlannedTaskDto instances or class-validator reports
        // them as unknown and skips every per-task rule.
        const tasks = Array.isArray(parsed?.tasks)
            ? parsed.tasks.map((t) => Object.assign(new PlannedTaskDto(), t))
            : parsed?.tasks;
        const instance = Object.assign(new WorkflowPlanDto(), { ...parsed, tasks });
        const { validateSync } = require('class-validator');
        const v = validateSync(instance, { whitelist: false });
        // Walk the FULL error tree recursively — per-task violations sit several levels deep.
        const errors = [];
        const walk = (e) => {
            for (const c of Object.values(e.constraints ?? {}))
                errors.push(c);
            for (const child of e.children ?? [])
                walk(child);
        };
        for (const e of v)
            walk(e);
        if (errors.length > 0) {
            throw new PlannerUnavailableError('PLAN_SCHEMA_INVALID', `Planner output failed schema validation: ${errors.slice(0, 5).join('; ')}`);
        }
        // Prohibit shell/SQL/code payloads anywhere in task inputs.
        const dangerous = /(\b(rm\s+-rf|DROP\s+TABLE|DELETE\s+FROM|exec\s*\(|system\(|eval\(|curl\s+http|wget\s+http)\b)/i;
        for (const task of instance.tasks) {
            const serialized = JSON.stringify(task.input ?? {});
            if (dangerous.test(serialized)) {
                throw new PlannerUnavailableError('PLAN_UNSAFE_INPUT', `Task '${task.taskKey}' contains forbidden command-like content in its input.`);
            }
        }
        return instance;
    }
    /** Org-scope validation: every assigned agent must exist and be enabled in the org registry. */
    async finalValidate(plan, organizationId) {
        const agentKeys = Array.from(new Set(plan.tasks.map((t) => t.agentKey)));
        const agents = await this.prisma.agent.findMany({
            where: { organizationId, key: { in: agentKeys }, enabled: true },
            select: { key: true },
        });
        const enabled = new Set(agents.map((a) => a.key));
        const missing = agentKeys.filter((k) => !enabled.has(k));
        if (missing.length > 0) {
            throw new common_1.BadRequestException({
                code: 'PLAN_AGENT_NOT_CONFIGURED',
                message: `Plan assigns agents that are not configured/enabled for this organization: ${missing.join(', ')}`,
            });
        }
        this.assertAcyclic(plan.tasks);
    }
    /**
     * Deterministic verified DAG plan for the campaign proof workflow.
     * Explicitly labelled via source=FALLBACK_TEMPLATE so it is never passed off as live model planning.
     */
    buildVerifiedCampaignPlan(prompt, notes, fallbackReason) {
        const isCodeZone = prompt.toLowerCase().includes('code zone');
        const brand = isCodeZone ? 'Code Zone Plus' : 'Code Zone Plus';
        notes.push(`Fallback template applied. Reason: ${fallbackReason}`);
        const tasks = [
            {
                taskKey: 'market_research',
                title: 'B2B Audience & Competitor Market Research',
                agentKey: 'market-research',
                toolKey: 'research_retrieval',
                dependsOn: [],
                input: { brand, targetRegion: 'Egypt and Gulf (Saudi Arabia, UAE)', prompt },
                riskCategory: 'INTERNAL_SAFE',
                completionCriteria: 'Grounded audience personas, regional pain points, and messaging differentiators delivered.',
                reviewCriteria: 'Completeness of B2B ICPs and regional relevance.',
            },
            {
                taskKey: 'campaign_strategy',
                title: '14-Day Strategic Campaign & Channel Architecture',
                agentKey: 'marketing-agent',
                toolKey: 'campaign_planner',
                dependsOn: ['market_research'],
                input: { brand, durationDays: 14, budgetMinor: 5000000, currency: 'EGP', prompt },
                riskCategory: 'INTERNAL_SAFE',
                completionCriteria: 'Full chronological 2-week schedule with channel budget split and KPI targets.',
                reviewCriteria: 'Realism of budget allocation and funnel progression.',
            },
            {
                taskKey: 'copywriting',
                title: 'Bilingual Copywriting Package (Arabic & English)',
                agentKey: 'marketing-agent',
                toolKey: 'copywriting_brief',
                dependsOn: ['campaign_strategy'],
                input: { brand, tone: 'Authoritative, innovative, ROI-focused B2B tech leader', prompt },
                riskCategory: 'INTERNAL_SAFE',
                completionCriteria: 'Ad copies, LinkedIn thought leadership, and cold outreach sequence written in Arabic and English.',
                reviewCriteria: 'Brand voice adherence, dual-language fidelity, and CTA clarity.',
            },
            {
                taskKey: 'creative_specs',
                title: 'Visual Creative Asset Specifications & Art Direction',
                agentKey: 'marketing-agent',
                toolKey: 'creative_asset_spec',
                dependsOn: ['copywriting'],
                input: { brand },
                riskCategory: 'INTERNAL_SAFE',
                completionCriteria: 'Production-ready creative briefs, carousel storyboards, and visual direction.',
                reviewCriteria: 'Clear typography, color palette, and layout directives for visual designers.',
            },
            {
                taskKey: 'creative_render',
                title: 'Asset Rendering & Media Synthesis',
                agentKey: 'marketing-agent',
                toolKey: 'image_generator',
                dependsOn: ['creative_specs'],
                input: { brand },
                riskCategory: 'INTERNAL_SAFE',
                completionCriteria: 'Render assets or accurately report provider availability without fabricating output.',
                reviewCriteria: 'Honest provider status reporting with zero simulated files.',
            },
            {
                taskKey: 'content_sync',
                title: 'Stage Draft Content to Database',
                agentKey: 'marketing-agent',
                toolKey: 'marketing_content_sync',
                dependsOn: ['copywriting'],
                input: { brand },
                riskCategory: 'INTERNAL_BUSINESS_IMPACT',
                completionCriteria: 'All campaign content items persisted in PostgreSQL with IN_REVIEW status.',
                reviewCriteria: 'Ensure zero items are published externally before CEO approval.',
            },
            {
                taskKey: 'quality_review',
                title: 'Automated Multi-Point Quality & Compliance Audit',
                agentKey: 'qa-agent',
                toolKey: 'quality_review',
                dependsOn: ['copywriting', 'creative_specs', 'creative_render', 'content_sync'],
                input: { brand },
                riskCategory: 'INTERNAL_SAFE',
                completionCriteria: 'Multi-point automated audit report scoring 0-100 with actionable feedback.',
                reviewCriteria: 'Audit score >= 80/100 and absence of high-risk policy flags.',
            },
        ];
        return {
            goal: `Two-week marketing campaign package for ${brand} targeting Egypt and the Gulf.`,
            targetBrand: brand,
            targetRegion: 'Egypt and the Gulf (KSA, UAE)',
            durationWeeks: 2,
            deliverables: [
                'Audience & Market Research Report (Markdown)',
                '14-Day Strategic Campaign Plan (Markdown)',
                'Bilingual Arabic/English Copywriting Package (Markdown & JSON)',
                'Creative Visual Asset Storyboards & Specifications (Markdown)',
                'Creative Rendering Status Report',
                'Staged Content Items in PostgreSQL (IN_REVIEW status)',
                'Automated Multi-Point Quality Audit Report',
                'Executive CEO Approval Package',
            ],
            assumptions: [
                'Audience covers B2B enterprise tech leaders and SMEs in Egypt, Saudi Arabia, and UAE.',
                'Primary channels: LinkedIn, Meta Ads, and direct executive cold outreach.',
                'External publication and ad spend will remain completely blocked until CEO approval.',
            ],
            externalActions: [
                'Live ad deployment on Meta/Google Ads platforms',
                'Direct LinkedIn publishing to company page',
                'Sending automated cold emails via external mail servers',
            ],
            approvalRequired: true,
            estimatedCost: {
                provider: 'gemini',
                model: ai_execution_service_1.DEFAULT_GEMINI_MODEL,
                note: 'Fallback template consumed no provider tokens. Task-level costs are recorded from actual provider usage per task.',
            },
            source: 'FALLBACK_TEMPLATE',
            plannerNotes: notes,
            tasks,
        };
    }
    assertAcyclic(tasks) {
        const keys = new Set(tasks.map((t) => t.taskKey));
        if (keys.size !== tasks.length) {
            throw new PlannerUnavailableError('PLAN_DUPLICATE_TASK_KEY', 'Plan contains duplicate taskKeys.');
        }
        for (const t of tasks) {
            for (const dep of t.dependsOn) {
                if (!keys.has(dep)) {
                    throw new PlannerUnavailableError('PLAN_UNKNOWN_DEPENDENCY', `Task '${t.taskKey}' depends on unknown taskKey '${dep}'.`);
                }
            }
        }
        const adj = new Map();
        for (const t of tasks)
            adj.set(t.taskKey, t.dependsOn || []);
        const visited = new Set();
        const recStack = new Set();
        const checkCycle = (node) => {
            visited.add(node);
            recStack.add(node);
            for (const n of adj.get(node) || []) {
                if (!visited.has(n)) {
                    if (checkCycle(n))
                        return true;
                }
                else if (recStack.has(n)) {
                    return true;
                }
            }
            recStack.delete(node);
            return false;
        };
        for (const t of tasks) {
            if (!visited.has(t.taskKey) && checkCycle(t.taskKey)) {
                throw new PlannerUnavailableError('PLAN_CYCLE', `Cycle detected in workflow plan at task '${t.taskKey}'`);
            }
        }
    }
};
exports.WorkflowPlannerService = WorkflowPlannerService;
exports.WorkflowPlannerService = WorkflowPlannerService = WorkflowPlannerService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [ai_execution_service_1.AiExecutionService,
        prisma_service_1.PrismaService,
        tool_registry_service_1.ToolRegistryService])
], WorkflowPlannerService);
