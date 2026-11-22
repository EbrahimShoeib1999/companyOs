import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../../common/auth-user';
import type { SupportTicket, TicketMessage } from '@prisma/client';

@Injectable()
export class SupportService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async list(
    orgId: string,
    q: { status?: string; priority?: string; clientId?: string; q?: string; page?: number; pageSize?: number },
  ) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Record<string, unknown> = { organizationId: orgId };
    if (q.status) where.status = q.status;
    if (q.priority) where.priority = q.priority;
    if (q.clientId) where.clientId = q.clientId;
    if (q.q) where.subject = { contains: q.q, mode: 'insensitive' };
    const [items, total, openCount] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where: where as never,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { client: { include: { company: { select: { id: true, name: true } } } }, _count: { select: { messages: true } } },
      }),
      this.prisma.supportTicket.count({ where: where as never }),
      this.prisma.supportTicket.count({ where: { organizationId: orgId, status: { in: ['OPEN', 'PENDING'] } as never } }),
    ]);
    return { items, total, page, pageSize, openCount };
  }

  async create(
    orgId: string,
    dto: { subject: string; clientId?: string; priority?: string; slaDueAt?: string },
  ): Promise<SupportTicket> {
    // number = TCK-{year}-{seq}: org ticket count + 1 (retry on rare unique collision)
    const year = new Date().getFullYear();
    let number = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      const count = await this.prisma.supportTicket.count({ where: { organizationId: orgId } });
      number = `TCK-${year}-${String(count + 1).padStart(4, '0')}`;
      const exists = await this.prisma.supportTicket.findFirst({ where: { organizationId: orgId, number } });
      if (!exists) break;
      await new Promise((r) => setTimeout(r, 25));
    }
    return this.prisma.supportTicket.create({
      data: {
        organizationId: orgId,
        number,
        subject: dto.subject,
        clientId: dto.clientId ?? null,
        priority: (dto.priority as SupportTicket['priority']) ?? 'MEDIUM',
        slaDueAt: dto.slaDueAt ? new Date(dto.slaDueAt) : null,
      },
    });
  }

  async detail(orgId: string, id: string) {
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id, organizationId: orgId },
      include: { client: { include: { company: { select: { id: true, name: true } } } } },
    });
    if (!ticket) throw new NotFoundException({ code: 'TICKET_NOT_FOUND', message: 'TICKET_NOT_FOUND' });
    const messages = await this.prisma.ticketMessage.findMany({
      where: { ticketId: id },
      orderBy: { createdAt: 'asc' },
    });
    return { ...ticket, messages };
  }

  async addMessage(
    orgId: string,
    id: string,
    dto: { body: string; internal?: boolean; authorName?: string; authorType?: string },
  ): Promise<TicketMessage> {
    const ticket = await this.prisma.supportTicket.findFirst({ where: { id, organizationId: orgId } });
    if (!ticket) throw new NotFoundException({ code: 'TICKET_NOT_FOUND', message: 'TICKET_NOT_FOUND' });
    const authorType = ['USER', 'CLIENT', 'AI_DRAFT'].includes(dto.authorType ?? '')
      ? (dto.authorType as string)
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

  async update(
    orgId: string,
    actor: AuthUser,
    id: string,
    dto: { status?: string; priority?: string },
  ): Promise<SupportTicket> {
    const ticket = await this.prisma.supportTicket.findFirst({ where: { id, organizationId: orgId } });
    if (!ticket) throw new NotFoundException({ code: 'TICKET_NOT_FOUND', message: 'TICKET_NOT_FOUND' });
    const data: Record<string, unknown> = {};
    if (dto.status) data.status = dto.status;
    if (dto.priority) data.priority = dto.priority;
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
}
