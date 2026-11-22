import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import type { AuthUser } from '../auth-user';

const PUBLIC_PATHS = ['/api/v1/auth/login', '/api/v1/health', '/api/v1/health/db', '/api/v1/webhooks/inbound-lead'];

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    if (PUBLIC_PATHS.includes(req.path)) return true;
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) throw new UnauthorizedException('MISSING_TOKEN');
    try {
      const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET || 'dev-secret') as AuthUser & { iat: number; exp: number };
      req.user = {
        userId: payload.userId,
        email: payload.email,
        role: payload.role,
        organizationId: payload.organizationId,
        name: payload.name,
      };
      return true;
    } catch {
      throw new UnauthorizedException('INVALID_TOKEN');
    }
  }
}
