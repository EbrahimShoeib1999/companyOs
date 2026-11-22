import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import type { AuthUser } from '../../common/auth-user';
import type { Campaign, ContentItem } from '@prisma/client';

@Injectable()
export class MarketingService {
  constructor(private prisma: PrismaService) {}

  // ─────────────────────────── campaigns ───────────────────────────

  async listCampaigns(orgId: string, q: { page?: number; pageSize?: number; q?: string }) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Record<string, unknown> = { organizationId: orgId };
    if (q.q) where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { channel: { contains: q.q, mode: 'insensitive' } }];
    const [items, total] = await Promise.all([
      this.prisma.campaign.findMany({
        where: where as never,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { _count: { select: { leads: true, contentItems: true } } },
      }),
      this.prisma.campaign.count({ where: where as never }),
    ]);
    return { items, total, page, pageSize };
  }

  async getCampaign(orgId: string, id: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id, organizationId: orgId },
      include: { _count: { select: { leads: true } }, contentItems: { orderBy: { createdAt: 'desc' } } },
    });
    if (!campaign) throw new NotFoundException({ code: 'CAMPAIGN_NOT_FOUND', message: 'CAMPAIGN_NOT_FOUND' });
    const { _count, contentItems, ...rest } = campaign;
    return { ...rest, leadsCount: _count.leads, contentItems };
  }

  async createCampaign(orgId: string, dto: Partial<Campaign>): Promise<Campaign> {
    return this.prisma.campaign.create({
      data: {
        organizationId: orgId,
        name: dto.name!,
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

  async updateCampaign(orgId: string, id: string, dto: Partial<Campaign>): Promise<Campaign> {
    const campaign = await this.prisma.campaign.findFirst({ where: { id, organizationId: orgId } });
    if (!campaign) throw new NotFoundException({ code: 'CAMPAIGN_NOT_FOUND', message: 'CAMPAIGN_NOT_FOUND' });
    const data: Record<string, unknown> = {};
    for (const k of ['name', 'channel', 'budgetMinor', 'status', 'startsAt', 'endsAt'] as const) {
      if (dto[k] !== undefined) data[k] = dto[k];
    }
    return this.prisma.campaign.update({ where: { id }, data });
  }

  // ─────────────────────────── content items ───────────────────────────

  async listContent(
    orgId: string,
    q: { status?: string; channel?: string; campaignId?: string; page?: number; pageSize?: number },
  ) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Record<string, unknown> = { organizationId: orgId };
    if (q.status) where.status = q.status;
    if (q.channel) where.channel = q.channel;
    if (q.campaignId) where.campaignId = q.campaignId;
    const [items, total] = await Promise.all([
      this.prisma.contentItem.findMany({
        where: where as never,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { campaign: { select: { id: true, name: true } } },
      }),
      this.prisma.contentItem.count({ where: where as never }),
    ]);
    return { items, total, page, pageSize };
  }

  async createContent(orgId: string, dto: Partial<ContentItem>): Promise<ContentItem> {
    return this.prisma.contentItem.create({
      data: {
        organizationId: orgId,
        title: dto.title!,
        channel: dto.channel!,
        body: dto.body ?? null,
        bodyAr: dto.bodyAr ?? null,
        campaignId: dto.campaignId ?? null,
        status: 'DRAFT',
      },
    });
  }

  async updateContent(orgId: string, id: string, dto: Partial<ContentItem>): Promise<ContentItem> {
    const item = await this.prisma.contentItem.findFirst({ where: { id, organizationId: orgId } });
    if (!item) throw new NotFoundException({ code: 'CONTENT_NOT_FOUND', message: 'CONTENT_NOT_FOUND' });
    const data: Record<string, unknown> = {};
    for (const k of ['title', 'channel', 'body', 'bodyAr', 'campaignId'] as const) {
      if (dto[k] !== undefined) data[k] = dto[k];
    }
    return this.prisma.contentItem.update({ where: { id }, data });
  }

  async submitForReview(orgId: string, id: string): Promise<ContentItem> {
    const item = await this.mustFind(orgId, id);
    if (item.status !== 'DRAFT') throw new ConflictException({ code: 'INVALID_STATUS_TRANSITION', message: 'INVALID_STATUS_TRANSITION' });
    return this.prisma.contentItem.update({ where: { id }, data: { status: 'IN_REVIEW' } });
  }

  async approveContent(orgId: string, id: string): Promise<ContentItem> {
    const item = await this.mustFind(orgId, id);
    if (item.status !== 'IN_REVIEW') throw new ConflictException({ code: 'INVALID_STATUS_TRANSITION', message: 'INVALID_STATUS_TRANSITION' });
    return this.prisma.contentItem.update({ where: { id }, data: { status: 'APPROVED' } });
  }

  /**
   * Honest publishing: only allowed when a CONNECTED integration matches the channel.
   * No integration → 409 PUBLISHING_NOT_CONFIGURED (never fake-published).
   */
  async publishContent(orgId: string, id: string): Promise<ContentItem> {
    const item = await this.mustFind(orgId, id);
    if (item.status === 'PUBLISHED') throw new ConflictException({ code: 'ALREADY_PUBLISHED', message: 'ALREADY_PUBLISHED' });
    if (item.status !== 'APPROVED') {
      throw new ConflictException({ code: 'INVALID_STATUS_TRANSITION', message: 'INVALID_STATUS_TRANSITION' });
    }
    const key = item.channel.trim().toUpperCase();
    const integration = await this.prisma.integration.findFirst({
      where: { organizationId: orgId, key, status: 'CONNECTED' },
    });
    if (!integration) {
      throw new ConflictException({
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

  private async mustFind(orgId: string, id: string): Promise<ContentItem> {
    const item = await this.prisma.contentItem.findFirst({ where: { id, organizationId: orgId } });
    if (!item) throw new NotFoundException({ code: 'CONTENT_NOT_FOUND', message: 'CONTENT_NOT_FOUND' });
    return item;
  }
}
