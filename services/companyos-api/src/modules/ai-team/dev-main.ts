/**
 * DEV bootstrap for backend-platform modules (task 2-b) — port 4200.
 * Boots ONLY: PrismaModule (global) + AuditModule + AuthModule + modules owned by
 * agent 2-b (ai-team, approvals, workflows, marketing, support, knowledge, CEO).
 * The shared API on port 4000 must stay untouched.
 * Run: DATABASE_URL="postgresql://postgres@127.0.0.1:5433/companyos?schema=public" \
 *      bun src/modules/ai-team/dev-main.ts
 */
import 'reflect-metadata';
import { BadRequestException, Logger, Module, ValidationError, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { PrismaModule } from '../../prisma.module';
import { AuditModule } from '../audit/audit.module';
import { AuditService } from '../audit/audit.service';
import { AuthModule } from '../auth/auth.module';
import { AiTeamModule } from './ai-team.module';
import { ApprovalsModule } from '../approvals/approvals.module';
import { WorkflowsModule } from '../workflows/workflows.module';
import { MarketingModule } from '../marketing/marketing.module';
import { SupportModule } from '../support/support.module';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { CeoModule } from '../team/ceo.module';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AllExceptionsFilter } from '../../common/filters/http-exception.filter';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';

// Sandbox exports DATABASE_URL=file:... globally — dev-main always targets the local postgres.
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:')) {
  process.env.DATABASE_URL = 'postgresql://postgres@127.0.0.1:5433/companyos?schema=public';
}

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    AuthModule,
    AiTeamModule,
    ApprovalsModule,
    WorkflowsModule,
    MarketingModule,
    SupportModule,
    KnowledgeModule,
    CeoModule,
  ],
  providers: [
    { provide: APP_GUARD, useFactory: () => new JwtAuthGuard() },
    { provide: APP_GUARD, useClass: RolesGuard },
    {
      provide: APP_INTERCEPTOR,
      useFactory: (audit: AuditService) => new AuditInterceptor(audit),
      inject: [AuditService],
    },
    {
      provide: APP_PIPE,
      useFactory: () =>
        new ValidationPipe({
          transform: true,
          whitelist: true,
          exceptionFactory: (errors: ValidationError[]) =>
            new BadRequestException({
              code: 'VALIDATION_ERROR',
              message:
                errors
                  .map((e) => Object.values(e.constraints ?? {}).join(', '))
                  .filter(Boolean)
                  .join('; ') || 'Validation failed',
            }),
        }),
    },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
class DevMainModule {}

async function bootstrap() {
  const app = await NestFactory.create(DevMainModule);
  app.setGlobalPrefix('api/v1');
  app.enableCors({ origin: true, credentials: true });
  const port = Number(process.env.DEV_PORT || 4200);
  await app.listen(port, '0.0.0.0');
  Logger.log(`[dev-main 2b] listening on http://127.0.0.1:${port}/api/v1`, 'Bootstrap');
}
void bootstrap();
