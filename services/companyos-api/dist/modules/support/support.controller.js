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
exports.SupportController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const response_1 = require("../../common/response");
const support_service_1 = require("./support.service");
const dto_1 = require("./dto");
let SupportController = class SupportController {
    support;
    constructor(support) {
        this.support = support;
    }
    async list(user, q) {
        return (0, response_1.ok)(await this.support.list(user.organizationId, q));
    }
    async create(user, dto) {
        return (0, response_1.ok)(await this.support.create(user.organizationId, dto));
    }
    async detail(user, id) {
        return (0, response_1.ok)(await this.support.detail(user.organizationId, id));
    }
    async addMessage(user, id, dto) {
        const message = await this.support.addMessage(user.organizationId, id, {
            ...dto,
            authorName: dto.authorName ?? user.name,
        });
        return (0, response_1.ok)(message);
    }
    async update(user, id, dto) {
        return (0, response_1.ok)(await this.support.update(user.organizationId, user, id, dto));
    }
};
exports.SupportController = SupportController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.ListTicketsDto]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.CreateTicketDto]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "detail", null);
__decorate([
    (0, common_1.Post)(':id/messages'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.CreateTicketMessageDto]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "addMessage", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.UpdateTicketDto]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "update", null);
exports.SupportController = SupportController = __decorate([
    (0, swagger_1.ApiTags)('support'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('support/tickets'),
    __metadata("design:paramtypes", [support_service_1.SupportService])
], SupportController);
