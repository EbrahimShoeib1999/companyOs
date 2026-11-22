'use strict';
// Phase 1 inspection: list real Integration rows (values only for non-secret columns).
process.env.DATABASE_URL = 'postgresql://postgres:root@127.0.0.1:5432/companyos';
const path = require('path');
const req = (p) => require(path.resolve(process.cwd(), 'services/companyos-api/node_modules', p));
const { PrismaClient } = req('@prisma/client');
const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });

(async () => {
  const orgs = await prisma.organization.findMany({ select: { id: true, name: true } });
  console.log(`ORGANIZATIONS=${orgs.length}`);
  for (const org of orgs) {
    const ints = await prisma.integration.findMany({ where: { organizationId: org.id }, orderBy: { key: 'asc' } });
    console.log(`\nORG ${org.name} (${org.id}) integrations=${ints.length}`);
    for (const i of ints) {
      console.log(`  ${i.key.padEnd(12)} status=${i.status.padEnd(14)} name="${i.name}" hint="${(i.configHint ?? '').slice(0, 40)}"`);
    }
  }
})()
  .catch((e) => { console.error('FAIL', e.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
