import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma.service';
import { AiExecutionService, extractFirstJsonObject } from '../../ai-team/ai-execution.service';
import { ProviderCapabilitiesService } from '../provider-capabilities.service';
import type { IWorkflowTool, ToolContext, ToolResult, ToolRiskCategory } from './tool.types';

/**
 * 1. Market & Audience Research Tool
 */
@Injectable()
export class ResearchRetrievalTool implements IWorkflowTool {
  readonly key = 'research_retrieval';
  readonly name = 'Audience & Market Research';
  readonly description = 'Conducts grounded B2B audience, competitor, and regional market research for Egypt & Gulf.';
  readonly version = '1.0.0';
  readonly riskCategory: ToolRiskCategory = 'INTERNAL_SAFE';
  readonly requiredPermissions = ['ai:execute', 'knowledge:read'];

  constructor(
    private ai: AiExecutionService,
    private prisma: PrismaService,
  ) {}

  async isConfigured(): Promise<{ configured: boolean; reason?: string }> {
    const status = await this.ai.providerStatus();
    return { configured: status.configured, reason: status.note };
  }

  async execute(input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const brand = (input.brand as string) || 'Code Zone Plus';
    const targetRegion = (input.targetRegion as string) || 'Egypt and the Gulf (Saudi Arabia, UAE)';
    const focus = (input.focus as string) || 'Audience pain points, buying triggers, competitor positioning, and messaging angles';

    // Retrieve any brand guidelines from Knowledge if available
    const knowledgeDocs = await this.prisma.knowledgeDoc.findMany({
      where: { organizationId: context.organizationId, category: { in: ['STRATEGY', 'PLAYBOOK'] } },
      take: 3,
    });
    const knowledgeContext = knowledgeDocs.map((d) => `[${d.title}]: ${d.body?.slice(0, 500)}`).join('\n\n');

    const prompt = JSON.stringify({
      task: 'Conduct thorough market and audience research',
      brand,
      targetRegion,
      focus,
      organizationContext: knowledgeContext || 'Technology services provider offering enterprise systems, web/mobile engineering, and AI automation.',
    });

    const systemPrompt =
      'You are a senior B2B market researcher specializing in enterprise software & IT services across Egypt, Saudi Arabia, and the UAE. ' +
      'Generate a comprehensive, concrete research report with: ' +
      '1) Target Audience Personas (Decision makers, titles, company sizes, tech stack priorities) ' +
      '2) Regional Pain Points & Market Triggers (Egypt currency/cost efficiency, Gulf digital transformation & scale) ' +
      '3) Competitor Landscape & Key Differentiators ' +
      '4) Strategic Messaging Angles and Value Propositions. ' +
      'Return STRICT JSON with keys: "personas" (array), "painPoints" (array), "marketTriggers" (array), "differentiators" (array), "recommendedAngles" (array), "markdownReport" (string).';

    const mockAgent = {
      id: 'internal-researcher',
      organizationId: context.organizationId,
      key: 'market-research',
      name: 'Market Research Agent',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
      providerKey: 'gemini',
      enabled: true,
      requireApproval: false,
      systemPrompt,
    } as any;

    try {
      const run = await this.ai['callGeminiProvider'](mockAgent, systemPrompt, prompt);
      const jsonText = extractFirstJsonObject(run.text);
      let parsedData: Record<string, unknown> = {};
      if (jsonText) {
        try {
          parsedData = JSON.parse(jsonText);
        } catch {
          parsedData = { raw: run.text };
        }
      }

      const reportContent =
        typeof parsedData.markdownReport === 'string'
          ? parsedData.markdownReport
          : `# Market & Audience Research Report: ${brand}\n\n**Region**: ${targetRegion}\n\n${run.text}`;

      return {
        success: true,
        status: 'SUCCEEDED',
        summary: `Market & audience research completed for ${brand} across ${targetRegion}.`,
        data: parsedData,
        artifacts: [
          {
            title: `Audience & Market Research — ${brand}`,
            filename: `market-research-${brand.toLowerCase().replace(/\s+/g, '-')}.md`,
            mimeType: 'text/markdown',
            content: reportContent,
            metadata: { brand, targetRegion, provider: run.providerKey, model: run.model },
          },
        ],
        usage: run.usage ?? undefined,
      };
    } catch (err: any) {
      return {
        success: false,
        status: 'FAILED',
        summary: 'Market research failed during provider execution',
        error: err.message,
      };
    }
  }
}

