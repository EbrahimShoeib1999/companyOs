'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Play, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, qs } from '@/lib/api';
import { useT, fmtDateTime, fmtNum, useDirProps } from '@/lib/i18n';
import type { Agent, AgentRun, Paginated } from '@/lib/types';
import {
  EmptyState, ErrorState, LoadingCards, PageHeader, SectionCard, Spinner, StatusBadge, ViewTabs,
} from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ApprovalsPanel } from './growth';
import type { ViewProps } from '../os/registry';

type AiTab = 'agents' | 'runs' | 'approvals';

/** /ai-team/agents returns runs summary {count,lastStatus} — shape differs from shared Agent. */
type AgentListItem = {
  id: string; key: string; name: string; nameAr?: string | null; purpose?: string | null;
  model: string; enabled: boolean; requireApproval: boolean; toolPermissions: string[];
  runs: { count: number; lastStatus: string | null };
};

export default function AiTeamModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active = (['agents', 'runs', 'approvals'].includes(route.view) ? route.view : 'agents') as AiTab;
  const [tab, setTab] = React.useState<AiTab>(active);
  React.useEffect(() => { setTab(active); }, [active]);

  return (
    <div>
      <ViewTabs
        active={tab}
        onChange={(k) => navigate('ai-team', k)}
        tabs={[
          { key: 'agents', label: t('view.aiTeam.agents') },
          { key: 'runs', label: t('view.aiTeam.runs') },
          { key: 'approvals', label: t('view.aiTeam.approvals') },
        ]}
      />
      {tab === 'agents' && <AgentsView />}
      {tab === 'runs' && <RunsView />}
      {tab === 'approvals' && <ApprovalsPanel />}
    </div>
  );
}

/* ═══ Agents grid ═══ */

