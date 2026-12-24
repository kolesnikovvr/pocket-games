// The whole path of two people, by touch, in real time. python tools/serve.py 8817, then node tools/e2e.mjs [shots folder]
import assert from 'node:assert/strict';
import { browser, sleep } from './browser.mjs';
const URL0 = 'http://127.0.0.1:8817/docs/', shots = process.argv[2];
const B = await browser();
const copyTrap = "window.__copied=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__copied.push(t)}}});Object.defineProperty(navigator,'share',{value:undefined});";
const shot = (p, n) => shots && p.shot(`${shots}/${n}.png`);
const arc = (d, s, r, a, b, n = 24) => Array.from({ length: n }, (_, i) => { const t = a + (b - a) * i / (n - 1); return [d + r * Math.cos(t), s + r * Math.sin(t)]; });
const line = (a, b, n = 14) => Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * i / (n - 1), a[1] + (b[1] - a[1]) * i / (n - 1)]);
const bad = (off) => [ // a clumsy creature half
  line([8, 330 + off], [330, 300]), line([10, 640 + off], [340, 660]), arc(450, 470, 170, 0.2, 6.2, 40), arc(500, 420, 28, 0, 6.2, 14), [[500, 422]],
  line([420, 580], [560, 560]), line([150, 650], [150, 900]), line([260, 650], [300, 910]),
];
const step = async (name, f) => { const t = Date.now(); await f(); console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };
// The picture must stay shut after the tap, also when the window changes size meanwhile.
const shut = async (p, tap) => {
  await p.js("window.__leaks=[];window.__n=0;(function f(){const t=performance.now(),m=new DOMMatrix(getComputedStyle(flap).transform);if(document.body.dataset.phase==='show'){window.__t??=t;if(t-__t<700){__n++;if(!alive.hidden||Math.min(m.m11,m.m22)>-0.99)__leaks.push(Math.round(t-__t))}else return}requestAnimationFrame(f)})()");
  await tap(); await sleep(150);
  const [w, h] = await p.js('[innerWidth,innerHeight]');
  const size = (height) => p.go('Emulation.setDeviceMetricsOverride', { width: w, height, deviceScaleFactor: 2, mobile: true });
  await size(h - 90); await sleep(200); await size(h);
  await p.until('performance.now()-__t>800'); assert.deepEqual(await p.js('__leaks'), []); assert(await p.js('__n') > 5);
  await p.until(unfolded, 12000); assert(await p.js("!alive.hidden && flapInk.getBoundingClientRect().width>20")); await p.js('delete window.__t');
};
const unfolded = "document.body.dataset.phase==='show' && !document.querySelector('#say .wait')";
try {
  const ann = await B.person(), bob = await B.person();
  let A, C, link, back;
  await step('first visit: today\'s half, drawing works at once', async () => {
    const t = Date.now(); A = await B.page(ann, URL0, { init: copyTrap }); console.log('    ready after', Date.now() - t, 'ms');
    assert.equal(await A.phase(), 'draw'); await shot(A, '01-daily');
    for (const s of bad(0).slice(0, 4)) await A.draw(s);
    await shot(A, '02-daily-drawn');
    assert(await A.js("+secs.textContent < 25 && +secs.textContent > 5"));
  });
  await step('reload in the middle keeps the drawing and the clock', async () => {
    const was = await A.js('+secs.textContent'); await A.reload();
    assert.equal(await A.phase(), 'draw'); assert(Math.abs(await A.js('+secs.textContent') - was) <= 1);
    assert.equal(await A.js('undo.disabled'), false);
    const n = await A.js("JSON.parse(localStorage['yhp.sheets']).length"); assert.equal(n, 1);
  });
  await step('leaving by link and coming back with Back keeps it too', async () => {
    await A.js("location.href='favicon.svg'"); await sleep(400); await A.js('history.back()'); await A.until("document.body?.dataset.phase==='draw'"); assert.equal(await A.js('undo.disabled'), false);
  });
  await step('a second tab on the same sheet does not overwrite it', async () => {
    const A2 = await B.page(ann, URL0, { init: copyTrap });
    await A2.draw(line([200, 200], [300, 800])); await A.draw(line([600, 200], [600, 500]));
    assert.equal(await A.js("JSON.parse(localStorage['yhp.sheets']).length"), 2); await A2.close();
  });
  await step('Escape closes the menu, not the drawing', async () => {
    await A.tap('#more'); assert(await A.js('box.open')); await shot(A, '03-menu'); await A.key('Escape'); await sleep(100); assert(!(await A.js('box.open'))); assert.equal(await A.js('undo.disabled'), false);
  });
  await step('the clock runs out and the paper unfolds', async () => {
    await A.draw([[100, 500], [110, 505]]);
    for (const s of bad(0).slice(5)) await A.draw(s);
    await A.until("document.body.dataset.phase==='show'", 30000); await sleep(1300); await shot(A, '04-unfolding'); await A.until(unfolded, 9000); await shot(A, '05-daily-done');
  });
  await step('start one for a friend, starting strokes in odd places', async () => {
    await A.press('Draw with a friend'); assert.equal(await A.phase(), 'draw'); await shot(A, '06-start');
    await A.draw(line([-40, 300], [330, 320])); // from the fold strip
    await A.draw(line([400, -14], [300, 400])); // from off the paper
    for (const s of bad(0).slice(1)) await A.draw(s);
    await A.press('Done'); assert.equal(await A.phase(), 'folded'); await sleep(500); await shot(A, '07-folded');
    await A.press('Copy link'); link = await A.js('__copied.at(-1)'); console.log('    half link', link.length, 'characters'); assert.match(link, /#[A-Za-z0-9]+$/);
  });
  await step('the friend opens it from a messenger, with a full stop stuck to it', async () => {
    C = await B.page(bob, link + '.', { init: copyTrap }); assert.equal(await C.phase(), 'draw'); await shot(C, '08-friend');
    assert.equal(await C.js('who.textContent'), await A.js('(()=>{const s=JSON.parse(localStorage["yhp.sheets"])[0];return s?who.textContent:""})()'));
    for (const s of bad(70)) await C.draw(s, 14, 9);
    await C.tap('#crayon'); await C.draw(Array.from({ length: 24 }, (_, i) => [100 + i * 11, i % 2 ? 380 : 600]), 12);
    await shut(C, () => C.press('Done')); await shot(C, '09-friend-done');
    await C.press(await C.js("matchMedia('(pointer: coarse)').matches && !!navigator.share") ? 'Send the link back' : 'Copy link to send it back'); back = await C.js('__copied.at(-1)'); console.log('    whole link', back.length, 'characters');
  });
  await step('the friend reloads and the finished picture is still there', async () => { await C.reload(); assert.equal(await C.phase(), 'show'); });
  await step('the first one gets it back and unfolds it', async () => {
    await A.goto(back); assert.equal(await A.phase(), 'closed'); await shot(A, '10-closed');
    await shut(A, () => A.press('Unfold it')); await shot(A, '11-whole');
    await A.tap('#alive'); await sleep(120); await shot(A, '12-poke');
    assert.equal(await A.js('say.textContent'), await C.js('say.textContent'));
  });
  await step('a sideways sheet, two people on one phone', async () => {
    const D = await B.page(await B.person(), URL0, { init: copyTrap });
    await D.press('Draw with a friend');
    for (let i = 0; i < 20 && !/front|back/.test(await D.js('task.textContent')); i++) await D.press('Another idea');
    await shot(D, '20-side'); for (const s of bad(0)) await D.draw(s, 8); await D.press('Done');
    await D.press('Same phone: pass it over'); assert.equal(await D.phase(), 'draw'); await shot(D, '21-side-pass');
    for (const s of bad(40)) await D.draw(s, 8, 8); await D.press('Done'); await D.until(unfolded, 12000); await shot(D, '22-side-done'); await D.close();
  });
  await step('a frantic picture still moves smoothly on a slow phone', async () => {
    const D = await B.page(bob, URL0, { init: copyTrap });
    const code = await D.js(`import('./engine.js').then(async({engine})=>{const E=await engine();E.blank(5,5);for(const h of[0,1]){for(let i=0;i<28;i++){const p=[];let a=i,d=60+i*22,s=100+(i*211)%800;for(let j=0;j<70;j++){a+=.11+Math.sin(i+j*.2)*.2;d+=Math.cos(a)*14;s+=Math.sin(a)*14;p.push([d+Math.random()*5,s+Math.random()*5])}E.add(p,i%7===0)}if(!h)E.pass()}return E.link(true).code})`);
    await D.goto(URL0 + '#' + code); await D.go('Emulation.setCPUThrottlingRate', { rate: 4 });
    await D.press('Unfold it'); await D.until("!alive.hidden && document.querySelector('#say .pop')", 15000);
    const f = await D.js("new Promise(r=>{const t=[];const b=n=>{t.push(n);t.length<70?requestAnimationFrame(b):r(t)};requestAnimationFrame(b)})");
    const gaps = f.slice(1).map((x, i) => x - f[i]).sort((a, b) => a - b); console.log(`    ${code.length} characters, frame median ${gaps[34].toFixed(1)} ms, slowest tenth ${gaps[62].toFixed(1)} ms at a quarter of the speed`);
    await D.go('Emulation.setCPUThrottlingRate', { rate: 1 }); await shot(D, '23-frantic'); await D.close();
  });
  await step('own link is recognised, a blind half says so, no joke twice', async () => {
    const D = await B.page(await B.person(), URL0, { init: copyTrap });
    await D.press('Draw with a friend'); await D.draw([[400, 400], [420, 500], [450, 600]]); await D.press('Done');
    assert.match(await D.js('say.textContent'), /No line reaches/); await D.press('Copy link'); const u = await D.js('__copied[0]');
    await D.goto(u); assert.equal(await D.phase(), 'folded'); assert.match(await D.js('toast.textContent'), /your own half/);
    const F = await B.page(await B.person(), u, { init: copyTrap }); assert.match(await F.js('hint.textContent'), /no clue/); await shot(F, '24-blind'); await F.close();
    let last = []; for (let i = 0; i < 12; i++) { await D.tap('#more'); await D.press('Another half from the game'); const t = [await D.js('who.textContent'), await D.js('task.textContent')]; assert(!t.some((x) => last.includes(x))); last = t; }
    await D.close();
  });
  await step('damaged, cut and hostile links fall back kindly', async () => {
    const code = link.split('#')[1];
    for (const h of [code.slice(0, 80), code.slice(3), '%3Cimg%20src=x%20onerror=alert(1)%3E', 'A'.repeat(9000), '%E0%A4%A']) {
      await C.goto(URL0 + '#' + h); assert(['draw', 'show'].includes(await C.phase())); assert(await C.js("!toast.hidden && /damaged/.test(toast.textContent)"), h.slice(0, 30));
      assert.equal(await C.js("document.querySelectorAll('img').length"), 0);
    }
  });
  await step('the drawer has everything; damaged storage does no harm', async () => {
    await A.tap('#drawer'); await A.until("document.querySelectorAll('.card canvas').length>3"); await shot(A, '13-drawer'); await A.key('Escape');
    await A.js(`localStorage['yhp.sheets']='[{"i":"zzzz","c":"!!"},5,null,{';localStorage['yhp.settings']='[7'`); await A.goto(URL0); assert.equal(await A.phase(), 'draw');
  });
  await step('blocked storage: still playable, says so', async () => {
    const D = await B.page(bob, URL0, { init: copyTrap + "Object.defineProperty(window,'localStorage',{get(){throw new DOMException('no','SecurityError')}});Object.defineProperty(window,'sessionStorage',{get(){throw new DOMException('no','SecurityError')}});" });
    await D.draw(line([10, 300], [400, 300])); assert(await D.js('!toast.hidden')); await D.press('Done'); await D.until(unfolded, 12000); await D.close();
  });
  await step('keyboard only', async () => {
    const D = await B.page(await B.person(), URL0, { init: copyTrap, desk: true, w: 1280, h: 800, dpr: 1 });
    await D.js('stage.focus()'); await D.key(' ', 'Space', ' '); for (let i = 0; i < 12; i++) await D.key('ArrowDown'); for (let i = 0; i < 8; i++) await D.key('ArrowRight'); await D.key(' ', 'Space', ' ');
    assert.equal(await D.js('undo.disabled'), false); await shot(D, '14-desktop'); await D.key('Enter'); await D.until(unfolded, 12000); await shot(D, '15-desktop-done');
    await D.press('Save as image'); await D.until("document.querySelector('dialog img')?.naturalWidth>0"); await shot(D, '16-image'); await D.close();
  });
  for (const l of ['ru', 'vi']) await step(l + ' fits', async () => {
    const D = await B.page(await B.person(), link, { init: copyTrap, lang: l }); await shot(D, '17-' + l);
    await D.draw(line([10, 330], [500, 300])); await D.tap('#done'); await D.until(unfolded, 12000); await shot(D, '18-' + l);
    assert(await D.js('document.documentElement.scrollWidth<=innerWidth && document.querySelector("footer").getBoundingClientRect().bottom<=innerHeight+1')); await D.close();
  });
  assert.deepEqual(B.logs.filter((l) => !l.includes('favicon.ico')), []);
  console.log('all fine');
} catch (e) { console.error('FAILED', e.message, B.logs); process.exitCode = 1; } finally { await B.end(); }
