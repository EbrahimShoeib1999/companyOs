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
exports.ContentController = exports.CampaignsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const roles_1 = require("../../common/decorators/roles");
const response_1 = require("../../common/response");
const marketing_service_1 = require("./marketing.service");
const dto_1 = require("./dto");
let CampaignsController = class CampaignsController {
    marketing;
    constructor(marketing) {
        this.marketing = marketing;
    }
    async list(user, q) {
        return (0, response_1.ok)(await this.marketing.listCampaigns(user.organizationId, q));
    }
    async create(user, dto) {
        return (0, response_1.ok)(await this.marketing.createCampaign(user.organizationId, dto));
    }
    async detail(user, id) {
        return (0, response_1.ok)(await this.marketing.getCampaign(user.organizationId, id));
    }
    async update(user, id, dto) {
        return (0, response_1.ok)(await this.marketing.updateCampaign(user.organizationId, id, dto));
    }
};
exports.CampaignsController = CampaignsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.ListCampaignsDto]),
    __metadata("design:returntype", Promise)
], CampaignsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.CreateCampaignDto]),
    __metadata("design:returntype", Promise)
], CampaignsController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], CampaignsController.prototype, "detail", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.UpdateCampaignDto]),
    __metadata("design:returntype", Promise)
], CampaignsController.prototype, "update", null);
exports.CampaignsController = CampaignsController = __decorate([
    (0, swagger_1.ApiTags)('marketing'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('marketing/campaigns'),
    __metadata("design:paramtypes", [marketing_service_1.MarketingService])
], CampaignsController);
let ContentController = class ContentController {
    marketing;
    constructor(marketing) {
        this.marketing = marketing;
    }
    async list(user, q) {
        return (0, response_1.ok)(await this.marketing.listContent(user.organizationId, {
            status: q.status,
            channel: q.channel,
            campaignId: q.campaignId,
            page: Number(q.page ?? 1) || 1,
            pageSize: Number(q.pageSize ?? 20) || 20,
        }));
    }
    async create(user, dto) {
        return (0, response_1.ok)(await this.marketing.createContent(user.organizationId, dto));
    }
    async update(user, id, dto) {
        return (0, response_1.ok)(await this.marketing.updateContent(user.organizationId, id, dto));
    }
    async submitReview(user, id) {
        return (0, response_1.ok)(await this.marketing.submitForReview(user.organizationId, id));
    }
    async approve(user, id) {
        return (0, response_1.ok)(await this.marketing.approveContent(user.organizationId, id));
    }
    async publish(user, id) {
        return (0, response_1.ok)(await this.marketing.publishContent(user.organizationId, id));
    }
};
exports.ContentController = ContentController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.ListContentQuery]),
    __metadata("design:returntype", Promise)
], ContentController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, dto_1.CreateContentDto]),
    __metadata("design:returntype", Promise)
], ContentController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, dto_1.UpdateContentDto]),
    __metadata("design:returntype", Promise)
], ContentController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':id/submit-review'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ContentController.prototype, "submitReview", null);
__decorate([
    (0, common_1.Post)(':id/approve'),
    (0, roles_1.Roles)('MARKETING_MANAGER', 'FOUNDER_CEO', 'ADMIN'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ContentController.prototype, "approve", null);
__decorate([
    (0, common_1.Post)(':id/publish'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ContentController.prototype, "publish", null);
exports.ContentController = ContentController = __decorate([
    (0, swagger_1.ApiTags)('marketing'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('marketing/content'),
    __metadata("design:paramtypes", [marketing_service_1.MarketingService])
], ContentController);
