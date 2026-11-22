'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight, Building2, ChevronRight, Download, Layers, ListPlus, Plus,
  Sparkles, Trash2, Upload, UserPlus, Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, qs } from '@/lib/api';
import { useT, fmtDate, fmtDateTime, useDirProps } from '@/lib/i18n';
import type { Activity, Company, Contact, Deal, Lead, Paginated } from '@/lib/types';
import {
  EmptyState, ErrorState, LoadingCards, PageHeader, SearchInput, SectionCard,
  Spinner, StatusBadge, ViewTabs, Money, useSafeT,
} from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { ViewProps } from '../os/registry';

const LEAD_STAGES = ['LEAD', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST'] as const;
const NEXT_STAGE: Record<string, string | null> = {
  LEAD: 'QUALIFIED', QUALIFIED: 'PROPOSAL', PROPOSAL: 'NEGOTIATION', NEGOTIATION: 'WON', WON: null, LOST: null,
};

export default function CrmModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active: string = route.id ? 'detail' : route.view === 'main' ? 'leads' : route.view;
  const [tab, setTab] = React.useState<string>(active);

  React.useEffect(() => {
    setTab(active);
  }, [active]);

  const tabs = [
    { key: 'leads', label: t('view.crm.leads') },
    { key: 'pipeline', label: t('view.crm.pipeline') },
    { key: 'companies', label: t('view.crm.companies') },
    { key: 'contacts', label: t('view.crm.contacts') },
    { key: 'activities', label: t('view.crm.activities') },
  ];

  return (
    <div>
      <ViewTabs tabs={tabs} active={tab} onChange={(k) => navigate('crm', k)} />
      {tab === 'leads' && <LeadsView />}
      {tab === 'pipeline' && <PipelineView />}
      {tab === 'companies' && <CompaniesView />}
      {tab === 'contacts' && <ContactsView />}
      {tab === 'activities' && <ActivitiesView />}
    </div>
  );
}

/* ═══════════════ Leads ═══════════════ */

