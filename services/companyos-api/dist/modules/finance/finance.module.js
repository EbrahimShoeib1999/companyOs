"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FinanceModule = exports.FinanceController = exports.FinanceService = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const prisma_service_1 = require("../../prisma.service");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const roles_1 = require("../../common/decorators/roles");
const current_user_1 = require("../../common/decorators/current-user");
const response_1 = require("../../common/response");
const audit_service_1 = require("../audit/audit.service");
const audit_module_1 = require("../audit/audit.module");
const pagination_dto_1 = require("../../common/dto/pagination.dto");
const PAYABLE_STATUSES = ['SENT', 'PARTIALLY_PAID', 'OVERDUE'];
class InvoiceItemDto {
    description;
    qty;
    unitMinor;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    __metadata("design:type", String)
], InvoiceItemDto.prototype, "description", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], InvoiceItemDto.prototype, "qty", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], InvoiceItemDto.prototype, "unitMinor", void 0);
class CreateInvoiceDto {
    clientId;
    dealId;
    dueAt;
    currency;
    isRecurring;
    notes;
    items;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInvoiceDto.prototype, "clientId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInvoiceDto.prototype, "dealId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInvoiceDto.prototype, "dueAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInvoiceDto.prototype, "currency", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateInvoiceDto.prototype, "isRecurring", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateInvoiceDto.prototype, "notes", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => InvoiceItemDto),
    __metadata("design:type", Array)
], CreateInvoiceDto.prototype, "items", void 0);
class UpdateInvoiceDto {
    dueAt;
    notes;
    items;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateInvoiceDto.prototype, "dueAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateInvoiceDto.prototype, "notes", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => InvoiceItemDto),
    __metadata("design:type", Array)
], UpdateInvoiceDto.prototype, "items", void 0);
class AllocationDto {
    invoiceId;
    amountMinor;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], AllocationDto.prototype, "invoiceId", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], AllocationDto.prototype, "amountMinor", void 0);
