/* Latest runs overview for Phase 9 status check. */
const P = require('c:/Users/ibrah/Downloads/workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6/services/companyos-api/node_modules/@prisma/client');
const p = new P.PrismaClient({ datasources: { db: { url: 'postgresql://postgres:root@127.0.0.1:5432/companyos' } } });
(async () => {
  const runs = await p.workflowRun.findMany({
    orderBy: { startedAt: 'desc' }, take: 8,
    select: { id: true, status: true, trigger: true, plannerSource: true, startedAt: true, error: true },
  });
  for (const r of runs) {
    console.log(r.startedAt.toISOString(), r.status, (r.plannerSource || r.trigger), r.id, (r.error || '').slice(0, 150));
  }
  await p.$disconnect();
})().catch((e) => { console.error(e); process.exitCode = 1; });
