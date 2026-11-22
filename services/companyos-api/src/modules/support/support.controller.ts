import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import { ok } from '../../common/response';
import type { AuthUser } from '../../common/auth-user';
import { SupportService } from './support.service';
import { CreateTicketDto, CreateTicketMessageDto, ListTicketsDto, UpdateTicketDto } from './dto';

@ApiTags('support')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('support/tickets')
export class SupportController {
  constructor(private support: SupportService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() q: ListTicketsDto) {
    return ok(await this.support.list(user.organizationId, q));
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateTicketDto) {
    return ok(await this.support.create(user.organizationId, dto));
  }

  @Get(':id')
  async detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.support.detail(user.organizationId, id));
  }

  @Post(':id/messages')
  async addMessage(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CreateTicketMessageDto) {
    const message = await this.support.addMessage(user.organizationId, id, {
      ...dto,
      authorName: dto.authorName ?? user.name,
    });
    return ok(message);
  }

  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateTicketDto) {
    return ok(await this.support.update(user.organizationId, user, id, dto));
  }
}
