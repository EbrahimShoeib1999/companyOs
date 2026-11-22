import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import { ok } from '../../common/response';
import type { AuthUser } from '../../common/auth-user';
import { PrismaService } from '../../prisma.service';
import { AiExecutionService } from './ai-execution.service';

class RunsListQuery {
  agentId?: string;
  status?: string;
  page?: string;
  pageSize?: string;
}

@ApiTags('ai-team')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ai-team')
export class RunsController {
  constructor(
    private prisma: PrismaService,
    private ai: AiExecutionService,
  ) {}

  /** 6. GET ai-team/runs?agentId=&status=&page= — global runs list (agent name included). */
  @Get('runs')
  async listRuns(@CurrentUser() user: AuthUser, @Query() query: RunsListQuery) {
    const page = Math.max(1, Number(query.page ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize ?? 20) || 20));
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (query.agentId) where.agentId = query.agentId;
    if (query.status) {
      const allowed = ['PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'AWAITING_APPROVAL'];
      if (allowed.includes(query.status)) where.status = query.status;
    }
    const [items, total] = await Promise.all([
      this.prisma.agentRun.findMany({
        where: where as never,
        orderBy: { startedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { agent: { select: { id: true, key: true, name: true } } },
      }),
      this.prisma.agentRun.count({ where: where as never }),
    ]);
    return ok({ items, total, page, pageSize });
  }

  /** 7. POST ai-team/runs/process-pending — WF-02 drain (PENDING lead-qualifier runs). */
  @Post('runs/process-pending')
  async processPending(@CurrentUser() user: AuthUser) {
    const res = await this.ai.consumePendingQualifications(user.organizationId);
    return ok(res);
  }

  /** 8. GET ai-team/settings — provider status (importability/config check only, no API call). */
  @Get('settings')
  async settings(@CurrentUser() user: AuthUser) {
    const provider = await this.ai.providerStatus();
    const agentCount = await this.prisma.agent.count({ where: { organizationId: user.organizationId } });
    return ok({ ...provider, agentCount, organizationId: user.organizationId });
  }

  /** 9. GET ai-team/health — live provider health check (safe, no secrets exposed). */
  @Get('health')
  async health() {
    const res = await this.ai.checkProviderHealth();
    return ok(res);
  }
}
