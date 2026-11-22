import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import type { KnowledgeDoc } from '@prisma/client';

@Injectable()
export class KnowledgeService {
  constructor(private prisma: PrismaService) {}

  async listDocs(
    orgId: string,
    q: { category?: string; q?: string; page?: number; pageSize?: number },
  ) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Record<string, unknown> = { organizationId: orgId };
    if (q.category) where.category = q.category;
    if (q.q) {
      where.OR = [
        { title: { contains: q.q, mode: 'insensitive' } },
        { body: { contains: q.q, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.knowledgeDoc.findMany({
        where: where as never,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.knowledgeDoc.count({ where: where as never }),
    ]);
    return { items, total, page, pageSize };
  }

  async createDoc(orgId: string, dto: { title: string; category: string; body?: string; accessLevel?: string }): Promise<KnowledgeDoc> {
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

  async getDoc(orgId: string, id: string): Promise<KnowledgeDoc> {
    const doc = await this.prisma.knowledgeDoc.findFirst({ where: { id, organizationId: orgId } });
    if (!doc) throw new NotFoundException({ code: 'DOC_NOT_FOUND', message: 'DOC_NOT_FOUND' });
    return doc;
  }

  async updateDoc(orgId: string, id: string, dto: { title?: string; category?: string; body?: string; accessLevel?: string }): Promise<KnowledgeDoc> {
    const doc = await this.prisma.knowledgeDoc.findFirst({ where: { id, organizationId: orgId } });
    if (!doc) throw new NotFoundException({ code: 'DOC_NOT_FOUND', message: 'DOC_NOT_FOUND' });
    const data: Record<string, unknown> = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.category !== undefined) data.category = dto.category;
    if (dto.body !== undefined) data.body = dto.body;
    if (dto.accessLevel !== undefined) data.accessLevel = dto.accessLevel;
    const contentChanged = dto.title !== undefined || dto.body !== undefined || dto.category !== undefined;
    if (contentChanged) data.version = { increment: 1 }; // bump version on content change
    return this.prisma.knowledgeDoc.update({ where: { id }, data });
  }

  async deleteDoc(orgId: string, id: string): Promise<{ id: string; deleted: true }> {
    const doc = await this.prisma.knowledgeDoc.findFirst({ where: { id, organizationId: orgId } });
    if (!doc) throw new NotFoundException({ code: 'DOC_NOT_FOUND', message: 'DOC_NOT_FOUND' });
    await this.prisma.knowledgeDoc.delete({ where: { id } });
    return { id, deleted: true };
  }

  /** GET knowledge/search?q= → docs + matched category counts. */
  async search(orgId: string, q: { q?: string; pageSize?: number }) {
    const where: Record<string, unknown> = { organizationId: orgId };
    if (q.q) {
      where.OR = [
        { title: { contains: q.q, mode: 'insensitive' } },
        { body: { contains: q.q, mode: 'insensitive' } },
      ];
    }
    const [items, categoryCounts] = await Promise.all([
      this.prisma.knowledgeDoc.findMany({
        where: where as never,
        orderBy: { updatedAt: 'desc' },
        take: Math.min(100, q.pageSize ?? 50),
      }),
      this.prisma.knowledgeDoc.groupBy({
        by: ['category'],
        _count: { _all: true },
        where: where as never,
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
}
