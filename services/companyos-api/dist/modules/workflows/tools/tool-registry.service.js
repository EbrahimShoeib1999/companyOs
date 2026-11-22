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
var ToolRegistryService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ToolRegistryService = void 0;
const common_1 = require("@nestjs/common");
const builtin_tools_1 = require("./builtin-tools");
let ToolRegistryService = ToolRegistryService_1 = class ToolRegistryService {
    researchTool;
    campaignTool;
    copyTool;
    creativeTool;
    imageTool;
    videoTool;
    qualityTool;
    syncTool;
    logger = new common_1.Logger(ToolRegistryService_1.name);
    tools = new Map();
    constructor(researchTool, campaignTool, copyTool, creativeTool, imageTool, videoTool, qualityTool, syncTool) {
        this.researchTool = researchTool;
        this.campaignTool = campaignTool;
        this.copyTool = copyTool;
        this.creativeTool = creativeTool;
        this.imageTool = imageTool;
        this.videoTool = videoTool;
        this.qualityTool = qualityTool;
        this.syncTool = syncTool;
    }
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
    register(tool) {
        if (this.tools.has(tool.key)) {
            this.logger.warn(`Overwriting existing tool registration: ${tool.key}`);
        }
        this.tools.set(tool.key, tool);
    }
    get(key) {
        return this.tools.get(key);
    }
    has(key) {
        return this.tools.has(key);
    }
    async listTools() {
        const descriptors = [];
        for (const tool of this.tools.values()) {
            let configured = true;
            let statusNote;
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
    async execute(toolKey, input, context) {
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
};
exports.ToolRegistryService = ToolRegistryService;
exports.ToolRegistryService = ToolRegistryService = ToolRegistryService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [builtin_tools_1.ResearchRetrievalTool,
        builtin_tools_1.CampaignPlanningTool,
        builtin_tools_1.CopywritingBriefTool,
        builtin_tools_1.CreativeAssetSpecTool,
        builtin_tools_1.ImageGeneratorTool,
        builtin_tools_1.FlowVideoGeneratorTool,
        builtin_tools_1.QualityReviewTool,
        builtin_tools_1.MarketingContentSyncTool])
], ToolRegistryService);
