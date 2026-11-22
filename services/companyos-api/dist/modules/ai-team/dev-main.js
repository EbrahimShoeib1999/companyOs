"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * DEV bootstrap for backend-platform modules (task 2-b) — port 4200.
 * Boots ONLY: PrismaModule (global) + AuditModule + AuthModule + modules owned by
 * agent 2-b (ai-team, approvals, workflows, marketing, support, knowledge, CEO).
 * The shared API on port 4000 must stay untouched.
 * Run: DATABASE_URL="postgresql://postgres@127.0.0.1:5433/companyos?schema=public" \
 *      bun src/modules/ai-team/dev-main.ts
 */
require("reflect-metadata");
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const core_2 = require("@nestjs/core");
const prisma_module_1 = require("../../prisma.module");
const audit_module_1 = require("../audit/audit.module");
const audit_service_1 = require("../audit/audit.service");
const auth_module_1 = require("../auth/auth.module");
const ai_team_module_1 = require("./ai-team.module");
const approvals_module_1 = require("../approvals/approvals.module");
const workflows_module_1 = require("../workflows/workflows.module");
const marketing_module_1 = require("../marketing/marketing.module");
const support_module_1 = require("../support/support.module");
const knowledge_module_1 = require("../knowledge/knowledge.module");
const ceo_module_1 = require("../team/ceo.module");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../../common/guards/roles.guard");
const http_exception_filter_1 = require("../../common/filters/http-exception.filter");
const audit_interceptor_1 = require("../../common/interceptors/audit.interceptor");
// Sandbox exports DATABASE_URL=file:... globally — dev-main always targets the local postgres.
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:')) {
    process.env.DATABASE_URL = 'postgresql://postgres@127.0.0.1:5433/companyos?schema=public';
}
let DevMainModule = class DevMainModule {
};
DevMainModule = __decorate([
    (0, common_1.Module)({
        imports: [
            prisma_module_1.PrismaModule,
            audit_module_1.AuditModule,
            auth_module_1.AuthModule,
            ai_team_module_1.AiTeamModule,
            approvals_module_1.ApprovalsModule,
            workflows_module_1.WorkflowsModule,
            marketing_module_1.MarketingModule,
            support_module_1.SupportModule,
            knowledge_module_1.KnowledgeModule,
            ceo_module_1.CeoModule,
        ],
        providers: [
            { provide: core_2.APP_GUARD, useFactory: () => new jwt_auth_guard_1.JwtAuthGuard() },
            { provide: core_2.APP_GUARD, useClass: roles_guard_1.RolesGuard },
            {
                provide: core_2.APP_INTERCEPTOR,
                useFactory: (audit) => new audit_interceptor_1.AuditInterceptor(audit),
                inject: [audit_service_1.AuditService],
            },
            {
                provide: core_2.APP_PIPE,
                useFactory: () => new common_1.ValidationPipe({
                    transform: true,
                    whitelist: true,
                    exceptionFactory: (errors) => new common_1.BadRequestException({
                        code: 'VALIDATION_ERROR',
                        message: errors
                            .map((e) => Object.values(e.constraints ?? {}).join(', '))
                            .filter(Boolean)
                            .join('; ') || 'Validation failed',
                    }),
                }),
            },
            { provide: core_2.APP_FILTER, useClass: http_exception_filter_1.AllExceptionsFilter },
        ],
    })
], DevMainModule);
async function bootstrap() {
    const app = await core_1.NestFactory.create(DevMainModule);
    app.setGlobalPrefix('api/v1');
    app.enableCors({ origin: true, credentials: true });
    const port = Number(process.env.DEV_PORT || 4200);
    await app.listen(port, '0.0.0.0');
    common_1.Logger.log(`[dev-main 2b] listening on http://127.0.0.1:${port}/api/v1`, 'Bootstrap');
}
void bootstrap();
