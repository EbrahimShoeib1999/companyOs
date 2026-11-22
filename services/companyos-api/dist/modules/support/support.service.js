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
exports.SupportService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma.service");
const audit_service_1 = require("../audit/audit.service");
let SupportService = class SupportService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async list(orgId, q) {
        const page = q.page ?? 1;
        const pageSize = q.pageSize ?? 20;
        const where = { organizationId: orgId };
        if (q.status)
            where.status = q.status;
        if (q.priority)
            where.priority = q.priority;
        if (q.clientId)
            where.clientId = q.clientId;
        if (q.q)
            where.subject = { contains: q.q, mode: 'insensitive' };
        const [items, total, openCount] = await Promise.all([
            this.prisma.supportTicket.findMany({
                where: where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
                include: { client: { include: { company: { select: { id: true, name: true } } } }, _count: { select: { messages: true } } },
            }),
            this.prisma.supportTicket.count({ where: where }),
            this.prisma.supportTicket.count({ where: { organizationId: orgId, status: { in: ['OPEN', 'PENDING'] } } }),
        ]);
        return { items, total, page, pageSize, openCount };
    }
    async create(orgId, dto) {
        // number = TCK-{year}-{seq}: org ticket count + 1 (retry on rare unique collision)
        const year = new Date().getFullYear();
        let number = '';
        for (let attempt = 0; attempt < 5; attempt++) {
            const count = await this.prisma.supportTicket.count({ where: { organizationId: orgId } });
            number = `TCK-${year}-${String(count + 1).padStart(4, '0')}`;
            const exists = await this.prisma.supportTicket.findFirst({ where: { organizationId: orgId, number } });
            if (!exists)
                break;
            await new Promise((r) => setTimeout(r, 25));
        }
        return this.prisma.supportTicket.create({
            data: {
                organizationId: orgId,
                number,
                subject: dto.subject,
                clientId: dto.clientId ?? null,
                priority: dto.priority ?? 'MEDIUM',
                slaDueAt: dto.slaDueAt ? new Date(dto.slaDueAt) : null,
            },
        });
    }
    async detail(orgId, id) {
        const ticket = await this.prisma.supportTicket.findFirst({
            where: { id, organizationId: orgId },
            include: { client: { include: { company: { select: { id: true, name: true } } } } },
        });
        if (!ticket)
            throw new common_1.NotFoundException({ code: 'TICKET_NOT_FOUND', message: 'TICKET_NOT_FOUND' });
        const messages = await this.prisma.ticketMessage.findMany({
            where: { ticketId: id },
            orderBy: { createdAt: 'asc' },
        });
        return { ...ticket, messages };
    }
    async addMessage(orgId, id, dto) {
        const ticket = await this.prisma.supportTicket.findFirst({ where: { id, organizationId: orgId } });
        if (!ticket)
            throw new common_1.NotFoundException({ code: 'TICKET_NOT_FOUND', message: 'TICKET_NOT_FOUND' });
        const authorType = ['USER', 'CLIENT', 'AI_DRAFT'].includes(dto.authorType ?? '')
            ? dto.authorType
            : 'USER';
        const message = await this.prisma.ticketMessage.create({
            data: {
                ticketId: id,
                authorType,
                authorName: dto.authorName ?? null,
                body: dto.body,
                internal: dto.internal ?? false,
            },
        });
        // A client/user reply re-opens a resolved/closed ticket (honest queue behaviour).
        if (authorType !== 'AI_DRAFT' && ['RESOLVED', 'CLOSED'].includes(ticket.status)) {
            await this.prisma.supportTicket.update({ where: { id }, data: { status: 'OPEN' } });
        }
        return message;
    }
    async update(orgId, actor, id, dto) {
        const ticket = await this.prisma.supportTicket.findFirst({ where: { id, organizationId: orgId } });
        if (!ticket)
            throw new common_1.NotFoundException({ code: 'TICKET_NOT_FOUND', message: 'TICKET_NOT_FOUND' });
        const data = {};
        if (dto.status)
            data.status = dto.status;
        if (dto.priority)
            data.priority = dto.priority;
        const updated = await this.prisma.supportTicket.update({ where: { id }, data });
        if (dto.status && ['RESOLVED', 'CLOSED'].includes(dto.status)) {
            await this.audit.log({
                organizationId: orgId,
                actorId: actor.userId,
                actorLabel: actor.email,
                action: `TICKET_${dto.status}`,
                entity: 'SupportTicket',
                entityId: id,
                meta: { from: ticket.status, to: dto.status, number: ticket.number },
            });
        }
        return updated;
    }
};
exports.SupportService = SupportService;
exports.SupportService = SupportService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], SupportService);