function LeadsView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [q, setQ] = React.useState('');
  const [status, setStatus] = React.useState('ALL');
  const [page, setPage] = React.useState(1);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['leads', q, status, page],
    queryFn: () => api.get<Paginated<Lead>>(`/leads${qs({ q, status: status === 'ALL' ? undefined : status, page, pageSize: 10 })}`),
  });

  const qualify = useMutation({
    mutationFn: (id: string) => api.post<{ runId: string; duplicate: boolean }>(`/leads/${id}/qualify`),
    onSuccess: (d) => {
      toast.success(t('leads.qualified'));
      void qc.invalidateQueries({ queryKey: ['leads'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <div>
      <PageHeader
        title={t('view.crm.leads')}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setImportOpen(true)}><Upload className="me-1.5 h-3.5 w-3.5" />{t('leads.importCsv')}</Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="me-1.5 h-3.5 w-3.5" />{t('leads.new')}</Button>
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t('common.search')} className="w-full sm:w-72" />
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t('common.all')}</SelectItem>
            {['NEW', 'RESEARCHING', 'QUALIFIED', 'CONTACT_APPROVED', 'CONTACTED', 'REPLIED', 'MEETING_SCHEDULED', 'PROPOSAL_SENT', 'WON', 'LOST', 'DO_NOT_CONTACT'].map((s) => (
              <SelectItem key={s} value={s}>{t(`status.${s}` as Parameters<ReturnType<typeof useT>>[0])}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="ms-auto text-xs text-muted-foreground">{data ? `${data.total} ${t('common.items')}` : ''}</span>
      </div>

      {isLoading ? (
        <LoadingCards count={4} />
      ) : isError ? (
        <ErrorState message={(error as Error)?.message} onRetry={() => refetch()} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState action={<Button size="sm" className="mt-2" onClick={() => setImportOpen(true)}><Upload className="me-1.5 h-3.5 w-3.5" />{t('leads.importCsv')}</Button>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.items.map((lead, i) => (
            <motion.div key={lead.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <button onClick={() => setDetailId(lead.id)} className="glass w-full rounded-xl p-4 text-start transition-all hover:-translate-y-0.5 hover:border-lime-500/30">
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
                  {lead.country ? <span className="text-[11px] text-muted-foreground">· {lead.country}</span> : null}
                  {lead.industry ? <span className="text-[11px] text-muted-foreground">· {lead.industry}</span> : null}
                </div>
                {lead.interest ? <p className="mt-2 line-clamp-1 text-xs text-muted-foreground">{lead.interest}</p> : null}
              </button>
            </motion.div>
          ))}
        </div>
      )}

      {data && data.total > data.pageSize ? (
        <div className="mt-4 flex items-center justify-center gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</Button>
          <span className="text-xs text-muted-foreground">{page} / {Math.ceil(data.total / data.pageSize)}</span>
          <Button variant="outline" size="sm" disabled={page >= Math.ceil(data.total / data.pageSize)} onClick={() => setPage(page + 1)}>›</Button>
        </div>
      ) : null}

      <LeadDetailSheet leadId={detailId} onClose={() => setDetailId(null)} onQualify={(id) => qualify.mutate(id)} qualifying={qualify.isPending} />
      <CreateLeadDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <ImportCsvDialog open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}

function LeadDetailSheet({ leadId, onClose, onQualify, qualifying }: { leadId: string | null; onClose: () => void; onQualify: (id: string) => void; qualifying: boolean }) {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const { data: lead, isLoading } = useQuery({
    queryKey: ['lead', leadId],
    queryFn: () => api.get<Lead & { activities?: Activity[]; deals?: Deal[] }>(`/leads/${leadId}`),
    enabled: !!leadId,
  });
  const [dealOpen, setDealOpen] = React.useState(false);

  const advance = useMutation({
    mutationFn: (status: string) => api.patch(`/leads/${leadId}`, { status }),
    onSuccess: () => { toast.success(t('common.saved')); void qc.invalidateQueries({ queryKey: ['lead', leadId] }); void qc.invalidateQueries({ queryKey: ['leads'] }); },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}` : t('common.apiError')),
  });

  const nextStatuses: Record<string, string[]> = {
    NEW: ['RESEARCHING', 'QUALIFIED', 'CONTACTED'],
    RESEARCHING: ['QUALIFIED', 'CONTACTED'],
    QUALIFIED: ['CONTACT_APPROVED', 'CONTACTED'],
    CONTACT_APPROVED: ['CONTACTED', 'REPLIED'],
    CONTACTED: ['REPLIED', 'MEETING_SCHEDULED'],
    REPLIED: ['MEETING_SCHEDULED', 'PROPOSAL_SENT'],
    MEETING_SCHEDULED: ['PROPOSAL_SENT'],
    PROPOSAL_SENT: ['WON', 'LOST'],
  };

  return (
    <Sheet open={!!leadId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={dir.isRtl ? 'left' : 'right'} className="os-scroll w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{t('leads.detail')}</SheetTitle>
        </SheetHeader>
        {isLoading || !lead ? (
          <div className="flex justify-center py-16"><Spinner className="h-6 w-6" /></div>
        ) : (
          <div className="space-y-5 px-4 pb-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">{lead.name}</h3>
                <p className="text-xs text-muted-foreground">{lead.email ?? ''} {lead.phone ? `· ${lead.phone}` : ''}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <StatusBadge status={lead.status} label={t(`status.${lead.status}` as Parameters<ReturnType<typeof useT>>[0])} />
                  {lead.company ? <StatusBadge status="" label={lead.company.name} /> : null}
                </div>
              </div>
              {lead.score != null ? (
                <span className="os-num flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-lg font-bold text-primary">{lead.score}</span>
              ) : null}
            </div>

            {(nextStatuses[lead.status] ?? []).length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {nextStatuses[lead.status].map((s) => (
                  <Button key={s} size="sm" variant="outline" disabled={advance.isPending} onClick={() => advance.mutate(s)}>
                    → {t(`status.${s}` as Parameters<ReturnType<typeof useT>>[0])}
                  </Button>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => onQualify(lead.id)} disabled={qualifying || lead.status === 'DO_NOT_CONTACT'}>
                {qualifying ? <Spinner className="me-1.5" /> : <Sparkles className="me-1.5 h-3.5 w-3.5" />}
                {t('leads.qualify')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setDealOpen(true)}>
                <ListPlus className="me-1.5 h-3.5 w-3.5" />{t('leads.createDeal')}
              </Button>
            </div>

            {lead.aiSummary ? (
              <SectionCard title={t('leads.aiSummary')}>
                <p className="text-sm leading-relaxed">{lead.aiSummary}</p>
              </SectionCard>
            ) : null}

            {lead.evidence && Array.isArray(lead.evidence) && lead.evidence.length ? (
              <SectionCard title={t('leads.evidence')}>
                <div className="space-y-2">
                  {lead.evidence.map((ev, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-lg border p-2.5">
                      <span className={
                        ev.label === 'verified' ? 'mt-0.5 rounded bg-lime-500/15 px-1.5 py-0.5 text-[10px] font-bold text-lime-600'
                        : ev.label === 'sourced' ? 'mt-0.5 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-500'
                        : 'mt-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500'
                      }>
                        {ev.label === 'verified' ? '✓ verified' : ev.label === 'sourced' ? '⌕ sourced' : '≈ inference'}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs">{ev.claim}</p>
                        {ev.source ? <p className="text-[10px] text-muted-foreground">{ev.source}</p> : null}
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>
            ) : null}

            {lead.interest ? <SectionCard title={t('leads.interest')}><p className="text-sm">{lead.interest}</p></SectionCard> : null}

            <SectionCard title={t('leads.activities')}>
              {lead.activities && lead.activities.length ? (
                <div className="space-y-3">
                  {lead.activities.map((a) => (
                    <div key={a.id} className="flex gap-2.5">
                      <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary/60" />
                      <div>
                        <p className="text-xs font-medium">{a.subject}</p>
                        <p className="text-[10px] text-muted-foreground">{fmtDateTime(a.createdAt, dir.isRtl ? 'ar' : 'en')}{a.actor ? ` · ${a.actor.name}` : ''}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : <EmptyState />}
            </SectionCard>
          </div>
        )}
        {lead ? <CreateDealDialog open={dealOpen} onClose={() => setDealOpen(false)} leadId={lead.id} companyId={lead.companyId ?? undefined} defaultTitle={lead.interest ?? lead.name} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function CreateLeadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [form, setForm] = React.useState({ name: '', email: '', phone: '', company: '', country: '', industry: '', interest: '' });
  const create = useMutation({
    mutationFn: () => api.post<Lead>('/leads', {
      name: form.name, email: form.email || undefined, phone: form.phone || undefined,
      country: form.country || undefined, industry: form.industry || undefined, interest: form.interest || undefined,
    }),
    onSuccess: () => { toast.success(t('common.created')); void qc.invalidateQueries({ queryKey: ['leads'] }); setForm({ name: '', email: '', phone: '', company: '', country: '', industry: '', interest: '' }); onClose(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t('leads.new')}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <Field label={t('common.name')} value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('common.email')} value={form.email} onChange={(v) => setForm({ ...form, email: v })} dir="ltr" />
            <Field label={t('common.phone')} value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} dir="ltr" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('common.company')} value={form.company} onChange={(v) => setForm({ ...form, company: v })} />
            <Field label={t('common.country')} value={form.country} onChange={(v) => setForm({ ...form, country: v })} />
          </div>
          <Field label={t('common.industry')} value={form.industry} onChange={(v) => setForm({ ...form, industry: v })} />
          <Field label={t('leads.interest')} value={form.interest} onChange={(v) => setForm({ ...form, interest: v })} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button disabled={!form.name || create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? <Spinner className="me-1.5" /> : null}{t('common.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImportCsvDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [csv, setCsv] = React.useState('');
  const [file, setFile] = React.useState<File | null>(null);
  const idemRef = React.useRef('');

  React.useEffect(() => {
    if (open) idemRef.current = `csv-${Date.now()}`;
  }, [open]);

  const importCsv = useMutation({
    mutationFn: (text: string) => api.post<{ created: number; updated: number; duplicates: number; errors: Array<{ row: number; error: string }> }>('/leads/import', { csv: text }, idemRef.current),
    onSuccess: (r) => {
      toast.success(`${r.created} created · ${r.updated} updated · ${r.duplicates} duplicates${r.errors.length ? ` · ${r.errors.length} errors` : ''}`);
      void qc.invalidateQueries({ queryKey: ['leads'] });
      setCsv(''); setFile(null);
      onClose();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });

  async function onFile(f: File | null) {
    setFile(f);
    if (f) setCsv(await f.text());
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('leads.importCsv')}</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">{t('leads.importHint')}</p>
        <Input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
        <Textarea dir="ltr" rows={6} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="name,email,phone,company,country,industry,interest" className="font-mono text-xs" />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button disabled={!csv.trim() || importCsv.isPending} onClick={() => importCsv.mutate(csv)}>
            {importCsv.isPending ? <Spinner className="me-1.5" /> : <Upload className="me-1.5 h-3.5 w-3.5" />}
            {t('common.import')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ═══════════════ Pipeline (kanban) ═══════════════ */

function PipelineView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = React.useState(false);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['pipeline'],
    queryFn: () => api.get<{ columns: Array<{ stage: string; deals: Deal[]; totalMinor: number }> }>('/deals/pipeline'),
  });
  const stage = useMutation({
    mutationFn: ({ id, to }: { id: string; to: string }) => api.post(`/deals/${id}/stage`, { stage: to }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['pipeline'] }); void qc.invalidateQueries({ queryKey: ['dashboard-summary'] }); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });
  const win = useMutation({
    mutationFn: (id: string) => api.post<{ duplicateOf?: boolean }>(`/deals/${id}/stage`, { stage: 'WON' }),
    onSuccess: () => { toast.success(t('deals.wonToast')); void qc.invalidateQueries({ queryKey: ['pipeline'] }); void qc.invalidateQueries({ queryKey: ['dashboard-summary'] }); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });
  const lose = useMutation({
    mutationFn: ({ id, lostReason }: { id: string; lostReason: string }) => api.post(`/deals/${id}/stage`, { stage: 'LOST', lostReason }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['pipeline'] }); void qc.invalidateQueries({ queryKey: ['dashboard-summary'] }); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });
  const [loseId, setLoseId] = React.useState<string | null>(null);
  const [lostReason, setLostReason] = React.useState('');

  return (
    <div>
      <PageHeader title={t('deals.pipeline')} actions={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="me-1.5 h-3.5 w-3.5" />{t('deals.new')}</Button>} />
      {isLoading ? <LoadingCards /> : isError ? <ErrorState onRetry={() => refetch()} /> : (
        <div className="os-scroll flex gap-3 overflow-x-auto pb-2">
          {data?.columns.map((col) => (
            <div key={col.stage} className="w-72 shrink-0 rounded-xl border bg-secondary/30 p-2.5">
              <div className="mb-2.5 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <StatusBadge status={col.stage} label={t(`status.${col.stage}` as Parameters<ReturnType<typeof useT>>[0])} />
                  <span className="os-num text-xs text-muted-foreground">{col.deals.length}</span>
                </div>
                <Money minor={col.totalMinor} currency={col.deals[0]?.currency ?? 'EGP'} className="text-xs font-semibold text-muted-foreground" />
              </div>
              <div className="space-y-2">
                {col.deals.map((deal) => (
                  <motion.div key={deal.id} layout className="glass rounded-lg p-3">
                    <p className="text-sm font-semibold">{deal.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{deal.company?.name ?? '—'}</p>
                    <div className="mt-2 flex items-center justify-between">
                      <Money minor={deal.valueMinor} currency={deal.currency} className="text-sm font-bold" />
                      <span className="os-num text-[11px] text-muted-foreground">{deal.probability}%</span>
                    </div>
                    {col.stage !== 'WON' && col.stage !== 'LOST' ? (
                      <div className="mt-2 flex gap-1.5">
                        <Button size="sm" variant="outline" className="h-7 flex-1 text-[11px]" disabled={stage.isPending}
                          onClick={() => stage.mutate({ id: deal.id, to: NEXT_STAGE[deal.stage] ?? 'NEGOTIATION' })}>
                          {t('deals.advance')} <ChevronRight className="me-0.5 h-3 w-3 flip-rtl" />
                        </Button>
                        {deal.stage === 'NEGOTIATION' ? (
                          <Button size="sm" className="h-7 flex-1 bg-primary text-[11px] text-primary-foreground" disabled={win.isPending} onClick={() => win.mutate(deal.id)}>
                            {t('deals.win')}
                          </Button>
                        ) : null}
                        <Button size="sm" variant="ghost" className="h-7 text-[11px] text-rose-500" onClick={() => setLoseId(deal.id)}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ) : null}
                  </motion.div>
                ))}
                {col.deals.length === 0 ? <p className="px-1 py-4 text-center text-[11px] text-muted-foreground">{t('common.empty')}</p> : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!loseId} onOpenChange={(o) => !o && setLoseId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>{t('deals.lose')}</DialogTitle></DialogHeader>
          <Input placeholder={t('deals.lostReason')} value={lostReason} onChange={(e) => setLostReason(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setLoseId(null)}>{t('common.cancel')}</Button>
            <Button variant="destructive" disabled={!lostReason.trim()} onClick={() => { if (loseId) lose.mutate({ id: loseId, lostReason: lostReason }); setLoseId(null); setLostReason(''); }}>
              {t('deals.lose')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <CreateDealDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}

/* ═══════════════ Companies ═══════════════ */

function CompaniesView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [q, setQ] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ name: '', industry: '', country: '' });
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['companies', q],
    queryFn: () => api.get<Paginated<Company>>(`/companies${qs({ q, pageSize: 24 })}`),
  });
  const create = useMutation({
    mutationFn: () => api.post('/companies', { name: form.name, industry: form.industry || undefined, country: form.country || undefined }),
    onSuccess: () => { toast.success(t('common.created')); void qc.invalidateQueries({ queryKey: ['companies'] }); setForm({ name: '', industry: '', country: '' }); setOpen(false); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });

  return (
    <div>
      <PageHeader title={t('view.crm.companies')} actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="me-1.5 h-3.5 w-3.5" />{t('common.create')}</Button>} />
      <div className="mb-3"><SearchInput value={q} onChange={setQ} placeholder={t('common.search')} className="w-full sm:w-72" /></div>
      {isLoading ? <LoadingCards /> : isError ? <ErrorState onRetry={() => refetch()} /> : !data?.items.length ? <EmptyState /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {data.items.map((c) => (
            <div key={c.id} className="glass rounded-xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{c.nameAr || c.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{c.industry ?? '—'} · {c.country ?? '—'}</p>
                </div>
                <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
              </div>
              <div className="mt-3 flex gap-3 text-[11px] text-muted-foreground">
                <span>{t('view.crm.contacts')}: {c._count?.contacts ?? 0}</span>
                <span>{t('view.crm.leads')}: {c._count?.leads ?? 0}</span>
                <span>{t('deals.stage')}: {c._count?.deals ?? 0}</span>
              </div>
              {c.client ? <div className="mt-2"><StatusBadge status={c.client.status} label={t(`status.${c.client.status}` as Parameters<ReturnType<typeof useT>>[0])} /></div> : null}
            </div>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={(o) => !o && setOpen(false)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>{t('common.create')} — {t('view.crm.companies')}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <Field label={t('common.name')} value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('common.industry')} value={form.industry} onChange={(v) => setForm({ ...form, industry: v })} />
              <Field label={t('common.country')} value={form.country} onChange={(v) => setForm({ ...form, country: v })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={!form.name || create.isPending} onClick={() => create.mutate()}>{t('common.create')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ═══════════════ Contacts ═══════════════ */

function ContactsView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [q, setQ] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ name: '', email: '', phone: '', title: '' });
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['contacts', q],
    queryFn: () => api.get<Paginated<Contact>>(`/contacts${qs({ q, pageSize: 24 })}`),
  });
  const create = useMutation({
    mutationFn: () => api.post('/contacts', { name: form.name, email: form.email || undefined, phone: form.phone || undefined, title: form.title || undefined }),
    onSuccess: () => { toast.success(t('common.created')); void qc.invalidateQueries({ queryKey: ['contacts'] }); setOpen(false); setForm({ name: '', email: '', phone: '', title: '' }); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });

  return (
    <div>
      <PageHeader title={t('view.crm.contacts')} actions={<Button size="sm" onClick={() => setOpen(true)}><UserPlus className="me-1.5 h-3.5 w-3.5" />{t('common.create')}</Button>} />
      <div className="mb-3"><SearchInput value={q} onChange={setQ} placeholder={t('common.search')} className="w-full sm:w-72" /></div>
      {isLoading ? <LoadingCards /> : isError ? <ErrorState onRetry={() => refetch()} /> : !data?.items.length ? <EmptyState /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.items.map((c) => (
            <div key={c.id} className="glass flex items-center gap-3 rounded-xl p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary">{c.name.charAt(0)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{c.name}</p>
                <p className="truncate text-xs text-muted-foreground" dir="ltr">{c.email ?? c.phone ?? '—'}</p>
                <p className="truncate text-[11px] text-muted-foreground">{c.title ?? ''}{c.company ? ` · ${c.company.name}` : ''}</p>
              </div>
              {c.marketingOptIn ? <span className="rounded bg-lime-500/15 px-1.5 py-0.5 text-[10px] font-bold text-lime-600">opt-in</span> : null}
            </div>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={(o) => !o && setOpen(false)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>{t('common.create')} — {t('view.crm.contacts')}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <Field label={t('common.name')} value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('common.email')} value={form.email} onChange={(v) => setForm({ ...form, email: v })} dir="ltr" />
              <Field label={t('common.phone')} value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} dir="ltr" />
            </div>
            <Field label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={!form.name || create.isPending} onClick={() => create.mutate()}>{t('common.create')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ═══════════════ Activities ═══════════════ */

function ActivitiesView() {
  const t = useT();
  const dir = useDirProps();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['activities'],
    queryFn: () => api.get<Paginated<Activity>>('/activities?pageSize=30'),
  });
  return (
    <div>
      <PageHeader title={t('view.crm.activities')} />
      {isLoading ? <LoadingCards /> : isError ? <ErrorState onRetry={() => refetch()} /> : !data?.items.length ? <EmptyState /> : (
        <SectionCard>
          <div className="space-y-4">
            {data.items.map((a) => (
              <div key={a.id} className="flex gap-3">
                <div className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary/60" />
                <div className="min-w-0 flex-1 border-b pb-3 last:border-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">{a.subject}</p>
                    <span className="text-[11px] text-muted-foreground">{fmtDateTime(a.createdAt, dir.isRtl ? 'ar' : 'en')}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {t(`status.${a.type}` as Parameters<ReturnType<typeof useT>>[0]) !== a.type ? a.type : a.type}
                    {a.actor ? ` · ${a.actor.name}` : ''}
                    {a.lead ? ` · ${a.lead.name}` : ''}
                    {a.deal ? ` · ${a.deal.title}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}

/* ═══════════════ Shared bits ═══════════════ */

function Field({ label, value, onChange, required, dir }: { label: string; value: string; onChange: (v: string) => void; required?: boolean; dir?: 'ltr' | 'rtl' }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}{required ? <span className="text-destructive"> *</span> : null}</Label>
      <Input dir={dir} value={value} onChange={(e) => onChange(e.target.value)} required={required} />
    </div>
  );
}

function CreateDealDialog({ open, onClose, leadId, companyId, defaultTitle }: { open: boolean; onClose: () => void; leadId?: string; companyId?: string; defaultTitle?: string }) {
  const t = useT();
  const qc = useQueryClient();
  const [title, setTitle] = React.useState(defaultTitle ?? '');
  const [value, setValue] = React.useState('');
  const [currency, setCurrency] = React.useState('EGP');
  React.useEffect(() => { if (open) setTitle(defaultTitle ?? ''); }, [open, defaultTitle]);

  const create = useMutation({
    mutationFn: () => api.post<Deal>('/deals', {
      title, leadId, companyId,
      valueMinor: Math.round(parseFloat(value || '0') * 100) || 0,
      currency,
    }),
    onSuccess: () => {
      toast.success(t('common.created'));
      void qc.invalidateQueries({ queryKey: ['pipeline'] });
      void qc.invalidateQueries({ queryKey: ['leads'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      onClose(); setValue('');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>{t('deals.new')}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <Field label={t('common.name')} value={title} onChange={setTitle} required />
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('common.value')} value={value} onChange={setValue} dir="ltr" />
            <div className="space-y-1.5">
              <Label>{t('common.currency')}</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{['EGP', 'USD', 'SAR', 'AED'].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button disabled={!title.trim() || create.isPending} onClick={() => create.mutate()}>{t('common.create')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
