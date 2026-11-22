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
exports.CeoController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const roles_1 = require("../../common/decorators/roles");
const response_1 = require("../../common/response");
const ceo_service_1 = require("./ceo.service");
const dto_1 = require("./dto");
/**
 * CEO workspace — strategy (from Knowledge 'STRATEGY' docs), goals + real-data
 * progress, decision log. File path + class name kept per module contract
 * (team/ceo.module.ts, CeoModule); routes live under ceo/*.
 */
let CeoController = class CeoController {
    ceo;
    constructor(ceo) {
        this.ceo = ceo;
    }
    async strategy(user) {
        return (0, response_1.ok)(await this.ceo.strategy(user.organizationId));
    }
    async goalsProgress(user) {
        return (0, response_1.ok)(await this.ceo.goalsProgress(user.organizationId));
    }
    async listGoals(user, q) {
        return (0, response_1.ok)(await this.ceo.listGoals(user.organizationId, q.period));
    }
    async createGoal(user, dto) {
        return (0, response_1.ok)(await this.ceo.createGoal(user.organizationId, dto));
    }
    async updateGoal(user, id, dto) {
        return (0, response_1.ok)(await this.ceo.updateGoal(user.organizationId, id, dto));
    }
    async deleteGoal(user, id) {
        return (0, response_1.ok)(await this.ceo.deleteGoal(user.organizationId, id));
    }
    async listDecisions(user) {
        return (0, response_1.ok)(await this.ceo.listDecisions(user.organizationId));
    }
    async createDecision(user, dto) {
        return (0, response_1.ok)(await this.ceo.createDecision(user.organizationId, user, dto));
    }
    async deleteDecision(user, id) {
        return (0, response_1.ok)(await this.ceo.deleteDecision(user.organizationId, user, id));
    }
};
exports.CeoController = CeoController;
__decorate([
    (0, common_1.Get)('strategy'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], CeoController.prototype, "strategy", null);
__decorate([
    (0, common_1.Get)('goals/progress'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], CeoController.prototype, "goalsProgress", null);
__decorate([
    (0, common_1.Get)('goals'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.ListGoalsDto]),
    __metadata("design:returntype", Promise)
], CeoController.prototype, "listGoals", null);
__decorate([
    (0, common_1.Post)('goals'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.CreateGoalDto]),
    __metadata("design:returntype", Promise)
], CeoController.prototype, "createGoal", null);
__decorate([
    (0, common_1.Patch)('goals/:id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.UpdateGoalDto]),
    __metadata("design:returntype", Promise)
], CeoController.prototype, "updateGoal", null);
__decorate([
    (0, common_1.Delete)('goals/:id'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], CeoController.prototype, "deleteGoal", null);
__decorate([
    (0, common_1.Get)('decisions'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], CeoController.prototype, "listDecisions", null);
__decorate([
    (0, common_1.Post)('decisions'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.CreateDecisionDto]),
    __metadata("design:returntype", Promise)
], CeoController.prototype, "createDecision", null);
__decorate([
    (0, common_1.Delete)('decisions/:id'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], CeoController.prototype, "deleteDecision", null);
exports.CeoController = CeoController = __decorate([
    (0, swagger_1.ApiTags)('ceo'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('ceo'),
    __metadata("design:paramtypes", [ceo_service_1.CeoService])
], CeoController);
