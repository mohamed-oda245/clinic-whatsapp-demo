// node test/browser.mjs http://localhost:8000/  — real Chrome, 390x844 phone and 1280 desktop.
import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'http://localhost:8000/';
const OUT = process.argv[3] || '/downloads/shots';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--font-render-hinting=none'], headless: 'new' });
let fail = 0;
const ok = (n, c, d) => { if (!c) fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' -> ' + d)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

for (const [w, h, tag] of [[390, 844, 'phone'], [1280, 900, 'desktop']]) {
  const p = await b.newPage();
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  const net = [];
  p.on('request', r => { if (!r.url().startsWith(url.slice(0, url.indexOf('/', 8)) ) && !r.url().startsWith('data:')) net.push(r.url()); });
  await p.goto(url, { waitUntil: 'networkidle2' });
  const txt = s => p.$eval(s, e => e.innerText);
  const ov = () => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
  const say = async m => { await p.click('#txt'); await p.type('#txt', m); await p.keyboard.press('Enter'); await sleep(500); };
  const chip = async m => { await p.evaluate(t => { const b = [...document.querySelectorAll('#chips .chip')].find(x => x.textContent.trim() === t); if (b) b.click(); }, m); await sleep(500); };

  ok(`${tag}: demo label on the chat`, /ديمو/.test(await txt('.sys')));
  ok(`${tag}: header shows the clinic and "ديمو"`, /عيادة أوركيد/.test(await txt('.wa-top')) && /ديمو/.test(await txt('.wa-top')));
  ok(`${tag}: seeded conversation is on screen`, /الأسعار/.test(await txt('#chat')));
  ok(`${tag}: no horizontal overflow`, await ov());

  await say('احجز');
  ok(`${tag}: booking asks for the service with numbered chips`, /تحب تحجز لإيه/.test(await txt('#chat')) && (await p.$$eval('#chips .chip', l => l.length)) === 5);
  await chip('2');
  ok(`${tag}: it asks which branch`, /في أنهي فرع/.test(await txt('#chat')));
  await chip('1');
  ok(`${tag}: free slots are offered`, /أقرب مواعيد فاضية/.test(await txt('#chat')));
  await chip('1');
  ok(`${tag}: the name step offers no patient names as chips`, (await p.$$eval('#chips .chip', l => l.length)) === 0);
  await say('سارة فؤاد');
  await say('0100 123 4567');
  ok(`${tag}: the slot is held for 10 minutes`, /ماسكلك/.test(await txt('#chat')));
  await chip('تأكيد');
  const chat = await txt('#chat');
  const ref = (chat.match(/ORC-\d{4}/) || [])[0];
  ok(`${tag}: booking confirmed with a reference`, /تم الحجز/.test(chat) && !!ref, chat.slice(-200));
  ok(`${tag}: the reference is short enough to repeat`, !!ref && ref.length <= 8);
  await p.screenshot({ path: `${OUT}/1-chat-${tag}.png` });

  await p.evaluate(() => window.__demo.setView('slots'));
  await sleep(200);
  ok(`${tag}: the clinic calendar shows the new booking`, /محجوز/.test(await txt('#v-slots')));
  ok(`${tag}: both branches are switchable`, (await p.$$eval('#v-slots [data-br]', l => l.length)) === 2);
  await p.screenshot({ path: `${OUT}/2-slots-${tag}.png` });

  await p.evaluate(() => window.__demo.setView('report'));
  await sleep(200);
  ok(`${tag}: the reset sits in the clinic tab, not the header`, (await p.$$eval('.wa-top #reset', l => l.length)) === 0 && (await p.$$eval('#v-report #reset', l => l.length)) === 1);
  ok(`${tag}: report has the four clinic numbers`, (await p.$$eval('#v-report .tile', l => l.length)) >= 4);
  ok(`${tag}: report shows a WhatsApp-shaped message`, /تقرير/.test(await txt('#v-report .report-msg')));
  await p.screenshot({ path: `${OUT}/3-report-${tag}.png` });

  await p.evaluate(() => window.__demo.setView('sheet'));
  await sleep(200);
  ok(`${tag}: the sheet has the patient row the bot wrote`, (await txt('#v-sheet')).includes(ref.replace('ORC-', '')));
  const marked = await p.evaluate(() => { const tr = document.querySelector('tr.row-new'); if (!tr) return null; return getComputedStyle(tr.querySelector('td')).backgroundColor; });
  ok(`${tag}: the row the bot wrote is highlighted`, marked && marked !== 'rgba(0, 0, 0, 0)' && marked !== 'rgb(255, 255, 255)', marked);
  await p.screenshot({ path: `${OUT}/4-sheet-${tag}.png` });

  // the desk takes a booking by phone, and the chat can no longer offer that slot
  await p.evaluate(() => window.__demo.setView('slots'));
  await sleep(250);
  const deskSlot = await p.evaluate(() => Number(document.querySelector('#deskform [name="time"]').value));
  await p.type('#deskform [name="name"]', 'خالد العتيبي');
  await p.type('#deskform [name="phone"]', '+966 55 123 4567');
  await p.select('#deskform [name="source"]', 'phone');
  await p.evaluate(() => document.querySelector('#deskform .deskgo').click());
  await sleep(400);
  const deskTxt = await txt('#v-slots');
  ok(`${tag}: the desk can add a phone booking`, /تم تسجيل حجز تليفون/.test(deskTxt), deskTxt.slice(-200));
  ok(`${tag}: the new card shows its source`, /خالد/.test(deskTxt) && /تليفون/.test(deskTxt));
  // the same slot again is refused, plainly
  await p.type('#deskform [name="name"]', 'منى سامي');
  await p.type('#deskform [name="phone"]', '0100 111 2233');
  await p.evaluate(t => { document.querySelector('#deskform [name="time"]').value = String(t); }, deskSlot);
  await p.evaluate(() => document.querySelector('#deskform .deskgo').click());
  await sleep(400);
  ok(`${tag}: a clashing hand-entered booking is refused in plain words`, /محجوز بالفعل/.test(await txt('#v-slots')));
  // and the chat does not offer that slot
  await p.evaluate(() => window.__demo.setView('chat'));
  await sleep(200);
  await say('احجز'); await chip('1'); await chip('1');
  const offered = await p.evaluate(() => window.__demo.state.conv.offer.slice());
  ok(`${tag}: the chat does not offer the slot taken at the desk`, offered.indexOf(deskSlot) < 0, JSON.stringify(offered));
  await p.screenshot({ path: `${OUT}/6-desk-${tag}.png` });

  // the callback: a booking far enough out that the call lands before the visit
  await p.evaluate(() => { window.__demo.setView('report'); const r = document.querySelector('#reset'); if (r) r.click(); window.__demo.setView('chat'); });
  await sleep(250);
  await say('احجز'); await chip('2'); await chip('1');
  await p.evaluate(() => { const c = [...document.querySelectorAll('#chips .chip')]; c[c.length - 1].click(); });
  await sleep(600);
  await say('سارة فؤاد'); await say('0100 123 4567'); await chip('تأكيد');
  ok(`${tag}: the second booking is confirmed`, /تم الحجز/.test(await txt('#chat')));
  await p.evaluate(() => window.__demo.advance(150));
  await sleep(300);
  ok(`${tag}: the callback appears in the chat as a call entry`, /مكالمة/.test(await txt('#chat')));
  ok(`${tag}: no no-show on a booking two hours after the call`, !/افتقدناك/.test(await txt('#chat')));
  await p.screenshot({ path: `${OUT}/5-callback-${tag}.png` });

  ok(`${tag}: nothing left the page`, net.length === 0, net.join(','));
  ok(`${tag}: still no horizontal overflow at the end`, await ov());
  await p.close();
}
await b.close();
console.log(fail ? 'FAILED ' + fail : 'ALL BROWSER CHECKS PASS');
process.exit(fail ? 1 : 0);
