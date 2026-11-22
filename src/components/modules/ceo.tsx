'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useT, fmtDate, fmtDateTime, fmtNum, useDirProps } from '@/lib/i18n';
import type { Decision, Goal, KnowledgeDoc, WorkflowRun } from '@/lib/types';
import {
  EmptyState, ErrorState, LoadingCards, PageHeader, SectionCard, Spinner, StatusBadge, ViewTabs, Money,
} from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ViewProps } from '../os/registry';

type CeoTab = 'strategy' | 'goals' | 'decisions' | 'reports';

export default function CeoModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active = (['strategy', 'goals', 'decisions', 'reports'].includes(route.view) ? route.view : 'strategy') as CeoTab;
  const [tab, setTab] = React.useState<CeoTab>(active);
  React.useEffect(() => { setTab(active); }, [active]);

  return (
    <div>
      <ViewTabs
        active={tab}
        onChange={(k) => navigate('ceo', k)}
        tabs={[
          { key: 'strategy', label: t('view.ceo.strategy') },
          { key: 'goals', label: t('view.ceo.goals') },
          { key: 'decisions', label: t('view.ceo.decisions') },
          { key: 'reports', label: t('view.ceo.reports') },
        ]}
      />
      {tab === 'strategy' && <StrategyView />}
      {tab === 'goals' && <GoalsView />}
      {tab === 'decisions' && <DecisionsView />}
      {tab === 'reports' && <ReportsView />}
    </div>
  );
}

/* ═══ Strategy — knowledge docs (vision/mission/values/model) ═══ */

type StrategyResp = {
  vision: KnowledgeDoc | null; mission: KnowledgeDoc | null;
  values: KnowledgeDoc | null; model: KnowledgeDoc | null; docs: KnowledgeDoc[];
};

function StrategyView() {
  const t = useT();
  const dir = useDirProps();
  const q = useQuery({ queryKey: ['ceo-strategy'], queryFn: () => api.get<StrategyResp>('/ceo/strategy') });

  if (q.isLoading) return <LoadingCards count={2} />;
  if (q.isError) return <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />;
  const d = q.data;
  const cards: Array<[string, KnowledgeDoc | null]> = [
    ['Vision', d?.vision ?? null], ['Mission', d?.mission ?? null],
    ['Values', d?.values ?? null], ['Business model', d?.model ?? null],
  ];
  if (!d || d.docs.length === 0) {
    return <EmptyState title="No strategy documents yet" hint="Add docs with category STRATEGY in Knowledge (titles: Vision, Mission, Values, Model) and they will appear here." />;
  }
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {cards.map(([title, doc]) => (
        <SectionCard key={title} title={title} action={doc ? <span className="text-[10px] text-muted-foreground">v{doc.version}</span> : null}>
          {doc ? <p className="whitespace-pre-wrap text-sm leading-relaxed">{doc.body ?? '—'}</p> : <p className="text-xs text-muted-foreground">Not documented yet.</p>}
        </SectionCard>
      ))}
      <p className="text-[11px] text-muted-foreground md:col-span-2">
        Source: /ceo/strategy · {fmtNum(d.docs.length, dir.isRtl ? 'ar' : 'en')} STRATEGY doc(s) in Knowledge · updated {fmtDate(d.docs[0]?.updatedAt, dir.isRtl ? 'ar' : 'en')}
      </p>
    </div>
  );
}

/* ═══ Goals — real-data progress bars ═══ */

type ProgressItem = { goal: Goal; actual: { kind: 'money' | 'count'; value: number; currency?: string } | null; pct: number | null; note?: string | null };

