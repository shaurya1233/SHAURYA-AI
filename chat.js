export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'Server is not configured. Add GEMINI_API_KEY in your hosting environment variables.' });
  try {
    const body = req.body || {};
    const model = String(body.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
    if (!/^[A-Za-z0-9._-]{1,100}$/.test(model)) return res.status(400).json({ error: 'Invalid model identifier' });
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const contents = messages.filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content.slice(0, 100000) }] }));
    if (!contents.length || contents[contents.length - 1].role !== 'user') return res.status(400).json({ error: 'A user message is required.' });
    const temperature = Number(body.temperature ?? 0.7);
    const payload = { contents, generationConfig: { temperature: Number.isFinite(temperature) ? Math.min(2, Math.max(0, temperature)) : 0.7 } };
    if (typeof body.system === 'string' && body.system.trim()) payload.systemInstruction = { parts: [{ text: body.system.slice(0, 12000) }] };
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify(payload), signal: AbortSignal.timeout(90000)
    });
    const raw = await upstream.text(); let data; try { data = JSON.parse(raw); } catch { data = {}; }
    if (!upstream.ok) return res.status(upstream.status >= 500 ? 502 : upstream.status).json({ error: data?.error?.message || `Gemini request failed (${upstream.status})` });
    const reply = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
    if (!reply) return res.status(502).json({ error: 'Gemini returned no text.' });
    return res.status(200).json({ reply, model });
  } catch (error) {
    return res.status(500).json({ error: error.name === 'TimeoutError' ? 'Gemini request timed out. Try again.' : 'The AI service could not complete the request.' });
  }
}
