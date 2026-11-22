'use client';

/**
 * CEO Autonomous Command Center (Phase 6).
 * Natural-language command entry → persistent plan → live DAG progress →
 * artifact/review package → approve/reject/cancel bound to exact versions.
 * All security decisions are server-side; this view only surfaces state and
 * calls authorized endpoints.
 */
import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CheckCircle2, ChevronLeft, Pause, Play, Send, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, qs } from '@/lib/api';
import { useT, fmtDateTime, useDirProps } from '@/lib/i18n';
import { useSession } from '@/stores/session';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, ErrorState, LoadingCards, PageHeader, SectionCard, Spinner, StatusBadge } from '../os/ui-kit';
import type { ViewProps } from '../os/registry';

/* ── Server shapes (mirror API responses) ── */

interface PlanTaskView {
  taskKey: string;
  title: string;
  agentKey: string;
  toolKey: string;
  dependsOn: string[];
  riskCategory: string;
  completionCriteria?: string;
  reviewCriteria?: string;
}

interface PlanView {
  goal: string;
  deliverables: string[];
  assumptions: string[];
  externalActions: string[];
  approvalRequired: boolean;
  tasks: PlanTaskView[];
  estimatedCost?: { plannerActualTokens?: number; plannerActualCostUsd?: number | null; note?: string } | null;
}

interface RunTask {
  id: string;
  taskKey: string;
  title: string;
  agentKey: string;
  toolKey: string | null;
  status: string;
  dependsOn: string[];
  riskCategory: string;
  retryCount: number;
  maxRetries: number;
  latencyMs: number | null;
  error: string | null;
  usage: { model?: string; promptTokens?: number; completionTokens?: number; costUsdCents?: number | null } | null;
  artifacts: Array<{ id: string; title: string; filename: string; sha256?: string }> | null;
}

interface RunArtifact {
  id: string;
  title: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string | null;
  version: number;
  createdAt: string;
}

/** Approval review package (mirrors engine finalizeRun payload). */
interface ApprovalPayload {
  goal?: string | null;
  planVersion?: number;
  planSource?: string | null;
  deliverablesSummary?: {
    totalArtifacts?: number;
    artifactsList?: Array<{ id: string; title: string; filename: string; sha256?: string; mimeType?: string }>;
    tasksSucceeded?: number;
    tasksTotal?: number;
    qaAuditScore?: number | null;
    qaAssessment?: string | null;
    needsHumanReviewItems?: Array<{ taskKey: string; title: string; reason: string }>;
    needsHumanActionItems?: Array<{ taskKey: string; title: string; reason: string; handoff?: { instructions: string; where: string } | null }>;
    missingDeliverables?: string[];
    blockedItems?: Array<{ taskKey: string; title: string; reason: string }>;
  };
  costSummary?: { actualTokens?: number; actualCostUsdCents?: number; note?: string };
  plannedExternalActions?: string[];
  assumptions?: string[];
  reviewNotes?: string;
}

interface RunApproval {
  id: string;
  type: string;
  title: string;
  status: string;
  payload?: ApprovalPayload | null;
  decisionNote: string | null;
  decidedAt: string | null;
  invalidatedAt: string | null;
  createdAt: string;
}

/** Hybrid provider capability descriptor (mirrors API ProviderCapabilitiesService). */
interface ProviderCapability {
  id: string;
  kind: string;
  provider: string;
  model: string;
  docsRef: string;
  verdict: 'VERIFIED' | 'NOT_AVAILABLE' | 'QUOTA_EXHAUSTED' | 'UNVERIFIED' | 'UNCONFIGURED';
  evidence: string;
  retryAfter?: string;
  retryable: boolean;
  externalSideEffect: boolean;
  humanInteraction: string;
  humanAction?: { instructions: string; where: string } | null;
  checkedAt: string;
}

interface RunDetail {
  id: string;
  status: string;
  trigger: string;
  planVersion: number;
  plannerSource: string | null;
  pausedAt: string | null;
  pauseReason: string | null;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  input: { prompt?: string } | null;
  steps: Array<{ step: string; status: string; detail: string; at: string }> | null;
  planSnapshot: PlanView | null;
  tasks: RunTask[];
  artifacts: RunArtifact[];
  approvals: RunApproval[];
}

