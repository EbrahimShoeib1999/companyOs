'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, Circle, CircleCheck } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useT, fmtDate, fmtNum, useDirProps } from '@/lib/i18n';
import type { ClientRecord, Company, Paginated } from '@/lib/types';
import { EmptyState, ErrorState, LoadingCards, PageHeader, StatusBadge, ViewTabs, Money } from '../os/ui-kit';
import type { ViewProps } from '../os/registry';

/**
 * NOTE: the backend has no /clients REST route yet — per task spec we read
 * GET /companies and keep items that have a `client` relation, then fetch each
 * company detail (which embeds the full ClientRecord: health, MRR, renewal,
 * onboardingSteps). Honest about the two-step fetch until /clients ships.
 */
type CompanyWithClient = Company & { client: ClientRecord };

export default function ClientsModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active = (route.view === 'onboarding' ? 'onboarding' : 'all') as 'all' | 'onboarding';
  const [tab, setTab] = React.useState<'all' | 'onboarding'>(active);
  React.useEffect(() => { setTab(active); }, [active]);

  return (
    <div>
      <ViewTabs
        active={tab}
        onChange={(k) => navigate('clients', k)}
        tabs={[
          { key: 'all', label: t('view.clients.all') },
          { key: 'onboarding', label: t('view.clients.onboarding') },
        ]}
      />
      {tab === 'all' ? <ClientsList onMode={false} /> : <ClientsList onMode />}
    </div>
  );
}

function useClients() {
  return useQuery({
    queryKey: ['clients'],
    queryFn: async () => {
      const list = await api.get<Paginated<Company>>('/companies?pageSize=100');
      const withClient = list.items.filter((c) => c.client);
      const details = await Promise.all(withClient.map((c) => api.get<Company & { client: ClientRecord | null }>(`/companies/${c.id}`)));
      return details.filter((d): d is CompanyWithClient => !!d.client);
    },
  });
}

function ClientsList({ onMode }: { onMode: boolean }) {
  const t = useT();
  const dir = useDirProps();
  const q = useClients();
  const items = React.useMemo(
    () => (q.data ?? []).filter((c) => (onMode ? (c.client.onboardingSteps?.length ?? 0) > 0 : true)),
    [q.data, onMode],
  );

  return (
    <div>
      <PageHeader
        title={onMode ? t('view.clients.onboarding') : t('view.clients.all')}
        subtitle={q.data ? `${fmtNum(onMode ? items.length : q.data.length, dir.isRtl ? 'ar' : 'en')} client(s)` : undefined}
      />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState
          message={q.error instanceof ApiError && q.error.status === 404 ? 'GET /companies returned 404 — clients data unavailable.' : q.error?.message}
          onRetry={() => q.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState hint={onMode ? 'No clients currently in onboarding (or none with onboarding steps).' : 'Clients appear once a deal is WON (WF-05) — none yet.'} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((c) => <ClientCard key={c.id} company={c} />)}
        </div>
      )}
    </div>
  );
}

function healthTone(score: number): string {
  return score >= 70 ? 'bg-lime-500' : score >= 40 ? 'bg-amber-500' : 'bg-rose-500';
}

function ClientCard({ company }: { company: CompanyWithClient }) {
  const t = useT();
  const dir = useDirProps();
  const c = company.client;
  const steps = c.onboardingSteps ?? [];
  const done = steps.filter((s) => s.done).length;

  return (
    <div className="glass rounded-xl p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs font-bold">
            <Building2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{dir.isRtl && company.nameAr ? company.nameAr : company.name}</p>
            <p className="truncate text-[11px] text-muted-foreground">{[company.industry, company.country].filter(Boolean).join(' · ') || '—'}</p>
          </div>
        </div>
        <StatusBadge status={c.status} label={t(`status.${c.status}` as Parameters<ReturnType<typeof useT>>[0])} />
      </div>

      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Health</span>
          <span className="os-num font-bold">{c.healthScore}/100</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
          <div className={`h-full rounded-full ${healthTone(c.healthScore)}`} style={{ width: `${Math.max(2, Math.min(100, c.healthScore))}%` }} />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span>MRR: {c.mrrMinor > 0 ? <Money minor={c.mrrMinor} currency={c.currency} /> : '—'}</span>
        <span>Renewal: {fmtDate(c.renewalAt, dir.isRtl ? 'ar' : 'en')}</span>
        {c._count ? <span className="text-muted-foreground">{c._count.projects} projects · {c._count.invoices} invoices · {c._count.tickets} tickets</span> : null}
      </div>

      {steps.length > 0 ? (
        <div className="mt-3 border-t pt-2.5">
          <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
            Onboarding: <span className="os-num">{done}</span>/<span className="os-num">{steps.length}</span>
          </p>
          <div className="grid grid-cols-1 gap-1">
            {steps.map((s) => (
              <div key={s.key} className="flex items-center gap-1.5 text-[11px]">
                {s.done ? <CircleCheck className="h-3.5 w-3.5 shrink-0 text-lime-500" /> : <Circle className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />}
                <span className={s.done ? '' : 'text-muted-foreground'}>{dir.isRtl && s.labelAr ? s.labelAr : s.label}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
