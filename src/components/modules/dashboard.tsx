'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell,
} from 'recharts';
import {
  ArrowRight, BadgeCheck, Banknote, Bot, FileText, Handshake, Layers,
  Receipt, ShieldAlert, Sparkles, Target, TrendingUp, Wallet, AlertTriangle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useT, fmtMoneyCompact, fmtNum, fmtDate, useDirProps } from '@/lib/i18n';
import type { DashboardSummary } from '@/lib/types';
import { PageHeader, StatCard, SectionCard, EmptyState, ErrorState, LoadingCards, StatusBadge, Spinner, Money } from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import type { ViewProps } from '../os/registry';

const STAGE_AR: Record<string, string> = {
  LEAD: 'عميل محتمل', QUALIFIED: 'مؤهل', PROPOSAL: 'عرض', NEGOTIATION: 'تفاوض', WON: 'فوز', LOST: 'خسارة',
};
const STAGE_EN: Record<string, string> = {
  LEAD: 'Lead', QUALIFIED: 'Qualified', PROPOSAL: 'Proposal', NEGOTIATION: 'Negotiation', WON: 'Won', LOST: 'Lost',
};

export default function DashboardModule({ navigate }: ViewProps) {
  const t = useT();
  const dir = useDirProps();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => api.get<DashboardSummary>('/dashboard/summary'),
    refetchInterval: 60_000,
  });

  if (isError) {
    return (
      <div>
        <PageHeader title={t('view.dashboard')} />
        <ErrorState message={(error as Error)?.message ?? t('common.apiError')} onRetry={() => refetch()} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t('view.dashboard')}
        subtitle={`${t('kpi.fxNote')} · ${data?.fxPolicy === 'PLACEHOLDER_STATIC' ? 'FX: static' : ''}`}
        actions={
          <>
            <Button size="sm" onClick={() => navigate('crm', 'leads')}><Sparkles className="me-1.5 h-3.5 w-3.5" />{t('leads.new')}</Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('ai-team', 'approvals')}><ShieldAlert className="me-1.5 h-3.5 w-3.5" />{t('kpi.approvals')}{data?.approvalsPending ? ` (${fmtNum(data.approvalsPending, dir.isRtl ? 'ar' : 'en')})` : ''}</Button>
          </>
        }
      />

      {isLoading || !data ? (
        <LoadingCards />
      ) : (
        <div className="space-y-5">
          {/* KPI grid */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={t('kpi.revenueReceived')} value={fmtMoneyCompact(data.revenueReceived)} icon={<Banknote className="h-4 w-4" />} accent hint={<CashHint data={data} />} delay={0} />
            <StatCard label={t('kpi.invoiced')} value={fmtMoneyCompact(data.invoiced)} icon={<FileText className="h-4 w-4" />} hint={<span>{t('kpi.outstanding')}: {fmtMoneyCompact(data.outstanding)}</span>} delay={0.05} />
            <StatCard label={t('kpi.pipeline')} value={fmtMoneyCompact(data.pipeline)} icon={<TrendingUp className="h-4 w-4" />} hint={<span>{t('kpi.pipelineWeighted')}: {fmtMoneyCompact(data.pipelineWeighted)}</span>} delay={0.1} />
            <StatCard label={t('kpi.mrr')} value={fmtMoneyCompact(data.recurringMrr)} icon={<Wallet className="h-4 w-4" />} delay={0.15} />
            <StatCard label={t('kpi.expenses')} value={fmtMoneyCompact(data.expensesThisMonth)} icon={<Receipt className="h-4 w-4" />} delay={0.2} />
            <StatCard label={t('kpi.activeClients')} value={fmtNum(data.activeClients, dir.isRtl ? 'ar' : 'en')} icon={<Handshake className="h-4 w-4" />} hint={`${t('kpi.activeProjects')}: ${fmtNum(data.activeProjects, dir.isRtl ? 'ar' : 'en')}`} delay={0.25} />
            <StatCard label={t('kpi.leads')} value={fmtNum(data.leadsTotal, dir.isRtl ? 'ar' : 'en')} icon={<Target className="h-4 w-4" />} hint={`${t('kpi.qualified')}: ${fmtNum(data.qualifiedLeads, dir.isRtl ? 'ar' : 'en')} · ${fmtNum(data.qualificationRate, dir.isRtl ? 'ar' : 'en')}%`} delay={0.3} />
            <StatCard label={t('kpi.agentRuns')} value={fmtNum(data.agentRunsLast7d, dir.isRtl ? 'ar' : 'en')} icon={<Bot className="h-4 w-4" />} hint={data.agentRunsFailedLast7d > 0 ? `${t('status.FAILED')}: ${fmtNum(data.agentRunsFailedLast7d, dir.isRtl ? 'ar' : 'en')}` : undefined} delay={0.35} />
          </div>

          {/* Charts row */}
          <div className="grid gap-4 lg:grid-cols-5">
            <SectionCard title={t('fin.cashflow')} className="lg:col-span-3">
              <div className="h-64" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.cashflow ?? []} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gReceived" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#a3e635" stopOpacity={0.5} />
                        <stop offset="100%" stopColor="#a3e635" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gInvoiced" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.4} />
                        <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'currentColor' }} opacity={0.6} />
                    <YAxis tick={{ fontSize: 11, fill: 'currentColor' }} opacity={0.6} tickFormatter={(v: number) => `${Math.round(v / 100000) / 10}M`} width={46} />
                    <Tooltip
                      contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }}
                      formatter={(v: number | string, name: string) => [fmtMoneyCompact(Number(v)), name]}
                    />
                    <Area type="monotone" dataKey="receivedMinor" name={t('kpi.revenueReceived')} stroke="#a3e635" fill="url(#gReceived)" strokeWidth={2} />
                    <Area type="monotone" dataKey="invoicedMinor" name={t('kpi.invoiced')} stroke="#38bdf8" fill="url(#gInvoiced)" strokeWidth={2} />
                    <Area type="monotone" dataKey="expensesMinor" name={t('kpi.expenses')} stroke="#fb7185" fill="transparent" strokeWidth={1.5} strokeDasharray="4 3" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard title={t('deals.pipeline')} className="lg:col-span-2">
              <div className="h-64" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dealsByStage} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" vertical={false} />
                    <XAxis dataKey="stage" tick={{ fontSize: 10, fill: 'currentColor' }} opacity={0.7} tickFormatter={(v: string) => (dir.isRtl ? STAGE_AR[v] ?? v : STAGE_EN[v] ?? v)} />
                    <YAxis tick={{ fontSize: 10, fill: 'currentColor' }} opacity={0.6} width={30} />
                    <Tooltip
                      contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }}
                      formatter={(v: number | string, _n, p) => [fmtNum(Number(v), 'en'), dir.isRtl ? STAGE_AR[(p as { payload?: { stage: string } }).payload?.stage ?? ''] ?? '' : '']}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {data.dealsByStage.map((entry) => (
                        <Cell key={entry.stage} fill={entry.stage === 'WON' ? '#a3e635' : entry.stage === 'LOST' ? '#fb7185' : '#38bdf8'} fillOpacity={0.85} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>

          {/* Lists row */}
          <div className="grid gap-4 lg:grid-cols-3">
            <SectionCard title={t('view.aiTeam.approvals')} action={<Button size="sm" variant="ghost" onClick={() => navigate('ai-team', 'approvals')}>{t('common.actions')}<ArrowRight className="me-1 h-3 w-3 flip-rtl" /></Button>}>
              {data.approvalsPending > 0 ? (
                <div className="flex items-center gap-3 rounded-lg border border-amber-500/25 bg-amber-500/10 p-3">
                  <ShieldAlert className="h-5 w-5 text-amber-500" />
                  <div className="flex-1 text-sm">
                    <p className="font-semibold">{fmtNum(data.approvalsPending, dir.isRtl ? 'ar' : 'en')} {t('kpi.approvals')}</p>
                    <p className="text-xs text-muted-foreground">{t('common.requiresApproval')}</p>
                  </div>
                </div>
              ) : (
                <EmptyState title={t('common.empty')} />
              )}
            </SectionCard>

            <SectionCard title={t('view.finance.invoices')}>
              {data.upcomingInvoices.length ? (
                <div className="space-y-2">
                  {data.upcomingInvoices.map((inv) => (
                    <button key={inv.id} onClick={() => navigate('finance', 'invoices', inv.id)} className="flex w-full items-center justify-between rounded-lg border p-2.5 text-start transition-colors hover:bg-secondary/60">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{inv.number} · {inv.clientName}</p>
                        <p className="text-[11px] text-muted-foreground">{t('common.dueDate')}: {fmtDate(inv.dueAt, dir.isRtl ? 'ar' : 'en')}</p>
                      </div>
                      <Money minor={inv.totalMinor} currency={inv.currency} className="text-sm font-bold" />
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState />
              )}
            </SectionCard>

            <SectionCard title={t('view.crm.activities')}>
              {data.recentActivity.length ? (
                <div className="os-scroll max-h-72 space-y-2.5 overflow-y-auto pe-1">
                  {data.recentActivity.map((a) => (
                    <div key={a.id} className="flex gap-2.5">
                      <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary">
                        {a.type === 'STAGE_CHANGE' ? <TrendingUp className="h-3 w-3" /> : a.type === 'TASK' ? <AlertTriangle className="h-3 w-3" /> : <BadgeCheck className="h-3 w-3" />}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">{a.subject}</p>
                        <p className="text-[11px] text-muted-foreground">{fmtDate(a.createdAt, dir.isRtl ? 'ar' : 'en')}{a.actor ? ` · ${a.actor}` : ''}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState />
              )}
            </SectionCard>
          </div>

          {/* Funnel */}
          <SectionCard title={`${t('kpi.leads')} — ${t('kpi.conversion')}: ${fmtNum(data.conversionRate, dir.isRtl ? 'ar' : 'en')}%`}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {data.leadsByStatus.map((l, i) => (
                <motion.div
                  key={l.status}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="rounded-lg border p-3 text-center"
                >
                  <p className="os-num text-lg font-bold">{fmtNum(l.count, dir.isRtl ? 'ar' : 'en')}</p>
                  <div className="mt-1"><StatusBadge status={l.status} label={t(`status.${l.status}` as Parameters<ReturnType<typeof useT>>[0])} /></div>
                </motion.div>
              ))}
            </div>
          </SectionCard>

          {data.overdueTasks > 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4">
              <Layers className="h-5 w-5 text-rose-500" />
              <p className="flex-1 text-sm">
                <span className="font-bold">{fmtNum(data.overdueTasks, dir.isRtl ? 'ar' : 'en')}</span> {t('kpi.overdueTasks')}
              </p>
              <Button size="sm" variant="outline" onClick={() => navigate('projects', 'board')}>{t('nav.projects')}</Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function CashHint({ data }: { data: DashboardSummary }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1">
      {t('kpi.cash')}: {fmtMoneyCompact(data.cashBalanceEstimate)}
    </span>
  );
}
