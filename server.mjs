import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load .env without adding a dependency. Never commit .env.
const envPath = path.join(__dirname, '.env');
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.GEMINI_API_KEY;
const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const MAX_BODY = 1_000_000;

function send(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '', size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new Error('Request too large')); req.destroy(); return; }
      body += chunk;
    });
    req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    try { return send(res, 200, await readFile(path.join(__dirname, 'index.html'), 'utf8'), 'text/html; charset=utf-8'); }
    catch { return send(res, 500, { error: 'Could not load index.html' }); }
  }
  if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true, provider: 'Gemini', model: DEFAULT_MODEL });
  if (req.method !== 'POST' || url.pathname !== '/api/chat') return send(res, 404, { error: 'Not found' });
  if (!API_KEY) return send(res, 503, { error: 'Server is not configured. Add GEMINI_API_KEY to the private .env file and restart.' });

  try {
    const body = await readBody(req);
    const model = String(body.model || DEFAULT_MODEL).trim();
    if (!/^[A-Za-z0-9._-]{1,100}$/.test(model)) return send(res, 400, { error: 'Invalid model identifier' });
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const contents = messages
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content.slice(0, 100000) }] }));
    if (!contents.length || contents[contents.length - 1].role !== 'user') return send(res, 400, { error: 'A user message is required.' });
    const generationConfig = { temperature: Math.min(2, Math.max(0, Number(body.temperature ?? 0.7))) };
    const payload = { contents, generationConfig };
    if (typeof body.system === 'string' && body.system.trim()) payload.systemInstruction = { parts: [{ text: body.system.slice(0, 12000) }] };
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY }, body: JSON.stringify(payload), signal: AbortSignal.timeout(90000)
    });
    const raw = await upstream.text();
    let data; try { data = JSON.parse(raw); } catch { data = {}; }
    if (!upstream.ok) {
      const message = data?.error?.message || `Gemini request failed (${upstream.status})`;
      return send(res, upstream.status >= 500 ? 502 : upstream.status, { error: message });
    }
    const reply = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
    if (!reply) return send(res, 502, { error: 'Gemini returned no text. The response may have been blocked or empty.' });
    return send(res, 200, { reply, model });
  } catch (err) {
    return send(res, 500, { error: err.name === 'TimeoutError' ? 'Gemini request timed out. Try again.' : (err.message || 'Server error') });
  }
});
server.listen(PORT, () => console.log(`SHAURYA AI running at http://localhost:${PORT}`));
