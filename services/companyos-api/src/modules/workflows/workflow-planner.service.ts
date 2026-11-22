import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength,
  ArrayMaxSize, ArrayNotEmpty, ValidateNested,
} from 'class-validator';
import { AiExecutionService, extractFirstJsonObject, DEFAULT_GEMINI_MODEL } from '../ai-team/ai-execution.service';
import { PrismaService } from '../../prisma.service';
import { ToolRegistryService } from './tools/tool-registry.service';

export const PLAN_RISK_CATEGORIES = [
  'INTERNAL_SAFE',
  'INTERNAL_BUSINESS_IMPACT',
  'EXTERNAL_ACTION',
  'FINANCIAL_IRREVERSIBLE',
] as const;

/**
 * Schema-validated planner task DTO (class-validator — the validation library
 * already used across this project). Model output is parsed into THIS shape;
 * anything that fails validation rejects the whole plan.
 */
export class PlannedTaskDto {
  @IsString() @MaxLength(60) taskKey!: string;
  @IsString() @MaxLength(200) title!: string;
  @IsString() @MaxLength(60) agentKey!: string;
  @IsString() @MaxLength(60) toolKey!: string;
  @IsArray() @IsString({ each: true }) @ArrayMaxSize(20) dependsOn!: string[];
  @IsOptional() @IsObject() input?: Record<string, unknown>;
  @IsIn(PLAN_RISK_CATEGORIES as unknown as string[]) riskCategory!: (typeof PLAN_RISK_CATEGORIES)[number];
  @IsString() @MaxLength(1000) completionCriteria!: string;
  @IsString() @MaxLength(1000) reviewCriteria!: string;
}

export class WorkflowPlanDto {
  @IsString() @MaxLength(500) goal!: string;
  @IsArray() @IsString({ each: true }) @ArrayMaxSize(30) deliverables!: string[];
  @IsArray() @IsString({ each: true }) @ArrayMaxSize(30) assumptions!: string[];
  @IsArray() @IsString({ each: true }) @ArrayMaxSize(30) externalActions!: string[];
  @IsBoolean() approvalRequired!: boolean;
  @IsArray() @ValidateNested({ each: true }) @Type(() => PlannedTaskDto) @ArrayNotEmpty() @ArrayMaxSize(40) tasks!: PlannedTaskDto[];
}

export interface PlannedTask extends PlannedTaskDto {}

export interface WorkflowPlan {
  goal: string;
  targetBrand: string;
  targetRegion: string;
  durationWeeks: number;
  deliverables: string[];
  assumptions: string[];
  externalActions: string[];
  approvalRequired: boolean;
  estimatedCost: {
    provider: string;
    model: string;
    /** Only REAL usage reported by the provider; never fabricated. */
    plannerActualTokens?: number;
    plannerActualCostUsd?: number;
    note: string;
  };
  /** Provenance of the plan: live Gemini output vs. verified fallback template. */
  source: 'GEMINI' | 'FALLBACK_TEMPLATE';
  plannerNotes: string[];
  tasks: PlannedTask[];
}

/** Thrown when NO safe plan can be produced; surfaced as 400 with an honest code. */
export class PlannerUnavailableError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

@Injectable()
export class WorkflowPlannerService {
  private readonly logger = new Logger(WorkflowPlannerService.name);

  /**
   * Agent keys the planner may assign. All must ALSO exist enabled in the
   * org's Agent registry (verified per plan) — this list only bounds the prompt.
   */
  private static readonly ALLOWED_AGENT_KEYS = [
    'market-research', 'marketing-agent', 'sales-outreach', 'qa-agent', 'knowledge-agent', 'proposal-agent',
  ];

  constructor(
    private ai: AiExecutionService,
    private prisma: PrismaService,
    private toolRegistry: ToolRegistryService,
  ) {}

  /**
   * Plans an autonomous execution DAG from a CEO natural-language prompt.
   * Order of guarantees:
   *  1. Gemini output is parsed and validated against strict DTOs + tool/agent whitelists.
   *  2. Invalid or unsafe model output is REJECTED (never silently widened).
   *  3. If Gemini is unavailable, an explicitly-labelled verified fallback template is used.
   */
  async plan(prompt: string, organizationId: string): Promise<WorkflowPlan> {
    if (!prompt || prompt.trim().length < 10) {
      throw new BadRequestException({ code: 'PROMPT_TOO_SHORT', message: 'Command prompt is too short to plan safely.' });
    }

    const plannerNotes: string[] = [];
    let geminiPlan: WorkflowPlan | null = null;
    let geminiError: string | null = null;

    try {
      geminiPlan = await this.planWithGemini(prompt, organizationId, plannerNotes);
    } catch (err: any) {
      geminiError = err?.message ? String(err.message).slice(0, 300) : 'unknown planner error';
      this.logger.warn(`Gemini planner unavailable/invalid: ${geminiError}`);
    }

    if (geminiPlan) {
      await this.finalValidate(geminiPlan, organizationId);
      return geminiPlan;
    }

    // Honest, explicitly-labelled fallback: pre-verified campaign template.
    plannerNotes.push(
      `Planner fell back to the verified campaign template because Gemini planning was unavailable or returned invalid output (${geminiError ?? 'n/a'}).`,
    );
    const fallback = this.buildVerifiedCampaignPlan(prompt, plannerNotes, geminiError ?? 'Gemini planner failed');
    await this.finalValidate(fallback, organizationId);
    return fallback;
  }

