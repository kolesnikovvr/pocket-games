// Drives a headless Chrome or Edge over its debugging port. Only for the scripts in this folder.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function browser(port = 9417) {
  const exe = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
  const dir = mkdtempSync(join(tmpdir(), 'half-'));
  const p = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--mute-audio', '--renderer-process-limit=2', 'about:blank'], { stdio: 'ignore' });
  let v; for (let i = 0; i < 80 && !v; i++) { await sleep(250); try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { /* starting */ } }
  const ws = new WebSocket(v.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let n = 0; const wait = new Map(), logs = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w[1](new Error(JSON.stringify(d.error))) : w[0](d.result); }
    else if (d.method === 'Runtime.exceptionThrown') logs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') logs.push(d.params.entry.text + ' ' + (d.params.entry.url || ''));
  };
  const send = (method, params = {}, sessionId) => new Promise((a, b) => { wait.set(++n, [a, b]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); const me = n; setTimeout(() => { if (wait.delete(me)) b(new Error('no answer: ' + method)); }, 20000).unref(); });
  return {
    logs,
    person: async () => (await send('Target.createBrowserContext')).browserContextId,
    async page(ctx, url, o = {}) {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId: ctx });
      const { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true });
      const go = (m, q) => send(m, q, s);
      await go('Runtime.enable'); await go('Log.enable'); await go('Page.enable');
      await go('Emulation.setDeviceMetricsOverride', { width: o.w || 375, height: o.h || 667, deviceScaleFactor: o.dpr || 2, mobile: !o.desk });
      if (!o.desk) await go('Emulation.setTouchEmulationEnabled', { enabled: true });
      await go('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile', acceptLanguage: o.lang || 'en' });
      if (o.init) await go('Page.addScriptToEvaluateOnNewDocument', { source: o.init });
      const js = async (e) => { const r = await go('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || e); return r.result.value; };
      const until = async (e, ms = 15000) => { for (let t = 0; t < ms; t += 60) { if (await js(e).catch(() => false)) return; await sleep(60); } throw new Error('never came true: ' + e); };
      const P = {
        go, js, until,
        async goto(u) { await go('Page.navigate', { url: 'about:blank' }); await go('Page.navigate', { url: u }); await until("document.body && document.body.dataset.phase && document.body.dataset.phase !== 'load'"); await sleep(150); },
        async reload() { await go('Page.reload'); await sleep(300); await until("document.body && document.body.dataset.phase && document.body.dataset.phase !== 'load'"); await sleep(150); },
        phase: () => js('document.body.dataset.phase'),
        async tap(sel) { await go('Page.bringToFront'); const r = await js(`(()=>{const e=${sel.startsWith('(') ? sel : `document.querySelector(${JSON.stringify(sel)})`};e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()`); await P.touch([r], 40); await sleep(80); },
        press: (text) => P.tap(`([...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.textContent.trim()===${JSON.stringify(text)}))`),
        /** Real touch events along client points, one every `gap` ms. */
        async touch(pts, gap = 14) {
          const at = ([x, y]) => [{ x, y, id: 1 }];
          await go('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(pts[0]) });
          for (const p of pts.slice(1)) { await go('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(p) }); await sleep(gap); }
          await go('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        },
        /** Draws in (d, s) units of the half on the desk. */
        async draw(pts, gap = 14, shake = 2.5) {
          await go('Page.bringToFront');
          const g = await js("(()=>{const r=sheet.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,two:getComputedStyle(document.documentElement).getPropertyValue('--tint').trim()==='#0fa08d'}})()");
          const tall = g.w > g.h, k = (tall ? g.w : g.h) / 1024, j = () => (Math.random() - 0.5) * shake;
          await P.touch(pts.map(([d, s]) => { const u = (g.two ? d + 52 : 768 - d) * k, v = s * k; return tall ? [g.x + v + j(), g.y + u + j()] : [g.x + u + j(), g.y + v + j()]; }), gap);
        },
        async shot(file, clip) { const { writeFileSync } = await import('node:fs'); const r = await go('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }); writeFileSync(file, Buffer.from(r.data, 'base64')); },
        key: async (key, code = key, text) => { await go('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text, windowsVirtualKeyCode: { Escape: 27, Enter: 13, ' ': 32, ArrowRight: 39, ArrowLeft: 37, ArrowUp: 38, ArrowDown: 40, z: 90 }[key] }); await go('Input.dispatchKeyEvent', { type: 'keyUp', key, code }); },
        close: () => send('Target.closeTarget', { targetId }),
      };
      if (url) await P.goto(url);
      return P;
    },
    async end() { await send('Browser.close').catch(() => {}); ws.close(); p.kill(); await sleep(400); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* still closing */ } },
  };
}
