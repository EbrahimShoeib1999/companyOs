# DATABASE DESIGN — Company OS (PostgreSQL via Prisma)

## Conventions
- IDs: `cuid()`. Timestamps: `createdAt`/`updatedAt` on every model.
- Money: `amountMinor Int` (minor units) + `currency String` (EGP/SAR/AED/USD). Never floats.
- Org isolation: business tables carry `organizationId` with FK + index; every service query filters by it.
- Deletion: financial + audit records have no cascade deletes. Business records use `Restrict` or soft patterns where justified.
- Enums are native PG enums for stable state machines (lead status, deal stage, invoice status, run status…).

## Entity Map (groups)

### Identity & Access
- `Organization` — tenant root; `isDemo` flag labels seeded demo data.
- `User` — auth identity, locale, org FK. `Role` enum: FOUNDER_CEO, ADMIN, SALES_MANAGER, SALES_REP, MARKETING_MANAGER, PROJECT_MANAGER, DEVELOPER, FINANCE_MANAGER, SUPPORT, AI_AGENT.
- `Session` — login history (ip, ua, success).
- `AuditLog` — actor, action, entity, before/after JSON (immutable; no delete).
- `Notification` — user-scoped messages.
- `Department` — name, members (User.deptId).

### CRM
- `Company` — unique (org, normalizedName); industry, country, size.
- `Contact` — unique (org, email) where email present; company FK; consent flags.
- `LeadSource` — enum-ish table (INBOUND_WEB, CSV_IMPORT, REFERRAL, OUTBOUND_RESEARCH, CAMPAIGN).
- `Lead` — status enum NEW→…→WON/LOST/DO_NOT_CONTACT; score Int 0-100; `evidence Json` (array of {claim, label: verified|sourced|inference, source}); company/contact FK nullable; campaign FK; assignee FK.
- `Campaign` — name, channel, budget, UTM tags.
- `Deal` — stage enum LEAD, QUALIFIED, PROPOSAL, NEGOTIATION, WON, LOST; valueMinor, currency, probability, expectedCloseAt, lostReason; company FK, owner FK, proposalLink.
- `Activity` — polymorphic-ish: type (CALL/MEETING/EMAIL/NOTE/TASK/STAGE_CHANGE), subject, body, dueAt, doneAt; lead/deal/contact FKs (nullable).
- `Proposal` — deal FK, version, status DRAFT/SENT/APPROVED/REJECTED, items Json.

### Clients & Delivery
- `Client` — 1:1 with Company (clientId), healthScore Int, status.
- `Project` — client FK, deal FK nullable, status, budgetMinor, currency, dates.
- `Milestone` — project FK, dueAt, status.
- `Task` — project FK nullable, milestone FK nullable, assignee, priority, dueAt, status, blockedReason.
- `TimeEntry` — task FK, minutes, userId, note.

### Finance
- `Account` — chart of accounts (CASH, BANK, AR, AP, REVENUE, EXPENSE…), balanceMinor is derived, never stored blindly.
- `Invoice` — client FK, number unique per org, status DRAFT/SENT/PARTIALLY_PAID/PAID/OVERDUE/VOID, issueAt, dueAt, subtotal/tax/total minor units, currency, deal FK nullable, project FK nullable.
- `InvoiceItem` — invoice FK, description, qty, unitMinor, totalMinor.
- `Payment` — invoice allocation target: amountMinor, currency, method, receivedAt; `PaymentAllocation` (payment↔invoice, amountMinor) supports partial payments & cross-invoice allocation.
- `Expense` — category, vendor, amountMinor, currency, status PENDING/APPROVED, project FK nullable, approvedBy.
- Invariant: invoice status transitions only via recorded payments (service-enforced, transaction).

### AI Workforce
- `Agent` — 12 seeded roles, providerKey, model, systemPrompt, inputSchema/outputSchema Json, toolPermissions String[], requireApproval Bool, enabled Bool, cost budget.
- `AgentRun` — agent FK, input Json, output Json, status PENDING/RUNNING/SUCCEEDED/FAILED/AWAITING_APPROVAL, startedAt, latencyMs, usage Json, error String.

### Automation
- `Workflow` — key WF-01..WF-08, name, definition Json (steps), enabled.
- `WorkflowRun` — workflow FK, trigger Json, status, steps Json (executed log), idempotencyKey unique (org, key), error, startedAt/finishedAt.

### Marketing / Support / Knowledge
- `ContentItem` — title, channel, status DRAFT/IN_REVIEW/APPROVED/PUBLISHED, publishAt, body ar/en, campaign FK.
- `SupportTicket` — client FK, subject, status, priority, slaDueAt; `TicketMessage` (authorType USER/CLIENT/AI_DRAFT).
- `KnowledgeDoc` — title, category (SOP/PLAYBOOK/PRICING/PROMPT…), body, accessLevel, version.

### Approvals & Integrations
- `Approval` — type (OUTREACH_SEND, INVOICE_REMINDER, AGENT_ACTION, WORKFLOW_STEP…), payload Json, status PENDING/APPROVED/REJECTED, requestedBy, decidedBy, decidedAt, rationale.
- `Integration` — key (EMAIL, WHATSAPP, CALENDAR, PAYMENTS, N8N, AI_PROVIDER…), status DISCONNECTED/CONNECTED/ERROR, config Json (no secrets), lastCheckedAt.
- `WebhookEvent` — eventId unique, source, payload, processedAt (idempotency).
- `SuppressionList` — email/phone, reason. Checked by WF-04 before any send.

## Relationship Rules
- `Deal → WON` requires service transaction: create/attach Client + optional Project + audit + WF-05 run.
- `Payment` must allocate ≥1 invoice item set; allocations sum ≤ payment amount; invoice totals recomputed in the same tx.
- `AgentRun` output requires approval → creates `Approval` row; approval decision gates the restricted side effect.
- Lead CSV import: upsert on normalized (email or company+name) → `created/updated/duplicates` report; audit entry.
