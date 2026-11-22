"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const auth_module_1 = require("./modules/auth/auth.module");
const health_module_1 = require("./modules/health/health.module");
const users_module_1 = require("./modules/users/users.module");
const audit_module_1 = require("./modules/audit/audit.module");
const audit_service_1 = require("./modules/audit/audit.service");
const business_module_1 = require("./modules/business.module");
const jwt_auth_guard_1 = require("./common/guards/jwt-auth.guard");
const roles_guard_1 = require("./common/guards/roles.guard");
const http_exception_filter_1 = require("./common/filters/http-exception.filter");
const audit_interceptor_1 = require("./common/interceptors/audit.interceptor");
const prisma_module_1 = require("./prisma.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            prisma_module_1.PrismaModule,
            auth_module_1.AuthModule,
            health_module_1.HealthModule,
            users_module_1.UsersModule,
            audit_module_1.AuditModule,
            business_module_1.BusinessModule,
        ],
        providers: [
            { provide: core_1.APP_GUARD, useFactory: () => new jwt_auth_guard_1.JwtAuthGuard() },
            { provide: core_1.APP_GUARD, useClass: roles_guard_1.RolesGuard },
            {
                provide: core_1.APP_INTERCEPTOR,
                useFactory: (audit) => new audit_interceptor_1.AuditInterceptor(audit),
                inject: [audit_service_1.AuditService],
            },
            {
                provide: core_1.APP_PIPE,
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
            { provide: core_1.APP_FILTER, useClass: http_exception_filter_1.AllExceptionsFilter },
        ],
    })
], AppModule);
