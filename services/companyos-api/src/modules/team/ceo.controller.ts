import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import { Roles } from '../../common/decorators/roles';
import { ok } from '../../common/response';
import type { AuthUser } from '../../common/auth-user';
import { CeoService } from './ceo.service';
import { CreateDecisionDto, CreateGoalDto, ListGoalsDto, UpdateGoalDto } from './dto';

/**
 * CEO workspace — strategy (from Knowledge 'STRATEGY' docs), goals + real-data
 * progress, decision log. File path + class name kept per module contract
 * (team/ceo.module.ts, CeoModule); routes live under ceo/*.
 */
@ApiTags('ceo')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ceo')
export class CeoController {
  constructor(private ceo: CeoService) {}

  @Get('strategy')
  async strategy(@CurrentUser() user: AuthUser) {
    return ok(await this.ceo.strategy(user.organizationId));
  }

  @Get('goals/progress')
  async goalsProgress(@CurrentUser() user: AuthUser) {
    return ok(await this.ceo.goalsProgress(user.organizationId));
  }

  @Get('goals')
  async listGoals(@CurrentUser() user: AuthUser, @Query() q: ListGoalsDto) {
    return ok(await this.ceo.listGoals(user.organizationId, q.period));
  }

  @Post('goals')
  async createGoal(@CurrentUser() user: AuthUser, @Body() dto: CreateGoalDto) {
    return ok(await this.ceo.createGoal(user.organizationId, dto as never));
  }

  @Patch('goals/:id')
  async updateGoal(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateGoalDto) {
    return ok(await this.ceo.updateGoal(user.organizationId, id, dto as never));
  }

  @Delete('goals/:id')
  @Roles('FOUNDER_CEO', 'ADMIN')
  async deleteGoal(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.ceo.deleteGoal(user.organizationId, id));
  }

  @Get('decisions')
  async listDecisions(@CurrentUser() user: AuthUser) {
    return ok(await this.ceo.listDecisions(user.organizationId));
  }

  @Post('decisions')
  async createDecision(@CurrentUser() user: AuthUser, @Body() dto: CreateDecisionDto) {
    return ok(await this.ceo.createDecision(user.organizationId, user, dto as never));
  }

  @Delete('decisions/:id')
  @Roles('FOUNDER_CEO', 'ADMIN')
  async deleteDecision(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.ceo.deleteDecision(user.organizationId, user, id));
  }
}
