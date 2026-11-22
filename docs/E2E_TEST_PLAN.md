# E2E TEST PLAN — Company OS

Last updated: 2026-10-28  
Authors: Antigravity Autonomous Engineering Team

---

## 1. Test Architecture & Harness Strategy

Verification of Company OS utilizes two complementary test harnesses executing against the actual runtime stack:

1. **Backend Integration Suite (`tests/e2e-api-suite.ts`)**:
   - Direct execution via `npx tsx tests/e2e-api-suite.ts`.
   - Tests REST API endpoints on `http://127.0.0.1:4000/api/v1`.
   - Exercises real PostgreSQL database operations on `companyos_test` / `companyos`.
   - Enforces business invariants, relational cascading, transaction rollbacks, and minor-unit mathematics.

2. **Playwright Browser Automation Suite (`tests/e2e-browser-suite.ts`)**:
   - Direct execution via `npx tsx tests/e2e-browser-suite.ts`.
   - Leverages native Microsoft Edge browser (`msedge.exe`) in headless mode without external driver downloads.
   - Tests the real Next.js SPA on `http://localhost:3000` through the `/api/v1` reverse proxy.
   - Validates UI components, forms, modals, tables, search inputs, responsive viewports, and visual artifacts.

---

## 2. Browser Verification Matrix

### Phase 1: Authentication, Localization & Themes
- Initial load and brand verification (`Company OS`).
- Language toggle: verifies document direction switches from Arabic RTL (`dir="rtl"`) to English LTR (`dir="ltr"`).
- Theme toggle: verifies dark mode and light mode switching.
- Invalid credentials: tests invalid email/password and asserts user-facing error banner.
- Demo account login: fills demo CEO credentials (`ceo@ofuq.dev` / `Demo#2026`), submits form, and asserts entry to shell layout.

### Phase 2: Complete Route-by-Route Navigation
Navigates through all 27 application modules and sub-views via hash routing:
- `#/dashboard` (Executive KPI Dashboard)
- `#/ceo/main`, `#/ceo/goals`, `#/ceo/decisions`, `#/ceo/reports` (CEO Workspace)
- `#/crm/leads`, `#/crm/pipeline`, `#/crm/companies`, `#/crm/contacts`, `#/crm/activities` (CRM & Sales)
- `#/growth/main` (Customer Growth & Discovery)
- `#/marketing/calendar` (Marketing & Content Calendar)
- `#/clients/main` (Client Directory & Retention)
- `#/finance/main`, `#/finance/invoices`, `#/finance/payments`, `#/finance/expenses` (Financial Operations)
- `#/projects/main`, `#/projects/board` (Delivery Projects & Kanban Task Board)
- `#/ai-team/agents`, `#/ai-team/runs` (AI Workforce Management)
- `#/automations/workflows`, `#/automations/integrations` (Workflows & Third-Party Channels)
- `#/support/main` (Support Helpdesk)
- `#/knowledge/main` (Knowledge Base & SOPs)
- `#/team/main` (Team Workload & Directory)
- `#/settings/audit` (System Security & Audit Trail)

### Phase 3: CRM Full CRUD & Business Logic
- Opens "New Lead" dialog modal.
- Submits new lead record and asserts database persistence.
- Verifies lead is displayed in list and discoverable via debounced search.
- Opens `LeadDetailSheet` slide-out drawer.
- Advances lead status through pipeline stages (`NEW` → `RESEARCHING` → `QUALIFIED`).

### Phase 4: AI Workforce & Honest Execution
- Verifies registry of all 13 AI agents with assigned models and tool permissions.
- Inspects agent details and execution history.
- Triggers manual run and verifies that unconfigured provider state honestly surfaces as `PROVIDER_UNAVAILABLE` rather than faking success.

### Phase 5: Automations & External Integrations
- Inspects predefined workflows WF-01 to WF-08 and asserts toggle controls.
- Tests idempotent trigger mechanism.
- Verifies external integration channels (WhatsApp, Resend, Tap Payments) and asserts security blocked banner.

### Phase 6: Finance & Invoicing Integrity
- Inspects invoices table and asserts monetary values formatted from integer minor units.
- Verifies payment allocation history and zero floating-point calculations.

### Phase 7: Responsive Mobile Viewport
- Resizes viewport to mobile dimensions (`375x812`).
- Asserts layout renders cleanly without breaking components or causing horizontal scroll overflow.
