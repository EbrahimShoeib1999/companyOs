import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import { Roles } from '../../common/decorators/roles';
import { ok } from '../../common/response';
import type { AuthUser } from '../../common/auth-user';
import { ApprovalsService } from './approvals.service';
import { CreateApprovalDto, DecideApprovalDto, ListApprovalsDto } from './dto';

@ApiTags('approvals')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('approvals')
export class ApprovalsController {
  constructor(private approvals: ApprovalsService) {}

  /** 1. GET approvals?status=PENDING&type=&page= — newest first. */
  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() q: ListApprovalsDto) {
    const res = await this.approvals.list(user.organizationId, {
      status: q.status,
      type: q.type,
      page: q.page,
      pageSize: q.pageSize,
    });
    return ok(res);
  }

  /** 3. POST approvals — create (internal workflows; open to authenticated users for demo/ops). */
  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateApprovalDto) {
    const approval = await this.approvals.create(user.organizationId, user, dto);
    return ok(approval);
  }

  /** 2. POST approvals/:id/decide — FOUNDER_CEO/ADMIN only. */
  @Post(':id/decide')
  @Roles('FOUNDER_CEO', 'ADMIN')
  async decide(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: DecideApprovalDto) {
    const approval = await this.approvals.decide(user.organizationId, user, id, dto);
    return ok(approval);
  }
}
