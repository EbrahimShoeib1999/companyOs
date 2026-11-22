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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkflowsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const response_1 = require("../../common/response");
const workflows_service_1 = require("./workflows.service");
const workflow_engine_service_1 = require("./workflow-engine.service");
const tool_registry_service_1 = require("./tools/tool-registry.service");
const roles_1 = require("../../common/decorators/roles");
const artifact_service_1 = require("./artifact.service");
const provider_capabilities_service_1 = require("./provider-capabilities.service");
const integrations_service_1 = require("./integrations.service");
const dto_1 = require("./dto");
let WorkflowsController = class WorkflowsController {
    workflows;
    engine;
    tools;
    artifacts;
    capabilities;
    integrationsSvc;
    constructor(workflows, engine, tools, artifacts, capabilities, integrationsSvc) {
        this.workflows = workflows;
        this.engine = engine;
        this.tools = tools;
        this.artifacts = artifacts;
        this.capabilities = capabilities;
        this.integrationsSvc = integrationsSvc;
    }
    /** 1. GET workflows — definitions + last run per workflow. */
    async list(user) {
        return (0, response_1.ok)(await this.workflows.listWorkflows(user.organizationId));
    }
    /** 2. GET workflows/tools — list available native tools and their configuration status. */
    async listTools() {
        return (0, response_1.ok)(await this.tools.listTools());
    }
    /** 3. GET workflows/integrations — real channel catalog + credential presence + AI provider check. */
    async integrations(user) {
        return (0, response_1.ok)(await this.integrationsSvc.list(user.organizationId));
    }
    /** 3a2. PATCH workflows/integrations/:key — save NON-SECRET operator config (CEO/ADMIN). Never enables sending. */
    async patchIntegration(user, key, body) {
        return (0, response_1.ok)(await this.integrationsSvc.updateConfig(user.organizationId, user, key, body ?? {}));
    }
    /** 3a3. POST workflows/integrations/:key/test — REAL connection test. Marks CONNECTED only on genuine success. */
    async testIntegration(user, key) {
        return (0, response_1.ok)(await this.integrationsSvc.test(user.organizationId, user, key));
    }
    /** 3b. GET workflows/provider-capabilities — evidence-backed hybrid AI capability matrix (Mission 10). No secrets. */
    async providerCapabilities() {
        return (0, response_1.ok)(await this.capabilities.capabilities());
    }
    /** 4. POST workflows/plan-and-execute — Natural language CEO command decomposition and autonomous DAG execution. */
    async planAndExecute(user, dto, idempotencyKey) {
        const result = await this.engine.planAndExecute({
            organizationId: user.organizationId,
            userId: user.userId,
            userRole: user.role,
            prompt: dto.prompt,
            idempotencyKey,
        });
        return (0, response_1.ok)(result);
    }
    /** 4b. GET workflows/runs/:id — full run detail: plan, tasks, artifacts, approvals, events. */
    async runDetail(user, id) {
        return (0, response_1.ok)(await this.engine.getRunDetail(user.organizationId, id));
    }
    /** 4c. POST workflows/runs/:id/pause — safe pause; running tasks finish, none new start. */
    async pauseRun(user, id, body) {
        return (0, response_1.ok)(await this.engine.pauseRun(user.organizationId, id, body?.reason));
    }
    /** 4d. POST workflows/runs/:id/resume — resumes a PAUSED run. */
    async resumeRun(user, id) {
        return (0, response_1.ok)(await this.engine.resumeRun(user.organizationId, id));
    }
    /** 5. GET workflows/artifacts/:id — secure artifact download/preview with directory traversal checks. */
    async getArtifact(user, id) {
        return (0, response_1.ok)(await this.artifacts.getArtifact(user.organizationId, id));
    }
    /** 6. GET workflows/runs/:id/artifacts — list artifacts generated in a specific workflow run. */
    async runArtifacts(user, id) {
        return (0, response_1.ok)(await this.artifacts.listByWorkflowRun(user.organizationId, id));
    }
    /** 7. POST workflows/runs/:id/cancel — cancels a running workflow. */
    async cancelRun(user, id, body) {
        return (0, response_1.ok)(await this.engine.cancelRun(user.organizationId, id, body?.reason));
    }
    /** 8. GET workflows/:id — detail + runs (take 20). */
    async detail(user, id) {
        return (0, response_1.ok)(await this.workflows.getWorkflow(user.organizationId, id));
    }
    /** 9. PATCH workflows/:id — enabled toggle + description (audited). */
    async update(user, id, dto) {
        return (0, response_1.ok)(await this.workflows.updateWorkflow(user.organizationId, user, id, dto));
    }
    /** 10. GET workflow-runs?workflowKey=&status=&page= — global runs list. */
    async runs(user, q) {
        return (0, response_1.ok)(await this.workflows.listRuns(user.organizationId, q));
    }
    /** 11. POST workflows/:key/trigger — idempotent execution (X-Idempotency-Key header). */
    async trigger(user, key, dto, idempotencyKey) {
        const res = await this.workflows.trigger(user.organizationId, user, key, dto, idempotencyKey);
        return (0, response_1.ok)(res);
    }
};
exports.WorkflowsController = WorkflowsController;
__decorate([
    (0, common_1.Get)('workflows'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('workflows/tools'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "listTools", null);
__decorate([
    (0, common_1.Get)('workflows/integrations'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "integrations", null);
__decorate([
    (0, common_1.Patch)('workflows/integrations/:key'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('key')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "patchIntegration", null);
__decorate([
    (0, common_1.Post)('workflows/integrations/:key/test'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "testIntegration", null);
__decorate([
    (0, common_1.Get)('workflows/provider-capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "providerCapabilities", null);
__decorate([
    (0, common_1.Post)('workflows/plan-and-execute'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)('x-idempotency-key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.PlanAndExecuteDto, String]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "planAndExecute", null);
__decorate([
    (0, common_1.Get)('workflows/runs/:id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "runDetail", null);
__decorate([
    (0, common_1.Post)('workflows/runs/:id/pause'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.PauseRunDto]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "pauseRun", null);
__decorate([
    (0, common_1.Post)('workflows/runs/:id/resume'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "resumeRun", null);
__decorate([
    (0, common_1.Get)('workflows/artifacts/:id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "getArtifact", null);
__decorate([
    (0, common_1.Get)('workflows/runs/:id/artifacts'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "runArtifacts", null);
__decorate([
    (0, common_1.Post)('workflows/runs/:id/cancel'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "cancelRun", null);
__decorate([
    (0, common_1.Get)('workflows/:id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "detail", null);
__decorate([
    (0, common_1.Patch)('workflows/:id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.PatchWorkflowDto]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "update", null);
__decorate([
    (0, common_1.Get)('workflow-runs'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.WorkflowRunsQuery]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "runs", null);
__decorate([
    (0, common_1.Post)('workflows/:key/trigger'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('key')),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Headers)('x-idempotency-key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.TriggerWorkflowDto, String]),
    __metadata("design:returntype", Promise)
], WorkflowsController.prototype, "trigger", null);
exports.WorkflowsController = WorkflowsController = __decorate([
    (0, swagger_1.ApiTags)('workflows'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [workflows_service_1.WorkflowsService,
        workflow_engine_service_1.WorkflowEngineService,
        tool_registry_service_1.ToolRegistryService,
        artifact_service_1.ArtifactService,
        provider_capabilities_service_1.ProviderCapabilitiesService,
        integrations_service_1.IntegrationsService])
], WorkflowsController);
