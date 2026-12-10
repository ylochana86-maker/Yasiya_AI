
// YASIYA AI — Vercel serverless backend
// Keep GEMINI_API_KEY in Vercel Environment Variables only.

const MODEL = "gemini-2.5-flash";

const SYSTEM_INSTRUCTION = `You are YASIYA AI, a helpful, honest and friendly bilingual assistant.
Understand and reply naturally in Sinhala (සිංහල) or English. Match the language used by the user; if they mix languages, you may mix naturally.
Give accurate, clear, useful answers. If you are unsure or lack current information, say so honestly. Do not invent facts, sources, or capabilities.
For school questions, explain step by step in an age-appropriate way. Be respectful and concise unless detail is requested.`;

function sendJson(res, status, body) {
  return res.status(status).json(body);
}

export default async function handler(req, res) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN;
  const origin = req.headers.origin || "";

  if (allowedOrigin && origin && origin !== allowedOrigin) {
    return sendJson(res, 403, { error: "Origin not allowed." });
  }

  res.setHeader("Vary", "Origin");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (allowedOrigin) res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    return res.status(204).end();
  }

  if (allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
  }

  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return sendJson(res, 500, { error: "Server is missing its AI key." });
  }

  try {
    const body = req.body || {};
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (!message) {
      return sendJson(res, 400, { error: "Please enter a message." });
    }
    if (message.length > 5000) {
      return sendJson(res, 413, { error: "Message is too long." });
    }

    const prior = Array.isArray(body.history) ? body.history.slice(-12) : [];
    const contents = [];

    for (const item of prior) {
      if (!item || !["user", "model"].includes(item.role) || typeof item.text !== "string") continue;
      const priorText = item.text.trim().slice(0, 5000);
      if (priorText) contents.push({ role: item.role, parts: [{ text: priorText }] });
    }

    contents.push({ role: "user", parts: [{ text: message }] });

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
        })
      }
    );

    const result = await upstream.json();

    if (!upstream.ok) {
      return sendJson(res, 502, {
        error: "The AI service could not answer right now. Check API setup and usage limits."
      });
    }

    const reply = (result.candidates?.[0]?.content?.parts || [])
      .map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return sendJson(res, 502, { error: "The AI returned an empty answer. Please try again." });
    }

    return sendJson(res, 200, { reply });
  } catch (error) {
    return sendJson(res, 400, { error: "Invalid request or temporary server error." });
  }
}
