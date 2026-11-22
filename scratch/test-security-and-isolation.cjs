/*
 * Security, quota & tenant-isolation verification (mission sections 2, 3, 6).
 * Uses the REAL compiled dist + REAL PostgreSQL. No Gemini/provider network calls.
 * Only fixtures created by THIS file are cleaned up.
 */
const path = require('path');
const ROOT = 'c:\\Users\\ibrah\\Downloads\\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6';
const DIST = path.join(ROOT, 'services', 'companyos-api', 'dist');
const API_NM = path.join(ROOT, 'services', 'companyos-api', 'node_modules');
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:root@127.0.0.1:5432/companyos';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'coos-dev-secret-3f8a1c-change-in-production';

require(path.join(API_NM, 'reflect-metadata'));
const { PrismaClient } = require(path.join(API_NM, '@prisma/client'));
const prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });

const pe = require(path.join(DIST, 'common/provider-error.js'));
const { ToolRegistryService } = require(path.join(DIST, 'modules/workflows/tools/tool-registry.service.js'));
const { WorkflowPlannerService } = require(path.join(DIST, 'modules/workflows/workflow-planner.service.js'));
const { WorkflowEngineService } = require(path.join(DIST, 'modules/workflows/workflow-engine.service.js'));

const API = 'http://127.0.0.1:4000/api/v1';
let pass = 0, fail = 0;
function assert(cond, name, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name} ${detail ? '— ' + detail : ''}`); }
}
function throwsCode(fn, code) {
  try { fn(); return { ok: false, got: 'no-throw' }; }
  catch (e) { return { ok: e.code === code, got: e.code || e.message }; }
}

const baseTask = () => ({
  taskKey: 't1', title: 'Research', agentKey: 'market-research', toolKey: 'research_retrieval',
  dependsOn: [], input: {}, riskCategory: 'INTERNAL_SAFE', completionCriteria: 'report', reviewCriteria: 'quality',
});
const basePlan = (tasks) => ({ goal: 'campaign', deliverables: ['report'], assumptions: [], externalActions: [], approvalRequired: true, tasks });

// ── fake tools to exercise the REAL registry authz code without provider/DB ──
const fakeTool = (over) => ({
  name: 'fake', description: '', version: '1', riskCategory: 'INTERNAL_SAFE', requiredPermissions: ['x:read'],
  isConfigured: async () => ({ configured: true }),
  execute: async () => ({ success: true, status: 'SUCCEEDED', summary: 'ok', data: {} }),
  ...over,
});

(async () => {
  // ══════════════════════════ §2 PROVIDER ERROR CLASSIFICATION ══════════════════════════
  console.log('--- §2 Provider error classification (auth vs invalid-model vs quota vs transient vs empty) ---');
  assert(pe.classifyProviderError('PROVIDER_QUOTA_EXHAUSTED|retryAfterMs=49123000: 429 RESOURCE_EXHAUSTED').kind === 'QUOTA', 'quota classified from stamp');
  assert(pe.classifyProviderError('429 RESOURCE_EXHAUSTED: quota exceeded').kind === 'QUOTA', 'quota classified from 429 text');
  assert(pe.classifyProviderError('Timeout after 25000ms waiting for Gemini').kind === 'TRANSIENT', 'timeout classified transient');
  assert(pe.classifyProviderError('503 The model is overloaded').kind === 'TRANSIENT', '503 capacity classified transient');
  assert(pe.classifyProviderError('PROVIDER_BLOCKED: Gemini API key rejected: 403 PERMISSION_DENIED').kind === 'AUTH', 'auth rejection classified AUTH');
  assert(pe.classifyProviderError('404 NOT_FOUND: Model gemini-9 was not found').kind === 'INVALID_MODEL', 'invalid model classified');
  assert(pe.classifyProviderError('PROVIDER_EMPTY_RESPONSE: model returned no text (finishReason: MAX_TOKENS)').kind === 'EMPTY', 'empty response classified EMPTY (not success)');
  assert(pe.classifyProviderError('BLOCKED: IMAGE_GEN_API_KEY missing').kind === 'CONFIG', 'missing config classified CONFIG');

  console.log('--- §2 Credible retry-window parsing (no blind re-polling) ---');
  assert(pe.parseRetryAfterMs('Please retry in 13h38m') === 13 * 3600000 + 38 * 60000, 'parses h+m retry window', String(pe.parseRetryAfterMs('Please retry in 13h38m')));
  assert(pe.parseRetryAfterMs('Please retry in 2m30s') === 150000, 'parses m+s retry window', String(pe.parseRetryAfterMs('Please retry in 2m30s')));
  assert(pe.parseRetryAfterMs('PROVIDER_QUOTA_EXHAUSTED|retryAfterMs=49123000: x') === 49123000, 'prefers stamped retry window');
  assert(pe.parseRetryAfterMs('no timing here') === undefined, 'no bogus retry time when none present');

  console.log('--- §2 Quota-aware scheduling (WAITING_FOR_PROVIDER, bounded, non-retryable fails fast) ---');
  const decide = WorkflowEngineService.prototype['providerRetryDecision'];
  assert(typeof decide === 'function', 'providerRetryDecision exists on engine');
  let d = decide.call(null, { retryCount: 0, maxRetries: 2 }, 'QUOTA', 1000);
  assert(d.status === 'WAITING_FOR_PROVIDER' && d.nextAttemptAt instanceof Date, 'quota → WAITING_FOR_PROVIDER', JSON.stringify(d.status));
  d = decide.call(null, { retryCount: 0, maxRetries: 2 }, 'QUOTA', undefined);
  const defaultWait = d.nextAttemptAt ? (d.nextAttemptAt.getTime() - Date.now()) : 0;
  assert(d.status === 'WAITING_FOR_PROVIDER' && defaultWait > 60000, 'quota w/o hint waits a conservative interval (not seconds)', String(Math.round(defaultWait / 1000)));
  d = decide.call(null, { retryCount: 2, maxRetries: 2 }, 'QUOTA', 1000);
  assert(d.status === 'FAILED', 'quota retry budget is bounded (cannot poll forever)');
  d = decide.call(null, { retryCount: 0, maxRetries: 2 }, 'AUTH');
  assert(d.status === 'FAILED', 'auth error fails fast (non-retryable)');
  d = decide.call(null, { retryCount: 0, maxRetries: 2 }, 'INVALID_MODEL');
  assert(d.status === 'FAILED', 'invalid model fails fast (no model-switch quota bypass)');
  d = decide.call(null, { retryCount: 0, maxRetries: 2 }, 'TRANSIENT');
  assert(d.status === 'PENDING', 'genuine transient retries with backoff');

  // ══════════════════════════ §3 REGISTRY SERVER-SIDE AUTHZ ══════════════════════════
  console.log('--- §3 Tool permissions are enforced server-side and cannot be widened by plans ---');
  const reg = new ToolRegistryService();
  reg.register(fakeTool({ key: 'fake_safe' }));
  reg.register(fakeTool({ key: 'fake_ext', riskCategory: 'EXTERNAL_ACTION', requiredPermissions: ['y:send'], execute: async () => ({ success: true, status: 'SUCCEEDED', summary: 'ok', data: {} }) }));
  const ctx = (over = {}) => ({ organizationId: 'o', workflowRunId: 'r', taskId: 't', agentKey: 'a', permissions: [], ...over });

  let res = await reg.execute('fake_safe', {}, ctx({ permissions: [] }));
  assert(res.status === 'FAILED' && /PERMISSION_DENIED/.test(res.error || ''), 'missing permission denies execution', res.error);
  res = await reg.execute('fake_safe', {}, ctx({ permissions: ['*'] }));
  assert(res.status === 'FAILED', "wildcard '*' does NOT widen past declared permission", res.status);
  res = await reg.execute('fake_safe', {}, ctx({ permissions: ['x:read'] }));
  assert(res.status === 'SUCCEEDED', 'exact declared permission allows execution');
  res = await reg.execute('ghost_tool', {}, ctx({ permissions: ['*'] }));
  assert(res.status === 'FAILED' && /not registered|not found/i.test((res.error || '') + (res.summary || '')), 'unregistered tool refused');
  res = await reg.execute('fake_ext', {}, ctx({ permissions: ['y:send'], approvalGranted: false }));
  assert(res.status === 'BLOCKED' && /AWAITING_APPROVAL/.test(res.error || ''), 'external action blocked without approval', res.status);
  res = await reg.execute('fake_ext', {}, ctx({ permissions: ['y:send'], approvalGranted: true }));
  assert(res.status === 'SUCCEEDED', 'external action proceeds once approval granted');

  console.log('--- §3 Planner output can never widen permissions or inject code ---');
  const psvc = new WorkflowPlannerService({}, {}, {});
  let r = throwsCode(() => psvc.validateDto(basePlan([{ ...baseTask(), riskCategory: 'ALL_ACCESS' }])), 'PLAN_SCHEMA_INVALID');
  assert(r.ok, 'unknown risk category rejected', r.got);
  r = throwsCode(() => psvc.validateDto(basePlan([{ ...baseTask(), toolKey: 'x'.repeat(200) }])), 'PLAN_SCHEMA_INVALID');
  assert(r.ok, 'oversized toolKey rejected', r.got);
  r = throwsCode(() => psvc.validateDto(basePlan([{ ...baseTask(), input: { q: 'DROP TABLE users;' } }])), 'PLAN_UNSAFE_INPUT');
  assert(r.ok, 'SQL payload rejected', r.got);
  try { psvc.validateDto(basePlan([baseTask()])); assert(true, 'valid plan accepted'); }
  catch (e) { assert(false, 'valid plan accepted', e.message); }

  // ══════════════════════════ §3 FAILURE PROPAGATION + MISSING PREREQ (real PG) ══════════════════════════
  console.log('--- §3 Missing-prerequisite failure propagation (real engine.advanceRun) ---');
  const orgA = await prisma.organization.findFirst();
  const wfA = await prisma.workflow.findFirst({ where: { organizationId: orgA.id } })
    || await prisma.workflow.create({ data: { organizationId: orgA.id, key: 'ISO-WF-A-' + Date.now(), name: 'ISO test wf', enabled: true } });
  const propRun = await prisma.workflowRun.create({
    data: { organizationId: orgA.id, workflowId: wfA.id, trigger: 'ISO-propagation', status: 'RUNNING', steps: [], input: {} },
  });
  const taskA = await prisma.workflowTask.create({ data: { organizationId: orgA.id, workflowRunId: propRun.id, taskKey: 'a', title: 'A', agentKey: 'market-research', toolKey: 'research_retrieval', status: 'FAILED', error: 'PROVIDER_QUOTA_EXHAUSTED: 429' } });
  await prisma.workflowTask.create({ data: { organizationId: orgA.id, workflowRunId: propRun.id, taskKey: 'b', title: 'B', agentKey: 'marketing-agent', toolKey: 'campaign_planner', status: 'PENDING', dependsOn: ['a'] } });
  const engine = new WorkflowEngineService(prisma, {}, reg, {}, {});
  await engine.advanceRun(propRun.id);
  const b = await prisma.workflowTask.findFirst({ where: { workflowRunId: propRun.id, taskKey: 'b' } });
  assert(b.status === 'CANCELLED' && /Prerequisite failed: a/.test(b.error || ''), 'dependent of failed task is CANCELLED', `${b.status}/${b.error}`);
  const propRunFresh = await prisma.workflowRun.findUnique({ where: { id: propRun.id } });
  assert(propRunFresh.status === 'FAILED', 'run with hard failure finalizes FAILED (never false SUCCEEDED)', propRunFresh.status);

  console.log('--- §2 Quota-parked task keeps run RUNNING (clean stop, no busy re-poll) ---');
  const waitRun = await prisma.workflowRun.create({
    data: { organizationId: orgA.id, workflowId: wfA.id, trigger: 'ISO-waiting', status: 'RUNNING', steps: [], input: {} },
  });
  const future = new Date(Date.now() + 30 * 60000);
  await prisma.workflowTask.create({ data: { organizationId: orgA.id, workflowRunId: waitRun.id, taskKey: 'research', title: 'R', agentKey: 'market-research', toolKey: 'research_retrieval', status: 'WAITING_FOR_PROVIDER', nextAttemptAt: future } });
  await prisma.workflowTask.create({ data: { organizationId: orgA.id, workflowRunId: waitRun.id, taskKey: 'strategy', title: 'S', agentKey: 'marketing-agent', toolKey: 'campaign_planner', status: 'PENDING', dependsOn: ['research'] } });
  await engine.advanceRun(waitRun.id);
  const waitRunFresh = await prisma.workflowRun.findUnique({ where: { id: waitRun.id } });
  const strategyTask = await prisma.workflowTask.findFirst({ where: { workflowRunId: waitRun.id, taskKey: 'strategy' } });
  assert(waitRunFresh.status === 'RUNNING', 'quota-blocked run stays RUNNING (does not finalize or false-succeed)', waitRunFresh.status);
  assert(strategyTask.status === 'PENDING', 'dependent waits (not run, not cancelled) while provider pending', strategyTask.status);

  // ══════════════════════════ §6 TWO-ORGANIZATION ISOLATION (HTTP) ══════════════════════════
  console.log('--- §6 Organization isolation: org A cannot touch org B work/task/approval/artifact ---');
  const ts = Date.now();
  const orgB = await prisma.organization.create({ data: { name: `ISO-ORG-B-${ts}` } });
  const wfB = await prisma.workflow.create({ data: { organizationId: orgB.id, key: 'ISO-WF-B', name: 'B wf', enabled: true } });
  const runB = await prisma.workflowRun.create({ data: { organizationId: orgB.id, workflowId: wfB.id, trigger: 'ISO-B', status: 'RUNNING', steps: [], input: {} } });
  await prisma.workflowTask.create({ data: { organizationId: orgB.id, workflowRunId: runB.id, taskKey: 'a', title: 'B task', agentKey: 'market-research', toolKey: 'research_retrieval' } });
  const apprB = await prisma.approval.create({ data: { organizationId: orgB.id, type: 'WORKFLOW_STEP', title: 'B approval', status: 'PENDING', workflowRunId: runB.id, payload: {} } });
  const artB = await prisma.artifact.create({ data: { organizationId: orgB.id, workflowRunId: runB.id, title: 'B artifact', filename: 'b.md', mimeType: 'text/markdown', sizeBytes: 3, storagePath: 'none', sha256: 'a'.repeat(64), version: 1, content: '# b' } });

  const loginA = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'ceo@ofuq.dev', password: 'Demo#2026' }) }).then((x) => x.json());
  const tokenA = loginA?.data?.token ?? loginA?.data?.accessToken;
  assert(!!tokenA, 'org A CEO login');
  const H = { Authorization: `Bearer ${tokenA}` };

  // positive control: A's own run is reachable (proves probes aren't blanket-failing)
  let okOwn = 200;
  const aRun = await prisma.workflowRun.findFirst({ where: { organizationId: orgA.id, status: { not: 'RUNNING' } } }) || await prisma.workflowRun.findFirst({ where: { organizationId: orgA.id } });
  if (aRun) { const rr = await fetch(`${API}/workflows/runs/${aRun.id}`, { headers: H }); okOwn = rr.status; }
  assert(okOwn === 200, 'control: org A reads its OWN run (200)', String(okOwn));

  const p1 = await fetch(`${API}/workflows/runs/${runB.id}`, { headers: H });
  assert(p1.status === 404, 'A cannot READ B run by direct ID', String(p1.status));
  const p2 = await fetch(`${API}/workflows/runs/${runB.id}/cancel`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: '{}' });
  assert(p2.status === 404, 'A cannot UPDATE/EXECUTE B run (cancel)', String(p2.status));
  const p3 = await fetch(`${API}/workflows/artifacts/${artB.id}`, { headers: H });
  assert(p3.status === 404, 'A cannot DOWNLOAD B artifact', String(p3.status));
  const p4 = await fetch(`${API}/workflows/runs/${runB.id}/artifacts`, { headers: H });
  const p4body = await p4.json().catch(() => ({}));
  const p4list = Array.isArray(p4body?.data) ? p4body.data : [];
  assert(p4.status === 200 && p4list.length === 0, 'A run-artifacts list for B run is EMPTY (org scoping)', JSON.stringify(p4body).slice(0, 120));
  const p5 = await fetch(`${API}/approvals/${apprB.id}/decide`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: 'APPROVED' }) });
  assert(p5.status === 404, 'A cannot APPROVE B approval', String(p5.status));
  const p6 = await fetch(`${API}/workflows/runs/${runB.id}/pause`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: '{}' });
  assert(p6.status === 404, 'A cannot PAUSE B run', String(p6.status));

  // list endpoint scoping: B approval must never appear in A's pending list
  const listA = await fetch(`${API}/approvals?status=PENDING&pageSize=200`, { headers: H }).then((x) => x.json()).catch(() => ({}));
  const listItems = listA?.data?.items ?? [];
  assert(!listItems.some((it) => it.id === apprB.id), 'B approval absent from A approvals list', String(listItems.length));
  assert(listItems.every((it) => it.organizationId === orgA.id), 'A approvals list contains only A rows', '');

  // prove B rows really exist (so the refusals are isolation, not missing data)
  const bStillThere = await prisma.workflowRun.findUnique({ where: { id: runB.id } });
  assert(!!bStillThere && bStillThere.organizationId === orgB.id, 'B run exists and is org-scoped (refusals are true isolation)');

  // ── cleanup: ONLY fixtures created by this file ──
  await prisma.workflowRun.delete({ where: { id: waitRun.id } }).catch(() => {});
  await prisma.workflowRun.delete({ where: { id: propRun.id } }).catch(() => {});
  await prisma.artifact.deleteMany({ where: { organizationId: orgB.id } });
  await prisma.approval.deleteMany({ where: { organizationId: orgB.id } });
  await prisma.workflowTask.deleteMany({ where: { organizationId: orgB.id } });
  await prisma.workflowRun.deleteMany({ where: { organizationId: orgB.id } });
  await prisma.workflow.deleteMany({ where: { organizationId: orgB.id } });
  await prisma.organization.delete({ where: { id: orgB.id } });
  console.log('  NOTE  cleaned up ISO-ORG-B and propagation/waiting runs (only this file fixtures)');

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exitCode = fail ? 1 : 0;
})().catch(async (e) => { console.error('SUITE ERROR', e); try { await prisma.$disconnect(); } catch {} process.exitCode = 2; });
