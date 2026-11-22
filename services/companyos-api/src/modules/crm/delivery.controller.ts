import { Controller, Get, NotFoundException, Param, UseGuards, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import type { AuthUser } from '../../common/auth-user';
import { ok } from '../../common/response';

@ApiTags('delivery')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class DeliveryController {
  constructor(@Inject(PrismaService) private prisma: PrismaService) {}

  @Get('projects')
  async listProjects(@CurrentUser() user: AuthUser) {
    const items = await this.prisma.project.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { updatedAt: 'desc' },
      include: {
        client: { include: { company: { select: { name: true, nameAr: true } } } },
        deal: { select: { id: true, title: true } },
        tasks: { select: { id: true, status: true, priority: true, dueAt: true } },
        milestones: true,
      },
    });
    return ok({
      items: items.map((p) => ({
        ...p,
        tasksDone: p.tasks.filter((t) => t.status === 'DONE').length,
        tasksTotal: p.tasks.length,
      })),
    });
  }

  @Get('projects/:id')
  async project(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        client: { include: { company: true } },
        deal: { select: { id: true, title: true } },
        milestones: { orderBy: { dueAt: 'asc' } },
        tasks: { orderBy: [{ status: 'asc' }, { dueAt: 'asc' }], include: { assignee: { select: { id: true, name: true, nameAr: true } } } },
      },
    });
    if (!project) throw new NotFoundException('PROJECT_NOT_FOUND');
    return ok(project);
  }

  @Get('clients')
  async listClients(@CurrentUser() user: AuthUser) {
    const items = await this.prisma.client.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        company: { select: { name: true, nameAr: true, industry: true, country: true } },
        _count: { select: { projects: true, invoices: true, tickets: true } },
      },
    });
    return ok({ items });
  }

  @Get('clients/:id')
  async client(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const client = await this.prisma.client.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        company: true,
        projects: { select: { id: true, name: true, status: true, progress: true, dueAt: true } },
        invoices: { select: { id: true, number: true, status: true, totalMinor: true, paidMinor: true, currency: true, dueAt: true }, orderBy: { issueAt: 'desc' }, take: 10 },
        tickets: { select: { id: true, number: true, subject: true, status: true, priority: true }, take: 10 },
      },
    });
    if (!client) throw new NotFoundException('CLIENT_NOT_FOUND');
    return ok(client);
  }
}
