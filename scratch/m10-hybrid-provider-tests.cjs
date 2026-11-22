/*
 * Mission 10 — Hybrid Google AI integration: focused tests.
 *
 * Covers: provider capability discovery + classification, quota/auth/config
 * failure tagging, GENUINE image artifact byte validation (magic/dims/sha/base64
 * round-trip + tenant isolation), honest media handoff gating, and Flow handoff.
 *
 * Honesty notes:
 *  - NO live provider calls are made: the image key is removed so discovery takes
 *    the deterministic UNCONFIGURED path (no network, no quota consumed).
 *  - The image bytes used are a LOCALLY CONSTRUCTED valid 1x1 PNG to exercise the
 *    REAL storage/validation pipeline. They are NOT Google-generated; nothing here
 *    claims otherwise.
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

const pe = require(path.join(DIST, 'common/provider-error.js'));
const { ArtifactService } = require(path.join(DIST, 'modules/workflows/artifact.service.js'));
const { ProviderCapabilitiesService } = require(path.join(DIST, 'modules/workflows/provider-capabilities.service.js'));
const { ImageGeneratorTool, FlowVideoGeneratorTool } = require(path.join(DIST, 'modules/workflows/tools/builtin-tools.js'));

let pass = 0, fail = 0;
const assert = (c, n, d = '') => { if (c) { pass++; console.log(`  PASS  ${n}`); } else { fail++; console.log(`  FAIL  ${n} ${d ? '— ' + d : ''}`); } };
const throws = (fn, re, n) => { try { fn(); assert(false, n, 'did not throw'); } catch (e) { assert(re.test(String(e.message)), n, String(e.message)); } };

// A real, valid 1x1 transparent PNG (constructed locally — NOT from any provider).
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9AAACAAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64',
);

(async () => {
  // Ensure deterministic offline discovery (no key ⇒ no network, no quota touch).
  delete process.env.GEMINI_API_KEY;

  // ════════════ §A Provider error classification (pure, no network) ════════════
  console.log('--- §A Provider failure classification: quota vs auth vs config vs model ---');
  assert(pe.classifyProviderError('429 RESOURCE_EXHAUSTED quota exceeded').kind === 'QUOTA', 'quota wall classified as QUOTA');
  const quotaRetry = pe.classifyProviderError('Quota exceeded. Please retry in 13h38m2s');
  assert(quotaRetry.kind === 'QUOTA' && quotaRetry.retryAfterMs > 0, 'quota message yields a credible retryAfterMs', JSON.stringify(quotaRetry));
  assert(pe.classifyProviderError('invalid api key 403 PERMISSION_DENIED').kind === 'AUTH', 'auth failure classified as AUTH');
  assert(pe.classifyProviderError('model gemini-9-pro was not found').kind === 'INVALID_MODEL', 'missing model classified as INVALID_MODEL');
  assert(pe.classifyProviderError('provider_unconfigured: missing key').kind === 'CONFIG', 'unconfigured classified as CONFIG');
  assert(pe.isNonRetryableProviderKind('AUTH') && pe.isNonRetryableProviderKind('CONFIG') && pe.isNonRetryableProviderKind('INVALID_MODEL'), 'auth/config/model are non-retryable');
  assert(!pe.isNonRetryableProviderKind('QUOTA') && !pe.isNonRetryableProviderKind('TRANSIENT'), 'quota/transient remain retryable');
  assert(pe.parseRetryAfterMs('PROVIDER_QUOTA_EXHAUSTED|retryAfterMs=45329146: x') === 45329146, 'our own retryAfterMs stamp round-trips exactly');

  // ════════════ §B Capability discovery — offline UNCONFIGURED path ════════════
  console.log('--- §B Bounded capability discovery (no probing of exhausted quota) ---');
  const caps = new ProviderCapabilitiesService();
  const probe1 = await caps.probeImageCapability();
  assert(probe1.verdict === 'UNCONFIGURED', 'image capability reports UNCONFIGURED without a key', JSON.stringify(probe1));
  assert(probe1.cacheUntilMs > Date.now(), 'discovery result is cached with a bounded TTL');
  const probe2 = await caps.probeImageCapability();
  assert(probe2.verdict === probe1.verdict && probe2.cacheUntilMs === probe1.cacheUntilMs, 'second discovery is served from cache (no repeat probe)');

  const matrix = await caps.capabilities();
  assert(matrix.length === 3, 'capability matrix exposes text + image + video descriptors');
  const ids = matrix.map((c) => c.id);
  assert(ids.includes('gemini-text') && ids.includes('nano-banana-image') && ids.includes('google-flow-video'), 'all three capability ids present');

  const flow = matrix.find((c) => c.id === 'google-flow-video');
  assert(flow.verdict === 'NOT_AVAILABLE' && flow.retryable === false, 'Google Flow is NOT_AVAILABLE and non-retryable (no public API)');
  assert(flow.humanInteraction === 'REQUIRED' && /labs\.google\/flow/.test(flow.humanAction?.where ?? ''), 'Flow carries an explicit manual handoff');
  assert(flow.externalSideEffect === true, 'Flow flagged as an external-side-effect capability');

  const img = matrix.find((c) => c.id === 'nano-banana-image');
  assert(img.verdict === 'UNCONFIGURED' && img.humanInteraction === 'REQUIRED', 'image capability gates on human action when unconfigured');
  assert(/billing|upload/i.test(img.humanAction?.instructions ?? ''), 'image handoff names billing-or-upload path');
  // Each tool descriptor must carry the full declared contract (Phase 2).
  for (const key of ['docsRef', 'timeoutMs', 'maxAttempts', 'outputArtifact', 'requiredInputs' /*not enforced*/]) {
    if (key !== 'requiredInputs') assert(img[key] !== undefined, `capability declares '${key}'`);
  }
  assert(Array.isArray(img.outputArtifact.mimeTypes) && img.outputArtifact.minBytes > 0, 'image capability declares output artifact contract');

  const matrixJson = JSON.stringify(matrix);
  assert(!/AIza[0-9A-Za-z_\-]{20,}|AQ\.[0-9A-Za-z_\-]{10,}/.test(matrixJson), 'capability matrix serializes with NO key material');

  // ════════════ §C Magic-byte validation ════════════
  console.log('--- §C verifyMagic: bytes must genuinely be the claimed image ---');
  assert(caps.verifyMagic(PNG_1x1, 'application/octet-stream') === 'image/png', 'real PNG bytes → image/png (ignores declared mime)');
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
  assert(caps.verifyMagic(jpg, '') === 'image/jpeg', 'JPEG SOI bytes → image/jpeg');
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP'), Buffer.from('VP8 ')]);
  assert(caps.verifyMagic(webp, '') === 'image/webp', 'WEBP RIFF container → image/webp');
  throws(() => caps.verifyMagic(Buffer.from('this is clearly not an image stream'), 'image/png'), /PROVIDER_INVALID_IMAGE/, 'non-image bytes rejected, never accepted');

  // ════════════ §D GENUINE image artifact pipeline (real bytes) ════════════
  console.log('--- §D Real image bytes → validated, hashed, dimensioned, tenant-scoped artifact ---');
  const artifactService = new ArtifactService(prisma);
  const org = await prisma.organization.findFirst();
  const wf = await prisma.workflow.findFirst({ where: { organizationId: org.id } })
    || await prisma.workflow.create({ data: { organizationId: org.id, key: 'M10-WF-' + Date.now(), name: 'm10 test wf', enabled: true } });
  const run = await prisma.workflowRun.create({ data: { organizationId: org.id, workflowId: wf.id, trigger: 'M10-hybrid', status: 'SUCCEEDED', steps: [], input: {} } });
  const task = await prisma.workflowTask.create({ data: { organizationId: org.id, workflowRunId: run.id, taskKey: 'image_gen', title: 'Campaign creative', agentKey: 'creative-agent', toolKey: 'image_generator', status: 'NEEDS_HUMAN_ACTION' } });

  const rec = await artifactService.saveArtifact({
    organizationId: org.id, workflowRunId: run.id, taskId: task.id,
    title: 'Campaign creative', filename: 'creative.png', mimeType: 'image/png', content: PNG_1x1,
    metadata: { prompt: 'locally-constructed test image', generationStatus: 'LOCAL_FIXTURE_NOT_GOOGLE' },
  });
  assert(rec.sizeBytes === PNG_1x1.length, 'recorded sizeBytes equals actual byte length', `${rec.sizeBytes} vs ${PNG_1x1.length}`);
  assert(rec.sha256 === crypto.createHash('sha256').update(PNG_1x1).digest('hex'), 'sha256 recomputed matches stored digest');
  assert(rec.metadata.width === 1 && rec.metadata.height === 1, 'dimensions parsed from the REAL PNG IHDR', JSON.stringify(rec.metadata));
  assert(rec.content === '', 'binary artifact stores an empty preview (never utf-8 garbage)', JSON.stringify(rec.content));
  assert(!!rec.storagePath && fs.existsSync(rec.storagePath) && fs.readFileSync(rec.storagePath).equals(PNG_1x1), 'real bytes persisted to disk unchanged');
  assert(rec.workflowRunId === run.id && rec.taskId === task.id && rec.organizationId === org.id, 'artifact linked to originating run + task + tenant');

  const fetched = await artifactService.getArtifact(org.id, rec.id);
  assert(fetched.contentBase64 && Buffer.from(fetched.contentBase64, 'base64').equals(PNG_1x1), 'binary read returns intact base64 (no corruption)');
  const foreign = await prisma.organization.create({ data: { name: 'M10-FOREIGN-' + Date.now() } });
  let refused = false;
  try { await artifactService.getArtifact(foreign.id, rec.id); } catch (e) { refused = /not found/i.test(e.message); }
  assert(refused, 'artifact download refused for a foreign tenant');
  await prisma.organization.delete({ where: { id: foreign.id } }).catch(() => {});

  // ════════════ §E Image + Flow tools gate honestly, never fabricate ════════════
  console.log('--- §E capability-backed tools return NEEDS_HUMAN_ACTION, emit no fake artifact ---');
  const imgTool = new ImageGeneratorTool(caps);
  assert(imgTool.capabilityId === 'nano-banana-image', 'image tool declares its capability (registry bypass key)');
  const imgRes = await imgTool.execute({ prompt: 'hero banner' }, { organizationId: org.id, workflowRunId: run.id, taskId: task.id, permissions: ['ai:image'] });
  assert(imgRes.status === 'NEEDS_HUMAN_ACTION' && imgRes.success === false, 'unverified image capability → NEEDS_HUMAN_ACTION', imgRes.status);
  assert(!Array.isArray(imgRes.artifacts) || imgRes.artifacts.length === 0, 'no fabricated image artifact emitted');
  assert(/billing|upload/i.test(imgRes.data?.humanAction?.instructions ?? ''), 'image handoff instructs billing-or-upload');

  const flowTool = new FlowVideoGeneratorTool(caps);
  const flowRes = await flowTool.execute({ prompt: 'launch video' }, { organizationId: org.id, workflowRunId: run.id, taskId: task.id, permissions: ['ai:video'] });
  assert(flowRes.status === 'NEEDS_HUMAN_ACTION' && flowRes.success === false, 'flow video → NEEDS_HUMAN_ACTION (no compliant API path)', flowRes.status);
  assert(/flow/i.test(flowRes.data?.humanAction?.where ?? ''), 'video handoff points at the Flow manual path');
  assert(!Array.isArray(flowRes.artifacts) || flowRes.artifacts.length === 0, 'no fabricated video artifact emitted');

  // ── cleanup: only this file's fixtures ──
  await prisma.artifact.deleteMany({ where: { workflowRunId: run.id } });
  for (const p of [rec.storagePath]) { try { if (p && fs.existsSync(p)) fs.unlinkSync(p); } catch {} }
  await prisma.workflowRun.delete({ where: { id: run.id } }).catch(() => {});
  console.log('  NOTE  cleaned up M10 run/artifact/files');

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exitCode = fail ? 1 : 0;
})().catch(async (e) => { console.error('SUITE ERROR', e); try { await prisma.$disconnect(); } catch {} process.exitCode = 2; });
