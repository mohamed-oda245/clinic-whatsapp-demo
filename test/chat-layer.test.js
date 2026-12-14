// node test/llm.test.js - the conversation layer with the network mocked.
// Proves the three promises: the model only routes, numbers always come from the engine,
// and every failure falls back to the engine with nothing shown to the patient.
const E = require("../engine.js");
global.window = { Engine: E, CLINIC_LLM_PROXY: "https://proxy.example/clinic" };
const realFetch = global.fetch;
let mode = "ok", lastBody = null, lastUrl = null;

function mockFetch(handler) { global.fetch = handler; }
const okReply = obj => ({ ok: true, json: async () => ({ choices: [{ message: { content: typeof obj === "string" ? obj : JSON.stringify(obj) } }] }) });

require("../chat-layer.js");
const L = global.window.ChatLayer;

let n = 0, fail = 0;
const ok = (name, cond, detail) => { n++; if (!cond) fail++; console.log((cond ? "PASS " : "FAIL ") + name + (cond || detail === undefined ? "" : "  -> " + detail)); };
const last = s => { const m = [...s.messages].reverse().find(x => x.from === "bot" && x.kind !== "call"); return m ? m.text : ""; };

(async () => {
  // 1. a message the engine already understands never reaches the network
  let s = E.newState();
  let called = 0;
  mockFetch(async () => { called++; return okReply({ intent: "price", answer: "x" }); });
  const r1 = await L.respond(s, "بكام البوتوكس؟");
  ok("a known question is answered by the engine without a call", r1 === "engine" && called === 0);
  ok("and the price is the engine's", /3,500/.test(last(s)), last(s).slice(0, 60));

  // 2. an unusual phrasing: the model routes it, the engine answers with its own price
  s = E.newState();
  mockFetch(async () => okReply({ intent: "price", answer: "البوتوكس 3,500 جنيه" }));
  const r2 = await L.respond(s, "لو جيت أعمل بوتوكس هيكلفني قد إيه بالظبط");
  ok("an unusual price phrasing is routed to the engine's price answer", r2 === "model-routed" && /3,500/.test(last(s)), last(s).slice(0, 80));
  ok("the model's own wording is not used for a price", !/^البوتوكس 3,500 جنيه$/.test(last(s)));

  // 3. a number the clinic block does not contain is thrown away
  s = E.newState();
  mockFetch(async () => okReply({ intent: "chat", answer: "البوتوكس عندنا بـ 900 جنيه بس" }));
  const r3 = await L.respond(s, "طيب البوتوكس عامل ايه النهاردة");
  ok("an invented price is discarded and the engine answers", r3 === "engine", r3);
  ok("no invented number reaches the patient", !/900/.test(last(s)), last(s).slice(0, 80));

  // 4. ordinary conversation the model may answer in its own words
  s = E.newState();
  mockFetch(async () => okReply({ intent: "chat", answer: "أهلًا بيك يا فندم، تحت أمرك في أي وقت." }));
  const r4 = await L.respond(s, "يا جماعة أنا جاي من إسكندرية مخصوص");
  ok("small talk the engine cannot route may be answered by the model", r4 === "model", r4);
  ok("and that sentence is what the patient sees", /تحت أمرك/.test(last(s)));

  // 5. handoff from the model still lands with the clinic
  s = E.newState();
  mockFetch(async () => okReply({ intent: "handoff", answer: "دي حاجة مش عندي إجابة ليها، بس الفريق هيكلمك." }));
  const r5 = await L.respond(s, "عايز أعرف لو في حاجة تانية مش في القايمة");
  ok("a model handoff is spoken", r5 === "model" && /الفريق/.test(last(s)));
  ok("and it is logged as a handoff for the clinic", s.events.some(e => e.type === "handoff"));

  // 6. medical advice from the model is refused
  s = E.newState();
  mockFetch(async () => okReply({ intent: "chat", answer: "خد قرص مسكن كل 8 ساعات." }));
  const r6 = await L.respond(s, "لسه في وجع بعد العملية بقالي يومين");
  ok("the model is never allowed to give medical advice", !/قرص|مسكن/.test(last(s)), last(s).slice(0, 80));

  // 7. the fallbacks: error, bad JSON, no content, timeout
  const failures = [
    ["the network throws", async () => { throw new Error("offline"); }],
    ["the service answers 429", async () => ({ ok: false, status: 429, json: async () => ({}) })],
    ["the reply is not JSON", async () => okReply("مرحبا، أنا هنا")],
    ["the reply has no choices", async () => ({ ok: true, json: async () => ({}) })]
  ];
  for (const [name, handler] of failures) {
    s = E.newState();
    mockFetch(handler);
    const r = await L.respond(s, "سؤال غريب مش في القائمة");
    ok(name + " falls back to the engine silently", r === "engine", r);
    ok(name + " still leaves the patient an answer", last(s).length > 30);
  }

  // 8. a slow model: the engine answers within the two seconds
  s = E.newState();
  mockFetch((url, opts) => new Promise((res, rej) => {
    opts.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" })));
  }));
  const t0 = Date.now();
  const r8 = await L.respond(s, "سؤال غريب تاني");
  const took = Date.now() - t0;
  ok("a slow model is cut off at the timeout and the engine answers", r8 === "engine" && took < 2600, took + "ms");
  ok("the patient still gets a reply", last(s).length > 30);

  // 9. no key anywhere in the page
  const fs = require("fs");
  const files = ["index.html", "ui.js", "engine.js", "chat-layer.js", "data.js"];
  const leaked = files.filter(f => /(sk-[a-zA-Z0-9]{10,}|gsk_[a-zA-Z0-9]{10,}|api[_-]?key\s*[:=]\s*["'][^"']{8,})/i.test(fs.readFileSync(__dirname + "/../" + f, "utf8")));
  ok("no api key is in any file the browser loads", leaked.length === 0, leaked.join(","));
  ok("the layer only ever talks to a proxy", L.endpoint() === "https://proxy.example/clinic");
  // 10. with no proxy configured the layer is off and nothing goes to the network
  delete global.window.CLINIC_LLM_PROXY;
  const L2 = L;
  let hits = 0;
  mockFetch(async () => { hits++; return okReply({ intent: "price", answer: "x" }); });
  s = E.newState();
  const r10 = await L2.respond(s, "سؤال غريب مش في القائمة");
  ok("with no proxy there is no call at all", hits === 0 && r10 === "engine");
  ok("and the engine still answers", last(s).length > 30);
  global.window.CLINIC_LLM_PROXY = "https://proxy.example/clinic";

  global.fetch = realFetch;
  console.log("\n" + (fail ? fail + " FAILED of " + n : "ALL " + n + " LLM CHECKS PASS"));
  process.exit(fail ? 1 : 0);
})();