/**
 * 2. Campaign Strategy & Planning Tool
 */
@Injectable()
export class CampaignPlanningTool implements IWorkflowTool {
  readonly key = 'campaign_planner';
  readonly name = 'Campaign Strategy & Planning';
  readonly description = 'Develops structured 2-week campaign strategy, funnel stages, messaging pillars, and budget allocation.';
  readonly version = '1.0.0';
  readonly riskCategory: ToolRiskCategory = 'INTERNAL_SAFE';
  readonly requiredPermissions = ['ai:execute', 'marketing:write'];

  constructor(private ai: AiExecutionService) {}

  async isConfigured(): Promise<{ configured: boolean; reason?: string }> {
    const status = await this.ai.providerStatus();
    return { configured: status.configured, reason: status.note };
  }

  async execute(input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const brand = (input.brand as string) || 'Code Zone Plus';
    const duration = (input.duration as string) || 'Two weeks';
    const researchData = context.prerequisiteOutputs?.['research'] || {};

    const prompt = JSON.stringify({
      task: 'Develop 2-week marketing campaign strategy and timeline',
      brand,
      duration,
      researchInsights: researchData,
      goals: ['Generate qualified B2B inbound leads', 'Establish market authority in Egypt and GCC', 'Highlight AI & software delivery speed'],
    });

    const systemPrompt =
      'You are a Chief Marketing Officer. Develop an executive 2-week B2B marketing campaign strategy. ' +
      'Include: ' +
      '1) Campaign Theme & Strategic Pillars ' +
      '2) Funnel Architecture: Top of Funnel (Awareness), Middle (Consideration), Bottom (Conversion) ' +
      '3) 14-Day Calendar Breakdown (Day-by-day objectives and content distribution across LinkedIn, Meta, Direct Outreach) ' +
      '4) KPIs, Conversion Milestones & Recommended Budget Allocation ' +
      '5) Risk Management & Escalation Boundaries. ' +
      'Return STRICT JSON with keys: "theme" (string), "pillars" (array), "calendar" (array of 14 days), "kpis" (array), "budgetAllocation" (object), "markdownStrategy" (string).';

    const mockAgent = {
      id: 'internal-cmo',
      organizationId: context.organizationId,
      key: 'marketing-agent',
      name: 'Marketing Agent',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
      providerKey: 'gemini',
      enabled: true,
      requireApproval: false,
      systemPrompt,
    } as any;

    try {
      const run = await this.ai['callGeminiProvider'](mockAgent, systemPrompt, prompt);
      const jsonText = extractFirstJsonObject(run.text);
      let parsedData: Record<string, unknown> = {};
      if (jsonText) {
        try {
          parsedData = JSON.parse(jsonText);
        } catch {
          parsedData = { raw: run.text };
        }
      }

      const strategyDoc =
        typeof parsedData.markdownStrategy === 'string'
          ? parsedData.markdownStrategy
          : `# 2-Week Marketing Campaign Strategy: ${brand}\n\n${run.text}`;

      return {
        success: true,
        status: 'SUCCEEDED',
        summary: `Strategic 2-week campaign plan created for ${brand}.`,
        data: parsedData,
        artifacts: [
          {
            title: `2-Week Campaign Strategy — ${brand}`,
            filename: `campaign-strategy-${brand.toLowerCase().replace(/\s+/g, '-')}.md`,
            mimeType: 'text/markdown',
            content: strategyDoc,
            metadata: { brand, duration, provider: run.providerKey, model: run.model },
          },
        ],
        usage: run.usage ?? undefined,
      };
    } catch (err: any) {
      return {
        success: false,
        status: 'FAILED',
        summary: 'Campaign planning failed during provider execution',
        error: err.message,
      };
    }
  }
}

/**
 * 3. Multilingual Copywriting Brief Tool
 */
