import { Module } from '@nestjs/common';
import { EmailService } from './email.service';

/**
 * EmailModule — the real outbound email adapter (SMTP via nodemailer).
 * Exported so WorkflowsModule (integration test) and ApprovalsModule (approval-bound send)
 * share one provider-isolated implementation. Provider logic stays out of the core engine.
 */
@Module({
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
