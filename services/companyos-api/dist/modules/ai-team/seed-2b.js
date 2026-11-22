"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * One-off dev seed for task 2-b E2E tests (org 'TestOrg 2B').
 * Run: DATABASE_URL="postgresql://postgres@127.0.0.1:5433/companyos?schema=public" \
 *      bun src/modules/ai-team/seed-2b.ts
 * Idempotent: wipes nothing; upserts by unique keys. Re-running resets the 2B fixture set.
 */
const client_1 = require("@prisma/client");
const bcrypt = __importStar(require("bcryptjs"));
// Sandbox exports DATABASE_URL=file:... globally — force local postgres unless overridden.
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:')) {
    process.env.DATABASE_URL = 'postgresql://postgres@127.0.0.1:5433/companyos?schema=public';
}
const prisma = new client_1.PrismaClient();
async function main() {
    const ORG_EMAIL = 'ceo2b@test.local';
    const existingUser = await prisma.user.findUnique({ where: { email: ORG_EMAIL } });
    if (existingUser) {
        console.log(`[seed-2b] org already seeded (user ${ORG_EMAIL} exists). Wiping 2B fixtures for a clean re-seed...`);
        const orgId = existingUser.organizationId;
        // delete fixtures in FK-safe order
        await prisma.agentRun.deleteMany({ where: { organizationId: orgId } });
        await prisma.workflowRun.deleteMany({ where: { organizationId: orgId } });
        await prisma.approval.deleteMany({ where: { organizationId: orgId } });
        await prisma.notification.deleteMany({ where: { organizationId: orgId } });
        await prisma.activity.deleteMany({ where: { organizationId: orgId } });
        await prisma.ticketMessage.deleteMany({ where: { ticket: { organizationId: orgId } } });
        await prisma.supportTicket.deleteMany({ where: { organizationId: orgId } });
        await prisma.knowledgeDoc.deleteMany({ where: { organizationId: orgId } });
        await prisma.contentItem.deleteMany({ where: { organizationId: orgId } });
        await prisma.campaign.deleteMany({ where: { organizationId: orgId } });
        await prisma.goal.deleteMany({ where: { organizationId: orgId } });
        await prisma.decision.deleteMany({ where: { organizationId: orgId } });
        await prisma.expense.deleteMany({ where: { organizationId: orgId } });
        await prisma.invoice.deleteMany({ where: { organizationId: orgId } });
        await prisma.task.deleteMany({ where: { organizationId: orgId } });
        await prisma.project.deleteMany({ where: { organizationId: orgId } });
        await prisma.deal.deleteMany({ where: { organizationId: orgId } });
        await prisma.lead.deleteMany({ where: { organizationId: orgId } });
        await prisma.contact.deleteMany({ where: { organizationId: orgId } });
        await prisma.company.deleteMany({ where: { organizationId: orgId } });
        await prisma.integration.deleteMany({ where: { organizationId: orgId } });
        await prisma.workflow.deleteMany({ where: { organizationId: orgId } });
        await prisma.agent.deleteMany({ where: { organizationId: orgId } });
        await prisma.user.deleteMany({ where: { organizationId: orgId, id: { not: existingUser.id } } });
        await prisma.user.delete({ where: { id: existingUser.id } }).catch(() => undefined);
        await prisma.organization.delete({ where: { id: orgId } }).catch(() => undefined);
    }
    const org = await prisma.organization.create({
        data: { name: 'TestOrg 2B', isDemo: false, currencyBase: 'EGP' },
    });
    const orgId = org.id;
    const passwordHash = await bcrypt.hash('Password2B!', 10);
    const ceo = await prisma.user.create({
        data: {
            email: ORG_EMAIL,
            passwordHash,
            name: 'CEO 2B',
            role: 'FOUNDER_CEO',
            organizationId: orgId,
            locale: 'en',
        },
    });
    // ── 12 agents ──
    const agentDefs = [
        {
            key: 'lead-qualifier',
            name: 'Lead Qualifier',
            purpose: 'Scores inbound leads 0-100 with labeled evidence (WF-02).',
            systemPrompt: 'You are a B2B lead qualification analyst for a software services company selling to Egypt & Gulf. Return STRICT JSON: {score: number 0-100, summary: string, evidence: [{claim, label: \'verified\'|\'sourced\'|\'inference\', source}]}. Use only provided data; label anything not in data as inference.',
            requireApproval: false,
            enabled: true,
        },
        {
            key: 'ceo-copilot',
            name: 'CEO Copilot',
            purpose: 'Drafts weekly CEO briefs from verified KPIs (WF-08).',
            systemPrompt: 'You are the CEO copilot of a software services company. Given verified KPIs, return STRICT JSON: {brief: string, highlights: string[], risks: string[], recommendedActions: string[]}. Use only provided numbers; never invent figures.',
            requireApproval: false,
            enabled: true,
        },
        {
            key: 'sales-outreach',
            name: 'Sales Outreach',
            purpose: 'Drafts first-touch outreach emails (WF-04) — sending requires approval.',
            systemPrompt: 'You are a B2B sales outreach writer for a software services company selling to Egypt & Gulf. Return STRICT JSON: {subject: string, body: string}. Keep the body under 120 words, professional, no fake claims.',
            requireApproval: true,
            enabled: true,
        },
        { key: 'meeting-notes', name: 'Meeting Notes', purpose: 'Summarizes call/meeting transcripts into notes.', requireApproval: false },
        { key: 'proposal-drafter', name: 'Proposal Drafter', purpose: 'Drafts proposal skeletons from deals.', requireApproval: true },
        { key: 'invoice-chaser', name: 'Invoice Chaser', purpose: 'Suggests polite payment reminders (WF-07 assist).', requireApproval: true },
        { key: 'support-triage', name: 'Support Triage', purpose: 'Classifies + drafts answers for tickets (AI_DRAFT only).', requireApproval: false },
        { key: 'knowledge-curator', name: 'Knowledge Curator', purpose: 'Keeps SOP docs tidy; suggests edits.', requireApproval: false },
        { key: 'marketing-copywriter', name: 'Marketing Copywriter', purpose: 'Writes social/blog drafts into ContentItem.', requireApproval: true },
        { key: 'research-analyst', name: 'Research Analyst', purpose: 'Company research with sourced/inference labels.', requireApproval: false },
        { key: 'risk-sentinel', name: 'Risk Sentinel', purpose: 'Flags at-risk clients/projects/deals weekly.', requireApproval: false, enabled: false },
        { key: 'task-breakdown', name: 'Task Breakdown', purpose: 'Breaks delivery milestones into tasks.', requireApproval: false },
    ];
    for (const a of agentDefs) {
        await prisma.agent.create({
            data: {
                organizationId: orgId,
                key: a.key,
                name: a.name,
                purpose: a.purpose,
                systemPrompt: a.systemPrompt ?? `You are ${a.name}, an internal Company OS agent. ${a.purpose} Answer with grounded content only.`,
                model: 'glm-4.6',
                requireApproval: a.requireApproval ?? false,
                enabled: a.enabled ?? true,
                toolPermissions: [],
                outputSchema: a.key === 'lead-qualifier' ? { type: 'object', keys: ['score', 'summary', 'evidence'] } : undefined,
            },
        });
    }
    // ── 8 workflows WF-01..WF-08 ──
    const wfDefs = [
        { key: 'WF-01', name: 'CSV Import', description: 'Import leads from CSV: validate → normalize → dedupe → save → report.', definition: { steps: ['validate', 'normalize', 'dedupe', 'save', 'report'], inputSchema: { csv: 'string', sourceKey: 'string?' } } },
        { key: 'WF-02', name: 'Lead Qualification', description: 'Qualify enqueued PENDING leads via lead-qualifier agent.', definition: { steps: ['drain-pending', 'enrich'], trigger: 'process-pending' } },
        { key: 'WF-03', name: 'Inbound Lead', description: 'Inbound lead capture via public webhook /api/v1/webhooks/inbound-lead.', definition: { steps: ['webhook-capture', 'enqueue-qualification'], trigger: 'webhook' } },
        { key: 'WF-04', name: 'Outreach Draft + Approval', description: 'Consent check → AI/template draft → OUTREACH_SEND approval. NEVER auto-sends.', definition: { steps: ['consent-check', 'draft', 'approval-requested', 'send-check'], guards: ['suppression', 'approval-gate', 'channel-integration'] } },
        { key: 'WF-05', name: 'Deal Won Orchestration', description: 'Delivery checklist + PM/DEV notifications when a deal is WON (audit trail).', definition: { steps: ['stage-check', 'checklist', 'notify', 'audit'], trigger: 'deal-won' } },
        { key: 'WF-06', name: 'Deadline Sentinel', description: 'Scan projects due within N days + overdue tasks → notify assignees.', definition: { steps: ['scan-projects', 'scan-tasks', 'notify'], inputSchema: { daysAhead: 'number?' } } },
        { key: 'WF-07', name: 'Invoice Reminders', description: 'Overdue/unpaid invoices → INVOICE_REMINDER approvals (deduped, PENDING).', definition: { steps: ['scan-invoices', 'dedupe', 'create-approvals', 'send-check'], guards: ['approval-gate'] } },
        { key: 'WF-08', name: 'CEO Weekly Brief', description: 'Collect verified KPIs → AI/template brief → Activity + CEO notification.', definition: { steps: ['collect-kpis', 'draft-brief', 'deliver'] } },
    ];
    for (const wf of wfDefs) {
        await prisma.workflow.create({
            data: { organizationId: orgId, key: wf.key, name: wf.name, description: wf.description, definition: wf.definition, enabled: true },
        });
    }
    // ── integrations (all DISCONNECTED — honest sandbox state) ──
    const integrationDefs = [
        { key: 'EMAIL', name: 'Email (SMTP/IMAP)', hint: 'Set SMTP credentials via Settings → Integrations. Secrets are never stored in this table.' },
        { key: 'WHATSAPP', name: 'WhatsApp Business', hint: 'Requires WhatsApp Business Cloud API token.' },
        { key: 'CALENDAR', name: 'Calendar (Google/Outlook)', hint: 'OAuth consent required.' },
        { key: 'PAYMENTS', name: 'Payments (Paymob/Stripe)', hint: 'API keys required; webhook endpoint must be reachable.' },
        { key: 'N8N', name: 'n8n Webhooks', hint: 'n8n base URL + API key.' },
        { key: 'AI_PROVIDER', name: 'AI Provider (z-ai-web-dev-sdk)', hint: 'Server-side SDK reads .z-ai-config; no keys stored here.' },
        { key: 'ANALYTICS', name: 'Analytics', hint: 'Connect GA4/Metabase export.' },
    ];
    for (const i of integrationDefs) {
        await prisma.integration.create({
            data: { organizationId: orgId, key: i.key, name: i.name, status: 'DISCONNECTED', configHint: i.hint },
        });
    }
    // ── companies, contacts, leads ──
    const acme = await prisma.company.create({
        data: { organizationId: orgId, name: 'Acme Cairo Ltd', normalizedName: 'acme cairo ltd', industry: 'Logistics', country: 'Egypt', city: 'Cairo', size: '50-200', isDemo: false },
    });
    const gulf = await prisma.company.create({
        data: { organizationId: orgId, name: 'Gulf Retail Co', normalizedName: 'gulf retail co', industry: 'Retail', country: 'UAE', city: 'Dubai', size: '200-1000', isDemo: false },
    });
    const contact1 = await prisma.contact.create({
        data: { organizationId: orgId, companyId: acme.id, name: 'Mona Hassan', title: 'COO', email: 'mona@acmecairo.example', marketingOptIn: true },
    });
    const campaign = await prisma.campaign.create({
        data: { organizationId: orgId, name: 'Q1 Egypt Outbound', channel: 'EMAIL', budgetMinor: 5_000_00, currency: 'EGP', utmSource: 'linkedin', utmCampaign: 'q1-egypt', status: 'ACTIVE' },
    });
    const lead1 = await prisma.lead.create({
        data: {
            organizationId: orgId,
            name: 'Mona Hassan',
            email: 'mona@acmecairo.example',
            phone: '+201000000001',
            companyId: acme.id,
            contactId: contact1.id,
            campaignId: campaign.id,
            status: 'RESEARCHING',
            country: 'Egypt',
            industry: 'Logistics',
            interest: 'Warehouse management system',
            notes: 'Inbound via website; budget approved; timeline ~2 months.',
            assigneeId: ceo.id,
        },
    });
    const lead2 = await prisma.lead.create({
        data: {
            organizationId: orgId,
            name: 'Omar Al Farsi',
            email: 'omar@gulfretail.example',
            phone: '+971500000002',
            companyId: gulf.id,
            status: 'NEW',
            country: 'UAE',
            industry: 'Retail',
            interest: 'POS integration',
            notes: 'Requested demo via form.',
        },
    });
    // ── invoice OVERDUE (past issue/due) ──
    await prisma.invoice.create({
        data: {
            organizationId: orgId,
            number: 'INV-2025-0001',
            status: 'OVERDUE',
            issueAt: new Date(Date.now() - 45 * 24 * 3600 * 1000),
            dueAt: new Date(Date.now() - 15 * 24 * 3600 * 1000),
            subtotalMinor: 120_000_00,
            taxMinor: 6_000_00,
            totalMinor: 126_000_00,
            paidMinor: 0,
            currency: 'EGP',
            notes: 'Phase 1 delivery',
            items: { create: [{ description: 'Phase 1 implementation', qty: 1, unitMinor: 120_000_00, totalMinor: 120_000_00 }] },
        },
    });
    // ── support tickets ──
    const t1 = await prisma.supportTicket.create({
        data: { organizationId: orgId, number: 'TCK-2025-0001', subject: 'Cannot export leads to CSV', priority: 'MEDIUM', slaDueAt: new Date(Date.now() + 2 * 24 * 3600 * 1000) },
    });
    await prisma.ticketMessage.create({
        data: { ticketId: t1.id, authorType: 'CLIENT', authorName: 'Acme Cairo', body: 'The export button spins forever.' },
    });
    await prisma.supportTicket.create({
        data: { organizationId: orgId, number: 'TCK-2025-0002', subject: 'Invoice PDF missing Arabic labels', priority: 'HIGH', slaDueAt: new Date(Date.now() + 24 * 3600 * 1000) },
    });
    // ── knowledge docs (incl. STRATEGY for ceo/strategy) ──
    await prisma.knowledgeDoc.create({
        data: { organizationId: orgId, title: 'Vision', category: 'STRATEGY', body: 'Become the operating system of record for Egyptian & Gulf software services firms.', version: 1 },
    });
    await prisma.knowledgeDoc.create({
        data: { organizationId: orgId, title: 'Mission', category: 'STRATEGY', body: 'Automate the boring 60% of running a services company so humans do the judgment work.', version: 1 },
    });
    await prisma.knowledgeDoc.create({
        data: { organizationId: orgId, title: 'Lead Qualification SOP', category: 'SOP', body: '1. Check firmographics. 2. Score with lead-qualifier. 3. Never contact without consent. 4. Log evidence.', version: 1 },
    });
    // ── goal, expense, approval ──
    await prisma.goal.create({
        data: { organizationId: orgId, title: 'Collect 1M EGP revenue', metric: 'REVENUE_RECEIVED', targetMinor: 1_000_000_00, currency: 'EGP', period: 'Q1-2026' },
    });
    const expense = await prisma.expense.create({
        data: { organizationId: orgId, category: 'SOFTWARE', vendor: 'JetBrains', description: 'Team licenses renewal', amountMinor: 45_000_00, currency: 'EGP', status: 'PENDING' },
    });
    await prisma.approval.create({
        data: {
            organizationId: orgId,
            type: 'EXPENSE_APPROVAL',
            title: 'Expense approval — JetBrains licenses (45,000.00 EGP)',
            payload: { expenseId: expense.id, vendor: 'JetBrains', amountMinor: 45_000_00, currency: 'EGP' },
            status: 'PENDING',
            requestedBy: 'ops',
        },
    });
    console.log('[seed-2b] done.', JSON.stringify({ orgId, ceoId: ceo.id, lead1Id: lead1.id, lead2Id: lead2.id }));
}
main()
    .catch((e) => {
    console.error('[seed-2b] FAILED:', e);
    process.exitCode = 1;
})
    .finally(() => prisma.$disconnect());