@Injectable()
export class CopywritingBriefTool implements IWorkflowTool {
  readonly key = 'copywriting_brief';
  readonly name = 'Multilingual Copywriting & Content Drafting';
  readonly description = 'Produces high-converting Arabic and English B2B ad copy, social posts, and email sequences.';
  readonly version = '1.0.0';
  readonly riskCategory: ToolRiskCategory = 'INTERNAL_SAFE';
  readonly requiredPermissions = ['ai:execute', 'marketing:write'];

  constructor(private ai: AiExecutionService) {}

  async isConfigured(): Promise<{ configured: boolean; reason?: string }> {
    const status = await this.ai.providerStatus();
    return { configured: status.configured, reason: status.note };
  }

  async execute(input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const brand = (input.brand as string) || 'Code Zone Plus';
    const strategy = context.prerequisiteOutputs?.['strategy'] || {};

    const prompt = JSON.stringify({
      task: 'Generate complete copywriting package in Arabic and English',
      brand,
      strategyHighlights: strategy,
      deliverablesNeeded: [
        '3 LinkedIn thought-leadership posts with hooks and CTAs (bilingual)',
        '3 Meta/Instagram ad copies for technical decision makers (bilingual)',
        '1 B2B Cold/Warm email sequence (3 touchpoints) tailored for Egypt and GCC CEOs/CTOs',
      ],
    });

    const systemPrompt =
      'You are an elite bilingual B2B copywriter fluent in high-level business English and professional modern standard Arabic (فصحى معاصرة للأعمال). ' +
      'Craft persuasive, grounded copy that avoids fluff or generic cliches. Emphasize tangible business outcomes, technical reliability, and rapid delivery. ' +
      'Return STRICT JSON with keys: ' +
      '"linkedinPosts" (array of {title, en: string, ar: string, targetRole, cta}), ' +
      '"adCopies" (array of {headlineEn, headlineAr, bodyEn, bodyAr, format}), ' +
      '"emailSequence" (array of {step: number, subjectEn, subjectAr, bodyEn, bodyAr, delayDays: number}), ' +
      '"markdownCopyPackage" (string).';

    const mockAgent = {
      id: 'internal-copywriter',
      organizationId: context.organizationId,
      key: 'sales-outreach',
      name: 'Sales Outreach Agent',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
      providerKey: 'gemini',
      enabled: true,
      requireApproval: false,
      systemPrompt,
    } as any;

    try {
      const run = await this.ai['callGeminiProvider'](mockAgent, systemPrompt, prompt);
      const jsonText = extractFirstJsonObject(run.text);
      let parsedData: Record<string, unknown> = {};
      if (jsonText) {
        try {
          parsedData = JSON.parse(jsonText);
        } catch {
          parsedData = { raw: run.text };
        }
      }

      const copyDoc =
        typeof parsedData.markdownCopyPackage === 'string'
          ? parsedData.markdownCopyPackage
          : `# Multilingual Copywriting Package: ${brand}\n\n${run.text}`;

      return {
        success: true,
        status: 'SUCCEEDED',
        summary: `Multilingual copywriting package drafted (LinkedIn, Ads, Email Sequence) for ${brand}.`,
        data: parsedData,
        artifacts: [
          {
            title: `Copywriting & Messaging Package — ${brand}`,
            filename: `copywriting-package-${brand.toLowerCase().replace(/\s+/g, '-')}.md`,
            mimeType: 'text/markdown',
            content: copyDoc,
            metadata: { brand, languages: ['en', 'ar'], provider: run.providerKey, model: run.model },
          },
        ],
        usage: run.usage ?? undefined,
      };
    } catch (err: any) {
      return {
        success: false,
        status: 'FAILED',
        summary: 'Copywriting brief generation failed during provider execution',
        error: err.message,
      };
    }
  }
}

/**
 * 4. Creative Asset Specification Tool
 */
@Injectable()
export class CreativeAssetSpecTool implements IWorkflowTool {
  readonly key = 'creative_asset_spec';
  readonly name = 'Creative Visual Asset Specification';
  readonly description = 'Produces detailed art direction, graphic compositions, carousel storyboards, and design prompts.';
  readonly version = '1.0.0';
  readonly riskCategory: ToolRiskCategory = 'INTERNAL_SAFE';
  readonly requiredPermissions = ['ai:execute'];

