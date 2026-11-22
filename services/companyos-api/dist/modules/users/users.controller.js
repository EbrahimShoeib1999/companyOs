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
exports.UsersController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const prisma_service_1 = require("../../prisma.service");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const response_1 = require("../../common/response");
let UsersController = class UsersController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async list(user) {
        const users = await this.prisma.user.findMany({
            where: { organizationId: user.organizationId },
            select: {
                id: true, email: true, name: true, nameAr: true, role: true,
                isActive: true, isDemo: true, lastLoginAt: true, locale: true,
                department: { select: { id: true, name: true, nameAr: true } },
            },
            orderBy: { createdAt: 'asc' },
        });
        return (0, response_1.ok)({ items: users });
    }
    async departments(user) {
        const items = await this.prisma.department.findMany({
            where: { organizationId: user.organizationId },
            include: { users: { select: { id: true, name: true, role: true } } },
            orderBy: { name: 'asc' },
        });
        return (0, response_1.ok)({ items });
    }
    async workload(user) {
        const users = await this.prisma.user.findMany({
            where: { organizationId: user.organizationId, isActive: true },
            select: {
                id: true, name: true, nameAr: true, role: true,
                tasks: { where: { status: { not: 'DONE' } }, select: { id: true, priority: true, dueAt: true } },
                ownedDeals: { where: { stage: { notIn: ['WON', 'LOST'] } }, select: { id: true, valueMinor: true } },
            },
        });
        return (0, response_1.ok)({
            items: users.map((u) => ({
                id: u.id, name: u.name, nameAr: u.nameAr, role: u.role,
                openTasks: u.tasks.length,
                urgentTasks: u.tasks.filter((t) => t.priority === 'URGENT' || t.priority === 'HIGH').length,
                openDeals: u.ownedDeals.length,
                pipelineMinor: u.ownedDeals.reduce((s, d) => s + d.valueMinor, 0),
            })),
        });
    }
};
exports.UsersController = UsersController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('departments'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "departments", null);
__decorate([
    (0, common_1.Get)('workload'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "workload", null);
exports.UsersController = UsersController = __decorate([
    (0, swagger_1.ApiTags)('users'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('users'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], UsersController);
