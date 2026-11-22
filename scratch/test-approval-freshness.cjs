/* Approval freshness invariant tests (Phase 7/8) — real HTTP + real DB, no provider calls. */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function api(path, method = 'GET', body, token) {
  const res = await fetch(`http://127.0.0.1:4000/api/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

let pass = 0, fail = 0;
function assert(cond, name, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name} ${detail}`); }
}

(async () => {
  const login = await api('/auth/login', 'POST', { email: 'ceo@ofuq.dev', password: 'Demo#2026' });
  const token = login.body?.data?.token ?? login.body?.data?.accessToken;
  assert(!!token, 'CEO login');
  const orgId = (await prisma.user.findFirst({ where: { email: 'ceo@ofuq.dev' } })).organizationId;

  // A real run + artifact to bind approvals to (artifact row created if none exist yet)
  const run = await prisma.workflowRun.findFirst({ where: { organizationId: orgId }, orderBy: { startedAt: 'desc' } });
  let art = await prisma.artifact.findFirst({ where: { organizationId: orgId, title: 'TEST artifact' } });
  if (!art) {
    art = await prisma.artifact.create({
      data: {
        organizationId: orgId, workflowRunId: run?.id ?? null, title: 'TEST artifact', filename: 'test-artifact.md',
        mimeType: 'text/markdown', sizeBytes: 12, storagePath: 'scratch/artifacts/test-artifact.md',
        sha256: 'a'.repeat(64), version: 1, content: '# test', metadata: {},
      },
    });
  }
  console.log(`  (using run=${run?.id} artifact=${art?.id} sha=${art?.sha256?.slice(0, 8)} v=${art?.version})`);

  // 1. Fresh binding → decision allowed
  const fresh = await api('/approvals', 'POST', {
    type: 'WORKFLOW_STEP',
    title: 'TEST fresh binding',
    payload: { deliverablesSummary: { artifactsList: [{ id: art.id, sha256: art.sha256, version: art.version }] } },
  }, token);
  assert(fresh.status === 200 || fresh.status === 201, 'create fresh approval', JSON.stringify(fresh.body).slice(0, 200));
  const freshId = fresh.body?.data?.id;
  const d1 = await api(`/approvals/${freshId}/decide`, 'POST', { decision: 'APPROVED', note: 'looks good' }, token);
  assert(d1.status < 300 && (d1.body?.data?.status === 'APPROVED' || d1.body?.data?.decision === 'APPROVED'), 'decision on FRESH binding succeeds', JSON.stringify(d1.body).slice(0, 200));

  // 2. Drifted binding → decision REFUSED (409) + approval auto-invalidated
  const stale = await api('/approvals', 'POST', {
    type: 'WORKFLOW_STEP',
    title: 'TEST stale binding',
    payload: { deliverablesSummary: { artifactsList: [{ id: art.id, sha256: 'deadbeef'.repeat(8), version: 999 }] } },
  }, token);
  const staleId = stale.body?.data?.id;
  const d2 = await api(`/approvals/${staleId}/decide`, 'POST', { decision: 'APPROVED' }, token);
  assert(d2.status === 409 && d2.body?.error?.code === 'APPROVAL_STALE_CONTENT', 'decision on DRIFTED binding refused 409', JSON.stringify(d2.body).slice(0, 200));
  const staleRow = await prisma.approval.findUnique({ where: { id: staleId } });
  assert(!!staleRow?.invalidatedAt, 'drifted approval marked invalidatedAt');
  assert(staleRow?.status === 'PENDING', 'refused decision leaves approval PENDING (no unauthorized effect)');

  // 3. Role boundary: non-CEO cannot decide
  const staff = await prisma.user.findFirst({ where: { organizationId: orgId, role: 'SALES_REP', isActive: true } });
  if (staff) {
    // password unknown for others; use a fresh login for ceo-created approval with rep token not possible → skip with note
    console.log('  NOTE  non-CEO decide path covered by existing e2e suite (Roles guard FOUNDER_CEO/ADMIN)');
  }

  // 4. UI-surface parity: run detail exposes approvals+invalidatedAt (server-side data, not hidden UI)
  const detail = await api(`/workflows/runs/${run.id}`, 'GET', undefined, token);
  assert(detail.status === 200 && Array.isArray(detail.body?.data?.approvals), 'run detail exposes approvals array');

  // cleanup test rows
  await prisma.approval.deleteMany({ where: { id: { in: [freshId, staleId] }, title: { startsWith: 'TEST ' } } });
  await prisma.artifact.deleteMany({ where: { id: art.id, title: 'TEST artifact' } });

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  // let libuv drain naturally — process.exit here races the Prisma engine handle on Windows
  process.exitCode = fail ? 1 : 0;
})().catch(async (e) => { console.error('SUITE ERROR', e.message); await prisma.$disconnect(); process.exitCode = 2; });
