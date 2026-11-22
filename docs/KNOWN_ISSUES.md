# KNOWN ISSUES & HONEST INTEGRATION AUDIT — Company OS

Last updated: 2026-10-28  
Evaluation standard: Honest engineering status, strict security boundaries, no fabricated inferences or fake webhook mocks.

---

## Verified Honest Boundaries

### 1. External Third-Party Outbound Integrations (Email, WhatsApp, Payments)
- **Status**: `DISCONNECTED` / `BLOCKED_BY_DEFAULT`.
- **Verified Behavior**:
  - Outbound messaging channels (SendGrid/Resend, WhatsApp Business API) and live payment gateways (Tap Payments, Stripe, Paymob) are disconnected until production keys are supplied by the organization administrator.
  - The application honestly renders the status badge as `DISCONNECTED` or `BLOCKED` with an explicit security banner:
    *"Outbound sending blocked until approval + authorized channel are verified"*.
  - No fake messages or sandbox test charges are fired silently.

### 2. AI Execution Service & Provider Key Status
- **Status**: Primary provider is Google **Gemini** (`@google/genai`), configured via backend `GEMINI_API_KEY`; `z-ai-web-dev-sdk` retained as secondary.
- **Verified Behavior**:
  - `AiExecutionService` prefers Gemini when a key is present. When the provider is unconfigured or errors, the run is honestly marked `FAILED` with `PROVIDER_UNAVAILABLE` / `PROVIDER_QUOTA_EXHAUSTED` (429). No mock answers or hardcoded templates are presented as live inference.
  - **Quota-aware handling (verified `44/0` + live run)**: provider failures are classified by `src/common/provider-error.ts` into QUOTA / TRANSIENT / EMPTY / AUTH / INVALID_MODEL / CONFIG. A 429 is stamped `PROVIDER_QUOTA_EXHAUSTED|retryAfterMs=…` and the workflow engine parks the task in **`WAITING_FOR_PROVIDER`** (run stays `RUNNING`, dependents stay `PENDING`) until the credible retry window elapses — bounded 30 min–24 h and capped by the task's `maxRetries`, so a pooled daily quota is never tight-polled. AUTH / INVALID_MODEL / CONFIG failures fail fast (no pointless retries). Model fallback across flash candidates was removed — it only bypassed shared quota limits.
  - **Empty-response guard**: an SDK response with no text (or a safety-blocked prompt) now throws `PROVIDER_EMPTY_RESPONSE` / `PROVIDER_BLOCKED` instead of resolving as a successful empty artifact. Verified unit-tested and cannot become `SUCCEEDED`.
  - **Current blockage (Free Tier)**: Gemini free-tier quota `generate_content_free_tier_requests` = **20 req/day, pooled across flash models**; when spent, every request returns `429 … Please retry in ~13h`. This blocks a fully-green autonomous end-to-end run until reset or a paid key. Reported honestly; not worked around with fake output.
  - Latency and prompt/completion/total/thoughts tokens are stored when the model returns them; per-token dollar cost is stored only when the provider reports usage.

### 3. Multi-Currency Receivables Display
- **Status**: Real minor units stored per ISO currency; static reference rates for consolidated bucket aggregation.
- **Verified Behavior**:
  - Invoices and payments are stored in integer minor units alongside their ISO 4217 currency code (`EGP`, `SAR`, `USD`, `AED`).
  - Total receivables aggregations across different currencies display with an explicit indicator badge (`kpi.fxNote`):
    *"Cross-currency display uses static placeholder rates"*.
  - A production live FX feed table is prepared in the architectural plan for automated currency revaluations.

### 4. Background Job Processing
- **Status**: Durable PostgreSQL-backed workflow engine (no Redis/BullMQ required).
- **Verified Behavior**:
  - The autonomous engine claims tasks transactionally with `SELECT … FOR UPDATE SKIP LOCKED`, uses leases + `nextAttemptAt` exponential backoff, enforces idempotency via `unique(organizationId, idempotencyKey)`, and recovers stale/abandoned tasks after a process restart.
  - A dedicated worker entry (`services/companyos-api/src/worker.ts`, `WORKFLOW_WORKER_ONLY=1`) can run the scheduler without an HTTP port; exactly one process wins each claim (verified: 1 of 5 concurrent claims succeeds).
  - State persists across backend restarts; repeated submissions return the same run (`isDuplicate=true`); dependents of failed/`NEEDS_HUMAN_REVIEW` prerequisites are cancelled rather than stranded.

