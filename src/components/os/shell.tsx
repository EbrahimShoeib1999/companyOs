'use client';

import * as React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, Bot, Building2, ChevronDown, CreditCard, FlaskConical, Globe, Headset,
  LayoutDashboard, LogOut, Moon, PanelLeftClose, PanelLeftOpen, ShieldCheck, Sparkles,
  Sun, Target, TrendingUp, Users, Workflow, BookOpen, Settings as SettingsIcon, UserCircle2,
} from 'lucide-react';
import { useSession, useUi } from '@/stores/session';
import { useHashRoute } from '@/lib/hash-router';
import { useT, useDocumentDirection, useDirProps, fmtNum } from '@/lib/i18n';
import { getModule } from './registry';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import LoginView from './login-view';

interface NavItem {
  section: string;
  icon: React.ComponentType<{ className?: string }>;
  labelKey: Parameters<ReturnType<typeof useT>>[0];
  views?: Array<{ view: string; labelKey: Parameters<ReturnType<typeof useT>>[0] }>;
}

interface NavGroup {
  labelKey: Parameters<ReturnType<typeof useT>>[0];
  items: NavItem[];
}

const NAV: NavGroup[] = [
  {
    labelKey: 'nav.groups.core',
    items: [
      { section: 'dashboard', icon: LayoutDashboard, labelKey: 'nav.dashboard' },
      {
        section: 'ceo', icon: Target, labelKey: 'nav.ceo',
        views: [
          { view: 'main', labelKey: 'view.ceo.strategy' },
          { view: 'goals', labelKey: 'view.ceo.goals' },
          { view: 'decisions', labelKey: 'view.ceo.decisions' },
          { view: 'reports', labelKey: 'view.ceo.reports' },
        ],
      },
    ],
  },
  {
    labelKey: 'nav.groups.revenue',
    items: [
      {
        section: 'crm', icon: TrendingUp, labelKey: 'nav.crm',
        views: [
          { view: 'leads', labelKey: 'view.crm.leads' },
          { view: 'pipeline', labelKey: 'view.crm.pipeline' },
          { view: 'companies', labelKey: 'view.crm.companies' },
          { view: 'contacts', labelKey: 'view.crm.contacts' },
          { view: 'activities', labelKey: 'view.crm.activities' },
        ],
      },
      {
        section: 'growth', icon: Sparkles, labelKey: 'nav.growth',
        views: [
          { view: 'main', labelKey: 'view.growth.discovery' },
          { view: 'sources', labelKey: 'view.growth.sources' },
          { view: 'campaigns', labelKey: 'view.growth.campaigns' },
          { view: 'approvals', labelKey: 'view.growth.approvals' },
        ],
      },
      {
        section: 'marketing', icon: FlaskConical, labelKey: 'nav.marketing',
        views: [
          { view: 'calendar', labelKey: 'view.marketing.calendar' },
          { view: 'campaigns', labelKey: 'view.marketing.campaigns' },
          { view: 'content', labelKey: 'view.marketing.content' },
        ],
      },
      {
        section: 'clients', icon: Building2, labelKey: 'nav.clients',
        views: [
          { view: 'main', labelKey: 'view.clients.all' },
          { view: 'onboarding', labelKey: 'view.clients.onboarding' },
          { view: 'renewals', labelKey: 'view.clients.renewals' },
        ],
      },
      {
        section: 'finance', icon: CreditCard, labelKey: 'nav.finance',
        views: [
          { view: 'main', labelKey: 'view.finance.overview' },
          { view: 'invoices', labelKey: 'view.finance.invoices' },
          { view: 'payments', labelKey: 'view.finance.payments' },
          { view: 'expenses', labelKey: 'view.finance.expenses' },
          { view: 'cashflow', labelKey: 'view.finance.cashflow' },
        ],
      },
    ],
  },
  {
    labelKey: 'nav.groups.operations',
    items: [
      {
        section: 'projects', icon: Activity, labelKey: 'nav.projects',
        views: [
          { view: 'main', labelKey: 'view.projects.list' },
          { view: 'board', labelKey: 'view.projects.board' },
        ],
      },
      {
        section: 'ai-team', icon: Bot, labelKey: 'nav.aiTeam',
        views: [
          { view: 'agents', labelKey: 'view.aiTeam.agents' },
          { view: 'runs', labelKey: 'view.aiTeam.runs' },
          { view: 'approvals', labelKey: 'view.aiTeam.approvals' },
        ],
      },
      {
        section: 'automations', icon: Workflow, labelKey: 'nav.automations',
        views: [
          { view: 'workflows', labelKey: 'view.automations.workflows' },
          { view: 'runs', labelKey: 'view.automations.runs' },
          { view: 'integrations', labelKey: 'view.automations.integrations' },
        ],
      },
      {
        section: 'support', icon: Headset, labelKey: 'nav.support',
        views: [{ view: 'main', labelKey: 'view.support.tickets' }],
      },
    ],
  },
  {
    labelKey: 'nav.groups.system',
    items: [
      {
        section: 'knowledge', icon: BookOpen, labelKey: 'nav.knowledge',
        views: [{ view: 'main', labelKey: 'view.knowledge.documents' }],
      },
      {
        section: 'team', icon: Users, labelKey: 'nav.team',
        views: [
          { view: 'main', labelKey: 'view.team.members' },
          { view: 'workload', labelKey: 'view.team.workload' },
        ],
      },
      {
        section: 'settings', icon: SettingsIcon, labelKey: 'nav.settings',
        views: [
          { view: 'main', labelKey: 'view.settings.profile' },
          { view: 'security', labelKey: 'view.settings.security' },
          { view: 'localization', labelKey: 'view.settings.localization' },
          { view: 'audit', labelKey: 'view.settings.audit' },
        ],
      },
    ],
  },
];

class ModuleBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-6">
          <p className="mb-2 text-sm font-bold text-destructive">Module error</p>
          <pre className="os-scroll overflow-auto text-xs text-destructive/90">{this.state.error.message}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function CompanyOS() {
  const token = useSession((s) => s.token);
  const user = useSession((s) => s.user);
  useDocumentDirection();
  const [route, navigate] = useHashRoute();
  const t = useT();
  const dir = useDirProps();
  const Module = React.useMemo(() => getModule(route.section), [route.section]);

  if (!token || !user) return <LoginView onLoggedIn={() => undefined} />;

  return (
    <div className="os-backdrop relative flex min-h-screen" dir={dir.dir}>
      {/* Sidebar */}
      <Sidebar route={route} navigate={navigate} />
      {/* Main column */}
      <div className="relative z-10 flex min-h-screen min-w-0 flex-1 flex-col">
        <Topbar route={route} navigate={navigate} />
        <main className="os-scroll mx-auto w-full max-w-7xl flex-1 px-4 pb-10 pt-5 md:px-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${route.section}/${route.view}/${route.id ?? ''}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
            >
              <ModuleBoundary>
              {Module ? (
                React.createElement(Module, { route, navigate })
              ) : (
                <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">404 — {route.section}</div>
              )}
              </ModuleBoundary>
            </motion.div>
          </AnimatePresence>
        </main>
        <footer className="relative z-10 mt-auto border-t px-6 py-3 text-center text-[11px] text-muted-foreground">
          Company OS · {t('app.tagline')} {dir.isRtl ? '· بُني بفخر بالعربية' : '· built Arabic-first'}
        </footer>
      </div>
    </div>
  );
}

/* ─────────── Sidebar ─────────── */

