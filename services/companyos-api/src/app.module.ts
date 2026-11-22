import { Module, ValidationError, ValidationPipe, BadRequestException } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { UsersModule } from './modules/users/users.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuditService } from './modules/audit/audit.service';
import { BusinessModule } from './modules/business.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { AuditInterceptor } from './common/interceptors/audit.interceptor';
import { PrismaModule } from './prisma.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    HealthModule,
    UsersModule,
    AuditModule,
    BusinessModule,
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
export class AppModule {}
