export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "ИИ пока не подключён: владелец сайта должен добавить OPENAI_API_KEY в переменные окружения Vercel." });
  }
  try {
    const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
    if (!messages.length || messages.length > 20) {
      return res.status(400).json({ error: "Некорректная история чата." });
    }
    const safeMessages = messages.map((m) => {
      if (!["user", "assistant"].includes(m?.role) || typeof m?.content !== "string") {
        throw new Error("Некорректное сообщение.");
      }
      return { role: m.role, content: m.content.slice(0, 4000) };
    });
    if (safeMessages[safeMessages.length - 1].role !== "user") {
      return res.status(400).json({ error: "Последнее сообщение должно быть от пользователя." });
    }
    const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        messages: [
          { role: "system", content: "Ты — дружелюбный ИИ-помощник сайта NEON HUB. Отвечай на русском, если пользователь не просит другой язык. Давай полезные, понятные и честные ответы." },
          ...safeMessages
        ],
        temperature: 0.7
      })
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      return res.status(502).json({ error: data?.error?.message || "Сервис ИИ временно недоступен." });
    }
    const reply = data?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return res.status(502).json({ error: "ИИ вернул пустой ответ." });
    }
    return res.status(200).json({ reply: reply.trim() });
  } catch (error) {
    return res.status(400).json({ error: error.message || "Ошибка запроса." });
  }
}
