import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../../common/auth-user';
import type { Decision, Goal } from '@prisma/client';

/**
 * PLACEHOLDER FX rates to EGP (labeled). The canonical map lives in the dashboard
 * module (other agent); duplicated here as a labeled placeholder, not a source of truth.
 */
const FX_PLACEHOLDER_TO_EGP: Record<string, number> = {
  EGP: 1,
  USD: 48.5,
  EUR: 52.5,
  SAR: 12.9,
  AED: 13.2,
  GBP: 61.5,
};

@Injectable()
export class CeoService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  // ─────────────────────────── strategy ───────────────────────────

  /** GET ceo/strategy — KnowledgeDoc category 'STRATEGY', title-keyed. Honest nulls if absent. */
  async strategy(orgId: string) {
    const docs = await this.prisma.knowledgeDoc.findMany({
      where: { organizationId: orgId, category: 'STRATEGY' },
      orderBy: { updatedAt: 'desc' },
    });
    const pick = (key: string) =>
      docs.find((d) => d.title.trim().toLowerCase() === key) ?? null;
    return {
      vision: pick('vision'),
      mission: pick('mission'),
      values: pick('values'),
      model: pick('model'),
      docs, // found docs array (may be empty — honest empty state)
    };
  }

  // ─────────────────────────── goals ───────────────────────────

  async listGoals(orgId: string, period?: string) {
    const where: Record<string, unknown> = { organizationId: orgId };
    if (period) where.period = period;
    const [items, total] = await Promise.all([
      this.prisma.goal.findMany({ where: where as never, orderBy: { createdAt: 'desc' } }),
      this.prisma.goal.count({ where: where as never }),
    ]);
    return { items, total };
  }

  async createGoal(orgId: string, dto: Partial<Goal>): Promise<Goal> {
    return this.prisma.goal.create({
      data: {
        organizationId: orgId,
        title: dto.title!,
        metric: dto.metric!,
        targetMinor: dto.targetMinor ?? null,
        targetCount: dto.targetCount ?? null,
        currency: dto.currency ?? null,
        period: dto.period!,
      },
    });
  }

  async updateGoal(orgId: string, id: string, dto: Partial<Goal>): Promise<Goal> {
    const goal = await this.prisma.goal.findFirst({ where: { id, organizationId: orgId } });
    if (!goal) throw new NotFoundException({ code: 'GOAL_NOT_FOUND', message: 'GOAL_NOT_FOUND' });
    const data: Record<string, unknown> = {};
    for (const k of ['title', 'targetMinor', 'targetCount', 'progress', 'period'] as const) {
      if (dto[k] !== undefined) data[k] = dto[k];
    }
    return this.prisma.goal.update({ where: { id }, data });
  }

  async deleteGoal(orgId: string, id: string): Promise<{ id: string; deleted: true }> {
    const goal = await this.prisma.goal.findFirst({ where: { id, organizationId: orgId } });
    if (!goal) throw new NotFoundException({ code: 'GOAL_NOT_FOUND', message: 'GOAL_NOT_FOUND' });
    await this.prisma.goal.delete({ where: { id } });
    return { id, deleted: true };
  }

  /**
   * GET ceo/goals/progress — computes actual per metric from REAL data
   * (payments sum converted to EGP with labeled placeholder FX, qualified leads,
   * active projects, deals won, invoiced sum) vs targets → [{goal, actual, pct}].
   */
  async goalsProgress(orgId: string) {
    const [paymentsByCurrency, invoicesByCurrency, qualifiedLeads, activeProjects, dealsWon, goals] =
      await Promise.all([
        this.prisma.payment.groupBy({ by: ['currency'], _sum: { amountMinor: true }, where: { organizationId: orgId } }),
        this.prisma.invoice.groupBy({ by: ['currency'], _sum: { totalMinor: true }, where: { organizationId: orgId } }),
        this.prisma.lead.count({ where: { organizationId: orgId, status: 'QUALIFIED' } }),
        this.prisma.project.count({ where: { organizationId: orgId, status: 'ACTIVE' } }),
        this.prisma.deal.count({ where: { organizationId: orgId, stage: 'WON' } }),
        this.prisma.goal.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: 'desc' } }),
      ]);

    const sumEgpMinor = (
      rows: Array<{ currency: string; _sum: Record<string, number | null> }>,
      field: 'amountMinor' | 'totalMinor',
    ) =>
      rows.reduce((acc, r) => {
        const rate = FX_PLACEHOLDER_TO_EGP[r.currency];
        const v = r._sum?.[field] ?? null;
        if (v == null) return acc;
        if (!rate) return acc + v; // unknown currency: raw sum, labeled in fxNote
        return acc + Math.round(v * rate);
      }, 0);

    const metrics: Record<string, { kind: 'money' | 'count'; value: number; currency?: string }> = {
      REVENUE_RECEIVED: { kind: 'money', value: sumEgpMinor(paymentsByCurrency as never, 'amountMinor'), currency: 'EGP' },
      INVOICED: { kind: 'money', value: sumEgpMinor(invoicesByCurrency as never, 'totalMinor'), currency: 'EGP' },
      QUALIFIED_LEADS: { kind: 'count', value: qualifiedLeads },
      ACTIVE_PROJECTS: { kind: 'count', value: activeProjects },
      DEALS_WON: { kind: 'count', value: dealsWon },
    };

    const items = goals.map((goal) => {
      const actual = metrics[goal.metric] ?? null;
      let pct: number | null = null;
      if (actual) {
        const target = goal.targetMinor ?? goal.targetCount ?? null;
        if (target != null && target > 0) pct = Math.round((actual.value / target) * 100);
      }
      return {
        goal,
        actual,
        pct,
        note: actual ? (actual.kind === 'money' ? 'money in minor units, converted to EGP via FX_PLACEHOLDER' : null) : 'metric not computable yet (no data pipeline for this metric key)',
      };
    });
    return {
      items,
      metricsSnapshot: {
        REVENUE_RECEIVED_EGP_MINOR: metrics.REVENUE_RECEIVED.value,
        INVOICED_EGP_MINOR: metrics.INVOICED.value,
        QUALIFIED_LEADS: qualifiedLeads,
        ACTIVE_PROJECTS: activeProjects,
        DEALS_WON: dealsWon,
        fxNote: 'converted with FX_PLACEHOLDER_TO_EGP (labeled placeholder rates)',
      },
    };
  }

  // ─────────────────────────── decisions ───────────────────────────

  async listDecisions(orgId: string) {
    const items = await this.prisma.decision.findMany({
      where: { organizationId: orgId },
      orderBy: { decidedAt: 'desc' },
      include: { decider: { select: { id: true, name: true, email: true } } },
    });
    return { items, total: items.length };
  }

  async createDecision(orgId: string, actor: AuthUser, dto: Partial<Decision>): Promise<Decision> {
    const decision = await this.prisma.decision.create({
      data: {
        organizationId: orgId,
        title: dto.title!,
        context: dto.context ?? null,
        rationale: dto.rationale ?? null,
        followUp: dto.followUp ?? null,
        decidedById: actor.userId,
      },
    });
    await this.audit.log({
      organizationId: orgId,
      actorId: actor.userId,
      actorLabel: actor.email,
      action: 'DECISION_RECORDED',
      entity: 'Decision',
      entityId: decision.id,
      meta: { title: decision.title },
    });
    return decision;
  }

  async deleteDecision(orgId: string, actor: AuthUser, id: string): Promise<{ id: string; deleted: true }> {
    const decision = await this.prisma.decision.findFirst({ where: { id, organizationId: orgId } });
    if (!decision) throw new NotFoundException({ code: 'DECISION_NOT_FOUND', message: 'DECISION_NOT_FOUND' });
    await this.prisma.decision.delete({ where: { id } });
    await this.audit.log({
      organizationId: orgId,
      actorId: actor.userId,
      actorLabel: actor.email,
      action: 'DECISION_DELETED',
      entity: 'Decision',
      entityId: id,
      meta: { title: decision.title },
    });
    return { id, deleted: true };
  }
}