  constructor(private ai: AiExecutionService) {}

  async isConfigured(): Promise<{ configured: boolean; reason?: string }> {
    const status = await this.ai.providerStatus();
    return { configured: status.configured, reason: status.note };
  }

  async execute(input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const brand = (input.brand as string) || 'Code Zone Plus';
    const prompt = JSON.stringify({
      task: 'Generate creative art direction and production specs for visual assets',
      brand,
      assetsRequired: [
        'LinkedIn Carousel (5 slides: Hook, Problem, Architecture, Results, CTA)',
        'Key Visual Ad Banner (1200x628 & 1080x1080 specs, dark tech aesthetic, lime neon accents)',
        'Video Hook Script & Storyboard (30-second short-form video for executive feed)',
      ],
    });

    const systemPrompt =
      'You are a Creative Director for high-growth tech brands. Detail the art direction, visual specifications, color tokens, layout wireframes, typography pairings, and exact designer/AI prompts for the campaign visual assets. ' +
      'Return STRICT JSON with keys: "colorPalette" (array), "carouselSlides" (array of 5 slides with visualDescription and copy), "bannerSpecs" (object with prompts and layout), "videoStoryboard" (object with scenes, audio, and visual cues), "markdownSpecs" (string).';

    const mockAgent = {
      id: 'internal-creative-director',
      organizationId: context.organizationId,
      key: 'marketing-agent',
      name: 'Creative Director Agent',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
      providerKey: 'gemini',
      enabled: true,
      requireApproval: false,
      systemPrompt,
    } as any;

    try {
      const run = await this.ai['callGeminiProvider'](mockAgent, systemPrompt, prompt);
      const jsonText = extractFirstJsonObject(run.text);
      let parsedData: Record<string, unknown> = {};
      if (jsonText) {
        try {
          parsedData = JSON.parse(jsonText);
        } catch {
          parsedData = { raw: run.text };
        }
      }

      const specDoc =
        typeof parsedData.markdownSpecs === 'string'
          ? parsedData.markdownSpecs
          : `# Creative Visual Specifications & Storyboards: ${brand}\n\n${run.text}`;

      return {
        success: true,
        status: 'SUCCEEDED',
        summary: `Creative visual specifications and storyboard defined for ${brand}.`,
        data: parsedData,
        artifacts: [
          {
            title: `Creative Asset Specifications — ${brand}`,
            filename: `creative-specs-${brand.toLowerCase().replace(/\s+/g, '-')}.md`,
            mimeType: 'text/markdown',
            content: specDoc,
            metadata: { brand, provider: run.providerKey, model: run.model },
          },
        ],
        usage: run.usage ?? undefined,
      };
    } catch (err: any) {
      return {
        success: false,
        status: 'FAILED',
        summary: 'Creative asset specification failed during provider execution',
        error: err.message,
      };
    }
  }
}

/**
 * 5. Image Generator Tool — Nano Banana adapter (Mission 10, Phase 4)
 *
 * Honest capability-driven behavior:
 *  - capability VERIFIED           → ONE real API generation; validated bytes
 *                                     (magic-checked PNG/JPEG/WEBP) persisted as
 *                                     a tenant-scoped artifact by the engine.
 *  - capability QUOTA_EXHAUSTED    → FAILED tagged PROVIDER_QUOTA_EXHAUSTED so the
 *                                     engine parks the task in WAITING_FOR_PROVIDER
 *                                     with the provider's credible retry window.
 *  - anything else                 → NEEDS_HUMAN_ACTION with the exact manual
 *                                     handoff. NEVER a placeholder image.
 */
@Injectable()
export class ImageGeneratorTool implements IWorkflowTool {
  readonly key = 'image_generator';
  readonly name = 'AI Image Generation';
  readonly description = 'Generates visual image assets via the Nano Banana (Gemini image) API when the capability is verified available.';
  readonly version = '2.0.0';
  readonly riskCategory: ToolRiskCategory = 'INTERNAL_SAFE';
  readonly requiredPermissions = ['ai:image'];
  readonly capabilityId = 'nano-banana-image';
  readonly externalSideEffect = false;
  readonly timeoutMs = 90_000;

