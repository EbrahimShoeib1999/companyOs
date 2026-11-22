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
exports.DeliveryController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const prisma_service_1 = require("../../prisma.service");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const response_1 = require("../../common/response");
let DeliveryController = class DeliveryController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async listProjects(user) {
        const items = await this.prisma.project.findMany({
            where: { organizationId: user.organizationId },
            orderBy: { updatedAt: 'desc' },
            include: {
                client: { include: { company: { select: { name: true, nameAr: true } } } },
                deal: { select: { id: true, title: true } },
                tasks: { select: { id: true, status: true, priority: true, dueAt: true } },
                milestones: true,
            },
        });
        return (0, response_1.ok)({
            items: items.map((p) => ({
                ...p,
                tasksDone: p.tasks.filter((t) => t.status === 'DONE').length,
                tasksTotal: p.tasks.length,
            })),
        });
    }
    async project(user, id) {
        const project = await this.prisma.project.findFirst({
            where: { id, organizationId: user.organizationId },
            include: {
                client: { include: { company: true } },
                deal: { select: { id: true, title: true } },
                milestones: { orderBy: { dueAt: 'asc' } },
                tasks: { orderBy: [{ status: 'asc' }, { dueAt: 'asc' }], include: { assignee: { select: { id: true, name: true, nameAr: true } } } },
            },
        });
        if (!project)
            throw new common_1.NotFoundException('PROJECT_NOT_FOUND');
        return (0, response_1.ok)(project);
    }
    async listClients(user) {
        const items = await this.prisma.client.findMany({
            where: { organizationId: user.organizationId },
            orderBy: { createdAt: 'desc' },
            include: {
                company: { select: { name: true, nameAr: true, industry: true, country: true } },
                _count: { select: { projects: true, invoices: true, tickets: true } },
            },
        });
        return (0, response_1.ok)({ items });
    }
    async client(user, id) {
        const client = await this.prisma.client.findFirst({
            where: { id, organizationId: user.organizationId },
            include: {
                company: true,
                projects: { select: { id: true, name: true, status: true, progress: true, dueAt: true } },
                invoices: { select: { id: true, number: true, status: true, totalMinor: true, paidMinor: true, currency: true, dueAt: true }, orderBy: { issueAt: 'desc' }, take: 10 },
                tickets: { select: { id: true, number: true, subject: true, status: true, priority: true }, take: 10 },
            },
        });
        if (!client)
            throw new common_1.NotFoundException('CLIENT_NOT_FOUND');
        return (0, response_1.ok)(client);
    }
};
exports.DeliveryController = DeliveryController;
__decorate([
    (0, common_1.Get)('projects'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DeliveryController.prototype, "listProjects", null);
__decorate([
    (0, common_1.Get)('projects/:id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], DeliveryController.prototype, "project", null);
__decorate([
    (0, common_1.Get)('clients'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DeliveryController.prototype, "listClients", null);
__decorate([
    (0, common_1.Get)('clients/:id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], DeliveryController.prototype, "client", null);
exports.DeliveryController = DeliveryController = __decorate([
    (0, swagger_1.ApiTags)('delivery'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)(),
    __param(0, (0, common_1.Inject)(prisma_service_1.PrismaService)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], DeliveryController);
