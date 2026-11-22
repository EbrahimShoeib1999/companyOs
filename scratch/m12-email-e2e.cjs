// Mission 12 E2E: real EMAIL adapter behavior through the live API + Postgres.
// Proves: catalog upgrade, honest UNCONFIGURED handshake, approval content/recipient
// binding, fail-closed (no send when unconfigured) with evidence, one-shot dedupe,
// and drift => new approval required. Never asserts a send that did not really happen.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const BASE = 'http://127.0.0.1:4000/api/v1';
const SECRET = 'AQ.Ab8RN6LPSD2aZZEHtDeV9iTHIEwz';

let pass = 0, fail = 0;
const ok = (n, c, d = '') => { if (c) { console.log('PASS:', n); pass++; } else { console.log('FAIL:', n, d); fail++; } };

async function api(method, path, body, token, idem) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (idem) headers['X-Idempotency-Key'] = idem;
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null; try { json = await res.json(); } catch (_) {}
  return { status: res.status, json, data: json && json.data, raw: JSON.stringify(json || {}) };
}

async function main() {
  const login = await api('POST', '/auth/login', { email: 'ceo@ofuq.dev', password: 'Demo#2026' });
  const token = (login.data && login.data.token) || (login.json && login.json.data && login.json.data.token) || login.json.token;
  ok('CEO login ok', !!token, login.raw.slice(0, 120));
  const org = await prisma.organization.findFirst();
  const orgId = org.id;

  // 1. EMAIL catalog upgraded to a real smtp channel
  const g = await api('GET', '/workflows/integrations', null, token);
  const email = (g.data && g.data.items || []).find((i) => i.key === 'EMAIL');
  ok('EMAIL catalog testMode=smtp', email && email.catalog.testMode === 'smtp', JSON.stringify(email && email.catalog.testMode));
  ok('EMAIL requiredEnv includes MAIL_FROM', (email.catalog.requiredEnv || []).includes('MAIL_FROM'));
  ok('EMAIL testSupported=true', email.catalog.testSupported === true);
  ok('EMAIL credentials genuinely missing (no SMTP env)', email.credentialStatus.allPresent === false);
  ok('EMAIL missing lists SMTP_HOST/USER/PASS/MAIL_FROM', ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'].every((n) => email.credentialStatus.missing.includes(n)));

  // 2. Real handshake test honestly reports UNCONFIGURED and never fakes CONNECTED
  const t = await api('POST', '/workflows/integrations/EMAIL/test', null, token);
  ok('EMAIL test -> UNCONFIGURED (no creds)', t.data && t.data.testStatus === 'UNCONFIGURED', t.raw.slice(0, 160));
  ok('EMAIL test never marks CONNECTED', t.data && t.data.status !== 'CONNECTED');
  ok('EMAIL test lists missing env names', (t.data.missingEnv || []).length >= 4);
  ok('EMAIL test response leaks no secret', !t.raw.includes(SECRET));

  // 3. WF-04 draft -> OUTREACH_SEND approval carries recipient + contentHash binding
  const leads = await prisma.lead.findMany({ where: { organizationId: orgId, contact: { marketingOptIn: true }, email: { not: null } }, include: { contact: true }, take: 10 });
  const supp = await prisma.suppressionList.findMany({ where: { organizationId: orgId } });
  const suppEmails = new Set(supp.map((s) => s.email));
  const lead = leads.find((l) => !suppEmails.has(l.email));
  ok('found a consented, unsuppressed lead with email', !!lead, 'candidates=' + leads.length);
  if (!lead) { return finish(); }
  const origStatus = lead.status;

  const trig = await api('POST', '/workflows/WF-04/trigger', { input: { leadId: lead.id } }, token, 'm12-wf04-' + Date.now());
  let approvalId = trig.data && (trig.data.approvalId || (trig.data.run && trig.data.run.output && trig.data.run.output.approvalId));
  if (!approvalId) {
    const ap = await prisma.approval.findFirst({ where: { organizationId: orgId, type: 'OUTREACH_SEND', payload: { path: ['leadId'], equals: lead.id } }, orderBy: { createdAt: 'desc' } });
    approvalId = ap && ap.id;
  }
  ok('WF-04 triggered + approval id available', !!approvalId, trig.raw.slice(0, 160));
  if (!approvalId) { return finish(); }

  const ap = await prisma.approval.findUnique({ where: { id: approvalId } });
  ok('approval type OUTREACH_SEND', ap.type === 'OUTREACH_SEND');
  ok('approval payload.recipient == lead email', ap.payload.recipient === lead.email, JSON.stringify(ap.payload.recipient));
  ok('approval payload.contentHash is sha256 hex', /^[0-9a-f]{64}$/.test(String(ap.payload.contentHash || '')));

  // 4. Approve while EMAIL unconfigured => fail-closed: NOTHING sent, evidence dispatch UNCONFIGURED
  const dec = await api('POST', '/approvals/' + approvalId + '/decide', { decision: 'APPROVED' }, token);
  ok('approve returns 2xx', dec.status === 200 || dec.status === 201, 'status=' + dec.status + ' ' + dec.raw.slice(0, 120));
  const leadAfter = await prisma.lead.findUnique({ where: { id: lead.id } });
  ok('lead CONTACT_APPROVED (not CONTACTED) since channel unconfigured', leadAfter.status === 'CONTACT_APPROVED', 'status=' + leadAfter.status);
  const disp = await prisma.emailDispatch.findFirst({ where: { approvalId } });
  ok('EmailDispatch evidence row created (UNCONFIGURED)', !!disp && disp.status === 'UNCONFIGURED', disp && disp.status);
  ok('exactly one dispatch row for the approval (dedupe)', (await prisma.emailDispatch.count({ where: { approvalId } })) === 1);
  ok('NO EMAIL activity marked SENT (nothing really emailed)', (await prisma.activity.count({ where: { leadId: lead.id, type: 'EMAIL', outcome: 'SENT' } })) === 0);
  ok('BLOCKED activity recorded with a reason', (await prisma.activity.count({ where: { leadId: lead.id, outcome: 'BLOCKED' } })) >= 1);

  // 5. One-shot dedupe: re-decide the same approval => 409 ALREADY_DECIDED, still one dispatch
  const dec2 = await api('POST', '/approvals/' + approvalId + '/decide', { decision: 'APPROVED' }, token);
  ok('re-decide rejected 409 ALREADY_DECIDED', dec2.status === 409, 'status=' + dec2.status);
  ok('still exactly one dispatch row after re-decide', (await prisma.emailDispatch.count({ where: { approvalId } })) === 1);

  // 6. Freshness drift: new approval, change recipient, approve => 409 stale + invalidated, no dispatch
  const trig2 = await api('POST', '/workflows/WF-04/trigger', { input: { leadId: lead.id } }, token, 'm12-wf04b-' + Date.now());
  let ap2 = trig2.data && (trig2.data.approvalId || (trig2.data.run && trig2.data.run.output && trig2.data.run.output.approvalId));
  if (!ap2) {
    const a2 = await prisma.approval.findFirst({ where: { organizationId: orgId, type: 'OUTREACH_SEND', status: 'PENDING', payload: { path: ['leadId'], equals: lead.id } }, orderBy: { createdAt: 'desc' } });
    ap2 = a2 && a2.id;
  }
  if (ap2 && ap2 !== approvalId) {
    await prisma.lead.update({ where: { id: lead.id }, data: { email: 'drift-' + Date.now() + '@nowhere.invalid' } });
    const dec3 = await api('POST', '/approvals/' + ap2 + '/decide', { decision: 'APPROVED' }, token);
    ok('approve after recipient change -> 409 APPROVAL_STALE_CONTENT', dec3.status === 409 && /STALE/.test(dec3.raw), 'status=' + dec3.status + ' ' + dec3.raw.slice(0, 120));
    const ap2row = await prisma.approval.findUnique({ where: { id: ap2 } });
    ok('stale approval invalidatedAt set', !!ap2row.invalidatedAt);
    ok('stale approval never marked APPROVED', ap2row.status === 'PENDING', 'status=' + ap2row.status);
    ok('no dispatch created for the stale approval', (await prisma.emailDispatch.count({ where: { approvalId: ap2 } })) === 0);
    await prisma.lead.update({ where: { id: lead.id }, data: { email: lead.email } }); // restore recipient
  } else {
    ok('second approval created for drift test', false, 'ap2=' + ap2);
  }

  // restore lead status to pre-test value (preserve demo data)
  await prisma.lead.update({ where: { id: lead.id }, data: { status: origStatus } });
  return finish();
}

async function finish() {
  console.log('==== E2E PASS=' + pass + ' FAIL=' + fail + ' ====');
  await prisma.$disconnect();
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(async (e) => { console.error('ERROR', e && e.message); await prisma.$disconnect(); process.exit(2); });