function Sidebar({ route, navigate }: { route: ReturnType<typeof useHashRoute>[0]; navigate: (s: string, v?: string, id?: string) => void }) {
  const t = useT();
  const open = useUi((s) => s.sidebarOpen);
  const setOpen = useUi((s) => s.setSidebar);
  const [expanded, setExpanded] = React.useState<string | null>(route.section);
  const user = useSession((s) => s.user);
  const isRtl = useDirProps().isRtl;

  React.useEffect(() => {
    if (NAV.flatMap((g) => g.items).some((i) => i.section === route.section)) setExpanded(route.section);
  }, [route.section]);

  return (
    <aside
      className={cn(
        'sticky top-0 z-20 hidden h-screen shrink-0 flex-col border-e bg-sidebar/95 backdrop-blur transition-all duration-300 lg:flex',
        open ? 'w-64' : 'w-[68px]',
      )}
    >
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-4 py-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-lime-500/20">
          <Sparkles className="h-5 w-5" />
        </div>
        {open ? (
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight">{t('app.name')}</p>
            <p className="truncate text-[10px] text-muted-foreground">{user?.organization?.nameAr || user?.organization?.name}</p>
          </div>
        ) : null}
      </div>

      {/* Nav */}
      <nav className="os-scroll flex-1 overflow-y-auto px-2 pb-4" aria-label="Main navigation">
        {NAV.map((group) => (
          <div key={group.labelKey} className="mb-1">
            {open ? (
              <p className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">{t(group.labelKey)}</p>
            ) : (
              <div className="mx-3 my-2 border-t" />
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const activeGroup = route.section === item.section;
              const isOpen = expanded === item.section && open && !!item.views;
              return (
                <div key={item.section}>
                  <button
                    onClick={() => {
                      if (item.views && open) {
                        setExpanded(isOpen ? null : item.section);
                        navigate(item.section, item.views[0].view);
                      } else {
                        navigate(item.section, item.views?.[0]?.view ?? 'main');
                        setExpanded(item.section);
                      }
                    }}
                    className={cn(
                      'group mb-0.5 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                      activeGroup
                        ? 'bg-sidebar-accent font-semibold text-sidebar-accent-foreground'
                        : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                    )}
                    title={!open ? t(item.labelKey) : undefined}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', activeGroup && 'text-primary')} />
                    {open ? <span className="flex-1 truncate text-start">{t(item.labelKey)}</span> : null}
                    {open && item.views ? (
                      <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 transition-transform', isOpen && 'rotate-180')} />
                    ) : null}
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen ? (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className={cn('mb-1 space-y-0.5', isRtl ? 'mr-5 border-r ps-2' : 'ml-5 border-l ps-2')}>
                          {item.views!.map((v) => (
                            <button
                              key={v.view}
                              onClick={() => navigate(item.section, v.view)}
                              className={cn(
                                'block w-full rounded-md px-3 py-1.5 text-start text-[13px] transition-colors',
                                route.section === item.section && route.view === v.view
                                  ? 'font-medium text-primary'
                                  : 'text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {t(v.labelKey)}
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Collapse handle */}
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 border-t px-4 py-3 text-xs text-muted-foreground transition-colors hover:text-foreground"
        aria-label="Toggle sidebar"
      >
        {open ? <PanelLeftClose className={cn('h-4 w-4', isRtl && 'flip-rtl')} /> : <PanelLeftOpen className={cn('h-4 w-4', isRtl && 'flip-rtl')} />}
        {open ? <span>{t('common.close')}</span> : null}
      </button>
    </aside>
  );
}

/* ─────────── Topbar ─────────── */

function Topbar({ route, navigate }: { route: ReturnType<typeof useHashRoute>[0]; navigate: (s: string, v?: string, id?: string) => void }) {
  const t = useT();
  const user = useSession((s) => s.user)!;
  const clearSession = useSession((s) => s.clearSession);
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const lang = useUi((s) => s.lang);
  const setLang = useUi((s) => s.setLang);
  const toggleSidebar = useUi((s) => s.toggleSidebar);

  return (
    <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur-md">
      <div className="flex items-center gap-3 px-4 py-2.5 md:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={toggleSidebar} aria-label="Menu">
          <PanelLeftOpen className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">{t('nav.dashboard') !== '' ? currentTitle(route, t) : ''}</h2>
        </div>
        {user.organization?.isDemo ? (
          <Badge variant="outline" className="hidden border-amber-500/30 bg-amber-500/10 text-amber-500 sm:inline-flex">
            {t('app.demoData')}
          </Badge>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
          aria-label="Language"
          title={lang === 'ar' ? 'English' : 'العربية'}
        >
          <Globe className="h-4 w-4" />
          <span className="sr-only">Language: {lang}</span>
        </Button>
        <span className="hidden text-xs font-semibold text-muted-foreground sm:inline">{lang === 'ar' ? 'AR' : 'EN'}</span>
        <Button variant="ghost" size="icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Theme">
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-full py-1 ps-1 pe-2 transition-colors hover:bg-secondary" aria-label="Account">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                {(user.nameAr || user.name || 'U').trim().charAt(0)}
              </span>
              <span className="hidden text-xs font-medium md:inline">{user.nameAr || user.name}</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <p className="text-sm font-semibold">{user.nameAr || user.name}</p>
              <p className="text-xs font-normal text-muted-foreground">{user.email}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{t(`role.${user.role}` as Parameters<ReturnType<typeof useT>>[0])}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate('settings', 'main')}>
              <UserCircle2 className="me-2 h-4 w-4" /> {t('view.settings.profile')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate('settings', 'security')}>
              <ShieldCheck className="me-2 h-4 w-4" /> {t('view.settings.security')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => { clearSession(); }}>
              <LogOut className="me-2 h-4 w-4" /> {t('auth.logout')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

function currentTitle(route: ReturnType<typeof useHashRoute>[0], t: ReturnType<typeof useT>): string {
  for (const group of NAV) {
    for (const item of group.items) {
      if (item.section !== route.section) continue;
      const v = item.views?.find((x) => x.view === route.view);
      if (v) return t(v.labelKey);
      return t(item.labelKey);
    }
  }
  return route.section;
}
