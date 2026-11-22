'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Send } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useT, fmtDate, fmtDateTime, useDirProps } from '@/lib/i18n';
import type { Campaign, ContentItem, Paginated } from '@/lib/types';
import {
  EmptyState, ErrorState, LoadingCards, PageHeader, SectionCard, Spinner, StatusBadge, ViewTabs, Money,
} from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import type { ViewProps } from '../os/registry';

type MarketingTab = 'calendar' | 'campaigns' | 'content';

export default function MarketingModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active = (['calendar', 'campaigns', 'content'].includes(route.view) ? route.view : 'calendar') as MarketingTab;
  const [tab, setTab] = React.useState<MarketingTab>(active);
  React.useEffect(() => { setTab(active); }, [active]);

  return (
    <div>
      <ViewTabs
        active={tab}
        onChange={(k) => navigate('marketing', k)}
        tabs={[
          { key: 'calendar', label: t('view.marketing.calendar') },
          { key: 'campaigns', label: t('view.marketing.campaigns') },
          { key: 'content', label: t('view.marketing.content') },
        ]}
      />
      {tab === 'calendar' && <CalendarView />}
      {tab === 'campaigns' && <CampaignsView />}
      {tab === 'content' && <ContentView />}
    </div>
  );
}

/* ═══ Calendar — content grouped by publish week ═══ */

function weekStart(iso: string): string {
  const d = new Date(iso);
  const day = (d.getDay() + 6) % 7; // Monday-based
  d.setDate(d.getDate() - day);
  return d.toISOString().slice(0, 10);
}

function CalendarView() {
  const t = useT();
  const dir = useDirProps();
  const q = useQuery({ queryKey: ['content'], queryFn: () => api.get<Paginated<ContentItem>>('/marketing/content?pageSize=100') });

  const groups = React.useMemo(() => {
    const map = new Map<string, ContentItem[]>();
    for (const item of q.data?.items ?? []) {
      const key = item.publishAt ? weekStart(item.publishAt) : 'unscheduled';
      const arr = map.get(key) ?? [];
      arr.push(item);
      map.set(key, arr);
    }
    return [...map.entries()].sort((a, b) => (a[0] === 'unscheduled' ? 1 : b[0] === 'unscheduled' ? -1 : a[0].localeCompare(b[0])));
  }, [q.data]);

  return (
    <div>
      <PageHeader title={t('view.marketing.calendar')} subtitle="Content grouped by publish week" />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : groups.length === 0 ? <EmptyState /> : (
        <div className="space-y-5">
          {groups.map(([week, items]) => (
            <SectionCard
              key={week}
              title={week === 'unscheduled' ? 'Unscheduled' : `Week of ${fmtDate(week, dir.isRtl ? 'ar' : 'en')}`}
              action={<span className="text-[11px] text-muted-foreground">{items.length} item(s)</span>}
            >
              <div className="space-y-2">
                {items.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
                    {item.channel ? <span className="text-muted-foreground">{item.channel}</span> : null}
                    <span className="text-muted-foreground">{item.publishAt ? fmtDateTime(item.publishAt, dir.isRtl ? 'ar' : 'en') : '—'}</span>
                    <StatusBadge status={item.status} label={t(`status.${item.status}` as Parameters<ReturnType<typeof useT>>[0])} />
                  </div>
                ))}
              </div>
            </SectionCard>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══ Campaigns ═══ */

function CampaignsView() {
  const t = useT();
  const q = useQuery({ queryKey: ['campaigns'], queryFn: () => api.get<Paginated<Campaign>>('/marketing/campaigns?pageSize=50') });
  return (
    <div>
      <PageHeader title={t('view.marketing.campaigns')} />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.items.length === 0 ? <EmptyState /> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {q.data.items.map((c) => (
            <div key={c.id} className="glass rounded-xl p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-bold">{c.name}</p>
                <StatusBadge status={c.status} label={t(`status.${c.status}` as Parameters<ReturnType<typeof useT>>[0])} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {c.channel ? <span>{c.channel}</span> : null}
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

/* ═══ Content — list with lifecycle actions (honest 409s) ═══ */

type ContentAction = 'submit-review' | 'approve' | 'publish';
const NEXT_ACTION: Record<string, { action: ContentAction; label: string } | null> = {
  DRAFT: { action: 'submit-review', label: 'Submit for review' },
  IN_REVIEW: { action: 'approve', label: 'Approve' },
  APPROVED: { action: 'publish', label: 'Publish' },
  PUBLISHED: null,
};

function ContentView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['content'], queryFn: () => api.get<Paginated<ContentItem>>('/marketing/content?pageSize=50') });

  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: ContentAction }) => api.post<ContentItem>(`/marketing/content/${id}/${action}`),
    onSuccess: (item) => {
      toast.success(`${item.title} → ${t(`status.${item.status}` as Parameters<ReturnType<typeof useT>>[0])}`);
      void qc.invalidateQueries({ queryKey: ['content'] });
    },
    onError: (e) => {
      // e.g. 409 PUBLISHING_NOT_CONFIGURED — show the real reason, never fake success
      toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError'));
    },
  });

  return (
    <div>
      <PageHeader title={t('view.marketing.content')} subtitle="DRAFT → IN_REVIEW → APPROVED → PUBLISHED. Publishing requires a CONNECTED channel integration; otherwise the API rejects with PUBLISHING_NOT_CONFIGURED." />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.items.length === 0 ? <EmptyState /> : (
        <div className="space-y-2">
          {q.data.items.map((item) => {
            const next = NEXT_ACTION[item.status] ?? null;
            return (
              <div key={item.id} className="glass rounded-xl p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{item.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.channel ?? '—'} · {item.publishAt ? fmtDateTime(item.publishAt, dir.isRtl ? 'ar' : 'en') : 'unscheduled'}
                      {item.campaign ? ` · ${item.campaign.name}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={item.status} label={t(`status.${item.status}` as Parameters<ReturnType<typeof useT>>[0])} />
                  {next ? (
                    <Button
                      size="sm"
                      variant={next.action === 'publish' ? 'default' : 'secondary'}
                      disabled={act.isPending}
                      onClick={() => act.mutate({ id: item.id, action: next.action })}
                    >
                      {act.isPending ? <Spinner className="me-1.5" /> : <Send className="me-1.5 h-3.5 w-3.5" />}
                      {next.label}
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
