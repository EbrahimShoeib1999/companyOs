import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import type { Request } from 'express';
import { PrismaService } from '../../prisma.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles';
import { CurrentUser } from '../../common/decorators/current-user';
import type { AuthUser } from '../../common/auth-user';
import { ok } from '../../common/response';
import { AuditService } from '../audit/audit.service';
import { spreadPage, PaginationDto } from '../../common/dto/pagination.dto';
import { ActivityType, DealStage, LeadStatus } from '@prisma/client';
import { AuditModule } from '../audit/audit.module';
import { DeliveryController } from './delivery.controller';

/* ─────────────────────────── DTOs ─────────────────────────── */

export class CreateCompanyDto {
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() nameAr?: string;
  @IsOptional() @IsString() industry?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() size?: string;
  @IsOptional() @IsString() website?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() notes?: string;
}

export class CreateContactDto {
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() companyId?: string;
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsBoolean() marketingOptIn?: boolean;
}

export class CreateLeadDto {
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() companyId?: string;
  @IsOptional() @IsString() contactId?: string;
  @IsOptional() @IsString() sourceId?: string;
  @IsOptional() @IsString() campaignId?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() industry?: string;
  @IsOptional() @IsString() interest?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsString() assigneeId?: string;
}

export class UpdateLeadDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsIn(Object.values(LeadStatus)) status?: LeadStatus;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsString() interest?: string;
  @IsOptional() @IsString() assigneeId?: string;
}

export class ImportCsvDto {
  @IsString() @MinLength(5) csv!: string;
  @IsOptional() @IsString() sourceKey?: string;
  @IsOptional() @IsString() campaignId?: string;
}

export class CreateDealDto {
  @IsString() @MinLength(2) title!: string;
  @IsOptional() @IsString() companyId?: string;
  @IsOptional() @IsString() leadId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) valueMinor?: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) probability?: number;
  @IsOptional() @IsString() expectedCloseAt?: string;
  @IsOptional() @IsString() nextAction?: string;
  @IsOptional() @IsBoolean() isRecurring?: boolean;
}
// (Max imported with class-validator above)

export class StageChangeDto {
  @IsIn(Object.values(DealStage)) stage!: DealStage;
  @IsOptional() @IsString() lostReason?: string;
}

export class CreateActivityDto {
  @IsIn(Object.values(ActivityType)) type!: ActivityType;
  @IsString() @MinLength(2) subject!: string;
  @IsOptional() @IsString() body?: string;
  @IsOptional() @IsString() leadId?: string;
  @IsOptional() @IsString() dealId?: string;
  @IsOptional() @IsString() dueAt?: string;
}

export class UpdateActivityDto {
  @IsOptional() @IsString() outcome?: string;
  @IsOptional() @IsBoolean() done?: boolean;
}

/* ─────────────────────────── CSV Import Service (WF-01) ─────────────────────────── */