  private logger = new Logger(ImageGeneratorTool.name);

  constructor(private caps: ProviderCapabilitiesService) {}

  async isConfigured(): Promise<{ configured: boolean; reason?: string }> {
    const cap = await this.caps.probeImageCapability();
    return {
      configured: cap.verdict === 'VERIFIED',
      reason: `Image capability ${cap.verdict} (model ${this.caps.imageModel}): ${cap.evidence}`,
    };
  }

  async execute(input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const prompt = String(input.prompt ?? input.description ?? 'Key visual for Code Zone Plus campaign banner').slice(0, 2000);
    const cap = await this.caps.probeImageCapability();

    if (cap.verdict === 'QUOTA_EXHAUSTED') {
      const retryTag = cap.retryAfterMs ? `|retryAfterMs=${cap.retryAfterMs}` : '';
      return {
        success: false,
        status: 'FAILED',
        summary: 'Image provider quota exhausted; task will wait for the credible retry window.',
        error: `PROVIDER_QUOTA_EXHAUSTED${retryTag}: ${cap.evidence}`,
        data: { prompt, capability: cap.verdict, model: this.caps.imageModel },
      };
    }

    if (cap.verdict !== 'VERIFIED') {
      // No compliant automated path right now (free-tier limit 0, unconfigured,
      // or unverified). Hand the exact work to a human — fabricating a file here
      // is forbidden.
      return {
        success: false,
        status: 'NEEDS_HUMAN_ACTION',
        summary: `Image generation is ${cap.verdict} for this API key (${this.caps.imageModel}). A real image must be produced via a billed Gemini API project or manually, then uploaded.`,
        error: `IMAGE_CAPABILITY_${cap.verdict}: ${cap.evidence}`,
        data: {
          blockedAction: 'image_generation',
          capability: cap.verdict,
          model: this.caps.imageModel,
          prompt,
          humanAction: {
            instructions:
              'Enable billing on the Gemini API project (free-tier image limit is 0) OR generate this exact prompt in a Google consumer image app (e.g. Nano Banana in the Gemini app), then upload the finished file as an artifact for this task.',
            where: 'https://aistudio.google.com (billing) / gemini.google.com (manual)',
          },
        },
      };
    }

    try {
      const { buffer, mimeType, model } = await this.caps.generateImage(prompt);
      const filename = `creative-${Date.now()}.${mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png'}`;
      this.logger.log(`Generated real image: ${buffer.length} bytes ${mimeType} via ${model}`);
      return {
        success: true,
        status: 'SUCCEEDED',
        summary: `Generated a REAL ${mimeType} image (${buffer.length} bytes) via ${model}.`,
        data: { model, mimeType, sizeBytes: buffer.length, prompt },
        artifacts: [
          {
            title: 'Campaign creative',
            filename,
            mimeType,
            content: buffer.toString('base64'),
            encoding: 'base64',
            metadata: { prompt, model, provider: 'gemini', generationStatus: 'VERIFIED_REAL', sizeBytes: buffer.length },
          },
        ],
      };
    } catch (e: any) {
      const msg = String(e?.message ?? e).replace(/AIza[0-9A-Za-z_\-]{20,}|AQ\.[0-9A-Za-z_\-]{10,}/g, '[REDACTED]').slice(0, 300);
      // Capability walls are honest human-action outcomes; provider faults keep
      // their tagged prefix so the engine classifies retry vs fail-fast.
      const capMatch = /^IMAGE_CAPABILITY_(\w+)/.exec(msg);
      if (capMatch) {
        return {
          success: false,
          status: 'NEEDS_HUMAN_ACTION',
          summary: 'Image capability changed since discovery; manual generation handoff required.',
          error: msg,
          data: { prompt, capability: capMatch[1] },
        };
      }
      return {
        success: false,
        status: 'FAILED',
        summary: 'Real image generation attempt failed.',
        error: msg,
        data: { prompt },
      };
    }
  }
}