function GoalsView() {
  const t = useT();
  const dir = useDirProps();
  const progress = useQuery({ queryKey: ['ceo-goals-progress'], queryFn: () => api.get<{ items: ProgressItem[]; metricsSnapshot: Record<string, unknown> }>('/ceo/goals/progress') });
  const goals = useQuery({ queryKey: ['ceo-goals'], queryFn: () => api.get<{ items: Goal[]; total: number }>('/ceo/goals') });

  return (
    <div>
      <PageHeader
        title={t('view.ceo.goals')}
        subtitle={goals.data ? `${fmtNum(goals.data.total, dir.isRtl ? 'ar' : 'en')} ${t('common.items')} · actuals computed from real data (FX placeholder for money)` : undefined}
      />
      {progress.isLoading ? <LoadingCards /> : progress.isError ? (
        <ErrorState message={progress.error?.message} onRetry={() => progress.refetch()} />
      ) : !progress.data || progress.data.items.length === 0 ? <EmptyState hint="Define goals to see live progress against real metrics." /> : (
        <div className="space-y-3">
          {progress.data.items.map(({ goal, actual, pct, note }) => (
            <div key={goal.id} className="glass rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold">{goal.title}</p>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status="" label={goal.metric} />
                  <StatusBadge status="" label={goal.period} />
                </div>
              </div>
              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    {actual
                      ? actual.kind === 'money'
                        ? <span>Actual: <Money minor={actual.value} currency={actual.currency ?? 'EGP'} /></span>
                        : <span>Actual: <span className="os-num">{fmtNum(actual.value, dir.isRtl ? 'ar' : 'en')}</span></span>
                      : 'Metric not computable yet'}
                  </span>
                  <span className="os-num font-bold">{pct != null ? `${pct}%` : '—'}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className={`h-full rounded-full ${pct == null ? 'bg-muted-foreground/40' : pct >= 75 ? 'bg-lime-500' : pct >= 40 ? 'bg-amber-500' : 'bg-rose-500'}`}
                    style={{ width: `${Math.max(2, Math.min(100, pct ?? 0))}%` }}
                  />
                </div>
                {note ? <p className="mt-1.5 text-[11px] text-muted-foreground">{note}</p> : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══ Decisions — timeline + create ═══ */

function DecisionsView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ title: '', context: '', rationale: '', followUp: '' });
  const list = useQuery({ queryKey: ['ceo-decisions'], queryFn: () => api.get<{ items: Decision[]; total: number }>('/ceo/decisions') });

  const create = useMutation({
    mutationFn: () => api.post<Decision>('/ceo/decisions', {
      title: form.title, context: form.context || undefined, rationale: form.rationale || undefined, followUp: form.followUp || undefined,
    }),
    onSuccess: () => {
      toast.success(t('common.created'));
      void qc.invalidateQueries({ queryKey: ['ceo-decisions'] });
      setForm({ title: '', context: '', rationale: '', followUp: '' });
      setOpen(false);
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <div>
      <PageHeader
        title={t('view.ceo.decisions')}
        actions={<Button size="sm" onClick={() => setOpen(true)} disabled={create.isPending}>+ {t('common.new')}</Button>}
      />
      {list.isLoading ? <LoadingCards /> : list.isError ? (
        <ErrorState message={list.error?.message} onRetry={() => list.refetch()} />
      ) : !list.data || list.data.items.length === 0 ? <EmptyState /> : (
        <div className="relative space-y-4 ps-5">
          <div className="absolute inset-y-2 start-2 w-px bg-border" />
          {list.data.items.map((d) => (
            <div key={d.id} className="relative">
              <div className="absolute -start-3 top-2 h-2.5 w-2.5 rounded-full bg-primary/70" />
              <div className="glass rounded-xl p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-bold">{d.title}</p>
                  <span className="text-[11px] text-muted-foreground">{fmtDateTime(d.decidedAt, dir.isRtl ? 'ar' : 'en')}{d.decider ? ` · ${d.decider.name}` : ''}</span>
                </div>
                {d.context ? <p className="mt-1.5 text-xs text-muted-foreground"><span className="font-semibold">Context:</span> {d.context}</p> : null}
                {d.rationale ? <p className="mt-1 text-xs"><span className="font-semibold">Rationale:</span> {d.rationale}</p> : null}
                {d.followUp ? <p className="mt-1 text-xs text-amber-500"><span className="font-semibold">Follow-up:</span> {d.followUp}</p> : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={(o) => !o && setOpen(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t('view.ceo.decisions')} — {t('common.new')}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label>Title <span className="text-destructive">*</span></Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Context</Label>
              <Textarea rows={2} value={form.context} onChange={(e) => setForm({ ...form, context: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Rationale</Label>
              <Textarea rows={2} value={form.rationale} onChange={(e) => setForm({ ...form, rationale: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Follow-up</Label>
              <Input value={form.followUp} onChange={(e) => setForm({ ...form, followUp: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={!form.title.trim() || create.isPending} onClick={() => create.mutate()}>
              {create.isPending ? <Spinner className="me-1.5" /> : null}{t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ═══ Reports — WF-08 weekly brief (honest empty state + trigger) ═══ */

function ReportsView() {
  const t = useT();
  const [run, setRun] = React.useState<WorkflowRun | null>(null);
  const trigger = useMutation({
    mutationFn: () => api.post<{ duplicateOf?: boolean; run: WorkflowRun }>(`/workflows/WF-08/trigger`, {}, `wf08-${Date.now()}`),
    onSuccess: (r) => {
      setRun(r.run);
      if (r.duplicateOf) toast.info('Idempotent replay — an identical run already exists');
      else if (r.run.status === 'SUCCEEDED') toast.success('WF-08 run succeeded');
      else toast.error(`WF-08 run ${r.run.status}${r.run.error ? ` — ${r.run.error}` : ''}`);
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <div>
      <PageHeader title={t('view.ceo.reports')} subtitle="WF-08 · weekly company brief draft" />
      <SectionCard title="WF-08 weekly brief draft">
        {run === null ? (
          <EmptyState
            title="No weekly brief generated yet"
            hint="Triggering WF-08 drafts a brief from real aggregates (revenue, pipeline, projects, support). Nothing is faked — if the run fails, the error is shown."
            action={
              <Button size="sm" className="mt-3" disabled={trigger.isPending} onClick={() => trigger.mutate()}>
                {trigger.isPending ? <Spinner className="me-1.5" /> : null}Run WF-08 now
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <StatusBadge status={run.status} />
              <span className="text-muted-foreground">{fmtDateTime(run.startedAt)}</span>
              {run.error ? <span className="text-rose-500">{run.error}</span> : null}
            </div>
            {run.steps && run.steps.length > 0 ? (
              <div className="space-y-1.5">
                {run.steps.map((s, i) => (
                  <div key={i} className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs">
                    <StatusBadge status={s.status} />
                    <div className="min-w-0">
                      <p className="font-medium">{s.step}</p>
                      {s.detail ? <p className="text-[11px] text-muted-foreground">{s.detail}</p> : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
