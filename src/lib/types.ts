// Shared API types (mirror of Prisma models, client-safe)

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  nameAr?: string | null;
  role: string;
  locale: string;
  organization: {
    id: string;
    name: string;
    nameAr?: string | null;
    isDemo: boolean;
    currencyBase: string;
  };
  department?: { id: string; name: string; nameAr?: string | null } | null;
}

export interface Lead {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  status: string;
  score?: number | null;
  evidence?: Array<{ claim: string; label: 'verified' | 'sourced' | 'inference'; source?: string }> | null;
  aiSummary?: string | null;
  country?: string | null;
  industry?: string | null;
  interest?: string | null;
  notes?: string | null;
  companyId?: string | null;
  company?: { id: string; name: string } | null;
  assignee?: { id: string; name: string; nameAr?: string | null } | null;
  source?: { key: string; name: string } | null;
  campaignId?: string | null;
  lastContactedAt?: string | null;
  isDemo?: boolean;
  updatedAt?: string;
  createdAt?: string;
}

export interface Company {
  id: string;
  name: string;
  nameAr?: string | null;
  industry?: string | null;
  country?: string | null;
  city?: string | null;
  size?: string | null;
  website?: string | null;
  phone?: string | null;
  client?: { id: string; status: string } | null;
  _count?: { contacts: number; leads: number; deals: number };
  isDemo?: boolean;
}

export interface Contact {
  id: string;
  name: string;
  title?: string | null;
  email?: string | null;
  phone?: string | null;
  marketingOptIn?: boolean;
  company?: { id: string; name: string } | null;
  isDemo?: boolean;
}

export interface Deal {
  id: string;
  title: string;
  stage: string;
  valueMinor: number;
  currency: string;
  probability: number;
  expectedCloseAt?: string | null;
  nextAction?: string | null;
  lostReason?: string | null;
  company?: { id: string; name: string } | null;
  owner?: { id: string; name: string; nameAr?: string | null } | null;
  lead?: { id: string; name: string } | null;
  isRecurring?: boolean;
  updatedAt?: string;
}

export interface Activity {
  id: string;
  type: string;
  subject: string;
  body?: string | null;
  createdAt: string;
  actor?: { id: string; name: string } | null;
  lead?: { id: string; name: string } | null;
  deal?: { id: string; title: string } | null;
}

export interface Invoice {
  id: string;
  number: string;
  status: string;
  issueAt: string;
  dueAt?: string | null;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  paidMinor: number;
  currency: string;
  isRecurring?: boolean;
  notes?: string | null;
  client?: { id: string; company?: { name: string; nameAr?: string | null } | null } | null;
  items?: InvoiceItem[];
  allocations?: Array<{ id: string; amountMinor: number; invoiceId: string }>;
  deal?: { id: string; title: string } | null;
}

export interface InvoiceItem {
  id: string;
  description: string;
  qty: number;
  unitMinor: number;
  totalMinor: number;
}

export interface Payment {
  id: string;
  number: string;
  amountMinor: number;
  currency: string;
  method: string;
  receivedAt: string;
  reference?: string | null;
  allocations?: Array<{ id: string; invoiceId: string; amountMinor: number }>;
}

export interface Expense {
  id: string;
  category: string;
  vendor?: string | null;
  description?: string | null;
  amountMinor: number;
  currency: string;
  status: string;
  spentAt: string;
  project?: { id: string; name: string } | null;
}

export interface Agent {
  id: string;
  key: string;
  name: string;
  nameAr?: string | null;
  purpose?: string | null;
  providerKey: string;
  model: string;
  systemPrompt?: string | null;
  toolPermissions: string[];
  requireApproval: boolean;
  enabled: boolean;
  runs?: AgentRun[];
  _count?: { runs: number };
  lastRun?: AgentRun | null;
}

export interface AgentRun {
  id: string;
  agentId: string;
  agent?: { id: string; name: string; nameAr?: string | null; key: string };
  status: string;
  error?: string | null;
  latencyMs?: number | null;
  input?: unknown;
  output?: unknown;
  usage?: unknown;
  startedAt: string;
  finishedAt?: string | null;
}

export interface Approval {
  id: string;
  type: string;
  title: string;
  status: string;
  payload?: unknown;
  requestedBy?: string | null;
  decisionNote?: string | null;
  decidedAt?: string | null;
  createdAt: string;
}

export interface Workflow {
  id: string;
  key: string;
  name: string;
  nameAr?: string | null;
  description?: string | null;
  enabled: boolean;
  lastRun?: WorkflowRun | null;
  _count?: { runs: number };
}

export interface WorkflowRun {
  id: string;
  workflow?: { id: string; key: string; name: string; nameAr?: string | null };
  workflowId?: string;
  trigger: string;
  status: string;
  error?: string | null;
  steps?: Array<{ step: string; status: string; detail?: string; at: string }> | null;
  input?: unknown;
  startedAt: string;
  finishedAt?: string | null;
}

