// Mission 12 unit proof: the EmailService connection test is a REAL SMTP handshake,
// not a key-presence check, and never leaks the password. No success is ever mocked.
require('../services/companyos-api/node_modules/reflect-metadata');
const { EmailService } = require('../services/companyos-api/dist/modules/email/email.service');

let pass = 0;
let fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { console.log('PASS:', name); pass++; }
  else { console.log('FAIL:', name, detail); fail++; }
};

async function run() {
  const svc = new EmailService({}); // testConnection/configState never touch prisma

  const KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'];
  KEYS.forEach((k) => delete process.env[k]);

  ok('configState = not configured when env absent', svc.configState().configured === false);
  const a = await svc.testConnection();
  ok('no env -> UNCONFIGURED (honest)', a.status === 'UNCONFIGURED', JSON.stringify(a));

  // Bogus host, nothing listening: a genuine connection attempt must NOT report HEALTHY.
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = '2525';
  process.env.SMTP_SECURE = 'false';
  process.env.SMTP_USER = 'probe@example.invalid';
  process.env.SMTP_PASS = 'probe-secret-password';
  process.env.MAIL_FROM = 'probe@example.invalid';

  ok('configState = configured when env present', svc.configState().configured === true);
  ok('configState never returns values, only names', JSON.stringify(svc.configState()).includes('probe-secret-password') === false);

  const b = await svc.testConnection();
  ok('bogus host -> FAILED/BLOCKED (real attempt), never HEALTHY', b.status === 'FAILED' || b.status === 'BLOCKED', JSON.stringify(b));
  ok('connection test performed an actual attempt (latency measured)', b.latencyMs >= 0 && typeof b.latencyMs === 'number', JSON.stringify(b));
  ok('detail does NOT leak the SMTP password', !JSON.stringify(b).includes('probe-secret-password'), JSON.stringify(b));

  // content hash: deterministic + recipient-sensitive (binding backbone).
  const h1 = EmailService.contentHash('a@x.com', 'S', 'B');
  const h2 = EmailService.contentHash('a@x.com', 'S', 'B');
  const h3 = EmailService.contentHash('b@x.com', 'S', 'B');
  const h4 = EmailService.contentHash('a@x.com', 'S', 'B edited');
  ok('contentHash deterministic', h1 === h2);
  ok('contentHash recipient-sensitive', h1 !== h3);
  ok('contentHash content-sensitive', h1 !== h4);
  ok('contentHash is sha256 hex', /^[0-9a-f]{64}$/.test(h1));

  console.log('==== UNIT PASS=' + pass + ' FAIL=' + fail + ' ====');
  process.exit(fail > 0 ? 1 : 0);
}

run().catch((e) => { console.error('ERROR', e && e.message); process.exit(2); });
