import { Body, Controller, Get, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import { Roles } from '../../common/decorators/roles';
import { ok } from '../../common/response';
import type { AuthUser } from '../../common/auth-user';
import { PrismaService } from '../../prisma.service';
import { AuditService } from '../audit/audit.service';
import { AiExecutionService } from './ai-execution.service';
import { ManualRunDto, UpdateAgentDto } from './dto';

@ApiTags('ai-team')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ai-team')
export class AgentsController {
  constructor(
    private prisma: PrismaService,
    private ai: AiExecutionService,
    private audit: AuditService,
  ) {}

  /** 1. GET ai-team/agents — list with last-run summary (count, last status). */
  @Get('agents')
  async listAgents(@CurrentUser() user: AuthUser) {
    const agents = await this.prisma.agent.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: 'asc' },
    });
    const runCounts = await this.prisma.agentRun.groupBy({
      by: ['agentId'],
      _count: { _all: true },
      where: { organizationId: user.organizationId },
    });
    const countByAgent = new Map(runCounts.map((r) => [r.agentId, r._count._all]));
    const items = await Promise.all(
      agents.map(async (a) => {
        const lastRun = await this.prisma.agentRun.findFirst({
          where: { organizationId: user.organizationId, agentId: a.id },
          orderBy: { startedAt: 'desc' },
          select: { id: true, status: true, startedAt: true, latencyMs: true, error: true },
        });
        return {
          id: a.id,
          key: a.key,
          name: a.name,
          nameAr: a.nameAr,
          purpose: a.purpose,
          model: a.model,
          enabled: a.enabled,
          requireApproval: a.requireApproval,
          toolPermissions: a.toolPermissions,
          runs: { count: countByAgent.get(a.id) ?? 0, lastStatus: lastRun?.status ?? null, lastRun: lastRun ?? null },
        };
      }),
    );
    return ok({ items, total: items.length });
  }

  /** 2. GET ai-team/agents/:id — detail + runs (desc, take 20). */
  @Get('agents/:id')
  async getAgent(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const agent = await this.prisma.agent.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    const runs = agent
      ? await this.prisma.agentRun.findMany({
          where: { organizationId: user.organizationId, agentId: id },
          orderBy: { startedAt: 'desc' },
          take: 20,
        })
      : [];
    return ok({ item: agent, runs });
  }

  /** 3. PATCH ai-team/agents/:id — settings mutation (FOUNDER_CEO/ADMIN only). */
  @Patch('agents/:id')
  @Roles('FOUNDER_CEO', 'ADMIN')
  async updateAgent(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateAgentDto) {
    const agent = await this.prisma.agent.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    const data: Record<string, unknown> = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.purpose !== undefined) data.purpose = dto.purpose;
    if (dto.systemPrompt !== undefined) data.systemPrompt = dto.systemPrompt;
    if (dto.model !== undefined) data.model = dto.model;
    if (dto.providerKey !== undefined) data.providerKey = dto.providerKey;
    if (dto.enabled !== undefined) data.enabled = dto.enabled; // disabling takes immediate effect
    if (dto.requireApproval !== undefined) data.requireApproval = dto.requireApproval;
    if (dto.toolPermissions !== undefined) data.toolPermissions = dto.toolPermissions;
    const updated = agent ? await this.prisma.agent.update({ where: { id }, data }) : null;
    await this.audit.log({
      organizationId: user.organizationId,
      actorId: user.userId,
      actorLabel: user.email,
      action: 'AGENT_UPDATED',
      entity: 'Agent',
      entityId: id,
      meta: { changes: Object.keys(data), enabledNow: updated?.enabled ?? null },
    });
    return ok(updated);
  }

  /** 5. POST ai-team/agents/:id/runs — manual run ({input, idempotencyKey?}). */
  @Post('agents/:id/runs')
  async runAgent(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ManualRunDto) {
    const agent = await this.prisma.agent.findFirst({
      where: { id, organizationId: user.organizationId },
      select: { key: true },
    });
    if (!agent) throw new NotFoundException({ code: 'AGENT_NOT_FOUND', message: 'AGENT_NOT_FOUND' });
    const run = await this.ai.executeAgent(user.organizationId, agent.key, dto.input, {
      triggeredBy: user.userId,
      idempotencyKey: dto.idempotencyKey,
    });
    return ok(run);
  }
}
