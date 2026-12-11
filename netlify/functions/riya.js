const MODEL = process.env.HF_MODEL || "openai/gpt-oss-120b:fastest";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const key = process.env.HF_TOKEN;
  if (!key) return json({ error: "HF_TOKEN set nahi hai" }, 500);

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }

  const clean = (Array.isArray(body.messages) ? body.messages.slice(-20) : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!clean.length) return json({ error: "no messages" }, 400);

  try {
    const r = await fetch("https://router.huggingface.co/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: MODEL,
        messages: clean,
        temperature: 0.6,
        max_tokens: 1200,
      }),
    });
    if (!r.ok) return json({ error: "upstream", status: r.status }, 502);
    const data = await r.json();
    const text = data.choices?.[0]?.message?.content || "";
    const m = text.match(/\{[\s\S]*\}/);
    let out;
    try { out = JSON.parse(m ? m[0] : text); } catch { return json({ error: "bad model json" }, 502); }
    return json({
      correction: out.correction || null,
      praise: String(out.praise || ""),
      reply: String(out.reply || ""),
    });
  } catch {
    return json({ error: "server error" }, 502);
  }
};