class CreatePaymentDto {
    clientId;
    amountMinor;
    currency;
    method = 'BANK_TRANSFER';
    receivedAt;
    reference;
    note;
    allocations;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreatePaymentDto.prototype, "clientId", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreatePaymentDto.prototype, "amountMinor", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreatePaymentDto.prototype, "currency", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['BANK_TRANSFER', 'CASH', 'CARD', 'WALLET', 'OTHER']),
    __metadata("design:type", String)
], CreatePaymentDto.prototype, "method", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreatePaymentDto.prototype, "receivedAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreatePaymentDto.prototype, "reference", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreatePaymentDto.prototype, "note", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => AllocationDto),
    __metadata("design:type", Array)
], CreatePaymentDto.prototype, "allocations", void 0);
class CreateExpenseDto {
    category;
    vendor;
    description;
    amountMinor;
    currency;
    projectId;
    spentAt;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    __metadata("design:type", String)
], CreateExpenseDto.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateExpenseDto.prototype, "vendor", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateExpenseDto.prototype, "description", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateExpenseDto.prototype, "amountMinor", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateExpenseDto.prototype, "currency", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateExpenseDto.prototype, "projectId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateExpenseDto.prototype, "spentAt", void 0);
let FinanceService = class FinanceService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async nextNumber(orgId, prefix, count) {
        const year = new Date().getFullYear();
        for (let attempt = 0; attempt < 5; attempt++) {
            const seq = (await count(orgId)) + 1 + attempt;
            const candidate = `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
            const exists = await this.prisma.invoice.findUnique({ where: { organizationId_number: { organizationId: orgId, number: candidate } } }).catch(() => null);
            const existsPay = prefix.startsWith('PAY')
                ? await this.prisma.payment.findUnique({ where: { organizationId_number: { organizationId: orgId, number: candidate } } })
                : exists;
            if (!existsPay && !exists)
                return candidate;
        }
        return `${prefix}-${year}-${Date.now()}`;
    }
    async createInvoice(user, dto) {
        if (!dto.items?.length)
            throw new common_1.BadRequestException('ITEMS_REQUIRED');
        const subtotalMinor = dto.items.reduce((s, it) => s + it.qty * it.unitMinor, 0);
        const currency = (dto.currency || 'EGP').toUpperCase();
        const number = await this.nextNumber(user.organizationId, 'INV', async (org) => this.prisma.invoice.count({ where: { organizationId: org } }));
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
    async createPayment(user, dto) {
        if (!dto.allocations?.length)
            throw new common_1.BadRequestException('ALLOCATIONS_REQUIRED');
        const sum = dto.allocations.reduce((s, a) => s + a.amountMinor, 0);
        if (sum > dto.amountMinor)
            throw new common_1.BadRequestException('ALLOCATION_EXCEEDS_PAYMENT');
        const currency = (dto.currency || 'EGP').toUpperCase();
        const result = await this.prisma.$transaction(async (tx) => {
            for (const alloc of dto.allocations) {
                const invoice = await tx.invoice.findFirst({ where: { id: alloc.invoiceId, organizationId: user.organizationId } });
                if (!invoice)
                    throw new common_1.NotFoundException(`INVOICE_NOT_FOUND:${alloc.invoiceId}`);
                if (invoice.status === 'VOID')
                    throw new common_1.BadRequestException('INVOICE_VOID');
                if (invoice.currency !== currency)
                    throw new common_1.BadRequestException('CURRENCY_MISMATCH');
                const unpaid = invoice.totalMinor - invoice.paidMinor;
                if (alloc.amountMinor > unpaid)
                    throw new common_1.BadRequestException(`ALLOCATION_EXCEEDS_UNPAID:${invoice.number}`);
            }
            const number = await this.nextNumber(user.organizationId, 'PAY', async (org) => this.prisma.payment.count({ where: { organizationId: org } }));
            const payment = await tx.payment.create({
                data: {
                    organizationId: user.organizationId,
                    number,
                    clientId: dto.clientId,
                    amountMinor: dto.amountMinor,
                    currency,
                    method: dto.method ?? 'BANK_TRANSFER',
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
                await tx.invoice.update({ where: { id: invoice.id }, data: { paidMinor, status: status } });
            }
            return payment;
        });
        await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'PAYMENT_RECORD', entity: 'payment', entityId: result.id, meta: { amountMinor: dto.amountMinor, currency } });
        return result;
    }
    async receivables(orgId) {
        const now = new Date();
        const invoices = await this.prisma.invoice.findMany({
            where: { organizationId: orgId, status: { in: [...PAYABLE_STATUSES] } },
            include: { client: { include: { company: { select: { name: true } } } } },
            orderBy: { dueAt: 'asc' },
        });
        const buckets = { current: { count: 0, minor: 0 }, d1_30: { count: 0, minor: 0 }, d31_60: { count: 0, minor: 0 }, d60plus: { count: 0, minor: 0 } };
        for (const inv of invoices) {
            const unpaid = inv.totalMinor - inv.paidMinor;
            if (unpaid <= 0)
                continue;
            if (!inv.dueAt || inv.dueAt >= now) {
                buckets.current.count++;
                buckets.current.minor += unpaid;
                continue;
            }
            const days = Math.floor((now.getTime() - inv.dueAt.getTime()) / 86400000);
            if (days <= 30) {
                buckets.d1_30.count++;
                buckets.d1_30.minor += unpaid;
            }
            else if (days <= 60) {
                buckets.d31_60.count++;
                buckets.d31_60.minor += unpaid;
            }
            else {
                buckets.d60plus.count++;
                buckets.d60plus.minor += unpaid;
            }
        }
        const overdue = invoices.filter((i) => i.dueAt && i.dueAt < now && i.totalMinor > i.paidMinor).slice(0, 20);
        return (0, response_1.ok)({ buckets, byCurrency: invoices.reduce((acc, i) => { const u = i.totalMinor - i.paidMinor; if (u > 0)
                acc[i.currency] = (acc[i.currency] || 0) + u; return acc; }, {}), overdue });
    }
    async cashflow(orgId, months = 6, target = 'EGP') {
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
        const [payments, invoices, expenses] = await Promise.all([
            this.prisma.payment.findMany({ where: { organizationId: orgId, receivedAt: { gte: start } }, select: { amountMinor: true, currency: true, receivedAt: true } }),
            this.prisma.invoice.findMany({ where: { organizationId: orgId, issueAt: { gte: start }, status: { not: 'DRAFT' } }, select: { totalMinor: true, currency: true, issueAt: true } }),
            this.prisma.expense.findMany({ where: { organizationId: orgId, status: 'APPROVED', spentAt: { gte: start } }, select: { amountMinor: true, currency: true, spentAt: true } }),
        ]);
        const rates = { EGP: 1, USD: 50, SAR: 13.5, AED: 13.6 };
        const toBase = (m, c) => Math.round((m * (rates[c] ?? 1)) / (rates[target] ?? 1));
        const series = [];
        for (let i = months - 1; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
            const inB = (dt) => dt >= d && dt < next;
            series.push({
                label: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
                receivedMinor: payments.filter((p) => inB(p.receivedAt)).reduce((s, p) => s + toBase(p.amountMinor, p.currency), 0),
                invoicedMinor: invoices.filter((x) => inB(x.issueAt)).reduce((s, x) => s + toBase(x.totalMinor, x.currency), 0),
                expensesMinor: expenses.filter((x) => inB(x.spentAt)).reduce((s, x) => s + toBase(x.amountMinor, x.currency), 0),
            });
        }
        return (0, response_1.ok)({ currency: target, fxPolicy: 'PLACEHOLDER_STATIC', months: series });
    }
};
exports.FinanceService = FinanceService;
exports.FinanceService = FinanceService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], FinanceService);
let FinanceController = class FinanceController {
    prisma;
    finance;
    audit;
    constructor(prisma, finance, audit) {
        this.prisma = prisma;
        this.finance = finance;
        this.audit = audit;
    }
    async accounts(user) {
        return (0, response_1.ok)({ items: await this.prisma.account.findMany({ where: { organizationId: user.organizationId }, orderBy: { code: 'asc' } }) });
    }
    async invoices(user, q) {
        const where = { organizationId: user.organizationId };
        if (q.q)
            where.number = { contains: q.q, mode: 'insensitive' };
        if (q.status)
            where.status = q.status;
        if (q.clientId)
            where.clientId = q.clientId;
        const [items, total] = await Promise.all([
            this.prisma.invoice.findMany({
                where, ...(0, pagination_dto_1.spreadPage)(q), orderBy: { issueAt: 'desc' },
                include: { client: { include: { company: { select: { name: true } } } }, _count: { select: { items: true } } },
            }),
            this.prisma.invoice.count({ where }),
        ]);
        return (0, response_1.ok)({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
    }
    async createInvoice(user, dto) {
        return (0, response_1.ok)(await this.finance.createInvoice(user, dto));
    }
    async invoice(user, id) {
        const invoice = await this.prisma.invoice.findFirst({
            where: { id, organizationId: user.organizationId },
            include: {
                items: true, allocations: true,
                client: { include: { company: true } },
                deal: { select: { id: true, title: true } },
            },
        });
        if (!invoice)
            throw new common_1.NotFoundException('INVOICE_NOT_FOUND');
        // OVERDUE is derived, never stored stale:
        if (invoice.status === 'SENT' && invoice.dueAt && invoice.dueAt < new Date()) {
            await this.prisma.invoice.update({ where: { id }, data: { status: 'OVERDUE' } });
            invoice.status = 'OVERDUE';
        }
        return (0, response_1.ok)(invoice);
    }
    async updateInvoice(user, id, dto) {
        const invoice = await this.prisma.invoice.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!invoice)
            throw new common_1.NotFoundException('INVOICE_NOT_FOUND');
        if (invoice.status !== 'DRAFT')
            throw new common_1.BadRequestException('ONLY_DRAFT_EDITABLE');
        const data = { notes: dto.notes, dueAt: dto.dueAt ? new Date(dto.dueAt) : undefined };
        if (dto.items?.length) {
            const subtotal = dto.items.reduce((s, it) => s + it.qty * it.unitMinor, 0);
            data.subtotalMinor = subtotal;
            data.totalMinor = subtotal;
            data.items = { deleteMany: {}, create: dto.items.map((it) => ({ description: it.description, qty: it.qty, unitMinor: it.unitMinor, totalMinor: it.qty * it.unitMinor })) };
        }
        return (0, response_1.ok)(await this.prisma.invoice.update({ where: { id }, data, include: { items: true } }));
    }
    async voidInvoice(user, id) {
        const invoice = await this.prisma.invoice.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!invoice)
            throw new common_1.NotFoundException('INVOICE_NOT_FOUND');
        if (invoice.paidMinor > 0)
            throw new common_1.BadRequestException('INVOICE_HAS_PAYMENTS');
        await this.prisma.invoice.update({ where: { id }, data: { status: 'VOID' } });
        await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'INVOICE_VOID', entity: 'invoice', entityId: id });
        return (0, response_1.ok)({ voided: true });
    }
    async payments(user, q) {
        const where = { organizationId: user.organizationId };
        if (q.clientId)
            where.clientId = q.clientId;
        const [items, total] = await Promise.all([
            this.prisma.payment.findMany({ where, ...(0, pagination_dto_1.spreadPage)(q), orderBy: { receivedAt: 'desc' }, include: { allocations: true } }),
            this.prisma.payment.count({ where }),
        ]);
        return (0, response_1.ok)({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
    }
    async createPayment(user, dto) {
        return (0, response_1.ok)(await this.finance.createPayment(user, dto));
    }
    async expenses(user, q) {
        const where = { organizationId: user.organizationId };
        if (q.status)
            where.status = q.status;
        if (q.projectId)
            where.projectId = q.projectId;
        const [items, total] = await Promise.all([
            this.prisma.expense.findMany({ where, ...(0, pagination_dto_1.spreadPage)(q), orderBy: { spentAt: 'desc' }, include: { project: { select: { id: true, name: true } } } }),
            this.prisma.expense.count({ where }),
        ]);
        return (0, response_1.ok)({ items, total, page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
    }
    async createExpense(user, dto) {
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
        return (0, response_1.ok)(expense);
    }
    async approveExpense(user, id) {
        const expense = await this.prisma.expense.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!expense)
            throw new common_1.NotFoundException('EXPENSE_NOT_FOUND');
        await this.prisma.expense.update({ where: { id }, data: { status: 'APPROVED' } });
        await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'EXPENSE_APPROVE', entity: 'expense', entityId: id });
        return (0, response_1.ok)({ approved: true });
    }
    async rejectExpense(user, id) {
        const expense = await this.prisma.expense.findFirst({ where: { id, organizationId: user.organizationId } });
        if (!expense)
            throw new common_1.NotFoundException('EXPENSE_NOT_FOUND');
        await this.prisma.expense.update({ where: { id }, data: { status: 'REJECTED' } });
        await this.audit.log({ organizationId: user.organizationId, actorId: user.userId, actorLabel: user.email, action: 'EXPENSE_REJECT', entity: 'expense', entityId: id });
        return (0, response_1.ok)({ rejected: true });
    }
    async receivables(user) {
        return this.finance.receivables(user.organizationId);
    }
    async cashflow(user, months, currency) {
        return this.finance.cashflow(user.organizationId, Math.min(Math.max(parseInt(months || '6', 10), 3), 12), (currency || 'EGP').toUpperCase());
    }
};
exports.FinanceController = FinanceController;
__decorate([
    (0, common_1.Get)('accounts'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "accounts", null);
__decorate([
    (0, common_1.Get)('invoices'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "invoices", null);
__decorate([
    (0, common_1.Post)('invoices'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN', 'FINANCE_MANAGER'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateInvoiceDto]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "createInvoice", null);
__decorate([
    (0, common_1.Get)('invoices/:id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "invoice", null);
__decorate([
    (0, common_1.Patch)('invoices/:id'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, UpdateInvoiceDto]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "updateInvoice", null);
__decorate([
    (0, common_1.Post)('invoices/:id/void'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN', 'FINANCE_MANAGER'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "voidInvoice", null);
__decorate([
    (0, common_1.Get)('payments'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "payments", null);
__decorate([
    (0, common_1.Post)('payments'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN', 'FINANCE_MANAGER'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreatePaymentDto]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "createPayment", null);
__decorate([
    (0, common_1.Get)('expenses'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "expenses", null);
__decorate([
    (0, common_1.Post)('expenses'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateExpenseDto]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "createExpense", null);
__decorate([
    (0, common_1.Post)('expenses/:id/approve'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN', 'FINANCE_MANAGER'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "approveExpense", null);
__decorate([
    (0, common_1.Post)('expenses/:id/reject'),
    (0, roles_1.Roles)('FOUNDER_CEO', 'ADMIN', 'FINANCE_MANAGER'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "rejectExpense", null);
__decorate([
    (0, common_1.Get)('receivables'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "receivables", null);
__decorate([
    (0, common_1.Get)('cashflow'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('months')),
    __param(2, (0, common_1.Query)('currency')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], FinanceController.prototype, "cashflow", null);
exports.FinanceController = FinanceController = __decorate([
    (0, swagger_1.ApiTags)('finance'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('finance'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        FinanceService,
        audit_service_1.AuditService])
], FinanceController);
let FinanceModule = class FinanceModule {
};
exports.FinanceModule = FinanceModule;
exports.FinanceModule = FinanceModule = __decorate([
    (0, common_1.Module)({
        imports: [audit_module_1.AuditModule],
        controllers: [FinanceController],
        providers: [FinanceService],
    })
], FinanceModule);
