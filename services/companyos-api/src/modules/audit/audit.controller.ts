import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import type { AuthUser } from '../../common/auth-user';
import { ok } from '../../common/response';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
@UseGuards(JwtAuthGuard)
export class AuditController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '50',
  ) {
    const take = Math.min(parseInt(pageSize, 10) || 50, 200);
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { createdAt: 'desc' },
        take,
        skip: (Math.max(parseInt(page, 10) || 1, 1) - 1) * take,
      }),
      this.prisma.auditLog.count({ where: { organizationId: user.organizationId } }),
    ]);
    return ok({ items, total, page: Number(page), pageSize: take });
  }
}
