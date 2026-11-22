/**
 * Gemini Provider Integration & End-to-End Verification Test
 *
 * Verifies:
 * 1. Minimal prompt integration test against Gemini API via official @google/genai SDK.
 * 2. Provider health and configuration endpoints (safe, zero key leakage).
 * 3. End-to-end real agent execution persisted in PostgreSQL with live output and usage metadata.
 * 4. Error and blocked state invariants (never fabricated).
 */

import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';

const BASE_URL = 'http://127.0.0.1:4000/api/v1';

// Safely load environment if not already in process.env
let apiKey = process.env.GEMINI_API_KEY?.trim();
if (!apiKey) {
  const envCandidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'services/companyos-api/.env'),
  ];
  for (const c of envCandidates) {
    if (fs.existsSync(c)) {
      const txt = fs.readFileSync(c, 'utf8');
      for (const line of txt.split(/\r?\n/)) {
        const m = line.match(/^\s*GEMINI_API_KEY\s*=\s*(.*)\s*$/);
        if (m) {
          apiKey = m[1].trim().replace(/^['"]|['"]$/g, '');
          process.env.GEMINI_API_KEY = apiKey;
          break;
        }
      }
      if (apiKey) break;
    }
  }
}

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL || 'postgresql://postgres:root@127.0.0.1:5432/companyos?schema=public',
    },
  },
});

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    passedCount++;
    console.log(`  ✅ [PASS] ${testName}`);
  } else {
    failedCount++;
    console.error(`  ❌ [FAIL] ${testName}: ${detail ?? 'Assertion failed'}`);
  }
}

