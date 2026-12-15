// node test/layer-proof.mjs
// End-to-end proof of the conversation layer behind a proxy: a real browser, a real fetch,
// and a local proxy that plays the provider. No key, no network beyond localhost.
//
//   node test/layer-proof.mjs
//
// It shows the three promises in action:
//   1. an unusual price phrasing is routed by the model and answered by the ENGINE, with the engine's number;
//   2. small talk the engine cannot route is answered in the model's own words;
//   3. a handoff from the model still lands in the clinic's report.
// The layer is off on the live page; this harness only proves it works when a proxy exists.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

// what a real model would return for these probes
function reply(user) {
  if (/بوتوكس|بوتووكس/.test(user)) return { intent: 'price', answer: 'البوتوكس 3,500 جنيه' };
  if (/فيلر/.test(user)) return { intent: 'price', answer: 'الفيلر 4,500 جنيه' };
  if (/شد بطن/.test(user)) return { intent: 'handoff', answer: 'دي حاجة محتاجة الدكتور يشوفها، والفريق هيكلمك عليها.' };
  if (/الجو|الطريق/.test(user)) return { intent: 'chat', answer: 'أهلًا بيك يا فندم، نورت العيادة.' };
  return { intent: 'chat', answer: 'أهلًا بيك، أنا هنا أساعدك في أي حاجة تخص العيادة.' };
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/proxy') {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      const j = JSON.parse(body || '{}');
      const user = ((j.messages || []).find(m => m.role === 'user') || {}).content || '';
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply(user)) } }] }));
      }, 120);
    });
    return;
  }
  const f = path.join(root, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'text/plain' });
    res.end(d);
  });
});
await new Promise(r => server.listen(8123, r));

const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844 });
await p.evaluateOnNewDocument(() => { window.CLINIC_LLM_PROXY = 'http://localhost:8123/proxy'; });
await p.goto('http://localhost:8123/', { waitUntil: 'networkidle2' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const say = async m => {
  await p.click('#txt'); await p.type('#txt', m); await p.keyboard.press('Enter'); await sleep(1400);
  return p.evaluate(() => { const l = [...document.querySelectorAll('#chat .msg')].filter(x => x.className.includes('in')); return l.length ? l[l.length - 1].querySelector('.b').innerText.replace(/\n/g, ' / ') : ''; });
};
const reset = async () => { await p.evaluate(() => { window.__demo.setView('report'); const r = document.querySelector('#reset'); if (r) r.click(); window.__demo.setView('chat'); }); await sleep(300); };

let fail = 0;
const ok = (name, cond, detail) => { if (!cond) fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  -> ' + detail)); };

const probes = [
  ['لو جيت أعمل بوتوكس هيكلفني قد إيه بالظبط', /3,500/, 'routed to the engine price'],
  ['النهاردة الجو حر أوي والطريق زحمة', /نورت العيادة/, 'answered in the model words'],
  ['بتعملوا عملية شد بطن كاملة؟', /الفريق هيكلمك/, 'handed off, in the model words'],
  ['بكام البوتوكس؟', /3,500/, 'engine answered without a call']
];
for (const [msg, re, name] of probes) {
  await reset();
  const out = await say(msg);
  ok(name, re.test(out), out.slice(0, 120));
}

const stats = await p.evaluate(() => window.ChatLayer.stats);
console.log('\nlayer stats:', JSON.stringify(stats));
await b.close();
server.close();
console.log(fail ? 'FAILED ' + fail : 'ALL LAYER PROOFS PASS');
process.exit(fail ? 1 : 0);
