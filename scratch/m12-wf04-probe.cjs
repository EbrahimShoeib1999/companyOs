require('@prisma/client');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const BASE = 'http://127.0.0.1:4000/api/v1';
(async () => {
  const login = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'ceo@ofuq.dev', password: 'Demo#2026' }) }).then((r) => r.json());
  const token = login.data.token || login.token;
  const org = await prisma.organization.findFirst();
  const leads = await prisma.lead.findMany({ where: { organizationId: org.id, contact: { marketingOptIn: true }, email: { not: null } }, include: { contact: true }, take: 10 });
  const supp = await prisma.suppressionList.findMany({ where: { organizationId: org.id } });
  const se = new Set(supp.map((s) => s.email));
  const lead = leads.find((l) => !se.has(l.email));
  console.log('LEAD:', lead && lead.id, lead && lead.email, 'status=' + (lead && lead.status));
  const res = await fetch(BASE + '/workflows/WF-04/trigger', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'X-Idempotency-Key': 'probe-' + Date.now() }, body: JSON.stringify({ input: { leadId: lead.id } }) });
  const json = await res.json();
  console.log('HTTP', res.status);
  console.log(JSON.stringify(json, null, 2).slice(0, 2500));
  await prisma.$disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
