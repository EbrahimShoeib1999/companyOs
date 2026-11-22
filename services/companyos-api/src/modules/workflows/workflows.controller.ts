import { Body, Controller, Get, Headers, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import { ok } from '../../common/response';
import type { AuthUser } from '../../common/auth-user';
import { WorkflowsService } from './workflows.service';
import { WorkflowEngineService } from './workflow-engine.service';
import { ToolRegistryService } from './tools/tool-registry.service';
import { Roles } from '../../common/decorators/roles';
import { ArtifactService } from './artifact.service';
import { ProviderCapabilitiesService } from './provider-capabilities.service';
import { IntegrationsService } from './integrations.service';
import { PatchWorkflowDto, TriggerWorkflowDto, WorkflowRunsQuery, PlanAndExecuteDto, PauseRunDto } from './dto';

@ApiTags('workflows')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class WorkflowsController {
  constructor(
    private workflows: WorkflowsService,
    private engine: WorkflowEngineService,
    private tools: ToolRegistryService,
    private artifacts: ArtifactService,
    private capabilities: ProviderCapabilitiesService,
    private integrationsSvc: IntegrationsService,
  ) {}

  /** 1. GET workflows — definitions + last run per workflow. */
  @Get('workflows')
  async list(@CurrentUser() user: AuthUser) {
    return ok(await this.workflows.listWorkflows(user.organizationId));
  }

  /** 2. GET workflows/tools — list available native tools and their configuration status. */
  @Get('workflows/tools')
  async listTools() {
    return ok(await this.tools.listTools());
  }

  /** 3. GET workflows/integrations — real channel catalog + credential presence + AI provider check. */
  @Get('workflows/integrations')
  async integrations(@CurrentUser() user: AuthUser) {
    return ok(await this.integrationsSvc.list(user.organizationId));
  }

  /** 3a2. PATCH workflows/integrations/:key — save NON-SECRET operator config (CEO/ADMIN). Never enables sending. */
  @Patch('workflows/integrations/:key')
  @Roles('FOUNDER_CEO', 'ADMIN')
  async patchIntegration(
    @CurrentUser() user: AuthUser,
    @Param('key') key: string,
    @Body() body: Record<string, unknown>,
  ) {
    return ok(await this.integrationsSvc.updateConfig(user.organizationId, user, key, body ?? {}));
  }

  /** 3a3. POST workflows/integrations/:key/test — REAL connection test. Marks CONNECTED only on genuine success. */
  @Post('workflows/integrations/:key/test')
  @Roles('FOUNDER_CEO', 'ADMIN')
  async testIntegration(@CurrentUser() user: AuthUser, @Param('key') key: string) {
    return ok(await this.integrationsSvc.test(user.organizationId, user, key));
  }

  /** 3b. GET workflows/provider-capabilities — evidence-backed hybrid AI capability matrix (Mission 10). No secrets. */
  @Get('workflows/provider-capabilities')
  async providerCapabilities() {
    return ok(await this.capabilities.capabilities());
  }

  /** 4. POST workflows/plan-and-execute — Natural language CEO command decomposition and autonomous DAG execution. */
  @Post('workflows/plan-and-execute')
  async planAndExecute(
    @CurrentUser() user: AuthUser,
    @Body() dto: PlanAndExecuteDto,
    @Headers('x-idempotency-key') idempotencyKey?: string,
  ) {
    const result = await this.engine.planAndExecute({
      organizationId: user.organizationId,
      userId: user.userId,
      userRole: user.role,
      prompt: dto.prompt,
      idempotencyKey,
    });
    return ok(result);
  }

  /** 4b. GET workflows/runs/:id — full run detail: plan, tasks, artifacts, approvals, events. */
  @Get('workflows/runs/:id')
  async runDetail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.engine.getRunDetail(user.organizationId, id));
  }

  /** 4c. POST workflows/runs/:id/pause — safe pause; running tasks finish, none new start. */
  @Post('workflows/runs/:id/pause')
  async pauseRun(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body?: PauseRunDto) {
    return ok(await this.engine.pauseRun(user.organizationId, id, body?.reason));
  }

  /** 4d. POST workflows/runs/:id/resume — resumes a PAUSED run. */
  @Post('workflows/runs/:id/resume')
  async resumeRun(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.engine.resumeRun(user.organizationId, id));
  }

  /** 5. GET workflows/artifacts/:id — secure artifact download/preview with directory traversal checks. */
  @Get('workflows/artifacts/:id')
  async getArtifact(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.artifacts.getArtifact(user.organizationId, id));
  }

  /** 6. GET workflows/runs/:id/artifacts — list artifacts generated in a specific workflow run. */
  @Get('workflows/runs/:id/artifacts')
  async runArtifacts(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.artifacts.listByWorkflowRun(user.organizationId, id));
  }

  /** 7. POST workflows/runs/:id/cancel — cancels a running workflow. */
  @Post('workflows/runs/:id/cancel')
  async cancelRun(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body?: { reason?: string }) {
    return ok(await this.engine.cancelRun(user.organizationId, id, body?.reason));
  }

  /** 8. GET workflows/:id — detail + runs (take 20). */
  @Get('workflows/:id')
  async detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.workflows.getWorkflow(user.organizationId, id));
  }

  /** 9. PATCH workflows/:id — enabled toggle + description (audited). */
  @Patch('workflows/:id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: PatchWorkflowDto) {
    return ok(await this.workflows.updateWorkflow(user.organizationId, user, id, dto));
  }

  /** 10. GET workflow-runs?workflowKey=&status=&page= — global runs list. */
  @Get('workflow-runs')
  async runs(@CurrentUser() user: AuthUser, @Query() q: WorkflowRunsQuery) {
    return ok(await this.workflows.listRuns(user.organizationId, q));
  }

  /** 11. POST workflows/:key/trigger — idempotent execution (X-Idempotency-Key header). */
  @Post('workflows/:key/trigger')
  async trigger(
    @CurrentUser() user: AuthUser,
    @Param('key') key: string,
    @Body() dto: TriggerWorkflowDto,
    @Headers('x-idempotency-key') idempotencyKey?: string,
  ) {
    const res = await this.workflows.trigger(user.organizationId, user, key, dto, idempotencyKey);
    return ok(res);
  }
}
