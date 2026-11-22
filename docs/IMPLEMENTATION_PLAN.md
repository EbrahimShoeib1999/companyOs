# IMPLEMENTATION PLAN — Phased Delivery

Phases follow the master spec. Status tracked in `IMPLEMENTATION_STATUS.md`.

## Phase 0 — Audit & Architecture (this session, DONE)
- [x] Repo audit: Next.js 16 scaffold, shadcn/ui set, Prisma preinstalled, git clean baseline.
- [x] Capability probes: Node 24, Bun 1.3, NestJS DI verified on Bun, userspace PostgreSQL 17.2 verified.
- [x] Docs: PRODUCT_SPEC, ARCHITECTURE, DATABASE_DESIGN, IMPLEMENTATION_PLAN.

## Phase 1 — Foundation
- [ ] Prisma schema (postgres provider) + `db push` + client generate.
- [ ] NestJS mini-service on :4000 — bootstrap, /api/v1, swagger, validation, error envelope, JWT auth, RBAC guards, audit interceptor, health.
- [ ] start-infra script: postgres (if down) + API service; run + smoke test with curl.
- [ ] Frontend shell at `/`: design tokens (dark #0B0F12 default + light), glass surfaces, Arabic RTL default, EN toggle, sidebar+topbar, login screen, hash router, TanStack Query + api client.
- [ ] Seed: org(isDemo) + 10 users(all roles) + departments + 12 agents + 8 workflows + integrations(DISCONNECTED) + CRM/finance demo records.

## Phase 2 — Core CRM (backend + UI)
- [ ] Companies/contacts/leads CRUD + filters + pagination (server-side).
- [ ] CSV import with normalize/dedupe/upsert report (WF-01).
- [ ] Deals kanban + stage transitions + activities timeline.
- [ ] AI qualification run on lead (WF-02) with evidence labels.
- [ ] Tests: seed → login → import → qualify → deal flow via curl script.

## Phase 3 — Sales → Delivery → Finance
- [ ] Deal WON transaction: client+project creation, WF-05 run, audit.
- [ ] Invoices + items, payments + allocations (partial), expenses, receivables.
- [ ] Cash-flow series + dashboard aggregates (received vs invoiced vs outstanding vs expenses).
- [ ] Proposals + contracts lite on deals.

## Phase 4 — AI Workforce & Automation
- [ ] Provider port + z-ai-web-dev-sdk adapter; agent execution engine; runs w/ usage+latency; approval gates.
- [ ] WF-04 follow-up drafts (blocked send path proven), WF-06 deadline scan, WF-07 invoice reminders, WF-08 weekly brief.
- [ ] Approvals queue UI + decisions.

## Phase 5 — Remaining Modules
- [ ] Clients, Projects board, Marketing, Support, Knowledge, Team/Settings, Audit logs UI.

## Phase 6 — Validation & Release Prep
- [ ] E2E scenarios A–D executed and evidenced; lint; RTL checks; mobile checks.
- [ ] IMPLEMENTATION_STATUS report (honest: passed/failed/blocked/not-tested).
- [ ] production Dockerfile + compose (reference for real deployment).

## Test Strategy (sandbox-adapted)
- API smoke: `scripts/smoke-test.sh` (curl, real DB, idempotency & authz negative tests).
- Browser E2E: agent-browser walkthroughs of login, CRM, deal→cash, approvals.
- Unit-level checks are embedded in smoke assertions (money math, dedupe, RBAC 403s).
