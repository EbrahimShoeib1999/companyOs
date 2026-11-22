import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AiExecutionService } from './ai-execution.service';
import { AgentsController } from './agents.controller';
import { RunsController } from './runs.controller';

/**
 * AiTeamModule — AI workforce: agents CRUD, run history, execution engine.
 * EXPORTS AiExecutionService per cross-module contract (used by WorkflowsModule).
 */
@Module({
  imports: [AuditModule],
  controllers: [AgentsController, RunsController],
  providers: [AiExecutionService],
  exports: [AiExecutionService],
})
export class AiTeamModule {}
