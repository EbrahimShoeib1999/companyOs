/* Mission 9 — inspect the unexpected second RUNNING run (read-only). */
const path = require('path');
const ROOT = 'c:\\Users\\ibrah\\Downloads\\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6';
const API_NM = path.join(ROOT, 'services', 'companyos-api', 'node_modules');
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:root@127.0.0.1:5432/companyos';
require(path.join(API_NM, 'reflect-metadata'));
const { PrismaClient } = require(path.join(API_NM, '@prisma/client'));
const prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
(async () => {
  const run = await prisma.workflowRun.findUnique({ where: { id: 'cmvsg1pra001rvyy0ovfhpqu3' } });
  if (!run) { console.log('not found'); process.exitCode = 1; return; }
  console.log(`id=${run.id} status=${run.status} trigger=${run.trigger} plannerSource=${run.plannerSource} planVersion=${run.planVersion}`);
  console.log(`startedAt=${run.startedAt.toISOString()} idempotencyKey=${run.idempotencyKey}`);
  console.log(`input=${JSON.stringify(run.input).slice(0, 300)}`);
  const tasks = await prisma.workflowTask.findMany({ where: { workflowRunId: run.id }, orderBy: { createdAt: 'asc' } });
  for (const t of tasks) console.log(`  ${t.taskKey.padEnd(18)} ${t.status.padEnd(22)} retry=${t.retryCount}/${t.maxRetries} next=${t.nextAttemptAt ? t.nextAttemptAt.toISOString() : 'null'} err=${String(t.error || '').replace(/\s+/g, ' ').slice(0, 90)}`);
  const steps = Array.isArray(run.steps) ? run.steps : [];
  for (const s of steps) console.log(`  EVENT ${s.at} ${s.step} → ${s.status} — ${String(s.detail || '').slice(0, 110)}`);
  await prisma.$disconnect();
  process.exitCode = 0;
})().catch(async (e) => { console.error(e); try { await prisma.$disconnect(); } catch {} process.exitCode = 2; });