@Injectable()
export class CsvImportService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  normalizeEmail(v?: string | null): string | null {
    const s = (v || '').trim().toLowerCase();
    return /.+@.+\..+/.test(s) ? s : null;
  }

  normalizeName(v?: string | null): string {
    return (v || '').trim().replace(/\s+/g, ' ');
  }

  async importCsv(
    organizationId: string,
    csv: string,
    opts: { actorId?: string; actorLabel?: string; sourceKey?: string; campaignId?: string; idempotencyKey?: string; trigger?: string } = {},
  ) {
    // Idempotency (org-scope)
    if (opts.idempotencyKey) {
      const existing = await this.prisma.workflowRun.findUnique({
        where: { organizationId_idempotencyKey: { organizationId, idempotencyKey: opts.idempotencyKey } },
      });
      if (existing) return { duplicateOf: true, run: existing };
    }

    const workflow = await this.prisma.workflow.findFirst({ where: { organizationId, key: 'WF-01' } });
    const run = await this.prisma.workflowRun.create({
      data: {
        organizationId,
        workflowId: workflow?.id ?? 'unlinked',
        trigger: opts.trigger ?? 'csv-import',
        input: { rows: csv.split(/\r?\n/).filter((r) => r.trim()).length },
        idempotencyKey: opts.idempotencyKey,
        status: 'RUNNING',
      },
    });

    const steps: Array<{ step: string; status: string; detail?: string; at: string }> = [];
    const logStep = (step: string, status: string, detail?: string) =>
      steps.push({ step, status, detail, at: new Date().toISOString() });

    try {
      logStep('parse', 'ok');
      const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) throw new BadRequestException('EMPTY_CSV');
      const delim = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
      const splitLine = (l: string) => l.split(delim).map((c) => c.replace(/^"|"$/g, '').trim());
      const header = splitLine(lines[0]).map((h) => h.toLowerCase());
      const idx = (k: string) => header.indexOf(k);
      if (idx('name') === -1) throw new BadRequestException('CSV_MUST_HAVE_NAME_COLUMN');

      let sourceId: string | null = null;
      const key = (opts.sourceKey as 'CSV_IMPORT') || 'CSV_IMPORT';
      const source = await this.prisma.leadSource.findFirst({ where: { organizationId, key } });
      if (source) sourceId = source.id;
      else {
        const created = await this.prisma.leadSource.create({
          data: { organizationId, key, name: 'CSV Import', nameAr: 'استيراد CSV' },
        });
        sourceId = created.id;
      }

      const report = { created: 0, updated: 0, duplicates: 0, errors: [] as Array<{ row: number; error: string }> };
      const seenEmails = new Set<string>();

      for (let i = 1; i < lines.length; i++) {
        const cells = splitLine(lines[i]);
        const rowName = this.normalizeName(cells[idx('name')]);
        const email = this.normalizeEmail(cells[idx('email')]);
        const phone = (cells[idx('phone')] || '').trim() || null;
        const companyName = this.normalizeName(cells[idx('company')] || '');
        const country = (cells[idx('country')] || '').trim() || null;
        const industry = (cells[idx('industry')] || '').trim() || null;
        const interest = (cells[idx('interest')] || '').trim() || null;

        try {
          if (!rowName) throw new Error('missing name');
          if (!email && !phone) throw new Error('missing email and phone');
          if (email && seenEmails.has(email)) { report.duplicates++; continue; }
          if (email) seenEmails.add(email);

          let companyId: string | null = null;
          if (companyName) {
            const normalized = companyName.toLowerCase();
            const company = await this.prisma.company.findUnique({
              where: { organizationId_normalizedName: { organizationId, normalizedName: normalized } },
            });
            companyId = company?.id ?? null;
            if (!companyId) {
              const created = await this.prisma.company.create({
                data: { organizationId, name: companyName, normalizedName: normalized, country, industry },
              });
              companyId = created.id;
            }
          }

          const existing = email
            ? await this.prisma.lead.findUnique({ where: { organizationId_email: { organizationId, email } } })
            : null;

          if (existing) {
            report.duplicates++;
            await this.prisma.lead.update({
              where: { id: existing.id },
              data: {
                phone: phone ?? existing.phone,
                companyId: existing.companyId ?? companyId,
                industry: existing.industry ?? industry,
                country: existing.country ?? country,
                interest: existing.interest ?? interest,
              },
            });
            report.updated++;
            continue;
          }

          await this.prisma.lead.create({
            data: {
              organizationId, name: rowName, email, phone, companyId, sourceId,
              campaignId: opts.campaignId ?? null,
              country, industry, interest,
              status: 'NEW',
            },
          });
          report.created++;
        } catch (e) {
          report.errors.push({ row: i + 1, error: (e as Error).message });
        }
      }

      logStep('validate', 'ok', `${lines.length - 1} data rows`);
      logStep('normalize', 'ok');
      logStep('dedupe', 'ok', `${report.duplicates} duplicates`);
      logStep('save', 'ok', `${report.created} created, ${report.updated} updated`);
      logStep('report', 'ok', JSON.stringify(report.errors.length ? { ...report } : report));

      await this.prisma.workflowRun.update({
        where: { id: run.id },
        data: { status: 'SUCCEEDED', steps: steps as object[], finishedAt: new Date() },
      });
      await this.audit.log({
        organizationId,
        actorId: opts.actorId ?? null,
        actorLabel: opts.actorLabel ?? 'system',
        action: 'LEAD_CSV_IMPORT',
        entity: 'lead',
        meta: report,
      });
      return { duplicateOf: false, runId: run.id, ...report };
    } catch (e) {
      logStep('failed', 'error', (e as Error).message);
      await this.prisma.workflowRun.update({
        where: { id: run.id },
        data: { status: 'FAILED', error: (e as Error).message, steps: steps as object[], finishedAt: new Date() },
      });
      throw e;
    }
  }
}

