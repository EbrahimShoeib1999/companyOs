import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CeoController } from './ceo.controller';
import { CeoService } from './ceo.service';

/**
 * CEO workspace module. Class name + file path are part of the module contract
 * (business.module.ts imports CeoModule from './team/ceo.module').
 */
@Module({
  imports: [AuditModule],
  controllers: [CeoController],
  providers: [CeoService],
  exports: [CeoService],
})
export class CeoModule {}
