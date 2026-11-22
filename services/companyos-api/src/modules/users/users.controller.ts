import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import type { AuthUser } from '../../common/auth-user';
import { ok } from '../../common/response';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const users = await this.prisma.user.findMany({
      where: { organizationId: user.organizationId },
      select: {
        id: true, email: true, name: true, nameAr: true, role: true,
        isActive: true, isDemo: true, lastLoginAt: true, locale: true,
        department: { select: { id: true, name: true, nameAr: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return ok({ items: users });
  }

  @Get('departments')
  async departments(@CurrentUser() user: AuthUser) {
    const items = await this.prisma.department.findMany({
      where: { organizationId: user.organizationId },
      include: { users: { select: { id: true, name: true, role: true } } },
      orderBy: { name: 'asc' },
    });
    return ok({ items });
  }

  @Get('workload')
  async workload(@CurrentUser() user: AuthUser) {
    const users = await this.prisma.user.findMany({
      where: { organizationId: user.organizationId, isActive: true },
      select: {
        id: true, name: true, nameAr: true, role: true,
        tasks: { where: { status: { not: 'DONE' } }, select: { id: true, priority: true, dueAt: true } },
        ownedDeals: { where: { stage: { notIn: ['WON', 'LOST'] } }, select: { id: true, valueMinor: true } },
      },
    });
    return ok({
      items: users.map((u) => ({
        id: u.id, name: u.name, nameAr: u.nameAr, role: u.role,
        openTasks: u.tasks.length,
        urgentTasks: u.tasks.filter((t) => t.priority === 'URGENT' || t.priority === 'HIGH').length,
        openDeals: u.ownedDeals.length,
        pipelineMinor: u.ownedDeals.reduce((s, d) => s + d.valueMinor, 0),
      })),
    });
  }
}
