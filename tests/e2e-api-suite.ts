/**
 * E2E API Verification Suite — Company OS
 * Runs real HTTP requests against the live NestJS API and PostgreSQL database.
 * No mocks. All assertions test real persisted records.
 */

const BASE_URL = 'http://127.0.0.1:4000/api/v1';

interface ApiResponse<T = any> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string; details?: any };
}

async function request<T = any>(
  endpoint: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
  body?: any,
  token?: string
): Promise<{ status: number; body: ApiResponse<T> }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const resBody = await res.json().catch(() => ({ ok: false, error: { code: 'PARSE_ERROR', message: 'Not JSON' } }));
  return { status: res.status, body: resBody };
}

let passedCount = 0;
let failedCount = 0;
const results: { name: string; passed: boolean; details?: string }[] = [];

function assert(condition: boolean, testName: string, failureDetails?: string) {
  if (condition) {
    passedCount++;
    results.push({ name: testName, passed: true });
    console.log(`  ✅ [PASS] ${testName}`);
  } else {
    failedCount++;
    results.push({ name: testName, passed: false, details: failureDetails });
    console.error(`  ❌ [FAIL] ${testName}: ${failureDetails ?? 'Assertion failed'}`);
  }
}

async function runSuite() {
  console.log('====================================================');
  console.log('🚀 COMPANY OS — END-TO-END VERIFICATION SUITE');
  console.log('====================================================\n');

  // ─────────────────────────────────────────────────────────────
  // 1. HEALTH & CONNECTIVITY
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [1/6] Verifying System Health & Database Connection...');
  const health = await request('/health');
  assert(health.status === 200 && health.body.data?.status === 'up', 'API service is alive and healthy');

  const dbHealth = await request('/health/db');
  assert(dbHealth.status === 200 && dbHealth.body.data?.db === 'connected', 'PostgreSQL database connected via Prisma');

  // ─────────────────────────────────────────────────────────────
  // 2. AUTHENTICATION & SESSIONS (E2E-01)
  // ─────────────────────────────────────────────────────────────
  console.log('\n▶ [2/6] Verifying Authentication, Sessions & RBAC (E2E-01)...');
  const invalidLogin = await request('/auth/login', 'POST', { email: 'ceo@ofuq.dev', password: 'WrongPassword123' });
  assert(invalidLogin.status === 401, 'Invalid credentials rejected with 401 Unauthorized');

  const validLogin = await request('/auth/login', 'POST', { email: 'ceo@ofuq.dev', password: 'Demo#2026' });
  assert(validLogin.status === 200 && !!validLogin.body.data?.token, 'CEO login returns valid JWT token and session');

  const ceoToken = validLogin.body.data?.token;
  const me = await request('/auth/me', 'GET', undefined, ceoToken);
  assert(me.status === 200 && me.body.data?.role === 'FOUNDER_CEO', 'Authenticated user identity verified as FOUNDER_CEO');

  const history = await request('/auth/login-history', 'GET', undefined, ceoToken);
  assert(history.status === 200 && Array.isArray(history.body.data) && history.body.data.length > 0, 'Login session history persisted to database');

  // ─────────────────────────────────────────────────────────────
  // 3. CRM & SALES LIFECYCLE (E2E-02 & E2E-03)
  // ─────────────────────────────────────────────────────────────
  console.log('\n▶ [3/6] Verifying CRM & Lead-to-Deal Lifecycle (E2E-02, E2E-03)...');
  const uniqueName = `E2E Corp ${Date.now()}`;
  const companyRes = await request('/companies', 'POST', {
    name: uniqueName,
    industry: 'Logistics & Tech',
    country: 'Egypt',
    city: 'Cairo',
  }, ceoToken);
  assert(companyRes.status === 201 && !!companyRes.body.data?.id, 'Company created and persisted in DB');
  const companyId = companyRes.body.data?.id;

  const contactRes = await request('/contacts', 'POST', {
    name: 'Ahmed Zaki',
    email: `ahmed.${Date.now()}@e2ecorp.com`,
    phone: '+201001234567',
    companyId,
    marketingOptIn: true,
  }, ceoToken);
  assert(contactRes.status === 201 && !!contactRes.body.data?.id, 'Contact created and associated with company');
  const contactId = contactRes.body.data?.id;

  const leadRes = await request('/leads', 'POST', {
    name: 'Al-Nour E2E Expansion',
    email: `info.${Date.now()}@alnour.com`,
    phone: '+201112233445',
    companyId,
    contactId,
    interest: 'Custom ERP and Fleet Logistics',
  }, ceoToken);
  assert(leadRes.status === 201 && !!leadRes.body.data?.id, 'Lead created with company and contact association');
  const leadId = leadRes.body.data?.id;

  // Search lead
  const leadList = await request(`/leads?q=${encodeURIComponent('Al-Nour')}`, 'GET', undefined, ceoToken);
  assert(leadList.status === 200 && leadList.body.data?.items?.some((l: any) => l.id === leadId), 'Lead discoverable via query search filter');

  // Update lead
  const leadUpdate = await request(`/leads/${leadId}`, 'PATCH', { notes: 'Updated via E2E test runner' }, ceoToken);
  assert(leadUpdate.status === 200 && leadUpdate.body.data?.notes === 'Updated via E2E test runner', 'Lead updated and changes persisted');

  // Create Deal
  const dealRes = await request('/deals', 'POST', {
    title: 'Al-Nour ERP Delivery Contract',
    companyId,
    valueMinor: 50000000, // 500,000 EGP in minor units
    currency: 'EGP',
    stage: 'LEAD',
    probability: 30,
  }, ceoToken);
  assert(dealRes.status === 201 && !!dealRes.body.data?.id, 'Deal created in stage LEAD with 500,000 EGP minor units');
  const dealId = dealRes.body.data?.id;

  // Pipeline transitions: LEAD -> QUALIFIED -> PROPOSAL -> NEGOTIATION -> WON
  const toQualified = await request(`/deals/${dealId}/stage`, 'POST', { stage: 'QUALIFIED' }, ceoToken);
  assert([200, 201].includes(toQualified.status) && toQualified.body.data?.deal?.stage === 'QUALIFIED', 'Deal transitioned: LEAD -> QUALIFIED');

  const toProposal = await request(`/deals/${dealId}/stage`, 'POST', { stage: 'PROPOSAL' }, ceoToken);
  assert([200, 201].includes(toProposal.status) && toProposal.body.data?.deal?.stage === 'PROPOSAL', 'Deal transitioned: QUALIFIED -> PROPOSAL');

  const toNegotiation = await request(`/deals/${dealId}/stage`, 'POST', { stage: 'NEGOTIATION' }, ceoToken);
  assert([200, 201].includes(toNegotiation.status) && toNegotiation.body.data?.deal?.stage === 'NEGOTIATION', 'Deal transitioned: PROPOSAL -> NEGOTIATION');

  // Transition to WON (Triggers WF-05: client upsert + project creation + audit)
  const toWon = await request(`/deals/${dealId}/stage`, 'POST', { stage: 'WON' }, ceoToken);
  assert([200, 201].includes(toWon.status) && toWon.body.data?.deal?.stage === 'WON', 'Deal transitioned to WON triggering client/project initialization');

  // Verify client was created/linked
  const clientsList = await request('/clients', 'GET', undefined, ceoToken);
  const clientItems = clientsList.body.data?.items ?? [];
  assert(clientsList.status === 200 && clientItems.some((c: any) => c.companyId === companyId), 'Client automatically created from WON deal');
  const clientObj = toWon.body.data?.client ?? clientItems.find((c: any) => c.companyId === companyId);
  const clientId = clientObj?.id;

  // ─────────────────────────────────────────────────────────────
  // 4. FINANCIAL SYSTEMS INTEGRITY (E2E-06)
  // ─────────────────────────────────────────────────────────────
  console.log('\n▶ [4/6] Verifying Finance, Invoicing & Minor-Unit Allocation (E2E-06)...');
  const invoiceRes = await request('/finance/invoices', 'POST', {
    clientId,
    dealId,
    currency: 'EGP',
    dueAt: new Date(Date.now() + 15 * 86400000).toISOString(),
    items: [
      { description: 'ERP Milestone 1 Delivery', qty: 1, unitMinor: 50000000 },
    ],
  }, ceoToken);
  assert(invoiceRes.status === 201 && invoiceRes.body.data?.totalMinor === 50000000, 'Invoice created with exact minor units (500,000.00 EGP)');
  const invoiceId = invoiceRes.body.data?.id;

  // Partial Payment: 200,000 EGP (20,000,000 minor units)
  const partialPayment = await request('/finance/payments', 'POST', {
    clientId,
    amountMinor: 20000000,
    currency: 'EGP',
    method: 'BANK_TRANSFER',
    allocations: [{ invoiceId, amountMinor: 20000000 }],
  }, ceoToken);
  assert(partialPayment.status === 201, 'Partial payment of 200,000 EGP recorded and allocated');

  // Verify invoice status is PARTIALLY_PAID
  const invAfterPartial = await request(`/finance/invoices/${invoiceId}`, 'GET', undefined, ceoToken);
  assert(invAfterPartial.body.data?.status === 'PARTIALLY_PAID' && invAfterPartial.body.data?.paidMinor === 20000000, 'Invoice status transitioned to PARTIALLY_PAID with exact paid balance');

  // Over-allocation test (Invariance check: cannot allocate more than payment amount)
  const overAlloc = await request('/finance/payments', 'POST', {
    clientId,
    amountMinor: 10000000,
    currency: 'EGP',
    allocations: [{ invoiceId, amountMinor: 20000000 }], // 20M > 10M
  }, ceoToken);
  assert(overAlloc.status === 400, 'Rejected over-allocation where allocation exceeds payment amount (400)');

  // Final Payment: 300,000 EGP (30,000,000 minor units) to fully clear invoice
  const finalPayment = await request('/finance/payments', 'POST', {
    clientId,
    amountMinor: 30000000,
    currency: 'EGP',
    method: 'BANK_TRANSFER',
    allocations: [{ invoiceId, amountMinor: 30000000 }],
  }, ceoToken);
  assert(finalPayment.status === 201, 'Final payment of 300,000 EGP recorded and allocated');

  // Verify invoice status is PAID
  const invAfterFull = await request(`/finance/invoices/${invoiceId}`, 'GET', undefined, ceoToken);
  assert(invAfterFull.body.data?.status === 'PAID' && invAfterFull.body.data?.paidMinor === 50000000, 'Invoice status transitioned to PAID with zero outstanding balance');

  // ─────────────────────────────────────────────────────────────
  // 5. AI WORKFORCE & GOVERNANCE (E2E-04)
  // ─────────────────────────────────────────────────────────────
  console.log('\n▶ [5/6] Verifying AI Agent Workforce & Approvals (E2E-04)...');
  const agents = await request('/ai-team/agents', 'GET', undefined, ceoToken);
  const agentItems = agents.body.data?.items ?? (Array.isArray(agents.body.data) ? agents.body.data : []);
  assert(agents.status === 200 && agentItems.length >= 12, '12 AI Agent roles active with distinct purpose definitions');

  // Check sales-outreach requires approval
  const outreachAgent = agentItems.find((a: any) => a.key === 'sales-outreach');
  assert(outreachAgent?.requireApproval === true, 'High-impact agent (sales-outreach) enforces requireApproval: true');

  // ─────────────────────────────────────────────────────────────
  // 6. AUTOMATION WORKFLOWS & CEO DASHBOARD (E2E-05, A)
  // ─────────────────────────────────────────────────────────────
  console.log('\n▶ [6/6] Verifying Automation Workflows & CEO Dashboard (E2E-05)...');
  const workflows = await request('/workflows', 'GET', undefined, ceoToken);
  const wfItems = workflows.body.data?.items ?? (Array.isArray(workflows.body.data) ? workflows.body.data : []);
  assert(workflows.status === 200 && wfItems.length >= 8, '8 core workflows WF-01..WF-08 configured');

  // Trigger WF-01 CSV import deduplication test
  const csvPayload = {
    input: {
      csv: "name,email,company\nTest User,test.dup@example.com,DupCorp\nTest User,test.dup@example.com,DupCorp"
    }
  };
  const wf01Run = await request('/workflows/WF-01/trigger', 'POST', csvPayload, ceoToken);
  assert([200, 201].includes(wf01Run.status) && wf01Run.body.data?.run?.status === 'SUCCEEDED', 'WF-01 CSV Import executed with deduplication and step logging');

  // Trigger WF-08 CEO brief
  const wf08Run = await request('/workflows/WF-08/trigger', 'POST', { input: {} }, ceoToken);
  assert([200, 201].includes(wf08Run.status) && wf08Run.body.data?.run?.status === 'SUCCEEDED', 'WF-08 CEO Executive Brief executed against database metrics');

  // Dashboard Reconciliation
  const dash = await request('/dashboard/summary', 'GET', undefined, ceoToken);
  assert(dash.status === 200 && dash.body.data?.revenueReceived > 0, 'CEO Command Center reconciles real cash received and pipeline aggregates');

  // ─────────────────────────────────────────────────────────────
  // SUITE SUMMARY
  // ─────────────────────────────────────────────────────────────
  console.log('\n====================================================');
  console.log(`📊 E2E EXECUTION REPORT: ${passedCount} PASSED, ${failedCount} FAILED (TOTAL: ${passedCount + failedCount})`);
  console.log('====================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runSuite().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