/**
 * 5b. Flow Video Generator Tool (Mission 10, Phase 5)
 *
 * Evidence-backed: Google Flow exposes NO supported public API, and the Gemini
 * API video path (Veo/Omni) is paid-only for this project. Automating the user's
 * authenticated consumer session is NOT implemented — it would require touching
 * session credentials and anti-abuse surfaces. Every video request therefore
 * returns an honest NEEDS_HUMAN_ACTION with a precise manual handoff.
 */
@Injectable()
export class FlowVideoGeneratorTool implements IWorkflowTool {
  readonly key = 'flow_video_generator';
  readonly name = 'AI Video Generation (Google Flow)';
  readonly description = 'Produces campaign video assets. No compliant automated provider path exists; issues a precise human handoff instead of fabricating media.';
  readonly version = '1.0.0';
  readonly riskCategory: ToolRiskCategory = 'INTERNAL_SAFE';
  readonly requiredPermissions = ['ai:video'];
  readonly capabilityId = 'google-flow-video';
  readonly externalSideEffect = false;
  readonly timeoutMs = 30_000;

  constructor(private caps: ProviderCapabilitiesService) {}

  async isConfigured(): Promise<{ configured: boolean; reason?: string }> {
    const caps = await this.caps.capabilities();
    const video = caps.find((c) => c.id === 'google-flow-video');
    return { configured: false, reason: video?.evidence ?? 'Google Flow has no supported public API.' };
  }

  async execute(input: Record<string, unknown>): Promise<ToolResult> {
    const caps = await this.caps.capabilities();
    const video = caps.find((c) => c.id === 'google-flow-video');
    const prompt = String(input.prompt ?? input.concept ?? 'Campaign video concept').slice(0, 2000);
    return {
      success: false,
      status: 'NEEDS_HUMAN_ACTION',
      summary: 'No compliant automated video provider is available (Google Flow has no public API; Gemini video is paid-only). Handoff issued for manual generation.',
      error: 'VIDEO_CAPABILITY_NOT_AVAILABLE: ' + (video?.evidence ?? ''),
      data: {
        blockedAction: 'video_generation',
        capability: 'NOT_AVAILABLE',
        prompt,
        humanAction: video?.humanAction ?? {
          instructions: 'Generate the video manually in Google Flow and upload the finished file as an artifact.',
          where: 'https://labs.google/flow (user-owned session, manual)',
        },
      },
    };
  }
}

/**
 * 6. Quality Review & Assurance Tool
 */
@Injectable()
export class QualityReviewTool implements IWorkflowTool {
  readonly key = 'quality_review';
  readonly name = 'Quality Review & Compliance Audit';
  readonly description = 'Validates campaign deliverables against acceptance criteria, brand rules, and operational boundaries.';
  readonly version = '1.0.0';
  readonly riskCategory: ToolRiskCategory = 'INTERNAL_SAFE';
  readonly requiredPermissions = ['ai:execute', 'knowledge:read'];

  constructor(
    private ai: AiExecutionService,
    private prisma: PrismaService,
  ) {}

  async isConfigured(): Promise<{ configured: boolean; reason?: string }> {
    const status = await this.ai.providerStatus();
    return { configured: status.configured, reason: status.note };
  }

