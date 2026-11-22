import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AiTeamModule } from '../ai-team/ai-team.module';
import { CrmModule } from '../crm/crm.module';
import { EmailModule } from '../email/email.module';
import { WorkflowsController } from './workflows.controller';
import { WorkflowsService } from './workflows.service';
import { WorkflowEngineService } from './workflow-engine.service';
import { WorkflowPlannerService } from './workflow-planner.service';
import { ArtifactService } from './artifact.service';
import { ProviderCapabilitiesService } from './provider-capabilities.service';
import { IntegrationsService } from './integrations.service';
import { ToolRegistryService } from './tools/tool-registry.service';
import {
  ResearchRetrievalTool,
  CampaignPlanningTool,
  CopywritingBriefTool,
  CreativeAssetSpecTool,
  ImageGeneratorTool,
  FlowVideoGeneratorTool,
  QualityReviewTool,
  MarketingContentSyncTool,
} from './tools/builtin-tools';

@Module({
  imports: [AuditModule, AiTeamModule, CrmModule, EmailModule],
  controllers: [WorkflowsController],
  providers: [
    WorkflowsService,
    WorkflowEngineService,
    WorkflowPlannerService,
    ArtifactService,
    ProviderCapabilitiesService,
    IntegrationsService,
    ToolRegistryService,
    // Built-in tools
    ResearchRetrievalTool,
    CampaignPlanningTool,
    CopywritingBriefTool,
    CreativeAssetSpecTool,
    ImageGeneratorTool,
    FlowVideoGeneratorTool,
    QualityReviewTool,
    MarketingContentSyncTool,
  ],
  exports: [
    WorkflowsService,
    WorkflowEngineService,
    WorkflowPlannerService,
    ArtifactService,
    ProviderCapabilitiesService,
    ToolRegistryService,
  ],
})
export class WorkflowsModule {}
