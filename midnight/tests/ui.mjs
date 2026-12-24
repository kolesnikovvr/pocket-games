// Drives a headless Chromium with a faked clock. Usage: node tests/ui.mjs <browser.exe> <empty profile dir> <page url> <dir for screenshots>
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../docs/core.js';
const [exe, profile, url, shots] = process.argv.slice(2);
const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--disable-gpu', '--mute-audio', '--lang=en-GB', '--accept-lang=en-GB', '--renderer-process-limit=1', '--disable-extensions', '--disable-background-networking', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const kill = setTimeout(() => { console.log('timeout'); proc.kill(); process.exit(1); }, 100000);
const wsUrl = await new Promise(r => { let b = ''; proc.stderr.on('data', d => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) r(m[0]); }); });
const ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map(), problems = [], requests = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(JSON.stringify(m.error))) : w[0](m.result); }
  if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(m.params.entry.text + ' ' + (m.params.entry.url || ''));
  if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url); };
let sid; const send = (method, params = {}, s = sid) => new Promise((a, b) => { wait.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params, sessionId: s })); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
sid = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
for (const d of ['Page', 'Runtime', 'Log', 'Network']) await send(d + '.enable');
const js = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description + ' in ' + x); return r.result.value; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (name, full) => { const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!full, ...(full ? { clip: { x: 0, y: 0, width: await js('innerWidth'), height: await js('document.documentElement.scrollHeight'), scale: 1 } } : {}) }); fs.writeFileSync(`${shots}/${name}.png`, Buffer.from(data, 'base64')); };
const size = (width, height, mobile) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
// Date is shifted, performance.now is not: exactly what sleep, wake and a changed clock look like to the page.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `if(location.protocol!=='about:'){const R=Date;let shift=0;const iso=R.parse(sessionStorage.fake||'2026-12-24T12:00:00Z');shift=iso-R.now();window.setNow=t=>{shift=R.parse(t)-R.now();sessionStorage.fake=t};
  window.Date=class extends R{constructor(...a){a.length?super(...a):super(R.now()+shift)}static now(){return R.now()+shift}};window.copied=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{if(window.noClip)throw 1;copied.push(s)}}});}` });
await send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/London' });
await send('Emulation.setLocaleOverride', { locale: 'en-GB' });
const go = async (hash, time) => { await send('Page.navigate', { url: 'about:blank' }); await sleep(100); await send('Page.navigate', { url: url + hash }); await sleep(400); if (time) { await js(`setNow('${time}');location.reload()`); await sleep(600); } };
const text = q => js(`document.querySelector('${q}').textContent`);
const at = async time => { await js(`setNow('${time}');dispatchEvent(new Event('focus'))`); };
const click = q => js(`document.querySelector('${q}').click()`);
const ok = m => console.log('ok', m);
try {
  await size(375, 667, true);
  await go(''); await shot('example');
  assert.equal(await text('#names'), 'Mia · Auckland'); assert.match(await text('#count'), /^6d2[23]:\d\d:\d\d$/);
  assert.equal(await js('document.documentElement.scrollWidth'), 375); ok('example');

  // add people by typing
  await click('#main');
  const add = async (n, p) => { await js(`{const f=(i,v)=>{const e=document.getElementById(i);e.focus();e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))};f('name',${JSON.stringify(n)});f('place',${JSON.stringify(p)})}`); };
  await add('Lan', 'ha noi'); await shot('editor'); assert.match(await text('#options li'), /^Hanoi, Vietnam.*UTC\+7/);
  await js(`document.getElementById('add').click()`);
  // the reviewer's cases: nothing is added until a place is chosen
  const count = () => js(`document.querySelectorAll('#people li').length`);
  const enter = () => js(`document.getElementById('place').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))`);
  for (const q of ['USA', 'Georgia', 'Russia', 'Canada', 'busa', 'vancou', 'qqqq', '']) { await add('Bob', q); await click('#add'); await enter(); assert.equal(await count(), 1, q); assert.ok(await text('#error'), q); }
  await add('Bob', 'USA'); await click('#add'); await shot('country'); assert.match(await text('#error'), /several times/); assert.match(await text('#options li'), /^New York, United States/);
  await add('Bà ngoại Nguyễn Thị Ngọc Ánh Tuyết', 'UK'); await shot('long'); await enter(); assert.equal(await count(), 2); assert.match(await text('#people li:last-child .pick'), /Ánh Tuyết · London, United Kingdom/);
  await add('x'.repeat(41), 'Hanoi'); await click('#add'); assert.equal(await count(), 2); assert.match(await text('#error'), /40/);
  await click('#people li:last-child button:last-child'); assert.equal(await count(), 1);
  await add('Sam', 'vancou'); await click('#options li'); await js(`document.getElementById('add').click()`);
  await add('Zed', 'qqqq'); await js(`document.getElementById('add').click()`); assert.match(await text('#error'), /No such place/);
  await add('Zed', 'wellington'); await click('#done');
  assert.equal(await js(`document.getElementById('editor').open`), false);
  const list = [['Lan', 'hanoi'], ['Sam', 'vancouver'], ['Zed', 'wellington']].map(([name, place]) => ({ name, place }));
  assert.deepEqual(C.decode(await js('location.hash')).people, list);
  await click('#main'); await sleep(50); assert.deepEqual(C.decode((await js('copied[0]')).split('#')[1]).people, list); assert.equal(await text('#main'), 'Link copied');
  await js('window.noClip=1'); await click('#main'); await sleep(50); assert.equal(await js(`document.getElementById('manual').hidden`), false);
  ok('add, search, link, copy, no clipboard');

  // the night
  const L = '#' + C.encode(list);
  await go(L, '2026-12-31T10:59:58.500Z'); assert.equal(await text('#names'), 'Zed · Wellington'); assert.equal(await text('#tally'), 'Nobody is in 2027 yet');
  await sleep(2300); assert.equal(await text('#names'), 'Happy New Year, Zed!'); await shot('midnight');
  await at('2026-12-31T16:00:00Z'); await sleep(1100); assert.equal(await text('#tally'), '1 of 3 already in 2027'); assert.match(await text('.floor.in .clock'), /^Fri 0?5:00/);
  await at('2027-01-01T07:00:20Z'); assert.equal(await text('#names'), 'Happy New Year, Sam!'); assert.match(await text('#label'), /While you were away: Lan/); ok('live midnight, sleep and wake');
  await at('2026-12-31T16:59:00Z'); await js(`dispatchEvent(new Event('focus'))`); assert.equal(await js(`document.querySelectorAll('.floor.in').length`), 1); assert.doesNotMatch(await text('#label'), /away/); ok('clock set back');
  await go(L, '2027-01-03T12:00:00Z'); assert.equal(await text('#count'), '2027'); assert.equal(await text('#tally'), 'Everyone is in 2027'); assert.equal(await text('#names'), 'Sam · Vancouver'); await shot('after');
  await at('2027-01-08T00:00:01Z'); assert.equal(await text('#tally'), 'Nobody is in 2028 yet'); assert.equal(await text('#sign'), '2028'); assert.match(await text('#count'), /^357d/); ok('after and rollover');

  // preview
  await go('', '2026-12-24T12:00:00Z'); await click('#watch'); await sleep(9000); await shot('preview'); const t0 = Date.now();
  while (await js(`document.body.classList.contains('previewing')`)) { assert.ok(Date.now() - t0 < 30000); await sleep(400); }
  assert.match(await text('#count'), /^6d/); assert.equal(await js(`document.querySelectorAll('.floor.in').length`), 0); ok('preview runs and returns to real time');

  await go('#' + C.encode([{ name: 'Q', place: 'Mars/Base' }])); assert.equal(await text('#names'), 'Q'); assert.equal(await js(`document.getElementById('watch').hidden && document.getElementById('lost').hidden`), true);

  // hostile, damaged, big, languages, sizes
  const wild = [['<img src=x onerror=alert(1)>', 'hcmc'], ['"><script>alert(1)</script>', 'petropavlovsk'], ['WWWWWWWWWWWWWWWWWWWWWWWW', 'petersburg'], ['سارة محمد', 'amman'], ['👨‍👩‍👧‍👦👨‍👩‍👧‍👦👨‍👩‍👧‍👦', 'london'], ['A', 'dublin'], ['Bà Nội', 'lisbon'], ['C', 'reykjavik'], ['Q', 'Mars/Base'], ['Anh', 'marquesas'], ['Kim', 'baker'], ['Lou', 'kiritimati']].map(([name, place]) => ({ name, place }));
  await go('#' + C.encode(wild), '2026-12-31T23:59:00Z'); await shot('wild', true);
  assert.equal(await js('document.images.length+document.scripts.length'), 1); assert.equal(await js('document.documentElement.scrollWidth'), 375);
  await click('#edit'); await add('Ann', 'paris'); await js(`document.getElementById('add').click()`); assert.equal(await js(`document.querySelectorAll('#people li').length`), 12); assert.match(await text('#error'), /Twelve/);
  await go(L.slice(0, -5)); assert.match(await text('#notice'), /damaged/); ok('hostile and damaged links, limit of 12');
  for (const l of ['ru', 'vi']) { await js(`{const s=document.getElementById('lang');s.value='${l}';s.dispatchEvent(new Event('change'))}`); await go(''); await shot(l); assert.ok(await js('document.documentElement.scrollWidth') <= 375); }
  await js(`{const s=document.getElementById('lang');s.value='en';s.dispatchEvent(new Event('change'))}`);
  await size(320, 568, true); await go(''); assert.equal(await js('document.documentElement.scrollWidth'), 320);
  await size(1280, 800, false); await go('', '2026-12-31T21:30:00Z'); await shot('desktop'); ok('languages, 320 px, desktop');
  // the picture shown with shared links: the real page, larger title, no controls
  await size(1200, 630, false); await go('', '2026-12-31T17:20:00Z');
  await js(`{const c=new CSSStyleSheet();c.replaceSync('main{max-width:1120px;grid-template-columns:510px 1fr;padding-top:0}.side{position:static;padding-top:128px}.top{position:absolute;left:40px;top:28px;padding:0}.top h1{font-size:54px;white-space:nowrap}#sound,#lang,.actions{display:none!important}#notice{font-size:25px;margin-top:26px}.house{padding-top:26px}#names{font-size:30px}#label,#tally{font-size:21px}#count{font-size:76px}html{overflow:hidden}');document.adoptedStyleSheets=[c];document.getElementById('notice').textContent='Who reaches the New Year first? One link for everyone you love.'}`);
  await sleep(200); await shot('card');
  assert.deepEqual(problems, []); assert.deepEqual(requests.filter(r => !r.startsWith(new URL(url).origin) && !r.startsWith('about:')), []); ok('no errors, no outside requests');
} catch (e) { console.log('FAIL', e.message, problems); process.exitCode = 1; }
clearTimeout(kill); try { await send('Browser.close', {}, undefined); } catch { proc.kill(); }
process.exit();