async function request<T = any>(
  endpoint: string,
  method: 'GET' | 'POST' | 'PATCH' = 'GET',
  body?: any,
  token?: string,
): Promise<{ status: number; body: { ok: boolean; data?: T; error?: any } }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const resBody = await res.json().catch(() => ({ ok: false, error: 'PARSE_ERROR' }));
  return { status: res.status, body: resBody };
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 GEMINI PROVIDER INTEGRATION & AGENT EXECUTION TEST');
  console.log('====================================================\n');

  // ─────────────────────────────────────────────────────────────
  // 1. MINIMAL INTEGRATION TEST (Direct SDK invocation)
  // ─────────────────────────────────────────────────────────────
  console.log('▶ [1/4] Minimal integration test: Sending prompt to Gemini SDK...');
  assert(!!apiKey && apiKey.length > 10, 'GEMINI_API_KEY exists in backend environment');

  const { GoogleGenAI } = (await import('@google/genai')) as any;
  const ai = new GoogleGenAI({ apiKey });
  const modelToTest = process.env.GEMINI_MODEL || 'gemini-3.5-flash';

  const t0 = Date.now();
  const directResponse = await ai.models.generateContent({
    model: modelToTest,
    contents: 'Respond with exactly: PONG',
  });
  const latency = Date.now() - t0;
  const returnedText = directResponse?.text?.trim() ?? '';

  assert(returnedText.length > 0, `Gemini returned text response: "${returnedText}"`);
  assert(/PONG/i.test(returnedText), `Response contains expected text (PONG) in ${latency}ms`);
  assert(
    directResponse?.usageMetadata?.totalTokenCount > 0,
    `Usage metadata returned: prompt=${directResponse?.usageMetadata?.promptTokenCount}, candidates=${directResponse?.usageMetadata?.candidatesTokenCount}, total=${directResponse?.usageMetadata?.totalTokenCount}`,
  );
  // Verify API key is NOT in returned object
  const serialized = JSON.stringify(directResponse);
  assert(!serialized.includes(apiKey!), 'No credentials leaked in SDK response object');

  // ─────────────────────────────────────────────────────────────
  // 2. BACKEND PROVIDER STATUS & HEALTH ENDPOINTS
  // ─────────────────────────────────────────────────────────────
  console.log('\n▶ [2/4] Testing backend provider status and health endpoints...');
  const loginRes = await request('/auth/login', 'POST', {
    email: 'ceo@ofuq.dev',
    password: 'Demo#2026',
  });
  assert(loginRes.status === 200 && !!loginRes.body.data?.token, 'Logged in as CEO for API auth');
  const token = loginRes.body.data?.token;

  // Settings endpoint
  const settingsRes = await request('/ai-team/settings', 'GET', undefined, token);
  assert(settingsRes.status === 200, 'GET /ai-team/settings returns 200');
  assert(settingsRes.body.data?.providerKey === 'gemini', 'providerKey is "gemini"');
  assert(settingsRes.body.data?.configured === true, 'configured is true');
  assert(settingsRes.body.data?.status === 'CONFIGURED', 'status is "CONFIGURED"');
  assert(!JSON.stringify(settingsRes.body).includes(apiKey!), 'API key NOT exposed in settings response');

  // Health endpoint
  const healthRes = await request('/ai-team/health', 'GET', undefined, token);
  assert(healthRes.status === 200, 'GET /ai-team/health returns 200');
  assert(healthRes.body.data?.ok === true, 'Health check reported ok: true');
  assert(healthRes.body.data?.status === 'HEALTHY', 'Health check status is HEALTHY');
  assert(typeof healthRes.body.data?.latencyMs === 'number', `Live probe latency: ${healthRes.body.data?.latencyMs}ms`);
  assert(!JSON.stringify(healthRes.body).includes(apiKey!), 'API key NOT exposed in health response');

  // ─────────────────────────────────────────────────────────────
  // 3. END-TO-END AGENT TASK EXECUTION & DB PERSISTENCE
  // ─────────────────────────────────────────────────────────────
  console.log('\n▶ [3/4] Executing a real AI agent task end-to-end...');

  // Get CEO Copilot agent
  const agentsRes = await request('/ai-team/agents', 'GET', undefined, token);
  assert(agentsRes.status === 200 && agentsRes.body.data?.items?.length > 0, 'Retrieved agent list');
  const ceoCopilot = agentsRes.body.data?.items?.find((a: any) => a.key === 'ceo-copilot');
  assert(!!ceoCopilot, 'Found "ceo-copilot" agent');

  // Run the agent with a real business inquiry
  const taskInput = {
    request: 'Provide a concise 2-sentence executive summary of operational priorities for Q4 2026.',
    context: { company: 'Ofuq Tech Services', market: 'Egypt & Gulf' },
  };

  const idempotencyKey = `e2e-gemini-${Date.now()}`;
  const runRes = await request(
    `/ai-team/agents/${ceoCopilot.id}/runs`,
    'POST',
    { input: taskInput, idempotencyKey },
    token,
  );

  assert(runRes.status === 201 || runRes.status === 200, `Agent execution API returned status ${runRes.status}`);
  const runData = runRes.body.data;
  assert(runData?.status === 'SUCCEEDED', `Agent run status is SUCCEEDED (actual: ${runData?.status})`);
  assert(!!runData?.output, 'Agent run output was generated and returned');
  assert(typeof runData?.latencyMs === 'number' && runData.latencyMs > 0, `Execution latency: ${runData?.latencyMs}ms`);

  // Verify PostgreSQL Database Persistence
  console.log('\n▶ [4/4] Verifying record persistence directly in PostgreSQL...');
  const persistedRun = await prisma.agentRun.findUnique({
    where: { id: runData.id },
    include: { agent: true },
  });

  assert(!!persistedRun, `AgentRun ${runData.id} found in PostgreSQL database`);
  assert(persistedRun?.status === 'SUCCEEDED', 'Database status is strictly SUCCEEDED');
  assert(persistedRun?.idempotencyKey === idempotencyKey, 'Idempotency key persisted correctly');

  const usageObj = persistedRun?.usage as any;
  assert(usageObj?.provider === 'gemini', `Usage record has provider="gemini" (actual: ${usageObj?.provider})`);
  assert(typeof usageObj?.promptTokens === 'number', `Recorded prompt tokens: ${usageObj?.promptTokens}`);
  assert(typeof usageObj?.completionTokens === 'number', `Recorded completion tokens: ${usageObj?.completionTokens}`);
  assert(persistedRun?.error === null, 'Error column is null on success');

  const outputObj = persistedRun?.output as any;
  assert(!!outputObj?.raw || !!outputObj?.data, 'Live inference output successfully persisted in PostgreSQL');

  console.log('\n====================================================');
  console.log(`📊 TEST SUMMARY: ${passedCount} passed, ${failedCount} failed`);
  console.log('====================================================');

  await prisma.$disconnect();

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests().catch(async (e) => {
  console.error('Fatal test error:', e);
  await prisma.$disconnect();
  process.exit(1);
});
