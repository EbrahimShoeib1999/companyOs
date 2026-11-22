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
exports.AgentsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const roles_1 = require("../../common/decorators/roles");
const response_1 = require("../../common/response");
const prisma_service_1 = require("../../prisma.service");
const audit_service_1 = require("../audit/audit.service");
const ai_execution_service_1 = require("./ai-execution.service");
const dto_1 = require("./dto");
let AgentsController = class AgentsController {
    prisma;
    ai;
    audit;
    constructor(prisma, ai, audit) {
        this.prisma = prisma;
        this.ai = ai;
        this.audit = audit;
    }
    /** 1. GET ai-team/agents — list with last-run summary (count, last status). */
    async listAgents(user) {
        const agents = await this.prisma.agent.findMany({
            where: { organizationId: user.organizationId },
            orderBy: { createdAt: 'asc' },
        });
        const runCounts = await this.prisma.agentRun.groupBy({
            by: ['agentId'],
            _count: { _all: true },
            where: { organizationId: user.organizationId },
        });
        const countByAgent = new Map(runCounts.map((r) => [r.agentId, r._count._all]));
        const items = await Promise.all(agents.map(async (a) => {
            const lastRun = await this.prisma.agentRun.findFirst({
                where: { organizationId: user.organizationId, agentId: a.id },
                orderBy: { startedAt: 'desc' },
                select: { id: true, status: true, startedAt: true, latencyMs: true, error: true },
            });
            return {
                id: a.id,
                key: a.key,
                name: a.name,
                nameAr: a.nameAr,
                purpose: a.purpose,
                model: a.model,
                enabled: a.enabled,
                requireApproval: a.requireApproval,
                toolPermissions: a.toolPermissions,
                runs: { count: countByAgent.get(a.id) ?? 0, lastStatus: lastRun?.status ?? null, lastRun: lastRun ?? null },
            };
        }));
        return (0, response_1.ok)({ items, total: items.length });
    }
    /** 2. GET ai-team/agents/:id — detail + runs (desc, take 20). */
    async getAgent(user, id) {
        const agent = await this.prisma.agent.findFirst({
            where: { id, organizationId: user.organizationId },
        });
        const runs = agent
            ? await this.prisma.agentRun.findMany({
                where: { organizationId: user.organizationId, agentId: id },
                orderBy: { startedAt: 'desc' },
                take: 20,
            })
            : [];
        return (0, response_1.ok)({ item: agent, runs });
    }
    /** 3. PATCH ai-team/agents/:id — settings mutation (FOUNDER_CEO/ADMIN only). */
    async updateAgent(user, id, dto) {
        const agent = await this.prisma.agent.findFirst({
            where: { id, organizationId: user.organizationId },
        });
        const data = {};
        if (dto.name !== undefined)
            data.name = dto.name;
        if (dto.purpose !== undefined)
            data.purpose = dto.purpose;
        if (dto.systemPrompt !== undefined)
            data.systemPrompt = dto.systemPrompt;
        if (dto.model !== undefined)
            data.model = dto.model;
        if (dto.providerKey !== undefined)
            data.providerKey = dto.providerKey;
        if (dto.enabled !== undefined)
            data.enabled = dto.enabled; // disabling takes immediate effect
        if (dto.requireApproval !== undefined)
            data.requireApproval = dto.requireApproval;
        if (dto.toolPermissions !== undefined)
            data.toolPermissions = dto.toolPermissions;
        const updated = agent ? await this.prisma.agent.update({ where: { id }, data }) : null;
        await this.audit.log({
            organizationId: user.organizationId,
            actorId: user.userId,
            actorLabel: user.email,
            action: 'AGENT_UPDATED',
            entity: 'Agent',
            entityId: id,
            meta: { changes: Object.keys(data), enabledNow: updated?.enabled ?? null },
        });
        return (0, response_1.ok)(updated);
    }
    /** 5. POST ai-team/agents/:id/runs — manual run ({input, idempotencyKey?}). */
    async runAgent(user, id, dto) {
        const agent = await this.prisma.agent.findFirst({
            where: { id, organizationId: user.organizationId },
            select: { key: true },
        });
        if (!agent)
            throw new common_1.NotFoundException({ code: 'AGENT_NOT_FOUND', message: 'AGENT_NOT_FOUND' });
        const run = await this.ai.executeAgent(user.organizationId, agent.key, dto.input, {
            triggeredBy: user.userId,
            idempotencyKey: dto.idempotencyKey,
        });
        return (0, response_1.ok)(run);
    }
};
exports.AgentsController = AgentsController;
__decorate([
    (0, common_1.Get)('agents'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AgentsController.prototype, "listAgents", null);
__decorate([
    (0, common_1.Get)('agents/:id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AgentsController.prototype, "getAgent", null);
__decorate([
    (0, common_1.Patch)('agents/:id'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.UpdateAgentDto]),
    __metadata("design:returntype", Promise)
], AgentsController.prototype, "updateAgent", null);
__decorate([
    (0, common_1.Post)('agents/:id/runs'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.ManualRunDto]),
    __metadata("design:returntype", Promise)
], AgentsController.prototype, "runAgent", null);
exports.AgentsController = AgentsController = __decorate([
    (0, swagger_1.ApiTags)('ai-team'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('ai-team'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ai_execution_service_1.AiExecutionService,
        audit_service_1.AuditService])
], AgentsController);