  async execute(input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const brand = (input.brand as string) || 'Code Zone Plus';
    const acceptanceCriteria = (input.acceptanceCriteria as string[]) || [
      'Grounded target audience research for Egypt and Gulf',
      'Full 14-day chronological campaign calendar',
      'Bilingual Arabic and English copy assets (LinkedIn, Ads, Emails)',
      'Design specifications for visual carousels and banners',
      'Explicit disclosure that image generation requires human designer or credentials',
      'Clear human approval required before external publishing or ad spend',
    ];

    const strategy = context.prerequisiteOutputs?.['strategy'] || {};
    const copy = context.prerequisiteOutputs?.['copywriting'] || {};
    const creative = context.prerequisiteOutputs?.['creative'] || {};

    const prompt = JSON.stringify({
      task: 'Perform rigorous Quality Review and Compliance Audit',
      brand,
      acceptanceCriteria,
      deliverablesAudited: { strategy, copy, creative },
    });

    const systemPrompt =
      'You are a Lead QA and Governance Auditor inside Company OS. ' +
      'Audit the provided campaign deliverables against each acceptance criterion. ' +
      'Check: 1) Completeness, 2) Cultural & Linguistic accuracy for Egypt & Gulf, 3) Brand positioning consistency, ' +
      '4) Legal/Policy risks (no unsubstantiated guarantees or unapproved claims), 5) External action safety (ensuring no live ad spend occurs without CEO signoff). ' +
      'Return STRICT JSON with keys: ' +
      '"overallScore" (number 0-100), ' +
      '"passed" (boolean), ' +
      '"criteriaChecked" (array of {criterion: string, passed: boolean, notes: string}), ' +
      '"detectedRisks" (array of string), ' +
      '"approvalRecommendation" (string "READY_FOR_CEO_APPROVAL" | "NEEDS_REVISION"), ' +
      '"markdownAuditReport" (string).';

    const mockAgent = {
      id: 'internal-qa-agent',
      organizationId: context.organizationId,
      key: 'qa-agent',
      name: 'QA Agent',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
      providerKey: 'gemini',
      enabled: true,
      requireApproval: false,
      systemPrompt,
    } as any;

    try {
      const run = await this.ai['callGeminiProvider'](mockAgent, systemPrompt, prompt);
      const jsonText = extractFirstJsonObject(run.text);
      let parsedData: Record<string, unknown> = {};
      if (jsonText) {
        try {
          parsedData = JSON.parse(jsonText);
        } catch {
          parsedData = { raw: run.text };
        }
      }

      // Honest handling: NO score is fabricated when the model omits or emits an
      // invalid overallScore. Such a result goes to human review, never a pass.
      const score: number | null =
        typeof parsedData.overallScore === 'number' && parsedData.overallScore >= 0 && parsedData.overallScore <= 100
          ? parsedData.overallScore
          : null;
      const criteriaList = Array.isArray(parsedData.criteriaChecked) ? (parsedData.criteriaChecked as any) : [];
      const risks = Array.isArray(parsedData.detectedRisks) ? (parsedData.detectedRisks as string[]) : [];
      const warnings: string[] = [];

      if (score === null) {
        warnings.push('QA model response contained no valid overallScore — automated review is inconclusive; NEEDS_HUMAN_REVIEW assigned.');
        const auditDoc =
          typeof parsedData.markdownAuditReport === 'string'
            ? parsedData.markdownAuditReport
            : `# QA & Governance Audit Report: ${brand}\n\n**Score**: not reported by model\n\n${run.text}`;
        return {
          success: false,
          status: 'NEEDS_HUMAN_REVIEW',
          summary: 'Quality review inconclusive: model did not report a valid audit score. Human review required.',
          warnings,
          data: parsedData,
          artifacts: [
            {
              title: `QA Audit (Inconclusive) — ${brand}`,
              filename: `qa-audit-report-${brand.toLowerCase().replace(/\s+/g, '-')}-inconclusive.md`,
              mimeType: 'text/markdown',
              content: auditDoc,
              metadata: { brand, score: null, inconclusive: true, provider: run.providerKey, model: run.model },
            },
          ],
          usage: run.usage ?? undefined,
        };
      }

      const passed = parsedData.passed !== false && score >= 80;

      const auditDoc =
        typeof parsedData.markdownAuditReport === 'string'
          ? parsedData.markdownAuditReport
          : `# QA & Governance Audit Report: ${brand}\n\n**Score**: ${score}/100\n**Status**: ${passed ? 'PASSED' : 'FLAGGED'}\n\n${run.text}`;

      return {
        success: passed,
        // A failed/flagged review is routed to bounded correction then human review,
        // never silently passed and never reported as a hard success.
        status: passed ? 'SUCCEEDED' : 'NEEDS_HUMAN_REVIEW',
        summary: `Quality review completed with score ${score}/100. Status: ${passed ? 'READY_FOR_APPROVAL' : 'FLAGGED_FOR_HUMAN_REVIEW'}.`,
        data: parsedData,
        qualityReview: {
          passed,
          score,
          criteriaChecked: criteriaList,
          risks,
          recommendations: ['Package is ready for CEO executive review and sign-off before any external dispatch.'],
        },
        artifacts: [
          {
            title: `QA Audit & Verification Report — ${brand}`,
            filename: `qa-audit-report-${brand.toLowerCase().replace(/\s+/g, '-')}.md`,
            mimeType: 'text/markdown',
            content: auditDoc,
            metadata: { brand, score, passed, provider: run.providerKey, model: run.model },
          },
        ],
        usage: run.usage ?? undefined,
      };
    } catch (err: any) {
      return {
        success: false,
        status: 'FAILED',
        summary: 'Quality review audit failed during provider execution',
        error: err.message,
      };
    }
  }
}

