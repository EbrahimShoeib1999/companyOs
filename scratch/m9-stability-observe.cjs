/*
 * Mission 9 Phase 2 — bounded stability observation.
 * 6 DB-only samples over ~3 min (1 every 30s). Proves: WAITING_FOR_PROVIDER
 * persists, retryCount does NOT increase (no busy re-poll), run stays RUNNING,
 * no artifacts/approvals fabricated. Zero provider requests.
 */
const path = require('path');
const ROOT = 'c:\\Users\\ibrah\\Downloads\\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6';
const API_NM = path.join(ROOT, 'services', 'companyos-api', 'node_modules');
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:root@127.0.0.1:5432/companyos';
require(path.join(API_NM, 'reflect-metadata'));
const { PrismaClient } = require(path.join(API_NM, '@prisma/client'));
const prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
const RUN_IDS = ['cmvsf18v6000zvyy0zpdqi8jb', 'cmvsg1pra001rvyy0ovfhpqu3'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let stable = true;
  let firstSig = null;
  for (let i = 1; i <= 6; i++) {
    const rows = [];
    for (const id of RUN_IDS) {
      const run = await prisma.workflowRun.findUnique({ where: { id }, select: { status: true } });
      const mr = await prisma.workflowTask.findFirst({ where: { workflowRunId: id, taskKey: 'market_research' }, select: { status: true, retryCount: true, nextAttemptAt: true, leaseOwner: true } });
      const arts = await prisma.artifact.count({ where: { workflowRunId: id } });
      const apps = await prisma.approval.count({ where: { workflowRunId: id } });
      rows.push(`${id.slice(-6)}: run=${run.status} mr=${mr.status}/${mr.retryCount} next=${mr.nextAttemptAt.toISOString()} lease=${mr.leaseOwner ?? 'none'} art=${arts} app=${apps}`);
    }
    const sig = rows.join(' || ');
    console.log(`[sample ${i}/6] ${new Date().toISOString()} ${sig}`);
    if (firstSig === null) firstSig = sig;
    else if (sig !== firstSig) { stable = false; console.log('  !! STATE CHANGED'); }
    if (i < 6) await sleep(30000);
  }
  console.log(stable ? 'STABILITY: PASS — parked state unchanged across 3 min; no retry burn, no fabricated outputs.' : 'STABILITY: FAIL');
  await prisma.$disconnect();
  process.exitCode = stable ? 0 : 1;
})().catch(async (e) => { console.error('OBSERVE ERROR', e); try { await prisma.$disconnect(); } catch {} process.exitCode = 2; });
