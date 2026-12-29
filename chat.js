// Vercel serverless function: POST /api/chat
// Set GEMINI_API_KEY in Vercel -> Project Settings -> Environment Variables.
// Never put the key in index.html or commit it to GitHub.

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "Server is missing GEMINI_API_KEY. Add it in Vercel Environment Variables."
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const contents = body && Array.isArray(body.contents) ? body.contents : null;

    if (!contents || contents.length === 0 || contents.length > 30) {
      return res.status(400).json({ error: "Invalid conversation. Please send between 1 and 30 messages." });
    }

    // Keep only valid user/model turns and limit request size.
    const safeContents = contents.map((item) => {
      if (!item || !["user", "model"].includes(item.role) || !Array.isArray(item.parts)) {
        throw new Error("Invalid message format.");
      }
      const text = item.parts.map((part) => (part && typeof part.text === "string" ? part.text : "")).join("");
      if (!text.trim() || text.length > 12000) throw new Error("Message is empty or too long.");
      return { role: item.role, parts: [{ text }] };
    });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: safeContents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
        })
      }
    );

    const result = await response.json();
    if (!response.ok) {
      const message = result && result.error && result.error.message
        ? result.error.message
        : "Gemini request failed.";
      return res.status(response.status >= 500 ? 502 : response.status).json({ error: message });
    }

    const reply = result && result.candidates && result.candidates[0] &&
      result.candidates[0].content && result.candidates[0].content.parts
      ? result.candidates[0].content.parts.map((part) => part.text || "").join("")
      : "";

    if (!reply) return res.status(502).json({ error: "Gemini returned an empty response." });
    return res.status(200).json({ reply });
  } catch (error) {
    return res.status(400).json({ error: error.message || "Invalid request." });
  }
};
