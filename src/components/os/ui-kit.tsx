'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Inbox, Loader2, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useT, type DictKey } from '@/lib/i18n';

/* ── Page header ── */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight md:text-2xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* ── Stat card ── */
export function StatCard({
  label, value, hint, icon, accent, delay = 0,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: boolean;
  delay?: number;
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay }}>
      <Card className={cn('glass h-full', accent && 'border-lime-500/25')}>
        <CardContent className="flex items-start justify-between gap-3 p-4 md:p-5">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
            <p className="os-num mt-1.5 truncate text-xl font-bold tracking-tight md:text-2xl">{value}</p>
            {hint ? <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div> : null}
          </div>
          {icon ? (
            <div className={cn('rounded-lg p-2', accent ? 'bg-lime-500/15 text-lime-500' : 'bg-secondary text-muted-foreground')}>
              {icon}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </motion.div>
  );
}

/* ── Status badge palette ── */
const STATUS_TONE: Record<string, string> = {
  NEW: 'bg-sky-500/15 text-sky-500 border-sky-500/25',
  RESEARCHING: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/25',
  QUALIFIED: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  CONTACT_APPROVED: 'bg-teal-500/15 text-teal-500 border-teal-500/25',
  CONTACTED: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
  REPLIED: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25',
  MEETING_SCHEDULED: 'bg-violet-500/15 text-violet-400 border-violet-500/25',
  PROPOSAL_SENT: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/25',
  WON: 'bg-lime-500/20 text-lime-600 border-lime-500/30 font-semibold',
  LOST: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
  DO_NOT_CONTACT: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  LEAD: 'bg-sky-500/15 text-sky-500 border-sky-500/25',
  DRAFT: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  SENT: 'bg-sky-500/15 text-sky-500 border-sky-500/25',
  PARTIALLY_PAID: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
  PAID: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  OVERDUE: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
  VOID: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  PENDING: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
  APPROVED: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  REJECTED: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
  ACTIVE: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  ONBOARDING: 'bg-sky-500/15 text-sky-500 border-sky-500/25',
  AT_RISK: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
  CHURNED: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  PLANNING: 'bg-sky-500/15 text-sky-500 border-sky-500/25',
  ON_HOLD: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
  COMPLETED: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  CANCELLED: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  TODO: 'bg-sky-500/15 text-sky-500 border-sky-500/25',
  IN_PROGRESS: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
  BLOCKED: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
  REVIEW: 'bg-violet-500/15 text-violet-400 border-violet-500/25',
  DONE: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  RUNNING: 'bg-sky-500/15 text-sky-500 border-sky-500/25',
  SUCCEEDED: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  FAILED: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
  AWAITING_APPROVAL: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
  PUBLISHED: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  IN_REVIEW: 'bg-violet-500/15 text-violet-400 border-violet-500/25',
  OPEN: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
  RESOLVED: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  CLOSED: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  CONNECTED: 'bg-lime-500/15 text-lime-600 border-lime-500/25',
  DISCONNECTED: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  ERROR: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
  SKIPPED: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  WAITING_FOR_PROVIDER: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/25',
  NEEDS_HUMAN_REVIEW: 'bg-violet-500/15 text-violet-400 border-violet-500/25',
  NEEDS_HUMAN_ACTION: 'bg-orange-500/15 text-orange-500 border-orange-500/25',
  LOW: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/25',
  MEDIUM: 'bg-sky-500/15 text-sky-500 border-sky-500/25',
  HIGH: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
  URGENT: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = STATUS_TONE[status] ?? 'bg-secondary text-secondary-foreground border-border';
  return <Badge variant="outline" className={cn('whitespace-nowrap', tone)}>{label ?? status}</Badge>;
}

/* ── Empty / error / loading states ── */
export function EmptyState({ title, hint, action }: { title?: string; hint?: string; action?: React.ReactNode }) {
  const t = useT();
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-12 text-center">
      <Inbox className="h-8 w-8 text-muted-foreground/50" />
      <p className="text-sm font-medium">{title ?? t('common.empty')}</p>
      {hint ? <p className="max-w-xs text-xs text-muted-foreground">{hint ?? t('common.emptyHint')}</p> : null}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const t = useT();
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 py-12 text-center">
      <AlertTriangle className="h-8 w-8 text-destructive" />
      <p className="max-w-md text-sm">{message ?? t('common.error')}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="me-2 h-3.5 w-3.5" /> {t('common.retry')}
        </Button>
      ) : null}
    </div>
  );
}

export function LoadingCards({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-24 rounded-xl" />
      ))}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-4 w-4 animate-spin', className)} />;
}

/* ── Search input (debounced) ── */
export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  const [local, setLocal] = React.useState(value);
  React.useEffect(() => {
    const id = setTimeout(() => onChange(local), 350);
    return () => clearTimeout(id);
  }, [local]);
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={local} onChange={(e) => setLocal(e.target.value)} placeholder={placeholder} className="ps-9" />
    </div>
  );
}

/* ── Section card ── */
export function SectionCard({ title, action, children, className }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn('glass', className)}>
      {title || action ? (
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3 md:px-5">
          <h3 className="text-sm font-semibold">{title}</h3>
          {action}
        </div>
      ) : null}
      <CardContent className="p-4 md:p-5">{children}</CardContent>
    </Card>
  );
}

/* ── Tabs (lightweight, hash-driven) ── */
export function ViewTabs<T extends string>({ tabs, active, onChange }: { tabs: Array<{ key: T; label: string }>; active: T; onChange: (k: T) => void }) {
  return (
    <div className="os-scroll mb-4 flex gap-1 overflow-x-auto rounded-lg bg-secondary/60 p-1" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          role="tab"
          aria-selected={active === tab.key}
          onClick={() => onChange(tab.key)}
          className={cn(
            'relative whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors md:text-sm',
            active === tab.key ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {active === tab.key ? (
            <motion.span layoutId="view-tab-pill" className="absolute inset-0 rounded-md bg-primary" transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }} />
          ) : null}
          <span className="relative z-10">{tab.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ── Money text ── */
export function Money({ minor, currency = 'EGP', className }: { minor: number; currency?: string; className?: string }) {
  const value = minor / 100;
  return (
    <span className={cn('os-num', className)}>
      {new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: value >= 1000 ? 0 : 2 }).format(value)}
    </span>
  );
}

export function useSafeT() {
  return useT();
}

export type { DictKey };
