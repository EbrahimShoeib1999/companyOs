import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma.service';
import { ok } from '../../common/response';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private prisma: PrismaService) {}

  @Get()
  status() {
    return ok({ status: 'up', service: 'companyos-api', ts: new Date().toISOString() });
  }

  @Get('db')
  async db() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return ok({ status: 'up', db: 'connected' });
    } catch (e) {
      return ok({ status: 'up', db: 'error', detail: (e as Error).message });
    }
  }
}
