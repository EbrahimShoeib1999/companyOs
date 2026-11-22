import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PrismaService } from '../../prisma.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles';
import { CurrentUser } from '../../common/decorators/current-user';
import type { AuthUser } from '../../common/auth-user';
import { ok } from '../../common/response';
import { AuditService } from '../audit/audit.service';
import { AuditModule } from '../audit/audit.module';
import { spreadPage, PaginationDto } from '../../common/dto/pagination.dto';

const PAYABLE_STATUSES = ['SENT', 'PARTIALLY_PAID', 'OVERDUE'] as const;

class InvoiceItemDto {
  @IsString() @MinLength(1) description!: string;
  @Type(() => Number) @IsInt() @Min(1) qty!: number;
  @Type(() => Number) @IsInt() @Min(0) unitMinor!: number;
}

class CreateInvoiceDto {
  @IsOptional() @IsString() clientId?: string;
  @IsOptional() @IsString() dealId?: string;
  @IsOptional() @IsString() dueAt?: string;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsBoolean() isRecurring?: boolean;
  @IsOptional() @IsString() notes?: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => InvoiceItemDto) items!: InvoiceItemDto[];
}

class UpdateInvoiceDto {
  @IsOptional() @IsString() dueAt?: string;
  @IsOptional() @IsString() notes?: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => InvoiceItemDto) items?: InvoiceItemDto[];
}

class AllocationDto {
  @IsString() invoiceId!: string;
  @Type(() => Number) @IsInt() @Min(1) amountMinor!: number;
}

class CreatePaymentDto {
  @IsOptional() @IsString() clientId?: string;
  @Type(() => Number) @IsInt() @Min(1) amountMinor!: number;
  @IsOptional() @IsString() currency?: string;
  @IsIn(['BANK_TRANSFER', 'CASH', 'CARD', 'WALLET', 'OTHER']) method?: string = 'BANK_TRANSFER';
  @IsOptional() @IsString() receivedAt?: string;
  @IsOptional() @IsString() reference?: string;
  @IsOptional() @IsString() note?: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => AllocationDto) allocations!: AllocationDto[];
}

class CreateExpenseDto {
  @IsString() @MinLength(1) category!: string;
  @IsOptional() @IsString() vendor?: string;
  @IsOptional() @IsString() description?: string;
  @Type(() => Number) @IsInt() @Min(1) amountMinor!: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsString() projectId?: string;
  @IsOptional() @IsString() spentAt?: string;
}

