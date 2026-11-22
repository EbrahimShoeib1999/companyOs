# PRODUCT SPEC — AI-Native Company OS (v1 scope)

## Mission
Internal operating system for a digital services company (websites, e-commerce,
dashboards, restaurant POS, ERP/CRM/inventory, automation) selling into Egypt
and the Gulf. Arabic-first executive workspace that runs the full lifecycle:
**Find → Qualify → Contact → Meet → Propose → Win → Contract → Deliver →
Invoice → Collect → Measure → Retain → Grow recurring revenue.**

## Personas & Roles
Founder/CEO (primary), Admin, Sales Manager, Sales Rep, Marketing Manager,
Project Manager, Developer, Finance Manager, Support, AI Agent.
RBAC enforced server-side; AI agents never inherit owner permissions.

## Modules (navigation spec A–M)
| Key | Module | Route hash | v1 scope |
|-----|--------|-----------|----------|
| A | Executive Command Center | #/dashboard | Real KPIs, charts, approvals, activity, quick actions |
| B | CEO Workspace | #/ceo, #/ceo/strategy, #/ceo/goals, #/ceo/decisions, #/ceo/reports | Strategy, goals, decision log, AI weekly brief (WF-08) |
| C | CRM & Sales | #/crm/* | Leads (+detail, CSV import, AI qualify), companies, contacts, kanban pipeline, deals, activities |
| D | Growth & Lead Gen | #/growth/* | Sources, discovery (AI research), qualification queue, campaigns, approvals, suppression |
| E | Marketing Studio | #/marketing/* | Calendar, campaigns, content items, analytics-lite |
| F | Clients | #/clients/* | List, detail (linked deals/projects/invoices/tickets), health, renewals |
| G | Projects | #/projects/* | List, board (kanban), detail, milestones, tasks |
| H | AI Team | #/ai-team/* | 12 agents, agent detail, runs, approvals, knowledge, settings |
| I | Automations | #/automations/* | WF-01..08, runs, errors, integrations |
| J | Finance | #/finance/* | Overview, accounts, invoices (+create, record payment), payments, expenses, receivables, cash-flow |
| K | Knowledge | #/knowledge/* | Documents, SOPs, prompts, search |
| L | Support | #/support/* | Tickets, ticket detail with messages |
| M | Team & Settings | #/team/*, #/settings/* | Members, departments, workload-lite, profile, security, localization, integrations, audit logs |

## Business Rules (non-negotiable)
1. Dashboard metrics derive from DB aggregates only. Revenue received ≠ invoiced ≠ pipeline. Recurring vs one-time separated.
2. Invoice becomes PAID only when recorded payments fully allocate it (transaction).
3. Outbound sending blocked until: approval exists + integration CONNECTED + consent checked against suppression list.
4. AI outputs always label claims: verified / sourced / inference. Agent high-impact actions require human approval.
5. Demo data explicitly labeled (`isDemo` on org → chip in UI + docs).
6. Every create/update/delete persists via API; no fake success toasts.

## v1 Acceptance (this session)
- Login as CEO (seeded, labeled) → dashboard shows real aggregates.
- Create/import leads (CSV with dedupe) → run AI qualification (real provider call; explicit failure if provider missing) → evidence + score stored.
- Move deal through pipeline to WON → client + project created → invoice issued → payment recorded & allocated → dashboard + receivables reflect it.
- WF-01 CSV import and WF-05 deal-won execute as recorded WorkflowRuns; WF-04 blocked without approvals (proven).
- Approve/reject in approvals queue; audit log captures it.
- RTL Arabic default; language toggle flips direction; light/dark theme toggle.
