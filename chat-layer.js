// llm.js - the conversation layer.
// The model reads the message and says what it is about. Facts still come from the engine:
// prices, slots, bookings and the answer text for every known topic are the engine's, never the model's.
// Any failure - no answer, a slow answer, a malformed reply, a number that is not in the clinic block -
// falls back to the engine with nothing shown to the patient.
(function () {
  const E = window.Engine;
  // The layer talks to a proxy you host, never to a provider directly: the key stays on the server.
  // With no proxy configured the layer is off and the engine answers everything, exactly as before.
  const endpoint = () => (typeof window !== "undefined" && window.CLINIC_LLM_PROXY) || "";
  const TIMEOUT_MS = 2000;
  const MAX_ANSWER = 260;
  const ROUTABLE = ["price", "hours", "address", "doctors", "services", "insurance", "pay", "park",
    "cancelPolicy", "walkin", "child", "wait", "offer", "book", "medical", "human", "complaint", "thanks"];

  const stats = { calls: 0, routed: 0, spoke: 0, fellBack: 0, rejected: 0, lastReason: "" };

  function allowedNumbers(lang) {
    const text = E.knowledge(lang) + " " + E.CLINIC.services.map(s => s.price).join(" ");
    const set = new Set((text.match(/\d+/g) || []));
    ["1", "2", "3", "9", "12", "18", "21", "2026"].forEach(n => set.add(n));
    return set;
  }

  function systemPrompt(lang) {
    const block = E.knowledge(lang === "en" ? "en" : "ar");
    return [
      "أنت مساعد عيادة على واتساب. مهمتك تفهم رسالة المريض وتحدد نيتها، وترد رد قصير طبيعي بمزاج مصري بسيط.",
      "القواعد الصارمة:",
      "1) المعلومات المسموح تستخدمها هي دي بس:\\n" + block,
      "2) ممنوع تقول أي سعر أو رقم مش مذكور في المعلومات دي. السعر والمواعيد بتيجي من النظام مش منك.",
      "3) أي سؤال طبي: ممنوع نصيحة أو تشخيص أو جرعة أو وعد بنتيجة. رد بجملة دافية إن الدكتور لازم يشوفها والفريق هيكلمه.",
      "4) رد بنفس لغة الرسالة: عربي، إنجليزي، أو فرانكو.",
      "5) لو الإجابة مش موجودة في المعلومات، خلي intent = \"handoff\" وقول إن الفريق هيرد.",
      "6) رد بـ JSON بس، من غير أي كلام تاني:",
      '{"intent":"price|hours|address|doctors|services|insurance|pay|park|cancelPolicy|walkin|child|wait|offer|book|medical|human|complaint|thanks|chat|handoff","answer":"جملة أو جملتين، أقل من 220 حرف"}'
    ].join("\n");
  }

  function parse(raw) {
    if (!raw || typeof raw !== "string") return null;
    const cleaned = raw.replace(/```json/gi, "```").split("```").filter(Boolean).join(" ").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      const o = JSON.parse(cleaned.slice(start, end + 1));
      if (!o || typeof o.intent !== "string") return null;
      return { intent: o.intent.toLowerCase().trim(), answer: typeof o.answer === "string" ? o.answer.trim() : "" };
    } catch (e) { return null; }
  }

  // the model may speak in its own words only about ordinary conversation, and only with numbers that exist
  function accept(m, lang) {
    if (!m.answer || m.answer.length > MAX_ANSWER) { stats.rejected++; stats.lastReason = "length"; return false; }
    if (/as an ai|كذكاء اصطناعي|كنموذج لغوي/i.test(m.answer)) { stats.rejected++; stats.lastReason = "self-reference"; return false; }
    const allowed = allowedNumbers(lang);
    const nums = m.answer.match(/\d+/g) || [];
    for (const n of nums) if (!allowed.has(n)) { stats.rejected++; stats.lastReason = "number " + n; return false; }
    if (m.intent === "medical" && /\b(خذ|خد|خدي|جرعة|قرص|مرهم|دوز|دوا)\b|take |dose|mg\b/i.test(m.answer)) { stats.rejected++; stats.lastReason = "medical advice"; return false; }
    return true;
  }

  async function ask(text, lang) {
    if (!endpoint()) { stats.lastReason = "no proxy configured"; return null; }
    stats.calls++;
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctl) ctl.abort(); }, TIMEOUT_MS);
    try {
      const res = await fetch(endpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctl ? ctl.signal : undefined,
        body: JSON.stringify({
          model: "openai",
          temperature: 0.3,
          max_tokens: 220,
          messages: [{ role: "system", content: systemPrompt(lang) }, { role: "user", content: String(text).slice(0, 500) }]
        })
      });
      if (!res || !res.ok) { stats.lastReason = "http " + (res && res.status); return null; }
      const j = await res.json();
      const content = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      return parse(content);
    } catch (e) {
      stats.lastReason = e && e.name === "AbortError" ? "timeout" : "error";
      return null;
    } finally { clearTimeout(timer); }
  }

  // returns "engine" or "model", and always leaves a reply in the conversation
  async function respond(s, text) {
    if (!endpoint()) { E.receive(s, text); return "engine"; }
    const plan = E.plan(s, text);
    const weak = plan.intent === "unknown" || plan.intent === "services";
    if (!weak) { E.receive(s, text); return "engine"; }
    const m = await ask(text, s.conv.lang);
    if (!m) { stats.fellBack++; E.receive(s, text); return "engine"; }
    if (ROUTABLE.indexOf(m.intent) >= 0) {
      stats.routed++;
      E.receive(s, text, m.intent);   // the engine answers from its own table, never the model's words
      return "model-routed";
    }
    if (accept(m, s.conv.lang)) {
      stats.spoke++;
      E.answer(s, text, m.answer, { intent: m.intent, handoff: m.intent === "handoff", why: "the assistant passed it to the clinic" });
      return "model";
    }
    stats.fellBack++;
    E.receive(s, text);
    return "engine";
  }

  // Proxy contract (any host, ~15 lines):
  //   POST <proxy>  {messages:[{role,content}], max_tokens:220, temperature:0.3}
  //   -> 200 {"choices":[{"message":{"content":"<json string>"}}]}   (OpenAI-compatible)
  //   The proxy adds the provider key server-side and forwards to the provider. Never put a key in this file.
  window.ChatLayer = { respond, ask, parse, accept, stats, endpoint, TIMEOUT_MS };
})();
