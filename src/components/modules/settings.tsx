'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Languages, Moon, Sun } from 'lucide-react';
import { useSession, useUi } from '@/stores/session';
import { api } from '@/lib/api';
import { useT, fmtDateTime, useDirProps } from '@/lib/i18n';
import { EmptyState, ErrorState, LoadingCards, PageHeader, SectionCard, StatusBadge, ViewTabs } from '../os/ui-kit';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { ViewProps } from '../os/registry';

type LoginRow = { id: string; ip?: string | null; userAgent?: string | null; success: boolean; createdAt: string };
type AuditRow = { id: string; action: string; entity: string; entityId?: string | null; actorLabel?: string | null; createdAt: string };

export default function SettingsModule({ route, navigate }: ViewProps) {
  const t = useT();
  const active = (['profile', 'security', 'localization', 'audit'].includes(route.view) ? route.view : 'profile') as SettingsTab;
  const [tab, setTab] = React.useState<SettingsTab>(active);
  React.useEffect(() => { setTab(active); }, [active]);

  return (
    <div>
      <ViewTabs
        active={tab}
        onChange={(k) => navigate('settings', k)}
        tabs={[
          { key: 'profile', label: t('view.settings.profile') },
          { key: 'security', label: t('view.settings.security') },
          { key: 'localization', label: t('view.settings.localization') },
          { key: 'audit', label: t('view.settings.audit') },
        ]}
      />
      {tab === 'profile' && <ProfileView />}
      {tab === 'security' && <SecurityView />}
      {tab === 'localization' && <LocalizationView />}
      {tab === 'audit' && <AuditView />}
    </div>
  );
}

type SettingsTab = 'profile' | 'security' | 'localization' | 'audit';

/* ═══ Profile — session user + login history ═══ */

