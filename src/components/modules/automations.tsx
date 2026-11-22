'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PlugZap, ShieldAlert, RefreshCw, Settings2, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, qs } from '@/lib/api';
import { useT, fmtDateTime, fmtNum, useDirProps } from '@/lib/i18n';
import type { Integration, IntegrationTestResult, Paginated, Workflow, WorkflowRun } from '@/lib/types';
import {
  EmptyState, ErrorState, LoadingCards, PageHeader, SectionCard, Spinner, StatusBadge, ViewTabs,
} from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { ViewProps } from '../os/registry';
import CeoCommandView from './ceo-command';

type AutoTab = 'command' | 'workflows' | 'runs' | 'errors' | 'integrations';

export default function AutomationsModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active = (['command', 'workflows', 'runs', 'errors', 'integrations'].includes(route.view) ? route.view : 'command') as AutoTab;
  const [tab, setTab] = React.useState<AutoTab>(active);
  React.useEffect(() => { setTab(active); }, [active]);

  return (
    <div>
      <ViewTabs
        active={tab}
        onChange={(k) => navigate('automations', k)}
        tabs={[
          { key: 'command', label: t('view.automations.command') },
          { key: 'workflows', label: t('view.automations.workflows') },
          { key: 'runs', label: t('view.automations.runs') },
          { key: 'errors', label: t('view.automations.errors') },
          { key: 'integrations', label: t('view.automations.integrations') },
        ]}
      />
      {tab === 'command' && <CeoCommandView />}
      {tab === 'workflows' && <WorkflowsView />}
      {tab === 'runs' && <RunsView status={undefined} />}
      {tab === 'errors' && <RunsView status="FAILED" />}
      {tab === 'integrations' && <IntegrationsView />}
    </div>
  );
}

/* ═══ Workflows — enable toggle + idempotent trigger ═══ */

