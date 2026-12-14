import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text().slice(0, 200)); });
await p.goto('http://localhost:8099/', { waitUntil: 'networkidle2' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const say = async m => { await p.click('#txt'); await p.type('#txt', m); await p.keyboard.press('Enter'); const t0 = Date.now(); await sleep(2600); const txt = await p.evaluate(() => { const l = [...document.querySelectorAll('#chat .msg')].filter(x => x.className.includes('in')); return l[l.length - 1] ? l[l.length - 1].querySelector('.b').innerText : ''; }); return txt; };
const reset = async () => { await p.evaluate(() => { window.__demo.setView('report'); const r = document.querySelector('#reset'); if (r) r.click(); window.__demo.setView('chat'); }); await sleep(300); };
const probes = [
  'لو جيت أعمل بوتوكس هيكلفني قد إيه بالظبط',
  'عايز اعرف بكاام البوتووكس',
  'el botox bekaam',
  'how much for the lip filler',
  'بتعملوا عملية شد بطن كاملة؟',
  'يا جماعة أنا جاي من إسكندرية مخصوص'
];
for (const m of probes) { await reset(); const t0 = Date.now(); const r = await say(m); console.log('> ' + m + '\n   [' + (Date.now() - t0) + 'ms] ' + r.replace(/\n/g, ' / ').slice(0, 200) + '\n'); }
// offline: the endpoint blocked
await reset();
await p.setRequestInterception(true);
p.on('request', r => { if (r.url().includes('pollinations')) r.abort(); else r.continue(); });
const off = await say('لو جيت أعمل بوتوكس هيكلفني قد إيه');
console.log('> endpoint blocked\n   ' + off.replace(/\n/g, ' / ').slice(0, 200));
console.log('stats:', JSON.stringify(await p.evaluate(() => window.LLM.stats)));
await b.close();
