'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, Play, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, qs } from '@/lib/api';
import { useT, fmtDateTime, useDirProps } from '@/lib/i18n';
import type { AgentRun, Approval, Campaign, Integration, Lead, Paginated } from '@/lib/types';
import {
  EmptyState, ErrorState, LoadingCards, PageHeader, SectionCard, Spinner, StatusBadge, ViewTabs, Money,
} from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ViewProps } from '../os/registry';

type GrowthTab = 'discovery' | 'sources' | 'campaigns' | 'approvals';
const TABS: GrowthTab[] = ['discovery', 'sources', 'campaigns', 'approvals'];

export default function GrowthModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active = (TABS.includes(route.view as GrowthTab) ? route.view : 'discovery') as GrowthTab;
  const [tab, setTab] = React.useState<GrowthTab>(active);
  React.useEffect(() => { setTab(active); }, [active]);

  return (
    <div>
      <ViewTabs
        active={tab}
        onChange={(k) => navigate('growth', k)}
        tabs={[
          { key: 'discovery', label: t('view.growth.discovery') },
          { key: 'sources', label: t('view.growth.sources') },
          { key: 'campaigns', label: t('view.growth.campaigns') },
          { key: 'approvals', label: t('view.growth.approvals') },
        ]}
      />
      {tab === 'discovery' && <DiscoveryView />}
      {tab === 'sources' && <SourcesView />}
      {tab === 'campaigns' && <CampaignsView />}
      {tab === 'approvals' && <ApprovalsPanel />}
    </div>
  );
}

/* ═══ Discovery — AI qualification queue ═══ */