### 5. Autonomous Engine — Green Run Still Provider-Blocked
- **Green end-to-end success run**: BLOCKED by Gemini free-tier quota (see §2). The mechanics (plan persist, DAG, retry/backoff, restart recovery, dependency cancellation, approval gating, review routing) are all verified against real Postgres + a real 429, but a fully `SUCCEEDED` campaign package has not been produced because no provider could complete the content tasks. The required **clean-stop** behavior IS demonstrated live: run `cmvsf18v6000zvyy0zpdqi8jb` (exact CEO campaign prompt) parked `market_research` in `WAITING_FOR_PROVIDER` with a credible ~13h retry window, kept dependents `PENDING`, run `RUNNING`, and produced **zero** fabricated artifacts/approvals — browser-verified in the CEO Command tab.
- **Image/Video creative tools**: capability-gated (Mission 10). `image_generator` declares `capabilityId=nano-banana-image`; discovery shows the free-tier image limit is **hard 0 / 429 billing wall**, so without a billed project it returns honest `NEEDS_HUMAN_ACTION` (or `FAILED` tagged `PROVIDER_QUOTA_EXHAUSTED` when it is a genuine quota wall) with a billing-or-manual-upload handoff — **never a fabricated image**. `flow_video_generator` always returns `NEEDS_HUMAN_ACTION` (Google Flow has no public API; the user's authenticated session is never automated) with a labs.google/flow manual handoff. When the image capability IS `VERIFIED` (billed project), the tool returns real magic-validated bytes persisted as a tenant-scoped artifact. Text/image artifact integrity is verified `18/0` and `43/0`.
- **Google AI Pro subscription ≠ API access**: the consumer subscription's entitlements do not grant Gemini API quota or direct image/video API calls. Recorded per-capability with evidence at `GET /api/v1/workflows/provider-capabilities`; no paid billing is enabled without explicit owner consent.
- **Frontend dev origin**: `next dev` on this build blocks the `127.0.0.1` origin (`/_next` assets `403`, HMR fails) unless `next.config.ts` lists `allowedDevOrigins`; `http://localhost:3000` works normally. Pre-existing dev-only quirk, not a Mission 10 regression; surfaced here so browser checks use the `localhost` origin.
- **Cross-tenant isolation**: now **VERIFIED live** — `scratch/test-security-and-isolation.cjs` creates a second organization with a run/task/approval/artifact and proves org A receives `404` on direct-ID read/cancel/pause/artifact-download/approve of every org B object, empty results on list endpoints, with a positive control (own-org access `200`). Test cleans up only its own fixtures.

### 6. Integrations — Real Connection Test vs UI-Only Channels (Mission 11)
- **Integrations page was read-only**: verified by browser + code audit — no configure/test/save existed. Mission 11 added `IntegrationsService` with a per-channel catalog, a real `POST /workflows/integrations/:key/test`, and a `PATCH` that saves **non-secret** operator config only. Status is now backed by a genuine check (`lastCheckedAt` set only by a real test).
- **Only AI_PROVIDER has a live-testable connection**; valid-format credentials reach Google but the current verdict is flaky/`BLOCKED` (429 free-tier). The old badged `CONNECTED` with `lastCheckedAt=null` was **not** a verified connection; the real test correctly downgrades it rather than trusting the badge.
- **EMAIL / WHATSAPP / CALENDAR / PAYMENTS / N8N / ANALYTICS are genuinely disconnected**: no credentials exist in this environment and **no outbound adapter is implemented**. `test()` honestly returns `UNCONFIGURED` (lists the missing env-var *names* + official setup URL + steps) or `NO_ADAPTER`; it never fakes `CONNECTED` and never sends. A real external send additionally requires the existing approvals gate + separate explicit CEO approval.
- **Silent-toast app-wide bug (fixed)**: every module imported `toast` from `sonner` but `src/app/layout.tsx` only mounted the Radix `<Toaster/>`, so all toasts (including integration save/connection feedback) rendered nothing. The sonner `<Toaster/>` is now mounted alongside it. Verified in-browser: the save success toast appears top-center.
- **Configure sheet exit animation**: after save the sheet is closed via state; the Radix exit animation may briefly show a cleared sheet. Cosmetic only — data persists (verified across a full page reload).

### 7. Email Delivery Channel - Real Adapter vs Live Credentials (Mission 12)
- **Real SMTP adapter deployed**: `modules/email/EmailService` (nodemailer) performs a genuine `transport.verify()` handshake (`UNCONFIGURED`/`BLOCKED`/`FAILED`/`HEALTHY`) and an approval-bound one-shot `sendEmail()` that records the real provider Message-ID. The new `EmailDispatch` table gives dedupe (`unique(org,idempotencyKey)`) + delivery evidence + content/recipient binding. Unit `m12-email-unit.cjs` **11/0** proves the test is a true network attempt (bogus host -> `FAILED`, never `HEALTHY`) and never leaks the password.
- **No live delivery in this environment**: no `SMTP_*`/`MAIL_FROM` credentials exist, so EMAIL honestly reports `UNCONFIGURED` and nothing is sent - verified by API E2E **27/0**, browser (badge stays `غير متصل`, no secrets in any payload), and regression **134/0**. Enabling a real send needs the owner's SMTP credentials + a `HEALTHY` test + a specific CEO approval; none was fabricated.
- **Approval freshness extended to outreach**: `OUTREACH_SEND` now freezes `recipient` + `contentHash` at draft time; any later recipient/content drift makes the decision refuse **409 APPROVAL_STALE_CONTENT** and invalidate the approval (a NEW approval is required), matching the WORKFLOW_STEP guarantee. Verified live.
- **WF-04 quota resilience**: AI draft generation now falls back to a **labeled template** on Gemini `QUOTA_EXHAUSTED`/`RESOURCE_EXHAUSTED` (previously the whole run failed at `dispatch`), so a real previewable draft + approval can be prepared offline - never presented as AI output.
- **Legacy outreach seed shape**: one seed `OUTREACH_SEND` approval stores `draft` as a plain string with no `recipient`/`subject`; the approvals UI now normalizes string drafts so their text is displayed, but such legacy rows still show an empty recipient (`—`). This is historical demo data, not produced by the current WF-04.