export interface IntegrationCatalog {
  label: string;
  labelAr: string;
  category: string;
  requiredEnv: string[];
  officialSetupUrl: string;
  setupSteps: string[];
  testMode: 'live' | 'smtp' | 'config' | 'none';
  testSupported: boolean;
  allowsExternalSend: boolean;
  oauth: boolean;
  costNote?: string | null;
}

export interface IntegrationCredentialStatus {
  present: string[];
  missing: string[];
  allPresent: boolean;
}

export interface Integration {
  id: string;
  key: string;
  name: string;
  status: string;
  configHint?: string | null;
  lastCheckedAt?: string | null;
  config?: Record<string, string> | null;
  lastTestStatus?: string | null;
  lastTestDetail?: string | null;
  catalog?: IntegrationCatalog | null;
  credentialStatus?: IntegrationCredentialStatus | null;
  verifiedAt?: string | null;
}

export interface IntegrationTestResult {
  key: string;
  status: string;
  testStatus: string;
  detail: string;
  testedAt: string;
  latencyMs?: number;
  model?: string;
  missingEnv?: string[];
  officialSetupUrl?: string | null;
  setupSteps?: string[];
}

export interface Project {
  id: string;
  name: string;
  status: string;
  budgetMinor: number;
  currency: string;
  progress: number;
  dueAt?: string | null;
  startsAt?: string | null;
  blocker?: string | null;
  client?: { id: string; company?: { name: string; nameAr?: string | null } | null } | null;
  deal?: { id: string; title: string } | null;
  tasks?: Task[];
  milestones?: Milestone[];
}

export interface Task {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueAt?: string | null;
  blockedReason?: string | null;
  assignee?: { id: string; name: string; nameAr?: string | null } | null;
  project?: { id: string; name: string } | null;
}

export interface Milestone {
  id: string;
  title: string;
  status: string;
  dueAt?: string | null;
}

export interface ClientRecord {
  id: string;
  status: string;
  healthScore: number;
  mrrMinor: number;
  currency: string;
  renewalAt?: string | null;
  onboardingSteps?: Array<{ key: string; label: string; labelAr?: string; done: boolean }> | null;
  company: { id: string; name: string; nameAr?: string | null; industry?: string | null; country?: string | null };
  _count?: { projects: number; invoices: number; tickets: number };
}

export interface Ticket {
  id: string;
  number: string;
  subject: string;
  status: string;
  priority: string;
  slaDueAt?: string | null;
  createdAt: string;
  client?: { id: string; company?: { name: string } | null } | null;
  messages?: TicketMessage[];
}

export interface TicketMessage {
  id: string;
  authorType: string;
  authorName?: string | null;
  body: string;
  internal: boolean;
  createdAt: string;
}

export interface KnowledgeDoc {
  id: string;
  title: string;
  category: string;
  body?: string | null;
  accessLevel: string;
  version: number;
  updatedAt?: string;
}

export interface ContentItem {
  id: string;
  title: string;
  channel: string;
  body?: string | null;
  bodyAr?: string | null;
  status: string;
  publishAt?: string | null;
  campaign?: { id: string; name: string } | null;
}

export interface Campaign {
  id: string;
  name: string;
  channel?: string | null;
  budgetMinor?: number | null;
  currency: string;
  status: string;
  startsAt?: string | null;
  endsAt?: string | null;
  _count?: { leads: number; contentItems: number };
}

export interface Goal {
  id: string;
  title: string;
  metric: string;
  targetMinor?: number | null;
  targetCount?: number | null;
  currency?: string | null;
  period: string;
}

export interface Decision {
  id: string;
  title: string;
  context?: string | null;
  rationale?: string | null;
  followUp?: string | null;
  decidedAt: string;
  decider?: { name: string } | null;
}

export interface DashboardSummary {
  currency: string;
  fxPolicy: string;
  fxRates: Record<string, number>;
  revenueReceived: number;
  revenueReceivedByCurrency: Record<string, number>;
  invoiced: number;
  outstanding: number;
  overdue: number;
  expensesAllTime: number;
  expensesThisMonth: number;
  pipeline: number;
  pipelineWeighted: number;
  recurringMrr: number;
  cashBalanceEstimate: number;
  leadsTotal: number;
  qualifiedLeads: number;
  leadsByStatus: Array<{ status: string; count: number }>;
  dealsByStage: Array<{ stage: string; count: number; valueMinor: number }>;
  conversionRate: number;
  qualificationRate: number;
  activeClients: number;
  activeProjects: number;
  overdueTasks: number;
  upcomingInvoices: Array<{ id: string; number: string; dueAt: string; totalMinor: number; paidMinor: number; currency: string; clientName: string }>;
  recentActivity: Array<Activity & { leadName?: string | null; dealTitle?: string | null }>;
  approvalsPending: number;
  agentRunsLast7d: number;
  agentRunsFailedLast7d: number;
  cashflow: Array<{ label: string; receivedMinor: number; invoicedMinor: number; expensesMinor: number }>;
}