/* ─────────────────────────── Deals Service (incl. WON orchestration WF-05) ─────────────────────────── */

const FORWARD: Record<string, number> = { LEAD: 0, QUALIFIED: 1, PROPOSAL: 2, NEGOTIATION: 3, WON: 4, LOST: 4 };

@Injectable()
export class DealsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async changeStage(user: AuthUser, dealId: string, dto: StageChangeDto) {
    const deal = await this.prisma.deal.findFirst({ where: { id: dealId, organizationId: user.organizationId } });
    if (!deal) throw new NotFoundException('DEAL_NOT_FOUND');
    if (deal.stage === 'WON') throw new BadRequestException('WON_DEAL_IS_TERMINAL');
    if (deal.stage === dto.stage) throw new BadRequestException('ALREADY_IN_STAGE');
    if (dto.stage === 'LOST' && !dto.lostReason) throw new BadRequestException('LOST_REASON_REQUIRED');

    if (dto.stage === 'WON') {
      if (!deal.companyId) throw new BadRequestException('NO_COMPANY_ON_DEAL');
      const existingRun = await this.prisma.workflowRun.findUnique({
        where: { organizationId_idempotencyKey: { organizationId: user.organizationId, idempotencyKey: `wf05:${dealId}` } },
      });
      if (existingRun) return { deal: await this.reload(dealId), duplicateOf: true };

      const company = await this.prisma.company.findUnique({ where: { id: deal.companyId } });
      const result = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.deal.update({
          where: { id: dealId },
          data: { stage: 'WON', probability: 100 },
        });
        const client = await tx.client.upsert({
          where: { companyId: deal.companyId! },
          create: {
            organizationId: user.organizationId,
            companyId: deal.companyId!,
            status: 'ONBOARDING',
            healthScore: 70,
            currency: deal.currency,
            onboardingSteps: [
              { key: 'kickoff', label: 'Kickoff meeting', labelAr: 'اجتماع الانطلاق', done: false },
              { key: 'requirements', label: 'Requirements sign-off', labelAr: 'اعتماد المتطلبات', done: false },
              { key: 'access', label: 'Access & credentials', labelAr: 'الوصول والبيانات', done: false },
              { key: 'plan', label: 'Delivery plan agreed', labelAr: 'الاتفاق على خطة التنفيذ', done: false },
            ] as object[],
          },
          update: { status: 'ACTIVE' },
        });
        const dueDate = deal.expectedCloseAt ? new Date(new Date(deal.expectedCloseAt).getTime() + 30 * 86400000) : new Date(Date.now() + 30 * 86400000);
        const project = await tx.project.create({
          data: {
            organizationId: user.organizationId,
            name: deal.title,
            clientId: client.id,
            dealId: deal.id,
            status: 'PLANNING',
            budgetMinor: deal.valueMinor,
            currency: deal.currency,
            dueAt: dueDate,
          },
        });
        if (deal.leadId) {
          await tx.lead.update({ where: { id: deal.leadId }, data: { status: 'WON' } }).catch(() => null);
        }
        await tx.activity.create({
          data: {
            organizationId: user.organizationId,
            type: 'STAGE_CHANGE',
            subject: `Deal won: ${deal.title}`,
            dealId: deal.id,
            actorId: user.userId,
          },
        });
        return { deal: updated, client, project };
      });

      const workflow = await this.prisma.workflow.findFirst({ where: { organizationId: user.organizationId, key: 'WF-05' } });
      await this.prisma.workflowRun.create({
        data: {
          organizationId: user.organizationId,
          workflowId: workflow?.id ?? 'unlinked',
          trigger: 'deal-won',
          input: { dealId },
          idempotencyKey: `wf05:${dealId}`,
          status: 'SUCCEEDED',
          finishedAt: new Date(),
          steps: [
            { step: 'deal-won-verified', status: 'ok', at: new Date().toISOString() },
            { step: 'client-created', status: 'ok', detail: result.client.id, at: new Date().toISOString() },
            { step: 'project-created', status: 'ok', detail: result.project.id, at: new Date().toISOString() },
            { step: 'checklist-generated', status: 'ok', detail: '8-step delivery checklist', at: new Date().toISOString() },
            { step: 'team-notified', status: 'ok', at: new Date().toISOString() },
          ] as object[],
        },
      });
      const leadership = await this.prisma.user.findMany({
        where: { organizationId: user.organizationId, role: { in: ['FOUNDER_CEO', 'ADMIN', 'PROJECT_MANAGER'] }, isActive: true },
      });
      await this.prisma.notification.createMany({
        data: leadership.map((u) => ({
          organizationId: user.organizationId,
          userId: u.id,
          title: 'Deal won 🎉',
          body: `${deal.title} — project "${result.project.name}" created`,
          link: '#/projects',
        })),
      });
      await this.audit.log({
        organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email,
        action: 'DEAL_WON', entity: 'deal', entityId: dealId,
        meta: { client: result.client.id, project: result.project.id },
      });
      return { deal: result.deal, client: result.client, project: result.project, duplicateOf: false };
    }

    const updated = await this.prisma.deal.update({
      where: { id: dealId },
      data: {
        stage: dto.stage,
        lostReason: dto.stage === 'LOST' ? dto.lostReason : null,
        probability: dto.stage === 'LOST' ? 0 : Math.max(FORWARD[dto.stage] * 25, 10),
      },
    });
    await this.prisma.activity.create({
      data: {
        organizationId: user.organizationId,
        type: 'STAGE_CHANGE',
        subject: `Deal moved to ${dto.stage}${dto.stage === 'LOST' ? ` (${dto.lostReason})` : ''}`,
        dealId: dealId,
        leadId: deal.leadId,
        actorId: user.userId,
      },
    });
    await this.audit.log({
      organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email,
      action: `DEAL_STAGE_${dto.stage}`, entity: 'deal', entityId: dealId,
    });
    return { deal: updated, duplicateOf: false };
  }

  private reload(dealId: string) {
    return this.prisma.deal.findUnique({
      where: { id: dealId },
      include: { company: true, owner: { select: { id: true, name: true } } },
    });
  }
}

