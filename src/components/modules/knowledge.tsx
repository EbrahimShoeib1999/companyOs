'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, qs } from '@/lib/api';
import { useT, fmtDateTime, useDirProps } from '@/lib/i18n';
import type { KnowledgeDoc, Paginated } from '@/lib/types';
import {
  EmptyState, ErrorState, LoadingCards, PageHeader, SearchInput, SectionCard, Spinner, StatusBadge,
} from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { ViewProps } from '../os/registry';

const CATEGORIES = ['ALL', 'SOP', 'PLAYBOOK', 'PRICING', 'PROMPT', 'ARCHITECTURE', 'STRATEGY'] as const;

export default function KnowledgeModule(_props: ViewProps) {
  const t = useT();
  const dir = useDirProps();
  const [category, setCategory] = React.useState<string>('ALL');
  const [q, setQ] = React.useState('');
  const [readerId, setReaderId] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);

  const list = useQuery({
    queryKey: ['knowledge', category, q],
    queryFn: () => api.get<Paginated<KnowledgeDoc>>(`/knowledge/docs${qs({ category: category === 'ALL' ? undefined : category, q, pageSize: 50 })}`),
  });

  return (
    <div>
      <PageHeader
        title={t('view.knowledge.documents')}
        subtitle="SOPs, playbooks, pricing notes, prompts — searchable org memory"
        actions={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="me-1.5 h-3.5 w-3.5" />{t('common.new')}</Button>}
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder={t('common.search')} className="w-full sm:w-72" />
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${category === c ? 'border-primary bg-primary text-primary-foreground' : 'bg-secondary/60 text-muted-foreground hover:text-foreground'}`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {list.isLoading ? <LoadingCards /> : list.isError ? (
        <ErrorState message={list.error?.message} onRetry={() => list.refetch()} />
      ) : !list.data || list.data.items.length === 0 ? (
        <EmptyState hint="Create the first document — SOPs and playbooks feed the AI agents' knowledge." />
      ) : (
        <div className="space-y-2">
          {list.data.items.map((doc) => (
            <button
              key={doc.id}
              onClick={() => setReaderId(doc.id)}
              className="glass w-full rounded-xl px-4 py-3 text-start transition-all hover:-translate-y-0.5 hover:border-lime-500/30"
            >
              <div className="flex flex-wrap items-center gap-2">
                <BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-sm font-bold">{doc.title}</span>
                <Badge variant="outline" className="bg-secondary/60">{doc.category}</Badge>
                <StatusBadge status="" label={`v${doc.version}`} />
                <span className="text-[11px] text-muted-foreground">{fmtDateTime(doc.updatedAt, dir.isRtl ? 'ar' : 'en')}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      <DocReader docId={readerId} onClose={() => setReaderId(null)} />
      <CreateDocDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}

/* ═══ Reader sheet ═══ */

function DocReader({ docId, onClose }: { docId: string | null; onClose: () => void }) {
  const t = useT();
  const dir = useDirProps();
  const q = useQuery({
    queryKey: ['doc', docId],
    queryFn: () => api.get<KnowledgeDoc>(`/knowledge/docs/${docId}`),
    enabled: !!docId,
  });

  return (
    <Sheet open={!!docId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={dir.isRtl ? 'left' : 'right'} className="os-scroll w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader><SheetTitle>{t('view.knowledge.documents')}</SheetTitle></SheetHeader>
        {q.isLoading || !q.data ? (
          <div className="flex justify-center py-16"><Spinner className="h-6 w-6" /></div>
        ) : (
          <div className="space-y-4 px-4 pb-8">
            <div>
              <h3 className="text-lg font-bold">{q.data.title}</h3>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <Badge variant="outline" className="bg-secondary/60">{q.data.category}</Badge>
                <span>v{q.data.version}</span>
                <span>· {q.data.accessLevel}</span>
                <span>· {fmtDateTime(q.data.updatedAt, dir.isRtl ? 'ar' : 'en')}</span>
              </div>
            </div>
            <SectionCard>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{q.data.body || '—'}</pre>
            </SectionCard>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/* ═══ Create dialog ═══ */

function CreateDocDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [form, setForm] = React.useState({ title: '', category: 'SOP', body: '' });
  const create = useMutation({
    mutationFn: () => api.post<KnowledgeDoc>('/knowledge/docs', { title: form.title, category: form.category, body: form.body || undefined }),
    onSuccess: () => {
      toast.success(t('common.created'));
      void qc.invalidateQueries({ queryKey: ['knowledge'] });
      setForm({ title: '', category: 'SOP', body: '' });
      onClose();
    },
    onError: (e) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t('common.apiError')),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{t('common.new')} — {t('view.knowledge.documents')}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <Label>{t('common.name')} <span className="text-destructive">*</span></Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CATEGORIES.filter((c) => c !== 'ALL').map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Body</Label>
            <Textarea rows={8} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button disabled={!form.title.trim() || create.isPending} onClick={() => create.mutate()}>
            {create.isPending ? <Spinner className="me-1.5" /> : null}{t('common.create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
