'use client';

import * as React from 'react';
import type { RouteState } from '@/lib/hash-router';

export interface ViewProps {
  route: RouteState;
  navigate: (section: string, view?: string, id?: string) => void;
}

import Dashboard from '../modules/dashboard';
import Crm from '../modules/crm';
import Growth from '../modules/growth';
import Ceo from '../modules/ceo';
import Marketing from '../modules/marketing';
import Clients from '../modules/clients';
import Projects from '../modules/projects';
import AiTeam from '../modules/ai-team';
import Automations from '../modules/automations';
import Finance from '../modules/finance';
import Knowledge from '../modules/knowledge';
import Support from '../modules/support';
import Team from '../modules/team';
import Settings from '../modules/settings';

const REGISTRY: Record<string, React.ComponentType<ViewProps>> = {
  dashboard: Dashboard,
  crm: Crm,
  growth: Growth,
  ceo: Ceo,
  marketing: Marketing,
  clients: Clients,
  projects: Projects,
  'ai-team': AiTeam,
  automations: Automations,
  finance: Finance,
  knowledge: Knowledge,
  support: Support,
  team: Team,
  settings: Settings,
};

export function getModule(section: string): React.ComponentType<ViewProps> | null {
  return REGISTRY[section] ?? null;
}