function WorkflowsView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [runSheet, setRunSheet] = React.useState<WorkflowRun | null>(null);
  const q = useQuery({ queryKey: ['workflows'], queryFn: () => api.get<{ items: Array<Workflow & { runCount?: number }> }>('/workflows') });

  const toggle = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => api.patch<Workflow>(`/workflows/${id}`, { enabled }),
    onSuccess: (wf) => {
      toast.success(`${wf.name}: ${wf.enabled ? t('common.enabled') : t('common.disabled')}`);
      void qc.invalidateQueries({ queryKey: ['workflows'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  const trigger = useMutation({
    mutationFn: (key: string) => api.post<{ duplicateOf?: boolean; run: WorkflowRun }>(`/workflows/${key}/trigger`, {}, `ui-${key}-${Date.now()}`),
    onSuccess: (r) => {
      setRunSheet(r.run);
      if (r.duplicateOf) toast.info('Idempotent replay — identical run key already exists');
      else if (r.run.status === 'FAILED') toast.error(`Run FAILED${r.run.error ? ` — ${r.run.error}` : ''}`);
      else toast.success(`Run ${r.run.status} · ${r.run.steps?.length ?? 0} step(s)`);
      void qc.invalidateQueries({ queryKey: ['workflows'] });
      void qc.invalidateQueries({ queryKey: ['wf-runs'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <div>
      <PageHeader title={t('view.automations.workflows')} subtitle={t('wf.idempotent')} />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.items.length === 0 ? <EmptyState /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {q.data.items.map((wf) => (
            <div key={wf.id} className="glass rounded-xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-secondary/60 font-mono text-[10px]">{wf.key}</Badge>
                    <p className="truncate text-sm font-bold">{dir.isRtl && wf.nameAr ? wf.nameAr : wf.name}</p>
                  </div>
                  {wf.description ? <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{wf.description}</p> : null}
                </div>
                <Switch checked={wf.enabled} disabled={toggle.isPending} onCheckedChange={(v) => toggle.mutate({ id: wf.id, enabled: v })} aria-label={t('common.enabled')} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" disabled={!wf.enabled || trigger.isPending} onClick={() => trigger.mutate(wf.key)}>
                  {trigger.isPending ? <Spinner className="me-1.5" /> : <PlugZap className="me-1.5 h-3.5 w-3.5" />}
                  {t('wf.trigger')}
                </Button>
                {wf.lastRun ? <StatusBadge status={wf.lastRun.status} /> : null}
                <span className="os-num text-[11px] text-muted-foreground">{fmtNum(wf._count?.runs ?? wf.runCount ?? 0, dir.isRtl ? 'ar' : 'en')} {t('wf.runs')}</span>
                {wf.lastRun?.error ? <span className="w-full truncate text-[11px] text-rose-500">{wf.lastRun.error}</span> : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <Sheet open={!!runSheet} onOpenChange={(o) => !o && setRunSheet(null)}>
        <SheetContent side={dir.isRtl ? 'left' : 'right'} className="os-scroll w-full overflow-y-auto sm:max-w-md">
          <SheetHeader><SheetTitle>{t('wf.steps')}</SheetTitle></SheetHeader>
          {runSheet ? (
            <div className="space-y-3 px-4 pb-8">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge status={runSheet.status} />
                <span className="text-muted-foreground">{fmtDateTime(runSheet.startedAt, dir.isRtl ? 'ar' : 'en')}</span>
                {runSheet.error ? <span className="text-rose-500">{runSheet.error}</span> : null}
              </div>
              {(runSheet.steps ?? []).length === 0 ? <EmptyState /> : (
                <div className="space-y-1.5">
                  {runSheet.steps!.map((s, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs">
                      <StatusBadge status={s.status} />
                      <div className="min-w-0">
                        <p className="font-medium">{s.step}</p>
                        {s.detail ? <p className="text-[11px] text-muted-foreground">{s.detail}</p> : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

/* ═══ Runs (also the errors view with status=FAILED) ═══ */

const RUN_FILTERS = ['ALL', 'SUCCEEDED', 'FAILED', 'RUNNING'] as const;

function RunsView({ status }: { status?: 'FAILED' }) {
  const t = useT();
  const dir = useDirProps();
  const [filter, setFilter] = React.useState<string>(status ?? 'ALL');
  const active = status ?? filter;
  const q = useQuery({
    queryKey: ['wf-runs', active],
    queryFn: () => api.get<Paginated<WorkflowRun>>(`/workflow-runs${qs({ pageSize: 40, status: active === 'ALL' ? undefined : active })}`),
  });

  return (
    <div>
      <PageHeader title={status ? t('view.automations.errors') : t('view.automations.runs')} />
      {!status ? (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {RUN_FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${active === f ? 'border-primary bg-primary text-primary-foreground' : 'bg-secondary/60 text-muted-foreground hover:text-foreground'}`}
            >
              {f === 'ALL' ? t('common.all') : t(`status.${f}` as Parameters<ReturnType<typeof useT>>[0])}
            </button>
          ))}
        </div>
      ) : null}
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.items.length === 0 ? <EmptyState /> : (
        <div className="space-y-2">
          {q.data.items.map((r) => (
            <div key={r.id} className="glass rounded-xl px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={r.status} />
                <span className="min-w-0 truncate font-medium">{r.workflow?.name ?? r.workflowId ?? '—'}</span>
                <Badge variant="outline" className="bg-secondary/60 text-[10px]">{r.trigger}</Badge>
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

/* ═══ Integrations ═══ */

type StatusLabel = Parameters<ReturnType<typeof useT>>[0];

function IntegrationsView() {
  const t = useT();
  const q = useQuery({ queryKey: ['integrations'], queryFn: () => api.get<{ items: Integration[] }>('/workflows/integrations') });
  const [configuring, setConfiguring] = React.useState<Integration | null>(null);

  return (
    <div>
      <PageHeader title={t('view.automations.integrations')} subtitle={t('it.testNotSend')} />
      <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-500">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{t('wf.outboundBlocked')}</span>
      </div>
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.items.length === 0 ? <EmptyState /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {q.data.items.map((it) => (
            <IntegrationCard key={it.id} it={it} onConfigure={() => setConfiguring(it)} />
          ))}
        </div>
      )}
      <ConfigureSheet integration={configuring} onClose={() => setConfiguring(null)} />
    </div>
  );
}

function IntegrationCard({ it, onConfigure }: { it: Integration; onConfigure: () => void }) {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [result, setResult] = React.useState<IntegrationTestResult | null>(null);

  const test = useMutation({
    mutationFn: () => api.post<IntegrationTestResult>(`/workflows/integrations/${it.key}/test`),
    onSuccess: (r) => { setResult(r); void qc.invalidateQueries({ queryKey: ['integrations'] }); },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  const cat = it.catalog ?? null;
  const label = dir.isRtl && cat?.labelAr ? cat.labelAr : (cat?.label ?? it.name);
  const missing = it.credentialStatus?.missing ?? [];
  const detailTone = result
    ? (result.testStatus === 'HEALTHY' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500')
    : 'bg-secondary/50 text-muted-foreground';
  const shownDetail = result ? `${t('it.result')}: ${result.testStatus}${typeof result.latencyMs === 'number' && result.testStatus !== 'UNCONFIGURED' ? ` · ${result.latencyMs}ms` : ''}` : it.lastTestDetail;

  return (
    <SectionCard className="flex flex-col gap-2 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{label}</p>
          <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{it.key}</p>
        </div>
        <StatusBadge status={it.status} label={t(`status.${it.status}` as StatusLabel)} />
      </div>

      <p className="text-[11px] text-muted-foreground">
        {it.lastCheckedAt ? `${t('it.lastChecked')}: ${fmtDateTime(it.lastCheckedAt, dir.isRtl ? 'ar' : 'en')}` : t('it.neverChecked')}
        {it.lastTestStatus ? ` · ${it.lastTestStatus}` : ''}
      </p>

      {shownDetail ? <p className={`rounded-lg px-2 py-1 text-[11px] ${detailTone}`}>{shownDetail}</p> : null}

      {missing.length > 0 && cat ? (
        <div className="rounded-lg border border-rose-500/25 bg-rose-500/5 px-2 py-1.5 text-[11px]">
          <p className="font-semibold text-rose-500">{t('it.missingCreds')}: <span className="font-mono">{missing.join(', ')}</span></p>
          {cat.setupSteps?.length ? (
            <ul className="mt-1 list-disc ps-4 text-muted-foreground">
              {cat.setupSteps.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          ) : null}
          {cat.officialSetupUrl ? (
            <a href={cat.officialSetupUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sky-500 underline">
              <ExternalLink className="h-3 w-3" />{t('it.setupUrl')}
            </a>
          ) : null}
          {cat.oauth ? <p className="mt-1 text-muted-foreground">{t('it.oauthNote')}</p> : null}
        </div>
      ) : null}

      {cat?.costNote ? <p className="text-[10px] text-muted-foreground">{cat.costNote}</p> : null}

      <div className="mt-auto flex items-center gap-2 pt-1">
        <Button size="sm" variant="outline" onClick={() => test.mutate()} disabled={test.isPending}>
          {test.isPending ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
          <span className="ms-1.5">{test.isPending ? t('it.testing') : t('it.test')}</span>
        </Button>
        <Button size="sm" variant="ghost" onClick={onConfigure}>
          <Settings2 className="h-3.5 w-3.5" /><span className="ms-1.5">{t('it.configure')}</span>
        </Button>
      </div>
    </SectionCard>
  );
}

const CONFIG_FIELDS: Array<{ k: string; ph?: string }> = [
  { k: 'provider' },
  { k: 'fromAddress', ph: 'ops@company.com' },
  { k: 'replyTo' },
  { k: 'senderNumber', ph: '+20...' },
  { k: 'defaultModel' },
  { k: 'webhookBaseUrl', ph: 'https://' },
  { k: 'notes' },
];

function ConfigureSheet({ integration, onClose }: { integration: Integration | null; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [form, setForm] = React.useState<Record<string, string>>({});
  React.useEffect(() => {
    setForm({ provider: '', fromAddress: '', replyTo: '', senderNumber: '', defaultModel: '', webhookBaseUrl: '', notes: '', ...(integration?.config ?? {}) });
  }, [integration]);

  const save = useMutation({
    mutationFn: () => api.patch<{ key: string; config: Record<string, string> }>(`/workflows/integrations/${integration!.key}`, form),
    onSuccess: () => { toast.success(t('it.configSaved')); void qc.invalidateQueries({ queryKey: ['integrations'] }); onClose(); },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <Sheet open={!!integration} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent>
        <SheetHeader><SheetTitle>{t('it.configure')} — {integration?.name}</SheetTitle></SheetHeader>
        <div className="mt-4 space-y-4 overflow-y-auto">
          <p className="text-xs text-amber-500">{t('it.savedNotConnected')}</p>
          {CONFIG_FIELDS.map((f) => (
            <div key={f.k} className="space-y-1">
              <Label htmlFor={`cfg-${f.k}`} className="text-xs capitalize">{f.k}</Label>
              <Input
                id={`cfg-${f.k}`}
                value={form[f.k] ?? ''}
                placeholder={f.ph}
                onChange={(e) => setForm((prev) => ({ ...prev, [f.k]: e.target.value }))}
              />
            </div>
          ))}
          <div className="rounded-lg border bg-secondary/40 px-3 py-2 text-[11px] text-muted-foreground">
            {t('it.requiredEnv')}: <span className="font-mono">{(integration?.catalog?.requiredEnv ?? []).join(', ') || '—'}</span>
            <div className="mt-1">{t('it.missingCreds')}: <span className="font-mono">{(integration?.credentialStatus?.missing ?? []).join(', ') || '—'}</span></div>
          </div>
          <Button onClick={() => save.mutate()} disabled={save.isPending} className="w-full">{t('it.save')}</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
