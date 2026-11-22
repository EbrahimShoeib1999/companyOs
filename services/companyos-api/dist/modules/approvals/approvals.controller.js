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
exports.ApprovalsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const roles_1 = require("../../common/decorators/roles");
const response_1 = require("../../common/response");
const approvals_service_1 = require("./approvals.service");
const dto_1 = require("./dto");
let ApprovalsController = class ApprovalsController {
    approvals;
    constructor(approvals) {
        this.approvals = approvals;
    }
    /** 1. GET approvals?status=PENDING&type=&page= — newest first. */
    async list(user, q) {
        const res = await this.approvals.list(user.organizationId, {
            status: q.status,
            type: q.type,
            page: q.page,
            pageSize: q.pageSize,
        });
        return (0, response_1.ok)(res);
    }
    /** 3. POST approvals — create (internal workflows; open to authenticated users for demo/ops). */
    async create(user, dto) {
        const approval = await this.approvals.create(user.organizationId, user, dto);
        return (0, response_1.ok)(approval);
    }
    /** 2. POST approvals/:id/decide — FOUNDER_CEO/ADMIN only. */
    async decide(user, id, dto) {
        const approval = await this.approvals.decide(user.organizationId, user, id, dto);
        return (0, response_1.ok)(approval);
    }
};
exports.ApprovalsController = ApprovalsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.ListApprovalsDto]),
    __metadata("design:returntype", Promise)
], ApprovalsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.CreateApprovalDto]),
    __metadata("design:returntype", Promise)
], ApprovalsController.prototype, "create", null);
__decorate([
    (0, common_1.Post)(':id/decide'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.DecideApprovalDto]),
    __metadata("design:returntype", Promise)
], ApprovalsController.prototype, "decide", null);
exports.ApprovalsController = ApprovalsController = __decorate([
    (0, swagger_1.ApiTags)('approvals'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('approvals'),
    __metadata("design:paramtypes", [approvals_service_1.ApprovalsService])
], ApprovalsController);
