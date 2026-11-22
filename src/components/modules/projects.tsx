'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useT, fmtDate, fmtNum, useDirProps } from '@/lib/i18n';
import type { Paginated, Project, Task } from '@/lib/types';
import { EmptyState, ErrorState, LoadingCards, PageHeader, SectionCard, StatusBadge, ViewTabs, Money } from '../os/ui-kit';
import type { ViewProps } from '../os/registry';

/**
 * Backend gap: there is NO /projects REST route yet (verified in the API source).
 * The UI calls GET /projects anyway; until the route ships, both views render an
 * honest "endpoint missing" state (HTTP 404) instead of fake data.
 */
const BOARD_COLS = ['TODO', 'IN_PROGRESS', 'BLOCKED', 'REVIEW', 'DONE'] as const;

export default function ProjectsModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active = (route.view === 'board' ? 'board' : 'list') as 'list' | 'board';
  const [tab, setTab] = React.useState<'list' | 'board'>(active);
  React.useEffect(() => { setTab(active); }, [active]);

  return (
    <div>
      <ViewTabs
        active={tab}
        onChange={(k) => navigate('projects', k)}
        tabs={[
          { key: 'list', label: t('view.projects.list') },
          { key: 'board', label: t('view.projects.board') },
        ]}
      />
      {tab === 'list' ? <ProjectsList /> : <TaskBoard />}
    </div>
  );
}

function useProjects() {
  return useQuery({ queryKey: ['projects'], queryFn: () => api.get<Paginated<Project>>('/projects?pageSize=50') });
}

function MissingEndpoint({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  const is404 = error instanceof ApiError && error.status === 404;
  if (!is404) return <ErrorState message={error?.message} onRetry={onRetry} />;
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-12 text-center">
      <AlertTriangle className="h-8 w-8 text-amber-500" />
      <p className="text-sm font-medium">GET /api/v1/projects is not implemented yet (404)</p>
      <p className="max-w-md text-xs text-muted-foreground">
        The projects/tasks backend module has not shipped this route. This view will light up automatically once it exists — no fake data is shown meanwhile.
      </p>
    </div>
  );
}

/* ═══ List ═══ */

function ProjectsList() {
  const t = useT();
  const dir = useDirProps();
  const q = useProjects();
  const now = Date.now();

  return (
    <div>
      <PageHeader title={t('view.projects.list')} />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <MissingEndpoint error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.items.length === 0 ? <EmptyState /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {q.data.items.map((p) => {
            const overdue = p.dueAt ? new Date(p.dueAt).getTime() < now && p.status !== 'COMPLETED' : false;
            return (
              <div key={p.id} className="glass rounded-xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-bold">{p.name}</p>
                  <StatusBadge status={p.status} label={t(`status.${p.status}` as Parameters<ReturnType<typeof useT>>[0])} />
                </div>
                {p.client?.company ? <p className="mt-0.5 text-[11px] text-muted-foreground">{p.client.company.name}</p> : null}
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Progress</span>
                    <span className="os-num font-bold">{p.progress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div className={`h-full rounded-full ${p.progress >= 75 ? 'bg-lime-500' : 'bg-sky-500'}`} style={{ width: `${Math.max(2, Math.min(100, p.progress))}%` }} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span>Budget: <Money minor={p.budgetMinor} currency={p.currency} /></span>
                  <span className={overdue ? 'font-medium text-rose-500' : 'text-muted-foreground'}>{t('common.dueDate')}: {fmtDate(p.dueAt, dir.isRtl ? 'ar' : 'en')}</span>
                </div>
                {p.blocker ? (
                  <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-500">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {p.blocker}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ═══ Board — tasks by status (read-only) ═══ */

type BoardTask = Task & { projectName: string };

function TaskBoard() {
  const t = useT();
  const dir = useDirProps();
  const q = useProjects();
  const now = Date.now();

  const byStatus = React.useMemo(() => {
    const map = new Map<string, BoardTask[]>();
    for (const col of BOARD_COLS) map.set(col, []);
    for (const p of q.data?.items ?? []) {
      for (const task of p.tasks ?? []) {
        const col = (BOARD_COLS as readonly string[]).includes(task.status) ? task.status : 'TODO';
        map.get(col)!.push({ ...task, projectName: p.name });
      }
    }
    return map;
  }, [q.data]);

  return (
    <div>
      <PageHeader title={t('view.projects.board')} subtitle="Read-only — tasks follow their project pipeline" />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <MissingEndpoint error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <div className="os-scroll grid gap-3 overflow-x-auto md:grid-cols-3 xl:grid-cols-5">
          {BOARD_COLS.map((col) => (
            <SectionCard key={col} title={t(`status.${col}` as Parameters<ReturnType<typeof useT>>[0])} action={<span className="os-num text-[11px] text-muted-foreground">{fmtNum(byStatus.get(col)?.length ?? 0, dir.isRtl ? 'ar' : 'en')}</span>} className="min-w-56">
              {(byStatus.get(col) ?? []).length === 0 ? (
                <p className="py-3 text-center text-[11px] text-muted-foreground">—</p>
              ) : (
                <div className="space-y-2">
                  {(byStatus.get(col) ?? []).map((task) => {
                    const overdue = task.dueAt ? new Date(task.dueAt).getTime() < now && task.status !== 'DONE' : false;
                    return (
                      <div key={task.id} className={`rounded-lg border p-2.5 text-xs ${overdue ? 'border-rose-500/40 bg-rose-500/5' : ''}`}>
                        <p className="font-medium leading-snug">{task.title}</p>
                        <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{task.projectName}{task.assignee ? ` · ${task.assignee.name}` : ''}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={task.priority} />
                          {task.dueAt ? (
                            <span className={`text-[10px] ${overdue ? 'font-bold text-rose-500' : 'text-muted-foreground'}`}>{fmtDate(task.dueAt, dir.isRtl ? 'ar' : 'en')}</span>
                          ) : null}
                        </div>
                        {task.blockedReason ? <p className="mt-1 text-[10px] text-rose-500">{task.blockedReason}</p> : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionCard>
          ))}
        </div>
      )}
    </div>
  );
}