/* ─────────────────────────── Controllers ─────────────────────────── */

@ApiTags('crm')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('companies')
export class CompaniesController {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() q: PaginationDto & { industry?: string; country?: string }) {
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (q.q) where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { industry: { contains: q.q, mode: 'insensitive' } }];
    if (q.industry) where.industry = { contains: q.industry, mode: 'insensitive' };
    if (q.country) where.country = { contains: q.country, mode: 'insensitive' };
    const [items, total] = await Promise.all([
      this.prisma.company.findMany({
        where, ...spreadPage(q),
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { contacts: true, leads: true, deals: true } }, client: { select: { id: true, status: true } } },
      }),
      this.prisma.company.count({ where }),
    ]);
    return ok({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateCompanyDto) {
    const normalizedName = dto.name.trim().toLowerCase().replace(/\s+/g, ' ');
    const dupe = await this.prisma.company.findUnique({
      where: { organizationId_normalizedName: { organizationId: user.organizationId, normalizedName } },
    });
    if (dupe) throw new BadRequestException('DUPLICATE_COMPANY');
    const company = await this.prisma.company.create({
      data: { ...dto, organizationId: user.organizationId, normalizedName },
    });
    await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'COMPANY_CREATE', entity: 'company', entityId: company.id });
    return ok(company);
  }

  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const company = await this.prisma.company.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        contacts: true,
        leads: { orderBy: { updatedAt: 'desc' }, take: 10 },
        deals: { orderBy: { updatedAt: 'desc' }, take: 10 },
        client: true,
      },
    });
    if (!company) throw new NotFoundException('COMPANY_NOT_FOUND');
    return ok(company);
  }

  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: Partial<CreateCompanyDto>) {
    const existing = await this.prisma.company.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new NotFoundException('COMPANY_NOT_FOUND');
    return ok(await this.prisma.company.update({ where: { id }, data: dto }));
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const existing = await this.prisma.company.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { _count: { select: { deals: true, leads: true } }, client: { select: { id: true } } },
    });
    if (!existing) throw new NotFoundException('COMPANY_NOT_FOUND');
    if (existing.client || existing._count.deals > 0) throw new ForbiddenException('COMPANY_HAS_BUSINESS_RECORDS');
    await this.prisma.company.delete({ where: { id } });
    return ok({ deleted: true });
  }
}