@Injectable()
export class FinanceService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private async nextNumber(orgId: string, prefix: string, count: (orgId: string) => Promise<number>) {
    const year = new Date().getFullYear();
    for (let attempt = 0; attempt < 5; attempt++) {
      const seq = (await count(orgId)) + 1 + attempt;
      const candidate = `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
      const exists = await this.prisma.invoice.findUnique({ where: { organizationId_number: { organizationId: orgId, number: candidate } } }).catch(() => null);
      const existsPay = prefix.startsWith('PAY')
        ? await this.prisma.payment.findUnique({ where: { organizationId_number: { organizationId: orgId, number: candidate } } })
        : exists;
      if (!existsPay && !exists) return candidate;
    }
    return `${prefix}-${year}-${Date.now()}`;
  }

  async createInvoice(user: AuthUser, dto: CreateInvoiceDto) {
    if (!dto.items?.length) throw new BadRequestException('ITEMS_REQUIRED');
    const subtotalMinor = dto.items.reduce((s, it) => s + it.qty * it.unitMinor, 0);
    const currency = (dto.currency || 'EGP').toUpperCase();
    const number = await this.nextNumber(user.organizationId, 'INV', async (org) =>
      this.prisma.invoice.count({ where: { organizationId: org } }),
    );
    const invoice = await this.prisma.invoice.create({
      data: {
        organizationId: user.organizationId,
        number,
        clientId: dto.clientId,
        dealId: dto.dealId,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
        subtotalMinor,
        taxMinor: 0,
        totalMinor: subtotalMinor,
        currency,
        isRecurring: dto.isRecurring ?? false,
        notes: dto.notes,
        status: dto.dueAt ? 'SENT' : 'DRAFT',
        items: { create: dto.items.map((it) => ({ description: it.description, qty: it.qty, unitMinor: it.unitMinor, totalMinor: it.qty * it.unitMinor })) },
      },
      include: { items: true, client: { include: { company: { select: { name: true } } } } },
    });
    await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'INVOICE_CREATE', entity: 'invoice', entityId: invoice.id, meta: { number, totalMinor: subtotalMinor } });
    return invoice;
  }

  async createPayment(user: AuthUser, dto: CreatePaymentDto) {
    if (!dto.allocations?.length) throw new BadRequestException('ALLOCATIONS_REQUIRED');
    const sum = dto.allocations.reduce((s, a) => s + a.amountMinor, 0);
    if (sum > dto.amountMinor) throw new BadRequestException('ALLOCATION_EXCEEDS_PAYMENT');

    const currency = (dto.currency || 'EGP').toUpperCase();
    const result = await this.prisma.$transaction(async (tx) => {
      for (const alloc of dto.allocations) {
        const invoice = await tx.invoice.findFirst({ where: { id: alloc.invoiceId, organizationId: user.organizationId } });
        if (!invoice) throw new NotFoundException(`INVOICE_NOT_FOUND:${alloc.invoiceId}`);
        if (invoice.status === 'VOID') throw new BadRequestException('INVOICE_VOID');
        if (invoice.currency !== currency) throw new BadRequestException('CURRENCY_MISMATCH');
        const unpaid = invoice.totalMinor - invoice.paidMinor;
        if (alloc.amountMinor > unpaid) throw new BadRequestException(`ALLOCATION_EXCEEDS_UNPAID:${invoice.number}`);
      }
      const number = await this.nextNumber(user.organizationId, 'PAY', async (org) =>
        this.prisma.payment.count({ where: { organizationId: org } }),
      );
      const payment = await tx.payment.create({
        data: {
          organizationId: user.organizationId,
          number,
          clientId: dto.clientId,
          amountMinor: dto.amountMinor,
          currency,
          method: (dto.method as any) ?? 'BANK_TRANSFER',
          receivedAt: dto.receivedAt ? new Date(dto.receivedAt) : new Date(),
          reference: dto.reference,
          note: dto.note,
          allocations: { create: dto.allocations.map((a) => ({ invoiceId: a.invoiceId, amountMinor: a.amountMinor })) },
        },
        include: { allocations: true },
      });
      for (const alloc of dto.allocations) {
        const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: alloc.invoiceId } });
        const paidMinor = invoice.paidMinor + alloc.amountMinor;
        const status = paidMinor >= invoice.totalMinor ? 'PAID' : 'PARTIALLY_PAID';
        await tx.invoice.update({ where: { id: invoice.id }, data: { paidMinor, status: status as 'PAID' | 'PARTIALLY_PAID' } });
      }
      return payment;
    });
    await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'PAYMENT_RECORD', entity: 'payment', entityId: result.id, meta: { amountMinor: dto.amountMinor, currency } });
    return result;
  }

  async receivables(orgId: string) {
    const now = new Date();
    const invoices = await this.prisma.invoice.findMany({
      where: { organizationId: orgId, status: { in: [...PAYABLE_STATUSES] } },
      include: { client: { include: { company: { select: { name: true } } } } },
      orderBy: { dueAt: 'asc' },
    });
    const buckets = { current: { count: 0, minor: 0 }, d1_30: { count: 0, minor: 0 }, d31_60: { count: 0, minor: 0 }, d60plus: { count: 0, minor: 0 } };
    for (const inv of invoices) {
      const unpaid = inv.totalMinor - inv.paidMinor;
      if (unpaid <= 0) continue;
      if (!inv.dueAt || inv.dueAt >= now) { buckets.current.count++; buckets.current.minor += unpaid; continue; }
      const days = Math.floor((now.getTime() - inv.dueAt.getTime()) / 86400000);
      if (days <= 30) { buckets.d1_30.count++; buckets.d1_30.minor += unpaid; }
      else if (days <= 60) { buckets.d31_60.count++; buckets.d31_60.minor += unpaid; }
      else { buckets.d60plus.count++; buckets.d60plus.minor += unpaid; }
    }
    const overdue = invoices.filter((i) => i.dueAt && i.dueAt < now && i.totalMinor > i.paidMinor).slice(0, 20);
    return ok({ buckets, byCurrency: invoices.reduce<Record<string, number>>((acc, i) => { const u = i.totalMinor - i.paidMinor; if (u > 0) acc[i.currency] = (acc[i.currency] || 0) + u; return acc; }, {}), overdue });
  }

  async cashflow(orgId: string, months = 6, target = 'EGP') {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
    const [payments, invoices, expenses] = await Promise.all([
      this.prisma.payment.findMany({ where: { organizationId: orgId, receivedAt: { gte: start } }, select: { amountMinor: true, currency: true, receivedAt: true } }),
      this.prisma.invoice.findMany({ where: { organizationId: orgId, issueAt: { gte: start }, status: { not: 'DRAFT' } }, select: { totalMinor: true, currency: true, issueAt: true } }),
      this.prisma.expense.findMany({ where: { organizationId: orgId, status: 'APPROVED', spentAt: { gte: start } }, select: { amountMinor: true, currency: true, spentAt: true } }),
    ]);
    const rates: Record<string, number> = { EGP: 1, USD: 50, SAR: 13.5, AED: 13.6 };
    const toBase = (m: number, c: string) => Math.round((m * (rates[c] ?? 1)) / (rates[target] ?? 1));
    const series = [];
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const inB = (dt: Date) => dt >= d && dt < next;
      series.push({
        label: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        receivedMinor: payments.filter((p) => inB(p.receivedAt)).reduce((s, p) => s + toBase(p.amountMinor, p.currency), 0),
        invoicedMinor: invoices.filter((x) => inB(x.issueAt)).reduce((s, x) => s + toBase(x.totalMinor, x.currency), 0),
        expensesMinor: expenses.filter((x) => inB(x.spentAt)).reduce((s, x) => s + toBase(x.amountMinor, x.currency), 0),
      });
    }
    return ok({ currency: target, fxPolicy: 'PLACEHOLDER_STATIC', months: series });
  }
}

@ApiTags('finance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('finance')
export class FinanceController {
  constructor(
    private prisma: PrismaService,
    private finance: FinanceService,
    private audit: AuditService,
  ) {}

  @Get('accounts')
  async accounts(@CurrentUser() user: AuthUser) {
    return ok({ items: await this.prisma.account.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: 'asc' } }) });
  }

  @Get('invoices')
  async invoices(@CurrentUser() user: AuthUser, @Query() q: PaginationDto & { status?: string; clientId?: string }) {
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (q.q) where.number = { contains: q.q, mode: 'insensitive' };
    if (q.status) where.status = q.status;
    if (q.clientId) where.clientId = q.clientId;
    const [items, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where, ...spreadPage(q), orderBy: { issueAt: 'desc' },
        include: { client: { include: { company: { select: { name: true } } } }, _count: { select: { items: true } } },
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return ok({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
  }

  @Post('invoices')
  @Roles('FOUNDER_CEO', 'ADMIN', 'FINANCE_MANAGER')
  async createInvoice(@CurrentUser() user: AuthUser, @Body() dto: CreateInvoiceDto) {
    return ok(await this.finance.createInvoice(user, dto));
  }

  @Get('invoices/:id')
  async invoice(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, organizationId: user.organizationId },
      include: {
        items: true, allocations: true,
        client: { include: { company: true } },
        deal: { select: { id: true, title: true } },
      },
    });
    if (!invoice) throw new NotFoundException('INVOICE_NOT_FOUND');
    // OVERDUE is derived, never stored stale:
    if (invoice.status === 'SENT' && invoice.dueAt && invoice.dueAt < new Date()) {
      await this.prisma.invoice.update({ where: { id }, data: { status: 'OVERDUE' } });
      invoice.status = 'OVERDUE';
    }
    return ok(invoice);
  }

  @Patch('invoices/:id')
  async updateInvoice(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateInvoiceDto) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!invoice) throw new NotFoundException('INVOICE_NOT_FOUND');
    if (invoice.status !== 'DRAFT') throw new BadRequestException('ONLY_DRAFT_EDITABLE');
    const data: Record<string, unknown> = { notes: dto.notes, dueAt: dto.dueAt ? new Date(dto.dueAt) : undefined };
    if (dto.items?.length) {
      const subtotal = dto.items.reduce((s, it) => s + it.qty * it.unitMinor, 0);
      data.subtotalMinor = subtotal;
      data.totalMinor = subtotal;
      data.items = { deleteMany: {}, create: dto.items.map((it) => ({ description: it.description, qty: it.qty, unitMinor: it.unitMinor, totalMinor: it.qty * it.unitMinor })) };
    }
    return ok(await this.prisma.invoice.update({ where: { id }, data, include: { items: true } }));
  }

  @Post('invoices/:id/void')
  @Roles('FOUNDER_CEO', 'ADMIN', 'FINANCE_MANAGER')
  async voidInvoice(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!invoice) throw new NotFoundException('INVOICE_NOT_FOUND');
    if (invoice.paidMinor > 0) throw new BadRequestException('INVOICE_HAS_PAYMENTS');
    await this.prisma.invoice.update({ where: { id }, data: { status: 'VOID' } });
    await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'INVOICE_VOID', entity: 'invoice', entityId: id });
    return ok({ voided: true });
  }

  @Get('payments')
  async payments(@CurrentUser() user: AuthUser, @Query() q: PaginationDto & { clientId?: string }) {
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (q.clientId) where.clientId = q.clientId;
    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({ where, ...spreadPage(q), orderBy: { receivedAt: 'desc' }, include: { allocations: true } }),
      this.prisma.payment.count({ where }),
    ]);
    return ok({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
  }

  @Post('payments')
  @Roles('FOUNDER_CEO', 'ADMIN', 'FINANCE_MANAGER')
  async createPayment(@CurrentUser() user: AuthUser, @Body() dto: CreatePaymentDto) {
    return ok(await this.finance.createPayment(user, dto));
  }

  @Get('expenses')
  async expenses(@CurrentUser() user: AuthUser, @Query() q: PaginationDto & { status?: string; projectId?: string }) {
    const where: Record<string, unknown> = { organizationId: user.organizationId };
    if (q.status) where.status = q.status;
    if (q.projectId) where.projectId = q.projectId;
    const [items, total] = await Promise.all([
      this.prisma.expense.findMany({ where, ...spreadPage(q), orderBy: { spentAt: 'desc' }, include: { project: { select: { id: true, name: true } } } }),
      this.prisma.expense.count({ where }),
    ]);
    return ok({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
  }

  @Post('expenses')
  async createExpense(@CurrentUser() user: AuthUser, @Body() dto: CreateExpenseDto) {
    const expense = await this.prisma.expense.create({
      data: {
        organizationId: user.organizationId,
        category: dto.category, vendor: dto.vendor, description: dto.description,
        amountMinor: dto.amountMinor, currency: (dto.currency || 'EGP').toUpperCase(),
        projectId: dto.projectId,
        spentAt: dto.spentAt ? new Date(dto.spentAt) : new Date(),
      },
    });
    await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'EXPENSE_CREATE', entity: 'expense', entityId: expense.id });
    return ok(expense);
  }

  @Post('expenses/:id/approve')
  @Roles('FOUNDER_CEO', 'ADMIN', 'FINANCE_MANAGER')
  async approveExpense(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const expense = await this.prisma.expense.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!expense) throw new NotFoundException('EXPENSE_NOT_FOUND');
    await this.prisma.expense.update({ where: { id }, data: { status: 'APPROVED' } });
    await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'EXPENSE_APPROVE', entity: 'expense', entityId: id });
    return ok({ approved: true });
  }

  @Post('expenses/:id/reject')
  @Roles('FOUNDER_CEO', 'ADMIN', 'FINANCE_MANAGER')
  async rejectExpense(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const expense = await this.prisma.expense.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!expense) throw new NotFoundException('EXPENSE_NOT_FOUND');
    await this.prisma.expense.update({ where: { id }, data: { status: 'REJECTED' } });
    await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'EXPENSE_REJECT', entity: 'expense', entityId: id });
    return ok({ rejected: true });
  }

  @Get('receivables')
  async receivables(@CurrentUser() user: AuthUser) {
    return this.finance.receivables(user.organizationId);
  }

  @Get('cashflow')
  async cashflow(@CurrentUser() user: AuthUser, @Query('months') months?: string, @Query('currency') currency?: string) {
    return this.finance.cashflow(user.organizationId, Math.min(Math.max(parseInt(months || '6', 10), 3), 12), (currency || 'EGP').toUpperCase());
  }
}

@Module({
  imports: [AuditModule],
  controllers: [FinanceController],
  providers: [FinanceService],
})
export class FinanceModule {}
