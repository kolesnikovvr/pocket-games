// Draws docs/preview.png from the page itself. Usage: node tools/preview.mjs <chrome.exe> <empty profile folder>
import { chrome, serve, sleep } from '../tests/browser.mjs';
import { fileURLToPath } from 'node:url';
const srv = await serve(8817), b = await chrome(process.argv[2], process.argv[3]);
try {
  const t = await b.tab(); await t.size(1200, 630, false); const url = 'http://127.0.0.1:8817/pocket-games/sealed/'; await t.go(url);
  await t.tap('.kinds label:nth-of-type(3)'); await t.tap('#text'); await t.type('Hello from 2026.'); await t.tap('#seal'); await sleep(3500);
  await t.go(url + await t.js('location.hash'));
  await t.js(`for(const r of ['body{max-width:none;padding:0 60px;min-height:0;overflow:hidden}','header{position:absolute;left:690px;top:120px}','#lang,footer,#when,#left,.acts,#early,.facts p:last-child{display:none}','.tag{font-size:40px;min-height:70px;padding:4px 26px 6px 40px}',
    '.stage{position:absolute!important;left:56px;top:110px;width:590px;margin:0}','.facts{position:absolute;left:690px;top:225px;width:450px;text-align:left;padding:0}','.facts h1{font-size:62px}','#advice{font-size:25px;line-height:1.35;margin-top:22px}'])document.styleSheets[0].insertRule('@media all{'+r+'}',document.styleSheets[0].cssRules.length);document.getElementById('advice').textContent='A letter in a link. Nobody can open it before then. Write one of your own.';window.setInterval=0`);
  await t.shot(fileURLToPath(new URL('../docs/preview.png', import.meta.url)));
} finally { await b.close(); srv.close(); }