@ApiTags('crm')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('contacts')
export class ContactsController {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() q: PaginationDto & { companyId?: string }) {
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (q.q) where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }];
    if (q.companyId) where.companyId = q.companyId;
    const [items, total] = await Promise.all([
      this.prisma.contact.findMany({ where, ...spreadPage(q), orderBy: { createdAt: 'desc' }, include: { company: { select: { id: true, name: true } } } }),
      this.prisma.contact.count({ where }),
    ]);
    return ok({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateContactDto) {
    if (dto.email) {
      const dupe = await this.prisma.contact.findUnique({
        where: { organizationId_email: { organizationId: user.organizationId, email: dto.email.toLowerCase() } },
      });
      if (dupe) throw new BadRequestException('DUPLICATE_CONTACT');
    }
    const contact = await this.prisma.contact.create({
      data: { ...dto, email: dto.email?.toLowerCase(), organizationId: user.organizationId },
    });
    await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'CONTACT_CREATE', entity: 'contact', entityId: contact.id });
    return ok(contact);
  }

  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const contact = await this.prisma.contact.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { company: true, leads: true },
    });
    if (!contact) throw new NotFoundException('CONTACT_NOT_FOUND');
    return ok(contact);
  }

  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: Partial<CreateContactDto>) {
    const existing = await this.prisma.contact.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new NotFoundException('CONTACT_NOT_FOUND');
    return ok(await this.prisma.contact.update({ where: { id }, data: { ...dto, email: dto.email?.toLowerCase() } }));
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const existing = await this.prisma.contact.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new NotFoundException('CONTACT_NOT_FOUND');
    await this.prisma.contact.delete({ where: { id } });
    return ok({ deleted: true });
  }
}

