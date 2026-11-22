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
exports.RunsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const response_1 = require("../../common/response");
const prisma_service_1 = require("../../prisma.service");
const ai_execution_service_1 = require("./ai-execution.service");
class RunsListQuery {
    agentId;
    status;
    page;
    pageSize;
}
let RunsController = class RunsController {
    prisma;
    ai;
    constructor(prisma, ai) {
        this.prisma = prisma;
        this.ai = ai;
    }
    /** 6. GET ai-team/runs?agentId=&status=&page= — global runs list (agent name included). */
    async listRuns(user, query) {
        const page = Math.max(1, Number(query.page ?? 1) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(query.pageSize ?? 20) || 20));
        const where = { organizationId: user.organizationId };
        if (query.agentId)
            where.agentId = query.agentId;
        if (query.status) {
            const allowed = ['PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'AWAITING_APPROVAL'];
            if (allowed.includes(query.status))
                where.status = query.status;
        }
        const [items, total] = await Promise.all([
            this.prisma.agentRun.findMany({
                where: where,
                orderBy: { startedAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
                include: { agent: { select: { id: true, key: true, name: true } } },
            }),
            this.prisma.agentRun.count({ where: where }),
        ]);
        return (0, response_1.ok)({ items, total, page, pageSize });
    }
    /** 7. POST ai-team/runs/process-pending — WF-02 drain (PENDING lead-qualifier runs). */
    async processPending(user) {
        const res = await this.ai.consumePendingQualifications(user.organizationId);
        return (0, response_1.ok)(res);
    }
    /** 8. GET ai-team/settings — provider status (importability/config check only, no API call). */
    async settings(user) {
        const provider = await this.ai.providerStatus();
        const agentCount = await this.prisma.agent.count({ where: { organizationId: user.organizationId } });
        return (0, response_1.ok)({ ...provider, agentCount, organizationId: user.organizationId });
    }
    /** 9. GET ai-team/health — live provider health check (safe, no secrets exposed). */
    async health() {
        const res = await this.ai.checkProviderHealth();
        return (0, response_1.ok)(res);
    }
};
exports.RunsController = RunsController;
__decorate([
    (0, common_1.Get)('runs'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, RunsListQuery]),
    __metadata("design:returntype", Promise)
], RunsController.prototype, "listRuns", null);
__decorate([
    (0, common_1.Post)('runs/process-pending'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], RunsController.prototype, "processPending", null);
__decorate([
    (0, common_1.Get)('settings'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], RunsController.prototype, "settings", null);
__decorate([
    (0, common_1.Get)('health'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], RunsController.prototype, "health", null);
exports.RunsController = RunsController = __decorate([
    (0, swagger_1.ApiTags)('ai-team'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('ai-team'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        ai_execution_service_1.AiExecutionService])
], RunsController);
