"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditInterceptor = void 0;
const common_1 = require("@nestjs/common");
const rxjs_1 = require("rxjs");
const AUDITED_PATH_PREFIX = '/api/v1';
const SKIP = ['/auth/login-history', '/audit', '/health', '/notifications'];
let AuditInterceptor = class AuditInterceptor {
    audit;
    constructor(audit) {
        this.audit = audit;
    }
    intercept(ctx, next) {
        const req = ctx.switchToHttp().getRequest();
        const mutating = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method);
        const path = req.path || req.url || '';
        const shouldAudit = mutating &&
            path.startsWith(AUDITED_PATH_PREFIX) &&
            !SKIP.some((s) => path.includes(s)) &&
            !!req.user;
        if (!shouldAudit)
            return next.handle();
        return next.handle().pipe((0, rxjs_1.tap)(() => {
            const entity = path.split('/')[3] || 'unknown';
            this.audit
                .log({
                organizationId: req.user.organizationId,
                actorId: req.user.userId,
                actorLabel: req.user.email,
                action: `${req.method} ${path}`,
                entity,
                entityId: (req.params && req.params.id) || null,
                meta: { bodyKeys: req.body ? Object.keys(req.body).slice(0, 10) : [] },
            })
                .catch(() => undefined);
        }));
    }
};
exports.AuditInterceptor = AuditInterceptor;
exports.AuditInterceptor = AuditInterceptor = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [Object])
], AuditInterceptor);