/**
 * 7. Marketing Content Sync Tool (Safe Internal Operations)
 */
@Injectable()
export class MarketingContentSyncTool implements IWorkflowTool {
  readonly key = 'marketing_content_sync';
  readonly name = 'Marketing Content Synchronizer';
  readonly description = 'Syncs generated content deliverables into the PostgreSQL ContentItem table in DRAFT/IN_REVIEW status.';
  readonly version = '1.0.0';
  readonly riskCategory: ToolRiskCategory = 'INTERNAL_CHANGE';
  readonly requiredPermissions = ['marketing:write'];

  constructor(private prisma: PrismaService) {}

  async isConfigured(): Promise<{ configured: boolean; reason?: string }> {
    return { configured: true };
  }

  async execute(input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const brand = (input.brand as string) || 'Code Zone Plus';
    const copyData: any = context.prerequisiteOutputs?.['copywriting'] || {};
    const createdItems: string[] = [];

    // Ensure or find campaign record
    let campaign = await this.prisma.campaign.findFirst({
      where: { organizationId: context.organizationId, name: { contains: brand } },
    });
    if (!campaign) {
      campaign = await this.prisma.campaign.create({
        data: {
          organizationId: context.organizationId,
          name: `${brand} 2-Week Launch Campaign`,
          channel: 'MULTICHANNEL',
          budgetMinor: 5000000, // 50,000 EGP placeholder minor units
          currency: 'EGP',
          status: 'ACTIVE',
        },
      });
    }

    // Sync LinkedIn posts as ContentItems in DRAFT
    if (Array.isArray(copyData.linkedinPosts)) {
      for (let i = 0; i < copyData.linkedinPosts.length; i++) {
        const post = copyData.linkedinPosts[i];
        const item = await this.prisma.contentItem.create({
          data: {
            organizationId: context.organizationId,
            campaignId: campaign.id,
            title: `[LinkedIn Post ${i + 1}] ${post.title || brand}`,
            channel: 'LINKEDIN',
            body: post.en || JSON.stringify(post),
            bodyAr: post.ar || null,
            status: 'IN_REVIEW',
          },
        });
        createdItems.push(item.id);
      }
    }

    // Sync Ad copies
    if (Array.isArray(copyData.adCopies)) {
      for (let i = 0; i < copyData.adCopies.length; i++) {
        const ad = copyData.adCopies[i];
        const item = await this.prisma.contentItem.create({
          data: {
            organizationId: context.organizationId,
            campaignId: campaign.id,
            title: `[Ad Copy ${i + 1}] ${ad.headlineEn || brand}`,
            channel: 'META_ADS',
            body: ad.bodyEn || JSON.stringify(ad),
            bodyAr: ad.bodyAr || null,
            status: 'IN_REVIEW',
          },
        });
        createdItems.push(item.id);
      }
    }

    return {
      success: true,
      status: 'SUCCEEDED',
      summary: `Successfully synchronized ${createdItems.length} content items into PostgreSQL in IN_REVIEW status (safe, un-published).`,
      data: {
        brand,
        campaignId: campaign.id,
        // canonical deliverable keys read by the engine validator and the CEO
        // package-approval side effect (both look for contentItemIds/count).
        contentItemIds: createdItems,
        createdContentItemIds: createdItems,
        count: createdItems.length,
        publishedCount: 0,
        note: 'All content items saved in IN_REVIEW status. Outbound publishing is strictly blocked until CEO approval.',
      },
    };
  }
}
