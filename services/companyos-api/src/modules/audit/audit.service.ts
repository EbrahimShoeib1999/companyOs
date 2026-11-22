import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async log(entry: {
    organizationId: string;
    actorId?: string | null;
    actorLabel?: string | null;
    action: string;
    entity: string;
    entityId?: string | null;
    meta?: unknown;
  }) {
    await this.prisma.auditLog.create({
      data: {
        organizationId: entry.organizationId,
        actorId: entry.actorId ?? null,
        actorLabel: entry.actorLabel ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        meta: (entry.meta as object) ?? undefined,
      },
    });
  }
}
