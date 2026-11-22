# IMPLEMENTATION STATUS — Company OS (this session)

Last updated: 2026-10-28. Honest report per master spec rule: distinguish
**Passed / Failed / Blocked / Not yet tested**.

## What is running right now
| Layer | State | Evidence |
|---|---|---|
| PostgreSQL 17.2 | ✅ Running (userspace binaries, 127.0.0.1:5433, db `companyos`) | `pg_ctl status` + API `/health/db` = connected |
| NestJS 10 API (`:4000`) | ✅ Running, **100+ routes** mapped across 14 modules | `.zscripts/api.log` route map; curl smoke suite |
| Next.js 16 SPA (`/`) | ✅ Compiles, renders, **browser-verified** | agent-browser walkthrough (login → dashboard → CRM → AI → automations → finance → settings), RTL/LTR toggle, mobile viewport |

## Verified end-to-end (real records, real money math)
- **Auth/RBAC**: login (bcrypt + JWT + Session history), guard rejects missing/invalid tokens (401), roles guard present. ✅
- **WF-01 CSV import**: 3-row import → created/updated/duplicates report; re-import → duplicates counted, 0 created; idempotency replay returns `duplicateOf`. ✅
- **WF-03 inbound webhook**: validation, rate-limit, dedupe by email, WebhookEvent idempotency. ✅ (endpoint verified; UI entry is the public form contract)
- **Deal lifecycle**: create → QUALIFIED → PROPOSAL → NEGOTIATION → WON via authorized transitions only; WON performs one transaction (client upsert + project create + WF-05 run + notifications + audit); replay returns `duplicateOf`; WON without company → 400 `NO_COMPANY_ON_DEAL`; invalid jumps rejected. ✅
- **Finance**: invoice numbering (INV-2026-0004), payment with allocations; over-allocation → 400 `ALLOCATION_EXCEEDS_PAYMENT`; partial → `PARTIALLY_PAID`; full → `PAID`; receivables buckets; cashflow series. ✅
- **Dashboard aggregates**: every number derived from DB (received 225,000 EGP; invoiced 4.32M EGP-eq incl. AED invoice @ documented FX; pipeline 22M EGP-eq — cross-checked manually). FX is **static placeholder** and labeled in API (`fxPolicy: PLACEHOLDER_STATIC`) and UI. ✅
- **AI workforce**: real provider runs via z-ai-web-dev-sdk — output stored, latency + token usage recorded, cost honestly `null` (provider doesn't report pricing); `sales-outreach` (requireApproval) → run status `AWAITING_APPROVAL` + PENDING Approval created. ✅
- **Workflows UI**: WF-01..08 cards, enable toggles, idempotent "Run now" with step logs; runs/errors views. ✅
- **Approvals**: queue + decide (approve/reject) with side effects (expense status flip verified; outreach approval gates sending). ✅
- **RTL/Arabic-first**: default `dir=rtl lang=ar`, Arabic labels everywhere, localized numerals; EN toggle flips direction + translations live. ✅ browser-verified both directions.
- **Responsive**: sidebar collapses <lg, mobile viewport (iPhone 14) no horizontal overflow. ✅
- **Lint**: `bun run lint` → **0 errors, 0 warnings**. ✅

## Known limitations (honest)
1. **Receivables aging buckets** sum raw minor units without per-currency conversion (mixed-currency totals are approximate). Labeled; fix queued.
2. **FX rates are static placeholders** (`FX_RATES` in dashboard/finance modules) — production needs a traceable rates table.
3. **Redis/BullMQ absent** → job execution is in-process within the API (documented in ARCHITECTURE.md §2).
4. **Outbound channels** (email/WhatsApp) are `DISCONNECTED` by design — sending is blocked until configured + approved (WF-04 proves the blocked path). No gateway/payment integrations configured.
5. **Tests**: the master spec asks for a full unit/integration/E2E suite; this session ships a curl-based API smoke suite + browser walkthrough as evidence (scripts in worklog; not a committed test runner). A dedicated Jest/Playwright harness is the next task.
6. **Login history/audit pages** render real records; password reset & email verification flows are **not implemented** (blocked: no email provider configured).
7. **Single-session scope**: phases 5–7 modules (marketing calendar UI, client health scoring rules, n8n) are functional-lite, not full spec depth. Seeded demo data is labeled `isDemo` (chip in UI).

## How to run
```bash
bash scripts/start-infra.sh          # postgres + NestJS API (idempotent)
bunx prisma db push                  # (already applied)
DATABASE_URL=postgresql://postgres@127.0.0.1:5433/companyos?schema=public bun scripts/seed.ts   # demo data
# Web: preview URL (Caddy) — API via XTransformPort=4000; direct :3000 uses Next rewrite fallback
# Login: ceo@ofuq.dev / Demo#2026   (demo account, all seed users share it)
```

## Next tasks (priority order)
1. Receivables per-currency buckets + FX rates table.
2. Committed test harness (Vitest API tests on isolated schema + Playwright E2E for Scenario A–D).
3. AI run cost table + monthly budget enforcement per agent.
4. Project board mutations (task drag/drop, time tracking) — currently read-only board.
5. Password reset + email verification once SMTP is configured.