function ProfileView() {
  const t = useT();
  const dir = useDirProps();
  const user = useSession((s) => s.user);
  const history = useQuery({ queryKey: ['login-history'], queryFn: () => api.get<LoginRow[]>('/auth/login-history') });

  return (
    <div className="space-y-5">
      <SectionCard title={t('view.settings.profile')}>
        {!user ? <EmptyState hint="Session user is not loaded — sign in again." /> : (
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Row label={t('common.name')} value={dir.isRtl && user.nameAr ? user.nameAr : user.name} />
            <Row label={t('common.email')} value={user.email} ltr />
            <Row label={t('team.role')} value={t(`role.${user.role}` as Parameters<ReturnType<typeof useT>>[0])} />
            <Row label={t('team.department')} value={user.department ? (dir.isRtl && user.department.nameAr ? user.department.nameAr : user.department.name) : '—'} />
            <Row label="Organization" value={dir.isRtl && user.organization.nameAr ? user.organization.nameAr : user.organization.name} />
            <Row label="Locale" value={user.locale} ltr />
          </dl>
        )}
      </SectionCard>

      <SectionCard title="Login history (last 20)">
        {history.isLoading ? <LoadingCards count={2} /> : history.isError ? (
          <ErrorState message={history.error?.message} onRetry={() => history.refetch()} />
        ) : !history.data || history.data.length === 0 ? <EmptyState /> : (
          <div className="space-y-1.5">
            {history.data.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs">
                <StatusBadge status={h.success ? 'SUCCEEDED' : 'FAILED'} label={h.success ? 'OK' : 'failed'} />
                <span dir="ltr" className="font-mono">{h.ip ?? '—'}</span>
                <span dir="ltr" className="min-w-0 flex-1 truncate text-muted-foreground">{h.userAgent ?? ''}</span>
                <span className="text-muted-foreground">{fmtDateTime(h.createdAt, dir.isRtl ? 'ar' : 'en')}</span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function Row({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd dir={ltr ? 'ltr' : undefined} className="mt-0.5 truncate font-medium">{value}</dd>
    </div>
  );
}

/* ═══ Security — honest read-only explanation ═══ */

function SecurityView() {
  const t = useT();
  const user = useSession((s) => s.user);
  return (
    <div className="space-y-4">
      <SectionCard title={t('view.settings.security')}>
        <p className="text-sm leading-relaxed">
          Authentication uses JWT bearer tokens (12h expiry) and passwords are stored as bcrypt hashes.
          Every request is org-scoped server-side; roles and permissions are enforced by API guards
          (JwtAuthGuard + RolesGuard) — <strong>not</strong> by this UI.
        </p>
        <div className="mt-3">
          <p className="text-xs text-muted-foreground">Your role</p>
          <div className="mt-1"><StatusBadge status="" label={user ? t(`role.${user.role}` as Parameters<ReturnType<typeof useT>>[0]) : '—'} /></div>
        </div>
      </SectionCard>
      <SectionCard title="Server-enforced permission notes (read-only)">
        <ul className="list-inside list-disc space-y-1.5 text-xs leading-relaxed text-muted-foreground">
          <li>Approvals decide (approve/reject) → FOUNDER_CEO, ADMIN only.</li>
          <li>Agent settings changes (enable, prompt, tools) → FOUNDER_CEO, ADMIN only.</li>
          <li>Content approve → MARKETING_MANAGER, FOUNDER_CEO, ADMIN only.</li>
          <li>Goals / decisions delete → FOUNDER_CEO, ADMIN only.</li>
          <li>This screen intentionally has no editing controls — role management lives in the API/admin layer.</li>
        </ul>
      </SectionCard>
    </div>
  );
}

/* ═══ Localization — language + theme ═══ */

function LocalizationView() {
  const t = useT();
  const lang = useUi((s) => s.lang);
  const theme = useUi((s) => s.theme);
  const setLang = useUi((s) => s.setLang);
  const setTheme = useUi((s) => s.setTheme);

  return (
    <div className="space-y-4">
      <SectionCard title={t('view.settings.localization')}>
        <RadioGroup value={lang} onValueChange={(v) => setLang(v as 'ar' | 'en')} className="gap-3">
          {([['ar', 'العربية (RTL)'], ['en', 'English (LTR)']] as const).map(([value, label]) => (
            <div key={value} className="flex items-center gap-2.5">
              <RadioGroupItem value={value} id={`lang-${value}`} />
              <Label htmlFor={`lang-${value}`} className="cursor-pointer font-normal">{label}</Label>
            </div>
          ))}
        </RadioGroup>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground"><Languages className="h-3.5 w-3.5" /> Direction, fonts and number formatting switch immediately.</p>
      </SectionCard>

      <SectionCard title="Theme">
        <div className="flex gap-2">
          <Button size="sm" variant={theme === 'dark' ? 'default' : 'secondary'} onClick={() => setTheme('dark')}>
            <Moon className="me-1.5 h-3.5 w-3.5" />Dark
          </Button>
          <Button size="sm" variant={theme === 'light' ? 'default' : 'secondary'} onClick={() => setTheme('light')}>
            <Sun className="me-1.5 h-3.5 w-3.5" />Light
          </Button>
        </div>
      </SectionCard>
    </div>
  );
}

/* ═══ Audit log ═══ */

function AuditView() {
  const t = useT();
  const dir = useDirProps();
  const q = useQuery({ queryKey: ['audit'], queryFn: () => api.get<{ items: AuditRow[]; total: number }>('/audit?pageSize=50') });

  return (
    <div>
      <PageHeader title={t('audit.title')} subtitle="Server-recorded actions (login, imports, stage changes, agent runs, approvals…)" />
      {q.isLoading ? <LoadingCards /> : q.isError ? (
        <ErrorState message={q.error?.message} onRetry={() => q.refetch()} />
      ) : !q.data || q.data.items.length === 0 ? <EmptyState /> : (
        <div className="glass overflow-hidden rounded-xl">
          <div className="os-scroll overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-36">{t('audit.when')}</TableHead>
                  <TableHead>{t('audit.action')}</TableHead>
                  <TableHead>{t('audit.entity')}</TableHead>
                  <TableHead>{t('audit.actor')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {q.data.items.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{fmtDateTime(a.createdAt, dir.isRtl ? 'ar' : 'en')}</TableCell>
                    <TableCell className="font-mono text-xs">{a.action}</TableCell>
                    <TableCell className="text-xs">{a.entity}{a.entityId ? <span className="text-muted-foreground"> · {a.entityId.slice(0, 8)}</span> : null}</TableCell>
                    <TableCell className="text-xs">{a.actorLabel ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}
