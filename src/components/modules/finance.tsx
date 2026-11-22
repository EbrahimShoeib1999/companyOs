'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Banknote, FileText, Plus, Receipt, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, qs } from '@/lib/api';
import { useT, fmtDate, fmtDateTime, useDirProps } from '@/lib/i18n';
import type { Invoice, Payment, Expense, Paginated } from '@/lib/types';
import {
  EmptyState, ErrorState, LoadingCards, Money, PageHeader, SearchInput,
  SectionCard, Spinner, StatCard, StatusBadge, ViewTabs,
} from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { ViewProps } from '../os/registry';

interface CashflowResp {
  currency: string;
  months: Array<{ label: string; receivedMinor: number; invoicedMinor: number; expensesMinor: number }>;
}
interface ReceivablesResp {
  buckets: Record<string, { count: number; minor: number }>;
  byCurrency: Record<string, number>;
  overdue: Invoice[];
}

export default function FinanceModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active = route.id ? 'invoices' : route.view === 'main' ? 'overview' : route.view;
  const [tab, setTab] = React.useState(active);
  React.useEffect(() => setTab(active), [active]);

  const tabs = [
    { key: 'overview', label: t('view.finance.overview') },
    { key: 'invoices', label: t('view.finance.invoices') },
    { key: 'payments', label: t('view.finance.payments') },
    { key: 'expenses', label: t('view.finance.expenses') },
    { key: 'cashflow', label: t('view.finance.cashflow') },
  ];

  return (
    <div>
      <ViewTabs tabs={tabs} active={tab} onChange={(k) => navigate('finance', k)} />
      {tab === 'overview' && <OverviewView />}
      {tab === 'invoices' && <InvoicesView />}
      {tab === 'payments' && <PaymentsView />}
      {tab === 'expenses' && <ExpensesView />}
      {tab === 'cashflow' && <CashflowView />}
    </div>
  );
}