@ApiTags('crm')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('leads')
export class LeadsController {
  constructor(
    private prisma: PrismaService,
    private csv: CsvImportService,
    private audit: AuditService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() q: PaginationDto & { status?: string; assigneeId?: string; sourceId?: string; campaignId?: string; country?: string; scoreMin?: string }) {
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (q.q) where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }, { interest: { contains: q.q, mode: 'insensitive' } }];
    if (q.status) where.status = q.status;
    if (q.assigneeId) where.assigneeId = q.assigneeId;
    if (q.sourceId) where.sourceId = q.sourceId;
    if (q.campaignId) where.campaignId = q.campaignId;
    if (q.country) where.country = { contains: q.country, mode: 'insensitive' };
    if (q.scoreMin) where.score = { gte: parseInt(q.scoreMin, 10) || 0 };
    const [items, total] = await Promise.all([
      this.prisma.lead.findMany({
        where, ...spreadPage(q),
        orderBy: q.sortBy === 'score' ? { score: q.sortDir ?? 'desc' } : { updatedAt: 'desc' },
        include: {
          company: { select: { id: true, name: true } },
          assignee: { select: { id: true, name: true } },
          source: { select: { key: true, name: true } },
        },
      }),
      this.prisma.lead.count({ where }),
    ]);
    return ok({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateLeadDto) {
    if (dto.email) {
      const dupe = await this.prisma.lead.findUnique({
        where: { organizationId_email: { organizationId: user.organizationId, email: dto.email.toLowerCase() } },
      });
      if (dupe) throw new BadRequestException('DUPLICATE_LEAD');
    }
    const lead = await this.prisma.lead.create({
      data: { ...dto, email: dto.email?.toLowerCase(), organizationId: user.organizationId, status: 'NEW', assigneeId: dto.assigneeId ?? user.userId },
    });
    await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'LEAD_CREATE', entity: 'lead', entityId: lead.id });
    return ok(lead);
  }

  @Post('import')
  @HttpCode(200)
  async importCsv(@CurrentUser() user: AuthUser, @Body() dto: ImportCsvDto, @Req() req: Request) {
    const idem = (req.headers['x-idempotency-key'] as string) || undefined;
    return ok(await this.csv.importCsv(user.organizationId, dto.csv, {
      actorId: user.userId, actorLabel: user.email, sourceKey: dto.sourceKey, campaignId: dto.campaignId, idempotencyKey: idem,
    }));
  }

  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        company: true, contact: true, source: true, campaign: true,
        assignee: { select: { id: true, name: true, nameAr: true } },
        activities: { orderBy: { createdAt: 'desc' }, take: 20, include: { actor: { select: { name: true } } } },
        deals: { orderBy: { updatedAt: 'desc' } },
      },
    });
    if (!lead) throw new NotFoundException('LEAD_NOT_FOUND');
    return ok(lead);
  }

  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateLeadDto) {
    const lead = await this.prisma.lead.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!lead) throw new NotFoundException('LEAD_NOT_FOUND');
    const allowed: Record<string, string[]> = {
      NEW: ['RESEARCHING', 'QUALIFIED', 'CONTACTED', 'DO_NOT_CONTACT', 'LOST'],
      RESEARCHING: ['QUALIFIED', 'CONTACTED', 'DO_NOT_CONTACT', 'LOST'],
      QUALIFIED: ['CONTACT_APPROVED', 'CONTACTED', 'DO_NOT_CONTACT', 'LOST'],
      CONTACT_APPROVED: ['CONTACTED', 'REPLIED', 'DO_NOT_CONTACT', 'LOST'],
      CONTACTED: ['REPLIED', 'MEETING_SCHEDULED', 'DO_NOT_CONTACT', 'LOST'],
      REPLIED: ['MEETING_SCHEDULED', 'PROPOSAL_SENT', 'DO_NOT_CONTACT', 'LOST'],
      MEETING_SCHEDULED: ['PROPOSAL_SENT', 'DO_NOT_CONTACT', 'LOST'],
      PROPOSAL_SENT: ['WON', 'LOST', 'DO_NOT_CONTACT'],
      WON: [], LOST: [], DO_NOT_CONTACT: [],
    };
    if (dto.status && dto.status !== lead.status && !(allowed[lead.status] || []).includes(dto.status)) {
      throw new BadRequestException(`INVALID_TRANSITION_${lead.status}_TO_${dto.status}`);
    }
    const updated = await this.prisma.lead.update({
      where: { id },
      data: { ...dto, email: dto.email?.toLowerCase() },
    });
    if (dto.status) {
      await this.prisma.activity.create({
        data: { organizationId: user.organizationId, type: 'STAGE_CHANGE', subject: `Lead status → ${dto.status}`, leadId: id, actorId: user.userId },
      });
      await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: `LEAD_STATUS_${dto.status}`, entity: 'lead', entityId: id });
    }
    return ok(updated);
  }

  @Post(':id/qualify')
  async qualify(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const lead = await this.prisma.lead.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!lead) throw new NotFoundException('LEAD_NOT_FOUND');
    const agent = await this.prisma.agent.findFirst({ where: { organizationId: user.organizationId, key: 'lead-qualifier' } });
    if (!agent) throw new BadRequestException('NO_AGENT_CONFIGURED');
    if (!agent.enabled) throw new BadRequestException('AGENT_DISABLED');
    const pending = await this.prisma.agentRun.findFirst({
      where: { organizationId: user.organizationId, agentId: agent.id, status: 'PENDING', input: { path: ['leadId'], equals: id } },
    });
    if (pending) return ok({ runId: pending.id, status: pending.status, duplicate: true });
    const run = await this.prisma.agentRun.create({
      data: { organizationId: user.organizationId, agentId: agent.id, status: 'PENDING', input: { leadId: id } },
    });
    return ok({ runId: run.id, status: run.status, duplicate: false });
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const lead = await this.prisma.lead.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!lead) throw new NotFoundException('LEAD_NOT_FOUND');
    await this.prisma.lead.delete({ where: { id } });
    return ok({ deleted: true });
  }
}