interface RunSummary {
  id: string;
  status: string;
  trigger: string;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  input: { prompt?: string } | null;
}

/* ── Main view ── */

export default function CeoCommandView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const role = useSession((s) => s.user?.role);
  const isCeo = role === 'FOUNDER_CEO' || role === 'ADMIN';

  const [prompt, setPrompt] = React.useState('');
  const [selectedRunId, setSelectedRunId] = React.useState<string | null>(null);

  const historyQ = useQuery({
    queryKey: ['cmd-runs'],
    queryFn: () => api.get<{ items: RunSummary[] }>(`/workflow-runs${qs({ pageSize: 12 })}`),
  });

  const submit = useMutation({
    mutationFn: (text: string) =>
      api.post<{ workflowRun: { id: string }; isDuplicate: boolean; plan: { source: string } }>(
        '/workflows/plan-and-execute',
        { prompt: text },
        `ceo-${Date.now()}`,
      ),
    onSuccess: (r) => {
      if (r.isDuplicate) toast.info('Duplicate request — existing run opened');
      else toast.success(r.plan?.source === 'GEMINI' ? t('cmd.plannerGemini') : t('cmd.plannerFallback'));
      setSelectedRunId(r.workflowRun.id);
      void qc.invalidateQueries({ queryKey: ['cmd-runs'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      {/* LEFT: command entry + history */}
      <div className="min-w-0 space-y-4">
        <PageHeader title={t('cmd.title')} subtitle={t('cmd.subtitle')} />
        <SectionCard className="p-4">
          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t('cmd.placeholder')}
            rows={6}
            maxLength={4000}
            className="resize-none text-sm"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">{prompt.length}/4000</span>
            <Button size="sm" disabled={!isCeo || prompt.trim().length < 12 || submit.isPending} onClick={() => submit.mutate(prompt.trim())}>
              {submit.isPending ? <Spinner className="me-1.5" /> : <Send className="me-1.5 h-3.5 w-3.5" />}
              {submit.isPending ? t('cmd.executing') : t('cmd.execute')}
            </Button>
          </div>
          {!isCeo ? <p className="mt-2 text-[11px] text-amber-500">{t('wf.outboundBlocked')}</p> : null}
        </SectionCard>

        <ProviderCapabilitiesCard />

        <SectionCard className="p-4">
          <p className="mb-2 text-xs font-bold">{t('cmd.runHistory')}</p>
          {historyQ.isLoading ? <LoadingCards /> : historyQ.isError ? (
            <ErrorState message={historyQ.error?.message} onRetry={() => historyQ.refetch()} />
          ) : !historyQ.data || historyQ.data.items.length === 0 ? <EmptyState /> : (
            <div className="space-y-1.5">
              {historyQ.data.items.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setSelectedRunId(r.id)}
                  className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-start text-xs transition-colors hover:bg-secondary/60 ${selectedRunId === r.id ? 'border-primary' : ''}`}
                >
                  <StatusBadge status={r.status} />
                  <span className="min-w-0 flex-1 truncate">{r.input?.prompt ?? r.trigger}</span>
                  <span className="shrink-0 text-muted-foreground">{fmtDateTime(r.startedAt, dir.isRtl ? 'ar' : 'en')}</span>
                </button>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* RIGHT: selected run detail */}
      {selectedRunId ? (
        <RunDetailPanel runId={selectedRunId} onChanged={() => qc.invalidateQueries({ queryKey: ['cmd-runs'] })} onBack={() => setSelectedRunId(null)} isCeo={isCeo} />
      ) : (
        <SectionCard className="flex min-h-[300px] items-center justify-center p-4">
          <EmptyState title={t('cmd.title')} hint={t('cmd.subtitle')} />
        </SectionCard>
      )}
    </div>
  );
}

/* ── Run detail with live polling ── */

function RunDetailPanel({ runId, onChanged, onBack, isCeo }: { runId: string; onChanged: () => void; onBack: () => void; isCeo: boolean }) {
  const t = useT();
  const dir = useDirProps();
  const q = useQuery({
    queryKey: ['cmd-run', runId],
    queryFn: () => api.get<RunDetail>(`/workflows/runs/${runId}`),
    refetchInterval: (qq) => {
      const st = qq.state.data?.status;
      return st === 'RUNNING' || st === 'PAUSED' ? 5000 : false;
    },
  });

  const ctl = useMutation({
    mutationFn: ({ action, body }: { action: 'pause' | 'resume' | 'cancel'; body?: unknown }) =>
      api.post<{ status: string }>(`/workflows/runs/${runId}/${action}`, body ?? {}),
    onSuccess: (r) => { toast.success(`Run → ${r.status}`); void q.refetch(); onChanged(); },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  if (q.isLoading) return <LoadingCards />;
  if (q.isError) return <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />;
  const run = q.data;
  if (!run) return <EmptyState />;

  const plan = run.planSnapshot;
  const active = run.status === 'RUNNING' || run.status === 'PAUSED';

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onClick={onBack}><ChevronLeft className="me-1 h-4 w-4 rtl:rotate-180" />{t('common.close')}</Button>
        <StatusBadge status={run.status} />
        <Badge variant="outline" className="bg-secondary/60 text-[10px]">{t('view.automations.command')} · v{run.planVersion}</Badge>
        <span className="ms-auto text-[11px] text-muted-foreground">{fmtDateTime(run.startedAt, dir.isRtl ? 'ar' : 'en')}</span>
        {isCeo && active ? (
          <div className="flex gap-1.5">
            {run.status === 'RUNNING' ? (
              <Button size="sm" variant="secondary" disabled={ctl.isPending} onClick={() => ctl.mutate({ action: 'pause', body: { reason: 'Paused from CEO console' } })}>
                <Pause className="me-1 h-3.5 w-3.5" />{t('cmd.pause')}
              </Button>
            ) : (
              <Button size="sm" variant="secondary" disabled={ctl.isPending} onClick={() => ctl.mutate({ action: 'resume' })}>
                <Play className="me-1 h-3.5 w-3.5" />{t('cmd.resume')}
              </Button>
            )}
            <Button size="sm" variant="outline" disabled={ctl.isPending} onClick={() => ctl.mutate({ action: 'cancel', body: { reason: 'Cancelled by CEO' } })}>
              <Ban className="me-1 h-3.5 w-3.5" />{t('cmd.cancelRun')}
            </Button>
          </div>
        ) : null}
      </div>

      {run.input?.prompt ? (
        <SectionCard className="p-4">
          <p className="text-xs font-bold text-muted-foreground">{t('cmd.title')}</p>
          <p className="mt-1 text-sm">{run.input.prompt}</p>
          {run.error ? <p className="mt-1 text-xs break-words text-rose-500">{run.error}</p> : null}
        </SectionCard>
      ) : null}

      {plan ? (
        <SectionCard className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold">{plan.goal}</p>
            <Badge variant="outline" className="bg-secondary/60 text-[10px]">
              {run.plannerSource === 'GEMINI' ? t('cmd.plannerGemini') : t('cmd.plannerFallback')}
            </Badge>
          </div>
          {plan.assumptions?.length ? (
            <div className="mt-2">
              <p className="text-xs font-bold text-amber-500">{t('cmd.assumptions')}</p>
              <ul className="mt-1 list-disc space-y-0.5 ps-5 text-xs text-muted-foreground">
                {plan.assumptions.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </div>
          ) : null}
          <div className="mt-2 text-xs">
            <p className="font-bold">{t('cmd.externalActions')}</p>
            {(plan.externalActions ?? []).length === 0 ? (
              <p className="mt-0.5 text-emerald-500">{t('cmd.externalNone')}</p>
            ) : (
              <ul className="mt-1 list-disc space-y-0.5 ps-5 text-rose-500">
                {plan.externalActions.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            )}
            <p className="mt-1 text-muted-foreground">{t('cmd.approvalNote')}</p>
            {plan.estimatedCost ? (
              <p className="mt-1 text-muted-foreground">
                {t('cmd.usage')}: {plan.estimatedCost.plannerActualTokens ?? 0} tok
                {plan.estimatedCost.plannerActualCostUsd != null ? ` · $${plan.estimatedCost.plannerActualCostUsd}` : ''} — {plan.estimatedCost.note ?? t('cmd.costNote')}
              </p>
            ) : null}
          </div>
        </SectionCard>
      ) : null}

      {/* Tasks / DAG */}
      <SectionCard className="p-4">
        <p className="mb-2 text-sm font-bold">{t('cmd.tasks')}</p>
        <div className="space-y-1.5">
          {run.tasks.map((tk) => (
            <TaskRow key={tk.id} task={tk} />
          ))}
        </div>
      </SectionCard>

      {/* Approvals */}
      <ApprovalSection run={run} isCeo={isCeo} onDecided={() => { void q.refetch(); onChanged(); }} />

      {/* Artifacts */}
      <SectionCard className="p-4">
        <p className="mb-2 text-sm font-bold">{t('cmd.artifacts')}</p>
        {run.artifacts.length === 0 ? <p className="text-xs text-muted-foreground">{t('cmd.noArtifacts')}</p> : (
          <div className="space-y-1.5">
            {run.artifacts.map((a) => <ArtifactRow key={a.id} artifact={a} />)}
          </div>
        )}
      </SectionCard>

      {/* Events */}
      <SectionCard className="p-4">
        <p className="mb-2 text-sm font-bold">{t('cmd.events')}</p>
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {(run.steps ?? []).slice(-30).reverse().map((s, i) => (
            <div key={i} className="flex items-start gap-2 text-[11px]">
              <StatusBadge status={s.status} />
              <span className="font-mono text-muted-foreground">{fmtDateTime(s.at, dir.isRtl ? 'ar' : 'en')}</span>
              <span className="min-w-0 flex-1 break-words"><b>{s.step}</b> — {s.detail}</span>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}

/* ── Task row ── */

function TaskRow({ task }: { task: RunTask }) {
  const t = useT();
  const [open, setOpen] = React.useState(false);
  const tokens = task.usage?.promptTokens ?? 0;
  const cost = typeof task.usage?.costUsdCents === 'number' ? `$${(task.usage.costUsdCents / 100).toFixed(4)}` : null;
  return (
    <div className="rounded-lg border px-3 py-2 text-xs">
      <button className="flex w-full items-start gap-2 text-start" onClick={() => setOpen((v) => !v)}>
        <StatusBadge status={task.status} />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{task.title}</p>
          <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground">
            <span>{t('cmd.agent')}: <b className="font-mono">{task.agentKey}</b></span>
            <span>{t('cmd.tool')}: <b className="font-mono">{task.toolKey ?? '—'}</b></span>
            <span>{t('cmd.risk')}: <b>{task.riskCategory}</b></span>
            {task.dependsOn.length > 0 ? <span>{t('cmd.dependsOn')}: <b className="font-mono">{task.dependsOn.join(', ')}</b></span> : null}
            {task.retryCount > 0 ? <span>retry {task.retryCount}/{task.maxRetries}</span> : null}
            {tokens > 0 ? <span>{tokens} tok{cost ? ` · ${cost}` : ''}</span> : null}
          </p>
        </div>
      </button>
      {task.error ? <p className={`mt-1 break-words text-[11px] text-rose-500 ${open ? '' : 'line-clamp-2'}`}>{task.error}</p> : null}
      {open ? (
        <div className="mt-2 space-y-1 border-t pt-2 text-[11px] text-muted-foreground">
          <p>{task.id}</p>
          {task.latencyMs != null ? <p>latency {task.latencyMs}ms</p> : null}
          {task.usage?.model ? <p className="font-mono">{task.usage.model}</p> : null}
          {task.artifacts && task.artifacts.length > 0 ? <p>{task.artifacts.length} artifact(s)</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/* ── Artifact row with authorized preview fetch ── */

function ArtifactRow({ artifact }: { artifact: RunArtifact }) {
  const t = useT();
  const [content, setContent] = React.useState<string | null>(null);
  const [imageB64, setImageB64] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const isImage = artifact.mimeType.startsWith('image/');
  const preview = useMutation({
    mutationFn: () =>
      api.get<{ content?: string; contentBase64?: string | null; storagePath: string }>(`/workflows/artifacts/${artifact.id}`),
    onSuccess: (d) => {
      if (isImage && d.contentBase64) setImageB64(d.contentBase64);
      else setContent(typeof d.content === 'string' && d.content.length > 0 ? d.content.slice(0, 20000) : null);
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });
  return (
    <div className="rounded-lg border px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-medium">{artifact.title}</span>
        <Badge variant="outline" className="bg-secondary/60 text-[10px]">v{artifact.version}</Badge>
        <span className="text-[10px] text-muted-foreground">{artifact.mimeType} · {Math.round(artifact.sizeBytes / 1024)} KB</span>
        <Button size="sm" variant="ghost" disabled={preview.isPending} onClick={() => { if (!open && !preview.isPending) preview.mutate(); setOpen((v) => !v); }}>
          {preview.isPending ? <Spinner className="me-1" /> : null}
          {open ? t('common.close') : isImage ? t('cmd.previewImage') : t('ai.output')}
        </Button>
      </div>
      <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">{artifact.filename}{artifact.sha256 ? ` · sha256:${artifact.sha256.slice(0, 12)}…` : ''}</p>
      {open && isImage && imageB64 ? (
        // Real generated bytes served base64 by the binary-safe artifact reader.
        // This is the actual image file, not a placeholder or mock.
        <img
          src={`data:${artifact.mimeType};base64,${imageB64}`}
          alt={artifact.title}
          className="os-scroll mt-2 max-h-80 w-auto max-w-full rounded-lg border object-contain"
        />
      ) : null}
      {open && !isImage && content != null ? (
        <pre className="os-scroll mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-secondary/40 p-2 text-[10px]">{content}</pre>
      ) : null}
      {open && !preview.isPending && (isImage ? imageB64 === null : content === null) ? <p className="mt-1 text-[10px] text-muted-foreground">{t('common.none')}</p> : null}
    </div>
  );
}

/* ── Approval package section ── */

function ApprovalSection({ run, isCeo, onDecided }: { run: RunDetail; isCeo: boolean; onDecided: () => void }) {
  const t = useT();
  if (run.approvals.length === 0) return null;
  return (
    <SectionCard className="p-4">
      <p className="mb-2 text-sm font-bold">{t('view.aiTeam.approvals')}</p>
      <div className="space-y-3">
        {run.approvals.map((ap) => (
          <ApprovalCard key={ap.id} approval={ap} isCeo={isCeo} onDecided={onDecided} />
        ))}
      </div>
    </SectionCard>
  );
}

function ApprovalCard({ approval, isCeo, onDecided }: { approval: RunApproval; isCeo: boolean; onDecided: () => void }) {
  const t = useT();
  const [ack, setAck] = React.useState(false);
  const decide = useMutation({
    mutationFn: ({ decision }: { decision: 'APPROVED' | 'REJECTED' }) =>
      api.post<{ status: string }>(`/approvals/${approval.id}/decide`, { decision, note: decision === 'APPROVED' ? 'Approved from CEO command center after reviewing exact package' : 'Rejected from CEO command center' }),
    onSuccess: (r) => { toast.success(`Approval → ${r.status}`); onDecided(); },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  const ds = approval.payload?.deliverablesSummary;
  const missing = ds?.needsHumanActionItems ?? [];
  const blocked = ds?.blockedItems ?? [];
  const review = ds?.needsHumanReviewItems ?? [];
  const external = approval.payload?.plannedExternalActions ?? [];
  // Approving an imperfect package (missing/blocked deliverables) or one that
  // lists intended external actions requires an explicit acknowledgement first.
  const needsAck = missing.length > 0 || blocked.length > 0 || review.length > 0 || external.length > 0;

  return (
    <div className="rounded-lg border px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={approval.status} />
        <span className="min-w-0 flex-1 font-medium">{approval.title}</span>
        {approval.invalidatedAt ? <Badge variant="outline" className="border-rose-500/50 text-rose-500">{t('cmd.approvalInvalidated')}</Badge> : null}
      </div>

      {/* Real deliverable previews (images render from actual bytes) */}
      {ds?.artifactsList && ds.artifactsList.length > 0 ? (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ds.artifactsList.filter((a) => (a.mimeType ?? '').startsWith('image/')).map((a) => (
            <MiniImage key={a.id} artifactId={a.id} title={a.title} mimeType={a.mimeType ?? 'image/png'} />
          ))}
        </div>
      ) : null}

      {/* QA / cost honesty */}
      {ds ? (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {t('cmd.qaFindings')}: {ds.qaAuditScore != null ? `${ds.qaAuditScore}/100` : t('common.none')}
          {ds.qaAssessment ? ` — ${ds.qaAssessment}` : ''}
        </p>
      ) : null}
      {approval.payload?.costSummary?.note ? (
        <p className="mt-1 text-[11px] text-muted-foreground">{t('cmd.usage')}: {approval.payload.costSummary.note}</p>
      ) : null}

      {/* Missing deliverables needing human production + handoff */}
      {missing.length > 0 ? (
        <div className="mt-2">
          <p className="text-[11px] font-bold text-orange-500">{t('cmd.missingDeliverables')}</p>
          <ul className="mt-0.5 space-y-1">
            {missing.map((m, i) => (
              <li key={i} className="text-[11px]">
                <b>{m.title}</b> — {m.reason}
                {m.handoff ? <span className="block text-muted-foreground">{t('cmd.capHumanAction')}: {m.handoff.instructions} ({t('cmd.capHumanWhere')}: {m.handoff.where})</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {blocked.length > 0 ? (
        <div className="mt-2">
          <p className="text-[11px] font-bold text-rose-500">{t('cmd.blockedSteps')}</p>
          <ul className="mt-0.5 list-disc space-y-0.5 ps-5 text-[11px] text-muted-foreground">
            {blocked.map((b, i) => <li key={i}><b>{b.title}</b> — {b.reason}</li>)}
          </ul>
        </div>
      ) : null}

      {review.length > 0 ? (
        <div className="mt-2">
          <p className="text-[11px] font-bold text-violet-400">{t('cmd.reviewFindings')}</p>
          <ul className="mt-0.5 list-disc space-y-0.5 ps-5 text-[11px] text-muted-foreground">
            {review.map((r, i) => <li key={i}><b>{r.title}</b> — {r.reason}</li>)}
          </ul>
        </div>
      ) : null}

      {/* Intended external action + exact payload — never executed by approval */}
      <div className="mt-2">
        <p className="text-[11px] font-bold">{t('cmd.externalActions')}</p>
        {external.length === 0 ? (
          <p className="mt-0.5 text-[11px] text-emerald-500">{t('cmd.externalNoneListed')}</p>
        ) : (
          <div className="mt-1">
            <ul className="list-disc space-y-0.5 ps-5 text-[11px] text-rose-500">
              {external.map((a, i) => <li key={i}>{a}</li>)}
            </ul>
            <pre className="os-scroll mt-1 max-h-32 overflow-auto rounded-lg bg-secondary/40 p-2 text-[10px]">{`${t('cmd.externalPayload')}:\n${JSON.stringify(external, null, 2)}`}</pre>
          </div>
        )}
        {approval.payload?.reviewNotes ? <p className="mt-1 text-[10px] italic text-muted-foreground">{approval.payload.reviewNotes}</p> : null}
      </div>

      {approval.decisionNote ? <p className="mt-1 text-[11px] text-muted-foreground">{approval.decisionNote}</p> : null}

      {approval.status === 'PENDING' && !approval.invalidatedAt && isCeo ? (
        <div className="mt-2 space-y-2">
          {needsAck ? (
            <label className="flex items-start gap-2 text-[11px]">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5" />
              <span>{t('cmd.approveAck')}</span>
            </label>
          ) : null}
          <div className="flex gap-1.5">
            <Button size="sm" disabled={decide.isPending || (needsAck && !ack)} onClick={() => decide.mutate({ decision: 'APPROVED' })}>
              <CheckCircle2 className="me-1 h-3.5 w-3.5" />{t('cmd.approve')}
            </Button>
            <Button size="sm" variant="secondary" disabled={decide.isPending} onClick={() => decide.mutate({ decision: 'REJECTED' })}>
              <XCircle className="me-1 h-3.5 w-3.5" />{t('cmd.reject')}
            </Button>
          </div>
          {needsAck && !ack ? <p className="text-[10px] text-amber-500">{t('cmd.approveNeedsAck')}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/* ── Small image preview fetching the real artifact bytes ── */
function MiniImage({ artifactId, title, mimeType }: { artifactId: string; title: string; mimeType: string }) {
  const [b64, setB64] = React.useState<string | null>(null);
  const q = useQuery({
    queryKey: ['artifact-b64', artifactId],
    queryFn: () => api.get<{ contentBase64?: string | null }>(`/workflows/artifacts/${artifactId}`),
    staleTime: 5 * 60_000,
  });
  React.useEffect(() => { if (q.data?.contentBase64) setB64(q.data.contentBase64); }, [q.data]);
  return (
    <div className="rounded-lg border p-1">
      {b64 ? (
        <img src={`data:${mimeType};base64,${b64}`} alt={title} className="max-h-40 w-full rounded object-contain" />
      ) : (
        <div className="flex h-20 items-center justify-center text-[10px] text-muted-foreground">{q.isLoading ? <Spinner /> : '—'}</div>
      )}
      <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{title}</p>
    </div>
  );
}

/* ── Hybrid provider capability matrix (Mission 10, Phase 3 UI) ── */
const VERDICT_TONE: Record<string, string> = {
  VERIFIED: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  QUOTA_EXHAUSTED: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/25',
  NOT_AVAILABLE: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
  UNVERIFIED: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
  UNCONFIGURED: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
};

function ProviderCapabilitiesCard() {
  const t = useT();
  const dir = useDirProps();
  const q = useQuery({
    queryKey: ['provider-capabilities'],
    queryFn: () => api.get<ProviderCapability[]>('/workflows/provider-capabilities'),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  return (
    <SectionCard className="p-4">
      <p className="mb-1 text-xs font-bold">{t('cmd.providers')}</p>
      <p className="mb-2 text-[10px] text-muted-foreground">{t('cmd.providersHint')}</p>
      {q.isLoading ? <LoadingCards count={1} /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : (
        <div className="space-y-1.5">
          {(q.data ?? []).map((c) => (
            <div key={c.id} className="rounded-lg border px-3 py-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className={VERDICT_TONE[c.verdict] ?? 'border-border'}>{c.verdict}</Badge>
                <span className="font-medium">{c.id}</span>
                <span className="text-muted-foreground">· {c.kind}</span>
                {c.retryable ? <span className="text-muted-foreground">· retryable</span> : null}
                <span className="ms-auto text-[10px] text-muted-foreground">{fmtDateTime(c.checkedAt, dir.isRtl ? 'ar' : 'en')}</span>
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">{t('cmd.capModel')}: <b className="font-mono">{c.model}</b></p>
              <p className="mt-0.5 break-words text-[10px] text-muted-foreground">{c.evidence}</p>
              {c.retryAfter ? <p className="mt-0.5 text-[10px] text-cyan-500">{t('cmd.capRetryAfter')}: {fmtDateTime(c.retryAfter, dir.isRtl ? 'ar' : 'en')}</p> : null}
              {c.humanAction ? (
                <div className="mt-1 rounded bg-orange-500/10 p-1.5 text-[10px] text-orange-500">
                  <b>{t('cmd.capHumanAction')}:</b> {c.humanAction.instructions}
                  <span className="block text-muted-foreground">{t('cmd.capHumanWhere')}: {c.humanAction.where}</span>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
