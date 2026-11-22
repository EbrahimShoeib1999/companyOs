/**
 * Task 2-b E2E harness (dev-only, port 4200).
 * Boots dev-main, runs the full curl-equivalent suite with assertions, prints a
 * PASS/FAIL table, kills dev-main. Shared API on 4000 is never touched.
 * Run: bun src/modules/ai-team/e2e-2b.ts
 */
import { PrismaClient } from '@prisma/client';
declare const Bun: any;

// Sandbox exports DATABASE_URL=file:... globally — force the local postgres for this harness.
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:')) {
  process.env.DATABASE_URL = 'postgresql://postgres@127.0.0.1:5433/companyos?schema=public';
}
const prisma = new PrismaClient();
const BASE = 'http://127.0.0.1:4200/api/v1';

const results: Array<{ name: string; pass: boolean; detail: string }> = [];
const okStatus = (s: number) => s === 200 || s === 201; // Nest returns 201 for creation-type POSTs
function record(name: string, pass: boolean, detail: string) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name} | ${detail}`);
}

async function api(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
  extraHeaders: Record<string, string> = {},
): Promise<{ status: number; json: any }> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = { raw: 'non-json response' };
  }
  return { status: res.status, json };
}

async function waitForPort(url: string, timeoutMs = 30000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await fetch(url);
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  return false;
}

async function main() {
  // ── boot dev-main ──
  const proc = Bun.spawn(['bun', 'src/modules/ai-team/dev-main.ts'], {
    cwd: process.cwd(),
    stdout: 'ignore',
    stderr: 'ignore',
    env: process.env as Record<string, string>,
  });
  const up = await waitForPort(`${BASE}/auth/login`, 45000);
  if (!up) {
    console.error('dev-main failed to start on 4200');
    proc.kill();
    process.exit(1);
  }
  console.log('dev-main up on 4200 (pid', proc.pid + ')');

  try {
    await suite();
  } finally {
    proc.kill();
    await prisma.$disconnect();
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\n==== SUMMARY: ${results.length - failed.length}/${results.length} checks passed ====`);
  if (failed.length) {
    console.log('FAILED CHECKS:');
    for (const f of failed) console.log(` - ${f.name}: ${f.detail}`);
    process.exitCode = 1;
  }
}