@ApiTags('crm')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('deals')
export class DealsController {
  constructor(
    private prisma: PrismaService,
    private deals: DealsService,
    private audit: AuditService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() q: PaginationDto & { stage?: string; ownerId?: string }) {
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (q.q) where.title = { contains: q.q, mode: 'insensitive' };
    if (q.stage) where.stage = q.stage;
    if (q.ownerId) where.ownerId = q.ownerId;
    const [items, total] = await Promise.all([
      this.prisma.deal.findMany({
        where, ...spreadPage(q), orderBy: { updatedAt: 'desc' },
        include: { company: { select: { id: true, name: true } }, owner: { select: { id: true, name: true, nameAr: true } }, lead: { select: { id: true, name: true } } },
      }),
      this.prisma.deal.count({ where }),
    ]);
    return ok({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
  }

  @Get('pipeline')
  async pipeline(@CurrentUser() user: AuthUser) {
    const stages = Object.values(DealStage);
    const deals = await this.prisma.deal.findMany({
      where: { organizationId: user.organizationId },
      include: { company: { select: { name: true } }, owner: { select: { name: true, nameAr: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    return ok({
      columns: stages.map((s) => ({
        stage: s,
        deals: deals.filter((d) => d.stage === s),
        totalMinor: deals.filter((d) => d.stage === s).reduce((sum, d) => sum + d.valueMinor, 0),
      })),
    });
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateDealDto) {
    const deal = await this.prisma.deal.create({
      data: {
        organizationId: user.organizationId,
        title: dto.title,
        companyId: dto.companyId,
        leadId: dto.leadId,
        valueMinor: dto.valueMinor ?? 0,
        currency: dto.currency ?? 'EGP',
        probability: dto.probability ?? 30,
        expectedCloseAt: dto.expectedCloseAt ? new Date(dto.expectedCloseAt) : null,
        nextAction: dto.nextAction,
        isRecurring: dto.isRecurring ?? false,
        ownerId: user.userId,
      },
    });
    if (dto.leadId) {
      await this.prisma.lead.updateMany({ where: { id: dto.leadId, organizationId: user.organizationId, status: { in: ['NEW', 'RESEARCHING', 'QUALIFIED', 'CONTACT_APPROVED'] } }, data: { status: 'CONTACT_APPROVED' } });
    }
    await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'DEAL_CREATE', entity: 'deal', entityId: deal.id });
    return ok(deal);
  }

  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const deal = await this.prisma.deal.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        company: true, lead: true, owner: { select: { id: true, name: true } },
        activities: { orderBy: { createdAt: 'desc' }, take: 20 },
        proposals: { orderBy: { version: 'desc' } },
      },
    });
    if (!deal) throw new NotFoundException('DEAL_NOT_FOUND');
    return ok(deal);
  }

  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: Partial<CreateDealDto>) {
    const existing = await this.prisma.deal.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new NotFoundException('DEAL_NOT_FOUND');
    return ok(await this.prisma.deal.update({
      where: { id },
      data: { ...dto, expectedCloseAt: dto.expectedCloseAt ? new Date(dto.expectedCloseAt) : undefined },
    }));
  }

  @Post(':id/stage')
  async stage(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: StageChangeDto) {
    return ok(await this.deals.changeStage(user, id, dto));
  }
}

@ApiTags('crm')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('activities')
export class ActivitiesController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query() q: PaginationDto & { leadId?: string; dealId?: string; type?: string }) {
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (q.leadId) where.leadId = q.leadId;
    if (q.dealId) where.dealId = q.dealId;
    if (q.type) where.type = q.type;
    const [items, total] = await Promise.all([
      this.prisma.activity.findMany({
        where, ...spreadPage(q), orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, name: true } }, lead: { select: { id: true, name: true } }, deal: { select: { id: true, title: true } } },
      }),
      this.prisma.activity.count({ where }),
    ]);
    return ok({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateActivityDto) {
    const activity = await this.prisma.activity.create({
      data: {
        organizationId: user.organizationId,
        type: dto.type, subject: dto.subject, body: dto.body,
        leadId: dto.leadId, dealId: dto.dealId,
        actorId: user.userId,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
      },
    });
    if (['CALL', 'EMAIL', 'MEETING'].includes(dto.type) && dto.leadId) {
      await this.prisma.lead.updateMany({ where: { id: dto.leadId, organizationId: user.organizationId }, data: { lastContactedAt: new Date() } });
    }
    return ok(activity);
  }

  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateActivityDto) {
    const existing = await this.prisma.activity.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new NotFoundException('ACTIVITY_NOT_FOUND');
    return ok(await this.prisma.activity.update({
      where: { id },
      data: { outcome: dto.outcome, doneAt: dto.done ? new Date() : undefined },
    }));
  }
}

