/* Minimal Gemini quota probe — one 1-token generateContent. Prints only status, never the key. */
const path = require('path');
const API = 'c:\\Users\\ibrah\\Downloads\\workspace-8be39183-d3c6-45bb-9e67-c734b2b10fa6\\services\\companyos-api';
process.loadEnvFile(path.join(API, '.env'));
const { GoogleGenAI } = require(path.join(API, 'node_modules', '@google', 'genai'));
const key = (process.env.GEMINI_API_KEY || '').trim();
const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
console.log('key present:', key.length > 5, '| model:', model);
(async () => {
  const ai = new GoogleGenAI({ apiKey: key });
  try {
    const r = await ai.models.generateContent({ model, contents: 'Name three marketing channels for a B2B software company. One line each.', config: { maxOutputTokens: 200 } });
    const txt = (r.text || '').slice(0, 200);
    console.log('RESULT: AVAILABLE | chars=' + (r.text || '').length + ' | text=' + JSON.stringify(txt));
    process.exitCode = (r.text && r.text.length > 0) ? 0 : 4;
  } catch (e) {
    const msg = String(e && (e.message || e)).replace(/AIza[0-9A-Za-z_\-]{20,}|AQ\.[0-9A-Za-z_\-]+/g, '[REDACTED]').slice(0, 900);
    const q = /429|QUOTA|RATE|limit|exhaust/i.test(msg) ? 'QUOTA/RATE-BLOCKED' : 'ERROR';
    console.log('RESULT: ' + q + ' | ' + msg);
    process.exitCode = 3;
  }
})();
