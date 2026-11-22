/*
 * Artifact integrity + deterministic review checks (mission sections 4 & 5).
 * Real compiled dist + REAL PostgreSQL. No provider calls. Cleans up only its
 * own artifacts/files.
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ROOT = 'c:\\Users\\ibrah\\Downloads\\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6';
const DIST = path.join(ROOT, 'services', 'companyos-api', 'dist');
const API_NM = path.join(ROOT, 'services', 'companyos-api', 'node_modules');
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:root@127.0.0.1:5432/companyos';
require(path.join(API_NM, 'reflect-metadata'));
const { PrismaClient } = require(path.join(API_NM, '@prisma/client'));
const prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });

const { ArtifactService } = require(path.join(DIST, 'modules/workflows/artifact.service.js'));
const { WorkflowEngineService } = require(path.join(DIST, 'modules/workflows/workflow-engine.service.js'));
const { ImageGeneratorTool } = require(path.join(DIST, 'modules/workflows/tools/builtin-tools.js'));
const { ProviderCapabilitiesService } = require(path.join(DIST, 'modules/workflows/provider-capabilities.service.js'));

let pass = 0, fail = 0;
const assert = (c, n, d = '') => { if (c) { pass++; console.log(`  PASS  ${n}`); } else { fail++; console.log(`  FAIL  ${n} ${d ? '— ' + d : ''}`); } };

(async () => {
  const artifactService = new ArtifactService(prisma);
  const org = await prisma.organization.findFirst();
  const wf = await prisma.workflow.findFirst({ where: { organizationId: org.id } })
    || await prisma.workflow.create({ data: { organizationId: org.id, key: 'ART-WF-' + Date.now(), name: 'art test wf', enabled: true } });
  const run = await prisma.workflowRun.create({ data: { organizationId: org.id, workflowId: wf.id, trigger: 'ART-integrity', status: 'SUCCEEDED', steps: [], input: {} } });
  const task = await prisma.workflowTask.create({ data: { organizationId: org.id, workflowRunId: run.id, taskKey: 'a', title: 'A', agentKey: 'marketing-agent', toolKey: 'copywriting_brief' } });

  // ══════════════════════════ §4 REAL ARTIFACT PRODUCTION ══════════════════════════
  console.log('--- §4 Artifacts are real files: bytes, MIME, size, sha256, task+run association ---');
  const md = '# Campaign Copy\n\nCode Zone Plus bilingual copy package body.';
  const rec = await artifactService.saveArtifact({
    organizationId: org.id, workflowRunId: run.id, taskId: task.id,
    title: 'ISO artifact', filename: 'copy-package.md', mimeType: 'text/markdown', content: md,
    metadata: { brand: 'Code Zone Plus' },
  });
  assert(!!rec.storagePath && fs.existsSync(rec.storagePath), 'artifact file exists on disk', rec.storagePath);
  const disk = fs.readFileSync(rec.storagePath);
  assert(disk.toString('utf-8') === md, 'file content opens and matches bytes written');
  assert(rec.sizeBytes === Buffer.byteLength(md, 'utf-8'), 'recorded sizeBytes equals real byte length', `${rec.sizeBytes} vs ${Buffer.byteLength(md)}`);
  assert(rec.sha256 === crypto.createHash('sha256').update(disk).digest('hex'), 'stored sha256 matches recomputed digest');
  assert(rec.mimeType === 'text/markdown', 'MIME type persisted as declared', rec.mimeType);
  assert(rec.workflowRunId === run.id && rec.taskId === task.id && rec.organizationId === org.id, 'artifact linked to correct run + task + org');

  // traversal is neutralized: '../' style names collapse to a safe basename
  const evil = await artifactService.saveArtifact({ organizationId: org.id, workflowRunId: run.id, title: 'evil', filename: '../../../../windows/win.ini', mimeType: 'text/plain', content: 'x' });
  assert(evil.storagePath.startsWith(path.resolve(process.cwd(), 'scratch', 'artifacts')), 'traversal filename contained to storage root', evil.filename);
  assert(!/[\\/]\\.\\.[\\/]/.test(evil.storagePath), 'no ../ segment in resolved storage path');

  // download path is org-scoped (getArtifact refuses a foreign org id)
  const foreign = await prisma.organization.create({ data: { name: 'ART-FOREIGN-' + Date.now() } });
  let refused = false;
  try { await artifactService.getArtifact(foreign.id, rec.id); } catch (e) { refused = /not found/i.test(e.message); }
  assert(refused, 'artifact download refused for a foreign organization', '');
  const fetched = await artifactService.getArtifact(org.id, rec.id);
  assert(fetched.content === md, 'own-org artifact downloads with full content');

  console.log('--- §4 Media adapter is honestly gated (never fabricates image/video) ---');
  // No image credential → capability is UNCONFIGURED. The capability-backed tool
  // must NOT emit a fake image; it returns NEEDS_HUMAN_ACTION (Mission 10 contract,
  // supersedes the old generic BLOCKED short-circuit for capability tools).
  delete process.env.GEMINI_API_KEY; delete process.env.IMAGE_GEN_API_KEY; delete process.env.STABILITY_API_KEY;
  const caps = new ProviderCapabilitiesService();
  const img = new ImageGeneratorTool(caps);
  const cfg = await img.isConfigured();
  assert(cfg.configured === false, 'image generator reports unconfigured when no key present', JSON.stringify(cfg));
  const imgRes = await img.execute({ prompt: 'hero banner' }, { organizationId: org.id, workflowRunId: run.id, taskId: task.id, agentKey: 'marketing-agent', permissions: ['ai:image'] });
  assert((imgRes.status === 'BLOCKED' || imgRes.status === 'NEEDS_HUMAN_ACTION') && imgRes.success === false, 'image task returns an honest non-success (BLOCKED/NEEDS_HUMAN_ACTION), never a fake success', imgRes.status);
  assert(!Array.isArray(imgRes.artifacts) || imgRes.artifacts.length === 0, 'no fabricated image artifact emitted', String(imgRes.artifacts?.length));

  // ══════════════════════════ §5 DETERMINISTIC REVIEW VALIDATION ══════════════════════════
  console.log('--- §5 Deterministic deliverable validation (distinct from AI QA scoring) ---');
  const validate = WorkflowEngineService.prototype['validateTaskDeliverables'];
  assert(typeof validate === 'function', 'validateTaskDeliverables exists on engine');

  // (a) success reported but zero persisted deliverables → finding
  const taskSync = { completionCriteria: 'All campaign content items persisted in PostgreSQL IN_REVIEW' };
  const runSnap = { planSnapshot: { targetBrand: 'Code Zone Plus' } };
  let findings = await validate.call(null, taskSync, runSnap, { data: { contentItemIds: [], count: 0, brand: 'Code Zone Plus' }, summary: 'synced' });
  assert(Array.isArray(findings) && findings.some((f) => /zero deliverables/i.test(f)), 'empty deliverable set is flagged, not passed', JSON.stringify(findings));

  // (b) deliverables present + brand referenced → clean
  findings = await validate.call(null, taskSync, runSnap, { data: { contentItemIds: ['c1', 'c2'], count: 2, brand: 'Code Zone Plus' }, summary: 'synced' });
  assert(findings.length === 0, 'populated deliverables with brand pass deterministic checks', JSON.stringify(findings));

  // (c) brand missing from structured output → finding
  findings = await validate.call(null, { completionCriteria: 'draft copy' }, runSnap, { data: { headline: 'hello world' }, summary: 'copy' });
  assert(findings.some((f) => /brand/i.test(f)), 'missing configured brand flagged', JSON.stringify(findings));

  // (d) content-sync emits canonical keys the engine + approvals read
  const cs = (require(path.join(DIST, 'modules/workflows/tools/builtin-tools.js')));
  assert(typeof cs.MarketingContentSyncTool === 'function', 'MarketingContentSyncTool exported');

  // ── cleanup: only this file's fixtures ──
  await prisma.artifact.deleteMany({ where: { workflowRunId: run.id } });
  await prisma.organization.delete({ where: { id: foreign.id } }).catch(() => {});
  await prisma.workflowRun.delete({ where: { id: run.id } }).catch(() => {}); // cascades tasks
  // remove any orphan storage files created above
  for (const p of [rec.storagePath, evil.storagePath]) { try { if (p && fs.existsSync(p)) fs.unlinkSync(p); } catch {} }
  console.log('  NOTE  cleaned up ISO artifacts, files, and foreign org');

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exitCode = fail ? 1 : 0;
})().catch(async (e) => { console.error('SUITE ERROR', e); try { await prisma.$disconnect(); } catch {} process.exitCode = 2; });
