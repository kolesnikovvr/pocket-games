// A small driver for headless Chrome, and a static server for docs/ under /pocket-games/sealed/.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export function serve(port) {
  const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png', txt: 'text/plain; charset=utf-8' };
  const root = new URL('../docs/', import.meta.url);
  const s = http.createServer((q, a) => {
    const p = new URL(q.url, 'http://x').pathname;
    if (p === '/frame') return a.setHeader('content-type', 'text/html').end('<iframe src="/pocket-games/sealed/" width="375" height="667"></iframe>');
    const f = new URL('.' + (p.replace('/pocket-games/sealed', '').replace(/\/$/, '/index.html')), root);
    if (!p.startsWith('/pocket-games/sealed/') || !fs.existsSync(f)) return a.writeHead(404).end();
    a.setHeader('content-type', types[f.pathname.split('.').pop()] || 'application/octet-stream').end(fs.readFileSync(f));
  });
  return new Promise(r => s.listen(port, '127.0.0.1', () => r(s)));
}
export async function chrome(exe, profile) {
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--disable-sync', '--disable-extensions', '--disable-background-networking', '--disable-gpu', '--mute-audio', '--lang=en-US', '--accept-lang=en-US', '--renderer-process-limit=2', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise(r => { let b = ''; proc.stderr.on('data', d => { b += d; const m = /ws:\/\/\S+/.exec(b); if (m) r(m[0]); }); });
  const ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const calls = new Map(), tabs = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = calls.get(m.id); calls.delete(m.id); return m.error ? w[1](Error(JSON.stringify(m.error))) : w[0](m.result); } tabs.get(m.sessionId)?.event(m); };
  const send = (method, params = {}, sessionId) => new Promise((a, b) => { calls.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const tab = async (setup) => {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const t = { problems: [], requests: [], dialogs: [], answer: null,
      send: (m, p) => send(m, p, sessionId),
      event(m) {
        const p = m.params;
        if (m.method === 'Runtime.exceptionThrown') t.problems.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
        if (m.method === 'Log.entryAdded' && p.entry.level === 'error') t.problems.push(p.entry.text + ' ' + (p.entry.url || ''));
        if (m.method === 'Network.requestWillBeSent' && !p.request.url.startsWith('blob:')) t.requests.push(p.request.url);
        if (m.method === 'Page.javascriptDialogOpening') { t.dialogs.push(p.type); t.send('Page.handleJavaScriptDialog', { accept: true }); }
        if (m.method === 'Fetch.requestPaused') { const r = t.answer?.(p.request.url); r === 'fail' ? t.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'ConnectionRefused' }) : r ? t.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: r.status, responseHeaders: [{ name: 'access-control-allow-origin', value: '*' }], body: Buffer.from(r.body || '').toString('base64') }) : t.send('Fetch.continueRequest', { requestId: p.requestId }); }
      },
      async js(x) { const r = await t.send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description + ' in ' + x); return r.result.value; },
      async until(x, ms = 8000) { const t0 = Date.now(); while (!await t.js(x)) { if (Date.now() - t0 > ms) throw Error('timeout: ' + x); await sleep(50); } },
      text: q => t.js(`document.querySelector('${q}').innerText`),
      seen: q => t.js(`!!document.querySelector('${q}').getClientRects().length`),
      async go(url) { await t.send('Page.navigate', { url: 'about:blank' }); await sleep(60); await t.send('Page.navigate', { url }); await t.until(`document.documentElement.dataset.ready`); },
      async at(q) { return t.js(`{const e=document.querySelector('${q}');const v=innerHeight,b=e.getBoundingClientRect();if(b.top<0||b.bottom>v)e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();({x:r.x+r.width/2,y:r.y+r.height/2})}`); },
      // a finger: down, a short rest, up
      async tap(q) { await t.send('Page.bringToFront'); const p = typeof q === 'string' ? await t.at(q) : q; await t.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await sleep(70); await t.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(60); },
      async type(s, gap = 0) { if (gap) for (const c of s) { await t.send('Input.insertText', { text: c }); await sleep(gap); } else await t.send('Input.insertText', { text: s }); },
      key: async (key, code) => { for (const type of ['keyDown', 'keyUp']) await t.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code, ...(key === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) }); },
      size: (width, height, mobile = width < 700) => t.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }),
      async shot(file, full) { const { data } = await t.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!full, ...(full ? { clip: { x: 0, y: 0, width: await t.js('innerWidth'), height: await t.js('document.documentElement.scrollHeight'), scale: 1 } } : {}) }); fs.writeFileSync(file, Buffer.from(data, 'base64')); },
      close: () => send('Target.closeTarget', { targetId }) };
    tabs.set(sessionId, t);
    for (const d of ['Page', 'Runtime', 'Log', 'Network']) await t.send(d + '.enable');
    await t.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    // A clock that can be wrong, and stand-ins for the clipboard and the share sheet.
    await t.send('Page.addScriptToEvaluateOnNewDocument', { source: `if(location.protocol!=='about:'){const R=Date;let k=+(sessionStorage.shift||0);window.setShift=ms=>{k=ms;sessionStorage.shift=ms};window.Date=class extends R{constructor(...a){a.length?super(...a):super(R.now()+k)}static now(){return R.now()+k}};
      window.copied=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{if(window.noClip)throw 1;copied.push(s)}}});Object.defineProperty(navigator,'share',{value:sessionStorage.share?async d=>{(window.shared??=[]).push(d.url)}:undefined});
      window.files=[];const u=URL.createObjectURL;URL.createObjectURL=b=>{files.push(b);return u.call(URL,b)};HTMLAnchorElement.prototype.click=function(){this.download?(window.names??=[]).push(this.download):0}}` });
    await t.send('Emulation.setTimezoneOverride', { timezoneId: 'America/New_York' });
    await t.send('Emulation.setLocaleOverride', { locale: 'en-US' });
    await setup?.(t);
    return t;
  };
  return { tab, close: async () => { await send('Browser.close').catch(() => { }); proc.kill(); } };
}
