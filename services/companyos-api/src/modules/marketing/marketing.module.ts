import { Module } from '@nestjs/common';
import { CampaignsController, ContentController } from './marketing.controller';
import { MarketingService } from './marketing.service';

/** Marketing — campaigns + content pipeline (DRAFT → IN_REVIEW → APPROVED → PUBLISHED). */
@Module({
  controllers: [CampaignsController, ContentController],
  providers: [MarketingService],
  exports: [MarketingService],
})
export class MarketingModule {}
