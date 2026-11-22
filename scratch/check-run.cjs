/* Read-only check of the §7 parked run for UI verification. */
const API = 'http://127.0.0.1:4000/api/v1';
const RUN_ID = process.argv[2] || 'cmvsf18v6000zvyy0zpdqi8jb';
(async () => {
  const login = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'ceo@ofuq.dev', password: 'Demo#2026' }) })).json();
  const token = login?.data?.token ?? login?.data?.accessToken;
  const d = await (await fetch(`${API}/workflows/runs/${RUN_ID}`, { headers: { Authorization: `Bearer ${token}` } })).json();
  const run = d?.data;
  if (!run) { console.log('RUN NOT FOUND', JSON.stringify(d).slice(0, 300)); process.exitCode = 1; return; }
  console.log(`run=${run.id} status=${run.status} plannerSource=${run.plannerSource} planVersion=${run.planVersion}`);
  for (const t of run.tasks) console.log(`  ${t.taskKey.padEnd(18)} ${t.status.padEnd(22)} retry=${t.retryCount}/${t.maxRetries} ${String(t.error || '').replace(/\s+/g, ' ').slice(0, 110)}`);
  console.log(`  artifacts=${run.artifacts.length} approvals=${(run.approvals || []).length}`);
  process.exitCode = 0;
})().catch((e) => { console.error('CHECK ERROR', e.message); process.exitCode = 2; });