  private async planWithGemini(prompt: string, organizationId: string, notes: string[]): Promise<WorkflowPlan> {
    const registeredTools = await this.toolRegistry.listTools();
    const toolWhitelist = registeredTools.map((t) => t.key);
    const riskWhitelist = registeredTools.map((t) => ({ key: t.key, risk: t.riskCategory, permissions: t.requiredPermissions }));

    const systemPrompt =
      'You are the Company OS Principal Autonomous Workflow Architect. ' +
      'Deconstruct the CEO prompt into a structured, dependency-linked task execution plan (DAG). ' +
      `Allowed agent keys: ${JSON.stringify(WorkflowPlannerService.ALLOWED_AGENT_KEYS)}. ` +
      `Allowed tool keys (STRICT — anything else invalidates the plan): ${JSON.stringify(toolWhitelist)}. ` +
      `Tool risk metadata: ${JSON.stringify(riskWhitelist)}. ` +
      `Allowed risk categories: ${JSON.stringify(PLAN_RISK_CATEGORIES)}. ` +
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
      model: DEFAULT_GEMINI_MODEL,
      providerKey: 'gemini',
      enabled: true,
      requireApproval: false,
      systemPrompt,
    } as any;

    const response = await this.ai['callGeminiProvider'](mockAgent, systemPrompt, JSON.stringify({ prompt }));
    const jsonStr = extractFirstJsonObject(response.text);
    if (!jsonStr) throw new PlannerUnavailableError('PLANNER_NO_JSON', 'Gemini planner returned no parseable JSON object.');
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
      if (!WorkflowPlannerService.ALLOWED_AGENT_KEYS.includes(task.agentKey)) {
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
    if (actualTokens === undefined) notes.push('Planner usage tokens were not reported by the provider; cost shown as unmeasured.');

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
        model: response.model || DEFAULT_GEMINI_MODEL,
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
  private validateDto(parsed: any): WorkflowPlanDto {
    // Nested items must be REAL PlannedTaskDto instances or class-validator reports
    // them as unknown and skips every per-task rule.
    const tasks = Array.isArray(parsed?.tasks)
      ? parsed.tasks.map((t: any) => Object.assign(new PlannedTaskDto(), t))
      : parsed?.tasks;
    const instance = Object.assign(new WorkflowPlanDto(), { ...parsed, tasks });
    const { validateSync } = require('class-validator') as typeof import('class-validator');
    const v = validateSync(instance, { whitelist: false });
    // Walk the FULL error tree recursively — per-task violations sit several levels deep.
    const errors: string[] = [];
    const walk = (e: { constraints?: Record<string, string>; children?: any[] }) => {
      for (const c of Object.values(e.constraints ?? {})) errors.push(c);
      for (const child of e.children ?? []) walk(child);
    };
    for (const e of v) walk(e);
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
  private async finalValidate(plan: WorkflowPlan, organizationId: string): Promise<void> {
    const agentKeys = Array.from(new Set(plan.tasks.map((t) => t.agentKey)));
    const agents = await this.prisma.agent.findMany({
      where: { organizationId, key: { in: agentKeys }, enabled: true },
      select: { key: true },
    });
    const enabled = new Set(agents.map((a) => a.key));
    const missing = agentKeys.filter((k) => !enabled.has(k));
    if (missing.length > 0) {
      throw new BadRequestException({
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
  buildVerifiedCampaignPlan(prompt: string, notes: string[], fallbackReason: string): WorkflowPlan {
    const isCodeZone = prompt.toLowerCase().includes('code zone');
    const brand = isCodeZone ? 'Code Zone Plus' : 'Code Zone Plus';
    notes.push(`Fallback template applied. Reason: ${fallbackReason}`);

    const tasks: PlannedTask[] = [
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
        model: DEFAULT_GEMINI_MODEL,
        note: 'Fallback template consumed no provider tokens. Task-level costs are recorded from actual provider usage per task.',
      },
      source: 'FALLBACK_TEMPLATE',
      plannerNotes: notes,
      tasks,
    };
  }

  private assertAcyclic(tasks: PlannedTask[]): void {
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

    const adj = new Map<string, string[]>();
    for (const t of tasks) adj.set(t.taskKey, t.dependsOn || []);
    const visited = new Set<string>();
    const recStack = new Set<string>();

    const checkCycle = (node: string): boolean => {
      visited.add(node);
      recStack.add(node);
      for (const n of adj.get(node) || []) {
        if (!visited.has(n)) {
          if (checkCycle(n)) return true;
        } else if (recStack.has(n)) {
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
}
