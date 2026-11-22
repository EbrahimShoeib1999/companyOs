'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useT, fmtDateTime, fmtNum, useDirProps } from '@/lib/i18n';
import { api, ApiError } from '@/lib/api';
import { EmptyState, ErrorState, LoadingCards, PageHeader, SectionCard, StatusBadge, ViewTabs, Money } from '../os/ui-kit';
import type { ViewProps } from '../os/registry';

type Member = {
  id: string; email: string; name: string; nameAr?: string | null; role: string;
  isActive: boolean; isDemo?: boolean; lastLoginAt?: string | null; locale?: string;
  department?: { id: string; name: string; nameAr?: string | null } | null;
};

type Department = { id: string; name: string; nameAr?: string | null; users: Array<{ id: string; name: string; role: string }> };

type WorkloadRow = {
  id: string; name: string; nameAr?: string | null; role: string;
  openTasks: number; urgentTasks: number; openDeals: number; pipelineMinor: number;
};

export default function TeamModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active = (route.view === 'workload' ? 'workload' : 'members') as 'members' | 'workload';
  const [tab, setTab] = React.useState<'members' | 'workload'>(active);
  React.useEffect(() => { setTab(active); }, [active]);

  return (
    <div>
      <ViewTabs
        active={tab}
        onChange={(k) => navigate('team', k)}
        tabs={[
          { key: 'members', label: t('view.team.members') },
          { key: 'workload', label: t('view.team.workload') },
        ]}
      />
      {tab === 'members' ? <MembersView /> : <WorkloadView />}
    </div>
  );
}

/* ═══ Members — grouped by department ═══ */

function roleLabel(t: ReturnType<typeof useT>, role: string): string {
  // role.X keys exist in the i18n dict for every seeded role; unknown roles fall back to the raw key.
  return t(`role.${role}` as Parameters<ReturnType<typeof useT>>[0]);
}

function MemberCard({ m }: { m: Member }) {
  const t = useT();
  const dir = useDirProps();
  const name = dir.isRtl && m.nameAr ? m.nameAr : m.name;
  return (
    <div className="glass flex items-start gap-3 rounded-xl p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">
        {name.trim().charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-bold">{name}</p>
          {!m.isActive ? <StatusBadge status="DISCONNECTED" label="inactive" /> : null}
        </div>
        <p className="truncate text-[11px] text-muted-foreground">{m.email}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <StatusBadge status="" label={roleLabel(t, m.role)} />
          {m.department ? <span className="text-[11px] text-muted-foreground">· {dir.isRtl && m.department.nameAr ? m.department.nameAr : m.department.name}</span> : null}
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">Last login: {m.lastLoginAt ? fmtDateTime(m.lastLoginAt, dir.isRtl ? 'ar' : 'en') : '—'}</p>
      </div>
    </div>
  );
}

function MembersView() {
  const t = useT();
  const dir = useDirProps();
  const users = useQuery({ queryKey: ['users'], queryFn: () => api.get<{ items: Member[] }>('/users') });
  const departments = useQuery({ queryKey: ['departments'], queryFn: () => api.get<{ items: Department[] }>('/users/departments') });

  if (users.isLoading || departments.isLoading) return <LoadingCards />;
  if (users.isError || departments.isError) {
    const err = (users.isError ? users.error : departments.error) as Error | null;
    return <ErrorState message={err?.message} onRetry={() => { void users.refetch(); void departments.refetch(); }} />;
  }

  const items = users.data?.items ?? [];
  const depts = departments.data?.items ?? [];
  const deptUserIds = new Set(depts.flatMap((d) => d.users.map((u) => u.id)));
  const unassigned = items.filter((u) => !deptUserIds.has(u.id));

  return (
    <div>
      <PageHeader title={t('team.members')} subtitle={`${fmtNum(items.length, dir.isRtl ? 'ar' : 'en')} members · ${fmtNum(depts.length, dir.isRtl ? 'ar' : 'en')} departments`} />
      {items.length === 0 ? <EmptyState /> : (
        <div className="space-y-5">
          {depts.map((d) => (
            <SectionCard key={d.id} title={dir.isRtl && d.nameAr ? d.nameAr : d.name} action={<span className="text-[11px] text-muted-foreground">{d.users.length} member(s)</span>}>
              {d.users.length === 0 ? <p className="text-xs text-muted-foreground">—</p> : (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {d.users.map((u) => {
                    const full = items.find((i) => i.id === u.id);
                    return full
                      ? <MemberCard key={u.id} m={full} />
                      : (
                        <div key={u.id} className="glass rounded-xl p-4 text-sm">
                          <p className="font-bold">{u.name}</p>
                          <StatusBadge status="" label={roleLabel(t, u.role)} />
                        </div>
                      );
                  })}
                </div>
              )}
            </SectionCard>
          ))}
          {unassigned.length > 0 ? (
            <SectionCard title="No department">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {unassigned.map((m) => <MemberCard key={m.id} m={m} />)}
              </div>
            </SectionCard>
          ) : null}
        </div>
      )}
    </div>
  );
}

/* ═══ Workload — open tasks / urgent / pipeline bars ═══ */

function Bar({ pct, tone }: { pct: number; tone: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(2, Math.min(100, pct))}%` }} />
    </div>
  );
}

function WorkloadView() {
  const t = useT();
  const dir = useDirProps();
  const q = useQuery({ queryKey: ['workload'], queryFn: () => api.get<{ items: WorkloadRow[] }>('/users/workload') });

  if (q.isLoading) return <LoadingCards />;
  if (q.isError) return <ErrorState message={q.error instanceof ApiError ? q.error.message : 'Failed to load'} onRetry={() => q.refetch()} />;

  const rows = q.data?.items ?? [];
  const maxTasks = Math.max(1, ...rows.map((r) => r.openTasks));
  const maxUrgent = Math.max(1, ...rows.map((r) => r.urgentTasks));
  const maxPipeline = Math.max(1, ...rows.map((r) => r.pipelineMinor));

  return (
    <div>
      <PageHeader title={t('team.workload')} subtitle="Open / urgent tasks and owned pipeline per active member" />
      {rows.length === 0 ? <EmptyState /> : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="glass rounded-xl px-4 py-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <p className="font-bold">{dir.isRtl && r.nameAr ? r.nameAr : r.name}</p>
                <StatusBadge status="" label={roleLabel(t, r.role)} />
              </div>
              <div className="mt-2 grid gap-x-6 gap-y-2 text-[11px] md:grid-cols-3">
                <div>
                  <div className="mb-1 flex justify-between text-muted-foreground">
                    <span>{t('team.openTasks')}</span><span className="os-num font-bold text-foreground">{fmtNum(r.openTasks, dir.isRtl ? 'ar' : 'en')}</span>
                  </div>
                  <Bar pct={(r.openTasks / maxTasks) * 100} tone="bg-sky-500" />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-muted-foreground">
                    <span>Urgent</span><span className="os-num font-bold text-foreground">{fmtNum(r.urgentTasks, dir.isRtl ? 'ar' : 'en')}</span>
                  </div>
                  <Bar pct={(r.urgentTasks / maxUrgent) * 100} tone="bg-amber-500" />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-muted-foreground">
                    <span>{t('team.pipeline')}</span>
                    <span className="font-bold text-foreground"><Money minor={r.pipelineMinor} /></span>
                  </div>
                  <Bar pct={(r.pipelineMinor / maxPipeline) * 100} tone="bg-lime-500" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
