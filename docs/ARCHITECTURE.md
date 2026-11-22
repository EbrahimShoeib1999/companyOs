# ARCHITECTURE — AI-Native Company OS

## 1. System Overview

```
┌────────────────────────────────────────────────────────────────────┐
│                        Browser (SPA at /)                          │
│   Next.js 16 + React 19 + TS strict · Tailwind 4 · shadcn/ui      │
│   Arabic RTL (default) / English LTR · dark/light · TanStack Q    │
└──────────────────────────────┬─────────────────────────────────────┘
                               │  fetch('/api/v1/...?XTransformPort=4000')
                     ┌─────────▼──────────┐
                     │  Caddy Gateway :81 │  (sandbox single-port rule)
                     └─────────┬──────────┘
                               │ reverse_proxy localhost:4000
┌──────────────────────────────▼─────────────────────────────────────┐
│              NestJS 10 API  (mini-service, port 4000)              │
│  REST /api/v1 · Swagger /api/v1/docs · JWT auth · RBAC guards     │
│  Modules: Auth, Users, Crm, Finance, Dashboard, AiTeam,           │
│           Approvals, Workflows, Support, Knowledge, Marketing,    │
│           Team, Audit, Health                                     │
│  Provider-agnostic AI layer (adapter: z-ai-web-dev-sdk)           │
└──────────────────────────────┬─────────────────────────────────────┘
                               │ Prisma 6 (postgresql provider)
                     ┌─────────▼──────────┐
                     │ PostgreSQL 17.2    │  127.0.0.1:5433
                     │ db: companyos      │  userspace binaries
                     └────────────────────┘
```

## 2. Sandbox Constraints & Documented Deviations

The master spec targets a standard VPS deployment. This sandbox imposes
constraints; every deviation is listed honestly (ref: engineering rule 11).

| # | Spec requirement | Sandbox reality | Decision |
|---|------------------|-----------------|----------|
| 1 | Next.js multi-route App Router | Preview exposes **only `/`** | SPA shell at `/` with client-side hash routing (`#/crm/leads`). All "pages" are views inside the shell. No business logic in Next.js server components — they only render the shell. |
| 2 | Separate NestJS backend | Only one external port | NestJS runs as a **mini-service on port 4000**, reached through the Caddy gateway via `XTransformPort=4000`. Real NestJS (verified: DI, decorators, guards). |
| 3 | PostgreSQL primary DB | No system postgres, no sudo | **Real PostgreSQL 17.2** running in userspace (portable binaries, port 5433, data dir `db/pgdata`). Started by `scripts/start-infra.sh`. |
| 4 | Redis + BullMQ | Not available | Internal **DB-backed job runner** (WorkflowRun/AgentRun tables + in-process scheduler inside NestJS). Interface kept compatible so Redis can be added later. |
| 5 | Email/WhatsApp/payments/n8n | No credentials | Integrations modeled with **disabled status + setup instructions**. Outbound sending is **blocked by default** (WF-04 enforces approval + configured-channel checks). |
| 6 | AI providers | No external API keys | Provider-agnostic `AiProvider` port. First adapter = `z-ai-web-dev-sdk` (server-side). If unreachable → run fails with explicit `NO_PROVIDER` error; never faked. |
| 7 | Docker Compose | No docker daemon | Native process supervision via `scripts/start-infra.sh`; production compose files still provided for real deployment. |

## 3. Backend (NestJS) Structure — `services/companyos-api`

```
src/
  main.ts                 # bootstrap, CORS, global prefix /api/v1, swagger, validation pipe
  app.module.ts
  prisma.service.ts       # PrismaClient onShutdown hook, org-scoped helpers
  common/
    guards/jwt-auth.guard.ts, roles.guard.ts
    decorators/current-user.ts, roles.ts
    filters/http-exception.filter.ts   # standardized error envelope
    interceptors/audit.interceptor.ts  # sensitive-action audit trail
    dto/pagination.dto.ts
  modules/
    auth/       # login, me, logout, login-history; bcryptjs + jsonwebtoken
    users/      # members, departments, roles, permissions catalog
    crm/        # companies, contacts, leads(+csv import+dedupe), deals, activities
    finance/    # invoices(+items), payments(+allocations), expenses, receivables, cashflow
    dashboard/  # real aggregate KPIs (no hardcoded numbers)
    ai-team/    # agents, runs (provider-agnostic execution engine)
    approvals/  # queue + approve/reject with audit
    workflows/  # WF-01..08 definitions, runs, trigger endpoints, idempotency
    marketing/  # campaigns, content items
    support/    # tickets + messages
    knowledge/  # documents + versions-lite
    audit/      # audit log query API
    health/     # /healthz + /readyz (db ping)
```

Conventions:
- All monetary values = **integer minor units** (cents/fils) + ISO currency code. No floats.
- Every mutating endpoint validates via class-validator DTOs; every read is org-scoped by `organizationId` from the JWT — never from the client body.
- Standard response envelope: `{ ok, data }` / `{ ok: false, error: { code, message, details } }`.
- Swagger at `/api/v1/docs?XTransformPort=4000`.

## 4. Frontend Structure — `src/`

```
src/
  app/page.tsx            # single route: mounts <CompanyOS/> shell
  app/layout.tsx          # html lang/dir set client-side by LocaleProvider
  app/globals.css         # design tokens (dark default #0B0F12, light theme)
  components/os/          # shell: sidebar, topbar, view router, guards
  components/modules/     # dashboard/ crm/ growth/ finance/ ai-team/ automations/
                          # clients/ projects/ marketing/ knowledge/ support/ team/ settings/
  lib/api-client.ts       # fetch wrapper: baseURL '/api/v1', XTransformPort, JWT header
  lib/i18n.tsx            # ar/en dictionaries, dir switching, number/date/currency fmt
  lib/money.ts            # cents formatting, FX display
  stores/                 # zustand: session store, ui store
```

Routing = `useHashRoute()` → `{ section, view, id }`. Sidebar items map 1:1 to
master navigation spec (A…M). Views are lazy-loaded via `React.lazy` + Suspense.

## 5. Security Model

- Passwords: bcryptjs (10 rounds). JWT HS256, 12h expiry, secret from env.
- Auth guard on every controller except `/auth/login` + health. `@Roles()` + permission checks enforced server-side.
- Audit records for: login, lead import, deal stage change, invoice/payment ops, agent runs, approvals, workflow triggers.
- Webhook/inbound endpoints: rate-limited + signature-checked when configured; idempotency via unique `WebhookEvent.eventId`.
- No secrets in `NEXT_PUBLIC_*`; the browser only ever holds the JWT.

## 6. AI Provider Port

```ts
interface AiProvider {
  name: string;
  complete(req: { system: string; user: string; jsonSchema?: object }):
    Promise<{ text: string; usage?: { promptTokens?: number; completionTokens?: number } }>;
}
```
Adapters: `ZaiSdkProvider` (active), `NoopProvider` (explicit "not configured" failure).
Agents reference a provider by key; runs record latency, usage (when available), errors, and structured output. Output claims are labeled `verified | sourced | inference` in agent output schemas.
