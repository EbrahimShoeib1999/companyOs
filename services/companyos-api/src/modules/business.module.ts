import { Module } from '@nestjs/common';
import { CrmModule } from './crm/crm.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { FinanceModule } from './finance/finance.module';
import { AiTeamModule } from './ai-team/ai-team.module';
import { ApprovalsModule } from './approvals/approvals.module';
import { WorkflowsModule } from './workflows/workflows.module';
import { MarketingModule } from './marketing/marketing.module';
import { SupportModule } from './support/support.module';
import { KnowledgeModule } from './knowledge/knowledge.module';
import { CeoModule } from './team/ceo.module';

/** All business modules. Each module folder is owned end-to-end by its team. */
@Module({
  imports: [
    CrmModule,
    DashboardModule,
    FinanceModule,
    AiTeamModule,
    ApprovalsModule,
    WorkflowsModule,
    MarketingModule,
    SupportModule,
    KnowledgeModule,
    CeoModule,
  ],
})
export class BusinessModule {}