/* ── Overview ── */
function OverviewView() {
  const t = useT();
  const dir = useDirProps();
  const summary = useQuery({ queryKey: ['dashboard-summary'], queryFn: () => api.get<Record<string, number>>('/dashboard/summary') });
  const receivables = useQuery({ queryKey: ['receivables'], queryFn: () => api.get<ReceivablesResp>('/finance/receivables') });
  const cashflow = useQuery({ queryKey: ['cashflow'], queryFn: () => api.get<CashflowResp>('/finance/cashflow?months=6') });

  if (summary.isLoading) return <LoadingCards />;
  if (summary.isError) return <ErrorState onRetry={() => summary.refetch()} />;
  const d = summary.data;

  return (
    <div>
      <PageHeader title={t('view.finance.overview')} subtitle={t('kpi.fxNote')} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('kpi.revenueReceived')} value={<Money minor={Number(d?.revenueReceived ?? 0)} />} accent icon={<Banknote className="h-4 w-4" />} />
        <StatCard label={t('kpi.invoiced')} value={<Money minor={Number(d?.invoiced ?? 0)} />} icon={<FileText className="h-4 w-4" />} />
        <StatCard label={t('kpi.outstanding')} value={<Money minor={Number(d?.outstanding ?? 0)} />} icon={<Receipt className="h-4 w-4" />} hint={d && Number(d.overdue) > 0 ? <span className="text-rose-500">{t('kpi.overdue')}: <Money minor={Number(d.overdue)} /></span> : undefined} />
        <StatCard label={t('kpi.expenses')} value={<Money minor={Number(d?.expensesThisMonth ?? 0)} />} icon={<Wallet className="h-4 w-4" />} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <SectionCard title={t('fin.receivedVsInvoiced')}>
          <div className="h-56" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cashflow.data?.months ?? []}>
                <defs>
                  <linearGradient id="fReceived" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a3e635" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#a3e635" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'currentColor' }} opacity={0.6} />
                <YAxis tick={{ fontSize: 10, fill: 'currentColor' }} opacity={0.6} width={44} tickFormatter={(v: number) => `${Math.round(v / 100000) / 10}M`} />
                <Tooltip contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} formatter={(v: number | string, n: string) => [fmtMoneyShort(Number(v)), n]} />
                <Area type="monotone" dataKey="receivedMinor" name={t('kpi.revenueReceived')} stroke="#a3e635" fill="url(#fReceived)" strokeWidth={2} />
                <Area type="monotone" dataKey="invoicedMinor" name={t('kpi.invoiced')} stroke="#38bdf8" fill="transparent" strokeWidth={2} />
                <Area type="monotone" dataKey="expensesMinor" name={t('kpi.expenses')} stroke="#fb7185" fill="transparent" strokeWidth={1.5} strokeDasharray="4 3" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title={t('fin.aging')}>
          {receivables.isLoading ? <LoadingCards count={2} /> : (
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(receivables.data?.buckets ?? {}).map(([key, b]) => (
                <div key={key} className="rounded-lg border p-3">
                  <p className="text-[11px] text-muted-foreground">{agingLabel(key, t)}</p>
                  <p className="os-num mt-1 text-lg font-bold"><Money minor={b.minor} /></p>
                  <p className="text-[11px] text-muted-foreground">{b.count} {t('common.items')}</p>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

function agingLabel(key: string, t: (k: never) => string): string {
  const map: Record<string, string> = { current: '0-30', d1_30: '31-60', d31_60: '61-90', d60plus: '90+' };
  return `Aging ${map[key] ?? key} — ${t('kpi.outstanding' as never)}`;
}

function fmtMoneyShort(minor: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EGP', notation: 'compact', maximumFractionDigits: 1 }).format(minor / 100);
}

/* ── Invoices ── */
function InvoicesView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [q, setQ] = React.useState('');
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['invoices', q],
    queryFn: () => api.get<Paginated<Invoice>>(`/finance/invoices${qs({ q, pageSize: 20 })}`),
  });

  return (
    <div>
      <PageHeader title={t('view.finance.invoices')} actions={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="me-1.5 h-3.5 w-3.5" />{t('fin.newInvoice')}</Button>} />
      <div className="mb-3"><SearchInput value={q} onChange={setQ} placeholder={t('fin.invoiceNumber')} className="w-full sm:w-72" /></div>
      {isLoading ? <LoadingCards /> : isError ? <ErrorState message={(error as Error)?.message} onRetry={() => refetch()} /> : !data?.items.length ? <EmptyState /> : (
        <div className="glass overflow-hidden rounded-xl">
          <div className="os-scroll overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-secondary/40 text-start text-xs text-muted-foreground">
                  <th className="px-4 py-2.5 text-start font-medium">{t('fin.invoiceNumber')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('common.company')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('common.status')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('common.total')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('common.paid')}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{t('common.dueDate')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((inv) => (
                  <tr key={inv.id} onClick={() => setDetailId(inv.id)} className="cursor-pointer border-b transition-colors last:border-0 hover:bg-secondary/40">
                    <td className="px-4 py-2.5 font-semibold" dir="ltr">{inv.number}</td>
                    <td className="px-4 py-2.5">{inv.client?.company?.name ?? '—'}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={inv.status} label={t(`status.${inv.status}` as Parameters<ReturnType<typeof useT>>[0])} /></td>
                    <td className="os-num px-4 py-2.5 font-bold"><Money minor={inv.totalMinor} currency={inv.currency} /></td>
                    <td className="os-num px-4 py-2.5 text-muted-foreground"><Money minor={inv.paidMinor} currency={inv.currency} /></td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">{fmtDate(inv.dueAt, dir.isRtl ? 'ar' : 'en')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <InvoiceDetailSheet invoiceId={detailId} onClose={() => setDetailId(null)} />
      <CreateInvoiceDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}

function InvoiceDetailSheet({ invoiceId, onClose }: { invoiceId: string | null; onClose: () => void }) {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const { data: inv, isLoading } = useQuery({
    queryKey: ['invoice', invoiceId],
    queryFn: () => api.get<Invoice>(`/finance/invoices/${invoiceId}`),
    enabled: !!invoiceId,
  });
  const [payOpen, setPayOpen] = React.useState(false);

  return (
    <Sheet open={!!invoiceId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={dir.isRtl ? 'left' : 'right'} className="os-scroll w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader><SheetTitle>{inv?.number ?? t('view.finance.invoices')}</SheetTitle></SheetHeader>
        {isLoading || !inv ? <div className="flex justify-center py-16"><Spinner className="h-6 w-6" /></div> : (
          <div className="space-y-5 px-4 pb-8">
            <div className="flex items-center justify-between">
              <div>
                <StatusBadge status={inv.status} label={t(`status.${inv.status}` as Parameters<ReturnType<typeof useT>>[0])} />
                <p className="mt-1 text-xs text-muted-foreground">{inv.client?.company?.name}</p>
              </div>
              <div className="text-end">
                <Money minor={inv.totalMinor} currency={inv.currency} className="text-2xl font-bold" />
                <p className="os-num text-xs text-muted-foreground">{t('fin.paidOf')} <Money minor={inv.paidMinor} currency={inv.currency} /></p>
              </div>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-secondary">
              <motion.div className="h-full rounded-full bg-primary" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (inv.paidMinor / Math.max(inv.totalMinor, 1)) * 100)}%` }} />
            </div>
            {inv.status !== 'PAID' && inv.status !== 'VOID' ? (
              <Button size="sm" className="w-full" onClick={() => setPayOpen(true)}><Banknote className="me-1.5 h-3.5 w-3.5" />{t('fin.recordPayment')}</Button>
            ) : null}

            <SectionCard title={t('fin.items')}>
              <div className="space-y-2">
                {inv.items?.map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.description}</p>
                      <p className="text-[11px] text-muted-foreground">{item.qty} × <Money minor={item.unitMinor} currency={inv.currency} /></p>
                    </div>
                    <Money minor={item.totalMinor} currency={inv.currency} className="font-bold" />
                  </div>
                ))}
              </div>
              <div className="mt-3 flex justify-between border-t pt-3 text-sm font-bold">
                <span>{t('fin.subtotal')}</span><Money minor={inv.subtotalMinor} currency={inv.currency} />
              </div>
            </SectionCard>

            {inv.notes ? <SectionCard title={t('common.notes')}><p className="text-sm">{inv.notes}</p></SectionCard> : null}
          </div>
        )}
        {inv ? <PaymentDialog open={payOpen} onClose={() => setPayOpen(false)} invoice={inv} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function PaymentDialog({ open, onClose, invoice }: { open: boolean; onClose: () => void; invoice: Invoice }) {
  const t = useT();
  const qc = useQueryClient();
  const unpaid = invoice.totalMinor - invoice.paidMinor;
  const [amount, setAmount] = React.useState((unpaid / 100).toString());
  const [method, setMethod] = React.useState('BANK_TRANSFER');

  const pay = useMutation({
    mutationFn: () => api.post<Payment>('/finance/payments', {
      clientId: invoice.client?.id,
      amountMinor: Math.round(parseFloat(amount || '0') * 100),
      currency: invoice.currency,
      method,
      allocations: [{ invoiceId: invoice.id, amountMinor: Math.round(parseFloat(amount || '0') * 100) }],
    }),
    onSuccess: () => {
      toast.success(t('common.saved'));
      void qc.invalidateQueries({ queryKey: ['invoice', invoice.id] });
      void qc.invalidateQueries({ queryKey: ['invoices'] });
      void qc.invalidateQueries({ queryKey: ['payments'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void qc.invalidateQueries({ queryKey: ['receivables'] });
      onClose();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>{t('fin.addPayment')} — {invoice.number}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <Label>{t('fin.paymentAmount')} ({invoice.currency})</Label>
            <Input dir="ltr" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <p className="text-[11px] text-muted-foreground">{t('common.total')}: {(invoice.totalMinor / 100).toLocaleString()} · {t('common.paid')}: {(invoice.paidMinor / 100).toLocaleString()}</p>
          </div>
          <div className="space-y-1.5">
            <Label>{t('fin.method')}</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{['BANK_TRANSFER', 'CASH', 'CARD', 'WALLET', 'OTHER'].map((m) => <SelectItem key={m} value={m}>{m.replace('_', ' ')}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button disabled={pay.isPending || !parseFloat(amount)} onClick={() => pay.mutate()}>
            {pay.isPending ? <Spinner className="me-1.5" /> : null}{t('fin.recordPayment')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateInvoiceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [clientId, setClientId] = React.useState('');
  const [dueAt, setDueAt] = React.useState('');
  const [desc, setDesc] = React.useState('');
  const [qty, setQty] = React.useState('1');
  const [unit, setUnit] = React.useState('');
  const companies = useQuery({ queryKey: ['clients-for-invoice'], queryFn: () => api.get<{ items: Array<{ id: string; company: { name: string; nameAr?: string | null } }> }>('/clients'), enabled: open });

  const create = useMutation({
    mutationFn: () => api.post<Invoice>('/finance/invoices', {
      clientId: clientId || undefined,
      dueAt: dueAt || undefined,
      currency: 'EGP',
      items: [{ description: desc, qty: parseInt(qty || '1', 10) || 1, unitMinor: Math.round(parseFloat(unit || '0') * 100) }],
    }),
    onSuccess: () => {
      toast.success(t('common.created'));
      void qc.invalidateQueries({ queryKey: ['invoices'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      onClose(); setDesc(''); setUnit(''); setQty('1');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t('fin.newInvoice')}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <Label>{t('common.company')}</Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger><SelectValue placeholder={t('common.all')} /></SelectTrigger>
              <SelectContent>
                {companies.data?.items.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.company?.nameAr || c.company?.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t('common.dueDate')}</Label>
            <Input dir="ltr" type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
          </div>
          <div className="space-y-1.5"><Label>{t('fin.desc')}</Label><Input value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>{t('fin.qty')}</Label><Input dir="ltr" type="number" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>{t('fin.unitPrice')} (EGP)</Label><Input dir="ltr" type="number" value={unit} onChange={(e) => setUnit(e.target.value)} /></div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button disabled={!desc || !parseFloat(unit) || create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? <Spinner className="me-1.5" /> : null}{t('common.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Payments ── */
function PaymentsView() {
  const t = useT();
  const dir = useDirProps();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['payments'],
    queryFn: () => api.get<Paginated<Payment>>('/finance/payments?pageSize=30'),
  });
  return (
    <div>
      <PageHeader title={t('view.finance.payments')} />
      {isLoading ? <LoadingCards /> : isError ? <ErrorState onRetry={() => refetch()} /> : !data?.items.length ? <EmptyState /> : (
        <div className="space-y-2.5">
          {data.items.map((p, i) => (
            <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className="glass flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-lime-500/15"><Banknote className="h-5 w-5 text-lime-600" /></div>
                <div>
                  <p className="text-sm font-bold" dir="ltr">{p.number}</p>
                  <p className="text-[11px] text-muted-foreground">{fmtDateTime(p.receivedAt, dir.isRtl ? 'ar' : 'en')} · {p.method.replace('_', ' ')}{p.reference ? ` · ${p.reference}` : ''}</p>
                </div>
              </div>
              <div className="text-end">
                <Money minor={p.amountMinor} currency={p.currency} className="text-lg font-bold" />
                <p className="text-[11px] text-muted-foreground">{p.allocations?.length ?? 0} allocation(s)</p>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Expenses ── */
function ExpensesView() {
  const t = useT();
  const dir = useDirProps();
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ category: '', vendor: '', amount: '', currency: 'EGP' });
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['expenses'],
    queryFn: () => api.get<Paginated<Expense>>('/finance/expenses?pageSize=30'),
  });
  const create = useMutation({
    mutationFn: () => api.post('/finance/expenses', { category: form.category, vendor: form.vendor || undefined, amountMinor: Math.round(parseFloat(form.amount || '0') * 100), currency: form.currency }),
    onSuccess: () => { toast.success(t('common.created')); void qc.invalidateQueries({ queryKey: ['expenses'] }); setOpen(false); setForm({ category: '', vendor: '', amount: '', currency: 'EGP' }); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });
  const decide = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) => api.post(`/finance/expenses/${id}/${action}`),
    onSuccess: () => { toast.success(t('common.saved')); void qc.invalidateQueries({ queryKey: ['expenses'] }); void qc.invalidateQueries({ queryKey: ['dashboard-summary'] }); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : t('common.apiError')),
  });

  return (
    <div>
      <PageHeader title={t('view.finance.expenses')} actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="me-1.5 h-3.5 w-3.5" />{t('fin.newExpense')}</Button>} />
      {isLoading ? <LoadingCards /> : isError ? <ErrorState onRetry={() => refetch()} /> : !data?.items.length ? <EmptyState /> : (
        <div className="space-y-2.5">
          {data.items.map((x) => (
            <div key={x.id} className="glass flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
              <div className="min-w-0">
                <p className="text-sm font-bold">{x.category}{x.vendor ? ` · ${x.vendor}` : ''}</p>
                <p className="text-[11px] text-muted-foreground">{x.description ?? ''} · {fmtDate(x.spentAt, dir.isRtl ? 'ar' : 'en')}{x.project ? ` · ${x.project.name}` : ''}</p>
              </div>
              <div className="flex items-center gap-2.5">
                <Money minor={x.amountMinor} currency={x.currency} className="font-bold" />
                <StatusBadge status={x.status} label={t(`status.${x.status}` as Parameters<ReturnType<typeof useT>>[0])} />
                {x.status === 'PENDING' ? (
                  <>
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={decide.isPending} onClick={() => decide.mutate({ id: x.id, action: 'approve' })}>{t('fin.approve')}</Button>
                    <Button size="sm" variant="ghost" className="h-7 text-[11px] text-rose-500" disabled={decide.isPending} onClick={() => decide.mutate({ id: x.id, action: 'reject' })}>{t('fin.reject')}</Button>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={(o) => !o && setOpen(false)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>{t('fin.newExpense')}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5"><Label>{t('common.name')}</Label><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Vendor</Label><Input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>{t('common.amount')}</Label><Input dir="ltr" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div className="space-y-1.5">
                <Label>{t('common.currency')}</Label>
                <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{['EGP', 'USD', 'SAR', 'AED'].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={!form.category || !parseFloat(form.amount) || create.isPending} onClick={() => create.mutate()}>{t('common.create')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ── Cashflow ── */
function CashflowView() {
  const t = useT();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['cashflow'], queryFn: () => api.get<CashflowResp>('/finance/cashflow?months=6') });
  if (isLoading) return <LoadingCards />;
  if (isError) return <ErrorState onRetry={() => refetch()} />;
  return (
    <div>
      <PageHeader title={t('view.finance.cashflow')} subtitle={t('kpi.fxNote')} />
      <SectionCard>
        <div className="h-80" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data?.months ?? []}>
              <defs>
                <linearGradient id="cfR" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a3e635" stopOpacity={0.5} /><stop offset="100%" stopColor="#a3e635" stopOpacity={0.02} /></linearGradient>
                <linearGradient id="cfI" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#38bdf8" stopOpacity={0.4} /><stop offset="100%" stopColor="#38bdf8" stopOpacity={0.02} /></linearGradient>
                <linearGradient id="cfE" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#fb7185" stopOpacity={0.35} /><stop offset="100%" stopColor="#fb7185" stopOpacity={0.02} /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'currentColor' }} opacity={0.7} />
              <YAxis tick={{ fontSize: 11, fill: 'currentColor' }} opacity={0.6} width={52} tickFormatter={(v: number) => `${Math.round(v / 100000) / 10}M`} />
              <Tooltip contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} formatter={(v: number | string, n: string) => [fmtMoneyShort(Number(v)), n]} />
              <Area type="monotone" dataKey="receivedMinor" name={t('kpi.revenueReceived')} stroke="#a3e635" fill="url(#cfR)" strokeWidth={2} />
              <Area type="monotone" dataKey="invoicedMinor" name={t('kpi.invoiced')} stroke="#38bdf8" fill="url(#cfI)" strokeWidth={2} />
              <Area type="monotone" dataKey="expensesMinor" name={t('kpi.expenses')} stroke="#fb7185" fill="url(#cfE)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>
    </div>
  );
}
