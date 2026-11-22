/*
 * Mission 9 Phase 1 — read-only inspection of the parked campaign run.
 * Prints exact persisted states + server-time delta to the retry deadline.
 * No mutations, no forced retries.
 */
const path = require('path');
const ROOT = 'c:\\Users\\ibrah\\Downloads\\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6';
const API_NM = path.join(ROOT, 'services', 'companyos-api', 'node_modules');
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:root@127.0.0.1:5432/companyos';
require(path.join(API_NM, 'reflect-metadata'));
const { PrismaClient } = require(path.join(API_NM, '@prisma/client'));
const prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });

const RUN_ID = process.argv[2] || 'cmvsf18v6000zvyy0zpdqi8jb';

(async () => {
  const run = await prisma.workflowRun.findUnique({ where: { id: RUN_ID } });
  if (!run) { console.log('RUN NOT FOUND', RUN_ID); process.exitCode = 1; return; }
  const nowDb = await prisma.$queryRaw`SELECT now()::text AS t`;
  const now = new Date(nowDb[0].t);
  console.log('── RUN ──');
  console.log(`id=${run.id} status=${run.status} planVersion=${run.planVersion} plannerSource=${run.plannerSource}`);
  console.log(`startedAt=${run.startedAt.toISOString()} finishedAt=${run.finishedAt ? run.finishedAt.toISOString() : 'null'} pausedAt=${run.pausedAt ? run.pausedAt.toISOString() : 'null'}`);
  console.log(`DB server time: ${now.toISOString()}`);

  const tasks = await prisma.workflowTask.findMany({ where: { workflowRunId: RUN_ID }, orderBy: { createdAt: 'asc' } });
  console.log('\n── TASKS ──');
  for (const t of tasks) {
    const due = t.nextAttemptAt ? (t.nextAttemptAt <= now ? `DUE (overdue by ${Math.round((now - t.nextAttemptAt) / 1000)}s)` : `waiting ${Math.round((t.nextAttemptAt - now) / 1000)}s more`) : 'no nextAttemptAt';
    console.log(`${t.taskKey.padEnd(18)} ${t.status.padEnd(22)} retry=${t.retryCount}/${t.maxRetries} next=${t.nextAttemptAt ? t.nextAttemptAt.toISOString() : 'null'} [${due}]`);
    console.log(`${''.padEnd(18)}   lease=${t.leaseOwner ?? 'none'} leaseExp=${t.leaseExpiresAt ? t.leaseExpiresAt.toISOString() : 'null'} started=${t.startedAt ? t.startedAt.toISOString() : 'null'} finished=${t.finishedAt ? t.finishedAt.toISOString() : 'null'}`);
    if (t.error) console.log(`${''.padEnd(18)}   error=${String(t.error).replace(/\s+/g, ' ').slice(0, 160)}`);
  }

  const arts = await prisma.artifact.count({ where: { workflowRunId: RUN_ID } });
  const apps = await prisma.approval.count({ where: { workflowRunId: RUN_ID } });
  console.log(`\nartifacts=${arts} approvals=${apps}`);

  const events = await prisma.workflowRunEvent ? null : null; // (no separate event table; events live in run.steps)
  const steps = Array.isArray(run.steps) ? run.steps : [];
  console.log(`\n── LAST 12 RUN EVENTS (${steps.length} total) ──`);
  for (const s of steps.slice(-12)) console.log(`  ${s.at} ${s.step} → ${s.status} — ${String(s.detail || '').slice(0, 120)}`);

  // Worker health: any live leases across the whole DB (does someone hold tasks right now?)
  const held = await prisma.workflowTask.count({ where: { status: 'RUNNING', leaseExpiresAt: { gt: now } } });
  const staleRunning = await prisma.workflowTask.count({ where: { status: 'RUNNING', leaseExpiresAt: { lt: now } } });
  const anyWaiting = await prisma.workflowTask.count({ where: { status: 'WAITING_FOR_PROVIDER' } });
  const duePending = await prisma.workflowTask.count({ where: { status: 'PENDING', nextAttemptAt: { lte: now } } });
  console.log(`\n── WORKER/CLAIM HEALTH (all orgs) ── live leases=${held} stale RUNNING=${staleRunning} WAITING_FOR_PROVIDER=${anyWaiting} overdue PENDING=${duePending}`);

  // Recent engine activity: newest event across RUNNING runs
  const runningRuns = await prisma.workflowRun.findMany({ where: { status: 'RUNNING' }, select: { id: true, trigger: true, startedAt: true } });
  console.log(`RUNNING runs in DB: ${runningRuns.length}`);
  for (const r of runningRuns) console.log(`  ${r.id} (${r.trigger}) since ${r.startedAt.toISOString()}`);

  process.exitCode = 0;
  await prisma.$disconnect();
})().catch(async (e) => { console.error('INSPECT ERROR', e); try { await prisma.$disconnect(); } catch {} process.exitCode = 2; });