function DiscoveryView() {
  const t = useT();
  const qc = useQueryClient();
  const queue = useQuery({ queryKey: ['growth-queue'], queryFn: () => api.get<Paginated<Lead>>(`/leads${qs({ status: 'QUALIFIED', scoreMin: 0, pageSize: 50 })}`) });
  const runs = useQuery({ queryKey: ['growth-runs'], queryFn: () => api.get<Paginated<AgentRun>>('/ai-team/runs?pageSize=8') });

  const process = useMutation({
    mutationFn: () => api.post<{ processed: number; results: Array<{ runId: string; status: string; error?: string }> }>('/ai-team/runs/process-pending'),
    onSuccess: (r) => {
      const failed = r.results.filter((x) => x.status === 'FAILED').length;
      if (r.processed === 0) toast.info('No pending qualification runs to process');
      else if (failed > 0) toast.warning(`Processed ${r.processed} · ${failed} FAILED (see runs)`);
      else toast.success(`Processed ${r.processed} qualification run(s)`);
      void qc.invalidateQueries({ queryKey: ['growth-queue'] });
      void qc.invalidateQueries({ queryKey: ['growth-runs'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <div>
      <PageHeader
        title={t('view.growth.discovery')}
        actions={
          <Button size="sm" disabled={process.isPending} onClick={() => process.mutate()}>
            {process.isPending ? <Spinner className="me-1.5" /> : <Play className="me-1.5 h-3.5 w-3.5" />}
            {t('ai.processPending')}
          </Button>
        }
      />
      {queue.isLoading ? <LoadingCards /> : queue.isError ? (
        <ErrorState message={queue.error?.message} onRetry={() => queue.refetch()} />
      ) : !queue.data || queue.data.items.length === 0 ? (
        <EmptyState hint="Qualified leads (score ≥ 0) appear here once AI qualification runs." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {queue.data.items.map((lead) => (
            <div key={lead.id} className="glass rounded-xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{lead.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{lead.company?.name ?? lead.email ?? '—'}</p>
                </div>
                {lead.score != null ? (
                  <span className="os-num flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">{lead.score}</span>
                ) : null}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <StatusBadge status={lead.status} label={t(`status.${lead.status}` as Parameters<ReturnType<typeof useT>>[0])} />
                {lead.source ? <span className="text-[11px] text-muted-foreground">· {lead.source.name}</span> : null}
              </div>
              {lead.aiSummary ? <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{lead.aiSummary}</p> : null}
            </div>
          ))}
        </div>
      )}

      <SectionCard title={t('ai.runs')} className="mt-5">
        {runs.isLoading ? <Spinner className="mx-auto my-4 h-5 w-5" /> : runs.isError ? (
          <ErrorState message={runs.error?.message} onRetry={() => runs.refetch()} />
        ) : !runs.data || runs.data.items.length === 0 ? <EmptyState /> : (
          <div className="space-y-2">
            {runs.data.items.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs">
                <StatusBadge status={r.status} />
                <span className="font-medium">{r.agent?.name ?? r.agentId}</span>
                {r.latencyMs != null ? <span className="os-num text-muted-foreground">{r.latencyMs} ms</span> : null}
                <span className="ms-auto text-muted-foreground">{fmtDateTime(r.startedAt)}</span>
                {r.error ? <p className="w-full text-rose-500">{r.error}</p> : null}
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

/* ═══ Sources — integrations + lead source mix ═══ */

function SourcesView() {
  const t = useT();
  const integrations = useQuery({ queryKey: ['integrations'], queryFn: () => api.get<{ items: Integration[] }>('/workflows/integrations') });
  const leads = useQuery({ queryKey: ['growth-source-leads'], queryFn: () => api.get<Paginated<Lead>>('/leads?pageSize=100') });

  const counts = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const l of leads.data?.items ?? []) {
      const key = l.source?.key ?? 'DIRECT';
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [leads.data]);

  return (
    <div>
      <PageHeader title={t('view.growth.sources')} />
      <SectionCard title="Lead sources (from current leads)" className="mb-4">
        {leads.isLoading ? <Spinner className="mx-auto my-3 h-5 w-5" /> : counts.length === 0 ? <EmptyState /> : (
          <div className="flex flex-wrap gap-2">
            {counts.map(([key, n]) => (
              <span key={key} className="rounded-lg border bg-secondary/60 px-2.5 py-1 text-xs">
                {key} · <span className="os-num font-bold">{n}</span>
              </span>
            ))}
          </div>
        )}
      </SectionCard>
      {integrations.isLoading ? <LoadingCards /> : integrations.isError ? (
        <ErrorState message={integrations.error?.message} onRetry={() => integrations.refetch()} />
      ) : !integrations.data || integrations.data.items.length === 0 ? <EmptyState /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {integrations.data.items.map((it) => (
            <div key={it.id} className="glass rounded-xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <p className="truncate text-sm font-bold">{it.name}</p>
                </div>
                <StatusBadge status={it.status} label={t(`status.${it.status}` as Parameters<ReturnType<typeof useT>>[0])} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{it.configHint ?? '—'}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══ Campaigns ═══ */

function CampaignsView() {
  const t = useT();
  const campaigns = useQuery({ queryKey: ['campaigns'], queryFn: () => api.get<Paginated<Campaign>>('/marketing/campaigns?pageSize=50') });
  return (
    <div>
      <PageHeader title={t('view.growth.campaigns')} />
      {campaigns.isLoading ? <LoadingCards /> : campaigns.isError ? (
        <ErrorState message={campaigns.error?.message} onRetry={() => campaigns.refetch()} />
      ) : !campaigns.data || campaigns.data.items.length === 0 ? <EmptyState /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {campaigns.data.items.map((c) => (
            <div key={c.id} className="glass rounded-xl p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-bold">{c.name}</p>
                <StatusBadge status={c.status} label={t(`status.${c.status}` as Parameters<ReturnType<typeof useT>>[0])} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {c.channel ? <span className="flex items-center gap-1"><Sparkles className="h-3 w-3" />{c.channel}</span> : null}
                <span>{t('common.value')}: {c.budgetMinor != null ? <Money minor={c.budgetMinor} currency={c.currency} /> : '—'}</span>
                {c._count ? <span><span className="os-num">{c._count.leads}</span> leads · <span className="os-num">{c._count.contentItems}</span> content</span> : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══ Approvals (shared pattern with ai-team) ═══ */

export function ApprovalsPanel() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [note, setNote] = React.useState('');
  // NOTE: /approvals DTO lacks @Type(() => Number) — sending pageSize=50 as a query
  // string fails IsInt validation (verified live). Omit paging params; default 20 is fine.
  const list = useQuery({ queryKey: ['approvals', 'PENDING'], queryFn: () => api.get<Paginated<Approval>>('/approvals?status=PENDING') });

  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'APPROVED' | 'REJECTED' }) =>
      api.post<Approval>(`/approvals/${id}/decide`, { decision, note: note || undefined }),
    onSuccess: (a) => {
      toast.success(`${a.title} → ${t(`status.${a.status}` as Parameters<ReturnType<typeof useT>>[0])}`);
      void qc.invalidateQueries({ queryKey: ['approvals'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <div>
      <PageHeader
        title={t('view.growth.approvals')}
        actions={<Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('common.notes')} className="w-full sm:w-56" />}
      />
      {list.isLoading ? <LoadingCards /> : list.isError ? (
        <ErrorState message={list.error?.message} onRetry={() => list.refetch()} />
      ) : !list.data || list.data.items.length === 0 ? (
        <EmptyState hint="Nothing is waiting for a decision right now." />
      ) : (
        <div className="space-y-3">
          {list.data.items.map((a) => {
            const p = (a.payload ?? {}) as {
              recipient?: string;
              contentHash?: string;
              draft?: { kind?: string; subject?: string; body?: string; raw?: string } | string;
            };
            const isOutreach = a.type === 'OUTREACH_SEND';
            // Legacy seeds may store `draft` as a plain string; normalize so its text is still shown honestly.
            const draft = typeof p.draft === 'string' ? { body: p.draft } : p.draft;
            return (
            <div key={a.id} className="glass rounded-xl p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{a.title}</p>
                  <p className="text-[11px] text-muted-foreground">{a.type} · {fmtDateTime(a.createdAt, dir.isRtl ? 'ar' : 'en')}{a.requestedBy ? ` · ${a.requestedBy}` : ''}</p>
                </div>
                <StatusBadge status={a.status} label={t(`status.${a.status}` as Parameters<ReturnType<typeof useT>>[0])} />
              </div>
              {isOutreach && draft ? (
                <div className="mt-3 space-y-1.5 rounded-lg border bg-secondary/30 p-3 text-[11px]">
                  <p className="font-bold text-foreground">{t('ap.outreachPreview')}</p>
                  <p><span className="text-muted-foreground">{t('ap.recipient')}:</span> <span className="font-mono" dir="ltr">{p.recipient ?? '—'}</span></p>
                  <p><span className="text-muted-foreground">{t('ap.subject')}:</span> {draft.subject ?? '—'}</p>
                  <pre className="os-scroll mt-1 max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-background/60 p-2 text-[10px]">{draft.body ?? draft.raw ?? '—'}</pre>
                  <p className="text-muted-foreground">
                    {t('ap.draftKind')}: {draft.kind === 'ai' ? t('common.ai') : draft.kind === 'template' ? t('common.template') : (draft.kind ?? '—')}
                  </p>
                  <p className="mt-1 rounded bg-amber-500/10 px-2 py-1 text-amber-500">{t('ap.outreachNote')}</p>
                </div>
              ) : null}
              <div className="mt-3 flex gap-2">
                <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: a.id, decision: 'APPROVED' })}>
                  {decide.isPending ? <Spinner className="me-1.5" /> : null}{t('fin.approve')}
                </Button>
                <Button size="sm" variant="destructive" disabled={decide.isPending} onClick={() => decide.mutate({ id: a.id, decision: 'REJECTED' })}>
                  {t('fin.reject')}
                </Button>
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
