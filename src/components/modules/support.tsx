'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useT, fmtDateTime, useDirProps } from '@/lib/i18n';
import type { Paginated, Ticket, TicketMessage } from '@/lib/types';
import {
  EmptyState, ErrorState, LoadingCards, PageHeader, SectionCard, Spinner, StatusBadge,
} from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { ViewProps } from '../os/registry';

/** Next status per current status (PATCH /support/tickets/:id). */
const NEXT_STATUS: Record<string, string[]> = {
  OPEN: ['RESOLVED'],
  RESOLVED: ['CLOSED', 'OPEN'],
  CLOSED: [],
};

export default function SupportModule(_props: ViewProps) {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const q = useQuery({ queryKey: ['tickets'], queryFn: () => api.get<Paginated<Ticket> & { openCount?: number }>('/support/tickets?pageSize=50') });

  return (
    <div>
      <PageHeader
        title={t('view.support.tickets')}
        subtitle={q.data?.openCount != null ? `Open: ${q.data.openCount} / ${q.data.total}` : undefined}
      />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.items.length === 0 ? (
        <EmptyState hint="Tickets arrive from client channels (WF-04) — none yet." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {q.data.items.map((tk) => {
            const slaOverdue = tk.slaDueAt ? new Date(tk.slaDueAt).getTime() < Date.now() && tk.status === 'OPEN' : false;
            return (
              <button
                key={tk.id}
                onClick={() => setDetailId(tk.id)}
                className="glass w-full rounded-xl p-4 text-start transition-all hover:-translate-y-0.5 hover:border-lime-500/30"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="os-num truncate text-[10px] text-muted-foreground">{tk.number}</p>
                    <p className="truncate text-sm font-bold">{tk.subject}</p>
                  </div>
                  <StatusBadge status={tk.priority} />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={tk.status} label={t(`status.${tk.status}` as Parameters<ReturnType<typeof useT>>[0])} />
                  {tk.client?.company ? <span className="truncate text-[11px] text-muted-foreground">· {tk.client.company.name}</span> : null}
                </div>
                {tk.slaDueAt ? (
                  <p className={`mt-1.5 text-[11px] ${slaOverdue ? 'font-bold text-rose-500' : 'text-muted-foreground'}`}>
                    SLA: {fmtDateTime(tk.slaDueAt, dir.isRtl ? 'ar' : 'en')}{slaOverdue ? ' · breached' : ''}
                  </p>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
      <TicketSheet ticketId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}

/* ═══ Detail sheet: messages + reply + status ═══ */

function TicketSheet({ ticketId, onClose }: { ticketId: string | null; onClose: () => void }) {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [reply, setReply] = React.useState('');
  const q = useQuery({
    queryKey: ['ticket', ticketId],
    queryFn: () => api.get<Ticket & { messages: TicketMessage[] }>(`/support/tickets/${ticketId}`),
    enabled: !!ticketId,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['ticket', ticketId] });
    void qc.invalidateQueries({ queryKey: ['tickets'] });
  };

  const sendMsg = useMutation({
    mutationFn: (body: string) => api.post<TicketMessage>(`/support/tickets/${ticketId}/messages`, { body }),
    onSuccess: () => { setReply(''); toast.success(t('common.sent')); invalidate(); },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  const setStatus = useMutation({
    mutationFn: (status: string) => api.patch<Ticket>(`/support/tickets/${ticketId}`, { status }),
    onSuccess: (tk) => { toast.success(`${tk.number} → ${t(`status.${tk.status}` as Parameters<ReturnType<typeof useT>>[0])}`); invalidate(); },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  const ticket = q.data;

  return (
    <Sheet open={!!ticketId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={dir.isRtl ? 'left' : 'right'} className="os-scroll w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader><SheetTitle>{ticket ? `${ticket.number} · ${ticket.subject}` : t('view.support.tickets')}</SheetTitle></SheetHeader>
        {q.isLoading || !ticket ? (
          <div className="flex justify-center py-16"><Spinner className="h-6 w-6" /></div>
        ) : (
          <div className="space-y-4 px-4 pb-8">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={ticket.status} label={t(`status.${ticket.status}` as Parameters<ReturnType<typeof useT>>[0])} />
              <StatusBadge status={ticket.priority} />
              {ticket.client?.company ? <Badge variant="outline" className="bg-secondary/60">{ticket.client.company.name}</Badge> : null}
            </div>

            {(NEXT_STATUS[ticket.status] ?? []).length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {NEXT_STATUS[ticket.status].map((s) => (
                  <Button key={s} size="sm" variant="outline" disabled={setStatus.isPending} onClick={() => setStatus.mutate(s)}>
                    → {t(`status.${s}` as Parameters<ReturnType<typeof useT>>[0])}
                  </Button>
                ))}
              </div>
            ) : null}

            <SectionCard title="Messages">
              {(ticket.messages ?? []).length === 0 ? <EmptyState /> : (
                <div className="space-y-3">
                  {ticket.messages.map((m) => (
                    <div key={m.id} className="rounded-lg border px-3 py-2">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                        {m.authorType === 'AI_DRAFT' ? (
                          <Badge variant="outline" className="border-sky-500/30 bg-sky-500/10 text-sky-500">AI draft</Badge>
                        ) : (
                          <span className="font-semibold text-foreground">{m.authorType === 'AGENT' ? 'Agent' : 'Client'}{m.authorName ? ` · ${m.authorName}` : ''}</span>
                        )}
                        <span className="ms-auto">{fmtDateTime(m.createdAt, dir.isRtl ? 'ar' : 'en')}</span>
                      </div>
                      <p className="whitespace-pre-wrap text-xs leading-relaxed">{m.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>

            <div className="space-y-2">
              <Textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply to the client…" />
              <Button
                size="sm"
                disabled={!reply.trim() || sendMsg.isPending}
                onClick={() => sendMsg.mutate(reply.trim())}
              >
                {sendMsg.isPending ? <Spinner className="me-1.5" /> : <Send className="me-1.5 h-3.5 w-3.5" />}
                Send reply
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
