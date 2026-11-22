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
Object.defineProperty(exports, "__esModule", { value: true });
exports.MarketingService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma.service");
let MarketingService = class MarketingService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    // ─────────────────────────── campaigns ───────────────────────────
    async listCampaigns(orgId, q) {
        const page = q.page ?? 1;
        const pageSize = q.pageSize ?? 20;
        const where = { organizationId: orgId };
        if (q.q)
            where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { channel: { contains: q.q, mode: 'insensitive' } }];
        const [items, total] = await Promise.all([
            this.prisma.campaign.findMany({
                where: where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
                include: { _count: { select: { leads: true, contentItems: true } } },
            }),
            this.prisma.campaign.count({ where: where }),
        ]);
        return { items, total, page, pageSize };
    }
    async getCampaign(orgId, id) {
        const campaign = await this.prisma.campaign.findFirst({
            where: { id, organizationId: orgId },
            include: { _count: { select: { leads: true } }, contentItems: { orderBy: { createdAt: 'desc' } } },
        });
        if (!campaign)
            throw new common_1.NotFoundException({ code: 'CAMPAIGN_NOT_FOUND', message: 'CAMPAIGN_NOT_FOUND' });
        const { _count, contentItems, ...rest } = campaign;
        return { ...rest, leadsCount: _count.leads, contentItems };
    }
    async createCampaign(orgId, dto) {
        return this.prisma.campaign.create({
            data: {
                organizationId: orgId,
                name: dto.name,
                channel: dto.channel ?? null,
                budgetMinor: dto.budgetMinor ?? null,
                currency: dto.currency ?? 'EGP',
                utmSource: dto.utmSource ?? null,
                utmMedium: dto.utmMedium ?? null,
                utmCampaign: dto.utmCampaign ?? null,
                status: dto.status ?? 'ACTIVE',
                startsAt: dto.startsAt ?? null,
                endsAt: dto.endsAt ?? null,
            },
        });
    }
    async updateCampaign(orgId, id, dto) {
        const campaign = await this.prisma.campaign.findFirst({ where: { id, organizationId: orgId } });
        if (!campaign)
            throw new common_1.NotFoundException({ code: 'CAMPAIGN_NOT_FOUND', message: 'CAMPAIGN_NOT_FOUND' });
        const data = {};
        for (const k of ['name', 'channel', 'budgetMinor', 'status', 'startsAt', 'endsAt']) {
            if (dto[k] !== undefined)
                data[k] = dto[k];
        }
        return this.prisma.campaign.update({ where: { id }, data });
    }
    // ─────────────────────────── content items ───────────────────────────
    async listContent(orgId, q) {
        const page = q.page ?? 1;
        const pageSize = q.pageSize ?? 20;
        const where = { organizationId: orgId };
        if (q.status)
            where.status = q.status;
        if (q.channel)
            where.channel = q.channel;
        if (q.campaignId)
            where.campaignId = q.campaignId;
        const [items, total] = await Promise.all([
            this.prisma.contentItem.findMany({
                where: where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
                include: { campaign: { select: { id: true, name: true } } },
            }),
            this.prisma.contentItem.count({ where: where }),
        ]);
        return { items, total, page, pageSize };
    }
    async createContent(orgId, dto) {
        return this.prisma.contentItem.create({
            data: {
                organizationId: orgId,
                title: dto.title,
                channel: dto.channel,
                body: dto.body ?? null,
                bodyAr: dto.bodyAr ?? null,
                campaignId: dto.campaignId ?? null,
                status: 'DRAFT',
            },
        });
    }
    async updateContent(orgId, id, dto) {
        const item = await this.prisma.contentItem.findFirst({ where: { id, organizationId: orgId } });
        if (!item)
            throw new common_1.NotFoundException({ code: 'CONTENT_NOT_FOUND', message: 'CONTENT_NOT_FOUND' });
        const data = {};
        for (const k of ['title', 'channel', 'body', 'bodyAr', 'campaignId']) {
            if (dto[k] !== undefined)
                data[k] = dto[k];
        }
        return this.prisma.contentItem.update({ where: { id }, data });
    }
    async submitForReview(orgId, id) {
        const item = await this.mustFind(orgId, id);
        if (item.status !== 'DRAFT')
            throw new common_1.ConflictException({ code: 'INVALID_STATUS_TRANSITION', message: 'INVALID_STATUS_TRANSITION' });
        return this.prisma.contentItem.update({ where: { id }, data: { status: 'IN_REVIEW' } });
    }
    async approveContent(orgId, id) {
        const item = await this.mustFind(orgId, id);
        if (item.status !== 'IN_REVIEW')
            throw new common_1.ConflictException({ code: 'INVALID_STATUS_TRANSITION', message: 'INVALID_STATUS_TRANSITION' });
        return this.prisma.contentItem.update({ where: { id }, data: { status: 'APPROVED' } });
    }
    /**
     * Honest publishing: only allowed when a CONNECTED integration matches the channel.
     * No integration → 409 PUBLISHING_NOT_CONFIGURED (never fake-published).
     */
    async publishContent(orgId, id) {
        const item = await this.mustFind(orgId, id);
        if (item.status === 'PUBLISHED')
            throw new common_1.ConflictException({ code: 'ALREADY_PUBLISHED', message: 'ALREADY_PUBLISHED' });
        if (item.status !== 'APPROVED') {
            throw new common_1.ConflictException({ code: 'INVALID_STATUS_TRANSITION', message: 'INVALID_STATUS_TRANSITION' });
        }
        const key = item.channel.trim().toUpperCase();
        const integration = await this.prisma.integration.findFirst({
            where: { organizationId: orgId, key, status: 'CONNECTED' },
        });
        if (!integration) {
            throw new common_1.ConflictException({
                code: 'PUBLISHING_NOT_CONFIGURED',
                message: 'Connect the channel integration in Settings → Integrations; use export/manual publishing meanwhile',
                details: { channel: item.channel, requiredIntegrationKey: key, integrationStatus: 'DISCONNECTED' },
            });
        }
        return this.prisma.contentItem.update({
            where: { id },
            data: { status: 'PUBLISHED', publishAt: new Date() },
        });
    }
    async mustFind(orgId, id) {
        const item = await this.prisma.contentItem.findFirst({ where: { id, organizationId: orgId } });
        if (!item)
            throw new common_1.NotFoundException({ code: 'CONTENT_NOT_FOUND', message: 'CONTENT_NOT_FOUND' });
        return item;
    }
};
exports.MarketingService = MarketingService;
exports.MarketingService = MarketingService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], MarketingService);
