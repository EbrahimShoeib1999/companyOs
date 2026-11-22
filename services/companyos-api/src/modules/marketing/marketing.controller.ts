import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import { Roles } from '../../common/decorators/roles';
import { ok } from '../../common/response';
import type { AuthUser } from '../../common/auth-user';
import { MarketingService } from './marketing.service';
import {
  CreateCampaignDto,
  CreateContentDto,
  ListCampaignsDto,
  ListContentQuery,
  UpdateCampaignDto,
  UpdateContentDto,
} from './dto';

@ApiTags('marketing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('marketing/campaigns')
export class CampaignsController {
  constructor(private marketing: MarketingService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() q: ListCampaignsDto) {
    return ok(await this.marketing.listCampaigns(user.organizationId, q));
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateCampaignDto) {
    return ok(await this.marketing.createCampaign(user.organizationId, dto as never));
  }

  @Get(':id')
  async detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.marketing.getCampaign(user.organizationId, id));
  }

  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateCampaignDto) {
    return ok(await this.marketing.updateCampaign(user.organizationId, id, dto as never));
  }
}

@ApiTags('marketing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('marketing/content')
export class ContentController {
  constructor(private marketing: MarketingService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() q: ListContentQuery) {
    return ok(
      await this.marketing.listContent(user.organizationId, {
        status: q.status,
        channel: q.channel,
        campaignId: q.campaignId,
        page: Number(q.page ?? 1) || 1,
        pageSize: Number(q.pageSize ?? 20) || 20,
      }),
    );
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateContentDto) {
    return ok(await this.marketing.createContent(user.organizationId, dto as never));
  }

  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateContentDto) {
    return ok(await this.marketing.updateContent(user.organizationId, id, dto as never));
  }

  @Post(':id/submit-review')
  async submitReview(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.marketing.submitForReview(user.organizationId, id));
  }

  @Post(':id/approve')
  @Roles('MARKETING_MANAGER', 'FOUNDER_CEO', 'ADMIN')
  async approve(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.marketing.approveContent(user.organizationId, id));
  }

  @Post(':id/publish')
  async publish(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.marketing.publishContent(user.organizationId, id));
  }
}

