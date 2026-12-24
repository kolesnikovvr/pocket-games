// The page in a real browser, with fingers, wrong clocks and a broken network.
// Usage: node tests/ui.mjs <chrome.exe> <empty profile folder> <folder for screenshots> [real]
// With "real" it also seals a letter 40 seconds ahead and opens it through the real drand network.
import assert from 'node:assert/strict';
import { chrome, serve, sleep } from './browser.mjs';
import { ageFile } from './wasm.mjs';
const [exe, profile, out, real] = process.argv.slice(2);
const url = 'http://127.0.0.1:8817/pocket-games/sealed/', day = 864e5;
const srv = await serve(8817), b = await chrome(exe, profile);
const kill = setTimeout(async () => { console.log('timeout'); await b.close(); process.exit(1); }, 170000);
const ok = s => console.log('ok', s);
const key1000 = 'b44679b9a59af2ec876b1a6b1ad52ea9b1615fc3982b19576350f93447cb1125e342b73a8dd2bacbe47e4b6b63ed5e39';
const hash = t => t.js('location.hash'), outside = t => t.requests.filter(r => !r.startsWith('http://127.0.0.1:8817/'));
const typeLetter = async (t, text, gap) => { await t.tap('#text'); await t.type(text, gap); };
const sealIt = async t => { await t.tap('#seal'); await t.until(`document.getElementById('stage').dataset.step==='3'&&!document.getElementById('sealed').hidden&&!document.querySelector('.busy')`); await sleep(450); };
const swipe = async (t, y) => { let p = { x: 180, y: 500 }; await t.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); for (let i = 0; i < 10; i++) { p = { x: 180, y: p.y - y / 10 }; await t.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); await sleep(16); } await t.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300); };
try {
  const t = await b.tab(); await t.size(375, 667);
  await t.go(url);
  // first screen
  assert.equal(await t.js('document.documentElement.scrollWidth'), 375);
  assert.ok(await t.js(`document.getElementById('seal').getBoundingClientRect().bottom<=667&&document.querySelector('.close p').getBoundingClientRect().bottom<=667`), 'button and limits on the first screen');
  assert.ok(await t.js(`[...document.querySelectorAll('.sheet,.kinds,.pocket')].every(e=>e.scrollWidth<=e.clientWidth+1)`));
  // the page stays offline while writing and sealing
  const loaded = t.requests.length;
  await t.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await t.tap('#seal'); assert.match(await t.text('#trouble'), /Write something first/);
  await t.tap('.kinds label:nth-of-type(2)'); assert.match(await t.text('#question'), /should they read/);
  const secret = 'Dear Bo, <img src=x onerror=alert(1)>\n<b>2028</b> & "all" of it: котики 🎈';
  await typeLetter(t, secret.slice(0, 12), 40); assert.equal(await t.seen('#trouble'), false);
  await t.type(secret.slice(12)); await t.key('Escape', 27);
  assert.match(await t.text('#kept'), /stays in this tab/); assert.ok((await t.js(`sessionStorage.getItem('pocket-games.sealed.draft')`)).includes('Dear Bo'));
  assert.equal(await t.js(`document.getElementById('text').value`), secret);
  await t.tap('#from'); await t.type('Ann <i>Lee</i>\u202e');
  await sealIt(t); const L = await hash(t);
  assert.equal(await t.text('#headline'), 'Sealed.'); assert.match(await t.text('#left'), /^37\d days/); assert.match(await t.text('#when'), /1 January 2028 at 00:00 UTC. For you that is 31 December 2027 at 19:00/);
  assert.equal(await t.text('#by'), 'from Ann <i>Lee</i>'); assert.equal(t.requests.length, loaded, 'no request while sealing');
  ok('sealed offline, by touch');
  // nothing of the text is left
  assert.equal(await t.js(`[document.getElementById('text').value,document.getElementById('from').value,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].join().includes('Bo')||document.documentElement.innerHTML.includes('Dear Bo')`), false);
  assert.equal(await t.js(`(async()=>JSON.stringify([Object.keys(localStorage),document.cookie,(await indexedDB.databases()).length,(await caches.keys()).length]))()`), '[[],"",0,0]');
  assert.ok((await t.js('location.href')).length < 1900); assert.match(L, /^#1[\w-]+E$/);
  await t.tap('#copy'); assert.equal(await t.js('copied[0]'), url + L); assert.equal(await t.text('#copy'), 'Copied');
  await t.js('window.noClip=1'); await t.tap('#copy'); assert.equal(await t.js(`document.getElementById('address').value`), url + L);
  // files
  await t.tap('#file'); await t.until('files.length===1'); await t.tap('#ics');
  const [txt, ics] = await t.js(`Promise.all(files.map(f=>f.text()))`);
  assert.ok(txt.includes(url + L + '\r\n')); assert.ok(txt.replace(/\r/g, '').includes(await ageFile(L.slice(1)))); assert.ok(!txt.includes('Dear Bo'));
  assert.ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75)); const flat = ics.replace(/\r\n /g, '');
  assert.match(flat, /DTSTART:20280101T000000Z\r\n/); assert.ok(flat.includes('URL:' + url + L + '\r\n')); assert.match(flat, /TRIGGER:PT0S/);
  ok('nothing left behind, copy, file, calendar');
  await t.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // the reader, reload, share
  await t.js(`sessionStorage.share=1`); await t.go(url + L); assert.match(await t.text('#headline'), /^Sealed until 1\s+January\s+2028$/);
  await t.tap('#share'); assert.equal(await t.js('shared[0]'), url + L);
  await t.shot(out + '/reader.png', true); await t.send('Page.reload'); await sleep(500); assert.match(await t.text('#headline'), /^Sealed until/);
  assert.deepEqual(outside(t), []);
  for (const tail of ['.', ')', '&fbclid=abc', '%22']) { await t.go(url + L + tail); assert.match(await t.text('#headline'), /^Sealed until/, tail); }
  // too early, asked for real or in play
  if (!real) { await t.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] }); t.answer = u => ({ status: u.includes('api.drand.sh') ? 425 : 404 }); }
  await t.tap('#try'); assert.match(await t.text('#request'), /api\.drand\.sh.*drand\.cloudflare\.com/); assert.deepEqual(outside(t), []);
  await t.tap('#break'); await t.until(`!document.getElementById('answer').hidden`, 20000); assert.match(await t.text('#answer'), /^Still sealed.*nobody can open/); await t.shot(out + '/early.png', true);
  assert.equal(outside(t).length, 2); ok('too early' + (real ? ', answered by the real network' : ''));

  // wrong clocks
  if (real) await t.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
  t.answer = () => ({ status: 425 });
  await t.js(`setShift(400*${day})`); await t.go(url + L); assert.match(await t.text('#headline'), /by this clock/); await t.shot(out + '/due.png', true);
  await t.tap('#break'); await t.until(`!document.getElementById('answer').hidden`); assert.match(await t.text('#answer'), /clock of this device may be fast[^]*closed or moved[^]*intact[^]*round 45831412/); await t.shot(out + '/gone.png', true); assert.equal(await t.js(`document.getElementById('read').hidden`), true);
  t.answer = () => 'fail'; await t.tap('#break'); await t.until(`document.getElementById('answer').innerText.includes('Neither')`);
  t.answer = u => ({ status: 200, body: JSON.stringify({ round: 45831412, signature: key1000 }) }); await t.tap('#break'); await t.until(`document.getElementById('answer').innerText.includes('genuine')`);
  t.answer = () => ({ status: 200, body: '<html>login</html>' }); await t.tap('#break'); await t.until(`document.getElementById('answer').innerText.includes('without a key')`);
  t.answer = () => ({ status: 410 }); await t.tap('#break'); await sleep(200); await t.until(`document.getElementById('answer').innerText.includes('without a key')`); assert.match(await t.text('#answer'), /round 45831412/);
  // the live clock crosses the date while the page is open
  await t.js(`setShift(${Date.UTC(2028, 0, 1)}-(Date.now()-(+sessionStorage.shift))-2500)`); await t.go(url + L); assert.match(await t.text('#left'), /^00:0\d left/); await sleep(3300); assert.match(await t.text('#headline'), /by this clock/); assert.ok(await t.seen('#break'));
  await t.js('setShift(0)'); await sleep(1100); assert.match(await t.text('#headline'), /^Sealed until/); assert.equal(await t.seen('#break'), false); ok('wrong clocks, false keys, no network');

  // a letter whose moment has passed: the second address answers
  const seal2 = async (text, from) => { await t.go(url + '?opens=1692806364'); await typeLetter(t, text); if (from) { await t.tap('#from'); await t.type(from); } await sealIt(t); return hash(t); };
  const P = await seal2(secret, 'Ann'); let asked = [];
  t.answer = u => { asked.push(u); return u.includes('cloudflare') ? { status: 200, body: JSON.stringify({ round: 1000, signature: key1000 }) } : 'fail'; };
  await t.go(url + P); await t.tap('#break'); for (let i = 0; i < 9; i++) { await t.shot(`${out}/open${i}.png`); await sleep(170); }
  await t.until(`!document.getElementById('read').hidden`); assert.equal(await t.js(`document.getElementById('letter').textContent`), secret); assert.equal(await t.js('document.images.length'), 0);
  assert.equal(await t.text('#signed'), 'Ann'); assert.equal(await t.seen('#changed'), false); assert.equal(asked.length, 2); assert.ok(asked[0].endsWith('/public/1000')); await sleep(700); await t.shot(out + '/read.png', true);
  await t.tap('#keep'); assert.ok((await t.js('files.at(-1).text()')).includes('<b>2028</b>'));
  await t.tap('#read .again'); assert.ok(await t.seen('#text')); assert.equal(await t.js(`document.getElementById('letter').textContent`), ''); ok('opened through the second address, markup shown as text');

  // damaged, foreign, newer
  for (const [h, re] of [[L.slice(0, -1), /incomplete/], [L.slice(0, 200), /incomplete/], [L.slice(0, 90) + 'xx' + L.slice(92), /incomplete/], ['#2' + L.slice(2), /newer page/], ['#top', /incomplete/], ['#1<script>alert(1)</script>', /incomplete/], ['#%E0%A4%A', /incomplete/], ['#1' + 'A'.repeat(300000) + 'E', /incomplete/]]) { await t.go(url + h); assert.match(await t.text('#wrong'), re, h.slice(0, 40)); assert.equal(await t.seen('#stage'), false); }
  await t.go(url + L.slice(0, 90)); await t.shot(out + '/broken.png', true); 
  await t.js('files.length=0'); await t.go(url + L); await t.tap('#file'); await t.until('files.length===1'); const en = await t.js('files[0].text()'); await t.tap('#lang'); await t.tap('#file'); await t.until('files.length===2'); const ru = await t.js('files[1].text()'); await t.tap('#lang');
  assert.ok(en.includes('round 45831412') && ru.includes('раунда 45831412'));
  const wrapped = (url + L).replace(/(.{70})/g, '$1\n');
  for (const [name, s] of Object.entries({ after: `${url + L}\nOpen it in 2028!`, around: `Hi Bo! Here: ${url + L} Every good thing, E. 2028`, wrapped: `Look: ${wrapped}\nEVERY word sticks here`, quoted: '> ' + wrapped.replace(/\n/g, '\n> ') + '\n> Привет', code: L.slice(1), en, ru, second: `${url + L.slice(0, 150)} was cut, this is whole: ${url + L}.` })) {
    await t.go(url + L.slice(0, 90)); await t.js(`document.getElementById('pasted').value=${JSON.stringify(s)}`); await t.tap('#retry'); await t.until(`!document.getElementById('sealed').hidden||!document.getElementById('still').hidden`); assert.ok(await t.seen('#stage'), 'repair: ' + name); assert.equal(await hash(t), L, name);
  }
  await t.go(url + L.slice(0, 90)); for (const s of ['', 'hello', url + L.slice(0, 90)]) { await t.js(`document.getElementById('pasted').value=${JSON.stringify(s)}`); await t.tap('#retry'); await t.until(`!document.getElementById('still').hidden`); assert.match(await t.text('#still'), /no whole letter/); }
  await t.js(`document.getElementById('pasted').value=${JSON.stringify(url + '#2' + L.slice(2))}`); await t.tap('#retry'); await t.until(`document.getElementById('wrong').innerText.includes('newer page')`); ok('damaged links, repair from messages and saved files');

  // two letters from the same long name get different calendar entries
  const uids = []; for (let i = 0; i < 2; i++) { await t.go(url); await typeLetter(t, 'same'); await t.tap('#from'); await t.type('Александра Константинова-Преображенская'); await sealIt(t); await t.tap('#ics'); uids.push(/UID:[^@]+@/.exec((await t.js('files.at(-1).text()')).replace(/\r\n /g, ''))[0]); }
  assert.notEqual(uids[0], uids[1]); assert.equal(uids[0].length, 45); ok('calendar entries');

  // Russian plurals
  await t.tap('#lang'); const at = async ms => { await t.js(`setShift(${Date.UTC(2028, 0, 1)}-(Date.now()-(+sessionStorage.shift||0))-${ms})`); await sleep(1100); return t.text('#left'); };
  assert.equal(await at(1 * day + 2 * 36e5 + 9e4), 'Ещё 1 день 2 часа'); assert.equal(await at(22 * day + 5 * 36e5 + 9e4), 'Ещё 22 дня 5 часов'); assert.equal(await at(111 * day + 21 * 36e5 + 9e4), 'Ещё 111 дней 21 час'); assert.equal(await at(36e5 + 4 * 6e4 + 9e3), 'Ещё 1 час 4 минуты');
  await t.js('setShift(0)'); await t.shot(out + '/ruSealed.png', true); await t.tap('#lang'); ok('Russian plurals');

  // length
  await t.go(url); await typeLetter(t, 'Я думаю, что к этому дню мы всё-таки переедем. '.repeat(3)); const roomy = await t.text('#room'); assert.match(roomy, /Room for about/);
  const words = 'sea boat Bo house winter money garden letter friend never often maybe Paris train summer 2027 cat bread music quarrel'.split(' '); let long = '', x = 7; while (long.length < 6000) { x = x * 48271 % 2147483647; long += words[x % words.length] + ' '; }
  await t.js(`document.getElementById('text').value=''`); await typeLetter(t, long); assert.match(await t.text('#room'), /too long/); await t.shot(out + '/long.png');
  await t.tap('#seal'); assert.match(await t.text('#trouble'), /too long/); assert.equal(await t.js(`document.getElementById('text').value`), long.trimEnd() + ' '); assert.equal(await hash(t), '');
  let lo = 0, hi = long.length; const fits = async n => t.js(`{const e=document.getElementById('text');e.value=${JSON.stringify(long)}.slice(0,${n});e.dispatchEvent(new Event('input'));document.getElementById('room').className===''}`);
  while (hi - lo > 1) { const m = lo + hi >> 1; if (await fits(m)) lo = m; else hi = m; }
  await fits(lo); await sealIt(t); const n = (await t.js('location.href')).length; assert.ok(n <= 1900 && n > 1800, 'length ' + n); ok(`the longest letter gives a link of ${n} characters (${lo} characters of text here)`);
  await t.go(url); await t.js(`{const e=document.getElementById('text');e.value='я'.repeat(2e5);e.dispatchEvent(new Event('input'))}`); assert.match(await t.text('#room'), /too long/);

  ok('huge paste');
  // a draft survives a reload; two tabs; blocked storage; frame; Enter twice
  t.dialogs.length = 0; await t.js(`sessionStorage.removeItem('pocket-games.sealed.draft')`); await t.js(`document.getElementById('text').value=''`); await t.go(url); await t.js(`document.getElementById('text').value=''`); await t.tap('.kinds label:nth-of-type(4)'); await typeLetter(t, 'draft <b>'); await t.tap('#from'); await t.type('Zoe'); await t.send('Page.reload'); await sleep(600);
  assert.deepEqual(await t.js(`[document.getElementById('text').value,document.getElementById('from').value,document.querySelector('[name=kind]:checked').value]`), ['draft <b>', 'Zoe', '3']); assert.deepEqual(t.dialogs, []);
  await t.go(url + L); await t.tap('#facts .again'); assert.equal(await t.js(`document.getElementById('text').value`), 'draft <b>');
  ok('reload asks');
  const u = await b.tab(); await u.size(375, 667); await u.go(url + L); await typeLetter(t, 'one'); assert.match(await u.text('#headline'), /^Sealed until/); assert.equal(await t.js(`document.getElementById('text').value`).then(v => v.endsWith('one')), true); assert.equal(await u.js(`sessionStorage.length`), 0);
  await u.go(url); await typeLetter(u, 'two'); await t.tap('#seal'); await t.tap({ x: 180, y: 300 }); await sleep(100); await sealIt(u); assert.notEqual(await hash(t), await hash(u)); await u.close();
  const w = await b.tab(v => v.send('Page.addScriptToEvaluateOnNewDocument', { source: `for(const k of ['localStorage','sessionStorage'])Object.defineProperty(window,k,{get(){throw Error('blocked')}})` })); await w.size(320, 568); await w.go(url); assert.equal(await w.js('document.documentElement.scrollWidth'), 320); assert.match(await w.text('#kept'), /does not keep drafts/); await w.shot(out + '/320.png', true); await w.tap('#lang'); assert.match(await w.text('.tag'), /Не открывать/); assert.equal(await w.js('document.documentElement.scrollWidth'), 320); await w.shot(out + '/320ru.png', true);
  await w.size(375, 667); await w.go(url); await w.tap('#lang'); await w.js('scrollTo(0,0)'); for (let i = 0; i < 4; i++) assert.ok(await w.js(`document.querySelectorAll('[name=kind]')[${i}].click(),document.querySelector('.close p').getBoundingClientRect().bottom`) <= 667, 'Russian first screen ' + i); await w.shot(out + '/ru.png'); await typeLetter(w, 'x'); await w.send('Page.reload'); await sleep(600); assert.ok(w.dialogs.includes('beforeunload')); await typeLetter(w, 'x'); await sealIt(w); assert.deepEqual(w.problems, []); await w.close();
  ok('tabs and storage');
  // hidden half-way through the sealing
  await t.go(url); await typeLetter(t, 'hide'); await t.tap('#seal'); await t.js(`Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))`); await t.send('Page.reload'); await sleep(600); assert.match(await t.text('#headline'), /^Sealed until/);
  // reduced motion and a new link in the same tab
  await t.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await t.js(`location.hash=${JSON.stringify(P)}`); await sleep(200); await t.tap('#break'); await t.until(`!document.getElementById('read').hidden`, 1500);
  await t.js('history.back()'); await sleep(300); assert.match(await t.text('#headline'), /^Sealed until/); assert.equal(await t.js(`document.getElementById('letter').textContent`), '');
  await t.send('Emulation.setEmulatedMedia', { features: [] }); await swipe(t, 300); ok('drafts, two tabs, blocked storage, 320 px, hidden tab, reduced motion, back');
  await t.send('Page.navigate', { url: 'http://127.0.0.1:8817/frame' }); await sleep(900); await t.shot(out + '/frame.png');
  await t.size(1280, 800); await t.go(url); await t.shot(out + '/desktop.png');
  const expected = /ERR_CONNECTION_REFUSED|status of (425|404|410)|frame/; assert.deepEqual(t.problems.filter(p => !expected.test(p)), []);

  if (real) {
    await t.size(375, 667); await t.send('Fetch.disable'); const when = Math.ceil(Date.now() / 1000) + 40; t.requests.length = 0;
    await t.go(url + '?opens=' + when); await typeLetter(t, 'Sealed and opened for real. Настоящая проверка.'); await sealIt(t); const R = await hash(t);
    await t.go(url + R); await t.tap('#try'); await t.tap('#break'); await t.until(`!document.getElementById('answer').hidden`, 20000); assert.match(await t.text('#answer'), /^Still sealed/); console.log('   before:', (when - Date.now() / 1000).toFixed(1), 's to go, refused');
    await t.until(`document.getElementById('headline').innerText.includes('by this clock')`, 45000); await sleep(1500);
    await t.tap('#break'); await t.until(`!document.getElementById('read').hidden||!document.getElementById('answer').hidden`, 20000); assert.equal(await t.js(`document.getElementById('letter').textContent`), 'Sealed and opened for real. Настоящая проверка.');
    console.log('   after:', (Date.now() / 1000 - when).toFixed(1), 's past, opened. asked:', outside(t).join(' ')); ok('the real network');
  }
} catch (e) { console.log('FAILED', e); process.exitCode = 1; } finally { clearTimeout(kill); await b.close(); srv.close(); }
