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
exports.KnowledgeService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma.service");
let KnowledgeService = class KnowledgeService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async listDocs(orgId, q) {
        const page = q.page ?? 1;
        const pageSize = q.pageSize ?? 20;
        const where = { organizationId: orgId };
        if (q.category)
            where.category = q.category;
        if (q.q) {
            where.OR = [
                { title: { contains: q.q, mode: 'insensitive' } },
                { body: { contains: q.q, mode: 'insensitive' } },
            ];
        }
        const [items, total] = await Promise.all([
            this.prisma.knowledgeDoc.findMany({
                where: where,
                orderBy: { updatedAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.knowledgeDoc.count({ where: where }),
        ]);
        return { items, total, page, pageSize };
    }
    async createDoc(orgId, dto) {
        return this.prisma.knowledgeDoc.create({
            data: {
                organizationId: orgId,
                title: dto.title,
                category: dto.category,
                body: dto.body ?? null,
                accessLevel: dto.accessLevel ?? 'COMPANY',
                version: 1,
            },
        });
    }
    async getDoc(orgId, id) {
        const doc = await this.prisma.knowledgeDoc.findFirst({ where: { id, organizationId: orgId } });
        if (!doc)
            throw new common_1.NotFoundException({ code: 'DOC_NOT_FOUND', message: 'DOC_NOT_FOUND' });
        return doc;
    }
    async updateDoc(orgId, id, dto) {
        const doc = await this.prisma.knowledgeDoc.findFirst({ where: { id, organizationId: orgId } });
        if (!doc)
            throw new common_1.NotFoundException({ code: 'DOC_NOT_FOUND', message: 'DOC_NOT_FOUND' });
        const data = {};
        if (dto.title !== undefined)
            data.title = dto.title;
        if (dto.category !== undefined)
            data.category = dto.category;
        if (dto.body !== undefined)
            data.body = dto.body;
        if (dto.accessLevel !== undefined)
            data.accessLevel = dto.accessLevel;
        const contentChanged = dto.title !== undefined || dto.body !== undefined || dto.category !== undefined;
        if (contentChanged)
            data.version = { increment: 1 }; // bump version on content change
        return this.prisma.knowledgeDoc.update({ where: { id }, data });
    }
    async deleteDoc(orgId, id) {
        const doc = await this.prisma.knowledgeDoc.findFirst({ where: { id, organizationId: orgId } });
        if (!doc)
            throw new common_1.NotFoundException({ code: 'DOC_NOT_FOUND', message: 'DOC_NOT_FOUND' });
        await this.prisma.knowledgeDoc.delete({ where: { id } });
        return { id, deleted: true };
    }
    /** GET knowledge/search?q= → docs + matched category counts. */
    async search(orgId, q) {
        const where = { organizationId: orgId };
        if (q.q) {
            where.OR = [
                { title: { contains: q.q, mode: 'insensitive' } },
                { body: { contains: q.q, mode: 'insensitive' } },
            ];
        }
        const [items, categoryCounts] = await Promise.all([
            this.prisma.knowledgeDoc.findMany({
                where: where,
                orderBy: { updatedAt: 'desc' },
                take: Math.min(100, q.pageSize ?? 50),
            }),
            this.prisma.knowledgeDoc.groupBy({
                by: ['category'],
                _count: { _all: true },
                where: where,
            }),
        ]);
        return {
            items,
            total: items.length,
            categories: categoryCounts
                .map((c) => ({ category: c.category, count: c._count._all }))
                .sort((a, b) => b.count - a.count),
        };
    }
};
exports.KnowledgeService = KnowledgeService;
exports.KnowledgeService = KnowledgeService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], KnowledgeService);