async function suite() {
  // ── 1. login ──
  const login = await api('POST', '/auth/login', { email: 'ceo2b@test.local', password: 'Password2B!' });
  record('auth/login', login.status === 200 && !!login.json?.data?.token, `HTTP ${login.status}`);
  const token: string = login.json?.data?.token ?? '';

  // ── 2. GET agents (12 seeded) ──
  const agents = await api('GET', '/ai-team/agents', undefined, token);
  const agentItems: any[] = agents.json?.data?.items ?? [];
  const ceoCopilot = agentItems.find((a) => a.key === 'ceo-copilot');
  const leadQualifier = agentItems.find((a) => a.key === 'lead-qualifier');
  const salesOutreach = agentItems.find((a) => a.key === 'sales-outreach');
  record(
    'GET ai-team/agents (12 agents, last-run summary shape)',
    agents.status === 200 && agentItems.length === 12 && !!ceoCopilot && 'runs' in agentItems[0],
    `HTTP ${agents.status}, count=${agentItems.length}`,
  );

  // ── 3. GET settings (provider importability) ──
  const settings = await api('GET', '/ai-team/settings', undefined, token);
  record(
    'GET ai-team/settings (provider status)',
    settings.status === 200 && typeof settings.json?.data?.configured === 'boolean',
    `configured=${settings.json?.data?.configured}`,
  );

  // ── 4. manual agent run on ceo-copilot — REAL AI or honest PROVIDER_UNAVAILABLE ──
  const run = await api('POST', `/ai-team/agents/${ceoCopilot.id}/runs`, { input: { question: 'summary' } }, token);
  const runData = run.json?.data ?? {};
  const runStatus = runData.status;
  const runError: string | null = runData.error ?? null;
  const aiWorked = runStatus === 'SUCCEEDED';
  const providerDown = typeof runError === 'string' && runError.startsWith('PROVIDER_UNAVAILABLE');
  record(
    'POST ai-team/agents/:id/runs (ceo-copilot) — SUCCEEDED or FAILED PROVIDER_UNAVAILABLE',
    okStatus(run.status) && (aiWorked || providerDown),
    aiWorked
      ? `SUCCEEDED (real AI; latency ${runData.latencyMs}ms, output.parsed=${runData.output?.parsed})`
      : `FAILED: ${runError}`,
  );
  console.log(`>> AI OUTCOME FOR WORKLOG: run status=${runStatus}, error=${runError ?? 'none'}, latencyMs=${runData.latencyMs ?? '-'}`);
  if (aiWorked) {
    record(
      'agent run usage recorded (prompt/completion tokens, costUsdCents null)',
      runData.usage && 'promptTokens' in runData.usage && runData.usage.costUsdCents === null,
      `usage=${JSON.stringify(runData.usage)}`,
    );
  }

  // ── 5. process-pending (empty → 0) ──
  const pend0 = await api('POST', '/ai-team/runs/process-pending', undefined, token);
  record('POST ai-team/runs/process-pending (empty)', okStatus(pend0.status) && pend0.json?.data?.processed === 0, `processed=${pend0.json?.data?.processed}`);

  // ── 6. PATCH agent settings (audit path) ──
  const patchAgent = await api('PATCH', `/ai-team/agents/${ceoCopilot.id}`, { purpose: 'Drafts weekly CEO briefs from verified KPIs (WF-08). [touched by e2e]' }, token);
  record('PATCH ai-team/agents/:id', patchAgent.status === 200 && !!patchAgent.json?.data?.id, `HTTP ${patchAgent.status} ${patchAgent.json?.error?.code ?? ''}`);

  // ── 7. approvals list + decide EXPENSE_APPROVAL → expense flips to APPROVED ──
  const expBefore = await prisma.expense.findFirst({ where: { category: 'SOFTWARE' } });
  const apprList = await api('GET', '/approvals?status=PENDING', undefined, token);
  const pendingApprovals: any[] = apprList.json?.data?.items ?? [];
  const expenseApproval = pendingApprovals.find((a) => a.type === 'EXPENSE_APPROVAL' && a.payload?.expenseId === expBefore?.id);
  record(
    'GET approvals?status=PENDING (seeded EXPENSE_APPROVAL present)',
    apprList.status === 200 && !!expenseApproval,
    `pending=${pendingApprovals.length}, expenseApproval=${!!expenseApproval}`,
  );
  if (expenseApproval) {
    const decide = await api('POST', `/approvals/${expenseApproval.id}/decide`, { decision: 'APPROVED', note: 'e2e decision' }, token);
    const expAfter = await prisma.expense.findFirst({ where: { id: expBefore!.id } });
    record(
      'POST approvals/:id/decide APPROVED → expense status APPROVED',
      okStatus(decide.status) && expAfter?.status === 'APPROVED',
      `HTTP ${decide.status}, expense.status=${expAfter?.status}`,
    );
    const redecide = await api('POST', `/approvals/${expenseApproval.id}/decide`, { decision: 'REJECTED' }, token);
    record('decide again → 409 ALREADY_DECIDED', redecide.status === 409 && redecide.json?.error?.code === 'ALREADY_DECIDED', `HTTP ${redecide.status}, code=${redecide.json?.error?.code}`);
  }

  // ── 8. workflows list + WF-06 trigger ──
  const wfList = await api('GET', '/workflows', undefined, token);
  record('GET workflows (8 definitions)', wfList.status === 200 && (wfList.json?.data?.items?.length ?? 0) === 8, `count=${wfList.json?.data?.items?.length}`);

  const wf06 = await api('POST', '/workflows/WF-06/trigger', { input: { daysAhead: 7 } }, token);
  const wf06Run = wf06.json?.data?.run;
  record(
    'POST workflows/WF-06/trigger → SUCCEEDED with steps',
    okStatus(wf06.status) && wf06Run?.status === 'SUCCEEDED' && (wf06Run?.steps?.length ?? 0) >= 3,
    `status=${wf06Run?.status}, steps=${wf06Run?.steps?.map((s: any) => s.step).join(',')}`,
  );

  // ── 9. WF-07 trigger → INVOICE_REMINDER approval; idempotent repeat ──
  const wf07a = await api('POST', '/workflows/WF-07/trigger', {}, token, { 'X-Idempotency-Key': 'e2e-wf07-1' });
  const wf07aRun = wf07a.json?.data?.run;
  const reminderApproval = await prisma.approval.findFirst({
    where: { type: 'INVOICE_REMINDER', status: 'PENDING', payload: { path: ['number'], equals: 'INV-2025-0001' } },
  });
  record(
    'POST workflows/WF-07/trigger → PENDING INVOICE_REMINDER approval created',
    okStatus(wf07a.status) && wf07aRun?.status === 'SUCCEEDED' && !!reminderApproval,
    `run=${wf07aRun?.status}, approval=${!!reminderApproval}`,
  );
  const wf07b = await api('POST', '/workflows/WF-07/trigger', {}, token, { 'X-Idempotency-Key': 'e2e-wf07-1' });
  record(
    'WF-07 same idempotency key → duplicateOf',
    okStatus(wf07b.status) && wf07b.json?.data?.duplicateOf === true && wf07b.json?.data?.run?.id === wf07aRun?.id,
    `duplicateOf=${wf07b.json?.data?.duplicateOf}, sameRun=${wf07b.json?.data?.run?.id === wf07aRun?.id}`,
  );

  // ── 10. WF-04 suppressed path (lead2 email added to SuppressionList) ──
  const lead2 = await prisma.lead.findFirst({ where: { email: 'omar@gulfretail.example' } });
  await prisma.suppressionList.create({
    data: { organizationId: lead2!.organizationId, email: lead2!.email, reason: 'e2e: suppressed test' },
  });
  const wf04sup = await api('POST', '/workflows/WF-04/trigger', { input: { leadId: lead2!.id } }, token);
  const wf04supRun = wf04sup.json?.data?.run;
  const suppressedStep = (wf04supRun?.steps ?? []).find((s: any) => s.step === 'suppressed');
  const lead2Approvals = await prisma.approval.count({
    where: { type: 'OUTREACH_SEND', payload: { path: ['leadId'], equals: lead2!.id } },
  });
  record(
    'WF-04 suppressed lead → SUCCEEDED, no draft/approval',
    okStatus(wf04sup.status) && wf04supRun?.status === 'SUCCEEDED' && !!suppressedStep && lead2Approvals === 0,
    `run=${wf04supRun?.status}, suppressedStep=${!!suppressedStep}, outreachApprovals=${lead2Approvals}`,
  );

  // ── 11. WF-04 consent path (lead1: contact marketingOptIn=true) → OUTREACH_SEND PENDING + BLOCKED note ──
  const lead1 = await prisma.lead.findFirst({ where: { email: 'mona@acmecairo.example' } });
  const wf04 = await api('POST', '/workflows/WF-04/trigger', { input: { leadId: lead1!.id } }, token);
  const wf04Run = wf04.json?.data?.run;
  const steps: any[] = wf04Run?.steps ?? [];
  const blockedNote = steps.find((s) => /SENDING BLOCKED/.test(s.detail));
  const outreach = await prisma.approval.findFirst({
    where: { type: 'OUTREACH_SEND', status: 'PENDING', payload: { path: ['leadId'], equals: lead1!.id } },
  });
  const lead1After = await prisma.lead.findFirst({ where: { id: lead1!.id } });
  const sentActivities = await prisma.activity.count({
    where: { organizationId: lead1!.organizationId, type: 'EMAIL', outcome: { not: 'DRAFT' }, leadId: lead1!.id },
  });
  record(
    'WF-04 consent lead → OUTREACH_SEND PENDING, BLOCKED note, NOTHING sent',
    okStatus(wf04.status) && wf04Run?.status === 'SUCCEEDED' && !!outreach && !!blockedNote && lead1After?.status !== 'CONTACTED' && sentActivities === 0,
    `run=${wf04Run?.status}, approval=${!!outreach}, blockedNote=${!!blockedNote}, sentEmailActivities=${sentActivities}, leadStatus=${lead1After?.status}`,
  );
  const draftKind = (outreach?.payload as any)?.draft?.kind;
  console.log(`>> WF-04 DRAFT SOURCE FOR WORKLOG: kind=${draftKind}`);
  record(
    'WF-04 draft labeled ai or template (never unlabeled)',
    draftKind === 'ai' || draftKind === 'ai-unparsed' || draftKind === 'template',
    `kind=${draftKind}`,
  );

  // AGENT_ACTION approval (sales-outreach requireApproval=true) → decide APPROVED → run SUCCEEDED
  const agentAction = await prisma.approval.findFirst({
    where: { type: 'AGENT_ACTION', status: 'PENDING' },
    orderBy: { createdAt: 'desc' },
  });
  if (agentAction) {
    const decideAgent = await api('POST', `/approvals/${agentAction.id}/decide`, { decision: 'APPROVED', note: 'e2e' }, token);
    const linkedRunId = (agentAction.payload as any)?.runId;
    const linkedRun = linkedRunId ? await prisma.agentRun.findUnique({ where: { id: linkedRunId } }) : null;
    record(
      'AGENT_ACTION decide APPROVED → linked AgentRun SUCCEEDED',
      okStatus(decideAgent.status) && linkedRun?.status === 'SUCCEEDED',
      `HTTP ${decideAgent.status}, runStatus=${linkedRun?.status}`,
    );
  }

  // ── 12. WF-02 full loop: enqueue PENDING lead-qualifier run → process-pending → lead qualified ──
  await prisma.agentRun.create({
    data: {
      organizationId: lead1!.organizationId,
      agentId: leadQualifier.id,
      status: 'PENDING',
      input: { leadId: lead1!.id } as object,
      triggeredById: null,
    },
  });
  const wf02 = await api('POST', '/workflows/WF-02/trigger', {}, token);
  const lead1Qualified = await prisma.lead.findFirst({ where: { id: lead1!.id } });
  const qualActivity = await prisma.activity.findFirst({ where: { leadId: lead1!.id, subject: 'AI qualification completed' } });
  record(
    'WF-02 drain → lead-qualifier run executed, lead enriched',
    okStatus(wf02.status) && wf02.json?.data?.run?.status === 'SUCCEEDED' && !!qualActivity,
    `processed=${wf02.json?.data?.output?.processed}, leadScore=${lead1Qualified?.score}, aiSummary=${lead1Qualified?.aiSummary?.slice(0, 40) ?? null}`,
  );
  console.log(
    `>> WF-02 QUALIFICATION OUTCOME: leadStatus=${lead1Qualified?.status}, score=${lead1Qualified?.score}, evidenceCount=${Array.isArray(lead1Qualified?.evidence) ? lead1Qualified!.evidence.length : 0}`,
  );
  const pendingRuns = await prisma.agentRun.count({ where: { status: 'PENDING' } });
  record('process-pending drained queue', pendingRuns === 0, `remaining PENDING=${pendingRuns}`);

  // ── 13. WF-01 → DEPENDENCY_MODULE_UNAVAILABLE (crm stub — graceful fallback) ──
  const wf01 = await api('POST', '/workflows/WF-01/trigger', { input: { csv: 'name,email\nA,a@x.com' } }, token);
  record(
    'WF-01 with stub CRM → honest DEPENDENCY_MODULE_UNAVAILABLE',
    okStatus(wf01.status) && wf01.json?.data?.run?.status === 'FAILED' && wf01.json?.data?.run?.error === 'DEPENDENCY_MODULE_UNAVAILABLE',
    `run=${wf01.json?.data?.run?.status}, error=${wf01.json?.data?.run?.error}`,
  );

  // ── 14. WF-08 CEO brief (ai or template) ──
  const wf08 = await api('POST', '/workflows/WF-08/trigger', {}, token);
  const wf08Out = wf08.json?.data?.run?.output ?? {};
  record(
    'WF-08 → SUCCEEDED, brief labeled ai/template',
    okStatus(wf08.status) && wf08.json?.data?.run?.status === 'SUCCEEDED' && ['ai', 'template'].includes(wf08Out?.brief?.kind),
    `briefKind=${wf08Out?.brief?.kind}, kpis=${JSON.stringify(wf08Out?.kpis ?? {}).slice(0, 120)}`,
  );

  // ── 15. WF-05 deal won + not-won paths ──
  const notWonDeal = await prisma.deal.create({
    data: { organizationId: lead1!.organizationId, title: 'Acme phase 2', stage: 'PROPOSAL', valueMinor: 50_000_00, currency: 'EGP', leadId: lead1!.id },
  });
  const wf05a = await api('POST', '/workflows/WF-05/trigger', { input: { dealId: notWonDeal.id } }, token);
  record(
    'WF-05 non-WON deal → FAILED DEAL_NOT_WON',
    okStatus(wf05a.status) && wf05a.json?.data?.run?.status === 'FAILED' && wf05a.json?.data?.run?.error === 'DEAL_NOT_WON',
    `run=${wf05a.json?.data?.run?.status}, error=${wf05a.json?.data?.run?.error}`,
  );
  const wonDeal = await prisma.deal.create({
    data: { organizationId: lead1!.organizationId, title: 'Acme phase 1', stage: 'WON', valueMinor: 120_000_00, currency: 'EGP', leadId: lead1!.id },
  });
  const wf05b = await api('POST', '/workflows/WF-05/trigger', { input: { dealId: wonDeal.id } }, token);
  const wf05bRun = wf05b.json?.data?.run;
  record(
    'WF-05 WON deal → SUCCEEDED with checklist + idempotency default key',
    okStatus(wf05b.status) && wf05bRun?.status === 'SUCCEEDED' && wf05bRun?.idempotencyKey === `wf05:${wonDeal.id}`,
    `run=${wf05bRun?.status}, key=${wf05bRun?.idempotencyKey}`,
  );
  const wf05c = await api('POST', '/workflows/WF-05/trigger', { input: { dealId: wonDeal.id } }, token);
  record(
    'WF-05 repeat → duplicateOf (wf05:dealId key)',
    wf05c.json?.data?.duplicateOf === true,
    `duplicateOf=${wf05c.json?.data?.duplicateOf}`,
  );

  // ── 16. WF-03 → SKIPPED with webhook info ──
  const wf03 = await api('POST', '/workflows/WF-03/trigger', {}, token);
  record(
    'WF-03 trigger → SKIPPED (webhook is the trigger)',
    okStatus(wf03.status) && wf03.json?.data?.run?.status === 'SKIPPED',
    `run=${wf03.json?.data?.run?.status}`,
  );

  // ── 17. marketing: campaign + content pipeline + publish 409 ──
  const camp = await api('POST', '/marketing/campaigns', { name: 'E2E Campaign', channel: 'email', budgetMinor: 10_000_00, currency: 'EGP' }, token);
  record('POST marketing/campaigns', camp.status === 201 && !!camp.json?.data?.id, `HTTP ${camp.status}`);
  const campList = await api('GET', '/marketing/campaigns?page=1', undefined, token);
  record('GET marketing/campaigns', campList.status === 200 && (campList.json?.data?.total ?? 0) >= 1, `total=${campList.json?.data?.total}`);
  const content = await api('POST', '/marketing/content', { title: 'E2E post', channel: 'email', body: 'Hello world' }, token);
  const contentId = content.json?.data?.id;
  const submit = await api('POST', `/marketing/content/${contentId}/submit-review`, undefined, token);
  const approve = await api('POST', `/marketing/content/${contentId}/approve`, undefined, token);
  record(
    'content pipeline DRAFT→IN_REVIEW→APPROVED',
    submit.status === 201 && approve.status === 201 && approve.json?.data?.status === 'APPROVED',
    `submit=${submit.status}, approve=${approve.status}/${approve.json?.data?.status}`,
  );
  const publish = await api('POST', `/marketing/content/${contentId}/publish`, undefined, token);
  record(
    'publish without channel integration → 409 PUBLISHING_NOT_CONFIGURED',
    publish.status === 409 && publish.json?.error?.code === 'PUBLISHING_NOT_CONFIGURED',
    `HTTP ${publish.status}, code=${publish.json?.error?.code}, msg=${publish.json?.error?.message?.slice(0, 60)}`,
  );

  // ── 18. support: create ticket + message + resolve ──
  const ticket = await api('POST', '/support/tickets', { subject: 'E2E: portal login broken', priority: 'HIGH' }, token);
  const ticketData = ticket.json?.data ?? {};
  const ticketNumber: string = ticketData.number ?? '';
  record(
    'POST support/tickets → TCK-{year}-{seq}',
    ticket.status === 201 && /^TCK-\d{4}-\d{3,}$/.test(ticketNumber),
    `HTTP ${ticket.status}, number=${ticketNumber}`,
  );
  const msg = await api('POST', `/support/tickets/${ticketData.id}/messages`, { body: 'Reproduced on staging.', internal: false, authorType: 'USER' }, token);
  record('POST support/tickets/:id/messages', msg.status === 201 && !!msg.json?.data?.id, `HTTP ${msg.status}`);
  const resolve = await api('PATCH', `/support/tickets/${ticketData.id}`, { status: 'RESOLVED' }, token);
  const ticketList = await api('GET', '/support/tickets?status=OPEN', undefined, token);
  record(
    'PATCH ticket RESOLVED + list with openCount',
    resolve.status === 200 && resolve.json?.data?.status === 'RESOLVED' && typeof ticketList.json?.data?.openCount === 'number',
    `HTTP ${resolve.status}, openCount=${ticketList.json?.data?.openCount}`,
  );

  // ── 19. knowledge: create + search + version bump ──
  const doc = await api('POST', '/knowledge/docs', { title: 'E2E Pricing Playbook', category: 'PRICING', body: 'Discounts above 15% need CEO approval.' }, token);
  record('POST knowledge/docs', doc.status === 201 && doc.json?.data?.version === 1, `HTTP ${doc.status}, version=${doc.json?.data?.version}`);
  const docPatch = await api('PATCH', `/knowledge/docs/${doc.json?.data?.id}`, { body: 'Discounts above 10% need CEO approval.' }, token);
  record('PATCH knowledge/docs/:id bumps version', docPatch.status === 200 && docPatch.json?.data?.version === 2, `version=${docPatch.json?.data?.version}`);
  const search = await api('GET', '/knowledge/search?q=discounts', undefined, token);
  record(
    'GET knowledge/search with category counts',
    search.status === 200 && (search.json?.data?.items?.length ?? 0) >= 1 && Array.isArray(search.json?.data?.categories),
    `items=${search.json?.data?.items?.length}, categories=${JSON.stringify(search.json?.data?.categories)}`,
  );

  // ── 20. CEO: strategy, goals progress, decisions ──
  const strategy = await api('GET', '/ceo/strategy', undefined, token);
  record(
    'GET ceo/strategy (vision+mission found from STRATEGY docs)',
    strategy.status === 200 && !!strategy.json?.data?.vision && !!strategy.json?.data?.mission,
    `vision=${!!strategy.json?.data?.vision}, docs=${strategy.json?.data?.docs?.length}`,
  );
  const goal = await api('POST', '/ceo/goals', { title: 'E2E goal', metric: 'QUALIFIED_LEADS', targetCount: 5, period: 'Q1-2026' }, token);
  record('POST ceo/goals', goal.status === 201 && !!goal.json?.data?.id, `HTTP ${goal.status}`);
  const progress = await api('GET', '/ceo/goals/progress', undefined, token);
  const qualGoal = (progress.json?.data?.items ?? []).find((i: any) => i.goal?.metric === 'QUALIFIED_LEADS');
  record(
    'GET ceo/goals/progress computes actual from real data',
    progress.status === 200 && progress.json?.data?.metricsSnapshot && qualGoal && qualGoal.actual?.value === 1,
    `QUALIFIED_LEADS actual=${qualGoal?.actual?.value}, pct=${qualGoal?.pct} (1 qualified lead from WF-02)`,
  );
  const decision = await api('POST', '/ceo/decisions', { title: 'Adopt weekly AI brief', context: 'WF-08 tested', rationale: 'Keeps CEO informed', followUp: 'Review in 2 weeks' }, token);
  record('POST ceo/decisions', decision.status === 201 && !!decision.json?.data?.decidedById, `HTTP ${decision.status}`);

  // ── 21. org scoping sanity: no cross-org leakage (guard rejections) ──
  const noAuth = await api('GET', '/ai-team/agents');
  record('JWT guard on protected routes', noAuth.status === 401, `HTTP ${noAuth.status}`);
  const badAgentRun = await api('POST', `/ai-team/agents/does-not-exist/runs`, { input: {} }, token);
  record('manual run on missing agent → 404 AGENT_NOT_FOUND', badAgentRun.status === 404, `HTTP ${badAgentRun.status}`);
  const missingAgentKey = await api('POST', '/workflows/NOPE-99/trigger', {}, token);
  record('trigger unknown workflow → 404 WORKFLOW_NOT_FOUND', missingAgentKey.status === 404, `HTTP ${missingAgentKey.status}`);
}

main().catch((e) => {
  console.error('E2E crashed:', e);
  process.exit(1);
});
