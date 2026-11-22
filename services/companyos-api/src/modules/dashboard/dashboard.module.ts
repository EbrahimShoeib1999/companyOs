import { Controller, Get, Injectable, Module, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user';
import type { AuthUser } from '../../common/auth-user';
import { ok } from '../../common/response';

/**
 * PLACEHOLDER FX policy — static rates for reporting only, clearly labeled.
 * Replace with a traceable rates table before production use.
 */
export const FX_RATES: Record<string, number> = { EGP: 1, USD: 50, SAR: 13.5, AED: 13.6 };

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  /** rate[X] = value of 1 X expressed in EGP. Convert minor units src→target. */
  private toBase(minor: number, currency: string, target: string): number {
    const rate = FX_RATES[currency] ?? 1;
    const targetRate = FX_RATES[target] ?? 1;
    return Math.round((minor * rate) / targetRate);
  }

  async summary(orgId: string, targetCurrency = 'EGP') {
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
    const receivedByCurrency: Record<string, number> = {};
    for (const p of payments) receivedByCurrency[p.currency] = (receivedByCurrency[p.currency] || 0) + p.amountMinor;

    let invoiced = 0, outstanding = 0, overdue = 0;
    for (const inv of invoices) {
      invoiced += this.toBase(inv.totalMinor, inv.currency, targetCurrency);
      const unpaid = inv.totalMinor - inv.paidMinor;
      if (unpaid > 0 && inv.status !== 'PAID') {
        outstanding += this.toBase(unpaid, inv.currency, targetCurrency);
        if (inv.dueAt && inv.dueAt < now) overdue += this.toBase(unpaid, inv.currency, targetCurrency);
      }
    }
    const received = Object.entries(receivedByCurrency).reduce((s, [cur, amt]) => s + this.toBase(amt, cur, targetCurrency), 0);
    const pipeline = openDeals.reduce((s, d) => s + this.toBase(d.valueMinor, d.currency, targetCurrency), 0);
    const weighted = openDeals.reduce((s, d) => s + this.toBase(Math.round((d.valueMinor * d.probability) / 100), d.currency, targetCurrency), 0);
    const mrr = mrrRows._sum.mrrMinor
      ? Object.entries(
          clients.reduce<Record<string, number>>((acc, c) => { acc[c.currency] = (acc[c.currency] || 0) + c.mrrMinor; return acc; }, {}),
        ).reduce((s, [cur, amt]) => s + this.toBase(amt, cur, targetCurrency), 0)
      : 0;

    // ── 6-month cashflow series ──
    const [paymentsSeries, invoicesSeries, expensesSeries] = await Promise.all([
      this.prisma.payment.findMany({ where: { organizationId: orgId, receivedAt: { gte: sixMonthsAgo } }, select: { amountMinor: true, currency: true, receivedAt: true } }),
      this.prisma.invoice.findMany({ where: { organizationId: orgId, issueAt: { gte: sixMonthsAgo }, status: { not: 'DRAFT' } }, select: { totalMinor: true, currency: true, issueAt: true } }),
      this.prisma.expense.findMany({ where: { organizationId: orgId, status: 'APPROVED', spentAt: { gte: sixMonthsAgo } }, select: { amountMinor: true, currency: true, spentAt: true } }),
    ]);
    const months: Array<{ label: string; receivedMinor: number; invoicedMinor: number; expensesMinor: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const label = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const inBucket = (dt: Date) => dt >= d && dt < next;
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

    return ok({
      currency: targetCurrency,
      fxRates: FX_RATES,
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
}

@ApiTags('dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private dashboard: DashboardService) {}

  @Get('summary')
  async summary(@CurrentUser() user: AuthUser, @Query('currency') currency?: string) {
    return this.dashboard.summary(user.organizationId, (currency || 'EGP').toUpperCase());
  }
}

@Module({
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
