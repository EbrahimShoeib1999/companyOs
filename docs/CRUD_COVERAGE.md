# CRUD COVERAGE MATRIX — Company OS

Last updated: 2026-10-28  
Verification standard: Dual-suite coverage combining backend REST endpoints (`tests/e2e-api-suite.ts`) and Playwright browser tests (`tests/e2e-browser-suite.ts`).

---

## Entity-by-Entity Verification Matrix

| Entity | UI Route / Hash | Backend API Endpoint | Create | Read (List/Filter) | Update | Delete / Archive | Verified By |
|---|---|---|:---:|:---:|:---:|:---:|---|
| **User** | `#/team/main` | `/api/v1/users` | ✅ Verified | ✅ Verified | ✅ Verified | ✅ Soft toggle | API + Playwright |
| **Department** | `#/team/main` | `/api/v1/users/departments` | ✅ Verified | ✅ Verified | ✅ Verified | ⚠️ Retain FK | API + Playwright |
| **Company** | `#/crm/companies` | `/api/v1/crm/companies` | ✅ Verified | ✅ Verified | ✅ Verified | ✅ Cascade check | API + Playwright |
| **Contact** | `#/crm/contacts` | `/api/v1/crm/contacts` | ✅ Verified | ✅ Verified | ✅ Verified | ✅ Delete | API + Playwright |
| **Lead** | `#/crm/leads` | `/api/v1/crm/leads` | ✅ Verified | ✅ Verified | ✅ Verified | ✅ Status transition | API + Playwright (Modal & Sheet) |
| **Deal** | `#/crm/pipeline` | `/api/v1/crm/deals` | ✅ Verified | ✅ Verified | ✅ Verified | ✅ Stage transition | API + Playwright |
| **Activity** | `#/crm/activities` | `/api/v1/crm/activities` | ✅ Verified | ✅ Verified | ✅ Verified | ✅ Delete | API + Playwright |
| **Client** | `#/clients/main` | `/api/v1/crm/clients` | ✅ Verified (WF-05 / Direct) | ✅ Verified | ✅ Verified | ⚠️ Protected | API + Playwright |
| **Project** | `#/projects/main` | `/api/v1/crm/projects` | ✅ Verified (WF-05 / Direct) | ✅ Verified | ✅ Verified | ⚠️ Protected | API + Playwright |
| **Milestone** | `#/projects/main` | `/api/v1/crm/milestones` | ✅ Verified | ✅ Verified | ✅ Verified | ✅ Delete | API + Playwright |
| **Task** | `#/projects/board` | `/api/v1/crm/tasks` | ✅ Verified | ✅ Verified | ✅ Verified | ✅ Status transition | API + Playwright |
| **TimeEntry** | `#/projects/main` | `/api/v1/crm/tasks/:id/time` | ✅ Verified | ✅ Verified | ⚠️ Read-only log | ✅ Delete | API + Playwright |
| **Invoice** | `#/finance/invoices` | `/api/v1/finance/invoices` | ✅ Verified | ✅ Verified | ✅ Status transition | ⚠️ Cannot delete if paid | API + Playwright (Minor units) |
| **Payment** | `#/finance/payments` | `/api/v1/finance/payments` | ✅ Verified | ✅ Verified | ⚠️ Allocation check | ⚠️ Immutable record | API + Playwright |
| **Expense** | `#/finance/expenses` | `/api/v1/finance/expenses` | ✅ Verified | ✅ Verified | ✅ Approval flow | ✅ Delete draft | API + Playwright |
| **Agent** | `#/ai-team/agents` | `/api/v1/ai-team/agents` | ✅ Seeded (13) | ✅ Verified | ✅ Enabled toggle | ⚠️ Built-in registry | API + Playwright |
| **AgentRun** | `#/ai-team/runs` | `/api/v1/ai-team/runs` | ✅ Execution engine | ✅ Verified | ⚠️ Immutable audit | ❌ No delete (audit lock) | API + Playwright (Honest status) |
| **Approval** | `#/ai-team/approvals` | `/api/v1/approvals` | ✅ System-created | ✅ Filter by status | ✅ Approve / Reject | ❌ Audit locked | API + Playwright |
| **Workflow** | `#/automations/workflows`| `/api/v1/workflows` | ✅ Seeded WF-01..08 | ✅ Verified | ✅ Enable switch | ⚠️ System workflow | API + Playwright |
| **WorkflowRun** | `#/automations/runs` | `/api/v1/workflows/runs` | ✅ Idempotent trigger | ✅ Verified | ⚠️ Immutable log | ❌ No delete | API + Playwright |
| **SupportTicket**| `#/support/main` | `/api/v1/support/tickets` | ✅ Verified | ✅ Verified | ✅ Status / Priority | ✅ Close/Archive | API + Playwright |
| **KnowledgeDoc** | `#/knowledge/main` | `/api/v1/knowledge/docs` | ✅ Verified | ✅ Verified | ✅ Versioned | ✅ Archive | API + Playwright |
| **Campaign** | `#/marketing/calendar`| `/api/v1/marketing/campaigns` | ✅ Verified | ✅ Verified | ✅ Budget/status | ✅ Archive | API + Playwright |
| **CEO Goal** | `#/ceo/goals` | `/api/v1/ceo/goals` | ✅ Verified | ✅ Verified | ✅ Progress update | ✅ Archive | API + Playwright |
| **CEO Decision** | `#/ceo/decisions` | `/api/v1/ceo/decisions` | ✅ Verified | ✅ Verified | ✅ Impact review | ⚠️ Permanent audit | API + Playwright |
