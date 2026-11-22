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
exports.DashboardModule = exports.DashboardController = exports.DashboardService = exports.FX_RATES = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const prisma_service_1 = require("../../prisma.service");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const current_user_1 = require("../../common/decorators/current-user");
const response_1 = require("../../common/response");
/**
 * PLACEHOLDER FX policy — static rates for reporting only, clearly labeled.
 * Replace with a traceable rates table before production use.
 */
exports.FX_RATES = { EGP: 1, USD: 50, SAR: 13.5, AED: 13.6 };
let DashboardService = class DashboardService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    /** rate[X] = value of 1 X expressed in EGP. Convert minor units src→target. */
    toBase(minor, currency, target) {
        const rate = exports.FX_RATES[currency] ?? 1;
        const targetRate = exports.FX_RATES[target] ?? 1;
        return Math.round((minor * rate) / targetRate);
    }
    async summary(orgId, targetCurrency = 'EGP') {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
        const [payments, invoices, expensesAll, expensesMonth, openDeals, leadsByStatus, dealsByStage, clients, projects, overdueTasks, upcomingInvoiceRows, recentActivity, approvalsPending, agentRuns, mrrRows] = await Promise.all([
            this.prisma.payment.findMany({ where: { organizationId: orgId }, select: { amountMinor: true, currency: true, receivedAt: true } }),
            this.prisma.invoice.findMany({ where: { organizationId: orgId, status: { in: ['SENT', 'PARTIALLY_PAID', 'PAID', 'OVERDUE'] } }, select: { totalMinor: true, paidMinor: true, currency: true, dueAt: true, status: true } }),
            this.prisma.expense.aggregate({ where: { organizationId: orgId, status: 'APPROVED' }, _sum: { amountMinor: true } }),
            this.prisma.expense.aggregate({ where: { organizationId: orgId, status: 'APPROVED', spentAt: { gte: monthStart } }, _sum: { amountMinor: true } }),
            this.prisma.deal.findMany({ where: { organizationId: orgId, stage: { notIn: ['WON', 'LOST'] } }, select: { valueMinor: true, currency: true, probability: true } }),
            this.prisma.lead.groupBy({ by: ['status'], where: { organizationId: orgId }, _count: true }),
            this.prisma.deal.groupBy({ by: ['stage'], where: { organizationId: orgId }, _count: true, _sum: { valueMinor: true } }),
            this.prisma.client.findMany({ where: { organizationId: orgId }, select: { status: true, mrrMinor: true, currency: true } }),
            this.prisma.project.count({ where: { organizationId: orgId, status: { in: ['ACTIVE', 'PLANNING'] } } }),
            this.prisma.task.count({ where: { organizationId: orgId, status: { not: 'DONE' }, dueAt: { lt: now } } }),
            this.prisma.invoice.findMany({
                where: { organizationId: orgId, status: { in: ['SENT', 'PARTIALLY_PAID'] }, dueAt: { gte: now } },
                orderBy: { dueAt: 'asc' }, take: 5,
                include: { client: { include: { company: { select: { name: true } } } } },
            }),
            this.prisma.activity.findMany({
                where: { organizationId: orgId }, orderBy: { createdAt: 'desc' }, take: 10,
                include: { actor: { select: { name: true } }, lead: { select: { id: true, name: true } }, deal: { select: { id: true, title: true } } },
            }),
            this.prisma.approval.count({ where: { organizationId: orgId, status: 'PENDING' } }),
            this.prisma.agentRun.aggregate({
                where: { organizationId: orgId, startedAt: { gte: new Date(now.getTime() - 7 * 86400000) } },
                _count: true,
            }),
            this.prisma.client.aggregate({ where: { organizationId: orgId }, _sum: { mrrMinor: true } }),
        ]);
        const failedAgentRuns = await this.prisma.agentRun.count({
            where: { organizationId: orgId, startedAt: { gte: new Date(now.getTime() - 7 * 86400000) }, status: 'FAILED' },
        });
        // ── Money buckets ──
        const receivedByCurrency = {};
        for (const p of payments)
            receivedByCurrency[p.currency] = (receivedByCurrency[p.currency] || 0) + p.amountMinor;
        let invoiced = 0, outstanding = 0, overdue = 0;
        for (const inv of invoices) {
            invoiced += this.toBase(inv.totalMinor, inv.currency, targetCurrency);
            const unpaid = inv.totalMinor - inv.paidMinor;
            if (unpaid > 0 && inv.status !== 'PAID') {
                outstanding += this.toBase(unpaid, inv.currency, targetCurrency);
                if (inv.dueAt && inv.dueAt < now)
                    overdue += this.toBase(unpaid, inv.currency, targetCurrency);
            }
        }
        const received = Object.entries(receivedByCurrency).reduce((s, [cur, amt]) => s + this.toBase(amt, cur, targetCurrency), 0);
        const pipeline = openDeals.reduce((s, d) => s + this.toBase(d.valueMinor, d.currency, targetCurrency), 0);
        const weighted = openDeals.reduce((s, d) => s + this.toBase(Math.round((d.valueMinor * d.probability) / 100), d.currency, targetCurrency), 0);
        const mrr = mrrRows._sum.mrrMinor
            ? Object.entries(clients.reduce((acc, c) => { acc[c.currency] = (acc[c.currency] || 0) + c.mrrMinor; return acc; }, {})).reduce((s, [cur, amt]) => s + this.toBase(amt, cur, targetCurrency), 0)
            : 0;
        // ── 6-month cashflow series ──
        const [paymentsSeries, invoicesSeries, expensesSeries] = await Promise.all([
            this.prisma.payment.findMany({ where: { organizationId: orgId, receivedAt: { gte: sixMonthsAgo } }, select: { amountMinor: true, currency: true, receivedAt: true } }),
            this.prisma.invoice.findMany({ where: { organizationId: orgId, issueAt: { gte: sixMonthsAgo }, status: { not: 'DRAFT' } }, select: { totalMinor: true, currency: true, issueAt: true } }),
            this.prisma.expense.findMany({ where: { organizationId: orgId, status: 'APPROVED', spentAt: { gte: sixMonthsAgo } }, select: { amountMinor: true, currency: true, spentAt: true } }),
        ]);
        const months = [];
        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
            const label = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const inBucket = (dt) => dt >= d && dt < next;
            months.push({
                label,
                receivedMinor: paymentsSeries.filter((p) => inBucket(p.receivedAt)).reduce((s, p) => s + this.toBase(p.amountMinor, p.currency, targetCurrency), 0),
                invoicedMinor: invoicesSeries.filter((x) => inBucket(x.issueAt)).reduce((s, x) => s + this.toBase(x.totalMinor, x.currency, targetCurrency), 0),
                expensesMinor: expensesSeries.filter((x) => inBucket(x.spentAt)).reduce((s, x) => s + this.toBase(x.amountMinor, x.currency, targetCurrency), 0),
            });
        }
        const totalDeals = dealsByStage.reduce((s, d) => s + d._count, 0);
        const wonDeals = dealsByStage.find((d) => d.stage === 'WON')?._count ?? 0;
        const totalLeads = leadsByStatus.reduce((s, l) => s + l._count, 0);
        const qualifiedLeads = leadsByStatus
            .filter((l) => !['NEW', 'RESEARCHING', 'LOST', 'DO_NOT_CONTACT'].includes(l.status))
            .reduce((s, l) => s + l._count, 0);
        return (0, response_1.ok)({
            currency: targetCurrency,
            fxRates: exports.FX_RATES,
            fxPolicy: 'PLACEHOLDER_STATIC',
            revenueReceived: received,
            revenueReceivedByCurrency: receivedByCurrency,
            invoiced,
            outstanding,
            overdue,
            expensesAllTime: expensesAll._sum.amountMinor ?? 0,
            expensesThisMonth: expensesMonth._sum.amountMinor ?? 0,
            pipeline,
            pipelineWeighted: weighted,
            recurringMrr: mrr,
            cashBalanceEstimate: received - (expensesAll._sum.amountMinor ?? 0),
            leadsTotal: totalLeads,
            qualifiedLeads,
            leadsByStatus: leadsByStatus.map((l) => ({ status: l.status, count: l._count })),
            dealsByStage: dealsByStage.map((d) => ({ stage: d.stage, count: d._count, valueMinor: d._sum.valueMinor ?? 0 })),
            conversionRate: totalDeals ? Math.round((wonDeals / totalDeals) * 100) : 0,
            qualificationRate: totalLeads ? Math.round((qualifiedLeads / totalLeads) * 100) : 0,
            activeClients: clients.filter((c) => c.status === 'ACTIVE').length,
            activeProjects: projects,
            overdueTasks,
            upcomingInvoices: upcomingInvoiceRows.map((i) => ({
                id: i.id, number: i.number, dueAt: i.dueAt, totalMinor: i.totalMinor, paidMinor: i.paidMinor, currency: i.currency,
                clientName: i.client?.company?.name ?? '—',
            })),
            recentActivity: recentActivity.map((a) => ({
                id: a.id, type: a.type, subject: a.subject, createdAt: a.createdAt,
                actor: a.actor?.name ?? null, leadId: a.leadId, leadName: a.lead?.name ?? null, dealId: a.dealId, dealTitle: a.deal?.title ?? null,
            })),
            approvalsPending,
            agentRunsLast7d: agentRuns._count,
            agentRunsFailedLast7d: failedAgentRuns,
            cashflow: months,
        });
    }
};
exports.DashboardService = DashboardService;
exports.DashboardService = DashboardService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], DashboardService);
let DashboardController = class DashboardController {
    dashboard;
    constructor(dashboard) {
        this.dashboard = dashboard;
    }
    async summary(user, currency) {
        return this.dashboard.summary(user.organizationId, (currency || 'EGP').toUpperCase());
    }
};
exports.DashboardController = DashboardController;
__decorate([
    (0, common_1.Get)('summary'),
    __param(0, (0, current_user_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('currency')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], DashboardController.prototype, "summary", null);
exports.DashboardController = DashboardController = __decorate([
    (0, swagger_1.ApiTags)('dashboard'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Controller)('dashboard'),
    __metadata("design:paramtypes", [DashboardService])
], DashboardController);
let DashboardModule = class DashboardModule {
};
exports.DashboardModule = DashboardModule;
exports.DashboardModule = DashboardModule = __decorate([
    (0, common_1.Module)({
        controllers: [DashboardController],
        providers: [DashboardService],
        exports: [DashboardService],
    })
], DashboardModule);
