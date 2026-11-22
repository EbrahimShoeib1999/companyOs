import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

const AUDITED_PATH_PREFIX = '/api/v1';
const SKIP = ['/auth/login-history', '/audit', '/health', '/notifications'];

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: { log(entry: Record<string, unknown>): Promise<void> }) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest();
    const mutating = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method);
    const path = req.path || req.url || '';
    const shouldAudit =
      mutating &&
      path.startsWith(AUDITED_PATH_PREFIX) &&
      !SKIP.some((s) => path.includes(s)) &&
      !!req.user;

    if (!shouldAudit) return next.handle();

    return next.handle().pipe(
      tap(() => {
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
      }),
    );
  }
}