function AgentsView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const q = useQuery({ queryKey: ['agents'], queryFn: () => api.get<{ items: AgentListItem[]; total: number }>('/ai-team/agents') });

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => api.patch<Agent>(`/ai-team/agents/${id}`, { enabled }),
    onSuccess: (a) => {
      toast.success(`${a.name}: ${a.enabled ? t('common.enabled') : t('common.disabled')}`);
      void qc.invalidateQueries({ queryKey: ['agents'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <div>
      <PageHeader title={t('view.aiTeam.agents')} subtitle={q.data ? `${fmtNum(q.data.total, dir.isRtl ? 'ar' : 'en')} ${t('ai.agents')}` : undefined} />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.items.length === 0 ? <EmptyState /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.items.map((a) => (
            <div
              key={a.id}
              role="button"
              tabIndex={0}
              onClick={() => setDetailId(a.id)}
              onKeyDown={(e) => e.key === 'Enter' && setDetailId(a.id)}
              className="glass cursor-pointer rounded-xl p-4 transition-all hover:-translate-y-0.5 hover:border-lime-500/30"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary"><Bot className="h-4 w-4" /></span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{dir.isRtl && a.nameAr ? a.nameAr : a.name}</p>
                    <p className="os-num truncate text-[10px] text-muted-foreground">{a.key} · {a.model}</p>
                  </div>
                </div>
                <span onClick={(e) => e.stopPropagation()}>
                  <Switch checked={a.enabled} disabled={toggle.isPending} onCheckedChange={(v) => toggle.mutate({ id: a.id, enabled: v })} aria-label={t('ai.enable')} />
                </span>
              </div>
              {a.purpose ? <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{a.purpose}</p> : null}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="bg-secondary/60"><span className="os-num">{a.runs.count}</span>&nbsp;{t('ai.runs')}</Badge>
                {a.runs.lastStatus ? <StatusBadge status={a.runs.lastStatus} /> : null}
                {a.requireApproval ? <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-500">{t('common.requiresApproval')}</Badge> : null}
              </div>
            </div>
          ))}
        </div>
      )}
      <AgentDetailSheet agentId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}

/* ═══ Agent detail sheet + manual run ═══ */

function AgentDetailSheet({ agentId, onClose }: { agentId: string | null; onClose: () => void }) {
  const t = useT();
  const dir = useDirProps();
  const [runOpen, setRunOpen] = React.useState(false);
  const q = useQuery({
    queryKey: ['agent', agentId],
    queryFn: () => api.get<{ item: Agent | null; runs: AgentRun[] }>(`/ai-team/agents/${agentId}`),
    enabled: !!agentId,
  });

  return (
    <Sheet open={!!agentId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={dir.isRtl ? 'left' : 'right'} className="os-scroll w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader><SheetTitle>{t('ai.agents')}</SheetTitle></SheetHeader>
        {q.isLoading || !q.data ? (
          <div className="flex justify-center py-16"><Spinner className="h-6 w-6" /></div>
        ) : !q.data.item ? (
          <p className="px-4 text-sm text-muted-foreground">Agent not found.</p>
        ) : (
          <div className="space-y-4 px-4 pb-8">
            <div>
              <h3 className="text-lg font-bold">{q.data.item.name}</h3>
              {q.data.item.purpose ? <p className="mt-0.5 text-xs text-muted-foreground">{q.data.item.purpose}</p> : null}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <StatusBadge status={q.data.item.enabled ? 'ACTIVE' : 'DISCONNECTED'} label={q.data.item.enabled ? t('common.enabled') : t('common.disabled')} />
                <Badge variant="outline" className="bg-secondary/60">{t('ai.model')}: {q.data.item.model}</Badge>
                <Badge variant="outline" className="bg-secondary/60">{t('ai.provider')}: {q.data.item.providerKey}</Badge>
              </div>
            </div>

            <Button size="sm" onClick={() => setRunOpen(true)}><Zap className="me-1.5 h-3.5 w-3.5" />{t('ai.run')}</Button>

            {q.data.item.systemPrompt ? (
              <SectionCard title={t('ai.systemPrompt')}>
                <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed">{q.data.item.systemPrompt}</pre>
              </SectionCard>
            ) : null}

            <SectionCard title={t('ai.tools')}>
              <div className="flex flex-wrap gap-1.5">
                {(q.data.item.toolPermissions ?? []).length === 0
                  ? <span className="text-xs text-muted-foreground">{t('common.none')}</span>
                  : q.data.item.toolPermissions.map((tool) => <Badge key={tool} variant="outline" className="bg-secondary/60">{tool}</Badge>)}
              </div>
            </SectionCard>

            <SectionCard title={t('ai.runs')}>
              {q.data.runs.length === 0 ? <EmptyState /> : (
                <div className="space-y-2">
                  {q.data.runs.map((r) => (
                    <div key={r.id} className="rounded-lg border px-3 py-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={r.status} />
                        {r.latencyMs != null ? <span className="os-num text-muted-foreground">{r.latencyMs} ms</span> : null}
                        <span className="ms-auto text-muted-foreground">{fmtDateTime(r.startedAt, dir.isRtl ? 'ar' : 'en')}</span>
                      </div>
                      {r.error ? <p className="mt-1 text-rose-500">{t('ai.error')}: {r.error}</p> : null}
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>
        )}
        {agentId ? <RunDialog open={runOpen} onClose={() => setRunOpen(false)} agentId={agentId} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function RunDialog({ open, onClose, agentId }: { open: boolean; onClose: () => void; agentId: string }) {
  const t = useT();
  const qc = useQueryClient();
  const [input, setInput] = React.useState('{}');
  const run = useMutation({
    mutationFn: (input: Record<string, unknown>) => api.post<AgentRun>(`/ai-team/agents/${agentId}/runs`, { input }),
    onSuccess: (r) => {
      // Honest result: PROVIDER_UNAVAILABLE etc. surface as failures, never faked.
      if (r.status === 'SUCCEEDED') toast.success(`${t('ai.run')}: ${r.status}`);
      else toast.error(`${t('ai.run')} ${r.status}${r.error ? ` — ${r.error}` : ''}`);
      void qc.invalidateQueries({ queryKey: ['agents'] });
      void qc.invalidateQueries({ queryKey: ['agent', agentId] });
      void qc.invalidateQueries({ queryKey: ['ai-runs'] });
      onClose();
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t('ai.run')} — {t('ai.input')}</DialogTitle></DialogHeader>
        <Textarea dir="ltr" rows={6} className="font-mono text-xs" value={input} onChange={(e) => setInput(e.target.value)} placeholder="{}" />
        {run.isError ? <p className="text-xs text-rose-500">{run.error instanceof Error ? run.error.message : ''}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button disabled={run.isPending} onClick={() => { try { run.mutate(JSON.parse(input || '{}') as Record<string, unknown>); } catch { toast.error('Invalid JSON input'); } }}>
            {run.isPending ? <Spinner className="me-1.5" /> : <Play className="me-1.5 h-3.5 w-3.5" />}{t('ai.run')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ═══ Runs log ═══ */

function RunsView() {
  const t = useT();
  const dir = useDirProps();
  const q = useQuery({ queryKey: ['ai-runs'], queryFn: () => api.get<Paginated<AgentRun>>(`/ai-team/runs${qs({ pageSize: 30 })}`) });

  return (
    <div>
      <PageHeader title={t('view.aiTeam.runs')} subtitle={q.data ? `${fmtNum(q.data.total, dir.isRtl ? 'ar' : 'en')} ${t('common.items')}` : undefined} />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.items.length === 0 ? <EmptyState /> : (
        <div className="space-y-2">
          {q.data.items.map((r) => (
            <div key={r.id} className="glass rounded-xl px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={r.status} />
                <span className="min-w-0 truncate font-medium">{r.agent?.name ?? r.agentId}</span>
                {r.latencyMs != null ? <span className="os-num text-muted-foreground">{t('ai.latency')}: {r.latencyMs} ms</span> : null}
                <span className="ms-auto text-muted-foreground">{fmtDateTime(r.startedAt, dir.isRtl ? 'ar' : 'en')}</span>
              </div>
              {r.error ? <p className="mt-1 text-rose-500">{r.error}</p> : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
