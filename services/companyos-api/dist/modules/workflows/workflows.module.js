"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkflowsModule = void 0;
const common_1 = require("@nestjs/common");
const audit_module_1 = require("../audit/audit.module");
const ai_team_module_1 = require("../ai-team/ai-team.module");
const crm_module_1 = require("../crm/crm.module");
const email_module_1 = require("../email/email.module");
const workflows_controller_1 = require("./workflows.controller");
const workflows_service_1 = require("./workflows.service");
const workflow_engine_service_1 = require("./workflow-engine.service");
const workflow_planner_service_1 = require("./workflow-planner.service");
const artifact_service_1 = require("./artifact.service");
const provider_capabilities_service_1 = require("./provider-capabilities.service");
const integrations_service_1 = require("./integrations.service");
const tool_registry_service_1 = require("./tools/tool-registry.service");
const builtin_tools_1 = require("./tools/builtin-tools");
let WorkflowsModule = class WorkflowsModule {
};
exports.WorkflowsModule = WorkflowsModule;
exports.WorkflowsModule = WorkflowsModule = __decorate([
    (0, common_1.Module)({
        imports: [audit_module_1.AuditModule, ai_team_module_1.AiTeamModule, crm_module_1.CrmModule, email_module_1.EmailModule],
        controllers: [workflows_controller_1.WorkflowsController],
        providers: [
            workflows_service_1.WorkflowsService,
            workflow_engine_service_1.WorkflowEngineService,
            workflow_planner_service_1.WorkflowPlannerService,
            artifact_service_1.ArtifactService,
            provider_capabilities_service_1.ProviderCapabilitiesService,
            integrations_service_1.IntegrationsService,
            tool_registry_service_1.ToolRegistryService,
            // Built-in tools
            builtin_tools_1.ResearchRetrievalTool,
            builtin_tools_1.CampaignPlanningTool,
            builtin_tools_1.CopywritingBriefTool,
            builtin_tools_1.CreativeAssetSpecTool,
            builtin_tools_1.ImageGeneratorTool,
            builtin_tools_1.FlowVideoGeneratorTool,
            builtin_tools_1.QualityReviewTool,
            builtin_tools_1.MarketingContentSyncTool,
        ],
        exports: [
            workflows_service_1.WorkflowsService,
            workflow_engine_service_1.WorkflowEngineService,
            workflow_planner_service_1.WorkflowPlannerService,
            artifact_service_1.ArtifactService,
            provider_capabilities_service_1.ProviderCapabilitiesService,
            tool_registry_service_1.ToolRegistryService,
        ],
    })
], WorkflowsModule);
