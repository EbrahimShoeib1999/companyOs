/*
 * Mission 10 Phase 1 — evidence-based capability probe.
 * 1) listModels (metadata call, no generate quota)  2) ONE single-shot image
 * generation attempt against documented Nano Banana models. Prints status +
 * byte counts only. NEVER prints the API key. Stops at first success.
 */
const path = require('path');
const API = 'c:\\Users\\ibrah\\Downloads\\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6\\services\\companyos-api';
process.loadEnvFile(path.join(API, '.env'));
const { GoogleGenAI } = require(path.join(API, 'node_modules', '@google', 'genai'));
const key = (process.env.GEMINI_API_KEY || '').trim();
const redact = (s) => String(s).replace(/AIza[0-9A-Za-z_\-]{20,}|AQ\.[0-9A-Za-z_\-]+/g, '[REDACTED]').slice(0, 400);
console.log('key present:', key.length > 5);

(async () => {
  const ai = new GoogleGenAI({ apiKey: key });

  // 1) Discover which image models this project/key can even see (no generate quota used).
  try {
    const it = ai.models.list();
    const names = [];
    for await (const m of it) names.push({ id: m.name || m.modelIdentifier, caps: (m.supportedGenerationMethods || []).join(',') });
    const imageModels = names.filter((n) => /image|banana/i.test(n.id));
    console.log('LIST OK total=' + names.length);
    console.log('VISIBLE IMAGE MODELS:', JSON.stringify(imageModels.map((m) => m.id)));
    if (names.length) console.log('SAMPLE ALL:', JSON.stringify(names.map((n) => n.id).slice(0, 40)));
  } catch (e) {
    console.log('LIST FAILED:', redact(e.message));
  }

  // 2) Single-shot real image generation attempts (one per candidate, stop at first success).
  const candidates = ['gemini-2.5-flash-image', 'gemini-3.1-flash-image', 'gemini-3.1-flash-lite-image'];
  for (const model of candidates) {
    try {
      const r = await ai.models.generateContent({
        model,
        contents: 'A clean modern banner image for a coding school called Code Zone Plus, no text in image.',
        config: { responseModalities: ['IMAGE'] },
      });
      const parts = r?.candidates?.[0]?.content?.parts ?? [];
      const img = parts.find((p) => p.inlineData || p.inline_data);
      const data = img?.inlineData?.data ?? img?.inline_data?.data;
      const mime = img?.inlineData?.mimeType ?? img?.inline_data?.mime_type;
      if (data) {
        const bytes = Buffer.from(data, 'base64');
        console.log(`IMAGE VERIFIED model=${model} mime=${mime} bytes=${bytes.length} magic=${bytes.subarray(0, 4).toString('hex')}`);
        require('fs').writeFileSync(path.join(API, '..', '..', 'scratch', 'm9-img-probe.bin'), bytes);
        console.log('saved scratch/m9-img-probe.bin for inspection');
        process.exitCode = 0;
        return;
      }
      console.log(`NO_IMAGE model=${model} parts=${parts.length} text=${redact(parts[0]?.text ?? '').slice(0, 160)}`);
    } catch (e) {
      const msg = redact(e.message);
      const kind = /429|quota|exhausted|rate/i.test(msg) ? 'QUOTA/BLOCKED' : /not.?found|unsupported|not available|404/i.test(msg) ? 'MODEL_UNAVAILABLE' : /key|401|403|auth|permission/i.test(msg) ? 'AUTH' : 'ERROR';
      console.log(`FAIL model=${model} kind=${kind} msg=${msg}`);
    }
  }
  process.exitCode = 3;
})().catch((e) => { console.log('PROBE ERROR', redact(e.message || e)); process.exitCode = 4; });
