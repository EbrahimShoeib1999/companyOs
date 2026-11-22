import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { IWorkflowTool, ToolContext, ToolResult } from './tool.types';
import {
  ResearchRetrievalTool,
  CampaignPlanningTool,
  CopywritingBriefTool,
  CreativeAssetSpecTool,
  ImageGeneratorTool,
  FlowVideoGeneratorTool,
  QualityReviewTool,
  MarketingContentSyncTool,
} from './builtin-tools';

export interface ToolDescriptor {
  key: string;
  name: string;
  description: string;
  version: string;
  riskCategory: string;
  requiredPermissions: string[];
  configured: boolean;
  statusNote?: string;
}

@Injectable()
export class ToolRegistryService implements OnModuleInit {
  private readonly logger = new Logger(ToolRegistryService.name);
  private readonly tools = new Map<string, IWorkflowTool>();

  constructor(
    private researchTool: ResearchRetrievalTool,
    private campaignTool: CampaignPlanningTool,
    private copyTool: CopywritingBriefTool,
    private creativeTool: CreativeAssetSpecTool,
    private imageTool: ImageGeneratorTool,
    private videoTool: FlowVideoGeneratorTool,
    private qualityTool: QualityReviewTool,
    private syncTool: MarketingContentSyncTool,
  ) {}

  onModuleInit() {
    this.register(this.researchTool);
    this.register(this.campaignTool);
    this.register(this.copyTool);
    this.register(this.creativeTool);
    this.register(this.imageTool);
    this.register(this.videoTool);
    this.register(this.qualityTool);
    this.register(this.syncTool);
    this.logger.log(`Initialized ToolRegistryService with ${this.tools.size} tools registered.`);
  }

  register(tool: IWorkflowTool): void {
    if (this.tools.has(tool.key)) {
      this.logger.warn(`Overwriting existing tool registration: ${tool.key}`);
    }
    this.tools.set(tool.key, tool);
  }

  get(key: string): IWorkflowTool | undefined {
    return this.tools.get(key);
  }

  has(key: string): boolean {
    return this.tools.has(key);
  }

  async listTools(): Promise<ToolDescriptor[]> {
    const descriptors: ToolDescriptor[] = [];
    for (const tool of this.tools.values()) {
      let configured = true;
      let statusNote: string | undefined;
      if (typeof tool.isConfigured === 'function') {
        const check = await tool.isConfigured();
        configured = check.configured;
        statusNote = check.reason;
      }
      descriptors.push({
        key: tool.key,
        name: tool.name,
        description: tool.description,
        version: tool.version,
        riskCategory: tool.riskCategory,
        requiredPermissions: tool.requiredPermissions,
        configured,
        statusNote,
      });
    }
    return descriptors;
  }

  async execute(toolKey: string, input: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const tool = this.tools.get(toolKey);
    if (!tool) {
      return {
        success: false,
        status: 'FAILED',
        summary: `Tool '${toolKey}' is not registered in ToolRegistryService.`,
        error: `Tool not found: ${toolKey}`,
      };
    }

    // Check configuration. Capability-backed tools (Mission 10) manage their own
    // honest provider states inside execute() — VERIFIED / QUOTA / NOT_AVAILABLE
    // each map to a different truthful status, so no generic BLOCKED short-circuit.
    if (typeof tool.isConfigured === 'function' && !tool.capabilityId) {
      const check = await tool.isConfigured();
      if (!check.configured) {
        return {
          success: false,
          status: 'BLOCKED',
          summary: `Tool '${toolKey}' is unconfigured: ${check.reason || 'Missing required configuration'}`,
          error: check.reason,
        };
      }
    }

    // Permission enforcement: the granted list is checked against the tool's
    // DECLARED requiredPermissions. There is intentionally NO '*' bypass here —
    // only the engine may grant permissions, and only from per-task persisted
    // grants that were validated against this same declaration at plan time.
    const granted = context.permissions || [];
    const missingPermissions = tool.requiredPermissions.filter((p) => !granted.includes(p));
    if (missingPermissions.length > 0) {
      return {
        success: false,
        status: 'FAILED',
        summary: `Execution of tool '${toolKey}' denied. Missing required permissions: ${missingPermissions.join(', ')}`,
        error: `PERMISSION_DENIED: missing [${missingPermissions.join(', ')}]`,
      };
    }

    // High-risk tools require an explicit approval grant in the context.
    const gatedRisks = ['EXTERNAL_ACTION', 'FINANCIAL_IRREVERSIBLE', 'APPROVAL_REQUIRED'];
    if (gatedRisks.includes(tool.riskCategory) && !context.approvalGranted) {
      return {
        success: false,
        status: 'BLOCKED',
        summary: `Tool '${toolKey}' is risk-gated (${tool.riskCategory}) and requires explicit CEO approval before execution.`,
        error: 'AWAITING_APPROVAL',
      };
    }

    return await tool.execute(input, context);
  }
}
