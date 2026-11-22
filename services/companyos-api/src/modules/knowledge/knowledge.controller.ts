import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import { Roles } from '../../common/decorators/roles';
import { ok } from '../../common/response';
import type { AuthUser } from '../../common/auth-user';
import { KnowledgeService } from './knowledge.service';
import { CreateDocDto, ListDocsDto, SearchQueryDto, UpdateDocDto } from './dto';

@ApiTags('knowledge')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('knowledge')
export class KnowledgeController {
  constructor(private knowledge: KnowledgeService) {}

  @Get('docs')
  async listDocs(@CurrentUser() user: AuthUser, @Query() q: ListDocsDto) {
    return ok(await this.knowledge.listDocs(user.organizationId, q));
  }

  @Get('search')
  async search(@CurrentUser() user: AuthUser, @Query() q: SearchQueryDto) {
    return ok(await this.knowledge.search(user.organizationId, q));
  }

  @Post('docs')
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateDocDto) {
    return ok(await this.knowledge.createDoc(user.organizationId, dto));
  }

  @Get('docs/:id')
  async detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.knowledge.getDoc(user.organizationId, id));
  }

  @Patch('docs/:id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateDocDto) {
    return ok(await this.knowledge.updateDoc(user.organizationId, id, dto));
  }

  @Delete('docs/:id')
  @Roles('FOUNDER_CEO', 'ADMIN', 'MARKETING_MANAGER')
  async delete(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.knowledge.deleteDoc(user.organizationId, id));
  }
}