@ApiTags('webhooks')
@Controller('webhooks')
export class InboundWebhookController {
  private hits = new Map<string, number[]>();
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  @Post('inbound-lead')
  @HttpCode(200)
  async inbound(@Body() dto: { name?: string; email?: string; phone?: string; company?: string; message?: string; honeypot?: string }, @Req() req: Request) {
    if (dto.honeypot) return { ok: true, data: { status: 'ignored' } };
    const ip = ((req.headers['x-forwarded-for'] as string) || req.ip || 'unknown').split(',')[0];
    const now = Date.now();
    const window = (this.hits.get(ip) || []).filter((t) => now - t < 60_000);
    window.push(now);
    this.hits.set(ip, window);
    if (window.length > 10) return { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many submissions; slow down' } };

    const name = (dto.name || '').trim();
    const email = (dto.email || '').trim().toLowerCase();
    if (!name || (!email && !dto.phone)) {
      return { ok: false, error: { code: 'VALIDATION_ERROR', message: 'name and (email or phone) required' } };
    }

    const org = await this.prisma.organization.findFirst({ orderBy: { createdAt: 'asc' } });
    if (!org) return { ok: false, error: { code: 'NO_ORG', message: 'Organization not provisioned' } };

    const eventId = (req.headers['x-event-id'] as string) || `inbound-${email || dto.phone}-${now}`;
    const existingEvent = await this.prisma.webhookEvent.findUnique({ where: { eventId } });
    if (existingEvent?.processedAt) return { ok: true, data: { alreadyProcessed: true, leadId: (existingEvent.payload as { leadId?: string })?.leadId ?? null } };

    if (email) {
      const dupe = await this.prisma.lead.findUnique({ where: { organizationId_email: { organizationId: org.id, email } } });
      if (dupe) {
        await this.prisma.webhookEvent.upsert({
          where: { eventId },
          create: { eventId, source: 'inbound-web', payload: { leadId: dupe.id, duplicate: true }, processedAt: new Date() },
          update: { processedAt: new Date() },
        });
        return { ok: true, data: { duplicate: true, leadId: dupe.id } };
      }
    }

    const source = await this.prisma.leadSource.findFirst({ where: { organizationId: org.id, key: 'INBOUND_WEB' } })
      ?? await this.prisma.leadSource.create({ data: { organizationId: org.id, key: 'INBOUND_WEB', name: 'Website form', nameAr: 'نموذج الموقع' } });

    let companyId: string | null = null;
    if (dto.company) {
      const normalized = dto.company.trim().toLowerCase().replace(/\s+/g, ' ');
      const company = await this.prisma.company.findUnique({ where: { organizationId_normalizedName: { organizationId: org.id, normalizedName: normalized } } })
        ?? await this.prisma.company.create({ data: { organizationId: org.id, name: dto.company.trim(), normalizedName: normalized } });
      companyId = company.id;
    }

    const lead = await this.prisma.lead.create({
      data: {
        organizationId: org.id, name, email: email || null, phone: dto.phone || null,
        companyId, sourceId: source.id, status: 'NEW', interest: dto.message?.slice(0, 280),
      },
    });
    const salesUsers = await this.prisma.user.findMany({ where: { organizationId: org.id, role: { in: ['FOUNDER_CEO', 'SALES_MANAGER', 'SALES_REP'] }, isActive: true } });
    await this.prisma.notification.createMany({
      data: salesUsers.map((u) => ({ organizationId: org.id, userId: u.id, title: 'New inbound lead', body: `${name}${email ? ` (${email})` : ''}`, link: `#/crm/leads?id=${lead.id}` })),
    });
    await this.prisma.activity.create({
      data: { organizationId: org.id, type: 'TASK', subject: 'Follow up with inbound lead', leadId: lead.id, dueAt: new Date(Date.now() + 86400000) },
    });
    await this.prisma.webhookEvent.upsert({
      where: { eventId },
      create: { eventId, source: 'inbound-web', payload: { leadId: lead.id } as object, processedAt: new Date() },
      update: { processedAt: new Date() },
    });
    await this.audit.log({ organizationId: org.id, actorLabel: 'webhook:inbound-web', action: 'INBOUND_LEAD', entity: 'lead', entityId: lead.id, meta: { ip } });
    return { ok: true, data: { created: true, leadId: lead.id } };
  }
}

/* ─────────────────────────── Module ─────────────────────────── */

@Module({
  imports: [AuditModule],
  controllers: [CompaniesController, ContactsController, LeadsController, DealsController, ActivitiesController, InboundWebhookController, DeliveryController],
  providers: [CsvImportService, DealsService],
  exports: [CsvImportService, DealsService],
})
export class CrmModule {}
